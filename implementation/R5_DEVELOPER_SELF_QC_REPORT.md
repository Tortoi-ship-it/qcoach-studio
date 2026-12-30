# QCoach Studio W1.2-SBA — Mandatory Developer Self-QC Report (R5)

## Sign-off
- **Developer/team:** QCoach W1.2-SBA Implementation Developer Agent
- **Date/time UTC:** `2026-12-30T05:37:00Z`
- **Source commit:** `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f` (`https://github.com/Tortoi-ship-it/qcoach-studio`, branch `main`, `2026-12-29T10:30:54Z`)
- **Return version:** `R5 (2026-12-30)` — `QCoach_W1_2_SBA_Implementation_Return_R5_2026-12-30.zip`
- **No GitHub writes:** **YES**
- **No hosted Supabase mutations/deployments:** **YES**
- **No secrets/tokens/raw audio/real personal data included:** **YES**

## Requirement status (`R5-01` – `R5-23`)

Full per-requirement source files, tests, commands, runtimes, exit codes, logs, and limitations are recorded in `implementation/R5_REQUIREMENT_TRACEABILITY_MATRIX.md` (executed via `bash scripts/run_w1_2_sba_local_qa.sh` at `2026-12-30T05:36Z`, exit code `0` for all 14 local suites):

- **PASS (`11` locally verifiable criteria):** `R5-01`, `R5-03`, `R5-05`, `R5-06`, `R5-09`, `R5-18`, `R5-19`, `R5-20`, `R5-21`, `R5-22`, `R5-23`.
- **PARTIAL (`6` criteria — local PG15/Chromium/Node/synthetic-fixture passed; external runtime or live provider NOT RUN):** `R5-04`, `R5-08`, `R5-11`, `R5-12`, `R5-16`, `R5-17`.
- **NOT RUN (`6` criteria — unavailable external runtime or unprovisioned external provider):** `R5-02` (Critical — live enterprise IdP/bastion), `R5-07` (Critical — real GoTrue refreshed JWT), `R5-10` (Critical — live DSAR email bridge), `R5-13` (Critical — local Supabase Auth/PostgREST), `R5-14` (Critical — native Deno Edge runtime), `R5-15` (High — PostgreSQL 17.12 parity).
- **FAIL (`0`):** None in executed local suites.

## Operator trust boundary
- **What actual IdP/bastion service is connected?** **None.** Live enterprise IdP/bastion integration is **OPEN / NOT RUN (`R5-02`)** pending Product Owner / Ops provisioning.
- **How is the operator authenticated?** In production, the operator authenticates directly with the external enterprise IdP/bastion and passes only an opaque `operatorIdpSessionToken` to `createHttpOperatorAttestationProviderClient`.
- **Where are AAL/AMR claims sourced?** Exclusively from the remote enterprise IdP/bastion MFA session.
- **Can caller choose operator ID/AAL/AMR?** **No.** `scripts/operator_attestation_provider_client.mjs` explicitly throws `CALLER_CLAIMS_FORBIDDEN` if `operatorId`, `operatorSubject`, `aal`, or `amr` is supplied.
- **Where is signing material stored?** In production: external IdP/bastion HSM/KMS + Supabase Vault (`vault_secret_name`) for DB verification.
- **Can runner access signing material?** **No.** `scripts/operator_sba_deletion_runner.mjs` has zero signing code, throws `RUNNER_SECRET_FORBIDDEN`, and runs as `sba_privacy_runner` without access to verification secrets.
- **What is synthetic/test-only?** `tests/fixtures/fake_operator_attestation_issuer.mjs` is strictly synthetic local test infrastructure (fails closed in `production`/`staging` or without `QCOACH_ALLOW_FAKE_OPERATOR_ISSUER=1`). Static scan (`09`) proves zero production imports.
- **Status of `R5-02`:** **OPEN / NOT RUN**.

## User reauthentication
- **Which JWT claim proves recent authentication?** Verified numeric JWT `auth_time` claim from `request.jwt.claims` (`MIG-06`: `public.sba_issue_reauth_proof`).
- **Is `auth.users.last_sign_in_at` used as a fallback?** **No.** Completely removed in MIG-06 and verified absent by static scan (`09`) and runtime negative test (`06b`). JWT `iat` is also never used as fallback.
- **Is caller-supplied `session_id` used as a fallback?** **No.** Both `sba_issue_reauth_proof` and `sba_create_deletion_request` strictly require non-empty JWT `session_id` from `request.jwt.claims` and reject missing or mismatched session IDs (`06b`).
- **How is provider reauth completed and a refreshed JWT obtained?** `index.html` invokes `sb.auth.refreshSession()` during reauth and delegates authority solely to server-side `sba_issue_reauth_proof`; live GoTrue refreshed-JWT proof (`R5-07`) remains **NOT RUN** in this VM (`supabase`/`docker` absent).
- **Evidence for missing/stale/fresh/mismatch/replay tests:** `implementation/logs/06b_pg15_r5_reauth_and_notification_tests.log` (PG 15.20, exit code `0`).

## Notification
- **What actual DSAR/privacy-ticket delivery adapter is connected?** **None.** Production HTTPS contract `scripts/dsar_notification_bridge_adapter.mjs` is implemented, while live external DSAR bridge integration (`R5-10`) remains **OPEN / NOT RUN**.
- **Does the outbox alone remain?** In this VM, yes — live provider delivery is **NOT RUN (`R5-10`)**; local deterministic delivery tests use explicitly labelled `tests/fixtures/fake_dsar_notification_bridge.mjs` (`07b`). Outbox rows are never reported as delivered (`DSAR_BRIDGE_CONTRACT.outboxEqualsDelivered === false`).
- **How does user receive completion after sign-out?** Via external DSAR email bridge (once provisioned) AND via signed-out opaque 64-hex receipt status check (`public.sba_check_deletion_receipt_status` + `renderSignedOutDeletionReceiptStatus`).
- **Evidence for completion gate, retry and duplicate suppression:** `implementation/logs/07b_pg15_notification_bridge_synthetic_fixture.log` (PG 15.20 + synthetic fake bridge, exit code `0`).
- **Confirm no PII in SBA ledger/logs:** Confirmed. Both `assertZeroPiiObject` in JS and regex guard in MIG-06 `record_notification_delivery_attempt` reject email-like PII; `09_stale_and_secret_scan_with_negative_fixture.log` confirms 0 PII/secrets.

## Runtime environment & Test provenance
Complete runtime environment table and per-test real-vs-mocked provenance matrix are provided in `implementation/R5_EXTERNAL_RUNTIME_TEST_REPORT.md` (Node `v18.20.4`, Chromium, PostgreSQL `15.20` executed; PostgreSQL `17.12`, Supabase CLI + Docker, GoTrue/PostgREST, Native Deno, and local Edge HTTP **NOT RUN**).

## Final declaration
- **NOT READY — one or more Critical criteria failed or remain untested.**

### Unresolved issues, external dependencies & residual risks
1. **Critical (`R5-02`):** Live enterprise IdP/bastion operator MFA attestation provider not provisioned — **OPEN / NOT RUN**.
2. **Critical (`R5-07`, `R5-13`, `R5-16` live):** Local Supabase Auth (GoTrue) + PostgREST HTTP with real signed JWTs and refresh revocation — **NOT RUN** (`supabase` CLI and `docker` not installed in VM).
3. **Critical (`R5-10`):** Live external DSAR email bridge delivery — **OPEN / NOT RUN** (only zero-PII outbox + adapter contract + synthetic fake bridge tested locally).
4. **Critical (`R5-14`, `R5-17` Deno):** Native Deno Edge runtime execution with real GoTrue JWTs — **NOT RUN** (`deno` not installed in VM).
5. **High (`R5-15`):** PostgreSQL `17.12` parity — **NOT RUN** (VM has PG `15.20` only).
6. **High (`R5-12` live PostgREST):** Signed-out receipt UI tested in real Chromium with controlled fake Supabase client; real PostgREST execution remains **NOT RUN**.
7. **Launch Gate:** `Wave 1 = NOT_READY`. Independent Architect review is pending.
