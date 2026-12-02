# QCoach Studio — M4 Implementation Report (`7.4.1-m4` Correction Resubmission)

**Candidate Release:** `7.4.1-m4`  
**Milestone:** `M4 — Personalised Practice & Adaptive Learning`  
**Working Source Baseline (Not Accepted):** `7.4.0-m4` (`ffb5a196bc1e5f4861ce206ea432ac025af657d2289e3b6f9e17b39d985e78f5`)  
**Last Accepted Milestone Baseline:** `7.3.2.2-m3.2.1.2` (`8589a6ce25a398103c6fa5a7be18a3c2f723b177e2c84ef78f181b4a763a918d`)  
**Submission Status:** Developer candidate resubmission for independent review (not accepted, not published, owner UAT pending).

---

## 1. Corrections Resolved in `7.4.1-m4`

### Finding C-01 — Adaptive BPM Isolation Across Sibling-Tier Substitution
- **Core engine (`src/core/personalised-practice.js`):** Refactored `computeAdaptiveDifficulty()` to resolve unlocked sibling-tier substitution *before* BPM adjustment calculation (resolving `paneKey` safely from the syllabus index even when raw drill objects are supplied). Whenever `suggestedDrillId !== drill.id` (`drillSubstituted: true`), BPM override is explicitly suppressed (`suggestedBpm: null`, `bpmDelta: 0`, `bpmAdjustmentSupported: false`, `bpmSuppressionReason: 'sibling_tier_substitution_uses_target_bpm'`) and `sourceBpm` reflects the substituted drill's own authoritative BPM so the original drill's BPM or adjustment is never carried across drills. Added a matching belt-and-suspenders guard in `buildPersonalisedPracticePlan()`.
- **Learn UI (`index.html`):** Hardened `renderWeeklyPracticePlan()` so both the adaptive badge and `launchInteractiveDrill()` apply `diff.suggestedBpm` *only* when `!diff.drillSubstituted && (!diff.finalDrillId || diff.finalDrillId === b.drill.id) && diff.bpmAdjustmentSupported && typeof diff.suggestedBpm === 'number'`. Also passed `storage` explicitly to `buildPersonalisedPracticePlan()` for deterministic storage binding.
- **Targeted Regression Suite (`tests/m4_c01_sibling_tier_bpm_regression.test.js`):** Exercises the exact sibling-tier substitution branch across all six real instrument syllabi (Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium) using real beginner/intermediate chord drill pairs with differing BPMs (`68 BPM` vs `70 BPM`), plus real `index.html` Learn UI launch-metadata tests for both substitution (`70 BPM` preserved, no `73 BPM` carryover) and non-substitution (`73 BPM` bounded step-up), and untimed drill BPM gating.

### Finding C-02 — Governance-Compliant Publication Instructions
- **Documentation (`M4_MANUAL_PUBLICATION_INSTRUCTIONS.md`):** Rewritten to strictly separate (1) Stage 1 Local Validation & QA, (2) Stage 2 Isolated Review Deployment (explicitly noting that the public GitHub Pages URL is production, not staging, and recommending a separate review branch/site and test Supabase project), and (3) Stage 3 Production / `main` Branch Publication (strictly gated on independent acceptance and explicit owner approval).

---

## 2. Preserved M4 & M3 Foundation
- All M4 capabilities preserved intact: read-only M3 evidence ingestion, instrument-specific weak-spot diagnosis, explainable 4-block 10-minute plan, conservative one-step adaptive difficulty, DST-safe read-only revision scheduling, metadata-grounded song-to-skill links, Learn UI integration, six-instrument parity, offline PWA operation (`qcoach-studio-v7-4-1-m4`).
- Zero changes to `packs/*`, `supabase/*`, or M3 assessment/mastery/confidence/provenance/unlock logic.
- Zero new paid dependencies, zero raw audio persistence, zero GitHub or production actions.
