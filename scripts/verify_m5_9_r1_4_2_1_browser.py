#!/usr/bin/env python3
"""
QCoach Studio — M5.9 R1.4.2.1 YouTube Bar-Clock Separation Live Browser Verification
Exercises actual Stage bar-clock consumer (computeStageBarFromYouTubeTime), lyric overlay consumer
(resolveActiveLyricOverlayAtTime), manual bar seek (syncYouTubeToBar), honest UI status pill,
R1.4.2 Rhythm Challenge early-finish integrity, and Stage-exit auto-pause in real headless Chromium.
Outputs under R1_4_2_1_BROWSER_EVIDENCE/.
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
OUT_DIR = os.path.join(ROOT, 'R1_4_2_1_BROWSER_EVIDENCE')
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
    user_data_dir = tempfile.mkdtemp(prefix='qcoach_m59_r1421_')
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
        "release": "M5.9 R1.4.2.1",
        "checks": {},
        "screenshots": []
    }

    try:
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        set_viewport(cdp, 1440, 900, mobile=False)
        frame_tree = cdp.call("Page.getFrameTree")
        frame_id = frame_tree["frameTree"]["frame"]["id"]
        html = build_offline_inlined_html()
        cdp.call("Page.setDocumentContent", {"frameId": frame_id, "html": html})
        time.sleep(1.0)

        # Open Stage and verify bar-clock separation & manual seek behavior in live browser DOM
        cdp.eval_js("""
          (() => {
            if (window.QCoach && window.QCoach.secondaryScreens && window.QCoach.secondaryScreens.getActiveSecondaryScreen()) {
              window.QCoach.secondaryScreens.closeSecondaryScreen({ restoreFocus: false });
            }
            if (window.QCoach && window.QCoach.theme && typeof window.QCoach.theme.setThemePreference === 'function') {
              window.QCoach.theme.setThemePreference('bright');
            }
            if (typeof window.switchTab === 'function') window.switchTab('stage');
          })()
        """)
        time.sleep(0.35)

        stage_clock_audit = cdp.eval_js("""
          (() => {
            const yt = window.QCoach.youtubeSync;
            const song = getCurrentSong();
            const vid = extractYouTubeVideoId(song.youtubeUrl || '') || 'dQw4w9WgXcQ';
            if (!song.youtubeUrl) song.youtubeUrl = 'https://youtu.be/' + vid;
            const sec = yt.getCurrentSection();
            const offChords = sec.bars.map(b => b.chordBeginner);

            // Install spy ytPlayer to observe exact seekTo invocations
            const seeks = [];
            state.ytSyncEnabled = true;
            state.ytPlayerReady = true;
            state.ytLoadedVideoId = vid;
            state.ytPlayer = {
              cueVideoById: () => {},
              setPlaybackRate: () => {},
              mute: () => {},
              unMute: () => {},
              seekTo: (t, allow) => { seeks.push(t); },
              playVideo: () => {},
              pauseVideo: () => {}
            };

            // 1. Save lyric-only anchors set A (10s, 20s)
            yt.saveCachedYouTubeBarMap(vid, {
              mapType: 'lyric_anchors',
              lyricAnchors: [
                { barIdx: 0, startSec: 10.0, text: 'Lyric A0', score: 0.9 },
                { barIdx: 1, startSec: 20.0, text: 'Lyric A1', score: 0.9 }
              ],
              confidence: 0.9,
              coverage: 0.8
            }, song);
            const tlA = yt.getYouTubeBarTimeline(song, sec.bars);
            const barA_at15 = yt.computeStageBarFromYouTubeTime(15.0, tlA, 0, true);
            const lyrA_at15 = yt.resolveActiveLyricOverlayAtTime(15.0, tlA);

            // Manual bar seek with lyric-only anchors -> MUST NOT call seekTo!
            const seekLyricOnly = yt.syncYouTubeToBar(1, false);
            const seekCountAfterLyricOnly = seeks.length;

            // Update Stage UI and capture honest pill text
            yt.updateStageYouTubeUi();
            const pillTextLyricOnly = (document.getElementById('ytSyncStatusPill') || {}).textContent || '';

            // 2. Replace with materially different lyric-only anchors set B (35s, 55s)
            yt.saveCachedYouTubeBarMap(vid, {
              mapType: 'lyric_anchors',
              lyricAnchors: [
                { barIdx: 0, startSec: 35.0, text: 'Lyric B0', score: 0.9 },
                { barIdx: 1, startSec: 55.0, text: 'Lyric B1', score: 0.9 }
              ],
              confidence: 0.9,
              coverage: 0.8
            }, song);
            const tlB = yt.getYouTubeBarTimeline(song, sec.bars);
            const barB_at15 = yt.computeStageBarFromYouTubeTime(15.0, tlB, 0, true);
            const lyrB_at15 = yt.resolveActiveLyricOverlayAtTime(15.0, tlB);

            // 3. Now add independently verified bar anchors -> MUST drive clock & seekTo
            yt.saveCachedYouTubeBarMap(vid, {
              mapType: 'verified_bar_anchors',
              verifiedBarAnchors: [3.0, 6.5, 10.0, 13.5],
              confidence: 0.98,
              coverage: 1.0
            }, song);
            const tlVer = yt.getYouTubeBarTimeline(song, sec.bars);
            const seekVerified = yt.syncYouTubeToBar(2, false);

            // Restore lyric-only state for visual screenshot of honest estimated status pill
            localStorage.removeItem(yt.buildYouTubeBarMapCacheKey(vid, song));
            yt.saveCachedYouTubeBarMap(vid, {
              mapType: 'lyric_anchors',
              lyricAnchors: [
                { barIdx: 0, startSec: 10.0, text: 'Lyric A0', score: 0.9 },
                { barIdx: 1, startSec: 20.0, text: 'Lyric A1', score: 0.9 }
              ],
              confidence: 0.9,
              coverage: 0.8
            }, song);
            yt.updateStageYouTubeUi();

            // Verify Stage-exit auto-pause intact
            state.isPlaying = true;
            state.currentBarIndex = 3;
            const pauseRes = window.pauseStageOnExit('r1421_verify');

            return {
              chordsIdentical: JSON.stringify(offChords) === JSON.stringify(yt.getCurrentSection().bars.map(b => b.chordBeginner)),
              barClockStartsIdenticalBetweenLyricSets: JSON.stringify(tlA.barClockStarts) === JSON.stringify(tlB.barClockStarts),
              barIdxIdenticalAt15s: barA_at15.computedBarIdx === barB_at15.computedBarIdx,
              lyricOverlayChangedAt15s: (lyrA_at15 && lyrA_at15.barIdx === 0) && (lyrB_at15 === null),
              seekLyricOnlySought: seekLyricOnly.sought,
              seekCountAfterLyricOnly,
              pillTextLyricOnly,
              verifiedSeekSought: seekVerified.sought,
              verifiedSeekTargetSec: seekVerified.targetSec,
              seeksRecorded: seeks,
              stageExitAutoPaused: Boolean(pauseRes && pauseRes.paused && state.currentBarIndex === 3 && !state.isPlaying)
            };
          })()
        """)

        assert stage_clock_audit["chordsIdentical"] is True
        assert stage_clock_audit["barClockStartsIdenticalBetweenLyricSets"] is True
        assert stage_clock_audit["barIdxIdenticalAt15s"] is True
        assert stage_clock_audit["lyricOverlayChangedAt15s"] is True
        assert stage_clock_audit["seekLyricOnlySought"] is False
        assert stage_clock_audit["seekCountAfterLyricOnly"] == 0
        assert "Timing estimated from tempo" in stage_clock_audit["pillTextLyricOnly"]
        assert stage_clock_audit["verifiedSeekSought"] is True and stage_clock_audit["verifiedSeekTargetSec"] == 10.0
        assert stage_clock_audit["stageExitAutoPaused"] is True

        cdp.screenshot("01_desktop_stage_estimated_lyrics_aligned.png")
        results["screenshots"].append("01_desktop_stage_estimated_lyrics_aligned.png")
        results["checks"]["stage_bar_clock_and_seek_separation"] = stage_clock_audit

        # Verify R1.4.2 Rhythm early-finish remains intact on mobile 390x844
        set_viewport(cdp, 390, 844, mobile=True)
        cdp.eval_js("if (typeof window.switchTab === 'function') window.switchTab('learn');")
        time.sleep(0.25)
        cdp.tap_selector('[data-learn-shortcut="challenges"]')
        cdp.tap_selector('[data-challenge-select="rhythm-challenge"]')
        cdp.tap_selector('#btnQcChallengeStart')
        cdp.tap_selector('#btnQcChallengeFinish')
        rhythm_early = cdp.eval_js("""
          (() => {
            const card = document.querySelector('[data-challenge-result-state]');
            return { state: card ? card.getAttribute('data-challenge-result-state') : null };
          })()
        """)
        assert rhythm_early["state"] == "incomplete"
        cdp.screenshot("02_mobile_rhythm_early_incomplete.png")
        results["screenshots"].append("02_mobile_rhythm_early_incomplete.png")
        results["checks"]["rhythm_early_finish_regression"] = rhythm_early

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
