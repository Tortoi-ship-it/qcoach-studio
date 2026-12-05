#!/usr/bin/env python3
"""
QCoach Studio — M5.9 R1.4 Live Browser Verification & Visual Evidence
Verifies real coordinate click/tap interaction for Guided Path, Skill Gym, and Challenges,
full Challenges attempt/result flow, truthful unavailable gating, and responsive screenshots
at 360x800, 390x844, 1024x768, and 1440x900 across Bright, Dark, and Light themes.
Outputs under M5_9_R1_4_BROWSER_EVIDENCE/.
"""
import base64
import json
import os
import re
import shutil
import socket
import struct
import subprocess
import tempfile
import time
import urllib.request
from datetime import datetime, timezone

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT_DIR = os.path.join(ROOT, 'M5_9_R1_4_BROWSER_EVIDENCE')
os.makedirs(OUT_DIR, exist_ok=True)


class SimpleCDPClient:
    def __init__(self, ws_url):
        rest = ws_url[5:]
        host_port, path = rest.split('/', 1)
        host, port = host_port.split(':')
        self.sock = socket.create_connection((host, int(port)), timeout=30)
        key = base64.b64encode(os.urandom(16)).decode('ascii')
        req = (
            f"GET /{path} HTTP/1.1\r\nHost: {host_port}\r\nUpgrade: websocket\r\n"
            f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n"
        )
        self.sock.sendall(req.encode('ascii'))
        resp = b''
        while b'\r\n\r\n' not in resp:
            resp += self.sock.recv(4096)
        self.buf = resp.split(b'\r\n\r\n', 1)[1]
        self.msg_id = 0
        self.console_errors = []
        self.exceptions = []

    def _recv_exact(self, n):
        while len(self.buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise EOFError("WS closed")
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def _send_frame(self, text):
        payload = text.encode('utf-8')
        mask = os.urandom(4)
        header = bytearray([0x81])
        length = len(payload)
        if length < 126:
            header.append(0x80 | length)
        elif length < 65536:
            header.append(0x80 | 126)
            header.extend(struct.pack('!H', length))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack('!Q', length))
        header.extend(mask)
        self.sock.sendall(bytes(header) + bytes(b ^ mask[i % 4] for i, b in enumerate(payload)))

    def _recv_frame(self):
        while True:
            b1, b2 = self._recv_exact(2)
            opcode = b1 & 0x0F
            length = b2 & 0x7F
            if length == 126:
                length = struct.unpack('!H', self._recv_exact(2))[0]
            elif length == 127:
                length = struct.unpack('!Q', self._recv_exact(8))[0]
            if b2 & 0x80:
                mask = self._recv_exact(4)
                data = bytes(b ^ mask[i % 4] for i, b in enumerate(self._recv_exact(length)))
            else:
                data = self._recv_exact(length)
            if opcode == 0x8:
                raise EOFError("WS close")
            if opcode == 0x9:
                continue
            if opcode == 0x1:
                return data.decode('utf-8', errors='replace')

    def call(self, method, params=None):
        self.msg_id += 1
        mid = self.msg_id
        self._send_frame(json.dumps({"id": mid, "method": method, "params": params or {}}))
        while True:
            msg = json.loads(self._recv_frame())
            if msg.get("id") == mid:
                if "error" in msg:
                    raise RuntimeError(f"CDP error {method}: {msg['error']}")
                return msg.get("result", {})
            ev = msg.get("method", "")
            if ev == "Runtime.consoleAPICalled":
                p = msg.get("params", {})
                if p.get("type") == "error":
                    self.console_errors.append(str(p.get("args", [])))
            elif ev == "Runtime.exceptionThrown":
                self.exceptions.append(str(msg.get("params", {})))

    def eval_js(self, expr):
        res = self.call("Runtime.evaluate", {"expression": expr, "returnByValue": True, "awaitPromise": True})
        if "exceptionDetails" in res:
            raise RuntimeError(f"JS exception: {res['exceptionDetails']}")
        return res.get("result", {}).get("value")

    def tap_selector(self, selector):
        rect = self.eval_js(f"""
          (() => {{
            const el = document.querySelector({json.dumps(selector)});
            if (!el) return null;
            el.scrollIntoView({{ block: 'center' }});
            const r = el.getBoundingClientRect();
            return {{ x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }};
          }})()
        """)
        assert rect is not None, f"Element not found for tap: {selector}"
        for et in ("mousePressed", "mouseReleased"):
            self.call("Input.dispatchMouseEvent", {
                "type": et, "x": rect["x"], "y": rect["y"], "button": "left", "clickCount": 1
            })
        time.sleep(0.25)

    def screenshot(self, filename):
        res = self.call("Page.captureScreenshot", {"format": "png"})
        raw = base64.b64decode(res["data"])
        out_path = os.path.join(OUT_DIR, filename)
        with open(out_path, "wb") as f:
            f.write(raw)
        return out_path

    def close(self):
        try:
            self.sock.close()
        except Exception:
            pass


def build_offline_inlined_html():
    with open(os.path.join(ROOT, 'index.html'), 'r', encoding='utf-8') as f:
        html = f.read()
    html = re.sub(r'<script[^>]+src=["\']https://[^"\']+["\'][^>]*>\s*</script>', '', html)
    html = re.sub(r'<link[^>]+href=["\']https://[^"\']+["\'][^>]*>', '', html)

    def inline_local_script(m):
        rel = m.group(1).lstrip('./')
        sp = os.path.join(ROOT, rel)
        with open(sp, 'r', encoding='utf-8') as sf:
            code = sf.read().replace('</script>', '<\\/script>')
        return f'<script data-inlined="{rel}">\n{code}\n</script>'

    html = re.sub(r'<script\s+src=["\'](\./src/[^"\']+)["\']></script>', inline_local_script, html)

    art_map = {}
    for inst in ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium']:
        png_p = os.path.join(ROOT, 'assets', 'instruments', f'{inst}.png')
        if os.path.exists(png_p):
            with open(png_p, 'rb') as pf:
                art_map[f'./assets/instruments/{inst}.png'] = 'data:image/png;base64,' + base64.b64encode(pf.read()).decode('ascii')

    shim = f'''<script>
(function(){{
  const ART_MAP = {json.dumps(art_map)};
  try {{ void window.localStorage; }} catch (_) {{
    const m = new Map();
    const s = {{
      getItem: k => m.has(String(k)) ? m.get(String(k)) : null,
      setItem: (k, v) => {{ m.set(String(k), String(v)); }},
      removeItem: k => {{ m.delete(String(k)); }},
      clear: () => {{ m.clear(); }},
      key: i => Array.from(m.keys())[i] || null,
      get length() {{ return m.size; }}
    }};
    Object.defineProperty(window, 'localStorage', {{ value: s, configurable: true }});
  }}
  const origSetAttr = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function(k, v) {{
    if (this.tagName === 'IMG' && String(k).toLowerCase() === 'src' && ART_MAP[String(v)]) {{
      return origSetAttr.call(this, k, ART_MAP[String(v)]);
    }}
    return origSetAttr.call(this, k, v);
  }};
  document.addEventListener('DOMContentLoaded', () => {{
    document.querySelectorAll('img[src]').forEach(img => {{
      const s = img.getAttribute('src');
      if (ART_MAP[s]) origSetAttr.call(img, 'src', ART_MAP[s]);
    }});
  }});
}})();
</script>'''
    html = html.replace('<head>', '<head>\n' + shim, 1)
    return html


def find_chromium():
    for cand in ['chromium', 'chromium-browser', 'google-chrome']:
        p = shutil.which(cand)
        if p:
            return p
    raise RuntimeError("Chromium binary not found")


def set_viewport(cdp, w, h, mobile=False):
    cdp.call("Emulation.setDeviceMetricsOverride", {
        "width": w, "height": h, "deviceScaleFactor": 2 if mobile else 1, "mobile": mobile
    })
    time.sleep(0.2)


def main():
    user_data_dir = tempfile.mkdtemp(prefix='qcoach_m59_r14_')
    chrome_bin = find_chromium()
    proc = subprocess.Popen(
        [
            chrome_bin, '--headless=new', '--no-sandbox', '--disable-gpu',
            '--disable-dev-shm-usage', '--no-proxy-server',
            '--remote-debugging-port=0', f'--user-data-dir={user_data_dir}', 'about:blank'
        ],
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True
    )
    ws_url = None
    debug_port = None
    deadline = time.time() + 20
    while time.time() < deadline:
        line = proc.stderr.readline()
        if 'DevTools listening on' in line:
            ws_url = line.split('DevTools listening on', 1)[1].strip()
            debug_port = int(ws_url.split(':')[2].split('/')[0])
            break
    if not ws_url:
        proc.kill()
        raise RuntimeError("Failed to start Chromium")

    page_ws = None
    for _ in range(25):
        targets = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{debug_port}/json/list").read().decode())
        pages = [t for t in targets if t.get('type') == 'page' and t.get('webSocketDebuggerUrl')]
        if pages:
            page_ws = pages[0]['webSocketDebuggerUrl']
            break
        time.sleep(0.2)
    if not page_ws:
        req = urllib.request.Request(f"http://127.0.0.1:{debug_port}/json/new?about:blank", method='PUT')
        page_ws = json.loads(urllib.request.urlopen(req).read().decode())['webSocketDebuggerUrl']

    cdp = SimpleCDPClient(page_ws)
    report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "milestone": "M5.9 R1.4",
        "checks": {},
        "screenshots": [],
        "consoleErrors": [],
        "exceptions": []
    }
    try:
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        set_viewport(cdp, 1440, 900, mobile=False)
        frame_id = cdp.call("Page.getFrameTree")["frameTree"]["frame"]["id"]
        cdp.call("Page.setDocumentContent", {"frameId": frame_id, "html": build_offline_inlined_html()})
        for _ in range(40):
            if cdp.eval_js("Boolean(window.QCoach && window.QCoach.challenges && window.QCoach.secondaryScreens)"):
                break
            time.sleep(0.2)
        time.sleep(0.35)

        cdp.eval_js("""
          (() => {
            if (window.QCoach.secondaryScreens.getActiveSecondaryScreen()) {
              window.QCoach.secondaryScreens.closeSecondaryScreen({ restoreFocus: false });
            }
            window.QCoach.appearance.setPreference('bright');
            if (typeof switchTab === 'function') switchTab('learn');
            return true;
          })()
        """)
        time.sleep(0.25)

        # 1. Real coordinate tap tests on Desktop 1440x900 (Bright)
        cdp.screenshot("learn_desktop_1440x900_bright.png")
        report["screenshots"].append("learn_desktop_1440x900_bright.png")

        cdp.tap_selector('[data-learn-shortcut="guided-path"]')
        assert cdp.eval_js("window.QCoach.secondaryScreens.getActiveSecondaryScreen()?.screenId") == "guided-path"
        cdp.tap_selector('#btnQcSecondaryBack')
        assert cdp.eval_js("window.QCoach.secondaryScreens.getActiveSecondaryScreen()") is None

        cdp.tap_selector('[data-learn-shortcut="skill-gym"]')
        assert cdp.eval_js("window.QCoach.secondaryScreens.getActiveSecondaryScreen()?.screenId") == "skill-gym"
        cdp.tap_selector('#btnQcSecondaryBack')
        assert cdp.eval_js("window.QCoach.secondaryScreens.getActiveSecondaryScreen()") is None

        # 2. Real coordinate tap on Challenges -> Index -> 60-Second Chord Play -> Start -> 2 responses -> Finish -> Result
        cdp.tap_selector('[data-learn-shortcut="challenges"]')
        assert cdp.eval_js("window.QCoach.secondaryScreens.getActiveSecondaryScreen()?.screenId") == "challenges"
        cdp.screenshot("challenges_index_1440x900_bright.png")
        report["screenshots"].append("challenges_index_1440x900_bright.png")

        # Check unsupported Sight Reading on Ukulele shows explicit unavailable state
        cdp.tap_selector('[data-challenge-select="sight-reading-challenge"]')
        assert cdp.eval_js("Boolean(document.querySelector('[data-challenge-unavailable=\"true\"]'))") is True
        cdp.tap_selector('#btnQcChallengeBackToIndex')

        # Run 60-Second Chord Play attempt -> Result
        cdp.tap_selector('[data-challenge-select="chord-play-60s"]')
        cdp.tap_selector('#btnQcChallengeStart')
        assert cdp.eval_js("document.querySelector('[data-challenge-view]')?.getAttribute('data-challenge-view')") == "active"
        cdp.tap_selector('[data-challenge-correct="true"]')
        cdp.tap_selector('[data-challenge-correct="true"]')
        cdp.tap_selector('#btnQcChallengeFinish')
        res_state = cdp.eval_js("document.querySelector('[data-challenge-result-state]')?.getAttribute('data-challenge-result-state')")
        assert res_state == "completed"
        cdp.screenshot("challenges_result_1440x900_bright.png")
        report["screenshots"].append("challenges_result_1440x900_bright.png")
        cdp.tap_selector('#btnQcSecondaryBack')

        # 3. Tablet 1024x768 (Dark) & Mobile 390x844 (Light) & Mobile 360x800 (Dark)
        set_viewport(cdp, 1024, 768, mobile=False)
        cdp.eval_js("window.QCoach.appearance.setPreference('dark');")
        time.sleep(0.2)
        cdp.tap_selector('[data-learn-shortcut="challenges"]')
        cdp.screenshot("challenges_index_1024x768_dark.png")
        report["screenshots"].append("challenges_index_1024x768_dark.png")
        cdp.tap_selector('#btnQcSecondaryBack')

        set_viewport(cdp, 390, 844, mobile=True)
        cdp.eval_js("window.QCoach.appearance.setPreference('light');")
        time.sleep(0.2)
        cdp.tap_selector('[data-learn-shortcut="challenges"]')
        cdp.screenshot("challenges_index_390x844_light.png")
        report["screenshots"].append("challenges_index_390x844_light.png")
        cdp.tap_selector('#btnQcSecondaryBack')

        set_viewport(cdp, 360, 800, mobile=True)
        cdp.eval_js("window.QCoach.appearance.setPreference('dark'); window.scrollTo(0, 0);")
        time.sleep(0.25)
        r12_cta = cdp.eval_js("(() => { const b = document.getElementById('btnLearnPrimaryCta').getBoundingClientRect(); const n = document.getElementById('qcPrimaryNav').getBoundingClientRect(); return { ctaBottom: Math.round(b.bottom), navTop: Math.round(n.top) }; })()")
        assert r12_cta["ctaBottom"] < r12_cta["navTop"], f"Mobile 360x800 CTA check failed: {r12_cta}"
        cdp.screenshot("learn_mobile_360x800_dark.png")
        report["screenshots"].append("learn_mobile_360x800_dark.png")
        report["checks"]["mobile_360x800_cta"] = r12_cta

        report["consoleErrors"] = cdp.console_errors
        report["exceptions"] = cdp.exceptions
        assert len(cdp.console_errors) == 0, f"Console errors: {cdp.console_errors}"
        assert len(cdp.exceptions) == 0, f"Exceptions: {cdp.exceptions}"

        with open(os.path.join(OUT_DIR, 'm5_9_r1_4_browser_verification.json'), 'w', encoding='utf-8') as f:
            json.dump(report, f, indent=2)
        print("OK: M5.9 R1.4 live browser verification passed across 360x800, 390x844, 1024x768, 1440x900 with 0 errors and", len(report["screenshots"]), "screenshots.")
    finally:
        cdp.close()
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        shutil.rmtree(user_data_dir, ignore_errors=True)


if __name__ == '__main__':
    main()
