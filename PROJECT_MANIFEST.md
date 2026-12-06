# QCoach Studio — Project Manifest

**Status date:** 6 December 2026  
**Current technically accepted implementation:** M6.3.1.1  
**Accepted source archive:** `QCoach_M6_3_1_1_Return_Package_2026-12-06.zip`  
**Accepted source archive SHA-256:** `c8f23f31efceb14c5bf7281d82b20178a32e7135076eb0d35e55e3a2f6316116`  
**Repository:** https://github.com/Tortoi-ship-it/qcoach-studio  
**Observed GitHub main HEAD:** `a608240f591d30ddcdf37d64d76b1cc078debaec`

## Accepted implementation position

- M6.1 Analytics Foundation: technically accepted. Daily retention-purge scheduler registration and operational verification in the intended Supabase environment remain outstanding.
- M6.2 Practice & Retention Insights: technically accepted.
- M6.3 Onboarding & Funnel Insights: technically accepted with qualification. `onboarding.first_practice_activated` means first qualifying activation observed after account-wide cloud-history verification; unsynchronised offline practice on another device cannot be ruled out.
- M6.3.1.1 cross-instrument history correction: technically accepted.
- Subscription funnel reporting is unsupported until approved subscription-intent and paid-activation events exist.
- Owner UAT remains deferred. Do not report it as passed.

## GitHub source reconciliation status

The current `main` tree contains M6.1, M6.2 and M6.3 implementation/test paths. The controlling plan and roadmap are present at Revision 2.0. However, a complete byte-for-byte comparison of every file in the GitHub tree against the accepted M6.3.1.1 archive has not been independently established. Treat this as a source-reconciliation item, not a verified release snapshot.

## Controlling project documents

- `DEVELOPMENT_PLAN.md` Revision 2.0 — authoritative unified development plan.
- `ROADMAP.md` Revision 2.0 — concise delivery roadmap.
- `docs/DEVELOPMENT_PLAN_CHANGELOG_2026-12-06.md` — plan revision record.
- `SESSION_HANDOFF.md` — current architect continuity handoff.

## Product invariants

- Six equally supported instruments: Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium.
- Web/PWA-first, guest-first architecture; Capacitor/native packaging later.
- Preserve existing accepted M3 assessment/mastery contracts unless the Product Owner separately approves a change.
- UAT is deferred and is not a prerequisite for unrelated technical development.

## Operational and release boundaries

- No live Supabase change, scheduler registration, production data operation, GitHub merge, deployment, publication, billing activation, paid provider/API, or recurring cost is authorised by technical acceptance alone.
- M6.1 scheduler closeout remains a separate operational task requiring explicit authorisation.
- Technical acceptance, source synchronisation, UAT, operational activation, merge, deployment and release are distinct states.
- Song and asset rights must be independently verified for each separable component. Uncertain or incomplete rights evidence requires quarantine; public availability is not rights clearance.
