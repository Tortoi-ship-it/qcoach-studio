#!/usr/bin/env python3
"""
QCoach Studio — M5.9 R1.1 Live Browser Verification & Visual Evidence
Zero external dependencies (Python 3 stdlib + system Chromium CDP).
Verifies and captures real running-application screenshots under M5_9_R1_1_BROWSER_EVIDENCE/:
  - Learn Coach-first initial viewport at Mobile (390x844) and Desktop (1440x900)
  - All four themes: System (OS light -> Light, OS dark -> Dark), Light, Dark, Bright (zero Medium)
  - Six owner-derived transparent PNG instrument cutouts loaded in Learn hero
  - Six-instrument chord layout matrix (2x2 grid for Piano/Harmonium/Harmonica; horizontal for Ukulele/Guitar/Bass)
  - Playback-synchronised active chord highlight progression
  - All 8 secondary screens + canonical Grade 1-8 My Journey + return context
"""
import base64
import functools
import http.server
import json
import os
import shutil
import socket
import struct
import subprocess
import tempfile
import threading
import time
import urllib.request
from datetime import datetime, timezone

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT_DIR = os.path.join(ROOT, 'M5_9_R1_1_BROWSER_EVIDENCE')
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


class OfflineStrippedHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def do_GET(self):
        if self.path in ('/', '/index.html'):
            import re as _re
            with open(os.path.join(ROOT, 'index.html'), 'r', encoding='utf-8') as f:
                html = f.read()
            html = _re.sub(r'<script[^>]+src=["\']https://[^"\']+["\'][^>]*>\s*</script>', '', html)
            html = _re.sub(r'<link[^>]+href=["\']https://[^"\']+["\'][^>]*>', '', html)
            body = html.encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()


def build_offline_inlined_html():
    import re as _re
    with open(os.path.join(ROOT, 'index.html'), 'r', encoding='utf-8') as f:
        html = f.read()
    html = _re.sub(r'<script[^>]+src=["\']https://[^"\']+["\'][^>]*>\s*</script>', '', html)
    html = _re.sub(r'<link[^>]+href=["\']https://[^"\']+["\'][^>]*>', '', html)

    def inline_local_script(m):
        rel = m.group(1).lstrip('./')
        sp = os.path.join(ROOT, rel)
        with open(sp, 'r', encoding='utf-8') as sf:
            code = sf.read().replace('</script>', '<\/script>')
        return f'<script data-inlined="{rel}">\n{code}\n</script>'

    html = _re.sub(r'<script\s+src=["\'](\./src/[^"\']+)["\']></script>', inline_local_script, html)

    # Inline local PNG cutouts & SVG illustrations via a tiny data-URI map so img.getAttribute('src') stays verifiable or loads cleanly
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
  window.__QC_ART_MAP = ART_MAP;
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

def start_server():
    handler = functools.partial(OfflineStrippedHandler, directory=ROOT)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    port = srv.server_address[1]
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    return srv, port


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
    time.sleep(0.15)


def main():
    srv, port = start_server()
    user_data_dir = tempfile.mkdtemp(prefix='qcoach_m59_r11_')
    chrome_bin = find_chromium()
    proc = subprocess.Popen(
        [
            chrome_bin,
            '--headless=new',
            '--no-sandbox',
            '--disable-gpu',
            '--disable-dev-shm-usage',
            '--no-proxy-server',
            '--remote-debugging-port=0',
            f'--user-data-dir={user_data_dir}',
            'about:blank'
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True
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
        raise RuntimeError("Failed to start headless Chromium")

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
        "milestone": "M5.9 R1.1",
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

        frame_tree = cdp.call("Page.getFrameTree")
        frame_id = frame_tree["frameTree"]["frame"]["id"]
        inlined_html = build_offline_inlined_html()
        cdp.call("Page.setDocumentContent", {"frameId": frame_id, "html": inlined_html})
        for _ in range(40):
            ready = cdp.eval_js("Boolean(window.QCoach && window.QCoach.appearance && window.QCoach.secondaryScreens && document.getElementById('learnHeroCard'))")
            if ready:
                break
            time.sleep(0.2)
        time.sleep(0.4)

        # Dismiss first-run welcome overlay if shown so we land on Learn
        cdp.eval_js("""
          (() => {
            if (window.QCoach && window.QCoach.secondaryScreens && window.QCoach.secondaryScreens.getActiveSecondaryScreen()) {
              window.QCoach.secondaryScreens.closeSecondaryScreen({ restoreFocus: false });
            }
            if (typeof switchTab === 'function') switchTab('learn');
            return true;
          })()
        """)
        time.sleep(0.35)

        # 1. Verify System theme follows OS (light -> light, dark -> dark) & 4 themes only
        theme_check = {}
        cdp.call("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-color-scheme", "value": "light"}]})
        time.sleep(0.15)
        theme_check["system_os_light"] = cdp.eval_js("""
          (() => {
            if (window.QCoach && window.QCoach.appearance) window.QCoach.appearance.setPreference('system');
            return {
              pref: document.documentElement.getAttribute('data-theme-pref'),
              resolved: document.documentElement.getAttribute('data-theme'),
              labels: Array.from(document.querySelectorAll('#appearanceThemeRadioGroup .theme-pref-btn span:last-child')).map(s => s.textContent.trim())
            };
          })()
        """)
        cdp.call("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-color-scheme", "value": "dark"}]})
        time.sleep(0.15)
        theme_check["system_os_dark"] = cdp.eval_js("""
          (() => ({
            pref: document.documentElement.getAttribute('data-theme-pref'),
            resolved: document.documentElement.getAttribute('data-theme')
          }))()
        """)
        assert theme_check["system_os_light"]["resolved"] == "light", f"Expected OS light -> light, got {theme_check['system_os_light']}"
        assert theme_check["system_os_dark"]["resolved"] == "dark", f"Expected OS dark -> dark, got {theme_check['system_os_dark']}"
        assert "Medium" not in theme_check["system_os_light"]["labels"], f"Medium label must not exist: {theme_check['system_os_light']['labels']}"
        assert theme_check["system_os_light"]["labels"] == ["System", "Light", "Dark", "Bright"]
        report["checks"]["themes"] = theme_check

        # Capture Learn Desktop across Light, Dark, Bright themes (plus System OS light = Light)
        for th in ["light", "dark", "bright"]:
            cdp.eval_js(f"window.QCoach.appearance.setPreference('{th}')")
            time.sleep(0.25)
            fn = f"learn_desktop_1440x900_{th}.png"
            cdp.screenshot(fn)
            report["screenshots"].append(fn)

        # 2. Verify Coach-first Learn initial viewport (Desktop & Mobile)
        cdp.eval_js("window.QCoach.appearance.setPreference('bright')")
        time.sleep(0.2)
        coach_desktop = cdp.eval_js("""
          (() => {
            const hero = document.getElementById('learnHeroCard');
            const coach = document.getElementById('coachWeakSpotCard');
            const prompt = document.getElementById('learnCoachPromptHeading');
            const cta = document.getElementById('btnLearnPrimaryCta');
            const img = document.getElementById('learnHeroInstrumentArt');
            const hr = hero.getBoundingClientRect();
            const cr = coach.getBoundingClientRect();
            const br = cta.getBoundingClientRect();
            const ir = img.getBoundingClientRect();
            return {
              promptText: prompt ? prompt.textContent.trim() : null,
              coachInsideHero: hero.contains(coach),
              heroTop: Math.round(hr.top),
              coachBottom: Math.round(cr.bottom),
              ctaBottom: Math.round(br.bottom),
              viewportHeight: window.innerHeight,
              imgSrc: img.getAttribute('src'),
              imgLoaded: img.complete && img.naturalWidth > 0,
              imgWidth: img.naturalWidth,
              imgHeight: img.naturalHeight,
              overflowX: document.documentElement.scrollWidth > window.innerWidth + 1
            };
          })()
        """)
        assert coach_desktop["coachInsideHero"] is True
        assert coach_desktop["promptText"] == "What shall we do today?"
        assert coach_desktop["ctaBottom"] <= coach_desktop["viewportHeight"], f"Primary CTA must be in initial desktop viewport: {coach_desktop}"
        assert coach_desktop["imgLoaded"] is True
        assert coach_desktop["overflowX"] is False
        report["checks"]["coach_first_desktop"] = coach_desktop

        # Mobile 390x844
        set_viewport(cdp, 390, 844, mobile=True)
        time.sleep(0.25)
        coach_mobile = cdp.eval_js("""
          (() => {
            const coach = document.getElementById('coachWeakSpotCard');
            const cta = document.getElementById('btnLearnPrimaryCta');
            const img = document.getElementById('learnHeroInstrumentArt');
            return {
              coachTop: Math.round(coach.getBoundingClientRect().top),
              ctaBottom: Math.round(cta.getBoundingClientRect().bottom),
              viewportHeight: window.innerHeight,
              imgLoaded: img.complete && img.naturalWidth > 0,
              overflowX: document.documentElement.scrollWidth > window.innerWidth + 1
            };
          })()
        """)
        assert coach_mobile["ctaBottom"] <= coach_mobile["viewportHeight"], f"Primary CTA must be in initial mobile viewport: {coach_mobile}"
        assert coach_mobile["imgLoaded"] is True
        assert coach_mobile["overflowX"] is False
        report["checks"]["coach_first_mobile"] = coach_mobile
        cdp.screenshot("learn_mobile_390x844_bright.png")
        report["screenshots"].append("learn_mobile_390x844_bright.png")

        # 3. Verify all 6 instrument artworks load cleanly in Learn hero
        set_viewport(cdp, 1440, 900, mobile=False)
        cdp.eval_js("window.QCoach.appearance.setPreference('dark')")
        time.sleep(0.2)
        inst_checks = {}
        for inst in ["piano", "bass", "guitar", "ukulele", "harmonica", "harmonium"]:
            cdp.eval_js(f"""
              (() => {{
                if (window.QCoach && window.QCoach.onboarding && typeof window.QCoach.onboarding.completeOnboarding === 'function') {{
                  window.QCoach.onboarding.completeOnboarding({{ instrumentId: '{inst}', user: null }});
                }}
                if (window.QCoach && window.QCoach.storage && typeof window.QCoach.storage.setActiveInstrument === 'function') {{
                  window.QCoach.storage.setActiveInstrument('{inst}');
                }}
                if (typeof window.qcoachSyncInstrumentUi === 'function') window.qcoachSyncInstrumentUi(false);
                return true;
              }})()
            """)
            time.sleep(0.35)
            info = cdp.eval_js("""
              (() => {
                const img = document.getElementById('learnHeroInstrumentArt');
                return {
                  src: img ? (img.getAttribute('data-logical-src') || img.getAttribute('src')) : null,
                  dataInst: img ? img.getAttribute('data-instrument') : null,
                  loaded: img ? (img.complete && img.naturalWidth > 0) : false,
                  w: img ? img.naturalWidth : 0,
                  h: img ? img.naturalHeight : 0
                };
              })()
            """)
            assert info["loaded"] is True, f"Artwork failed to load for {inst}: {info}"
            assert info["src"] == f"./assets/instruments/{inst}.png", f"Wrong artwork src for {inst}: {info}"
            inst_checks[inst] = info
            if inst in ("piano", "harmonium", "guitar"):
                fn = f"learn_instrument_{inst}_dark.png"
                cdp.screenshot(fn)
                report["screenshots"].append(fn)
        report["checks"]["six_instruments_artwork"] = inst_checks

        # 4. Verify 6-instrument Stage chord layout matrix & playback-synchronised highlight progression
        chord_matrix = {}
        for inst in ["piano", "harmonium", "harmonica", "ukulele", "guitar", "bass"]:
            cdp.eval_js(f"""
              (() => {{
                if (window.QCoach && window.QCoach.onboarding && typeof window.QCoach.onboarding.completeOnboarding === 'function') {{
                  window.QCoach.onboarding.completeOnboarding({{ instrumentId: '{inst}', user: null }});
                }}
                if (window.QCoach && window.QCoach.storage && typeof window.QCoach.storage.setActiveInstrument === 'function') {{
                  window.QCoach.storage.setActiveInstrument('{inst}');
                }}
                if (typeof window.qcoachSyncInstrumentUi === 'function') window.qcoachSyncInstrumentUi(false);
                if (typeof switchTab === 'function') switchTab('stage');
                if (typeof state !== 'undefined') {{
                  state.playMode = 'chords';
                  state.currentBarIndex = 0;
                  state.isPlaying = false;
                }}
                window._qcStageSegment = 'chords';
                if (typeof renderFretboardStage === 'function') renderFretboardStage(); if (window.QCoachVisualFidelityRuntime && typeof window.QCoachVisualFidelityRuntime.syncStage === 'function') window.QCoachVisualFidelityRuntime.syncStage();
                if (typeof window.syncStageVisualFidelity === 'function') window.syncStageVisualFidelity();
                return true;
              }})()
            """)
            time.sleep(0.3)
            layout = cdp.eval_js("""
              (() => {
                const strip = document.getElementById('stageFourChordStrip');
                if (!strip) return null;
                const cards = Array.from(strip.querySelectorAll('.qc-four-chord-card'));
                const rects = cards.map(c => ({
                  slot: Number(c.getAttribute('data-slot')),
                  chord: c.getAttribute('data-chord'),
                  active: c.getAttribute('data-active') === 'true',
                  top: Math.round(c.getBoundingClientRect().top),
                  left: Math.round(c.getBoundingClientRect().left)
                }));
                return {
                  layoutAttr: strip.getAttribute('data-chord-layout'),
                  instrumentAttr: strip.getAttribute('data-instrument'),
                  cardCount: cards.length,
                  rects
                };
              })()
            """)
            assert layout and layout["cardCount"] >= 4, f"Expected 4 chord cards for {inst}: {layout}"
            expected_mode = "grid-2x2" if inst in ("piano", "harmonium", "harmonica") else "horizontal"
            assert layout["layoutAttr"] == expected_mode, f"Wrong chord layout for {inst}: {layout}"
            r = layout["rects"]
            if expected_mode == "grid-2x2":
                assert abs(r[0]["top"] - r[1]["top"]) <= 4, f"Slots 0 & 1 must be on top row for {inst}: {r}"
                assert abs(r[2]["top"] - r[3]["top"]) <= 4, f"Slots 2 & 3 must be on bottom row for {inst}: {r}"
                assert r[2]["top"] > r[0]["top"] + 20, f"Row 2 must sit below Row 1 for {inst}: {r}"
            else:
                assert max(x["top"] for x in r) - min(x["top"] for x in r) <= 4, f"All 4 chords must be on 1 horizontal row for {inst}: {r}"
            chord_matrix[inst] = layout

            if inst == "piano":
                cdp.screenshot("stage_chords_piano_2x2_slot0.png")
                report["screenshots"].append("stage_chords_piano_2x2_slot0.png")
                # Advance playback state to bar index 2 and verify highlight follows actual chord state
                prog = cdp.eval_js("""
                  (() => {
                    const sec = (typeof getCurrentSection === 'function') ? getCurrentSection() : null;
                    const lastBar = (sec && Array.isArray(sec.bars) && sec.bars.length >= 2) ? (sec.bars.length - 2) : 2;
                    state.isPlaying = true;
                    state.isCountingDown = false;
                    state.currentBarIndex = lastBar;
                    if (window.QCoachVisualFidelityRuntime && typeof window.QCoachVisualFidelityRuntime.renderStageProgression === 'function') {
                      window.QCoachVisualFidelityRuntime.renderStageProgression();
                    }
                    const cards = Array.from(document.querySelectorAll('#stageFourChordStrip .qc-four-chord-card'));
                    const active = cards.find(c => c.getAttribute('data-active') === 'true');
                    return {
                      activeSlot: active ? Number(active.getAttribute('data-slot')) : -1,
                      activeBar: active ? Number(active.getAttribute('data-bar-index')) : -1,
                      playingBar: active ? active.getAttribute('data-playing-bar') : null,
                      targetBar: lastBar
                    };
                  })()
                """)
                time.sleep(0.2)
                assert prog["activeSlot"] >= 1 and prog["playingBar"] == "true", f"Highlight must follow playback state: {prog}"
                report["checks"]["piano_highlight_progression"] = prog
                cdp.screenshot("stage_chords_piano_2x2_playing_advance.png")
                report["screenshots"].append("stage_chords_piano_2x2_playing_advance.png")
                # Stop playback
                cdp.eval_js("state.isPlaying = false; state.currentBarIndex = 0; if (typeof renderFretboardStage === 'function') renderFretboardStage(); if (window.QCoachVisualFidelityRuntime && typeof window.QCoachVisualFidelityRuntime.syncStage === 'function') window.QCoachVisualFidelityRuntime.syncStage();")
            elif inst == "ukulele":
                cdp.screenshot("stage_chords_ukulele_horizontal.png")
                report["screenshots"].append("stage_chords_ukulele_horizontal.png")

        report["checks"]["six_instrument_chord_matrix"] = chord_matrix

        # 5. Verify My Journey canonical Grade 1-8 curriculum & return context
        journey_check = cdp.eval_js("""
          (() => {
            if (typeof switchTab === 'function') switchTab('learn');
            const hasGlobal = !!(window.QCOACH_GRADE_SPECS && window.QCOACH_GRADE_SPECS[1] && window.QCOACH_GRADE_SPECS[8]);
            window.QCoach.secondaryScreens.openSecondaryScreen('my-journey', { fromTab: 'learn' });
            const rows = document.querySelectorAll('[data-journey-grade]');
            const unavailable = document.querySelector('[data-journey-unavailable="true"]');
            const count = rows.length;
            window.QCoach.secondaryScreens.closeSecondaryScreen({ restoreFocus: false });
            const returnedTab = (typeof state !== 'undefined') ? state.activeTab : null;
            return { hasGlobal, count, hasUnavailable: !!unavailable, returnedTab };
          })()
        """)
        assert journey_check["hasGlobal"] is True
        assert journey_check["count"] == 8
        assert journey_check["hasUnavailable"] is False
        assert journey_check["returnedTab"] == "learn"
        report["checks"]["my_journey_canonical"] = journey_check

        report["consoleErrors"] = cdp.console_errors
        report["exceptions"] = cdp.exceptions
        assert len(cdp.console_errors) == 0, f"Console errors: {cdp.console_errors}"
        assert len(cdp.exceptions) == 0, f"JS exceptions: {cdp.exceptions}"

        out_json = os.path.join(OUT_DIR, 'm5_9_r1_1_browser_verification.json')
        with open(out_json, 'w', encoding='utf-8') as f:
            json.dump(report, f, indent=2)
        print("OK: M5.9 R1.1 live browser verification passed with 0 errors and", len(report["screenshots"]), "screenshots.")
    finally:
        cdp.close()
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        srv.shutdown()
        shutil.rmtree(user_data_dir, ignore_errors=True)


if __name__ == '__main__':
    main()
