# Instrument Profile — Ukulele (`PROF-UKULELE`)

> **Document status:** ACCEPTED WITH CONDITIONS — PRODUCT OWNER (R5; Profile-Definition Scope Only; tracked engineering conditions: `TR-02` T0 DSP frequency-bound unification and `TR-05` top-level `"instrument": "ukulele"` schema normalisation; does NOT approve competency `Ready` status, progression gates, assessment validity, or runtime implementation).
> **Date:** 9 December 2026
> **Baseline commit:** `e7ddd48f9e4486e353786dc99b78e80cc98ac9f3` (branch `working/m3-5k-instrument-profiles-2026-12-09`)
> **Primary source files:** `src/instruments/ukulele.js`, `packs/syllabus.json`, `src/instruments/registry.js`, `src/core/assessment-contracts.js`, `src/core/assessment-placement.js`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv`, `docs/m3.5/M3_5J_ARCHITECT_DISPOSITION.md`, `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md`

---

## 1. Stable Profile ID and Display Name
- **Status:** **Approved (`DEC-PROF-01`, `DEC-PROF-02`)** (canonical ID & learner-facing core name) / **Source-observed** (runtime ID & module labels)
- **Canonical Profile ID (`DEC-PROF-01` Approved):** `PROF-UKULELE` (no canonical profile ID namespace exists in repository history; observed runtime ID is `ukulele` and observed short codes are uke (`src/core/assessment-contracts.js`: `orig-uke-mile-1..8`; `src/core/assessment-placement.js`: `pl-uke-1..5`)).
- **Display Name (Runtime Observed):** Concert Ukulele (`src/instruments/ukulele.js:label`, `src/core/assessment-contracts.js:displayName`).
- **Display Name (`DEC-PROF-02` Approved Core Name):** **Ukulele** *(Subtitle: High-G default (`G4-C4-E4-A4`); Low-G (`G3`) optional mode within same profile)* — prior R2 harmonised note: Ukulele (Concert Ukulele default runtime configuration).
- **Source Citations:** `src/instruments/registry.js:CANONICAL_ORDER`, `src/instruments/ukulele.js:id,label,shortLabel`, `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.ukulele.displayName`, `packs/syllabus.json:standardRef`.

## 2. Instrument Family and Playing Mechanism
- **Status:** **Source-observed**
- **Family & Playing Model:** Fretted plucked string (`family: 'fretted'`, `playingModel: 'strum_pick_reentrant'`).
- **Playing Mechanism:** Four-string nylon fretted instrument played by right-hand strumming (quarter/8th/16th/island/waltz/compound 6/8 grooves, percussive chucks) and P-I-M-A / Travis fingerpicking, with left-hand open, partial-barre, and full-barre fretting (`src/instruments/ukulele.js`, `packs/syllabus.json`).
- **Source Citations:** `src/instruments/ukulele.js:family,playingModel`, `src/core/contracts.js:VALID_INSTRUMENT_FAMILIES`, `packs/syllabus.json:guidedUnits`.

## 3. Configuration Assumptions (Strings/Holes/Keys, Tuning/Key, Range)
- **Status:** **Source-observed** (runtime config) / **Approved** (where PO constraint recorded) / **Unresolved** (source discrepancies & broader variants)
- **Current Runtime Implementation:** 4 strings, standard re-entrant High-G tuning `['G4', 'C4', 'E4', 'A4']` (`openStringHz: [392.00, 261.63, 329.63, 440.00]`), optional Low-G (`G3`) mode (`capabilities.supportsHighLowG: true`). Tuner supported (`supportsTuner: true`); capo disabled (`supportsCapo: false`). Pitch band: `minHz: 185, maxHz: 1050` in `src/instruments/ukulele.js` vs `minHz: 145, maxHz: 720` in `src/core/assessment-contracts.js` (`INSTRUMENT_COMPETENCY_BLUEPRINTS.ukulele.pitchRangeHz`).
- **Broader Instrument Variants (Not Implemented):** Broader variants (Soprano, Tenor, Baritone D-G-B-E, Low-G as separate syllabus track, capo use) are NOT separately implemented in runtime; `ukulele.js` defaults to Concert Ukulele re-entrant High-G with optional Low-G tuner/pitch support.
- **Source Citations:** `src/instruments/ukulele.js:tuning,openStringHz,tunerTargets,minHz,maxHz,capabilities`, `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.ukulele.pitchRangeHz`, `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md:28`.

### R4 Profile-Definition vs Runtime Readiness & Technical Reconciliation Notes
- **Profile-Definition vs Runtime Readiness (`TR-02`, `TR-05`):** Ukulele's **profile definition** (High-G `G4-C4-E4-A4` default, Low-G `G3` optional mode per `DEC-PROF-06`, 8-level scope) is complete and unambiguous. However, **runtime frequency-bound readiness** (`src/instruments/ukulele.js` `185–1050 Hz` vs `src/core/assessment-contracts.js` `145–720 Hz`) remains **OPEN** pending T0 physical-device calibration (`T0_AUDIO_CALIBRATION_AND_DSP_DEPENDENCY_PLAN.md` / `GAP-M35G-001`). No canonical DSP bound is selected in R4. `packs/syllabus.json` missing top-level `"instrument": "ukulele"` (`TR-05`) is documented without editing JSON.
- **R3 PO Boundary (`DEC-PROF-06` Approved Option A):** High-G (`G4-C4-E4-A4`) is the default configuration; Low-G (`G3`) is an optional mode within the same unified `PROF-UKULELE` profile.
- **Technical Dispositions:** See `TECHNICAL_CONTRADICTION_DISPOSITION.md` (`TR-02` / `GAP-PROF-03` pitch-band mismatch `185–1050 Hz` vs `145–720 Hz` retained as unresolved pending T0 calibration; `TR-05` / `GAP-PROF-06` missing top-level `"instrument": "ukulele"` in `packs/syllabus.json`).

## 4. Initial Learner-Facing Instrument Choice and Supported Scope
- **Status:** **Approved** (equal priority & independent curriculum) / **Source-observed** (runtime drill/unit scope)
- **Scope & Selection:** Default active fallback instrument in `src/instruments/registry.js` (`resolveId()` falls back to `'ukulele'`). Equal first-class priority with all 6 instruments (PO Approved: `M3.5K-PROFILES/README.md` §4, `DEC-M3.5J-08`, `DEC-M3.5J-17`). Supported scope: 8 guided units (Novice–Maestro), 60 drills across 7 categories (`chords: 8, transitions: 10, strumming: 14, warmup: 5, scales: 8, earkeys: 6, songs: 9`).
- **Source Citations:** `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-08,DEC-M3.5J-17`, `src/instruments/registry.js:CANONICAL_ORDER,selectInstrument`, `packs/syllabus.json:schemaVersion,updatedAt,guidedUnits,drillLibrary`.

## 5. Core Technique Vocabulary and Technique Boundaries
- **Status:** **Source-observed**
- **Core Technique Vocabulary:** Open 1–3 finger chords, anchor-finger switches, down-strum & 8th-note down-up strumming, 3/4 waltz, Island groove, split-bar transitions, partial-barre (`Bb`) & full-barre (`Bm`), percussive palm chucks, 4-string arpeggios, Travis/P-I-M-A fingerpicking, melodic fills, solo chord-melody, extended color voicings (`Cmaj7`, `Am7`, `Fmaj7`, `G6`).
- **Technique & Audio Verification Boundaries:** Audio non-claims (`src/core/assessment-contracts.js:204-207`): microphone audio CANNOT verify left-hand finger placement, barre pressure, palm muting, chucking hand motion, or posture. Capo workflows (`supportsCapo: false`) and Baritone D-G-B-E tuning are outside current runtime scope.
- **Source Citations:** `packs/syllabus.json:guidedUnits,drillLibrary`, `src/instruments/ukulele.js`, `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.ukulele.nonClaims`, `docs/M3_SIX_INSTRUMENT_ASSESSMENT_BLUEPRINT.md`.

## 6. Pitch, Chord, Scale and Melodic Model
- **Status:** **Source-observed**
- **Model:** 21 standard open/barre chords (`CHORD_LIBRARY`: C, Cmaj7, C7, G, G6, G7, Am, Am7, F, Fmaj7, Dm, Dm7, Em, Em7, D, D7, A, A7, E7, Bm, Bb) + 14 high-position voicings (`HIGH_CHORD_LIBRARY`). Scales: 1-octave C Major (`C4–C5`, `SCALE_WIRE_STEPS` & `VERIFIED_SEQUENCE_TARGETS.ukulele['drill-sc-cmaj']`), Worship Pentatonic (`C4–C5`), plus melodic fill, chord-melody, and 6/8 arpeggio sequence targets (`G4–E5`). Syllabus drills cover 19 unique chords across Keys of C, G, D, and F/Bb.
- **Source Citations:** `src/instruments/ukulele.js`, `packs/syllabus.json:drillLibrary`, `src/core/assessment-contracts.js:VERIFIED_SEQUENCE_TARGETS.ukulele`.

## 7. Rhythm/Timing Model and Instrument-Specific Rhythmic Distinctions
- **Status:** **Source-observed**
- **Model:** Meters evidenced in `packs/syllabus.json`: `4/4`, `3/4`, `6/8` across `60–104 BPM`. Distinct rhythmic vocabulary: quarter-note down-strum pulse, 8th-note down-up, 3/4 Waltz (`wlz3`), Island groove (`isl4`), ballad syncopation (`bal4`), Indian worship taals (Keherwa 8-beat & 6/8 Dadra), driving 16th-note band grooves (`flk4`), percussive chucks, and split-bar (2 chords/bar) transitions. Unit timing windows tighten from `185 ms` (Unit 1) to `85 ms` (Unit 8).
- **Source Citations:** `packs/syllabus.json:guidedUnits[].timingWindowMs,drillLibrary`, `src/instruments/ukulele.js:getStageSyncProfile`, `src/core/assessment-contracts.js:ORIGINAL_MILESTONE_ASSESSMENT_TASKS.ukulele`.

## 8. Notation/Representation Model
- **Status:** **Source-observed**
- **Model:** `notationModel: 'chord_diagram_and_tab'` (`src/instruments/ukulele.js:98`). Uses 4-string chord fretboard diagrams (standard + high voicings), 4-string tab highway (`supportsTabHighway: true`), and Treble Staff sight-reading introduced in Units 7–8 (`packs/syllabus.json` U7–U8). Sargam (`supportsSargam: false`) and Bass Clef not used.
- **Source Citations:** `src/instruments/ukulele.js:notationModel,capabilities`, `packs/syllabus.json:guidedUnits[6..7]`.

## 9. Role in Ensemble/Accompaniment and Solo Contexts
- **Status:** **Source-observed** (curriculum/stage sync) / **Approved** (role pathways remain separate from core 8 levels per `DEC-M3.5J-09`)
- **Role:** Accompaniment/rhythm chordal foundation in congregational worship and band settings (Units 1–6: strumming, split-bar comping, live 3-key transposition); solo chord-melody and melodic fill arrangement (Units 7–8).
- **Source Citations:** `src/instruments/ukulele.js:getStageSyncProfile`, `packs/syllabus.json:guidedUnits`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-09`.

## 10. Curriculum Progression Identity Across the Eight Existing Levels
- **Status:** **Approved** (eight existing learner-facing level labels; independent curriculum) / **Source-observed** (evidenced unit titles, goals, passPct, timingWindowMs)
- **Schema & Metadata:** `packs/syllabus.json` (`schemaVersion: 7.0.0`, `updatedAt: 2026-12-01`, `standardRef: "QCoach Graded Ukulele (Grades 1–8)"`, `rankThresholds: {"intermediateStars": 30, "expertStars": 70}`, total drills: `60`).

| Unit | Level Label | Evidenced Unit Title | Evidenced Unit Goal | Runtime Test-Out & Window |
|---|---|---|---|---|
| Unit 1 | Grade 1 · Novice | Open Chords (C, Am, F, G), Down-Strum Pulse & C Major Scale | Establish clean 1–3 finger open chords, steady quarter-note down-strums, and a 1-octave C Major scale. | `mile-1` (65%, ±185 ms) |
| Unit 2 | Grade 2 · Apprentice | G Major Triangle, 8th-Note Strumming, 3/4 Waltz & Island Groove | Lock in the 3-finger G triangle, anchor switches (C ↔ G), 8th-note down-up motion, 3/4 Waltz, and Island groove. | `mile-2` (70%, ±165 ms) |
| Unit 3 | Grade 3 · Rhythm Player | Minor & 7th Chords (Dm, Em, D, A, G7), Key of G & Pentatonic Melody | Expand into Keys of G and D, ballad syncopation, split-bar changes, and pentatonic melodic phrasing. | `mile-3` (74%, ±150 ms) |
| Unit 4 | Grade 4 · Groove Specialist | Compound 6/8 Meter, Keherwa, Dadra & Split-Bar Fluency | Command 6/8 compound grooves, Indian worship taals (Keherwa & Dadra), and 2-chords-per-bar transitions. | `mile-4` (78%, ±135 ms) |
| Unit 5 | Grade 5 · Band Player | Partial & Full Barre Chords (Bb, Bm), Key of D & Percussive Chucks | Master buzz-free Bb and Bm barre shapes, percussive palm chucks, and driving 16th-note band energy. | `mile-5` (82%, ±120 ms) |
| Unit 6 | Grade 6 · Worship Leader | 4-String Arpeggios, Travis/PIMA Fingerpicking & Live Transposition | Play fluent 4-string arpeggios, Travis fingerpicking, ear-guided cadences, and live 3-key transposition. | `mile-6` (86%, ±110 ms) |
| Unit 7 | Grade 7 · Worship Arranger | Melodic Fills, Solo Chord-Melody & Treble Staff Sight-Reading | Combine harmony and vocal melody in solo chord-melody style while sight-reading treble staff notation. | `mile-7` (90%, ±95 ms) |
| Unit 8 | Grade 8 · Maestro | Syncopated Riffs, Extended Color Voicings, Modulation & Full Notation | Deliver concert-grade worship arrangements with extended voicings, live modulations, and full notation literacy. | `mile-8` (93%, ±85 ms) |

- **Note:** Unit `passPct` and `timingWindowMs` are recorded strictly as existing runtime configuration (`packs/syllabus.json`), NOT as newly approved M3.5 mastery thresholds (`DEC-M3.5J-02`, `DEC-M3.5J-04`, `DEC-M3.5J-25`).

## 11. Assessment Modality and Current vs Future Capability
- **Status:** **Source-observed** (current runtime) / **Approved** (deterministic authority, inconclusive != failure, Coach advisory only) / **Proposed** (future validation scope)
- **Current Runtime Capability:** Primary signal modes (`assessment-contracts.js:196`): `chord_chroma`, `monophonic_pitch`, `rhythm_onset`. 5 weighted runtime dimensions: `chord_accuracy` (0.28), `strum_rhythm` (0.24), `single_note_pitch` (0.16), `fluency` (0.16), `musical_understanding` (0.16, non-audio/transferable). Placement: 4 legacy chord stages (`ukulele.js:PLACEMENT_STAGES`) and 5 adaptive M3.2 placement probes (`assessment-placement.js:pl-uke-1..5`, Grades 1–5). Original rights-free milestone etudes: `orig-uke-mile-1..8` (`assessment-contracts.js:1093-1100`).
- **Desired Future / Unimplemented Assessment:** Physical-technique assessment (fingering, barre pressure, palm mute/chuck mechanics, posture), validated multi-device T0 calibration, and rights-cleared song-based capstones (`FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT.active: false`, gated on M6.8/M6.9) remain unimplemented/future.
- **Source Citations:** `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.ukulele,ORIGINAL_MILESTONE_ASSESSMENT_TASKS.ukulele,FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT`, `src/core/assessment-placement.js:INSTRUMENT_PLACEMENT_PROBES.ukulele`, `docs/M3_SIX_INSTRUMENT_ASSESSMENT_BLUEPRINT.md`, `docs/m3.5/M3_5J_ARCHITECT_DISPOSITION.md`.

## 12. Repertoire/Tradition Scope
- **Status:** **Source-observed** (evidenced packs & exam pools) / **Proposed** (future expansions) / **Approved** (preserve tradition authenticity; song rights governed by M6.7–M6.9)
- **Evidenced Scope:** References all 6 shared song packs (`ukulele.js:110-117`, 216 songs total: `catholic_and_hymns.json` 55, `christmas_and_worship.json` 99, `hindi_gospel.json` 15, `marathi_gospel.json` 25, `sword_of_the_spirit.json` 21, `community_catalog.json` 1). Exam pools (`ukulele.js:123-133`) list 9 pools (`mile-1..8` + `mile-hindi-bonus`) of Christian hymns, contemporary worship, Christmas carols, and Marathi/Hindi gospel songs.
- **Proposed Expansions (Unapproved):** Proposed expansion (Unapproved): broader secular folk/pop/Hawaiian ukulele repertoire and arrangement-specific song packs remain proposed/out-of-scope pending M6.7–M6.9.
- **Source Citations:** `src/instruments/ukulele.js:packRefs,examPools`, `src/instruments/registry.js:DEFAULT_EXAM_POOLS`, `packs/manifest.json`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-10,DEC-M3.5J-11,DEC-M3.5J-23`.

## 13. Required Instrument-Specific Capstone/Performance Context
- **Status:** **Approved Policy (`DEC-PROF-07` Option A) / Unresolved Runtime Activation**
- **R3 Binding Policy (`DEC-PROF-07`):** Original rights-free etudes (`orig-*-mile-1..8`) may serve as interim/permanent deterministic technical-musical capstones **only after** constituent `Ready` competencies are validated and PO-approved (currently `0` Ready). Song-based capstones remain fail-closed/inactive (`FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT.active: false`) until M6.8/M6.9 rights/verification work. No capstone gate is activated by R3.
- **Current State:** UNRESOLVED as formal PO-approved competency-gated capstone. Current runtime has 8 original rights-free milestone etudes (`orig-uke-mile-1..8`, `assessment-contracts.js:1093-1100`) and unit `testOutId` references (`mile-1..8`, passPct `65%–93%`), while song-based capstones are fail-closed (`FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT.active: false`) pending M6.8/M6.9 rights/arrangements and PO approval of Ready competency prerequisites (`DEC-M3.5J-05`, `DEC-M3.5J-25`).
- **Source Citations:** `src/core/assessment-contracts.js:ORIGINAL_MILESTONE_ASSESSMENT_TASKS.ukulele,FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-05,DEC-M3.5J-06,DEC-M3.5J-25`, `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md`.

## 14. Dependencies, Gaps, Risks, and Decisions Requiring Product Owner Approval
- **Status:** **PO Profile Decisions Approved (`DEC-PROF-01`..`08`) / Competency Classifications Pending (`PO_decision_* = PENDING`)**
- **Product Owner Decisions:** `DEC-PROF-01`–`DEC-PROF-08` are `APPROVED — PRODUCT OWNER` in `PROFILE_DECISION_REGISTER.csv` (`DEC-PROF-08` Option B keeps all six profiles in `DRAFT — R3 FOR ARCHITECT REVIEW` pending Architect QA and subsequent PO acceptance).
- **Source & Technical Contradictions:** See `TECHNICAL_CONTRADICTION_DISPOSITION.md` and `PROFILE_GAP_REGISTER.csv` (`GAP-M35G-001`..`017` canonical gaps + `GAP-PROF-01`..`06` profile gaps).

## 15. Crosswalk to Canonical M3.5 Competency IDs (41 Common + 9 Ukulele-Specific)
- **Status:** **Source-observed** (M3.5E v2, M3.5G, M3.5I-R1) / **Unresolved** (`PO_decision_* = PENDING`)
- **Summary:** Joined to all **41 common musicianship IDs** (`MUS-01..05`, `RTH-01..06`, `AUR-01..05`, `NOT-01..04`, `TECH-01..04`, `EXP-01..05`, `CRE-01..04`, `ENS-01..04`, `PRF-01..04`) plus **9 Ukulele-specific IDs** (`UKU-01..UKU-09`): `8` `essential_candidate`, `1` supporting/optional candidates, `1` modality exceptions (UKU-09), `2` `essential_candidate` + `B_future` exceptions (UKU-01, UKU-02), and **0** `Ready` competencies.
- **Runtime Distinction:** The 5 runtime dimensions in `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.ukulele` are runtime signal groupings only and do **not** replace the M3.5 taxonomy IDs below. See `PROFILE_COMPETENCY_CROSSWALK.csv` and `48_CELL_LEVEL_PROFILE_MATRIX.csv` for full row-level provenance.

| Competency ID | Name | Architect Recommended Role | M3.5G Disposition | Candidate Modality (M3.5I-R1) | Provisional Level Span |
|---|---|---|---|---|---|
| `UKU-01` | Instrument setup/tuning | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L1 / Prac L1 / Demo L2` |
| `UKU-02` | Fretting control | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L1 / Prac L2 / Demo L3` |
| `UKU-03` | Chord formation | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L1 / Prac L2 / Demo L3` |
| `UKU-04` | Chord transitions | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L2 / Prac L3 / Demo L4` |
| `UKU-05` | Strumming | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L2 / Prac L3 / Demo L4` |
| `UKU-06` | Fingerpicking | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L1 / Prac L3 / Demo L5` |
| `UKU-07` | Melodic playing | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L1 / Prac L3 / Demo L5` |
| `UKU-08` | Accompaniment integration | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L3 / Prac L4 / Demo L5` |
| `UKU-09` | Extended techniques | `supporting_or_optional_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L1 / Prac L3 / Demo L5` |
