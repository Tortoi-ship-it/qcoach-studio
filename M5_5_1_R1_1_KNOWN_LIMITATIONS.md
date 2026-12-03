# M5.5.1 R1.1 Known Limitations & Unexecuted Checks

1. **Local Browser Rendering & Responsive Screenshots (`Not run / blocked`):**
   - Headless Chromium (`Chrome/156.0.8078.73`) in the developer VM is blocked by sandbox administrator URL policy (`net::ERR_BLOCKED_BY_ADMINISTRATOR`) for both `http://127.0.0.1` and `file://` URLs.
   - Live browser rendering, visual inspection of the four themes, and responsive viewport screenshots (`360×800`, `390×844`, `768×1024`, `1366×768`) remain **not run**.

2. **Live Non-Production Supabase Two-Session Integration (`Not run`):**
   - All Supabase Auth `user_metadata` read/write, pending-reconciliation, serialized-queue, and identity-race tests (`R1-T01`–`R1-T14`) ran against deterministic deferred-barrier mocks, **not** against a live hosted Supabase project.
   - Production Supabase was strictly untouched.

3. **Physical-Device & Assistive-Technology UAT (`Not run`):**
   - Real mobile/tablet/desktop browser, keyboard-only visual focus, reduced-motion visual, and screen-reader checks remain pending owner/architect UAT.
   - M5 owner UAT also remains deferred at owner convenience.

4. **Publication Status:**
   - **PUBLICATION NOT AUTHORISED — ARCHITECT REVIEW REQUIRED.**
