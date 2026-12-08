# Privacy, Security, Cost & Operational Readiness Review — M6.6 (`FR-05`–`FR-10`, `AC-07`–`AC-09`, `AC-15`)

## 1. Consent, Purpose Limitation & Withdrawal (`FR-05` / `T-06`)
- **Strict Opt-In (`DEC-M6-01`):** `src/core/analytics-client.js:158-214` initializes `analyticsConsent: false`, `experimentConsent: false`, `ageBandFlag: 'unknown'`, `loaded: false`. Absent server preference row fails closed. Account authentication **never** implies analytics consent.
- **Experiment & Age Gating (`AGE-01`):** `isExperimentPermittedFor()` requires `analyticsConsent === true`, `experimentConsent === true`, AND `ageBandFlag === 'adult'`. Both `'unknown'` and `'minor_restricted'` fail closed.
- **Unconditional Withdrawal (`C-01` / `F-04`):**
  - Calling `setConsent(false)` immediately purges the local outbox (`clearOutbox(uid)`) **before** the network call (`analytics-client.js:344-350`), then calls `public.set_analytics_consent(false, false, ...)`, which unconditionally deletes all caller rows in `public.analytics_events` and `public.experiment_assignments` and increments `eligibility_epoch` in the same transaction (`20261207120000_m6_4...sql:379-392`).
  - Calling `setExperimentConsent(false)` immediately strips queued `experiment.exposed` events from localStorage (`analytics-client.js:434-442`) and deletes caller's `experiment_assignments` + `experiment.exposed` rows on server (`20261207120000_m6_4...sql:386-391`).
- **Payload Minimisation (`C-03`):** Recursive, case-insensitive `FORBIDDEN_METADATA_KEYS` validator (`email`, `display_name`, `phone`, `ip`, `ip_address`, `lyric`, `lyrics`, `lyric_hint`, `raw_audio`, `audio_buffer`, `title`, `entity_title`, `free_text`, `notes`) is enforced both client-side (`analytics-client.js:55-59,96-113`) and server-side (`m6_jsonb_contains_forbidden_key` in M6.1 SQL), with a 2,048-byte metadata size cap.

## 2. Guest/Local & Account/Profile Isolation (`FR-07` / `T-07`, `T-08`)
- **Guest Local-Only (`DEC-M6-02`):** `recordEvent()` and `flushOutbox()` short-circuit with `GUEST_LOCAL_ONLY` whenever `user.id` is absent (`analytics-client.js:199,485-487,584`). `funnel-insights.js:169-178` rejects guest/unscoped records. `experimentation-cohort-insights.js:132-165` fails closed for guests. Zero silent guest-to-account merge occurs.
- **Account & Instrument Scoping:** Local outbox keys are strictly partitioned per account (`qcoach_m6_acct_<uid>_outbox_v1`); `onAuthScopeChanged()` clears the prior user's outbox and resets session/consent state (`analytics-client.js:269-291`). M6.2 insights isolate strictly by `(scope_id, instrument_id)` across all 6 instruments.

## 3. Privacy Lifecycle: Retention, Deletion & DSAR (`FR-06` / `T-11`)

| Store / Table | Classification | Retention TTL (Source-Verified) | Account Deletion / DSAR Behaviour | Gate Status |
|---|---|---|---|---|
| Local account outbox (`qcoach_m6_acct_<uid>_outbox_v1`) | Account-scoped client queue (Class R7) | 14 days / max 100 events FIFO (`analytics-client.js:22-23`) | Purged immediately on withdrawal, sign-out, or account deletion | Code-verified |
| `public.analytics_events` | Account-linked pseudonymous telemetry (`user_id`) | Class R2: 90d (`audio.mic_friction_observed`); Class R1: 180d (all others) via `purge_expired_analytics_events()` | `ON DELETE CASCADE` from `public.profiles(id)` | **OPEN (`G-61-01` / `G-64-07`):** `pg_cron` daily purge not registered/verified live |
| `public.account_analytics_preferences` | Account-linked consent state (`user_id`) | Lifetime of account | `ON DELETE CASCADE` from `public.profiles(id)` | Code-verified; live migration **OPEN (`G-64-06`)** |
| `public.experiment_assignments` | Account-linked pseudonymous (`user_id`) | **UNKNOWN / NO SQL TTL** | `ON DELETE CASCADE`; purged on consent withdrawal | **OPEN (`G-66-03`):** Retention TTL unverified |
| `public.analytics_governance_audit_log` | **Account-linked pseudonymous personal data** while `actor_user_id IS NOT NULL` (never "anonymous" or "non-PII") | **UNKNOWN / NO SQL TTL** | `ON DELETE SET NULL` on `actor_user_id` | **OPEN (`G-64-02`):** Counsel/Privacy TTL & pre-deletion DSAR treatment |
| `public.analytics_disclosure_ledger` | Non-user query-release metadata (`canonical_qcoach_reporting`) | **UNKNOWN / NO SQL TTL** (append-only) | Unaffected by individual account deletion | **OPEN (`G-64-03`):** Privacy/Ops retention & authorised reset governance |
| `public.analytics_daily_rollups` | Aggregate counts with `k>=10` primary & complementary suppression | **UNKNOWN / NO SQL TTL** | Not individually linkable; recomputed windows purge stale rows | **OPEN (`G-66-03`):** Retention TTL unverified |
| Supabase automated backups & server logs | Infrastructure backups / operational logs | Infrastructure rotation cycle (exact days not verified in repo) | Expires via backup rotation; never claimed as instant erasure | **OPEN** (document before production activation) |

**Mandatory Disclosure-Control Clarification:** **`k=10` primary and complementary suppression (with disjoint UTC bucket locking) is a disclosure control, NOT anonymisation and NOT differential privacy.** Historical wording in `20261206120000_m6_1_analytics_foundation.sql:94` and `src/core/account-deletion.js:40` ("irreversibly anonymised") is superseded and flagged for correction (`G-66-01`).

## 4. Access Control, Role/RLS & Service-Role Boundary (`FR-07` / `AC-08` / `T-09`, `T-10`)
- **Source-Code Controls (`SOURCE_VERIFIED`):**
  - `get_safe_analytics_rollup_window`, `refresh_analytics_daily_rollups`, `purge_expired_analytics_events`, `analytics_daily_rollups`, `analytics_disclosure_ledger`, and `analytics_reporting_domains` revoke all privileges from `public`, `anon`, and `authenticated` and grant strictly to `service_role`.
  - Static scan (`python3 scripts/check_syntax_and_secrets.py`, `TEST_RERUN`) confirmed **0 secrets / 0 `service_role` keys** across all 84 client files. `src/core/supabase-auth.js:80` actively blocks `sb_secret_*` keys in browser config.
  - Static `.rpc()` call-graph audit (`raw_logs/browser_boundary_audit_raw.log`, `TEST_RERUN`) confirmed browser code never invokes `get_safe_analytics_rollup_window` with privileged credentials; `fetchAuthoritativeCohortReport()` requires a server-side Supabase client and fails closed otherwise.
- **Operational / Deployed Controls (`OPEN` — distinct from source code):**
  - Production Supabase IAM privilege separation, least-privilege reporting service roles, and DBA/superuser controls over direct `analytics_events` or `analytics_disclosure_ledger` access are **NOT VERIFIED** (`G-64-04`).
  - No trusted server-side reporting consumer is designed, reviewed, or deployed (`G-64-05`).
  - No M6.1 or M6.4 migrations/RPC grants have been applied to live Supabase (`G-64-06`).

## 5. Data Quality, Confidence & Blind Spots (`FR-08` / `AC-09` / `T-12`)
- **Opt-In Selection Bias:** Server-side M6.1/M6.3/M6.4 metrics observe only signed-in, explicitly opted-in accounts (and for M6.4 experiments, only `age_band_flag = 'adult'` with `experiment_consent = true`). Guests and non-consented accounts are excluded by design.
- **Cross-Device Offline Blind Spot:** Unsynchronised offline practice on another device cannot be observed; `onboarding.first_practice_activated` is strictly first cloud-observed qualifying practice.
- **Late / Duplicate / Clock-Skew Events:** Duplicates are dropped via `(user_id, client_event_id)`. Offline outbox drops oldest events past 100 events or 14 days FIFO. Client clock skew affects `client_occurred_at` funnel durations and UTC day bucketing.
- **Absence of Event ≠ Absence of Activity:** Inactivity alone must never be labelled abandonment (`FR-08`, `FR-11`).

## 6. Cost & Operational Readiness (`FR-10` / `T-15`)
- **Current Incremental Cost:** **\$0 external vendor cost** (zero third-party analytics SDKs, zero paid providers). All storage and compute stay within existing GitHub Pages (static PWA) and Supabase PostgreSQL.
- **Incremental Resource Drivers (no invented dollar estimates):**
  1. *Storage:* `public.analytics_events` rows (metadata capped <=2 KB, 3 btree indexes) bounded by 90d/180d TTL once `pg_cron` is active; small daily rows in `analytics_daily_rollups`; append-only growth in `analytics_disclosure_ledger` and `analytics_governance_audit_log` (requires TTL policy `G-64-02`, `G-64-03`).
  2. *Compute:* Client batch ingestion (`<=25` events/RPC); bounded `refresh_analytics_daily_rollups()` (max 31-day span, advisory-locked); daily `purge_expired_analytics_events()` cron at 03:00 UTC.
- **Operational Dependencies Missing Before Production Activation:**
  - Live `pg_cron` (or documented Edge Function scheduler) registration + failure alerting (`G-61-01`, `G-64-07`).
  - Named operational owner for rollup refresh, disclosure-ledger governance, and audit-log retention (`G-64-03`, `G-64-08`).
  - Monitoring/alerting for failed purge jobs, rollup refresh failures, and `TRUSTED_SCOPE_CONFIG_MISSING` errors.
