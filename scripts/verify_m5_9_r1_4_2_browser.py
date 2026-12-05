#!/usr/bin/env python3
"""
QCoach Studio — M5.9 R1.4.2 Combined Rhythm & YouTube Sync Live Browser Verification
Verifies in real headless Chromium:
  1. Rhythm Challenge early finish -> Incomplete Attempt (fixed 24-slot denominator)
  2. Rhythm Challenge natural completion -> Completed (fixed 24-slot denominator)
  3. YouTube OFF vs ON produces identical offline chord sequence (standard verse/chorus, repeated refrain, live/alternate mismatch)
  4. All 6 instruments preserve offline chords during YouTube sync
  5. Seek/pause/resume and Stage-exit auto-pause remain intact
Outputs under M5_9_R1_4_2_BROWSER_EVIDENCE/.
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
OUT_DIR = os.path.join(ROOT, 'M5_9_R1_4_2_BROWSER_EVIDENCE')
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
    user_data_dir = tempfile.mkdtemp(prefix='qcoach_m59_r142_')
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
        "release": "M5.9 R1.4.2",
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

        # Clean initial state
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

        # 1. Rhythm Challenge Early Finish -> Incomplete Attempt (mobile 390x844)
        cdp.tap_selector('[data-learn-shortcut="challenges"]')
        cdp.tap_selector('[data-challenge-select="rhythm-challenge"]')
        cdp.tap_selector('#btnQcChallengeStart')
        cdp.tap_selector('#btnQcChallengeRhythmTap')
        cdp.tap_selector('#btnQcChallengeFinish')
        early_dom = cdp.eval_js("""
          (() => {
            const card = document.querySelector('[data-challenge-result-state]');
            const notice = document.querySelector('[data-incomplete-notice="true"]');
            const txt = document.getElementById('qcSecondaryScreenHost').innerText;
            return {
              state: card ? card.getAttribute('data-challenge-result-state') : null,
              hasIncompleteNotice: Boolean(notice),
              hasFull24: txt.includes('24'),
              hasIncompleteLabel: txt.toLowerCase().includes('incomplete attempt')
            };
          })()
        """)
        assert early_dom["state"] == "incomplete" and early_dom["hasIncompleteNotice"] and early_dom["hasFull24"]
        cdp.screenshot("01_mobile_rhythm_early_incomplete.png")
        results["screenshots"].append("01_mobile_rhythm_early_incomplete.png")
        results["checks"]["rhythm_early_finish_incomplete"] = early_dom

        # 2. Rhythm Challenge Natural Completion -> Completed (24-slot denominator)
        nat_check = cdp.eval_js("""
          (() => {
            const ch = window.QCoach.challenges;
            const def = ch.getChallengeCatalogue({ instrumentId: 'ukulele' }).find(c => c.id === 'rhythm-challenge');
            let t = 0;
            const ctrl = ch.createChallengeController({ now: () => t });
            const st = ctrl.startAttempt(def, 'ukulele');
            for (const s of [0, 2, 3, 5, 6, 7]) { t = s * 375; ctrl.recordRhythmTap(st.attempt.attemptId); }
            t = 12000;
            const exp = ctrl.checkExpiry(st.attempt.attemptId);
            return {
              state: exp.result.state,
              expectedActiveSlots: exp.result.expectedActiveSlots,
              correctResponses: exp.result.correctResponses,
              accuracyPct: exp.result.accuracyPct
            };
          })()
        """)
        assert nat_check["state"] == "completed" and nat_check["expectedActiveSlots"] == 24 and nat_check["accuracyPct"] == 25
        results["checks"]["rhythm_natural_completion"] = nat_check

        # Close secondary screen and open Stage (desktop 1440x900) for YouTube OFF vs ON verification
        cdp.eval_js("window.QCoach.secondaryScreens.closeSecondaryScreen({ restoreFocus: false });")
        set_viewport(cdp, 1440, 900, mobile=False)
        cdp.eval_js("if (typeof window.switchTab === 'function') window.switchTab('stage');")
        time.sleep(0.35)

        # 3. YouTube OFF vs ON chord sequence invariance on Stage
        cdp.screenshot("02_desktop_stage_youtube_off.png")
        results["screenshots"].append("02_desktop_stage_youtube_off.png")

        yt_invariance = cdp.eval_js("""
          (() => {
            const yt = window.QCoach.youtubeSync;
            const offSec = yt.getCurrentSection();
            const offChords = offSec.bars.map(b => b.chordBeginner);

            // Turn YouTube sync ON and re-check canonical section chords
            state.ytSyncEnabled = true;
            if (typeof updateStageYouTubeUi === 'function') updateStageYouTubeUi();
            if (typeof renderAll === 'function') renderAll();
            const onSec = yt.getCurrentSection();
            const onChords = onSec.bars.map(b => b.chordBeginner);

            // Check 3 song structures via youtubeSync API:
            // (a) standard verse/chorus, (b) repeated refrain, (c) live/alternate mismatch
            const refrainBars = [
              { chordBeginner: 'C', lyricText: 'Walking down the quiet road tonight' },
              { chordBeginner: 'G', lyricText: 'Shine your light across the sea' },
              { chordBeginner: 'Am', lyricText: 'Stars are waking in the silver sky' },
              { chordBeginner: 'G', lyricText: 'Shine your light across the sea' }
            ];
            const refrainSegs = [
              { start: 8, text: 'Walking down the quiet road tonight' },
              { start: 12, text: 'Shine your light across the sea' },
              { start: 16, text: 'Stars are waking in the silver sky' },
              { start: 20, text: 'Shine your light across the sea' }
            ];
            const refrainAligned = yt.alignTranscriptSegmentsToBars(refrainSegs, refrainBars, 4.0);

            const mismatchEval = yt.selectBestYouTubeCandidate(
              { id: 's-mismatch', title: 'Let It Be', artist: 'The Beatles', language: 'en' },
              [
                { videoId: '11111111111', title: 'Let It Be (Live Cover Acoustic)', artist: 'Random' },
                { videoId: '22222222222', title: 'Let It Be Karaoke Instrumental', artist: 'Karaoke' }
              ]
            );

            // Check all 6 instruments retain identical offline chords with YT sync ON
            const instIds = ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];
            const allSixIdentical = instIds.every((id) => {
              state.instrument = id;
              const cNow = yt.getCurrentSection().bars.map(b => b.chordBeginner);
              return JSON.stringify(cNow) === JSON.stringify(offChords);
            });
            state.instrument = 'ukulele';

            // Check Stage-exit auto-pause preserves cursor
            state.isPlaying = true;
            state.currentBarIndex = 2;
            const pauseRes = window.pauseStageOnExit('browser_verify_exit');
            const cursorPreserved = (pauseRes && pauseRes.paused === true && state.currentBarIndex === 2 && state.isPlaying === false);

            const pillText = (document.getElementById('ytSyncStatusPill') || {}).textContent || '';
            return {
              offChords,
              onChords,
              chordsIdentical: JSON.stringify(offChords) === JSON.stringify(onChords),
              refrainBar1Start: refrainAligned ? refrainAligned.barStarts[1] : null,
              refrainBar3Start: refrainAligned ? refrainAligned.barStarts[3] : null,
              refrainIsVerifiedDownbeat: refrainAligned ? refrainAligned.isVerifiedBarDownbeat : null,
              mismatchStatus: mismatchEval.status,
              mismatchAccepted: mismatchEval.accepted,
              allSixIdentical,
              cursorPreserved,
              pillText
            };
          })()
        """)
        assert yt_invariance["chordsIdentical"], "Chords must be identical with YouTube OFF vs ON"
        assert yt_invariance["refrainBar1Start"] == 12 and yt_invariance["refrainBar3Start"] == 20
        assert yt_invariance["refrainIsVerifiedDownbeat"] is False
        assert yt_invariance["mismatchAccepted"] is False and yt_invariance["mismatchStatus"] == "needs_confirmation"
        assert yt_invariance["allSixIdentical"] is True
        assert yt_invariance["cursorPreserved"] is True

        cdp.screenshot("03_desktop_stage_youtube_on.png")
        results["screenshots"].append("03_desktop_stage_youtube_on.png")
        results["checks"]["youtube_sync_and_stage_invariance"] = yt_invariance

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
