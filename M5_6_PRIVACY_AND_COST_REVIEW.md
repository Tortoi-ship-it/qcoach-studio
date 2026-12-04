# M5.6 Virtual Coach Foundation — Privacy & Zero-Cost Review

- **Zero Raw Audio:** No microphone capture added; `evidence-adapter.js` strips all audio/PCM/sample/WAV/blob fields before normalization.
- **Zero Paid Providers / Zero AI APIs:** 100% deterministic local JS rules, local versioned phrase templates, and native browser `speechSynthesis` with text fallback.
- **Zero Network Calls:** Verified by automated test (`M5.6-A19/Wiring`) — zero `fetch`, `XMLHttpRequest`, or `supabase.co` references in `src/coach/*`.
- **Zero Cloud Schema / Writes:** No Supabase migrations, RLS changes, or cloud sync writes.
- **Strict Account Isolation:** Reuses `qcoach_coach_modality_v1` / `qcoach_coach_modality_v1:user:<uid>` and adds local-only `qcoach_coach_voice_prefs_v1` / `qcoach_coach_voice_prefs_v1:user:<uid>` with strict guest / Account A / Account B separation.
