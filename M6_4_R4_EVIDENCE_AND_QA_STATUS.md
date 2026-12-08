# M6.4 R4 — Implementation, QA Evidence & Acceptance Status

**Prepared:** 8 December 2026  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Current repository HEAD at handoff preparation:** `e65565f44efd0e314d873eeb1ca83bfc3993eea5`  
**Implementation report:** `docs/m6.4/IMPLEMENTATION_REPORT.md`

## 1. Architect disposition

M6.4 R4 is recorded as **technically accepted with qualifications**. R4-01 through R4-05 are marked closed in the implementation report. This is not Owner UAT, external legal/privacy/security approval, production activation or deployment approval.

## 2. What R4 implemented

- Server-derived canonical reporting scope via `public.analytics_reporting_domains` (`qcoach_analytics_v1` → `canonical_qcoach_reporting`).
- Removal of caller-supplied governance scope from authoritative reporting function signature.
- Restricted service-role-only SQL reporting gateway.
- Persistent disclosure ledger with advisory-lock serialization to reduce cross-window/cross-session differencing.
- Removal of public JS disclosure-ledger creation/reset helpers.
- Authoritative JS entry point routes to SQL gateway without caller-supplied scope.
- Browser-local report builder remains a clearly labelled non-authoritative preview and rejects caller-controlled ledger/scope inputs.
- Adversarial tests AT-01 through AT-16 cover forged scope/ledger, cross-shape and reverse-order differencing, fresh sessions, concurrent requests, role boundary, consent/deletion regression, M6.4 regression and browser regression.

## 3. Developer-reported verification evidence

| Suite / check | Reported result | Provenance / qualification |
|---|---|---|
| Node full repository suite | 266/266 passed | Developer-reported return-package evidence; previous architect did not independently rerun every suite. |
| PostgreSQL 15.20 / pgTAP | 24/24 pgTAP passed | Developer-reported on disposable local PostgreSQL; plus concurrency, adversarial and rollback checks. |
| Syntax and secret scan | Exit 0 | Developer-reported; scanned client files had zero reported secrets/errors. |
| Headless Chromium | 5/5 scenarios | Developer-reported; zero reported console/page errors. |
| Acceptance matrix AT-01–AT-16 | All marked PASS | See `docs/m6.4/ACCEPTANCE_MATRIX.md` and evidence paths in the developer return. |

**Do not state that the new architect independently reran these suites unless they actually rerun them on the current checked-out source and record environment/output.** The GitHub publication commit is not automatically identical to the developer's test execution tree.

## 4. Baseline distinction

- Developer execution baseline: `045fe8533b9174953ac1f846bf8b883870218d90` plus consolidated R4 overlay; developer-reported resulting tree hash `ed696c3757ce53b1cb873f95183c244ac33a7f3b`.
- GitHub publication head at M6.4 documentation refresh: `b1b047902806b4cd70213153f4f87dc4daaffd4d`.
- Subsequent repository documentation commits: `82d88ba71d736d78a1c5d113e2e04540006ff8e9`, then latest observed `e65565f44efd0e314d873eeb1ca83bfc3993eea5`.
- The current working baseline for new development is `main` at the latest verified HEAD, not the older developer execution baseline. Reconcile source before claiming reproducibility.

## 5. Outstanding M6.4 acceptance / operational gates

| Gate | Owner / reviewer | Status | Required closure evidence |
|---|---|---|---|
| Owner UAT | Product Owner | Deferred / open | Recorded UAT scenarios, results, defects and explicit disposition. |
| Audit-log retention TTL and DSAR treatment | Counsel / Privacy | Open | Written decision for account-linked pseudonymous `actor_user_id` records, including pre-deletion handling. |
| Disclosure-ledger retention and reset governance | Privacy / Operations | Open | Approved retention schedule, reset authority, audit trail and operational procedure. |
| Production IAM privilege separation | Security / Operations | Open | Least-privilege role design, access review and evidence of controls. |
| Trusted reporting consumer/deployment review | Architect / Security / Operations | Open | Reviewed server-side call path, secrets handling, monitoring and deployment controls. |
| Live Supabase migration/RPC grants | Product Owner + required reviewers | Not performed / not authorised | Separate approval, controlled execution and post-deployment verification. |
| `pg_cron` registration | Product Owner + Operations | Not performed / not authorised | Separate approval, job registration and observed successful runs. |
| Production reporting activation | Product Owner + required reviewers | Not performed / not authorised | Explicit activation approval and operational readiness evidence. |

## 6. Privacy/security interpretation

- `analytics_governance_audit_log.actor_user_id` is account-linked pseudonymous personal data while populated; do not call it anonymous or non-PII.
- Account deletion sets `actor_user_id` to NULL; Counsel/Privacy must determine retention TTL and DSAR treatment.
- `analytics_disclosure_ledger` contains query metadata and needs approved retention/reset governance.
- `k=10` primary/complementary suppression is a disclosure-control threshold, not absolute anonymisation or differential privacy.
- PostgreSQL superuser/DBA access is outside the SQL gateway boundary and requires IAM/privilege separation.
- Service-role credentials must never be exposed in browser code.

## 7. Rollback and operational status

The repository includes code and SQL rollback guidance in `docs/m6.4/ROLLBACK.md`. The implementation report states that no live Supabase migrations, RPC grants, cron jobs or production operations were performed; therefore no production rollback was required. The existence of a rollback script is not permission to execute it in production.

## 8. Source evidence

Use these repository files as the authoritative M6.4 evidence set:

- `docs/m6.4/IMPLEMENTATION_REPORT.md`
- `docs/m6.4/ACCEPTANCE_MATRIX.md`
- `docs/m6.4/DATA_RETENTION_AND_CONSENT_WITHDRAWAL.md`
- `docs/m6.4/PRIVACY_SECURITY_AND_COST_REVIEW.md`
- `docs/m6.4/ROLLBACK.md`

The current M6.5 architect should preserve the distinctions above and avoid reopening settled M6.4 implementation issues without new evidence.
