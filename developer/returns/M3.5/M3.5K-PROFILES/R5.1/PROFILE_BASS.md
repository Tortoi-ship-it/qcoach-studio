# Instrument Profile — Bass (`PROF-BASS`)

> **Document status:** ACCEPTED WITH CONDITIONS — PRODUCT OWNER (R5; Profile-Definition Scope Only; `DEC-PROF-09` Option A applied as policy; tracked conditions: future syllabus metadata encoding for Unit 7 double-stops, `TR-02` T0 `minHz` unification, and `TR-05` legacy `drillLibrary` key normalisation; does NOT approve competency `Ready` status, progression gates, or runtime implementation).
> **Date:** 9 December 2026
> **Baseline commit:** `e7ddd48f9e4486e353786dc99b78e80cc98ac9f3` (branch `working/m3-5k-instrument-profiles-2026-12-09`)
> **Primary source files:** `src/instruments/bass.js`, `packs/syllabus_bass.json`, `src/instruments/registry.js`, `src/core/assessment-contracts.js`, `src/core/assessment-placement.js`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv`, `docs/m3.5/M3_5J_ARCHITECT_DISPOSITION.md`, `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md`

---

## 1. Stable Profile ID and Display Name
- **Status:** **Approved (`DEC-PROF-01`, `DEC-PROF-02`)** (canonical ID & learner-facing core name) / **Source-observed** (runtime ID & module labels)
- **Canonical Profile ID (`DEC-PROF-01` Approved):** `PROF-BASS` (no canonical profile ID namespace exists in repository history; observed runtime ID is `bass` and observed short codes are bss (`src/core/assessment-contracts.js`: `orig-bss-mile-1..8`; `src/core/assessment-placement.js`: `pl-bss-1..5`)).
- **Display Name (Runtime Observed):** 4-String Bass (`src/instruments/bass.js:label`, `src/core/assessment-contracts.js:displayName`, `packs/syllabus_bass.json:standardRef`).
- **Display Name (`DEC-PROF-02` Approved Core Name):** **Bass** *(Subtitle: Standard four-string bass (`E1-A1-D2-G2`); monophonic deterministic assessment)* — prior R2 harmonised note: Bass (Standard 4-String Bass per PO constraint).
- **Source Citations:** `src/instruments/registry.js:CANONICAL_ORDER`, `src/instruments/bass.js:id,label,shortLabel`, `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.bass.displayName`, `packs/syllabus_bass.json:standardRef`.

## 2. Instrument Family and Playing Mechanism
- **Status:** **Source-observed**
- **Family & Playing Model:** Fretted plucked low-register string (`family: 'fretted'`, `playingModel: 'pocket_root_fifth_bass'`).
- **Playing Mechanism:** Standard four-string bass guitar (primarily monophonic low-frequency playing) using alternating right-hand finger plucking (index/middle) or pick, left-hand fretting and string muting/ghost-notes, locking low-end root-fifth-octave pocket and walking basslines with kick drum/percussion (`src/instruments/bass.js`, `packs/syllabus_bass.json`).
- **Source Citations:** `src/instruments/bass.js:family,playingModel`, `src/core/contracts.js:VALID_INSTRUMENT_FAMILIES`, `packs/syllabus_bass.json:guidedUnits`.

## 3. Configuration Assumptions (Strings/Holes/Keys, Tuning/Key, Range)
- **Status:** **Source-observed** (runtime config) / **Approved** (where PO constraint recorded) / **Unresolved** (source discrepancies & broader variants)
- **Current Runtime Implementation:** PO-approved constraint (`M3.5K-PROFILES/README.md` §4, `M3_5K_READ_ONLY_HANDOFF.md:28`): **standard four-string bass**. Tuning `['E1', 'A1', 'D2', 'G2']` (`BASS_OPEN_STRING_HZ: [41.20, 55.00, 73.42, 98.00]`). Tuner supported (`supportsTuner: true`), Bass Clef supported (`supportsBassClef: true`), capo/sargam/tab-highway/strum-pick disabled. Pitch band: `minHz: 38, maxHz: 420` in `src/instruments/bass.js` vs `minHz: 36, maxHz: 420` in `src/core/assessment-contracts.js` (`requiresDedicatedLowFreqWindow: true`, `minWindowSamplesAt44k: 4096`).
- **Broader Instrument Variants (Not Implemented):** 5-string (`B0–G2`), 6-string, fretless, upright/double bass, acoustic bass guitar, and drop/detuned tunings are NOT in current runtime or approved initial profile scope.
- **Source Citations:** `src/instruments/bass.js:tuning,openStringHz,tunerTargets,minHz,maxHz,capabilities`, `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.bass.pitchRangeHz`, `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md:28`.

### R5 Policy Application (`DEC-PROF-09`) & Tracked Conditions
- **R5 Approved Policy (`DEC-PROF-09` Option A / `TR-04` / `GAP-PROF-05`):** The Product Owner has approved **Option A**: Bass Unit 7 double-stops are retained as **taught/formative learning content, explicitly non-gated for deterministic progression** until a validated polyphonic assessment method exists (see `BASS_UNIT7_POLICY_DISPOSITION.md`). The current Bass detector (`src/core/assessment-contracts.js`) is strictly monophonic (`low_freq_monophonic_pitch`) and **cannot verify simultaneous double-stops**. Unit 7 musical intent and all `BAS-01..11` competency IDs are preserved; encoding this policy into `packs/syllabus_bass.json` metadata requires a separate authorised implementation milestone.
- **Technical Dispositions:** See `TECHNICAL_CONTRADICTION_DISPOSITION.md` (`TR-02` / `GAP-PROF-03` `minHz` mismatch `38 Hz` vs `36 Hz` pending T0 calibration; `TR-04` / `GAP-PROF-05` Unit 7 double-stops; `TR-05` / `GAP-PROF-06` legacy `drillLibrary` keys).

## 4. Initial Learner-Facing Instrument Choice and Supported Scope
- **Status:** **Approved** (equal priority & independent curriculum) / **Source-observed** (runtime drill/unit scope)
- **Scope & Selection:** Equal first-class instrument selectable via `src/instruments/registry.js` (`id: 'bass'`, `status: 'active'`). Supported scope: 8 guided units (Novice–Maestro), 60 drills across 7 categories (`chords: 8, transitions: 10, strumming: 14, warmup: 5, scales: 8, earkeys: 6, songs: 9` — note legacy JSON category keys `'chords'` and `'strumming'` hold monophonic root/pocket/groove drills, NOT polyphonic chord strumming).
- **Source Citations:** `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-08,DEC-M3.5J-17`, `src/instruments/registry.js:CANONICAL_ORDER,selectInstrument`, `packs/syllabus_bass.json:schemaVersion,updatedAt,guidedUnits,drillLibrary`.

## 5. Core Technique Vocabulary and Technique Boundaries
- **Status:** **Source-observed**
- **Core Technique Vocabulary:** Open E-A-D-G roots, alternating index-middle plucking, string muting, quarter-note root pocket, root–fifth grooves, 8th-note drive, neck shifts, pentatonic box patterns, syncopated Beat-1 pushes, left-hand muted ghost notes, flat/sharp box shapes (`Bb, Bm`), octave lifts, driving 16ths, triad arpeggios, walking passing tones, upper-register melodic fills and double-stops (Unit 7).
- **Technique & Audio Verification Boundaries:** Audio non-claims (`src/core/assessment-contracts.js:259-262`): microphone audio CANNOT verify alternating plucking fingers (index/middle), fretting hand posture, or string-muting hand placement; generic polyphonic chord detector is explicitly NOT used for bass (`assessment-contracts.js:10, 261`). Slap/pop, tapping, and extended-range 5-string low-B (`30.87 Hz`) techniques are outside current runtime.
- **Source Citations:** `packs/syllabus_bass.json:guidedUnits,drillLibrary`, `src/instruments/bass.js`, `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.bass.nonClaims`, `docs/M3_SIX_INSTRUMENT_ASSESSMENT_BLUEPRINT.md`.

## 6. Pitch, Chord, Scale and Melodic Model
- **Status:** **Source-observed**
- **Model:** Monophonic harmonic-outline model (`BASS_CHORD_POSITIONS` in `bass.js:19-32`): maps all 12 chromatic pitch classes (`C` through `B`) to exact `(string, fret)` positions for `root`, `fifth`, and `octave` (`E1–G2+`). Scales/sequences (`VERIFIED_SEQUENCE_TARGETS.bass`): C Major (`C2–C3`), Worship Pentatonic (`C2–C3`), melodic fill, chord-melody (`C2–C3`), and 6/8 arpeggio (`G1–G2`). Original milestone etudes (`orig-bss-mile-1..8`) use `playMode: 'scale'` with explicit monophonic `expectedSequence` arrays (`E1`–`A2`).
- **Source Citations:** `src/instruments/bass.js`, `packs/syllabus_bass.json:drillLibrary`, `src/core/assessment-contracts.js:VERIFIED_SEQUENCE_TARGETS.bass`.

## 7. Rhythm/Timing Model and Instrument-Specific Rhythmic Distinctions
- **Status:** **Source-observed**
- **Model:** Meters evidenced in `packs/syllabus_bass.json`: `4/4`, `3/4`, `6/8` across `60–104 BPM`. Stage sync (`bass.js:105-129`) defines two modes: **Pocket** (`R · 5 · 8 · ↗ Walk-Up`, `1 · ROOT`) and **Walk** (`R · 3 · 5 · 6 · ↗`, `1 · WALK`). Syllabus emphasizes kick-drum and Indian percussion (Keherwa 8-beat, 6/8 Dadra) lock, muted ghost notes, Beat-1 syncopated pushes, driving 16ths, and controlled note duration/rest separation. Timing windows: `185 ms` (U1) to `85 ms` (U8).
- **Source Citations:** `packs/syllabus_bass.json:guidedUnits[].timingWindowMs,drillLibrary`, `src/instruments/bass.js:getStageSyncProfile`, `src/core/assessment-contracts.js:ORIGINAL_MILESTONE_ASSESSMENT_TASKS.bass`.

## 8. Notation/Representation Model
- **Status:** **Source-observed**
- **Model:** `notationModel: 'bass_clef_and_root_tab'` (`src/instruments/bass.js:73`). Uses root/fifth string:fret tab (`E:0`, `A:3 / D:5`), chord-symbol root mapping, and Bass Clef sight-reading in Units 7–8 (`supportsBassClef: true`, `packs/syllabus_bass.json` U7–U8).
- **Source Citations:** `src/instruments/bass.js:notationModel,capabilities`, `packs/syllabus_bass.json:guidedUnits[6..7]`.

## 9. Role in Ensemble/Accompaniment and Solo Contexts
- **Status:** **Source-observed** (curriculum/stage sync) / **Approved** (role pathways remain separate from core 8 levels per `DEC-M3.5J-09`)
- **Role:** Low-end harmonic and rhythmic anchor of the worship band (Units 1–6: root pocket, root-fifth grooves, kick/percussion lock, walking passing tones, live 3-key transposition) expanding to lyrical upper-register fills and double-stops (Units 7–8).
- **Source Citations:** `src/instruments/bass.js:getStageSyncProfile`, `packs/syllabus_bass.json:guidedUnits`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-09`.

## 10. Curriculum Progression Identity Across the Eight Existing Levels
- **Status:** **Approved** (eight existing learner-facing level labels; independent curriculum) / **Source-observed** (evidenced unit titles, goals, passPct, timingWindowMs)
- **Schema & Metadata:** `packs/syllabus_bass.json` (`schemaVersion: 7.0.0`, `updatedAt: 2026-12-01`, `standardRef: "QCoach Graded 4-String Bass (Grades 1–8)"`, `rankThresholds: {"intermediateStars": 30, "expertStars": 70}`, total drills: `60`).

| Unit | Level Label | Evidenced Unit Title | Evidenced Unit Goal | Runtime Test-Out & Window |
|---|---|---|---|---|
| Unit 1 | Grade 1 · Novice | Open E-A-D-G, Quarter-Note Root Pocket (C, Am, F, G) & C Major Scale | Lock steady quarter-note roots with alternating index-middle plucking, clean string muting, and C Major scale. | `mile-1` (65%, ±185 ms) |
| Unit 2 | Grade 2 · Apprentice | Root–Fifth Grooves, 8th-Note Drive, 3/4 Waltz & Smooth Neck Shifts | Add the 5th on Beat 3, maintain even 8th-note drive across C, F, and G, and lock into 3/4 worship waltz. | `mile-2` (70%, ±165 ms) |
| Unit 3 | Grade 3 · Rhythm Player | Keys of G & D (Dm, Em, D, A), Pentatonic Box & Ballad Syncopation | Anchor the band in Keys of G and D with syncopated pushes into Beat 1 and clean pentatonic box patterns. | `mile-3` (74%, ±150 ms) |
| Unit 4 | Grade 4 · Groove Specialist | Compound 6/8 Pocket, Keherwa, Dadra & Muted Ghost Notes | Lock tightly with the kick drum and Indian percussion (Keherwa & 6/8 Dadra) using left-hand ghost-note mutes. | `mile-4` (78%, ±135 ms) |
| Unit 5 | Grade 5 · Band Player | Flat/Sharp Box Shapes (Bb, Bm), Driving 16ths & Octave Lifts | Navigate Bb and Bm across the neck with crisp percussive ghost-notes and high-energy 16th-note band drive. | `mile-5` (82%, ±120 ms) |
| Unit 6 | Grade 6 · Worship Leader | Triad Arpeggios, Walking Passing Tones & Live Transposition | Outline chord tones with walking passing notes into Beat 1 and transpose worship basslines live across 3 keys. | `mile-6` (86%, ±110 ms) |
| Unit 7 | Grade 7 · Worship Arranger | Melodic Bass Fills, Upper-Register Phrasing & Bass Clef Sight-Reading | Weave lyrical upper-register bass fills and double-stops into worship songs while sight-reading Bass Clef. | `mile-7` (90%, ±95 ms) |
| Unit 8 | Grade 8 · Maestro | Syncopated Maestro Grooves, Extended Harmony, Modulation & Notation | Command the full worship band with syncopated grooves, live modulations, 6/8 arpeggios, and full notation. | `mile-8` (93%, ±85 ms) |

- **Note:** Unit `passPct` and `timingWindowMs` are recorded strictly as existing runtime configuration (`packs/syllabus_bass.json`), NOT as newly approved M3.5 mastery thresholds (`DEC-M3.5J-02`, `DEC-M3.5J-04`, `DEC-M3.5J-25`).

## 11. Assessment Modality and Current vs Future Capability
- **Status:** **Source-observed** (current runtime) / **Approved** (deterministic authority, inconclusive != failure, Coach advisory only) / **Proposed** (future validation scope)
- **Current Runtime Capability:** Primary signal modes (`assessment-contracts.js:249-251`): `low_freq_monophonic_pitch` (dedicated YIN low-fundamental window, `minWindowSamplesAt44k: 4096`, NO generic chord detector), `rhythm_onset`, `note_duration`. 5 weighted runtime dimensions: `low_freq_pitch_accuracy` (0.28), `root_fifth_octave_pattern` (0.20), `pluck_onset_timing` (0.22), `note_duration_control` (0.14), `musical_understanding` (0.16, non-audio/transferable). Placement: 4 legacy stages (`bass.js:BASS_PLACEMENT_STAGES`) and 5 adaptive M3.2 monophonic probes (`assessment-placement.js:pl-bss-1..5`, Grades 1–5). Original rights-free milestone etudes: `orig-bss-mile-1..8` (monophonic `playMode: 'scale'`).
- **Desired Future / Unimplemented Assessment:** Phone/laptop microphone low-frequency (`E1 = 41.2 Hz`) hardware roll-off calibration (T0 device calibration), ghost-note/muting verification, Unit 7 double-stop polyphony grading (currently monophonic-only), and rights-cleared song capstones (`FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT.active: false`).
- **Source Citations:** `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.bass,ORIGINAL_MILESTONE_ASSESSMENT_TASKS.bass,FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT`, `src/core/assessment-placement.js:INSTRUMENT_PLACEMENT_PROBES.bass`, `docs/M3_SIX_INSTRUMENT_ASSESSMENT_BLUEPRINT.md`, `docs/m3.5/M3_5J_ARCHITECT_DISPOSITION.md`.

## 12. Repertoire/Tradition Scope
- **Status:** **Source-observed** (evidenced packs & exam pools) / **Proposed** (future expansions) / **Approved** (preserve tradition authenticity; song rights governed by M6.7–M6.9)
- **Evidenced Scope:** References all 6 shared song packs (`bass.js:80-87`, 216 songs total). Instrument-specific `examPools` override `mile-1`..`mile-3` (`bass.js:91-95`); `mile-4`..`mile-8` and `mile-hindi-bonus` fall back to `registry.js:DEFAULT_EXAM_POOLS`.
- **Proposed Expansions (Unapproved):** Proposed expansion (Unapproved): dedicated bassline-notated song arrangements (rather than shared chord-sheet packs) and broader funk/jazz/rock bass repertoire remain proposed.
- **Source Citations:** `src/instruments/bass.js:packRefs,examPools`, `src/instruments/registry.js:DEFAULT_EXAM_POOLS`, `packs/manifest.json`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-10,DEC-M3.5J-11,DEC-M3.5J-23`.

## 13. Required Instrument-Specific Capstone/Performance Context
- **Status:** **Approved Policy (`DEC-PROF-07` Option A) / Unresolved Runtime Activation**
- **R3 Binding Policy (`DEC-PROF-07`):** Original rights-free etudes (`orig-*-mile-1..8`) may serve as interim/permanent deterministic technical-musical capstones **only after** constituent `Ready` competencies are validated and PO-approved (currently `0` Ready). Song-based capstones remain fail-closed/inactive (`FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT.active: false`) until M6.8/M6.9 rights/verification work. No capstone gate is activated by R3.
- **Current State:** UNRESOLVED as formal PO-approved competency-gated capstone. Runtime provides 8 monophonic original rights-free etudes (`orig-bss-mile-1..8`) and unit `testOutId` (`mile-1..8`, passPct `65%–93%`); song-based capstones remain fail-closed pending M6.8/M6.9 and PO approval of Ready competency prerequisites.
- **Source Citations:** `src/core/assessment-contracts.js:ORIGINAL_MILESTONE_ASSESSMENT_TASKS.bass,FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-05,DEC-M3.5J-06,DEC-M3.5J-25`, `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md`.

## 14. Dependencies, Gaps, Risks, and Decisions Requiring Product Owner Approval
- **Status:** **PO Profile Decisions Approved (`DEC-PROF-01`..`08`) / Competency Classifications Pending (`PO_decision_* = PENDING`)**
- **Product Owner Decisions:** `DEC-PROF-01`–`DEC-PROF-08` are `APPROVED — PRODUCT OWNER` in `PROFILE_DECISION_REGISTER.csv` (`DEC-PROF-08` Option B keeps all six profiles in `DRAFT — R3 FOR ARCHITECT REVIEW` pending Architect QA and subsequent PO acceptance).
- **Source & Technical Contradictions:** See `TECHNICAL_CONTRADICTION_DISPOSITION.md` and `PROFILE_GAP_REGISTER.csv` (`GAP-M35G-001`..`017` canonical gaps + `GAP-PROF-01`..`06` profile gaps).

## 15. Crosswalk to Canonical M3.5 Competency IDs (41 Common + 11 Bass-Specific)
- **Status:** **Source-observed** (M3.5E v2, M3.5G, M3.5I-R1) / **Unresolved** (`PO_decision_* = PENDING`)
- **Summary:** Joined to all **41 common musicianship IDs** (`MUS-01..05`, `RTH-01..06`, `AUR-01..05`, `NOT-01..04`, `TECH-01..04`, `EXP-01..05`, `CRE-01..04`, `ENS-01..04`, `PRF-01..04`) plus **11 Bass-specific IDs** (`BAS-01..BAS-11`): `10` `essential_candidate`, `1` supporting/optional candidates, `1` modality exceptions (BAS-11), `4` `essential_candidate` + `B_future` exceptions (BAS-01, BAS-03, BAS-04, BAS-05), and **0** `Ready` competencies.
- **Runtime Distinction:** The 5 runtime dimensions in `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.bass` are runtime signal groupings only and do **not** replace the M3.5 taxonomy IDs below. See `PROFILE_COMPETENCY_CROSSWALK.csv` and `48_CELL_LEVEL_PROFILE_MATRIX.csv` for full row-level provenance.

| Competency ID | Name | Architect Recommended Role | M3.5G Disposition | Candidate Modality (M3.5I-R1) | Provisional Level Span |
|---|---|---|---|---|---|
| `BAS-01` | Setup/tuning | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L1 / Prac L1 / Demo L2` |
| `BAS-02` | Fretboard navigation | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L1 / Prac L3 / Demo L5` |
| `BAS-03` | Fretting control | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L1 / Prac L2 / Demo L3` |
| `BAS-04` | Plucking | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L1 / Prac L2 / Demo L3` |
| `BAS-05` | Muting | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L3 / Prac L4 / Demo L5` |
| `BAS-06` | Note-duration control | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L1 / Prac L3 / Demo L5` |
| `BAS-07` | Bass-line construction | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L1 / Prac L3 / Demo L5` |
| `BAS-08` | Groove | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L3 / Prac L4 / Demo L5` |
| `BAS-09` | Harmonic anchoring | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L2 / Prac L3 / Demo L4` |
| `BAS-10` | Fills/transitions | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L1 / Prac L3 / Demo L5` |
| `BAS-11` | Advanced articulation | `supporting_or_optional_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L3 / Prac L4 / Demo L5` |
