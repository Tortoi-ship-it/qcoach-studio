# M5.6 Virtual Coach Foundation — Speech Engine Contract

Implemented in `src/coach/speech-engine.js` extending `src/core/coach-speech.js` (zero competing browser `speechSynthesis` callers).

- `getCapabilities()`: returns `{ available, voicesLoaded, voiceCount, pauseResume, offline, rateControl, pitchControl, lastError }`. `offline` is `'unknown'` when browser TTS is available and `'no'` when unavailable — never overclaims offline speech.
- `listVoices()`, `selectVoice(voiceId, opts)`, `previewVoice(voiceId, sampleText, opts)`
- `speak({ text, cueId, priority, context, userInitiated, allowDuringPlay, user, storage, modality })`
- `stop()`, `pause()`, `resume()`, `repeatLast()`
- `setRate(value, opts)` (`0.7..1.3`, default `0.96`), `setPitch(value, opts)` (`0.7..1.3`, default `0.95`)
- **Invariants:** `voice_text` default, `voice_only`, `text_only`; exact `captionText === spokenText` parity; `text_only` never calls `speechSynthesis.speak`; no page-load autoplay (`userInitiated: false` suppresses speech); active-playing suppression (`setActivePlaying(true)`); deterministic readable text fallback on TTS unavailable or runtime error.
