#!/usr/bin/env python3
"""
QCoach Studio — Visual Fidelity V1 Correction 01 Browser-Runtime Verification
Task ID: QCOACH-VISUAL-FIDELITY-V1-CORRECTION-01

Zero external runtime dependencies (Python 3 stdlib + system Chromium CDP).
Blocks all external/Supabase network traffic and runs in ONE continuous browser
page/context/session with a shared runId to verify:
  - C01: Canonical state.waitModeEnabled, single-delegate dock proxy, synchronized
         label/aria-pressed, and centralized single OFF->ON genuine song Recent recording.
  - C02: Full unwrapped Stage title visibility at 360x800 and 390x844 mobile viewports
         (no ellipsis, no clipping, no overlap, single title + single Bar readout).
  - C03: Same-session R13-05 Stage lifecycle verification (launch -> bar advance ->
         section update -> rerender -> activity switch) in ONE active DOM session.

Usage:
  python3 scripts/verify_r13_same_session_and_c01_c02.py
"""
import base64
import json
import os
import re
import socket
import struct
import subprocess
import sys
import time
import urllib.request
import uuid
from datetime import datetime, timezone

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
R13_DIR = os.path.join(ROOT, 'R13_GATE_SUPPLEMENTAL_EVIDENCE')
os.makedirs(R13_DIR, exist_ok=True)


class SimpleCDPClient:
    def __init__(self, ws_url):
        assert ws_url.startswith('ws://')
        rest = ws_url[5:]
        host_port, path = rest.split('/', 1)
        path = '/' + path
        host, port = host_port.split(':')
        self.sock = socket.create_connection((host, int(port)), timeout=30)
        key = base64.b64encode(os.urandom(16)).decode('ascii')
        req = (
            f"GET {path} HTTP/1.1\r\n"
            f"Host: {host_port}\r\n"
            f"Upgrade: websocket\r\n"
            f"Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            f"Sec-WebSocket-Version: 13\r\n\r\n"
        )
        self.sock.sendall(req.encode('ascii'))
        resp = b''
        while b'\r\n\r\n' not in resp:
            resp += self.sock.recv(4096)
        assert b'101' in resp.split(b'\r\n')[0], f"WS upgrade failed: {resp[:200]}"
        self.buf = resp.split(b'\r\n\r\n', 1)[1]
        self.msg_id = 0

    def _recv_exact(self, n):
        while len(self.buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise EOFError("WebSocket closed")
            self.buf += chunk
        out = self.buf[:n]
        self.buf = self.buf[n:]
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
        masked = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
        self.sock.sendall(bytes(header) + masked)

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
                raise EOFError("WS close frame")
            if opcode == 0x9:
                continue
            if opcode in (0x1, 0x2):
                return data.decode('utf-8')

    def call(self, method, params=None):
        self.msg_id += 1
        cid = self.msg_id
        self._send_frame(json.dumps({'id': cid, 'method': method, 'params': params or {}}))
        while True:
            raw = self._recv_frame()
            msg = json.loads(raw)
            if msg.get('id') == cid:
                if 'error' in msg:
                    raise RuntimeError(f"CDP {method} error: {msg['error']}")
                return msg.get('result', {})

    def eval_js(self, expr):
        res = self.call('Runtime.evaluate', {
            'expression': expr,
            'awaitPromise': True,
            'returnByValue': True
        })
        if 'exceptionDetails' in res:
            raise RuntimeError(f"JS exception: {res['exceptionDetails']}")
        return res.get('result', {}).get('value')

    def set_viewport(self, w, h):
        self.call('Emulation.setDeviceMetricsOverride', {
            'width': w, 'height': h, 'deviceScaleFactor': 1, 'mobile': w < 768
        })
        time.sleep(0.18)

    def screenshot(self, filepath):
        res = self.call('Page.captureScreenshot', {'format': 'png'})
        with open(filepath, 'wb') as f:
            f.write(base64.b64decode(res['data']))

    def close(self):
        try:
            self.sock.close()
        except Exception:
            pass


def build_offline_harness_html():
    with open(os.path.join(ROOT, 'index.html'), 'r', encoding='utf-8') as f:
        app_html = f.read()
    # Strip external CDN scripts in harness memory copy only
    app_html = re.sub(r'<script[^>]+src="https?://[^"]+"[^>]*></script>', '', app_html)
    def _inline_script(m):
        rel = m.group(1).lstrip('./')
        fp = os.path.join(ROOT, rel)
        if os.path.exists(fp):
            with open(fp, 'r', encoding='utf-8') as sf:
                return '<script>\n' + sf.read().replace('</script>', '<\\/script>') + '\n</script>'
        return m.group(0)
    app_html = re.sub(r'<script\s+src="(\./src/[^"]+)"\s*></script>', _inline_script, app_html)
    for inst in ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium']:
        sp = os.path.join(ROOT, 'assets', 'illustrations', f'{inst}.svg')
        if os.path.exists(sp):
            with open(sp, 'rb') as sf:
                b64 = base64.b64encode(sf.read()).decode('ascii')
            app_html = app_html.replace(f'./assets/illustrations/{inst}.svg', f'data:image/svg+xml;base64,{b64}')
    # In-memory localStorage fallback on opaque about:blank origin
    mem_ls = '<script>try{localStorage.setItem("__t","1");localStorage.removeItem("__t");}catch(e){const _m=new Map();Object.defineProperty(window,"localStorage",{value:{getItem:k=>_m.has(k)?_m.get(k):null,setItem:(k,v)=>_m.set(k,String(v)),removeItem:k=>_m.delete(k),clear:()=>_m.clear()}});}</script>'
    app_html = app_html.replace('<head>', '<head>' + mem_ls, 1)
    return app_html


def inspect_stage_dom(cdp):
    return cdp.eval_js(r"""(() => {
      const docEl = document.documentElement;
      const vw = window.innerWidth;
      const horizontalOverflow = docEl.scrollWidth > vw + 2;
      const isVisible = (el) => {
        if (!el) return false;
        if (el.hidden || el.classList.contains('hidden')) return false;
        const cs = getComputedStyle(el);
        return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0';
      };
      const titleEl = document.getElementById('qcStageShellTitle');
      const metaEl = document.getElementById('stageSongContextMeta');
      const badgeEl = document.getElementById('activeSectionBadge');
      const stageEl = document.getElementById('viewStage');
      const titleCs = titleEl ? getComputedStyle(titleEl) : null;
      const titleRect = titleEl ? titleEl.getBoundingClientRect() : null;
      const metaRect = (metaEl && isVisible(metaEl)) ? metaEl.getBoundingClientRect() : null;
      const badgeRect = (badgeEl && isVisible(badgeEl)) ? badgeEl.getBoundingClientRect() : null;

      let lineCount = 0;
      if (titleEl && titleEl.firstChild) {
        const range = document.createRange();
        range.selectNodeContents(titleEl);
        const rects = Array.from(range.getClientRects()).filter(r => r.width > 0 && r.height > 0);
        // Group rects by vertical band (within 4px) to count distinct painted lines
        const tops = [];
        for (const r of rects) {
          if (!tops.some(t => Math.abs(t - r.top) < 4)) tops.push(r.top);
        }
        lineCount = tops.length;
      }

      const overlaps = (a, b) => {
        if (!a || !b || a.width === 0 || b.width === 0) return false;
        return !(a.right <= b.left + 1 || a.left >= b.right - 1 || a.bottom <= b.top + 1 || a.top >= b.bottom - 1);
      };

      const visibleStageText = (stageEl && isVisible(stageEl))
        ? (stageEl.innerText || '').trim().replace(/\s+/g, ' ')
        : '';
      const barReadoutMatches = visibleStageText.match(/Bar\s+\d+\s*\/\s*\d+/gi) || [];

      const clipFindings = [];
      if (horizontalOverflow) clipFindings.push('horizontal-page-overflow');
      if (titleEl && titleEl.scrollWidth > titleEl.clientWidth + 2) clipFindings.push('title-horizontal-clip');
      if (titleEl && titleEl.scrollHeight > titleEl.clientHeight + 2) clipFindings.push('title-vertical-clip');
      if (overlaps(titleRect, metaRect)) clipFindings.push('title-meta-overlap');
      if (overlaps(titleRect, badgeRect)) clipFindings.push('title-badge-overlap');

      return {
        sessionToken: window.__qcSameSessionToken || null,
        domIdentityMatch: window.__qcStageTitleNode === titleEl,
        scrollWidth: docEl.scrollWidth,
        innerWidth: vw,
        horizontalOverflow,
        title: {
          visible: isVisible(titleEl),
          innerText: titleEl ? titleEl.innerText.trim() : '',
          textContent: titleEl ? titleEl.textContent.trim() : '',
          whiteSpace: titleCs ? titleCs.whiteSpace : null,
          textOverflow: titleCs ? titleCs.textOverflow : null,
          overflow: titleCs ? titleCs.overflow : null,
          clientWidth: titleEl ? titleEl.clientWidth : 0,
          scrollWidth: titleEl ? titleEl.scrollWidth : 0,
          clientHeight: titleEl ? titleEl.clientHeight : 0,
          scrollHeight: titleEl ? titleEl.scrollHeight : 0,
          renderedLineCount: lineCount
        },
        stageSongContextMeta: {
          visible: isVisible(metaEl),
          text: (metaEl && isVisible(metaEl)) ? metaEl.innerText.trim().replace(/\s+/g, ' ') : ''
        },
        visibleBarReadoutCount: barReadoutMatches.length,
        barReadoutMatches,
        activeSectionBadge: {
          visible: isVisible(badgeEl),
          text: (badgeEl && isVisible(badgeEl)) ? badgeEl.innerText.trim() : ''
        },
        clippingOrOverlap: clipFindings
      };
    })()""")


def main():
    run_id = f"vf-c01-{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}-{uuid.uuid4().hex[:8]}"
    print(f"=== QCoach Visual Fidelity V1 Correction 01 Browser Verification | runId={run_id} ===")

    app_html = build_offline_harness_html()
    dbg_port = 9239
    chromium_bin = os.environ.get('CHROMIUM_BIN', '/usr/bin/chromium')
    chrome = subprocess.Popen([
        chromium_bin,
        '--headless=new',
        '--no-sandbox',
        '--no-proxy-server',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        f'--remote-debugging-port={dbg_port}',
        'about:blank'
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    try:
        ws_url = None
        for _ in range(40):
            try:
                with urllib.request.urlopen(f'http://127.0.0.1:{dbg_port}/json/list', timeout=2) as r:
                    for tg in json.loads(r.read().decode('utf-8')):
                        if tg.get('type') == 'page' and tg.get('webSocketDebuggerUrl'):
                            ws_url = tg['webSocketDebuggerUrl']
                            break
                if ws_url:
                    break
            except Exception:
                time.sleep(0.25)
        assert ws_url, "Failed to connect to headless Chromium CDP"

        cdp = SimpleCDPClient(ws_url)
        cdp.call('Page.enable')
        cdp.call('Runtime.enable')
        cdp.call('Network.enable')
        cdp.call('Network.setBlockedURLs', {
            'urls': ['*supabase*', '*tailwindcss*', '*cdnjs*', '*googleapis*', '*gstatic*', '*youtube*', '*ytimg*']
        })
        cdp.set_viewport(390, 844)
        frame_id = cdp.call('Page.getFrameTree')['frameTree']['frame']['id']
        cdp.call('Page.setDocumentContent', {'frameId': frame_id, 'html': app_html})

        for _ in range(40):
            if cdp.eval_js('typeof window.QCoachVisualFidelityRuntime === "object" && typeof state === "object" && Array.isArray(state.songs) && state.songs.length > 0'):
                break
            time.sleep(0.25)
        time.sleep(0.35)

        # Anchor same-session identity token & DOM node reference (proves single continuous page/session)
        cdp.eval_js(f"""(() => {{
          window.__qcSameSessionToken = {json.dumps(run_id)};
          window.__qcStageTitleNode = document.getElementById('qcStageShellTitle');
          const m = document.getElementById('instrumentOnboardingModalBackdrop');
          if (m) m.classList.add('hidden');
          if (typeof applyThemePreference === 'function') applyThemePreference('dark', false);
        }})()""")

        # =====================================================================
        # PART 1: C01 — Wait for Me Canonical State & Genuine Recent Recording
        # =====================================================================
        c01_res = cdp.eval_js(r"""(() => {
          const origBtn = document.getElementById('btnToggleWaitMode');
          const dockBtn = document.getElementById('btnStageDockWaitProxy');
          const dockLbl = document.getElementById('stageDockWaitLabel');
          const vf = window.QCoach.visualFidelity;
          const calls = [];
          const origRec = vf.recordGenuineSongPlay;

          // Clear guest recent storage and spy on recordGenuineSongPlay via wrapper on QCoach.visualFidelity
          localStorage.removeItem(vf.getRecentStorageKey(null));
          window.QCoach.visualFidelity = Object.assign({}, vf, {
            recordGenuineSongPlay: function(id, opts) {
              calls.push({ id, at: Date.now() });
              return origRec(id, opts);
            }
          });

          // Pick a real song and open Stage (selection/startup must NOT record Recent)
          const song0 = state.songs[0];
          selectSongById(song0.id);
          switchTab('stage');
          renderFretboardStage();
          const afterSelectCalls = calls.length;
          const afterSelectRecent = vf.getRecentSongs({ user: null }).length;

          // 1. Original #btnToggleWaitMode OFF -> ON (must record ONCE)
          origBtn.click();
          const step1 = {
            waitModeEnabled: !!state.waitModeEnabled,
            origPressed: origBtn.getAttribute('aria-pressed'),
            dockPressed: dockBtn.getAttribute('aria-pressed'),
            dockLabel: dockLbl.textContent.trim(),
            callCount: calls.length,
            recentIds: vf.getRecentSongs({ user: null }).map(r => r.id)
          };

          // 2. Original #btnToggleWaitMode ON -> OFF (must NOT record)
          origBtn.click();
          const step2 = {
            waitModeEnabled: !!state.waitModeEnabled,
            origPressed: origBtn.getAttribute('aria-pressed'),
            dockPressed: dockBtn.getAttribute('aria-pressed'),
            dockLabel: dockLbl.textContent.trim(),
            callCount: calls.length
          };

          // 3. Dock #btnStageDockWaitProxy OFF -> ON (must delegate once & record EXACTLY +1)
          dockBtn.click();
          const step3 = {
            waitModeEnabled: !!state.waitModeEnabled,
            origPressed: origBtn.getAttribute('aria-pressed'),
            dockPressed: dockBtn.getAttribute('aria-pressed'),
            dockLabel: dockLbl.textContent.trim(),
            callCount: calls.length
          };

          // 4. Dock #btnStageDockWaitProxy ON -> OFF (must NOT record)
          dockBtn.click();
          const step4 = {
            waitModeEnabled: !!state.waitModeEnabled,
            origPressed: origBtn.getAttribute('aria-pressed'),
            dockPressed: dockBtn.getAttribute('aria-pressed'),
            dockLabel: dockLbl.textContent.trim(),
            callCount: calls.length
          };

          // 5. Non-song activity (guided drill): OFF -> ON must NOT record
          state.isDrillMode = true;
          state.activeDrillId = 'u1_d1';
          dockBtn.click();
          const step5NonSongOn = {
            waitModeEnabled: !!state.waitModeEnabled,
            callCount: calls.length
          };
          dockBtn.click(); // restore OFF
          state.isDrillMode = false;
          state.activeDrillId = null;

          // 6. Rerender/sync without user toggle must NOT record
          updateWaitModeButtonUi();
          renderFretboardStage();
          const afterRerenderCalls = calls.length;

          // Restore original vf reference
          window.QCoach.visualFidelity = vf;
          return {
            songId: song0.id,
            afterSelectCalls,
            afterSelectRecent,
            step1,
            step2,
            step3,
            step4,
            step5NonSongOn,
            afterRerenderCalls
          };
        })()""")

        assert c01_res['afterSelectCalls'] == 0 and c01_res['afterSelectRecent'] == 0, f"C01 fail on select: {c01_res}"
        assert c01_res['step1']['waitModeEnabled'] is True and c01_res['step1']['dockPressed'] == 'true' and c01_res['step1']['origPressed'] == 'true'
        assert c01_res['step1']['dockLabel'] == 'Wait for Me · On' and c01_res['step1']['callCount'] == 1
        assert c01_res['step2']['waitModeEnabled'] is False and c01_res['step2']['dockPressed'] == 'false' and c01_res['step2']['callCount'] == 1
        assert c01_res['step3']['waitModeEnabled'] is True and c01_res['step3']['dockPressed'] == 'true' and c01_res['step3']['callCount'] == 2
        assert c01_res['step4']['waitModeEnabled'] is False and c01_res['step4']['dockPressed'] == 'false' and c01_res['step4']['callCount'] == 2
        assert c01_res['step5NonSongOn']['waitModeEnabled'] is True and c01_res['step5NonSongOn']['callCount'] == 2
        assert c01_res['afterRerenderCalls'] == 2

        c01_report = {
            'runId': run_id,
            'criterion': 'C01',
            'status': 'PASS',
            'timestamp': datetime.now(timezone.utc).isoformat(),
            'results': c01_res
        }
        with open(os.path.join(R13_DIR, 'c01_wait_for_me_browser_verification.json'), 'w', encoding='utf-8') as f:
            json.dump(c01_report, f, indent=2)
        print("  [PASS] C01: Canonical state.waitModeEnabled, dock sync, single OFF->ON Recent recording, negative non-song/OFF/rerender checks")

        # =====================================================================
        # PART 2: C03 — Same-Session R13-05 Stage Lifecycle (ONE page, ONE DOM, ONE session)
        # =====================================================================
        cdp.set_viewport(390, 844)
        # Find a song with >= 2 sections and >= 4 bars so section update is real
        multi_song = cdp.eval_js("""(() => {
          const found = state.songs.find(s => Array.isArray(s.sections) && s.sections.length >= 2 && s.sections[0].bars && s.sections[0].bars.length >= 2 && s.sections[0].name !== s.sections[1].name) || state.songs[0];
          return { id: found.id, title: found.title, secCount: (found.sections || []).length };
        })()""")
        print(f"  [C03] Using real multi-section song: {multi_song}")

        steps = []

        def record_c03_step(step_key, description):
            cdp.eval_js("(() => { const tc = document.getElementById('toastContainer'); if (tc) tc.innerHTML = ''; })()")
            time.sleep(0.2)
            png_name = f"c03_r13_05_{step_key}.png"
            json_name = f"c03_r13_05_{step_key}.json"
            png_path = os.path.join(R13_DIR, png_name)
            cdp.screenshot(png_path)
            audit = inspect_stage_dom(cdp)
            assert audit['sessionToken'] == run_id, "Session token mismatch — page reloaded!"
            assert audit['domIdentityMatch'] is True, "Stage title DOM node replaced — not same session!"
            assert audit['horizontalOverflow'] is False, f"Overflow on {step_key}"
            assert audit['title']['visible'] is True and len(audit['title']['innerText']) > 0
            assert audit['visibleBarReadoutCount'] == 1, f"Expected 1 Bar readout on {step_key}, got {audit['visibleBarReadoutCount']} ({audit['barReadoutMatches']})"
            # Verify badge never repeats title or internal labels
            badge_txt = audit['activeSectionBadge']['text']
            if audit['activeSectionBadge']['visible']:
                assert badge_txt.lower() != audit['title']['innerText'].lower(), "Badge repeated title!"
                assert 'bar ' not in badge_txt.lower(), "Badge repeated Bar readout!"
                assert 'weak spot' not in badge_txt.lower() and 'coach drill' not in badge_txt.lower(), f"Internal label leaked in badge: {badge_txt}"
            sidecar = {
                'runId': run_id,
                'evidenceType': 'developer supplemental evidence submitted for independent architect review',
                'criterion': 'C03 / R13-05',
                'step': step_key,
                'description': description,
                'viewport': '390x844',
                'theme': 'dark',
                'screenshotPath': f"R13_GATE_SUPPLEMENTAL_EVIDENCE/{png_name}",
                'timestamp': datetime.now(timezone.utc).isoformat(),
                'audit': audit
            }
            with open(os.path.join(R13_DIR, json_name), 'w', encoding='utf-8') as f:
                json.dump(sidecar, f, indent=2)
            steps.append(sidecar)
            print(f"  [C03 PASS] {step_key}: title='{audit['title']['innerText']}' | meta='{audit['stageSongContextMeta']['text']}' | badge='{badge_txt}' (vis={audit['activeSectionBadge']['visible']}) | bars={audit['visibleBarReadoutCount']}")
            return audit

        # Step 1: Launch real song Stage session
        cdp.eval_js(f"""(() => {{
          selectSongById({json.dumps(multi_song['id'])});
          switchTab('stage');
          renderAll();
        }})()""")
        s1 = record_c03_step('step1_launch', 'Launch real song Stage session')

        # Step 2: Advance actual bar through real state + renderAll pathway
        cdp.eval_js("""(() => {
          state.currentBarIndex = 1;
          renderAll();
        })()""")
        s2 = record_c03_step('step2_bar_advance', 'Advance currentBarIndex from 0 to 1 via real renderAll()')
        assert s2['stageSongContextMeta']['text'] != s1['stageSongContextMeta']['text'], "Bar readout did not advance!"
        assert 'Bar 2/' in s2['stageSongContextMeta']['text'], f"Expected Bar 2/... got {s2['stageSongContextMeta']['text']}"

        # Step 3: Change section via canonical state.activeSectionIndex and verify distinct section label updates
        cdp.eval_js("""(() => {
          const song = getCurrentSong();
          if (song && song.sections && song.sections.length >= 2) {
            state.activeSectionIndex = 1;
            state.currentBarIndex = 0;
          }
          renderAll();
        })()""")
        s3 = record_c03_step('step3_section_update', 'Switch activeSectionIndex to 1 and verify #activeSectionBadge updates to distinct section')
        assert s3['activeSectionBadge']['visible'] is True, "Section badge must be visible on distinct section"
        assert s3['activeSectionBadge']['text'] != s1['activeSectionBadge']['text'], f"Expected section badge to change from {s1['activeSectionBadge']['text']} to a new section, got {s3['activeSectionBadge']['text']}" 

        # Step 4: Invoke real Stage rerender without leaving session
        cdp.eval_js("""(() => {
          renderAll();
          renderFretboardStage();
        })()""")
        s4 = record_c03_step('step4_rerender', 'Invoke real Stage rerender/update in same session')
        assert s4['title']['innerText'] == s3['title']['innerText']
        assert s4['stageSongContextMeta']['text'] == s3['stageSongContextMeta']['text']

        # Step 5: Switch from song activity to guided lesson/drill using existing lifecycle
        cdp.eval_js("""(() => {
          let drillObj = null;
          if (typeof getActiveCurriculumUnits === 'function') {
            const units = getActiveCurriculumUnits();
            if (units && units[0] && units[0].drills && units[0].drills[0]) drillObj = units[0].drills[0];
          }
          if (drillObj && typeof launchInteractiveDrill === 'function') {
            launchInteractiveDrill(drillObj, false);
          } else {
            const cta = document.getElementById('btnLearnPrimaryCta');
            if (cta) cta.click();
          }
          switchTab('stage');
          renderAll();
        })()""")
        s5 = record_c03_step('step5_activity_switch', 'Switch from song to guided lesson/drill via existing lifecycle')
        assert s5['title']['innerText'] != s1['title']['innerText'], f"Song title remained stale after switch: {s5['title']['innerText']}"

        trace_doc = {
            'runId': run_id,
            'evidenceLabel': 'developer supplemental evidence submitted for independent architect review',
            'r13GateStatus': 'NOT ACCEPTED — supplemental evidence only; architect decides separately',
            'samePageSameDomVerified': all(st['audit']['domIdentityMatch'] and st['audit']['sessionToken'] == run_id for st in steps),
            'stepCount': len(steps),
            'timestamp': datetime.now(timezone.utc).isoformat(),
            'steps': [
                {
                    'step': st['step'],
                    'title': st['audit']['title']['innerText'],
                    'stageSongContextMeta': st['audit']['stageSongContextMeta']['text'],
                    'visibleBarReadoutCount': st['audit']['visibleBarReadoutCount'],
                    'activeSectionBadgeVisible': st['audit']['activeSectionBadge']['visible'],
                    'activeSectionBadgeText': st['audit']['activeSectionBadge']['text'],
                    'horizontalOverflow': st['audit']['horizontalOverflow'],
                    'screenshotPath': st['screenshotPath']
                } for st in steps
            ]
        }
        with open(os.path.join(R13_DIR, 'c03_r13_05_same_session_trace.json'), 'w', encoding='utf-8') as f:
            json.dump(trace_doc, f, indent=2)

        # =====================================================================
        # PART 3: C02 — Full Long Stage Title Visibility at 360x800 and 390x844
        # =====================================================================
        long_title = '10,000 Reasons (Bless the Lord O My Soul) — Extended Congregation Arrangement'
        cdp.eval_js(f"""(() => {{
          selectSongById({json.dumps(multi_song['id'])});
          switchTab('stage');
          renderAll();
          const tEl = document.getElementById('qcStageShellTitle');
          if (tEl) tEl.textContent = {json.dumps(long_title)};
          const tc = document.getElementById('toastContainer');
          if (tc) tc.innerHTML = '';
        }})()""")

        for (w, h, th) in [(360, 800, 'dark'), (390, 844, 'bright')]:
            cdp.set_viewport(w, h)
            cdp.eval_js(f"""(() => {{
              if (typeof applyThemePreference === 'function') applyThemePreference('{th}', false);
              const tEl = document.getElementById('qcStageShellTitle');
              if (tEl) tEl.textContent = {json.dumps(long_title)};
              const tc = document.getElementById('toastContainer');
              if (tc) tc.innerHTML = '';
            }})()""")
            time.sleep(0.22)
            png_name = f"c02_r13_09_long_title_{w}x{h}.png"
            json_name = f"c02_r13_09_long_title_{w}x{h}.json"
            cdp.screenshot(os.path.join(R13_DIR, png_name))
            audit = inspect_stage_dom(cdp)

            # Strict C02 assertions
            assert audit['title']['innerText'] == long_title, "Full title text mismatch"
            assert audit['title']['whiteSpace'] == 'normal', f"Expected white-space:normal, got {audit['title']['whiteSpace']}"
            assert audit['title']['textOverflow'] != 'ellipsis', f"Ellipsis must be removed, got {audit['title']['textOverflow']}"
            assert audit['title']['overflow'] != 'hidden', f"Overflow hidden must be removed, got {audit['title']['overflow']}"
            assert audit['title']['scrollWidth'] <= audit['title']['clientWidth'] + 2, f"Title horizontally clipped: {audit['title']}"
            assert audit['title']['scrollHeight'] <= audit['title']['clientHeight'] + 2, f"Title vertically clipped: {audit['title']}"
            assert audit['title']['renderedLineCount'] >= 2, f"Expected multi-line wrap (>=2 lines), got {audit['title']['renderedLineCount']}"
            assert audit['visibleBarReadoutCount'] == 1, f"Expected 1 Bar readout, got {audit['visibleBarReadoutCount']}"
            assert audit['horizontalOverflow'] is False, "Page horizontal overflow detected!"
            assert len(audit['clippingOrOverlap']) == 0, f"Clipping/overlap found: {audit['clippingOrOverlap']}"

            c02_sidecar = {
                'runId': run_id,
                'evidenceLabel': 'developer supplemental evidence submitted for independent architect review',
                'criterion': 'C02 / R13-09',
                'viewport': f'{w}x{h}',
                'theme': th,
                'titleSourceString': long_title,
                'screenshotPath': f"R13_GATE_SUPPLEMENTAL_EVIDENCE/{png_name}",
                'timestamp': datetime.now(timezone.utc).isoformat(),
                'audit': audit
            }
            with open(os.path.join(R13_DIR, json_name), 'w', encoding='utf-8') as f:
                json.dump(c02_sidecar, f, indent=2)
            print(f"  [C02 PASS] {w}x{h} ({th}): lines={audit['title']['renderedLineCount']} whiteSpace={audit['title']['whiteSpace']} textOverflow={audit['title']['textOverflow']} overflow={audit['horizontalOverflow']} clip={audit['clippingOrOverlap']}")

        print(f"ALL C01, C02, C03 BROWSER-RUNTIME CHECKS PASSED! runId={run_id}")
        cdp.close()
    finally:
        chrome.terminate()


if __name__ == '__main__':
    main()
