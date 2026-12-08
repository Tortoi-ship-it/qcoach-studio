# QCoach Studio — Project Manifest & Verified Baseline

**Manifest revision:** 3.0  
**Prepared:** 8 December 2026  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Branch:** `main`  
**Verified HEAD:** `e65565f44efd0e314d873eeb1ca83bfc3993eea5`  
**Latest commit message:** `Add files via upload`  
**Commit time (UTC):** 8 December 2026 03:17:02  
**Repository URL:** https://github.com/Tortoi-ship-it/qcoach-studio  
**Live Pages URL:** https://tortoi-ship-it.github.io/qcoach-studio/  
**Controlling plan:** `DEVELOPMENT_PLAN.md` Revision 3.0 (published on `main`; this handoff treats it as the controlling plan in accordance with the Product Owner's current direction).

## 1. Source-of-truth hierarchy

1. Product Owner's explicit decisions and approvals.
2. `DEVELOPMENT_PLAN.md` Revision 3.0 for forward-looking scope and milestone order.
3. Milestone-specific accepted implementation reports, acceptance records, decision records and signed-off requirements for what was actually delivered.
4. This manifest for the current repository snapshot and status summary.
5. `ROADMAP.md` for concise sequencing/status.
6. `SESSION_HANDOFF.md` for immediate transition instructions.

Historical reports must not be rewritten to make current status appear cleaner. Where sources conflict, record the discrepancy and ask for a decision; do not silently select the more optimistic status.

## 2. Verified repository state

The latest commit search returned `e65565f44efd0e314d873eeb1ca83bfc3993eea5` as the newest `main` commit, after `82d88ba71d736d78a1c5d113e2e04540006ff8e9` and `b1b047902806b4cd70213153f4f87dc4daaffd4d`. The new Revision 3.0 development plan was fetched successfully from `main` at `DEVELOPMENT_PLAN.md` (blob SHA `42f29d262bca2420a8b99f46f8bf2acca49c59a9`).

The following governance files were fetched from `main` and are stale relative to the published plan / latest M6.4 state. Replace them with the matching files in this package after Product Owner review:

| File | Existing blob SHA at inspection | Finding |
|---|---|---|
| `ROADMAP.md` | `7b384f54e2ab66b1099464f3c0e527e5f6b9fb31` | Revision 2.1; sequence/status not aligned to Revision 3.0. |
| `PROJECT_MANIFEST.md` | `badb373d28e6de18cdb93f5dfc9720eb4b2f8806` | Stale: still identifies M6.3.1.1 as current and references Development Plan Revision 2.0. |
| `SESSION_HANDOFF.md` | `12496b5de40bc00c98a766a2cf77857a325fdbc1` | Stale: dated 6 Dec 2026; says M6.4 is next and Development Plan Revision 2.0 controls. |
| `README.md` | `83c814798a87b979a7519b7632843b2a76e5d9ee` | Status reflects M6.4/M6.5, but top-level product-purpose copy remains worship-only and conflicts with approved general music-learning positioning. |

The exact blob SHA above was fetched from `main` during this inspection. Fetch it again immediately before any GitHub write because the branch may have changed.

## 3. Application source baseline

- The architect's working source baseline is the exact repository tree at GitHub `main` commit `e65565f44efd0e314d873eeb1ca83bfc3993eea5`.
- Clone/fetch that commit and record the local `git rev-parse HEAD` before editing.
- Do not use the historical M5.8/M5.9 ZIP as the current code baseline; it is historical evidence only.
- The Product Owner has separately supplied `QCoach_M6_5_Architect_Transition_Handoff_2026-12-08.zip`. Its recorded SHA-256 is `685c72c9ec2309013b409d3ce07d35918f369a6a7af4afb45c78910ccea69759`. It contains the transition context and source map, not a substitute for fetching current `main`.
- The ZIP was previously integrity-checked; its seven governing-document checksums matched at the time of review. The repository has since advanced, so the ZIP's embedded repository reference is historical and must be reconciled to current `main`.

## 4. Product foundation

- Product: music-specific learning and coaching platform; general music learning with a strong worship-music specialisation, not worship-only.
- Instruments: Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium (equal priority).
- Architecture: web/PWA first; shared product logic and backend; Android native before iOS; avoid duplicate platform implementations.
- UX: mobile-first, calm, musician-centric; Learn primary; Songs, Stage and Tuner distinct; tuner for Ukulele/Guitar/Bass only; Stage owns performance controls.
- Access: guest-first; guest data local; signed-in data account-scoped and isolated.
- Coach: one primary persona with instrument expertise; text/voice user-controlled; deterministic mastery/assessment cannot be overridden by generated coaching.

## 5. Milestone state

| Milestone | Manifest status | Notes |
|---|---|---|
| M0–M5.9 | Accepted historical implementation baseline | Refer to milestone acceptance records; do not infer Owner UAT. |
| M6.1 | Technically accepted | Daily retention scheduler registration/live verification remains outstanding. |
| M6.2 | Technically accepted | Owner UAT deferred unless later evidence says otherwise. |
| M6.3 / M6.3.1.1 | Technically accepted with qualification | First-practice event is cloud-observed; unsynchronised offline practice on another device cannot be ruled out. Subscription funnel unsupported. |
| M6.4 R4 | Technically accepted with qualifications | Developer-reported test evidence; Owner UAT and Counsel/Privacy/Security/IAM/Ops gates remain open; no live activation authorised. |
| M6.5 | Next workstream | Begin M6.5-A data readiness and journey architecture before coding. |
| M6.6 onward | Planned | Follow Revision 3.0; reconcile status before execution. |

## 6. M6.4 R4 implementation summary

M6.4 R4 closes R4-01 through R4-05 per the implementation report. It provides server-derived canonical reporting scope, a persistent disclosure ledger, restricted service-role-only SQL gateway, a non-authoritative browser-local preview and adversarial regression coverage. `k=10` suppression is a disclosure-control threshold, not anonymisation or differential privacy.

Developer-reported verification:
- Node full repository suite: 266/266 passed.
- Local PostgreSQL 15.20 and pgTAP: 24/24 passed, plus concurrency/adversarial/rollback checks.
- Syntax/secret scan: exit 0; no detected secrets in scanned client files.
- Headless Chromium: 5/5 scenarios, zero reported console/page errors.

Provenance qualification: these results are developer-reported and supported by return-package evidence. The previous architect reviewed source and evidence but did not independently recreate PostgreSQL or rerun every Node/Chromium suite. Do not represent them as independently rerun by the new architect.

## 7. Files and evidence to consult

- `docs/m6.4/IMPLEMENTATION_REPORT.md`
- `docs/m6.4/ACCEPTANCE_MATRIX.md`
- `docs/m6.4/DATA_RETENTION_AND_CONSENT_WITHDRAWAL.md`
- `docs/m6.4/PRIVACY_SECURITY_AND_COST_REVIEW.md`
- `docs/m6.4/ROLLBACK.md`
- `GITHUB_PUBLICATION_GOVERNANCE.md`
- `DEVELOPMENT_PLAN.md` Revision 3.0
- M6.5 Architect Transition Handoff ZIP supplied by the Product Owner

## 8. Verification commands

Run commands against the checked-out current source and record actual output, environment and date. Examples documented in repository README include:

```bash
python3 scripts/validate_and_build_packs.py --check
python3 scripts/check_syntax_and_secrets.py
node --test tests/*.test.js
sha256sum -c CHECKSUMS_SHA256.txt
```

PostgreSQL, pgTAP, concurrency and browser suites have additional prerequisites. Do not claim a suite passed if it was not run in the current baseline/environment.
