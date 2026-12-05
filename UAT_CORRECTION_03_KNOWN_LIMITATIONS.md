# QCoach Studio — UAT Correction 03 Known Limitations
**Date:** 4 December 2026

1. **Offline Chromium CDP Harness Context:**
   - Because the isolated verification VM blocks direct `http://127.0.0.1` and `https://` navigation in Chromium (`net::ERR_BLOCKED_BY_ADMINISTRATOR`), `scripts/verify_uat_correction_03_browser.py` runs via CDP `Page.setDocumentContent` with local scripts and local `assets/artwork/*` files inlined as data URIs and all external network requests blocked.
   - Live GitHub Pages HTTPS verification (real Service Worker precaching of the 15 new artwork assets + real microphone tuner sessions) remains pending owner manual UAT after independent architect acceptance.
2. **Stage Segment Bar Pill Count (4 Visible Pills Preserved):**
   - UAT Correction 02 Part B3 intentionally removed the redundant `Strum` pill from `#stageViewSegmentBar` (leaving 4 pills: `Chords`, `Bars`, `Melody`, `YouTube`, with the Strumming Pattern card kept visible inside `Chords`). Canonical `window._qcStageSegment` / `setActiveStageSegment()` supports all 5 identifiers (`chords`, `bars`, `strum`, `melody`, `youtube`) programmatically while keeping the 4-pill bar intact so existing UAT C02 regression tests pass without weakening.
3. **Learn Dedicated Pages Deferred:**
   - Guided Path, Skill Gym, Quick Test, and Achievements remain inline sections on Learn as instructed; dedicated destination views are logged in the deferred backlog only.
4. **Governance Status:**
   - Returned for independent architect review only. **Not accepted, not owner-approved, and not authorised for publication.**
