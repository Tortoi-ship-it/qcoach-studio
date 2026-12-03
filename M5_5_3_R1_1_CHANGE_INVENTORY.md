# QCoach Studio M5.5.3 R1.1 — Reconciled File Change Inventory

**Milestone / Revision:** M5.5.3 R1.1 (`NOT AUTHORISED` — pending independent architect review)  
**Comparison Baseline:** `QCoach_Studio_v7.5.5_M5.5.3_Initial_Return_NOT_ACCEPTED.zip` (`4fdc92f3f10a75e1383575b75de21f0a643b9949ada30cdc3bdea68b8a6711e0`)  
**Accepted Predecessor:** `QCoach_Studio_v7.5.5_M5.5.2_R1_2_Universal_Stage_Architecture.zip` (`9b819daa0f82512e896ec0ee84e631b5cfc6cc133d2e3045ff1715b385b7470f`)

## Summary Counts (vs. M5.5.3 Initial Return)

- **Modified files:** `5` (including regenerated `CHECKSUMS_SHA256.txt`)
- **Added files:** `16` (1 new regression test file, 8 R1.1 reports/inventory, 1 raw test log, 6 fresh visual/DOM evidence files)
- **Deleted files:** `0`
- **Protected paths (`sw.js`, `src/core/config.js`, `src/core/achievement-ui.js`, `src/core/dashboard.js`, `src/core/navigation.js`, `src/stage/*`, `src/instruments/*`, `packs/*`, `supabase/*`):** `0` changes (100% byte-for-byte identical to M5.5.3 initial return)

## Modified Files

| Path | Finding / Purpose |
|---|---|
| `CHECKSUMS_SHA256.txt` | Regenerated SHA-256 manifest covering all files in the M5.5.3 R1.1 package. |
| `FILE_CHANGE_INVENTORY.md` | F-03 (add explicit HISTORICAL RECORD ONLY M5.5.1 R1.1 banner pointing to M5_5_3_R1_1_CHANGE_INVENTORY.md). |
| `README.md` | F-03 (update release documentation to M5.5.3 R1.1 NOT AUTHORISED, SW cache key qcoach-studio-v7-5-5-m5-5-3, exact 32 test files / 63 Node test runs, and pointer to M5_5_3_R1_1_CHANGE_INVENTORY.md). |
| `index.html` | F-01 (suppress duplicate prominent green Continue CTA in renderLearnPathView when canonical hero matches drill; keep active tile, lock semantics, Jump to Grade, and subordinate non-drill control) & F-02 (move #m5LiveAnnouncer out of collapsed #learnAchievementsDisclosure into persistent <main> parent). |
| `tests/m5_5_3_learn_workspace_redesign.test.js` | F-02 (update M553-01 test to reflect #m5LiveAnnouncer living in persistent <main> rather than inside #viewLearnPath). |

## Added Files

| Path | Finding / Purpose |
|---|---|
| `M5_5_3_R1_1_ACCEPTANCE_TRACEABILITY.md` | R1.1 finding-to-verification traceability matrix. |
| `M5_5_3_R1_1_ACCESSIBILITY_REPORT.md` | R1.1 accessibility & persistent live-region verification report. |
| `M5_5_3_R1_1_CHANGE_INVENTORY.md` | F-03 reconciled R1.1 change inventory against M5.5.3 initial return. |
| `M5_5_3_R1_1_IMPLEMENTATION_REPORT.md` | R1.1 engineering implementation report. |
| `M5_5_3_R1_1_KNOWN_LIMITATIONS.md` | R1.1 known limitations and out-of-scope boundaries (including inherited mobile header overlap). |
| `M5_5_3_R1_1_LOCAL_REVIEW_INSTRUCTIONS.md` | R1.1 local offline verification and browser review instructions. |
| `M5_5_3_R1_1_QA_AND_TEST_REPORT.md` | R1.1 automated QA and test verification report. |
| `M5_5_3_R1_1_RAW_TEST_LOG.txt` | Unedited stdout/stderr log from final R1.1 validation suite run. |
| `M5_5_3_R1_1_RELEASE_MANIFEST.md` | R1.1 release manifest (NOT AUTHORISED). |
| `M5_5_3_R1_1_VISUAL_EVIDENCE/r11_achievements_closed_live_announcer_1440x900_light.png` | Fresh R1.1 headless Chromium visual / DOM verification artifact. |
| `M5_5_3_R1_1_VISUAL_EVIDENCE/r11_achievements_opened_1440x900_light.png` | Fresh R1.1 headless Chromium visual / DOM verification artifact. |
| `M5_5_3_R1_1_VISUAL_EVIDENCE/r11_desktop_1440x900_light.png` | Fresh R1.1 headless Chromium visual / DOM verification artifact. |
| `M5_5_3_R1_1_VISUAL_EVIDENCE/r11_dom_evidence.json` | Fresh R1.1 headless Chromium visual / DOM verification artifact. |
| `M5_5_3_R1_1_VISUAL_EVIDENCE/r11_mobile_360x800_dark.png` | Fresh R1.1 headless Chromium visual / DOM verification artifact. |
| `M5_5_3_R1_1_VISUAL_EVIDENCE/r11_resume_390x844_dark.png` | Fresh R1.1 headless Chromium visual / DOM verification artifact. |
| `tests/m5_5_3_r1_1_remediation_regression.test.js` | F-01/F-02/F-03 regression suite (5 tests covering R11-CTA-01..04, R11-A11Y-01..04 with real achievement-ui.js, and R11-DOC-01..03). |

## Deleted Files

None (`0` files deleted).
