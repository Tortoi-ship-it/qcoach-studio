# QCoach Studio M5.5.3 R1.2 — QA & Test Verification Report

**Milestone / Revision:** M5.5.3 R1.2 (`NOT AUTHORISED` — pending independent architect review)  
**Environment:** Linux `6.12.105+` x86_64 (`glibc 2.36`), Python `3.11.2`, Node `v18.20.4`, `Chromium 156.0.8078.73 built on Debian GNU/Linux 12 (bookworm)`

---

## 1. Baseline Integrity Verification

- Working baseline: `QCoach_Studio_v7.5.5_M5.5.3_R1_1_Not_Accepted_Correction_Baseline.zip`
- Verified SHA-256: `308f598c6988f1342dfe9f519a49a65f7b35403a416ce3e4b97b668bf10475c1` — **MATCH**
- Baseline ZIP CRC (`unzip -t`): **PASS**
- Baseline internal checksums (`sha256sum -c CHECKSUMS_SHA256.txt`): **322/322 OK**

## 2. Automated Test & Validator Results

All unedited stdout/stderr logs are preserved in `M5_5_3_R1_2_RAW_TEST_LOG.txt`.

| Command | Result | Summary |
|---|---|---|
| `python3 scripts/validate_and_build_packs.py --check` | **PASS** (exit `0`) | 6 packs / 216 unique songs / 194 YouTube-synced, `0` errors |
| `python3 scripts/check_syntax_and_secrets.py` | **PASS** (exit `0`) | 4 inline scripts + `sw.js` + 43 `src/` modules OK; 59 client files secret scan OK (`0` secrets) |
| `node --test tests/m5_5_3_r1_2_accessible_live_region_visibility.test.js` | **PASS** (exit `0`) | `4/4` passed (`0` failed, `0` skipped) |
| `node --test tests/m5_5_3_r1_1_remediation_regression.test.js` | **PASS** (exit `0`) | `5/5` passed (`0` failed, `0` skipped) |
| `node --test tests/m5_5_3_learn_workspace_redesign.test.js` | **PASS** (exit `0`) | `4/4` passed (`0` failed, `0` skipped) |
| `node --test tests/*.test.js` | **PASS** (exit `0`) | **`33` test files / `67` Node test runs passed** (`0` failed, `0` skipped) |

## 3. Real Browser Computed-Style & CDN-Blocked Verification

Executed in headless `Chromium 156.0.8078.73` via CDP with external CDN patterns (`*://cdn.tailwindcss.com/*`, `*tailwindcss*`, `*fonts.googleapis.com*`, `*fonts.gstatic.com*`) explicitly blocked via `Network.setBlockedURLs`:

- **CDN Blocking Confirmed:** `https://cdn.tailwindcss.com/3.4.17` recorded `blockedReason: "inspector"` in both desktop and mobile runs; `typeof window.tailwind === "undefined"`.
- **Once-Only Announcement Confirmed:** Real `QCoach.achievementUi.announceNewUnlocksOnce()` returned `1` award on first call (populating `#m5LiveAnnouncer` with `"Achievement unlocked: First Clean Run. Completed your first clean drill run."`) and `0` on duplicate call, with `#learnAchievementsDisclosure.open === false`.
- **Computed Style (Desktop 1440×900 & Mobile 360×800):**
  - `position: "absolute"`, `width: "1px"`, `height: "1px"`, `padding: "0px"`, `margin: "-1px"`, `overflow: "hidden"`, `clip: "rect(0px, 0px, 0px, 0px)"`, `clipPath: "inset(50%)"`, `whiteSpace: "nowrap"`, `borderTopWidth: "0px"`
  - `display: "block"`, `visibility: "visible"`, `opacity: "1"` (no forbidden hiding)
- **Bounding Box & Overflow:** `1px × 1px` bounding rect; `horizontalOverflowPx: 0` on both `1440×900` desktop and `360×800` mobile.
- **Chromium Accessibility Tree:** `ignored: false`, `role: "generic"`, `live: "polite"`, `atomic: true`, `relevant: "additions text"`.
- **Fresh Screenshots Visually Verified:**
  - `M5_5_3_R1_2_VISUAL_EVIDENCE/r12_desktop_1440x900_cdn_blocked.png`
  - `M5_5_3_R1_2_VISUAL_EVIDENCE/r12_mobile_360x800_cdn_blocked.png`
  - Machine-readable JSON: `M5_5_3_R1_2_VISUAL_EVIDENCE/r12_browser_computed_style_evidence.json`
