# QCoach Studio — M3.2 Known Limitations (`v7.3.2-m3.2`)

1. **Provisional Rubric Thresholds (Not Empirically Calibrated):**
   - All per-instrument pass thresholds in `TASK_ASSESSMENT_RUBRICS` are explicitly labelled `calibrationStatus: 'provisional_heuristic'` until validated against a labelled physical-instrument corpus and real-device UAT.
2. **Physical Instrument & Live Browser UAT Not Performed:**
   - All PCM fixtures are deterministic synthetic signals executed in Node.js (`m3`, `m3_1`, `m3_2`). Real-world acoustic room reverb, mobile microphone low-end roll-off (especially Bass E1 41.2 Hz on phone mics), and browser AGC/noise-suppression variance across iOS Safari, Android Chrome, and Desktop require owner UAT when convenient.
3. **Unannotated Multi-Chord Bass / Harmonica Drills Stay Formative:**
   - Real syllabus drills without an unambiguous single-note pitch target (e.g., multi-chord bass walks or unannotated harmonica improv) set `pitchMetadataAvailable: false` and provide formative feedback rather than guessing a target note or awarding mastery.
4. **Physical Technique Non-Claims Retained:**
   - Microphone audio cannot observe left-hand fingering, barre pressure, palm muting, pick grip, posture, piano finger independence/pedal technique, harmonica hole selection/blow-vs-draw/tongue-blocking, or harmonium bellows pressure.
5. **No Live Production / Supabase / GitHub Pages Verification:**
   - Prohibited by governance; client evidence remains `client_reported`.
