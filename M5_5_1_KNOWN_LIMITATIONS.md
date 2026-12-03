# M5.5.1 Known Limitations & Unexecuted Checks

1. **Headless Browser Runtime & Screenshots Blocked in Sandbox (`Not run`):**
   - Headless Chromium (`Chrome/156.0.8078.73`) is installed in the developer VM, but navigation to both `http://127.0.0.1` and `file://` URLs is blocked by sandbox administrator policy (`net::ERR_BLOCKED_BY_ADMINISTRATOR`).
   - Consequently, live browser rendering and responsive screenshots across `360×800`, `390×844`, `768×1024`, and `1366×768` were **not captured** in this environment.
   - Visual verification on real desktop/mobile browsers remains an explicit manual step in `M5_5_1_MANUAL_REVIEW_GUIDE.md`.

2. **Live Cross-Device Supabase Sync (`Not run`):**
   - All Supabase Auth `user_metadata` read/write, merge, identity-race, and offline-retry tests in `tests/m5_5_1_design_system_and_theme_foundation.test.js` ran against deterministic mocks, **not** against a live hosted Supabase project or two physical devices.
   - Do not treat mocked unit tests as live cross-device verification; execute the two-session check in `M5_5_1_MANUAL_REVIEW_GUIDE.md` against a non-production/owner test account.

3. **Physical-Device & Assistive-Technology UAT (`Not run`):**
   - Real Android Chrome / Safari / desktop screen-reader and keyboard-only visual UAT has not been performed yet.
   - M5 owner UAT also remains pending (unchanged from baseline).

4. **Legacy `gray` Theme Migration Mapping:**
   - Legacy `qcoach_theme_pref = "gray"` (charcoal/slate) maps one-time to canonical `dark` as the nearest dark-family appearance; it is not visually identical to legacy `gray` and is not relabeled as `bright`. Users can select `Bright` explicitly in Settings afterwards.

5. **Service Worker Cache Name & Package Version String Preservation:**
   - `APP_META.version` (`7.5.5-m5`), `APP_META.releaseId` (`7.5.5-m5`), and `sw.js` `CACHE_NAME` (`qcoach-studio-v7-5-5-m5`) were intentionally preserved so unchanged M2/M4 regression tests pass per acceptance gate T-20. When publishing to production after architect/owner approval, bumping `sw.js` `CACHE_NAME` (alongside updating the M2/M4 version assertions if desired) will ensure existing PWA installs immediately refresh cached assets.

6. **Legacy Inline CSS Scope Boundary:**
   - Per M5.5.1 technical specification, the 1.56 MB `index.html` was not wholesale-refactored; existing utility classes are bridged to semantic CSS tokens at the root theme layer. Full Learn and Stage layout unification remains deferred to M5.5.2 and M5.5.3.
