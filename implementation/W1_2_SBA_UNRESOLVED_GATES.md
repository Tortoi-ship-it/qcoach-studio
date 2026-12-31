# QCoach Studio W1.2-SBA — Current Open Gates Register

**Current package:** R7  
**Date:** 30 December 2026  
**Architect disposition:** R7 accepted for publication  
**GitHub publication:** Pending Product Owner  
**Wave 1 readiness:** **NOT_READY**

## 1. Closed engineering findings

The five R6 engineering correction findings are closed in R7:
- expired GoTrue-signed JWT case and exact Edge Function status matrix;
- explicit PostgreSQL RLS-enabled catalog audit;
- corrected inventory migration paths and automated path validation;
- append-only migration governance with MIG-07;
- local QA/CI runner updates.

No further developer correction round is required for these findings.

## 2. Runtime evidence gates

| Gate | Status | Required action |
|---|---|---|
| Real local GoTrue/PostgREST/Edge Function HTTP matrix | NOT RUN | Run `bash scripts/run_w1_2_sba_external_runtime_ci.sh` on a disposable Docker-enabled runner; preserve complete logs and redacted evidence |
| Native Deno check/test and Edge runtime | NOT RUN | Run pinned Deno checks and tests in the same disposable runner |
| PostgreSQL 17.12 parity | NOT RUN | Run schema bootstrap and all SBA SQL suites against PostgreSQL 17.12 |
| Disposable GitHub Actions workflow | NOT RUN | Product Owner/authorised operator must dispatch `.github/workflows/w1_2_sba_external_runtime_matrix.yml`; workflow existence is not execution evidence |

## 3. External provider gates

| Gate | Status | Owner | Required action |
|---|---|---|---|
| R5-02 — enterprise IdP/bastion operator MFA attestation | OPEN | Platform Ops | Supply actual provider integration contract, trusted issuer, key custody and test environment; do not substitute a local fake issuer |
| R5-10 — live DSAR notification bridge | OPEN | Support / Platform Ops | Provision real bridge, delivery acknowledgement and retry/reconciliation evidence; outbox alone is not delivery |

## 4. Specialist approval gates

| Decision | Approval | Status | Required review |
|---|---|---|---|
| DEC-SBA-07 | Counsel/Privacy | OPEN | Active-account retention, hard deletion, HMAC audit pseudonymisation and retention, backup/PITR expiry, legal basis/notices and user-facing deletion statements |
| DEC-SBA-07 | Security/Ops | OPEN | HMAC key custody, Vault/KMS retrieval, versioning, rotation/revocation, role chain, audit verification and operational controls |
| DEC-SBA-08 | Counsel/Privacy | OPEN | 24-hour cleanup grace and treatment of expired unconsumed sessions |
| DEC-SBA-08 | Security/Ops | OPEN | Cleanup scheduling, monitoring, alerts, retry and failure handling |
| DEC-SBA-11A | Counsel/Privacy | OPEN | DSAR/ticket linkage, dual approval, retention, completion criteria and truthful user notification |
| DEC-SBA-11A | Security/Ops | OPEN | MFA operator access, separation of duties, `sba_privacy_runner -> SET LOCAL ROLE sba_privacy_ops` chain, controlled purge, retry/ambiguous commit reconciliation and audit |

## 5. Hosted operations and publication

- R7 GitHub publication is pending Product Owner action. Developer has read-only repository access and did not commit/push.
- Fetch current `main` and verify baseline `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f` before applying the changed-files package. If main has moved, reconcile first.
- No hosted Supabase migration, Edge Function deployment, staging/production operation or secret provisioning is authorised.
- Hosted staging requires specialist approvals, successful external-runtime evidence and a separate explicit Product Owner authorisation.
- Production requires a further explicit release decision.

## 6. Readiness

R7 implementation is architect-accepted for publication. This does not close runtime, provider, specialist approval or release gates. **Wave 1 remains NOT_READY.**


## R8 Gate Reconciliation — 31 December 2026

R8 implementation remediation is accepted for GitHub publication. R5-02 enterprise IdP/bastion and R5-10 external DSAR bridge are retired/not applicable to the normal consumer self-service deletion path; preserve them as historical decisions, not active consumer blockers. Remaining gates: Counsel/Privacy retention and pseudonymisation approval; Security/Ops approval; external runtime matrix, native Deno and PostgreSQL 17.12 parity NOT RUN. Wave 1 remains NOT_READY and hosted operations remain NOT AUTHORISED.
