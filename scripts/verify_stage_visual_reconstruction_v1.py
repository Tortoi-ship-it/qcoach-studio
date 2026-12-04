#!/usr/bin/env python3
"""
QCoach Studio — Stage Visual Reconstruction V1 Browser-Runtime Verification
Zero external runtime dependencies (Python 3 stdlib + PIL + system Chromium CDP).
Blocks all external/Supabase network traffic and runs against local HTTP server.

Captures screenshots + JSON sidecars for:
  - Dark (data-theme="dark"), Medium (data-theme="light"), Light (data-theme="bright")
    at 390x844 (primary 9:19), 360x780, 412x892, 430x932, 1024x768, 1440x900
  - YouTube below-fold verification (closed vs expanded below #zoneBottomDock)
  - All 6 instruments Stage diagram verification (ukulele, guitar, bass, piano, harmonium, harmonica)
  - Wait for Me canonical state verification & System theme resolution (Dark / Light only)
  - Side-by-side comparison composites against the three original Artist Stage PNGs (if reference dir present)
"""
import base64
import functools
import http.server
import json
import os
import socket
import struct
import subprocess
import sys
import threading
import time
import urllib.request
from datetime import datetime, timezone

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT_DIR = os.path.join(ROOT, 'STAGE_VISUAL_RECONSTRUCTION_V1_EVIDENCE')
os.makedirs(OUT_DIR, exist_ok=True)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass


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
        self.console_errors = []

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
            if msg.get('method') == 'Runtime.exceptionThrown':
                self.console_errors.append(msg.get('params', {}))
            if msg.get('id') == cid:
                if 'error' in msg:
                    raise RuntimeError(f"CDP {method} error: {msg['error']}")
                return msg.get('result', {})

    def eval_js(self, expr):
        res = self.call('Runtime.evaluate', {
            'expression': expr,
            'returnByValue': True,
            'awaitPromise': True
        })
        if 'exceptionDetails' in res:
            raise RuntimeError(f"JS exception: {res['exceptionDetails']}")
        return res.get('result', {}).get('value')

    def set_viewport(self, width, height, mobile=True):
        self.call('Emulation.setDeviceMetricsOverride', {
            'width': width,
            'height': height,
            'deviceScaleFactor': 2 if mobile else 1,
            'mobile': mobile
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


import re

def build_offline_harness_html():
    with open(os.path.join(ROOT, 'index.html'), 'r', encoding='utf-8') as f:
        app_html = f.read()
    app_html = re.sub(r'<script[^>]+src="https?://[^"]+"[^>]*></script>', '', app_html)
    app_html = re.sub(r'<link[^>]+href="https?://[^"]+"[^>]*>', '', app_html)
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
    mem_ls = '<script>try{localStorage.setItem("__t","1");localStorage.removeItem("__t");}catch(e){const _m=new Map();Object.defineProperty(window,"localStorage",{value:{getItem:k=>_m.has(k)?_m.get(k):null,setItem:(k,v)=>_m.set(k,String(v)),removeItem:k=>_m.delete(k),clear:()=>_m.clear()}});}</script>'
    app_html = app_html.replace('<head>', '<head>' + mem_ls, 1)
    return app_html

def start_server():
    handler = functools.partial(QuietHandler, directory=ROOT)
    httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def launch_chromium(start_url='about:blank'):
    import tempfile
    s = socket.socket()
    s.bind(('127.0.0.1', 0))
    cdp_port = s.getsockname()[1]
    s.close()
    prof_dir = tempfile.mkdtemp(prefix='qc_cdp_')

    cmd = [
        'chromium',
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--disable-extensions',
        '--disable-background-networking',
        f'--user-data-dir={prof_dir}',
        f'--remote-debugging-port={cdp_port}',
        '--window-size=390,844',
        start_url
    ]
    proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ws_url = None
    for _ in range(50):
        try:
            with urllib.request.urlopen(f'http://127.0.0.1:{cdp_port}/json', timeout=1) as r:
                targets = json.loads(r.read().decode('utf-8'))
                for t in targets:
                    if t.get('type') == 'page' and t.get('webSocketDebuggerUrl'):
                        ws_url = t['webSocketDebuggerUrl']
                        break
            if ws_url:
                break
        except Exception:
            time.sleep(0.15)
    assert ws_url, "Failed to connect to Chromium CDP"
    return proc, ws_url


INSPECT_JS = r"""
(() => {
  const rect = (id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return {
      visible: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0,
      top: Math.round(r.top),
      bottom: Math.round(r.bottom),
      left: Math.round(r.left),
      right: Math.round(r.right),
      width: Math.round(r.width),
      height: Math.round(r.height)
    };
  };
  const fourCards = Array.from(document.querySelectorAll('#stageFourChordStrip .qc-four-chord-card')).map(c => ({
    chord: c.getAttribute('data-chord'),
    active: c.getAttribute('data-active') === 'true',
    hasSvg: Boolean(c.querySelector('svg')),
    width: Math.round(c.getBoundingClientRect().width)
  }));
  return {
    viewport: { width: window.innerWidth, height: window.innerHeight },
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    dataTheme: document.documentElement.getAttribute('data-theme'),
    dataThemePref: document.documentElement.getAttribute('data-theme-pref'),
    bodyHasStageActive: document.body.classList.contains('qc-stage-active'),
    titleText: (document.getElementById('qcStageShellTitle')?.textContent || '').trim(),
    subtitleText: (document.getElementById('qcStageShellSubtitle')?.textContent || '').trim(),
    barReadout: (document.getElementById('stageSongContextMeta')?.textContent || '').trim().replace(/\s+/g, ' '),
    upNextText: (document.getElementById('stageUpNextPill')?.textContent || '').trim().replace(/\s+/g, ' '),
    audioContextText: (document.getElementById('stageAudioContextPill')?.textContent || '').trim(),
    waitPressed: document.getElementById('btnStageDockWaitProxy')?.getAttribute('aria-pressed'),
    fourChordCount: fourCards.length,
    fourCards,
    strumStepCount: document.querySelectorAll('#stageStrumArrowsRow .qc-strum-step').length,
    lyricLineCount: document.querySelectorAll('#stageArtistLyricsBlock .qc-stage-lyric-line').length,
    rects: {
      heading: rect('qcStageShellBar'),
      segmentBar: rect('stageViewSegmentBar'),
      fourChordPanel: rect('stageFourChordPanel'),
      strumCard: rect('stageStrumVisualCard'),
      lyricsContourCard: rect('stageLyricsContourCard'),
      pitchContourWrap: rect('stagePitchContourWrap'),
      bottomDock: rect('zoneBottomDock'),
      primaryNav: rect('qcPrimaryNav'),
      youtubePanel: rect('stageYouTubePanel'),
      legacyHost: rect('stageLegacyEngineHost'),
      nowChordCard: rect('nowChordCard'),
      nextChordCard: rect('nextChordCard')
    }
  };
})()
"""


def main():
    httpd, port = start_server()
    proc, ws_url = launch_chromium('about:blank')
    cdp = SimpleCDPClient(ws_url)
    summary = {
        'runAt': datetime.now(timezone.utc).isoformat(),
        'captures': {},
        'youtubeBelowFold': {},
        'instruments': {},
        'themeMapping': {},
        'consoleErrors': []
    }
    try:
        cdp.call('Page.enable')
        cdp.call('Runtime.enable')
        cdp.call('Network.enable')
        # Block all external network traffic (Supabase, CDNs, fonts, YouTube)
        cdp.call('Network.setBlockedURLs', {
            'urls': [
                '*supabase.co*',
                '*googleapis.com*',
                '*gstatic.com*',
                '*tailwindcss.com*',
                '*cdnjs.cloudflare.com*',
                '*youtube.com*',
                '*ytimg.com*'
            ]
        })

        cdp.set_viewport(390, 844, mobile=True)
        frame_tree = cdp.call('Page.getFrameTree')
        frame_id = frame_tree['frameTree']['frame']['id']
        cdp.call('Page.setDocumentContent', {'frameId': frame_id, 'html': build_offline_harness_html()})
        time.sleep(1.5)

        # Open Stage with a real song loaded (first song with lyrics + chords)
        cdp.eval_js("""
        (() => {
          localStorage.setItem('qcoach_onboarding_state_v2', JSON.stringify({ completed: true, instrument: 'ukulele' }));
          const modal = document.getElementById('instrumentOnboardingModalBackdrop');
          if (modal) modal.classList.add('hidden');
          if (typeof switchTab === 'function') switchTab('stage');
          if (typeof selectSongById === 'function' && typeof getCurrentSong === 'function') {
            const cur = getCurrentSong();
            if (cur && cur.id) selectSongById(cur.id);
          }
          if (typeof renderFretboardStage === 'function') renderFretboardStage();
          window.scrollTo(0, 0);
          return true;
        })()
        """)
        time.sleep(0.5)

        # 1. Capture primary viewports across Dark, Medium (light), Light (bright)
        themes = [
            ('dark', 'dark'),
            ('medium', 'light'),
            ('light', 'bright')
        ]
        viewports = [
            (390, 844, True),
            (360, 780, True),
            (412, 892, True),
            (430, 932, True),
            (1024, 768, False),
            (1440, 900, False)
        ]

        for label, pref_key in themes:
            cdp.eval_js(f"""
            (() => {{
              if (window.QCoach && window.QCoach.appearance) {{
                window.QCoach.appearance.setPreference('{pref_key}');
              }} else {{
                document.documentElement.setAttribute('data-theme', '{pref_key}');
                document.documentElement.setAttribute('data-theme-pref', '{pref_key}');
              }}
              if (typeof renderFretboardStage === 'function') renderFretboardStage();
              return document.documentElement.getAttribute('data-theme');
            }})()
            """)
            time.sleep(0.2)
            for w, h, is_mob in viewports:
                # Capture all 3 themes at 390x844 and 360x780; capture Dark at 412x892, 430x932, 1024x768, 1440x900 (plus Light at 1440x900)
                if (w, h) not in [(390, 844), (360, 780)] and label not in ('dark', 'light'):
                    continue
                cdp.set_viewport(w, h, mobile=is_mob)
                cdp.eval_js("window.scrollTo(0, 0);")
                time.sleep(0.25)
                key = f"stage_{label}_{w}x{h}"
                png_path = os.path.join(OUT_DIR, f"{key}.png")
                json_path = os.path.join(OUT_DIR, f"{key}.json")
                cdp.screenshot(png_path)
                meta = cdp.eval_js(INSPECT_JS)
                with open(json_path, 'w', encoding='utf-8') as jf:
                    json.dump(meta, jf, indent=2)
                summary['captures'][key] = {
                    'horizontalOverflow': meta['horizontalOverflow'],
                    'dataTheme': meta['dataTheme'],
                    'fourChordCount': meta['fourChordCount'],
                    'strumStepCount': meta['strumStepCount'],
                    'lyricLineCount': meta['lyricLineCount'],
                    'legacyNowVisible': meta['rects']['nowChordCard']['visible'] if meta['rects']['nowChordCard'] else False,
                    'dockBottom': meta['rects']['bottomDock']['bottom'] if meta['rects']['bottomDock'] else None,
                    'navTop': meta['rects']['primaryNav']['top'] if meta['rects']['primaryNav'] else None,
                    'youtubeVisible': meta['rects']['youtubePanel']['visible'] if meta['rects']['youtubePanel'] else False
                }

        # 2. YouTube below-fold verification at 390x844 Dark
        cdp.set_viewport(390, 844, mobile=True)
        cdp.eval_js("""
        (() => {
          if (window.QCoach && window.QCoach.appearance) window.QCoach.appearance.setPreference('dark');
          window.scrollTo(0, 0);
          return true;
        })()
        """)
        time.sleep(0.2)
        yt_before = cdp.eval_js(INSPECT_JS)
        cdp.eval_js("document.querySelector('#stageViewSegmentBar [data-stage-seg=\"youtube\"]')?.click();")
        time.sleep(0.35)
        yt_after = cdp.eval_js("""
        (() => {
          const dock = document.getElementById('zoneBottomDock').getBoundingClientRect();
          const yt = document.getElementById('stageYouTubePanel').getBoundingClientRect();
          const ytHidden = document.getElementById('stageYouTubePanel').classList.contains('hidden');
          return {
            ytHidden,
            dockBottomDocY: Math.round(dock.bottom + window.scrollY),
            ytTopDocY: Math.round(yt.top + window.scrollY),
            ytBelowDock: (yt.top + window.scrollY) >= (dock.bottom + window.scrollY - 2),
            scrollY: Math.round(window.scrollY)
          };
        })()
        """)
        cdp.screenshot(os.path.join(OUT_DIR, 'stage_dark_390x844_youtube_below_fold.png'))
        summary['youtubeBelowFold'] = {
            'closedInitially': not yt_before['rects']['youtubePanel']['visible'],
            'expandedAfterClick': not yt_after['ytHidden'],
            'ytBelowDock': yt_after['ytBelowDock'],
            'dockBottomDocY': yt_after['dockBottomDocY'],
            'ytTopDocY': yt_after['ytTopDocY']
        }
        # Close YouTube again
        cdp.eval_js("document.getElementById('btnStageYtBackToStage')?.click();")
        time.sleep(0.2)

        # 3. All 6 instruments Stage diagram verification
        for inst in ['ukulele', 'guitar', 'bass', 'piano', 'harmonium', 'harmonica']:
            inst_res = cdp.eval_js(f"""
            (() => {{
              if (window.QCoach && window.QCoach.storage && typeof window.QCoach.storage.setActiveInstrumentId === 'function') {{
                window.QCoach.storage.setActiveInstrumentId('{inst}');
              }}
              if (typeof state !== 'undefined') state.activeInstrument = '{inst}';
              if (typeof renderFretboardStage === 'function') renderFretboardStage();
              const panel = document.getElementById('stageFourChordPanel');
              const svgs = Array.from(document.querySelectorAll('#stageFourChordStrip .qc-four-chord-svg svg'));
              const viewBoxes = svgs.map(s => s.getAttribute('viewBox') || '');
              return {{
                instrumentAttr: panel ? panel.getAttribute('data-instrument') : null,
                cardCount: document.querySelectorAll('#stageFourChordStrip .qc-four-chord-card').length,
                svgCount: svgs.length,
                sampleViewBox: viewBoxes[0] || ''
              }};
            }})()
            """)
            summary['instruments'][inst] = inst_res

        # Restore Ukulele
        cdp.eval_js("if (window.QCoach && window.QCoach.storage && typeof window.QCoach.storage.setActiveInstrumentId === 'function') window.QCoach.storage.setActiveInstrumentId('ukulele'); if (typeof renderFretboardStage === 'function') renderFretboardStage();")

        # 4. Theme labels & System resolution verification
        summary['themeMapping'] = cdp.eval_js("""
        (() => {
          const radios = Array.from(document.querySelectorAll('#appearanceThemeRadioGroup [data-theme-pref]')).map(b => ({
            pref: b.getAttribute('data-theme-pref'),
            label: b.textContent.replace('✓', '').trim()
          }));
          const app = window.QCoach && window.QCoach.appearance;
          return {
            radios,
            sysDark: app ? app.detectSystemTheme({ systemPrefersDark: true }) : null,
            sysLight: app ? app.detectSystemTheme({ systemPrefersDark: false }) : null,
            labels: app ? app.PREFERENCE_LABELS : null
          };
        })()
        """)

        summary['consoleErrors'] = cdp.console_errors
        with open(os.path.join(OUT_DIR, 'verification_summary.json'), 'w', encoding='utf-8') as sf:
            json.dump(summary, sf, indent=2)

        # 5. Build side-by-side comparison composites against artist PNGs if available
        ref_dir = os.path.abspath(os.path.join(ROOT, '..', 'kit', 'QCoach_Stage_Visual_Reconstruction_V1_Developer_Kit_2026-12-03', '02_ARTIST_STAGE_REFERENCES'))
        if os.path.isdir(ref_dir):
            try:
                from PIL import Image, ImageDraw
                ref_map = [
                    ('dark', 'Dark Theme Stage Page.png', 'stage_dark_390x844.png'),
                    ('medium', 'Medium Theme Stage Page.png', 'stage_medium_390x844.png'),
                    ('light', 'Bright Theme Stage Page.png', 'stage_light_390x844.png'),
                ]
                for theme_name, ref_file, cap_file in ref_map:
                    ref_path = os.path.join(ref_dir, ref_file)
                    cap_path = os.path.join(OUT_DIR, cap_file)
                    if os.path.exists(ref_path) and os.path.exists(cap_path):
                        im_ref = Image.open(ref_path).convert('RGB')
                        im_cap = Image.open(cap_path).convert('RGB')
                        target_h = 844
                        ref_w = int(im_ref.width * (target_h / im_ref.height))
                        cap_w = int(im_cap.width * (target_h / im_cap.height))
                        im_ref_r = im_ref.resize((ref_w, target_h), Image.Resampling.LANCZOS)
                        im_cap_r = im_cap.resize((cap_w, target_h), Image.Resampling.LANCZOS)
                        gap = 24
                        header_h = 34
                        canvas = Image.new('RGB', (ref_w + cap_w + gap * 3, target_h + header_h + gap), (24, 24, 28))
                        draw = ImageDraw.Draw(canvas)
                        draw.text((gap, 10), f"ARTIST REFERENCE ({theme_name.upper()})", fill=(245, 240, 230))
                        draw.text((gap * 2 + ref_w, 10), f"QCOACH RECONSTRUCTED 390x844 ({theme_name.upper()})", fill=(255, 191, 74))
                        canvas.paste(im_ref_r, (gap, header_h))
                        canvas.paste(im_cap_r, (gap * 2 + ref_w, header_h))
                        canvas.save(os.path.join(OUT_DIR, f"compare_{theme_name}_390x844.png"))
            except Exception as e:
                print("Composite warning:", e)

        print(json.dumps(summary, indent=2))
    finally:
        cdp.close()
        proc.terminate()
        httpd.shutdown()


if __name__ == '__main__':
    main()
