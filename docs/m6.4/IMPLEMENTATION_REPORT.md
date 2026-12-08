# Implementation Report — QCoach M6.4-R4 Trusted Disclosure Boundary Closure

## 1. Baseline & Reconciliation

- **Baseline `main` SHA:** `045fe8533b9174953ac1f846bf8b883870218d90` (`Record M6.4 decisions and proficiency-first audit`, `DIRTY_COUNT=0`).
- **Execution context:** Tested against the **complete repository clone at `045fe8533b9174953ac1f846bf8b883870218d90` plus consolidated R4 overlay** (verified `git write-tree` hash `ed696c3757ce53b1cb873f95183c244ac33a7f3b`).
- **Preserved R1/R2/R3 closures:** Exposure-only experiment metrics (`R2-01`), Learn-surface integration (`R2-03`), two-session assignment concurrency (`R2-04`), audit-log `actor_user_id` classification (`R2-05`), distinct Chromium captures (`R3-04`), and dormant `CORE-001` `serverDeleteExecutor: null`.

## 2. Disposition of R4-01 through R4-05

- **R4-01 (Trusted server-derived SQL governance scope):** **CLOSED.** Added read-only server-side configuration table `public.analytics_reporting_domains` mapping `qcoach_analytics_v1 -> canonical_qcoach_reporting`. Dropped all prior `get_safe_analytics_rollup_window` overloads (including R3's 6-arg signature with `p_governance_scope`) and replaced with the 5-arg `get_safe_analytics_rollup_window(text, date, text, text, text)` which accepts **zero** caller-supplied scope. Lock (`pg_advisory_xact_lock`), ledger lookup, and ledger write all use the single canonical scope, failing closed (`TRUSTED_SCOPE_CONFIG_MISSING`) if missing/inactive.
- **R4-02 (No caller-created JS authoritative ledgers):** **CLOSED.** Removed `createDisclosureLedger` and `resetDisclosureLedgerForTests` from `QCoach.experimentation` exports. Added `fetchAuthoritativeCohortReport(params)` as the sole authoritative JS reporting entry point (routing exclusively to `get_safe_analytics_rollup_window` without any scope parameter and failing closed when unavailable). Hardened `buildCohortReport(params)` to reject any caller-supplied `disclosureLedger` or `governanceScope` (`CALLER_CONTROLLED_DISCLOSURE_STATE_DISALLOWED`), use a private non-resettable internal ledger, and explicitly label outputs `authoritative: false` (`local_non_authoritative_preview`) while preserving `k=10` primary/complementary suppression.
- **R4-03 (Adversarial cross-scope, cross-session & fresh-ledger tests):** **CLOSED.** Added explicit adversarial tests in `supabase/tests/run_m6_4_concurrency_test.py` (`AT-01`..`AT-06`, `AT-11`, `AT-12`) and `tests/m6_4_experimentation_cohort_insights.test.js` (`AT-07`..`AT-10`, `AT-13`).
- **R4-04 (Single authoritative reporting boundary call graph):** **CLOSED.** Documented below with negative tests covering every direct/alternate path.
- **R4-05 (Regression, docs & release evidence):** **CLOSED.** Re-ran complete repo Node suite (`266/266` PASS), static syntax/secret check (Exit 0), local PostgreSQL 15.20 suite (`24/24` pgTAP + Races A/B/C + R4 adversarial matrix + rollback), and headless Chromium regression (`5/5` PASS, distinct PNG hashes).

## 3. Authoritative Reporting Boundary Call Graph (R4-04)

| Entry Point / Consumer | Authority Class | Call Path | Disclosure Enforcement | Bypass / Negative Test |
|---|---|---|---|---|
| `QCoach.experimentation.fetchAuthoritativeCohortReport(params)` | **Authoritative (`authoritative: true`)** | `fetchAuthoritativeCohortReport` -> `supabaseClient.rpc('get_safe_analytics_rollup_window', 5 args)` -> `analytics_reporting_domains` (canonical scope) -> `pg_advisory_xact_lock` -> `analytics_disclosure_ledger` -> `k=10` suppressed rollup | Server-side persistent canonical ledger + advisory lock | Tested: missing client fails closed; caller scope/ledger rejected; untrusted server scope rejected (`AT-10`, `AT-13`) |
| `public.get_safe_analytics_rollup_window(text, date, text, text, text)` | **Authoritative SQL Gateway (`service_role` only)** | Direct `service_role` RPC -> `analytics_reporting_domains` -> `pg_advisory_xact_lock` -> `analytics_disclosure_ledger` | Server-side persistent canonical ledger + advisory lock | Tested: forged 6-arg scope rejected (`AT-01`); `anon`/`authenticated` denied (`AT-12`); missing config fails closed (`AT-11`) |
| `QCoach.experimentation.buildCohortReport(params)` | **Non-Authoritative Local Preview (`authoritative: false`)** | Local in-memory formatting over caller-provided events -> private non-resettable internal ledger -> `k=10` suppression | Clearly marked `local_non_authoritative_preview`; cannot be compared with authoritative reports; never exposes raw suppressed counts | Tested: forged/injected ledger/scope rejected (`AT-07`/`AT-08`); copied report rejected (`AT-09`); mixing with authoritative report rejected (`AT-10`) |
| `QCoach.experimentation.applyKAndComplementarySuppression` | **Pure Suppression Primitive** | Pure helper; no provenance stamped | Cannot be passed to `compareWindowTotalsSafe` | Tested: rejected with `UNTRUSTED_OR_FORGED_PROVENANCE` |
| `public.analytics_daily_rollups`, `analytics_disclosure_ledger`, `analytics_reporting_domains`, `refresh_analytics_daily_rollups` | **Restricted Internal Storage / Maintenance** | No reporting access for `anon`/`authenticated` | `REVOKE ALL` from `public, anon, authenticated` | Tested: direct SQL access denied for `anon` and `authenticated` (`AT-12`) |

## 4. Tests Run, Tests Not Run & Environment

- **Environment:** Node.js `v18.20.4`, Python `3.11.2`, PostgreSQL `15.20 (Debian 15.20-0+deb12u1)`, `libpq 150019`, `pgTAP 1.2.0`, Chromium `Chrome/156.0.8078.73`.
- **Tests run & passed:**
  - `python3 scripts/check_syntax_and_secrets.py` — **PASS** (`0` syntax errors, `0` secrets across `84` client files).
  - `node --test tests/*.test.js` (complete repo + R4 overlay) — **PASS** (`266/266` PASS, `0` fail, `0` skipped, `11.37 s`).
  - `python3 supabase/tests/run_m6_4_concurrency_test.py` (disposable local PG 15.20) — **PASS** (2x migration idempotency, `24/24` pgTAP, Assignment Races A/B/C, R4 adversarial suite `AT-01`..`AT-06`/`AT-11`/`AT-12`, operational rollback).
  - Headless Chromium CDP test (`evidence/browser/`) — **PASS** (5/5 scenarios, `0` console/page errors, distinct PNG hashes).
- **Tests not run:** Live Supabase cloud migration/RPC execution, production traffic activation, `pg_cron` scheduling, and Owner UAT (explicitly unauthorized per frozen governance boundaries).

## 5. Governance Confirmations & Open Gates

- Confirmed: **Zero** GitHub writes, **zero** live Supabase migrations/RPC grants, **zero** `pg_cron` registrations, **zero** production activations/deployments, **zero** Admin UI, **zero** billing experiments, **zero** paid services, and **zero** new event taxonomy.
- **No claim of Architect acceptance or Owner UAT:** Formal Architect technical acceptance, Owner UAT, and Counsel/Privacy/Security/Ops sign-offs remain open external gates.
