# QCoach Studio — Six-Instrument Conservatory Coach & Worship Songbook

> **Current project status (8 December 2026):** M6.4 Experimentation & Cohort Insights R4 is technically accepted, subject to the qualifications and external gates recorded in [`docs/m6.4/IMPLEMENTATION_REPORT.md`](docs/m6.4/IMPLEMENTATION_REPORT.md). M6.5 Abandonment & Journey Diagnostics is the next analytics workstream. Owner UAT remains deferred. Technical acceptance does not authorise live Supabase operations, production deployment, or release.

**Live App:** https://tortoi-ship-it.github.io/qcoach-studio/  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Current verified documentation baseline:** GitHub `main` commit `b1b047902806b4cd70213153f4f87dc4daaffd4d` (8 December 2026). Recheck the branch head before every subsequent change.

---

## Our Purpose & Foundation

QCoach Studio is built on the conviction that music and musical instruments exist at their heart to praise, worship, and glorify God — Jesus Christ, the Savior of the world.

Every feature — from chord diagrams and strumming grooves to the Conservatory Coach and Songbook — serves players growing in musical excellence for worship, gratitude, and joy.

## Product foundation

QCoach is a music-specific, six-instrument learning and coaching product. The six equally first-class instruments are **Ukulele, Guitar, Piano, Bass, Harmonica, and Harmonium**. The product remains web/PWA-first, with Capacitor/native packaging considered later.

The learner experience is musician-centric and mobile-first:
- Learn is the primary learning workspace.
- Songs, Stage, and Tuner remain distinct destinations.
- Stage owns performance controls; Tuner is available only for supported string instruments.
- Guest-first access and local guest data boundaries are preserved.
- Signed-in account data remains account-scoped and isolated.
- One primary Coach persona provides instrument-specific expertise; voice and text are user-controlled.

## Current milestone position

| Workstream | Status |
|---|---|
| M0–M5.9 | Accepted historical implementation baseline; UAT status remains as separately recorded |
| M6.1 | Technically accepted; live daily retention-purge scheduler registration/verification remains separate |
| M6.2 | Technically accepted |
| M6.3 and M6.3.1.1 | Technically accepted with documented cross-device offline-history limitation |
| M6.4 R4 | Technically accepted with qualifications; see the M6.4 implementation report |
| M6.5 | Next workstream: Abandonment & Journey Diagnostics; begin with source-grounded data-readiness and definitions, not assumed implementation |
| M6.6 | Analytics Consolidation & M6 Readiness |
| M6.7 | Legal, Terms, Disclaimers & Content Governance |
| M6.8 | Existing Song Catalogue Copyright & Rights Clearance |
| M6.9 | Song Discovery, Rights Verification & Admin Assist |
| M3 audit | Assessment and Song-Bank Audit; sequence/dependencies governed by DEVELOPMENT_PLAN.md |
| M7 | Android & iOS Readiness |

The authoritative sequence and dependencies are in [`DEVELOPMENT_PLAN.md`](DEVELOPMENT_PLAN.md); concise status is in [`ROADMAP.md`](ROADMAP.md).

## M6.4 — Experimentation & Cohort Insights

M6.4 R4 closes the trusted disclosure-boundary remediation. The authoritative cohort-reporting path uses a server-derived canonical governance scope and persistent server-side disclosure ledger. Browser-side reports are explicitly non-authoritative previews. The service-role-only SQL gateway must only be invoked through a trusted server-side component; never expose a service-role key in browser code.

R4 was technically accepted by the architect, with deployment and external-review qualifications. The developer's reported verification includes 266/266 Node tests, PostgreSQL/pgTAP and concurrency evidence, and five Chromium scenarios. The previous architect reviewed the evidence and source package but did not independently rerun every environment-specific suite. Do not misrepresent these as independently rerun tests.

## Verification

```bash
python3 scripts/validate_and_build_packs.py --check
python3 scripts/check_syntax_and_secrets.py
node --test tests/*.test.js
sha256sum -c CHECKSUMS_SHA256.txt
```

Run only commands applicable to the checked-out source and document actual results. PostgreSQL and browser suites have their own documented prerequisites.

## Governance

- Technical acceptance, Owner UAT, external legal/privacy/security/operations approval, GitHub publication, Supabase activation, and production deployment are distinct states.
- Owner UAT remains deferred unless explicitly recorded as completed.
- No live Supabase migration/RPC grant, cron registration, production data operation, account-deletion executor activation, billing activation, paid provider, or recurring cost without separate explicit Product Owner authorisation.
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

**Publication status:** This README describes repository implementation and governance status. It is not a release, deployment, legal approval, or production-operations authorisation.
