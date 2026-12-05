#!/usr/bin/env python3
"""Build studio-grade Freesound foley + polished music-box mix for Gemini 4 Neon (16.0s).

Replaces synthetic white-noise foley with real CC0 Freesound recordings (trimmed and
timed via FFmpeg energy inspection) locked to src/timeline.js, adds a tight tabletop
room convolution reverb so all clips sit in one acoustic space, ducks the music-box
score gently around hero transients, and masters to assets/audio/{foley,mix}.wav.
"""
import math
import os
import re
import shutil
import subprocess
import wave
from pathlib import Path

import imageio_ffmpeg
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SFX_DIR = ROOT / "assets" / "audio" / "sfx"
AUDIO_DIR = ROOT / "assets" / "audio"
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
SR = 48000
DURATION = 16.0
N = int(round(DURATION * SR))

# Exact timing from src/timeline.js
T = {
    "tabsOut": 0.25,
    "tabStep": 0.09,
    "bookOpen": 0.95,
    "fan": 1.42,
    "tagsUp": 1.50,
    "tagStep": 0.09,
    "pull": [2.30, 4.85, 9.25],
    "scroll": [2.48, 3.18],
    "waves": 2.86,
    "arch": 3.12,
    "beam": 3.38,
    "speedBadges": 3.52,
    "badgeStep": 0.16,
    "accRise": 4.98,
    "accOpen": [5.12, 5.72],
    "eraIn": 5.78,
    "eraStep": 0.78,
    "slats": 9.45,
    "slatStep": 0.42,
    "slatLag": 0.038,
    "slatDur": 0.20,
    "starRise": 11.15,
    "neonOn": [11.05, 11.80],
    "play": 11.30,
    "dwell": [0.24, 0.22, 0.22, 0.34],
    "checks": 12.60,
    "checkStep": 0.10,
    "bannerRise": 12.88,
    "sparkles": 13.10,
    "spot": [13.20, 14.10],
}

_DECODE_CACHE: dict[str, np.ndarray] = {}


def decode_mp3(filename: str) -> np.ndarray:
    """Decode an SFX mp3 file to (samples, 2) float32 at 48kHz."""
    if filename not in _DECODE_CACHE:
        path = SFX_DIR / filename
        if not path.exists():
            raise FileNotFoundError(f"Missing SFX file: {path}")
        raw = subprocess.check_output(
            [FFMPEG, "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"],
            stderr=subprocess.DEVNULL,
        )
        _DECODE_CACHE[filename] = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()
    return _DECODE_CACHE[filename]


def fft_filter(sig: np.ndarray, hp_hz: float | None = None, lp_hz: float | None = None) -> np.ndarray:
    """Smooth zero-phase Butterworth-like frequency filter via rFFT."""
    if hp_hz is None and lp_hz is None:
        return sig
    n = len(sig)
    nfft = 1 << (n - 1).bit_length()
    freqs = np.fft.rfftfreq(nfft, 1.0 / SR)
    resp = np.ones_like(freqs, dtype=np.float64)
    if hp_hz is not None and hp_hz > 0:
        f = np.maximum(freqs, 1e-6)
        resp *= 1.0 / np.sqrt(1.0 + (hp_hz / f) ** 4)
        resp[0] = 0.0
    if lp_hz is not None and lp_hz > 0:
        resp *= 1.0 / np.sqrt(1.0 + (freqs / lp_hz) ** 4)
    out = np.empty_like(sig, dtype=np.float32)
    for ch in range(sig.shape[1]):
        spec = np.fft.rfft(sig[:, ch], n=nfft)
        out[:, ch] = np.fft.irfft(spec * resp, n=nfft)[:n].astype(np.float32)
    return out


def resample_speed(sig: np.ndarray, speed: float) -> np.ndarray:
    """Pitch/speed shift via linear interpolation (clean for foley variation)."""
    if abs(speed - 1.0) < 1e-4:
        return sig
    n_in = len(sig)
    n_out = max(16, int(round(n_in / speed)))
    xs = np.linspace(0.0, n_in - 1, n_out, dtype=np.float64)
    idx = np.arange(n_in, dtype=np.float64)
    out = np.empty((n_out, sig.shape[1]), dtype=np.float32)
    for ch in range(sig.shape[1]):
        out[:, ch] = np.interp(xs, idx, sig[:, ch]).astype(np.float32)
    return out


def clip(
    filename: str,
    start: float = 0.0,
    end: float | None = None,
    *,
    speed: float = 1.0,
    fade_in: float = 0.005,
    fade_out: float = 0.020,
    hp_hz: float | None = None,
    lp_hz: float | None = None,
    norm_peak: float | None = 0.85,
    mono_center: bool = False,
) -> np.ndarray:
    """Slice, clean, pitch-vary, fade, and normalize a Freesound clip."""
    src = decode_mp3(filename)
    i0 = max(0, int(round(start * SR)))
    i1 = len(src) if end is None else min(len(src), int(round(end * SR)))
    seg = src[i0:i1].copy()
    if len(seg) < 16:
        return np.zeros((16, 2), dtype=np.float32)

    if mono_center:
        m = 0.5 * (seg[:, 0] + seg[:, 1])
        seg[:, 0] = m
        seg[:, 1] = m

    seg = resample_speed(seg, speed)
    seg = fft_filter(seg, hp_hz=hp_hz, lp_hz=lp_hz)

    # Smooth cosine fades
    fi = min(len(seg) // 2, max(1, int(round(fade_in * SR))))
    fo = min(len(seg) // 2, max(1, int(round(fade_out * SR))))
    if fi > 1:
        ramp = 0.5 - 0.5 * np.cos(np.linspace(0.0, math.pi, fi, dtype=np.float32))
        seg[:fi] *= ramp[:, None]
    if fo > 1:
        ramp = 0.5 + 0.5 * np.cos(np.linspace(0.0, math.pi, fo, dtype=np.float32))
        seg[-fo:] *= ramp[:, None]

    if norm_peak is not None:
        pk = float(np.max(np.abs(seg)))
        if pk > 1e-6:
            seg *= norm_peak / pk
    return seg


def place(bus: np.ndarray, t0: float, seg: np.ndarray, pan: float = 0.0, gain: float = 1.0) -> None:
    """Place a stereo clip on a bus with equal-power stereo panning."""
    pan = max(-1.0, min(1.0, pan))
    ang = (pan + 1.0) * math.pi / 4.0
    gl = math.cos(ang) * math.sqrt(2.0) * gain
    gr = math.sin(ang) * math.sqrt(2.0) * gain
    # Preserve stereo width while shifting image cleanly toward pan
    s0 = int(round(t0 * SR))
    i_src0 = max(0, -s0)
    i_dst0 = max(0, s0)
    length = min(len(seg) - i_src0, N - i_dst0)
    if length <= 0:
        return
    chunk = seg[i_src0 : i_src0 + length]
    bus[i_dst0 : i_dst0 + length, 0] += chunk[:, 0] * gl
    bus[i_dst0 : i_dst0 + length, 1] += chunk[:, 1] * gr


def tabletop_reverb(sig: np.ndarray, wet: float = 0.11, decay_s: float = 0.34) -> np.ndarray:
    """Short, warm studio tabletop convolution reverb so all foley clips share one room."""
    rng = np.random.default_rng(20260410)
    ir_len = int(round(decay_s * SR))
    t = np.arange(ir_len, dtype=np.float32) / SR
    env = np.exp(-t / (decay_s * 0.26))
    # Subtle early desk reflections (3ms, 7ms, 13ms, 21ms) + warm diffuse tail
    ir = rng.standard_normal((ir_len, 2)).astype(np.float32) * env[:, None] * 0.35
    for ms, amp, side in [(3.2, 0.55, 0), (5.8, 0.42, 1), (11.5, 0.30, 0), (16.4, 0.24, 1)]:
        k = int(round(ms * 0.001 * SR))
        if k < ir_len:
            ir[k, side] += amp
            ir[k, 1 - side] += amp * 0.55
    ir = fft_filter(ir, hp_hz=180.0, lp_hz=4600.0)
    ir /= np.sqrt(np.sum(ir**2) / 2.0) + 1e-9

    nfft = 1 << (len(sig) + ir_len - 1).bit_length()
    out = np.empty_like(sig)
    for ch in range(2):
        conv = np.fft.irfft(
            np.fft.rfft(sig[:, ch], n=nfft) * np.fft.rfft(ir[:, ch], n=nfft),
            n=nfft,
        )[: len(sig)]
        out[:, ch] = sig[:, ch] + conv.astype(np.float32) * wet
    return out


def read_wav_stereo(path: Path) -> np.ndarray:
    with wave.open(str(path), "rb") as w:
        assert w.getframerate() == SR and w.getnchannels() == 2, f"Unexpected format in {path}"
        raw = w.readframes(w.getnframes())
    data = np.frombuffer(raw, dtype=np.int16).astype(np.float32).reshape(-1, 2) / 32768.0
    if len(data) < N:
        pad = np.zeros((N - len(data), 2), dtype=np.float32)
        data = np.vstack([data, pad])
    return data[:N]


def write_wav_stereo(path: Path, data: np.ndarray) -> None:
    rng = np.random.default_rng(0x4E653130)
    dither = (rng.random(data.shape, dtype=np.float32) - rng.random(data.shape, dtype=np.float32)) / 32768.0
    pcm = np.clip(np.round((data + dither) * 32767.0), -32768, 32767).astype(np.int16)
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def peak_db(x: np.ndarray) -> float:
    return 20.0 * math.log10(max(1e-9, float(np.max(np.abs(x)))))


def rms_db(x: np.ndarray) -> float:
    return 20.0 * math.log10(max(1e-9, float(np.sqrt(np.mean(x**2)))))


def db(val: float) -> float:
    return 10.0 ** (val / 20.0)


def soft_limit(x: np.ndarray, ceiling_db: float = -1.0) -> np.ndarray:
    """Transparent soft-knee limiter around ceiling to protect peaks without pumping."""
    ceil = db(ceiling_db)
    knee = ceil * 0.78
    mag = np.abs(x)
    over = mag > knee
    out = x.copy()
    if np.any(over):
        excess = (mag[over] - knee) / (ceil - knee)
        shaped = knee + (ceil - knee) * np.tanh(excess)
        out[over] = np.sign(x[over]) * shaped
    return out


def build_foley() -> tuple[np.ndarray, np.ndarray]:
    """Assemble all frame-locked real Freesound foley + sweetening accents."""
    foley = np.zeros((N, 2), dtype=np.float32)
    sweet = np.zeros((N, 2), dtype=np.float32)  # Chimes/shimmers that get lush stereo reverb

    # =====================================================================
    # BEAT 1 · Tabs slide out → hardcover opens & lands → tags fan & pop up
    # =====================================================================
    for i in range(3):
        t0 = T["tabsOut"] + i * T["tabStep"]
        pan = (i - 1) * 0.36
        c = clip(
            "fs_444431_Sliding-Envelope-wav.mp3",
            0.32, 0.72,
            speed=0.95 + i * 0.08,
            fade_in=0.012, fade_out=0.04,
            hp_hz=260, lp_hz=12000, norm_peak=0.80,
            mono_center=True,
        )
        place(foley, t0, c, pan=pan, gain=0.34)

    # Hardcover book opens smoothly (0.95s -> 1.47s)
    book_open = clip(
        "fs_614081_Opening-a-book.mp3",
        0.09, 0.59,
        speed=0.96, fade_in=0.015, fade_out=0.05,
        hp_hz=110, norm_peak=0.85,
    )
    place(foley, T["bookOpen"], book_open, pan=0.0, gain=0.58)

    page_whoosh = clip(
        "fs_397548_Page-Turn-01.mp3",
        0.04, 0.43,
        speed=0.88, fade_in=0.02, fade_out=0.05,
        hp_hz=180, norm_peak=0.80,
    )
    place(foley, T["bookOpen"] + 0.06, page_whoosh, pan=0.08, gain=0.30)

    # Hardcover lands gently on walnut table (1.45s)
    book_land = clip(
        "fs_528579_Heavy-Book-Falling-wav.mp3",
        0.64, 0.94,
        speed=0.95, fade_in=0.005, fade_out=0.05,
        hp_hz=45, lp_hz=3200, norm_peak=0.85,
        mono_center=True,
    )
    desk_thud = clip(
        "fs_653370_DullThud-wav.mp3",
        0.00, 0.28,
        speed=0.85, fade_in=0.004, fade_out=0.05,
        hp_hz=45, lp_hz=1800, norm_peak=0.85,
        mono_center=True,
    )
    place(foley, T["bookOpen"] + 0.49, book_land, pan=0.0, gain=0.46)
    place(foley, T["bookOpen"] + 0.50, desk_thud, pan=0.0, gain=0.28)

    # Tabs fan & stand-up tags pop upright (1.42s, 1.50/1.59/1.68s)
    fan_rustle = clip(
        "fs_651514_paper.mp3",
        0.00, 0.45,
        speed=1.08, fade_in=0.015, fade_out=0.05,
        hp_hz=280, norm_peak=0.80,
    )
    place(foley, T["fan"], fan_rustle, pan=0.0, gain=0.28)

    for i in range(3):
        t0 = T["tagsUp"] + i * T["tagStep"] + 0.04
        pan = (i - 1) * 0.38
        flick = clip(
            "fs_84322_flipCard-wav.mp3",
            0.34, 0.68,
            speed=1.00 + i * 0.09, fade_in=0.008, fade_out=0.04,
            hp_hz=260, norm_peak=0.80, mono_center=True,
        )
        pop_in = clip(
            "fs_824189_Pop-in-sfx.mp3",
            0.125, 0.23,
            speed=0.96 + i * 0.11, fade_in=0.003, fade_out=0.02,
            hp_hz=150, norm_peak=0.80, mono_center=True,
        )
        place(foley, t0, flick, pan=pan, gain=0.24)
        place(foley, t0 + 0.03, pop_in, pan=pan, gain=0.30)

    # =====================================================================
    # PULL-TAB ZIPS & MECHANICAL DETENTS (Beats 2, 3, 4: 2.30, 4.85, 9.25s)
    # =====================================================================
    for i, t_pull in enumerate(T["pull"]):
        pan = (i - 1) * 0.36
        slide = clip(
            "fs_444431_Sliding-Envelope-wav.mp3",
            0.34, 0.66,
            speed=1.04 + i * 0.06, fade_in=0.008, fade_out=0.03,
            hp_hz=240, norm_peak=0.85, mono_center=True,
        )
        detent = clip(
            "fs_478197_Click_1-wav.mp3",
            0.00, 0.04,
            speed=0.96 + i * 0.08, fade_in=0.001, fade_out=0.008,
            hp_hz=300, norm_peak=0.85, mono_center=True,
        )
        ui_tick = clip(
            "fs_528561_Soft-UI-Button-Click.mp3",
            0.00, 0.10,
            speed=1.00 + i * 0.08, fade_in=0.002, fade_out=0.02,
            hp_hz=250, norm_peak=0.80, mono_center=True,
        )
        place(foley, t_pull, slide, pan=pan, gain=0.46)
        place(foley, t_pull + 0.19, detent, pan=pan, gain=0.34)
        place(foley, t_pull + 0.19, ui_tick, pan=pan, gain=0.20)

    # =====================================================================
    # BEAT 2 · Backdrop scroll unrolls, waves, speed arch & 3× / 60% badges
    # =====================================================================
    scroll_main = clip(
        "fs_464302_PaperSlide-wav.mp3",
        0.52, 1.38,
        speed=1.10, fade_in=0.035, fade_out=0.08,
        hp_hz=200, lp_hz=11000, norm_peak=0.80,
    )
    scroll_tex = clip(
        "fs_360646_Paper-drawn-with-rustle.mp3",
        0.92, 1.70,
        speed=1.05, fade_in=0.04, fade_out=0.09,
        hp_hz=350, lp_hz=9500, norm_peak=0.75,
    )
    place(foley, T["scroll"][0], scroll_main, pan=0.0, gain=0.38)
    place(foley, T["scroll"][0] + 0.04, scroll_tex, pan=-0.1, gain=0.22)

    # Waves standee (2.86s)
    waves_paper = clip(
        "fs_397548_Page-Turn-01.mp3",
        0.05, 0.39,
        speed=0.92, fade_in=0.01, fade_out=0.04,
        hp_hz=220, norm_peak=0.80, mono_center=True,
    )
    waves_pop = clip(
        "fs_824189_Pop-in-sfx.mp3",
        0.125, 0.23,
        speed=0.86, fade_in=0.003, fade_out=0.02,
        hp_hz=120, norm_peak=0.80, mono_center=True,
    )
    place(foley, T["waves"] + 0.04, waves_paper, pan=-0.12, gain=0.24)
    place(foley, T["waves"] + 0.07, waves_pop, pan=-0.12, gain=0.32)

    # Neon Speed Arch rises (3.12s)
    arch_whoosh = clip(
        "fs_701104_Whoosh-stereo-light-transition.mp3",
        0.28, 0.66,
        speed=1.08, fade_in=0.015, fade_out=0.05,
        hp_hz=160, norm_peak=0.80,
    )
    arch_pop = clip(
        "fs_824189_Pop-in-sfx.mp3",
        0.125, 0.23,
        speed=0.96, fade_in=0.003, fade_out=0.02,
        hp_hz=120, norm_peak=0.80, mono_center=True,
    )
    place(foley, T["arch"] + 0.02, arch_whoosh, pan=0.05, gain=0.30)
    place(foley, T["arch"] + 0.07, arch_pop, pan=0.05, gain=0.34)

    # 3× & 60% standee badges pop up (3.52s, 3.68s)
    for i, pan in enumerate([-0.42, 0.42]):
        t0 = T["speedBadges"] + i * T["badgeStep"]
        flick = clip(
            "fs_84322_flipCard-wav.mp3",
            0.34, 0.64,
            speed=1.12 + i * 0.10, fade_in=0.006, fade_out=0.03,
            hp_hz=260, norm_peak=0.80, mono_center=True,
        )
        pop_in = clip(
            "fs_824189_Pop-in-sfx.mp3",
            0.125, 0.23,
            speed=1.12 + i * 0.12, fade_in=0.003, fade_out=0.02,
            hp_hz=160, norm_peak=0.80, mono_center=True,
        )
        place(foley, t0 + 0.02, flick, pan=pan, gain=0.26)
        place(foley, t0 + 0.05, pop_in, pan=pan, gain=0.34)

    # =====================================================================
    # BEAT 3 · 1M Context Accordion rises & unfolds + 4 close-up card drops
    # =====================================================================
    acc_rise = clip(
        "fs_614081_Opening-a-book.mp3",
        0.10, 0.48,
        speed=1.12, fade_in=0.01, fade_out=0.04,
        hp_hz=140, norm_peak=0.80, mono_center=True,
    )
    acc_thud = clip(
        "fs_653370_DullThud-wav.mp3",
        0.00, 0.24,
        speed=0.95, fade_in=0.004, fade_out=0.04,
        hp_hz=60, lp_hz=1600, norm_peak=0.80, mono_center=True,
    )
    place(foley, T["accRise"] + 0.02, acc_rise, pan=-0.28, gain=0.40)
    place(foley, T["accRise"] + 0.06, acc_thud, pan=-0.28, gain=0.22)

    # Zig-zag stiff printed paper accordion unfolding (5.12s -> 5.72s)
    acc_rustle = clip(
        "fs_211246_PageRustle.mp3",
        0.42, 1.06,
        speed=1.02, fade_in=0.025, fade_out=0.06,
        hp_hz=220, norm_peak=0.80,
    )
    place(foley, T["accOpen"][0], acc_rustle, pan=0.0, gain=0.52)
    for k in range(3):
        fold = clip(
            "fs_68224_paper_double-wav.mp3",
            0.26 + k * 0.22, 0.48 + k * 0.22,
            speed=1.00 + k * 0.08, fade_in=0.01, fade_out=0.03,
            hp_hz=280, norm_peak=0.80, mono_center=True,
        )
        place(foley, T["accOpen"][0] + 0.06 + k * 0.19, fold, pan=-0.32 + k * 0.32, gain=0.38)

    # 4 close-up capability cards drop into slots & 3D paper standees pop up (close-up camera!)
    for i in range(4):
        t0 = T["eraIn"] + i * T["eraStep"]
        pan = -0.45 + i * 0.30
        slide_in = clip(
            "fs_156926_pgTurn-wav.mp3",
            0.03, 0.28,
            speed=1.06 + i * 0.05, fade_in=0.01, fade_out=0.04,
            hp_hz=260, norm_peak=0.80, mono_center=True,
        )
        card_snap = clip(
            "fs_84322_flipCard-wav.mp3",
            0.36, 0.62,
            speed=0.98 + i * 0.06, fade_in=0.005, fade_out=0.03,
            hp_hz=240, norm_peak=0.82, mono_center=True,
        )
        prop_pop = clip(
            "fs_824189_Pop-in-sfx.mp3",
            0.125, 0.23,
            speed=0.96 + i * 0.07, fade_in=0.003, fade_out=0.02,
            hp_hz=150, norm_peak=0.82, mono_center=True,
        )
        wood_tap = clip(
            "fs_54407_Metronome-Tap-wav.mp3",
            0.00, 0.055,
            speed=0.92 + i * 0.08, fade_in=0.001, fade_out=0.012,
            hp_hz=220, norm_peak=0.80, mono_center=True,
        )
        place(foley, t0, slide_in, pan=pan, gain=0.40)
        place(foley, t0 + 0.15, card_snap, pan=pan, gain=0.40)
        place(foley, t0 + 0.17, prop_pop, pan=pan, gain=0.40)
        place(foley, t0 + 0.17, wood_tap, pan=pan, gain=0.26)

    # =====================================================================
    # BEAT 4 · 6-slat venetian blind Neon flip + Star Lantern + Neon Ignition
    # =====================================================================
    for i in range(4):
        pan = -0.45 + i * 0.30
        for k in range(6):
            ts = T["slats"] + i * T["slatStep"] + k * T["slatLag"] + 0.05
            slat_flip = clip(
                "fs_84322_flipCard-wav.mp3",
                0.45, 0.56,
                speed=1.18 + k * 0.05 + i * 0.03, fade_in=0.003, fade_out=0.02,
                hp_hz=450, norm_peak=0.80, mono_center=True,
            )
            slat_tick = clip(
                "fs_478197_Click_1-wav.mp3",
                0.00, 0.03,
                speed=1.05 + k * 0.07 + i * 0.04, fade_in=0.001, fade_out=0.006,
                hp_hz=500, norm_peak=0.80, mono_center=True,
            )
            place(foley, ts, slat_flip, pan=pan, gain=0.28)
            place(foley, ts + 0.01, slat_tick, pan=pan, gain=0.19)

        # Glowing neon badge pops above the flipped panel
        nb_t = T["slats"] + i * T["slatStep"] + 0.24
        nb_click = clip(
            "fs_528561_Soft-UI-Button-Click.mp3",
            0.00, 0.12,
            speed=1.06 + i * 0.08, fade_in=0.002, fade_out=0.025,
            hp_hz=260, norm_peak=0.80, mono_center=True,
        )
        nb_pop = clip(
            "fs_824189_Pop-in-sfx.mp3",
            0.125, 0.22,
            speed=1.22 + i * 0.06, fade_in=0.003, fade_out=0.018,
            hp_hz=200, norm_peak=0.80, mono_center=True,
        )
        place(foley, nb_t, nb_click, pan=pan, gain=0.32)
        place(foley, nb_t + 0.01, nb_pop, pan=pan, gain=0.26)

    # HERO MOMENT · Real Neon Tube Flicker Ignition + Electric Bloom + Star Lantern Rise
    neon_flicker = clip(
        "fs_500693_Neon-Tube-Light-Flickering.mp3",
        0.15, 1.75,
        speed=1.0, fade_in=0.015, fade_out=0.35,
        hp_hz=110, lp_hz=8500, norm_peak=0.85,
    )
    neon_hum = clip(
        "fs_118340_JM_NOIZ_Buzz-01-Neon-Light-wav.mp3",
        0.25, 2.75,
        speed=1.0, fade_in=0.35, fade_out=0.75,
        hp_hz=100, lp_hz=4200, norm_peak=0.70,
    )
    elec_whoosh = clip(
        "fs_71852_digital_whoosh_soft-wav.mp3",
        0.05, 0.80,
        speed=0.95, fade_in=0.025, fade_out=0.14,
        hp_hz=60, lp_hz=6500, norm_peak=0.85,
    )
    place(foley, T["neonOn"][0], neon_flicker, pan=0.0, gain=0.40)
    place(foley, T["neonOn"][0] + 0.22, neon_hum, pan=0.0, gain=0.13)
    place(foley, T["neonOn"][0] + 0.04, elec_whoosh, pan=0.0, gain=0.36)

    # Towering Gemini Star Lantern pops up with weight (11.15s)
    star_whoosh = clip(
        "fs_701104_Whoosh-stereo-light-transition.mp3",
        0.26, 0.68,
        speed=0.92, fade_in=0.015, fade_out=0.07,
        hp_hz=140, norm_peak=0.85,
    )
    star_thud = clip(
        "fs_653370_DullThud-wav.mp3",
        0.00, 0.32,
        speed=0.76, fade_in=0.005, fade_out=0.06,
        hp_hz=40, lp_hz=1200, norm_peak=0.85, mono_center=True,
    )
    place(foley, T["starRise"] + 0.02, star_whoosh, pan=0.0, gain=0.38)
    place(foley, T["starRise"] + 0.08, star_thud, pan=0.0, gain=0.34)

    # Playhead spark hops across the 4 neon panels (11.30, 11.54, 11.76, 11.98s)
    pt = T["play"]
    for k, d in enumerate(T["dwell"]):
        pan = -0.45 + k * 0.30
        tap = clip(
            "fs_54407_Metronome-Tap-wav.mp3",
            0.00, 0.055,
            speed=1.12 + k * 0.14, fade_in=0.001, fade_out=0.012,
            hp_hz=280, norm_peak=0.80, mono_center=True,
        )
        ping = clip(
            "fs_528561_Soft-UI-Button-Click.mp3",
            0.00, 0.10,
            speed=1.18 + k * 0.14, fade_in=0.001, fade_out=0.02,
            hp_hz=350, norm_peak=0.80, mono_center=True,
        )
        place(foley, pt, tap, pan=pan, gain=0.28)
        place(foley, pt, ping, pan=pan, gain=0.22)
        pt += d

    # =====================================================================
    # BEAT 5 · Checkmarks, Crowning GEMINI 4 NEON Banner & Crystal Sparkles
    # =====================================================================
    for i in range(3):
        t0 = T["checks"] + i * T["checkStep"]
        pan = (i - 1) * 0.38
        chk_ui = clip(
            "fs_528561_Soft-UI-Button-Click.mp3",
            0.00, 0.12,
            speed=1.02 + i * 0.13, fade_in=0.002, fade_out=0.02,
            hp_hz=260, norm_peak=0.82, mono_center=True,
        )
        chk_pop = clip(
            "fs_824189_Pop-in-sfx.mp3",
            0.125, 0.22,
            speed=1.14 + i * 0.12, fade_in=0.002, fade_out=0.018,
            hp_hz=220, norm_peak=0.80, mono_center=True,
        )
        place(foley, t0, chk_ui, pan=pan, gain=0.34)
        place(foley, t0 + 0.008, chk_pop, pan=pan, gain=0.24)

    # Crowning Banner rises & illuminates (12.88s)
    ban_whoosh = clip(
        "fs_701104_Whoosh-stereo-light-transition.mp3",
        0.26, 0.68,
        speed=0.98, fade_in=0.015, fade_out=0.07,
        hp_hz=150, norm_peak=0.85,
    )
    ban_paper = clip(
        "fs_397548_Page-Turn-01.mp3",
        0.04, 0.42,
        speed=0.95, fade_in=0.012, fade_out=0.05,
        hp_hz=220, norm_peak=0.80,
    )
    place(foley, T["bannerRise"] + 0.02, ban_whoosh, pan=0.0, gain=0.40)
    place(foley, T["bannerRise"] + 0.04, ban_paper, pan=0.0, gain=0.28)

    # Stereo L->R magical chime-tree glimmer right on the Hero Banner reveal!
    gleam = clip(
        "fs_351408_GLEAM-GLOW-SFX-CHIME-wav.mp3",
        1.38, 3.55,
        speed=1.0, fade_in=0.04, fade_out=0.35,
        hp_hz=600, norm_peak=0.85,
    )
    place(sweet, T["bannerRise"] - 0.10, gleam, pan=0.0, gain=0.20)

    # Floating crystal neon sparkles (13.10s+)
    twinkle = clip(
        "fs_639429_Crystal-Twinkle.mp3",
        0.17, 2.35,
        speed=1.02, fade_in=0.025, fade_out=0.40,
        hp_hz=750, norm_peak=0.85,
    )
    place(sweet, T["sparkles"] + 0.05, twinkle, pan=0.04, gain=0.18)

    # Put dry foley into a tight, unified studio tabletop room
    foley = tabletop_reverb(foley, wet=0.12, decay_s=0.32)
    # Sweeteners get a touch more airy shimmer space
    sweet = tabletop_reverb(sweet, wet=0.22, decay_s=0.65)
    return foley, sweet


def polish_music(music: np.ndarray, foley_env_src: np.ndarray) -> np.ndarray:
    """Subtle EQ clarity + gentle transient ducking so foley shines cleanly through the score."""
    # Remove sub-35Hz rumble
    m = fft_filter(music, hp_hz=38.0)

    # Gentle dynamic ducking driven by foley envelope (max -2.4 dB on big foley hits)
    mono_f = np.mean(np.abs(foley_env_src), axis=1)
    win = int(0.06 * SR)
    kernel = np.ones(win, dtype=np.float32) / win
    env = np.convolve(mono_f, kernel, mode="same")
    env_norm = np.clip(env / (float(np.percentile(env, 99.2)) + 1e-6), 0.0, 1.0)
    duck_gain = 1.0 - 0.24 * env_norm  # up to ~ -2.4 dB when foley peaks
    m *= duck_gain[:, None]
    return m


def apply_outro_fade(x: np.ndarray, fade_s: float = 0.55) -> np.ndarray:
    out = x.copy()
    start = int(round((DURATION - fade_s) * SR))
    n_fade = N - start
    if n_fade > 1:
        g = 0.5 + 0.5 * np.cos(np.linspace(0.0, math.pi, n_fade, dtype=np.float32))
        out[start:] *= g[:, None]
    return out


def main() -> None:
    # Preserve original synthesized musicbox score once so rebuilds are 100% idempotent
    base_music_path = AUDIO_DIR / "musicbox_orig.wav"
    music_path = AUDIO_DIR / "musicbox.wav"
    if not base_music_path.exists():
        shutil.copy2(music_path, base_music_path)

    music_raw = read_wav_stereo(base_music_path)
    foley, sweet = build_foley()

    # Combine foley + sweetening chimes into the foley stem, calibrated cleanly
    foley_all = foley + sweet
    foley_pk = float(np.max(np.abs(foley_all)))
    if foley_pk > 1e-6:
        foley_all *= db(-3.2) / foley_pk

    music_polished = polish_music(music_raw, foley_all)
    music_rms = float(np.sqrt(np.mean(music_polished**2)))
    if music_rms > 1e-6:
        music_polished *= db(-19.0) / music_rms

    foley_all = apply_outro_fade(foley_all, 0.55)
    music_polished = apply_outro_fade(music_polished, 0.55)

    mix = soft_limit(foley_all + music_polished, ceiling_db=-1.0)
    # Final safety peak check
    mp = float(np.max(np.abs(mix)))
    if mp > db(-1.0):
        mix *= db(-1.0) / mp

    write_wav_stereo(AUDIO_DIR / "foley.wav", foley_all)
    write_wav_stereo(AUDIO_DIR / "musicbox.wav", music_polished)
    write_wav_stereo(AUDIO_DIR / "mix.wav", mix)

    print(
        f"foley peak {peak_db(foley_all):.1f} dBFS (rms {rms_db(foley_all):.1f} dBFS) | "
        f"music rms {rms_db(music_polished):.1f} dBFS | "
        f"mix peak {peak_db(mix):.1f} dBFS (rms {rms_db(mix):.1f} dBFS)"
    )
    print(f"Wrote assets/audio/{{foley,musicbox,mix}}.wav ({DURATION:.1f}s, {SR} Hz)")


if __name__ == "__main__":
    main()
