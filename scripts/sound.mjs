#!/usr/bin/env node
// sound.mjs — deterministic paper foley + music-box & neon-chime score for Gemini 4 Neon (15.0s).
// Reads timing directly from src/timeline.js so every sound locks to the exact picture frame.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { T, DURATION } from "../src/timeline.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SR = 48000, N = Math.ceil(DURATION * SR), TAU = Math.PI * 2;

let seed = 0x4e653130; // "Ne10"
const rand = () => {
  seed ^= seed << 13; seed >>>= 0;
  seed ^= seed >>> 17;
  seed ^= seed << 5; seed >>>= 0;
  return seed / 4294967296;
};
const nz = () => rand() * 2 - 1;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, u) => a + (b - a) * u;
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

class BQ {
  constructor(type = "bp", f = 1000, q = 1) { this.z1 = this.z2 = 0; this.set(type, f, q); }
  set(type, f, q) {
    f = clamp(f, 20, SR * 0.45); q = Math.max(0.1, q);
    const w = (TAU * f) / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q);
    let b0, b1, b2;
    if (type === "lp") { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; }
    else if (type === "hp") { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; }
    const a0 = 1 + al;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0;
    this.a1 = (-2 * c) / a0; this.a2 = (1 - al) / a0;
  }
  p(x) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
}

const stem = () => ({ L: new Float32Array(N), R: new Float32Array(N) });
const foley = stem(), music = stem();
const panLR = (p) => { const a = ((clamp(p, -1, 1) + 1) * Math.PI) / 4; return [Math.cos(a), Math.sin(a)]; };
function place(st, t0, buf, pan = 0, gain = 1) {
  const [gl, gr] = panLR(pan), s0 = Math.round(t0 * SR);
  for (let i = 0; i < buf.length; i++) {
    const k = s0 + i;
    if (k < 0 || k >= N) continue;
    st.L[k] += buf[i] * gl * gain;
    st.R[k] += buf[i] * gr * gain;
  }
}

// ---------------------------------------------------------------- foley synths
function paper({ dur = 0.28, f0 = 1600, f1 = 3000, q = 1.3, attack = 0.015, decay = 0.55, grit = 0.55, amp = 0.5 }) {
  const n = Math.max(1, Math.floor(dur * SR)), out = new Float32Array(n), bq = new BQ("bp", f0, q);
  let g = 1;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    if ((i & 31) === 0) { bq.set("bp", f0 * Math.pow(f1 / f0, u), q); g = 1 - grit + grit * rand() * 1.6; }
    const env = Math.min(1, i / (attack * SR + 1)) * Math.pow(1 - u, decay * 3);
    out[i] = bq.p(nz()) * env * g * amp * 3.1;
  }
  return out;
}
function thump({ dur = 0.28, f0 = 110, f1 = 48, amp = 0.5, drive = 1.8, noise = 0.25 }) {
  const n = Math.floor(dur * SR), out = new Float32Array(n), lp = new BQ("lp", 900, 0.7);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    ph += (TAU * f0 * Math.pow(f1 / f0, Math.min(1, u * 2.5))) / SR;
    const body = Math.tanh(Math.sin(ph) * drive) * Math.exp(-u * 6) * (1 - Math.exp(-i / 50));
    out[i] = (body + lp.p(nz()) * noise * Math.exp(-i / (0.012 * SR))) * amp;
  }
  return out;
}
function knock({ f = 240, amp = 0.45, decay = 0.06 }) {
  const n = Math.floor(0.22 * SR), out = new Float32Array(n);
  for (const [r, a] of [[1, 1], [2.3, 0.5], [3.9, 0.25]]) {
    let ph = rand() * TAU;
    const w = (TAU * f * r) / SR;
    for (let i = 0; i < n; i++) { ph += w; out[i] += Math.sin(ph) * a * Math.exp(-i / ((decay * SR) / r)); }
  }
  for (let i = 0; i < 180; i++) out[i] += nz() * 0.55 * Math.exp(-i / 36);
  for (let i = 0; i < n; i++) out[i] *= amp;
  return out;
}
function click({ f = 2600, amp = 0.3, decay = 0.01 }) {
  const n = Math.floor(0.05 * SR), out = new Float32Array(n), bq = new BQ("bp", f, 4.2);
  for (let i = 0; i < n; i++) out[i] = (bq.p(nz()) * 3 + Math.sin((TAU * f * 0.5 * i) / SR) * 0.3) * Math.exp(-i / (decay * SR)) * amp;
  return out;
}
function pop({ amp = 0.46, pitch = 1 }) {
  const a = paper({ dur: 0.09, f0: 950 * pitch, f1: 4200 * pitch, q: 1.4, attack: 0.004, decay: 0.3, grit: 0.3, amp: amp * 0.8 });
  const b = knock({ f: 340 * pitch, amp: amp * 0.52, decay: 0.03 });
  const out = new Float32Array(Math.max(a.length, b.length + 2200));
  a.forEach((v, i) => (out[i] += v));
  b.forEach((v, i) => (out[i + 2200] += v));
  return out;
}
function crackle({ dur = 0.8, density = 50, amp = 0.14 }) {
  const n = Math.floor(dur * SR), out = new Float32Array(n), hp = new BQ("hp", 1800, 0.7);
  for (let i = 0; i < n; i++) { const hit = rand() < density / SR ? (0.3 + rand()) : 0; out[i] = hp.p(hit * (rand() < 0.5 ? -1 : 1)) * amp; }
  return out;
}
// Neon gas-tube ignition buzz + warm electric bloom!
function neonIgnite({ dur = 1.0, amp = 0.28 }) {
  const n = Math.floor(dur * SR), out = new Float32Array(n), bp = new BQ("bp", 1200, 2.0);
  let p1 = 0, p2 = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    // Brief fluorescent tube flicker-click at start, then smooth warm 120Hz/240Hz harmonic hum + airy shimmer
    const flick = i < 0.14 * SR ? (rand() < 0.004 ? 1.8 : 0.25) : 1.0;
    p1 += (TAU * 120) / SR;
    p2 += (TAU * lerp(240, 480, Math.min(1, u * 1.4))) / SR;
    const hum = (Math.sin(p1) * 0.45 + Math.sin(p2) * 0.3 + Math.sin(p2 * 2) * 0.12) * flick;
    const spark = i < 0.22 * SR ? bp.p(nz()) * Math.exp(-i / (0.04 * SR)) * 1.4 : 0;
    const env = Math.min(1, i / (0.04 * SR)) * Math.pow(1 - u, 1.3);
    out[i] = (hum * 0.65 + spark) * env * amp;
  }
  return out;
}

// ---------------------------------------------------------------- music box + neon celesta
function tine(midi, { amp = 0.2, decay = 1.4, bright = 1, detune = 0 }) {
  const f = hz(midi) * Math.pow(2, detune / 1200);
  const dur = Math.min(3.8, decay * 2.5), n = Math.floor(dur * SR), out = new Float32Array(n);
  const parts = [
    [1, 1, decay],
    [2.0, 0.25 * bright, decay * 0.46],
    [3.0, 0.08 * bright, decay * 0.28],
    [5.9, 0.09 * bright, decay * 0.11],
    [9.2, 0.03 * bright, decay * 0.05],
  ];
  for (const [r, a, d] of parts) {
    const fr = f * r; if (fr > 16000) continue;
    const w = (TAU * fr) / SR; let ph = rand() * TAU;
    for (let i = 0; i < n; i++) { ph += w; out[i] += Math.sin(ph) * a * Math.exp(-i / (d * SR)); }
  }
  for (let i = 0; i < 80; i++) out[i] += nz() * 0.15 * Math.exp(-i / 14);
  for (let i = 0; i < n; i++) out[i] *= amp * Math.min(1, i / 36);
  return out;
}
function neonPad(midi, { dur = 2.6, amp = 0.06 }) {
  const f = hz(midi), n = Math.floor(dur * SR), out = new Float32Array(n);
  let p1 = rand() * TAU, p2 = rand() * TAU;
  const w1 = (TAU * f) / SR, w2 = (TAU * f * 1.003) / SR;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    p1 += w1; p2 += w2;
    const env = Math.sin(Math.PI * Math.pow(u, 0.65));
    out[i] = (Math.sin(p1) * 0.55 + Math.sin(p2) * 0.45 + Math.sin(p1 * 2) * 0.14) * env * amp;
  }
  return out;
}
const note = (t, midi, o = {}) => place(music, t, tine(midi, o), clamp((midi - 72) / 28, -0.55, 0.55), 1);

// ================================================================= FOLEY SCORE
const F = (t, buf, pan = 0, gain = 1) => place(foley, t, buf, pan, gain);

// Beat 1 · Tabs slide out → hardcover opens → tags fan & pop up
for (let i = 0; i < 3; i++) {
  F(T.tabsOut + i * T.tabStep, paper({ dur: 0.22, f0: 1500, f1: 2800, q: 2.0, amp: 0.22, grit: 0.9 }), (i - 1) * 0.35);
}
F(T.bookOpen, paper({ dur: 0.50, f0: 320, f1: 980, q: 0.8, amp: 0.35, grit: 0.35 }), 0);
F(T.bookOpen + 0.52, thump({ dur: 0.28, f0: 105, f1: 52, amp: 0.42 }), 0);
F(T.fan, paper({ dur: 0.34, f0: 1400, f1: 3500, q: 1.6, amp: 0.22, grit: 1 }), 0);
for (let i = 0; i < 3; i++) {
  F(T.tagsUp + i * T.tagStep + 0.08, pop({ amp: 0.28, pitch: 0.92 + i * 0.12 }), (i - 1) * 0.36);
}

// Pull-tab zips & clicks (Beats 2, 3, 4)
T.pull.forEach((t, i) => {
  F(t, paper({ dur: 0.22, f0: 1500, f1: 2700, q: 2.2, amp: 0.38, grit: 1 }), (i - 1) * 0.36);
  F(t + 0.20, click({ f: 2250 + i * 180, amp: 0.25 }), (i - 1) * 0.36);
});

// Beat 2 · World scroll, waves, speed arch & 3x/60% badges
F(T.scroll[0], paper({ dur: T.scroll[1] - T.scroll[0], f0: 900, f1: 1700, q: 0.9, amp: 0.24, grit: 0.6, decay: 0.2 }), 0);
F(T.scroll[0], crackle({ dur: T.scroll[1] - T.scroll[0], density: 58, amp: 0.11 }), 0);
F(T.waves + 0.08, pop({ amp: 0.32, pitch: 0.82 }), -0.1);
F(T.arch + 0.08, pop({ amp: 0.36, pitch: 0.94 }), 0.05);
F(T.speedBadges + 0.06, pop({ amp: 0.30, pitch: 1.15 }), -0.42);
F(T.speedBadges + T.badgeStep + 0.06, pop({ amp: 0.30, pitch: 1.25 }), 0.42);

// Beat 3 · 1M Context Accordion rises & unfolds, 4 cards & standee props
F(T.accRise + 0.06, pop({ amp: 0.34, pitch: 0.85 }), -0.3);
[0, 1, 2].forEach((k) => {
  F(T.accOpen[0] + 0.08 + k * 0.20, paper({ dur: 0.12, f0: 1000 + k * 320, f1: 2100 + k * 420, q: 1.4, amp: 0.30, decay: 0.35 }), -0.3 + k * 0.3);
});
for (let i = 0; i < 4; i++) {
  const t0 = T.eraIn + i * T.eraStep, pan = -0.45 + i * 0.3;
  F(t0, paper({ dur: 0.18, f0: 2400, f1: 1400, amp: 0.26 }), pan);
  F(t0 + 0.18, click({ f: 1600 + i * 120, amp: 0.18 }), pan);
  F(t0 + 0.18, pop({ amp: 0.28, pitch: 1.0 + i * 0.06 }), pan);
}

// Beat 4 · 6-slat venetian blind flip into Neon + Gemini Star Lantern + Neon ignition!
for (let i = 0; i < 4; i++) {
  const pan = -0.45 + i * 0.3;
  for (let k = 0; k < 6; k++) {
    F(T.slats + i * T.slatStep + k * T.slatLag + 0.07, click({ f: 2500 + k * 150, amp: 0.14, decay: 0.008 }), pan);
  }
  F(T.slats + i * T.slatStep + 0.26, pop({ amp: 0.18, pitch: 1.32 + i * 0.04 }), pan);
}
F(T.starRise + 0.06, pop({ amp: 0.42, pitch: 0.88 }), 0);
F(T.starRise + 0.08, thump({ dur: 0.35, f0: 95, f1: 42, amp: 0.42 }), 0);
F(T.neonOn[0], neonIgnite({ dur: 1.25, amp: 0.32 }), 0);

// Playhead spark hits across 4 panels
let pt = T.play;
T.dwell.forEach((d, k) => {
  F(pt, knock({ f: 640 + k * 60, amp: 0.24, decay: 0.035 }), -0.45 + k * 0.3);
  pt += d;
});

// Beat 5 · Checkmarks, Hero Banner pop, sparkles
for (let i = 0; i < 3; i++) {
  F(T.checks + i * T.checkStep, knock({ f: 740 + i * 110, amp: 0.18, decay: 0.025 }), (i - 1) * 0.36);
}
F(T.bannerRise + 0.06, pop({ amp: 0.38, pitch: 1.05 }), 0);
F(T.bannerRise + 0.08, paper({ dur: 0.38, f0: 600, f1: 2400, q: 0.8, amp: 0.26, decay: 0.35 }), 0);

// ================================================================= MUSIC-BOX & NEON CHIME SCORE
// Key of D major / B minor luminous pentatonic (bright, tactile, modern-craft!)
// Beat 1: three gentle tab notes + opening run
[62, 66, 69].forEach((m, i) => note(T.tabsOut + i * T.tabStep + 0.02, m, { amp: 0.13, decay: 1.2 }));
[62, 64, 66, 69, 71, 74].forEach((m, i) => note(T.bookOpen + 0.04 + i * 0.065, m, { amp: 0.10, decay: 1.1 }));
[66, 69, 74].forEach((m, i) => note(T.tagsUp + i * T.tagStep + 0.06, m, { amp: 0.14, decay: 1.4 }));

// Beats 2–4: pulsing music-box arpeggio gaining layers on each pull-tab!
const CHORDS = [
  { from: 2.30, arp: [62, 66, 69, 74], bass: 50, top: [78, 81] }, // Dmaj7
  { from: 3.60, arp: [59, 62, 66, 71], bass: 47, top: [74, 78] }, // Bm7
  { from: 4.85, arp: [55, 59, 62, 66], bass: 43, top: [74, 78] }, // Gmaj7 (Card 1-2 close-ups)
  { from: 7.05, arp: [57, 61, 64, 69], bass: 45, top: [76, 81] }, // A6 (Card 3-4 close-ups)
  { from: 9.25, arp: [62, 66, 69, 73], bass: 50, top: [78, 85] }, // Dmaj7 bright (Neon flip sweep)
  { from: 10.95, arp: [59, 62, 66, 73], bass: 47, top: [81, 86] }, // Bm9 (Star Lantern)
];
const chordAt = (t) => { let c = CHORDS[0]; for (const k of CHORDS) if (t >= k.from) c = k; return c; };
const STEP = 0.25;
let idx = 0;
for (let t = 2.35; t < 12.45; t += STEP, idx++) {
  const c = chordAt(t);
  note(t, c.arp[idx % 4], { amp: 0.095, decay: 1.05, bright: t >= T.pull[2] ? 1.25 : 0.95 });
  if (idx % 4 === 0) note(t, c.bass, { amp: 0.12, decay: 1.7, bright: 0.45 });
  if (t >= T.pull[1] && idx % 2 === 1) note(t, c.top[(idx >> 1) % 2], { amp: 0.072, decay: 0.95, bright: 1.15 });
}

// Neon ignition shimmer pad + playhead chime cascade
[50, 62, 66, 69, 73, 76].forEach((m, i) => place(music, T.neonOn[0] + i * 0.03, neonPad(m, { dur: 3.4, amp: 0.038 }), (i - 2.5) * 0.22));
let pt2 = T.play;
[81, 83, 85, 86].forEach((m, k) => {
  note(pt2, m, { amp: 0.10, decay: 0.9, bright: 1.4 });
  pt2 += T.dwell[k];
});

// Beat 5: Heroic closing Dmaj9 chord + sparkle run + gentle cadence
[50, 57, 62, 66, 69, 73, 76].forEach((m, i) => {
  note(T.bannerRise + i * 0.024, m, { amp: m < 60 ? 0.15 : 0.125, decay: 2.8, bright: m < 60 ? 0.5 : 1.2 });
});
[74, 76, 78, 81, 83, 86, 88, 90].forEach((m, i) => {
  note(T.sparkles + i * 0.055, m, { amp: 0.068, decay: 1.0, bright: 1.35 });
});
place(music, 12.9, neonPad(62, { dur: 2.8, amp: 0.042 }), -0.25);
place(music, 12.9, neonPad(69, { dur: 2.8, amp: 0.038 }), 0.25);
place(music, 12.9, neonPad(76, { dur: 2.8, amp: 0.032 }), 0);

// Final delicate 3-note cadence
note(14.35, 81, { amp: 0.10, decay: 1.3 });
note(14.68, 78, { amp: 0.095, decay: 1.3 });
note(15.02, 74, { amp: 0.13, decay: 2.4 });
note(15.02, 62, { amp: 0.09, decay: 2.4, bright: 0.5 });

// ================================================================= ROOM REVERB & MASTERING
function reverb(st, { wet = 0.25, size = 1, damp = 0.35, fb = 0.82 }) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((l) => Math.round(l * size));
  const aps = [556, 441, 341, 225].map((l) => Math.round(l * size));
  for (const [ch, off] of [["L", 0], ["R", 23]]) {
    const x = st[ch], y = new Float32Array(N);
    const cb = combs.map((l) => ({ b: new Float32Array(l + off), i: 0, f: 0 }));
    const ap = aps.map((l) => ({ b: new Float32Array(l + off), i: 0 }));
    for (let n = 0; n < N; n++) {
      let acc = 0;
      for (const c of cb) {
        const o = c.b[c.i];
        c.f = o * (1 - damp) + c.f * damp;
        c.b[c.i] = x[n] * 0.015 + c.f * fb;
        c.i = (c.i + 1) % c.b.length;
        acc += o;
      }
      for (const a of ap) {
        const bo = a.b[a.i];
        const o = -acc + bo;
        a.b[a.i] = acc + bo * 0.5;
        a.i = (a.i + 1) % a.b.length;
        acc = o;
      }
      y[n] = acc;
    }
    for (let n = 0; n < N; n++) x[n] += y[n] * wet * 8;
  }
}
reverb(music, { wet: 0.34, size: 1.15, damp: 0.28, fb: 0.84 });
reverb(foley, { wet: 0.08, size: 0.55, damp: 0.45, fb: 0.70 });

const peakOf = (st) => { let m = 0; for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(st.L[i]), Math.abs(st.R[i])); return m; };
const rmsOf = (st) => { let s = 0; for (let i = 0; i < N; i++) s += st.L[i] * st.L[i] + st.R[i] * st.R[i]; return Math.sqrt(s / (2 * N)); };
const scale = (st, g) => { for (let i = 0; i < N; i++) { st.L[i] *= g; st.R[i] *= g; } };
const db = (d) => Math.pow(10, d / 20), todb = (v) => (20 * Math.log10(Math.max(1e-9, v))).toFixed(1);

// Since this is a standalone promo film (no external voice-over), let the music box + neon score shine cleanly!
scale(foley, db(-4.5) / peakOf(foley));
scale(music, db(-18.5) / rmsOf(music));

// Smooth 0.55s outro fade
for (const st of [foley, music]) {
  const start = Math.round((DURATION - 0.55) * SR);
  for (let i = start; i < N; i++) {
    const g = 0.5 + 0.5 * Math.cos((Math.PI * (i / SR - (DURATION - 0.55))) / 0.55);
    st.L[i] *= g; st.R[i] *= g;
  }
}

const mix = stem();
for (let i = 0; i < N; i++) { mix.L[i] = foley.L[i] + music.L[i]; mix.R[i] = foley.R[i] + music.R[i]; }
const mp = peakOf(mix);
if (mp > db(-1.0)) scale(mix, db(-1.0) / mp);

function writeWav(file, st) {
  const bytes = 44 + N * 4, b = Buffer.alloc(bytes);
  b.write("RIFF", 0); b.writeUInt32LE(bytes - 8, 4); b.write("WAVE", 8); b.write("fmt ", 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(N * 4, 40);
  let o = 44;
  for (let i = 0; i < N; i++) {
    const d1 = (rand() - rand()) / 32768, d2 = (rand() - rand()) / 32768;
    b.writeInt16LE(Math.round(clamp(st.L[i] + d1, -1, 1) * 32767), o);
    b.writeInt16LE(Math.round(clamp(st.R[i] + d2, -1, 1) * 32767), o + 2);
    o += 4;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, b);
}

const out = path.join(ROOT, "assets", "audio");
writeWav(path.join(out, "foley.wav"), foley);
writeWav(path.join(out, "musicbox.wav"), music);
writeWav(path.join(out, "mix.wav"), mix);
console.log(`foley peak ${todb(peakOf(foley))} dBFS | music rms ${todb(rmsOf(music))} dBFS | mix peak ${todb(peakOf(mix))} dBFS`);
console.log(`wrote assets/audio/{foley,musicbox,mix}.wav (${DURATION}s, ${SR} Hz)`);
