# Product Owner Decision — DEC-R11-01: Server-Backed Assessment Attestation

**Decision date:** 29 December 2026  
**Decision owner:** Product Owner  
**Decision:** Option B — Server-backed attestation  
**Status:** Approved as target architecture  
**Implementation authority:** Not granted  
**Related workstream:** W1.2-SBA

## 1. Decision

Option B is approved as the target architecture for durable assessment evidence, mastery and retention across reloads and separate sessions.

This decision preserves the approved assessment policy:
- Two qualifying independent demonstrations.
- Separate sessions.
- Existing canonical task/rubric, confidence, mode, assistance and eligibility rules.
- Retention check at least seven elapsed UTC days after the second qualifying demonstration.
- Existing competency framework, scoring thresholds and mastery policy.
- No new distinct-task requirement unless already present in the controlling assessment contract.

## 2. Authentication and submission rules — Product Owner clarification

1. A learner must already be signed in when an assessment is completed for that assessment to contribute to durable mastery.
2. Guest attempts must not be retroactively attached to an account after login.
3. Submit the completed attempt directly to the authenticated server when connectivity is available.
4. No offline queue, background synchronisation or later guest-to-account transfer is required.
5. If submission cannot be completed, the attempt may be lost and must not count as durable mastery evidence.
6. The learner must receive a clear message that the attempt was not saved and will not count toward mastery. Local formative feedback may still be shown.
7. The server derives the account identity from the verified authentication context, not a caller-supplied `user_id`.
8. Server receipt time, not the client clock, is authoritative for durable recordkeeping.

Authentication is a necessary eligibility condition, not a substitute for assessment qualification. Existing scoring, rubric, confidence, mode, assistance, separate-session and retention rules remain binding.

## 3. Trust terminology

- **Client-reported:** the browser calculated the assessment result.
- **Server-attested receipt/integrity:** the server authenticated the account and session, validated applicable policy and replay/idempotency conditions, and recorded receipt. This does not prove musical correctness.
- **Server-verified assessment:** a trusted server evaluator independently evaluated authoritative evidence against the canonical task/rubric.

Do not assign `server_verified` merely because a client result was submitted to an Edge Function or stored in Supabase.

## 4. Interim R11 behaviour

Until W1.2-SBA is designed, approved and implemented:
- Retain R11 fail-closed behaviour.
- Persisted client-side records remain historical/unverified after reload.
- Do not self-authenticate, backfill or promote legacy client records.
- Keep `verification_status: 'client_reported'` where the result is browser-calculated.
- Do not revert to R10's deterministic digest/hydration trust path.

## 5. Next work and restrictions

W1.2-SBA is architecture discovery and security design only. It must inspect the current assessment path, Supabase schema, RLS, grants, Edge Functions and all mastery consumers.

No schema migration, Edge Function implementation, production Supabase change, audio upload/retention, new data collection, billing, deployment or source publication is authorised by this decision. Counsel/Privacy, Security, Operations and Product Owner approvals are required before implementation.

## 6. Repository reference

- Repository: `Tortoi-ship-it/qcoach-studio`
- Branch: `main`
- Baseline checked before this documentation reconciliation: `628f29d80072f9c752ed2320b060f25c3f383c77`
- R11 return SHA-256: `32f7f1ba13e2cd587c50b1e68276bec94c67f4cb164504f61e48d199326155bf`
