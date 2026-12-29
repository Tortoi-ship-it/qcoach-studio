# QCoach Studio


## Current W1.2 status — 29 December 2026

- W1.2 R11 is accepted with qualification as the interim fail-closed client implementation; it is not final W1.2 closure.
- Product Owner DEC-R11-01 approves server-backed attestation as the target durable evidence architecture. Only assessments completed while the learner is already signed in may contribute to durable mastery.
- Submit directly when online. No offline queue or background sync; failed submission means no durable mastery credit and a clear not-saved message. Guest attempts are not retroactively attached after login.
- Next objective: take Ukulele + Guitar V1 through product completion and commercialization, beginning with W1.2-SBA architecture/security design, then W1.3–W1.6. No backend implementation or production Supabase changes are authorised by DEC-R11-01.
- Wave 1 remains NOT_READY; M6 remains NOT_READY.

**Commercial launch architect handoff:** [Architect Transition & Commercial Launch Handoff](docs/ARCHITECT_TRANSITION_HANDOFF_COMMERCIAL_LAUNCH_2026-12-29.md).

**Current controlling W1.2 records:** [Wave 1 document index](docs/wave-1/README.md), [R11 QA disposition](docs/wave-1/W1_2_R11_ARCHITECT_QA_DISPOSITION.md), [DEC-R11-01](docs/wave-1/PRODUCT_OWNER_DECISION_DEC_R11_01_SERVER_BACKED_ATTESTATION.md), [W1.2-SBA design brief](docs/wave-1/W1_2_SBA_ARCHITECTURE_DESIGN_BRIEF.md).
- [Current project status snapshot — 29 December 2026](docs/PROJECT_STATUS_AND_ESTIMATES_2026-12-29.md)

QCoach is a music-learning and coaching product for ukulele, guitar, piano, bass, harmonica and harmonium. It is being developed as a mobile-first web/PWA product, with Android native distribution before iOS. Instrument-specific delivery is phased: Ukulele + Guitar, then Piano + Bass, then Harmonium + Harmonica.


## Current Product Owner strategy — 17 December 2026

- **Instrument rollout:** Wave 1 Ukulele + Guitar; Wave 2 Piano + Bass; Wave 3 Harmonium + Harmonica. The six-instrument vision and approved competency framework remain intact; instrument-specific development is sequential, not simultaneous.
- **Commercial model:** Free + Plus Single (one selected instrument) + Plus Duo (two selected instruments) + Plus All Instruments (all six). This supersedes the former single paid subscription granting all six. Prices and detailed entitlement-switching policies remain open.
- [Product Owner decision record](docs/PRODUCT_OWNER_DECISION_2026-12-17_INSTRUMENT_ROLLOUT_AND_SUBSCRIPTION_TIERS.md)
- [Commercial model and instrument entitlements](docs/COMMERCIAL_MODEL_AND_INSTRUMENT_ENTITLEMENTS.md)
- [Controlling development plan](DEVELOPMENT_PLAN.md) and [roadmap](ROADMAP.md)

## Repository authority

- Repository: https://github.com/Tortoi-ship-it/qcoach-studio
- Branch: `main`
- Repository state: fetch `main` at the start of every architect session; a static HEAD recorded in README is not authoritative.
- CAL-01 application integration: `1201175df480fef8e6e0cd8a43aeb084cdaa55c9` (parent `6c8ad513ee5dbc834eae08e87bda4a7e0f61879d`).
- Documentation snapshot reconciled on 17 December 2026; see the latest `main` commit for the current tree.
- Product Owner decisions are the highest authority. GitHub `main` is the implementation source of truth; milestone acceptance records define technical acceptance.

## Start here

1. [Unified Development Plan](DEVELOPMENT_PLAN.md)
2. [Roadmap](ROADMAP.md)
3. [Project Manifest](PROJECT_MANIFEST.md)
4. [Session Handoff](SESSION_HANDOFF.md)
5. [Open Gates & Decisions](OPEN_GATES_AND_DECISIONS.md)
6. [GitHub Publication Governance](GITHUB_PUBLICATION_GOVERNANCE.md)
7. [Project Status & Effort Estimate](docs/PROJECT_STATUS_AND_ESTIMATES_2026-12-17.md)

## M3.5 assessment and curriculum development — 17 December 2026

The M3.5 assessment/curriculum audit and FW-07 Product Owner decision exercise are documented in [`docs/m3.5/README.md`](docs/m3.5/README.md). All 105 competency mappings (41 common + 64 instrument-specific) have been ratified across seven batches. This ratifies role/level/candidate-modality mappings only; capstones remain unassigned, no competency is promoted to Ready, and no runtime assessment, mastery gate or progression change is authorised.

- [Assessment Audit & Decision Record](docs/m3.5/ASSESSMENT_AUDIT_AND_DECISION_RECORD.md)
- [Competency Development Backlog & Roadmap](docs/m3.5/COMPETENCY_DEVELOPMENT_BACKLOG.md)
- [FW-07 Product Owner Decision Pack](docs/m3.5/FW_07_PRODUCT_OWNER_DECISION_PACK.md)
- [FW-07 Batch Decision Register](docs/m3.5/FW_07_DEC05_BATCH_DECISION_REGISTER.csv)
- [105-Competency Product Owner Decision Overlay](docs/m3.5/FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv)

The backlog maps all 23 canonical R5.1 source gap-register entries plus the 12 unmapped standards finding to 24 proposed work packages. It is a planning baseline; each implementation milestone requires its own approved developer handoff and acceptance gates.

## Current status — 17 December 2026

- M0–M5.9: historical accepted implementation baseline, subject to individual UAT qualifications.
- M6.1–M6.6: analytics foundations and diagnostics technically progressed/accepted with material operational, privacy, security and UAT gates; M6 remains **NOT_READY**.
- FW-01 CAL-01 R1.1: accepted for software integration at `1201175df480fef8e6e0cd8a43aeb084cdaa55c9`; physical Product Owner UAT remains outstanding.
- FW-01 T0 physical exploratory pilot: DEC-T0-PHYS-01..04 all approved as Option B. Limited non-calibrated pilot is authorised but not yet executed; thresholds remain unapproved and production microphone profile creation remains blocked.
- M3.5 assessment audit and FW-07 mapping ratification: complete; 24-work-package competency development backlog published. Next: prioritise Wave 1 Ukulele/Guitar end-to-end development, beginning with shared provenance and P0 validity blockers. Wave 2 Piano/Bass and Wave 3 Harmonium/Harmonica follow after acceptance gates. M6.7–M6.9, beta operations and M7.0 remain separate enabling workstreams.

Technical acceptance, Product Owner UAT, specialist approval, GitHub publication, backend activation and public release are separate gates. No production Supabase activation, paid commerce, rights clearance or app-store release is authorised merely by this README.


## Wave 1 — approved delivery and developer handoff

The Product Owner has approved the Wave 1 Ukulele + Guitar delivery plan and the read-only W1.0 baseline audit.

- [Product Owner approval record](docs/PRODUCT_OWNER_APPROVAL_2026-12-17_WAVE_1.md)
- [Wave 1 delivery plan](docs/wave-1/WAVE_1_DELIVERY_PLAN.md)
- [W1.0 developer kit](docs/wave-1/W1_0_DEVELOPER_KIT.md)

GitHub `main` is the canonical archive for material decisions, plans, developer kits, returns, QA and acceptance records. W1.0 must inspect current `main` and make no repository changes. Wave 2/3 instrument-specific delivery remains deferred until preceding wave acceptance.


## W1.0 architect QA disposition — 17 December 2026

The W1.0 Ukulele/Guitar audit return is accepted with conditions as a read-only audit deliverable only. Wave 1 remains NOT_READY, and W1.1 requires a separate Product Owner approval.

- [W1.0 Architect QA disposition](docs/wave-1/W1_0_ARCHITECT_QA_DISPOSITION_R1.md)

The developer return ZIP SHA-256 is `62bd5f323e18b8de77bcc4e06d0678c9dca2fb4ef0aef7f8a2999816cd7f779e`. The raw test logs were hash-checked; the Architect did not independently rerun the full suite. No application source or production state changed during this review.


## W1.1 — Shared Foundations & Provenance — approved

The Product Owner has approved W1.1. This is the current bounded developer assignment, with checkpoint gates and explicit restrictions; Wave 1 remains NOT_READY.

- [W1.1 Product Owner approval](docs/PRODUCT_OWNER_APPROVAL_2026-12-17_W1_1.md)
- [W1.1 developer kit](docs/wave-1/W1_1_DEVELOPER_KIT.md)
- [W1.0 architect QA disposition](docs/wave-1/W1_0_ARCHITECT_QA_DISPOSITION_R1.md)

Developer must fetch latest `main`, reconcile the actual baseline and return a ZIP. Developer has no GitHub write authority. W1.1 does not authorise assessment/progression activation, Ready promotion, rights clearance, production operations, billing, public release, W1.2 or Wave 2/3 instrument-specific work.


## Musical content production and developer integration

The Architect owns musical research, pedagogical design, production-ready content specifications and content QA. Developers integrate supplied content faithfully and do not invent or substitute musical substance. Each content-producing milestone receives a versioned content pack, provenance/rights-status register, exact integration paths, acceptance tests and a self-contained developer prompt. See [Musical Content Production & Developer Integration Governance](docs/CONTENT_PRODUCTION_AND_DEVELOPER_INTEGRATION_GOVERNANCE.md).

W1.1 is not a musical-content production milestone; this governance applies to later approved content work and does not expand current W1.1 scope.


## W1.1 R2 — Architect QA disposition

The W1.1 R2 developer return is **ACCEPTED WITH CONDITIONS**. See [W1.1 R2 Architect QA Disposition](docs/wave-1/W1_1_ARCHITECT_QA_DISPOSITION_R2.md). WP-A, WP-B and WP-C corrections are accepted. Developer-reported test results remain identified as developer-executed; the Architect did not independently rerun the full suite. The Product Owner authorised implementation publication on 17 December 2026. The malformed root entry has been relocated to its approved archive path with the original Git blob SHA preserved exactly. At the time of this historical note, the remaining R2 source/pack/test payload was not yet published because the available GitHub write interface could not ingest the materialised ZIP files as binary/local-file inputs. This statement was superseded by the later W1.1 R2 publication verification recorded below. Latest verified documentation/relocation commit: `a96ab5bf4a0cb56424be7fe27936f51e3379acbc`; W1.2 preparation kit publication: `9924e067dede55fec189a8a644794162a8b5b79e`. QCD-23 proposals remain review-only; W1.2 implementation is not authorised; Wave 1 remains NOT_READY. See [W1.2 preparation kit](docs/wave-1/W1_2_DEVELOPER_KIT.md).


## W1.1 R2 implementation publication verification — 17 December 2026

The Product Owner's W1.1 R2 implementation publication package has now been uploaded to GitHub `main`. All ten original R2 changed files are present at their specified paths, and every Git blob SHA matches the expected value calculated from the accepted R2 payload. Verification was performed against GitHub after the owner-side upload. Latest publication commit: `04b510ca643ca58ba523cbcfec24098c73defa07`. The W1.2 Developer Kit Revision 0.9 is also present on `main` as preparation material only; it is not W1.2 implementation or implementation authorisation. A fresh clone of the updated GitHub remote and independent Architect rerun of the full test suite remain outstanding. W1.1 acceptance remains ACCEPT WITH CONDITIONS; Wave 1 remains NOT_READY and G1–G10 remain unpassed.


## W1.2 implementation authorised — 17 December 2026

The Product Owner has authorised W1.2 implementation within the bounded scope of `docs/wave-1/W1_2_DEVELOPER_KIT.md` Revision 1.0. The approval record is `docs/wave-1/PRODUCT_OWNER_APPROVAL_W1_2_2026-12-17.md`. The developer must pass the W1.1 baseline entry gate before editing. W1.2 authorisation does not imply Wave 1 release readiness; Wave 1 remains NOT_READY.
