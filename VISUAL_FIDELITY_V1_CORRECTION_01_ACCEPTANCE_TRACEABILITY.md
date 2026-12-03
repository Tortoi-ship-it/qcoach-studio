# Acceptance Traceability Matrix — Visual Fidelity V1 Correction 01

**Task Identifier:** `QCOACH-VISUAL-FIDELITY-V1-CORRECTION-01`  
**Shared Browser Verification Run ID:** `vf-c01-20261203T134436Z-221fa033`  
**Gate Notice:** Developer status below reflects local automated & browser verification only. Independent architect acceptance and owner UAT remain separate pending decisions.

| ID | Priority | Requirement | Source / Implementation | Automated & Browser Evidence | Status |
|---|---|---|---|---|---|
| C01.1 | P1 | All Wait for Me status reads use `state.waitModeEnabled` | `index.html` (`syncDockWaitButton`, capture/bubble click listeners; 0 stale `state.waitMode` refs) | `tests/visual_fidelity_v1_correction_01.test.js` (C01) | PASS |
| C01.2 | P1 | Dock proxy delegates exactly once to canonical `#btnToggleWaitMode` | `index.html` (`dockWaitBtn.addEventListener('click', () => origWaitBtn.click())`) | `R13_GATE_SUPPLEMENTAL_EVIDENCE/c01_wait_for_me_browser_verification.json` | PASS |
| C01.3 | P1 | Label and `aria-pressed` remain synchronised from canonical state | `index.html` (`syncDockWaitButton` + wrapped `updateWaitModeButtonUi`) | `c01_wait_for_me_browser_verification.json` (`step1`..`step4`) | PASS |
| C01.4 | P1 | OFF→ON on genuine song session records exactly one Recent event | `index.html` (document capture/bubble transition guard on `#btnToggleWaitMode`) | `c01_wait_for_me_browser_verification.json` (`callCount: 0 -> 1 -> 1 -> 2 -> 2`) | PASS |
| C01.5 | P1 | OFF, non-song activities, startup/select/rerender/sync do not record | `index.html` (`recordCurrentSongIfGenuineSongSession`) | `c01_wait_for_me_browser_verification.json` (`afterSelectCalls: 0`, `step5NonSongOn.callCount: 2`, `afterRerenderCalls: 2`) | PASS |
| C01.6 | P1 | Play/Pause, Favourites, account/guest separation remain intact | `src/core/visual-fidelity.js` (unchanged) | `tests/visual_fidelity_v1.test.js`, `tests/visual_fidelity_v1_correction_01.test.js` | PASS |
| C02.1 | P1 | Full long canonical title visible at 360×800 and 390×844 | `index.html` (`.qc-stage-shell-title` & `#qcStageShellTitle`) | `R13_GATE_SUPPLEMENTAL_EVIDENCE/c02_r13_09_long_title_{360x800,390x844}.{png,json}` | PASS |
| C02.2 | P1 | No ellipsis, clipping, overlap or horizontal overflow | `index.html` (`white-space: normal`, `text-overflow: clip`, `overflow: visible`) | `c02_r13_09_long_title_{360x800,390x844}.json` (`renderedLineCount: 2`, `clippingOrOverlap: []`, `horizontalOverflow: false`) | PASS |
| C02.3 | P1 | Exactly one visible title and one visible Bar n/total | `index.html` (`#qcStageShellTitle`, `#stageSongContextMeta`) | `c02_r13_09_long_title_{360x800,390x844}.json` (`visibleBarReadoutCount: 1`) | PASS |
| C02.4 | P1 | Distinct section badge rule preserved | `index.html` (`#activeSectionBadge`) | `tests/m5_5_4_r1_3_single_stage_heading.test.js`, `c03_r13_05_same_session_trace.json` | PASS |
| C03.1 | P1 | One real browser page / one Stage DOM / one active session | `scripts/verify_r13_same_session_and_c01_c02.py` | `c03_r13_05_same_session_trace.json` (`runId: vf-c01-20261203T134436Z-221fa033`, `samePageSameDomVerified: true`) | PASS |
| C03.2 | P1 | Same-session launch→bar advance→section update→rerender→activity switch | `scripts/verify_r13_same_session_and_c01_c02.py` | `c03_r13_05_step{1..5}_*.{png,json}` | PASS |
| C03.3 | P1 | No stale title, duplicate title or bar readout at any step | Real browser assertions after every step | `c03_r13_05_same_session_trace.json` (`visibleBarReadoutCount: 1` all 5 steps; `Chorus 1 -> Verse 1 -> hidden`) | PASS |
| C03.4 | P1 | R13-05 supplemental evidence accurately labelled | All C03 JSON sidecars & reports | Explicitly labelled `"developer supplemental evidence submitted for independent architect review"` | PASS |
| C04 | P1 | Existing 91-test suite and all validators remain green | All 39 Node test files + syntax/secret/pack scripts | `VISUAL_FIDELITY_V1_CORRECTION_01_RAW_TEST_LOG.txt` (`94 / 94` passed) | PASS |
| C05 | P1 | Protected source boundaries unchanged | SHA-256 diff vs V1 baseline | `VISUAL_FIDELITY_V1_CORRECTION_01_CHANGE_INVENTORY.md` (`66/66` protected/core files unchanged) | PASS |
| C06 | P1 | Complete replacement ZIP, reports and checksum manifest | `QCoach_Studio_Visual_Fidelity_V1_Correction_01_Complete_Return.zip`, `CHECKSUMS_SHA256.txt` | `zipfile.testzip()` + `sha256sum -c CHECKSUMS_SHA256.txt` | PASS |
