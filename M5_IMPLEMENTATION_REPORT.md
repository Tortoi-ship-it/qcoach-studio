# QCoach Studio — M5 Remediation Implementation Report (`7.5.5-m5`)

**Milestone:** M5 — Gamification and Motivation (Remediation v1.4 Candidate)  
**Candidate Release:** `7.5.5-m5`  
**Prior Candidate Baseline (Not Accepted):** `7.5.4-m5` (`6eb8cf3a9551ca042ef9450165a2b79ab2c4929455c16d3973f5b842027dfe7c`)  
**Accepted M4 Source Baseline Reference:** `7.4.1-m4` (`8454e334c39c4e463d5a91c8177e464fa1dc889afd65b9ea2d280f181f419c60`)  
**Status:** Remediation candidate submitted for independent review (NOT accepted, NOT published; no GitHub or production actions taken)

## 1. Remediations Implemented (v1.4 Narrow Scope — P1-A & P2-A; P1-B & P2-B Preserved)

### P1-A (Part 1) — Authoritative Task-Specific Drill Completion (No Client-Writable `passed` Shortcut)
- **Additive Server-Authoritative Threshold Table (`public.achievement_drill_thresholds`):** Added a read-only lookup table inside `supabase/migrations/20261202120000_m5_achievements_and_motivation.sql` with RLS enabled, `SELECT` granted to `authenticated`, and zero write privileges (`INSERT`/`UPDATE`/`DELETE` revoked from `public`, `anon`, and `authenticated`).
- **Exact 6-Instrument Syllabus Parity:** Seeded all **362** canonical `(instrument, drill_id, canonical_unit_num, min_pass_score)` entries idempotently directly from `packs/syllabus*.json` and `QCOACH_UNIT_MASTERY_RULES` (`Unit 0: 65`, `Unit 1: 65`, `Unit 2: 70`, `Unit 3: 74`, `Unit 4: 78`, `Unit 5: 82`, `Unit 6: 86`, `Unit 7: 90`, `Unit 8: 93`).
- **Canonical SQL Predicate (`submit_achievement_event`):** Both standalone `drill_complete` and `plan_block_complete` drill corroboration now `INNER JOIN public.achievement_drill_thresholds dt ON dt.instrument = ds.instrument AND dt.drill_id = ds.drill_id` and require `coalesce(ds.attempt_count, 0) >= 1 AND coalesce(ds.passed, false) = true AND ds.passed_at IS NOT NULL AND coalesce(ds.best_score, 0) >= dt.min_pass_score AND ds.best_score BETWEEN 1 AND 100 AND ds.updated_at >= (now() - interval '24 hours')`.
- **Fail-Closed Guarantees:** A caller setting `passed = true, passed_at = now(), best_score = 0` fails closed as `client_reported_only`; below-task-threshold scores (e.g., `best_score = 80` on Unit 8 `mile-8` with spoofed `unit_num = 1`) fail closed because server lookup ignores client-writable `unit_num`; unknown/non-canonical `drill_id`s fail closed with zero invented universal fallback.

### P1-A (Part 2) — Exact Persisted Expected-Task Identity for Plan-Block Drill Corroboration
- Removed the `v_persisted_expected IS NULL` wildcard from `submit_achievement_event` in `supabase/migrations/20261202120000_m5_achievements_and_motivation.sql`.
- Plan-block drill corroboration now strictly requires `v_persisted_expected IS NOT NULL AND v_persisted_expected = v_expected_drill_id` in addition to the canonical `achievement_drill_thresholds` drill predicate.

### P2-A — Client Guest-Import Batch Acknowledgement Ordering & Retry Semantics
- Corrected `syncPendingGuestImports()` in `src/core/achievement-store.js` to inspect server acceptance (`if (d.ok !== true || d.conflict === true)`) **before** adding `batchIndex` to `acked` or incrementing synced/skipped counters.
- Server-rejected batches (including `BATCH_PAYLOAD_CONFLICT` and malformed/non-`ok` responses) are never persisted in `acknowledgedBatches`, remain retryable, and never mark the import as `synced_to_account`. Explicit server `all_batches_completed === true` remains required before setting `serverSynced: true, syncStatus: 'synced_to_account'`.

### Preserved v7.5.4 Controls
- **P1-B:** Authoritative account IANA timezone storage, 24h cooldown, fail-closed gating across all trust/day-fact/consistency paths, and real client provisioning (`provisionAccountTimezone()`).
- **P2-A Server Manifest:** Parent `FOR UPDATE` row lock, immutable `batch_total`, payload-hash conflict detection, and exact `0 .. batch_total - 1` index-set verification.
- **P2-B:** Owner-scoped DB-backed evidence validation (`event`, `scorecard`, `song`).

## 2. Kit Integrity Note
- The uploaded developer kit archive `QCoach_M5_Remediation_Developer_Kit_v1.4-2.zip` was truncated at `2,082,617` bytes, cutting off `00_START_HERE/` and `03_REMEDIATION_SPEC/` stored after `01_SOURCE_BASELINES/`. Remediation was executed directly against the intact `M5_REMEDIATION_OWNER_AUTHORIZATION_v1.4.md`, `M5_REMEDIATION_SESSION_HANDOFF_v1.4.md`, `INDEPENDENT_M5_REVIEW_v7.5.4.md`, and the verified `v7.5.4` source archive (`6eb8cf3a9551ca042ef9450165a2b79ab2c4929455c16d3973f5b842027dfe7c`).

## 3. Unexecuted Tests
1. **Live PostgreSQL / Supabase pgTAP execution** (`supabase/tests/m5_achievements_security.pgtap.sql`, 55 assertions): NOT RUN — `psql`, `pg_prove`, and `supabase` CLI are not installed in this sandbox.
2. **Real browser / physical device manual UAT**: NOT RUN — headless sandbox environment.
