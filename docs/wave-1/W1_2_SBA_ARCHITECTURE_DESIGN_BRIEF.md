# W1.2-SBA — Server-Backed Assessment Attestation Architecture Design Brief

**Status:** Architecture discovery and design only  
**Implementation authority:** Not granted  
**Product Owner decision:** DEC-R11-01  
**Wave status:** NOT_READY

## 1. Objective

Design a minimal server-backed evidence path that preserves qualifying mastery across browser reloads and separate sessions without trusting browser-writable storage. Preserve all approved assessment and retention rules.

## 2. Product Owner constraints

- Learner must already be authenticated when the assessment is completed.
- Guest attempts are never retroactively attached to an account after login.
- Submit directly to the server when online.
- No offline queue, background sync or later guest-to-account transfer.
- If submission fails, the attempt may be lost and must not count toward durable mastery. Show a clear not-saved message; local formative feedback may remain available.
- Server derives account identity from authenticated context and uses server receipt time.
- Authentication is necessary, not sufficient: existing canonical rubric, score, confidence, mode, assistance, two-demonstration, separate-session and seven-day retention requirements remain unchanged.
- No raw audio upload or retention is authorised by this decision.

## 3. Central design question

Determine whether a server-attested receipt of a browser-calculated result is sufficient for durable mastery, or whether a trusted server-side evaluator is required.

A server can authenticate the account, validate a server-issued assessment session, enforce task/rubric and policy versions, prevent replay, record receipt time and persist the submitted result. This establishes durable receipt/integrity but does not prove musical correctness if the score was calculated in the browser.

The design must not label a client-reported result `server_verified` merely because the server stored it. If server-side evaluation is required, assess what evidence representation is sufficient without assuming raw audio upload is permitted.

## 4. Required design work

1. Current-state audit of client assessment execution, finalisation, persistence, mastery consumers and Supabase schema.
2. Threat model: fabricated score, synthetic PCM, replay, session theft, cross-account access, tampering, client-clock manipulation, race conditions and stale rubric.
3. Trust model with exact definitions of client-reported, server-attested receipt and server-verified assessment.
4. Options comparison: authenticated submission of client result versus server-side evaluation; include privacy, security, cost, latency and product impact.
5. Recommended component, sequence and data-flow diagrams.
6. Proposed session and evidence API contracts, idempotency and error responses.
7. Data model proposal: append-only evidence ledger, constraints, indexes, ownership and retention/deletion treatment.
8. Supabase Auth, RLS, grants, privileged RPC/Edge Function boundaries and cross-user isolation.
9. Server-authoritative mastery and seven-day retention aggregation preserving existing rules.
10. Migration, rollback, staging and production deployment plan.
11. Cost/operations estimate and monitoring.
12. Test plan: unit, integration, RLS, cross-user, replay, concurrency, UTC/retention and browser tests.
13. Open decisions requiring Product Owner, Counsel/Privacy, Security or Operations approval.

## 5. Mandatory architecture constraints

- Do not accept caller-supplied `user_id` as identity authority.
- Do not allow direct client writes to authoritative evidence or mastery rows.
- No service-role key or privileged secret in browser code.
- Enforce ownership for every account-scoped operation; `TO authenticated` alone is not sufficient.
- No broad `SECURITY DEFINER` execution grants.
- Preserve canonical rubric/version, mode, assistance and qualification checks.
- Make retries idempotent and reject cross-account/cross-session replay.
- Use server timestamps for evidence receipt and retention eligibility.
- Preserve guest-local isolation and the no-retroactive-transfer rule.
- Do not reuse `drill_scorecards` as an authoritative append-only evidence ledger without source-level impact review.
- Do not change existing competency IDs/mappings, rubric thresholds or mastery rules.

## 6. Scope exclusions

No code implementation, schema migration, RLS/grant change, Edge Function deployment, production Supabase operation, audio upload/retention, data-collection expansion, billing, app-store release or Wave 2/3 instrument-specific work.

## 7. Exit criteria

The design is complete only when the architect provides a source-grounded recommendation, threat model, trust model, diagrams, API/data/RLS design, evaluator feasibility assessment, privacy/security review, migration/rollback plan, cost/operations estimate and adversarial test strategy. The Product Owner must approve the design before a separate implementation handoff is prepared.
