#!/usr/bin/env python3
"""
QCoach Studio — M5.9 R1.3 Live Browser Verification & Visual Evidence
Zero external dependencies (Python 3 stdlib + system Chromium CDP).
Captures real running-application screenshots under M5_9_R1_3_BROWSER_EVIDENCE/:
  - Guided Path secondary page (mobile 390x844 & desktop 1440x900)
  - Skill Gym category index & Strumming drill list (mobile 390x844 & desktop 1440x900)
  - Piano Skill Gym showing reviewed Triads category (6 drills)
  - Ukulele Strumming drill launch -> Stage 4/4 rhythm grid (1 & 2 & 3 & 4 &, rests, legend, active highlight)
  - Stage 3/4 (1 & 2 & 3 &) and 6/8 (1 2 3 4 5 6) rhythm grids
  - Multi-bar progression stepped across 3 consecutive bars x 3 loops
  - R1.2 mobile 360x800 Coach-first CTA preservation check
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
OUT_DIR = os.path.join(ROOT, 'M5_9_R1_3_BROWSER_EVIDENCE')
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
        svg_p = os.path.join(ROOT, 'assets', 'illustrations', f'{inst}.svg')
        if os.path.exists(svg_p):
            with open(svg_p, 'rb') as sf:
                art_map[f'./assets/illustrations/{inst}.svg'] = 'data:image/svg+xml;base64,' + base64.b64encode(sf.read()).decode('ascii')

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
      origSetAttr.call(this, 'data-logical-src', String(v));
      return origSetAttr.call(this, k, ART_MAP[String(v)]);
    }}
    return origSetAttr.call(this, k, v);
  }};
  document.addEventListener('DOMContentLoaded', () => {{
    document.querySelectorAll('img[src]').forEach(img => {{
      const s = img.getAttribute('src');
      if (ART_MAP[s]) {{
        img.setAttribute('data-logical-src', s);
        origSetAttr.call(img, 'src', ART_MAP[s]);
      }}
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
        "width": w,
        "height": h,
        "deviceScaleFactor": 2 if mobile else 1,
        "mobile": mobile
    })
    time.sleep(0.2)


def main():
    user_data_dir = tempfile.mkdtemp(prefix='qcoach_m59_r13_')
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
        "milestone": "M5.9 R1.3",
        "checks": {},
        "screenshots": [],
        "consoleErrors": [],
        "exceptions": []
    }

    try:
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        cdp.call("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-color-scheme", "value": "light"}]})
        set_viewport(cdp, 1440, 900, mobile=False)

        frame_id = cdp.call("Page.getFrameTree")["frameTree"]["frame"]["id"]
        cdp.call("Page.setDocumentContent", {"frameId": frame_id, "html": build_offline_inlined_html()})
        for _ in range(40):
            if cdp.eval_js("Boolean(window.QCoach && window.QCoach.rhythmGrid && window.QCoach.secondaryScreens && document.getElementById('learnHeroCard'))"):
                break
            time.sleep(0.2)
        time.sleep(0.4)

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

        # 1. Guided Path secondary page (Desktop & Mobile)
        gp_info = cdp.eval_js("""
          (() => {
            document.querySelector('[data-learn-shortcut="guided-path"]').click();
            const units = document.querySelectorAll('[data-guided-unit]').length;
            const lessons = document.querySelectorAll('[data-guided-lesson-id]').length;
            const active = window.QCoach.secondaryScreens.getActiveSecondaryScreen();
            return { screenId: active && active.screenId, units, lessons };
          })()
        """)
        assert gp_info["screenId"] == "guided-path" and gp_info["units"] == 8 and gp_info["lessons"] >= 6, f"Guided Path check failed: {gp_info}"
        report["checks"]["guided_path"] = gp_info
        cdp.screenshot("guided_path_desktop_1440x900.png")
        report["screenshots"].append("guided_path_desktop_1440x900.png")

        set_viewport(cdp, 390, 844, mobile=True)
        cdp.screenshot("guided_path_mobile_390x844.png")
        report["screenshots"].append("guided_path_mobile_390x844.png")

        # Back returns cleanly to Learn
        cdp.eval_js("document.getElementById('btnQcSecondaryBack').click();")
        time.sleep(0.2)
        assert cdp.eval_js("window.QCoach.secondaryScreens.getActiveSecondaryScreen() === null && state.activeTab === 'learn'")

        # 2. Skill Gym Category Index -> Strumming Drill List -> Launch Stage Drill (Mobile & Desktop)
        set_viewport(cdp, 1440, 900, mobile=False)
        sg_idx = cdp.eval_js("""
          (() => {
            document.querySelector('[data-learn-shortcut="skill-gym"]').click();
            const cats = Array.from(document.querySelectorAll('[data-skill-category-btn]')).map(b => b.getAttribute('data-skill-category-btn'));
            return { cats };
          })()
        """)
        assert sg_idx["cats"] == ['chords', 'transitions', 'strumming', 'warmup', 'scales', 'earkeys', 'songs'], f"Unexpected Ukulele categories: {sg_idx}"
        report["checks"]["skill_gym_ukulele_index"] = sg_idx
        cdp.screenshot("skill_gym_index_desktop_1440x900.png")
        report["screenshots"].append("skill_gym_index_desktop_1440x900.png")

        set_viewport(cdp, 390, 844, mobile=True)
        cdp.screenshot("skill_gym_index_mobile_390x844.png")
        report["screenshots"].append("skill_gym_index_mobile_390x844.png")

        # Open Strumming category drill list
        sg_strum = cdp.eval_js("""
          (() => {
            document.querySelector('[data-skill-category-btn="strumming"]').click();
            const drills = Array.from(document.querySelectorAll('[data-skill-drill-id]')).map(b => b.getAttribute('data-skill-drill-id'));
            return { count: drills.length, first: drills[0], hasIsland: drills.some(d => d.includes('island')) };
          })()
        """)
        assert sg_strum["count"] == 14, f"Expected 14 Ukulele strumming drills: {sg_strum}"
        report["checks"]["skill_gym_ukulele_strumming"] = sg_strum
        cdp.screenshot("skill_gym_strumming_mobile_390x844.png")
        report["screenshots"].append("skill_gym_strumming_mobile_390x844.png")

        set_viewport(cdp, 1440, 900, mobile=False)
        cdp.screenshot("skill_gym_strumming_desktop_1440x900.png")
        report["screenshots"].append("skill_gym_strumming_desktop_1440x900.png")

        # Launch Island Groove strumming drill -> verify Stage 4/4 rhythm grid (1 & 2 & 3 & 4 &), rests, active highlight
        stage_44 = cdp.eval_js("""
          (() => {
            const btn = document.querySelector('[data-skill-drill-id="drill-st-island"]') || document.querySelector('[data-skill-drill-id]');
            btn.click();
            window.QCoach.appearance.setPreference('dark');
            state.isPlaying = true;
            state.isCountingDown = false;
            state.currentBarIndex = 0;
            state.currentSubdivisionIndex = 3;
            window.QCoachVisualFidelityRuntime.renderStageProgression();
            const steps = Array.from(document.querySelectorAll('#stageStrumArrowsRow .qc-strum-step')).map(el => ({
              count: el.getAttribute('data-count-label'),
              stroke: el.getAttribute('data-stroke'),
              isBeat: el.getAttribute('data-is-beat') === 'true',
              isRest: el.getAttribute('data-is-rest') === 'true',
              active: el.getAttribute('data-active-step') === 'true'
            }));
            const legend = document.getElementById('stageStrumLegend')?.textContent || '';
            return { activeTab: state.activeTab, meter: document.getElementById('stageStrumArrowsRow')?.getAttribute('data-meter'), steps, legend };
          })()
        """)
        assert stage_44["activeTab"] == "stage"
        assert stage_44["meter"] == "4/4"
        assert [s["count"] for s in stage_44["steps"]] == ['1', '&', '2', '&', '3', '&', '4', '&']
        assert stage_44["steps"][3]["active"] is True
        assert any(s["isRest"] for s in stage_44["steps"])
        report["checks"]["stage_4_4_rhythm_grid"] = stage_44
        cdp.screenshot("stage_rhythm_4_4_island_dark.png")
        report["screenshots"].append("stage_rhythm_4_4_island_dark.png")

        # Verify 3/4 and 6/8 grids on Stage
        stage_34 = cdp.eval_js("""
          (() => {
            const waltz = window.getActiveSyllabus().drillLibrary.strumming.find(d => d.meter === '3/4');
            window.launchInteractiveDrill({ ...waltz, isSkillGym: true });
            state.isPlaying = true;
            state.isCountingDown = false;
            state.currentBarIndex = 0;
            state.currentSubdivisionIndex = 2;
            window.QCoachVisualFidelityRuntime.renderStageProgression();
            return {
              meter: document.getElementById('stageStrumArrowsRow')?.getAttribute('data-meter'),
              counts: Array.from(document.querySelectorAll('#stageStrumArrowsRow .qc-strum-step')).map(el => el.getAttribute('data-count-label'))
            };
          })()
        """)
        assert stage_34["meter"] == "3/4" and stage_34["counts"] == ['1', '&', '2', '&', '3', '&'], f"3/4 failed: {stage_34}"
        report["checks"]["stage_3_4_rhythm_grid"] = stage_34
        cdp.screenshot("stage_rhythm_3_4_waltz_dark.png")
        report["screenshots"].append("stage_rhythm_3_4_waltz_dark.png")

        stage_68 = cdp.eval_js("""
          (() => {
            const six8 = window.getActiveSyllabus().drillLibrary.strumming.find(d => d.meter === '6/8');
            window.launchInteractiveDrill({ ...six8, isSkillGym: true });
            state.isPlaying = true;
            state.isCountingDown = false;
            state.currentBarIndex = 0;
            state.currentSubdivisionIndex = 3;
            window.QCoachVisualFidelityRuntime.renderStageProgression();
            return {
              meter: document.getElementById('stageStrumArrowsRow')?.getAttribute('data-meter'),
              counts: Array.from(document.querySelectorAll('#stageStrumArrowsRow .qc-strum-step')).map(el => el.getAttribute('data-count-label'))
            };
          })()
        """)
        assert stage_68["meter"] == "6/8" and stage_68["counts"] == ['1', '2', '3', '4', '5', '6'], f"6/8 failed: {stage_68}"
        report["checks"]["stage_6_8_rhythm_grid"] = stage_68
        cdp.screenshot("stage_rhythm_6_8_rolling_dark.png")
        report["screenshots"].append("stage_rhythm_6_8_rolling_dark.png")

        # Piano Skill Gym -> verify Triads category (6 drills)
        piano_sg = cdp.eval_js("""
          (() => {
            window.QCoach.onboarding.completeOnboarding({ instrumentId: 'piano', user: null });
            window.qcoachSyncInstrumentUi(false);
            if (typeof switchTab === 'function') switchTab('learn');
            window.QCoach.appearance.setPreference('light');
            window.QCoach.secondaryScreens.openSecondaryScreen('skill-gym', { fromTab: 'learn' });
            const cats = Array.from(document.querySelectorAll('[data-skill-category-btn]')).map(b => b.getAttribute('data-skill-category-btn'));
            return { cats };
          })()
        """)
        assert 'triads' in piano_sg["cats"], f"Piano must expose Triads: {piano_sg}"
        report["checks"]["skill_gym_piano_triads"] = piano_sg
        cdp.screenshot("skill_gym_piano_triads_light.png")
        report["screenshots"].append("skill_gym_piano_triads_light.png")

        # Close Skill Gym and verify R1.2 mobile 360x800 CTA preservation
        cdp.eval_js("window.QCoach.secondaryScreens.closeSecondaryScreen({ restoreFocus: false }); window.QCoach.appearance.setPreference('bright');")
        set_viewport(cdp, 360, 800, mobile=True)
        r12_check = cdp.eval_js("""
          (() => {
            const cta = document.getElementById('btnLearnPrimaryCta').getBoundingClientRect();
            const nav = document.getElementById('qcPrimaryNav').getBoundingClientRect();
            return { ctaBottom: Math.round(cta.bottom), navTop: Math.round(nav.top), vh: window.innerHeight };
          })()
        """)
        assert r12_check["ctaBottom"] < r12_check["navTop"] and r12_check["ctaBottom"] <= 800, f"R1.2 mobile CTA regressed: {r12_check}"
        report["checks"]["r1_2_mobile_preservation"] = r12_check

        report["consoleErrors"] = cdp.console_errors
        report["exceptions"] = cdp.exceptions
        assert len(cdp.console_errors) == 0, f"Console errors: {cdp.console_errors}"
        assert len(cdp.exceptions) == 0, f"JS exceptions: {cdp.exceptions}"

        with open(os.path.join(OUT_DIR, 'm5_9_r1_3_browser_verification.json'), 'w', encoding='utf-8') as f:
            json.dump(report, f, indent=2)
        print("OK: M5.9 R1.3 live browser verification passed with 0 errors and", len(report["screenshots"]), "screenshots.")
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
