# QCoach Studio — Product & Delivery Roadmap

**Revision:** 3.0  
**Date:** 8 December 2026  
**Controlling detailed plan:** [`DEVELOPMENT_PLAN.md`](DEVELOPMENT_PLAN.md), Revision 3.0  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Verified GitHub `main` HEAD at handover preparation:** `e65565f44efd0e314d873eeb1ca83bfc3993eea5`  
**Current implementation position:** M6.4 R4, technically accepted with qualifications  
**Next active workstream:** M6.5 — Abandonment & Journey Diagnostics

> **Authority:** This roadmap is a concise milestone index. `DEVELOPMENT_PLAN.md` Revision 3.0 is the controlling detailed plan after Product Owner publication/designation. If this roadmap and the detailed plan differ, follow Revision 3.0 and raise the discrepancy for correction. Do not infer completion from planned milestone descriptions.

## Current position

| Workstream | Current status | Qualification / next action |
|---|---|---|
| M0–M5.9 | Accepted historical implementation baseline | Preserve milestone-specific acceptance records and Owner UAT qualifications. |
| M6.1 Analytics Foundation | Technically accepted | Daily retention scheduler registration and live operational verification remain outstanding. |
| M6.2 Practice & Retention Insights | Technically accepted | Owner UAT status remains as separately recorded; do not infer completion. |
| M6.3 Onboarding & Funnel Insights | Technically accepted with qualification | First-practice metric is first qualifying cloud-observed activation; unsynchronised offline activity on another device cannot be ruled out. Subscription funnel is unsupported. |
| M6.3.1.1 Cross-instrument correction | Technically accepted | Same offline-history limitation remains. |
| M6.4 R4 Experimentation & Cohort Insights | Technically accepted with qualifications | Owner UAT and external Counsel/Privacy/Security/IAM/Ops gates remain open. No live Supabase execution or production activation is authorised. |
| M6.5 | **Next** | Start with M6.5-A Data Readiness & Journey Architecture before implementation. |
| M6.6 | Planned | Analytics Consolidation & M6 Readiness. |
| M3 audit | Planned / status to be reconciled | Assessment and Song-Bank Audit; verify existing work before scheduling. |
| M6.7 | Planned | Legal, Terms, Disclaimers & Content Governance. |
| M6.8 | Planned | Existing Song Catalogue Copyright & Rights Clearance. |
| M6.9 | Planned | Song Discovery, Rights Verification & Admin Assist. |
| T0 | Planned enabling workstream | Reusable PWA/Android testing infrastructure and beta operations before broad external beta. |
| M7.0 | Planned | Commercialisation, commerce implementation and controlled launch. |
| M7.1 | Planned | Growth, retention and commercial optimisation after paid-cohort evidence. |
| M8.0 | Planned final stage | Android native packaging, Google Play testing and release. |
| M8.1 | Planned final stage | iOS native packaging, TestFlight, App Store review and release. |

## Forward delivery sequence

1. M6.5 — Abandonment & Journey Diagnostics.
2. M6.6 — Analytics Consolidation & M6 Readiness.
3. M3 — Assessment and Song-Bank Audit (reconcile actual status and dependencies first).
4. M6.7 — Legal, Terms, Disclaimers & Content Governance.
5. M6.8 — Existing Song Catalogue Copyright & Rights Clearance.
6. M6.9 — Song Discovery, Rights Verification & Admin Assist.
7. T0 — Reusable PWA/Android Testing Infrastructure and Beta Operations. Design may run in parallel where it does not disrupt approved milestone scope; complete before broad beta.
8. M7.0 — Commercial Strategy, Commerce and Controlled Launch.
9. M7.1 — Growth, Retention and Commercial Optimisation.
10. M8.0 — Android Native Packaging, Play Console Testing and Release.
11. M8.1 — iOS Native Packaging, App Store Testing and Release.

Native store distribution is the final programme stage. Android precedes iOS. Internal technical spikes may be separately authorised earlier; this does not authorise public store release.

## Immediate M6.5 entry criteria

- Verify current `main` and exact working-tree baseline.
- Read the M6.5 Architect Transition Handoff ZIP supplied by the Product Owner.
- Produce M6.5-A Data Readiness & Journey Architecture before coding.
- Inventory event producers/consumers, event definitions, available journey evidence, identity/profile boundaries, consent and retention constraints, data quality, and reporting consumers.
- Define lifecycle states and distinguish started, paused, resumed, completed and potentially abandoned. Inactivity alone is not proof of abandonment.
- Propose thresholds, observation windows, confidence/evidence requirements and exclusions; obtain Product Owner approval before adding event taxonomy, schema, collection, consent changes or paid services.

## Programme-wide guardrails

- Six equally first-class instruments: Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium.
- General music-learning positioning with strong worship-music specialisation; not worship-only.
- Guest-first, web/PWA-first, musician-centric UX; Learn is the primary workspace.
- Preserve accepted mastery/assessment semantics and account/profile isolation.
- Technical acceptance, Owner UAT, external approvals, GitHub publication, backend activation and production deployment are distinct states.
- No live Supabase operations, new paid providers, recurring costs, billing activation or production release without the relevant explicit Product Owner authorisation and required external approvals.
- Rights uncertainty means quarantine; public availability is not permission.

See [`DEVELOPMENT_PLAN.md`](DEVELOPMENT_PLAN.md) for scope, dependencies, deliverables, test requirements, acceptance criteria and commercial gap register.
