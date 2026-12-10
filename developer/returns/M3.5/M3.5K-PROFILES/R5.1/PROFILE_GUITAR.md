# Instrument Profile — Guitar (`PROF-GUITAR`)

> **Document status:** ACCEPTED WITH CONDITIONS — PRODUCT OWNER (R5; Profile-Definition Scope Only; tracked engineering conditions: `TR-02` T0 DSP `maxHz` unification and `TR-05` schema `7.0.5`/62-drill alignment; does NOT approve competency `Ready` status, progression gates, assessment validity, or runtime implementation).
> **Date:** 9 December 2026
> **Baseline commit:** `e7ddd48f9e4486e353786dc99b78e80cc98ac9f3` (branch `working/m3-5k-instrument-profiles-2026-12-09`)
> **Primary source files:** `src/instruments/guitar.js`, `packs/syllabus_guitar.json`, `src/instruments/registry.js`, `src/core/assessment-contracts.js`, `src/core/assessment-placement.js`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv`, `docs/m3.5/M3_5J_ARCHITECT_DISPOSITION.md`, `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md`

---

## 1. Stable Profile ID and Display Name
- **Status:** **Approved (`DEC-PROF-01`, `DEC-PROF-02`)** (canonical ID & learner-facing core name) / **Source-observed** (runtime ID & module labels)
- **Canonical Profile ID (`DEC-PROF-01` Approved):** `PROF-GUITAR` (no canonical profile ID namespace exists in repository history; observed runtime ID is `guitar` and observed short codes are gtr (`src/core/assessment-contracts.js`: `orig-gtr-mile-1..8`; `src/core/assessment-placement.js`: `pl-gtr-1..5`)).
- **Display Name (Runtime Observed):** Acoustic Guitar (`src/instruments/guitar.js:label`, `src/core/assessment-contracts.js:displayName`, `packs/syllabus_guitar.json:standardRef`).
- **Display Name (`DEC-PROF-02` Approved Core Name):** **Guitar** *(Subtitle: Unified six-string standard tuning (`E2-A2-D3-G3-B3-E4`); shared acoustic and clean-electric fundamentals)* — prior R2 harmonised note: Guitar (Unified Guitar profile; current runtime modules/syllabus labelled Acoustic Guitar).
- **Source Citations:** `src/instruments/registry.js:CANONICAL_ORDER`, `src/instruments/guitar.js:id,label,shortLabel`, `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.guitar.displayName`, `packs/syllabus_guitar.json:standardRef`.

## 2. Instrument Family and Playing Mechanism
- **Status:** **Source-observed**
- **Family & Playing Model:** Fretted plucked string (`family: 'fretted'`, `playingModel: 'strum_pick_6string'`).
- **Playing Mechanism:** Six-string fretted instrument played with strumming (pick or fingers), percussive palm-muting/chucks, and P-I-M-A / Travis fingerstyle arpeggiation, with left-hand open chords, bass-string muting, E-shape/A-shape/minor barre chords, and optional capo transposition (`src/instruments/guitar.js`, `packs/syllabus_guitar.json`).
- **Source Citations:** `src/instruments/guitar.js:family,playingModel`, `src/core/contracts.js:VALID_INSTRUMENT_FAMILIES`, `packs/syllabus_guitar.json:guidedUnits`.

## 3. Configuration Assumptions (Strings/Holes/Keys, Tuning/Key, Range)
- **Status:** **Source-observed** (runtime config) / **Approved** (where PO constraint recorded) / **Unresolved** (source discrepancies & broader variants)
- **Current Runtime Implementation:** 6 strings, standard tuning `['E2', 'A2', 'D3', 'G3', 'B3', 'E4']` (`openStringHz: [82.41, 110.00, 146.83, 196.00, 246.94, 329.63]`). Tuner supported (`supportsTuner: true`), capo supported (`supportsCapo: true`, `supportsCapoAndVoicings: true`), tab highway supported (`supportsTabHighway: true`). Pitch band: `minHz: 70, maxHz: 1200` in `src/instruments/guitar.js` vs `minHz: 70, maxHz: 1100` in `src/core/assessment-contracts.js` (`INSTRUMENT_COMPETENCY_BLUEPRINTS.guitar.pitchRangeHz`).
- **Broader Instrument Variants (Not Implemented):** PO constraint (`M3.5K-PROFILES/README.md` §4) mandates a **unified guitar profile** (do not split acoustic/electric profiles without PO approval). Alternate tunings (Drop D, DADGAD), classical nylon-only pedagogy, electric amp/effects/bending/lead techniques, and 12-string variants are NOT implemented in current runtime.
- **Source Citations:** `src/instruments/guitar.js:tuning,openStringHz,tunerTargets,minHz,maxHz,capabilities`, `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.guitar.pitchRangeHz`, `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md:28`.

### R4 Profile-Definition vs Runtime Readiness & Technical Reconciliation Notes
- **Profile-Definition vs Runtime Readiness (`TR-02`, `TR-05`):** Guitar's unified six-string standard-tuning profile (`E2-A2-D3-G3-B3-E4`, shared acoustic and clean-electric fundamentals; electric-specific techniques future per `DEC-PROF-03`) is complete at the profile-definition level. Runtime `maxHz` bounds (`src/instruments/guitar.js` `70–1200 Hz` vs `src/core/assessment-contracts.js` `70–1100 Hz`) remain **OPEN** without selecting a winner pending T0 calibration (`T0_AUDIO_CALIBRATION_AND_DSP_DEPENDENCY_PLAN.md`). Schema version/drill-count asymmetry (`schemaVersion: 7.0.5`, `62` drills vs `7.0.0`, `60` drills) is documented without editing JSON.
- **R3 PO Boundary (`DEC-PROF-03` Approved Option A):** One unified six-string standard-tuning Guitar profile (`E2-A2-D3-G3-B3-E4`) covering shared acoustic and clean-electric fundamentals; electric-specific techniques remain future specialisations.
- **Technical Dispositions:** See `TECHNICAL_CONTRADICTION_DISPOSITION.md` (`TR-02` / `GAP-PROF-03` `maxHz` mismatch `1200 Hz` vs `1100 Hz` retained as unresolved pending T0 calibration; `TR-05` / `GAP-PROF-06` `schemaVersion: 7.0.5` / `62` drills vs `7.0.0` / `60` drills).

## 4. Initial Learner-Facing Instrument Choice and Supported Scope
- **Status:** **Approved** (equal priority & independent curriculum) / **Source-observed** (runtime drill/unit scope)
- **Scope & Selection:** Equal first-class instrument selectable via `src/instruments/registry.js` (`id: 'guitar'`, `status: 'active'`). Supported scope: 8 guided units (Novice–Maestro), 62 drills across 7 categories (`chords: 10, transitions: 10, strumming: 14, warmup: 5, scales: 8, earkeys: 6, songs: 9` — note `schemaVersion: 7.0.5` and 2 extra chord drills vs the 60-drill count in the other 5 syllabi).
- **Source Citations:** `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-08,DEC-M3.5J-17`, `src/instruments/registry.js:CANONICAL_ORDER,selectInstrument`, `packs/syllabus_guitar.json:schemaVersion,updatedAt,guidedUnits,drillLibrary`.

## 5. Core Technique Vocabulary and Technique Boundaries
- **Status:** **Source-observed**
- **Core Technique Vocabulary:** Open 6-string chords with selective bass-string muting (`Em, G, C, D, Am, Dm, A, E, G7, A7, E7, D7, Dsus4, Cadd9`), quarter-note & 8th-note down-up strumming, 3/4 waltz, Island/ballad syncopation, 6-string E-shape F major barre (Unit 4), 5-string A-shape & minor barres (`Bb, Bm`, Unit 5), percussive palm-mute & 16th-note chucks, P-I-M-A fingerstyle & alternating-thumb Travis picking (Unit 6), melodic fills & solo chord-melody (Unit 7), concert fingerstyle & extended voicings (Unit 8).
- **Technique & Audio Verification Boundaries:** Audio non-claims (`src/core/assessment-contracts.js:222-225`): chord recognition does NOT prove specific left-hand fingering or thumb position; microphone audio CANNOT verify pick grip, strumming wrist angle, or posture. Electric-specific techniques (string bending, distortion muting, tapping) are outside evidenced curriculum.
- **Source Citations:** `packs/syllabus_guitar.json:guidedUnits,drillLibrary`, `src/instruments/guitar.js`, `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.guitar.nonClaims`, `docs/M3_SIX_INSTRUMENT_ASSESSMENT_BLUEPRINT.md`.

## 6. Pitch, Chord, Scale and Melodic Model
- **Status:** **Source-observed**
- **Model:** 25 chords in `GUITAR_CHORD_LIBRARY` (`C, Cmaj7, C7, Cadd9, G, G6, G7, Am, Am7, F, Fmaj7, Dm, Dm7, Em, Em7, D, D7, Dsus4, A, A7, E, E7, Bm, Bb, F#m`) with fret arrays using `-1` for muted low strings. Scales: Open-position C Major (`C3–C4`, `GUITAR_SCALE_WIRE_STEPS` & `VERIFIED_SEQUENCE_TARGETS.guitar['drill-sc-cmaj']`), Worship Pentatonic (`C3–C4`), melodic fill, chord-melody, and 6/8 arpeggio (`G3–G4`). Pitch-class chord assessment accounts for capo offset and alternate voicings (`assessment-contracts.js:214-216`).
- **Source Citations:** `src/instruments/guitar.js`, `packs/syllabus_guitar.json:drillLibrary`, `src/core/assessment-contracts.js:VERIFIED_SEQUENCE_TARGETS.guitar`.

## 7. Rhythm/Timing Model and Instrument-Specific Rhythmic Distinctions
- **Status:** **Source-observed**
- **Model:** Meters evidenced in `packs/syllabus_guitar.json`: `4/4`, `3/4`, `6/8` across `60–104 BPM`. Vocabulary: quarter-note pulse, 8th-note down-up strumming, 3/4 Acoustic Waltz, Island syncopation, ballad feel, 6/8 rolling feel, Indian worship taals (Keherwa & Dadra percussive feel), driving 16th-note chucks, and alternating-thumb Travis bass-treble coordination. Unit timing windows tighten from `185 ms` (Unit 1) to `85 ms` (Unit 8).
- **Source Citations:** `packs/syllabus_guitar.json:guidedUnits[].timingWindowMs,drillLibrary`, `src/instruments/guitar.js:getStageSyncProfile`, `src/core/assessment-contracts.js:ORIGINAL_MILESTONE_ASSESSMENT_TASKS.guitar`.

## 8. Notation/Representation Model
- **Status:** **Source-observed**
- **Model:** `notationModel: 'chord_diagram_capo_and_tab'` (`src/instruments/guitar.js:85`). Uses 6-string chord diagrams (with muted-string `-1` indicators), capo fret indicator, 6-string tab highway (`supportsTabHighway: true`), and Treble Staff sight-reading in Units 7–8 (`packs/syllabus_guitar.json` U7–U8; sounding 1 octave below written treble staff in standard guitar convention, tracked as `C3–C4` in runtime).
- **Source Citations:** `src/instruments/guitar.js:notationModel,capabilities`, `packs/syllabus_guitar.json:guidedUnits[6..7]`.

## 9. Role in Ensemble/Accompaniment and Solo Contexts
- **Status:** **Source-observed** (curriculum/stage sync) / **Approved** (role pathways remain separate from core 8 levels per `DEC-M3.5J-09`)
- **Role:** Primary chordal/rhythmic accompaniment instrument for worship/band/congregational singing (Units 1–6: strumming, palm-mute groove, capo/live 3-key transposition) progressing to fingerstyle accompaniment, melodic fills, and solo concert chord-melody (Units 7–8).
- **Source Citations:** `src/instruments/guitar.js:getStageSyncProfile`, `packs/syllabus_guitar.json:guidedUnits`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-09`.

## 10. Curriculum Progression Identity Across the Eight Existing Levels
- **Status:** **Approved** (eight existing learner-facing level labels; independent curriculum) / **Source-observed** (evidenced unit titles, goals, passPct, timingWindowMs)
- **Schema & Metadata:** `packs/syllabus_guitar.json` (`schemaVersion: 7.0.5`, `updatedAt: 2026-12-01`, `standardRef: "QCoach Graded Acoustic Guitar (Grades 1–8)"`, `rankThresholds: {"intermediateStars": 30, "expertStars": 70}`, total drills: `62`).

| Unit | Level Label | Evidenced Unit Title | Evidenced Unit Goal | Runtime Test-Out & Window |
|---|---|---|---|---|
| Unit 1 | Grade 1 · Novice | First Open Chords (Em, G, C, D), Quarter-Note Pulse & Open C Scale | Play clean 6-string open chords (Em, G, C, D), steady down-strums, and a 1-octave open C Major scale. | `mile-1` (65%, ±185 ms) |
| Unit 2 | Grade 2 · Apprentice | Open D, Am & 8th-Note Strumming, 3/4 Waltz & C ↔ G Switches | Master open D and Am, fluid 8th-note down-up strumming, 3/4 Waltz, and clean chord transitions. | `mile-2` (70%, ±165 ms) |
| Unit 3 | Grade 3 · Rhythm Player | Keys of G & D (Dm, A, G7), Island Syncopation & Pentatonic Melody | Control syncopated Island/Ballad strumming, Keys of G & D open chords, split bars, and pentatonic lead lines. | `mile-3` (74%, ±150 ms) |
| Unit 4 | Grade 4 · Groove Specialist | First Barre Foundations (F Major), 6/8 Feel & Percussive Palm-Mute | Introduce full 6-string F barre mechanics, compound 6/8 rolling grooves, and Keherwa/Dadra percussive feel. | `mile-4` (78%, ±135 ms) |
| Unit 5 | Grade 5 · Band Player | A-Shape & Minor Barres (Bb, Bm), Driving Chucks & Key of D | Achieve buzz-free A-shape and minor barre fluency (Bb, Bm), tight 16th-note chucks, and Key of D control. | `mile-5` (82%, ±120 ms) |
| Unit 6 | Grade 6 · Worship Leader | Fingerstyle P-I-M-A Arpeggios, Travis Picking & Live Transposition | Coordinate alternating thumb bass (E-A-D) with treble melody strings (G-B-e) and transpose live across 3 keys. | `mile-6` (86%, ±110 ms) |
| Unit 7 | Grade 7 · Worship Arranger | Melodic Fills, Solo Chord-Melody & Treble Staff Sight-Reading | Weave single-note fills into acoustic accompaniment, play solo chord-melody, and sight-read treble staff notation. | `mile-7` (90%, ±95 ms) |
| Unit 8 | Grade 8 · Maestro | Concert Fingerstyle, Extended Voicings, Modulation & Full Notation | Deliver stage-ready acoustic arrangements with extended voicings, live key modulations, and full notation fluency. | `mile-8` (93%, ±85 ms) |

- **Note:** Unit `passPct` and `timingWindowMs` are recorded strictly as existing runtime configuration (`packs/syllabus_guitar.json`), NOT as newly approved M3.5 mastery thresholds (`DEC-M3.5J-02`, `DEC-M3.5J-04`, `DEC-M3.5J-25`).

## 11. Assessment Modality and Current vs Future Capability
- **Status:** **Source-observed** (current runtime) / **Approved** (deterministic authority, inconclusive != failure, Coach advisory only) / **Proposed** (future validation scope)
- **Current Runtime Capability:** Primary signal modes (`assessment-contracts.js:213`): `chord_chroma`, `monophonic_pitch`, `rhythm_onset` with capo/voicing pitch-class shift. 5 weighted runtime dimensions: `chord_voicing_accuracy` (0.26), `strum_pick_rhythm` (0.24), `melody_single_note` (0.18), `fluency` (0.16), `musical_understanding` (0.16, non-audio/transferable). Placement: 4 legacy stages (`guitar.js:GUITAR_PLACEMENT_STAGES`) and 5 adaptive M3.2 probes (`assessment-placement.js:pl-gtr-1..5`, Grades 1–5). Original rights-free milestone etudes: `orig-gtr-mile-1..8` (`assessment-contracts.js:1103-1110`).
- **Desired Future / Unimplemented Assessment:** Fingering/thumb-position verification, pick-grip/wrist-angle checks, palm-mute timbre grading, electric-guitar technique scope (if ever approved), and rights-cleared song capstones (`FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT.active: false`).
- **Source Citations:** `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.guitar,ORIGINAL_MILESTONE_ASSESSMENT_TASKS.guitar,FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT`, `src/core/assessment-placement.js:INSTRUMENT_PLACEMENT_PROBES.guitar`, `docs/M3_SIX_INSTRUMENT_ASSESSMENT_BLUEPRINT.md`, `docs/m3.5/M3_5J_ARCHITECT_DISPOSITION.md`.

## 12. Repertoire/Tradition Scope
- **Status:** **Source-observed** (evidenced packs & exam pools) / **Proposed** (future expansions) / **Approved** (preserve tradition authenticity; song rights governed by M6.7–M6.9)
- **Evidenced Scope:** References all 6 shared song packs (`guitar.js:99-106`, 216 songs total). Instrument-specific `examPools` override `mile-1`..`mile-5` (`guitar.js:111-117`); `mile-6`..`mile-8` and `mile-hindi-bonus` fall back to `registry.js:DEFAULT_EXAM_POOLS`.
- **Proposed Expansions (Unapproved):** Proposed expansion (Unapproved): explicit electric/contemporary rock/fingerstyle repertoire tracks remain proposed and subject to PO approval under the unified Guitar profile.
- **Source Citations:** `src/instruments/guitar.js:packRefs,examPools`, `src/instruments/registry.js:DEFAULT_EXAM_POOLS`, `packs/manifest.json`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-10,DEC-M3.5J-11,DEC-M3.5J-23`.

## 13. Required Instrument-Specific Capstone/Performance Context
- **Status:** **Approved Policy (`DEC-PROF-07` Option A) / Unresolved Runtime Activation**
- **R3 Binding Policy (`DEC-PROF-07`):** Original rights-free etudes (`orig-*-mile-1..8`) may serve as interim/permanent deterministic technical-musical capstones **only after** constituent `Ready` competencies are validated and PO-approved (currently `0` Ready). Song-based capstones remain fail-closed/inactive (`FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT.active: false`) until M6.8/M6.9 rights/verification work. No capstone gate is activated by R3.
- **Current State:** UNRESOLVED as formal PO-approved competency-gated capstone. Runtime provides 8 original rights-free etudes (`orig-gtr-mile-1..8`) and unit `testOutId` (`mile-1..8`, passPct `65%–93%`); song-based capstones remain fail-closed pending M6.8/M6.9 and PO approval of Ready competency prerequisites.
- **Source Citations:** `src/core/assessment-contracts.js:ORIGINAL_MILESTONE_ASSESSMENT_TASKS.guitar,FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-05,DEC-M3.5J-06,DEC-M3.5J-25`, `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md`.

## 14. Dependencies, Gaps, Risks, and Decisions Requiring Product Owner Approval
- **Status:** **PO Profile Decisions Approved (`DEC-PROF-01`..`08`) / Competency Classifications Pending (`PO_decision_* = PENDING`)**
- **Product Owner Decisions:** `DEC-PROF-01`–`DEC-PROF-08` are `APPROVED — PRODUCT OWNER` in `PROFILE_DECISION_REGISTER.csv` (`DEC-PROF-08` Option B keeps all six profiles in `DRAFT — R3 FOR ARCHITECT REVIEW` pending Architect QA and subsequent PO acceptance).
- **Source & Technical Contradictions:** See `TECHNICAL_CONTRADICTION_DISPOSITION.md` and `PROFILE_GAP_REGISTER.csv` (`GAP-M35G-001`..`017` canonical gaps + `GAP-PROF-01`..`06` profile gaps).

## 15. Crosswalk to Canonical M3.5 Competency IDs (41 Common + 11 Guitar-Specific)
- **Status:** **Source-observed** (M3.5E v2, M3.5G, M3.5I-R1) / **Unresolved** (`PO_decision_* = PENDING`)
- **Summary:** Joined to all **41 common musicianship IDs** (`MUS-01..05`, `RTH-01..06`, `AUR-01..05`, `NOT-01..04`, `TECH-01..04`, `EXP-01..05`, `CRE-01..04`, `ENS-01..04`, `PRF-01..04`) plus **11 Guitar-specific IDs** (`GTR-01..GTR-11`): `11` `essential_candidate`, `0` supporting/optional candidates, `2` modality exceptions (GTR-10, GTR-11), `5` `essential_candidate` + `B_future` exceptions (GTR-01, GTR-02, GTR-09, GTR-10, GTR-11), and **0** `Ready` competencies.
- **Runtime Distinction:** The 5 runtime dimensions in `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.guitar` are runtime signal groupings only and do **not** replace the M3.5 taxonomy IDs below. See `PROFILE_COMPETENCY_CROSSWALK.csv` and `48_CELL_LEVEL_PROFILE_MATRIX.csv` for full row-level provenance.

| Competency ID | Name | Architect Recommended Role | M3.5G Disposition | Candidate Modality (M3.5I-R1) | Provisional Level Span |
|---|---|---|---|---|---|
| `GTR-01` | Setup/tuning | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L1 / Prac L1 / Demo L2` |
| `GTR-02` | Fretting | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L1 / Prac L3 / Demo L5` |
| `GTR-03` | Chord vocabulary | `essential_candidate` (PENDING) | `pending_validation` | `non_audio` | `Intro L1 / Prac L1 / Demo L2` |
| `GTR-04` | Chord transitions | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L2 / Prac L3 / Demo L4` |
| `GTR-05` | Strumming/rhythm accompaniment | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L2 / Prac L3 / Demo L4` |
| `GTR-06` | Picking | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L1 / Prac L3 / Demo L5` |
| `GTR-07` | Scale/fretboard navigation | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L2 / Prac L3 / Demo L4` |
| `GTR-08` | Lead articulation | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L3 / Prac L4 / Demo L5` |
| `GTR-09` | Muting/tone | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L3 / Prac L4 / Demo L5` |
| `GTR-10` | Fingerstyle/polyphonic | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L4 / Prac L5 / Demo L7` |
| `GTR-11` | Arrangement execution | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L4 / Prac L5 / Demo L7` |
