# QCoach Studio — M5.5.3 Change Inventory

**Working Baseline Archive:** `QCoach_Studio_v7.5.5_M5.5.2_R1_2_Universal_Stage_Architecture.zip` (`9b819daa0f82512e896ec0ee84e631b5cfc6cc133d2e3045ff1715b385b7470f`)  
**Immutable Design System Reference:** `QCoach_Studio_v7.5.5_M5.5.1_R1_1_Design_System_Foundation.zip` (`236d012ab9f8b5ef42d5949427f734f8ea52f336ec866d33f2f399ae1127fb63`)

## Counting Convention

- `CHECKSUMS_SHA256.txt` **is explicitly counted as a modified file** so all counts and tables reconcile 1-to-1 with a raw tree diff.

## Part 1 — Delta vs. Accepted M5.5.2 R1.2 Working Baseline

- **Added files:** `35` (`1` M5.5.3 test suite + `11` M5.5.3 reports/logs + `23` files in `M5_5_3_RESPONSIVE_THEME_EVIDENCE/`)
- **Modified files:** `9` (`3` application files + `5` cache-key synced test files + `1` checksum manifest `CHECKSUMS_SHA256.txt`)
- **Deleted files:** `0`
- **Supabase / schema / RLS / Edge Function changes:** `0`
- **External / paid dependencies added:** `0`

### Modified Files vs. M5.5.2 R1.2

| # | Path | Reason |
|---|---|---|
| 1 | `CHECKSUMS_SHA256.txt` | Regenerated SHA-256 checksum manifest covering every delivered file except CHECKSUMS_SHA256.txt itself (explicitly counted as a modified file). |
| 2 | `index.html` | Implemented M5.5.3 Priority 1->4 calm Learn workspace hierarchy in #viewLearnPath, added semantic --qc-* .qc-learn-* CSS (zero raw hex) + offline-safe .qc-learn-workspace-grid + .qc-learn-resume-strip.hidden fix, added syncLearnResumeHeroPrecedence() + MutationObserver, and added aria-pressed/aria-controls on pathway & Skill Gym controls. |
| 3 | `src/core/config.js` | Added learnWorkspaceMilestone ('M5.5.3') and learnWorkspaceVersion ('7.5.5-m5.5.3') and updated serviceWorkerCacheName to 'qcoach-studio-v7-5-5-m5-5-3' while preserving M5 / M5.5.1 / M5.5.2 R1.2 metadata. |
| 4 | `sw.js` | Advanced CACHE_NAME to unique M5.5.3 key 'qcoach-studio-v7-5-5-m5-5-3' using existing safe QCoach-only cache retirement. |
| 5 | `tests/m2_3_unified_learn_and_onboarding.test.js` | Synced pinned serviceWorker CACHE_NAME assertion to 'qcoach-studio-v7-5-5-m5-5-3' (zero test logic weakened). |
| 6 | `tests/m2_ux_migration_and_entitlements.test.js` | Synced pinned serviceWorker CACHE_NAME assertion to 'qcoach-studio-v7-5-5-m5-5-3' (zero test logic weakened). |
| 7 | `tests/m4_song_links_and_learn_ui_integration.test.js` | Synced pinned serviceWorker CACHE_NAME assertion to 'qcoach-studio-v7-5-5-m5-5-3' (zero test logic weakened). |
| 8 | `tests/m5_5_1_r1_corrective_regression.test.js` | Synced pinned serviceWorker CACHE_NAME assertion to 'qcoach-studio-v7-5-5-m5-5-3' (zero test logic weakened). |
| 9 | `tests/m5_5_2_universal_stage_architecture.test.js` | Synced pinned serviceWorker CACHE_NAME assertion to 'qcoach-studio-v7-5-5-m5-5-3' (zero test logic weakened). |

### Added Files vs. M5.5.2 R1.2

| # | Path | Reason |
|---|---|---|
| 1 | `M5_5_3_ACCEPTANCE_TRACEABILITY.md` | Required M5.5.3 delivery report or raw test log. |
| 2 | `M5_5_3_ACCESSIBILITY_REPORT.md` | Required M5.5.3 delivery report or raw test log. |
| 3 | `M5_5_3_BASELINE_RAW_TEST_LOG.txt` | Required M5.5.3 delivery report or raw test log. |
| 4 | `M5_5_3_CHANGE_INVENTORY.md` | Required M5.5.3 delivery report or raw test log. |
| 5 | `M5_5_3_IMPLEMENTATION_REPORT.md` | Required M5.5.3 delivery report or raw test log. |
| 6 | `M5_5_3_KNOWN_LIMITATIONS.md` | Required M5.5.3 delivery report or raw test log. |
| 7 | `M5_5_3_LEARN_UX_AUDIT.md` | Required M5.5.3 delivery report or raw test log. |
| 8 | `M5_5_3_LOCAL_REVIEW_INSTRUCTIONS.md` | Required M5.5.3 delivery report or raw test log. |
| 9 | `M5_5_3_QA_AND_TEST_REPORT.md` | Required M5.5.3 delivery report or raw test log. |
| 10 | `M5_5_3_RAW_TEST_LOG.txt` | Required M5.5.3 delivery report or raw test log. |
| 11 | `M5_5_3_RELEASE_MANIFEST.md` | Required M5.5.3 delivery report or raw test log. |
| 12 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_desktop_1440x900_bright.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 13 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_desktop_1440x900_dark.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 14 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_desktop_1440x900_light.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 15 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_desktop_1440x900_system.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 16 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_mobile_narrow_360x800_bright.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 17 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_mobile_narrow_360x800_dark.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 18 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_mobile_narrow_360x800_light.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 19 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_mobile_narrow_360x800_system.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 20 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_mobile_typical_390x844_bright.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 21 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_mobile_typical_390x844_dark.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 22 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_mobile_typical_390x844_light.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 23 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_mobile_typical_390x844_system.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 24 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_state_resume_390x844_dark.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 25 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_state_skill_gym_1440x900_light.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 26 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_tablet_landscape_1024x768_bright.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 27 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_tablet_landscape_1024x768_dark.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 28 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_tablet_landscape_1024x768_light.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 29 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_tablet_landscape_1024x768_system.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 30 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_tablet_portrait_768x1024_bright.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 31 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_tablet_portrait_768x1024_dark.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 32 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_tablet_portrait_768x1024_light.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 33 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/learn_tablet_portrait_768x1024_system.png` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 34 | `M5_5_3_RESPONSIVE_THEME_EVIDENCE/responsive_theme_audit.json` | Live Headless Chromium responsive/theme screenshot or audit JSON evidence (5 viewports x 4 themes + Resume & Skill Gym states). |
| 35 | `tests/m5_5_3_learn_workspace_redesign.test.js` | Dedicated M5.5.3 Learn workspace redesign verification suite (hierarchy, resume precedence, 14 states, 6 instruments, A11Y, SW cache). |

### Deleted Files vs. M5.5.2 R1.2

None (`0` files deleted).

## Part 2 — Separate Cumulative Comparison vs. Accepted M5.5.1 R1.1 Foundation

- **Added files vs. M5.5.1 R1.1:** `76`
- **Modified files vs. M5.5.1 R1.1:** `10` (includes `CHECKSUMS_SHA256.txt`)
- **Deleted files vs. M5.5.1 R1.1:** `0`

### Untouched Protected Boundaries

- Relative to M5.5.2 R1.2: `src/stage/*`, `src/core/dashboard.js`, `src/core/navigation.js`, `src/core/ui-components.js`, `src/core/supabase-auth.js`, `src/core/onboarding.js`, `src/core/assessment-*`, `src/core/personalised-practice.js`, `src/core/achievement-*`, `packs/*`, and `supabase/*` are **100% byte-for-byte identical**.
