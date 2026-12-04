# M5.6 Virtual Coach Foundation — Known Limitations

1. **Foundation scope only:** Free-form conversational Q&A, guided practice loops, and adaptive tempo belong to M5.7; longitudinal trends, plateaus, and mastery/retention analytics belong to M5.8.
2. **Browser TTS voice list in headless Chromium:** Headless Linux Chromium reports `speechSynthesis` available with `voicesLoaded: false` (`voiceCount: 0`) and `offline: "unknown"`; on real desktop/mobile browsers, device voices populate asynchronously via `voiceschanged`.
3. **No new UI screen or voice picker redesign:** Per Section 2.10 and Section 3.6, existing UI layouts were not redesigned; voice selection/rate/pitch are exposed via the stable `QCoach.coach.profile` and `QCoach.coach.speechEngine` contracts.
4. **Synthetic unit fixtures:** The 6-instrument unit tests in `tests/m5_6_virtual_coach_foundation.test.js` use explicitly marked synthetic assessment payloads resolved against real `packs/syllabus*.json` catalogue items; they are unit/integration fixtures, not production user data.
