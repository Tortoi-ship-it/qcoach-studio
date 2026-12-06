# QCoach Studio — Product & Delivery Roadmap

**Roadmap revision:** 2.0 — 6 December 2026  
**Controlling plan:** [`DEVELOPMENT_PLAN.md`](DEVELOPMENT_PLAN.md)  
**Current accepted implementation level:** M6.3, including M6.3.1.1 cross-instrument first-practice activation correction  
**Publication status:** Documentation update only; no application deployment, GitHub merge, or production change is implied.

## Current position

- M6.1 Analytics Foundation: technically accepted. Daily retention-purge scheduler registration and live operational verification remain outstanding in intended Supabase. This is a separately authorised operational closeout, not a blocker for unrelated development.
- M6.2 Practice & Retention Insights: technically accepted.
- M6.3 Onboarding & Funnel Insights: technically accepted with a qualification. `onboarding.first_practice_activated` means the first qualifying activation observed after account-wide cloud-history verification; unsynchronised offline activity on another device cannot be ruled out. Subscription funnel reporting remains unsupported until approved subscription-intent and paid-activation events exist.
- M6.3.1.1 cross-instrument correction: technically accepted.
- Owner UAT remains deferred. Technical acceptance is not UAT approval, operational activation, publication, merge, or deployment.
- GitHub `main` has not yet been synchronised to this accepted M6.3 source baseline. Re-check the branch head before preparing or applying a delta.

## Formal delivery priority

1. GitHub source synchronisation to accepted M6.3, with a verified changed-file delta and this plan committed in the same repository update.
2. **M6.4 Experimentation & Cohort Insights — immediate next development phase.** Begin with source-grounded data-readiness and experiment/cohort contract specification. No new event, field, taxonomy, schema, migration, collection, paid service, or production operation without separate Product Owner approval.
3. M3 Assessment and Song-Bank Audit.
4. M6.7 Legal, Terms, Disclaimers & Content Governance.
5. M6.8 Existing Song Catalogue Copyright & Rights Clearance.
6. M6.9 Song Discovery, Rights Verification & Admin Assist.
7. M6.5 Abandonment & Journey Diagnostics.
8. M6.6 Analytics Consolidation & M6 Readiness.
9. M7 Android & iOS Readiness.

This is Product Owner-directed delivery priority, updated on 6 December 2026 to move M6.4 ahead of the M3 audit and M6.7–M6.9. The M6.4–M6.6 labels retain their Charter M6 analytics role; M6.7–M6.9 are separately governed workstreams. Dependencies are detailed in `DEVELOPMENT_PLAN.md`.

## Workstream summary

| ID | Workstream | Primary outcome |
|---|---|---|
| M3 audit | Assessment & Song-Bank Audit | Verify milestone/test structure, five-item pool requirement, grading/competency mapping, randomisation and catalogue demand across six instruments. |
| M6.7 | Legal & Content Governance | Counsel-reviewed terms, privacy notices, disclaimers, content governance and takedown process. |
| M6.8 | Copyright & Rights Clearance | Item/asset-level audit of existing catalogue and fail-closed rights gate. |
| M6.9 | Song Discovery & Admin Assist | Admin-only discovery, source cross-reference, rights evidence, human approval, assessment-bank coverage and read-only admin analytics. |
| M6.4 | Experimentation & Cohort Insights | Privacy-safe controlled-experiment and cohort reporting. |
| M6.5 | Abandonment & Journey Diagnostics | Evidence-based journey diagnostics that distinguish inactivity from abandonment. |
| M6.6 | Analytics Consolidation | Reconciled M6 metrics, governance, limitations and closure recommendation. |
| M7 | Android & iOS Readiness | Native packaging readiness while preserving web/PWA-first architecture. |

## Important song and assessment requirements

- Audit all existing songs and separable assets: compositions, lyrics/translations, chord charts, tabs, notation, arrangements, MIDI, recordings, backing tracks, images, artwork, and linked media.
- Public availability is not permission. Default acceptance is verified public domain, CC0, or documented QCoach-owned original material. Any broader licence policy requires explicit approval and legal review.
- Ambiguous or incomplete rights evidence means quarantine; automated checks screen and cross-reference but do not conclusively certify legal status.
- The Product Owner's intended assessment design is at least five eligible musical items per applicable instrument × milestone/test pool, with randomised selection. The M3 audit must first confirm what constitutes each test and whether songs or musical exercises are appropriate. This is not yet verified as implemented.
- Six instruments remain equal priority: Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium.

## Governance

No new paid provider/API or recurring cost without explicit approval. No live Supabase changes, production data operations, GitHub merge, or deployment without explicit authorisation. UAT remains deferred and does not block technical review or unrelated development. See `DEVELOPMENT_PLAN.md` for scope, exit evidence, and acceptance boundaries.
