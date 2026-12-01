# QCoach Studio — M2 Final Data-Integrity Remediation Report (`v7.2.3-m2`)

**Date:** 1 December 2026 (Asia/Kolkata)  
**Replacement Archive:** `qcoach_studio_v7_2_3_m2_data_integrity.zip`  
**Approved M1 Baseline:** `qcoach_studio_v7_1_0_m1_final.zip` (SHA-256: `295ea537bd6c12a69b70d075bb921859391569f2b2d53407d5b0a9de7dc0b5f4`)  
**Previous M2 Remediation Archive:** `qcoach_studio_v7_2_2_m2_final_remediation.zip` (SHA-256: `cefee1bfa86c6b8cd9f44683c78eacf870f1a5c09e0b05c657029acf5422ddfe`)  
**Review Status:** Submitted for independent QA review (**NOT marked approved**)  
**Owner UAT Status:** `Deferred — owner to perform at convenience` (not a prerequisite)

---

## 1. v7.2.3 Correction — Deep Value-Level Post-Write Read-Back Verification

- **Finding:** In `v7.2.2`, `persistMergedGuestMigration()` read records back from Supabase but primarily checked record existence and identity keys rather than comparing persisted values against the expected merged payload.
- **Files Modified:** `src/core/cloud-sync.js`, `tests/m2_final_remediation_v722.test.js`, `src/core/config.js`, `sw.js`, `tests/m2_ux_migration_and_entitlements.test.js`, `README.md`, `M2_REMEDIATION_REPORT.md`, `FILE_CHANGE_INVENTORY.md`, `CHECKSUMS_SHA256.txt`.
- **Comparison Helpers Implemented (`src/core/cloud-sync.js`):**
  - `canonicalJsonEqual(actual, expected)` — deep key-order-independent JSON equality distinguishing `null`, `undefined`, `0`, `false`, and missing fields.
  - `strictNumberEqual(actual, expected)` — strict finite numeric equality rejecting `null`, `undefined`, `''`, and booleans while normalizing numeric DB string representations.
  - `strictBooleanEqual(actual, expected)` — strict boolean type and value match.
  - `strictNullableStringEqual(actual, expected)` — distinguishes `null` vs `undefined` vs `''`.
  - `strictTimestampEqual(actual, expected)` — epoch-millisecond equality accounting for legitimate PostgreSQL `timestamptz` normalization (`Z` vs `+00:00`).
- **Deep Value Checks Executed Before Ledger Completion:**
  - **A. `profiles`:** `id`, `skill_level`, `daily_streak`, `last_practice_date`, and `learning_state` (`activeInstrument`, `proficiency`, `chordHistory`, `todayDate`, `todayLessons`, `chordRushBest`, `setlist`).
  - **B. `instrument_learning_states` (all 6 instruments):** `user_id`, `instrument`, `learning_state` (`proficiency`, `chordHistory`, `todayDate`, `todayLessons`, `chordRushBest`, `dailyPlans`), `last_activity`, and `migration_id`.
  - **C. `drill_scorecards` (every expected client-reported scorecard):** `user_id`, `instrument`, `drill_id`, `unit_num`, `drill_type`, `best_score`, `precision_pct`, `timing_pct`, `fluency_pct`, `grade_award`, `passed`, `attempt_count`, `verification_status`, `first_attempted_at`, `passed_at`, `updated_at` (never overwriting `server_verified` scorecards).
  - **D. `song_progress` (every expected instrument-scoped song record):** `user_id`, `instrument`, `song_norm_key`, `best_listen_score`, `stars`, `loops_completed`, `max_clean_bpm`, `updated_at`.
  - **E. `guest_progress_migrations` (written ONLY AFTER A–D pass, then read back and verified):** `user_id`, `migration_id`, `snapshot_version` (`1`), `status` (`'completed'`), `completed_at`.
- **Failure Handling:** Any mismatch throws a specific error naming table, instrument/record scope, field name, expected value, and actual value; returns `{ ok: false, verified: false }`; skips writing completed ledger; preserves guest snapshot; keeps status `retry_pending`.

---

## 2. Preserved v7.2.1 & v7.2.2 Corrections

- Six-instrument guest-to-account migration with strict completion rule and idempotent retry.
- Instrument-scoped `song_progress` sync with composite conflict key `user_id,instrument,song_norm_key`.
- Least-privilege `grant insert (instrument)` and `grant update (instrument)` on `public.song_progress` to `authenticated` (`supabase/migrations/20261201180000_m2_progress_and_entitlements.sql`) + 27-assertion pgTAP suite (`supabase/tests/m2_progress_and_entitlements.pgtap.sql`).
- Server-authoritative entitlement integration (`get_my_entitlements()`), fail-closed on missing endpoint, backend error, malformed response, offline, sign-out, and account switch.
- Truthful dashboard sync status and truthful manual sync feedback (`runManualSyncAction()`).
- M0/M1 functionality, offline PWA caching (`sw.js` bumped to `qcoach-studio-v7-2-3-m2`), and all 6 instruments preserved equally.

---

## 3. Exact Validation Commands & Results (Freshly Unpacked v7.2.3 ZIP)

| Command | Executed | Status | Pass | Fail | Exit Code |
|---|---|---|---:|---:|---:|
| `python3 scripts/validate_and_build_packs.py --packs-dir packs --check` | Yes | **PASSED** | 6 | 0 | `0` |
| `python3 scripts/check_syntax_and_secrets.py` | Yes | **PASSED** | 43 | 0 | `0` |
| `node tests/m0_app_regression.test.js` | Yes | **PASSED** | 16 | 0 | `0` |
| `node tests/m1_architecture_and_instruments.test.js` | Yes | **PASSED** | 13 | 0 | `0` |
| `node tests/m2_ux_migration_and_entitlements.test.js` | Yes | **PASSED** | 13 | 0 | `0` |
| `node tests/m2_remediation_integration.test.js` | Yes | **PASSED** | 7 | 0 | `0` |
| `node tests/m2_final_remediation_v722.test.js` | Yes | **PASSED** | 20 | 0 | `0` |
| `supabase/tests/m2_progress_and_entitlements.pgtap.sql` (`pg_prove`) | No | **NOT RUN** | — | — | — |
| `supabase/functions/entitlements/index.ts` (Deno runtime) | No | **NOT RUN** | — | — | — |

---

## 4. Governance Confirmations

- Production Supabase database modified: **NO**
- Production SQL migration executed: **NO**
- Edge Function deployed: **NO**
- GitHub commit or deployment made: **NO**
- Payment processing or paid plan activated: **NO**
- Paid service or dependency introduced: **NO**
- Owner UAT status: **Deferred** (not a prerequisite)
