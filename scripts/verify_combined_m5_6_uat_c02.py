#!/usr/bin/env python3
"""
QCoach Studio — Combined M5.6 Integration + UAT Correction 02 Browser Verification
Zero external runtime dependencies (Python 3 stdlib + system Chromium CDP).
Blocks all external/Supabase/CDN/YouTube traffic.

Verifies & captures PNG screenshots + machine-readable JSON sidecars under
COMBINED_M5_6_UAT_C02_EVIDENCE/:
  - Part A: Live M5.6 Coach introduction, genuine-completion debrief, abandon/no-debrief,
            help, next activity recommendation, playback suppression, 3 modalities,
            and Guest / Account A / Account B isolation.
  - Part B1: Light ('bright') theme WCAG 2.2 AA computed contrast across Learn, Songs, Stage, Tuner.
  - Part B2: Responsive layouts at 360x800, 390x844, 844x390, 915x412, 1024x768, 1280x800, 1440x900
             (Left = Chords/Melody + Pattern, Right = Lyrics/Bar + Contour on landscape/desktop).
  - Part B3: Redundant Strum button removed (4 pills: Chords, Bars, Melody, YouTube); Strum card kept.
  - Part B4: Melody 4-note rolling window + Plucking/Articulation pattern across all 6 instruments.
  - Part B5: Immediate Guitar -> Piano instrument switching updates Learn + Stage + Coach without refresh.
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
OUT_DIR = os.path.join(ROOT, 'COMBINED_M5_6_UAT_C02_EVIDENCE')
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
            if opcode in (0x1, 0x2):
                return data.decode('utf-8')

    def call(self, method, params=None):
        self.msg_id += 1
        cid = self.msg_id
        self._send_frame(json.dumps({'id': cid, 'method': method, 'params': params or {}}))
        while True:
            msg = json.loads(self._recv_frame())
            if msg.get('method') == 'Runtime.exceptionThrown':
                self.console_errors.append(msg.get('params', {}))
            if msg.get('id') == cid:
                if 'error' in msg:
                    raise RuntimeError(f"CDP {method} error: {msg['error']}")
                return msg.get('result', {})

    def eval_js(self, expr):
        res = self.call('Runtime.evaluate', {'expression': expr, 'returnByValue': True, 'awaitPromise': True})
        if 'exceptionDetails' in res:
            raise RuntimeError(f"JS exception: {res['exceptionDetails']}")
        return res.get('result', {}).get('value')

    def set_viewport(self, w, h, mobile=True):
        self.call('Emulation.setDeviceMetricsOverride', {
            'width': w, 'height': h, 'deviceScaleFactor': 2 if mobile else 1, 'mobile': mobile
        })

    def screenshot(self, path):
        res = self.call('Page.captureScreenshot', {'format': 'png'})
        with open(path, 'wb') as f:
            f.write(base64.b64decode(res['data']))

    def close(self):
        try:
            self.sock.close()
        except Exception:
            pass


def build_offline_html():
    with open(os.path.join(ROOT, 'index.html'), 'r', encoding='utf-8') as f:
        html = f.read()
    html = re.sub(r'<script[^>]+src="https?://[^"]+"[^>]*></script>', '', html)
    html = re.sub(r'<link[^>]+href="https?://[^"]+"[^>]*>', '', html)
    def _inline(m):
        rel = m.group(1).lstrip('./')
        fp = os.path.join(ROOT, rel)
        if os.path.exists(fp):
            with open(fp, 'r', encoding='utf-8') as sf:
                return '<script>\n' + sf.read().replace('</script>', '<\\/script>') + '\n</script>'
        return m.group(0)
    html = re.sub(r'<script\s+src="(\./src/[^"]+)"\s*></script>', _inline, html)
    for inst in ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium']:
        sp = os.path.join(ROOT, 'assets', 'illustrations', f'{inst}.svg')
        if os.path.exists(sp):
            with open(sp, 'rb') as sf:
                b64 = base64.b64encode(sf.read()).decode('ascii')
            html = html.replace(f'./assets/illustrations/{inst}.svg', f'data:image/svg+xml;base64,{b64}')
    mem_ls = '<script>try{localStorage.setItem("__t","1");localStorage.removeItem("__t");}catch(e){const _m=new Map();Object.defineProperty(window,"localStorage",{value:{getItem:k=>_m.has(k)?_m.get(k):null,setItem:(k,v)=>_m.set(k,String(v)),removeItem:k=>_m.delete(k),clear:()=>_m.clear()}});}</script>'
    return html.replace('<head>', '<head>' + mem_ls, 1)


def main():
    s = socket.socket()
    s.bind(('127.0.0.1', 0))
    cdp_port = s.getsockname()[1]
    s.close()
    prof_dir = tempfile.mkdtemp(prefix='qc_c02_')
    proc = subprocess.Popen([
        'chromium', '--headless=new', '--disable-gpu', '--no-sandbox',
        '--disable-dev-shm-usage', '--disable-extensions', '--disable-background-networking',
        f'--user-data-dir={prof_dir}', f'--remote-debugging-port={cdp_port}',
        '--window-size=390,844', 'about:blank'
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    ws_url = None
    for _ in range(50):
        try:
            with urllib.request.urlopen(f'http://127.0.0.1:{cdp_port}/json', timeout=1) as r:
                for t in json.loads(r.read().decode('utf-8')):
                    if t.get('type') == 'page' and t.get('webSocketDebuggerUrl'):
                        ws_url = t['webSocketDebuggerUrl']
                        break
            if ws_url:
                break
        except Exception:
            time.sleep(0.15)
    assert ws_url, "Could not connect to Chromium CDP"

    cdp = SimpleCDPClient(ws_url)
    summary = {
        'runAt': datetime.now(timezone.utc).isoformat(),
        'partA_liveCoach': {},
        'partB1_lightContrast': {},
        'partB2_responsive': {},
        'partB3_strumRemoved': {},
        'partB4_melodySixInstruments': {},
        'partB5_instrumentSwitch': {},
        'consoleErrors': []
    }
    try:
        cdp.call('Page.enable')
        cdp.call('Runtime.enable')
        cdp.call('Network.enable')
        cdp.call('Network.setBlockedURLs', {
            'urls': ['*supabase.co*', '*googleapis.com*', '*gstatic.com*', '*tailwindcss.com*', '*cdnjs.cloudflare.com*', '*youtube.com*']
        })
        cdp.set_viewport(390, 844, mobile=True)
        fid = cdp.call('Page.getFrameTree')['frameTree']['frame']['id']
        cdp.call('Page.setDocumentContent', {'frameId': fid, 'html': build_offline_html()})
        time.sleep(1.5)

        cdp.eval_js("""
        (() => {
          localStorage.setItem('qcoach_onboarding_state_v2', JSON.stringify({ completed: true, instrument: 'ukulele' }));
          const modal = document.getElementById('instrumentOnboardingModalBackdrop');
          if (modal) modal.classList.add('hidden');
          if (typeof switchTab === 'function') switchTab('stage');
          if (typeof renderFretboardStage === 'function') renderFretboardStage();
          return true;
        })()
        """)
        time.sleep(0.3)

        # ---- PART A: Live M5.6 Integration Verification ----
        summary['partA_liveCoach'] = cdp.eval_js("""
        (() => {
          const bridge = window.QCoachM56LiveBridge;
          const coach = window.QCoach && window.QCoach.coach;
          if (!bridge || !coach) return { error: 'bridge_missing' };

          // 1. Introduction (no autoplay when userInitiated=false)
          const intro = bridge.prepareIntroduction({
            instrumentId: 'ukulele', activityId: 'drill-ch-c', activityTitle: 'C Major Mastery',
            objective: 'Strum cleanly.', sessionToken: 'live_sess_1', userInitiated: false
          });
          const captionAfterIntro = document.getElementById('stageCoachCaption')?.textContent || '';

          // 2. Non-genuine completion (abandon/interrupt) -> skipped, no debrief
          const abandon = bridge.handleActivityCompleted({
            instrumentId: 'ukulele', activityId: 'drill-ch-c', genuineCompletion: false
          });

          // 3. Genuine completion -> debrief rendered + live region updated
          const debrief = bridge.handleActivityCompleted({
            instrumentId: 'ukulele', activityId: 'drill-ch-c', activityTitle: 'C Major Mastery',
            genuineCompletion: true, sessionToken: 'live_sess_1', userInitiated: false,
            evidence: [{
              instrumentId: 'ukulele', activityId: 'drill-ch-c', evidenceClass: 'audio_independent',
              confidence: 'high', verification_status: 'client_reported',
              metrics: { chord_accuracy: 0.91, strum_rhythm: 0.68 }
            }]
          });
          const captionAfterDebrief = document.getElementById('stageCoachCaption')?.textContent || '';
          const liveRegionText = document.getElementById('qcStageShellLiveRegion')?.textContent || '';

          // 4. Next activity recommendation -> real unlocked catalogue ID
          const rec = bridge.recommendNextActivity({ instrumentId: 'ukulele', activityId: 'drill-ch-c' });

          // 5. Help request + playback suppression
          bridge.onPlaybackStateChange(true);
          const helpPlaying = bridge.requestHelp({ instrumentId: 'ukulele', activityId: 'drill-ch-c', allowDuringPlay: false });
          bridge.onPlaybackStateChange(false);
          const helpStopped = bridge.requestHelp({ instrumentId: 'ukulele', activityId: 'drill-ch-c', allowDuringPlay: false });

          // 6. Guest / Account A / Account B modality isolation
          const uA = { id: 'synth-acct-a' };
          const uB = { id: 'synth-acct-b' };
          coach.profile.setModality('text_only');
          coach.profile.setModality('voice_only', { user: uA });
          coach.profile.setModality('voice_text', { user: uB });
          const isolation = {
            guest: coach.profile.getModality(),
            acctA: coach.profile.getModality({ user: uA }),
            acctB: coach.profile.getModality({ user: uB })
          };
          coach.profile.setModality('voice_text'); // restore guest default

          return {
            introIdentity: intro.teacherIdentity,
            introAutoplaySuppressed: intro.presentation.spoken === false,
            captionAfterIntro,
            abandonSkipped: abandon.skipped === true,
            debriefOutcome: debrief.decision.outcome,
            captionAfterDebrief,
            liveRegionUpdated: liveRegionText === captionAfterDebrief && liveRegionText.length > 0,
            nextActivityId: rec.recommendation ? rec.recommendation.activityId : null,
            nextUsesStageContract: Boolean(rec.launchPayload && rec.launchPayload.usesExistingStageLaunchContract),
            helpSuppressedDuringPlay: helpPlaying.presentation.reason === 'suppressed_during_active_play',
            helpAfterStopReason: helpStopped.presentation.reason,
            isolation
          };
        })()
        """)

        # ---- PART B3: Redundant Strum View Removed ----
        summary['partB3_strumRemoved'] = cdp.eval_js("""
        (() => {
          const segs = Array.from(document.querySelectorAll('#stageViewSegmentBar [data-stage-seg]')).map(b => b.getAttribute('data-stage-seg'));
          const strumCardPresent = Boolean(document.getElementById('stageStrumVisualCard'));
          const strumVisibleInChords = !document.getElementById('stageStrumVisualCard').classList.contains('hidden');
          return { segs, hasStrumTab: segs.includes('strum'), strumCardPresent, strumVisibleInChords };
        })()
        """)

        # ---- PART B1: Light ('bright') Theme Readability & Measured Contrast ----
        cdp.eval_js("window.QCoach.appearance.setPreference('bright');")
        time.sleep(0.2)
        summary['partB1_lightContrast'] = cdp.eval_js(r"""
        (() => {
          const parseRgb = (str) => {
            const m = String(str || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
            return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
          };
          const lum = ([r, g, b]) => {
            const f = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
            return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
          };
          const cr = (fg, bg) => {
            if (!fg || !bg) return null;
            const l1 = lum(fg), l2 = lum(bg);
            return Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100;
          };
          const rootCs = getComputedStyle(document.documentElement);
          const checkPair = (fgVar, bgVar) => {
            const d = document.createElement('div');
            d.style.color = `var(${fgVar})`;
            d.style.backgroundColor = `var(${bgVar})`;
            document.body.appendChild(d);
            const cs = getComputedStyle(d);
            const ratio = cr(parseRgb(cs.color), parseRgb(cs.backgroundColor));
            d.remove();
            return ratio;
          };
          return {
            theme: document.documentElement.getAttribute('data-theme'),
            textOnPage: checkPair('--qc-color-text', '--qc-color-page'),
            textOnSurface: checkPair('--qc-color-text', '--qc-color-surface'),
            mutedOnSurface: checkPair('--qc-color-text-muted', '--qc-color-surface'),
            accentTextOnSurface: checkPair('--qc-color-accent-text', '--qc-color-surface'),
            accentContrastOnAccent: checkPair('--qc-color-accent-contrast', '--qc-color-accent'),
            successTextOnSurface: checkPair('--qc-color-success-text', '--qc-color-surface'),
            infoTextOnSurface: checkPair('--qc-color-info-text', '--qc-color-surface'),
            dangerTextOnSurface: checkPair('--qc-color-danger-text', '--qc-color-surface'),
            disabledTextOnDisabled: checkPair('--qc-color-disabled-text', '--qc-color-disabled')
          };
        })()
        """)
        # Capture Light theme across Learn, Songs, Stage, Tuner at 390x844
        for tab in ['learn', 'songbook', 'stage', 'tuner']:
            cdp.eval_js(f"switchTab('{tab}'); window.scrollTo(0,0);")
            time.sleep(0.25)
            cdp.screenshot(os.path.join(OUT_DIR, f"light_{tab}_390x844.png"))

        # ---- PART B2: Responsive Layouts across all required viewports ----
        cdp.eval_js("switchTab('stage');")
        responsive_cases = [
            ('portrait_360x800', 360, 800, True, 'bright'),
            ('portrait_390x844', 390, 844, True, 'dark'),
            ('landscape_phone_844x390', 844, 390, True, 'dark'),
            ('landscape_phone_915x412', 915, 412, True, 'bright'),
            ('tablet_1024x768', 1024, 768, False, 'light'),
            ('desktop_1280x800', 1280, 800, False, 'bright'),
            ('desktop_1440x900', 1440, 900, False, 'dark')
        ]
        for label, w, h, mob, theme in responsive_cases:
            cdp.set_viewport(w, h, mobile=mob)
            cdp.eval_js(f"window.QCoach.appearance.setPreference('{theme}'); renderFretboardStage(); window.scrollTo(0,0);")
            time.sleep(0.25)
            meta = cdp.eval_js("""
            (() => {
              const ref = document.querySelector('.qc-stage-col-ref')?.getBoundingClientRect();
              const lyr = document.querySelector('.qc-stage-col-lyrics')?.getBoundingClientRect();
              return {
                viewport: { width: window.innerWidth, height: window.innerHeight },
                theme: document.documentElement.getAttribute('data-theme'),
                horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
                twoColumnSideBySide: Boolean(ref && lyr && Math.abs(ref.top - lyr.top) < 30 && ref.left < lyr.left),
                refLeft: ref ? Math.round(ref.left) : null,
                lyricsLeft: lyr ? Math.round(lyr.left) : null
              };
            })()
            """)
            cdp.screenshot(os.path.join(OUT_DIR, f"stage_{label}_{theme}.png"))
            with open(os.path.join(OUT_DIR, f"stage_{label}_{theme}.json"), 'w', encoding='utf-8') as jf:
                json.dump(meta, jf, indent=2)
            summary['partB2_responsive'][label] = meta

        # ---- PART B4: Melody View Redesign across all 6 instruments ----
        cdp.set_viewport(390, 844, mobile=True)
        cdp.eval_js("window.QCoach.appearance.setPreference('dark'); document.querySelector('#stageViewSegmentBar [data-stage-seg=\"melody\"]')?.click();")
        time.sleep(0.25)
        for inst in ['ukulele', 'guitar', 'bass', 'piano', 'harmonium', 'harmonica']:
            m_info = cdp.eval_js(f"""
            (() => {{
              window.QCoach.storage.setActiveInstrumentId('{inst}');
              if (typeof window.qcoachSyncInstrumentUi === 'function') window.qcoachSyncInstrumentUi(false);
              if (typeof renderFretboardStage === 'function') renderFretboardStage();
              const panel = document.getElementById('stageFourChordPanel');
              const cards = Array.from(document.querySelectorAll('#stageFourChordStrip .qc-four-chord-card'));
              const eyebrow = document.getElementById('stagePatternEyebrow')?.textContent?.trim() || '';
              const legacyHidden = document.getElementById('stageLegacyEngineHost')?.classList.contains('hidden');
              return {{
                instrument: panel?.getAttribute('data-instrument'),
                stageMode: panel?.getAttribute('data-stage-mode'),
                noteCardCount: cards.length,
                notes: cards.map(c => c.getAttribute('data-note')),
                patternEyebrow: eyebrow,
                legacyHidden: Boolean(legacyHidden),
                horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
              }};
            }})()
            """)
            summary['partB4_melodySixInstruments'][inst] = m_info
            if inst in ('ukulele', 'piano', 'harmonica'):
                cdp.screenshot(os.path.join(OUT_DIR, f"stage_melody_{inst}_390x844_dark.png"))

        # Switch back to Chords view
        cdp.eval_js("document.querySelector('#stageViewSegmentBar [data-stage-seg=\"chords\"]')?.click();")

        # ---- PART B5: Immediate Instrument Switching (Guitar -> Piano) without refresh ----
        summary['partB5_instrumentSwitch'] = cdp.eval_js("""
        (() => {
          switchTab('learn');
          window.QCoach.instruments.selectInstrument('guitar', { state });
          window.qcoachSyncInstrumentUi(true);
          const guitarHeroTitle = document.getElementById('learnHeroNextTitle')?.textContent?.trim() || '';
          const guitarHeader = document.getElementById('headerInstrumentContext')?.textContent?.trim() || '';

          window.QCoach.instruments.selectInstrument('piano', { state });
          window.qcoachSyncInstrumentUi(true);
          const pianoHeroTitle = document.getElementById('learnHeroNextTitle')?.textContent?.trim() || '';
          const pianoHeader = document.getElementById('headerInstrumentContext')?.textContent?.trim() || '';
          const pianoArtSrc = document.getElementById('learnHeroInstrumentArt')?.getAttribute('src') || '';

          return {
            guitarHeader,
            guitarHeroTitle,
            pianoHeader,
            pianoHeroTitle,
            immediateHeaderChanged: guitarHeader !== pianoHeader && /Piano/i.test(pianoHeader),
            immediateHeroChanged: guitarHeroTitle !== pianoHeroTitle,
            pianoArtUpdated: /piano|data:image\/svg/i.test(pianoArtSrc)
          };
        })()
        """)
        cdp.screenshot(os.path.join(OUT_DIR, 'learn_after_guitar_to_piano_switch_390x844.png'))

        summary['consoleErrors'] = cdp.console_errors
        with open(os.path.join(OUT_DIR, 'combined_verification_summary.json'), 'w', encoding='utf-8') as sf:
            json.dump(summary, sf, indent=2)
        print(json.dumps(summary, indent=2))
    finally:
        cdp.close()
        proc.terminate()


if __name__ == '__main__':
    main()
