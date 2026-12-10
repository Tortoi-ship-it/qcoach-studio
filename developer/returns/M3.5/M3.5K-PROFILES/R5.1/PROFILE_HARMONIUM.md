# Instrument Profile — Harmonium (`PROF-HARMONIUM`)

> **Document status:** ACCEPTED — PRODUCT OWNER (Profile-Definition Scope Only; formally accepted post-R3 on 9 December 2026; carried forward unchanged through R5; does NOT approve competency `Ready` status, mandatory progression gates, runtime implementation, assessment validity, or capstone activation).
> **Date:** 9 December 2026
> **Baseline commit:** `e7ddd48f9e4486e353786dc99b78e80cc98ac9f3` (branch `working/m3-5k-instrument-profiles-2026-12-09`)
> **Primary source files:** `src/instruments/harmonium.js`, `packs/syllabus_harmonium.json`, `src/instruments/registry.js`, `src/core/assessment-contracts.js`, `src/core/assessment-placement.js`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv`, `docs/m3.5/M3_5J_ARCHITECT_DISPOSITION.md`, `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md`

---

## 1. Stable Profile ID and Display Name
- **Status:** **Approved (`DEC-PROF-01`, `DEC-PROF-02`)** (canonical ID & learner-facing core name) / **Source-observed** (runtime ID & module labels)
- **Canonical Profile ID (`DEC-PROF-01` Approved):** `PROF-HARMONIUM` (no canonical profile ID namespace exists in repository history; observed runtime ID is `harmonium` and observed short codes are hrm (`src/core/assessment-contracts.js`: `orig-hrm-mile-1..8`; `src/core/assessment-placement.js`: `pl-hrm-1..5`)).
- **Display Name (Runtime Observed):** Worship Harmonium (`src/instruments/harmonium.js:label`), Harmonium (`src/core/assessment-contracts.js:displayName`), QCoach Graded Worship & Bhajan Harmonium (`packs/syllabus_harmonium.json:standardRef`).
- **Display Name (`DEC-PROF-02` Approved Core Name):** **Harmonium** *(Subtitle: Indian Sargam, thaat, bellows technique & bhajan core; Western `maj7/add9` & Treble Staff supporting/optional)* — prior R2 harmonised note: Harmonium (Indian-oriented Harmonium per PO constraint).
- **Source Citations:** `src/instruments/registry.js:CANONICAL_ORDER`, `src/instruments/harmonium.js:id,label,shortLabel`, `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.harmonium.displayName`, `packs/syllabus_harmonium.json:standardRef`.

## 2. Instrument Family and Playing Mechanism
- **Status:** **Source-observed**
- **Family & Playing Model:** Free-reed bellows keyboard (`family: 'keyboard'`, `playingModel: 'bellows_sargam_keyboard'`).
- **Playing Mechanism:** Indian-oriented hand-pumped free-reed bellows keyboard (left hand pumps bellows for continuous airflow/dynamics while right hand plays Sargam melodies, Sa–Pa drones, close-position chord inversions, and vocal-shadowing accompaniment) (`src/instruments/harmonium.js`, `packs/syllabus_harmonium.json`).
- **Source Citations:** `src/instruments/harmonium.js:family,playingModel`, `src/core/contracts.js:VALID_INSTRUMENT_FAMILIES`, `packs/syllabus_harmonium.json:guidedUnits`.

## 3. Configuration Assumptions (Strings/Holes/Keys, Tuning/Key, Range)
- **Status:** **Source-observed** (runtime config) / **Approved** (where PO constraint recorded) / **Unresolved** (source discrepancies & broader variants)
- **Current Runtime Implementation:** PO-approved constraint (`M3.5K-PROFILES/README.md` §4, `M3_5K_READ_ONLY_HANDOFF.md:28`): **Indian orientation**. Virtual keyboard span `tuning: ['C3', 'C6']` (3 octaves, standard Indian portable harmonium range) in `src/instruments/harmonium.js:35`. Pitch band: `minHz: 110, maxHz: 1800` (identical in `harmonium.js` and `assessment-contracts.js`). Movable-Sa 12-swara Sargam mapping (`HARMONIUM_SARGAM_NAMES: ['Sa', 're', 'Re', 'ga', 'Ga', 'Ma', 'MA', 'Pa', 'dha', 'Dha', 'ni', 'Ni']`, `getSargamForPitchClass(pc, saPc)`). Capabilities: `supportsSargam: true`, `supportsBellowsSustain: true`, `supportsTuner: false`, `supportsCapo: false`, `supportsTabHighway: false`.
- **Broader Instrument Variants (Not Implemented):** Scale-changer harmoniums (mechanical transposition), 2-reed vs 3-reed coupler stops, foot-pumped Western pump organs, and microtonal shruti tuning beyond 12-TET are NOT separately modelled in current runtime.
- **Source Citations:** `src/instruments/harmonium.js:tuning,openStringHz,tunerTargets,minHz,maxHz,capabilities`, `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.harmonium.pitchRangeHz`, `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md:28`.

### R3 PO-Approved Scope & Technical Reconciliation Notes
- **R3 PO Boundary (`DEC-PROF-04` Approved Option A):** Harmonium essential core is **Indian Sargam, thaat, bellows technique, and bhajan accompaniment**. Western `maj7/add9` voicings and Treble Staff reading are **supporting/optional enrichment** (including Indian Christian worship contexts), NOT mandatory core. All `HMD-01..11` competency IDs are preserved.
- **Technical Dispositions:** Pitch bands match (`110–1800 Hz`); see `TECHNICAL_CONTRADICTION_DISPOSITION.md` (`TR-05` / `GAP-PROF-06` legacy `drillLibrary` keys `'chords'`/`'strumming'` mapped to bellows/chordal accompaniment).

## 4. Initial Learner-Facing Instrument Choice and Supported Scope
- **Status:** **Approved** (equal priority & independent curriculum) / **Source-observed** (runtime drill/unit scope)
- **Scope & Selection:** Equal first-class instrument selectable via `src/instruments/registry.js` (`id: 'harmonium'`, `status: 'active'`). Supported scope: 8 guided units (Novice–Maestro), 60 drills across 7 categories (`chords: 8, transitions: 10, strumming: 14, warmup: 5, scales: 8, earkeys: 6, songs: 9` — legacy JSON key `'strumming'` holds bellows/reed rhythmic comping drills).
- **Source Citations:** `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-08,DEC-M3.5J-17`, `src/instruments/registry.js:CANONICAL_ORDER,selectInstrument`, `packs/syllabus_harmonium.json:schemaVersion,updatedAt,guidedUnits,drillLibrary`.

## 5. Core Technique Vocabulary and Technique Boundaries
- **Status:** **Source-observed**
- **Core Technique Vocabulary:** Steady left-hand bellows airflow, right-hand Sargam (`Sa–Re–Ga–Ma–Pa–Dha–Ni`) fingering with movable-Sa Shruti selection, open 3-note worship chords & close-position inversions, smooth voice-leading without reed blur, sharp/flat black-key navigation (`G, D, Bb, Bm`), Keherwa 8-beat & 6/8 Dadra bhajan comping, rhythmic bellows accents, broken chords, vocal shadowing, Sa–Pa drone + harmony, live 3-key transposition, right-hand melodic fills, solo bhajan chord-melody, extended color voicings (`maj7/add9`).
- **Technique & Audio Verification Boundaries:** Audio non-claims (`src/core/assessment-contracts.js:294-297`): microphone audio CANNOT verify right-hand fingering patterns, left-hand bellows pumping technique, or air-valve posture. Classical Hindustani raga improvisation (`alaap`/`taan` gamak/meend beyond 12-TET) and two-hand piano-style accompaniment are outside current runtime scope.
- **Source Citations:** `packs/syllabus_harmonium.json:guidedUnits,drillLibrary`, `src/instruments/harmonium.js`, `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.harmonium.nonClaims`, `docs/M3_SIX_INSTRUMENT_ASSESSMENT_BLUEPRINT.md`.

## 6. Pitch, Chord, Scale and Melodic Model
- **Status:** **Source-observed**
- **Model:** Dual Indian Sargam (12 swaras with movable `Sa` pitch class: `Sa, re, Re, ga, Ga, Ma, MA, Pa, dha, Dha, ni, Ni`) and Western pitch/chord model (19 unique chords across Units 1–8 in `packs/syllabus_harmonium.json`, from white-key `C, Am, F, G` to sharp/flat keys `D, A, Bb, Bm` and extended `Cmaj7, Am7, Fmaj7, G6`). Scales/sequences (`VERIFIED_SEQUENCE_TARGETS.harmonium`): C Major / Bilawal (`C4–C5`), Worship Pentatonic / Bhupali (`C4–C5`), melodic fill, chord-melody, and 6/8 arpeggio (`G4–G5`).
- **Source Citations:** `src/instruments/harmonium.js`, `packs/syllabus_harmonium.json:drillLibrary`, `src/core/assessment-contracts.js:VERIFIED_SEQUENCE_TARGETS.harmonium`.

## 7. Rhythm/Timing Model and Instrument-Specific Rhythmic Distinctions
- **Status:** **Source-observed**
- **Model:** Meters evidenced in `packs/syllabus_harmonium.json`: `4/4`, `3/4`, `6/8` across `60–104 BPM`. Stage sync (`harmonium.js:66-91`) distinguishes **Bellows Sustain Pad** (`bpm < 78`: `1 · REED`, `4& · SHIFT`) vs **Rhythmic Bhajan / Worship Comping** (`bpm >= 78`: `1·P / 2·C / 3·P / 4·C`). Syllabus explicitly integrates Indian worship taals (Keherwa 8-beat & 6/8 Dadra) alongside 3/4 hymns and 4/4 worship comping. Timing windows: `185 ms` (U1) to `85 ms` (U8).
- **Source Citations:** `packs/syllabus_harmonium.json:guidedUnits[].timingWindowMs,drillLibrary`, `src/instruments/harmonium.js:getStageSyncProfile`, `src/core/assessment-contracts.js:ORIGINAL_MILESTONE_ASSESSMENT_TASKS.harmonium`.

## 8. Notation/Representation Model
- **Status:** **Source-observed**
- **Model:** `notationModel: 'keyboard_sargam_western'` (`src/instruments/harmonium.js:34`). Dual visual keyboard with movable-Sa Indian Sargam (`Sa–Re–Ga–Ma–Pa–Dha–Ni`) and Western (`C–D–E`) toggle (`supportsSargam: true`), chord symbols, and Treble Staff sight-reading in Units 7–8 (`packs/syllabus_harmonium.json` U7–U8).
- **Source Citations:** `src/instruments/harmonium.js:notationModel,capabilities`, `packs/syllabus_harmonium.json:guidedUnits[6..7]`.

## 9. Role in Ensemble/Accompaniment and Solo Contexts
- **Status:** **Source-observed** (curriculum/stage sync) / **Approved** (role pathways remain separate from core 8 levels per `DEC-M3.5J-09`)
- **Role:** Devotional/bhajan and congregational worship accompaniment (steady bellows sustain pad, Sa–Pa drone + harmony, vocal shadowing, rhythmic bhajan comping, live 3-key transposition in Units 1–6), progressing to solo bhajan chord-melody and concert arrangements (Units 7–8).
- **Source Citations:** `src/instruments/harmonium.js:getStageSyncProfile`, `packs/syllabus_harmonium.json:guidedUnits`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-09`.

## 10. Curriculum Progression Identity Across the Eight Existing Levels
- **Status:** **Approved** (eight existing learner-facing level labels; independent curriculum) / **Source-observed** (evidenced unit titles, goals, passPct, timingWindowMs)
- **Schema & Metadata:** `packs/syllabus_harmonium.json` (`schemaVersion: 7.0.0`, `updatedAt: 2026-12-01`, `standardRef: "QCoach Graded Worship & Bhajan Harmonium (Grades 1–8)"`, `rankThresholds: {"intermediateStars": 30, "expertStars": 70}`, total drills: `60`).

| Unit | Level Label | Evidenced Unit Title | Evidenced Unit Goal | Runtime Test-Out & Window |
|---|---|---|---|---|
| Unit 1 | Grade 1 · Novice | Steady Bellows, Sargam (Sa–Re–Ga–Ma–Pa–Dha–Ni) & Open Worship Chords (C, Am, F, G) | Develop even left-hand bellows pressure, right-hand C Major Sargam fingering, and clean 3-note worship chords. | `mile-1` (65%, ±185 ms) |
| Unit 2 | Grade 2 · Apprentice | Close-Position Chord Inversions, Smooth Voice-Leading & 3/4 Hymn Flow | Connect C, G, F, and Am smoothly with minimal finger movement while sustaining steady bellows in 3/4 hymns. | `mile-2` (70%, ±165 ms) |
| Unit 3 | Grade 3 · Rhythm Player | Keys of G & D (First Black Keys), Minor Bhajan Triads & 8th-Note Reed Flow | Navigate F# and C# keys cleanly, play expressive Dm/Em minor triads, and phrase pentatonic worship melodies. | `mile-3` (74%, ±150 ms) |
| Unit 4 | Grade 4 · Groove Specialist | Keherwa 8-Beat, 6/8 Dadra Bhajan Comping & Dominant 7th Turnarounds | Lock into Indian worship taals (Keherwa & 6/8 Dadra), dominant 7th pulls (G7, E7), and split-bar chord shifts. | `mile-4` (78%, ±135 ms) |
| Unit 5 | Grade 5 · Band Player | Flat & Sharp Scales (Bb, Bm), Rhythmic Bellows Accents & Broken Chords | Command Bb and Bm black-key shapes, crisp rhythmic reed articulation, and flowing broken-chord accompaniment. | `mile-5` (82%, ±120 ms) |
| Unit 6 | Grade 6 · Worship Leader | Vocal Shadowing, Drone + Harmony, Ear Cadences & Live 3-Key Transposition | Lead congregational singing by shadowing vocal melodies, sustaining Sa–Pa drones, and transposing live across 3 keys. | `mile-6` (86%, ±110 ms) |
| Unit 7 | Grade 7 · Worship Arranger | Right-Hand Melodic Fills, Solo Bhajan Chord-Melody & Treble Staff Sight-Reading | Weave expressive passing fills around worship chords, play solo chord-melody, and sight-read treble staff notation. | `mile-7` (90%, ±95 ms) |
| Unit 8 | Grade 8 · Maestro | Extended Color Voicings (maj7/add9), Live Modulations & Full Notation Mastery | Deliver concert-grade worship & bhajan harmonium arrangements with lush voicings, live key lifts, and full notation. | `mile-8` (93%, ±85 ms) |

- **Note:** Unit `passPct` and `timingWindowMs` are recorded strictly as existing runtime configuration (`packs/syllabus_harmonium.json`), NOT as newly approved M3.5 mastery thresholds (`DEC-M3.5J-02`, `DEC-M3.5J-04`, `DEC-M3.5J-25`).

## 11. Assessment Modality and Current vs Future Capability
- **Status:** **Source-observed** (current runtime) / **Approved** (deterministic authority, inconclusive != failure, Coach advisory only) / **Proposed** (future validation scope)
- **Current Runtime Capability:** Primary signal modes (`assessment-contracts.js:285`): `monophonic_pitch`, `chord_chroma`, `rhythm_onset`, `reed_sustain`. 5 weighted runtime dimensions: `note_melody_accuracy` (0.26), `chord_harmony_accuracy` (0.22), `rhythm_sustain` (0.20), `notation_sargam_western` (0.16, non-audio/transferable), `musical_understanding` (0.16, non-audio/transferable). Placement: 4 legacy stages (`harmonium.js:HARMONIUM_PLACEMENT_STAGES`) and 5 adaptive M3.2 probes (`assessment-placement.js:pl-hrm-1..5`, Grades 1–5). Original rights-free milestone etudes: `orig-hrm-mile-1..8` (`assessment-contracts.js:1143-1150`).
- **Desired Future / Unimplemented Assessment:** Bellows-pressure/air-valve verification, right-hand fingering verification, Indian thaat/raga ornament grading, and rights-cleared song capstones (`FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT.active: false`).
- **Source Citations:** `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.harmonium,ORIGINAL_MILESTONE_ASSESSMENT_TASKS.harmonium,FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT`, `src/core/assessment-placement.js:INSTRUMENT_PLACEMENT_PROBES.harmonium`, `docs/M3_SIX_INSTRUMENT_ASSESSMENT_BLUEPRINT.md`, `docs/m3.5/M3_5J_ARCHITECT_DISPOSITION.md`.

## 12. Repertoire/Tradition Scope
- **Status:** **Source-observed** (evidenced packs & exam pools) / **Proposed** (future expansions) / **Approved** (preserve tradition authenticity; song rights governed by M6.7–M6.9)
- **Evidenced Scope:** References all 6 shared song packs (`harmonium.js:39-46`, 216 songs total), with particular tradition fit for `hindi_gospel.json` (15 songs) and `marathi_gospel.json` (25 songs). Instrument-specific `examPools` override `mile-1`..`mile-4` + `mile-hindi-bonus` (`harmonium.js:50-56`); `mile-5`..`mile-8` fall back to `registry.js:DEFAULT_EXAM_POOLS`.
- **Proposed Expansions (Unapproved):** Proposed expansion (Unapproved): additional Indian devotional/bhajan/classical-thaat repertoire and explicit 25 Marathi hymns (previously deferred per project history) remain proposed/out-of-scope pending M6.7–M6.9.
- **Source Citations:** `src/instruments/harmonium.js:packRefs,examPools`, `src/instruments/registry.js:DEFAULT_EXAM_POOLS`, `packs/manifest.json`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-10,DEC-M3.5J-11,DEC-M3.5J-23`.

## 13. Required Instrument-Specific Capstone/Performance Context
- **Status:** **Approved Policy (`DEC-PROF-07` Option A) / Unresolved Runtime Activation**
- **R3 Binding Policy (`DEC-PROF-07`):** Original rights-free etudes (`orig-*-mile-1..8`) may serve as interim/permanent deterministic technical-musical capstones **only after** constituent `Ready` competencies are validated and PO-approved (currently `0` Ready). Song-based capstones remain fail-closed/inactive (`FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT.active: false`) until M6.8/M6.9 rights/verification work. No capstone gate is activated by R3.
- **Current State:** UNRESOLVED as formal PO-approved competency-gated capstone. Runtime provides 8 original rights-free etudes (`orig-hrm-mile-1..8`) and unit `testOutId` (`mile-1..8`, passPct `65%–93%`); song-based capstones remain fail-closed pending M6.8/M6.9 and PO approval of Ready competency prerequisites.
- **Source Citations:** `src/core/assessment-contracts.js:ORIGINAL_MILESTONE_ASSESSMENT_TASKS.harmonium,FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-05,DEC-M3.5J-06,DEC-M3.5J-25`, `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md`.

## 14. Dependencies, Gaps, Risks, and Decisions Requiring Product Owner Approval
- **Status:** **PO Profile Decisions Approved (`DEC-PROF-01`..`08`) / Competency Classifications Pending (`PO_decision_* = PENDING`)**
- **Product Owner Decisions:** `DEC-PROF-01`–`DEC-PROF-08` are `APPROVED — PRODUCT OWNER` in `PROFILE_DECISION_REGISTER.csv` (`DEC-PROF-08` Option B keeps all six profiles in `DRAFT — R3 FOR ARCHITECT REVIEW` pending Architect QA and subsequent PO acceptance).
- **Source & Technical Contradictions:** See `TECHNICAL_CONTRADICTION_DISPOSITION.md` and `PROFILE_GAP_REGISTER.csv` (`GAP-M35G-001`..`017` canonical gaps + `GAP-PROF-01`..`06` profile gaps).

## 15. Crosswalk to Canonical M3.5 Competency IDs (41 Common + 11 Harmonium-Specific)
- **Status:** **Source-observed** (M3.5E v2, M3.5G, M3.5I-R1) / **Unresolved** (`PO_decision_* = PENDING`)
- **Summary:** Joined to all **41 common musicianship IDs** (`MUS-01..05`, `RTH-01..06`, `AUR-01..05`, `NOT-01..04`, `TECH-01..04`, `EXP-01..05`, `CRE-01..04`, `ENS-01..04`, `PRF-01..04`) plus **11 Harmonium-specific IDs** (`HMD-01..HMD-11`): `10` `essential_candidate`, `1` supporting/optional candidates, `2` modality exceptions (HMD-07, HMD-11), `4` `essential_candidate` + `B_future` exceptions (HMD-01, HMD-02, HMD-04, HMD-11), and **0** `Ready` competencies.
- **Runtime Distinction:** The 5 runtime dimensions in `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.harmonium` are runtime signal groupings only and do **not** replace the M3.5 taxonomy IDs below. See `PROFILE_COMPETENCY_CROSSWALK.csv` and `48_CELL_LEVEL_PROFILE_MATRIX.csv` for full row-level provenance.

| Competency ID | Name | Architect Recommended Role | M3.5G Disposition | Candidate Modality (M3.5I-R1) | Provisional Level Span |
|---|---|---|---|---|---|
| `HMD-01` | Setup/orientation | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L1 / Prac L1 / Demo L2` |
| `HMD-02` | Bellows control | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L1 / Prac L2 / Demo L3` |
| `HMD-03` | Note/swara execution | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L1 / Prac L2 / Demo L3` |
| `HMD-04` | Fingering | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L1 / Prac L2 / Demo L3` |
| `HMD-05` | Scale execution | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L2 / Prac L3 / Demo L4` |
| `HMD-06` | Melody | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L2 / Prac L3 / Demo L4` |
| `HMD-07` | Ornamentation | `supporting_or_optional_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L4 / Prac L5 / Demo L7` |
| `HMD-08` | Accompaniment | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L3 / Prac L4 / Demo L5` |
| `HMD-09` | Drone/tonal support | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L1 / Prac L3 / Demo L5` |
| `HMD-10` | Chord execution | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L2 / Prac L3 / Demo L4` |
| `HMD-11` | Musical tradition interpretation | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L4 / Prac L5 / Demo L8` |
