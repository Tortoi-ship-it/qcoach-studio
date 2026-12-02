# QCoach Studio — M3.2.1.1 Known Limitations (`v7.3.2.1-m3.2.1.1`)

1. **Provisional Heuristic Timing Tolerances (Not Empirically Calibrated):**
   - `PROGRESSION_TIMING_TOLERANCES` (`minDurationRatio: 0.65`, `maxDurationRatio: 1.65`, `sameChordRearticulationRatio: 0.78`, `sameChordRearticulationRatio68: 0.85`, `minRearticulationAbsoluteMs: 350`) are explicitly labelled `calibrationStatus: 'provisional_heuristic'`.
   - No labelled real-instrument/device acoustic corpus study has been conducted yet; tolerances should be treated as provisional engineering bounds until calibrated against real recordings across phones, laptops, and all six instruments.

2. **Synthetic Audio Testing vs. Real Acoustic Microphones:**
   - Automated tests in `tests/m3_2_1_1_progression_repetition_duration.test.js` use synthetic harmonic PCM and bounded event fixtures to verify deterministic logic and integration contracts.
   - Synthetic PCM does not prove real-room microphone onset detection accuracy under background noise, heavy reverb, soft fingerpicking, or gentle harmonium bellows transitions. When a real microphone cannot detect a clear re-articulation boundary on repeated identical chords, the evaluator conservatively returns `unassessable` (formative only) rather than falsely awarding Independent mastery.

3. **Legacy Non-Repeated Progression Fixtures Without Bar Contracts:**
   - Non-repeated chord progressions that omit explicit bar/strumming structure (`strumCode`, `bars`, `splitBar`, `beatsPerSegment`, `expectedSegmentDurationMs`) are evaluated for strict ordered chord completeness without inventing per-bar durations, and explicitly disclose in `feedback.notMeasured` that per-bar duration was not enforced.

4. **Physical-Device UAT & Live Cloud Sync Not Executed Here:**
   - Physical-device browser testing and live Supabase/GitHub Pages verification were not performed in this sandbox. Owner UAT remains optional and non-blocking for continued development.
