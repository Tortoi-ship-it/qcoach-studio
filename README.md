# QCoach Studio — Music Learning & Coaching Platform

> **Publication status (8 December 2026): M6.6 Analytics Consolidation & M6 Readiness is the latest milestone published on GitHub `main` in this repository snapshot.** This is a milestone publication statement, not a declaration that the M6 programme is ready for production. **M6 programme status: NOT_READY.**

**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Branch:** `main`  
**Live app:** https://tortoi-ship-it.github.io/qcoach-studio/  
**Publication baseline before this update:** `a9fdd2960f69346187395291f961fddf75348783`  
**Publication commit:** To be recorded from the GitHub commit created after this pack is uploaded. Do not infer or pre-fill a future SHA.

## Project purpose and product foundation

QCoach Studio is a music-specific learning and coaching platform for general music learning with a strong worship-music specialisation, not worship-only. Six equal first-class instruments: Ukulele, Guitar, Piano, Bass, Harmonica and Harmonium.

- Mobile-first, calm, musician-centric experience.
- Learn is the primary workspace; Songs, Stage and Tuner are distinct destinations.
- Guest-first; guest data remains local and is not silently merged into an account.
- Signed-in data is account-scoped and profile-isolated.
- One primary Coach persona with instrument-specific expertise; text and voice are user-controlled.
- Deterministic assessment/mastery rules remain authoritative over generated coaching.
- Web/PWA first; Android native before iOS at the final distribution stage.

## Latest milestone publication

**M6.6 — Analytics Consolidation & M6 Readiness** is the latest milestone publication represented by this repository update. The M6.6 evidence bundle is in [`M6_6_EVIDENCE/`](M6_6_EVIDENCE/).

M6.6 consolidates the analytics catalogue, lineage/dashboard reconciliation, outcome-to-evidence mapping, privacy/security/cost/operations review, open-gate register, AC-08 onboarding authority decision paper and test/evidence record.

The catalogue classifies 40 metrics:
- Supported: 12
- Supported with limitations: 19
- Unsupported: 7
- Not verified: 1
- Not implemented: 1

Do not infer unsupported subscription conversion, revenue, churn, causal experiment uplift or definitive abandonment metrics. Local previews are not equivalent to authoritative server-side reporting. `k=10` is a disclosure control, not anonymisation or differential privacy.

## Milestone status and qualifications

| Workstream | Status |
|---|---|
| M0–M5.9 | Historical accepted implementation baseline; consult milestone-specific records and UAT qualifications |
| M6.1–M6.4 | Technically accepted with the qualifications and open gates recorded in their reports |
| M6.5 | Architecture and implementation work have separate acceptance records; retain their stated qualifications |
| **M6.6** | **Published to `main` by this publication update; analytics consolidation evidence recorded; programme remains NOT_READY** |
| M3 Assessment & Song-Bank Audit | Status/dependencies to be reconciled before scheduling |
| M6.7–M6.9 | Planned legal/content governance, existing catalogue rights clearance, and song discovery/rights verification |
| T0, M7, M8 | Planned beta operations, commercialisation/growth and final native distribution stages |

## Open readiness gates

- Product Owner UAT and milestone-specific acceptance gates remain open where listed in `M6_6_EVIDENCE/07_OPEN_GATE_REGISTER.md`.
- Counsel/Privacy and Security/Ops must decide retention TTLs; **no technical retention defaults are approved by M6.6**.
- M6.4 operational gates remain open: IAM privilege separation, trusted server-side reporting consumer, live migration/RPC grants, `pg_cron` registration and production reporting activation.
- AC-08 Option 3 is approved as a design direction only, subject to detailed security/privacy design. No schema migration or production implementation is authorised by this publication.
- Account-deletion wording correction requires Privacy review.
- PostgreSQL/pgTAP and Chromium evidence were not independently rerun as part of the M6.6 return review; consult the test/evidence matrix.

Technical acceptance, repository publication, Owner UAT, specialist approval, backend activation and production release are separate states.

## Governing documents

- [`DEVELOPMENT_PLAN.md`](DEVELOPMENT_PLAN.md) — controlling forward development plan, subject to Product Owner authority.
- [`ROADMAP.md`](ROADMAP.md) — milestone sequence and current status.
- [`PROJECT_MANIFEST.md`](PROJECT_MANIFEST.md) — repository snapshot and evidence index.
- [`OPEN_GATES_AND_DECISIONS.md`](OPEN_GATES_AND_DECISIONS.md) — outstanding gates and approved decisions.
- [`SESSION_HANDOFF.md`](SESSION_HANDOFF.md) — next-architect continuity instructions.
- [`GITHUB_PUBLICATION_GOVERNANCE.md`](GITHUB_PUBLICATION_GOVERNANCE.md) — publication safeguards.

## Publication integrity

The M6.6 pack is prepared against baseline commit `a9fdd2960f69346187395291f961fddf75348783`. The publication ZIP includes changed files only plus an upload inventory. After uploading and committing, record the actual commit SHA and verify the GitHub `main` HEAD. No deployment, Supabase operation, scheduler activation, payment activation or production release is implied.


## M3 curriculum and competency framework — 9 December 2026

M3.5J is closed with 26/26 Product Owner decisions recorded. The decision register and Architect disposition are in `docs/m3.5/`. The working inventory is 41 explicitly enumerated common musicianship IDs plus 64 instrument-specific IDs (105 total); preserve every ID. The recommended next work is M3.5K, a read-only curriculum consolidation/readiness exercise. No competencies are activated or made mandatory by this documentation update.

The application source remains the version at parent commit `ceb706bff70436636abb90575ce77bc4df7d8dda`. The accepted M3.3C.1-R1 return has not been verified on main; reconcile before treating those corrections as published. This commit does not change application source code.
