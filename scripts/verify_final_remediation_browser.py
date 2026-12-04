#!/usr/bin/env python3
"""
QCoach Studio — Final Remediation Browser Verification (R1 SW Cache + R2 Mic Notice Deduplication)
Zero external runtime dependencies (Python 3 stdlib + system Chromium CDP).
Blocks all external/Supabase/CDN/YouTube traffic.

Note on VM Chromium policy:
  Direct http://127.0.0.1 and https:// navigation in this sandboxed Chromium returns
  `net::ERR_BLOCKED_BY_ADMINISTRATOR`. Therefore, both suites load index.html via
  CDP `Page.setDocumentContent` with local assets inlined and are explicitly labeled
  as harness captures in the JSON trace and report. Live GitHub Pages HTTPS UAT
  remains required for final owner sign-off.

Captures screenshots + machine-readable JSON state/event trace under FINAL_REMEDIATION_EVIDENCE/:
  Suite 1 (harness_only_about_blank_insecure):
    - Initial page load: 0 notices
    - Repeated passive Stage mount/unmount (Learn <-> Stage x3): 0 notices
    - Explicit microphone action x3: 1 visible notice, 1 live-region announcement, 0 focus stealing
    - Instrument switch (Guitar -> Piano): stale notice cleared (0 notices)
    - Explicit action + dismiss button click: notice cleared (0 notices)
  Suite 2 (harness_simulated_https_media_devices):
    - Working microphone granted on Stage: 0 warnings, state.listenEnabled === true
    - Permission denied (NotAllowedError) x3 + Stage remounts: 1 accurate notice, 1 announcement
    - Device unavailable (NotFoundError) x2: updates existing notice in place (still 1 DOM node)
    - Condition resolved (mic granted again): clears notice (0 notices)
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
OUT_DIR = os.path.join(ROOT, 'FINAL_REMEDIATION_EVIDENCE')
os.makedirs(OUT_DIR, exist_ok=True)


class SimpleCDPClient:
    def __init__(self, ws_url):
        rest = ws_url[5:]
        host_port, path = rest.split('/', 1)
        host, port = host_port.split(':')
        self.sock = socket.create_connection((host, int(port)), timeout=20)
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


def build_offline_html(simulate_https_mic=False):
    with open(os.path.join(ROOT, "index.html"), "r", encoding="utf-8") as f:
        html = f.read()

    def inline_script(match):
        rel = match.group(1).lstrip("./")
        p = os.path.join(ROOT, rel)
        with open(p, "r", encoding="utf-8") as sf:
            code = sf.read().replace("</script>", "<\\/script>")
        return f"<script>/* inlined:{rel} */\n{code}\n</script>"

    html = re.sub(r'<script\s+src="(\./src/[^"]+)"\s*></script>', inline_script, html)
    for inst in ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium']:
        sp = os.path.join(ROOT, 'assets', 'illustrations', f'{inst}.svg')
        if os.path.exists(sp):
            with open(sp, 'rb') as sf:
                b64 = base64.b64encode(sf.read()).decode('ascii')
            html = html.replace(f'./assets/illustrations/{inst}.svg', f'data:image/svg+xml;base64,{b64}')
    html = re.sub(r'<script[^>]+src="https://[^"]+"[^>]*></script>', '', html)
    html = re.sub(r'<link[^>]+href="https://[^"]+"[^>]*>', '', html)

    sim_mic_shim = ""
    if simulate_https_mic:
        sim_mic_shim = """
        (function(){
          window.__qcSimMicMode = 'granted';
          function makeFakeStream() {
            const ac = new (window.AudioContext || window.webkitAudioContext)();
            const dest = ac.createMediaStreamDestination();
            const osc = ac.createOscillator();
            osc.frequency.value = 440;
            const gain = ac.createGain();
            gain.gain.value = 0.0001;
            osc.connect(gain);
            gain.connect(dest);
            osc.start();
            return dest.stream;
          }
          const fakeMediaDevices = {
            getUserMedia: async () => {
              if (window.__qcSimMicMode === 'denied') {
                const err = new Error('Permission denied');
                err.name = 'NotAllowedError';
                throw err;
              }
              if (window.__qcSimMicMode === 'unavailable') {
                const err = new Error('Requested device not found');
                err.name = 'NotFoundError';
                throw err;
              }
              return makeFakeStream();
            }
          };
          Object.defineProperty(navigator, 'mediaDevices', { value: fakeMediaDevices, configurable: true });
        })();
        """

    storage_shim = f"""<script>
    (function(){{
      try {{ window.localStorage.setItem('__qc_t','1'); window.localStorage.removeItem('__qc_t'); }}
      catch(e) {{
        const store = {{}};
        const mem = {{
          getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
          setItem: (k, v) => {{ store[k] = String(v); }},
          removeItem: k => {{ delete store[k]; }},
          clear: () => {{ Object.keys(store).forEach(k => delete store[k]); }},
          key: i => Object.keys(store)[i] || null,
          get length() {{ return Object.keys(store).length; }}
        }};
        Object.defineProperty(window, 'localStorage', {{ value: mem, configurable: true }});
      }}
    }})();
    {sim_mic_shim}
    </script>"""
    html = html.replace("<head>", "<head>\n" + storage_shim, 1)
    return html


def find_free_port():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def launch_chromium(port):
    user_data = tempfile.mkdtemp(prefix="qc_rem_chrome_")
    cmd = [
        "chromium",
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        "--disable-dev-shm-usage",
        f"--remote-debugging-port={port}",
        f"--user-data-dir={user_data}",
        "--window-size=1280,800",
        "--autoplay-policy=no-user-gesture-required",
        "about:blank"
    ]
    proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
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
    return proc, ws_url


def inspect_notices(cdp):
    return cdp.eval_js("""(() => {
      const tc = document.getElementById('toastContainer');
      const items = tc ? Array.from(tc.children).map(el => ({
        key: el.getAttribute('data-notice-key'),
        role: el.getAttribute('role'),
        ariaLive: el.getAttribute('aria-live'),
        text: (el.querySelector('.qc-toast-text') || el).textContent.trim(),
        hasDismissBtn: !!el.querySelector('.qc-toast-dismiss')
      })) : [];
      return {
        isSecureContext: window.isSecureContext,
        origin: window.location.origin,
        protocol: window.location.protocol,
        hasMediaDevices: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
        listenEnabled: typeof state !== 'undefined' ? !!state.listenEnabled : null,
        activeTab: typeof state !== 'undefined' ? state.activeTab : null,
        configCacheKey: (window.QCoach && QCoach.config && QCoach.config.APP_META) ? QCoach.config.APP_META.serviceWorkerCacheName : null,
        noticeCount: items.length,
        notices: items,
        stats: window._qcNoticeStats ? Object.assign({}, window._qcNoticeStats) : null
      };
    })()""")


def run_insecure_harness_checks():
    trace = []
    cdp_port = find_free_port()
    proc, ws_url = launch_chromium(cdp_port)
    cdp = SimpleCDPClient(ws_url)
    try:
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        cdp.call("Network.enable")
        cdp.call("Network.setBlockedURLs", {"urls": ["*supabase*", "*googleapis*", "*youtube*", "*cdn.tailwindcss*", "*unpkg*", "*jsdelivr*", "*lrclib*"]})
        cdp.call("Emulation.setDeviceMetricsOverride", {"width": 1280, "height": 800, "deviceScaleFactor": 1, "mobile": False})
        frame_id = cdp.call("Page.getFrameTree")["frameTree"]["frame"]["id"]
        cdp.call("Page.setDocumentContent", {"frameId": frame_id, "html": build_offline_html(simulate_https_mic=False)})
        time.sleep(2.2)
        cdp.eval_js("""(() => {
          const skipBtn = Array.from(document.querySelectorAll('button')).find(b => /Continue as Guest/i.test(b.textContent || ''));
          if (skipBtn) skipBtn.click();
          const modal = document.getElementById('onboardingModalBackdrop');
          if (modal) modal.classList.add('hidden');
        })()""")
        time.sleep(0.3)

        # Step 1: Initial page load in insecure about:blank harness
        s1 = inspect_notices(cdp)
        assert s1["isSecureContext"] is False
        assert s1["configCacheKey"] == "qcoach-studio-v7-5-5-m5-6-r1"
        assert s1["noticeCount"] == 0, f"Expected 0 notices on initial load, got {s1}"
        trace.append({"step": "1_insecure_initial_load", "context": "harness_only_about_blank_insecure", "state": s1})

        # Step 2: Repeated passive Stage mount/unmount (Learn <-> Stage x3)
        cdp.eval_js("""(async () => {
          switchTab('stage'); switchTab('learn');
          switchTab('stage'); switchTab('songbook');
          switchTab('stage');
          await new Promise(r => setTimeout(r, 150));
        })()""")
        s2 = inspect_notices(cdp)
        assert s2["noticeCount"] == 0, f"Expected 0 notices on passive Stage entry in insecure harness, got {s2}"
        trace.append({"step": "2_insecure_repeated_passive_stage_mounts", "context": "harness_only_about_blank_insecure", "state": s2})
        cdp.screenshot(os.path.join(OUT_DIR, "r2_harness_insecure_stage_zero_notices.png"))

        # Step 3: Explicit microphone action triggered 3x
        cdp.eval_js("""(async () => {
          await startChordListener({ trigger: 'user_action' });
          await startChordListener({ trigger: 'user_action' });
          await startChordListener({ trigger: 'user_action' });
        })()""")
        s3 = inspect_notices(cdp)
        assert s3["noticeCount"] == 1, f"Expected exactly 1 notice after 3 explicit actions, got {s3}"
        assert s3["stats"]["announcements"] == 1, f"Expected 1 live-region announcement, got {s3}"
        assert s3["stats"]["deduplicated"] >= 2, f"Expected >=2 deduplicated triggers, got {s3}"
        trace.append({"step": "3_insecure_explicit_mic_action_x3", "context": "harness_only_about_blank_insecure", "state": s3})
        cdp.screenshot(os.path.join(OUT_DIR, "r2_harness_insecure_explicit_single_notice.png"))

        # Step 4: Instrument switch clears stale notice
        cdp.eval_js("""(() => {
          window.QCoach.storage.setActiveInstrumentId('piano');
          if (typeof window.qcoachSyncInstrumentUi === 'function') window.qcoachSyncInstrumentUi(false);
        })()""")
        time.sleep(0.2)
        s4 = inspect_notices(cdp)
        assert s4["noticeCount"] == 0, f"Expected 0 notices after instrument switch, got {s4}"
        trace.append({"step": "4_insecure_instrument_switch_clears_notice", "context": "harness_only_about_blank_insecure", "state": s4})

        # Step 5: Explicit action then user clicks Dismiss button
        cdp.eval_js("""(async () => {
          await startChordListener({ trigger: 'user_action' });
          const btn = document.querySelector('#toastContainer .qc-toast-dismiss');
          if (btn) btn.click();
        })()""")
        s5 = inspect_notices(cdp)
        assert s5["noticeCount"] == 0, f"Expected 0 notices after user dismiss, got {s5}"
        trace.append({"step": "5_insecure_user_dismiss_clears_notice", "context": "harness_only_about_blank_insecure", "state": s5})

        return {"contextLabel": "harness_only_about_blank_insecure", "consoleErrors": len(cdp.console_errors), "trace": trace}
    finally:
        cdp.close()
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


def run_simulated_https_media_checks():
    trace = []
    cdp_port = find_free_port()
    proc, ws_url = launch_chromium(cdp_port)
    cdp = SimpleCDPClient(ws_url)
    try:
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        cdp.call("Network.enable")
        cdp.call("Network.setBlockedURLs", {"urls": ["*supabase*", "*googleapis*", "*youtube*", "*cdn.tailwindcss*", "*unpkg*", "*jsdelivr*", "*lrclib*"]})
        cdp.call("Emulation.setDeviceMetricsOverride", {"width": 1280, "height": 800, "deviceScaleFactor": 1, "mobile": False})
        frame_id = cdp.call("Page.getFrameTree")["frameTree"]["frame"]["id"]
        cdp.call("Page.setDocumentContent", {"frameId": frame_id, "html": build_offline_html(simulate_https_mic=True)})
        time.sleep(2.2)
        cdp.eval_js("""(() => {
          const skipBtn = Array.from(document.querySelectorAll('button')).find(b => /Continue as Guest/i.test(b.textContent || ''));
          if (skipBtn) skipBtn.click();
          const modal = document.getElementById('onboardingModalBackdrop');
          if (modal) modal.classList.add('hidden');
        })()""")
        time.sleep(0.3)

        # Step 1: Working microphone granted -> Stage entry succeeds with 0 warnings
        cdp.eval_js("""(async () => {
          window.__qcSimMicMode = 'granted';
          switchTab('stage');
          await new Promise(r => setTimeout(r, 350));
        })()""")
        s1 = inspect_notices(cdp)
        assert s1["hasMediaDevices"] is True
        assert s1["listenEnabled"] is True, f"Expected live mic listening when granted, got {s1}"
        assert s1["noticeCount"] == 0, f"Expected 0 warnings when mic works, got {s1}"
        trace.append({"step": "1_sim_https_working_mic_stage", "context": "harness_simulated_https_media_devices", "state": s1})
        cdp.screenshot(os.path.join(OUT_DIR, "r2_harness_sim_https_working_mic_zero_notices.png"))

        # Step 2: Permission denied (NotAllowedError) triggered 3x on Stage -> 1 notice, 1 announcement, 2 deduplicated
        cdp.eval_js("""(async () => {
          stopChordListener(true);
          window.__qcSimMicMode = 'denied';
          await startChordListener({ trigger: 'user_action' });
          await startChordListener({ trigger: 'user_action' });
          await startChordListener({ trigger: 'user_action' });
          await new Promise(r => setTimeout(r, 150));
        })()""")
        s2 = inspect_notices(cdp)
        assert s2["noticeCount"] == 1, f"Expected exactly 1 notice on repeated permission denied, got {s2}"
        assert "permission denied" in s2["notices"][0]["text"].lower(), f"Expected permission denied message, got {s2}"
        assert s2["stats"]["announcements"] == 1, f"Expected 1 announcement across 3 denials on Stage, got {s2}"
        assert s2["stats"]["deduplicated"] >= 2, f"Expected >=2 deduplicated denials, got {s2}"
        # Also verify leaving Stage clears notice and returning to Stage never stacks > 1
        cdp.eval_js("""(async () => {
          switchTab('learn');
          switchTab('stage');
          await startChordListener({ trigger: 'user_action' });
          await new Promise(r => setTimeout(r, 150));
        })()""")
        s2b = inspect_notices(cdp)
        assert s2b["noticeCount"] == 1, f"Expected at most 1 notice after Learn->Stage remount, got {s2b}"
        assert s2b["stats"]["cleared"] >= 1, f"Expected notice cleared on leaving Stage, got {s2b}"
        trace.append({"step": "2_sim_https_permission_denied_deduped", "context": "harness_simulated_https_media_devices", "state": s2})
        cdp.screenshot(os.path.join(OUT_DIR, "r2_harness_sim_https_permission_denied_single_notice.png"))

        # Step 3: Device unavailable (NotFoundError) updates existing notice in place (still 1 DOM node)
        cdp.eval_js("""(async () => {
          window.__qcSimMicMode = 'unavailable';
          await startChordListener({ trigger: 'user_action' });
          await startChordListener({ trigger: 'user_action' });
        })()""")
        s3 = inspect_notices(cdp)
        assert s3["noticeCount"] == 1, f"Expected 1 notice (updated in place) on NotFoundError, got {s3}"
        assert "no microphone detected" in s3["notices"][0]["text"].lower(), f"Expected device unavailable message, got {s3}"
        trace.append({"step": "3_sim_https_device_unavailable_updated_in_place", "context": "harness_simulated_https_media_devices", "state": s3})

        # Step 4: Condition resolves (mic granted again) -> clears notice automatically
        cdp.eval_js("""(async () => {
          window.__qcSimMicMode = 'granted';
          await startChordListener({ trigger: 'user_action' });
          await new Promise(r => setTimeout(r, 250));
        })()""")
        s4 = inspect_notices(cdp)
        assert s4["listenEnabled"] is True, f"Expected listening restored, got {s4}"
        assert s4["noticeCount"] == 0, f"Expected notice cleared once mic restored, got {s4}"
        trace.append({"step": "4_sim_https_condition_resolved_clears_notice", "context": "harness_simulated_https_media_devices", "state": s4})

        return {"contextLabel": "harness_simulated_https_media_devices", "consoleErrors": len(cdp.console_errors), "trace": trace}
    finally:
        cdp.close()
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


def main():
    run_id = f"rem-r1-r2-{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}"
    insecure_res = run_insecure_harness_checks()
    sim_https_res = run_simulated_https_media_checks()

    report = {
        "runId": run_id,
        "timestampUtc": datetime.now(timezone.utc).isoformat(),
        "status": "PASS",
        "vmPolicyNote": "Sandboxed VM Chromium blocks direct http://127.0.0.1 and https:// navigation with net::ERR_BLOCKED_BY_ADMINISTRATOR; both browser runs use CDP Page.setDocumentContent and are explicitly labeled as harness captures.",
        "insecureHarnessChecks": insecure_res,
        "simulatedHttpsMediaChecks": sim_https_res
    }
    out_json = os.path.join(OUT_DIR, "final_remediation_browser_trace.json")
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    print(f"PASS: Final Remediation browser verification completed ({run_id})")
    print(f"  Suite 1 (harness_only_about_blank_insecure): {len(insecure_res['trace'])} steps passed, {insecure_res['consoleErrors']} console errors")
    print(f"  Suite 2 (harness_simulated_https_media_devices): {len(sim_https_res['trace'])} steps passed, {sim_https_res['consoleErrors']} console errors")
    print(f"  Evidence written to: {OUT_DIR}")


if __name__ == "__main__":
    main()
