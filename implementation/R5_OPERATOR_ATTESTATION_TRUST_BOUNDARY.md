# QCoach Studio W1.2-SBA — R5 Operator Attestation Trust Boundary (`R5-01` – `R5-04`)

- **Document Role:** Developer R5 Security Trust-Boundary Record (pending independent Architect review)
- **Baseline:** `https://github.com/Tortoi-ship-it/qcoach-studio`, branch `main`, commit `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f` (`2026-12-29T10:30:54Z`)
- **Live Enterprise IdP/Bastion Integration Status (`R5-02`):** **OPEN / NOT RUN** (pending Product Owner / Platform Ops provisioning and authorization).

## 1. Correction of R4 Trust-Boundary Defect

In R4, `scripts/idp_bastion_mfa_issuer.mjs` resided in `scripts/` and accepted `signingSecret` plus caller-supplied `operatorId`, `aal`, and `amr` to mint HMAC assertions. That module did not authenticate an operator or verify an IdP MFA session and was not a real IdP/bastion trust anchor.

In R5:
1. `scripts/idp_bastion_mfa_issuer.mjs` has been **removed** from `scripts/`.
2. Synthetic local HMAC minting for SQL verifier unit tests is isolated in `tests/fixtures/fake_operator_attestation_issuer.mjs`, explicitly labelled `SYNTHETIC TEST-ONLY FIXTURE — NOT A REAL IdP/BASTION`, and fails closed if `NODE_ENV`/`QCOACH_ENV` is `production` or `staging`, or if `QCOACH_ALLOW_FAKE_OPERATOR_ISSUER !== '1'`.
3. A static production dependency scan (`implementation/logs/09_stale_and_secret_scan_with_negative_fixture.log`) proves zero files under `scripts/`, `src/`, `supabase/functions/`, or `index.html` import or reference `tests/fixtures`, `fake_operator_attestation_issuer`, or `idp_bastion_mfa_issuer`.

## 2. Production `OperatorAttestationProvider` Contract (`scripts/operator_attestation_provider_client.mjs`)

- **Trust Anchor:** An external enterprise IdP / privileged bastion service reachable over HTTPS (`endpointUrl`). An HMAC secret inside a local Node script is explicitly **not** an acceptable production trust anchor.
- **Operator Authentication & Claim Provenance:** The production client (`createHttpOperatorAttestationProviderClient`) sends **only** `{ action, request_id, dsar_ticket_ref }` along with `Authorization: Bearer <operatorIdpSessionToken>`. It explicitly throws `CALLER_CLAIMS_FORBIDDEN` if a caller attempts to pass `operatorId`, `operatorSubject`, `aal`, or `amr`, and throws `SIGNING_SECRET_FORBIDDEN` if any signing secret/private key is passed.
- **Key Custody:** Signing material lives exclusively inside the external enterprise IdP/bastion HSM/KMS; verification material in PostgreSQL is referenced via Supabase Vault (`sba_internal.sba_operator_attestation_keys.vault_secret_name`).
- **Runner Isolation (`scripts/operator_sba_deletion_runner.mjs`):** Holds zero signing keys, zero HMAC code, and zero test-fixture imports; throws `RUNNER_SECRET_FORBIDDEN` on any secret parameter; executes strictly via `sba_privacy_runner -> SET LOCAL ROLE sba_privacy_ops -> sba_internal.*`.

## 3. Database Verifier Claims & Replay Protection (`R5-04`)

`sba_internal.verify_operator_mfa_attestation_v2` (MIG-05) binds and verifies all 13 canonical payload fields (`version`, `issuer`, `audience`, `environment`, `key_id`, `jti`, `request_id`, `dsar_ticket_ref`, `operator_id`, `aal`, `amr`, `issued_at`, `expires_at` normalized via `sba_internal.canonical_utc_second`), rejects shared/service operator names, rejects expired/future/tampered/wrong-audience/wrong-environment/revoked-key assertions, and enforces durable one-time replay protection via `sba_internal.sba_operator_attestation_jtis` (`PRIMARY KEY (jti)`).
