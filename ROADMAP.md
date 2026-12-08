# QCoach Studio — Product & Delivery Roadmap

**Roadmap revision:** 2.1 — 8 December 2026  
**Controlling plan:** [`DEVELOPMENT_PLAN.md`](DEVELOPMENT_PLAN.md)  
**Verified repository:** `Tortoi-ship-it/qcoach-studio`, branch `main`  
**Verification point:** `b1b047902806b4cd70213153f4f87dc4daaffd4d`  
**Current accepted implementation level:** M6.4 R4 — technically accepted with qualifications  
**Publication status:** Documentation status only; no additional production operation or deployment is authorised by this document.

## Current position

- M6.1 Analytics Foundation: technically accepted. Daily retention-purge scheduler registration and live operational verification remain outstanding in intended Supabase; this is a separately authorised operational closeout.
- M6.2 Practice & Retention Insights: technically accepted.
- M6.3 Onboarding & Funnel Insights: technically accepted with qualification. `onboarding.first_practice_activated` means first qualifying activation observed after account-wide cloud-history verification; unsynchronised offline activity on another device cannot be ruled out. Subscription funnel reporting remains unsupported until approved subscription-intent and paid-activation events exist.
- M6.3.1.1 cross-instrument correction: technically accepted.
- M6.4 Experimentation & Cohort Insights R4: technically accepted. R4 closes the trusted disclosure-boundary findings through server-derived canonical governance scope, persistent disclosure ledger, restricted SQL reporting gateway, and non-authoritative local preview. See `docs/m6.4/`.
- M6.4 qualifications: Owner UAT is deferred; Counsel, Privacy, Security/IAM and Operations approvals remain outstanding; no live Supabase migration/RPC grant, cron registration, production reporting consumer, Admin UI, billing experiment, paid service or production activation is authorised. Service-role credentials must remain server-side.
- Developer-reported R4 verification: Node 266/266, PostgreSQL/pgTAP and concurrency evidence, Chromium 5/5. These are reported evidence; the previous architect did not independently rerun every suite.
- GitHub `main` documentation and R4 source upload were verified at the commit above. Re-check `main` before applying another overlay.
- Owner UAT remains deferred. Technical acceptance is not UAT approval, operational activation, publication approval, or production deployment.

## Immediate next workstream

**M6.5 — Abandonment & Journey Diagnostics.** Begin with a source-grounded data-readiness audit and approved journey definitions. Distinguish started, paused, resumed, completed and potentially abandoned. Ordinary inactivity is not proof of abandonment. Do not implement new events, fields, taxonomy, schema, collection, consent changes or paid services without explicit Product Owner approval and relevant review.

## Formal delivery priority

1. M6.5 Abandonment & Journey Diagnostics — next analytics workstream.
2. M6.6 Analytics Consolidation & M6 Readiness.
3. M3 Assessment and Song-Bank Audit — preserve the audit deliverables and dependency gates in DEVELOPMENT_PLAN.md; reconcile actual current completion status before scheduling implementation.
4. M6.7 Legal, Terms, Disclaimers & Content Governance.
5. M6.8 Existing Song Catalogue Copyright & Rights Clearance.
6. M6.9 Song Discovery, Rights Verification & Admin Assist.
7. M7 Android & iOS Readiness.

This sequence carries forward the previously approved Product Owner priority structure while reflecting that M6.4 is now technically accepted and M6.5 is the next analytics workstream. The incoming architect must verify any intervening M3 audit or M6.7–M6.9 progress from GitHub and project records rather than infer completion from this summary.

## Workstream summary

| ID | Workstream | Primary outcome |
|---|---|---|
| M6.5 | Abandonment & Journey Diagnostics | Evidence-based journey diagnostics distinguishing inactivity from abandonment |
| M6.6 | Analytics Consolidation | Reconciled M6 metrics, governance, limitations and closure recommendation |
| M3 audit | Assessment & Song-Bank Audit | Verify assessment/test structure, grading, competency mapping, randomisation and six-instrument catalogue demand |
| M6.7 | Legal & Content Governance | Counsel-reviewed terms, privacy notices, disclaimers, content governance and takedown process |
| M6.8 | Copyright & Rights Clearance | Item/asset-level audit of existing catalogue and fail-closed rights gate |
| M6.9 | Song Discovery & Admin Assist | Admin-only discovery, source cross-reference, rights evidence, human approval and assessment-bank coverage |
| M7 | Android & iOS Readiness | Native packaging readiness while preserving web/PWA-first architecture |

## M6.4 operational and review gates

No live Supabase migration/RPC grant, `pg_cron` registration, production reporting consumer, Admin UI, billing experiment, production activation or paid service is authorised. The service-role-only reporting gateway must be called only from a trusted server-side component. Owner UAT and Counsel/Privacy/Security/IAM/Operations approvals remain outstanding.

## Important song and assessment requirements

- Audit all songs and separable assets independently: compositions, lyrics/translations, chord charts, tabs, notation, arrangements, MIDI, recordings, backing tracks, images, artwork and linked media.
- Public availability is not permission. Default acceptance is verified public domain, CC0, or documented QCoach-owned original material. Any broader licence policy requires explicit approval and legal review.
- Ambiguous or incomplete rights evidence means quarantine. Automated checks screen and cross-reference but do not conclusively certify legal status.
- Intended assessment design is at least five eligible musical items per applicable instrument × milestone/test pool, with randomised selection. The M3 audit must confirm test taxonomy and whether songs or exercises are appropriate. This is not a verified implementation fact until audited.
- Six instruments remain equal priority: Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium.

## Governance

No new paid provider/API or recurring cost without explicit approval. No live Supabase changes, production data operations, cron registration, billing activation, account-deletion executor activation, or production deployment without explicit authorisation. UAT remains deferred and does not block technical review or unrelated development. See `DEVELOPMENT_PLAN.md`.
