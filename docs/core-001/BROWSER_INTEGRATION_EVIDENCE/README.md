# Browser Integration Evidence

- **Browser:** Real headless Chromium `Chrome/156.0.8078.73` driven via Chrome DevTools Protocol (CDP).
- **Origin & Serving Method:** Actual `index.html` and all local `src/` modules served verbatim from `http://qcoach.local/` via CDP `Fetch.fulfillRequest`; external CDN requests blocked deterministically for offline sandbox reproducibility.
- **Test Fixtures & Test Doubles (explicitly labelled; NOT live user data):**
  - `B-03`: Ephemeral guest `localStorage` fixture seeded through production `QCoach.dashboard.recordLastActivity` and `QCoach.assessmentStore.saveInstrumentAssessmentState` (`C to G Chord Switch`, open gap `Steady strumming`).
  - `B-04`: Deterministic `window.speechSynthesis` / `SpeechSynthesisUtterance` test double injected at the browser Web Speech API boundary so production `QCoach.coach.speechEngine.defaultSpeechEngine.speak()` and `.stop()` executed end-to-end.
  - `B-05`: Ephemeral volatile signed-in fixture (`fixture_signed_in_user`, `fixture@example.com`) with provider-verified volatile re-auth record and dormant `serverDeleteExecutor: null`.

## Scenarios & Screenshots
1. `01_first_time_coach_welcome.png` — First-time Coach Welcome rendered on Learn tab (`Start exploring` + `Try optional placement check`).
2. `02_optional_placement_modal.png` — Next-action click routed to Guided Path; placement CTA opened optional placement modal (`autoStartPlacement: false`).
3. `03_returning_learner_welcome.png` — Returning learner greeting grounded in seeded persisted history (`C to G Chord Switch` + `steady strumming`), `Continue next step` CTA, zero numeric percentages.
4. `04_instrument_switch_piano.png` — Speech replay verified via real speech engine, active-audio suppression verified (`deferred_audio_active`), instrument switch to Piano cancelled speech and rendered clean Piano welcome with zero Ukulele leakage.
5. `05_settings_account_deletion_dormant.png` — Settings Account Deletion drawer open at Step 2 with verified provider re-auth and dormant server executor showing truthful non-deletion banner (`"Your account has not been deleted."`).
6. `browser_integration_report.json` — Complete structured DOM assertions and `consoleErrors: []`.
