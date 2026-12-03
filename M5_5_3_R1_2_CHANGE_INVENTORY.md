# QCoach Studio M5.5.3 R1.2 — Reconciled File Change Inventory

**Milestone / Revision:** M5.5.3 R1.2 (`NOT AUTHORISED` — pending independent architect review)  
**Comparison Baseline:** `QCoach_Studio_v7.5.5_M5.5.3_R1_1_Not_Accepted_Correction_Baseline.zip` (`308f598c6988f1342dfe9f519a49a65f7b35403a416ce3e4b97b668bf10475c1`)  
**Accepted Predecessor:** `QCoach_Studio_v7.5.5_M5.5.2_R1_2_Universal_Stage_Architecture.zip` (`9b819daa0f82512e896ec0ee84e631b5cfc6cc133d2e3045ff1715b385b7470f`)

## Summary Counts (vs. M5.5.3 R1.1 Baseline)

- **Modified files:** `3` (`index.html`, `README.md`, `CHECKSUMS_SHA256.txt`)
- **Added files:** `12` (1 focused regression test, 7 R1.2 markdown reports/inventory, 1 raw test log, 3 browser visual/computed-style evidence files)
- **Deleted files:** `0`
- **Protected paths (`src/core/achievement-ui.js`, `sw.js`, `src/core/config.js`, `src/core/dashboard.js`, `src/core/navigation.js`, `src/stage/*`, `src/instruments/*`, `packs/*`, `supabase/*`, all M0–M5 engines, and all historical R1.1 reports/evidence):** `0` changes (100% byte-for-byte identical to R1.1 baseline)

## Modified Files

| Path | Justification |
|---|---|
| `CHECKSUMS_SHA256.txt` | R12-INT-01: Regenerated SHA-256 checksum manifest covering the complete M5.5.3 R1.2 package. |
| `README.md` | R12-REL-01: Updated release identification to M5.5.3 R1.2 (`NOT AUTHORISED`), local `.sr-only` live-region guarantee, exact test counts (`33` test files / `67` Node test runs), and pointer to `M5_5_3_R1_2_CHANGE_INVENTORY.md`. |
| `index.html` | F-R12-A11Y-01: Added locally guaranteed `.sr-only` visually-hidden CSS rule inside the earliest `<style>` block in `<head>` (independent of Tailwind CDN). |

## Added Files

| Path | Justification |
|---|---|
| `M5_5_3_R1_2_ACCEPTANCE_TRACEABILITY.md` | R1.2 acceptance-criterion-to-evidence traceability matrix. |
| `M5_5_3_R1_2_ACCESSIBILITY_REPORT.md` | R1.2 accessibility, computed-style, and AX-tree verification report. |
| `M5_5_3_R1_2_CHANGE_INVENTORY.md` | R12-REL-01: Reconciled file change inventory against the exact M5.5.3 R1.1 baseline. |
| `M5_5_3_R1_2_IMPLEMENTATION_REPORT.md` | R1.2 engineering implementation report. |
| `M5_5_3_R1_2_KNOWN_LIMITATIONS.md` | R1.2 known limitations and out-of-scope boundaries. |
| `M5_5_3_R1_2_QA_AND_TEST_REPORT.md` | R1.2 QA, test, and CDN-blocked browser verification report. |
| `M5_5_3_R1_2_RAW_TEST_LOG.txt` | Unedited raw stdout/stderr logs for Python validators, focused tests, and full Node test suite. |
| `M5_5_3_R1_2_RELEASE_MANIFEST.md` | R1.2 release manifest (`NOT AUTHORISED`). |
| `M5_5_3_R1_2_VISUAL_EVIDENCE/r12_browser_computed_style_evidence.json` | Machine-readable Chromium computed styles, bounding rects, ARIA/ancestry audit, AX-tree node, once-only check, and blocked CDN request telemetry. |
| `M5_5_3_R1_2_VISUAL_EVIDENCE/r12_desktop_1440x900_cdn_blocked.png` | Fresh R1.2 desktop (1440x900) screenshot with Tailwind CDN blocked, Achievements closed, and populated `#m5LiveAnnouncer` visually hidden. |
| `M5_5_3_R1_2_VISUAL_EVIDENCE/r12_mobile_360x800_cdn_blocked.png` | Fresh R1.2 mobile (360x800) screenshot with Tailwind CDN blocked, Achievements closed, and populated `#m5LiveAnnouncer` visually hidden. |
| `tests/m5_5_3_r1_2_accessible_live_region_visibility.test.js` | R12-A11Y-01/04/05 & R12-REL-01: Dedicated regression suite verifying local `.sr-only` CSS rule, persistent `#m5LiveAnnouncer` placement/ARIA, real `achievement-ui.js` once-only announcements, and R1.2 README accuracy. |

## Deleted Files

None (`0` files deleted).
