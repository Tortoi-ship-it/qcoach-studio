# QCoach Studio — Music Learning & Coaching Platform

> **Current project status (8 December 2026):** M6.4 Experimentation & Cohort Insights R4 is technically accepted with qualifications. M6.5 Abandonment & Journey Diagnostics is the next analytics workstream. Owner UAT and the external operational/privacy/security gates recorded in the M6.4 implementation report remain open. Technical acceptance does not authorise live Supabase operations, production deployment or release.

**Live App:** https://tortoi-ship-it.github.io/qcoach-studio/  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Latest verified GitHub `main` HEAD at this documentation handoff:** `e65565f44efd0e314d873eeb1ca83bfc3993eea5` (8 December 2026). Recheck before every subsequent change.

## Purpose and positioning

QCoach Studio is a music-specific learning and coaching platform designed to help learners develop practical musical ability through guided learning paths, exercises, songs, instrument-aware feedback and a virtual music coach. It serves general music-learning goals, with a strong specialisation in worship music. It is not a worship-only product.

## Product foundation

The six equally first-class instruments are **Ukulele, Guitar, Piano, Bass, Harmonica and Harmonium**. No instrument is a placeholder.

The learner experience is mobile-first, calm and musician-centric:
- Learn is the primary learning workspace.
- Songs, Stage and Tuner remain distinct destinations.
- Stage owns performance controls; Tuner is available only for supported string instruments (Ukulele, Guitar and Bass).
- Guest-first access; guest data remains local and is not silently merged into an account.
- Signed-in learner data is account-scoped and profile-isolated.
- One primary Coach persona provides instrument-specific expertise; voice and text are user-controlled.
- Generated coaching cannot override deterministic assessment or mastery rules.

## Architecture direction

QCoach is web/PWA-first, with shared product logic, identity, learning state, content model, subscription domain and entitlement resolution. Android native packaging is planned before iOS, with both native store releases at the final programme stage. Avoid duplicate platform implementations.

## Current milestone position

| Workstream | Status |
|---|---|
| M0–M5.9 | Accepted historical implementation baseline; see individual milestone records for UAT qualifications |
| M6.1 | Technically accepted; live daily retention scheduler registration/verification remains outstanding |
| M6.2 | Technically accepted |
| M6.3 / M6.3.1.1 | Technically accepted with documented cross-device offline-history limitation |
| M6.4 R4 | Technically accepted with qualifications; see `docs/m6.4/IMPLEMENTATION_REPORT.md` |
| M6.5 | Next: Abandonment & Journey Diagnostics; begin with M6.5-A Data Readiness & Journey Architecture |
| M6.6 | Analytics Consolidation & M6 Readiness |
| M3 audit | Assessment and Song-Bank Audit; reconcile actual status and dependencies under the development plan |
| M6.7 | Legal, Terms, Disclaimers & Content Governance |
| M6.8 | Existing Song Catalogue Copyright & Rights Clearance |
| M6.9 | Song Discovery, Rights Verification & Admin Assist |
| T0 | Reusable PWA/Android Testing Infrastructure and Beta Operations |
| M7.0 | Commercialisation, commerce and controlled launch |
| M7.1 | Growth, retention and commercial optimisation |
| M8.0 | Android native packaging and Google Play release |
| M8.1 | iOS native packaging and App Store release |

The authoritative scope, dependencies, acceptance criteria and remaining programme sequence are in [`DEVELOPMENT_PLAN.md`](DEVELOPMENT_PLAN.md) Revision 3.0. The concise milestone view is in [`ROADMAP.md`](ROADMAP.md); the verified repository state is in [`PROJECT_MANIFEST.md`](PROJECT_MANIFEST.md).

## M6.4 — Experimentation & Cohort Insights

M6.4 R4 closes the trusted disclosure-boundary remediation. The authoritative cohort-reporting path uses a server-derived canonical governance scope and persistent server-side disclosure ledger. Browser-side reports are explicitly non-authoritative previews. The service-role-only SQL gateway must only be invoked through a trusted server-side component; never expose a service-role key in browser code.

The developer-reported verification includes 266/266 Node tests, PostgreSQL/pgTAP and concurrency evidence, static syntax/secret checks, and five Chromium scenarios. The previous architect reviewed the evidence but did not independently rerun every environment-specific suite. Do not misrepresent these as independently rerun tests.

## Verification

```bash
python3 scripts/validate_and_build_packs.py --check
python3 scripts/check_syntax_and_secrets.py
node --test tests/*.test.js
sha256sum -c CHECKSUMS_SHA256.txt
```

Run only commands applicable to the checked-out source and document actual results. PostgreSQL and browser suites have their own documented prerequisites.

## Governance

- Technical acceptance, Owner UAT, external legal/privacy/security/operations approval, GitHub publication, Supabase activation and production deployment are distinct states.
- Owner UAT remains deferred unless explicitly recorded as completed.
- No live Supabase migration/RPC grant, cron registration, production data operation, account-deletion executor activation, billing activation, paid provider, recurring cost or app-store submission without separate explicit Product Owner authorisation and required review.
- No force-push or history rewrite.
- An explicit Product Owner instruction to commit a specified package directly to `main` authorises that commit, subject to repository controls; no redundant confirmation is required.
- See [`GITHUB_PUBLICATION_GOVERNANCE.md`](GITHUB_PUBLICATION_GOVERNANCE.md) and [`DEVELOPMENT_PLAN.md`](DEVELOPMENT_PLAN.md).

## Repository map

- `index.html`, `src/`, `packs/`, `assets/`, `sw.js` — application and learning content.
- `src/core/` — shared product, assessment, consent, analytics and learner-state modules.
- `src/stage/` — Stage architecture and instrument/activity rendering.
- `src/instruments/` — six instrument implementations.
- `supabase/migrations/`, `supabase/tests/` — database migrations and database tests; migrations are not live merely because they exist in Git.
- `tests/` — automated regression suites.
- `docs/m6.4/` — M6.4 implementation, acceptance, privacy, retention and rollback documentation.

**Publication status:** This README describes repository implementation and governance status. It is not a release, deployment, legal approval or production-operations authorisation.
