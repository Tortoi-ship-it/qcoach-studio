# QCoach Studio



## Current W1.2-SBA status — 31 December 2026

- **R8 consumer self-service deletion remediation is accepted and published on GitHub `main`.** Publication commit: `3ebc06cd137327fc397793484080413c56f9fd3c`.
- The published implementation includes fail-closed Auth identity deletion verification, executable consumer deletion tests, MIG-09 historical completed-record identifier scrubbing, and corresponding test fixtures and evidence logs.
- Developer-reported local evidence: consumer Node 21/21, consumer PostgreSQL 124/124, MIG-09 historical scrub 51/51, local QA 19/19. These are developer-executed results; do not describe them as independently rerun.
- PostgreSQL 17.12 parity, native Deno, disposable Supabase/GoTrue/PostgREST/Edge HTTP matrix and GitHub Actions workflow execution remain **NOT RUN**.
- Counsel/Privacy retention and pseudonymisation approval and Security/Ops approval remain **OPEN**. R5-02 enterprise IdP/bastion and R5-10 external DSAR bridge are retired from the normal consumer self-service path, not active consumer blockers.
- Hosted Supabase migrations, Edge Function deployment, secret provisioning and staging/production operations remain **NOT AUTHORISED**. **Wave 1 remains NOT_READY.**
- See `implementation/W1_2_SBA_R8_PUBLICATION_STATUS.md`, `implementation/W1_2_SBA_IMPLEMENTATION_REPORT.md` and `implementation/W1_2_SBA_UNRESOLVED_GATES.md`.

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


## W1.2-SBA R8 Publication Update — 31 December 2026

**Architect disposition:** R8 consumer deletion remediation accepted for GitHub publication. This is not Wave 1 release acceptance.

The accepted R8 return includes fail-closed Supabase Auth identity deletion verification, executable consumer deletion acceptance suites, and forward-only MIG-09 post-completion pseudonymisation. MIG-09 backfills hashes, scrubs raw UUIDs from historical completed deletion requests and corresponding completed access-block records, and enforces that completed requests have no raw `user_id`. Pending/reconciliation-required identifiers remain only while operationally necessary.

**Developer-reported local evidence:** consumer Node tests 21/21; consumer PostgreSQL assertions 124/124; MIG-09 historical scrub assertions 51/51; local QA runner 18/18 steps. These are supported by the return's raw logs; the architect did not independently reproduce every database/runtime test.

**Still open / not run:** PostgreSQL 17.12 parity, native Deno runtime, disposable Supabase/GoTrue/PostgREST/Edge HTTP matrix and GitHub workflow dispatch remain NOT RUN. Counsel/Privacy retention and pseudonymisation approval and Security/Ops approval remain OPEN. SHA-256 pseudonyms are pseudonymous data, not proof of anonymisation.

**Governance:** hosted Supabase migrations, Edge Function deployment, secret provisioning and staging/production operations remain NOT AUTHORISED. Wave 1 remains **NOT_READY**.


## W1.2-SBA R8.1 — independent validation and current gates (31 December 2026)

R8 implementation publication is preserved. R8.1 is a validation-infrastructure and documentation-remediation activity, not a new feature release. The referenced external-runtime workflow was absent from the current `main` tree and is being added. PostgreSQL 17.12 parity, native Deno checks/tests, disposable local Supabase/GoTrue/PostgREST/Edge HTTP integration and MIG-09 historical upgrade validation on PG17.12 remain NOT RUN until real evidence is produced. Counsel/Privacy retention and pseudonymisation approval and Security/Ops approval remain OPEN. R5-02 enterprise IdP/bastion and R5-10 external DSAR bridge are retired from the normal consumer self-service path. Hosted operations are NOT AUTHORISED; Wave 1 remains **NOT_READY**. See the R8.1 audit, runtime validation plan and R8 runbook under `implementation/`.
