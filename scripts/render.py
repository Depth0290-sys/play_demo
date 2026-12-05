import argparse
import base64
import functools
import http.server
import json
import os
import shutil
import socketserver
import subprocess
import sys
import tempfile
import threading
import time
import imageio_ffmpeg
import requests
import websocket

CHROME_EXE = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
WIDTH = 1080
HEIGHT = 1080
FPS = 30
DURATION = 16.0


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_server(root_dir):
    handler = functools.partial(QuietHandler, directory=root_dir)
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    th = threading.Thread(target=httpd.serve_forever, daemon=True)
    th.start()
    return httpd, port


class CDPClient:
    def __init__(self, ws_url):
        self.ws = websocket.create_connection(ws_url, timeout=30, http_no_proxy=["127.0.0.1", "localhost"])
        self.msg_id = 0

    def send(self, method, params=None):
        self.msg_id += 1
        cid = self.msg_id
        payload = {"id": cid, "method": method}
        if params:
            payload["params"] = params
        self.ws.send(json.dumps(payload))
        while True:
            raw = self.ws.recv()
            msg = json.loads(raw)
            if msg.get("id") == cid:
                if "error" in msg:
                    raise RuntimeError(f"CDP error in {method}: {msg['error']}")
                return msg.get("result", {})
            elif msg.get("method") == "Runtime.exceptionThrown":
                print("BROWSER EXCEPTION:", json.dumps(msg.get("params"), ensure_ascii=False), file=sys.stderr)
            elif msg.get("method") == "Runtime.consoleAPICalled":
                args = [a.get("value", a.get("description", "")) for a in msg["params"].get("args", [])]
                if msg["params"].get("type") in ("error", "warning"):
                    print("BROWSER CONSOLE:", msg["params"].get("type"), *args, file=sys.stderr)

    def eval_js(self, expr, await_promise=False):
        res = self.send("Runtime.evaluate", {
            "expression": expr,
            "returnByValue": True,
            "awaitPromise": await_promise,
        })
        if "exceptionDetails" in res:
            raise RuntimeError(f"JS exception: {res['exceptionDetails']}")
        return res.get("result", {}).get("value")

    def close(self):
        try:
            self.ws.close()
        except Exception:
            pass


def launch_chrome(port):
    td = tempfile.mkdtemp(prefix="chrome_popup_")
    args = [
        CHROME_EXE,
        "--headless=new",
        f"--remote-debugging-port={port}",
        f"--user-data-dir={td}",
        f"--window-size={WIDTH},{HEIGHT}",
        "--force-device-scale-factor=1",
        "--hide-scrollbars",
        "--no-sandbox",
        "--no-proxy-server",
        "--disable-background-timer-throttling",
        "--disable-renderer-backgrounding",
        "--use-gl=angle",
        "--use-angle=d3d11",
        "--ignore-gpu-blocklist",
        "--autoplay-policy=no-user-gesture-required",
        "about:blank",
    ]
    proc = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    sess = requests.Session()
    sess.trust_env = False
    ws_url = None
    for _ in range(50):
        try:
            r = sess.get(f"http://127.0.0.1:{port}/json", timeout=2)
            if r.status_code == 200:
                tabs = r.json()
                for tab in tabs:
                    if tab.get("type") == "page" and tab.get("webSocketDebuggerUrl"):
                        ws_url = tab["webSocketDebuggerUrl"]
                        break
                if ws_url:
                    break
        except Exception:
            pass
        time.sleep(0.15)
    if not ws_url:
        proc.terminate()
        shutil.rmtree(td, ignore_errors=True)
        raise RuntimeError("Failed to connect to headless Chrome CDP")
    return proc, td, ws_url


def open_stage(cdp, url):
    cdp.send("Page.enable")
    cdp.send("Runtime.enable")
    cdp.send("Emulation.setDeviceMetricsOverride", {
        "width": WIDTH,
        "height": HEIGHT,
        "deviceScaleFactor": 1,
        "mobile": False,
    })
    cdp.send("Page.navigate", {"url": url})
    for _ in range(120):
        ready = cdp.eval_js("Boolean(window.__isReady)")
        if ready:
            break
        time.sleep(0.15)
    else:
        raise RuntimeError("Timed out waiting for window.__isReady")
    # Verify WebGL context actually rendered
    info = cdp.eval_js("({w: document.getElementById('stage').width, h: document.getElementById('stage').height})")
    print("Stage ready:", info)


def capture_frame_png(cdp, t, cache=None):
    key = cdp.eval_js(f"window.__seek({t:.6f})")
    if cache is not None and key and key == cache.get("key"):
        return cache["png"]
    cdp.eval_js(
        "new Promise(r => requestAnimationFrame(() => r(true)))",
        await_promise=True,
    )
    res = cdp.send("Page.captureScreenshot", {"format": "png", "fromSurface": True})
    png = base64.b64decode(res["data"])
    if cache is not None:
        cache["key"] = key
        cache["png"] = png
    return png


def main():
    for k in ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy"):
        os.environ.pop(k, None)
    parser = argparse.ArgumentParser()
    parser.add_argument("--stills", action="store_true", help="Capture 7 keyframe stills for inspection")
    parser.add_argument("--out", default="renders/gemini-neon-popup-1080x1080.mp4", help="Output MP4 path")
    parser.add_argument("--cdp-port", type=int, default=9233)
    args = parser.parse_args()

    root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    httpd, http_port = start_server(root_dir)
    url = f"http://127.0.0.1:{http_port}/index.html?capture=1"
    proc, td, ws_url = launch_chrome(args.cdp_port)
    cdp = CDPClient(ws_url)

    try:
        open_stage(cdp, url)
        if args.stills:
            out_dir = os.path.join(root_dir, "renders", "stills")
            os.makedirs(out_dir, exist_ok=True)
            times = [4.05, 6.15, 7.00, 7.85, 8.68, 10.15, 14.80]
            for idx, t in enumerate(times, 1):
                png = capture_frame_png(cdp, t)
                p = os.path.join(out_dir, f"v2_kf_{idx}_t{t:.2f}.png")
                with open(p, "wb") as f:
                    f.write(png)
                print(f"Saved still {p} ({len(png)} bytes)")
        else:
            out_mp4 = os.path.join(root_dir, args.out)
            os.makedirs(os.path.dirname(out_mp4), exist_ok=True)
            audio_wav = os.path.join(root_dir, "assets", "audio", "mix.wav")
            ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
            total_frames = int(round(DURATION * FPS))
            cmd = [
                ffmpeg, "-y",
                "-f", "image2pipe",
                "-vcodec", "png",
                "-r", str(FPS),
                "-i", "-",
                "-i", audio_wav,
                "-c:v", "libx264",
                "-preset", "medium",
                "-crf", "17",
                "-pix_fmt", "yuv420p",
                "-c:a", "aac",
                "-b:a", "192k",
                "-movflags", "+faststart",
                "-shortest",
                out_mp4,
            ]
            ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)
            t0 = time.time()
            cache = {}
            unique_caps = 0
            for i in range(total_frames):
                t = i / FPS
                prev_key = cache.get("key")
                png = capture_frame_png(cdp, t, cache=cache)
                if cache.get("key") != prev_key:
                    unique_caps += 1
                ff.stdin.write(png)
                if (i + 1) % 30 == 0 or i + 1 == total_frames:
                    el = time.time() - t0
                    print(f"Rendered {i + 1}/{total_frames} frames ({unique_caps} unique, {(i + 1) / el:.1f} fps)", flush=True)
            ff.stdin.close()
            rc = ff.wait()
            if rc != 0:
                raise RuntimeError(f"ffmpeg exited with code {rc}")
            size_mb = os.path.getsize(out_mp4) / (1024 * 1024)
            print(f"SUCCESS: {out_mp4} ({size_mb:.2f} MB)")
    finally:
        cdp.close()
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        httpd.shutdown()
        shutil.rmtree(td, ignore_errors=True)


if __name__ == "__main__":
    main()
