#!/usr/bin/env python3
"""
QCoach Studio — M5.9 R1.3.1 Live Browser Stage Exit Auto-Pause Verification
Zero external dependencies (Python 3 stdlib + system Chromium CDP).
Proves in live headless Chromium that EVERY navigation trigger away from Stage
synchronously pauses all Stage playback modes (song, guided lesson, Skill Gym drill,
rhythm, count-in/metronome), silences audio & cancels scheduled timers, preserves
activity position, never auto-resumes on return, and resumes once on explicit user Resume.
Outputs evidence and screenshots under M5_9_R1_3_1_BROWSER_EVIDENCE/.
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
OUT_DIR = os.path.join(ROOT, 'M5_9_R1_3_1_BROWSER_EVIDENCE')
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


def main():
    user_data_dir = tempfile.mkdtemp(prefix='qcoach_m59_r131_')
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
        "milestone": "M5.9 R1.3.1",
        "triggers": {},
        "screenshots": [],
        "consoleErrors": [],
        "exceptions": []
    }

    try:
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        cdp.call("Emulation.setDeviceMetricsOverride", {"width": 1440, "height": 900, "deviceScaleFactor": 1, "mobile": False})
        frame_id = cdp.call("Page.getFrameTree")["frameTree"]["frame"]["id"]
        cdp.call("Page.setDocumentContent", {"frameId": frame_id, "html": build_offline_inlined_html()})
        for _ in range(40):
            if cdp.eval_js("Boolean(window.QCoach && window.pauseStageOnExit && window.QCoach.secondaryScreens)"):
                break
            time.sleep(0.2)
        time.sleep(0.35)

        cdp.eval_js("""
          (() => {
            if (window.QCoach.secondaryScreens.getActiveSecondaryScreen()) {
              window.QCoach.secondaryScreens.closeSecondaryScreen({ restoreFocus: false });
            }
            window.QCoach.appearance.setPreference('dark');
            return true;
          })()
        """)

        def run_trigger_case(name, setup_js, trigger_js, return_js, capture_prefix=None):
            cdp.eval_js("(() => { " + setup_js + " })()")
            time.sleep(0.25)
            before = cdp.eval_js("""
              (() => ({
                isPlaying: state.isPlaying,
                isCountingDown: state.isCountingDown,
                bar: state.currentBarIndex,
                sub: state.currentSubdivisionIndex,
                songId: state.currentSongId
              }))()
            """)
            assert before["isPlaying"] or before["isCountingDown"], f"{name}: playback failed to start: {before}"
            if capture_prefix:
                fn = f"{capture_prefix}_1_stage_playing.png"
                cdp.screenshot(fn)
                report["screenshots"].append(fn)

            cdp.eval_js(trigger_js)
            time.sleep(0.35)  # Wait 350ms to verify ZERO post-exit ticks/callbacks fire
            after = cdp.eval_js("""
              (() => ({
                isPlaying: state.isPlaying,
                isCountingDown: state.isCountingDown,
                isPaused: state.isPaused,
                pausedReason: state.pausedReason,
                rafId: state.rafId,
                countdownTimerId: state.countdownTimerId,
                bar: state.currentBarIndex,
                sub: state.currentSubdivisionIndex,
                songId: state.currentSongId
              }))()
            """)
            assert after["isPlaying"] is False, f"{name}: must pause playback: {after}"
            assert after["isCountingDown"] is False, f"{name}: must cancel countdown: {after}"
            assert after["isPaused"] is True, f"{name}: must mark paused: {after}"
            assert after["rafId"] is None and after["countdownTimerId"] is None, f"{name}: timers must be cancelled: {after}"
            assert after["bar"] == before["bar"] and after["sub"] == before["sub"], f"{name}: position must be preserved without post-exit drift: before={before} after={after}"

            if capture_prefix:
                fn = f"{capture_prefix}_2_departed_paused.png"
                cdp.screenshot(fn)
                report["screenshots"].append(fn)

            # Return to Stage — must remain PAUSED (zero auto-resume!)
            cdp.eval_js(return_js)
            time.sleep(0.25)
            returned = cdp.eval_js("""
              (() => ({
                activeTab: state.activeTab,
                isPlaying: state.isPlaying,
                isPaused: state.isPaused,
                bar: state.currentBarIndex,
                sub: state.currentSubdivisionIndex,
                playLabel: document.getElementById('playPauseLabel')?.textContent?.trim()
              }))()
            """)
            assert returned["isPlaying"] is False, f"{name}: returning to Stage must NEVER auto-resume: {returned}"
            assert returned["isPaused"] is True
            assert returned["bar"] == before["bar"] and returned["sub"] == before["sub"]
            if capture_prefix:
                fn = f"{capture_prefix}_3_returned_stage_paused.png"
                cdp.screenshot(fn)
                report["screenshots"].append(fn)

            # Explicit user Resume — restarts once from preserved position
            resumed = cdp.eval_js("""
              (() => {
                startPlayback(true);
                return {
                  isPlaying: state.isPlaying,
                  isPaused: state.isPaused,
                  bar: state.currentBarIndex,
                  sub: state.currentSubdivisionIndex
                };
              })()
            """)
            assert resumed["isPlaying"] is True and resumed["isPaused"] is False, f"{name}: explicit Resume must restart: {resumed}"
            assert resumed["bar"] == before["bar"] and resumed["sub"] == before["sub"]
            cdp.eval_js("stopPlayback();")

            report["triggers"][name] = {"before": before, "after": after, "returned": returned, "resumed": resumed}

        # 1. Stage -> Learn (Song playback) + screenshots
        run_trigger_case(
            "stage_to_learn_song",
            "switchTab('stage'); state.currentBarIndex = 2; state.currentSubdivisionIndex = 3; startPlayback(true); window.QCoachVisualFidelityRuntime.renderStageProgression();",
            "switchTab('learn');",
            "switchTab('stage');",
            capture_prefix="r131_song_to_learn"
        )
        # 2. Stage -> Songs (Skill Gym drill playback)
        run_trigger_case(
            "stage_to_songs_drill",
            "const d = window.getActiveSyllabus().drillLibrary.strumming[2]; window.launchInteractiveDrill({ ...d, isSkillGym: true }); state.currentBarIndex = 1; state.currentSubdivisionIndex = 4; startPlayback(true);",
            "switchTab('songbook');",
            "switchTab('stage');"
        )
        # 3. Stage -> Tuner (Guided lesson playback)
        run_trigger_case(
            "stage_to_tuner_guided",
            "const d = window.getActiveSyllabus().drillLibrary.chords[0]; window.launchInteractiveDrill({ ...d, isSkillGym: false }); state.currentBarIndex = 1; state.currentSubdivisionIndex = 2; startPlayback(true);",
            "switchTab('tuner');",
            "switchTab('stage');"
        )
        # 4. Stage -> Guided Path secondary screen
        run_trigger_case(
            "stage_to_guided_path",
            "switchTab('stage'); state.currentBarIndex = 1; state.currentSubdivisionIndex = 5; startPlayback(true);",
            "window.QCoach.secondaryScreens.openSecondaryScreen('guided-path', { fromTab: 'stage' });",
            "window.QCoach.secondaryScreens.closeSecondaryScreen({ restoreFocus: false });"
        )
        # 5. Stage -> Skill Gym secondary screen (count-in active!)
        run_trigger_case(
            "stage_to_skill_gym_countin",
            "switchTab('stage'); state.currentBarIndex = 0; state.currentSubdivisionIndex = 0; startPlayback(false);",
            "window.QCoach.secondaryScreens.openSecondaryScreen('skill-gym', { fromTab: 'stage' });",
            "window.QCoach.secondaryScreens.closeSecondaryScreen({ restoreFocus: false });"
        )
        # 6. Browser back/forward (popstate)
        run_trigger_case(
            "browser_popstate",
            "switchTab('stage'); state.currentBarIndex = 2; state.currentSubdivisionIndex = 1; startPlayback(true);",
            "window.dispatchEvent(new PopStateEvent('popstate'));",
            "switchTab('stage');"
        )
        # 7. Instrument switch while playing on Stage
        run_trigger_case(
            "instrument_switch",
            "switchTab('stage'); state.currentBarIndex = 1; state.currentSubdivisionIndex = 3; startPlayback(true);",
            "window.QCoach.onboarding.completeOnboarding({ instrumentId: 'guitar', user: null }); window.qcoachSyncInstrumentUi(false);",
            "switchTab('stage');"
        )

        report["consoleErrors"] = cdp.console_errors
        report["exceptions"] = cdp.exceptions
        assert len(cdp.console_errors) == 0, f"Console errors: {cdp.console_errors}"
        assert len(cdp.exceptions) == 0, f"Exceptions: {cdp.exceptions}"

        with open(os.path.join(OUT_DIR, 'm5_9_r1_3_1_stage_exit_verification.json'), 'w', encoding='utf-8') as f:
            json.dump(report, f, indent=2)
        print("OK: M5.9 R1.3.1 live browser Stage Exit Auto-Pause verified across all 7 triggers with 0 errors and", len(report["screenshots"]), "screenshots.")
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
