# QCoach Studio — Project Status, Progress & Effort Estimate

**As of:** 17 December 2026  
**Application source integration baseline:** `1201175df480fef8e6e0cd8a43aeb084cdaa55c9` (documentation refreshed in subsequent commits).

## Executive status

QCoach is beyond a prototype: it has a substantial functioning PWA, six-instrument architecture, learner experiences, coach and achievement foundations, and meaningful analytics foundations. Remaining work to safe commercial launch is still substantial: assessment/song-bank validation, legal and rights clearance, beta operations, commerce lifecycle, support/operations and native distribution.

**Indicative completion: 45% to controlled commercial launch and native distribution (40–50% uncertainty band).** This is an effort-weighted management estimate, not an audited KPI or percentage of code written. Core application completion is materially ahead of launch readiness. Confidence is low-to-medium until M3 audit and M6.8 rights inventory quantify remaining scope.

| Dimension | Indicative completion | Interpretation |
|---|---:|---|
| Core application / learner experience | 70–75% | Major product foundation exists; quality, content and operational readiness remain. |
| Assessment, curriculum and song-bank readiness | 45–55% | M3/M3.5 foundations exist; consolidation and full audit remain. |
| Analytics and governance | 60–70% technical | M6.1–M6.6 foundations exist; M6 remains NOT_READY due gates. |
| Legal, rights and content operations | 15–25% | M6.7–M6.9 largely ahead; rights evidence not closed. |
| Beta/testing operations | 25–35% | FW-01 tools/CAL-01 software exist; physical T0 and reusable beta operations remain. |
| Commerce and commercial launch | 10–20% | Entitlement boundary foundations exist; payment/subscription lifecycle remains. |
| Native distribution | 0–10% | Android/iOS release work remains ahead. |

## Workstream status

| Workstream | Status | Remaining work |
|---|---|---|
| M0–M5.9 | Historical accepted baseline | Preserve milestone qualifications and any outstanding UAT. |
| M3.5J | Decision series closed (26/26) | M3.5K read-only consolidation; reconcile M3 assessment/song-bank audit. |
| M6.1–M6.4 | Technically progressed/accepted with qualifications | Owner UAT, retention/DSAR, IAM, trusted reporting, scheduler and operations. |
| M6.5 | Conditional/qualified in milestone records | Verify implementation and close migration/UAT/privacy gates; no production migration by inference. |
| M6.6 | Published; programme NOT_READY | Close DEC-M66-04 and inherited gates; independently verify tests/operations. |
| FW-01 T0 Toolkit R1.6 | Software accepted | Physical device/acoustic validation; thresholds/method unapproved. |
| CAL-01 R1.1 | Software integration accepted | Physical UAT on Redmi phone and Lenovo laptop; Harmonica excluded pending FW-02. |
| FW-01 Physical T0 | Pilot authorised; not executed | DEC-T0-PHYS-01..04 all approved as Option B; limited non-calibrated exploratory pilot only; thresholds unapproved; production calibration profile creation blocked. |
| M6.7 | Planned | Legal terms, privacy/disclaimer, age/consent and content governance with Counsel. |
| M6.8 | Planned | Asset-level rights audit, provenance, arrangements, lyrics, recordings and permissions. |
| M6.9 | Planned | Candidate discovery, source governance, rights verification and human publish approval. |
| T0 beta operations | Planned | Tester cohorts, feedback intake, release QA, device matrix and Play closed-test operations. |
| M7.0 | Planned | 40 commercial gaps: offer/pricing, provider, payment, subscription lifecycle, support, finance, security and rollout. |
| M7.1 | Planned | Growth/retention loops after first paid cohort. |
| M8.0 Android | Planned | Capacitor packaging, device QA, Play Console and release. |
| M8.1 iOS | Planned | Native packaging, TestFlight, App Store compliance and release. |

## Recommended next steps and effort

Hours are founder/architect/developer working hours, not elapsed time. Estimates are broad and subject to audit findings.

| Order | Work package | Priority | Effort | Exit condition |
|---:|---|---|---:|---|
| 0 | Repository documentation/integrity reconciliation | **Completed** | 3–6 h (completed) | README, plan, roadmap, manifest, handoff, gates and checksum inventory reconciled on main. |
| 1 | CAL-01 physical Product Owner UAT | Immediate | 2–4 h | Test Redmi Note 15 Pro+ 5G Chrome and Lenovo ThinkPad X13 Gen 5 Chrome; record evidence/defects. |
| 2 | FW-01 authorised limited exploratory pilot and report | High | 12–25 h | Execute the approved non-calibrated pilot; record descriptive metrics and unavailable measurements as NOT_MEASURED; do not approve thresholds or production calibration. |
| 3 | M3.5K read-only consolidation | High | 15–25 h | Reconcile 105 IDs, standards, trace and dispositions; no code/Ready promotions. |
| 4 | M3 Assessment & Song-Bank Audit closure | High | 25–45 h | Source-baseline audit, instrument/test pools, five-item validity and gap report. |
| 5 | M6.1–M6.6 readiness gate closure | High / parallel | 20–40 h | UAT, Counsel/Privacy TTL, Security/Ops IAM, trusted consumer and scheduler evidence. External approvals excluded. |
| 6 | M6.7 Legal, Terms, Disclaimers & Content Governance | High | 15–30 h | Counsel review and PO approval; legal fees/wait excluded. |
| 7 | M6.8 existing catalogue rights clearance | High | 30–60 h | Exact catalogue inventory and asset-level rights evidence; may expand with missing provenance. |
| 8 | M6.9 discovery, rights verification and admin assist | Medium-high | 35–60 h | Candidate workflow, provenance, human approval and rights-safe publication. |
| 9 | T0 reusable beta operations | High before external beta | 25–45 h | Cohorts, tester identity, feedback, release QA, device matrix and Play closed-test workflow. |
| 10 | M7.0 commerce and controlled launch | Critical | 100–160 h | Close 40 commercial gaps; payment verification, subscription lifecycle, support, finance, security and rollout. |
| 11 | M7.1 growth and retention | After first cohort | 20–35 h | Evidence-based growth/retention and opt-in messaging. |
| 12 | M8.0 Android release | After launch gates | 35–55 h | Capacitor packaging, device QA, Play compliance and release. |
| 13 | M8.1 iOS release | Last | 25–45 h | iOS packaging, TestFlight and App Store release. |

**Indicative remaining effort: 359–629 hours.** At approximately 20 hours/week, this is about 18–32 working weeks, excluding external counsel/CA/provider/Play Console delays. Full physical T0 matrix execution (31,320 planned trials) is excluded and could materially increase effort.

## Key schedule risks

1. Rights evidence may be the largest hidden content workload; song-level clearance is insufficient where lyrics, arrangements, recordings, sheet/tab, artwork or publishing rights differ.
2. Legal/privacy approvals and provider onboarding are external dependencies.
3. M6 NOT_READY gates block production-readiness claims.
4. Commerce is a complete transaction/subscription lifecycle, not merely checkout.
5. Native distribution stays last; avoid parallel native rewrites before PWA/content/support/commerce stabilise.
6. Physical T0 acoustic validation is distinct from the reusable beta-testing T0 platform.

## Estimation method

The 45% estimate is a coarse effort-weighted synthesis across core application, assessment/content, governance, beta operations, commerce and native release. It is not computed from milestone count. Confidence is low-to-medium; revise after M3 and M6.8 audits.


## Product Owner strategy update — 17 December 2026

The M3.5 read-only assessment audit and FW-07 mapping ratification have now been completed and published in `docs/m3.5/`. The project delivery strategy has also changed since the effort estimates above were prepared. Instrument-specific end-to-end delivery is now phased: Wave 1 Ukulele + Guitar, Wave 2 Piano + Bass, Wave 3 Harmonium + Harmonica. The long-term six-instrument architecture and product vision remain intact. The 359–629 hour aggregate estimate has **not** been recalculated for this wave strategy; it must not be interpreted as a wave-specific estimate or as evidence that all six instruments will be completed concurrently. The earlier M3.5K read-only consolidation estimate/next-step row is historical and should not be repeated; the remaining QCD development backlog is now sequenced by wave. Re-estimate Wave 1 first, then refine Wave 2/3 after actual effort and acceptance data.

The paid offer direction is now Free + Plus Single (one selected instrument) + Plus Duo (two selected instruments) + Plus All Instruments (all six). Prices and detailed entitlement-selection rules remain unapproved. See `docs/PRODUCT_OWNER_DECISION_2026-12-17_INSTRUMENT_ROLLOUT_AND_SUBSCRIPTION_TIERS.md` and `docs/COMMERCIAL_MODEL_AND_INSTRUMENT_ENTITLEMENTS.md`.
