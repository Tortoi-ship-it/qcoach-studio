# Product Owner Approval — Wave 1 Plan and Governance

**Record ID:** QCS-PO-2026-12-17-W1-01  
**Date:** 17 December 2026  
**Status:** APPROVED  
**Authority:** Explicit Product Owner approval in the QCoach Studio architect conversation  
**Repository:** `Tortoi-ship-it/qcoach-studio`, branch `main`

## 1. Approval

The Product Owner approves the proposed Wave 1 delivery sequence and plan for **Ukulele + Guitar**. The approval covers the phased workstream sequence, the Wave 1 scope, the proposed ten release acceptance gates, and the immediate first assignment W1.0 — Wave 1 Baseline and Readiness Audit.

The Product Owner also directs that material Product Owner decisions, approved plans, milestone handoffs, acceptance records and critical architectural work be archived on GitHub `main` contemporaneously with the work, so GitHub remains the shared source of truth for the Product Owner, architect and developer.

## 2. Approved delivery sequence

1. W1.0 — Baseline and Readiness Audit (read-only; first).
2. W1.1 — Shared foundations and source provenance.
3. W1.2 — Assessment validity and audio reliability.
4. W1.3 — Curriculum and learning pathways.
5. W1.4 — Product experience integration.
6. W1.5 — UAT and release candidate.
7. W1.6 — Commercial readiness and separate release decision.

Dependencies may permit controlled overlap, but no sequence change may bypass an evidence, approval or acceptance gate.

## 3. Approved Wave 1 product scope

Wave 1 is the first complete end-to-end instrument release for Ukulele and Guitar. It includes curriculum, practice, assessment and evidence, progression/readiness within existing authority, Learn/Songs/Stage/Tuner journeys, Coach integration, analytics, quality assurance, rights-cleared song experience, guest/signed-in behaviour and entitlement readiness.

The ten acceptance gates are: G1 Curriculum; G2 Content; G3 Assessment; G4 Progression; G5 Learner Experience; G6 Coach; G7 Platform; G8 Quality; G9 Governance; G10 Product Owner Acceptance. The detailed criteria are in `docs/wave-1/WAVE_1_DELIVERY_PLAN.md`.

## 4. Preserved programme boundaries

- Long-term six-instrument vision remains intact.
- Wave 2 Piano + Bass starts only after Wave 1 acceptance.
- Wave 3 Harmonium + Harmonica starts only after Wave 2 acceptance.
- All 105 competency mappings, maturity states, modality restrictions, evidence limitations, 16 modality exceptions, 12 unmapped standards and 221 arrangement_unverified song records retain their existing governing status.
- Ratification of competency mappings does not authorise runtime implementation, Ready promotion, assessment activation, mastery/progression gate changes or capstone assignment.
- Existing physical T0 approval permits only a limited non-calibrated exploratory pilot. It does not approve thresholds, production calibration profiles or calibrated acoustic claims.
- No unverified or uncleared song may be represented as rights-cleared or used as a mastery/capstone requirement.
- M6 readiness remains NOT_READY until its own gates close.
- No live billing, checkout, payment provider, production entitlement activation, production database operation or public release is authorised by this approval.

## 5. W1.0 authorisation

W1.0 is approved as a **read-only audit**. The developer may inspect GitHub `main`, application source, data/content, contracts, tests and documentation; run non-mutating local inspection and existing tests where feasible; and produce a source-grounded report. The developer must not modify application source, schemas, data, contracts, progression rules, rights status, production services or deployment configuration.

The audit must establish the exact baseline commit and classify each relevant Wave 1 capability as complete and evidenced, implemented but needing remediation, partially implemented, not implemented, blocked by evidence/approval, or not required for Wave 1. Every finding must cite exact repository paths and evidence. Absence of evidence must not be reported as completion.

## 6. GitHub archival governance

GitHub `main` is the canonical repository record for approved decisions, plans, developer kits, returns, QA/acceptance reports and status updates. The architect must update relevant governing documentation as material decisions are made and accepted work is completed. Each publication must record its commit SHA and be verified on `main`.

No application-code change, production operation, commercial activation or external spend is authorised merely by this documentation/archival direction. Developer returns remain subject to independent architect QA and Product Owner acceptance where applicable.

## 7. Supersession and precedence

This record supplements and does not replace the 17 December 2026 instrument-wave and subscription-tier decision record. In case of conflict, Product Owner decisions govern; this record controls the approved Wave 1 sequence and W1.0 scope. Historical documents remain historical evidence and must not be rewritten to imply stronger acceptance.
