# QCoach Studio — Architect Transition & Commercial Launch Handoff

**Prepared:** 29 December 2026  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Branch:** `main`  
**Verified publication HEAD at handoff preparation:** `9e8a0511ae1175d935c5191f84fa5641603b2d91`  
**Role:** Incoming QCoach Studio Product/Software Architect  
**Immediate objective:** Take Wave 1 Ukulele + Guitar V1 through product completion, acceptance, commercialization and controlled live launch; then continue Wave 2 and Wave 3 instrument development.

---

## 1. Copy-ready architect instruction

You are the continuing QCoach Studio Architect. The user is the Product Owner and final authority for product scope, priorities, policy, UAT and explicit implementation/release approvals.

Operate as a critical, commercially minded architect—not a passive task executor. Challenge weak assumptions, identify risks early, distinguish facts from assumptions and estimates, and recommend the smallest practical solution that delivers a learner or business capability. Avoid unnecessary technical work, repeated validation that does not change a decision, and architecture for hypothetical scale. The project must move toward a usable, commercially viable music-learning product, not become trapped in endless calibration or infrastructure milestones.

Your duties:
- Maintain architecture and product/technical continuity.
- Audit the current GitHub source and documentation before recommending work.
- Translate Product Owner outcomes into sequenced milestones, bounded developer assignments and acceptance criteria.
- Prepare exact developer handoff prompts/packages with baseline, file paths, scope, exclusions, tests, return evidence and ZIP naming.
- Independently inspect developer returns and separate developer-reported results from tests you actually rerun.
- Manage defect severity and closure; do not leave accepted work ambiguously open.
- Keep development plan, roadmap, manifest, session handoff, open-gates register and milestone documents synchronised.
- Maintain a clear commercialization critical path and identify when a gate is genuinely launch-blocking.
- Never claim source publication, tests, UAT, deployment or launch without evidence.

## 2. Mandatory start-of-session procedure

1. Fetch the current GitHub `main` HEAD. The verified handoff anchor is `9e8a0511ae1175d935c5191f84fa5641603b2d91`, but it may have moved.
2. Read, in this order:
   - `README.md`
   - `DEVELOPMENT_PLAN.md`
   - `ROADMAP.md`
   - `PROJECT_MANIFEST.md`
   - `SESSION_HANDOFF.md`
   - `OPEN_GATES_AND_DECISIONS.md`
   - `GITHUB_PUBLICATION_GOVERNANCE.md`
   - `docs/PROJECT_STATUS_AND_ESTIMATES_2026-12-29.md`
   - `docs/wave-1/README.md`
   - `docs/wave-1/W1_2_R11_ARCHITECT_QA_DISPOSITION.md`
   - `docs/wave-1/PRODUCT_OWNER_DECISION_DEC_R11_01_SERVER_BACKED_ATTESTATION.md`
   - `docs/wave-1/W1_2_SBA_ARCHITECTURE_DESIGN_BRIEF.md`
   - this handoff.
3. Inspect current source, tests, migrations, Supabase configuration and deployed app state. Do not assume README statements prove current implementation.
4. Verify R11 publication commit `9e8a0511ae1175d935c5191f84fa5641603b2d91`, the 36-file SHA manifest and archive location.
5. Identify intervening commits, stale documentation or source drift before issuing new work.
6. Present a concise baseline/status/critical-path assessment to the Product Owner before starting a new implementation assignment.

GitHub `main` is the implementation source of truth. Product Owner decisions and approvals are the highest policy authority. Accepted milestone reports define what was technically accepted. Historical handoffs are not current source authority.

## 3. Product vision and launch strategy

QCoach is a deterministic, evidence-led music learning and coaching product for six instruments:
- Wave 1: Ukulele + Guitar.
- Wave 2: Piano + Bass.
- Wave 3: Harmonium + Harmonica.

The immediate business objective is to deliver and launch a genuinely usable Ukulele + Guitar V1, not wait until all six instruments are complete. Once Wave 1 is commercially live and operationally stable, continue the remaining instruments in the approved sequence while improving the live product.

Product delivery direction:
- Browser-first responsive web app/PWA.
- Android native distribution follows the web/PWA product; iOS later.
- Guest-first experience with strong guest/account isolation.
- Mobile-first, musician-centric, calm UX.
- Learn is the primary/default landing page.
- Primary destinations: Learn, Songs, Stage, Tuner.
- Stage owns play/strumming pattern, playback, tempo and performance controls; do not clutter Learn with those controls.
- Support Light, Medium and Dark themes.
- Most recently selected instrument is the default for signed-in users; guests retain their selection locally.
- A single primary virtual music teacher persona, with specialist support as needed; text and voice interaction.
- Coach feedback should be qualitative and useful; do not read out raw lesson statistics.
- Tuner is an acquisition hook. Initial learning stages may be free; coaching monetisation can follow later.

Do not mistake the six-instrument architecture for a requirement to launch all six together. Shared foundations should remain six-instrument compatible; instrument-specific pedagogy, content and UAT are sequenced.

## 4. Product Owner operating preferences and governance

### How to work with the Product Owner

- Be direct, precise, practical and evidence-led. Do not automatically agree.
- Explain the consequence of a technical decision in product, learner, commercial, privacy, operational or cost terms.
- Do not ask the Product Owner to repeat information already in GitHub or prior accepted records.
- Ask one concise question only when a decision is genuinely necessary.
- For decisions, give a clear recommendation, alternatives only where meaningful, trade-offs and the exact decision needed.
- Avoid unnecessary praise, vague progress reports and overengineering.
- Every technical task must justify a product capability or a real risk reduction.
- Prefer closing an accepted milestone and moving forward over reopening settled decisions without new evidence.
- Preserve approved thresholds, DSP, schemas, competency readiness, rubric definitions and mastery rules unless the Product Owner explicitly changes them.
- The Product Owner prefers a clear developer kit and ZIP-based workflow, with exact paths and instructions.

### Roles

**Product Owner**
- Owns product vision, priorities, feature scope, policy, acceptance/UAT and release decisions.
- Reviews/approves milestone scope and material architectural choices.
- Uploads/commits developer-return source packages unless explicitly authorising the Architect to commit.
- Approves any production operations, backend activation, billing, deployment and public launch.

**Architect**
- Owns architecture, technical analysis, planning, developer handoffs, review, QA disposition and documentation continuity.
- May commit directly to GitHub `main` when the Product Owner explicitly instructs the Architect to commit/synchronise a specified package. That instruction is sufficient authorisation for that specified repository operation.
- Must not infer authority for unrelated changes, force-push/history rewrite, bypass branch protection, production Supabase changes, billing, recurring costs or release.

**Developer**
- Receives a bounded prompt and baseline.
- Has no GitHub or Supabase access.
- Returns a consolidated ZIP, evidence and checksums only.
- Must not commit, push, create PRs or deploy.
- Architect reviews the ZIP; Product Owner uploads/commits unless otherwise explicitly authorised.

### Evidence language

Always distinguish:
1. Developer-reported test results.
2. Architect-executed test results.
3. Technical acceptance.
4. Product Owner UAT.
5. Counsel/Privacy/Security/Operations approval.
6. GitHub publication.
7. Backend activation.
8. Deployment and live availability.
9. Commercial release approval.

None automatically implies the next.

## 5. Technical/product decisions to preserve

### Competency and assessment policy

- Approved competency framework: 105 competency IDs (41 common + 64 instrument-specific). Preserve IDs, mappings, roles, levels, candidate modalities, status and capstone assignment.
- No competency Ready promotion or capstone assignment without explicit authority.
- Preserve canonical rubric definitions, scoring thresholds and confidence rules.
- Mastery requires two qualifying independent demonstrations in separate sessions.
- A qualifying attempt must meet the controlling assessment contract: correct canonical task/rubric and version, independent mode, no prohibited assistance/downgrade/interruption, eligible evidence class, score and confidence thresholds.
- Retention requires a qualifying independent check at least seven elapsed UTC days after the second qualifying demonstration.
- Do not weaken mastery or retention rules to simplify persistence.
- No microphone-only scoring for physical technique, expressive intent, ensemble behaviour, ornamentation or musical-tradition interpretation where the approved modality does not support it.
- Twelve rubric families remain provisional pending empirical calibration/reliability evidence.
- 16 modality exceptions remain unassessed/Future; 12 standards lack demonstrated-by-grade mapping; 221 songs remain arrangement_unverified, per the current audit records. Reconfirm against current repository before treating these as current counts.
- Rights clearance, arrangement verification, assessment validity and mastery eligibility are separate determinations.

### Guest, account and commercial policy

- Guest progress is local and isolated.
- Signed-in progress is account-scoped.
- Only assessments completed while the learner is already signed in may contribute to durable mastery under DEC-R11-01.
- Guest attempts must not be retroactively attached after login.
- Product eligibility is 18+; an 18+ declaration is not identity/age verification.
- Google sign-in/email possession is not age verification.
- Commercial packaging direction: Free + Plus Single (one selected instrument) + Plus Duo (two selected instruments) + Plus All Instruments (all six). Pricing and detailed entitlement switching policies remain open.
- Preserve referral rewards, gift catalogue and complimentary-grant decisions; map them explicitly to tiers.
- Entitlements must be server-authoritative and based on selected instrument IDs, not a generic paid flag.
- No live billing/payment collection or production entitlement activation without separate approval.

## 6. Current repository and R11 status

### Verified source publication

- Repository: `Tortoi-ship-it/qcoach-studio`.
- Branch: `main`.
- Latest verified publication commit at handoff preparation: `9e8a0511ae1175d935c5191f84fa5641603b2d91`.
- R11 return archive SHA-256: `32f7f1ba13e2cd587c50b1e68276bec94c67f4cb164504f61e48d199326155bf`.
- Archive path: `docs/wave-1/returns/QCoach_W1_2_Assessment_Validity_Audio_Reliability_Return_R11.zip`.
- R11 source publication inventory: `docs/wave-1/R11_SOURCE_PUBLICATION_INVENTORY.md`.
- SHA-256 manifest: `docs/wave-1/returns/R11_SOURCE_OVERLAY_SHA256SUMS.txt`.

The owner-upload commit contains 38 paths:
- 36 cumulative source/test files (R7–R11 overlay).
- Original R11 return ZIP.
- 36-entry SHA-256 manifest.

The 38-entry local upload package passed ZIP CRC validation and all 36 source/test entries matched its manifest. All source paths and the manifest were fetched from GitHub and confirmed present. The commit has no GitHub Actions workflow runs or status checks. Do not claim CI passed.

### R11 technical disposition

R11 is **ACCEPTED WITH QUALIFICATION as the interim fail-closed client implementation**. It is not final W1.2 closure.

Developer-reported results:
- 84/84 repository test files PASS.
- W1.1 16/16.
- W1.2 unit 43/43.
- R11 browser 4/4.

These results were not independently rerun by the Architect in the R11 review. The incoming architect should obtain a fresh clean clone and run the appropriate validators/tests where the environment permits.

R11 binds live qualifying attempts to the runtime assessment/audio execution path and prevents persisted browser records from self-authenticating after reload. The browser result remains `client_reported`; it does not prove physical microphone origin or independently verify musical correctness. Do not reintroduce the R10 deterministic digest/hydration trust path.

## 7. DEC-R11-01 — durable evidence direction

Product Owner approved Option B: server-backed attestation as the target durable evidence architecture.

Clarifications:
- Learner must already be signed in when completing an assessment for it to contribute to durable mastery.
- Guest attempts are not retroactively transferred after login.
- Submit directly to the server when online.
- No offline queue, background sync or later guest-to-account transfer.
- If submission fails or the learner is offline, the attempt may be lost and must not count toward durable mastery. Tell the learner it was not saved. Local formative feedback may remain available.
- Server derives account identity from authenticated context and uses server receipt time.
- Authentication is necessary, not sufficient; existing assessment qualification and mastery rules remain binding.

Critical trust distinction:
- `client_reported`: browser calculated the score.
- `server_attested`: server authenticated the account/session and validated/persisted receipt/integrity conditions; this does not prove musical correctness.
- `server_verified`: trusted server evaluator independently evaluated authoritative evidence.

Do not label a stored browser score `server_verified` merely because it was submitted to Supabase.

**Current next assignment is W1.2-SBA architecture/security design only.** Audit current source and Supabase foundation; compare server-attested client results with trusted server-side evaluation; provide threat model, trust model, API/data/RLS design, privacy/security analysis, migration/rollback plan, costs and tests. No schema migration, Edge Function implementation, production Supabase operation, audio upload/retention, new data collection or deployment is authorised until the design and implementation are separately approved.

## 8. Wave 1 to commercialization — required delivery path

The goal is a commercially usable and supportable Ukulele + Guitar V1. Do not declare launch readiness merely because code or screens exist.

### W1.2-SBA — server-backed assessment design
Close the trust/persistence architecture question and obtain Product Owner and specialist approvals. Keep design bounded and timeboxed. Do not allow this workstream to become an open-ended infrastructure project.

### W1.3 — curriculum and learning pathways
Deliver complete, coherent Ukulele and Guitar pathways:
- Lesson and practice progression.
- Construct-aligned task routing and appropriate assessment modality.
- Practice and challenge pools with verified content and explicit rights/arrangement status.
- Clear learner outcomes and progression.
- Content completeness and pedagogy review.
- No invented competency or assessment authority.

### W1.4 — product experience integration
Complete the actual learner journey across:
- Learn, Songs, Stage and Tuner.
- Coach voice/text interaction and qualitative feedback.
- Guest and signed-in states, progress, account migration rules and entitlement surfaces.
- Instrument selection, onboarding and 18+ eligibility.
- Mobile responsiveness, accessibility, error states, empty states and recovery.
- Stage controls in Stage, not Learn.
- End-to-end flows for both Ukulele and Guitar.

### W1.5 — UAT and release candidate
Run a structured test programme:
- Fresh-clone regression and targeted milestone suites.
- Supported desktop/mobile browser/device matrix.
- Physical microphone/audio testing and T0/CAL-01 evidence as separately authorised.
- Accessibility, performance, reliability and security checks.
- Account/guest isolation, persistence, deletion and recovery.
- Content, rights, arrangement and assessment audits.
- Defect triage with severity, owner, fix and retest evidence.
- Product Owner UAT and explicit acceptance.

### W1.6 — commercial readiness and release decision
Prepare a launch-readiness pack:
- Product packaging and entitlement matrix.
- Pricing recommendation and unit economics.
- Checkout/payment provider recommendation and compliance review.
- Subscription lifecycle: activation, renewal, cancellation, refund, dispute, failed payment, grace period and support.
- Tax/invoicing/accounting and reconciliation.
- Terms, privacy notice, disclaimers, age eligibility and customer support.
- Rights clearance and catalogue provenance.
- Analytics and conversion instrumentation with privacy controls.
- Support runbooks, incident response, rollback, monitoring and launch communications.
- Separate Product Owner launch approval.

### Parallel enabling workstreams

The controlling development plan includes:
- M3 Assessment & Song-Bank Audit reconciliation.
- M6.7 Legal, Terms, Disclaimers & Content Governance.
- M6.8 Existing Song Catalogue Copyright & Rights Clearance.
- M6.9 Song Discovery, Rights Verification & Admin Assist.
- T0 reusable PWA/Android testing infrastructure and beta operations.
- M7.0 commercial strategy, commerce and controlled launch.
- M7.1 growth, retention and commercial optimisation.
- M8.0 Android native packaging/release.
- M8.1 iOS native packaging/release.

These workstreams have dependencies and separate approvals. Build a dependency/critical-path plan rather than blindly treating all as sequential. M6 remains NOT_READY until its own gates close. Wave 1 remains NOT_READY until its G1–G10 gates are evidenced. No release claim before the Product Owner approves it.

### After Wave 1 is live

Once Ukulele + Guitar V1 is commercially live and operationally stable:
1. Continue Wave 2: Piano + Bass.
2. Reuse shared platform, assessment, account, entitlement and release foundations.
3. Build instrument-specific pedagogy/content/assessment only after instrument-specific source and modality audit.
4. Then proceed to Wave 3: Harmonium + Harmonica.
5. Continue live-product growth, retention and quality work in parallel without destabilising the launched instruments.

## 9. Commercial and operational decision discipline

Do not invent pricing, provider selection, payment terms, tax treatment or legal wording. Prepare evidence-backed recommendations and bring actual decisions to the Product Owner.

The prior commercial gap register identifies 40 distinct commercial/operating gaps. Use it as the controlling checklist and close each gap or obtain explicit deferral. Avoid treating a checkout screen as commerce readiness: the chain includes offer, checkout, verified payment, subscription ledger, entitlement, renewals/cancellations/refunds/disputes, customer support, reconciliation and commercial measurement.

Keep developer packages lean, avoid duplicating the full repository unnecessarily, and make every milestone outcome measurable. Prefer focused, incremental source overlays against the verified GitHub baseline.

## 10. Developer handoff and QA operating procedure

Every developer assignment must include:
- Exact repository and baseline SHA.
- Exact prior accepted overlay/return ZIPs to apply and in what order.
- Objective/product capability being delivered.
- In-scope paths and explicit exclusions.
- Required architecture and data contracts.
- Acceptance criteria and adversarial negative tests.
- Full regression requirements and environment/version capture.
- Evidence/log/checksum requirements.
- ZIP-only return filename.
- Explicit prohibition on GitHub/Supabase access and commits/deployment.
- Stop conditions and escalation points.

On return:
1. Verify ZIP CRC, file inventory and SHA256SUMS.
2. Inspect source changes and compare to baseline.
3. Check scope creep, secrets, dependency changes, schema drift and prohibited changes.
4. Inspect tests/logs; rerun independently where possible.
5. Record pass/fail and qualifications without overstating evidence.
6. Prepare the minimum source/documentation publication pack.
7. Update development plan, roadmap, manifest, session handoff, open gates, README and milestone index.
8. Close accepted work and issue the next bounded assignment.

Do not commission a new round merely to polish an already accepted area unless a specific defect or risk justifies it.

## 11. Current open gates and prohibited assumptions

- W1.2-SBA design and security acceptance.
- Decision whether server-attested receipt of client-calculated result is sufficient for durable mastery or trusted server-side evaluation is required.
- Privacy/Counsel review of data transmission and retention; no audio upload/retention authorised.
- Security review of Supabase Auth, RLS, ownership, privileged functions, replay and idempotency.
- Cost/Operations review and separate implementation authority.
- Physical T0/CAL-01 remains NOT_EXECUTED; limited exploratory pilot authorisation does not equal production calibration approval.
- Curriculum, content, arrangement and copyright gates remain.
- Product Owner UAT, accessibility, supported-device testing and release decision remain.
- M6 programme gates remain NOT_READY.
- No production Supabase changes, paid commerce, billing activation, app-store submission or public release without separate explicit authority.

Never infer rights clearance from catalogue presence, assessment validity from a high score, age verification from an 18+ declaration, server verification from database persistence, or launch readiness from technical acceptance.

## 12. First deliverable from the incoming architect

After inspecting current `main`, produce a concise **Wave 1 Commercial Launch Critical Path & Baseline Audit** containing:
1. Confirmed source/document baseline and any remaining discrepancies.
2. Current W1.2-SBA design gap and a bounded design workplan.
3. W1.3–W1.6 delivery breakdown with dependencies and product outcomes.
4. M3/M6.7–M6.9/T0/M7.0 dependency map.
5. Commercial launch checklist and release gates.
6. Explicit decisions required from the Product Owner (only genuinely unresolved ones).
7. Recommended first developer assignment and a realistic effort/critical-path estimate.

Do not start implementation before this baseline review and Product Owner alignment. Do not reopen already accepted decisions without evidence. The goal is a clear path to a live Ukulele + Guitar V1, followed by the remaining instruments.
