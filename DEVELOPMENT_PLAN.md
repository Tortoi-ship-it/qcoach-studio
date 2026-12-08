# QCoach Studio — Unified Development Plan

**Document ID:** QCS-PLAN-001  
**Revision:** 2.1  
**Plan date:** 8 December 2026  
**Plan authority:** Product Owner directions recorded through 8 December 2026  
**Current technically accepted implementation baseline:** M6.4 R4 (qualified)  
**Verified repository:** `Tortoi-ship-it/qcoach-studio`, branch `main`  
**Verification point:** `b1b047902806b4cd70213153f4f87dc4daaffd4d`  
**Status:** Authoritative planning baseline; planned work is not implementation acceptance.

---

## 1. Purpose and authority

This is the consolidated development plan for QCoach Studio. It records accepted implementation status, remaining Charter M6 analytics work, separate legal and music-rights workstreams, M3 assessment/song-bank audit, and M7 platform-readiness work.

`ROADMAP.md` is the concise repository-facing summary; this document is the controlling detail. If a future developer kit conflicts with this plan, stop and raise the conflict for Product Owner resolution rather than silently changing scope.

M6.4–M6.6 are the remaining Charter M6 analytics workstreams. M6.7–M6.9 are separately governed legal, rights and catalogue-administration workstreams requested by the Product Owner; their labels do not imply that they were in the original Charter M6 scope.

## 2. Current accepted implementation position

| Area | Current position | Qualification / outstanding item |
|---|---|---|
| M0–M5.9 | Accepted historical implementation baseline | Owner UAT remains deferred where not explicitly recorded complete. |
| M6.1 Analytics Foundation | Technically accepted | Daily retention-purge scheduler is defined in migration code but not registered/verified in live Supabase. Operational closeout is separate. |
| M6.2 Practice & Retention Insights | Technically accepted | Owner UAT deferred. |
| M6.3 Onboarding & Funnel Insights | Technically accepted with qualification | First-practice event means first qualifying activation observed after account-wide cloud-history verification; unsynchronised offline activity on another device cannot be proven absent. Subscription funnel remains unsupported without approved subscription-intent and paid-activation taxonomy. |
| M6.3.1.1 | Technically accepted | Cross-instrument account-wide history guard implemented; unsynchronised offline practice on another device remains undiscoverable. |
| M6.4 R4 | Technically accepted with qualifications | Trusted disclosure boundary closed in code/evidence. Owner UAT and external approvals remain open; live Supabase and production activation are not authorised. |
| GitHub `main` | R4 source upload and documentation present at verified commit | Verified head at plan preparation: `b1b047902806b4cd70213153f4f87dc4daaffd4d`. Re-check before any write. |
| Owner UAT | Deferred | Not a prerequisite for technical review or unrelated development; never report as passed. |

### M6.4 R4 technical position

R4 is the accepted M6.4 technical return. It removes caller-controlled SQL governance scope, uses a server-side canonical reporting domain and persistent disclosure ledger, removes public JS authoritative-ledger construction/reset, and makes browser-local report construction explicitly non-authoritative. The service-role-only SQL gateway must only be called through a trusted server-side component. Never expose a service-role key in browser code.

The developer reports 266/266 Node tests, PostgreSQL/pgTAP and concurrency evidence, and five Chromium scenarios. The prior architect reviewed the ZIP, source manifest and evidence but did not independently rerun every environment-specific suite. Preserve this distinction in future reports.

Open gates: Owner UAT; Counsel, Privacy, Security/IAM and Operations approvals; trusted server-side reporting consumer/deployment review. No live Supabase migration/RPC grant, `pg_cron` registration, production activation, Admin UI, billing experiment, paid service or deployment is authorised.

Technical acceptance is not UAT approval, GitHub publication, live Supabase operational activation, production deployment, or release approval.

## 3. Formal delivery order

The current next analytics workstream is **M6.5 Abandonment & Journey Diagnostics**, followed by M6.6 Analytics Consolidation & M6 Readiness. The broader owner-directed workstream sequence is:

1. M6.5 Abandonment & Journey Diagnostics.
2. M6.6 Analytics Consolidation & M6 Readiness.
3. M3 Assessment and Song-Bank Audit — verify its actual status and dependencies before scheduling further work.
4. M6.7 Legal, Terms, Disclaimers & Content Governance.
5. M6.8 Existing Song Catalogue Copyright & Rights Clearance.
6. M6.9 Song Discovery, Rights Verification & Admin Assist.
7. M7 Android & iOS Readiness.

M6.1 scheduler operational closeout remains a separately authorised operational task and does not block unrelated development. No live Supabase action is authorised by this plan. The incoming architect must inspect GitHub for any intervening work and must not assume that a milestone is complete merely because it appears in this plan.

## 4. M3 Assessment and Song-Bank Audit — prerequisite work package

### 4.1 Source-grounded M3 contracts

The accepted source contains a six-instrument assessment blueprint with instrument-specific signal methods, competency dimensions, confidence states and explicit physical-technique non-claims. The M3 mastery report specifies:
- Two qualifying independent demonstrations in separate sessions.
- Each qualifying demonstration requires `audio_independent`, high or medium confidence, score at least 75 by default, no downgrade reasons and no interruption.
- Same-session repeats do not count as a separate demonstration.
- A delayed independent retention check is due no earlier than seven UTC days after the second qualifying demonstration.
- Mastery and retention states are append-only and do not block the guided path.

The existing source audit did not establish that a five-song pool per milestone/test is implemented. Nor should eight QCoach level labels automatically be assumed to equal eight test-out milestones. Verify against syllabi, test-out definitions, code, packs and tests.

### 4.2 Product Owner requirement to validate and formalise

The intended assessment design is a minimum pool of **five eligible musical items per applicable instrument × milestone/test combination**, with randomised selection so learners cannot pass by repeatedly practising only one memorised song.

The audit must determine:
- What constitutes a milestone/test in each of the six instrument syllabi.
- Whether each test requires a song or whether a musical exercise, etude, scale, rhythm pattern, sight-reading task or technical study is more valid.
- Whether five is a minimum pool size or target; distinguish compositions from instrument-specific arrangements.
- How equivalent difficulty and competency coverage are maintained.
- How repeat attempts avoid predictable selection while remaining fair and auditable.
- Whether current scoring signals validly assess the competency without claiming unobservable physical technique.

Until the audit is complete, treat five eligible items as intended design, not verified implementation.

### 4.3 Audit deliverables

- Six-instrument × milestone/test coverage matrix.
- Existing song/asset inventory mapped to instrument, level, competency and assessment eligibility.
- Current grading/competency mapping and gaps.
- Verification of randomisation, anti-repetition, attempt history and fairness.
- Recommendation on song versus exercise for each test.
- Rights-cleared catalogue demand forecast and priority list.
- Decision register for proposed changes to scoring, thresholds or mastery logic.

**Non-regression:** preserve accepted M3 scoring and mastery/retention contracts unless the Product Owner explicitly approves a change supported by assessment rationale and independent QA.

## 5. M6.7 — Legal, Terms, Disclaimers & Content Governance

**Purpose:** Establish QCoach's legal and user-facing governance framework before wider public distribution.

**Scope:** Product positioning, educational/coach outputs, music-learning functionality, user content, third-party embeds, analytics/account processing, applicable jurisdictions, Terms of Use, Privacy Notice, age/minor provisions where applicable, disclaimers, acceptable-use rules, content notices, limitation-of-liability wording, audio-assessment limitations, content complaints, rights complaints, takedowns, escalation, correction, retention and third-party platform terms.

**Constraints:** disclaimers do not cure infringement or replace rights clearance, privacy compliance, secure design or accurate product claims. AI-generated drafting is not a legal opinion. Do not promise zero legal liability.

**Exit evidence:** counsel-reviewed policy set, approved in-product placement, governance owner, takedown/escalation workflow, jurisdictional assumptions and documented approval.

## 6. M6.8 — Existing Song Catalogue Copyright & Rights Clearance

**Purpose:** Audit every song and separable song-related asset currently included in QCoach and establish a conservative, fail-closed rights process.

**Initial inventory reference:** a previous source audit counted 216 song entries across six catalogue files. This is a starting point, not a rights-cleared count; regenerate from the exact accepted source snapshot.

**Rights policy default:** accept verified public-domain material, CC0 material, or original material for which QCoach has documented ownership/assignment. Other licence categories require explicit Product Owner approval and legal review. Public availability, searchability, free download or a platform link does not establish permission.

Audit each component independently: composition/title/metadata; lyrics/translations; chord charts, tablature, sheet music, arrangements and transcriptions; MIDI, backing tracks, recordings, performances, samples and audio; artwork; and external video/audio links and embeds.

**Required workflow:**
1. Inventory each song and separable asset with stable catalogue and asset IDs.
2. Record creator, rights holder, source/provenance, acquisition date, jurisdiction, rights basis, licence/version, permitted use, attribution, restrictions, evidence, reviewer and review date.
3. Verify composition and each arrangement/recording/translation/artwork independently.
4. Quarantine missing, ambiguous, conflicting, expired or unverifiable evidence. Quarantined items must not be shipped, rendered, downloaded, cached or distributed as QCoach content.
5. Require human review; refer ambiguous/high-risk cases to counsel.
6. Use automated metadata/source checks as screening, never as conclusive legal certification.
7. Enforce fail-closed rights status in import, pack generation, validation, runtime catalogue loading and release checks.
8. Establish re-review, source-change monitoring, complaint/takedown and audit-log procedures.

**Exit evidence:** reconciled inventory, per-asset rights register, approved/quarantined/removed counts, evidence, legal review of ambiguous cases, fail-closed tests and operating procedure.

## 7. M6.9 — Song Discovery, Rights Verification & Admin Assist

**Purpose:** Provide a controlled administrator workspace to discover, evaluate and onboard additional suitable songs/exercises, with rights evidence and assessment mapping.

### 7.1 Admin experience

Place the module within a permission-controlled Admin area under Settings, not learner navigation. Include Song Catalogue/assets, Song Discovery candidate queue, Rights Register/evidence review, Assessment Bank/coverage, approval/quarantine/rejection/takedown states, and read-only aggregate admin analytics. Admin routes/actions require server-side authorisation; hiding browser controls is not access control.

### 7.2 Discovery inputs and ranking

Support instrument, level/difficulty, milestone/test, competency/technique, style/language/region and optional duration/tempo. Candidate ranking may consider suitability, competency alignment, difficulty, arrangement availability, metadata quality, source reliability and defensible popularity evidence. Raw search ranking must not be described as popularity; ranking never overrides rights eligibility.

### 7.3 Source discovery and rights verification

Use public-domain registries, trusted cultural/library catalogues, open-score repositories and source APIs only where terms/access permit intended use. “Open source” is not synonymous with public domain. Document source owner, terms, licence semantics, attribution, API/access restrictions, rate limits, retention and permitted ingestion/display.

Candidate states:
- `discovered` — search result only; not eligible for use.
- `metadata_checked` — identity/provenance fields checked.
- `rights_evidence_pending` — missing/incomplete rights evidence.
- `human_review_required` — conflicting/ambiguous/jurisdiction-sensitive evidence.
- `rights_approved` — approved under policy by authorised reviewer.
- `rejected` — rights or suitability failure.
- `quarantined` — previously available item blocked pending review.
- `catalogue_published` — approved item passed content and assessment checks.

Only `rights_approved` candidates with complete asset-level records and assessment suitability may be published. No paid/recurring search provider or API without explicit Product Owner approval.

### 7.4 Human approval and audit trail

The engine suggests; an authorised human approves. Preserve source snapshots/URLs, licence evidence, checks, confidence rationale, reviewer identity/role, timestamps, changes and decision history. Provide emergency disable/takedown and ensure caches/pack builds respect blocked state.

### 7.5 Song pool and assessment integration

Use the M3 audit's approved instrument × milestone/test matrix as demand specification. Five eligible items per applicable pool applies only after the M3 audit confirms test taxonomy. Do not publish incomplete pools as assessment-ready. Random selection must be unbiased among equivalent eligible items, auditable, resistant to predictable repeats and preserve competency/difficulty coverage. Cross-instrument reuse requires independently cleared arrangements and valid assessment mapping.

### 7.6 Admin analytics integration

Expose accepted analytics in read-only, role-appropriate views, clearly labelled by maturity/limitations. Integrate M6.4/M6.5 metrics only after their respective acceptance. Do not invent unsupported subscription conversion or abandonment metrics, expose raw personal data or bypass consent.

**Exit evidence:** source registry/terms matrix, discovery prototype, rights-evidence pipeline, human approval, fail-closed publication gate, catalogue/assessment integration, admin permissions, audit logs, cost/privacy review and independent QA.

## 8. M6.4 — Experimentation & Cohort Insights (technically accepted R4)

**Purpose:** Privacy-safe, evidence-based controlled experiments and cohort analysis.

**Accepted technical boundary:** server-side canonical governance scope; persistent disclosure ledger; service-role-only authoritative SQL reporting gateway; JS authoritative reporting entry point routed to that gateway; browser/local preview explicitly non-authoritative; primary and complementary `k=10` suppression. Caller-controlled governance scope and caller-created authoritative ledgers are disallowed.

**R4 evidence reported by developer:** 266/266 Node tests; static syntax/secret check; local PostgreSQL 15.20 suite with 24/24 pgTAP plus race/adversarial/rollback tests; Chromium 5/5. Previous architect reviewed report, manifest and evidence but did not independently rerun every suite.

**Open gates and constraints:** Owner UAT deferred; Counsel, Privacy, Security/IAM and Operations approvals outstanding; no live Supabase migration/RPC grant, `pg_cron`, production reporting consumer, Admin UI, billing experiment, paid service or production activation authorised. Service-role key must never enter browser code. Any authoritative consumer must call via a trusted server-side component.

## 9. M6.5 — Abandonment & Journey Diagnostics (next workstream)

**Purpose:** Understand where users pause or leave key learning journeys without misclassifying ordinary inactivity as abandonment.

**First step:** source-grounded data-readiness audit of existing event producers, consent/opt-in state, retention/deletion, account and instrument isolation, event quality, timestamp semantics, and existing journey-relevant data. Separate verified facts from gaps and proposed instrumentation.

**Definitions to establish:** journey entry/start, progress, pause, resume, completion, expiry and potentially abandoned. Inactivity alone is not proof of abandonment. Define evidence thresholds, observation windows, minimum evidence, late-arriving/offline events, cross-device limitations, deduplication and confidence. Do not label a learner as abandoned where evidence only supports “inactive” or “no recent event”.

**Privacy and minimisation:** use only approved, consented, minimised data and safe segmentation. Do not collect free-text, personal, audio or unnecessary device/location data. Do not bypass analytics consent. Preserve guest-local boundaries and account isolation. Document unsupported inferences and data gaps.

**Approval boundary:** no new event, field, taxonomy, schema, migration, collection code, consent change, paid service, third-party provider or production operation without separate Product Owner decision and relevant privacy/security review.

**Exit evidence:** approved journey definitions, source-referenced data-readiness audit, data-quality limitations, privacy/cost review, decision register, regression coverage and independent QA. Do not begin implementation until data availability and any new instrumentation approvals are explicit.

## 10. M6.6 — Analytics Consolidation & M6 Readiness

**Purpose:** Consolidate M6 outputs and establish whether Charter M6 outcomes are supported by available evidence.

Reconcile metrics/dashboards across Practice/Retention, Onboarding, Experiments and Journey Diagnostics. Validate lineage, consent, retention, deletion, account isolation, quality and cost. Label unavailable/low-confidence/unsupported metrics. Produce M6 closure report, operational dependencies, limitations and M7 recommendations.

**Exit evidence:** consolidated metric catalogue, QA and privacy/cost evidence, documented limitations and Product Owner review.

## 11. M7 — Android & iOS Readiness

Proceed to native packaging readiness after relevant product, analytics, legal and rights-governance prerequisites have been reviewed. Preserve web/PWA-first architecture and later Capacitor packaging direction. No paid services/recurring costs without explicit approval.

## 12. Cross-cutting engineering and governance rules

- Preserve six first-class instruments: Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium.
- Preserve guest-first/local-only boundaries, account/instrument isolation, strict opt-in analytics and existing consent/retention/withdrawal controls.
- Preserve M3 assessment, M4 adaptive-practice, M5 achievements, M5.8 trend-intelligence and M6 analytics ownership boundaries. Do not duplicate engines or redefine canonical calculations.
- Preserve learner UX: Learn primary; Songs, Stage and Tuner distinct; Admin separate and permission-controlled.
- No paid provider, external API, paid AI, analytics vendor or recurring cost without explicit Product Owner approval.
- No live Supabase migration, production data operation, cron registration, billing activation, account-deletion executor activation or deployment without explicit authorisation.
- Developer returns include complete source ZIP, exact baseline, changed-file manifest, SHA-256 manifest, raw test logs, acceptance traceability, limitations and reproducible commands.
- Architect independently reviews each return. Developer assertions alone are not acceptance evidence.
- UAT may remain deferred and is not a blocker to technical review/unrelated development. Never represent deferred UAT as passed.
- Technical acceptance, operational activation, GitHub publication, merge, deployment and UAT are separate states.
- Product Owner is final decision-maker for scope, policy, release, deployment, data operations and costs.

## 13. Change control and plan maintenance

Update this plan whenever the Product Owner approves a material scope, sequence, policy or architecture decision. Each revision must include revision date, change summary, decision provenance and affected workstreams. Developer kits cite the plan revision and identify deviations.

No milestone may silently convert proposed work into approved implementation. Discovery/architecture precedes implementation where requirements, source permissions, data availability, cost or rights are uncertain.

## GitHub publication governance — controlling rule

GitHub publication is governed by `GITHUB_PUBLICATION_GOVERNANCE.md`. An explicit Product Owner instruction to commit a specified version/package directly to `main` is sufficient authorisation for that commit and its normal automatic GitHub Pages deployment. No redundant confirmation is required. This does not authorise unrelated production operations, force-pushes, history rewriting or bypassing branch protection.
