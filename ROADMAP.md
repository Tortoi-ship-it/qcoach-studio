# QCoach Studio — Product & Delivery Roadmap

**Revision:** 4.17  
**Date:** 31 December 2026  
**Controlling detailed plan:** [`DEVELOPMENT_PLAN.md`](DEVELOPMENT_PLAN.md), Revision 3.16  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**R11 source publication baseline:** `9e8a0511ae1175d935c5191f84fa5641603b2d91` (later documentation-only commits follow; fetch current `main` for the live HEAD).  
**Latest milestone publication:** M6.6 — Analytics Consolidation & M6 Readiness; W1.2-SBA R8 implementation published on `main`  
**M6 programme status:** **NOT_READY**

## Current position

| Workstream | Status | Qualification / next action |
|---|---|---|
| M0–M5.9 | Historical accepted implementation baseline | Preserve individual milestone reports and UAT qualifications. |
| M6.1 | Technically accepted with operational qualification | Live retention scheduler registration/execution verification remains open. |
| M6.2 | Technically accepted with UAT qualification | Product Owner UAT remains open where recorded. |
| M6.3 / M6.3.1.1 | Technically accepted with limitations | Cloud-ingestion qualification and Owner UAT remain; first-practice evidence is cloud-observed, not proof of no prior offline practice. |
| M6.4 R4 | Technically accepted with qualifications | Owner UAT, privacy/security/ops gates, trusted reporting consumer, live grants, scheduler and production activation remain open. |
| M6.5 | Architecture/implementation work recorded in milestone packages | Preserve conditional technical acceptance and AC-08 design-only approval; no production onboarding migration authorised. |
| **M6.6** | **Published to GitHub `main`** | Analytics catalogue and evidence consolidated; readiness remains NOT_READY. |
| **FW-01 CAL-01 R1.1** | **Software integration published** | Commit `1201175df480fef8e6e0cd8a43aeb084cdaa55c9`; physical UAT remains open. |
| **FW-01 physical T0 pilot** | **Authorised; not executed** | DEC-T0-PHYS-01..04 approved as Option B; descriptive exploratory results only; no thresholds or production calibration profile.
| M3.5 assessment/curriculum audit & FW-07 | Ratification complete; development planned | 105/105 mappings ratified; see `docs/m3.5/`. QCD backlog published. Remaining M3 song-bank/rights reconciliation is separate and must be reconciled before capstone use. |
| M6.7 | Planned | Legal, Terms, Disclaimers & Content Governance. |
| M6.8 | Planned | Existing Song Catalogue Copyright & Rights Clearance. |
| M6.9 | Planned | Song Discovery, Rights Verification & Admin Assist. |
| T0 | Planned | Reusable PWA/Android testing infrastructure and beta operations. |
| M7.0 | Planned | Commercial strategy, commerce and controlled launch. |
| M7.1 | Planned | Growth, retention and commercial optimisation. |
| M8.0 | Planned | Android native packaging, Play Console testing and release. |
| M8.1 | Planned | iOS native packaging, TestFlight, App Store review and release. |

## M6.6 closure decisions and limits

- DEC-M65-AC08 Option 3 approved in principle, subject to detailed security/privacy design. No schema migration or production implementation is authorised.
- Legacy onboarding accounts: no automatic backfill; fail closed until re-completion.
- Re-onboarding: preserve history and reset current completion.
- Required onboarding steps: instrument confirmation, 18+ declaration and applicable policy acceptance; server controls active version identifiers.
- DEC-M66-01: M6 remains NOT_READY.
- DEC-M66-02 and DEC-M66-03 approved as narrow corrections, subject to Privacy review and test/integrity verification.
- DEC-M66-04: retention TTLs remain open; no defaults approved.

## Immediate closeout and sequence after M6.6

1. Complete CAL-01 physical Product Owner UAT on the Redmi Note 15 Pro+ 5G (Chrome) and Lenovo ThinkPad X13 Gen 5 (Chrome); record results and defects.
2. Execute the already-authorised limited, non-calibrated FW-01 physical T0 feasibility pilot; record descriptive metrics only and use `NOT_MEASURED` for unavailable measurements.
3. Prioritise QCD Wave 1 Ukulele/Guitar slices, beginning with source provenance and P0 validity blockers; plan later-wave work without implementing all six instrument experiences concurrently. Reconcile any remaining M3 song-bank audit work separately.
4. M6.7 Legal, Terms, Disclaimers & Content Governance.
5. M6.8 Existing Song Catalogue Copyright & Rights Clearance.
6. M6.9 Song Discovery, Rights Verification & Admin Assist.
7. T0 reusable PWA/Android testing infrastructure and beta operations.
8. M7.0 commercial strategy, commerce and controlled launch.
9. M7.1 growth, retention and commercial optimisation.
10. M8.0 Android native packaging and release.
11. M8.1 iOS native packaging and release.

Technical acceptance, GitHub publication, UAT, specialist approval, backend activation and production release are separate gates.


## M3 curriculum and song-bank work — addendum, 9 December 2026

- M3.3A/B/C/C.1-R1: architect-reviewed returns recorded; M3.3C.1-R1 source publication to main is not verified.
- M3.4: read-only curriculum/pedagogy audit accepted as discovery evidence, subject to source-baseline reconciliation.
- M3.5A–I: framework discovery, taxonomy, profiles, proficiency and trace work accepted within stated scopes; no competency promoted to active mandatory gates.
- M3.5J: Product Owner decision series closed, 26/26 decisions approved; see `docs/m3.5/`.
- Historical recommendation superseded: M3.5K read-only Curriculum Framework Consolidation and Publication Readiness was completed through the M3.5K R1 audit and FW-07 ratification; see the 17 December 2026 M3.5 addendum below.

The working inventory is 41 common + 64 instrument-specific competency IDs (105 total). Do not silently merge, delete or renumber. DEC-M3.5J-25 requires a validated foundation and iterative development; only explicitly approved Ready competencies may enter mandatory progression. This addendum does not authorise implementation, activation, rights clearance, database changes or deployment.

## FW-01 audio-input reliability — status addendum, 17 December 2026

| Workstream | Status | Qualification / next action |
|---|---|---|
| FW-01 T0 Toolkit R1.6 | Software toolkit accepted | Physical T0 and acoustic validation not executed; thresholds and production calibration method remain unapproved. |
| CAL-01 Two-Note Mic Readiness R1.1 | Software integration accepted and published | Commit `1201175df480fef8e6e0cd8a43aeb084cdaa55c9`; physical UAT remains outstanding on two nominated Chrome devices. |
| FW-01 Physical T0 Preflight v0.2 | Limited exploratory pilot approved | DEC-T0-PHYS-01..04 all Option B approved 10 Dec 2026; pilot authorised but not yet run. Thresholds and production calibration method remain unapproved. |

CAL-01 is a QCoach product feature and distinct from reusable beta-testing T0 infrastructure. Harmonica remains unsupported pending FW-02.

## Current repository snapshot — 17 December 2026

- CAL-01 application integration commit: `1201175df480fef8e6e0cd8a43aeb084cdaa55c9`; fetch `main` to determine the current repository HEAD.
- Latest M6 milestone remains M6.6; M6 readiness remains **NOT_READY**.
- CAL-01 R1.1 is a separate FW-01 software integration; it does not close M6.7–M8 or launch gates.
- Next sequence: Wave 1 Ukulele/Guitar QCD delivery; Wave 2 Piano/Bass and Wave 3 Harmonium/Harmonica after acceptance; continue M6.7 legal/content governance; M6.8 rights; M6.9 song discovery/admin; beta operations; M7.0 tiered commerce; M7.1 growth; M8.0 Android; M8.1 iOS.

## M3.5 assessment audit and competency development — 17 December 2026

**Status: Documentation and planning baseline.**

- FW-07 DEC-05 ratification complete: 105/105 competency mappings approved across seven batches. Approval scope is role, level mapping and candidate modality only; capstones remain unassigned and implementation_authorised remains NO.
- Canonical audit and decisions: [M3.5 directory index](docs/m3.5/README.md), [Assessment Audit & Decision Record](docs/m3.5/ASSESSMENT_AUDIT_AND_DECISION_RECORD.md), [FW-07 decision pack](docs/m3.5/FW_07_PRODUCT_OWNER_DECISION_PACK.md), [batch decision register](docs/m3.5/FW_07_DEC05_BATCH_DECISION_REGISTER.csv).
- Consolidated backlog: [Competency Development Backlog](docs/m3.5/COMPETENCY_DEVELOPMENT_BACKLOG.md), QCD-00 through QCD-23. It maps all 23 canonical R5.1 gap-register entries plus the 12 unmapped standards finding to 24 work packages.
- The backlog is a planning baseline, not blanket implementation authority. Convert each package into a separately bounded developer handoff with dependencies, tests, acceptance and validation gates.
- Existing Future/pending-validation, evidence, construct-validity, reliability and modality constraints remain unchanged. No Ready promotion, runtime assessment/mastery/progression gate activation or capstone assignment is authorised.

### Next delivery focus

1. QCD-00 source provenance and archival review.
2. Plan Wave 1 slices of QCD-01 and QCD-02, plus common/Ukulele/Guitar slices of QCD-06 through QCD-13 and QCD-17 through QCD-23 as required for a complete Wave 1 product.
3. Keep Bass-specific QCD-03/QCD-15 for Wave 2 and Harmonica-specific QCD-04/QCD-05/QCD-14 for Wave 3; do not let later-wave implementation delay Wave 1 unless a shared foundation dependency requires it.
3. Prepare the first developer handoff only after its baseline, scope, dependencies and required approvals are explicit.
4. Keep M6.7 legal/content governance and M6.8/M6.9 song rights/discovery as separate workstreams and dependencies where relevant.

Revision 4.4 adds the M3.5 assessment audit and competency development portfolio. It does not change M6 readiness (**NOT_READY**) or authorise production operations, rights clearance, code changes or progression activation.


## Instrument delivery and subscription strategy — Product Owner decision 17 December 2026

The previous equal-priority/in-parallel instrument delivery assumption is superseded. QCoach will deliver instrument-specific end-to-end product experiences in three sequential waves:

1. **Wave 1 — Ukulele + Guitar:** first complete product and first instrument launch.
2. **Wave 2 — Piano + Bass:** begin after Wave 1 acceptance.
3. **Wave 3 — Harmonium + Harmonica:** begin after Wave 2 acceptance.

The six-instrument product vision, canonical competency framework and shared six-instrument-capable architecture remain intact. Shared platform foundations are built once; instrument-specific curriculum, content, assessment and release readiness are sequenced by wave. Do not imply that all six instruments are being developed concurrently.

The paid offer direction also changes. Retain Free and replace the former single all-instrument paid plan with **Plus Single** (one selected instrument), **Plus Duo** (two selected instruments) and **Plus All Instruments** (all six). Plan names are working labels. Prices, billing intervals, instrument-switching/proration rules and exact All Instruments activation timing remain open. Architect recommendation: do not sell an all-six promise until all six instruments are released and supportable.

Controlling records:
- [Product Owner Decision Record](docs/PRODUCT_OWNER_DECISION_2026-12-17_INSTRUMENT_ROLLOUT_AND_SUBSCRIPTION_TIERS.md)
- [Commercial Model & Instrument Entitlements](docs/COMMERCIAL_MODEL_AND_INSTRUMENT_ENTITLEMENTS.md)
- [Wave-sequenced Competency Development Backlog](docs/m3.5/COMPETENCY_DEVELOPMENT_BACKLOG.md)

This is strategy and planning only. It does not approve prices, payment-provider selection, live billing, instrument release, Ready promotion, assessment activation or progression gates. Existing legal, privacy, security, rights and operational gates remain controlling.

### Revision 4.5 — 17 December 2026

Records the Product Owner's phased instrument rollout and tiered instrument-count subscription strategy. Supersedes equal-priority delivery and the single all-instrument paid subscription concept. No live commerce or production entitlement activation is authorised.


## Wave 1 approval and immediate next action — 17 December 2026

The Product Owner approved the Wave 1 Ukulele + Guitar delivery plan and its sequence. The immediate assignment is W1.0, a read-only baseline and readiness audit. Follow-on sequence: W1.1 shared foundations/provenance; W1.2 assessment validity/audio reliability; W1.3 curriculum/pathways; W1.4 product integration; W1.5 UAT/release candidate; W1.6 commercial readiness and separate release decision.

- [Product Owner approval record](docs/PRODUCT_OWNER_APPROVAL_2026-12-17_WAVE_1.md)
- [Wave 1 delivery plan](docs/wave-1/WAVE_1_DELIVERY_PLAN.md)
- [W1.0 developer kit](docs/wave-1/W1_0_DEVELOPER_KIT.md)

W1.0 is read-only and must not modify source, schemas, data, progression, rights or production services. The developer must fetch current `main`, record its exact HEAD and return a source-grounded audit. No Wave 2/3 instrument-specific implementation is in scope.


## Wave 1 W1.0 status — 17 December 2026

- **W1.0:** Audit return received and accepted with conditions as a read-only audit deliverable. Architect disposition: [W1.0 QA disposition](docs/wave-1/W1_0_ARCHITECT_QA_DISPOSITION_R1.md).
- **Wave 1 release status:** NOT_READY. No G1–G10 gate is passed by the W1.0 audit.
- **Next approval checkpoint:** Product Owner decision required before W1.1 developer work begins. W1.1 must begin with reproducible clean-clone verification and controlled repository-hygiene resolution; do not infer permission to modify repository contents from this audit acceptance.
- **Preserved constraints:** zero Ready promotion; no assessment/mastery/progression activation; physical T0 remains exploratory/non-calibrated; rights and arrangement status remain unverified until evidenced; M6 remains NOT_READY; no live billing or production activation.


## W1.1 — approved and ready for developer execution

- **Approval:** `docs/PRODUCT_OWNER_APPROVAL_2026-12-17_W1_1.md`.
- **Developer kit:** `docs/wave-1/W1_1_DEVELOPER_KIT.md`.
- **Sequence:** clean-clone/repository hygiene → QCD-00 provenance → shared metadata/schema → Ukulele/Guitar competency traceability and validators → QCD-23 review-only mapping proposals.
- **Control:** gated checkpoints; stop on blocking failures; developer has no GitHub write authority; Architect independently reviews the return.
- **Boundaries:** no assessment/progression activation, Ready promotion, capstone assignment, physical T0/CAL-01 execution, rights clearance, production changes, billing, public release, W1.2 or Wave 2/3 content work.

W1.1 approval is not Wave 1 release acceptance. Wave 1 remains NOT_READY; G1–G10 are not passed by W1.0 or by authorising W1.1.


## Musical content production governance — 17 December 2026

For every approved milestone that requires musical or instructional content, the Architect researches, designs, supplies and validates the content pack; the developer performs faithful technical integration and implementation QA. The governing policy, required content-pack structure, provenance/rights distinctions and developer handoff rules are documented in [Musical Content Production & Developer Integration Governance](docs/CONTENT_PRODUCTION_AND_DEVELOPER_INTEGRATION_GOVERNANCE.md). W1.1 remains outside musical-content production scope.


## W1.1 R2 — Architect QA disposition — 17 December 2026

W1.1 R2 is **ACCEPTED WITH CONDITIONS**. See [W1.1 R2 Architect QA Disposition](docs/wave-1/W1_1_ARCHITECT_QA_DISPOSITION_R2.md). WP-A, WP-B and WP-C corrections are accepted; developer-reported 329/329 Node tests are not represented as Architect-rerun. The Product Owner authorised publication. WP1 malformed-entry relocation is on `main` with original Git blob SHA preserved, but the remaining source/pack/test payload is not published due to a GitHub file-transfer limitation in the available connector/runtime. Do not treat W1.1 implementation publication as complete. W1.1 does not pass Wave 1 G1–G10. QCD-23 proposals remain review-only. W1.2 preparation kit is published at [W1.2 Developer Kit](docs/wave-1/W1_2_DEVELOPER_KIT.md), Revision 0.9, preparation only; implementation is not authorised.


## W1.1 R2 implementation publication verified — 17 December 2026

All ten original W1.1 R2 changed files are now present on GitHub `main`; Architect fetched each path and confirmed exact Git blob SHA matches to the accepted R2 payload. Latest publication commit: `04b510ca643ca58ba523cbcfec24098c73defa07`. W1.2 Developer Kit Revision 0.9 is published as preparation only. W1.2 implementation remains unstarted and awaits explicit Product Owner approval. Fresh remote clone and independent Architect full-suite rerun remain outstanding. W1.1 remains ACCEPT WITH CONDITIONS; Wave 1 remains NOT_READY and G1–G10 are not passed. QCD-23 remains review-only.


## W1.2 implementation authorised — 17 December 2026

W1.2 implementation is authorised under `docs/wave-1/W1_2_DEVELOPER_KIT.md` Revision 1.0 and approval record `docs/wave-1/PRODUCT_OWNER_APPROVAL_W1_2_2026-12-17.md`. W1.1 R2 payload publication is verified at commit `04b510ca643ca58ba523cbcfec24098c73defa07`; all ten original changed files match their expected Git blob SHA values. Developer entry gate requires current-main fetch, clean clone/checkout, exact baseline verification and W1.1 validation before edits. Developer returns ZIP only. W1.2 authorisation is not Wave 1 release acceptance; Wave 1 remains NOT_READY.


---

## Latest status addendum — 29 December 2026

This addendum supersedes earlier roadmap statements that W1.2 implementation had not started or that R11 was still awaiting the persistence architecture decision.

- **W1.2 R11:** accepted with qualification as the interim fail-closed client implementation. Developer reports 84/84 repository test files passed; Architect must preserve the distinction between developer-reported and independently rerun evidence.
- **R11 return SHA-256:** `32f7f1ba13e2cd587c50b1e68276bec94c67f4cb164504f61e48d199326155bf`. Its cumulative source overlay is published on GitHub `main` at commit `9e8a0511ae1175d935c5191f84fa5641603b2d91`; see the later publication verification below.
- **DEC-R11-01:** Product Owner approved server-backed attestation (Option B) as the target durable evidence architecture.
- **Authentication rule:** only assessments completed while the learner is already signed in may contribute to durable mastery. Guest attempts are not retroactively transferred after login.
- **Submission rule:** direct online submission only; no offline queue/background sync. Failed submission means no durable mastery credit and a clear “not saved” learner message.
- **Next workstream:** W1.2-SBA architecture discovery and security design only. No backend implementation or production Supabase operation is authorised.
- **Programme status:** Wave 1 remains **NOT_READY**; M6 remains **NOT_READY**. Physical T0/CAL-01 and all other release gates remain separate.

See `docs/wave-1/README.md`, `docs/wave-1/W1_2_R11_ARCHITECT_QA_DISPOSITION.md`, `docs/wave-1/PRODUCT_OWNER_DECISION_DEC_R11_01_SERVER_BACKED_ATTESTATION.md`, and `docs/wave-1/W1_2_SBA_ARCHITECTURE_DESIGN_BRIEF.md`.


## R11 publication and commercial launch transition — 29 December 2026

R11 cumulative source/test overlay is published on GitHub `main` at `9e8a0511ae1175d935c5191f84fa5641603b2d91`: 36 source/test files, original return archive and 36-entry SHA-256 manifest (38 paths total). The local upload ZIP passed CRC and manifest validation; all source paths and the manifest are present on GitHub. No GitHub Actions runs/status checks were returned. Developer-reported 84/84 test files PASS is not an independent Architect rerun.

**Next objective:** complete and commercially launch Wave 1 Ukulele + Guitar V1, then continue Wave 2 Piano/Bass and Wave 3 Harmonium/Harmonica. Follow W1.2-SBA design, W1.3 curriculum/pathways, W1.4 product integration, W1.5 UAT/release candidate and W1.6 commercial readiness. Coordinate M3 audit, M6.7 legal, M6.8 copyright, M6.9 song verification, T0 beta operations and M7.0 controlled commerce/launch. No one workstream automatically authorises release.

See `docs/ARCHITECT_TRANSITION_HANDOFF_COMMERCIAL_LAUNCH_2026-12-29.md`.

## W1.2-SBA Implementation R1 Update (2026-12-30)

- **Baseline Commit Verified (Read-Only):** `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f` (`2026-12-29T10:30:54Z`).
- **Status Separation:** **Implemented Locally** (WP0–WP6 complete) | **Tested Locally** (`10/10` local QA steps PASS on disposable PostgreSQL 15.20, Python 3.11.2, Node v18.20.4 + `7/7` `qcoach_core_001_phase1_and_deletion.test.js` + `4/4` `w1_2_r11_browser_origin_and_persistence.test.js`) | **Hosted Staging / Production:** **NOT PERFORMED** (prohibited under local implementation work order).
- **Approved PO Decisions Implemented (`DEC-SBA-01..10`):** Frozen Option B six-wrapper surface (`public.sba_rpc_*`), `sba_internal` excluded from PostgREST, `DEC-SBA-02` Option B (distinct UTC calendar day only; 30-min idle rule superseded), 15m TTL (`DEC-SBA-03`), 3,000 ms weak signal (`DEC-SBA-04`), admin-only atomic cycle-free supersession (`DEC-SBA-05`), 10/20/10 per-user per-UTC-minute rate limits (`DEC-SBA-06`), keyed HMAC-SHA256 purge audit with Vault/KMS lookup and fail-closed `55000` (`DEC-SBA-07`), 24h expired-unconsumed session cleanup grace (`DEC-SBA-08`), and `src/core/account-deletion.js` `QCoach.auth` fix (`DEC-SBA-10`).
- **R3 Correction Status (`2026-12-30`):** Resolved all 18 R3 Architect acceptance items (`R3-01`–`R3-18`) while preserving R2 `C-01`–`C-16`: wired concrete authenticated `public.sba_create_deletion_request` RPC adapter + reload persistence/reconciliation into `src/core/account-deletion.js` and `src/app/bootstrap.js`, implemented authoritative `sba_account_access_blocks` + `auth.sessions` revocation + fail-closed `42501 ACCOUNT_ACCESS_BLOCKED` triggers/RLS/API guards (verified by failure-injection), replaced caller-supplied approval with non-spoofable authenticated `aal2` `public.sba_submit_deletion_approval` + `assessment-deletion-approve` Edge Function (zero `service_role` approval privilege), implemented cryptographic operator MFA attestation verification + `scripts/operator_sba_deletion_runner.mjs` (`PGUSER=sba_privacy_runner -> SET LOCAL ROLE sba_privacy_ops`), and implemented operator-controlled `sba_internal.operator_delete_user_identity` with purge-audit-first gating and partial-failure reconciliation (`14/14` local QA steps including live end-to-end `E2E-DEC-SBA-11A` + both repo regression suites PASS on PG 15.20 / Node v18.20.4). Option B worker remains NOT selected and ABSENT.
- **Remaining Open Gates (`Wave 1 = NOT_READY`):** PostgreSQL 17 parity (**NOT RUN** locally — VM has PG 15.20), native Deno `deno check`/`deno test` (**NOT RUN** locally — `deno` not installed), Counsel/Privacy & Security/Ops sign-offs for `DEC-SBA-07`/`08`, remaining `DEC-SBA-09` read-only PostgREST/custom-role/Vault audit checks, hosted staging/production (**NOT PERFORMED**), and separate Product Owner staging deployment authorisation.
## Historical W1.2-SBA R6 Closure Status — superseded by R7 (30 December 2026)

> Historical R6 status only. This pending-review disposition was superseded by the R7 Architect acceptance recorded in `implementation/W1_2_SBA_ARCHITECT_ACCEPTANCE_R7.md`. See the current R7 status section/addendum later in this document.

- **Package:** `QCoach_W1_2_SBA_Implementation_Return_R6_2026-12-30.zip` (read-only baseline `Tortoi-ship-it/qcoach-studio` `main` `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`).
- **Authority Distinction:** All R6 closure artifacts and local QA results are **developer implementation claims**; independent Architect review and acceptance remain **PENDING**.
- **R6 Closure Deliverables Implemented:**
  - Machine-readable access-surface fixture (`tests/fixtures/access_surface_inventory.json`) and live PostgreSQL catalog audit (`supabase/tests/w1_2_sba_r6_catalog_inventory_audit.sql`), which caught and closed a real MIG-05 gap by adding `RESTRICTIVE` policy `p_sba_restrictive_block_access` to `assessment_task_catalog` and `assessment_evidence_supersessions` in MIG-06 (`R6-10` PASS on PG 15.20).
  - Expanded `tests/external_runtime/w1_2_sba_local_supabase_auth_integration.test.mjs` to exercise all 29 protected tables, all 9 wrapped RPCs, all 6 Edge Functions, and real GoTrue TOTP MFA (`aal1 -> aal2` via RFC 6238 TOTP) + full 8-case admin approval Edge HTTP matrix (`R6-01`–`R6-06`).
  - Pinned disposable CI workflow (`.github/workflows/w1_2_sba_external_runtime_matrix.yml`: Supabase CLI `2.22.6`, Deno `v2.1.4`, Node `18.20.4`, zero hosted refs/secrets verified by static scan `R6-12`, `if: always()` artifact upload & `supabase stop --no-backup`) plus clean-start local runner `scripts/run_w1_2_sba_external_runtime_ci.sh`.
- **Local QA (`15 PASS / 0 FAIL / 10 EXTERNAL GATES NOT RUN`):** Executed on Node `v18.20.4`, PostgreSQL `15.20`, and headless Chromium (controlled fake Supabase client).
- **Open External Runtime & Provider Gates (`NOT RUN` in VM):** `R6-01`–`R6-08` (real GoTrue/PostgREST/MFA/Deno Edge HTTP — `docker`, `supabase` CLI, and `deno` absent), `R6-09` (PostgreSQL `17.12` parity — `postgresql-17` absent), `R6-11` execution (read-only GitHub + no local Docker), plus external provider dependencies `R5-02` (enterprise IdP/bastion) and `R5-10` (live DSAR email bridge).
- **Developer Self-QC Declaration:** `NOT READY — one or more Critical criteria failed or remain untested` (see `implementation/R6_DEVELOPER_SELF_QC_REPORT.md` and `implementation/R6_REQUIREMENT_TRACEABILITY_MATRIX.md`).
- **Launch Gate:** `Wave 1 = NOT_READY`. Zero GitHub writes and zero hosted Supabase mutations performed.


## W1.2-SBA R7 engineering closure — 30 December 2026

**R7 disposition: ARCHITECT ACCEPTED FOR PUBLICATION.** The R6 correction scope is closed; no R8 developer revision is requested. R7 corrects the expired-JWT and exact HTTP-status matrix, catalog RLS-enabled audit, inventory path traceability, and append-only migration history (MIG-07 `20261230120600`). The full changed-files return is packaged for Product Owner publication.

**Evidence qualification:** Developer local QA reports 16/16 pass on PostgreSQL 15.20, Node 18.20.4 and Chromium. Architect independently reran 14 tests across the two core Node suites (9/9 and 5/5) and checked external test syntax. Full local-suite independent reproduction was not possible in the review environment. Real GoTrue/PostgREST/Edge HTTP integration, native Deno and PostgreSQL 17.12 parity remain NOT RUN.

**Still open:** real enterprise IdP/bastion provider (`R5-02`), live DSAR notification bridge (`R5-10`), Counsel/Privacy and Security/Ops approvals for retention/deletion controls, and the external-runtime execution matrix. Hosted staging/production is not authorised. GitHub publication is pending Product Owner action. Wave 1 remains **NOT_READY**.

Controlling evidence: `R7_IMPLEMENTATION_REPORT.md`, `R7_ACCEPTANCE_MATRIX_RESULTS.md`, `R7_REQUIREMENT_TRACEABILITY_MATRIX.md`, `R7_CHANGED_FILES.md`, and `implementation/W1_2_SBA_ARCHITECT_ACCEPTANCE_R7.md`.


## W1.2-SBA R8 Publication Update — 31 December 2026

**Architect disposition:** R8 consumer deletion remediation accepted for GitHub publication. This is not Wave 1 release acceptance.

The accepted R8 return includes fail-closed Supabase Auth identity deletion verification, executable consumer deletion acceptance suites, and forward-only MIG-09 post-completion pseudonymisation. MIG-09 backfills hashes, scrubs raw UUIDs from historical completed deletion requests and corresponding completed access-block records, and enforces that completed requests have no raw `user_id`. Pending/reconciliation-required identifiers remain only while operationally necessary.

**Developer-reported local evidence:** consumer Node tests 21/21; consumer PostgreSQL assertions 124/124; MIG-09 historical scrub assertions 51/51; local QA runner 18/18 steps. These are supported by the return's raw logs; the architect did not independently reproduce every database/runtime test.

**Still open / not run:** PostgreSQL 17.12 parity, native Deno runtime, disposable Supabase/GoTrue/PostgREST/Edge HTTP matrix and GitHub workflow dispatch remain NOT RUN. Counsel/Privacy retention and pseudonymisation approval and Security/Ops approval remain OPEN. SHA-256 pseudonyms are pseudonymous data, not proof of anonymisation.

**Governance:** hosted Supabase migrations, Edge Function deployment, secret provisioning and staging/production operations remain NOT AUTHORISED. Wave 1 remains **NOT_READY**.


## W1.2-SBA R8 publication — 31 December 2026

R8 consumer self-service deletion implementation and evidence are published on GitHub `main` at `3ebc06cd137327fc397793484080413c56f9fd3c`. The 48-path overlay includes source, migrations, tests, migration fixtures, reports and raw logs. Developer-reported evidence is consumer Node 21/21, consumer PostgreSQL 124/124, MIG-09 historical scrub 51/51 and local QA 19/19. These are not independent Architect rerun results.

External runtime gates (PostgreSQL 17.12, native Deno, disposable Supabase/GoTrue/PostgREST/Edge HTTP and workflow dispatch) remain NOT RUN. Counsel/Privacy retention and pseudonymisation and Security/Ops approvals remain OPEN. R5-02 and R5-10 are retired from the normal consumer self-service path. Hosted Supabase operations remain NOT AUTHORISED. Wave 1 remains NOT_READY.

**Recommended immediate handover:** transition to a new architect now that R8 is published and the current-main documentation has been reconciled. The incoming architect's first assignment is a source-grounded R8 repository audit and external-runtime validation plan—not a new feature milestone or hosted deployment.


## W1.2-SBA R8.1 closeout (31 December 2026)

R8 consumer self-service deletion is accepted for GitHub publication. R8.1 addresses validation infrastructure and stale operational documentation. The external-runtime workflow was absent from current main and is being added; workflow publication is not a passing test result. PostgreSQL 17.12 parity, native Deno, disposable Supabase/GoTrue/PostgREST/Edge HTTP integration and MIG-09 historical upgrade testing on PG17.12 remain NOT RUN until evidence is produced. Counsel/Privacy and Security/Ops approvals remain OPEN. R5-02/R5-10 are retired from the normal consumer path. Hosted operations are NOT AUTHORISED; Wave 1 remains NOT_READY.
