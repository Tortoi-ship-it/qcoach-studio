# QCoach Studio — M5.5.2 R1.2 Known Limitations & Deferred Checks

**Working Candidate Source:** `QCoach_Studio_v7.5.5_M5.5.2_R1_1_Universal_Stage_Architecture.zip` (`074187ecca61017b47891c41ff8537796de82861cdb9216a11410f8193cbf780`)  
**Accepted Immutable Foundation:** `QCoach_Studio_v7.5.5_M5.5.1_R1_1_Design_System_Foundation.zip` (`236d012ab9f8b5ef42d5949427f734f8ea52f336ec866d33f2f399ae1127fb63`)

## What Was Not Tested (and Why)

1. **Real Browser / Cross-Device Visual & Interactive QA:** Not performed in this developer sandbox; deferred to owner UAT after independent architect review.
2. **Physical Microphone Hardware & Acoustic Wait Mode Timing:** `chordListenLoop()` and `btnWaitModeSkip` were executed verbatim in Node's `vm` context with deterministic synthetic FFT/time-domain buffers and boundary-faked timers (`setTimeout`). Real acoustic room noise, device audio latency, and browser timer jitter require physical-device UAT.
3. **Live Supabase & Hosted Preview Sync:** Not authorised by developer governance boundaries; zero remote or database actions were performed.
4. **Assistive-Technology (Screen Reader / Keyboard) UAT:** Deferred to owner UAT.

## Technical Notes

- **120 ms Wait Mode Hit Delay Preserved:** Retained the existing 120 ms `setTimeout` continuation delay in `chordListenLoop()` with no timing change.
- **YouTube Sync Branch Preserved:** When `state.ytSyncEnabled && ytPlayer && typeof ytPlayer.playVideo === 'function'`, Wait Mode continues to resume YouTube playback directly without redirecting to the non-YouTube advancement path.
- **Renderer Coverage Matrix:** Unchanged (`M5_5_2_RENDERER_COVERAGE_MATRIX.md` remains accurate for all 6 instruments × 4 activity families).
- **Deviations from R1.2 Kit:** None.
