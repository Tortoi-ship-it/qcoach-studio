# Product Owner Decision Register — W1.2-SBA

**Decision authority:** Joy Tuscano, Product Owner  
**Decision date:** 29 December 2026  
**Record status:** DEC-SBA-01..10 recorded from explicit Product Owner submission.  
**Implementation work order:** Issued for local implementation and verification only.  
**Hosted staging/production:** Not authorised by this kit.

| ID | Product Owner selection | Recorded decision | Status / remaining dependency |
|---|---|---|---|
| DEC-SBA-01 | Option A | Approve Phase 1 `server_attested` only; score origin `client_calculated`; structurally prohibit `server_verified` in Phase 1. Independent server evaluator deferred to future phase. | **APPROVED — PO** |
| DEC-SBA-02 | Option B | Separate practice-session bucket only when server UTC calendar date changes. Same-day idle gap, including 30+ minutes, does not create a new bucket. | **APPROVED — PO**; supersedes R7's 30-minute OR day proposal. |
| DEC-SBA-03 | Option A | Session TTL = 15 minutes from server-issued time. | **APPROVED — PO** |
| DEC-SBA-04 | Option A | Retain `min_duration_ms`, default 3,000 ms, as a weak abuse signal only; never proof of human performance. | **APPROVED — PO** |
| DEC-SBA-05 | Option A | Admin-only supersession; database-authoritative admin check; one-time per target; atomic, cycle-free, audited, projection recomputed atomically. | **APPROVED — PO** |
| DEC-SBA-06 | Option A | Per-user, per-UTC-minute thresholds: 10 session starts; 20 attempt submissions; 10 admin supersede calls. | **APPROVED — PO** |
| DEC-SBA-07 | Option A | Retain evidence ledger/supersessions/projections while account active; hard-delete on account deletion; backups age out under actual Supabase PITR policy; use keyed HMAC-SHA256 for purge-audit target pseudonymisation. | **APPROVED — PO DIRECTION**; Counsel/Privacy AND Security/Ops sign-off required before hosted activation. HMAC key custody/rotation must be validated by Security/Ops. |
| DEC-SBA-08 | Option A | Expired unconsumed sessions become cleanup-eligible 24 hours after expiry. Consumed sessions remain while evidence depends on them. | **APPROVED — PO DIRECTION**; Counsel/Privacy AND Security/Ops sign-off required before hosted activation. |
| DEC-SBA-09 | Option A | Authorise read-only live Supabase feasibility audit. | **APPROVED — READ-ONLY AUDIT AUTHORISED**; initial audit executed, findings in `05_SUPABASE_READ_ONLY_AUDIT.md`; full PostgREST config/custom-role feasibility still unresolved. |
| DEC-SBA-10 | Option A | Fix `src/core/account-deletion.js` auth-module reference from `QCoach.supabaseAuth` to `QCoach.auth`; integrate SBA purge before SBA production enablement. | **APPROVED — PO**; orchestrated via approved `DEC-SBA-11 Option A`. |
| DEC-SBA-11 | **Option A** | Operator-mediated asynchronous account deletion (durable 10-state request machine, immediate access block, DSAR ticket binding, DB-enforced 2-person approval, MFA operator role chain `sba_privacy_runner -> sba_privacy_ops`, verified HMAC purge audit BEFORE identity deletion, reconciliation support). Option B (automated privileged worker) NOT selected. | **APPROVED — PO (29 December 2026)**; locally implemented & tested in R2. |

## Additional Product Owner decision required

`DEC-SBA-11 Option A` (operator-mediated asynchronous account deletion) was **APPROVED by Product Owner on 29 December 2026**. Option B (automated privileged worker) was NOT selected and MUST NOT be implemented. No public purge wrapper or Edge `service_role` purge path is permitted. Implemented locally in `supabase/migrations/20261230120300_w1_2_sba_dec_sba_11a_deletion_workflow.sql` and `src/core/account-deletion.js`.

## Frozen policy carried forward

- Wave 1 instruments: Ukulele and Guitar only.
- Signed-in at assessment completion; online-only direct submission; no offline queue.
- Guest evidence remains local and is never retroactively attached to an account after login.
- No raw audio upload or retention.
- No progression gate/capstone activation.
- `DEC-R11-01`: two qualifying independent demonstrations in separate server practice sessions; no three-day minimum elapsed gap; exactly seven elapsed UTC days after Demo 2 for retention checkpoint.
- Trust is `server_attested`; score origin `client_calculated`; never call Phase 1 `server_verified`.
- Option B PostgREST wrapper architecture remains frozen.

## Important interpretation of DEC-SBA-02 Option B

“Distinct UTC calendar day only” means two demonstrations can be in separate buckets if they occur on opposite sides of UTC midnight, even if the elapsed time is short. It does **not** mean a 24-hour minimum. The Product Owner selected the calendar-day boundary; do not silently add an elapsed-hours rule.
## W1.2-SBA R6 Closure Status (Developer Claim — Pending Independent Architect Review)

- **Package:** `QCoach_W1_2_SBA_Implementation_Return_R6_2026-12-30.zip` (read-only baseline `Tortoi-ship-it/qcoach-studio` `main` `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`).
- **Authority Distinction:** All R6 closure artifacts and local QA results are **developer implementation claims**; independent Architect review and acceptance remain **PENDING**.
- **R6 Closure Deliverables Implemented:**
  - Machine-readable access-surface fixture (`tests/fixtures/access_surface_inventory.json`) and live PostgreSQL catalog audit (`supabase/tests/w1_2_sba_r6_catalog_inventory_audit.sql`), which caught and closed a real MIG-05 gap by adding `RESTRICTIVE` policy `p_sba_restrictive_block_access` to `assessment_task_catalog` and `assessment_evidence_supersessions` in MIG-06 (`R6-10` PASS on PG 15.20).
  - Expanded `tests/external_runtime/w1_2_sba_local_supabase_auth_integration.test.mjs` to exercise all 29 protected tables, all 9 wrapped RPCs, all 6 Edge Functions, and real GoTrue TOTP MFA (`aal1 -> aal2` via RFC 6238 TOTP) + full 8-case admin approval Edge HTTP matrix (`R6-01`–`R6-06`).
  - Pinned disposable CI workflow (`.github/workflows/w1_2_sba_external_runtime_matrix.yml`: Supabase CLI `2.22.6`, Deno `v2.1.4`, Node `18.20.4`, zero hosted refs/secrets verified by static scan `R6-12`, `if: always()` artifact upload & `supabase stop --no-backup`) plus clean-start local runner `scripts/run_w1_2_sba_external_runtime_ci.sh`.
- **Local QA (`15 PASS / 0 FAIL / 10 EXTERNAL GATES NOT RUN`):** Executed on Node `v18.20.4`, PostgreSQL `15.20`, and headless Chromium (controlled fake Supabase client).
- **Open External Runtime & Provider Gates (`NOT RUN` in VM):** `R6-01`–`R6-08` (real GoTrue/PostgREST/MFA/Deno Edge HTTP — `docker`, `supabase` CLI, and `deno` absent), `R6-09` (PostgreSQL `17.12` parity — `postgresql-17` absent), `R6-11` execution (read-only GitHub + no local Docker), plus external provider dependencies `R5-02` (enterprise IdP/bastion) and `R5-10` (live DSAR email bridge).
- **Developer Self-QC Declaration:** `NOT READY — one or more Critical criteria failed or remain untested` (see `implementation/R6_DEVELOPER_SELF_QC_REPORT.md` and `implementation/R6_REQUIREMENT_TRACEABILITY_MATRIX.md`).
- **Launch Gate:** `Wave 1 = NOT_READY`. Zero GitHub writes and zero hosted Supabase mutations performed.
