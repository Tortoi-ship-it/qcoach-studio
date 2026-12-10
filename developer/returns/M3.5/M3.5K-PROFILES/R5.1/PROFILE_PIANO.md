# Instrument Profile — Piano (`PROF-PIANO`)

> **Document status:** ACCEPTED — PRODUCT OWNER (Profile-Definition Scope Only; formally accepted post-R3 on 9 December 2026; carried forward unchanged through R5; does NOT approve competency `Ready` status, mandatory progression gates, runtime implementation, assessment validity, or capstone activation).
> **Date:** 9 December 2026
> **Baseline commit:** `e7ddd48f9e4486e353786dc99b78e80cc98ac9f3` (branch `working/m3-5k-instrument-profiles-2026-12-09`)
> **Primary source files:** `src/instruments/piano.js`, `packs/syllabus_piano.json`, `src/instruments/registry.js`, `src/core/assessment-contracts.js`, `src/core/assessment-placement.js`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv`, `docs/m3.5/M3_5J_ARCHITECT_DISPOSITION.md`, `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md`

---

## 1. Stable Profile ID and Display Name
- **Status:** **Approved (`DEC-PROF-01`, `DEC-PROF-02`)** (canonical ID & learner-facing core name) / **Source-observed** (runtime ID & module labels)
- **Canonical Profile ID (`DEC-PROF-01` Approved):** `PROF-PIANO` (no canonical profile ID namespace exists in repository history; observed runtime ID is `piano` and observed short codes are pno (`src/core/assessment-contracts.js`: `orig-pno-mile-1..8`; `src/core/assessment-placement.js`: `pl-pno-1..5`)).
- **Display Name (Runtime Observed):** Worship Piano (`src/instruments/piano.js:label`, `packs/syllabus_piano.json:standardRef`) / Piano / Keyboard (`src/core/assessment-contracts.js:displayName`).
- **Display Name (`DEC-PROF-02` Approved Core Name):** **Piano** *(Subtitle: Minimum supported learner keyboard span `C2–C6` (4 octaves / 49+ keys))* — prior R2 harmonised note: Piano (runtime modules use 'Worship Piano' and 'Piano / Keyboard').
- **Source Citations:** `src/instruments/registry.js:CANONICAL_ORDER`, `src/instruments/piano.js:id,label,shortLabel`, `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.piano.displayName`, `packs/syllabus_piano.json:standardRef`.

## 2. Instrument Family and Playing Mechanism
- **Status:** **Source-observed**
- **Family & Playing Model:** Keyboard / struck-string (acoustic) or digital keyboard (`family: 'keyboard'`, `playingModel: 'two_hand_keyboard_sustain'`).
- **Playing Mechanism:** Two-hand polyphonic keyboard (acoustic piano or digital keyboard) combining left-hand root/fifth/octave bass foundation with right-hand triad, inversion, broken-chord, melodic fill, and extended voicings, coordinated with sustain-pedal lift cues (`src/instruments/piano.js`, `packs/syllabus_piano.json`).
- **Source Citations:** `src/instruments/piano.js:family,playingModel`, `src/core/contracts.js:VALID_INSTRUMENT_FAMILIES`, `packs/syllabus_piano.json:guidedUnits`.

## 3. Configuration Assumptions (Strings/Holes/Keys, Tuning/Key, Range)
- **Status:** **Source-observed** (runtime config) / **Approved** (where PO constraint recorded) / **Unresolved** (source discrepancies & broader variants)
- **Current Runtime Implementation:** Virtual keyboard span `tuning: ['C2', 'C6']` (4 octaves, MIDI 36–84) in `src/instruments/piano.js:88`, with algorithmic chord voicing engine (`getPianoChordData`: RH centered around MIDI 60–76, LH root/fifth around MIDI 36–60, slash-bass support). Pitch band: `minHz: 60, maxHz: 2100` (identical in `piano.js` and `assessment-contracts.js`). Capabilities: `supportsTwoHandVoicing: true`, `supportsTuner: false`, `supportsCapo: false`, `supportsSargam: false`, `supportsTabHighway: false`, optional Web MIDI without paid dependency (`assessment-contracts.js:231-232`).
- **Broader Instrument Variants (Not Implemented):** Full 88-key acoustic piano (`A0–C8`), 61/76-key portable keyboards, weighted vs unweighted action, and half-pedalling / soft-pedal (`una corda`) techniques are NOT separately modelled in current runtime (which bounds keyboard display/voicing to `C2–C6` and pitch analysis to `60–2100 Hz`).
- **Source Citations:** `src/instruments/piano.js:tuning,openStringHz,tunerTargets,minHz,maxHz,capabilities`, `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.piano.pitchRangeHz`, `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md:28`.

### R3 PO-Approved Scope & Technical Reconciliation Notes
- **R3 PO Boundary (`DEC-PROF-06` Approved Option A):** Minimum supported learner keyboard span is `C2–C6` (four octaves / 49+ keys); larger keyboards (61/76/88 keys) may be needed for some repertoire.
- **Technical Dispositions:** Pitch bands match (`60–2100 Hz`); see `TECHNICAL_CONTRADICTION_DISPOSITION.md` (`TR-05` / `GAP-PROF-06` legacy `drillLibrary` keys `'chords'`/`'strumming'` mapped to keyboard comping).

## 4. Initial Learner-Facing Instrument Choice and Supported Scope
- **Status:** **Approved** (equal priority & independent curriculum) / **Source-observed** (runtime drill/unit scope)
- **Scope & Selection:** Equal first-class instrument selectable via `src/instruments/registry.js` (`id: 'piano'`, `status: 'active'`). Supported scope: 8 guided units (Novice–Maestro), 60 drills across 7 categories (`chords: 8, transitions: 10, strumming: 14, warmup: 5, scales: 8, earkeys: 6, songs: 9` — note legacy JSON category key `'strumming'` is reused for keyboard rhythmic comping drills).
- **Source Citations:** `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-08,DEC-M3.5J-17`, `src/instruments/registry.js:CANONICAL_ORDER,selectInstrument`, `packs/syllabus_piano.json:schemaVersion,updatedAt,guidedUnits,drillLibrary`.

## 5. Core Technique Vocabulary and Technique Boundaries
- **Status:** **Source-observed**
- **Core Technique Vocabulary:** 5-finger thumb-under C Major scale, root-position white-key triads (`C, Am, F, G`), 1st/2nd chord inversions & smooth voice-leading, sustain-pedal refresh/lift on chord changes, sharp/flat black-key navigation (`F#, C#, Bb, Bm`), broken-chord arpeggios, left-hand 1-5-8 octaves, two-hand independence, ballad sustain pad vs rhythmic comping (`getStageSyncProfile`), right-hand melodic fills over inner harmony, solo chord-melody, extended jazz-worship voicings (`maj7/add9`).
- **Technique & Audio Verification Boundaries:** Audio non-claims (`src/core/assessment-contracts.js:240-243`): microphone audio CANNOT verify fingering numbers, finger independence, sustain pedal technique, or wrist posture. Classical concerto repertoire, multi-pedal mechanics, and 88-key extreme-register (`<60 Hz` / `>2100 Hz`) tracking are outside current runtime scope.
- **Source Citations:** `packs/syllabus_piano.json:guidedUnits,drillLibrary`, `src/instruments/piano.js`, `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.piano.nonClaims`, `docs/M3_SIX_INSTRUMENT_ASSESSMENT_BLUEPRINT.md`.

## 6. Pitch, Chord, Scale and Melodic Model
- **Status:** **Source-observed**
- **Model:** Algorithmic chord generator (`getPianoChordData` in `piano.js:26-70`) supporting major, minor, dim, aug, sus2, sus4, maj7, m7, 7, 6, add9, and slash-bass chords (`/`), outputting LH (`lhMidi`) + RH (`rhMidi`) note sets. Scales/sequences (`VERIFIED_SEQUENCE_TARGETS.piano`): C Major (`C4–C5`), Worship Pentatonic (`C4–C5`), melodic fill, chord-melody, and 6/8 arpeggio (`G4–G5`). Syllabus drills cover 19 unique chords across white-key, sharp (`G, D`), and flat (`F, Bb`) keys.
- **Source Citations:** `src/instruments/piano.js`, `packs/syllabus_piano.json:drillLibrary`, `src/core/assessment-contracts.js:VERIFIED_SEQUENCE_TARGETS.piano`.

## 7. Rhythm/Timing Model and Instrument-Specific Rhythmic Distinctions
- **Status:** **Source-observed**
- **Model:** Meters evidenced in `packs/syllabus_piano.json`: `4/4`, `3/4`, `6/8` across `60–104 BPM`. Stage sync (`piano.js:121-146`) explicitly distinguishes **Ballad Pad** (`bpm < 78`: `1 · PAD` + `4& · PEDAL` lift cue) vs **Rhythmic Comping** (`bpm >= 78`: alternating `1·P / 2·C / 3·P / 4·C`). Syllabus covers quarter-note pulse, 3/4 waltz, 8th-note flow, syncopated worship comping, Keherwa 8-beat, 6/8 Dadra, staccato band comping, and driving 16ths. Timing windows: `185 ms` (U1) to `85 ms` (U8).
- **Source Citations:** `packs/syllabus_piano.json:guidedUnits[].timingWindowMs,drillLibrary`, `src/instruments/piano.js:getStageSyncProfile`, `src/core/assessment-contracts.js:ORIGINAL_MILESTONE_ASSESSMENT_TASKS.piano`.

## 8. Notation/Representation Model
- **Status:** **Source-observed**
- **Model:** `notationModel: 'keyboard_western_and_staff'` (`src/instruments/piano.js:87`). Uses interactive visual keyboard highlighting (LH + RH color-coded keys), Western chord symbols/slash-bass notation, and Grand Staff (Treble + Bass Clef) sight-reading in Units 7–8 (`packs/syllabus_piano.json` U7–U8).
- **Source Citations:** `src/instruments/piano.js:notationModel,capabilities`, `packs/syllabus_piano.json:guidedUnits[6..7]`.

## 9. Role in Ensemble/Accompaniment and Solo Contexts
- **Status:** **Source-observed** (curriculum/stage sync) / **Approved** (role pathways remain separate from core 8 levels per `DEC-M3.5J-09`)
- **Role:** Harmonic/rhythmic foundation in worship bands and hymn accompaniment (ballad pads, rhythmic comping, two-hand arpeggios, live 3-key transposition in Units 1–6) progressing to solo chord-melody and concert worship-piano arrangements (Units 7–8).
- **Source Citations:** `src/instruments/piano.js:getStageSyncProfile`, `packs/syllabus_piano.json:guidedUnits`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-09`.

## 10. Curriculum Progression Identity Across the Eight Existing Levels
- **Status:** **Approved** (eight existing learner-facing level labels; independent curriculum) / **Source-observed** (evidenced unit titles, goals, passPct, timingWindowMs)
- **Schema & Metadata:** `packs/syllabus_piano.json` (`schemaVersion: 7.0.0`, `updatedAt: 2026-12-01`, `standardRef: "QCoach Graded Worship Piano (Grades 1–8)"`, `rankThresholds: {"intermediateStars": 30, "expertStars": 70}`, total drills: `60`).

| Unit | Level Label | Evidenced Unit Title | Evidenced Unit Goal | Runtime Test-Out & Window |
|---|---|---|---|---|
| Unit 1 | Grade 1 · Novice | C Major Scale (1-Octave), White-Key Triads (C, Am, F, G) & Pulse | Master 5-finger thumb-under C Major scale, root-position white-key triads, and steady quarter-note pulse. | `mile-1` (65%, ±185 ms) |
| Unit 2 | Grade 2 · Apprentice | Chord Inversions, Sustain Pedal Control, 3/4 Waltz & Smooth Voice-Leading | Connect C, G, F, and Am smoothly with 1st/2nd inversions, clean pedal refreshes, and flowing 3/4 accompaniment. | `mile-2` (70%, ±165 ms) |
| Unit 3 | Grade 3 · Rhythm Player | First Sharp Keys (G & D Major), Minor Triads, Broken Chords & 8th-Note Flow | Navigate F# and C# black keys cleanly, master Dm/Em/D/A triads, broken-chord arpeggios, and pentatonic phrasing. | `mile-3` (74%, ±150 ms) |
| Unit 4 | Grade 4 · Groove Specialist | Syncopated Worship Comping, Dominant 7ths & Compound 6/8 Meter | Master dominant 7th turnarounds (G7, E7), ballad syncopation, Keherwa 8-beat, and rolling 6/8 Dadra flow. | `mile-4` (78%, ±135 ms) |
| Unit 5 | Grade 5 · Band Player | Flat & Sharp Keys (Bb, Bm), Left-Hand Octaves & Two-Hand Arpeggios | Command flat/sharp key signatures (Bb, Bm), full left-hand 1-5-8 arpeggios, and tight staccato band comping. | `mile-5` (82%, ±120 ms) |
| Unit 6 | Grade 6 · Worship Leader | Two-Hand Independence, Ear Cadences, Driving 16ths & Live Transposition | Combine alternating two-hand patterns, driving band comping, ear-training cadences, and live 3-key transposition. | `mile-6` (86%, ±110 ms) |
| Unit 7 | Grade 7 · Worship Arranger | Right-Hand Melodic Fills, Solo Chord-Melody & Grand Staff Sight-Reading | Voice vocal melodies on the top finger over inner harmony while sight-reading Grand Staff (Treble + Bass) notation. | `mile-7` (90%, ±95 ms) |
| Unit 8 | Grade 8 · Maestro | Extended Jazz-Worship Voicings (maj7/add9), Modulation & Full Notation | Perform concert-grade worship piano with lush 7th/9th voicings, live modulations, 6/8 sweeps, and full notation. | `mile-8` (93%, ±85 ms) |

- **Note:** Unit `passPct` and `timingWindowMs` are recorded strictly as existing runtime configuration (`packs/syllabus_piano.json`), NOT as newly approved M3.5 mastery thresholds (`DEC-M3.5J-02`, `DEC-M3.5J-04`, `DEC-M3.5J-25`).

## 11. Assessment Modality and Current vs Future Capability
- **Status:** **Source-observed** (current runtime) / **Approved** (deterministic authority, inconclusive != failure, Coach advisory only) / **Proposed** (future validation scope)
- **Current Runtime Capability:** Primary signal modes (`assessment-contracts.js:231`): `chord_chroma`, `monophonic_pitch`, `rhythm_onset`, `optional_web_midi` (no paid dependency). 5 weighted runtime dimensions: `note_melody_accuracy` (0.24), `chord_voicing_accuracy` (0.24), `onset_timing` (0.20), `fluency` (0.16), `musical_understanding` (0.16, non-audio/transferable). Placement: 4 legacy stages (`piano.js:PIANO_PLACEMENT_STAGES`) and 5 adaptive M3.2 probes (`assessment-placement.js:pl-pno-1..5`, Grades 1–5). Original rights-free milestone etudes: `orig-pno-mile-1..8` (`assessment-contracts.js:1113-1120`).
- **Desired Future / Unimplemented Assessment:** Fingering/hand-independence verification, sustain-pedal release accuracy, full Web MIDI polyphonic grading validation across devices, and rights-cleared song capstones (`FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT.active: false`).
- **Source Citations:** `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.piano,ORIGINAL_MILESTONE_ASSESSMENT_TASKS.piano,FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT`, `src/core/assessment-placement.js:INSTRUMENT_PLACEMENT_PROBES.piano`, `docs/M3_SIX_INSTRUMENT_ASSESSMENT_BLUEPRINT.md`, `docs/m3.5/M3_5J_ARCHITECT_DISPOSITION.md`.

## 12. Repertoire/Tradition Scope
- **Status:** **Source-observed** (evidenced packs & exam pools) / **Proposed** (future expansions) / **Approved** (preserve tradition authenticity; song rights governed by M6.7–M6.9)
- **Evidenced Scope:** References all 6 shared song packs (`piano.js:92-99`, 216 songs total). Instrument-specific `examPools` override `mile-1`..`mile-4` (`piano.js:106-111`); `mile-5`..`mile-8` and `mile-hindi-bonus` fall back to `registry.js:DEFAULT_EXAM_POOLS`.
- **Proposed Expansions (Unapproved):** Proposed expansion (Unapproved): classical piano etudes, jazz standards, or non-worship keyboard styles remain proposed and outside current pack inventory.
- **Source Citations:** `src/instruments/piano.js:packRefs,examPools`, `src/instruments/registry.js:DEFAULT_EXAM_POOLS`, `packs/manifest.json`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-10,DEC-M3.5J-11,DEC-M3.5J-23`.

## 13. Required Instrument-Specific Capstone/Performance Context
- **Status:** **Approved Policy (`DEC-PROF-07` Option A) / Unresolved Runtime Activation**
- **R3 Binding Policy (`DEC-PROF-07`):** Original rights-free etudes (`orig-*-mile-1..8`) may serve as interim/permanent deterministic technical-musical capstones **only after** constituent `Ready` competencies are validated and PO-approved (currently `0` Ready). Song-based capstones remain fail-closed/inactive (`FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT.active: false`) until M6.8/M6.9 rights/verification work. No capstone gate is activated by R3.
- **Current State:** UNRESOLVED as formal PO-approved competency-gated capstone. Runtime provides 8 original rights-free etudes (`orig-pno-mile-1..8`) and unit `testOutId` (`mile-1..8`, passPct `65%–93%`); song-based capstones remain fail-closed pending M6.8/M6.9 and PO approval of Ready competency prerequisites.
- **Source Citations:** `src/core/assessment-contracts.js:ORIGINAL_MILESTONE_ASSESSMENT_TASKS.piano,FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-05,DEC-M3.5J-06,DEC-M3.5J-25`, `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md`.

## 14. Dependencies, Gaps, Risks, and Decisions Requiring Product Owner Approval
- **Status:** **PO Profile Decisions Approved (`DEC-PROF-01`..`08`) / Competency Classifications Pending (`PO_decision_* = PENDING`)**
- **Product Owner Decisions:** `DEC-PROF-01`–`DEC-PROF-08` are `APPROVED — PRODUCT OWNER` in `PROFILE_DECISION_REGISTER.csv` (`DEC-PROF-08` Option B keeps all six profiles in `DRAFT — R3 FOR ARCHITECT REVIEW` pending Architect QA and subsequent PO acceptance).
- **Source & Technical Contradictions:** See `TECHNICAL_CONTRADICTION_DISPOSITION.md` and `PROFILE_GAP_REGISTER.csv` (`GAP-M35G-001`..`017` canonical gaps + `GAP-PROF-01`..`06` profile gaps).

## 15. Crosswalk to Canonical M3.5 Competency IDs (41 Common + 11 Piano-Specific)
- **Status:** **Source-observed** (M3.5E v2, M3.5G, M3.5I-R1) / **Unresolved** (`PO_decision_* = PENDING`)
- **Summary:** Joined to all **41 common musicianship IDs** (`MUS-01..05`, `RTH-01..06`, `AUR-01..05`, `NOT-01..04`, `TECH-01..04`, `EXP-01..05`, `CRE-01..04`, `ENS-01..04`, `PRF-01..04`) plus **11 Piano-specific IDs** (`PNO-01..PNO-11`): `10` `essential_candidate`, `1` supporting/optional candidates, `1` modality exceptions (PNO-11), `3` `essential_candidate` + `B_future` exceptions (PNO-02, PNO-03, PNO-11), and **0** `Ready` competencies.
- **Runtime Distinction:** The 5 runtime dimensions in `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.piano` are runtime signal groupings only and do **not** replace the M3.5 taxonomy IDs below. See `PROFILE_COMPETENCY_CROSSWALK.csv` and `48_CELL_LEVEL_PROFILE_MATRIX.csv` for full row-level provenance.

| Competency ID | Name | Architect Recommended Role | M3.5G Disposition | Candidate Modality (M3.5I-R1) | Provisional Level Span |
|---|---|---|---|---|---|
| `PNO-01` | Keyboard geography | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L1 / Prac L1 / Demo L2` |
| `PNO-02` | Fingering | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L1 / Prac L2 / Demo L3` |
| `PNO-03` | Hand coordination | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L2 / Prac L3 / Demo L4` |
| `PNO-04` | Scale execution | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L2 / Prac L3 / Demo L4` |
| `PNO-05` | Chord execution | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L2 / Prac L3 / Demo L4` |
| `PNO-06` | Inversions/voicing | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L1 / Prac L3 / Demo L5` |
| `PNO-07` | Accompaniment patterns | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L3 / Prac L4 / Demo L5` |
| `PNO-08` | Melody | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L2 / Prac L3 / Demo L4` |
| `PNO-09` | Polyphonic execution | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L4 / Prac L5 / Demo L7` |
| `PNO-10` | Pedal/sustain | `supporting_or_optional_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L1 / Prac L3 / Demo L5` |
| `PNO-11` | Arrangement execution | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L4 / Prac L5 / Demo L7` |
