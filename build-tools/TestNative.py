"""Smoke-test the native Unity Web build with ChromeDriver and Python 3.9+.

    python build-tools/TestNative.py
    python build-tools/TestNative.py --url https://nonamefaces.github.io/pages-test/unity/

Chrome and a matching chromedriver must be installed. No account or Python
dependencies are needed. The test uses a disposable browser profile, suppresses
Supabase traffic, never submits data and treats the lightweight preview as a failure.
"""

import argparse
import contextlib
import functools
import gzip
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import threading
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import ProxyHandler, Request, build_opener


class BuildHandler(SimpleHTTPRequestHandler):
    extensions_map = dict(SimpleHTTPRequestHandler.extensions_map,
                          **{".wasm": "application/wasm", ".data": "application/octet-stream"})

    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header("Content-Security-Policy", "connect-src 'self' blob: data:")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


@contextlib.contextmanager
def target(url):
    if url:
        u = urlsplit(url)
        if u.scheme != "https" or not u.hostname or u.username or u.password or u.query or u.fragment:
            raise ValueError("--url must be an HTTPS website directory without credentials or parameters")
        yield url.rstrip("/") + "/"
        return
    root = Path(__file__).resolve().parents[1] / "unity"
    manifest = (root / "player.js").read_text(encoding="utf-8-sig")
    code = "Build/Beacon.wasm.gz" if ".wasm.gz" in manifest else "Build/Beacon.wasm"
    for name in ("index.html", "player.js", "Build/Beacon.loader.js", "Build/Beacon.data",
                 "Build/Beacon.framework.js", code):
        if not (root / name).is_file() or not (root / name).stat().st_size:
            raise RuntimeError(f"Missing native player file unity/{name}. Run Lighthouse > Build Web player first.")
    with (gzip.open if code.endswith(".gz") else open)(root / code, "rb") as wasm:
        if wasm.read(4) != b"\0asm":
            raise RuntimeError("Build/Beacon.wasm is not an uncompressed WebAssembly module")
    handler = functools.partial(BuildHandler, directory=str(root))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        worker = threading.Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/"
        finally:
            server.shutdown()
            worker.join()


@contextlib.contextmanager
def webdriver(timeout):
    exe = shutil.which("chromedriver")
    if not exe:
        raise RuntimeError("A Chrome-compatible chromedriver must be on PATH")
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    endpoint = f"http://127.0.0.1:{port}"
    client = build_opener(ProxyHandler({}))  # Only the loopback WebDriver transport.
    session = ""

    def command(path, data=None, method=None):
        body = json.dumps(data).encode() if data is not None else None
        req = Request(endpoint + session + path, body, {"Content-Type": "application/json"}, method=method)
        try:
            with client.open(req, timeout=timeout+5) as response:
                return json.load(response)["value"]
        except HTTPError as error:
            detail = json.loads(error.read()).get("value", {})
            raise RuntimeError(f"ChromeDriver {path} HTTP {error.code} ({detail.get('error', 'failed')})") from None

    driver = subprocess.Popen([exe, f"--port={port}"], stdout=subprocess.DEVNULL)
    try:
        for _ in range(100):
            if driver.poll() is not None:
                raise RuntimeError("ChromeDriver stopped before accepting a session")
            try:
                if command("/status")["ready"]:
                    break
            except URLError:
                time.sleep(.1)
        else:
            raise RuntimeError("ChromeDriver was not ready within 10 seconds")
        caps = {"browserName": "chrome", "pageLoadStrategy": "eager",
                "goog:chromeOptions": {"args": [
                    "--headless=new", "--window-size=1024,800", "--force-device-scale-factor=1",
                    "--disable-background-networking", "--disable-sync",
                    "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}}
        session = "/session/" + command("/session", {"capabilities": {"alwaysMatch": caps}})["sessionId"]
        command("/timeouts", {"script": 15000, "pageLoad": timeout*1000})
        command("/goog/cdp/execute", {"cmd": "Network.enable", "params": {}})
        command("/goog/cdp/execute", {"cmd": "Network.setBlockedURLs",
                                      "params": {"urls": ["*://*.supabase.co/*"]}})
        yield command
    finally:
        try:
            if session:
                with contextlib.suppress(Exception):
                    command("", method="DELETE")
        finally:
            driver.terminate()
            try:
                driver.wait(timeout=5)
            except subprocess.TimeoutExpired:
                driver.kill()
                driver.wait()


def check(call, base, timeout):
    def js(source):
        return call("/execute/sync", {"script": source, "args": []})

    def wait(test, reason, seconds):
        stop = time.monotonic() + seconds
        while time.monotonic() < stop:
            result = test()
            if result:
                return result
            time.sleep(.3)
        raise RuntimeError(reason)

    def is_unity():
        state = js("""
          const engine = document.documentElement.dataset.renderer;
          if (new URL(location.href).searchParams.get('engine') === 'preview' || engine === 'webgl')
            return 'preview';
          if (engine === 'error') return 'error';
          if (document.readyState !== 'loading' && !window.BEACON_PLAYER) return 'missing';
          return engine || 'loading';
        """)
        if state == "preview":
            raise RuntimeError("Lightweight preview fallback detected. No native pass.")
        if state in ("missing", "error"):
            raise RuntimeError("Unity player manifest missing or startup failed")
        return state == "unity"

    call("/url", {"url": base + "?quality=1"})
    wait(is_unity, "Unity did not reach the beacon-ready handshake", timeout)
    missing = js("""
        const paths = new Set(performance.getEntriesByType('resource').map(r => new URL(r.name).pathname));
        return ['loader','frameworkUrl','dataUrl','codeUrl'].filter(k => {
          const p = window.BEACON_PLAYER[k];
          return !p || !paths.has(new URL(p,location.href).pathname);
        });
    """)
    if missing:
        raise RuntimeError("No Unity network evidence for " + ", ".join(missing))
    # Hide UI and overlays without changing canvas dimensions. Only the rendered
    # scene should be able to change the sky brightness when SetView is invoked.
    installed = js("""
        const frame = window.beaconFrame;
        if (typeof frame !== 'function' || !document.getElementById('view')) return false;
        window.__nativeFrames = 0;
        window.beaconFrame = () => { window.__nativeFrames++; frame(); };
        const style = document.createElement('style');
        style.textContent = '#stage > :not(#sea), #loading, #sea::after { visibility:hidden!important }' +
          '#sea,body {background:#111!important} #view {opacity:1!important;filter:none!important}';
        document.head.append(style);
        return true;
    """)
    if not installed:
        raise RuntimeError("Missing Unity frame callback or canvas")

    def sample():
        before = js("return window.__nativeFrames")
        wait(lambda: js("return window.__nativeFrames") >= before + 4,
             "C# Beacon.Update did not deliver four live frames", min(timeout, 30))
        # Screenshots work with preserveDrawingBuffer=false. Do not save or log them.
        sky = call("/execute/async", {"args": [call("/screenshot")], "script": """
          const done=arguments[1],img=new Image();
          img.onerror=()=>done(null);
          img.onload=()=>{
            const c=document.createElement('canvas'); c.width=48; c.height=24;
            const g=c.getContext('2d'), r=document.getElementById('view').getBoundingClientRect();
            const x=img.width/innerWidth, y=img.height/innerHeight;
            g.drawImage(img,(r.x+.06*r.width)*x,(r.y+.07*r.height)*y,
              .22*r.width*x,.15*r.height*y,0,0,c.width,c.height);
            const d=g.getImageData(0,0,c.width,c.height).data;
            let sum=0;
            for(let i=0;i<d.length;i+=4) sum+=d[i]*.21+d[i+1]*.72+d[i+2]*.07;
            done(Math.round(4*sum/d.length));
          };
          img.src='data:image/png;base64,'+arguments[0];
        """})
        if sky is None:
            raise RuntimeError("Unable to sample the Unity canvas")
        return sky

    # The scene callback can arrive before completion of Unity's startup fade.
    time.sleep(3.5)
    night = sample()
    js("document.getElementById('theme').click()")
    day = sample()
    js("document.getElementById('theme').click()")
    again = sample()
    if day - max(night, again) < 35 or abs(night - again) > 20:
        raise RuntimeError(f"SetView failed to change the rendered sky reversibly ({night}, {day}, {again})")
    sizes = []
    for tier in (0, 2, 1):
        before = js("return window.__nativeFrames")
        js(f"""document.querySelector('#levels [data-q="{tier}"]').click()""")
        wait(lambda: js("return window.__nativeFrames") >= before + 4,
             "The Unity player stopped after a quality change", min(timeout, 30))
        info = js("""
            const c = document.getElementById('view');
            const tier = +document.documentElement.dataset.tier;
            const button = document.querySelector('#levels [aria-pressed="true"]');
            const target = BeaconQuality.size(tier, c.clientWidth, c.clientHeight, devicePixelRatio, tier===2);
            return [tier, +button.dataset.q, c.width, c.height, ...target];
        """)
        if info[:2] != [tier,tier] or info[2:4] != info[4:] or min(info[2:4]) < 2:
            raise RuntimeError(f"Unexpected Web canvas size for tier {tier}: {info}")
        sizes.append('x'.join(map(str,info[2:4])))
    if not is_unity():
        raise RuntimeError("Unity renderer was lost during the test")
    frames = js("return window.__nativeFrames")
    print(f"PASS: native Unity, four player resources, {frames} C# frames, "
          f"visible night/day/night SetView changes ({night}/{day}/{again}), "
          f"low/high/medium canvas sizes {','.join(sizes)}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", help="HTTPS base URL instead of the local unity directory")
    parser.add_argument("--timeout", type=int, default=120, help="Unity startup timeout in seconds")
    args = parser.parse_args()
    try:
        with target(args.url) as site, webdriver(args.timeout) as browser:
            check(browser, site, args.timeout)
    except (RuntimeError, OSError, ValueError) as exc:
        sys.exit(f"FAIL: {exc}")
