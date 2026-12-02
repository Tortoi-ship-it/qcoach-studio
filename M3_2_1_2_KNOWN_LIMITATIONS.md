# QCoach Studio — M3.2.1.2 Known Limitations (`v7.3.2.2-m3.2.1.2`)

1. **Chroma-Only Pitch-Class Equivalence (Inversion & Relative-6th/m7 Ambiguity):**
   - Because `computeChromaProfile()` folds energy into 12 pitch classes without bass-root inversion tracking, pitch-class-identical chord pairs (e.g., `Am7` vs `C6`, `G6` vs `Em7`, `Dm7` vs `F6`) cannot be distinguished by chroma alone. When both appear in a candidate set, `matchChordFromChroma()` conservatively flags `ambiguous: true` (`margin < 0.04`) and prevents Independent mastery rather than guessing.
   - Slash chords (e.g. `C/G`) and extended/altered chord symbols outside `SUPPORTED_CHORD_QUALITIES` return `null` from `parseChordPitchClasses()` and are handled as formative/unassessable rather than silently simplified.

2. **Provisional Heuristic Thresholds (Not Empirically Calibrated):**
   - Classifier margin (`0.04`), active pitch-class smear (`>= 6`), and progression timing tolerances (`PROGRESSION_TIMING_TOLERANCES`) remain `provisional_heuristic` bounds pending a labelled real-instrument/device corpus study.

3. **Synthetic PCM vs. Physical Microphones:**
   - Automated tests in `tests/m3_2_1_2_chord_classification_integration.test.js` verify deterministic routing, candidate completeness, and chroma math with synthetic multi-tone PCM fixtures. They do not prove physical-room microphone accuracy across acoustic guitars, ukuleles, pianos, harmoniums, or diatonic harmonicas.

4. **Physical-Device UAT & Live Cloud Verification Not Performed:**
   - No physical-device UAT or live Supabase/GitHub Pages verification was performed in this environment. Owner UAT remains optional and non-blocking for continued development.
