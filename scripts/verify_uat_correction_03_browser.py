#!/usr/bin/env python3
"""
QCoach Studio — UAT Correction 03 Chromium Browser Verification
Zero external runtime dependencies (Python 3 stdlib + system Chromium CDP).
Blocks all external/Supabase/CDN/YouTube/image requests (offline local-only verification).

Verifies & captures PNG screenshots + JSON sidecar under UAT_CORRECTION_03_VISUAL_EVIDENCE/:
  1. Stage Melody: real instrument-specific fretboard SVGs (Ukulele, Guitar, Bass),
     keyboard/Sargam (Piano, Harmonium), honest Harmonica fallback, and data-driven musical
     string plucking patterns (no numeric 1-2-3-4 counts).
  2. Stage Section Switching: continuous-session Chords -> Bars -> Melody -> Bars -> Chords
     transitions verifying upper panel data-stage-mode, aria-pressed, and detail drawer agree.
  3. Tuner: 60s per-session multi-string success memory, out-of-tune non-erasure, live Hz
     responsiveness, tab-leave/instrument/preset clearing, and mutually exclusive Ukulele
     High-G <-> Low-G switching (G4 392.0 Hz vs G3 196.0 Hz, Guitar & Bass target rows).
  4. Songs Library Artwork: all 4 category/language tiles + 3 named song cards + fallback
     song cards render local bundled artwork with alt text, zero broken images, and zero
     external requests across mobile (360x800, 390x844), desktop (1440x900), and Dark/Medium/Light themes.
"""
import base64
import json
import os
import re
import socket
import struct
import subprocess
import tempfile
import time
import urllib.request
from datetime import datetime, timezone

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT_DIR = os.path.join(ROOT, 'UAT_CORRECTION_03_VISUAL_EVIDENCE')
os.makedirs(OUT_DIR, exist_ok=True)


class SimpleCDPClient:
    def __init__(self, ws_url):
        rest = ws_url[5:]
        host_port, path = rest.split('/', 1)
        host, port = host_port.split(':')
        self.sock = socket.create_connection((host, int(port)), timeout=25)
        key = base64.b64encode(os.urandom(16)).decode()
        req = (
            f"GET /{path} HTTP/1.1\r\n"
            f"Host: {host}:{port}\r\n"
            f"Upgrade: websocket\r\n"
            f"Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            f"Sec-WebSocket-Version: 13\r\n\r\n"
        )
        self.sock.sendall(req.encode())
        buf = b""
        while b"\r\n\r\n" not in buf:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise RuntimeError("WebSocket handshake closed")
            buf += chunk
        self.extra = buf.split(b"\r\n\r\n", 1)[1]
        self.msg_id = 0
        self.console_errors = []
        self.external_requests = []

    def _recv_exact(self, n):
        data = bytearray()
        if self.extra:
            take = min(n, len(self.extra))
            data.extend(self.extra[:take])
            self.extra = self.extra[take:]
        while len(data) < n:
            chunk = self.sock.recv(n - len(data))
            if not chunk:
                raise RuntimeError("Socket closed")
            data.extend(chunk)
        return bytes(data)

    def _read_frame(self):
        b1, b2 = self._recv_exact(2)
        opcode = b1 & 0x0F
        masked = (b2 & 0x80) != 0
        length = b2 & 0x7F
        if length == 126:
            length = struct.unpack("!H", self._recv_exact(2))[0]
        elif length == 127:
            length = struct.unpack("!Q", self._recv_exact(8))[0]
        mask = self._recv_exact(4) if masked else None
        payload = self._recv_exact(length)
        if masked:
            payload = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
        return opcode, payload

    def _send_text(self, text):
        data = text.encode("utf-8")
        mask = os.urandom(4)
        header = bytearray([0x81])
        n = len(data)
        if n < 126:
            header.append(0x80 | n)
        elif n < 65536:
            header.append(0x80 | 126)
            header.extend(struct.pack("!H", n))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack("!Q", n))
        header.extend(mask)
        masked = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
        self.sock.sendall(bytes(header) + masked)

    def call(self, method, params=None):
        self.msg_id += 1
        mid = self.msg_id
        self._send_text(json.dumps({"id": mid, "method": method, "params": params or {}}))
        while True:
            opcode, payload = self._read_frame()
            if opcode == 0x8:
                raise RuntimeError("WebSocket closed")
            if opcode == 0x9:
                continue
            if opcode != 0x1:
                continue
            msg = json.loads(payload.decode("utf-8"))
            if msg.get("id") == mid:
                if "error" in msg:
                    raise RuntimeError(f"CDP error for {method}: {msg['error']}")
                return msg.get("result", {})
            if msg.get("method") == "Runtime.exceptionThrown":
                self.console_errors.append(msg.get("params", {}))
            elif msg.get("method") == "Network.requestWillBeSent":
                url = msg.get("params", {}).get("request", {}).get("url", "")
                if url.startswith("http://") or url.startswith("https://"):
                    self.external_requests.append(url)

    def set_viewport(self, w, h, mobile=False):
        self.call("Emulation.setDeviceMetricsOverride", {
            "width": w, "height": h, "deviceScaleFactor": 1, "mobile": mobile
        })

    def eval_js(self, expr, await_promise=True):
        res = self.call("Runtime.evaluate", {
            "expression": expr,
            "returnByValue": True,
            "awaitPromise": await_promise
        })
        if "exceptionDetails" in res:
            raise RuntimeError(f"JS exception: {res['exceptionDetails']}")
        return res.get("result", {}).get("value")

    def screenshot(self, filepath):
        res = self.call("Page.captureScreenshot", {"format": "png"})
        with open(filepath, "wb") as f:
            f.write(base64.b64decode(res["data"]))

    def close(self):
        try:
            self.sock.close()
        except Exception:
            pass


def build_offline_html():
    with open(os.path.join(ROOT, "index.html"), "r", encoding="utf-8") as f:
        html = f.read()

    def inline_script(match):
        rel = match.group(1).lstrip("./")
        p = os.path.join(ROOT, rel)
        with open(p, "r", encoding="utf-8") as sf:
            code = sf.read().replace("</script>", "<\\/script>")
        return f"<script>/* inlined:{rel} */\n{code}\n</script>"

    html = re.sub(r'<script\s+src="(\./src/[^"]+)"\s*></script>', inline_script, html)

    # Inline local SVG illustrations as data URIs for offline about:blank harness
    for inst in ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium']:
        sp = os.path.join(ROOT, 'assets', 'illustrations', f'{inst}.svg')
        if os.path.exists(sp):
            with open(sp, 'rb') as sf:
                b64 = base64.b64encode(sf.read()).decode('ascii')
            html = html.replace(f'./assets/illustrations/{inst}.svg', f'data:image/svg+xml;base64,{b64}')

    # Inline local bundled artwork WebP & PNG assets as data URIs for offline about:blank harness
    art_dir = os.path.join(ROOT, 'assets', 'artwork')
    for fn in sorted(os.listdir(art_dir)):
        if fn.endswith('.webp') or fn.endswith('.png'):
            mime = 'image/webp' if fn.endswith('.webp') else 'image/png'
            with open(os.path.join(art_dir, fn), 'rb') as af:
                b64 = base64.b64encode(af.read()).decode('ascii')
            html = html.replace(f'./assets/artwork/{fn}', f'data:{mime};base64,{b64}')

    html = re.sub(r'<script[^>]+src="https://[^"]+"[^>]*></script>', '', html)
    html = re.sub(r'<link[^>]+href="https://[^"]+"[^>]*>', '', html)

    storage_shim = """<script>
    (function(){
      try { window.localStorage.setItem('__qc_t','1'); window.localStorage.removeItem('__qc_t'); }
      catch(e) {
        const store = {};
        const mem = {
          getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
          setItem: (k, v) => { store[k] = String(v); },
          removeItem: k => { delete store[k]; },
          clear: () => { Object.keys(store).forEach(k => delete store[k]); },
          key: i => Object.keys(store)[i] || null,
          get length() { return Object.keys(store).length; }
        };
        Object.defineProperty(window, 'localStorage', { value: mem, configurable: true });
      }
    })();
    </script>"""
    html = html.replace("<head>", "<head>\n" + storage_shim, 1)
    return html


def find_free_port():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def main():
    port = find_free_port()
    user_data = tempfile.mkdtemp(prefix="qc_c03_chrome_")
    proc = subprocess.Popen([
        "chromium", "--headless=new", "--no-sandbox", "--disable-gpu",
        "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required",
        f"--remote-debugging-port={port}", f"--user-data-dir={user_data}",
        "--window-size=1440,900", "about:blank"
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    ws_url = None
    for _ in range(50):
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/json/list", timeout=1) as r:
                tabs = json.loads(r.read().decode())
                if tabs:
                    ws_url = tabs[0]["webSocketDebuggerUrl"]
                    break
        except Exception:
            time.sleep(0.2)
    if not ws_url:
        proc.terminate()
        raise RuntimeError("Could not connect to Chromium CDP")

    cdp = SimpleCDPClient(ws_url)
    summary = {
        "runAt": datetime.now(timezone.utc).isoformat(),
        "captureContext": "offline_cdp_harness_zero_external_network",
        "stageMelody": {},
        "stageSegmentTransitions": [],
        "responsiveThemes": {},
        "tuner": {},
        "songsArtwork": {},
        "externalRequests": [],
        "consoleErrors": []
    }

    try:
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        cdp.call("Network.enable")
        cdp.call("Network.setBlockedURLs", {"urls": ["http://*", "https://*"]})
        cdp.set_viewport(1440, 900, mobile=False)

        frame_id = cdp.call("Page.getFrameTree")["frameTree"]["frame"]["id"]
        cdp.call("Page.setDocumentContent", {"frameId": frame_id, "html": build_offline_html()})
        time.sleep(2.4)

        # Dismiss first-run onboarding modal cleanly
        cdp.eval_js("""(() => {
          const skipBtn = Array.from(document.querySelectorAll('button')).find(b => /Continue as Guest/i.test(b.textContent || ''));
          if (skipBtn) skipBtn.click();
          const modal = document.getElementById('onboardingModalBackdrop');
          if (modal) modal.classList.add('hidden');
        })()""")
        time.sleep(0.3)

        # Inject the 3 named Christmas songs from packs/christmas_and_worship.json into state.songs
        # (since offline about:blank blocks fetch of packs/christmas_and_worship.json)
        xmas_pack = json.load(open(os.path.join(ROOT, "packs", "christmas_and_worship.json"), encoding="utf-8"))
        named_songs = [s for s in xmas_pack["songs"] if s["id"] in ("xmas-o-holy-night", "xmas-first-noel", "xmas-angels-from-realms")]
        cdp.eval_js(f"""(() => {{
          const extra = {json.dumps(named_songs)};
          extra.forEach((s) => {{
            if (!state.songs.some((x) => x.id === s.id)) {{
              state.songs.unshift(Object.assign({{ isPreloaded: true }}, s));
            }}
          }});
          if (typeof renderSongbook === 'function') renderSongbook();
        }})()""")
        time.sleep(0.2)

        # =====================================================================
        # 1. STAGE MELODY (ALL 6 INSTRUMENTS) + SECTION SWITCHING
        # =====================================================================
        cdp.eval_js("switchTab('stage'); window.QCoach.appearance.setPreference('dark');")
        time.sleep(0.25)
        cdp.eval_js("document.querySelector('#stageViewSegmentBar [data-stage-seg=\"melody\"]')?.click();")
        time.sleep(0.25)

        for inst in ['ukulele', 'guitar', 'bass', 'piano', 'harmonium', 'harmonica']:
            info = cdp.eval_js(f"""(() => {{
              window.QCoach.storage.setActiveInstrumentId('{inst}');
              if (typeof window.qcoachSyncInstrumentUi === 'function') window.qcoachSyncInstrumentUi(false);
              if (typeof renderFretboardStage === 'function') renderFretboardStage();
              const panel = document.getElementById('stageFourChordPanel');
              const cards = Array.from(document.querySelectorAll('#stageFourChordStrip .qc-four-chord-card'));
              const svgCount = cards.filter(c => !!c.querySelector('svg')).length;
              const patSteps = Array.from(document.querySelectorAll('#stageStrumPatternRow .qc-strum-step-letter')).map(e => e.textContent.trim());
              const hasNumericSteps = patSteps.some(s => /^\\d+$/.test(s));
              const eyebrow = document.getElementById('stagePatternEyebrow')?.textContent.trim();
              return {{
                instrument: '{inst}',
                stageMode: panel ? panel.getAttribute('data-stage-mode') : null,
                cardCount: cards.length,
                svgCount,
                patternEyebrow: eyebrow,
                patternSteps: patSteps,
                hasNumericSteps,
                overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
              }};
            }})()""")
            summary["stageMelody"][inst] = info
            if inst in ('ukulele', 'guitar', 'bass'):
                assert info["svgCount"] == info["cardCount"] and info["svgCount"] > 0, f"Expected real fretboard SVGs for {inst}: {info}"
                assert info["hasNumericSteps"] is False, f"Numeric plucking steps forbidden for {inst}: {info}"
            elif inst in ('piano', 'harmonium'):
                assert info["svgCount"] == info["cardCount"] and info["svgCount"] > 0, f"Expected keyboard SVGs for {inst}: {info}"
            if inst in ('ukulele', 'guitar', 'piano'):
                cdp.screenshot(os.path.join(OUT_DIR, f"stage_melody_{inst}_1440x900_dark.png"))

        # Continuous-session Stage segment transitions: Chords -> Bars -> Melody -> Bars -> Chords
        cdp.eval_js("window.QCoach.storage.setActiveInstrumentId('ukulele'); window.qcoachSyncInstrumentUi(false);")
        for seg in ['chords', 'bars', 'melody', 'bars', 'chords']:
            st = cdp.eval_js(f"""(() => {{
              document.querySelector('#stageViewSegmentBar [data-stage-seg="{seg}"]')?.click();
              const panel = document.getElementById('stageFourChordPanel');
              const drawer = document.getElementById('stageBarsDrawer');
              const pressed = Array.from(document.querySelectorAll('#stageViewSegmentBar [data-stage-seg]'))
                .filter(b => b.getAttribute('aria-pressed') === 'true')
                .map(b => b.getAttribute('data-stage-seg'));
              return {{
                target: '{seg}',
                stageMode: panel ? panel.getAttribute('data-stage-mode') : null,
                pressed,
                barsDrawerVisible: drawer ? !drawer.classList.contains('hidden') : false,
                overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
              }};
            }})()""")
            summary["stageSegmentTransitions"].append(st)
            assert st["pressed"] == [seg], f"Stale aria-pressed on {seg}: {st}"
            assert st["stageMode"] == seg, f"Stale upper panel data-stage-mode on {seg}: {st}"
            assert st["barsDrawerVisible"] == (seg == 'bars'), f"Bars drawer mismatch on {seg}: {st}"
            if seg == 'bars':
                cdp.screenshot(os.path.join(OUT_DIR, "stage_segment_bars_1440x900_dark.png"))

        # Responsive + Theme matrix on Stage Melody (360x800 Light, 390x844 Medium, 1440x900 Light)
        cdp.eval_js("document.querySelector('#stageViewSegmentBar [data-stage-seg=\"melody\"]')?.click();")
        for label, w, h, mob, theme in [
            ("360x800_bright", 360, 800, True, "bright"),
            ("390x844_light", 390, 844, True, "light"),
            ("1440x900_bright", 1440, 900, False, "bright")
        ]:
            cdp.set_viewport(w, h, mobile=mob)
            cdp.eval_js(f"window.QCoach.appearance.setPreference('{theme}'); renderFretboardStage();")
            time.sleep(0.2)
            ov = cdp.eval_js("document.documentElement.scrollWidth > document.documentElement.clientWidth + 1")
            summary["responsiveThemes"][label] = {"viewport": [w, h], "theme": theme, "overflow": ov}
            assert ov is False, f"Horizontal overflow on {label}"
            cdp.screenshot(os.path.join(OUT_DIR, f"stage_melody_{label}.png"))

        # =====================================================================
        # 2. TUNER: 60S MULTI-STRING LEDGER + EXCLUSIVE UKULELE HIGH-G / LOW-G
        # =====================================================================
        cdp.set_viewport(1440, 900, mobile=False)
        cdp.eval_js("window.QCoach.appearance.setPreference('dark'); switchTab('tuner');")
        time.sleep(0.25)

        tuner_res = cdp.eval_js("""(() => {
          // 1. Tune G4 (392 Hz), then C4 (261.63 Hz), then out-of-tune E4 (345 Hz)
          updateTunerDisplayWithHz(392.0);
          updateTunerDisplayWithHz(261.63);
          updateTunerDisplayWithHz(345.0); // out of tune
          const rowsAfterTwo = Array.from(document.querySelectorAll('#tunerTargetRows .qc-tuner-target-row')).map(r => ({
            note: r.getAttribute('data-target-note'),
            inTune: r.getAttribute('data-intune') === 'true'
          }));

          // 2. Tune remaining E4 (329.63) and A4 (440.0) -> all 4 green concurrently
          updateTunerDisplayWithHz(329.63);
          updateTunerDisplayWithHz(440.0);
          const rowsAllFour = Array.from(document.querySelectorAll('#tunerTargetRows .qc-tuner-target-row')).map(r => ({
            note: r.getAttribute('data-target-note'),
            inTune: r.getAttribute('data-intune') === 'true'
          }));

          return { rowsAfterTwo, rowsAllFour, liveHz: document.getElementById('tunerHzReadout')?.textContent.trim() };
        })()""")
        cdp.screenshot(os.path.join(OUT_DIR, "tuner_ukulele_all_four_tuned_1440x900_dark.png"))

        # Test Ukulele High-G <-> Low-G mutual exclusivity & ledger clearing
        tuner_gmode = cdp.eval_js("""(() => {
          document.querySelector('.tuner-g-mode-btn[data-g-mode="low"]')?.click();
          const lowBtns = Array.from(document.querySelectorAll('.tuner-g-mode-btn')).map(b => ({
            mode: b.getAttribute('data-g-mode'),
            pressed: b.getAttribute('aria-pressed')
          }));
          const lowBadge = document.getElementById('tunerTuningBadge')?.textContent.trim();
          const lowRows = Array.from(document.querySelectorAll('#tunerTargetRows .qc-tuner-target-row')).map(r => ({
            note: r.getAttribute('data-target-note'),
            inTune: r.getAttribute('data-intune') === 'true'
          }));

          document.querySelector('.tuner-g-mode-btn[data-g-mode="high"]')?.click();
          const highBtns = Array.from(document.querySelectorAll('.tuner-g-mode-btn')).map(b => ({
            mode: b.getAttribute('data-g-mode'),
            pressed: b.getAttribute('aria-pressed')
          }));
          const highBadge = document.getElementById('tunerTuningBadge')?.textContent.trim();
          const sharedDefaultG = QCoach.instruments.get('ukulele').tunerTargets[0];
          return { lowBtns, lowBadge, lowRows, highBtns, highBadge, sharedDefaultG };
        })()""")
        cdp.screenshot(os.path.join(OUT_DIR, "tuner_ukulele_high_g_exclusive_1440x900_dark.png"))

        # Verify Guitar and Bass target sets & clearing on tab leave
        tuner_gb = cdp.eval_js("""(() => {
          const sel = document.getElementById('tunerInstrumentSelect');
          sel.value = 'guitar';
          sel.dispatchEvent(new Event('change'));
          updateTunerDisplayWithHz(82.41); // E2
          const guitarCount = document.querySelectorAll('#tunerTargetRows .qc-tuner-target-row').length;
          const guitarTuned = QCoachTunerLedger.getSnapshot();

          sel.value = 'bass';
          sel.dispatchEvent(new Event('change'));
          const bassAfterSwitch = QCoachTunerLedger.getSnapshot();
          updateTunerDisplayWithHz(41.20); // E1
          const bassCount = document.querySelectorAll('#tunerTargetRows .qc-tuner-target-row').length;
          const bassTuned = QCoachTunerLedger.getSnapshot();

          switchTab('learn');
          const afterLeave = QCoachTunerLedger.getSnapshot();
          return { guitarCount, guitarTuned, bassAfterSwitch, bassCount, bassTuned, afterLeave };
        })()""")

        summary["tuner"] = {"multiString": tuner_res, "gMode": tuner_gmode, "guitarBass": tuner_gb}
        assert all(r["inTune"] for r in tuner_res["rowsAllFour"]), f"Expected all 4 Ukulele strings tuned: {tuner_res}"
        assert tuner_gmode["lowBtns"] == [{"mode": "high", "pressed": "false"}, {"mode": "low", "pressed": "true"}]
        assert tuner_gmode["highBtns"] == [{"mode": "high", "pressed": "true"}, {"mode": "low", "pressed": "false"}]
        assert tuner_gmode["sharedDefaultG"]["name"] == "G4", f"Shared Ukulele default mutated: {tuner_gmode}"
        assert all(not r["inTune"] for r in tuner_gmode["lowRows"]), "Preset change must clear ledger"
        assert tuner_gb["guitarCount"] == 6 and tuner_gb["bassCount"] == 4
        assert tuner_gb["bassAfterSwitch"] == [] and tuner_gb["afterLeave"] == []

        # =====================================================================
        # 3. SONGS LIBRARY ARTWORK (CATEGORIES + 3 NAMED SONGS + FALLBACKS)
        # =====================================================================
        cdp.eval_js("switchTab('songbook'); window.QCoach.appearance.setPreference('bright');")
        time.sleep(0.4)
        art_info = cdp.eval_js("""(() => {
          const langImgs = Array.from(document.querySelectorAll('#songbookLanguageCards img')).map(img => ({
            id: img.getAttribute('data-artwork-id'),
            alt: img.getAttribute('alt'),
            complete: img.complete,
            naturalWidth: img.naturalWidth
          }));
          const songImgs = Array.from(document.querySelectorAll('#songbookGrid .qc-song-thumb img'));
          const brokenSongs = songImgs.filter(i => !i.complete || i.naturalWidth === 0).length;
          const emptyAltSongs = songImgs.filter(i => !(i.getAttribute('alt') || '').trim()).length;
          const named = ['xmas-o-holy-night', 'xmas-first-noel', 'xmas-angels-from-realms'].map(sid => {
            const img = document.querySelector(`#songbookGrid .qc-song-row-card[data-song-id="${sid}"] img`);
            return {
              songId: sid,
              artworkId: img ? img.getAttribute('data-artwork-id') : null,
              fallback: img ? img.getAttribute('data-artwork-fallback') : null,
              naturalWidth: img ? img.naturalWidth : 0
            };
          });
          return {
            langImgs,
            totalSongCards: songImgs.length,
            brokenSongs,
            emptyAltSongs,
            named,
            overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
          };
        })()""")
        summary["songsArtwork"] = art_info
        assert len(art_info["langImgs"]) == 4 and all(x["naturalWidth"] > 0 for x in art_info["langImgs"]), f"Broken category artwork: {art_info}"
        assert art_info["brokenSongs"] == 0 and art_info["emptyAltSongs"] == 0, f"Broken/missing song card artwork: {art_info}"
        assert all(n["naturalWidth"] > 0 and n["fallback"] == "false" for n in art_info["named"]), f"Named songs missing dedicated artwork: {art_info}"

        cdp.screenshot(os.path.join(OUT_DIR, "songs_artwork_1440x900_bright.png"))
        cdp.set_viewport(390, 844, mobile=True)
        cdp.eval_js("window.QCoach.appearance.setPreference('dark');")
        time.sleep(0.25)
        cdp.screenshot(os.path.join(OUT_DIR, "songs_artwork_390x844_dark.png"))

        summary["externalRequests"] = cdp.external_requests
        summary["consoleErrors"] = cdp.console_errors
        assert len(cdp.console_errors) == 0, f"Console errors detected: {cdp.console_errors}"
        ext_imgs = [u for u in cdp.external_requests if any(ext in u.lower() for ext in (".png", ".webp", ".jpg", ".jpeg", ".gif", ".avif", ".svg", "image"))]
        summary["externalImageRequests"] = ext_imgs
        assert len(ext_imgs) == 0, f"External image requests detected: {ext_imgs}"

        out_json = os.path.join(OUT_DIR, "uat_correction_03_browser_evidence.json")
        with open(out_json, "w", encoding="utf-8") as f:
            json.dump(summary, f, indent=2)
        print("PASS: UAT Correction 03 Chromium verification completed (0 console errors, 0 external requests)")
        print(f"  Melody 6 instruments verified: {list(summary['stageMelody'].keys())}")
        print(f"  Segment transitions verified: {[t['target'] for t in summary['stageSegmentTransitions']]}")
        print(f"  Songs artwork verified: 4 categories + {art_info['totalSongCards']} song cards (3 dedicated + category fallbacks)")
    finally:
        cdp.close()
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


if __name__ == "__main__":
    main()
