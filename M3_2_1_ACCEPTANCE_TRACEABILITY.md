# QCoach Studio — M3.2.1 Acceptance Traceability Matrix (`v7.3.2-m3.2.1`)

| ID | Requirement | Implementation Path | Test Evidence | Category | Result |
|---|---|---|---|---|---|
| A01 | Exact M3.2 baseline verified | `src/core/config.js` (`previousWorkingReleaseId: '7.3.2-m3.2'`) | `sha256sum -c KIT_SHA256SUMS.txt` (`d7fb4304...`) | Static / provenance check | **PASS** |
| A02 | Real DOM controls inventoried | `assessment-contracts.js` (`REAL_PROHIBITED_CONTROL_INVENTORY`, 15 real IDs) | `m3_2_1_corrective_verification.test.js` (`A02–A14`) | App integration test | **PASS** |
| A03 | Wait Mode protected (`btnToggleWaitMode`) | `index.html` (`guardProhibitedControlEvent`), `assessment-runtime.js` | `m3_2_1_corrective_verification.test.js` (`A02–A14`) | App integration test | **PASS** |
| A04 | Auto-Slowdown protected (`btnToggleAutoSlowdownSetting`) | `index.html`, `assessment-runtime.js` | `m3_2_1_corrective_verification.test.js` (`A02–A14`) | App integration test | **PASS** |
| A05 | YouTube/Stage sync protected (`btnToggleStageYouTube`) | `index.html`, `assessment-runtime.js` | `m3_2_1_corrective_verification.test.js` (`A02–A14`) | App integration test | **PASS** |
| A06 | Voice Coach/TTS protected (`btnStageVoiceCoach`, `btnStageTtsLyrics`) | `index.html` (click + keydown), `assessment-runtime.js` | `m3_2_1_corrective_verification.test.js` (`A02–A14`) | App integration test | **PASS** |
| A07 | Diagram/reveal protected (`btnToggleNextDiagram`, `btnAuditionNowChord`, `btnAuditionNextChord`) | `index.html`, `assessment-runtime.js` | `m3_2_1_corrective_verification.test.js` (`A02–A14`) | App integration test | **PASS** |
| A08 | Chord cue protected (`btnToggleChordChangeCue`) | `index.html`, `assessment-runtime.js` | `m3_2_1_corrective_verification.test.js` (`A02–A14`) | App integration test | **PASS** |
| A09 | Accompaniment/mute policy enforced (`btnMuteMusic`, `btnMuteVocal`) | `assessment-runtime.js` (`musicMuted: true`, `vocalMuted: true`), `index.html` | `m3_2_1_corrective_verification.test.js` (`A02–A14`) | App integration test | **PASS** |
| A10 | No alternate bypass (keyboard, programmatic, dynamic DOM) | `index.html` (`keydown` + `data-m3-prohibited-aid`), `auditIndependentControlIntegrity()` | `m3_2_1_corrective_verification.test.js` (`A02–A14`) | App integration test | **PASS** |
| A11 | Metronome policy explicit (`btnMuteBeat` permitted) | `REAL_PERMITTED_CONTROL_INVENTORY`, `beatMuted` allowed | `m3_2_1_corrective_verification.test.js` (`A02–A14`) | App integration test | **PASS** |
| A12 | Attempt taint prevents Independent mastery | `assessment-engine.js`, `assessment-runtime.js` | `m3_2_1_corrective_verification.test.js` (`A02–A14`) | App integration test | **PASS** |
| A13 | Exact settings restored on finish/cancel/nav/mic failure/exception | `restoreGuidedSettings()`, `cancelOrInterruptAttempt()`, `switchTab()` hook | `m3_2_1_corrective_verification.test.js` & `m3_2_*` | App integration test | **PASS** |
| A14 | Actual-ID harness (zero fake alias controls) | `m3_2_1_corrective_verification.test.js` verifies every ID in `index.html` | `m3_2_1_corrective_verification.test.js` (`A02–A14`) | App integration test | **PASS** |
| A15 | Full scale target contract (`VERIFIED_SEQUENCE_TARGETS`) | `assessment-contracts.js` (`normalizeDrillToTaskSpec`) | `m3_2_1_corrective_verification.test.js` (`A15–A20`) | Unit + integration test | **PASS** |
| A16 | Sequence completeness (tonic-only/repeated/missing/reordered fail) | `assessment-audio.js` (`assessNoteSequence`) | `m3_2_1_corrective_verification.test.js` (`A15–A20`) | Synthetic PCM + integration | **PASS** |
| A17 | Sequence pitch & exact octave checked | `assessment-audio.js` (`assessNoteSequence`, `centsDifference`) | `m3_2_1_corrective_verification.test.js` (`A15–A20`) | Synthetic PCM simulation | **PASS** |
| A18 | Low-confidence/insufficient sequence cannot award mastery | `assessNoteSequence()`, `assessment-engine.js` (`res.passed !== false`) | `m3_2_1_corrective_verification.test.js` (`A15–A20`) | Synthetic PCM simulation | **PASS** |
| A19 | Single-note tasks preserved | `normalizeDrillToTaskSpec` (`monophonic_note` for single-root Bass) | `m3_2_fidelity_and_live_harness.test.js` (`M32-13..15`) | Integration test | **PASS** |
| A20 | Unsupported scale tasks honest (formative/unassessable) | `sequenceMetadataAvailable: false`, `expectedNote: null` | `m3_2_1_corrective_verification.test.js` (`A15–A20`) | Unit test | **PASS** |
| A21 | Progression contract preserves order & repetitions | `normalizeDrillToTaskSpec` (`expectedProgression`) | `m3_2_1_corrective_verification.test.js` (`A21–A26`) | Unit + integration test | **PASS** |
| A22 | First chord alone cannot qualify for multi-chord mastery | `assessment-audio.js` (`assessChordProgression`) | `m3_2_1_corrective_verification.test.js` (`A21–A26`) | Synthetic PCM + integration | **PASS** |
| A23 | Wrong-order & missing-chord progressions fail mastery | `assessChordProgression()` ordered step matcher | `m3_2_1_corrective_verification.test.js` (`A21–A26`) | Synthetic PCM + integration | **PASS** |
| A24 | Insufficient chord changes -> formative/unassessable | `assessChordProgression()` (`insufficient_chord_changes`) | `m3_2_1_corrective_verification.test.js` (`A21–A26`) | Synthetic PCM simulation | **PASS** |
| A25 | One-chord tasks preserved | `normalizeDrillToTaskSpec` (`chord_and_rhythm` when 1 unique chord) | `m3_2_1_corrective_verification.test.js` (`A21–A26`) | Unit test | **PASS** |
| A26 | Bass excluded from generic polyphonic chord progression | `assessChordProgression` & `normalizeDrillToTaskSpec` (`bass`) | `m3_2_1_corrective_verification.test.js` (`A21–A26`) | Unit test | **PASS** |
| A27 | All 6 instruments covered | Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium tested | `m3_2_1_corrective_verification.test.js` (`A15–A26`) | Integration + synthetic PCM | **PASS** |
| A28 | All 140 M3.2 tests retained and pass | All 11 prior suites pass (`M3_2_1_RAW_TEST_LOG.txt`) | 140/140 prior + 3/3 new = 143/143 PASS | Regression suite | **PASS** |
| A29 | All 6 mandatory negative cases covered & pass | Real aid click/bypass, tonic-only, missing note, 1st-chord-only, wrong order, low-conf | `m3_2_1_corrective_verification.test.js` | Negative tests | **PASS** |
| A30 | No raw audio persistence/upload | Transient PCM cleared on finish/cancel; static scan | `M3_2_1_SECURITY_DATA_INTEGRITY_REPORT.md` | Static scan + unit | **PASS** |
| A31 | No paid/new infrastructure | Zero external deps added; zero build tools | `M3_2_1_CHANGE_INVENTORY.md` | Dependency audit | **PASS** |
| A32 | Content integrity (6 syllabi, 216 songs) | `packs/` untouched | `validate_and_build_packs.py` (0 errors) | Static validation | **PASS** |
| A33 | Syntax/security scans pass | 33 `src/` modules + `sw.js` + 3 inline blocks; 49 files | `check_syntax_and_secrets.py` (0 errors, 0 secrets) | Static scan | **PASS** |
| A34 | Offline/session/account regression green | `m2`, `m2_3_r1*`, `m3_1`, `m3_2` suites | `M3_2_1_RAW_TEST_LOG.txt` | Regression suite | **PASS** |
| A35 | Honest provisional rubric wording | `calibrationStatus: 'provisional_heuristic'` | `m3_2_fidelity_and_live_harness.test.js` (`M32-26`) | Contract check | **PASS** |
| A36 | Full evidence package included | `qcoach_studio_v7_3_2_1_m3_2_1.zip` + all reports + checksums | Clean-extract + `zipfile.testzip()` + `sha256sum -c` | Packaging check | **PASS** |
| A37 | No publication side effects | Zero GitHub, Supabase, or production changes | `M3_2_1_SECURITY_DATA_INTEGRITY_REPORT.md` | Governance audit | **PASS** |
