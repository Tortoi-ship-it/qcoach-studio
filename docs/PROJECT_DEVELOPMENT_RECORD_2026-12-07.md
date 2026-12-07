# QCoach Studio — Development Record and Product Owner Decisions
**Date:** 7 December 2026  
**Repository:** Tortoi-ship-it/qcoach-studio  
**Publication scope:** Documentation and architecture-audit record only. This commit does not implement application changes or authorise live operations.

## 1. M6.4 — Experimentation and Cohort Analysis

The M6.4 specification and data-readiness audit were reviewed. The milestone is a design/readiness deliverable, not implementation. Developer-reported tests (Node 237/237; M6 regression 27/27) were not independently rerun in this review. No live PostgreSQL/Supabase pgTAP run or browser Playwright run was supplied. No implementation, live Supabase change, or operational activation is claimed.

### Product Owner decisions — all eight Option A selections
On 7 December 2026, the Product Owner explicitly selected Option A for each decision:

| Decision | Approved direction |
|---|---|
| DEC-M6.4-01 | Additive experiment definition and assignment tables plus the `experiment.exposed` event, in a dedicated migration; versioned immutable configuration and sticky account-level assignment. |
| DEC-M6.4-02 | Separate explicit experiment opt-in in Settings, default false and gated by `analytics_consent=true`; disabling either consent stops experiments and triggers the specified deletion behaviour. |
| DEC-M6.4-03 | Fix the Stage descriptor bug and wire the eight already-approved M6.1 event producers through the existing analytics API and consent gate; no taxonomy expansion. |
| DEC-M6.4-04 | Enforce minimum cohort cell size `k >= 10` with complementary suppression. |
| DEC-M6.4-05 | Design a `service_role`-only `refresh_analytics_daily_rollups` RPC that writes only irreversibly anonymised aggregates; scheduler verification remains separate. |
| DEC-M6.4-06 | Use authenticated `user_id` as the default assignment unit and four mutually exclusive layers: `onboarding_flow`, `learn_surface`, `stage_hud`, `coach_prompts`. |
| DEC-M6.4-07 | Keep readout modules pure, internal and read-only; defer permission-controlled Admin UI placement to M6.6/M6.9. |
| DEC-M6.4-08 | Defer subscription/paywall/pricing experiments until approved subscription-intent and authoritative billing-activation taxonomy exists. |

### Conditions and authorisation boundaries
- **Counsel review required — DEC-M6.4-02:** counsel must determine eligibility for `age_band_flag='unknown'` before live launch. Until resolved, eligibility fails closed for unknown-age users; `minor_restricted` remains fail-closed.
- **Privacy review required — DEC-M6.4-04:** validate the k=10 threshold, complementary suppression and re-identification risk before enabling multi-user administrative readouts.
- **Operational verification outstanding — DEC-M6.4-05:** live `pg_cron` registration and execution verification are separate tasks.
- These Product Owner decisions approve design direction only. They do **not** authorise live migrations, Supabase configuration/data changes, scheduler registration, analytics activation, production deployment, billing activation or paid services.

## 2. QCOACH-CORE-001 — Proficiency-First Architecture Audit

The returned audit package was inspected. Its stated baseline is commit `224c0eea0b1e9172e52541069d5ae437f07a0e21`. It is a read-only audit; no code, schema, syllabus, Supabase, analytics, deployment or billing changes were made. Owner UAT remains deferred and is not represented as passed.

### Governing product principle
**Activity completion is not proficiency; proficiency is not mastery.**
A completed lesson records an activity event. Proficiency requires valid evidence against the competency's required standard. Mastery, where applicable, requires sustained/repeated evidence. When a learner is below standard, preserve the gap and progressively remediate across sessions without silently lowering the target or unnecessarily blocking other learning.

### Principal verified finding
The audit identifies a progression-integrity issue: live lesson pass flags, unit unlocks and `verifiedGrade` promotion can be advanced without consistently enforcing target BPM or unassisted performance. Auto-Slowdown/Wait Mode can therefore permit a learner to complete below the intended tempo standard while the system records a latched pass and may credit prior grades synthetically. The audit also identifies disconnected coach speech paths without unified persistent open-gap and longitudinal context.

### Architectural recommendation
Do not create a second proficiency/mastery engine. Use M3 as the canonical authority for competency standards and evidence; extend M4 for progressive multi-session remediation; use M5/M5.8 for motivation and longitudinal trend context; consolidate post-lesson narration through one read-only Coach Context Adapter. Preserve instrument-specific standards and evidence across all six instruments.

### Nine outstanding Product Owner decisions
The audit's `QCOACH_CORE_001_DECISION_REGISTER.md` contains nine open decisions (DEC-CORE-01 through DEC-CORE-09), covering:
1. Separate activity completion from proficiency attainment.
2. Gate verified-grade capstone promotion on unassisted target-standard evidence and retire synthetic prior-grade crediting.
3. Add explicit tempo-required and target-BPM metadata across all six syllabi.
4. Make versioned M3 task rubrics the sole proficiency pass authority.
5. Expand verified ordered note-sequence assessment coverage.
6. Add a multi-session progressive tempo ladder in M4 without blocking other learning.
7. Persist minimal canonical gap/tempo evidence in existing M3 assessment storage, avoiding a second engine/new table initially.
8. Consolidate completion speech through a unified qualitative Coach Context Adapter.
9. Keep proficiency/gap state in operational learner storage, avoid new analytics events/paid APIs, and obtain M6.7 counsel review of non-certification disclaimers.

**No DEC-CORE option is approved by this record.** These nine decisions remain open for separate Product Owner review.

## 3. Related outstanding work and boundaries
- `UAT-COACH-VOICE-001` remains the requirement to remove numeric performance statistics from spoken post-lesson debriefs while preserving scoring and evidence-backed qualitative feedback. The supplementary developer kit was prepared; implementation is not claimed here.
- The proficiency-first audit is diagnostic and recommends a phased implementation. It does not authorise implementation of the nine open decisions.
- M6.1 daily retention scheduler registration/verification remains an operational closeout item; this commit does not perform it.
- Owner UAT remains deferred.

## 4. Source package integrity references
The following uploaded return package was inspected:
- `QCoach_QCOACH_CORE_001_Audit_Return_2026-12-07.zip`
  - `QCOACH_CORE_001_AUDIT_REPORT.md` SHA-256: `57ed8c7b72a8cfaa9c9540ccc1d0b80dc7994988159dc2afd744d961d8b63587`
  - `docs/QCOACH_CORE_001_DECISION_REGISTER.md` SHA-256: `c49d6a691559bec883c4f67166fb8786a1e15a4aa4e5f0e2ffdecb042603dcd6`
  - `docs/QCOACH_CORE_001_GAP_AND_COVERAGE_MATRIX.md` SHA-256: `3bfa32d246f51ba10414806dddecd0c96c2dbb4d7872ba4862396638ba997c73`
  - `docs/QCOACH_CORE_001_PROFICIENCY_ARCHITECTURE_AUDIT.md` SHA-256: `949a6db21c55d623ad6e2fc7547384bafa3d8feca0b4b1257a794652980ea8ac`

The full developer-return packages remain the detailed source artifacts; this repository record captures decisions, findings, conditions and governance boundaries. It does not claim that the ZIPs themselves were committed.

## 5. Publication and verification
This file is a documentation-only record. No application source, migrations, secrets, environment configuration, generated user data, or production settings are changed by this document.
