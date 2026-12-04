# QCoach Studio — Final Remediation Known Limitations
**Date:** 4 December 2026

1. **Sandboxed VM Chromium Network Policy (`net::ERR_BLOCKED_BY_ADMINISTRATOR`):**
   - In the isolated verification VM, enterprise Chromium policy blocks all direct `http://127.0.0.1`, `http://localhost`, and `https://` navigations with `net::ERR_BLOCKED_BY_ADMINISTRATOR`.
   - Consequently:
     - Service Worker lifecycle, cache migration (`qcoach-studio-v7-5-5-m5-5-4-r1-3-1` → `qcoach-studio-v7-5-5-m5-6-r1`), unrelated-cache preservation, upgrade-shell serving, and offline fallback were verified deterministically in Node VM `ServiceWorkerGlobalScope` tests (`tests/final_remediation_sw_and_mic_notice.test.js` and `tests/m5_5_1_r1_corrective_regression.test.js`).
     - Real Chromium DOM/rendering verification of microphone notices in `FINAL_REMEDIATION_EVIDENCE/` used CDP `Page.setDocumentContent` for both the insecure `about:blank` harness (`harness_only_about_blank_insecure`) and the simulated-HTTPS `navigator.mediaDevices` harness (`harness_simulated_https_media_devices`), and both are explicitly labeled as harness captures.
   - **Required owner UAT after architect acceptance:** Verify live Service Worker upgrade and real microphone grant/deny flows on the actual HTTPS GitHub Pages deployment in desktop and mobile browsers.
2. **Governance Status:**
   - This package is returned for independent architect review only. It is **not accepted, not owner-approved, and not authorised for publication or deployment**.
