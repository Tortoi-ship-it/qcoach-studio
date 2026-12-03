# M5.5.1 Acceptance Traceability Matrix

Evidence labels follow `M5_5_1_ACCEPTANCE_MATRIX.md`:
- **Automated mock/unit test**
- **Local browser runtime test**
- **Non-production Supabase integration test**
- **Physical-device test**
- **Not run**

| ID | Requirement | Status | Evidence Type | Concrete Evidence |
|---|---|---|---|---|
| T-01 | System/Light/Dark/Bright available | Pass (Automated) | Automated mock/unit test | `tests/m5_5_1_design_system_and_theme_foundation.test.js` (`T-01/T-02` & `T-05..T-19`); `index.html` `#appearanceThemeRadioGroup` exposes 4 `role="radio"` options (`system`, `light`, `dark`, `bright`). |
| T-02 | Default is System | Pass (Automated) | Automated mock/unit test | `T-01/T-02`, `T-08/T-10/T-12`, and `Zero-Flash Head Bootstrap` tests confirm fresh guest and fresh account default to `system`. |
| T-03 | System follows OS light/dark and changes live | Pass (Automated) | Automated mock/unit test | `T-03/T-04` verifies controllable `matchMedia` change events update `data-theme`, `.dark`, and readout live. |
| T-04 | Explicit themes ignore OS changes | Pass (Automated) | Automated mock/unit test | `T-03/T-04` verifies `light`, `dark`, and `bright` ignore OS `prefers-color-scheme` changes; switching back to `system` restores live tracking. |
| T-05 | Bright is distinct from Light | Pass (Automated) | Automated mock/unit test | `T-05..T-19` verifies distinct page (`#FFF7E6` vs `#F4F6F9`), text (`#1A103D` vs `#0F172A`), and accent (`#5B21B6` vs `#B45309`) tokens; visual screenshots **Not run** due to sandbox Chromium URL blocklist. |
| T-06 | Theme applies without reload | Pass (Automated) | Automated mock/unit test | `T-06/T-07` confirms `setPreference()` mutates root `data-theme` and `data-theme-pref` synchronously without reload. |
| T-07 | Guest preference persists locally | Pass (Automated) | Automated mock/unit test | `T-06/T-07` verifies persistence in `qcoach_theme_pref_v2` across simulated reload/new controller instance. |
| T-08 | Account preference syncs remotely | Pass (Mocked Only) | Automated mock/unit test | `T-08/T-10/T-12` verifies mocked `auth.getUser()` / `auth.updateUser()` round-trip via `user_metadata.qcoach_preferences.appearance.themePreference`. **Live non-production Supabase cross-device test: Not run.** |
| T-09 | Account A/B preferences isolated | Pass (Automated) | Automated mock/unit test | `T-09/T-11` verifies Account A (`bright`), Account B (`dark`), and guest (`light`) remain isolated with UID-scoped cache keys. |
| T-10 | Guest choice does not leak into account | Pass (Automated) | Automated mock/unit test | `T-08/T-10/T-12` and `Zero-Flash Head Bootstrap` prove guest `bright` never copies into fresh Account A (`system`). |
| T-11 | Stale async response discarded | Pass (Automated) | Automated mock/unit test | `T-09/T-11` delays Account A hydration while switching to Account B; verifies Account A response returns `{ stale: true }` and does not overwrite Account B. |
| T-12 | Existing `user_metadata` keys preserved | Pass (Automated) | Automated mock/unit test | `T-08/T-10/T-12` verifies `full_name`, `avatar_url`, and `qcoach_preferences.existingFlag` survive `updateUser()` untouched, and `app_metadata` is untouched. |
| T-13 | Offline failure does not claim cloud sync | Pass (Automated) | Automated mock/unit test | `T-13` verifies offline/error writes apply locally, persist UID cache + pending marker, report `pending`/`error` (never `synced`), and succeed on retry. |
| T-14 | Legacy values migrated as specified | Pass (Automated) | Automated mock/unit test | `T-14` verifies `auto→system`, `light→light`, `dark→dark`, `gray→dark`, missing/invalid→`system`, one-time write to `qcoach_theme_pref_v2`. |
| T-15 | Settings remains under three-dot menu | Pass (Automated) | Automated mock/unit test | `T-05..T-19` verifies `#btnOpenSettingsDrawer` and `#settingsAppearanceSection` inside Settings modal. |
| T-16 | No persistent theme control on Learn/Stage | Pass (Automated) | Automated mock/unit test | `T-05..T-19` confirms legacy `#btnQuickThemeCycle` is removed from `#zoneHeader` and absent from `index.html`. |
| T-17 | All six instruments remain available | Pass (Automated) | Automated mock/unit test | `T-05..T-19` + `tests/m1_architecture_and_instruments.test.js` + `validate_and_build_packs.py --check` verify all 6 instruments and 362 drills. |
| T-18 | Musical visuals readable in all themes | Pass (Automated Static) / Visual Pending | Automated mock/unit test; Local browser/physical-device: Not run | Tokenized SVG rules for fretboard, sight-reading staff, pitch contour, tuner gauge, and listening feedback in Light, Dark, and Bright; browser visual review pending owner check. |
| T-19 | Contrast/focus/labels/reduced-motion | Pass (Automated) / Manual Pending | Automated mock/unit test; Physical-device: Not run | Programmatic WCAG 2.2 AA contrast assertions pass for all 3 palettes; `role="radiogroup"`, `role="radio"`, `aria-checked`, `aria-live`, `:focus-visible`, `min-height: 44px`, and `prefers-reduced-motion: reduce` verified in source. |
| T-20 | Existing M0–M5 tests unchanged and pass | Pass (Automated) | Automated mock/unit test | All 24 baseline M0–M5 test files are byte-identical and pass (`25/25` total including M5.5.1 suite) in `M5_5_1_RAW_TEST_LOG.txt`. |
| T-21 | No new paid dependency/secrets | Pass (Automated) | Automated mock/unit test | Zero new dependencies added; `scripts/check_syntax_and_secrets.py` passed across 54 client files (0 secrets). |
| T-22 | No DB migration/schema change | Pass (Verified) | Source diff / Change Inventory | Zero files added or modified under `supabase/`. |
| T-23 | Complete package/checksums/reports | Pass (Verified) | Package inspection | Full standalone ZIP with all required M5.5.1 reports, raw test logs, and regenerated `CHECKSUMS_SHA256.txt`. |
