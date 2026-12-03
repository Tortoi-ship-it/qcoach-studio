# QCoach Studio M5.5.3 R1.1 — Release Manifest

| Field | Value |
|---|---|
| **Product** | QCoach Studio |
| **Milestone / Revision** | **M5.5.3 R1.1** (Narrow Corrective Revision of M5.5.3 Learn Workspace Redesign) |
| **Authorization Status** | **`NOT AUTHORISED`** (Pending independent architect review and sign-off) |
| **Package Filename** | `QCoach_Studio_v7.5.5_M5.5.3_R1_1_Learn_Workspace_Redesign.zip` |
| **App Compatibility Version** | `7.5.5-m5` (`milestone: 'M5'`) |
| **Design System Foundation** | `M5.5.1` (`7.5.5-m5.5.1-r1.1`) |
| **Stage Architecture** | `M5.5.2` (`7.5.5-m5.5.2`, `stageRevision: 'R1.2'`) |
| **Learn Workspace Version** | `7.5.5-m5.5.3` (`learnWorkspaceMilestone: 'M5.5.3'`, correction revision `R1.1`) |
| **Service Worker Cache Key** | `qcoach-studio-v7-5-5-m5-5-3` (unchanged in R1.1; verified in `sw.js` and `src/core/config.js`) |
| **Working Correction Baseline** | `QCoach_Studio_v7.5.5_M5.5.3_Initial_Return_NOT_ACCEPTED.zip` (`4fdc92f3f10a75e1383575b75de21f0a643b9949ada30cdc3bdea68b8a6711e0`) |
| **Accepted Predecessor (M5.5.2 R1.2)** | `QCoach_Studio_v7.5.5_M5.5.2_R1_2_Universal_Stage_Architecture.zip` (`9b819daa0f82512e896ec0ee84e631b5cfc6cc133d2e3045ff1715b385b7470f`) |
| **Accepted Foundation (M5.5.1 R1.1)** | `QCoach_Studio_v7.5.5_M5.5.1_R1_1_Design_System_Foundation.zip` (`236d012ab9f8b5ef42d5949427f734f8ea52f336ec866d33f2f399ae1127fb63`) |
| **Automated Test Totals** | `32` test files / `63` Node test runs passed (`0` failed, `0` skipped); pack validator `0` errors; syntax & secret scan `0` errors |

---

## Authorized R1.1 Scope Summary

1. **F-01 (P1) — Duplicate Prominent CTA:** Suppressed the redundant standalone green `▶ Continue: …` button in `index.html` (`renderLearnPathView()`) when the next guided step matches canonical `unifiedVm.nextAction.targetId` (`actionType === 'drill'`). Preserved active lesson tile (`data-guided-id`), lock/prerequisite semantics, and `⚡ Jump to Grade`, with a subordinate `Next in Path: …` control only when `actionType !== 'drill'`.
2. **F-02 (P1) — Persistent Live Region:** Moved `#m5LiveAnnouncer` (`class="sr-only" aria-live="polite" aria-atomic="true"`) out of collapsed `<details id="learnAchievementsDisclosure">` into a persistent direct child of `<main>`. Kept `src/core/achievement-ui.js` byte-for-byte unchanged.
3. **F-03 (P2) — Release Documentation & Inventory:** Updated root `README.md` for M5.5.3 R1.1 (`NOT AUTHORISED`), added explicit historical banner to `FILE_CHANGE_INVENTORY.md` (M5.5.1 R1.1), and generated reconciled `M5_5_3_R1_1_CHANGE_INVENTORY.md` and `CHECKSUMS_SHA256.txt`.

## Verification Artifacts Included

- `M5_5_3_R1_1_IMPLEMENTATION_REPORT.md`
- `M5_5_3_R1_1_ACCEPTANCE_TRACEABILITY.md`
- `M5_5_3_R1_1_QA_AND_TEST_REPORT.md`
- `M5_5_3_R1_1_ACCESSIBILITY_REPORT.md`
- `M5_5_3_R1_1_KNOWN_LIMITATIONS.md`
- `M5_5_3_R1_1_LOCAL_REVIEW_INSTRUCTIONS.md`
- `M5_5_3_R1_1_RELEASE_MANIFEST.md`
- `M5_5_3_R1_1_CHANGE_INVENTORY.md`
- `M5_5_3_R1_1_RAW_TEST_LOG.txt`
- `M5_5_3_R1_1_VISUAL_EVIDENCE/` (5 PNGs + `r11_dom_evidence.json`)
- `CHECKSUMS_SHA256.txt`
