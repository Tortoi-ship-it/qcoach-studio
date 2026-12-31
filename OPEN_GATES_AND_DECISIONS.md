# QCoach Studio — Open Gates & Approved Decisions

**Register revision:** 3.6  
**Prepared:** 31 December 2026  
**Latest milestone publication:** M6.6; W1.2-SBA R8 implementation published on GitHub `main`  
**Programme status:** **NOT_READY**  
**R11 source publication baseline:** `9e8a0511ae1175d935c5191f84fa5641603b2d91`; fetch current `main` before action.

## 1. Product Owner decisions recorded

| Decision | Approved disposition | Boundary |
|---|---|---|
| DEC-M65-AC08 | Option 3: dedicated server-owned `public.account_onboarding_status` plus narrowly scoped `SECURITY DEFINER` RPC writer | Design direction only; detailed security/privacy design required; no migration or production implementation authorised |
| Legacy accounts | `no_backfill` | Existing accounts fail closed until required steps are completed |
| Re-onboarding | `reset_current` | Preserve completion history; reset current completion |
| Required onboarding steps | `all_three` | Explicit instrument confirmation, 18+ declaration, applicable policy acceptance |
| DEC-M66-01 | M6 programme `NOT_READY` | Until outstanding gates close |
| DEC-M66-02 | Account-deletion inventory/wording correction approved | Privacy review of resulting language remains required |
| DEC-M66-03 | Correct three stale README-dependent tests and regenerate checksum manifests | Preserve historical test intent; do not delete/disable tests |
| DEC-M66-04 | Retention TTLs remain open | Counsel/Privacy and Security/Ops approval required; no technical defaults approved |

The server, not the caller, determines active `onboarding_version` and `policy_version`. A self-declared 18+ value is not age verification. An RPC invocation does not prove a user viewed a walkthrough or legally accepted terms unless separate authoritative records capture those facts. Account-linked user IDs are pseudonymous personal data, not anonymous/zero-PII.

## 2. M6.4 operational gates

| ID | Gate | Owner | Status |
|---|---|---|---|
| G-64-01 | Product Owner UAT for M6.4 R4 | Product Owner | Open |
| G-64-02 | Audit-log retention TTL and DSAR treatment for `analytics_governance_audit_log.actor_user_id` | Counsel / Privacy | Open |
| G-64-03 | `analytics_disclosure_ledger` retention and authorised reset governance | Privacy / Operations | Open |
| G-64-04 | Production IAM privilege separation and least-privilege reporting roles | Security / Operations | Open |
| G-64-05 | Trusted server-side reporting consumer/deployment review | Architect / Security / Operations | Open |
| G-64-06 | Live migration/RPC grants | Product Owner + required reviewers | Not authorised |
| G-64-07 | `pg_cron` registration and scheduler activation | Product Owner + Operations | Not authorised |
| G-64-08 | Production cohort reporting activation | Product Owner + required reviewers | Not authorised |

## 3. Other inherited gates

- M6.1 live retention scheduler registration and execution verification.
- M6.2 Product Owner UAT.
- M6.3 Product Owner UAT and cloud-ingestion qualification.
- M6.5 AC-08 implementation remains separate from the approved design direction.
- Account-deletion correction requires Privacy review.
- M6.6 regression/checksum corrections must be verified on the uploaded resulting tree.
- PostgreSQL/pgTAP and Chromium tests were not independently rerun in the M6.6 return review.

## 4. M6.6 analytics qualifications

The 40-metric catalogue records 12 supported, 19 supported with limitations, 7 unsupported, 1 not verified and 1 not implemented. Unsupported subscription conversion, revenue, churn, causal experiment uplift and definitive abandonment claims must not be represented as measured outcomes. Local previews are not trusted server-side reporting. `k=10` is a disclosure control, not anonymisation or differential privacy.

## 5. Decisions still required

- Counsel/Privacy and Security/Ops: retention TTLs and related audit/DSAR controls.
- Privacy/Ops: disclosure-ledger retention/reset governance.
- Security/Ops: production IAM and trusted reporting consumer.
- Product Owner: UAT dispositions and separate authorisation for any live production operation.
- AC-08: detailed security/privacy design review before any implementation approval.

No live Supabase migration, grants, scheduler activation, production reporting, payment/billing, new paid service, data-collection expansion or app-store release is authorised by this register.


## 6. M3.5J approved curriculum decisions — 9 December 2026

The Product Owner approved DEC-M3.5J-01 through DEC-M3.5J-26. See `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv` and `docs/m3.5/M3_5J_ARCHITECT_DISPOSITION.md`.

Key boundaries: 105 enumerated competency IDs remain the working inventory (41 common + 64 instrument-specific); no silent merge/removal/renumbering. Essentiality means necessary for the next-level musical role. Progression is introduced → practised → demonstrated. Evidence rules are competency-specific. Capstone readiness requires valid evidence for every essential competency; targeted remediation precedes full retake. Practice and gamification do not establish mastery. Instrument profiles remain independent; common evidence transfers only when genuinely equivalent. Placement remains Levels 1–5. Coach personalisation cannot alter deterministic mastery. Only explicitly approved Ready competencies may become mandatory.

## 7. M3 publication and validation gates

- M3.3C.1-R1 accepted source return is not verified as committed to main; reconcile package/source before claiming publication.
- M3.4 findings require reconciliation against accepted M3.3 implementation.
- M3.5J does not activate competencies, approve mandatory gates/capstone prerequisites or authorise source-code implementation.
- T0 physical-device/audio reliability validation remains outstanding; DEC-M3-04 provisional thresholds remain unchanged pending validation.
- Song rights/arrangement clearance remains governed by M6.7/M6.8/M6.9.
- All M6.6 legal, privacy, retention, migration, IAM, trusted-reporting, UAT and production-activation gates remain open as previously recorded.

## 8. FW-01 CAL-01 and physical T0 gates — 17 December 2026

### 8.1 Approved physical T0 Product Owner decisions (10 December 2026)

| Decision | Approved option | Approved position |
|---|---|---|
| DEC-T0-PHYS-01 | Option B | Limited feasibility pilot first; do not run the full 31,320-trial programme. |
| DEC-T0-PHYS-02 | Option B | Keep all proposed statistical thresholds unapproved; descriptive metrics only. |
| DEC-T0-PHYS-03 | Option B | Non-calibrated exploratory testing with available devices/equipment is authorised; defer calibrated acoustic claims. |
| DEC-T0-PHYS-04 | Option B | Keep production microphone calibration profile creation blocked pending a separate approved calibration method. |

Authoritative record: `FW01_Physical_T0_Preflight_Pack_v0_2/07_PRODUCT_OWNER_APPROVAL_RECORD.md`, included in the architect handoff reference files.

### 8.2 Execution gates still open

| ID | Gate | Owner | Status |
|---|---|---|---|
| CAL01-UAT-01 | Physical UAT on Redmi Note 15 Pro+ 5G / Chrome | Product Owner | Open / not run |
| CAL01-UAT-02 | Physical UAT on Lenovo ThinkPad X13 Gen 5 / Chrome | Product Owner | Open / not run |
| FW01-T0-PHYS-PILOT-01 | Execute the authorised limited exploratory feasibility pilot and record descriptive results | Architect + Product Owner/operator | Authorised; not yet run |
| FW02-HARMONICA-01 | Resolve octave/reference-note conflict before enabling CAL-01 for Harmonica | Architect + Product Owner | Open |

The 29-target inventory, 522 matrix cells and 31,320 planned trials are planning dimensions; the full matrix is not authorised. The approved pilot is exploratory engineering evidence, not calibrated acoustic evidence. Record unavailable measurements as `NOT_MEASURED`; do not infer SPL/SNR tiers. No production calibration profile, threshold, DSP or assessment change is authorised.


## 9. M3.5 assessment and curriculum decisions — 17 December 2026

### 9.1 Completed Product Owner decisions

- FW-07 DEC-01 through DEC-06 dispositions are recorded in `docs/m3.5/FW_07_PRODUCT_OWNER_DECISION_PACK.md`.
- FW-07 DEC-05 batch approvals B01 through B07 are complete: 105/105 competency mappings ratified.
- Exact approved scope is role, introduced/practised-from/demonstrated-by levels and candidate assessment modality. Capstone contribution remains unassigned for all 105. The batch register records `implementation_authorised=NO` for every batch.

### 9.2 Open evidence/development gates

- 12 Grade 1/Grade 6 standards remain without demonstrated-by-grade competency mapping; DEC-02 requires explicit mapping, with no progression gate or capstone requirement until validated and separately approved.
- 16 modality exceptions remain unassessed/Future until valid methods are designed and validated.
- All 12 rubric families remain provisional heuristics pending T0 physical-device calibration and empirical reliability evidence.
- 23 canonical source gap-register entries remain mapped to the controlled QCD backlog; source status values remain in the canonical register and must not be silently changed.
- 221 catalogue songs remain arrangement_unverified; rights clearance remains separate under M6.8/M6.9.
- All Future/pending-validation maturity and eligibility restrictions remain in force. No Ready promotion, assessment activation, mastery/progression gate or capstone assignment is authorised by batch ratification.

### 9.3 Development plan reference

The [M3.5 directory index](docs/m3.5/README.md) links the [Assessment Audit & Decision Record](docs/m3.5/ASSESSMENT_AUDIT_AND_DECISION_RECORD.md), [Competency Development Backlog](docs/m3.5/COMPETENCY_DEVELOPMENT_BACKLOG.md), decision pack, batch register, [105-row Competency Decision Overlay](docs/m3.5/FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv), seven batch reviews and canonical R5.1 evidence. The QCD backlog is planning only; each implementation package requires a separately approved developer handoff and validation/acceptance evidence.


## 10. Product Owner decisions — phased instrument rollout and tiered subscriptions (17 December 2026)

### 10.1 Approved strategic direction

- **DEC-IR-01:** instrument-specific end-to-end development is sequenced in three waves: Wave 1 Ukulele + Guitar; Wave 2 Piano + Bass; Wave 3 Harmonium + Harmonica. Wave 2 begins after Wave 1 acceptance; Wave 3 begins after Wave 2 acceptance.
- **DEC-IR-02:** the long-term product vision remains six instruments. The 105 approved competency mappings and their maturity/evidence/modality restrictions remain intact. Shared platform foundations are built once; instrument-specific delivery is phased.
- **DEC-COM-01:** replace the former single all-six paid subscription with Free + Plus Single (one selected instrument) + Plus Duo (two selected instruments) + Plus All Instruments (all six). Tier names are working labels.
- **DEC-COM-02:** subscription architecture must use a versioned plan catalogue and server-authoritative instrument-ID entitlements; a generic client-side paid flag is insufficient.

### 10.2 Open Product Owner/commercial decisions

- Actual prices, billing intervals, regional pricing and final customer-facing tier names.
- Instrument switching frequency/effective date, proration, progress-history behaviour and upgrade/downgrade rules.
- Whether Plus All Instruments becomes purchasable only after all six instruments are released. Architect recommendation: defer sale until all six are released and supportable.
- Treatment of existing tester, complimentary, referral and gift grants under instrument-count entitlements.

No payment provider, checkout, live billing or production entitlement activation is approved by the strategy decision. M7.0 legal, privacy, security, finance, rights, support and launch gates remain mandatory.

### 10.3 Controlling references

- `docs/PRODUCT_OWNER_DECISION_2026-12-17_INSTRUMENT_ROLLOUT_AND_SUBSCRIPTION_TIERS.md`
- `docs/COMMERCIAL_MODEL_AND_INSTRUMENT_ENTITLEMENTS.md`
- `DEVELOPMENT_PLAN.md` Revision 3.5
- `ROADMAP.md` Revision 4.5
- `docs/m3.5/COMPETENCY_DEVELOPMENT_BACKLOG.md` Revision 1.1


## 11. Product Owner approval — Wave 1 delivery plan (17 December 2026)

**Decision:** Approved. Record: `docs/PRODUCT_OWNER_APPROVAL_2026-12-17_WAVE_1.md`.

The Product Owner approved the Wave 1 Ukulele + Guitar delivery sequence and plan, including the W1.0 first assignment and ten acceptance gates. The detailed controlling plan is `docs/wave-1/WAVE_1_DELIVERY_PLAN.md`.

**Immediate authorised scope:** W1.0 read-only baseline/readiness audit only. Developer kit: `docs/wave-1/W1_0_DEVELOPER_KIT.md`. No source modifications, commits, schema/data changes, production operations, rights changes, assessment activation, progression/Ready promotion or billing implementation are authorised.

**Follow-on sequence:** W1.1 shared foundations/provenance; W1.2 assessment validity/audio reliability; W1.3 curriculum/pathways; W1.4 product integration; W1.5 UAT/release candidate; W1.6 commercial readiness and separate release decision. Wave 2 and Wave 3 instrument-specific delivery remain conditional on preceding wave acceptance.

No new pricing, plan-switching, billing, All Instruments activation, physical calibration thresholds or rights decisions are made by this approval.


## 12. W1.0 audit disposition and new Wave 1 gates — 17 December 2026

**W1.0 disposition:** ACCEPT WITH CONDITIONS as a read-only audit deliverable only. See `docs/wave-1/W1_0_ARCHITECT_QA_DISPOSITION_R1.md`. Audited baseline: `d9347029eb1f99b0c9bfeb1816fa387fa01bab48`. Return ZIP SHA-256: `62bd5f323e18b8de77bcc4e06d0678c9dca2fb4ef0aef7f8a2999816cd7f779e`.

### 12.1 Product Owner decision required

- **PO-W1-01:** Approve or decline W1.1 developer handoff. CLOSED — superseded by the explicit W1.1 approval record QCS-PO-2026-12-17-W1.1-01 in Section 13.

### 12.2 W1.0 conditions to carry forward

- Reproduce the reported malformed 335-byte root filename/clean-clone failure from a clean clone, record exact path bytes and error, and only then propose a controlled correction.
- Treat songs as not demonstrated arrangement-verified until positive evidence exists; absence of an arrangement field is not itself a stored `arrangement_unverified` value.
- Preserve developer-vs-Architect test execution provenance; 313/313 Node tests are developer-log evidence, not an Architect rerun.
- Keep all 28 W1 gap-register entries and the stated maturity, modality, T0, rights, M6, privacy/security and commercial restrictions in force.

Wave 1 remains NOT_READY. No G1–G10 gate is passed by W1.0. No Ready promotion, assessment activation, mastery/progression gate, rights clearance, production activation, live billing or public release is authorised.


## 13. Product Owner approval — W1.1 Shared Foundations & Provenance — 17 December 2026

**Decision:** APPROVED. Record: `docs/PRODUCT_OWNER_APPROVAL_2026-12-17_W1_1.md`. Developer kit: `docs/wave-1/W1_1_DEVELOPER_KIT.md`.

Approved gated sequence:
1. Reproduce clean-clone failure and make only an evidence-backed, non-destructive repository-hygiene correction.
2. Complete QCD-00 provenance and checksum inventory.
3. Normalise shared metadata/schema with six-instrument compatibility.
4. Add Ukulele/Guitar competency traceability and validators against the approved FW-07 overlay.
5. Prepare QCD-23 Grade 1/Grade 6 mapping proposals as unapproved review artefacts.

**Open/controlled conditions:** clean-clone exact-path/error evidence; source/blob preservation; provenance completeness; six-instrument compatibility; competency IDs and maturity/modality boundaries; no Ready promotion; QCD-23 proposals remain unapproved. W1.1 must stop at a blocking checkpoint failure.

This approval does not authorise assessment/scoring/mastery/progression activation, capstone assignment, physical T0/CAL-01 execution, rights clearance, production database/Supabase operations, billing, public release, W1.2 or Wave 2/3 instrument-specific work. Wave 1 remains NOT_READY and G1–G10 remain unpassed.


## 8. W1.1 R2 QA and remaining approval checkpoints — 17 December 2026

- W1.1 R2 developer return is **ACCEPTED WITH CONDITIONS**; see `docs/wave-1/W1_1_ARCHITECT_QA_DISPOSITION_R2.md`.
- Explicit Product Owner authorisation remains required before the Architect commits the accepted W1.1 source/pack/test implementation payload to `main`.
- QCD-23: all 12 Grade 1/Grade 6 mapping proposals remain `PROPOSED_NOT_APPROVED` / `NOT_ACTIVE_REVIEW_ONLY`; Product Owner decision pending.
- W1.2: not authorised; requires its own bounded proposal and Product Owner approval.
- Wave 1 remains NOT_READY; none of G1–G10 is passed by W1.1 acceptance.
- Existing legal, privacy, security, rights, physical T0/CAL-01, assessment, progression, billing, production and release gates remain unchanged.


## W1.1 publication and W1.2 preparation — 17 December 2026

- Product Owner authorised publication of accepted W1.1 R2 implementation on 17 December 2026.
- WP1 malformed-entry relocation is on `main`; the archived file Git blob SHA is exactly `ec2aa94fbd9660d73fdc2b7dd7fa06a37a923670`.
- The remaining R2 source/pack/test payload is not published. Existing similarly named pack files are not the accepted R2 payload: their Git blob SHAs do not match the R2 return manifest, and the two traceability JSON files, validator, validator script and test file are absent. This is a publication blocker, not an acceptance reversal.
- The available GitHub write connector accepts text content but not local ZIP/file-byte inputs; the working container has no outbound GitHub network route. Do not claim complete W1.1 implementation publication or begin W1.2 against an unverified baseline.
- W1.2 preparation kit Revision 0.9: `docs/wave-1/W1_2_DEVELOPER_KIT.md`, published in commit `9924e067dede55fec189a8a644794162a8b5b79e`. It is explicitly NOT AUTHORISED TO START. Its first gate is verification of the complete W1.1 R2 implementation on current `main`.
- Latest checked main at the time of this register update: `9940523eb5a3cb9542196991f70662c749db140c`. Fetch current `main` before any action.


## W1.1 R2 publication verification — 17 December 2026

- All ten original W1.1 R2 changed files are present on GitHub `main`; all ten Git blob SHA values exactly match the accepted R2 payload.
- Latest W1.1 publication commit: `04b510ca643ca58ba523cbcfec24098c73defa07`.
- W1.2 preparation kit Revision 0.9 is present on `main`; this is not implementation or start approval.
- W1.2 implementation remains NOT STARTED and requires explicit Product Owner approval.
- Architect fresh-clone verification of the updated remote and independent full Node suite rerun remain outstanding. Developer-reported 329/329 tests are not Architect-rerun.
- W1.1 disposition remains ACCEPT WITH CONDITIONS. Wave 1 remains NOT_READY; G1–G10 remain unpassed. QCD-23 proposals remain review-only. Existing legal, privacy, security, rights, physical T0/CAL-01, assessment, progression, billing, production and release gates remain unchanged.


## W1.2 approval and active entry gate — 17 December 2026

- W1.2 implementation: **AUTHORISED TO START**, bounded by `docs/wave-1/W1_2_DEVELOPER_KIT.md` Revision 1.0.
- Product Owner approval record: `docs/wave-1/PRODUCT_OWNER_APPROVAL_W1_2_2026-12-17.md`.
- W1.1 R2 payload publication commit: `04b510ca643ca58ba523cbcfec24098c73defa07`; all ten original changed-file Git blob SHA values verified against accepted R2.
- Developer must pass clean-clone/current-main/W1.1 hash and validator entry checks before editing. Any failure blocks W1.2 work.
- Developer return: checksum-complete ZIP only; no commit, push or PR.
- W1.2 approval does not activate assessment, mastery, progression, readiness or capstone gates and does not alter any of the 105 approved competencies.
- QCD-23 12 proposals remain review-only pending Product Owner decision. Wave 1 remains NOT_READY; G1–G10 remain unpassed.
- Legal, privacy, security, rights, physical T0/CAL-01, production, billing, deployment and public-release restrictions remain unchanged.


---

## 9. W1.2 R11 and DEC-R11-01 — 29 December 2026

### DEC-R11-01 — Server-backed assessment attestation

**Decision:** Option B approved as the target architecture for durable assessment evidence, mastery and retention. **Implementation authority: not granted.** The detailed Product Owner decision record is `docs/wave-1/PRODUCT_OWNER_DECISION_DEC_R11_01_SERVER_BACKED_ATTESTATION.md`.

Additional Product Owner clarification:
- Durable mastery eligibility requires the learner to be signed in when the assessment is completed.
- Guest attempts must not be attached retroactively to an account after login.
- Submit directly to the server when online; no offline queue or background sync.
- If the attempt cannot be submitted, it may be lost and must not count as durable mastery evidence. Display a clear not-saved message; local formative feedback may still be shown.
- Authentication is necessary, not sufficient; all existing assessment qualification and mastery rules remain binding.
- Server receipt of a client-reported result is not server verification of musical correctness.

### R11 disposition

R11 is accepted with qualification as the interim fail-closed client implementation. Return SHA-256: `32f7f1ba13e2cd587c50b1e68276bec94c67f4cb164504f61e48d199326155bf`. Developer-reported regression is 84/84 repository test files PASS; Architect independent full-suite rerun is not claimed. R11 source publication is verified on `main` at commit `9e8a0511ae1175d935c5191f84fa5641603b2d91`.

### Open gates

1. W1.2-SBA architecture and security design acceptance.
2. Decide whether server-attested receipt of a client-reported result is sufficient for durable mastery, or whether a trusted server-side evaluator is required. Do not resolve this by silently setting `server_verified`.
3. Privacy/Counsel review of any data transmitted or stored; no audio upload/retention is authorised.
4. Security review of Supabase Auth, ownership, RLS, privileged RPC/Edge Function boundaries and replay/idempotency.
5. Cost/operations review for new backend activity.
6. Separate Product Owner approval for implementation, schema migrations, staging and production operations.
7. Physical T0/CAL-01 and all other Wave 1 G1–G10 gates remain open as previously recorded.

No production migration, grant, scheduler, audio collection, billing, deployment or public release is authorised by DEC-R11-01. M6 and Wave 1 remain NOT_READY.


## 10. R11 publication and commercial launch transition — 29 December 2026

R11 source publication is complete on GitHub `main` at `9e8a0511ae1175d935c5191f84fa5641603b2d91`. The 38-path publication comprises 36 source/test files, original R11 return archive and SHA-256 manifest. The local package passed CRC and all 36 source/test files matched the manifest. GitHub returned no Actions runs/status checks; developer test claims remain developer-reported.

The next objective is a commercially usable Wave 1 Ukulele + Guitar V1, followed by Wave 2 Piano/Bass and Wave 3 Harmonium/Harmonica. W1.2-SBA remains design-only; implementation authority is not granted. W1.3 curriculum/pathways, W1.4 product integration, W1.5 UAT/release candidate and W1.6 commercial readiness are the Wave 1 sequence. M3, M6.7 legal, M6.8 copyright, M6.9 song verification, T0 beta operations and M7.0 commercialisation must be dependency-mapped.

No public launch, payment collection, production entitlement activation, production Supabase change or app-store submission is authorised by source publication. Wave 1 and M6 remain NOT_READY until their distinct gates are evidenced and approved.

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


## 14. W1.2-SBA R7 architect disposition — 30 December 2026

**R7 implementation:** ACCEPTED FOR PUBLICATION. The five R6 engineering findings are closed. No R8 correction round is required. See `implementation/W1_2_SBA_ARCHITECT_ACCEPTANCE_R7.md`.

**Still open / not run:**
- Real local GoTrue/PostgREST/Edge Function HTTP integration and full external-runtime matrix: NOT RUN.
- Native Deno checks/tests and runtime: NOT RUN.
- PostgreSQL 17.12 parity: NOT RUN.
- `R5-02` actual enterprise IdP/bastion provider: OPEN.
- `R5-10` actual DSAR notification bridge: OPEN.
- Counsel/Privacy and Security/Ops approvals for DEC-SBA-07, DEC-SBA-08 and DEC-SBA-11A: OPEN.
- Hosted staging/production: NOT AUTHORISED; requires separate Product Owner approval.

Developer-reported local QA is 16/16 PASS on PostgreSQL 15.20, Node 18.20.4 and Chromium. Architect independently reran the two core Node suites (14/14) and external-runtime test syntax. Full 16-step independent reproduction was not possible in the review environment. See `R7_ACCEPTANCE_MATRIX_RESULTS.md` for per-test provenance.

**Publication instruction:** fetch current GitHub `main`, verify baseline `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`, then apply the consolidated R7 publication package. If `main` has moved, reconcile first. No hosted migration/deployment is authorised by GitHub publication.

**Wave 1 remains NOT_READY.**


## W1.2-SBA R8 Publication Update — 31 December 2026

**Architect disposition:** R8 consumer deletion remediation accepted for GitHub publication. This is not Wave 1 release acceptance.

The accepted R8 return includes fail-closed Supabase Auth identity deletion verification, executable consumer deletion acceptance suites, and forward-only MIG-09 post-completion pseudonymisation. MIG-09 backfills hashes, scrubs raw UUIDs from historical completed deletion requests and corresponding completed access-block records, and enforces that completed requests have no raw `user_id`. Pending/reconciliation-required identifiers remain only while operationally necessary.

**Developer-reported local evidence:** consumer Node tests 21/21; consumer PostgreSQL assertions 124/124; MIG-09 historical scrub assertions 51/51; local QA runner 18/18 steps. These are supported by the return's raw logs; the architect did not independently reproduce every database/runtime test.

**Still open / not run:** PostgreSQL 17.12 parity, native Deno runtime, disposable Supabase/GoTrue/PostgREST/Edge HTTP matrix and GitHub workflow dispatch remain NOT RUN. Counsel/Privacy retention and pseudonymisation approval and Security/Ops approval remain OPEN. SHA-256 pseudonyms are pseudonymous data, not proof of anonymisation.

**Governance:** hosted Supabase migrations, Edge Function deployment, secret provisioning and staging/production operations remain NOT AUTHORISED. Wave 1 remains **NOT_READY**.


## 15. W1.2-SBA R8 current gate reconciliation — 31 December 2026

R8 implementation is published on GitHub `main` at `3ebc06cd137327fc397793484080413c56f9fd3c`. The implementation overlay comprises 48 changed repository paths. Developer-reported evidence is consumer Node 21/21, consumer PostgreSQL 124/124, MIG-09 historical scrub 51/51 and local QA 19/19. These results have not been independently rerun by the Architect.

| Gate | Status |
|---|---|
| PostgreSQL 17.12 parity | NOT RUN |
| Native Deno check/test | NOT RUN |
| Disposable Supabase/GoTrue/PostgREST/Edge HTTP matrix | NOT RUN |
| GitHub Actions workflow dispatch | NOT RUN |
| Counsel/Privacy retention and pseudonymisation approval | OPEN |
| Security/Ops approval | OPEN |
| Hosted Supabase migration, Edge deployment, secrets and staging/production | NOT AUTHORISED |

R5-02 enterprise IdP/bastion and R5-10 external DSAR notification bridge are retired from the normal consumer self-service deletion path. Preserve their historic decisions but do not treat them as active blockers for this simplified path. SHA-256 pseudonyms remain pseudonymous data, not anonymisation.

**Recommended transition:** hand over to a new architect now. The first task is current-main source audit and external-runtime validation planning. R8 publication is not Wave 1 release acceptance or hosted deployment authority; Wave 1 remains NOT_READY.


## W1.2-SBA R8.1 gate reconciliation — 31 December 2026

| Gate | Status | Closure evidence required |
|---|---|---|
| Exact PostgreSQL server 17.12 parity | NOT RUN | Captured SHOW server_version and server_version_num plus full SQL evidence |
| Native Deno checks/tests | NOT RUN | Logs for all seven function checks and both Deno test files |
| Disposable local Supabase/GoTrue/PostgREST/Edge HTTP matrix | NOT RUN | Successful isolated workflow run and redacted result matrix |
| MIG-09 historical pre-seed → migration → assertions on PG17.12 | NOT RUN | Dedicated disposable PG17.12 database evidence; workflow YAML alone does not close it |
| Counsel/Privacy retention and pseudonymisation approval | OPEN | Explicit specialist approval recorded in repository |
| Security/Ops approval | OPEN | Explicit specialist approval recorded in repository |
| Hosted migration/deployment/secrets/staging/production | NOT AUTHORISED | Separate explicit Product Owner authorisation after prerequisite gates |

R5-02 enterprise IdP/bastion and R5-10 external DSAR bridge are retired from the normal consumer self-service deletion path and are not active blockers for it. R8 publication acceptance is not external-runtime closure or release approval. **Wave 1 remains NOT_READY.**
