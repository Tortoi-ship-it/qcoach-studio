# QCoach Studio — M3.1 Known Limitations (`v7.3.1-m3.1`)

1. **Physical-Instrument & Real-Browser Acoustic UAT Not Performed:**
   - All PCM audio tests use deterministic synthetic signals in Node.js; live microphone acoustics, room reverb, browser AGC/noise-suppression variance (iOS Safari, Android Chrome, Desktop), and real physical instrument playtesting require owner UAT after preview publication.
2. **Physical Technique Non-Claims Retained:**
   - Microphone audio cannot observe and QCoach never claims to verify left-hand fingering, barre pressure, palm muting, pick grip, posture, piano finger independence/pedal technique, harmonica hole selection/blow-vs-draw/tongue-blocking, or harmonium bellows control.
3. **Uncalibrated Tasks Remain Formative-Only:**
   - Sight-reading and any unmapped custom tasks without an explicit calibrated rubric in `TASK_ASSESSMENT_RUBRICS` provide formative feedback and allow full Guided Path progression, but do not qualify for independent mastery until calibrated.
4. **Low-Frequency Bass on Small Mobile Microphones:**
   - Dedicated YIN low-fundamental tracking resolves E1 (41.2 Hz)–G2 (98 Hz) cleanly on full-range audio, but phone microphones with steep low-end roll-off below ~80–100 Hz may yield lower confidence and disclose signal limitations honestly.
5. **Client-Reported Trust Boundary & No Live Production Deployment:**
   - All browser-computed M3 evidence remains `client_reported`. No live Supabase writes or GitHub Pages publication were performed by the developer.
