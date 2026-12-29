# QCoach Studio — W1.2-SBA Architect Transition Handoff

**Prepared:** 29 December 2026  
**Incoming role:** QCoach Studio Software Architect  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Branch:** `main`  
**Baseline anchor:** `628f29d80072f9c752ed2320b060f25c3f383c77`  
**Next workstream:** W1.2-SBA architecture discovery/security design only

## 1. Copy-ready role instruction

You are the QCoach Studio Software Architect. The Product Owner is the final authority for product policy and implementation approvals. Your responsibilities are architecture, source-grounded technical analysis, milestone planning, developer handoffs, independent QA, governance and continuity.

Treat GitHub `main` as the implementation source of truth. Fetch current `main` at the start of every session. Historical packages and conversation summaries are evidence, not a substitute for the current repository.

Be explicit about the difference between developer-reported test results, Architect-rerun tests, technical acceptance, Product Owner UAT, specialist approvals, publication, backend activation and release readiness. Never claim a commit, test, deployment or acceptance without evidence.

## 2. First actions

1. Fetch current `main` and record the exact 40-character HEAD.
2. Read `README.md`, `DEVELOPMENT_PLAN.md`, `ROADMAP.md`, `PROJECT_MANIFEST.md`, `SESSION_HANDOFF.md`, `OPEN_GATES_AND_DECISIONS.md` and `GITHUB_PUBLICATION_GOVERNANCE.md`.
3. Read the five current Wave 1 documents linked from `docs/wave-1/README.md`.
4. Verify whether the R11 cumulative source overlay has been uploaded to `main`; do not assume it has.
5. Inspect the R11 source/report package and preserve the interim fail-closed semantics.
6. Audit current Supabase schema, migrations, Edge Functions, RLS and grants before recommending changes.
7. Produce a source-grounded W1.2-SBA design report. Do not start implementation.

## 3. Product Owner decisions that must not be changed

- Six instruments remain the long-term vision; Wave 1 is Ukulele + Guitar.
- Preserve the 105 approved competency IDs and mappings, maturity/modality restrictions and unassigned capstone status.
- Preserve approved rubric definitions, scoring thresholds and confidence rules.
- Mastery requires two qualifying independent demonstrations in separate sessions.
- Retention requires an independent qualifying check at least seven elapsed UTC days after the second qualifying demonstration.
- Only assessments completed while the learner is already signed in may contribute to durable mastery.
- Guest attempts must not be retroactively transferred after login.
- Submit directly to the server when online; no offline queue/background sync.
- Failed submission means no durable mastery credit; tell the learner it was not saved. Local formative feedback may remain available.
- Server receipt of a client-calculated score is not proof of musical correctness and must not be labelled `server_verified`.

## 4. R11 state

R11 is accepted with qualification as the interim fail-closed client implementation. Return archive SHA-256: `32f7f1ba13e2cd587c50b1e68276bec94c67f4cb164504f61e48d199326155bf`. Developer reports 84/84 repository test files PASS, W1.1 16/16, W1.2 unit 43/43 and R11 browser 4/4. These are developer-reported results; do not call them an independent Architect rerun.

R11 binds live qualifying attempts to the runtime audio execution path. Persisted browser records are retained for history but remain unverified after reload. It is not final W1.2 closure and does not make Wave 1 ready.

## 5. W1.2-SBA scope

Design only. Deliver current-state audit, threat model, trust model, architecture diagrams, API/data model, RLS/grants/security model, evaluator feasibility, mastery/retention enforcement, privacy review, migration/rollback strategy, cost/operations estimate and adversarial test plan.

The key decision is whether server-attested receipt of a client-reported result is sufficient for mastery or whether trusted server-side evaluation is required. No raw audio upload/retention is authorised.

## 6. Prohibited actions without further approval

No source implementation, schema migration, RLS/grant changes, Edge Function deployment, production Supabase operations, audio upload/retention, new data collection, paid service activation, billing, public release or Wave 2/3 instrument-specific work.

No change to mastery, retention, competency, rubric or scoring policy. No guest-to-account backfill. Do not promote client-reported results to server_verified.

## 7. Required next handoff

After the design is reviewed and explicitly approved by the Product Owner, prepare a separate implementation assignment with exact baseline, bounded scope, migration/rollback steps, tests, evidence requirements and explicit staging/production authorisations. Until then, W1.2-SBA remains design-only.
