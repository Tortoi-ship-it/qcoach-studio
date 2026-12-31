# QCoach Studio — Unified Development Plan

**Document ID:** QCS-PLAN-002  
**Revision:** 3.16  
**Plan date:** 30 December 2026  
**Status:** Controlling forward-looking development plan, published on GitHub `main`; Product Owner decisions remain the highest authority.  
**Supersedes:** `DEVELOPMENT_PLAN.md` Revision 3.14 (earlier revisions remain historical)  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Latest verified GitHub `main`:** `3ebc06cd137327fc397793484080413c56f9fd3c` (31 December 2026). W1.2-SBA R8 implementation and documentation are published. R8 is accepted for repository publication, not release or hosted deployment. Always fetch current `main` before further work.  
**Current accepted implementation references:** M6.4 R4 (qualified); M6.6 published with programme readiness NOT_READY; FW-01 CAL-01 R1.1 accepted for software integration at `1201175df480fef8e6e0cd8a43aeb084cdaa55c9`.  
**Product Owner:** QCoach Studio owner  
**Plan authority:** Product Owner decisions and directions recorded through 29 December 2026  
**Controlling-document rule:** Once uploaded and designated by the Product Owner, this document is the controlling detailed development plan. `ROADMAP.md` remains a concise index and must point to this file. Historical milestone records remain historical evidence and are not rewritten by this plan.

---

## 0. Supersession notice and interpretation

> **SUPERSEDES:** Revision 3.14 is the controlling forward-looking development plan and supersedes Revision 3.13. Earlier revisions remain historical evidence and must not be deleted.

This plan expands the previous development plan to include the complete product-readiness path: analytics, assessment/song-bank audit, legal and content governance, rights clearance, catalogue discovery/admin tooling, reusable PWA and Android beta-testing operations, commercialisation, launch operations, and final native distribution.

The plan deliberately distinguishes:
- **Implemented / technically accepted:** evidence exists in the repository and/or an accepted milestone return.
- **Technically accepted with qualifications:** implementation review passed within stated limits, but operational, legal, security, privacy, UAT or deployment gates remain.
- **Planned:** not yet implemented or not yet accepted.
- **Proposed policy or product decision:** requires explicit Product Owner approval.
- **Operationally authorised:** a separate approval state; technical acceptance does not authorise production operations.

A future architect must not infer that a workstream is complete because it is described here. Verify current GitHub `main`, milestone packages, implementation reports, tests and decision records before starting each workstream.

### 0.1 Required first actions for the incoming architect

1. Read this complete plan, `ROADMAP.md`, `README.md`, `PROJECT_MANIFEST.md`, `GITHUB_PUBLICATION_GOVERNANCE.md`, and relevant milestone implementation/acceptance reports.
2. Verify current `main` HEAD and identify any changes after the source baseline recorded above.
3. Reconcile actual completion status for M3 Assessment/Song-Bank Audit and M6.5–M6.9; do not assume the sequence has stood still.
4. Produce a source-grounded status report: implemented, technically accepted, accepted with qualifications, pending review, not started, blocked, and operationally unauthorised.
5. Identify conflicts between repository documentation and implementation. Raise them; do not silently choose one.
6. Preserve all approved architecture and product decisions unless the Product Owner explicitly changes them.
7. For each milestone, prepare a self-contained developer handoff with exact baseline, context, scope, exclusions, design rationale, requirements, acceptance criteria, tests, deliverables and rollback/limitations.
8. Obtain Product Owner approval before new scope, paid services, external APIs, production operations, data collection changes or release activation.

---

## 1. Product purpose, positioning and non-negotiable foundation

QCoach is a music-specific learning and coaching product. It is intended to help learners make demonstrable musical progress through a clear guided path, practical exercises, songs, instrument-aware feedback and a useful virtual coach.

### 1.1 Product positioning

Position QCoach as a general music-learning platform with a strong worship-music specialisation. It is **not** a worship-only product. Repository and website copy must not imply that learners must be worship musicians or that other musical goals are unsupported.

### 1.2 Six-instrument product vision with phased delivery priority

1. Ukulele
2. Guitar
3. Piano
4. Bass
5. Harmonica
6. Harmonium

All six instruments remain first-class components of the long-term product vision, with their approved competency frameworks preserved. Product Owner-approved delivery priority is phased: Wave 1 Ukulele + Guitar; Wave 2 Piano + Bass; Wave 3 Harmonium + Harmonica. This supersedes the earlier equal/in-parallel delivery priority. Later-wave instruments are not cancelled or reduced in long-term scope; their instrument-specific implementation follows completion/acceptance of the preceding wave.

### 1.3 Learner experience

- Learn is the primary/default learning workspace.
- Songs, Stage and Tuner remain distinct destinations.
- Bottom navigation: Learn, Songs, Stage, Tuner.
- Stage owns performance controls; do not move play/tempo/strumming controls onto Learn.
- Tuner is available only for supported string instruments: Ukulele, Guitar and Bass.
- Guest-first experience: do not force account creation before a meaningful first learning outcome where technically and legally appropriate.
- Guest data remains local and is not silently synchronised to an account.
- Signed-in data is account-scoped; learner profiles and instruments must not leak progress, achievements or conversations across accounts/profiles.
- Mobile-first, musician-centric, calm and polished. Avoid developer/admin-dashboard visual language in learner experiences.
- One primary Coach persona with instrument-specific specialist competence. Text and voice are user-controlled.
- The Coach must not invent musical correctness or override deterministic assessment/mastery rules.

### 1.4 Architecture direction

- Web/PWA first.
- Shared product logic, identity, learning state, content model, subscription domain and entitlement resolver.
- Capacitor/native packaging is the intended route for native distribution, subject to a technical readiness assessment.
- Android is the first native distribution target; iOS follows.
- Avoid duplicate product implementations for web, Android and iOS.
- Preserve model-independent Coach architecture. An LLM is not a launch dependency and may not override deterministic mastery, assessment or safety boundaries.
- Offline/on-device inference and TTS may be explored later; no paid model or voice provider without approval.

---

## 2. Current repository and implementation position

### 2.1 Source snapshot reviewed

The repository files reviewed for this plan were:
- `DEVELOPMENT_PLAN.md` Revision 2.1
- `ROADMAP.md` Revision 2.1
- `PROJECT_MANIFEST.md`
- `README.md`

The source baseline recorded in those documents was `b1b047902806b4cd70213153f4f87dc4daaffd4d`. Re-check `main` before applying this plan.

### 2.2 M0–M5.9

M0–M5.9 are recorded as accepted historical implementation baseline. This does not imply every item has completed Owner UAT. Preserve milestone-specific acceptance records and qualifications.

M5.9 UI/UX Completion covered eight secondary screens: Welcome/Onboarding, Instrument Selection, My Journey, Level Readiness, My Progress, Achievements, Settings and Coach Preferences. Preserve the accepted screen and design-system decisions.

### 2.3 M6.1–M6.4

| Workstream | Recorded position | Qualification / outstanding work |
|---|---|---|
| M6.1 Analytics Foundation | Technically accepted | Daily retention-purge scheduler is defined in migration code but registration and live operational verification in intended Supabase remain outstanding. |
| M6.2 Practice & Retention Insights | Technically accepted | Owner UAT deferred unless later evidence records completion. |
| M6.3 Onboarding & Funnel Insights | Technically accepted with qualification | `onboarding.first_practice_activated` means first qualifying activation observed after account-wide cloud-history verification; unsynchronised offline practice on another device cannot be ruled out. Subscription funnel remains unsupported. |
| M6.3.1.1 | Technically accepted | Cross-instrument account-wide history guard implemented; offline unsynchronised history limitation remains. |
| M6.4 R4 Experimentation & Cohort Insights | Technically accepted with qualifications | Owner UAT and Counsel/Privacy/Security/IAM/Operations approvals remain open; live Supabase and production activation are not authorised. |

M6.4 R4 technical boundary includes server-side canonical reporting scope, persistent disclosure ledger, restricted service-role-only SQL gateway and browser-local preview explicitly non-authoritative. `k=10` suppression is a disclosure control, not anonymisation or differential privacy. Never expose service-role credentials to browser code.

Developer-reported R4 evidence includes 266/266 Node tests, PostgreSQL/pgTAP and concurrency evidence, static syntax/secret checks and five Chromium scenarios. These were developer-reported results and reviewed as evidence; do not describe them as independently rerun by the architect unless that actually occurs.

### 2.4 M6.4 open gates

- Owner UAT.
- Counsel/Privacy decision on retention TTL and DSAR treatment for account-linked audit records.
- Privacy/Ops retention and reset governance for the disclosure ledger.
- Security/Ops production IAM privilege separation.
- Trusted server-side reporting consumer/deployment review.
- Live Supabase migration/RPC execution, grants, `pg_cron` registration and production activation remain unauthorised unless separately approved.

M6.4 explicitly does not deliver billing, checkout, subscription commerce, paid entitlements, payment collection or commercial conversion analytics.

### 2.5 Existing commercial implementation gap

The reviewed source position recorded:
- `src/core/plan-catalogue.js`: Free active; Pro hidden/disabled placeholder; no approved live pricing or paid checkout.
- `src/core/billing-boundary.js`: disabled mock adapter; no live charges or verified provider webhooks.
- `src/core/entitlements.js` and Supabase edge function: server-authoritative entitlement reading and fail-closed capability checks exist, but no provider-backed purchase, renewal, refund or chargeback lifecycle.
- M6.3 funnel taxonomy does not support subscription intent/paid activation.
- M6.4 scope excludes monetisation experiments.

The commercial gap is the full chain: **offer → checkout → verified payment → subscription ledger → entitlement → renewal/cancellation/refund/dispute → customer support → financial reconciliation → commercial measurement.**

---

## 3. Delivery sequence and programme structure

The following is the forward-looking sequence. If repository evidence shows that a workstream has already been completed, the architect must validate and close it with evidence rather than repeat it. Do not silently reorder or omit work.

### Phase A — Analytics and evidence foundations

1. **M6.5 — Abandonment & Journey Diagnostics** (next analytics workstream).
2. **M6.6 — Analytics Consolidation & M6 Readiness.**

### Phase B — Assessment and content readiness

3. **M3 — Assessment and Song-Bank Audit** (reconcile actual completion and dependencies first).
4. **M6.7 — Legal, Terms, Disclaimers & Content Governance.**
5. **M6.8 — Existing Song Catalogue Copyright & Rights Clearance.**
6. **M6.9 — Song Discovery, Rights Verification & Admin Assist.**

### Instrument product delivery waves — Product Owner decision 17 December 2026

This is the controlling instrument-specific development sequence. It supersedes the earlier equal-priority/in-parallel implementation approach.

| Wave | Instruments | Delivery objective | Entry/exit control |
|---|---|---|---|
| Wave 1 | Ukulele + Guitar | Complete end-to-end learning and commercial-ready instrument experiences; first instrument launch | Shared foundations and relevant legal/content/assessment gates ready; both instruments pass their own acceptance and validation gates |
| Wave 2 | Piano + Bass | Complete end-to-end instrument experiences using the proven shared platform | Start after Wave 1 acceptance; instrument-specific content and assessment validation required before release |
| Wave 3 | Harmonium + Harmonica | Complete end-to-end instrument experiences, including their instrument/tradition-specific requirements | Start after Wave 2 acceptance; Indian-music-first Harmonium and 10-hole C diatonic Harmonica restrictions remain controlling |

"End-to-end" includes curriculum and content, lesson/practice journeys, valid assessment and evidence, progression/readiness, rights-cleared song experience, Coach support, UX, analytics, QA, support and instrument entitlement integration. A wave is not complete merely because screens or lesson records exist.

Shared platform capabilities (identity, content contracts, entitlement resolver, subscription domain, common UI, telemetry and reusable QA infrastructure) should be built once and remain compatible with all six instruments. Do not create six parallel implementations. Common competencies should be implemented once where possible, but learner-facing teaching and assessment must be prioritised for the active wave. Preserve all later-wave competency definitions and mappings; defer their instrument-specific implementation rather than deleting or rewriting them.

For assessment validity, the T0/calibration and reliability work must be executed first for Ukulele and Guitar, then extended to Piano/Bass and Harmonium/Harmonica before making instrument-specific calibrated or mastery claims for those waves. A shared software fix may be implemented once, but acceptance must include the current wave's tasks and must not falsely imply later-wave instrument validation.

The three waves are sequential for instrument-specific product delivery. Cross-cutting architecture and legal/operational foundations may progress earlier or in parallel where dependencies permit, but they must not be used to claim that all six instrument experiences are being developed simultaneously.

### Phase C — Reusable testing and beta operations

7. **T0 — Reusable PWA/Android Testing Infrastructure and Beta Operations.** This is an enabling workstream. It must be implemented before the first broad external beta and must be reused for every future milestone beta. It may be designed in parallel with M6.5/M6.6, but must not disrupt their approved scope.

### Phase D — Commercialisation and controlled launch

8. **M7.0 — Commercial Strategy, Commerce and Controlled Launch**, delivered through the sub-workstreams in Section 11.
9. **M7.1 — Growth, Retention and Commercial Optimisation**, after evidence from the first paid cohort.

### Phase E — Native distribution (final programme stage)

10. **M8.0 — Android Native Packaging, Play Console Testing and Release.**
11. **M8.1 — iOS Native Packaging, App Store Testing and Release.**

**Final development-plan stage:** native app distribution through Google Play and Apple App Store. Native distribution is deliberately last because the PWA, learning engine, content/rights, privacy, support, commerce and reusable testing process must be sufficiently mature first. Android should be completed before iOS.

The Product Owner may authorise limited technical spikes or internal device testing earlier, but public store release remains subject to the M8 gates.

---

## 4. M6.5 — Abandonment & Journey Diagnostics

### 4.1 Purpose

Understand where learners pause, resume, complete or potentially abandon important learning journeys. This helps QCoach improve activation and retention, but the system must not label ordinary inactivity as abandonment without sufficient evidence.

### 4.2 Discovery and data-readiness audit

Before coding:
- Inventory current event producers, consumers, schemas, event names and timestamps.
- Map consent and analytics opt-in requirements to each event.
- Verify retention, deletion, account isolation, guest-local boundaries and cross-device behaviour.
- Identify late-arriving, duplicated, offline and unsynchronised events.
- Distinguish available facts from proposed new data collection.
- Identify data quality, sampling and confidence limitations.
- Document the minimum data necessary for each proposed diagnostic.

### 4.3 Journey model

Define and document:
- Journey eligible/available.
- Journey viewed/entered.
- Journey started.
- Step reached/in progress.
- Paused.
- Resumed.
- Completed.
- Expired, if a defensible product rule exists.
- Potentially abandoned, only where an approved evidence threshold is met.

Inactivity alone is not proof of abandonment. Use explicit labels such as `inactive`, `no_recent_event` or `potentially_abandoned` where certainty is limited. Define observation windows, evidence thresholds, minimum event counts, late-event handling, deduplication and confidence. Do not imply that unsynchronised offline activity on another device is known.

### 4.4 Privacy and controls

- Respect analytics consent and withdrawal.
- Do not collect free text, audio, precise location or unnecessary device data for journey diagnostics.
- Do not bypass guest/local boundaries.
- No new event, field, taxonomy, schema, migration, collection code or consent change without Product Owner approval and appropriate privacy/security review.
- No new paid service or third-party analytics provider without explicit approval.

### 4.5 Deliverables and acceptance

- Source-referenced data-readiness report.
- Approved journey definitions and state-transition table.
- Event/data dictionary with source, purpose, consent, retention and quality status.
- Confidence and inference limitations.
- Privacy/cost review and decision register.
- Implementation only after approval of required instrumentation.
- Unit/integration tests for deduplication, offline/late events, account isolation, consent withdrawal and state classification.
- Independent architect QA and traceable acceptance report.

---

## 5. M6.6 — Analytics Consolidation & M6 Readiness

### 5.1 Purpose

Consolidate M6 outputs and establish whether Charter M6 outcomes are supported by reliable, governed evidence.

### 5.2 Scope

- Reconcile Practice/Retention, Onboarding/Funnel, Experiments/Cohorts and Journey Diagnostics.
- Establish metric definitions, owners, source events, aggregation windows and limitations.
- Validate lineage, consent, retention, deletion, account isolation, quality, access controls and operating cost.
- Identify duplicate, conflicting, unsupported or low-confidence metrics.
- Clearly label metrics unavailable or not supported.
- Do not invent subscription conversion, abandonment or causal claims where event taxonomy/evidence does not support them.
- Produce an M6 closure recommendation and separate operational closeout list.

### 5.3 Deliverables / exit criteria

- Canonical M6 metric catalogue.
- Dashboard/report reconciliation and lineage.
- Privacy/security/cost review.
- Known limitations and unsupported metrics.
- Test evidence and independent QA.
- M6 readiness/closure report for Product Owner decision.
- Open operational gates remain explicitly open until verified.

---

## 6. M3 — Assessment and Song-Bank Audit

### 6.1 Purpose

Verify that QCoach assessments genuinely measure instrument-specific learning outcomes, that the test bank has sufficient breadth, and that learners cannot pass by memorising a tiny repeated pool.

### 6.2 Existing mastery contract to preserve

The accepted source audit recorded:
- Two qualifying independent demonstrations in separate sessions.
- Each qualifying demonstration requires `audio_independent`, high or medium confidence, score at least 75 by default, no downgrade reasons and no interruption.
- Same-session repeats do not count as a separate demonstration.
- A delayed independent retention check is due no earlier than seven UTC days after the second qualifying demonstration.
- Mastery and retention states are append-only and do not block the guided path.

Do not change scoring, mastery or retention contracts without explicit Product Owner approval and assessment rationale.

### 6.3 Five-item pool requirement — audit, then formalise

The Product Owner's intended design is a minimum pool of **five eligible musical items per applicable instrument × milestone/test combination**, with randomised selection. This is a requirement to validate and formalise, not a claim that the current implementation already has such pools.

The audit must determine:
- What constitutes a milestone/test in each of the six syllabi.
- Whether the assessment should use a song, exercise, etude, scale, rhythm pattern, sight-reading task or technical study.
- Whether five is an appropriate minimum pool size for every test type.
- Difficulty equivalence and competency coverage.
- Composition versus instrument-specific arrangement distinctions.
- Anti-repeat rules, attempt history and fairness.
- Whether the scoring signal validly assesses the intended competency without claiming to observe physical technique that the system cannot detect.

### 6.4 Deliverables

- Six-instrument × level/milestone/test coverage matrix.
- Inventory of existing songs, exercises and assessment assets.
- Competency mapping and grading review.
- Verification of randomisation, anti-repetition, attempt history and fairness.
- Recommendation for song versus exercise per assessment.
- Rights-cleared content demand forecast.
- Prioritised gap register and decision record.
- Regression plan preserving existing mastery semantics.

---

## 7. M6.7 — Legal, Terms, Disclaimers & Content Governance

### 7.1 Purpose

Establish a counsel-reviewed legal and user-facing governance framework before public distribution and paid service.

### 7.2 Required scope

- Product positioning and claims.
- Terms of Use / Terms of Service.
- Privacy Notice and data processing disclosures.
- Age eligibility and age-declaration flow.
- Account creation, authentication, guest data and account deletion.
- Analytics/experimentation consent, withdrawal, retention and DSAR handling.
- Coach/AI educational boundaries and limitations.
- Audio assessment accuracy and physical-technique non-claims.
- User-generated content and uploaded media.
- Third-party media embeds, APIs and platform terms.
- Music/content notices, rights complaints and takedown.
- Acceptable use, prohibited conduct and account enforcement.
- Subscription, recurring payment, renewal, cancellation, refund and receipt disclosures.
- Customer support, escalation and complaint handling.
- Jurisdictional assumptions and consumer obligations.
- Limitation-of-liability and disclaimer wording reviewed by counsel.

### 7.3 Age eligibility

The approved initial public-launch direction is **18+**. Continue with Google is preferred; email sign-in is fallback. Google account/email possession does not prove age. Every authentication route must include an explicit 18+ declaration, enforced server-side, with policy version/time recorded. Minimise DOB collection. Define ineligible-account handling. Obtain legal review of India DPDP obligations and any other applicable jurisdictions before public launch.

### 7.4 Deliverables / exit

- Counsel-reviewed policy documents.
- In-product policy acceptance and age declaration implementation specification.
- Consent, withdrawal, retention, DSAR and deletion requirements.
- Content complaint/takedown and escalation workflow.
- Subscription disclosures reviewed before paid launch.
- Legal sign-off record and jurisdictional assumptions.
- Independent QA of implementation and policy placement.

Disclaimers do not cure infringement, privacy non-compliance or insecure design. AI drafting is not legal advice. Do not promise zero legal liability.

---

## 8. M6.8 — Existing Song Catalogue Copyright & Rights Clearance

### 8.1 Purpose

Audit every existing song and separable song-related asset. Establish a conservative, fail-closed rights process so unverified content cannot ship.

### 8.2 Rights policy default

Accept only:
- Verified public-domain material, with jurisdiction and term analysis documented.
- CC0 material, with source and scope recorded.
- Original material for which QCoach has documentary ownership/assignment.

Other licence categories require explicit Product Owner approval and legal review. Public availability, searchability, free download, attribution alone or a platform link does not establish permission.

### 8.3 Component-level rights

Track independently:
- Composition and metadata.
- Lyrics and translations.
- Chord charts, tablature, notation, sheet music and transcriptions.
- Arrangements and adaptations.
- MIDI files.
- Backing tracks, recordings, performances, samples and audio.
- Artwork, photographs and other images.
- Video links, embeds and platform-provided media.
- Any user-submitted or third-party content.

### 8.4 Rights register fields

Each song/asset requires stable IDs and:
- Title/description and component type.
- Creator and rights holder.
- Source/provenance and acquisition date.
- Jurisdiction/territory.
- Rights basis and licence/version.
- Permitted use, distribution, modification, adaptation and commercial-use scope.
- Attribution requirements and restrictions.
- Documentary evidence location and integrity reference.
- Reviewer, review date and approval authority.
- Expiry/review trigger and change history.
- Runtime/build status and quarantine reason where applicable.

### 8.5 Workflow and enforcement

1. Regenerate the inventory from the exact accepted source snapshot; the prior 216-song count is only a starting reference.
2. Reconcile every catalogue entry and every separable asset.
3. Verify composition and arrangement/recording/translation/artwork separately.
4. Quarantine missing, ambiguous, conflicting, expired or unverifiable evidence.
5. Quarantined items must not be shipped, rendered, downloaded, cached or distributed as QCoach content.
6. Require human review; refer ambiguous/high-risk cases to counsel.
7. Automated source checks are screening tools, not legal certification.
8. Enforce fail-closed status in import, pack generation, validation, runtime catalogue loading and release checks.
9. Establish re-review, source-change monitoring, complaint/takedown and audit-log procedures.

### 8.6 Rights status vocabulary

- `PUBLIC_DOMAIN_VERIFIED`
- `LICENSED_VERIFIED` (only where the specific licence is approved for the exact intended use)
- `DIRECT_PERMISSION_VERIFIED`
- `QCOACH_OWNED_VERIFIED`
- `RESTRICTED`
- `UNVERIFIED`
- `QUARANTINED`
- `REJECTED`

No documented clearance means blocked. Status must be component-specific, not merely song-level.

### 8.7 Exit evidence

- Reconciled inventory and asset-level rights register.
- Counts by approved, restricted, quarantined, rejected and unverified status.
- Documentary evidence and legal review of ambiguous cases.
- Fail-closed tests across ingestion/build/runtime.
- Takedown and re-review operating procedure.
- Independent QA and Product Owner acceptance.

---

## 9. M6.9 — Song Discovery, Rights Verification & Admin Assist

### 9.1 Purpose

Provide a permission-controlled administrator workspace to discover, evaluate and onboard suitable songs/exercises with source provenance, rights evidence and assessment mapping.

### 9.2 Admin experience

Place within a permission-controlled Admin area under Settings, not learner navigation. Proposed sections:
- Song Catalogue and asset inventory.
- Song Discovery candidate queue.
- Source registry and terms/access matrix.
- Rights Register and evidence review.
- Assessment Bank and pool coverage.
- Approval, quarantine, rejection and takedown queues.
- Read-only aggregate admin analytics.

Every admin route/action must be server-authorised. Hiding a control in the browser is not access control.

### 9.3 Discovery criteria

Support filters for:
- Instrument.
- Level/difficulty.
- Milestone/test.
- Competency/technique.
- Style, language and region.
- Optional tempo/duration where relevant.

Ranking may consider suitability, competency alignment, difficulty equivalence, arrangement availability, metadata quality, source reliability and defensible popularity evidence. Search rank must not be described as popularity. Popularity never overrides rights eligibility.

### 9.4 Source and provider governance

Potential sources include public-domain registries, trusted cultural/library catalogues, open-score repositories and source APIs only where terms and access permit intended use. “Open source” is not synonymous with public domain.

Document source owner, terms, licence semantics, attribution, API/access restrictions, rate limits, retention, permitted ingestion/display, provenance and review date. No paid/recurring search provider or API without explicit Product Owner approval.

### 9.5 Candidate lifecycle

- `discovered`
- `metadata_checked`
- `rights_evidence_pending`
- `human_review_required`
- `rights_approved`
- `rejected`
- `quarantined`
- `catalogue_published`

Only candidates with complete asset-level rights approval and assessment suitability may be published. Search/AI systems suggest; authorised humans approve.

### 9.6 Song pool and assessment integration

Use the M3 audit's approved instrument × milestone/test matrix as the demand specification. Five eligible items per applicable pool applies only after the M3 audit confirms the test taxonomy. Do not label incomplete pools assessment-ready. Random selection must be unbiased among equivalent eligible items, auditable, resistant to predictable repeats and preserve competency/difficulty coverage. Cross-instrument reuse requires independently cleared arrangements and valid assessment mapping.

### 9.7 Admin analytics

Use accepted analytics only after the relevant milestone is accepted. Label metric maturity and limitations. Do not invent unsupported subscription conversion or abandonment metrics, expose raw personal data or bypass consent.

### 9.8 Exit evidence

- Source registry and terms matrix.
- Discovery prototype and candidate workflow.
- Rights evidence pipeline.
- Human approval and audit trail.
- Fail-closed publication gate.
- Catalogue/assessment integration.
- Admin permission tests.
- Emergency disable/takedown behaviour.
- Privacy, security and cost review.
- Independent QA and Product Owner acceptance.

---

## 10. T0 — Reusable PWA/Android Testing Infrastructure and Beta Operations

### 10.1 Purpose

Create one repeatable testing operating system for QCoach. Every meaningful milestone beta should use the same release identification, tester roster, feedback intake, triage, issue tracking, regression and closure process. This is not a one-off tester exercise.

The PWA is the **primary functional beta channel**. Android testing is a smaller, separate device/distribution validation track. Later iOS testing reuses the same framework with platform-specific checks.

### 10.2 Channel strategy

**PWA beta**
- Host a versioned PWA beta using GitHub Pages if the repository/build and privacy model support it.
- Identify each build by version, build ID and source commit SHA.
- Publish release notes, known limitations and a tester guide.
- Use a dedicated beta URL/build/deployment path where practical.
- A public GitHub Pages URL is not private access control. If access restriction is required, implement a suitable application-level tester gate or use an appropriate private preview environment.
- Do not expose secrets, service-role keys, private API credentials or tester information in the client bundle or repository.
- Keep production and beta data/environment boundaries explicit.

**Android**
- Use Google Play internal testing for early installation/device checks.
- Use Google Play closed testing for the formal eligibility test where the account rule applies.
- Do not confuse a PWA link, APK sideload or internal test with the qualifying closed test.
- Test installation, upgrade, permissions, audio, lifecycle, background/resume, device compatibility and store distribution.

**iOS**
- Defer public iOS distribution until M8.1.
- Use Apple-supported pre-release distribution/testing mechanisms and platform-specific review requirements at that stage.
- Reuse the same tester IDs, feedback forms, release register and triage process.

### 10.3 Feedback architecture

Required workflow:

`PWA / Android beta build`
→ `Tally structured feedback forms`
→ `private raw response store`
→ `tester identity separation`
→ `triage and deduplication`
→ `sanitised GitHub issues / milestone records`
→ `developer fix and tests`
→ `independent QA`
→ `new beta build and tester closure`.

Tally may feed a private Google Sheet or controlled database. API/webhook automation can be added after the manual process is proven. Start with a reliable low-cost workflow; do not build a custom feedback platform unless evidence justifies it.

**Privacy boundary:** raw submissions, names, emails, phone numbers, contact mapping, personal screenshots, device identifiers and sensitive narratives must not be placed in a public GitHub repository. Keep contact identity mapping separately from pseudonymous tester IDs. GitHub receives only reviewed, sanitised, actionable engineering records. Use a private repository or private operational store for sensitive material.

### 10.4 Tester identity and cohort management

- Assign a unique pseudonymous tester ID.
- Keep tester contact details in a restricted private roster.
- Record cohort, instrument, skill level, platform/device class, consent, invite/accept dates, build tested and participation status.
- Do not include tester personal details in source code, commits, public issues or public release notes.
- Define retention/deletion periods and consent wording before collection.
- Do not ask testers for passwords, payment details or unnecessary personal information.

### 10.5 Standard Tally form inventory

Create reusable forms:
1. Tester application and screening.
2. First-use / moderated usability observation.
3. Bug report.
4. Post-lesson learning pulse.
5. Day-7 check-in.
6. Day-21/28 exit and learning outcome.
7. Android closed-test pulse.
8. Withdrawal/exit reason.
9. Optional pricing/package research form after commercial review.

Each form must capture tester ID, cohort and build ID where relevant. Ask about actual behaviour and observed outcomes, not only intentions or generic satisfaction. Avoid leading questions. Attachments and screen recordings require explicit consent and redaction instructions.

### 10.6 GitHub engineering integration

Create reusable issue templates and labels for:
- Bug / regression.
- Usability / UX.
- Musical accuracy / pedagogy.
- Content / rights.
- Accessibility.
- Device/browser compatibility.
- Privacy/security incident (sensitive incidents must use private handling, not public issues).
- Feature request / research observation.

A developer-ready issue must include:
- Pseudonymous tester ID if needed.
- Build/version and commit SHA.
- Platform, browser/device class and OS version.
- Reproduction steps.
- Expected versus actual result.
- Frequency and severity.
- Sanitised evidence.
- Related milestone/workstream.
- Acceptance criteria and regression tests.
- Owner and status.

Use GitHub Projects/Issues as the engineering system of record, not as the raw personal-data store. Automation may create issues only after sanitisation and review. No direct raw Tally-to-public-GitHub mirroring.

### 10.7 Cohort strategy

Proposed programme:
- Wave 0 expert reviewers: 5–8 educators/advanced players to assess musical accuracy and pedagogy.
- Wave 1 moderated usability: 15–20 beginners/returning learners across instruments and device types.
- Wave 2 learner beta: 40–60 participants over approximately 3–4 weeks.
- Wave 3 extended beta: 100–150 only if evidence shows a need and support capacity permits.
- Android closed test: recruit 15–18 to maintain a buffer above the qualifying minimum of 12.

These are QCoach planning recommendations, not Google requirements except the stated minimum for qualifying new personal developer accounts.

### 10.8 Google Play closed-test requirement

For personal Play developer accounts created after 13 November 2023, Google currently requires a closed test with at least **12 testers opted in continuously for at least 14 days** before the developer can apply for production access. Confirm the account type/date and current Play Console instructions before scheduling.

Operational meaning:
- The app does not need to be publicly released.
- It must be distributed through a Google Play closed-testing track.
- Testers must join/opt in using their Google account and remain opted in continuously.
- The 14-day period is measured from each tester's opt-in.
- An invitation alone, a PWA session or an APK sideload does not count.
- Recruit 15–18 eligible Android testers to provide a buffer.
- Track opt-in dates and withdrawals privately.
- Testers should genuinely use the app and provide feedback; do not run a nominal opt-in-only exercise.
- Prepare the production-access application and evidence: recruitment method, tester engagement, feedback, issues found, fixes made and readiness.
- Meeting the numeric test threshold does not guarantee production access; Google reviews the application.

### 10.9 Android closed-test procedure

1. Confirm developer account type and creation date.
2. Complete Play Console app setup and required declarations.
3. Prepare stable signed Android App Bundle, version code, release notes and known issues.
4. Create the closed testing track and configure tester access.
5. Recruit 15–18 testers and verify they can use Google Play on Android.
6. Send the official opt-in link and instructions.
7. Record each tester's successful opt-in date.
8. Maintain at least 12 continuously opted-in testers for the qualifying 14-day period.
9. Collect genuine usage feedback and issue reports; record app versions and fixes.
10. Submit production-access application and respond accurately to Google's questions.
11. If rejected or asked for more testing, address the feedback and repeat the required process.

### 10.10 Release QA infrastructure

Every beta release must have:
- Build/version/commit identity.
- Release notes and known issues.
- PWA deployment verification and rollback procedure.
- Guest and signed-in journey smoke tests.
- Six-instrument coverage.
- Tuner availability only for supported instruments.
- Audio permission and interruption/resume tests.
- Progress persistence and account/profile isolation tests.
- Consent/withdrawal/privacy checks.
- Secret scan and server-side access-control checks.
- Browser/device matrix.
- Android install/upgrade/uninstall and compatibility checks when relevant.
- Payment lifecycle checks when commerce is enabled.
- Support route and incident owner.
- Independent QA report and Product Owner release decision.

### 10.11 T0 deliverables and acceptance

- PWA beta deployment runbook.
- Build/version/release register.
- Tester roster template and privacy boundary.
- Tally forms and private response store.
- Sanitisation and triage SOP.
- GitHub issue templates, labels and project workflow.
- Reusable test scripts and device/browser matrix.
- Android Play closed-test runbook and evidence checklist.
- Tester communication templates.
- Cohort KPI dashboard.
- Retention/deletion policy for tester research data.
- Demonstration of one end-to-end test cycle from PWA release to sanitised GitHub issue to verified fix.
- Independent QA and Product Owner acceptance.

---

## 11. M7.0 — Commercial Strategy, Commerce and Controlled Launch

### 11.1 Purpose

Build a reliable, compliant and supportable paid offering. The objective is not simply to collect payments; it is to connect a clearly defined customer offer to verified payment, entitlement, lifecycle, support, reconciliation and sustainable unit economics.

### 11.2 Website / PWA / store channel model

**Website:** public product and commerce hub:
- Product overview and six instrument landing pages.
- Demo clips, pricing, FAQs, trust/legal pages.
- Tester application/waitlist and support/contact.
- Account portal, subscription status, payment history/receipts, manage/cancel and refund request.
- Web checkout.

**PWA/browser app:** core learning experience and web commerce route, subject to applicable law and payment-provider rules.

**Android Play app:** assume Google Play Billing requirements for digital subscriptions/features unless a current eligible programme and its obligations are explicitly evaluated and approved. Do not add website checkout links or alternative billing flows to the Play-distributed app without current policy/legal review and programme compliance.

**iOS App Store:** implement later under M8.1. Do not assume that web checkout links or external purchase flows are permitted; verify current Apple rules and regional entitlements at implementation time.

**Shared backend:** one identity/account record, subscription ledger, provider transaction mapping, entitlement resolver and support record. Web, Google Play and Apple transactions must be reconciled into the same account entitlement model without treating a client claim as proof of purchase.

### 11.3 Initial offer strategy

Product Owner-approved strategic packaging direction (17 December 2026):
- Retain a genuinely useful **Free** experience, including meaningful basic Coach support and the approved free-tier value principles.
- Replace the former single paid all-instrument Plus concept with three instrument-count tiers:
  - **Plus Single:** one selected instrument.
  - **Plus Duo:** two selected instruments.
  - **Plus All Instruments:** all six instruments.
- The tier labels are working names; final customer-facing names and copy require approval.
- The initial instrument catalogue is Wave 1 (Ukulele and Guitar). Single and Duo packaging can be evaluated against the released Wave 1 catalogue. Architect recommendation: do not activate or sell Plus All Instruments until all six instrument experiences are released and supportable; this timing remains an open Product Owner confirmation.
- Paid entitlements must identify the actual instrument IDs selected by the account. A generic paid/Pro flag is insufficient.
- The versioned server-side plan catalogue must represent tier, permitted instrument count, selected instrument IDs, price, currency, billing interval, effective dates and purchase channel. The entitlement resolver remains server-authoritative and fail-closed.
- Preserve the existing premium value direction: curriculum depth, continuity, personalised recommendations and richer progress insights. Avoid arbitrary quotas or making basic teaching unusable on Free.
- Preserve existing referral, gifting and complimentary-grant decisions; their application to instrument-count tiers requires explicit mapping in the commercial design.

Pricing remains unapproved. Earlier Individual and Family price hypotheses in this plan are historical research inputs only; they are not assigned to Plus Single, Plus Duo or Plus All Instruments and must be revalidated for the new model. Do not carry forward the old single all-instrument price as an approved tier price.

Validate each tier through actual package/price choice and paid conversion, not stated willingness alone. Include tax, gateway/store fees, refunds, churn, AI/infra, support and CAC in the model. See `docs/COMMERCIAL_MODEL_AND_INSTRUMENT_ENTITLEMENTS.md` and the controlling Product Owner decision record.

### 11.4 Provider selection

Shortlist for evaluation: Razorpay and Cashfree. Obtain current written merchant quotes and compare:
- Recurring payments and mandate support.
- Cards, UPI Autopay and supported payment methods.
- Subscription creation/management.
- Signed webhooks and event coverage.
- Refunds, chargebacks and dispute support.
- Idempotency and reconciliation.
- Settlement timing, fees and reserves.
- GST/tax and invoice support.
- Merchant onboarding/KYC and operational requirements.
- Sandbox quality, API documentation and support SLA.

No provider selection, paid plan or recurring cost without Product Owner approval. Do not rely on stale published fee estimates.

### 11.5 Required commerce architecture

- Server-controlled, versioned plan/product catalogue.
- Explicit currency, billing interval, tax presentation and effective dates.
- Server-created checkout session/order.
- Signed webhook verification.
- Idempotency, replay protection, retry and out-of-order event handling.
- Append-only payment/transaction ledger.
- Provider-neutral subscription domain.
- Server-authoritative entitlement grant/revoke.
- Customer portal and subscription management.
- Renewal, failed-payment, grace/past_due and recovery behaviour.
- Cancel-at-period-end and immediate cancellation semantics.
- Refund, partial refund, chargeback/dispute and reversal behaviour.
- Complimentary grants with reason, approver, expiry and audit trail.
- Receipt/invoice records and finance reconciliation.
- Customer support and incident procedures.
- Commercial analytics with consent and data minimisation.
- Monitoring, alerting, backup and rollback.

Never grant paid entitlement from a browser redirect, local storage, client callback or unverified provider payload. Only verified server-side payment state may drive paid entitlements.

### 11.6 Subscription lifecycle states

Define and test explicit states, including as appropriate:
- `pending`
- `active`
- `grace`
- `past_due`
- `cancel_at_period_end`
- `cancelled`
- `expired`
- `refunded`
- `partially_refunded`
- `disputed`
- `chargeback`
- `complimentary`
- `suspended`

Document allowed transitions, event source, entitlement result, customer communication, audit data and recovery action. Product Owner and counsel must approve customer-facing policy for grace periods, cancellations, refunds and disputes.

### 11.7 Commercial analytics

Create a versioned taxonomy for:
- Offer/pricing page viewed.
- Plan selected.
- Checkout started.
- Checkout abandoned (only with defensible definition).
- Payment initiated.
- Payment verified.
- Paid entitlement activated.
- Renewal succeeded/failed.
- Cancellation requested/effective.
- Refund requested/processed.
- Chargeback/dispute.
- Complimentary grant/revocation.

Payment ledger is the financial system of record; analytics is not. Avoid collecting sensitive payment data in analytics. Respect consent and retention rules. Do not retroactively claim M6.3/M6.4 already provides subscription funnel reporting.

### 11.8 Commercial gap register — required closure scope

The following register contains **40 distinct commercial/operating gaps**. Each must be tracked to closure or an explicitly approved deferral. A developer may split a gap into implementation tickets, but must not omit it.

| ID | Gap to close | Required outcome / evidence |
|---|---|---|
| C01 | Customer segment definition | Validated primary learner segments by instrument, skill, goal and context. |
| C02 | Product positioning and claims | General music-learning positioning with worship specialisation; claims substantiated. |
| C03 | Free/Plus packaging | Approved Free + Plus Single (1 instrument), Plus Duo (2 instruments), Plus All Instruments (6 instruments) matrix; instrument-count entitlement and clear customer value. |
| C04 | Free-tier usefulness | Meaningful learning and Coach value without arbitrary crippled quotas. |
| C05 | Plus value proposition | Clear premium depth, continuity and insight benefits. |
| C06 | Family plan decision | Explicit launch/defer decision; profile isolation design if later approved. |
| C07 | Gift plan decision | Explicit launch/defer decision and redemption rules if later approved. |
| C08 | Referral programme decision | Explicit launch/defer decision; fraud/refund reversal rules if later approved. |
| C09 | Pricing validation | Evidence-based monthly/annual prices; no unvalidated price treated as approved. |
| C10 | Tax and GST treatment | CA-reviewed tax, invoicing and disclosure requirements. |
| C11 | Versioned plan catalogue | Server-controlled product IDs, prices, currencies, intervals, effective dates, tier count, eligible instrument IDs and selection rules. |
| C12 | Provider selection | Written comparison and approved gateway decision. |
| C13 | Merchant onboarding/KYC | Provider account and operational readiness. |
| C14 | Checkout session creation | Secure server-created order/session and client handoff. |
| C15 | Payment verification | Signature verification and server-authoritative confirmation. |
| C16 | Webhook idempotency | Duplicate/replay protection and deterministic processing. |
| C17 | Webhook ordering/retry | Out-of-order, delayed, failed and retried event handling. |
| C18 | Transaction ledger | Append-only, auditable payment/refund/settlement record. |
| C19 | Subscription domain model | Provider-neutral subscription state and event mapping. |
| C20 | Entitlement activation | Verified paid state grants correct server-side capabilities. |
| C21 | Entitlement revocation/expiry | Expiry, cancellation, refund and dispute update access correctly. |
| C22 | Renewal processing | Recurring renewal and renewal failure recovery. |
| C23 | Grace/past-due policy | Approved state transitions, user notice and access rules. |
| C24 | Cancellation | Clear self-service cancellation and effective-date semantics. |
| C25 | Refunds | Request, approval, provider execution, ledger and entitlement consequences. |
| C26 | Chargebacks/disputes | Evidence, response, accounting and access workflow. |
| C27 | Complimentary grants | Reason-coded, time-limited, approved and auditable grants. |
| C28 | Customer portal | Plan status, receipts, manage/cancel and support access. |
| C29 | Receipts/invoices | Correct customer documentation and tax fields. |
| C30 | Financial reconciliation | Provider transactions, settlements, fees, refunds and ledger reconciled. |
| C31 | Commercial event taxonomy | Versioned offer-to-renewal/cancellation measurement. |
| C32 | Consent and privacy | Analytics consent, retention, DSAR and data minimisation applied. |
| C33 | Customer support | Help content, contact, triage, response ownership and escalation. |
| C34 | Subscription communications | Transactional notices for purchase, renewal, failure, cancellation and refund. |
| C35 | Security and fraud controls | Server-side controls, webhook security, abuse and account protection. |
| C36 | Operational monitoring | Payment/webhook failures, entitlement drift and settlement alerts. |
| C37 | Backup and recovery | Ledger backup, restore, reconciliation and incident runbooks. |
| C38 | Unit economics | Net revenue, tax, fees, refunds, churn, AI/infra, support and CAC model. |
| C39 | Launch/legal disclosures | Counsel-reviewed terms, recurring payment, renewal, cancellation and refund disclosures. |
| C40 | Controlled rollout and rollback | Paid beta, staged launch, stop conditions, incident owner and rollback evidence. |

### 11.9 M7.0 sub-workstreams

**M7.0.1 — Commercial Strategy and Packaging**
- Customer/segment hypotheses.
- Free/Plus feature and entitlement matrix.
- Price research and price-card tests.
- Approved plan catalogue requirements.
- Terms and consumer disclosure requirements.
- Deliverables: Product Owner-approved package/pricing decision and traceable requirements.

**M7.0.2 — Commerce Architecture and Provider Selection**
- Provider scorecard and written quotes.
- Payment/store policy review.
- Provider-neutral domain and data model.
- Threat model, webhook/event model and failure modes.
- Deliverables: architecture decision record, provider approval, security/privacy review.

**M7.0.3 — Website Checkout and Payment Ledger**
- Server-created checkout.
- Signed webhooks and idempotency.
- Append-only ledger and transaction reconciliation foundations.
- Sandbox success/failure/duplicate/delayed/out-of-order tests.
- Deliverables: working sandbox flow and reproducible test evidence.

**M7.0.4 — Subscription Lifecycle and Entitlements**
- Verified activation and renewal.
- Grace/past_due, cancellation, expiry.
- Refund, partial refund, dispute/chargeback.
- Complimentary grants and audit.
- Deliverables: state-transition matrix, integration tests and account entitlement isolation evidence.

**M7.0.5 — Commercial Analytics, Finance and Unit Economics**
- Commercial event taxonomy and dashboards.
- Provider/ledger reconciliation.
- GST, gateway/store fees, refunds, churn, AI/infra, support and CAC.
- Scenario/sensitivity and break-even model.
- CA review.
- Deliverables: reconciled finance model and decision dashboard.

**M7.0.6 — Customer Portal and Support**
- Manage subscription, receipts, cancellation and refund request.
- Help centre, contact and support workflow.
- Customer communications and escalation.
- Deliverables: tested portal and support SOP.

**M7.0.7 — Controlled Paid Beta and Public Launch**
- Small paid cohort and monitored rollout.
- Success/failure/renewal/cancel/refund/dispute test evidence.
- Rights, privacy, legal, security, support, monitoring and rollback gates.
- Deliverables: signed launch-readiness report and Product Owner release decision.

### 11.10 M7.0 launch gates

Do not launch paid service until:
- Product/Owner UAT accepted.
- Package/pricing and plan catalogue approved.
- Rights and content gates met.
- Counsel-reviewed terms, privacy, age and payment disclosures complete.
- Payment success/failure/duplicate/delayed/out-of-order/refund/cancel/renewal/chargeback tests pass.
- Server-authoritative entitlements verified.
- Finance reconciliation and tax treatment reviewed.
- Cancellation/refund/support workflows work.
- Monitoring, backups, incident response and rollback ready.
- Unit economics and spend approved.
- No critical security/privacy defects remain.

---

## 12. M7.1 — Growth, Retention and Commercial Optimisation

### 12.1 Purpose

Improve learner activation, practice retention, paid conversion and renewal only after the product demonstrates learner value and operational stability.

### 12.2 Growth approach

Prioritise:
- Music teachers and educators.
- Instrument creators and trusted musicians.
- Music schools and college clubs.
- Ukulele/guitar/piano/harmonica communities.
- Worship music communities alongside broader music communities.
- Useful instrument-specific learning content and demonstrations.
- Six instrument landing pages and useful SEO pages; tuner SEO only for supported string instruments.

Do not mass-produce thin AI SEO pages. Use permissioned learner stories and demonstrations.

### 12.3 Retention journey

A proposed early learner journey:
- Day 0: achieve a playable musical outcome.
- Day 1: repeat the action.
- Day 3: build a specific skill.
- Day 5: apply it in a song or musical context.
- Day 7: show progress and a clear next action.

Notifications must be opt-in, useful, capped and respectful of quiet hours. No shaming.

### 12.4 Metrics

- Qualified visitor and tester sources.
- Time to first value.
- First lesson completion and first practice activation.
- Practice days/week and repeat sessions.
- D1/D7/D30 retention and weekly active learners.
- Demonstrated skill progress and confidence.
- Coach, tuner, Stage and song use.
- Offer view, checkout start, verified paid activation.
- Paid retention, renewal, cancellation and refund.
- Net revenue, contribution margin and CAC.
- Support load and issue resolution.
- Rights/privacy/payment incidents.

Do not scale paid advertising until activation, retention and contribution economics are credible.

---

## 13. Founder operating model and cost controls

### 13.1 Operating constraints

Planning assumptions:
- Founder capacity approximately 20 hours/week, with uneven availability.
- Pre-traction spend ceiling approximately ₹50,000.
- AI should perform most research, drafting, analysis, developer-prompt preparation, content repurposing and support triage.
- Human specialists remain necessary for legal, tax/accounting, security and specialist music-pedagogy review.
- Avoid expensive recurring services until evidence supports them.

### 13.2 Suggested weekly allocation

| Activity | Weekly guide |
|---|---:|
| Product, milestone review and QA | 5 hours |
| Tester sessions and feedback | 4 hours |
| Marketing/content/community | 3 hours |
| Commercial/provider/finance | 3 hours |
| Support and operations | 2 hours |
| Legal/rights/privacy | 2 hours |
| Dashboard and decisions | 1 hour |

This is a flexible guide, not a rigid timesheet.

### 13.3 Weekly review

Ask:
1. What did learners actually do?
2. What did they learn or demonstrate?
3. Where did they stop or get confused?
4. What was fixed and what evidence confirms the fix?
5. What are the current rights, privacy, security and payment risks?
6. What did the product cost this week?
7. What is the next highest-risk assumption?
8. What decision is required from the Product Owner?

### 13.4 Cost approval

No paid API, provider, AI service, analytics vendor, recurring subscription, legal engagement or production infrastructure upgrade without explicit Product Owner approval. Obtain current quotes; do not rely on old benchmark prices.

---

## 14. M8.0 — Android Native Packaging, Google Play Testing and Release

**This is the first native store-distribution milestone and the final programme stage begins here.**

### 14.1 Purpose

Package the proven web/PWA product for Android with minimal duplication, validate real device behaviour, satisfy applicable Play Console testing requirements and execute a controlled Play release.

### 14.2 Architecture

- Evaluate Capacitor integration against the current PWA architecture.
- Preserve shared application logic and backend.
- Keep secrets and privileged keys server-side.
- Define native bridge boundaries for audio, storage, notifications, deep links and lifecycle.
- Avoid creating a separate Android-only learning engine.
- Define versioning, signing, build reproducibility and release provenance.
- Ensure the Android package points to the correct production environment only when explicitly authorised.

### 14.3 Technical scope

- Android project/bootstrap and Capacitor configuration.
- App identity, package ID, icons, splash, orientation and theme behaviour.
- Audio input/output, microphone permissions and interruption/resume.
- Tuner microphone behaviour on supported string instruments.
- Local storage, offline behaviour and sync boundaries.
- Authentication and deep links.
- Push notification permission and opt-in policy, if approved.
- Back navigation and Android lifecycle.
- Network loss/recovery and error handling.
- Performance, memory, crash and ANR monitoring.
- Accessibility and responsive layouts.
- Store listing assets, screenshots, descriptions, privacy/data safety declarations and content rating.
- App signing, AAB generation, version codes and release automation.
- Play Billing only where paid digital features are offered through the Play-distributed app, under current policy and approved architecture.

### 14.4 Test stages

1. Developer device smoke tests.
2. Internal Play testing with a small trusted group.
3. Device/OS/audio compatibility matrix.
4. Closed testing track.
5. Qualifying 12 testers continuously opted in for 14 days, if the new personal-account rule applies.
6. Production-access application and Google review.
7. Staged production rollout and monitoring.

### 14.5 Acceptance criteria

- Shared product logic; no divergent Android-only learning rules.
- Install, update, uninstall/reinstall and account recovery verified.
- Audio, microphone, permissions and lifecycle verified on representative devices.
- Guest and signed-in persistence boundaries verified.
- No critical crash/ANR or security/privacy defect.
- Play policy, content rating, data safety, privacy and store listing complete.
- Closed-test evidence and production-access decision recorded.
- Payment/store billing and entitlement reconciliation tested if paid features are included.
- Rollback/incident plan and Product Owner release approval.

---

## 15. M8.1 — iOS Native Packaging, App Store Testing and Release

**This follows Android distribution and is the final platform expansion milestone.**

### 15.1 Purpose

Bring the proven QCoach product to iOS without fragmenting product logic, learning state, account identity or commercial entitlement.

### 15.2 Technical scope

- Evaluate and implement Capacitor iOS wrapper or approved native integration.
- Apple bundle identity, signing, certificates, provisioning and reproducible build process.
- iPhone/iPad responsive behaviour and supported orientations.
- Audio input/output, microphone permission, interruptions and background/foreground lifecycle.
- Tuner support for supported string instruments.
- Authentication, deep links, local storage and sync boundaries.
- Push notifications only with user permission and approved notification policy.
- App Store privacy disclosures, age rating, content declarations, screenshots, metadata and review notes.
- App Store Connect and TestFlight testing workflow.
- Apple In-App Purchase/subscription compliance where required; do not assume web checkout or external purchase links are permitted.
- Shared subscription ledger and entitlement resolver across web, Android and iOS.

### 15.3 Acceptance criteria

- Shared product logic and account/entitlement model.
- Representative iPhone/iPad testing.
- Audio, permissions, lifecycle and persistence verified.
- App Store policy and privacy declarations complete.
- TestFlight feedback captured through T0 infrastructure.
- In-app purchase lifecycle and reconciliation verified if paid features are offered.
- No critical crash, security, privacy or rights issue.
- App Review submission and approval recorded.
- Staged release and rollback/incident plan approved.

---

## 16. Cross-cutting technical, privacy, security and product rules

These rules apply to every milestone.

### 16.1 Data and consent

- Respect analytics consent, withdrawal, retention and deletion.
- Preserve guest-local and account-scoped boundaries.
- Do not collect unnecessary personal, audio, location or device data.
- Never put tester PII or sensitive operational evidence in public GitHub.
- Document data purpose, source, retention, access and deletion for every new field/event.

### 16.2 Security

- No service-role key or privileged secret in browser code, client bundles, public repository or tester materials.
- Server-authorise every privileged operation.
- Validate webhook signatures and idempotency.
- Apply least privilege and separate production roles.
- Include secret scanning, dependency review and access-control tests.
- Sensitive incidents must be handled privately.

### 16.3 Content and rights

- Rights clearance is component-level.
- No documented clearance means blocked.
- AI discovery or public availability does not establish rights.
- Human approval and evidence are required for publication.
- Takedown and emergency disable must work.

### 16.4 Quality and acceptance

- Builder and independent reviewer roles must be separate where practical.
- Developer assertions alone are not acceptance evidence.
- Automated tests, manual QA and Owner UAT are distinct.
- Every change requires regression coverage and evidence.
- Do not claim tests passed unless logs/results are available.
- Record known limitations and residual risks.

### 16.5 Product Owner authority

The Product Owner is final decision-maker for scope, policy, launch, release, deployment, production data operations and costs. The architect may recommend and challenge but may not silently approve scope or operational risk.

---

## 17. Standard milestone delivery and acceptance protocol

Every milestone handoff from developer must be self-contained and include:

1. Exact source baseline ZIP or commit SHA and its checksum.
2. This plan revision and relevant decision records.
3. Purpose and user/business rationale.
4. Scope and explicit exclusions.
5. Source-grounded architecture and file/module impact.
6. Data model/API/event changes, including migration status.
7. Security, privacy, rights and cost impact.
8. Detailed functional requirements and user journeys.
9. Acceptance criteria mapped to each requirement.
10. Automated tests, manual test scripts and raw logs.
11. Browser/device/platform matrix where applicable.
12. Changed-file manifest and SHA-256 manifest.
13. Build/deployment instructions and environment assumptions.
14. Known limitations, risks and unresolved decisions.
15. Rollback/recovery instructions.
16. Complete ZIP package and implementation report.

Architect review must:
- Verify baseline and changed files.
- Inspect implementation against requirements.
- Check security/privacy/rights/cost boundaries.
- Run or independently verify tests where environment permits.
- Distinguish developer-reported evidence from independently reproduced results.
- Return specific defects and required corrections.
- Recommend technical acceptance, conditional acceptance or rejection.

Product Owner review must separately record:
- Scope approval.
- UAT status.
- Operational approval where relevant.
- Publication/commit instruction.
- Deployment/release instruction.
- Cost approval.

Technical acceptance, UAT, GitHub publication, merge, Supabase activation, production deployment, store submission and public release are separate states.

---

## 18. Explicit exclusions and approval gates

Unless separately approved, this plan does **not** authorise:
- Live Supabase migrations, grants, RPC changes or production data operations.
- `pg_cron` registration or scheduler activation.
- Production reporting consumers or Admin UI activation for M6.4.
- Account-deletion executor activation.
- New data collection, analytics events, fields or consent changes.
- Paid API, search provider, AI model, voice service or recurring subscription.
- Payment gateway production activation or live charges.
- Public launch, store release or production deployment.
- Changes to accepted assessment/mastery logic.
- Use of unverified music/content assets.
- Force-push, history rewriting or bypassing repository protection.

Explicit Product Owner approval is required for each applicable action. A development plan is not itself production authorisation.

---

## 19. Documentation and repository maintenance

When this plan is published:
- `ROADMAP.md` must be updated to Revision 3.0 and link to this controlling plan.
- `README.md` must point to the controlling plan and reflect current status without overstating product positioning or acceptance.
- `PROJECT_MANIFEST.md` must be reconciled with the actual current source snapshot and plan authority.
- Historical plans must remain available or be clearly archived; do not delete decision history.
- Each new plan revision must record date, author/authority, superseded revision, change summary and decision provenance.
- Keep business-sensitive financial assumptions and tester personal data out of the public repository. Public technical plan may contain non-sensitive operating requirements; private commercial records remain in the appropriate private store.

---

## 20. Change log

### Revision 3.0 — 8 December 2026

Supersedes Revision 2.1 as the proposed forward-looking plan. Major additions:
- Expanded product and architecture foundation.
- Preserved M6.5/M6.6, M3, M6.7/M6.8/M6.9 workstreams and their technical constraints.
- Added reusable T0 PWA/Android/iOS beta-testing infrastructure and privacy-safe Tally-to-GitHub feedback process.
- Added Google Play closed-test operational procedure and 12/14-day eligibility gate.
- Added 40-item commercial gap register and detailed M7.0 commercialisation workstreams.
- Added M7.1 growth/retention operations.
- Expanded M8 into Android-first Google Play and subsequent iOS/App Store delivery, making native distribution the final programme stage.
- Added detailed milestone handoff, acceptance, privacy, security, rights, cost and release governance.
- Clarified that all proposed scope remains subject to Product Owner approval and that technical acceptance is distinct from operational/release authorisation.

---

## 21. Authoritative references

Repository documents to consult:
- `ROADMAP.md`
- `README.md`
- `PROJECT_MANIFEST.md`
- `GITHUB_PUBLICATION_GOVERNANCE.md`
- `docs/m6.4/IMPLEMENTATION_REPORT.md`
- M3 assessment/mastery specifications and six-instrument syllabi.
- M6.1–M6.4 implementation, privacy, retention, test and acceptance records.
- M5.9 secondary-screen design and acceptance records.

External policy references must be rechecked at the time of implementation because store rules, fees and legal requirements change:
- Google Play Console Help — testing requirements for new personal developer accounts: https://support.google.com/googleplay/android-developer/answer/14151465
- Google Play Console Help — internal, closed and open testing: https://support.google.com/googleplay/android-developer/answer/9845334
- Google Play payments policy: https://support.google.com/googleplay/android-developer/answer/9858738
- Apple App Store Review Guidelines: https://developer.apple.com/app-store/review/guidelines/
- Tally Google Sheets integration: https://tally.so/help/google-sheets-integration
- Tally API: https://tally.so/help/api
- GitHub Pages documentation: https://docs.github.com/en/pages

**End of controlling plan proposal.**


---

## M6.6 publication status addendum — 8 December 2026

M6.6 Analytics Consolidation & M6 Readiness is the latest milestone publication represented by the repository update prepared against baseline `a9fdd2960f69346187395291f961fddf75348783`. Its evidence bundle is stored in `M6_6_EVIDENCE/`.

This addendum updates the status of the plan; it does not rewrite historical milestone evidence or close outstanding gates. **M6 programme status remains NOT_READY.** Retention TTLs remain open for Counsel/Privacy and Security/Ops approval. AC-08 Option 3 is approved as a design direction only; no schema migration or production implementation is authorised. See `OPEN_GATES_AND_DECISIONS.md` and `PROJECT_MANIFEST.md` for the full decision and gate record.

The post-M6.6 sequence is: reconcile M3 Assessment & Song-Bank Audit; M6.7 Legal, Terms, Disclaimers & Content Governance; M6.8 Existing Song Catalogue Copyright & Rights Clearance; M6.9 Song Discovery, Rights Verification & Admin Assist; T0 reusable PWA/Android testing infrastructure and beta operations; M7.0 commercial strategy/commerce/controlled launch; M7.1 growth/retention/commercial optimisation; M8.0 Android native packaging/release; M8.1 iOS native packaging/release.

The actual GitHub publication commit SHA must be recorded after the upload/commit. This document does not claim that a future commit has already occurred.

---

## 22. FW-01 audio-readiness workstream status — 17 December 2026

This cross-cutting audio-input reliability workstream is separate from the reusable beta-testing T0 infrastructure in Section 10.

- FW-01 T0 Toolkit R1.6: software lifecycle accepted. Physical T0, browser/hardware smoke testing and empirical acoustic validation were not completed. No production acoustic calibration method or pass/fail threshold was approved.
- CAL-01 Two-Note Microphone Readiness R1.1: accepted for software integration and published to `main` at commit `1201175df480fef8e6e0cd8a43aeb084cdaa55c9`. Developer-reported full suite: 313/313 passing; independent review verified supplied logs and focused checks but did not rerun the full repository suite from the overlay-only return.
- CAL-01 physical Product Owner UAT remains NOT RUN on Redmi Note 15 Pro+ 5G (Chrome) and Lenovo ThinkPad X13 Gen 5 (Chrome).
- Harmonica remains unsupported for CAL-01 pending FW-02 due to the octave/reference-note conflict.

### 22.1 Physical T0 status and approved decisions

Physical T0 Preflight & Acoustic Calibration Protocol v0.2 includes the Product Owner approval record dated 10 December 2026. All four physical T0 decisions are approved as Option B. The limited exploratory pilot is authorised but has NOT YET BEEN RUN.

- `DEC-T0-PHYS-01`: Option B — limited feasibility pilot first; do not commence the full 31,320-trial programme.
- `DEC-T0-PHYS-02`: Option B — proposed statistical thresholds remain unapproved; collect descriptive pilot metrics only.
- `DEC-T0-PHYS-03`: Option B — non-calibrated exploratory testing using available devices/equipment is authorised; calibrated acoustic claims are deferred.
- `DEC-T0-PHYS-04`: Option B — production microphone calibration profile creation remains blocked pending a separately approved calibration method.

The user's confirmation that a calibrated reference loudspeaker and SPL meter can be arranged is equipment availability information; it does not expand the approved Option B scope or authorise calibrated acoustic claims.

Approved inventory: 29 required targets, 9 optional diagnostic presets, 522 required matrix cells and 31,320 planned trials. These are planning counts, not the authorised pilot volume or a pass threshold. CAL-01 input-readiness is not lab-grade SPL/SNR/frequency-response calibration. No DSP/YIN, assessment contract, threshold, instrument range, syllabus or competency promotion change is included.

## 23. Programme progress and effort estimate — 17 December 2026

Use `docs/PROJECT_STATUS_AND_ESTIMATES_2026-12-17.md` as a management estimate, not an audited KPI. Indicative completion is approximately 45% to controlled commercial launch and native distribution (40–50% uncertainty band). The core learner application is materially further advanced than launch readiness. Do not describe QCoach as 80% complete or launch-ready. Re-estimate after M3 audit and M6.7–M6.9 scope is baselined. External counsel/CA/provider and Play Console waiting time is excluded.

### Revision 3.3 — 17 December 2026

Reconciles controlling-plan status and source references with the verified GitHub `main` snapshot. Records CAL-01 R1.1 software integration at `1201175df480fef8e6e0cd8a43aeb084cdaa55c9`, confirms the four physical T0 Product Owner decisions as Option B, and preserves the authorised-but-not-yet-executed limited exploratory pilot boundary. No application code, schema, assessment contract, production operation or release authorisation is changed by this documentation revision.


---

## 24. M3.5 assessment audit closure and competency development programme — 17 December 2026

### 24.1 Audit and decision status

The FW-07 DEC-05 controlled batch ratification is complete. Product Owner Option A approvals are recorded for all seven batches: 41 common, 9 Ukulele, 11 Guitar, 11 Piano, 11 Bass, 11 Harmonica and 11 Harmonium competencies (105 total). The approvals cover role classification, introduced/practised-from/demonstrated-by levels and candidate assessment modality exactly as recorded in each batch review.

The approvals do **not** assign capstones (all 105 remain unassigned), promote competencies to Ready, validate assessment methods, activate runtime assessments/mastery/progression gates, or authorise implementation. Existing Future/pending-validation, eligibility, evidence, construct-validity, reliability and modality restrictions remain in force. The 16 modality exceptions remain controlling. The 12 standards without demonstrated-by-grade competency mappings remain draft under DEC-02 until mapped and separately approved.

### 24.2 Controlling M3.5 records

- Directory index: `docs/m3.5/README.md`
- Consolidated audit/decision record: `docs/m3.5/ASSESSMENT_AUDIT_AND_DECISION_RECORD.md`
- Competency development backlog: `docs/m3.5/COMPETENCY_DEVELOPMENT_BACKLOG.md`
- Product Owner decisions DEC-01..06: `docs/m3.5/FW_07_PRODUCT_OWNER_DECISION_PACK.md`
- Batch ledger: `docs/m3.5/FW_07_DEC05_BATCH_DECISION_REGISTER.csv`
- Row-level Product Owner decision overlay for all 105 competency IDs: `docs/m3.5/FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv`
- Individual batch reviews: `docs/m3.5/FW_07_DEC05_BATCH_01_COMMON_COMPETENCIES.md` through `docs/m3.5/FW_07_DEC05_BATCH_07_HARMONIUM_COMPETENCIES.md`
- Canonical evidence: `developer/returns/M3.5/M3.5K-PROFILES/R5.1/` (crosswalk, evidence trace, gap register, modality exception register).

### 24.3 Development portfolio

The consolidated backlog maps all 23 canonical R5.1 gap-register entries (17 GAP-M35G and 6 GAP-PROF) plus the separate DEC-02 finding of 12 unmapped Grade 1/Grade 6 standards to 24 work packages (QCD-00..QCD-23). It is prioritised P0/P1/P2 and includes deliverables, dependencies and acceptance/validation criteria.

The proposed sequence is: (0) source provenance; (1) P0 assessment validity/safety blockers; (2) competency traceability, sequence metadata and core theory/aural/challenge/standards coverage; (3) instrument authenticity, profile-specific conflicts, arrangements/exam pools and schema hygiene; (4) physical/hybrid, expression, creativity, ensemble, metacognition and orientation capabilities.

This is a planning baseline. It does not authorise code changes, schema changes, new data collection, paid services, rights use, assessment activation or progression gates. Each work package must be converted into a self-contained milestone handoff with exact baseline, scope, exclusions, tests, acceptance criteria, deliverables and required Product Owner/specialist approvals.

### 24.4 Audit and development controls

- Preserve the canonical R5.1 source files and all historical gap IDs/statuses; record resolution evidence by append-only milestone references.
- Keep curriculum/content approval, assessment design, technical implementation, construct validation, reliability validation, Ready promotion and progression activation as separate gates.
- Do not infer mastery from practice completion, streaks, song completion, Coach opinion or unsupported audio proxies.
- Audio-bounded assessment remains conditional on T0 and task-specific validity/reliability evidence. No numeric thresholds are approved by this addendum.
- Rights and arrangement clearance remain separate M6.8/M6.9 work; the 221 catalogue songs remain arrangement_unverified until evidence changes.
- Future architects and developers must start from the M3.5 directory index and verify current GitHub `main` before acting.

### Revision 3.4 — 17 December 2026

Adds the completed 105-competency FW-07 ratification status, M3.5 audit navigation, and the 24-work-package Competency Development Backlog. This is a documentation and planning update only; it does not change application source, assessment contracts, maturity states, rights status or runtime behaviour.


---

## 25. Product Owner strategy change — phased instruments and tiered subscriptions (17 December 2026)

The Product Owner has superseded the earlier equal-priority/in-parallel instrument delivery direction. The new sequential waves are Wave 1 Ukulele + Guitar, Wave 2 Piano + Bass, and Wave 3 Harmonium + Harmonica. The long-term six-instrument product vision, 105 approved competency mappings, instrument standards and six-instrument-capable shared architecture remain intact. Instrument-specific curriculum, assessment and end-to-end product delivery must follow the wave sequence; do not attempt to complete all six instrument experiences simultaneously.

The Product Owner has also superseded the earlier single paid subscription that granted all six instruments. The strategic offer is Free plus Plus Single (one selected instrument), Plus Duo (two selected instruments) and Plus All Instruments (all six). Plan labels are working names. Prices, billing intervals, switching/proration rules, final tier names and All Instruments activation timing remain open. Architect recommendation: do not sell an all-six promise until all six instruments are released and supportable.

Authoritative records:
- Product Owner decision: `docs/PRODUCT_OWNER_DECISION_2026-12-17_INSTRUMENT_ROLLOUT_AND_SUBSCRIPTION_TIERS.md`.
- Commercial offer and entitlement design: `docs/COMMERCIAL_MODEL_AND_INSTRUMENT_ENTITLEMENTS.md`.
- Wave-sequenced competency portfolio: `docs/m3.5/COMPETENCY_DEVELOPMENT_BACKLOG.md`.

These are strategic and planning decisions. They do not approve prices, provider selection, live billing, production entitlement activation, instrument release or any assessment/Ready/progression gate. Existing legal, privacy, security, rights, QA and commercial launch gates remain in force.

### Revision 3.5 — 17 December 2026

Supersedes equal-priority instrument delivery with three sequential waves (Ukulele/Guitar, Piano/Bass, Harmonium/Harmonica), and replaces the single all-instrument paid subscription concept with Free + Single/Duo/All instrument-count tiers. Preserves the six-instrument product vision and canonical competency framework. No price or live commerce activation approved.


## 12. Wave 1 Product Owner approval and W1.0 authorisation — 17 December 2026

The Product Owner explicitly approved the Wave 1 delivery sequence and plan and directed contemporaneous archival of material decisions, plans, developer handoffs, QA/acceptance records and critical architectural work on GitHub `main`.

Authoritative records:
- `docs/PRODUCT_OWNER_APPROVAL_2026-12-17_WAVE_1.md` — approval record QCS-PO-2026-12-17-W1-01.
- `docs/wave-1/WAVE_1_DELIVERY_PLAN.md` — approved Wave 1 plan and ten release acceptance gates.
- `docs/wave-1/W1_0_DEVELOPER_KIT.md` — approved read-only W1.0 developer assignment.

Approved sequence: W1.0 Baseline and Readiness Audit; W1.1 Shared Foundations and Provenance; W1.2 Assessment Validity and Audio Reliability; W1.3 Curriculum and Learning Pathways; W1.4 Product Experience Integration; W1.5 UAT and Release Candidate; W1.6 Commercial Readiness and separate Release Decision. Dependency-driven overlap is allowed only when documented and must not bypass gates.

W1.0 is explicitly read-only. The developer must inspect current `main`, record the exact HEAD, audit Ukulele and Guitar separately, map source paths and test evidence, classify gaps using the approved taxonomy and return the specified evidence ZIP. No source edits, commits, schema/data changes, progression activation, rights changes, billing or production operations are authorised.

Wave 1 scope, deferred Wave 2/3 work and constraints are governed by the Wave 1 plan. The six-instrument vision and 105 competency mappings remain intact. Existing maturity, modality, T0, rights, M6 and commercial restrictions remain controlling.

This revision records planning and governance only; it does not change application code or authorise implementation beyond the read-only W1.0 audit.


## W1.0 audit disposition — 17 December 2026

The W1.0 Ukulele/Guitar baseline and readiness audit return is accepted **with conditions as an audit deliverable only**. Architect disposition: `docs/wave-1/W1_0_ARCHITECT_QA_DISPOSITION_R1.md`. Return ZIP SHA-256: `62bd5f323e18b8de77bcc4e06d0678c9dca2fb4ef0aef7f8a2999816cd7f779e`. Audited baseline: `d9347029eb1f99b0c9bfeb1816fa387fa01bab48`.

Wave 1 remains NOT_READY; no G1–G10 release gate is passed by this audit. W1.0 does not authorise W1.1. Obtain a separate Product Owner approval before issuing the W1.1 developer handoff. Preserve the conditions and evidence refinements in the Architect QA disposition, including clean-clone reproduction of the malformed root entry, conservative arrangement-status wording, and the requirement to distinguish developer-reported from Architect-executed tests.

No application source, schema, pack, assessment, progression, rights, database or production state changed as part of W1.0 review.


## W1.1 approval — Shared Foundations & Provenance — 17 December 2026

The Product Owner approved W1.1 under `docs/PRODUCT_OWNER_APPROVAL_2026-12-17_W1_1.md`. The controlling developer handoff is `docs/wave-1/W1_1_DEVELOPER_KIT.md`. W1.1 is a bounded implementation milestone covering clean-clone/repository hygiene, QCD-00 provenance and checksums, shared metadata/schema normalisation, Ukulele/Guitar competency traceability/validators, and review-only QCD-23 standards-mapping proposals.

Execution is checkpoint-gated. No later checkpoint proceeds through a blocking failure. Preserve all maturity, eligibility, modality, T0, rights, M6, privacy/security and commercial restrictions. W1.1 does not authorise assessment/scoring/mastery/progression activation, Ready promotion, capstone assignment, production operations, billing, public release, W1.2 or Wave 2/3 instrument-specific work. Wave 1 remains NOT_READY and G1–G10 remain unpassed until independently evidenced.


## Architect-owned musical content production and developer integration — 17 December 2026

The controlling operating policy is [Musical Content Production & Developer Integration Governance](docs/CONTENT_PRODUCTION_AND_DEVELOPER_INTEGRATION_GOVERNANCE.md). For every future milestone that requires musical or instructional content, the Architect is accountable for researching, designing, specifying, supplying and validating the musical substance before the developer begins integration. The developer is accountable for faithful technical integration, rendering/playback, schema and automated integration tests; the developer must not invent or substitute musical substance to fill gaps.

Each applicable handoff must link the versioned content pack, source/provenance and rights register, exact repository paths, stable IDs, instrument adaptations, machine-readable assets, integration contract, musical/technical acceptance tests and review status. Musical correctness, specialist review, Product Owner approval, rights clearance, arrangement verification and runtime integration are separate statuses. The Architect publishes approved content specifications and developer kits to GitHub main, verifies the commit and paths, and supplies a ready-to-copy prompt for each developer chat. Assume replacement developer chats have zero memory and make each prompt self-contained.

W1.1 remains limited to shared foundations/provenance and metadata/traceability. This policy does not expand W1.1 into musical-content production or authorise any restricted assessment, rights, progression, production or release activity.


## 13. W1.1 R2 Architect QA disposition — 17 December 2026

The W1.1 R2 developer return has been reviewed and is **ACCEPTED WITH CONDITIONS**. Architect QA record: `docs/wave-1/W1_1_ARCHITECT_QA_DISPOSITION_R2.md`. Return ZIP SHA-256: `af8e67bd9edaf3b721c529c0972f0ff1a4a9c415e058ffe7e3341d48208d6bb1`. WP-A validator hardening, WP-B exact malformed-entry relocation helper/evidence and WP-C developer-kit SHA correction satisfy the targeted R1 correction requests. R1 source inventory, traceability CSVs, exception register, QCD-23 proposals and shared pack/traceability files claimed unchanged were byte-compared and matched.

Developer logs report 16/16 W1.1 tests and 329/329 full Node tests passing; these remain developer-executed results, not Architect reruns. The Architect verified ZIP integrity, all 40 checksum-manifest entries, required deliverables, R1/R2 preservation comparisons, source/diff payload and the cited GitHub commit references. The full suite and fresh clean clone were not independently rerun by the Architect.

W1.1 acceptance does not pass Wave 1 G1–G10. The 12 QCD-23 proposals remain review-only pending Product Owner decision. W1.2 is not authorised. The Product Owner authorised publication on 17 December 2026. The WP1 malformed-entry relocation is committed to `main` and the original Git blob SHA is preserved at the archive path. The remaining R2 source/pack/test payload remains unpublished because the available GitHub write connector cannot ingest materialised ZIP/local-file bytes and the container has no outbound GitHub network route. Do not state that the full W1.1 implementation payload is published. W1.2 preparation kit Revision 0.9 is published at `docs/wave-1/W1_2_DEVELOPER_KIT.md`; it is not a start authorisation. No rights, assessment, progression, production, billing or release authority is inferred.


## W1.1 R2 implementation publication — 17 December 2026

Publication is now complete on GitHub `main`: all ten original W1.1 R2 changed files are present at the specified paths, and all ten Git blob SHA values match the original accepted R2 payload. Latest publication commit: `04b510ca643ca58ba523cbcfec24098c73defa07`. At that historical point the W1.2 Developer Kit Revision 0.9 was preparation material only; subsequent Product Owner approval and W1.2 implementation returns are recorded in Sections 14–15.

Architect-side fresh clone of the updated remote and independent full-suite rerun remain outstanding. Developer-reported 329/329 Node tests must continue to be identified as developer-executed. W1.1 disposition remains ACCEPT WITH CONDITIONS and does not pass Wave 1 G1–G10. Wave 1 remains NOT_READY. QCD-23 proposals remain review-only. No restricted authority changes.


## W1.2 implementation authorisation — 17 December 2026

The Product Owner has authorised W1.2 implementation within the bounded scope of `docs/wave-1/W1_2_DEVELOPER_KIT.md` Revision 1.0. The formal approval record is `docs/wave-1/PRODUCT_OWNER_APPROVAL_W1_2_2026-12-17.md`. The W1.1 R2 payload publication commit is `04b510ca643ca58ba523cbcfec24098c73defa07`; all ten original R2 changed files were fetched from GitHub and their Git blob SHA values matched exactly.

Before editing, the developer must fetch current `main`, perform a fresh clean-clone/checkout validation, verify all ten R2 files and run the W1.1 validator/targeted tests. Any mismatch or failure is a stop condition. W1.2 comprises WP1 assessment routing, WP2 Guitar Unit 1 capstone-pool alignment, WP3 assessment construct/modality audit, WP4 audio reliability/confidence handling and WP5 evidence/testing/readiness reporting. Developer returns a checksum-complete ZIP only; no commits, pushes or PRs.

All W1.2 exclusions remain binding: no competency Ready promotion or changes to approved FW-07 mappings; no assessment/mastery/progression/readiness/capstone activation or assignment; no invented musical content or repertoire; no rights/arrangement clearance claims; no unapproved scoring/audio/calibration thresholds; no new audio/device data collection or physical T0/CAL-01; no production Supabase, billing, deployment, public release or Wave 2/3 implementation. Musical content research and production remain Architect-owned. W1.2 authorisation does not pass Wave 1 G1–G10 or establish release readiness. Wave 1 remains NOT_READY.


---

## 14. Current W1.2 position and Product Owner direction — 29 December 2026

This section is the latest controlling status addendum. It supersedes earlier statements in this plan that W1.2 was not started, that R11 was awaiting a Product Owner persistence decision, or that the next step was another client-only trust correction. Historical milestone records remain unchanged.

### 14.1 W1.2 R11 interim disposition

The R11 developer return is recorded as **ACCEPTED WITH QUALIFICATION AS THE INTERIM FAIL-CLOSED CLIENT IMPLEMENTATION**. It is not final W1.2 closure and does not make Wave 1 ready.

- Return: `QCoach_W1_2_Assessment_Validity_Audio_Reliability_Return_R11.zip`
- SHA-256: `32f7f1ba13e2cd587c50b1e68276bec94c67f4cb164504f61e48d199326155bf`
- Baseline: `628f29d80072f9c752ed2320b060f25c3f383c77`
- Developer-reported regression: 84/84 repository test files passed; W1.1 16/16; W1.2 unit 43/43; R11 browser 4/4. These are developer execution results, not an independent Architect rerun.
- R11 closes the in-process fabricated-result, cross-context, replay and mutation paths described in its reports.
- Persisted browser records are retained for history but are not trusted qualifying evidence after reload.
- R11 remains client-local: `verification_status: client_reported`; it does not establish server-verified musical correctness or physical microphone origin.

### 14.2 DEC-R11-01 — Server-backed assessment attestation

The Product Owner approved Option B as the target architecture for durable evidence, mastery and retention. This is a design direction only; it is not implementation or production deployment authority.

**Additional Product Owner clarification, 29 December 2026:** authentication is a necessary eligibility condition for durable mastery evidence. An assessment may contribute to durable mastery only when the learner is already signed in when the assessment is completed. Guest attempts must not be retroactively attached to an account after login.

The intended submission behaviour is direct and online:
- Submit the completed attempt to the authenticated server when connectivity is available.
- Bind the server record to the authenticated identity; do not accept a caller-supplied account ID as authority.
- No offline queue, background synchronisation or later guest-to-account transfer is required.
- If submission cannot be completed, the attempt may be lost and must not count as durable mastery evidence. The learner must be told clearly that the result was not saved; local formative feedback may still be shown.
- Server receipt time and account ownership are authoritative for durable recordkeeping.

Login is necessary, not sufficient: the existing canonical task/rubric, independent-mode, assistance, confidence, scoring, separate-session, two-demonstration and seven-day retention rules remain unchanged. A server receipt of a browser-calculated score is **server-attested receipt of a client-reported result**, not proof of musical correctness. The design must not label it `server_verified` unless a trusted server evaluator independently validates the assessment.

### 14.3 Next authorised work

The next work is **W1.2-SBA architecture discovery and security design only**. The architect must inspect the current repository and Supabase foundations, compare client-result receipt with server-side evaluation, and produce the design artefacts listed in `docs/wave-1/W1_2_SBA_ARCHITECTURE_DESIGN_BRIEF.md`.

No schema migration, Edge Function implementation, production Supabase change, audio upload/retention, new data collection, billing, deployment or source publication is authorised by DEC-R11-01. Obtain separate Product Owner and required Privacy/Security/Operations approvals before implementation.

### 14.4 Wave 1 status

Wave 1 remains **NOT_READY**. Physical T0/CAL-01, curriculum/content, rights, privacy/security, UAT and release gates remain distinct. R11 technical acceptance does not pass G1–G10.


## R11 source publication verified — 29 December 2026

The Product Owner uploaded the cumulative R7–R11 source/test overlay to GitHub `main`. Publication commit: `9e8a0511ae1175d935c5191f84fa5641603b2d91`. The commit adds 36 source/test files, the original R11 return archive at `docs/wave-1/returns/QCoach_W1_2_Assessment_Validity_Audio_Reliability_Return_R11.zip`, and the 36-entry SHA-256 manifest at `docs/wave-1/returns/R11_SOURCE_OVERLAY_SHA256SUMS.txt`.

The publication comparison showed exactly 38 paths: 36 source/test paths plus the archive and checksum manifest. All 36 source/test paths and the checksum manifest were fetched from GitHub and confirmed present. The local 38-entry upload ZIP passed CRC validation and all 36 source-file hashes matched its manifest. GitHub Actions returned no workflow runs and the commit had no status checks; no GitHub CI result is claimed.

This verifies repository publication and package integrity, not an independent full-suite execution. Developer-reported regression remains 84/84 repository test files PASS, W1.1 16/16, W1.2 unit 43/43 and R11 browser 4/4. Architect fresh-clone/full-suite rerun remains outstanding.


The next architect's controlling transition brief is `docs/ARCHITECT_TRANSITION_HANDOFF_COMMERCIAL_LAUNCH_2026-12-29.md`. The objective is a commercially usable Wave 1 Ukulele + Guitar V1, then Wave 2 Piano/Bass and Wave 3 Harmonium/Harmonica. W1.2-SBA design, W1.3 curriculum/pathways, W1.4 product integration, W1.5 UAT/release candidate and W1.6 commercial readiness must be dependency-planned with M3, M6.7–M6.9, T0 and M7.0.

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


## 15. W1.2-SBA R7 engineering closure — 30 December 2026

**Disposition:** R7 implementation package **ACCEPTED BY ARCHITECT FOR PUBLICATION**. This is acceptance of the local implementation and the bounded R6 correction scope; it is not Wave 1 release acceptance, hosted deployment approval, or proof of external-runtime execution.

### 15.1 What R7 closes

R7 closes the five specific R6 engineering findings:
- Adds the actual expired GoTrue-signed JWT case and exact per-function HTTP status assertions to the external-runtime matrix, including the active-user response classification and redacted evidence output.
- Makes the PostgreSQL catalog audit explicitly verify `pg_class.relrowsecurity = true` and the restrictive policy on the inventoried protected tables.
- Corrects the access-surface inventory migration references and adds automated path-existence/traceability validation.
- Preserves append-only migration governance: restores MIG-06 (`20261230120500`) byte-for-byte and introduces MIG-07 (`20261230120600`) as a forward-only correction.
- Updates the local QA and external-runtime runner/workflow to include the new traceability and Deno checks.

The complete implementation return and evidence are recorded in `R7_IMPLEMENTATION_REPORT.md`, `R7_ACCEPTANCE_MATRIX_RESULTS.md`, `R7_REQUIREMENT_TRACEABILITY_MATRIX.md`, and `R7_CHANGED_FILES.md`. The Architect disposition is in `implementation/W1_2_SBA_ARCHITECT_ACCEPTANCE_R7.md`.

### 15.2 Evidence distinction

- Developer-reported local QA: **16 PASS / 0 FAIL** on Node 18.20.4, PostgreSQL 15.20, Chromium and Python 3.11.2.
- Architect independently reran the client/deletion suite (9/9) and Edge Function Node harness (5/5), and checked external-runtime test syntax. Full 16-suite independent reproduction was not possible in the review environment.
- Real local Supabase/GoTrue/PostgREST/Edge HTTP integration, native Deno execution and PostgreSQL 17.12 parity remain **NOT RUN**.
- Enterprise IdP/bastion integration (`R5-02`) and live DSAR notification bridge (`R5-10`) remain **OPEN** external provider dependencies.
- Counsel/Privacy and Security/Ops sign-offs required by DEC-SBA-07, DEC-SBA-08 and DEC-SBA-11A remain separate approval gates.

### 15.3 Publication and authority

The R7 return is a changed-files package against baseline `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`. The Product Owner must fetch current `main`, confirm the baseline has not drifted, and publish the package. The developer has not committed or pushed it. No hosted Supabase mutation, deployment or production operation is authorised by this acceptance.

### 15.4 Current status

- W1.2-SBA R7 implementation: **ARCHITECT ACCEPTED FOR PUBLICATION**.
- GitHub publication: **PENDING PRODUCT OWNER**.
- Hosted staging/production: **NOT AUTHORISED / NOT PERFORMED**.
- Wave 1: **NOT_READY**.
- No progression gates, mastery activation, capstone activation, public release or billing activation is authorised by this R7 disposition.


## W1.2-SBA R8 Publication Update — 31 December 2026

**Architect disposition:** R8 consumer deletion remediation accepted for GitHub publication. This is not Wave 1 release acceptance.

The accepted R8 return includes fail-closed Supabase Auth identity deletion verification, executable consumer deletion acceptance suites, and forward-only MIG-09 post-completion pseudonymisation. MIG-09 backfills hashes, scrubs raw UUIDs from historical completed deletion requests and corresponding completed access-block records, and enforces that completed requests have no raw `user_id`. Pending/reconciliation-required identifiers remain only while operationally necessary.

**Developer-reported local evidence:** consumer Node tests 21/21; consumer PostgreSQL assertions 124/124; MIG-09 historical scrub assertions 51/51; local QA runner 18/18 steps. These are supported by the return's raw logs; the architect did not independently reproduce every database/runtime test.

**Still open / not run:** PostgreSQL 17.12 parity, native Deno runtime, disposable Supabase/GoTrue/PostgREST/Edge HTTP matrix and GitHub workflow dispatch remain NOT RUN. Counsel/Privacy retention and pseudonymisation approval and Security/Ops approval remain OPEN. SHA-256 pseudonyms are pseudonymous data, not proof of anonymisation.

**Governance:** hosted Supabase migrations, Edge Function deployment, secret provisioning and staging/production operations remain NOT AUTHORISED. Wave 1 remains **NOT_READY**.


## W1.2-SBA R8 publication verified — 31 December 2026

The Product Owner uploaded the R8 remaining-implementation overlay. GitHub `main` is verified at `3ebc06cd137327fc397793484080413c56f9fd3c`, one commit after the Architect's documentation publication commit `8a8e9cdbbab3ae6f7ecb1c14aa2d7c136ef82c80`. The upload comparison reports 48 changed repository paths, including the R8 Edge Function, client implementation, MIG-08/MIG-09, consumer Node/SQL suites, historical migration fixtures, reports and raw logs. The updated `MANIFEST_SHA256.txt` contains 48 repository-file entries.

Developer-reported local evidence is consumer Node 21/21, consumer PostgreSQL 124/124, MIG-09 historical scrub 51/51 and local QA 19/19. These remain developer-executed results; no fresh independent full-suite rerun is claimed. PostgreSQL 17.12 parity, native Deno, disposable Supabase/GoTrue/PostgREST/Edge HTTP and GitHub Actions workflow execution remain NOT RUN.

R8 consumer deletion design follows the Product Owner's simplified in-app self-service direction. R5-02 enterprise IdP/bastion dual approval and R5-10 external DSAR notification bridge are retired from the normal consumer path and retained as historical context, not active consumer blockers. Counsel/Privacy retention and pseudonymisation approval and Security/Ops approval remain OPEN. Hosted Supabase migrations, Edge Function deployment, secret provisioning and staging/production operations remain NOT AUTHORISED. Wave 1 remains NOT_READY.

The next architect should first perform a source-grounded current-main audit, reconcile remaining stale historical status references, review the deletion implementation and test evidence, and establish the external-runtime validation plan. Do not begin a new feature milestone or infer deployment authority from R8 publication.


## R8.1 — W1.2-SBA independent runtime validation and documentation remediation (31 December 2026)

R8 remains accepted for repository publication. R8.1 is a bounded validation and governance closeout, not a new consumer feature milestone. The current-main audit found the historically referenced external-runtime workflow absent; the existing runner printed PostgreSQL version but did not assert exact server version 17.12 and did not invoke the MIG-09 historical pre-seed/assertion fixtures.

Required sequence: publish the manually dispatchable workflow and fail-closed version assertion; run native Deno checks/tests; run disposable local Supabase/GoTrue/PostgREST/Edge HTTP integration; implement and execute a separate PG17.12 MIG-01..MIG-08 → pre-seed → MIG-09 → assertions path; retain redacted logs and exact workflow/commit evidence; update gates only from observed results. Workflow existence is not test evidence.

Current gates: PostgreSQL 17.12 parity NOT RUN; native Deno NOT RUN; real local Supabase HTTP matrix NOT RUN; MIG-09 historical upgrade path on PG17.12 NOT RUN; Counsel/Privacy retention and pseudonymisation approval OPEN; Security/Ops approval OPEN. R5-02/R5-10 are retired from the normal consumer path, not active blockers. Hosted migrations, deployments, secrets and staging/production operations remain NOT AUTHORISED. Wave 1 remains NOT_READY. See the R8.1 audit and validation plan under `implementation/`.
