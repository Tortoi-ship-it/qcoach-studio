# QCoach Studio — Architect Session Handoff

**Handoff revision:** 4.0  
**Date:** 8 December 2026  
**Latest milestone published:** M6.6 — Analytics Consolidation & M6 Readiness  
**Programme readiness:** **NOT_READY**  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Branch:** `main`  
**Baseline used to prepare this publication pack:** `a9fdd2960f69346187395291f961fddf75348783`  
**Actual publication commit:** Record after upload/commit; do not assume a SHA.

## 1. Incoming architect: source of truth

Start by fetching `main` and recording its actual HEAD. If it differs from the baseline above, stop and reconcile intervening changes before applying this pack or starting new work.

Read in this order:
1. `DEVELOPMENT_PLAN.md` Revision 3.0.
2. `README.md`.
3. `ROADMAP.md`.
4. `PROJECT_MANIFEST.md`.
5. `OPEN_GATES_AND_DECISIONS.md`.
6. This handoff.
7. `GITHUB_PUBLICATION_GOVERNANCE.md`.
8. `M6_6_EVIDENCE/` reports and the accepted M6.5/M6.4 milestone records.

## 2. Current position

M6.6 Analytics Consolidation & M6 Readiness is the latest milestone represented by this publication. Its evidence bundle contains the 40-metric catalogue, lineage/dashboard reconciliation, outcome-to-evidence matrix, privacy/security/cost/operations review, gate register, AC-08 decision paper and test/evidence matrix.

M6 programme status remains **NOT_READY**. Technical milestone publication is not production readiness or release approval.

## 3. Product Owner decisions to preserve

- DEC-M65-AC08 Option 3 approved in principle: dedicated server-owned onboarding status plus constrained `SECURITY DEFINER` RPC writer, subject to detailed security/privacy design.
- Legacy accounts: no automatic backfill; fail closed until re-completion.
- Re-onboarding: preserve completion history and reset current completion.
- Required steps: explicit instrument confirmation, 18+ declaration and applicable policy acceptance.
- Server determines active onboarding/policy versions. Self-declaration is not age verification; RPC invocation alone is not proof of UI walkthrough or legal consent.
- DEC-M66-01: M6 NOT_READY.
- DEC-M66-02: narrow account-deletion wording/inventory correction approved subject to Privacy review.
- DEC-M66-03: repair three stale historical README-dependent tests and regenerate both checksum manifests; preserve test intent.
- DEC-M66-04: retention TTLs remain open for Counsel/Privacy and Security/Ops; no defaults approved.

No schema migration or production onboarding implementation is authorised by AC-08 design approval.

## 4. Immediate next work

1. Verify the user-uploaded M6.6 publication pack is committed to `main`; record actual SHA and check all inventory paths.
2. Re-run full Node regression and relevant scripts against the committed tree. M6.6 return evidence reported 263/266 full Node tests before the three documentation-dependent test corrections and 38/38 M6 tests; do not present those as post-correction results.
3. Independently arrange PostgreSQL/pgTAP and Chromium verification; they were not rerun in the M6.6 return review.
4. Obtain Product Owner UAT dispositions and close specialist gates in `OPEN_GATES_AND_DECISIONS.md`.
5. Reconcile M3 Assessment & Song-Bank Audit status/dependencies.
6. Proceed to M6.7 Legal, Terms, Disclaimers & Content Governance, then M6.8 rights clearance, M6.9 song discovery/rights verification, T0 beta operations, M7 and M8 in roadmap order.

## 5. Non-negotiable operational boundaries

No production Supabase migration/grant, `pg_cron` registration, reporting activation, account-deletion executor activation, payment/billing activation, paid service, personal-data collection/consent/retention change, app-store submission or public release without separate explicit Product Owner authorisation and required specialist approvals.

The developer has no GitHub access. The Product Owner normally uploads/commits returned packs. ChatGPT may publish only after explicit instruction. Never claim a commit, deployment or test succeeded without direct evidence.


## M3.5J closeout and next work — 9 December 2026

M3.5J is closed: 26 Product Owner decisions are recorded in `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv`. Read `docs/m3.5/M3_5J_ARCHITECT_DISPOSITION.md` and `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md` before starting the next curriculum work.

Next recommended work: M3.5K read-only consolidation of 105 competency IDs, 48 level standards, M3.5G trace, M3.5I-R1 dispositions, maturity categories and unresolved gaps. No code changes or competency promotions without separate approval.

Source baseline for this documentation commit: `ceb706bff70436636abb90575ce77bc4df7d8dda`. The accepted M3.3C.1-R1 return has not been verified as published on main; obtain/reinspect and reconcile it before treating its corrections as part of the application. M6.6 gates remain unchanged.
