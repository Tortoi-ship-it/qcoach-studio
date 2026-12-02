# QCoach Studio — M4 Acceptance & Correction Traceability Matrix (`7.4.1-m4`)

**Candidate Release:** `7.4.1-m4` (Resubmission for independent review; not yet accepted)

## Correction Findings (C-01 & C-02)
| ID | Finding | Resolution | Verification Evidence | Status |
|---|---|---|---|---|
| **C-01** | Adaptive BPM adjustment could be carried across an unlocked sibling-tier substitution | `src/core/personalised-practice.js` (`computeAdaptiveDifficulty`, `buildPersonalisedPracticePlan`) resolves sibling substitution before BPM adjustment and suppresses BPM override (`suggestedBpm: null`, `bpmDelta: 0`, `bpmAdjustmentSupported: false`, `sourceBpm` = sibling BPM). `index.html` `renderWeeklyPracticePlan()` guards both chip and `launchInteractiveDrill()` on `!diff.drillSubstituted && diff.finalDrillId === b.drill.id`. | `tests/m4_c01_sibling_tier_bpm_regression.test.js` (`C01-01` across all 6 real syllabi, `C01-02` real `index.html` UI launch metadata for tier-change vs no-tier-change, `C01-03` timing-metadata gate). | Verified (automated) |
| **C-02** | Publication instructions conflicted with Charter/Governance v1.2 | Rewrote `M4_MANUAL_PUBLICATION_INSTRUCTIONS.md` to separate Stage 1 Local QA, Stage 2 Isolated Review Deployment (explicitly stating live GitHub Pages is production, not staging), and Stage 3 Production / `main` Publication gated on independent acceptance + explicit owner approval. | `M4_MANUAL_PUBLICATION_INSTRUCTIONS.md` review & governance checklist. | Verified (document) |

## M4 Acceptance Criteria (A01–A19)
| ID | Acceptance Requirement | Implementation Evidence | Automated Test / Verification Evidence | Status |
|---|---|---|---|---|
| **A01** | Active account + instrument assessment state is the only evidence source | `src/core/personalised-practice.js` (`ingestAssessmentEvidence`) | `tests/m4_personalised_practice_core.test.js` (`A01`) | Verified (automated) |
| **A02** | Weak spots use recent, unique, assessable evidence | `ingestAssessmentEvidence`, `identifyWeakSpots` | `tests/m4_personalised_practice_core.test.js` (`A02`) | Verified (automated) |
| **A03** | Low/unassessable/ambiguous/self-check evidence cannot create weakness diagnosis | `ingestAssessmentEvidence`, `isAttemptDisqualifiedBySignalOrAmbiguity` | `tests/m4_personalised_practice_core.test.js` (`A03`) | Verified (automated) |
| **A04** | Skill dimensions and tasks are instrument-appropriate | Canonical `assessmentContracts` blueprints & rubrics | `tests/m4_personalised_practice_core.test.js` (`A04 & A15`) | Verified (automated) |
| **A05** | Recommendations are explainable and deterministic | `buildPersonalisedPracticePlan` explainability contract & tie-breakers | `tests/m4_personalised_practice_core.test.js` (`A05`) | Verified (automated) |
| **A06** | Existing Guided Path recommendation and unlock rules remain intact | `isDrillUnlockedSafe` → `dashboard.isLessonUnlocked` | `tests/m4_personalised_practice_core.test.js` (`A06 & A07`) + M2/M3 suites | Verified (automated) |
| **A07** | Sparse/no evidence produces honest fallback | `buildPersonalisedPracticePlan` fallback | `tests/m4_personalised_practice_core.test.js` (`A06 & A07`) | Verified (automated) |
| **A08** | Adaptive difficulty requires repeated reliable evidence and changes one step only | `computeAdaptiveDifficulty` + C-01 sibling BPM isolation | `tests/m4_personalised_practice_core.test.js` (`A08 & A09`) + `tests/m4_c01_sibling_tier_bpm_regression.test.js` | Verified (automated) |
| **A09** | Timing/BPM changes only where supported | `hasSupportedTimingEvidence` + C-01 suppression on drill switch | `tests/m4_personalised_practice_core.test.js` (`A08 & A09`) + `tests/m4_c01_sibling_tier_bpm_regression.test.js` (`C01-01..03`) | Verified (automated) |
| **A10** | Revision schedule is deterministic and date-safe | `computeRevisionSchedule` local-calendar math | `tests/m4_personalised_practice_core.test.js` (`A10 & A11`) | Verified (automated) |
| **A11** | Revision never changes M3 mastery/retention state | Read-only `evaluateMasteryState`, `awardsMasteryOrRetention: false` | `tests/m4_personalised_practice_core.test.js` (`A10 & A11` deep equality) | Verified (automated) |
| **A12** | Song-skill links are grounded in metadata | `matchSongsToSkills` with explicit non-claims | `tests/m4_song_links_and_learn_ui_integration.test.js` (`A12 & A15`) | Verified (automated) |
| **A13** | Learn UI explains personalised plan | `index.html` `#learnPersonalisedPracticeCard`, `renderWeeklyPracticePlan()` | `tests/m4_song_links_and_learn_ui_integration.test.js` (`A13 & A14`) + `tests/m4_c01_sibling_tier_bpm_regression.test.js` (`C01-02`) | Verified (automated) |
| **A14** | Plan completion remains completion-only and scoped | `setPendingPracticePlanContext`, `completePendingPracticePlanIfMatched` | `tests/m4_song_links_and_learn_ui_integration.test.js` (`A13 & A14`) + `tests/m0_app_regression.test.js` | Verified (automated) |
| **A15** | All six instruments receive parity coverage | Six-instrument canonical handling; Bass/Harmonica non-chord guards | `m4_personalised_practice_core`, `m4_song_links_and_learn_ui_integration`, `m4_c01_sibling_tier_bpm_regression` | Verified (automated) |
| **A16** | Offline, guest-first and PWA operation preserved | Zero network calls; `sw.js` `qcoach-studio-v7-4-1-m4` | `tests/m4_song_links_and_learn_ui_integration.test.js` (`A16 & A17`) | Verified (automated) |
| **A17** | No paid dependency, secret, raw audio persistence or DB migration | Zero SQL/pack/dependency changes; secret scan clean | `scripts/check_syntax_and_secrets.py` + `M4_SECURITY_DATA_INTEGRITY_REPORT.md` | Verified (automated) |
| **A18** | Full baseline regression retained | All 14 M0–M3 suites + 3 M4 suites + pack validator + syntax/secret scan pass | `M4_RAW_TEST_LOG.txt` (`17/17` suites, `177/177` cases, exit code `0`) | Verified (automated) |
| **A19** | Complete package and traceable evidence returned | Complete updated source ZIP + all required reports + `CHECKSUMS_SHA256.txt` | `M4_RELEASE_MANIFEST.md` & `CHECKSUMS_SHA256.txt` | Delivered for review |
