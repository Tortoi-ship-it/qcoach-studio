# M5.5.1 R1 Known Limitations & Unexecuted Checks

1. **Local Browser Rendering & Responsive Screenshots (`Not run / blocked`):**
   - Headless Chromium (`Chrome/156.0.8078.73`) in the developer VM is restricted by sandbox administrator URL policy (`net::ERR_BLOCKED_BY_ADMINISTRATOR`) for both `http://127.0.0.1` and `file://` URLs.
   - Live browser rendering, real-DOM visual verification, and responsive screenshots (`360×800`, `390×844`, `768×1024`, `1366×768`) were therefore **not run**. Static CSS token calculations and VM tests do not substitute for rendered visual inspection.

2. **Live Non-Production Supabase Cross-Device Sync (`Not run`):**
   - All Supabase Auth `user_metadata` read/write, serialized-queue ordering, identity-race, and offline-retry tests ran against deterministic barrier mocks (`tests/m5_5_1_r1_corrective_regression.test.js` and `tests/m5_5_1_design_system_and_theme_foundation.test.js`), **not** against a live hosted Supabase project.
   - Production Supabase was strictly untouched.

3. **Physical-Device & Assistive-Technology UAT (`Not run`):**
   - Real mobile/tablet/desktop browser, keyboard-only visual focus, reduced-motion visual, and screen-reader checks remain pending owner/architect UAT.
   - M5 owner UAT also remains pending (unchanged from baseline; deferred at owner discretion).

4. **WCAG Conformance Scope:**
   - Programmatic contrast ratio calculations verified the defined root token hex pairs (`--qc-color-text`, `--qc-color-text-muted`, `--qc-color-accent`, `--qc-color-focus` against page/surface tokens), which is **not** a full rendered WCAG 2.2 AA audit across every legacy inline element in `index.html`. Full visual accessibility verification should be performed during real-browser review.

5. **Publication Status:**
   - **NOT AUTHORISED.** This R1 package is returned for independent Architect review only.
