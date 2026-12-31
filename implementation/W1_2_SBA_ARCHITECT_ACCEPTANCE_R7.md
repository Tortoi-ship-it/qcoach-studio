# QCoach Studio W1.2-SBA — Architect Acceptance Record R7

**Date:** 30 December 2026  
**Package:** `QCoach_W1_2_SBA_Implementation_Return_R7_2026-12-30.zip`  
**Baseline:** `main` at `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`  
**Disposition:** **ACCEPTED FOR PUBLICATION**  
**Wave 1 readiness:** **NOT_READY**

## 1. Decision

The R7 implementation return is accepted for Product Owner publication. The five bounded R6 findings are closed. No R8 developer correction round is required for this scope.

This acceptance covers the local implementation package and the correction scope. It is not:
- a claim that the external-runtime matrix has executed;
- a PostgreSQL 17.12 parity certification;
- an approval of external provider integrations;
- Counsel/Privacy or Security/Ops sign-off;
- permission to mutate hosted Supabase or deploy to staging/production;
- Wave 1 release acceptance.

## 2. Package integrity and migration governance

- R7 archive CRC validation passed.
- All 110 entries in the developer SHA-256 manifest matched; no unlisted files were found.
- MIG-06 (`20261230120500_w1_2_sba_r5_reauth_and_notification_hardening.sql`) was independently checked byte-for-byte against the R5 return and is unchanged.
- MIG-07 (`20261230120600_w1_2_sba_r7_catalog_rls_closure.sql`) is the new forward-only catalog correction.

## 3. R6 findings closed

1. External-runtime test now includes an actually expired GoTrue-signed JWT, exact per-function HTTP status assertions, active-user response classification, JWT claim checks and redacted evidence output.
2. Catalog audit explicitly verifies relation existence and `pg_class.relrowsecurity = true`, in addition to the restrictive policy.
3. Access-surface inventory paths are corrected and automatically checked for existence.
4. Migration history is append-only; the R5 migration is restored and R7 correction is a new migration.
5. Local QA runner and disposable CI workflow include the additional traceability and Deno checks.

## 4. Test evidence and provenance

### Developer-reported evidence
- `bash scripts/run_w1_2_sba_local_qa.sh`: 16 PASS / 0 FAIL.
- Environment reported: Node 18.20.4, PostgreSQL 15.20, Chromium, Python 3.11.2.
- Detailed logs are under `implementation/logs/`; see `R7_ACCEPTANCE_MATRIX_RESULTS.md`.

### Architect independent checks
- `node --test tests/w1_2_sba_client_and_deletion.test.js`: 9/9 passed.
- `node --test tests/w1_2_sba_edge_functions.test.mjs`: 5/5 passed.
- External-runtime integration test JavaScript syntax check: passed.
- Full 16-step independent reproduction was not possible in the review environment. PostgreSQL launch was blocked by environment-level `psql` execution restrictions/missing runtime; Chromium CDP was unavailable. These are recorded as not independently reproduced, not as developer test failures.

### Still NOT RUN
- Clean-start local Supabase/GoTrue/PostgREST and real Edge Function HTTP integration.
- Native Deno checks/tests and runtime execution.
- PostgreSQL 17.12 parity.
- Disposable CI workflow execution.

A workflow definition or source-level test is not execution evidence.

## 5. Open external and approval gates

| Gate | Status | Owner / next action |
|---|---|---|
| R5-02 real enterprise IdP/bastion | OPEN | Platform Ops to provision and document the actual provider contract and trusted issuer |
| R5-10 live DSAR notification bridge | OPEN | Support/Platform Ops to provision the real bridge and delivery evidence |
| DEC-SBA-07/08/11A Counsel/Privacy approvals | OPEN | Counsel/Privacy to review retention, deletion, audit pseudonymisation, backup expiry, notification and user-facing statements |
| DEC-SBA-07/08/11A Security/Ops approvals | OPEN | Security/Ops to approve role chain, MFA operator process, HMAC key custody/rotation, dual control, monitoring and runbook |
| Real local external-runtime matrix | NOT RUN | Product Owner/Platform Ops to execute disposable workflow on a Docker-enabled runner |
| PostgreSQL 17.12 parity | NOT RUN | Run migration and SQL suites on PostgreSQL 17.12 |
| Hosted staging/production | NOT AUTHORISED | Requires separate explicit Product Owner approval after gates close |

## 6. Product Owner publication instructions

1. Fetch current GitHub `main`.
2. Confirm baseline is still `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`. If it has moved, reconcile changes before upload; do not blindly overwrite newer files.
3. Extract the consolidated publication ZIP while preserving repository-relative paths.
4. Apply the files to the repository root and commit through the Product Owner-controlled process.
5. Verify the resulting commit and confirm the migration sequence includes MIG-01 through MIG-07.
6. Do not apply hosted migrations or deploy Edge Functions as part of this GitHub publication step.

## 7. Final status

- R7 implementation: **ACCEPTED FOR PUBLICATION**.
- GitHub publication: **PENDING PRODUCT OWNER**.
- Hosted operations: **NOT AUTHORISED / NOT PERFORMED**.
- External provider integrations: **OPEN**.
- Wave 1: **NOT_READY**.


## R8 Consumer Deletion Remediation Acceptance Addendum — 31 December 2026

The R8 consumer deletion remediation return is accepted for GitHub publication. The final correction closes the historical-record gap by backfilling pseudonyms and scrubbing raw UUIDs from pre-existing completed deletion requests and corresponding completed access-block records. Completed requests require a null raw `user_id` and a pseudonymous `user_id_hash`. Pending/reconciliation-required identifiers remain only as operationally required.

This acceptance does not close external runtime gates, Counsel/Privacy retention approval, Security/Ops approval, or Wave 1 readiness. Hosted operations remain unauthorised. The original R7 acceptance record above is retained as historical evidence.
