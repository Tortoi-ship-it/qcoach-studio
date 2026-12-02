# QCoach Studio — M3.2.1.2 Acceptance Traceability Matrix (A01–A43)

**Release:** `7.3.2.2-m3.2.1.2` (`M3.2.1.2`)  
**Baseline Verified:** `qcoach_studio_v7_3_2_1_1_m3_2_1_1.zip` (`12ef5a9f2b85bc677017ec0a46173018c58cdbd19bb1680a5eec757b1c95b3bd`)

| ID | Requirement | Status | Implementation & Evidence Path |
|---|---|---|---|
| A01 | Exact M3.2.1.1 baseline SHA verified before edits | PASS | `M3_2_1_2_RAW_TEST_LOG.txt` (`sha256sum` & `unzip -tq` exit 0) |
| A02 | Candidate vocabulary derived from authoritative task/instrument metadata | PASS | `src/core/assessment-contracts.js` (`buildCandidateChordVocabulary`), `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-01`) |
| A03 | Every expected progression chord is included | PASS | `src/core/assessment-contracts.js`, `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-01`, `M3212-03`) |
| A04 | Plausible alternatives/distractors included; target-only rejected | PASS | `src/core/assessment-audio.js` (`matchChordFromChroma`), `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-04`) |
| A05 | Chord quality/extensions preserved exactly (`E7 ≠ E`, `Cmaj7 ≠ C`, etc.) | PASS | `src/core/assessment-audio.js` (`CHORD_INTERVALS`, `parseChordPitchClasses`), `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-02`, `M3212-03`) |
| A06 | Unsupported chord symbols not silently simplified | PASS | `src/core/assessment-audio.js`, `src/core/assessment-contracts.js`, `src/core/assessment-runtime.js`, `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-04`, `M3212-07`) |
| A07 | Runtime passes candidates into actual PCM window evaluator | PASS | `src/core/assessment-runtime.js` (`feedLivePcmFrame`), `src/core/assessment-audio.js` (`assessInstrumentAttempt`), `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-03`) |
| A08 | Actual drill-to-classifier-to-progression chain executes | PASS | `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-03` using real `packs/syllabus*.json` `drill-ch-g7`) |
| A09 | G7/E7 turnaround correctly includes E7 candidate | PASS | `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-02`, `M3212-03`) |
| A10 | `Cmaj7` candidate supported where applicable | PASS | `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-01`, `M3212-02`) |
| A11 | `Fmaj7` candidate supported where applicable | PASS | `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-01`, `M3212-02`) |
| A12 | `G6` candidate supported where applicable | PASS | `src/core/assessment-audio.js` (`'6': [0,4,7,9]`), `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-01`, `M3212-02`) |
| A13 | `Am7` candidate supported where applicable | PASS | `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-01`, `M3212-02`) |
| A14 | `Dm7` candidate supported where applicable | PASS | `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-01`, `M3212-02`) |
| A15 | `A7` candidate supported where applicable | PASS | `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-01`, `M3212-02`) |
| A16 | All additional non-default syllabus chords covered | PASS | `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-01` scanning all 4 polyphonic syllabi) |
| A17 | Candidate vocabulary is instrument-specific | PASS | `src/core/assessment-contracts.js` (`INSTRUMENT_CHORD_VOCABULARIES`), `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-07`, `M3212-08`) |
| A18 | Confusable chords do not produce unjustified high-confidence labels | PASS | `src/core/assessment-audio.js` (`margin < 0.04`), `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-05`) |
| A19 | Low-confidence/ambiguous windows cannot award mastery | PASS | `src/core/assessment-audio.js`, `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-05`, `M3212-08`) |
| A20 | Guitar capo handling retained | PASS | `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-06`), `tests/m3_music_assessment_and_competency.test.js` |
| A21 | Supported voicing behaviour retained | PASS | `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-06`) |
| A22 | Bass monophonic tasks excluded from generic chord path | PASS | `src/core/assessment-contracts.js`, `src/core/assessment-audio.js`, `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-07`) |
| A23 | Harmonica monophonic tasks excluded from generic chord path | PASS | `src/core/assessment-contracts.js`, `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-07`) |
| A24 | Only explicitly supported harmonica chord tasks enter chord path | PASS | `src/core/assessment-contracts.js` (`INSTRUMENT_CHORD_VOCABULARIES.harmonica`), `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-07`) |
| A25 | Candidate metadata bound to active task identity | PASS | `src/core/assessment-runtime.js` (`taskId` & `instrumentId` window filter), `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-08`) |
| A26 | Instrument/account/session switches cannot reuse candidates | PASS | `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-08`) |
| A27 | Repeated chord integrity from M3.2.1.1 retained | PASS | `tests/m3_2_1_1_progression_repetition_duration.test.js` (11/11), `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-08`) |
| A28 | Missing/shortened/reordered progression still rejected | PASS | `tests/m3_2_1_1_progression_repetition_duration.test.js`, `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-08`) |
| A29 | Silence/clipping/low signal/insufficient windows cannot award mastery | PASS | `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-08`), `tests/m3_2_1_1_progression_repetition_duration.test.js` |
| A30 | No raw audio persisted or uploaded | PASS | `M3_2_1_2_SECURITY_DATA_INTEGRITY_REPORT.md`, `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-08`) |
| A31 | Bounded summary-only evidence retained | PASS | `src/core/assessment-runtime.js`, `tests/m3_2_1_2_chord_classification_integration.test.js` (`M3212-08`) |
| A32 | All 154 baseline tests retained and pass | PASS | `M3_2_1_2_RAW_TEST_LOG.txt` (13 baseline suites, 154/154 PASS, exit 0) |
| A33 | New M3.2.1.2 tests pass | PASS | `M3_2_1_2_RAW_TEST_LOG.txt` (`m3_2_1_2_chord_classification_integration.test.js`, 8/8 PASS, exit 0; total 162/162) |
| A34 | Pack validator passes | PASS | `M3_2_1_2_RAW_TEST_LOG.txt` (`validate_and_build_packs.py --packs-dir packs --check`, exit 0, 0 errors) |
| A35 | Syntax/secret scans pass | PASS | `M3_2_1_2_RAW_TEST_LOG.txt` (`check_syntax_and_secrets.py`, exit 0, 0 errors, 0 secrets) |
| A36 | Service-worker cache version/precache reviewed | PASS | `sw.js` (`qcoach-studio-v7-3-2-2-m3-2-1-2`), `M3_2_1_2_CHANGE_INVENTORY.md` |
| A37 | No paid/new dependency or build migration | PASS | `M3_2_1_2_SECURITY_DATA_INTEGRITY_REPORT.md` |
| A38 | No unrelated UX, instrument, level, billing or Supabase changes | PASS | `M3_2_1_2_CHANGE_INVENTORY.md` (`index.html`, `packs/`, `supabase/` untouched) |
| A39 | Full historical milestone evidence retained | PASS | Complete archive retains all M0–M3.2.1.1 reports and logs |
| A40 | Clean extraction succeeds and all checksums verify | PASS | `CHECKSUMS_SHA256.txt` + clean-extraction verification log |
| A41 | Physical-device UAT honestly marked not performed | PASS | `M3_2_1_2_QA_AND_TEST_REPORT.md`, `M3_2_1_2_KNOWN_LIMITATIONS.md`, `M3_2_1_2_MANUAL_UAT_GUIDE.md` |
| A42 | No GitHub/Supabase/production changes claimed | PASS | `M3_2_1_2_RELEASE_MANIFEST.md`, `M3_2_1_2_SECURITY_DATA_INTEGRITY_REPORT.md` |
| A43 | Complete ZIP uses required filename and full source | PASS | `qcoach_studio_v7_3_2_1_2_m3_2_1_2.zip` (full repo, not patch-only) |
