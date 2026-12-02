# QCoach Studio — M3.2.1 Known Limitations (`v7.3.2-m3.2.1`)

1. **Unverified Scale/Melody Drills Remain Formative-Only:** Only drills with explicit `expectedSequence` or verified syllabus targets (`VERIFIED_SEQUENCE_TARGETS`, e.g., `drill-sc-cmaj` across all 6 instruments) qualify for sequence mastery. Any other scale/melody drill without verified ordered targets is honestly marked `sequenceMetadataAvailable: false` (formative/unassessable) rather than guessed.
2. **Provisional Heuristic Rubric Thresholds:** All numerical pass thresholds remain explicitly labelled `calibrationStatus: 'provisional_heuristic'` until validated with a physical-instrument corpus and device UAT.
3. **Physical Instrument & Live Browser/WebAudio UAT Not Performed:** All audio tests in this delivery are deterministic synthetic PCM simulations in Node.js. Acoustic room noise, phone microphone low-frequency roll-off (Bass E1 41.2 Hz), and browser AGC/WebAudio variance require later manual/owner UAT.
4. **Physical Technique Non-Claims Retained:** Microphone audio cannot verify fingering, posture, muting, pick grip, pedal technique, harmonica hole/blow-draw direction, or harmonium bellows control.
5. **No Live Production / Supabase / GitHub Pages Verification:** Prohibited by governance.
