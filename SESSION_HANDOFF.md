# QCoach Studio — Architect Session Handoff

**Date:** 6 December 2026  
**Accepted source level:** M6.3.1.1  
**Source archive:** `QCoach_M6_3_1_1_Return_Package_2026-12-06.zip`  
**Source archive SHA-256:** `c8f23f31efceb14c5bf7281d82b20178a32e7135076eb0d35e55e3a2f6316116`

## Current technical status

- M6.1.1 correction: technically accepted. M6.1 operational closeout still requires registering and verifying the daily retention scheduler in the intended Supabase environment.
- M6.2 Practice & Retention Insights: technically accepted.
- M6.3.1.1 Onboarding event wiring and cross-instrument first-practice history correction: technically accepted. The metric means first qualifying practice activation observed after account-wide cloud-history verification; unsynchronised offline practice on another device cannot be proven absent. Subscription-funnel reporting remains unsupported until approved subscription-intent and paid-activation taxonomy exists.
- Owner UAT is deferred and is not a prerequisite for continuing bounded development.
- No GitHub merge, deployment, live Supabase changes, scheduler registration, or paid service activation is authorised by this package.

## Controlling documents

- `DEVELOPMENT_PLAN.md` — Revision 2.0, authoritative unified plan.
- `ROADMAP.md` — Revision 2.0, concise roadmap.
- `docs/DEVELOPMENT_PLAN_CHANGELOG_2026-12-06.md` — revision history and scope of the plan update.

## Immediate next work

1. M6.4 Experimentation & Cohort Insights is the immediate next development phase, following the Product Owner's direction on 6 December 2026.
2. Begin with a source-grounded M6.1–M6.3 data-readiness audit and experiment/cohort contract specification. Do not add event taxonomy, fields, schema, migrations, collection, paid services, or production operations without separate approval.
3. Follow the revised order in `DEVELOPMENT_PLAN.md` and `ROADMAP.md`; M3 Assessment & Song-Bank Audit follows M6.4.

## Product and governance guardrails

Preserve the six-instrument, guest-first, web/PWA-first architecture and existing accepted M3/M4/M5 behaviour. Do not add new event taxonomy, migrations, production data operations, paid services, billing, or external recurring costs without explicit Product Owner approval. Treat public availability as distinct from public-domain or licence clearance. Quarantine rights-uncertain song assets pending evidence and human review.


## GitHub main-branch publication authority

Follow `GITHUB_PUBLICATION_GOVERNANCE.md`. An explicit Product Owner instruction to commit a specified version/package directly to `main` is itself the required authorisation for that commit and its normal automatic GitHub Pages deployment. Do not ask for a second confirmation of the same instruction. Respect branch protection; do not force-push or bypass repository rules. Separate Supabase changes, scheduler activation, paid services, and other operational actions still require separate authorisation.
