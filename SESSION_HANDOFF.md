# QCoach Studio — Architect Session Handoff

**Handoff revision:** 3.0  
**Date:** 8 December 2026  
**Immediate workstream:** M6.5 — Abandonment & Journey Diagnostics  
**Controlling development plan:** `DEVELOPMENT_PLAN.md` Revision 3.0  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Branch:** `main`  
**Verified HEAD at handoff preparation:** `e65565f44efd0e314d873eeb1ca83bfc3993eea5`

## 1. Purpose of this handoff

This handoff transfers QCoach architecture and delivery continuity to the incoming M6.5 architect. The Product Owner has already supplied the `QCoach_M6_5_Architect_Transition_Handoff_2026-12-08.zip`. This document supplements that ZIP with the current GitHub reference and the Revision 3.0 development-plan publication state.

The incoming architect must work from the exact current GitHub source tree, not from an older ZIP snapshot or assumptions inferred from prior conversations.

## 2. Required reading order

1. `DEVELOPMENT_PLAN.md` Revision 3.0 — read completely; controls future development scope and sequence once designated by the Product Owner.
2. `ROADMAP.md` Revision 3.0 — concise milestone sequence/status.
3. `PROJECT_MANIFEST.md` Revision 3.0 — current repository and implementation baseline.
4. This `SESSION_HANDOFF.md` — immediate continuity and next actions.
5. `GITHUB_PUBLICATION_GOVERNANCE.md` — main-branch publication authority and safeguards.
6. M6.5 Architect Transition Handoff ZIP — seven governing documents, source map and M6.5-specific context.
7. M6.4 R4 implementation, acceptance, privacy/retention and rollback reports listed in the manifest.

## 3. Verified GitHub baseline

- Repository: `https://github.com/Tortoi-ship-it/qcoach-studio`
- Branch: `main`
- Latest commit found: `e65565f44efd0e314d873eeb1ca83bfc3993eea5`
- Commit message: `Add files via upload`
- Commit time: 8 December 2026 03:17:02 UTC
- Published `DEVELOPMENT_PLAN.md` Revision 3.0 blob SHA: `42f29d262bca2420a8b99f46f8bf2acca49c59a9`

Before development, fetch `main` again and record the new HEAD. If it has advanced, reconcile the changes and update this handoff/manifest; do not overwrite intervening work.

## 4. Immediate M6.5 instruction

**First deliverable: M6.5-A — Data Readiness & Journey Architecture. Do not begin implementation before this deliverable is reviewed and approved.**

The architect must:

- Inventory current event producers, consumers, schemas, data stores, identity/profile scope and existing analytics contracts.
- Trace what journey evidence is actually available and identify missing, delayed, duplicated, unsynchronised or ambiguous evidence.
- Define journey lifecycle states, including started, paused, resumed, completed and potentially abandoned.
- Explicitly distinguish ordinary inactivity from abandonment. Inactivity alone is not proof that a learner abandoned a journey.
- Propose evidence thresholds, observation windows, confidence classes, exclusions and edge-case handling.
- Review consent, purpose limitation, data minimisation, retention, deletion/DSAR and account/profile boundaries.
- Assess event volume, query costs, storage and reporting implications.
- Map existing events to proposed diagnostics and identify any proposed new event/field/schema requirements separately.
- Provide architecture/data-flow diagrams, metric definitions, data-quality risks, privacy/security review needs, implementation options and test/acceptance strategy.
- Identify which decisions are technical recommendations versus Product Owner or Counsel/Privacy decisions.

No new event taxonomy, schema, migration, data collection, consent change, production query, paid service or external recurring cost is authorised merely by this handoff. Seek the relevant explicit approval first.

## 5. M6.4 status inherited by M6.5

M6.4 R4 is technically accepted with qualifications. Do not reopen closed R4 findings without new evidence, but preserve the following unresolved gates:

- Owner UAT remains deferred.
- Counsel/Privacy must decide retention TTL and DSAR treatment for account-linked `analytics_governance_audit_log.actor_user_id` records.
- Privacy/Ops must define retention and authorised reset governance for `analytics_disclosure_ledger`.
- Security/Ops must approve production IAM privilege separation and least-privilege reporting roles.
- Trusted server-side reporting consumer/deployment review remains open.
- Live Supabase migrations/RPC grants, `pg_cron` registration and production activation have not been performed/authorised.

M6.5 may proceed with bounded design and implementation work that does not depend on these production operations, subject to its own approved scope and privacy review.

## 6. Product and architecture decisions to preserve

- Six instruments are equal first-class priorities: Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium.
- Position QCoach as a general music-learning platform with a strong worship-music specialisation, not worship-only.
- Web/PWA first, guest-first, mobile-first; Android native before iOS in the final distribution stage.
- Learn is the primary workspace; Songs, Stage and Tuner remain distinct. Tuner supports Ukulele, Guitar and Bass only.
- Preserve deterministic mastery and assessment semantics. Generated coaching cannot override assessment truth.
- Keep guest data local; signed-in data account-scoped and profile-isolated.
- Technical acceptance, Owner UAT, external approvals, GitHub publication, backend activation and production release are distinct states.

## 7. Delivery and governance workflow

For each developer milestone, prepare a self-contained handoff containing: exact baseline ZIP/commit and checksums; context and approved decisions; scope and exclusions; architecture; detailed requirements; acceptance criteria; test commands and expected outcomes; security/privacy constraints; rollback strategy; deliverables and report format.

The developer has no GitHub access. The Product Owner normally transports the returned ZIP and performs upload/commit. ChatGPT may commit directly only when the Product Owner explicitly instructs it to commit a specified version/package to `main`; follow `GITHUB_PUBLICATION_GOVERNANCE.md`. Never claim a commit, deployment or test succeeded without tool evidence.

No live Supabase operation, production data change, paid service, recurring cost, billing activation or app-store submission without separate explicit Product Owner authorisation and required reviews.

## 8. First response expected from incoming architect

Before coding, return:

1. Confirmation of exact current `main` HEAD and local source checksum/working-tree status.
2. A reconciliation table for `DEVELOPMENT_PLAN.md`, `ROADMAP.md`, `PROJECT_MANIFEST.md`, `SESSION_HANDOFF.md`, README and milestone reports.
3. A source-grounded M6.5-A work plan with unresolved questions and decisions needed from Product Owner.
4. Confirmation that no implementation, migration, event collection or production operation has been started prematurely.

Then complete M6.5-A for Product Owner review.
