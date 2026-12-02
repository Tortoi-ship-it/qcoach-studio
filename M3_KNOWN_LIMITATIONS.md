# QCoach Studio — M3 Known Limitations & Unsupported Cases (`v7.3.0-m3`)

1. **Physical Instrument & Live Browser Microphone UAT Not Run in Sandbox:**
   - All 6 instrument adapters and signal edge cases were verified via deterministic synthetic PCM fixtures in Node.js (`tests/m3_music_assessment_and_competency.test.js`). Live acoustic room reverb, device AGC/noise-suppression differences (iOS Safari, Android Chrome, desktop browsers), and physical instrument playing require owner UAT after preview deployment.
2. **Physical Technique Non-Claims (By Design):**
   - On-device microphone audio **cannot** observe and QCoach **never claims** to verify: fretting/left-hand finger placement, barre pressure, palm muting, pick grip, posture (Ukulele/Guitar/Bass); fingering numbers, finger independence, or sustain pedal technique (Piano); hole selection, blow-vs-draw direction from pitch alone, tongue-blocking, or embouchure (Harmonica); right-hand fingering or left-hand bellows air-pressure control (Harmonium).
3. **Dense Polyphony & Unpitched Percussion:**
   - Complex extended chords (9ths/13ths) or heavy room echo may trigger `ambiguous_polyphony` and downgrade confidence to `low` (`inconclusive_signal`), rather than falsely failing the learner.
4. **Bass Low Fundamentals on Phone Microphones:**
   - While `estimatePitchYIN()` resolves `E1 (41.2 Hz)` through `420 Hz` with harmonic-octave protection, tiny smartphone microphones physically roll off below ~80–100 Hz; in those environments, higher harmonics or medium/low confidence disclosures will apply.
5. **Web MIDI (Piano) Optional Only:**
   - No paid or third-party MIDI dependency was added; Web MIDI remains optional and unavailable on browsers without Web MIDI support (e.g., iOS Safari).
6. **Client-Calculated Trust Boundary:**
   - All M3 browser-calculated placements, scores, and mastery records carry `verification_status: 'client_reported'`. Server-side audio verification (`server_verified`) is out of scope for M3.
7. **Zero Production Verification:**
   - No live GitHub Pages deployment or live Supabase database write was performed by the developer.
