# QCoach Studio — Architect Session Handoff

**Revision:** 5.2  
**Date:** 17 December 2026  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Branch:** `main`  
**Last repository snapshot reviewed before this handoff documentation refresh:** `cab0bfe8331cb3841ed1d07ca2b358541089db14`  
**CAL-01 source integration commit:** `1201175df480fef8e6e0cd8a43aeb084cdaa55c9`  
**Parent:** `6c8ad513ee5dbc834eae08e87bda4a7e0f61879d`  
**M6 programme readiness:** **NOT_READY**  
**Overall estimate:** approximately 45% to controlled commercial launch and native distribution (40–50% uncertainty band).

## 1. Mandatory first actions

1. Fetch current `main` and verify HEAD; the integration SHA above is not necessarily the latest documentation commit.
2. Read README, DEVELOPMENT_PLAN Revision 3.3, ROADMAP Revision 4.3, PROJECT_MANIFEST Revision 4.3, this file (Revision 5.2), OPEN_GATES_AND_DECISIONS and GITHUB_PUBLICATION_GOVERNANCE.
3. Read `docs/PROJECT_STATUS_AND_ESTIMATES_2026-12-17.md` for effort and sequencing.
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
3. M3.5K read-only consolidation; reconcile/complete M3 assessment and song-bank audit.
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

The repository was verified at `cab0bfe8331cb3841ed1d07ca2b358541089db14` before this documentation refresh. The nine commits after the pre-CAL-01 baseline `6c8ad513ee5dbc834eae08e87bda4a7e0f61879d` include the CAL-01 integration, archive/acceptance evidence, documentation reconciliation and checksum corrections. Fetch `main` again before any new developer baseline or commit.

The controlling forward plan is DEVELOPMENT_PLAN Revision 3.3; ROADMAP Revision 4.3; PROJECT_MANIFEST Revision 4.3; this handoff Revision 5.2; Open Gates register Revision 2.3. The project status estimate remains approximately 45% complete to controlled commercial launch and native distribution (40–50% uncertainty band), with 359–629 working hours remaining at approximately 20 hours/week. These are effort-weighted management estimates, not audited KPIs.

## 7. Immediate architect instruction

Do not start implementation immediately. First verify the actual current `main` HEAD, read the controlling documents above and inspect the latest status/estimate file. Present the Product Owner with a short baseline/status checkpoint. The first practical work is CAL-01 physical UAT and the authorised limited physical T0 pilot, then M3.5K/M3 assessment audit. Do not infer any additional approvals.
