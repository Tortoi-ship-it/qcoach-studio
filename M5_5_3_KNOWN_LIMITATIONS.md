# QCoach Studio — M5.5.3 Known Limitations & Deferred Checks

**Working Baseline:** `QCoach_Studio_v7.5.5_M5.5.2_R1_2_Universal_Stage_Architecture.zip` (`9b819daa0f82512e896ec0ee84e631b5cfc6cc133d2e3045ff1715b385b7470f`)

## What Was Not Tested (and Why)

1. **Physical Device Touch & Real-World Browser UAT:** Headless Chromium screenshots and DOM/layout checks were run in this Linux sandbox using an offline in-memory `localStorage` harness (`Page.setDocumentContent` with external CDN tags stripped because the sandbox blocks external network requests and localhost browser navigation). Real iOS Safari, Android Chrome, and desktop browser UAT with live Tailwind CDN / Google Fonts remain deferred to owner UAT.
2. **Live Assistive Technology (VoiceOver / NVDA / TalkBack):** Screen-reader announcement flow and hardware keyboard navigation on physical devices are deferred to owner UAT.
3. **Live Supabase Two-Session / Cross-Device Sync:** Strictly prohibited by developer governance boundaries; zero live Supabase or schema actions were performed.
4. **Hosted GitHub Pages Preview & Service Worker Upgrade in Live Browser:** Not performed (no GitHub access or deployment authority).

## Scope & Design Notes

- **Intentional Cache-Key Sync in 5 Inherited Tests:** Advancing `sw.js` `CACHE_NAME` to `'qcoach-studio-v7-5-5-m5-5-3'` required updating the pinned cache-name string in 5 inherited test files (`m2_3_unified_learn_and_onboarding.test.js`, `m2_ux_migration_and_entitlements.test.js`, `m4_song_links_and_learn_ui_integration.test.js`, `m5_5_1_r1_corrective_regression.test.js`, `m5_5_2_universal_stage_architecture.test.js`), following the exact precedent established in M5.5.2. Zero test assertions or coverage were weakened.
- **Unchanged Engines & Modules:** Stage (`src/stage/*`), canonical recommendation (`src/core/dashboard.js`), navigation (`src/core/navigation.js`), appearance (`src/core/ui-components.js`), M3/M4/M5 engines, `packs/*`, and `supabase/*` were not modified.
- **Deviations from M5.5.3 Kit:** None.
