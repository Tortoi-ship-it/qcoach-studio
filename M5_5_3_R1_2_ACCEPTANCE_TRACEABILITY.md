# QCoach Studio M5.5.3 R1.2 — Acceptance Traceability Matrix

**Milestone / Revision:** M5.5.3 R1.2 (`NOT AUTHORISED` — Developer Verification Status; Independent Architect Acceptance Pending)

| ID | Priority | Acceptance Criterion | Verification Evidence | Developer Check |
|---|---:|---|---|---|
| `R12-A11Y-01` | P1 | Local authored CSS defines a reliable visually-hidden utility for the live region, independent of Tailwind/CDN | `index.html` earliest `<head>` `<style>` `.sr-only` rule + `tests/m5_5_3_r1_2_accessible_live_region_visibility.test.js` (`R12-A11Y-01`) | PASS |
| `R12-A11Y-02` | P1 | With CDN blocked, browser computed style keeps live region clipped, absolute, `<=1px` dimensions, overflow hidden and nowrap | `M5_5_3_R1_2_VISUAL_EVIDENCE/r12_browser_computed_style_evidence.json` (`Chromium 156.0.8078.73`, `cdn.tailwindcss.com` blocked via CDP `Network.setBlockedURLs`, `window.tailwind === undefined`) | PASS |
| `R12-A11Y-03` | P1 | Populated announcement is not visible in desktop/mobile screenshots and creates no page overflow | `r12_desktop_1440x900_cdn_blocked.png`, `r12_mobile_360x800_cdn_blocked.png` (visually inspected; `1×1px` rect, `horizontalOverflowPx: 0`) | PASS |
| `R12-A11Y-04` | P1 | Live region remains in DOM, persistent outside details/hidden/aria-hidden/inert ancestry, with `aria-live="polite"`, `aria-atomic="true"` | `tests/m5_5_3_r1_2_accessible_live_region_visibility.test.js` (`R12-A11Y-04`) + browser ancestry audit + Chromium AX tree (`ignored: false`, `live: "polite"`, `atomic: true`) | PASS |
| `R12-A11Y-05` | P1 | Real `achievement-ui.js` announces a new award once; duplicate render does not announce again | `tests/m5_5_3_r1_2_accessible_live_region_visibility.test.js` (`R12-A11Y-05`) + browser `onceOnlyAnnouncementCheck` (`firstCallCount: 1`, `secondCallCount: 0`) | PASS |
| `R12-REG-01` | P1 | Existing R1.1 CTA and achievement regression tests remain green | `M5_5_3_R1_2_RAW_TEST_LOG.txt`: `33` test files / `67` Node test runs passed (`0` failed, `0` skipped) | PASS |
| `R12-REG-02` | P1 | No unrelated app/Stage/engine/data changes or dependency additions | `M5_5_3_R1_2_CHANGE_INVENTORY.md`: only `index.html`, `README.md`, `CHECKSUMS_SHA256.txt` modified; `0` changes to protected paths; `0` dependencies added | PASS |
| `R12-REL-01` | P2 | README/release manifest/inventory accurately identify R1.2 candidate and exact diff/test counts | `README.md`, `M5_5_3_R1_2_RELEASE_MANIFEST.md`, `M5_5_3_R1_2_CHANGE_INVENTORY.md`, `tests/m5_5_3_r1_2_accessible_live_region_visibility.test.js` (`R12-REL-01`) | PASS |
| `R12-INT-01` | P1 | ZIP CRC and all internal checksums pass; external archive SHA-256 supplied | `unzip -t` PASS, `sha256sum -c CHECKSUMS_SHA256.txt` PASS, separate `.sha256` file delivered alongside ZIP | PASS |
