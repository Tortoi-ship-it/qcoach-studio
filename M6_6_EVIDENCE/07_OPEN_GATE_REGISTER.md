# Open Gate Register — M6.6 Analytics Consolidation & M6 Readiness

All gates below remain **OPEN** until documented evidence and authorised sign-off exist. Technical acceptance does not close any operational, legal, privacy, security, or UAT gate.

## A. Inherited M6.1–M6.3 Gates

| ID | Gate | Owner / Authority | Current Status | Dependency | Required Closure Evidence |
|---|---|---|---|---|---|
| `G-61-01` | Live `pg_cron` (or fallback scheduler) registration & observed execution of `purge_expired_analytics_events()` (03:00 UTC daily) | Product Owner + Operations | **OPEN / NOT AUTHORISED** | `G-64-06` (live M6.1 migration) | Explicit PO authorisation, scheduled job record, and observed successful purge run in `analytics_governance_audit_log` |
| `G-62-01` | Owner UAT for M6.2 Practice & Retention Insights | Product Owner | **OPEN / DEFERRED** | None (live in static Pages) | Recorded Owner UAT scenarios and disposition |
| `G-63-01` | Owner UAT for M6.3 / M6.3.1.1 Onboarding Funnel & First-Practice Guard | Product Owner | **OPEN / DEFERRED** | `G-64-06` for live cloud ingestion | Recorded Owner UAT scenarios and disposition |

## B. Inherited M6.4 Gates (Preserved Individually — Never Collapsed)

| ID | Gate | Owner / Authority | Current Status | Dependency | Required Closure Evidence |
|---|---|---|---|---|---|
| `G-64-01` | Owner UAT for M6.4 R4 | Product Owner | **OPEN / NOT VERIFIED** | None | Recorded Product Owner UAT outcome and explicit disposition |
| `G-64-02` | Counsel/Privacy: retention TTL and pre-deletion DSAR treatment for `analytics_governance_audit_log.actor_user_id` | Counsel / Privacy | **OPEN** | None | Written policy decision and implemented TTL/DSAR procedure |
| `G-64-03` | Privacy/Ops: `analytics_disclosure_ledger` retention and authorised reset governance | Privacy / Operations | **OPEN** | None | Approved retention schedule, reset authority, audit trail, and operational runbook |
| `G-64-04` | Security/Ops: production IAM least privilege and privilege separation | Security / Operations | **OPEN** | None | Reviewed deployed IAM role configuration and DBA access separation sign-off |
| `G-64-05` | Trusted server-side reporting consumer/deployment review | Architect / Security / Operations | **OPEN / NOT AUTHORISED** | `G-64-04` | Reviewed server-side call path, secrets management, monitoring, and explicit deployment approval |
| `G-64-06` | Live Supabase migrations & RPC grants (M6.1 + M6.4) | Product Owner + required reviewers | **NOT PERFORMED / NOT AUTHORISED** | `G-64-02`..`G-64-05` | Separate explicit PO authorisation, controlled execution log, and post-migration verification |
| `G-64-07` | `pg_cron` registration & live scheduler verification | Product Owner + Operations | **NOT PERFORMED / NOT AUTHORISED** | `G-64-06` | Separate explicit PO authorisation and observed scheduler execution logs |
| `G-64-08` | Production reporting activation | Product Owner + required reviewers | **NOT PERFORMED / NOT AUTHORISED** | `G-64-01`..`G-64-07` | Separate explicit PO activation approval and operational monitoring evidence |

## C. Inherited M6.5-B Gate

| ID | Gate | Owner / Authority | Current Status | Dependency | Required Closure Evidence |
|---|---|---|---|---|---|
| `G-65-01` (`DEC-M65-AC08`) | Authoritative server-owned onboarding completion source (AC-08) & M6.5-B merge to `main` | Product Owner + Architect + Privacy/Security | **OPEN / BLOCKED** | PO decision on `08_AC08_ONBOARDING_AUTHORITY_DECISION_PAPER.md` | Approved decision record, implemented & tested server-owned source, negative tests, and reconciled merge to `main` |

## D. Newly Surfaced M6.6 Consolidation Gates

| ID | Gate | Owner / Authority | Current Status | Dependency | Required Closure Evidence |
|---|---|---|---|---|---|
| `G-66-01` (`DEC-M66-02`) | Correct `src/core/account-deletion.js:40` analytics table name (`analytics_consents` → `account_analytics_preferences`), remove "irreversibly anonymised" claim on `k>=10` rollups, and document `experiment_assignments` & `analytics_governance_audit_log` | Product Owner + Privacy | **OPEN** | PO approval of `DEC-M66-02` | Approved targeted code fix and passing Node regression |
| `G-66-02` (`DEC-M66-03`) | Reconcile 3 stale legacy README substring tests (`m5_5_2`, `m5_5_3_r1_1`, `m5_5_3_r1_2`) and refresh stale `SHA256SUMS.txt` / `CHECKSUMS_SHA256.txt` | Product Owner + Architect | **OPEN** | PO approval of `DEC-M66-03` | Updated historical test assertions or harness rule + 266/266 clean pass + refreshed checksums |
| `G-66-03` (`DEC-M66-04`) | Define & approve retention TTLs for `analytics_daily_rollups` and `experiment_assignments` (currently no SQL TTL) | Privacy / Operations | **OPEN** | None | Approved retention policy and (if TTL added) separate migration scope |
| `G-66-04` (`DEC-M66-01`) | Product Owner M6 Programme Closure Disposition | Product Owner | **OPEN** | Architect review of M6.6 return package | Signed Product Owner decision (`NOT_READY` recommended pending `G-65-01` & M6.4 gates) |
