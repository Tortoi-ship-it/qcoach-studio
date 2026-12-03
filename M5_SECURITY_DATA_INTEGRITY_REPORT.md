# M5 Security & Data Integrity Report (`7.5.5-m5` Remediation v1.4)

## 1. P1-A — Canonical Task-Specific Drill Completion & Exact Plan-Block Identity
- **No Client-Writable Pass Bypass:** `public.drill_scorecards` allows authenticated users to write `passed`, `passed_at`, and `unit_num`. M5 v1.4 adds read-only `public.achievement_drill_thresholds` (RLS enabled, `SELECT` only for `authenticated`, zero client write grants) seeded with all 362 canonical drills from `packs/syllabus*.json` and `QCOACH_UNIT_MASTERY_RULES`.
- **Server-Side Enforcement:** `submit_achievement_event` joins `achievement_drill_thresholds` on `(instrument, drill_id)` and enforces `best_score >= dt.min_pass_score` and `best_score BETWEEN 1 AND 100` (alongside `attempt_count >= 1`, `passed = true`, `passed_at IS NOT NULL`, `updated_at >= now() - 24h`). Zero-score `passed=true`, below-task-threshold scores with spoofed `unit_num`, and unknown/non-canonical `drill_id`s all fail closed as `client_reported_only`.
- **No NULL Wildcard in Plan-Block Corroboration:** `v_persisted_expected IS NOT NULL AND v_persisted_expected = v_expected_drill_id` is strictly enforced for both drill and song plan blocks.

## 2. P2-A — Client Guest-Import Acknowledgement Ordering
- `syncPendingGuestImports()` in `src/core/achievement-store.js` validates `d.ok === true && d.conflict !== true` before adding `batchIndex` to `acknowledgedBatches` or accumulating counts. Rejected/conflicting batches remain unacknowledged and retryable; `serverSynced` transitions to `true` only when the server returns `all_batches_completed === true`.

## 3. Preserved Controls
- P1-B authoritative account IANA timezone gates, P2-A server immutable manifest + `FOR UPDATE` row lock + exact `0..batch_total-1` index-set verification, P2-B owner-scoped evidence validation, M0–M4 RLS/column grants, and zero secrets (`54/54` client files clean).
