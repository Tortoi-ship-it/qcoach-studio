# Instrument Profile — Harmonica (`PROF-HARMONICA`)

> **Document status:** DEFERRED — NOT ACCEPTED FOR FORMAL PROFILE ACCEPTANCE (R5; `DEC-PROF-05` & `DEC-PROF-10` Option B applied at policy/documentation level; `TR-01` physical Richter tuning verified; remains DEFERRED pending separate authorised code-fix to `src/instruments/harmonica.js` and separate authorised syllabus remediation milestone; NOT implementation-authorised).
> **Date:** 9 December 2026
> **Baseline commit:** `e7ddd48f9e4486e353786dc99b78e80cc98ac9f3` (branch `working/m3-5k-instrument-profiles-2026-12-09`)
> **Primary source files:** `src/instruments/harmonica.js`, `packs/syllabus_harmonica.json`, `src/instruments/registry.js`, `src/core/assessment-contracts.js`, `src/core/assessment-placement.js`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv`, `docs/m3.5/M3_5J_ARCHITECT_DISPOSITION.md`, `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md`

---

## 1. Stable Profile ID and Display Name
- **Status:** **Approved (`DEC-PROF-01`, `DEC-PROF-02`)** (canonical ID & learner-facing core name) / **Source-observed** (runtime ID & module labels)
- **Canonical Profile ID (`DEC-PROF-01` Approved):** `PROF-HARMONICA` (no canonical profile ID namespace exists in repository history; observed runtime ID is `harmonica` and observed short codes are hca (`src/core/assessment-contracts.js`: `orig-hca-mile-1..8`; `src/core/assessment-placement.js`: `pl-hca-1..5`)).
- **Display Name (Runtime Observed):** Diatonic Harmonica (`src/instruments/harmonica.js:label`) / Diatonic Harmonica (Key of C) (`src/core/assessment-contracts.js:displayName`).
- **Display Name (`DEC-PROF-02` Approved Core Name):** **Harmonica** *(Subtitle: Initial core: unbent 10-hole C-diatonic; draw-bending (`HMC-09`) & multi-key switching Future/Optional)* — prior R2 harmonised note: Harmonica (Initial instrument: 10-hole C diatonic per PO constraint).
- **Source Citations:** `src/instruments/registry.js:CANONICAL_ORDER`, `src/instruments/harmonica.js:id,label,shortLabel`, `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.harmonica.displayName`, `packs/syllabus_harmonica.json:standardRef`.

## 2. Instrument Family and Playing Mechanism
- **Status:** **Source-observed**
- **Family & Playing Model:** Free-reed wind instrument (`family: 'wind'`, `playingModel: 'diatonic_blow_draw_reed'`).
- **Playing Mechanism:** 10-hole Richter-tuned diatonic free-reed wind instrument played via controlled diaphragm blow (`+`) and draw (`-`) airflow, single-hole embouchure isolation, multi-hole blow/draw chords, rhythmic tongue-articulated chugging, and hand-cupped vibrato (`src/instruments/harmonica.js`, `packs/syllabus_harmonica.json`).
- **Source Citations:** `src/instruments/harmonica.js:family,playingModel`, `src/core/contracts.js:VALID_INSTRUMENT_FAMILIES`, `packs/syllabus_harmonica.json:guidedUnits`.

## 3. Configuration Assumptions (Strings/Holes/Keys, Tuning/Key, Range)
- **Status:** **Source-observed** (runtime config) / **Approved** (where PO constraint recorded) / **Unresolved** (source discrepancies & broader variants)
- **Current Runtime Implementation:** PO-approved constraint (`M3.5K-PROFILES/README.md` §4, `M3_5K_READ_ONLY_HANDOFF.md:28`): **initial instrument is 10-hole C diatonic**. `harmonica.js` declares `tuning: ['C4', 'C7']`, `minHz: 240, maxHz: 2200` (matches `assessment-contracts.js:267`). Capabilities: `supportsBlowDrawTab: true`, `supportsTuner: false`, `supportsCapo: false`, `supportsSargam: false`, `supportsTabHighway: false`. **CRITICAL SOURCE DISCREPANCY:** `harmonica.js:HARMONICA_SCALE_MAP` maps middle-octave C Major (`+4` to `+7`) as `C4–C5` (`261.63–523.25 Hz`), whereas `assessment-contracts.js:VERIFIED_SEQUENCE_TARGETS.harmonica`, `ORIGINAL_MILESTONE_ASSESSMENT_TASKS.harmonica`, and `assessment-placement.js:pl-hca-1..5` map Hole 4 Blow to `C5` (`C5–C6`).
- **Broader Instrument Variants (Not Implemented):** Other diatonic keys (G, A, D, Bb, F), 12/16-hole chromatic harmonicas, tremolo/octave harmonicas, and advanced draw/blow/overblow bending tables are NOT implemented in current runtime.
- **Source Citations:** `src/instruments/harmonica.js:tuning,openStringHz,tunerTargets,minHz,maxHz,capabilities`, `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.harmonica.pitchRangeHz`, `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md:28`.

### R5 Policy Application (`DEC-PROF-10` Option B), Tuning Evidence & Deferred Status
- **R3 PO Boundary (`DEC-PROF-05` Approved Option A):** Initial Harmonica core is an **unbent 10-hole C-diatonic** instrument. Draw-bending (`HMC-09`) and multi-key harp switching remain **Future/Optional**, not mandatory initial progression.
- **EVIDENCE-BACKED TUNING VERIFICATION (`TR-01` / `GAP-PROF-02`):** Official manufacturer documentation — **C.A. Seydel Söhne `1847 CLASSIC` Richter Tuning Key of C (`https://www.seydel1847.de/us/1847-CLASSIC/16201C`, Product `16201C`)** — confirms the physical 10-hole C Richter blow tone table is `C4, E4, G4, C5, E5, G5, C6, E6, G6, C7` (Hole 1 Blow = `C4` / `261.63 Hz`; **Hole 4 Blow = `C5` / `523.25 Hz`**; Hole 7 Blow = `C6` / `1046.50 Hz`; Hole 10 Blow = `C7` / `2093.00 Hz`). Distinguishing physical tuning from code constants: `src/core/assessment-contracts.js` (`VERIFIED_SEQUENCE_TARGETS.harmonica`, `orig-hca-mile-1..8`) and `src/core/assessment-placement.js` (`pl-hca-1`) **match physical Richter tuning (`C5–C6`)**, whereas `src/instruments/harmonica.js:11-20` (`HARMONICA_SCALE_MAP`) maps Holes 4–7 to `C4–C5` — **one octave low** (and inconsistent with `harmonica.js:63` `tuning: ['C4', 'C7']`). **Future code correction recommended (align `HARMONICA_SCALE_MAP` to `C5–C6` with physical-device verification): NOT IMPLEMENTED / NOT AUTHORISED IN R4.**
- **Non-Diatonic Syllabus Items (`TR-03` / `GAP-PROF-04`):** `packs/syllabus_harmonica.json` Units 5–8 items requiring `Bb`, `Bm`, `F#m` or live key adaptation are flagged as incompatible with unbent C-diatonic core and are inconsistent with `DEC-PROF-05` unbent C-diatonic core; are dispositioned under **PO-Approved `DEC-PROF-10` Option B**: non-diatonic/cross-harp material is assigned to an explicit **Future/Optional elective pathway** and misleading mandatory claims are queued for correction in a future authorised syllabus milestone (see `HARMONICA_UNITS_5_8_CONTENT_DISPOSITION.csv` for item-by-item mapping; all `HMC-01..11` IDs and source content preserved). **Harmonica explicitly remains DEFERRED from formal profile acceptance** until separate authorised code-fix (`TR-01`) and syllabus (`TR-03`) milestones are completed and verified (no code or syllabus JSON edited in R5).

## 4. Initial Learner-Facing Instrument Choice and Supported Scope
- **Status:** **Approved** (equal priority & independent curriculum) / **Source-observed** (runtime drill/unit scope)
- **Scope & Selection:** Equal first-class instrument selectable via `src/instruments/registry.js` (`id: 'harmonica'`, `status: 'active'`). Supported scope: 8 guided units (Novice–Maestro), 60 drills across 7 categories (`chords: 8, transitions: 10, strumming: 14, warmup: 5, scales: 8, earkeys: 6, songs: 9` — legacy JSON keys `'chords'` and `'strumming'` hold blow/draw chord and breath-rhythm/chugging drills).
- **Source Citations:** `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-08,DEC-M3.5J-17`, `src/instruments/registry.js:CANONICAL_ORDER,selectInstrument`, `packs/syllabus_harmonica.json:schemaVersion,updatedAt,guidedUnits,drillLibrary`.

## 5. Core Technique Vocabulary and Technique Boundaries
- **Status:** **Source-observed**
- **Core Technique Vocabulary:** Diaphragm breathing, Blow C (`+4+5+6`) & Draw G (`-2-3-4`) chords, single-note purity (lip-pursing/isolation without adjacent-hole bleed), middle-octave C Major scale including Hole 7 blow/draw reversal (`-7` before `+7`), smooth Blow/Draw switches, pentatonic worship melodies, tongue-articulated rhythmic chugging, expressive draw control & upper register (Holes 6–8), cross-harp feel (2nd position), blow/draw arpeggios, alternating chord-melody, lyrical melodic fills, cupped-hand vibrato.
- **Technique & Audio Verification Boundaries:** Audio non-claims (`src/core/assessment-contracts.js:276-279`): pitch alone CANNOT prove exact hole selection or whether a note was played blow vs draw; microphone audio CANNOT verify tongue-blocking, lip-pursing embouchure, or diaphragm posture. Draw-bending pitch-inflection grading and non-C harp key transposition are NOT verified in current runtime.
- **Source Citations:** `packs/syllabus_harmonica.json:guidedUnits,drillLibrary`, `src/instruments/harmonica.js`, `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.harmonica.nonClaims`, `docs/M3_SIX_INSTRUMENT_ASSESSMENT_BLUEPRINT.md`.

## 6. Pitch, Chord, Scale and Melodic Model
- **Status:** **Source-observed**
- **Model:** Middle-octave C diatonic scale (`HARMONICA_SCALE_MAP`: `+4, -4, +5, -5, +6, -6, -7, +7`) + 16 chord/guide-tone mappings (`HARMONICA_CHORD_MAP`: Blow C/Em/Cadd9, Draw G/G7/Dm/F/D/Dsus4/A/Bb/Bm, and hybrid guide-tone dyads for Am/E/E7/F#m since a C diatonic harp lacks full chromatic triads without bending). Note: `packs/syllabus_harmonica.json` lists 19 unique chord labels in drills, while `assessment-contracts.js` evaluates original milestone etudes (`orig-hca-mile-1..8`) strictly as monophonic `playMode: 'scale'` sequences (`C5–C6`).
- **Source Citations:** `src/instruments/harmonica.js`, `packs/syllabus_harmonica.json:drillLibrary`, `src/core/assessment-contracts.js:VERIFIED_SEQUENCE_TARGETS.harmonica`.

## 7. Rhythm/Timing Model and Instrument-Specific Rhythmic Distinctions
- **Status:** **Source-observed**
- **Model:** Meters evidenced in `packs/syllabus_harmonica.json`: `4/4`, `3/4`, `6/8` across `60–104 BPM`. Stage sync (`harmonica.js:93-119`) implements breath-aware **vocal listen vs play-fill** coordination (`breathe_listen` / `🤫` during active vocals unless overridden to `play`, switching to `+BLOW`/`-DRAW` fill slots with `BREATHE!` prep cues). Syllabus covers quarter-note pulse, 3/4 hymn flow, 8th-note breath motion, rhythmic chugging, Keherwa 8-beat, 6/8 Dadra breath waves, and ballad syncopation. Timing windows: `185 ms` (U1) to `85 ms` (U8).
- **Source Citations:** `packs/syllabus_harmonica.json:guidedUnits[].timingWindowMs,drillLibrary`, `src/instruments/harmonica.js:getStageSyncProfile`, `src/core/assessment-contracts.js:ORIGINAL_MILESTONE_ASSESSMENT_TASKS.harmonica`.

## 8. Notation/Representation Model
- **Status:** **Source-observed**
- **Model:** `notationModel: 'blow_draw_hole_tab'` (`src/instruments/harmonica.js:62`). Uses `+` (Blow) / `-` (Draw) hole-number tab (`+4`, `-4`, `+4+5+6`, `-2-3-4`), plus Treble Staff sight-reading in Units 7–8 (`packs/syllabus_harmonica.json` U7–U8).
- **Source Citations:** `src/instruments/harmonica.js:notationModel,capabilities`, `packs/syllabus_harmonica.json:guidedUnits[6..7]`.

## 9. Role in Ensemble/Accompaniment and Solo Contexts
- **Status:** **Source-observed** (curriculum/stage sync) / **Approved** (role pathways remain separate from core 8 levels per `DEC-M3.5J-09`)
- **Role:** Breath-aware melodic fill and rhythmic chugging voice in worship/band ensembles (defaulting to `breathe_listen` when vocals are active, stepping in for fills and chord swells in Units 1–6), expanding to alternating chord-melody and solo lyrical harmonica arrangements (Units 7–8).
- **Source Citations:** `src/instruments/harmonica.js:getStageSyncProfile`, `packs/syllabus_harmonica.json:guidedUnits`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-09`.

## 10. Curriculum Progression Identity Across the Eight Existing Levels
- **Status:** **Approved** (eight existing learner-facing level labels; independent curriculum) / **Source-observed** (evidenced unit titles, goals, passPct, timingWindowMs)
- **Schema & Metadata:** `packs/syllabus_harmonica.json` (`schemaVersion: 7.0.0`, `updatedAt: 2026-12-01`, `standardRef: "QCoach Graded 10-Hole Diatonic Harmonica (Grades 1–8 · Key of C)"`, `rankThresholds: {"intermediateStars": 30, "expertStars": 70}`, total drills: `60`).

| Unit | Level Label | Evidenced Unit Title | Evidenced Unit Goal | Runtime Test-Out & Window |
|---|---|---|---|---|
| Unit 1 | Grade 1 · Novice | Diaphragm Breathing, Blow C (+4+5+6), Draw G (-2-3-4) & Single-Note Purity | Develop relaxed diaphragm airflow, warm Blow/Draw chords, quarter-note pulse, and clean single-hole tone. | `mile-1` (65%, ±185 ms) |
| Unit 2 | Grade 2 · Apprentice | C Major Scale (+4 to +7), Smooth Blow/Draw Switches & 3/4 Hymn Flow | Master the full middle-octave C Major scale (including the Hole 7 reversal), Blow/Draw switches, and 3/4 Waltz. | `mile-2` (70%, ±165 ms) |
| Unit 3 | Grade 3 · Rhythm Player | Pentatonic Worship Melodies, Minor Moods (Dm, Em) & 8th-Note Breath Motion | Shape lyrical worship pentatonic phrases, alternate Draw Dm and Blow Em smoothly, and articulate 8th-note motion. | `mile-3` (74%, ±150 ms) |
| Unit 4 | Grade 4 · Groove Specialist | Rhythmic Chugging, Keherwa 8-Beat, 6/8 Dadra & Ballad Syncopation | Use crisp tongue-articulated chugging and flowing 6/8 breath waves for Indian gospel and contemporary worship. | `mile-4` (78%, ±135 ms) |
| Unit 5 | Grade 5 · Band Player | Expressive Draw Control, Upper Register (Holes 6–8) & Cross-Harp Feel | Control sustained Draw intonation, navigate upper-register Blow/Draw reversals, and drive band chugging. | `mile-5` (82%, ±120 ms) |
| Unit 6 | Grade 6 · Worship Leader | Blow/Draw Arpeggios, Alternating Chord-Melody & Ear Mastery | Play fluent broken-chord runs, blend single-hole melodies with 2-hole harmonies, and adapt keys by ear. | `mile-6` (86%, ±110 ms) |
| Unit 7 | Grade 7 · Worship Arranger | Lyrical Melodic Fills, Solo Harmonica Style & Treble Staff Sight-Reading | Weave expressive single-hole fills into solo worship arrangements while sight-reading treble staff notation. | `mile-7` (90%, ±95 ms) |
| Unit 8 | Grade 8 · Maestro | Maestro Breath Grooves, Cupped Vibrato Voicings & Full Notation | Perform concert-grade worship harmonica with dynamic hand vibrato, live key adaptation, and full notation. | `mile-8` (93%, ±85 ms) |

- **Note:** Unit `passPct` and `timingWindowMs` are recorded strictly as existing runtime configuration (`packs/syllabus_harmonica.json`), NOT as newly approved M3.5 mastery thresholds (`DEC-M3.5J-02`, `DEC-M3.5J-04`, `DEC-M3.5J-25`).

## 11. Assessment Modality and Current vs Future Capability
- **Status:** **Source-observed** (current runtime) / **Approved** (deterministic authority, inconclusive != failure, Coach advisory only) / **Proposed** (future validation scope)
- **Current Runtime Capability:** Primary signal modes (`assessment-contracts.js:268`): `monophonic_pitch`, `rhythm_onset`, `breath_sustain`. 5 weighted runtime dimensions: `single_note_pitch` (0.28), `melodic_sequence` (0.22), `rhythm_timing` (0.20), `breath_sustain` (0.14), `musical_understanding` (0.16, non-audio/transferable). Placement: 4 legacy stages (`harmonica.js:HARMONICA_PLACEMENT_STAGES`) and 5 adaptive M3.2 monophonic probes (`assessment-placement.js:pl-hca-1..5`, Grades 1–5). Original rights-free milestone etudes: `orig-hca-mile-1..8` (monophonic `playMode: 'scale'`).
- **Desired Future / Unimplemented Assessment:** Blow-vs-draw direction verification (not derivable from pitch alone), draw-bend / cross-harp intonation grading, polyphonic blow/draw chord-chugging audio assessment, multi-key diatonic harp support, and rights-cleared song capstones (`FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT.active: false`).
- **Source Citations:** `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.harmonica,ORIGINAL_MILESTONE_ASSESSMENT_TASKS.harmonica,FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT`, `src/core/assessment-placement.js:INSTRUMENT_PLACEMENT_PROBES.harmonica`, `docs/M3_SIX_INSTRUMENT_ASSESSMENT_BLUEPRINT.md`, `docs/m3.5/M3_5J_ARCHITECT_DISPOSITION.md`.

## 12. Repertoire/Tradition Scope
- **Status:** **Source-observed** (evidenced packs & exam pools) / **Proposed** (future expansions) / **Approved** (preserve tradition authenticity; song rights governed by M6.7–M6.9)
- **Evidenced Scope:** References all 6 shared song packs (`harmonica.js:67-74`, 216 songs total). Instrument-specific `examPools` override `mile-1`..`mile-3` (`harmonica.js:79-83`); `mile-4`..`mile-8` and `mile-hindi-bonus` fall back to `registry.js:DEFAULT_EXAM_POOLS`.
- **Proposed Expansions (Unapproved):** Proposed expansion (Unapproved): C-diatonic-native melody-tabbed song arrangements and multi-key/cross-harp blues/folk packs remain proposed.
- **Source Citations:** `src/instruments/harmonica.js:packRefs,examPools`, `src/instruments/registry.js:DEFAULT_EXAM_POOLS`, `packs/manifest.json`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-10,DEC-M3.5J-11,DEC-M3.5J-23`.

## 13. Required Instrument-Specific Capstone/Performance Context
- **Status:** **Approved Policy (`DEC-PROF-07` Option A) / Unresolved Runtime Activation**
- **R3 Binding Policy (`DEC-PROF-07`):** Original rights-free etudes (`orig-*-mile-1..8`) may serve as interim/permanent deterministic technical-musical capstones **only after** constituent `Ready` competencies are validated and PO-approved (currently `0` Ready). Song-based capstones remain fail-closed/inactive (`FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT.active: false`) until M6.8/M6.9 rights/verification work. No capstone gate is activated by R3.
- **Current State:** UNRESOLVED as formal PO-approved competency-gated capstone. Runtime provides 8 monophonic original rights-free etudes (`orig-hca-mile-1..8`) and unit `testOutId` (`mile-1..8`, passPct `65%–93%`); song-based capstones remain fail-closed pending M6.8/M6.9 and PO approval of Ready competency prerequisites.
- **Source Citations:** `src/core/assessment-contracts.js:ORIGINAL_MILESTONE_ASSESSMENT_TASKS.harmonica,FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT`, `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv:DEC-M3.5J-05,DEC-M3.5J-06,DEC-M3.5J-25`, `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md`.

## 14. Dependencies, Gaps, Risks, and Decisions Requiring Product Owner Approval
- **Status:** **PO Profile Decisions Approved (`DEC-PROF-01`..`08`) / Competency Classifications Pending (`PO_decision_* = PENDING`)**
- **Product Owner Decisions:** `DEC-PROF-01`–`DEC-PROF-08` are `APPROVED — PRODUCT OWNER` in `PROFILE_DECISION_REGISTER.csv` (`DEC-PROF-08` Option B keeps all six profiles in `DRAFT — R3 FOR ARCHITECT REVIEW` pending Architect QA and subsequent PO acceptance).
- **Source & Technical Contradictions:** See `TECHNICAL_CONTRADICTION_DISPOSITION.md` and `PROFILE_GAP_REGISTER.csv` (`GAP-M35G-001`..`017` canonical gaps + `GAP-PROF-01`..`06` profile gaps).

## 15. Crosswalk to Canonical M3.5 Competency IDs (41 Common + 11 Harmonica-Specific)
- **Status:** **Source-observed** (M3.5E v2, M3.5G, M3.5I-R1) / **Unresolved** (`PO_decision_* = PENDING`)
- **Summary:** Joined to all **41 common musicianship IDs** (`MUS-01..05`, `RTH-01..06`, `AUR-01..05`, `NOT-01..04`, `TECH-01..04`, `EXP-01..05`, `CRE-01..04`, `ENS-01..04`, `PRF-01..04`) plus **11 Harmonica-specific IDs** (`HMC-01..HMC-11`): `8` `essential_candidate`, `3` supporting/optional candidates, `4` modality exceptions (HMC-01, HMC-04, HMC-09, HMC-10), `1` `essential_candidate` + `B_future` exceptions (HMC-01), and **0** `Ready` competencies.
- **Runtime Distinction:** The 5 runtime dimensions in `src/core/assessment-contracts.js:INSTRUMENT_COMPETENCY_BLUEPRINTS.harmonica` are runtime signal groupings only and do **not** replace the M3.5 taxonomy IDs below. See `PROFILE_COMPETENCY_CROSSWALK.csv` and `48_CELL_LEVEL_PROFILE_MATRIX.csv` for full row-level provenance.

| Competency ID | Name | Architect Recommended Role | M3.5G Disposition | Candidate Modality (M3.5I-R1) | Provisional Level Span |
|---|---|---|---|---|---|
| `HMC-01` | Instrument orientation | `essential_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L1 / Prac L1 / Demo L2` |
| `HMC-02` | Breath control | `essential_candidate` (PENDING) | `pending_validation` | `human_observed_or_future_hybrid` | `Intro L1 / Prac L2 / Demo L3` |
| `HMC-03` | Single-note production | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L1 / Prac L2 / Demo L3` |
| `HMC-04` | Blow/draw articulation | `essential_candidate` (PENDING) | `pending_validation` | `human_observed_or_future_hybrid` | `Intro L3 / Prac L4 / Demo L5` |
| `HMC-05` | Note transitions | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L2 / Prac L3 / Demo L4` |
| `HMC-06` | Scale execution | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L2 / Prac L3 / Demo L4` |
| `HMC-07` | Melodic phrasing | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L3 / Prac L4 / Demo L5` |
| `HMC-08` | Chord/interval execution | `essential_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L2 / Prac L3 / Demo L4` |
| `HMC-09` | Bending | `supporting_or_optional_candidate` (PENDING) | `B_future` | `human_observed_or_future_hybrid` | `Intro L4 / Prac L5 / Demo L7` |
| `HMC-10` | Position-based playing | `supporting_or_optional_candidate` (PENDING) | `B_future` | `deferred_no_credible_current_method` | `Intro L4 / Prac L5 / Demo L7` |
| `HMC-11` | Advanced expressive techniques | `supporting_or_optional_candidate` (PENDING) | `pending_validation` | `audio_bounded_candidate_subject_to_T0` | `Intro L4 / Prac L5 / Demo L8` |
