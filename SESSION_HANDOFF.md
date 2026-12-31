# QCoach Studio — Architect Session Handoff

**Revision:** 6.6  
**Date:** 31 December 2026  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Branch:** `main`  
**Latest verified source publication commit:** `3ebc06cd137327fc397793484080413c56f9fd3c` (subsequent documentation reconciliation commits follow; fetch live `main`)  
**CAL-01 source integration commit:** `1201175df480fef8e6e0cd8a43aeb084cdaa55c9`  
**Parent:** `6c8ad513ee5dbc834eae08e87bda4a7e0f61879d`  
**M6 programme readiness:** **NOT_READY**  
**Overall estimate:** Historical 17 December estimate of approximately 45% to controlled commercial launch and native distribution (40–50% uncertainty band); not recalculated on 29 December and not a current forecast.

## 1. Mandatory first actions

1. Fetch current `main` and verify HEAD; the integration SHA above is not necessarily the latest documentation commit.
2. Read README, DEVELOPMENT_PLAN Revision 3.15, ROADMAP Revision 4.15, PROJECT_MANIFEST Revision 4.15, this file (Revision 6.4), OPEN_GATES_AND_DECISIONS Revision 3.4 and GITHUB_PUBLICATION_GOVERNANCE.
3. Read `docs/PROJECT_STATUS_AND_ESTIMATES_2026-12-29.md` and `docs/ARCHITECT_TRANSITION_HANDOFF_COMMERCIAL_LAUNCH_2026-12-29.md` for current status and launch sequence.
4. Verify CAL-01 integration paths and archived return at commit `1201175df480fef8e6e0cd8a43aeb084cdaa55c9`.
5. Check for newer commits and reconcile before proposing a developer baseline.
6. Product Owner decisions are authoritative; do not infer approvals from equipment availability.

## 2. Current state

QCoach has a substantial working PWA and core learning experience across six instruments. M0–M5.9 are recorded as historical accepted implementation baseline. M6.1–M6.6 have delivered analytics foundations and diagnostics, but M6 remains NOT_READY due to UAT, privacy, retention, security/IAM, trusted reporting and operational gates. The product is not ready for commercial launch or app-store distribution.

CAL-01 is a separate FW-01 workstream, not a new M6 milestone. R1.1 software integration is accepted and published. Physical UAT is not run on Redmi Note 15 Pro+ 5G Chrome or Lenovo ThinkPad X13 Gen 5 Chrome. Harmonica remains unsupported pending FW-02.

FW-01 T0 Toolkit R1.6 is accepted for software lifecycle scope. Physical T0 has not been executed. Preflight v0.2 has been approved for a limited exploratory pilot: DEC-T0-PHYS-01..04 are all Option B. The pilot is authorised but not yet run; collect descriptive metrics only, keep proposed thresholds unapproved, and keep production microphone calibration profile creation blocked. Equipment availability does not expand this approved scope.

## 3. Product Owner decisions to preserve

- M5.8 trend classes: improving, stable, inconsistent, needs_attention, insufficient_evidence; plateau_suspected deferred. Evidence: 4 distinct comparable sessions, 3 elapsed UTC days, 30-day window, latest session no older than 14 days.
- M5 achievements: HYBRID persistence; guest local, signed-in account ledger, server validation where required.
- M6.6: DEC-M66-01 NOT_READY; DEC-M66-02/03 approved corrections; DEC-M66-04 retention TTLs open for Counsel/Privacy and Security/Ops.
- M6.5 onboarding: legacy no_backfill; re-onboarding reset_current preserving history; required steps all_three. No production migration approved by design decision.
- M3.5J decisions -01 through -26 approved; 105 IDs preserved; no silent merge/remove/renumber or Ready promotion.
- No production Supabase changes, billing activation, rights clearance or app-store release without separate approval and required specialist gates.
- GitHub `main` is source of truth; developer bot has no GitHub access; user is courier; ChatGPT commits only when explicitly instructed.

## 4. Next sequence

1. CAL-01 physical UAT on the two named devices.
2. Execute the already-authorised limited non-calibrated exploratory T0 pilot; collect descriptive metrics only, record unavailable measurements as NOT_MEASURED, and keep production calibration profile creation blocked.
3. M3.5 audit and FW-07 DEC-05 mapping ratification are complete. Read `docs/m3.5/README.md` and sequence the QCD competency-development backlog; reconcile any remaining M3 song-bank/rights work separately.
4. M6.7 Legal, Terms, Disclaimers & Content Governance.
5. M6.8 existing song catalogue rights clearance.
6. M6.9 song discovery, rights verification and admin assist.
7. Close M6.1–M6.6 specialist/UAT/operational gates.
8. Reusable beta operations, M7.0 commerce, M7.1 growth, M8.0 Android, M8.1 iOS.

Estimated remaining work: 359–629 hours, about 18–32 working weeks at 20 hours/week, excluding external approval delays and full physical T0 matrix execution. See status estimate.

## 5. Working method

Act as software architect, technical analyst, milestone planner, developer-prompt author, independent QA reviewer and continuity manager. User is Product Owner and final decision authority. Each developer handoff must be self-contained and include exact baseline, scope, constraints, file paths, acceptance criteria, tests, deliverables and return ZIP requirements. Distinguish developer-reported from independently rerun tests. Avoid endless polish; close work when acceptance evidence is sufficient.

**Do not start by coding. Verify repository state and present a concise status/decision checkpoint first.**


## 6. Repository publication state and documentation authority

The repository was verified at `cab0bfe8331cb3841ed1d07ca2b358541089db14` before this documentation refresh. The commits after the pre-CAL-01 baseline `6c8ad513ee5dbc834eae08e87bda4a7e0f61879d` include the CAL-01 integration, archive/acceptance evidence, documentation reconciliation and checksum corrections. Fetch `main` again before any new developer baseline or commit.

The controlling forward plan is DEVELOPMENT_PLAN Revision 3.15; ROADMAP Revision 4.15; PROJECT_MANIFEST Revision 4.15; this handoff Revision 6.4; Open Gates register Revision 3.4. The project status estimate remains approximately 45% complete to controlled commercial launch and native distribution (40–50% uncertainty band), with 359–629 working hours remaining at approximately 20 hours/week. These are effort-weighted management estimates, not audited KPIs.

## 7. Immediate architect instruction

Do not start implementation immediately. First verify the actual current `main` HEAD, read the controlling documents above and inspect the latest status/estimate file. Present the Product Owner with a short baseline/status checkpoint. The current product objective is a commercially usable Wave 1 Ukulele + Guitar V1. Start with R11 publication/baseline verification and W1.2-SBA architecture/security design, then dependency-plan W1.3 curriculum/pathways, W1.4 product integration, W1.5 UAT/release candidate and W1.6 commercial readiness. Coordinate M3, M6.7–M6.9, T0 and M7.0 dependencies. CAL-01 physical UAT and the limited T0 pilot remain separate open evidence workstreams. Use `docs/m3.5/COMPETENCY_DEVELOPMENT_BACKLOG.md` Revision 1.1 and its QCD first-delivery matrix. Do not develop all six instruments concurrently: Wave 2 Piano/Bass follows Wave 1 acceptance; Wave 3 Harmonium/Harmonica follows Wave 2 acceptance. The M3.5 assessment audit and FW-07 mapping ratification are complete. Do not infer any additional approvals.


## 8. M3.5 assessment audit and development handoff — 17 December 2026

### 8.1 Mandatory reading for the incoming architect

Before proposing curriculum or assessment work, read these GitHub `main` records in order:
1. `docs/m3.5/README.md` — index and navigation.
2. `docs/m3.5/ASSESSMENT_AUDIT_AND_DECISION_RECORD.md` — source audit, QA findings, all governing Product Owner decisions and restrictions.
3. `docs/m3.5/COMPETENCY_DEVELOPMENT_BACKLOG.md` — QCD-00..QCD-23 prioritised portfolio, dependencies and acceptance/validation criteria.
4. `docs/m3.5/FW_07_PRODUCT_OWNER_DECISION_PACK.md`, `docs/m3.5/FW_07_DEC05_BATCH_DECISION_REGISTER.csv` and `docs/m3.5/FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv`.
5. All seven batch review files under `docs/m3.5/` for exact scope of the 105 approved mappings.
6. Canonical evidence under `developer/returns/M3.5/M3.5K-PROFILES/R5.1/`: crosswalk, evidence trace, gap register and modality exception register.

### 8.2 M3.5 current state

- FW-07 DEC-05 is complete: 105/105 mappings ratified (41 common + 64 instrument-specific) in seven explicit Option A decisions.
- Approved scope is role, introduced/practised-from/demonstrated-by levels and candidate assessment modality only.
- Capstones remain unassigned for all 105; decision register records implementation_authorised=NO.
- No Ready promotion, runtime assessment activation, mastery/progression gate change or capstone assignment is authorised.
- Preserve 69 Provisional / 36 Future / zero Ready audit snapshot until a later source-grounded reconciliation changes it; do not infer maturity from mapping approval.
- Preserve 16 modality exceptions, T0/calibration and reliability requirements, 12 unmapped standards, 23 source gap records and all 221 arrangement_unverified songs.
- The consolidated backlog has 24 QCD work packages: all 23 source gap-register rows plus the DEC-02 12-standard mapping issue. It is a planning baseline, not an implementation blanket approval.

### 8.3 Developer and QA operating instructions

For each QCD work package and wave slice, create a separate self-contained developer handoff referencing exact GitHub paths and baseline commit. Include affected competency IDs and gap IDs, explicit lesson/practice/assessment deliverables, construct and modality, tests, acceptance and validation evidence, exclusions, rollback, SHA manifest and return ZIP requirements. Keep curriculum/content approval, assessment validation, technical acceptance, Ready promotion and progression activation separate. Developer returns must be independently reviewed before acceptance or GitHub publication.

Do not use microphone-only scoring for physical technique, expressive intent, ensemble behaviour, ornamentation or musical tradition interpretation where the source modality register disclaims it. Do not use unverified songs as capstones or imply rights clearance. Respect the approved 10-hole C diatonic Harmonica core, Indian-music-primary Harmonium profile and formative/non-gated Bass Unit 7 double-stops policy.

### 8.4 Immediate next architect action

Do not begin by coding. Verify current `main`, reconcile source files and statuses, then propose a first bounded QCD implementation sequence. Start with source provenance and P0 validity blockers, but do not treat P0 labels as permission to bypass physical T0, Product Owner or specialist approvals. Present the Product Owner with the proposed first milestone scope and decision checkpoint.

### Revision 5.3 — 17 December 2026

Adds M3.5 audit and competency development handoff instructions, exact GitHub reading order and restrictions for the next architect/developer. No runtime implementation or additional Product Owner approval is inferred.


## 9. Product Owner strategy change — instrument rollout and commercial model (17 December 2026)

### 9.1 Mandatory strategy records

Read these before planning further instrument or commerce work:
1. `docs/PRODUCT_OWNER_DECISION_2026-12-17_INSTRUMENT_ROLLOUT_AND_SUBSCRIPTION_TIERS.md` — authoritative Product Owner decisions and superseded directions.
2. `docs/COMMERCIAL_MODEL_AND_INSTRUMENT_ENTITLEMENTS.md` — tier definitions, entitlement architecture, open policy decisions and M7.0 implications.
3. `DEVELOPMENT_PLAN.md` Revision 3.5 — controlling development plan.
4. `ROADMAP.md` Revision 4.5 and `PROJECT_MANIFEST.md` Revision 4.5.
5. `docs/m3.5/COMPETENCY_DEVELOPMENT_BACKLOG.md` Revision 1.1 — QCD work packages sequenced by instrument wave.

### 9.2 Controlling instrument sequence

- Wave 1: Ukulele + Guitar — complete end-to-end product experiences and first instrument launch.
- Wave 2: Piano + Bass — begin after Wave 1 acceptance.
- Wave 3: Harmonium + Harmonica — begin after Wave 2 acceptance.

The long-term product remains six instruments. The 105 competency mappings, approved role/level/modality decisions, instrument-specific restrictions and evidence limitations remain intact. Shared platform architecture should support all six instruments; implement shared foundations once and deliver instrument-specific curriculum, assessment and UX by wave. Do not run all six instrument-specific builds concurrently.

### 9.3 Controlling commercial direction

Retain Free and replace the earlier single paid all-six subscription concept with Plus Single (one selected instrument), Plus Duo (two selected instruments) and Plus All Instruments (all six). Names are working labels. Prices, billing intervals, instrument switching/proration and All Instruments activation timing remain open. Architect recommendation: do not sell an all-six promise until all six instruments are released and supportable. No live billing or entitlement activation is authorised.

### 9.4 Next architect responsibilities

Reconcile any in-flight milestone against the new wave strategy before issuing developer work. Prioritise shared foundations and Wave 1 completeness; defer instrument-specific Wave 2/3 implementation while preserving all their approved competency and audit records. For commercial work, design instrument-count entitlements as server-authoritative selected instrument IDs; do not hard-code a generic paid flag. Bring open switching/pricing/activation policies to the Product Owner before customer-facing implementation.

### Revision 5.4 — 17 December 2026

Adds the Product Owner's revised instrument delivery and tiered commercial strategy. The earlier equal-priority instrument delivery and single all-instrument paid plan are superseded. No live billing or runtime changes are authorised.


## 10. Product Owner approval of Wave 1 and immediate W1.0 assignment — 17 December 2026

The Product Owner approved the Wave 1 Ukulele + Guitar plan and its sequence and directed that material decisions, plans, developer kits, QA/acceptance reports and critical work be archived on GitHub `main` contemporaneously.

Read these controlling records:
1. `docs/PRODUCT_OWNER_APPROVAL_2026-12-17_WAVE_1.md`
2. `docs/wave-1/WAVE_1_DELIVERY_PLAN.md`
3. `docs/wave-1/W1_0_DEVELOPER_KIT.md`

Immediate next action is W1.0 — read-only Wave 1 Baseline and Readiness Audit. Developer must fetch current `main`, record exact HEAD, audit Ukulele and Guitar separately, inspect source and tests, produce the specified evidence ZIP and make no repository changes. Developer has no GitHub write authority.

Approved follow-on sequence: W1.1 shared foundations/provenance; W1.2 assessment validity/audio reliability; W1.3 curriculum/pathways; W1.4 product integration; W1.5 UAT/release candidate; W1.6 commercial readiness and separate release decision. No Wave 2/3 instrument-specific work before Wave 1 acceptance.

Preserve all existing competency maturity/modality/evidence restrictions, T0 pilot limits, rights gates, M6 NOT_READY status and absence of live billing/production authorisation. The Wave 1 plan does not itself authorise code implementation; W1.0 is the only immediate assignment approved here.


## 11. W1.0 audit return and immediate decision checkpoint — 17 December 2026

The W1.0 developer return has been reviewed. Read `docs/wave-1/W1_0_ARCHITECT_QA_DISPOSITION_R1.md` and the developer's return ZIP SHA-256 recorded there. Disposition: **ACCEPT WITH CONDITIONS as the W1.0 audit deliverable only**. Audited baseline: `d9347029eb1f99b0c9bfeb1816fa387fa01bab48`.

Key confirmed risks include the live legacy exam-pool song draw in `index.html`, incomplete Ukulele/Guitar competency traceability, incomplete non-audio assessment evidence, outstanding physical CAL-01/T0 validation, catalogue rights/arrangement evidence gaps, M6 governance gates and missing tiered instrument-ID entitlements. Wave 1 remains NOT_READY.

**Next action:** present the QA disposition and W1.1 scope to the Product Owner for a separate explicit decision. Do not start W1.1 or modify the malformed root entry until clean-clone failure is reproducibly evidenced and W1.1 is authorised. If approved, clean-clone verification/repository hygiene is the first gated W1.1 task. The W1.0 audit does not authorise code, schema, rights, assessment, progression, production or billing changes.

The developer's raw logs report 313/313 Node tests and successful static/artwork checks. These were hash-checked but not independently rerun by the Architect in a checked-out repository; preserve this provenance distinction.


### Revision 5.6 publication verification — 17 December 2026

W1.0 QA disposition and governing-document indexing are published on GitHub `main`. QA record: `docs/wave-1/W1_0_ARCHITECT_QA_DISPOSITION_R1.md`. The publication batch was verified at `7a38d31fbe3934bab927e0f36b80a83bf019c801`; fetch current `main` before any further action. W1.0 is accepted with conditions as an audit deliverable only. PO-W1-01 remains pending; W1.1 is not authorised.


## 12. W1.1 approved — immediate developer assignment

The Product Owner has approved W1.1 Shared Foundations & Provenance. Read `docs/PRODUCT_OWNER_APPROVAL_2026-12-17_W1_1.md` and issue the developer handoff in `docs/wave-1/W1_1_DEVELOPER_KIT.md`.

Kit-publication baseline reference: `b79b26a629f36e0a21f5fff0f0ec9411ac49048d`; the developer must fetch latest `main` and reconcile the actual starting SHA. The sequence is gated: clean-clone reproduction/repository hygiene; QCD-00 provenance; shared metadata/schema; Ukulele/Guitar competency traceability and validators; QCD-23 review-only mapping proposals. Stop at any blocking failure.

W1.1 is the only newly approved implementation assignment. It does not authorise assessment/scoring/mastery/progression activation, Ready promotion, capstone assignment, physical T0/CAL-01 execution, rights clearance, production operations, billing, W1.2 or Wave 2/3 instrument-specific work. Wave 1 remains NOT_READY; G1–G10 are not passed. Developer must return a ZIP and must not commit/push to GitHub. Architect independently reviews and archives accepted evidence.


### Revision 5.7 publication verification — 17 December 2026

W1.1 approval and developer kit publication were verified on `main` at `25cd44e93ac42035bf0ecfe27b3a99c40fa973c1`. Fetch latest `main` before the developer starts; the kit's HEAD is a publication reference only. W1.1 is approved and is the immediate bounded developer assignment. No implementation result is yet accepted.


## 10. Architect-owned musical content production and developer handoff

Read docs/CONTENT_PRODUCTION_AND_DEVELOPER_INTEGRATION_GOVERNANCE.md before planning any milestone that creates or integrates musical/instructional content. The Architect is accountable for researching, designing, supplying and validating the musical substance and for publishing versioned content packs, provenance/rights status, exact integration specifications and acceptance tests. The developer integrates that supplied content faithfully and must not invent or substitute songs, arrangements, exercises, notation, musical examples or pedagogy.

Every developer handoff must link the exact GitHub content pack and paths, identify stable IDs and instrument adaptations, specify rendering/playback behaviour, and include musical and technical acceptance criteria. Every prompt must be self-contained for a replacement developer chat with zero memory. After each publication, provide the Product Owner with the verified commit SHA, file links and ready-to-copy developer prompt. Keep musical correctness, specialist review, Product Owner approval, rights clearance, arrangement verification and runtime integration as separate states.

W1.1 is not a content-production milestone. Do not add musical assets or expand its approved scope. Apply the content governance to later milestones only when content production/integration is included in their approved scope.


## 11. W1.1 R2 — current Architect disposition

W1.1 R2 developer return: `QCoach_W1_1_Shared_Foundations_Provenance_Return_R2.zip`; SHA-256 `af8e67bd9edaf3b721c529c0972f0ff1a4a9c415e058ffe7e3341d48208d6bb1`. Architect disposition: **ACCEPT WITH CONDITIONS**, recorded in `docs/wave-1/W1_1_ARCHITECT_QA_DISPOSITION_R2.md`. WP-A validator hardening, WP-B malformed-entry helper/evidence and WP-C kit SHA correction are accepted. ZIP checksums, required deliverables and R1/R2 unchanged files were verified. Developer-reported tests are recorded as developer-executed; the Architect did not independently rerun the complete Node suite or fresh clone.

The R2 return is accepted as a milestone deliverable. Product Owner authorised publication on 17 December 2026. The malformed root entry was relocated to `docs/m3.5/archive/FW_07_DEC05_BATCH_DECISION_REGISTER_B01_HISTORICAL_RECOVERED.csv`; the new path's Git blob SHA was verified as the original `ec2aa94fbd9660d73fdc2b7dd7fa06a37a923670`. The remaining R2 source/pack/test payload has NOT been committed: the current GitHub write connector cannot accept the materialised ZIP/local file bytes, and the container has no outbound GitHub network route. Do not claim W1.1 implementation publication is complete. Latest verified relocation commit: `a96ab5bf4a0cb56424be7fe27936f51e3379acbc`. W1.2 preparation kit Revision 0.9 is published at `docs/wave-1/W1_2_DEVELOPER_KIT.md`, commit `9924e067dede55fec189a8a644794162a8b5b79e`; it is preparation only, not implementation authorisation. QCD-23's 12 proposals remain review-only pending Product Owner decision. Wave 1 remains NOT_READY and G1–G10 remain unpassed. Preserve all rights, assessment, progression, production, billing and release restrictions.


## 12. W1.2 preparation and immediate handoff — 17 December 2026

- W1.1 R2 ZIP: `QCoach_W1_1_Shared_Foundations_Provenance_Return_R2.zip`; SHA-256 `af8e67bd9edaf3b721c529c0972f0ff1a4a9c415e058ffe7e3341d48208d6bb1`. Archive checksum verification passed: all 40 manifest-listed files matched.
- W1.1 implementation publication remains PARTIAL. WP1 archive relocation is committed; original blob SHA is preserved. The R2 pack, traceability, validator, script and test payload is not published. The exact current-main blobs were checked and do not match the R2 payload or are absent.
- Publication blocker: GitHub connector exposes text-file writes but no local-file/binary upload interface for the materialised ZIP; container network access to GitHub is unavailable. A supported file-transfer path or owner-side upload is required to complete publication. Do not claim otherwise.
- W1.2 preparation kit: `docs/wave-1/W1_2_DEVELOPER_KIT.md`, Revision 0.9, preparation draft only. It does not authorise implementation.
- Before W1.2 start: publish exact R2 changed_files payload, verify all Git blob SHA-1 values against the ZIP, verify the W1.1 developer kit SHA256 content, perform a fresh clean clone, record final implementation commit, then obtain explicit PO W1.2 approval.
- QCD-23 Grade 1/Grade 6 proposals: 12 rows remain PROPOSED_NOT_APPROVED; separate PO decision required.
- Wave 1 G1–G10 remain unpassed; Wave 1 NOT_READY.
- Latest checked main at this handoff: `0fd056d278d482a0425c5ede733c2cb1726bd1ff`; always fetch current `main` before continuing.


## 13. W1.1 R2 publication completed — latest verified main

The Product Owner uploaded the W1.1 R2 implementation package to GitHub. Latest publication commit: `04b510ca643ca58ba523cbcfec24098c73defa07`. Architect fetched all ten required paths from GitHub and verified every Git blob SHA against the original R2 payload. All ten match; none are missing. The W1.2 preparation kit Revision 0.9 is also present on main. It is preparation only, not implementation.

Remaining verification: perform a fresh clone of the updated GitHub remote and, where a complete checkout is available, independently rerun the relevant validators and tests. Developer-reported 329/329 Node tests remain developer-executed evidence, not Architect-executed results. W1.1 remains ACCEPT WITH CONDITIONS, not Wave 1 release acceptance. W1.2 implementation remains unstarted and requires explicit Product Owner approval. Wave 1 remains NOT_READY; G1–G10 remain unpassed. QCD-23 proposals remain review-only. No rights, assessment/progression, production, billing or release authority is inferred.


## 14. W1.2 implementation approval and handoff — 17 December 2026

Product Owner authorised W1.2 implementation by instructing the Architect to finalise the developer kit and provide the developer prompt after W1.1 R2 GitHub publication was verified. Controlling kit: `docs/wave-1/W1_2_DEVELOPER_KIT.md`, Revision 1.0. Approval record: `docs/wave-1/PRODUCT_OWNER_APPROVAL_W1_2_2026-12-17.md`. All ten W1.1 R2 changed files were fetched from GitHub and exact Git blob SHA matches confirmed. W1.1 payload commit: `04b510ca643ca58ba523cbcfec24098c73defa07`.

Developer must fetch latest `main`, run a fresh clean-clone/checkout validation and verify all ten W1.1 R2 paths/hashes before editing. Stop if any entry-gate check fails. Work is bounded to WP1–WP5 in kit Revision 1.0. Return ZIP only; no commit/push/PR. Preserve all restrictions in the kit and approval record. W1.2 is authorised to start but is not Wave 1 release acceptance. Wave 1 remains NOT_READY. Architect fresh-clone verification and independent full-suite rerun have not yet been performed; developer-reported 329/329 Node tests remain attributed to developer.


---

## 7. Current architect transition — 29 December 2026

**This section is the current handoff and supersedes the older “Next sequence” in Section 4 where it conflicts.**

### Current baseline and publication state

- Repository: `Tortoi-ship-it/qcoach-studio`, branch `main`.
- Baseline checked before documentation reconciliation: `628f29d80072f9c752ed2320b060f25c3f383c77`. Fetch current `main` before any source work.
- R11 return SHA-256: `32f7f1ba13e2cd587c50b1e68276bec94c67f4cb164504f61e48d199326155bf`.
- R11 cumulative source overlay is published on GitHub `main` at `9e8a0511ae1175d935c5191f84fa5641603b2d91`; verify current `main` and the 36-file checksum manifest before new work.
- R11 is accepted with qualification as an interim fail-closed client implementation, not final W1.2 closure.
- Developer-reported regression: 84/84 repository test files PASS. Do not describe this as independently rerun by the Architect.

### Product Owner direction to preserve

- DEC-R11-01: server-backed attestation (Option B) is the target durable evidence architecture.
- A learner must already be signed in when an assessment is completed for it to contribute to durable mastery.
- Guest attempts are not retroactively transferred to an account after login.
- Submit directly to the server when online. No offline queue or background sync.
- If submission fails or the learner is offline, the attempt may be lost and does not count toward durable mastery. Tell the learner it was not saved; local formative feedback may remain available.
- Existing rubric, scoring, confidence, independent-mode, assistance, two-demonstration, separate-session and seven-day retention rules are unchanged.
- Server receipt of a client-reported score is not proof of musical correctness and must not be labelled `server_verified`.

### Next task: W1.2-SBA design only

Read, in order:
1. `docs/wave-1/README.md`
2. `docs/wave-1/W1_2_R11_ARCHITECT_QA_DISPOSITION.md`
3. `docs/wave-1/PRODUCT_OWNER_DECISION_DEC_R11_01_SERVER_BACKED_ATTESTATION.md`
4. `docs/wave-1/W1_2_SBA_ARCHITECTURE_DESIGN_BRIEF.md`
5. `docs/wave-1/W1_2_ARCHITECT_TRANSITION_HANDOFF.md`

The architect must audit current source and Supabase schema, design the authenticated online evidence submission path, compare server-attested client results with trusted server evaluation, and produce a threat model, API/data/RLS design, migration/rollback plan, privacy/security review and cost/test plan.

**Do not implement or deploy** migrations, Edge Functions, RLS/grants, audio upload/retention, data collection, or production Supabase changes during the design phase. No billing, subscription or unrelated instrument-wave scope. Obtain separate approval before implementation. Wave 1 remains NOT_READY; M6 remains NOT_READY.


## 8. R11 publication verified and transition to commercial launch — 29 December 2026

R11 cumulative source/test overlay is now published on GitHub `main` at commit `9e8a0511ae1175d935c5191f84fa5641603b2d91`. It comprises 36 source/test files, the original return ZIP and a 36-entry SHA-256 manifest. The 38-entry upload ZIP passed CRC and all 36 source/test hashes matched the manifest. All source paths and the manifest are present on GitHub. No GitHub Actions runs or status checks were returned. Developer-reported 84/84 repository test files PASS is not an independent Architect rerun.

**Immediate next architect objective:** carry Wave 1 Ukulele + Guitar V1 through curriculum, product integration, UAT, commercial readiness and controlled live launch. Then proceed with Wave 2 Piano/Bass and Wave 3 Harmonium/Harmonica.

The detailed incoming-architect instruction, Product Owner preferences, governance, technical decisions, commercial roadmap, release gates and next deliverable are in `docs/ARCHITECT_TRANSITION_HANDOFF_COMMERCIAL_LAUNCH_2026-12-29.md`.

Do not treat R11 publication as final W1.2 closure or Wave 1 release readiness. W1.2-SBA architecture/security design remains the immediate technical work. W1.3–W1.6 and M3/M6.7–M6.9/T0/M7.0 work must be dependency-planned toward a usable commercial V1. Keep M6 and Wave 1 NOT_READY until separate gates close.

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


## 9. W1.2-SBA R7 — current architect disposition and next actions (30 December 2026)

### 9.1 Current decision

The R7 implementation return `QCoach_W1_2_SBA_Implementation_Return_R7_2026-12-30.zip` is **ACCEPTED BY ARCHITECT FOR PUBLICATION**. The five R6 correction findings are closed. Do not issue an R8 developer correction package for the same scope.

This acceptance is limited to the local implementation package. It is not Wave 1 release acceptance, hosted deployment approval, external-runtime execution evidence, or specialist approval.

Controlling records:
- `implementation/W1_2_SBA_ARCHITECT_ACCEPTANCE_R7.md`
- `R7_IMPLEMENTATION_REPORT.md`
- `R7_ACCEPTANCE_MATRIX_RESULTS.md`
- `R7_REQUIREMENT_TRACEABILITY_MATRIX.md`
- `R7_CHANGED_FILES.md`
- `implementation/W1_2_SBA_UNRESOLVED_GATES.md`

### 9.2 Publication action for Product Owner

The developer did not write to GitHub. Product Owner publication remains pending.

1. Fetch current `main`.
2. Verify the baseline is still `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`.
3. If current `main` has moved, reconcile before applying the return; never overwrite newer work blindly.
4. Extract the consolidated publication ZIP preserving repository-relative paths and apply the included files.
5. Commit through the Product Owner-controlled process.
6. Verify the commit, migration sequence MIG-01 through MIG-07, and the uploaded manifest.
7. Do not apply hosted Supabase migrations or deploy Edge Functions as part of repository publication.

### 9.3 Evidence qualification

Developer-reported local QA is 16 PASS / 0 FAIL on Node 18.20.4, PostgreSQL 15.20, Chromium and Python 3.11.2. Architect independently reran the client/deletion suite (9/9) and Edge Function Node harness (5/5), and checked external-runtime test syntax. Full 16-step independent reproduction was not possible in the review environment.

Real local GoTrue/PostgREST/Edge HTTP integration, native Deno execution, PostgreSQL 17.12 parity and disposable CI execution remain NOT RUN.

### 9.4 Remaining gates

- `R5-02`: actual enterprise IdP/bastion provider — OPEN.
- `R5-10`: actual DSAR notification bridge — OPEN.
- Counsel/Privacy and Security/Ops sign-offs for DEC-SBA-07, DEC-SBA-08 and DEC-SBA-11A — OPEN.
- External-runtime matrix, Deno and PostgreSQL 17.12 — NOT RUN.
- Hosted staging/production — NOT AUTHORISED; requires separate explicit Product Owner approval.

All previously approved SBA architecture decisions and boundaries remain unchanged. No raw audio upload/retention, guest evidence backfill, offline queue, progression gate, capstone activation or public purge path is authorised.

**Current status:** R7 implementation architect-accepted for publication; GitHub publication pending; Wave 1 **NOT_READY**.


## W1.2-SBA R8 Publication Update — 31 December 2026

**Architect disposition:** R8 consumer deletion remediation accepted for GitHub publication. This is not Wave 1 release acceptance.

The accepted R8 return includes fail-closed Supabase Auth identity deletion verification, executable consumer deletion acceptance suites, and forward-only MIG-09 post-completion pseudonymisation. MIG-09 backfills hashes, scrubs raw UUIDs from historical completed deletion requests and corresponding completed access-block records, and enforces that completed requests have no raw `user_id`. Pending/reconciliation-required identifiers remain only while operationally necessary.

**Developer-reported local evidence:** consumer Node tests 21/21; consumer PostgreSQL assertions 124/124; MIG-09 historical scrub assertions 51/51; local QA runner 18/18 steps. These are supported by the return's raw logs; the architect did not independently reproduce every database/runtime test.

**Still open / not run:** PostgreSQL 17.12 parity, native Deno runtime, disposable Supabase/GoTrue/PostgREST/Edge HTTP matrix and GitHub workflow dispatch remain NOT RUN. Counsel/Privacy retention and pseudonymisation approval and Security/Ops approval remain OPEN. SHA-256 pseudonyms are pseudonymous data, not proof of anonymisation.

**Governance:** hosted Supabase migrations, Edge Function deployment, secret provisioning and staging/production operations remain NOT AUTHORISED. Wave 1 remains **NOT_READY**.


## 10. W1.2-SBA R8 publication and incoming architect transition — 31 December 2026

R8 implementation overlay is published on GitHub `main` at `3ebc06cd137327fc397793484080413c56f9fd3c`; fetch live `main` before work because later documentation reconciliation commits follow. The overlay changed 48 repository paths, including the consumer deletion Edge Function and client logic, MIG-08/MIG-09, executable Node/SQL suites, historical migration fixtures, reports and raw logs.

Developer-reported evidence: consumer Node 21/21, consumer PostgreSQL 124/124, MIG-09 historical scrub 51/51 and local QA 19/19. These are not independent Architect rerun results. PostgreSQL 17.12 parity, native Deno, disposable Supabase/GoTrue/PostgREST/Edge HTTP and GitHub Actions workflow dispatch remain NOT RUN. Counsel/Privacy retention and pseudonymisation approval and Security/Ops approval remain OPEN. R5-02 enterprise IdP/bastion and R5-10 external DSAR bridge are retired from the normal consumer self-service path. Hosted Supabase migration, Edge Function deployment, secrets and staging/production remain NOT AUTHORISED. Wave 1 remains NOT_READY.

### Incoming architect's first assignment

1. Fetch and record live `main` HEAD; inspect the full repository, not only the R8 overlay.
2. Read `DEVELOPMENT_PLAN.md`, `PROJECT_MANIFEST.md`, `ROADMAP.md`, `OPEN_GATES_AND_DECISIONS.md`, `implementation/W1_2_SBA_R8_PUBLICATION_STATUS.md`, the R8 implementation report, unresolved-gates register and actual source/migrations/tests.
3. Reconcile stale historical R7 status text without rewriting historical acceptance records.
4. Audit consumer deletion against the Product Owner's simplified self-service direction: authenticated account ownership, explicit irreversible confirmation, server-side deletion, truthful processing/completion state, no routine admin approval, and no unapproved hosted operation.
5. Review MIG-08/MIG-09 ordering, pseudonymisation and pending/reconciliation semantics, fail-closed Auth deletion verification, browser storage scope, receipt/idempotency, RLS/grants and test coverage.
6. Independently reproduce tests where a clean environment is available; label anything not reproduced. Prepare a controlled external-runtime matrix for PG17.12, Deno and disposable Supabase/GoTrue/PostgREST/Edge HTTP.
7. Return a concise architect audit with Blocker/Major/Minor findings and recommend the next authorised milestone. Do not begin unrelated feature implementation until R8 is reconciled.

### Handover timing

This is the recommended handover point: R8 implementation is published and its acceptance scope is bounded. The incoming architect should inherit a stable repository state and begin with audit/validation. Hosted deployment is explicitly not authorised and is not a prerequisite for architect transition.


## R8.1 architect handoff — 31 December 2026

Current main before R8.1 publication: `267a0300a6a8e8cb6f734d58597994298de1f675`. R8 consumer self-service deletion remains accepted for GitHub publication. R8.1 is the next bounded closeout: independent runtime validation and documentation remediation. The previous audit found the referenced workflow missing from current main; the runner did not assert exact PostgreSQL 17.12 and omitted the MIG-09 historical fixture path. A new workflow and fail-closed version assertion are being published. Do not claim a successful run until it executes and evidence is inspected.

Open: PG17.12 parity, Deno checks/tests, disposable local Supabase/GoTrue/PostgREST/Edge HTTP matrix, MIG-09 historical upgrade test on PG17.12, Counsel/Privacy retention/pseudonymisation approval, Security/Ops approval. R5-02/R5-10 are retired from the normal consumer path. Hosted operations are not authorised. Wave 1 remains NOT_READY. Next: inspect workflow execution; resolve toolchain/version failure without weakening gates; build the separate MIG-09 historical upgrade harness.
