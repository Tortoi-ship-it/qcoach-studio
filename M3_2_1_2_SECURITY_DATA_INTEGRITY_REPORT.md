# QCoach Studio — M3.2.1.2 Security & Data Integrity Report (`v7.3.2.2-m3.2.1.2`)

## 1. On-Device Transient Audio & Privacy
- **Zero raw audio persistence or upload:** All Goertzel chroma extraction and chord classification execute transiently on-device inside `src/core/assessment-audio.js`. Window summaries contain strictly bounded scalar fields (`windowId`, `taskId`, `instrumentId`, `candidateCount`, `startMs`, `endMs`, `durationMs`, `rms`, chord label, score, margin, ambiguity, confidence).
- **Verified by runtime assertions:** `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-08`) confirms zero `Float32Array` or `"pcm"` serialization in local storage dumps and `rawAudioRetained === false`, `rawAudioUploaded === false`.

## 2. Secrets, Dependencies & Build Surface
- **Secret scan:** `python3 scripts/check_syntax_and_secrets.py` scanned 49 client files and passed with `0` secrets and `0` syntax errors across `index.html`, `sw.js`, and 33 `src/` modules.
- **Dependencies:** Zero new or paid dependencies, zero build-system migration, and zero new network services or endpoints.

## 3. Isolation & Governance
- **Active-task / instrument / account / session isolation:** Candidate vocabularies are bound to each active attempt's `(taskId, instrumentId)` and never reused across drill, instrument, account, or session switches (`M3212-08`).
- **No external side effects:** Zero GitHub commits/pushes, zero Supabase schema/RLS/migration/Edge Function modifications, zero production publication, and zero unrelated UX, level, instrument, or billing changes.
