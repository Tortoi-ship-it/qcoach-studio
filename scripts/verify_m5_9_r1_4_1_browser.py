#!/usr/bin/env python3
"""
QCoach Studio — M5.9 R1.4.1 Challenge Measurement Integrity Live Browser Verification
Captures mobile (390x844) and desktop (1440x900) evidence for Challenge flows (ready, active, result)
including Piano 5-line SVG Sight Reading (zero pre-answer hints), Rhythm canonical grid + pause/resume,
Skill Challenge self-reported badge, 60-Second Chord Identification, and Learn navigation.
Outputs under M5_9_R1_4_1_BROWSER_EVIDENCE/.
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
OUT_DIR = os.path.join(ROOT, 'M5_9_R1_4_1_BROWSER_EVIDENCE')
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
    user_data_dir = tempfile.mkdtemp(prefix='qcoach_m59_r141_')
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
    assert page_ws, "No page target found"

    cdp = SimpleCDPClient(page_ws)
    results = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "release": "M5.9 R1.4.1",
        "checks": {},
        "screenshots": []
    }

    try:
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        set_viewport(cdp, 390, 844, mobile=True)
        frame_tree = cdp.call("Page.getFrameTree")
        frame_id = frame_tree["frameTree"]["frame"]["id"]
        html = build_offline_inlined_html()
        cdp.call("Page.setDocumentContent", {"frameId": frame_id, "html": html})
        time.sleep(1.0)

        # Ensure Bright theme & Learn tab active, close any welcome modal
        cdp.eval_js("""
          (() => {
            if (window.QCoach && window.QCoach.secondaryScreens && window.QCoach.secondaryScreens.getActiveSecondaryScreen()) {
              window.QCoach.secondaryScreens.closeSecondaryScreen({ restoreFocus: false });
            }
            if (window.QCoach && window.QCoach.theme && typeof window.QCoach.theme.setThemePreference === 'function') {
              window.QCoach.theme.setThemePreference('bright');
            }
            if (typeof window.switchTab === 'function') window.switchTab('learn');
          })()
        """)
        time.sleep(0.3)

        # 1. Mobile Learn navigation + Challenges entry
        cdp.screenshot("01_mobile_learn_nav.png")
        results["screenshots"].append("01_mobile_learn_nav.png")

        cdp.tap_selector('[data-learn-shortcut="challenges"]')
        cdp.screenshot("02_mobile_challenges_index.png")
        results["screenshots"].append("02_mobile_challenges_index.png")

        # 2. Mobile 60-Second Chord Identification: Ready -> Active -> Result
        cdp.tap_selector('[data-challenge-select="chord-play-60s"]')
        chord_detail_text = cdp.eval_js("document.getElementById('qcSecondaryScreenHost').innerText")
        assert "60-Second Chord Identification" in chord_detail_text
        assert "selected answers" in chord_detail_text.lower()
        cdp.screenshot("03_mobile_chord_id_ready.png")
        results["screenshots"].append("03_mobile_chord_id_ready.png")

        cdp.tap_selector('#btnQcChallengeStart')
        cdp.screenshot("04_mobile_chord_id_active.png")
        results["screenshots"].append("04_mobile_chord_id_active.png")

        cdp.tap_selector('[data-challenge-choice][data-challenge-correct="true"]')
        cdp.tap_selector('#btnQcChallengeFinish')
        chord_res_text = cdp.eval_js("document.getElementById('qcSecondaryScreenHost').innerText")
        assert "Identification Response" in chord_res_text
        assert "Limitations:" in chord_res_text
        cdp.screenshot("05_mobile_chord_id_result.png")
        results["screenshots"].append("05_mobile_chord_id_result.png")
        results["checks"]["chord_identification_flow"] = True

        # 3. Mobile Rhythm Challenge: Canonical grid + Tap + Pause + Resume + Result
        cdp.tap_selector('#btnQcChallengeDoneIndex')
        cdp.tap_selector('[data-challenge-select="rhythm-challenge"]')
        cdp.tap_selector('#btnQcChallengeStart')
        cdp.tap_selector('#btnQcChallengeRhythmTap')
        cdp.tap_selector('#btnQcChallengePauseResume')
        paused_badge = cdp.eval_js("Boolean(document.querySelector('[data-challenge-paused=\"true\"]'))")
        assert paused_badge, "Pause badge must appear when Rhythm Challenge is paused"
        cdp.screenshot("06_mobile_rhythm_paused_active.png")
        results["screenshots"].append("06_mobile_rhythm_paused_active.png")

        cdp.tap_selector('#btnQcChallengePauseResume')
        cdp.tap_selector('#btnQcChallengeFinish')
        rhythm_res_text = cdp.eval_js("document.getElementById('qcSecondaryScreenHost').innerText")
        assert "expected active slots" in rhythm_res_text.lower()
        cdp.screenshot("07_mobile_rhythm_result.png")
        results["screenshots"].append("07_mobile_rhythm_result.png")
        results["checks"]["rhythm_canonical_pause_result"] = True

        # 4. Mobile Skill Challenge: Self-Reported Badge
        cdp.tap_selector('#btnQcChallengeDoneIndex')
        cdp.tap_selector('[data-challenge-select="skill-challenge"]')
        cdp.tap_selector('#btnQcChallengeStart')
        self_rep = cdp.eval_js("Boolean(document.querySelector('[data-self-reported-badge=\"true\"]'))")
        assert self_rep, "Self-reported badge must be visible on active Skill Challenge"
        cdp.screenshot("08_mobile_skill_self_reported_active.png")
        results["screenshots"].append("08_mobile_skill_self_reported_active.png")
        cdp.tap_selector('#btnQcChallengeCancelFooter')
        results["checks"]["skill_self_reported_badge"] = True

        # 5. Piano Sight Reading Challenge (Mobile & Desktop): 5-line SVG staff, zero pre-answer hints, post-answer reveal
        cdp.eval_js("""
          (() => {
            window.QCoach.secondaryScreens.closeSecondaryScreen({ restoreFocus: false });
            window.QCoach.secondaryScreens.openSecondaryScreen('challenges', {
              initialChallengeId: 'sight-reading-challenge',
              context: { instrumentId: 'piano', instrumentLabel: 'Piano' }
            });
          })()
        """)
        time.sleep(0.3)
        cdp.tap_selector('#btnQcChallengeStart')
        svg_audit = cdp.eval_js("""
          (() => {
            const box = document.querySelector('[data-staff-notation-container="true"]');
            const svg = box && box.querySelector('svg');
            const lines = svg ? svg.querySelectorAll('line[x1="20"]').length : 0;
            const clef = svg ? svg.getAttribute('data-staff-clef') : null;
            const postBefore = Boolean(document.querySelector('[data-sight-post-feedback="true"]'));
            const svgMarkup = svg ? svg.outerHTML : '';
            return { hasSvg: Boolean(svg), staffLines: lines, clef, postBefore, leaksC4: svgMarkup.includes('C4') };
          })()
        """)
        assert svg_audit["hasSvg"] and svg_audit["staffLines"] == 5 and svg_audit["clef"] == "treble"
        assert not svg_audit["postBefore"] and not svg_audit["leaksC4"]
        cdp.screenshot("09_mobile_sight_reading_piano_svg_active.png")
        results["screenshots"].append("09_mobile_sight_reading_piano_svg_active.png")
        results["checks"]["sight_reading_piano_svg_no_hints"] = svg_audit

        # Desktop (1440x900) view of Sight Reading active -> respond -> reveal -> finish -> result
        set_viewport(cdp, 1440, 900, mobile=False)
        cdp.screenshot("10_desktop_sight_reading_piano_svg_active.png")
        results["screenshots"].append("10_desktop_sight_reading_piano_svg_active.png")

        cdp.tap_selector('[data-challenge-choice][data-challenge-correct="true"]')
        post_after = cdp.eval_js("Boolean(document.querySelector('[data-sight-post-feedback=\"true\"]'))")
        assert post_after, "Answer reveal must appear only after response"
        results["checks"]["sight_reading_post_answer_reveal"] = True

        cdp.tap_selector('#btnQcChallengeFinish')
        cdp.screenshot("11_desktop_sight_reading_result.png")
        results["screenshots"].append("11_desktop_sight_reading_result.png")

        # Desktop Challenges Index + Learn Nav
        cdp.tap_selector('#btnQcChallengeDoneIndex')
        cdp.screenshot("12_desktop_challenges_index.png")
        results["screenshots"].append("12_desktop_challenges_index.png")

        results["console_errors"] = cdp.console_errors
        results["exceptions"] = cdp.exceptions
        assert len(cdp.console_errors) == 0, f"Console errors: {cdp.console_errors}"
        assert len(cdp.exceptions) == 0, f"JS exceptions: {cdp.exceptions}"
        results["status"] = "PASS"

        with open(os.path.join(OUT_DIR, "browser_verification_results.json"), "w", encoding="utf-8") as f:
            json.dump(results, f, indent=2)
        print(json.dumps(results, indent=2))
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
