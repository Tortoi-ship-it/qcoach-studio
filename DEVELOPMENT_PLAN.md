# QCoach Studio — Unified Development Plan

**Document ID:** QCS-PLAN-001  
**Revision:** 2.0  
**Plan date:** 6 December 2026  
**Plan authority:** Product Owner directions recorded through 6 December 2026  
**Current accepted implementation baseline:** M6.3, including M6.3.1.1 cross-instrument first-practice activation correction  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Status:** Authoritative planning baseline for future QCoach development; planned work is not implementation acceptance.

---

## 1. Purpose and authority

This document is the single consolidated development plan for QCoach Studio. It brings together the accepted implementation position, remaining Charter M6 work, the separate legal and music-rights workstreams, the new song-discovery/admin-assist capability, the M3 assessment/song-bank audit, and the M7 platform-readiness phase.

This plan supersedes earlier informal sequencing notes and roadmap drafts. `ROADMAP.md` is the concise repository-facing summary; this document is the controlling detail. If a future milestone kit conflicts with this plan, stop and raise the conflict for Product Owner resolution rather than silently changing scope.

Milestone labels M6.4–M6.9 are planning identifiers for the workstreams described here. M6.4–M6.6 complete the remaining Charter M6 analytics scope. M6.7–M6.9 are separately governed legal, rights, and song-catalogue administration workstreams requested by the Product Owner; their labels do not imply that these items were in the original Charter M6 scope.

## 2. Current accepted implementation position

| Area | Current position | Qualification / outstanding item |
|---|---|---|
| M0–M5.9 | Accepted historical baseline | Owner UAT remains deferred where not explicitly recorded as complete. |
| M6.1 Analytics Foundation | Technically accepted | Daily retention-purge scheduler is defined in migration code but is not registered/verified in live Supabase. Operational closeout remains separate. |
| M6.2 Practice & Retention Insights | Technically accepted | UAT deferred; no GitHub publication or production deployment implied. |
| M6.3 Onboarding & Funnel Insights | Technically accepted with qualification | First-practice event means first qualifying activation observed after account-wide cloud-history verification; unsynchronised offline activity on another device cannot be proven absent. Subscription funnel remains unsupported without approved subscription-intent and paid-activation taxonomy. |
| M6.3.1.1 | Technically accepted | Cross-instrument account-wide history guard implemented; no further code correction required. |
| GitHub `main` | Not yet synchronised to accepted M6.3 source | Last observed head was `fbbf5c22e1f1c49f4a724a7f3c5f219839feae7b`; re-check before any write. |
| Owner UAT | Deferred | UAT is not a prerequisite for technical review or unrelated development. Do not report it as passed. |

The accepted M6.3.1.1 source archive used as the current implementation reference is `QCoach_M6_3_1_1_Return_Package_2026-12-06.zip`, SHA-256 `c8f23f31efceb14c5bf7281d82b20178a32e7135076eb0d35e55e3a2f6316116`.

Technical acceptance is not the same as UAT approval, GitHub publication, live Supabase operational activation, production deployment, or release approval.

## 3. Formal delivery order

The Product Owner-approved planning sequence, updated by the Product Owner on 6 December 2026 to prioritise M6.4 immediately after repository synchronisation, is:

1. **Synchronise GitHub to the accepted M6.3 source baseline**, using a verified delta against the current `main` tree and including this unified development plan.
2. **M6.4 Experimentation & Cohort Insights** — immediate next development phase, beginning with source-grounded data-readiness and experiment/cohort contract specification. No new event, field, taxonomy, schema, migration, collection, paid service, or production operation without separate Product Owner approval.
3. **M3 Assessment and Song-Bank Audit** — establish the actual assessment/test structure, verify the five-item pool requirement, inspect grading/competency coverage, and define the rights-cleared catalogue demand by instrument and level.
4. **M6.7 Legal, Terms, Disclaimers & Content Governance.**
5. **M6.8 Existing Song Catalogue Copyright & Rights Clearance.**
6. **M6.9 Song Discovery, Rights Verification & Admin Assist.**
7. **M6.5 Abandonment & Journey Diagnostics.**
8. **M6.6 Analytics Consolidation & M6 Readiness.**
9. **M7 Android & iOS Readiness.**

This is the agreed delivery priority, not a claim that numeric labels determine strict chronology. Dependencies apply: M6.9's song-discovery workflow depends on M6.8's rights policy and evidence model; its analytics panel can initially expose only already accepted/read-only metrics and can be expanded after M6.4–M6.6. M7 must not bypass legal, rights, privacy, or platform-readiness gates.

The M6.1 scheduler operational closeout should be tracked in parallel as a separately authorised operational task. It does not block unrelated development. No live Supabase action is authorised by this plan.

## 4. M3 Assessment and Song-Bank Audit — prerequisite work package

### 4.1 Source-grounded current M3 contracts

The accepted source contains a six-instrument assessment blueprint covering Ukulele, Guitar, Piano, Bass, Harmonica, and Harmonium, with instrument-specific signal methods, competency dimensions, confidence states, and explicit physical-technique non-claims. The M3 mastery report specifies:

- Two qualifying independent demonstrations in separate sessions.
- Each qualifying demonstration requires `audio_independent`, high or medium confidence, score at least 75 by default, no downgrade reasons, and no interruption.
- Same-session repeats do not count as a separate demonstration.
- A delayed independent retention check is due no earlier than seven UTC days after the second qualifying demonstration.
- Mastery and retention states are append-only and do not block the guided path.

The source documents inspected do **not** establish that a five-song pool per milestone/test is implemented. Nor should the eight QCoach level labels automatically be assumed to equal eight test-out milestones. The audit must resolve this from actual syllabi, test-out definitions, code, packs, and tests.

### 4.2 Product Owner requirement to validate and formalise

The intended assessment design is a minimum pool of **five eligible musical items per applicable instrument × milestone/test combination**, with the assessment system selecting an item (or defined set) randomly so learners cannot pass by repeatedly practising only one memorised song.

The audit must determine:
- What exactly constitutes a milestone/test in each of the six instrument syllabi.
- Whether every test requires a song, or whether some competencies are more validly assessed with a musical exercise, etude, scale, rhythm pattern, sight-reading task, or technical study.
- Whether five is a minimum pool size or a target for each test; confirm how many distinct compositions versus instrument-specific arrangements are required.
- How equivalent difficulty and competency coverage are maintained across randomly selected items.
- How repeat attempts avoid predictable selection while remaining fair and reproducible for audit.
- Whether current scoring signals can validly assess the competency without claiming unobservable physical technique.

Until the audit is complete, treat five eligible items as the Product Owner's intended minimum design requirement, not as a verified current implementation fact.

### 4.3 Audit deliverables

- Six-instrument × milestone/test coverage matrix.
- Existing song/asset inventory mapped to instrument, level, competency, and assessment eligibility.
- Current grading/competency mapping and gaps.
- Verification of randomisation, anti-repetition, attempt history, and fairness requirements.
- Recommendation on song versus exercise use for each test.
- Rights-cleared catalogue demand forecast and priority list.
- Decision register for any proposed changes to M3 scoring, thresholds, or mastery logic.

**Non-regression:** preserve the accepted M3 scoring and mastery/retention contracts unless the Product Owner explicitly approves a change supported by an assessment rationale and independent QA.

## 5. M6.7 — Legal, Terms, Disclaimers & Content Governance

**Purpose:** Establish QCoach's legal and user-facing governance framework before wider public distribution.

**Scope:**
- Product positioning, educational/coach outputs, music-learning functionality, user content, third-party embeds, analytics/account processing, and applicable jurisdictions.
- Terms of Use, Privacy Notice, age/minor provisions where applicable, disclaimers, acceptable-use rules, content notices, and limitation-of-liability wording.
- Clear boundaries on what audio-based assessment can and cannot infer; no claim that audio proves physical technique expressly excluded by M3 contracts.
- User responsibility and QCoach responsibility for third-party content, rights, uploads, and embeds.
- Content complaints, rights complaints, takedowns, escalation, correction, and record-retention procedures.
- Third-party platform/service and embedded-media terms.
- Qualified legal counsel review before publication.

**Constraints:** disclaimers do not cure infringement or replace rights clearance, privacy compliance, secure design, or accurate product claims. AI-generated drafting is not a legal opinion. Do not promise zero legal liability.

**Exit evidence:** counsel-reviewed policy set, approved in-product placement, governance owner, takedown/escalation workflow, jurisdictional assumptions, and documented approval.

## 6. M6.8 — Existing Song Catalogue Copyright & Rights Clearance

**Purpose:** Audit every song and separable song-related asset currently included in QCoach and establish a conservative, fail-closed rights process.

**Initial inventory reference:** the previous source audit counted 216 song entries across six catalogue files. This is an inventory starting point, not a rights-cleared count; the count must be regenerated from the exact accepted source snapshot before the audit begins.

**Rights policy default:** accept verified public-domain material, CC0 material, or original material for which QCoach has documented ownership/assignment. Other licence categories may be considered only after explicit Product Owner approval and legal review confirms that the licence permits every intended use. Public availability, searchability, free download, or a platform link does not establish permission.

**Audit each component independently:**
- Composition and title/metadata.
- Lyrics and translations.
- Chord charts, tablature, sheet music, arrangements, and transcriptions.
- MIDI, backing tracks, recordings, performances, samples, and audio.
- Cover art, thumbnails, photographs, and other artwork.
- External video/audio links and embeds, including platform terms and any local caching, thumbnail, or reproduction.

**Required workflow:**
1. Inventory each song and each separable asset with stable catalogue and asset IDs.
2. Record creator/author, rights holder, source/provenance, acquisition date, jurisdiction, rights basis, licence/version, permitted use, attribution, restrictions, evidence, reviewer, and review date.
3. Verify the composition and each arrangement/recording/translation/artwork independently. Public-domain status of an underlying composition does not clear a modern arrangement or recording.
4. Quarantine any item with missing, ambiguous, conflicting, expired, or unverifiable evidence. Quarantined items must not be shipped, rendered, downloaded, cached, or distributed as QCoach content.
5. Accept only after human review against the approved policy; refer ambiguous/high-risk cases to counsel.
6. Add automated metadata/source checks as screening, never as conclusive legal certification.
7. Enforce fail-closed rights status in import, pack generation, validation, runtime catalogue loading, and release checks.
8. Establish re-review, source-change monitoring, complaint/takedown, and audit-log procedures.

**Exit evidence:** reconciled inventory, per-asset rights register, approved/quarantined/removed counts, supporting evidence, legal review of ambiguous cases, automated fail-closed tests, and an operating procedure.

## 7. M6.9 — Song Discovery, Rights Verification & Admin Assist

**Purpose:** Provide a controlled administrator workspace to discover, evaluate, and onboard additional suitable songs and exercises, with rights evidence and assessment mapping built into the workflow.

### 7.1 Admin experience

Place the module within a permission-controlled Admin area under Settings. It is not part of learner-facing primary navigation. The admin workspace should include:
- Song Catalogue and asset records.
- Song Discovery search and candidate queue.
- Rights Register and evidence review.
- Assessment Bank and instrument/level/competency coverage.
- Approval, quarantine, rejection, and takedown states.
- Admin analytics view for approved, role-appropriate aggregate metrics.

Admin routes and actions must be authorised server-side; hiding controls in the browser is not access control. Admin analytics should minimise personal data and use aggregation wherever possible.

### 7.2 Discovery inputs and ranking

Administrators should be able to specify:
- Instrument (Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium).
- Level/difficulty and learning milestone/test.
- Competency or technique (e.g. advanced strumming, chord transitions, melody, timing, sight-reading, bass groove, harmonica phrasing).
- Style/language/region and optional duration/tempo constraints.
- Desired catalogue gap or minimum number of candidates.

Candidate ranking may consider instrument suitability, competency alignment, difficulty, arrangement availability, metadata quality, source reliability, and defensible popularity evidence. Popularity must be attributed to a measurable source signal (e.g. source catalogue usage/ranking or licensed/approved external indicator); raw search ranking must not be described as popularity. Ranking must not override rights eligibility.

### 7.3 Source discovery and rights verification

Use public-domain registries, trusted cultural/library catalogues, open-score repositories, and source APIs only where their terms and technical access permit the intended use. “Open source” is not synonymous with public domain. Each source connector must have a documented source profile: owner, terms, licence semantics, attribution obligations, API/access restrictions, rate limits, data retention, and permitted ingestion/display actions.

Automated verification should cross-reference identifiers and metadata (for example title, composer, work identifiers, publication dates, rights statements, licence identifiers, and source provenance). It should produce an evidence bundle and a confidence/status result, not a legal guarantee.

Required candidate states:
- `discovered` — search result only; not eligible for use.
- `metadata_checked` — identity/provenance fields checked.
- `rights_evidence_pending` — missing or incomplete rights evidence.
- `human_review_required` — conflicting/ambiguous or jurisdiction-sensitive evidence.
- `rights_approved` — approved under the policy by an authorised reviewer.
- `rejected` — rights or suitability failure.
- `quarantined` — previously available item blocked pending review.
- `catalogue_published` — approved item passed all content and assessment checks.

Only `rights_approved` candidates with complete asset-level records and assessment suitability may be published. Search providers and external APIs must not be added if they introduce paid or recurring costs without explicit Product Owner approval. Prefer zero-cost, openly documented sources, but still observe source terms and attribution requirements.

### 7.4 Human approval and audit trail

The engine suggests; an authorised human approves. Preserve source snapshots/URLs, licence text or evidence references, checks performed, confidence rationale, reviewer identity/role, timestamps, changes, and decision history. Provide an emergency disable/takedown action and ensure catalogue caches/pack builds respect the blocked state.

### 7.5 Song pool and assessment integration

Use the M3 audit's approved instrument × milestone/test matrix as the demand specification. Candidate discovery should identify gaps and suggest suitable rights-cleared items for each pool. The five-item minimum applies to each applicable instrument × milestone/test pool after the M3 audit confirms the test taxonomy. Do not publish an incomplete pool as assessment-ready. Random selection must be unbiased among eligible equivalent items, logged for audit, resistant to predictable repeat selection, and preserve comparable competency/difficulty coverage. A song or arrangement can be reused across instruments only where the instrument-specific arrangement and rights are independently cleared and the assessment mapping is valid.

### 7.6 Admin analytics integration

Expose existing accepted analytics in read-only, role-appropriate admin views. Initially available data must be clearly labelled by maturity and limitations. Later integrate M6.4 experiment/cohort and M6.5 journey metrics after their respective acceptance. Do not invent subscription conversion or abandonment metrics when the event taxonomy/data does not support them. Do not expose raw personal data or bypass analytics consent.

**Exit evidence:** source registry and terms matrix, working discovery prototype, rights-evidence pipeline, human approval workflow, fail-closed publication gate, catalogue/assessment integration, admin permissions, audit logs, cost/privacy review, and independent QA.

## 8. M6.4 — Experimentation & Cohort Insights

**Purpose:** Establish privacy-safe, evidence-based support for controlled experiments and cohort analysis.

**Immediate phase boundary:** M6.4 is now the next development phase after repository synchronisation. The first bounded deliverable is a source-grounded data-readiness audit and an experiment/cohort contract specification. This phase must distinguish verified existing capabilities from proposed future capabilities.

**Planned work:** inspect M6.1–M6.3 event/data paths, consent controls, retention/deletion, account and instrument isolation; define experiment eligibility, assignment unit, deterministic allocation, exposure versus assignment, participation and outcome semantics; define cohort entry/exit, fixed versus rolling membership, observation windows and refresh; define duplicate-exposure prevention, contamination, minimum evidence/sample thresholds, uncertainty and interpretation; specify read-only auditable reporting. Reuse approved taxonomy and consent controls.

**Approval boundary:** Any new event, field, taxonomy, schema, migration, collection code, consent change, paid service, or production operation requires a separate Product Owner decision and relevant privacy/security review. M6.4's initial specification work must not silently implement any of these changes.

**Exit evidence:** source-referenced data-readiness audit, experiment and cohort specifications, evidence/interpretation rules, privacy/cost review, explicit decision register, proposed test plan, and independent QA.

## 9. M6.5 — Abandonment & Journey Diagnostics

**Purpose:** Understand where users pause or leave key learning journeys without misclassifying ordinary inactivity as abandonment.

**Planned work:** define journey stages and evidence thresholds for started, paused, resumed, completed, and potentially abandoned; distinguish inactivity from confirmed abandonment; use approved consented minimised data and safe segmentation; document unsupported inferences; do not collect free-text, personal, audio, or unnecessary device/location data.

**Exit evidence:** approved journey definitions, data-quality limitations, privacy review, regression coverage, and independent QA.

## 10. M6.6 — Analytics Consolidation & M6 Readiness

**Purpose:** Consolidate M6 outputs and establish whether Charter M6 outcomes are supported by available evidence.

**Planned work:** reconcile metrics/dashboards across Practice/Retention, Onboarding, Experiments, and Journey Diagnostics; validate lineage, consent, retention, deletion, account isolation, quality, and cost; label unavailable/low-confidence/unsupported metrics; produce M6 closure report, operational dependencies, known limitations, and M7 recommendations.

**Exit evidence:** consolidated metric catalogue, QA and privacy/cost evidence, documented limitations, and Product Owner review.

## 11. M7 — Android & iOS Readiness

Proceed to native packaging readiness after relevant product, analytics, legal, and rights-governance prerequisites have been reviewed. Preserve web/PWA-first architecture and later Capacitor packaging direction. Do not introduce paid services or recurring costs without explicit approval.

## 12. Cross-cutting engineering and governance rules

- Preserve the six first-class instruments: Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium.
- Preserve guest-first/local-only boundaries, account/instrument isolation, strict opt-in analytics, and existing consent/retention/withdrawal controls.
- Preserve M3 assessment, M4 adaptive-practice, M5 achievements, M5.8 trend-intelligence, and M6 analytics ownership boundaries. Do not duplicate engines or redefine canonical calculations.
- Preserve learner UX: Learn is the primary learning workspace; Songs, Stage, and Tuner remain distinct; Admin is separate and permission-controlled.
- No new paid provider, external API, paid AI, analytics vendor, or recurring cost without explicit Product Owner approval.
- No live Supabase migration, production data operation, GitHub merge, or deployment without explicit authorisation.
- Developer returns must include complete source ZIP, exact baseline identification, changed-file manifest, SHA-256 manifest, raw test logs, acceptance traceability, known limitations, and reproducible test commands.
- Architect independently reviews every return. Developer assertions are not acceptance evidence by themselves.
- UAT may remain deferred and is not a blocker to technical review or unrelated development. Never represent deferred UAT as passed.
- Technical acceptance, operational activation, GitHub publication, merge, deployment, and UAT are separate states.
- Owner is final decision-maker for scope, policy, release, deployment, data operations, and costs.

## 13. Change control and plan maintenance

This plan is the current controlling development plan. Update it whenever the Product Owner approves a material scope, sequence, policy, or architecture decision. Each revision must include revision date, change summary, decision provenance, and affected workstreams. Developer kits must cite this plan revision and identify any requested deviation explicitly.

No milestone should silently convert a proposed workstream into an approved implementation scope. Discovery/architecture work should precede implementation where requirements, source permissions, data availability, cost, or rights are uncertain.


## GitHub publication governance — controlling rule

GitHub publication is governed by `GITHUB_PUBLICATION_GOVERNANCE.md`. The default may be branch-and-PR, but an explicit Product Owner instruction to commit a specified version/package directly to `main` is sufficient authorisation for that commit and its normal automatic GitHub Pages deployment. No redundant confirmation is required. This does not authorise unrelated production operations, force-pushes, history rewriting, or bypassing branch protection.
