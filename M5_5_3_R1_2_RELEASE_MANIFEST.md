# QCoach Studio M5.5.3 R1.2 — Release Manifest

| Field | Value |
|---|---|
| **Product** | QCoach Studio |
| **Milestone / Revision** | **M5.5.3 R1.2** (Narrow Accessibility-Visibility Corrective Revision) |
| **Authorization Status** | **`NOT AUTHORISED`** (Candidate only; pending independent architect review and sign-off) |
| **Package Filename** | `QCoach_Studio_v7.5.5_M5.5.3_R1_2_Accessibility_Visibility_Correction.zip` |
| **External SHA-256 Sidecar** | `QCoach_Studio_v7.5.5_M5.5.3_R1_2_Accessibility_Visibility_Correction.zip.sha256` |
| **App Compatibility Version** | `7.5.5-m5` (`milestone: 'M5'`) |
| **Design System Foundation** | `M5.5.1` (`7.5.5-m5.5.1-r1.1`) |
| **Stage Architecture** | `M5.5.2` (`7.5.5-m5.5.2`, `stageRevision: 'R1.2'`) |
| **Learn Workspace Version** | `7.5.5-m5.5.3` (`learnWorkspaceMilestone: 'M5.5.3'`, correction revision `R1.2`) |
| **Service Worker Cache Key** | `qcoach-studio-v7-5-5-m5-5-3` (unchanged in R1.2; verified in `sw.js` and `src/core/config.js`) |
| **Working Correction Baseline** | `QCoach_Studio_v7.5.5_M5.5.3_R1_1_Not_Accepted_Correction_Baseline.zip` (`308f598c6988f1342dfe9f519a49a65f7b35403a416ce3e4b97b668bf10475c1`; CRC PASS; `322/322` checksums verified) |
| **Accepted Predecessor (M5.5.2 R1.2)** | `QCoach_Studio_v7.5.5_M5.5.2_R1_2_Universal_Stage_Architecture.zip` (`9b819daa0f82512e896ec0ee84e631b5cfc6cc133d2e3045ff1715b385b7470f`) |
| **Historical M5.5.3 Initial Return** | `QCoach_Studio_v7.5.5_M5.5.3_Initial_Return_NOT_ACCEPTED.zip` (`4fdc92f3f10a75e1383575b75de21f0a643b9949ada30cdc3bdea68b8a6711e0`) |
| **Automated Test Totals** | `33` test files / `67` Node test runs passed (`0` failed, `0` skipped); pack validator `0` errors; syntax & secret scan `0` errors |
| **Browser Verification** | `Chromium 156.0.8078.73 built on Debian GNU/Linux 12 (bookworm)` via CDP with Tailwind CDN blocked (`Network.setBlockedURLs`) |

---

## Single Authorized Correction Summary

- **`F-R12-A11Y-01` (P1):** Added a locally guaranteed `.sr-only` visually-hidden CSS rule in the earliest `<style>` block of `<head>` in `index.html` so persistent `#m5LiveAnnouncer` (and other `.sr-only` consumers) stays visually hidden (`1px × 1px`, clipped, out of flow, `0px` overflow) even when the external Tailwind CDN is blocked or unavailable, while remaining exposed to assistive technologies (`aria-live="polite"`, `aria-atomic="true"`, Chromium AX tree `ignored: false`).
- All R1.1 CTA hierarchy and documentation corrections remain intact and regression-tested; all historical R1.1 reports and evidence are preserved unchanged.
