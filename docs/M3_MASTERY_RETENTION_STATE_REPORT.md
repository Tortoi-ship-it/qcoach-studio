# QCoach Studio — M3 Mastery & Retention State-Transition Report (`v7.3.0-m3`)

## Approved Evidence Model (Implemented in `src/core/assessment-engine.js`)
1. **Two qualifying independent demonstrations in SEPARATE sessions:**
   - Requires `evidenceClass === 'audio_independent'`, `confidence` in `{'high', 'medium'}`, `score >= 75` (default pass threshold), `downgradeReasons.length === 0`, and `!interrupted`.
   - Same-session repeats (`sessionId` already present in `qualifyingIndependentDemos`) are logged in `history` as `same_session_demo_not_counted_separately` and do **not** satisfy the 2nd demonstration.
2. **Delayed independent retention check NO EARLIER THAN 7 days UTC:**
   - `RETENTION_MIN_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000` (`604,800,000 ms`) after `qualifyingIndependentDemos[1].recordedAt`.
   - Verified boundary test: `6d 23h 59m 59s` → `retentionDue: false`; `7d 00h 00m 00s` → `retentionDue: true`.

## State Transitions (Append-Only & Non-Blocking)

| Current State | Trigger Event | Next State | History Preserved? | Blocks Guided Path? |
|---|---|---|---|---|
| `not_started` | Guided practice or non-audio self-check | `practised` | Yes | **No** |
| `practised` | 1st qualifying independent demo (`sess-A`) | `independently_demonstrated` | Yes | **No** |
| `independently_demonstrated` | 2nd qualifying demo in SAME session (`sess-A`) | `independently_demonstrated` | Yes | **No** |
| `independently_demonstrated` | 2nd qualifying demo in SEPARATE session (`sess-B`) | `mastery_confirmed` | Yes | **No** |
| `mastery_confirmed` | UTC clock reaches `>= secondDemo + 7 days` | `retention_pending` (`retentionDue: true`) | Yes | **No** |
| `retention_pending` | Learner skips contextual retention check | `retention_pending` (`shouldPromptRetention: false`) | Yes | **No** |
| `retention_pending` | Independent retention check fails (`score < 75`, high/med conf) | `needs_review` (targeted review offered) | **Yes** (all prior demos kept) | **No** |
| `retention_pending` / `needs_review` | Independent retention check passes (`>= 7 days`) | `retention_confirmed` (`shouldPromptRetention: false`) | Yes | **No** |

Anti-treadmill rule: once `retention_confirmed`, `shouldPromptRetention` returns `false` so the learner is not repeatedly re-tested without pedagogical reason.
