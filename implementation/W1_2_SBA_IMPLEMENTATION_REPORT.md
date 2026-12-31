# QCoach Studio W1.2-SBA — Current Implementation & Acceptance Status

**Current package:** R7 (`QCoach_W1_2_SBA_Implementation_Return_R7_2026-12-30.zip`)  
**Date:** 30 December 2026  
**Baseline used by R7:** `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`  
**Architect disposition:** **ACCEPTED FOR PUBLICATION**  
**GitHub publication:** **PENDING PRODUCT OWNER**  
**Wave 1 readiness:** **NOT_READY**

## 1. Current disposition

R7 closes the five bounded R6 correction findings. The Architect accepts the R7 implementation package for Product Owner publication. No further developer correction round is required for this scope.

This is not release acceptance and does not authorise hosted Supabase mutation, staging/production deployment, assessment activation, progression/capstone activation, billing or public release.

See `W1_2_SBA_ARCHITECT_ACCEPTANCE_R7.md` for the complete acceptance record.

## 2. R7 implementation summary

- External-runtime matrix now includes an actually expired GoTrue-signed JWT, exact per-function HTTP status contracts across six Edge Functions, active-user classification, JWT claim assertions and redacted evidence.
- PostgreSQL catalog audit explicitly checks relation existence, `pg_class.relrowsecurity = true` and the restrictive account-block policy across the protected surface.
- Access-surface inventory migration paths are corrected and checked by automated repository path validation.
- MIG-06 (`20261230120500`) is restored byte-for-byte to the R5 version. MIG-07 (`20261230120600`) is a new forward-only correction.
- Local QA runner and disposable external-runtime workflow include the R7 traceability and Deno checks.

## 3. Test evidence

### Developer-reported local QA
`bash scripts/run_w1_2_sba_local_qa.sh`: **16 PASS / 0 FAIL** on Node 18.20.4, PostgreSQL 15.20, Chromium and Python 3.11.2. Logs: `logs/`.

### Architect independent verification
- Client and deletion suite: **9/9 passed**.
- Edge Function Node harness: **5/5 passed**.
- External-runtime test syntax: passed.
- Full 16-step independent rerun was not possible in the review environment.

### Still not executed
- Real local Supabase/GoTrue/PostgREST/Edge HTTP integration.
- Native Deno checks/tests and Edge runtime.
- PostgreSQL 17.12 parity.
- Disposable CI workflow execution.

Do not interpret developer-reported local QA as proof of these external runtime gates.

## 4. Open gates

- `R5-02`: real enterprise IdP/bastion operator attestation provider — OPEN.
- `R5-10`: live DSAR notification bridge — OPEN.
- DEC-SBA-07/08/11A Counsel/Privacy and Security/Ops approvals — OPEN.
- Real external-runtime matrix and PostgreSQL 17.12 parity — NOT RUN.
- Hosted staging/production — NOT AUTHORISED; separate Product Owner approval required.

## 5. Approved architecture and authority boundaries remain unchanged

The approved SBA decisions, server-attested trust model, authenticated-at-completion evidence rule, no guest backfill, no offline queue, 15-minute session TTL, UTC calendar-day session bucketing, rate limits, admin-only supersession and DEC-SBA-11A operator-mediated dual-control deletion workflow remain binding.

No raw audio upload/retention, public purge route, ordinary `service_role` purge route, progression gate or capstone activation is authorised.

## 6. Historical evidence

R4/R5/R6 implementation reports and logs remain historical records. They are not current acceptance authorities. Use:
- `R7_IMPLEMENTATION_REPORT.md`
- `R7_ACCEPTANCE_MATRIX_RESULTS.md`
- `R7_REQUIREMENT_TRACEABILITY_MATRIX.md`
- `R7_CHANGED_FILES.md`
- `W1_2_SBA_ARCHITECT_ACCEPTANCE_R7.md`


## R8 Final Implementation Update — 31 December 2026

R8 is accepted for GitHub publication. MIG-09 includes historical completed-record scrubbing and a completed-state constraint, with executable pre-migration fixture assertions. Developer-reported evidence is 21/21 consumer Node tests, 124/124 consumer SQL assertions and 51/51 historical scrub assertions. External runtime and hosted deployment remain outside this acceptance.
