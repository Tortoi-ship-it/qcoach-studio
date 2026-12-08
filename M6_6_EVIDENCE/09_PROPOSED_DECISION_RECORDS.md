# Proposed Decision Records — M6.6 (Pending Approval)

> **Governance Notice:** No record below is approved. Developer/architect recommendations never substitute for Product Owner, Counsel/Privacy, or Security/Operations sign-off.

---

## DEC-M65-AC08 — Authoritative Server-Owned Onboarding Completion Source
- **Status:** `REQUIRES_PRODUCT_OWNER_APPROVAL` (+ `REQUIRES_COUNSEL_PRIVACY_APPROVAL` & `REQUIRES_SECURITY_OPS_APPROVAL` prior to live migration)
- **Context:** M6.5-B AC-08 is blocked because `main` contains no server-owned onboarding completion source (`profiles.learning_state` is client-writable under RLS; `onboarding.completed` is consent-gated `client_reported` analytics).
- **Proposed Decision:** Approve Option 3 (`public.account_onboarding_status` + `SECURITY DEFINER` RPC writer with `REVOKE INSERT/UPDATE/DELETE` from `anon`/`authenticated`) as a separate, bounded implementation scope, keeping M6.5 eligibility fail-closed until implemented and tested.
- **Reference:** `08_AC08_ONBOARDING_AUTHORITY_DECISION_PAPER.md`

---

## DEC-M66-01 — M6 Programme Closure Disposition
- **Status:** `REQUIRES_PRODUCT_OWNER_APPROVAL`
- **Context:** M6.1–M6.4 code is consolidated and passes `38/38` M6 Node tests, but M6.5-B is not in `main` (blocked on AC-08), 8 M6.4 gates (`G-64-01`–`G-64-08`) and M6.1 live scheduler (`G-61-01`) remain open, and 3 legacy README tests fail on `main`.
- **Proposed Decision:** Record M6 programme closure status as **`NOT_READY`** until AC-08 / M6.5-B is resolved and required UAT/privacy/security/operational gates are closed (or explicitly deferred by Product Owner to pre-beta / T0 with written risk acceptance).
- **Reference:** `01_EXECUTIVE_RECONCILIATION_REPORT.md`, `05_M6_OUTCOME_TO_EVIDENCE_MATRIX.md`

---

## DEC-M66-02 — Truthfulness Fix in `src/core/account-deletion.js:40`
- **Status:** `REQUIRES_PRODUCT_OWNER_APPROVAL` + `REQUIRES_COUNSEL_PRIVACY_APPROVAL`
- **Context:** `src/core/account-deletion.js:40` lists `analytics_consents` (actual table: `public.account_analytics_preferences`), claims `analytics_daily_rollups (k>=10)` are *"irreversibly anonymised"* (contravening M6.4 R4's rule that `k=10` is a disclosure control, not anonymisation or differential privacy), and omits `experiment_assignments` (`ON DELETE CASCADE`) and `analytics_governance_audit_log.actor_user_id` (`ON DELETE SET NULL`).
- **Proposed Decision:** Authorise a narrow non-production text/inventory correction in `src/core/account-deletion.js` (zero schema, consent, or collection change) so user-facing deletion inventory matches actual M6.1/M6.4 SQL definitions and privacy terminology.
- **Reference:** `04_LINEAGE_AND_DASHBOARD_RECONCILIATION.md` §3 (`FLAG-01`)

---

## DEC-M66-03 — Legacy README Substring Tests & Checksum Manifest Refresh
- **Status:** `REQUIRES_PRODUCT_OWNER_APPROVAL`
- **Context:** Refreshing `README.md` to Revision 3.0 in commits `82d88ba` and `a9fdd29` broke 3 historical M5.5.2/M5.5.3 README substring assertions (`263/266` Node pass, `3/266` fail) and left `SHA256SUMS.txt` (3 fails) and `CHECKSUMS_SHA256.txt` (23 fails) stale.
- **Proposed Decision:** Authorise updating the 3 legacy README substring tests to reference their preserved historical implementation reports (rather than mutable root `README.md`) and regenerating `SHA256SUMS.txt` / `CHECKSUMS_SHA256.txt` on the next approved `main` commit.
- **Reference:** `10_TEST_AND_EVIDENCE_MATRIX.md`, `raw_logs/node_full_suite_raw.log`

---

## DEC-M66-04 — Retention TTLs for M6.1/M6.4 Non-Raw Tables
- **Status:** `REQUIRES_COUNSEL_PRIVACY_APPROVAL` + `REQUIRES_SECURITY_OPS_APPROVAL`
- **Context:** `analytics_governance_audit_log.actor_user_id`, `analytics_disclosure_ledger`, `analytics_daily_rollups`, and `experiment_assignments` currently have no enacted SQL retention TTL (`FR-06` open gate).
- **Proposed Decision:** Establish written retention TTLs and authorised reset/purge procedures for all four tables before authorising live Supabase migrations (`G-64-06`) or production reporting activation (`G-64-08`).
- **Reference:** `06_PRIVACY_SECURITY_COST_OPS_REVIEW.md` §3
