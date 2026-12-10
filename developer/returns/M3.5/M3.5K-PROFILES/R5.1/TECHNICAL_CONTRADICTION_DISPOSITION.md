# M3.5K-PROFILES (R5) — Technical Contradiction Disposition

**Status:** Documentation and evidence reconciliation only. **No runtime code, syllabus JSON, schema, migration, assessment contract, or DSP constant changes are made or authorised in R5.**

---

## TR-01 / `GAP-PROF-02` — Harmonica Octave Mapping (`C4–C5` vs `C5–C6`)

- **R4 Status:** `RESOLVED AT DOCUMENTATION LEVEL — REQUIRES SEPARATE AUTHORISED CODE-FIX MILESTONE`
- **Observed source facts (Code vs Physical Instrument):**
  - **Authoritative Manufacturer Specification (Physical Tuning):** Official C.A. Seydel Söhne `1847 CLASSIC` Richter Tuning Key of C tone table (`https://www.seydel1847.de/us/1847-CLASSIC/16201C`, Product `16201C`) specifies Blow Holes 1–10 as `C4, E4, G4, C5, E5, G5, C6, E6, G6, C7` (`C4 = 261.63 Hz`, `C5 = 523.25 Hz`, `C6 = 1046.50 Hz`, `C7 = 2093.00 Hz`). Thus **Hole 4 Blow is physically `C5` (`523.25 Hz`)** and Holes 4–7 span **`C5–C6`**.
  - **Code Constants (`src/instruments/harmonica.js`):** Line 63 declares `tuning: ['C4', 'C7']` (consistent with physical span), **but** lines 11–20 (`HARMONICA_SCALE_MAP`) map Hole 4 Blow (`+4`) to `C4` (`261.63 Hz`) through Hole 7 Blow (`+7`) `C5` (`523.25 Hz`) — **one octave lower than physical C Richter tuning**.
  - **Code Constants (`src/core/assessment-contracts.js` & `src/core/assessment-placement.js`):** `VERIFIED_SEQUENCE_TARGETS.harmonica` (`lines 331–337`), `ORIGINAL_MILESTONE_ASSESSMENT_TASKS.harmonica` (`lines 1133–1140`), and `INSTRUMENT_PLACEMENT_PROBES.harmonica` (`pl-hca-1`, `lines 54–58`: `'Play a clean isolated single note on C5 (hole 4 blow)'`) all expect **`C5–C6`**, matching physical Richter tuning.
- **Impact:** Any runtime feature consuming `HARMONICA_SCALE_MAP` expects pitches one octave below the physical instrument and below `assessment-contracts.js`/`assessment-placement.js`, causing false rejections or octave-misaligned feedback.
- **Approved PO boundary:** `DEC-PROF-05` (Option A) defines an unbent 10-hole C-diatonic harp as the initial core; no code edits are authorised in R5.
- **R4 profile/documentation treatment:** `PROFILE_HARMONICA.md` records the manufacturer-verified physical tuning (`Hole 4 Blow = C5`), distinguishes physical tuning from code constants, leaves all source code untouched, and maintains `PROF-HARMONICA` as **DEFERRED** from formal acceptance.
- **Recommended future technical action:** In a separate authorised code-fix milestone, update `src/instruments/harmonica.js` (`HARMONICA_SCALE_MAP` and octave labels in `HARMONICA_CHORD_MAP`) to align with physical 10-hole C Richter tuning (`C5–C6` for Holes 4–7) and `assessment-contracts.js`, verified by physical-device microphone tests. *(Labelled: NOT IMPLEMENTED / NOT AUTHORISED IN R4.)*
- **Owner:** Architect & Audio Engineering
- **Prerequisite evidence:** Separate authorised code-fix milestone + physical 10-hole C Richter harmonica microphone capture verification (`T0_AUDIO_CALIBRATION_AND_DSP_DEPENDENCY_PLAN.md`).
- **Target milestone:** Post-R4 Harmonica Code Remediation & T0 Calibration Milestone.
- **Residual risk:** High risk of octave-misaligned feedback until `src/instruments/harmonica.js` is corrected; mitigated by keeping `PROF-HARMONICA` deferred.
- **Implementation authorised?** `NO`

---

## TR-02 / `GAP-PROF-03` — Pitch-Detection Frequency Bounds (`ukulele`, `guitar`, `bass`)

- **R4 Status:** `REMAINS OPEN PENDING T0 PHYSICAL-DEVICE CALIBRATION EVIDENCE (GAP-M35G-001)`
- **Observed source facts:**
  - **Ukulele:** `src/instruments/ukulele.js:107-108` (`minHz: 185, maxHz: 1050`) vs `src/core/assessment-contracts.js:195` (`minHz: 145, maxHz: 720`).
  - **Guitar:** `src/instruments/guitar.js:96-97` (`minHz: 70, maxHz: 1200`) vs `src/core/assessment-contracts.js:212` (`minHz: 70, maxHz: 1100`).
  - **Bass:** `src/instruments/bass.js:77-78` (`minHz: 38, maxHz: 420`) vs `src/core/assessment-contracts.js:248` (`minHz: 36, maxHz: 420`).
  - *(Piano `60–2100 Hz`, Harmonica `240–2200 Hz`, and Harmonium `110–1800 Hz` match across both files.)*
- **Impact:** Independent DSP bounds cause inconsistent upper-fret clipping and low-end noise gating between instrument UI modules and deterministic assessment contracts.
- **Approved PO boundary:** `DEC-PROF-03` (unified Guitar) and `DEC-PROF-06` (Ukulele High-G default / Low-G `G3 = 196 Hz` optional; Piano `C2–C6`) define curriculum/profile boundaries only; they do not select DSP frequency constants.
- **R4 profile/documentation treatment:** `PROFILE_UKULELE.md`, `PROFILE_GUITAR.md`, and `PROFILE_BASS.md` preserve both observed bounds without choosing a winner, explicitly distinguish profile-definition readiness from runtime frequency-bound readiness, and reference `T0_AUDIO_CALIBRATION_AND_DSP_DEPENDENCY_PLAN.md`.
- **Recommended future technical action:** Unify module and assessment-contract pitch bounds into a single shared constant per instrument only after T0 physical-device calibration evidence is collected and reviewed.
- **Owner:** Architect & Audio Engineering
- **Prerequisite evidence:** Reproducible T0 physical-device calibration dataset (`T0_AUDIO_CALIBRATION_AND_DSP_DEPENDENCY_PLAN.md` / `GAP-M35G-001`).
- **Target milestone:** T0 Audio Calibration & DSP Constant Unification Milestone.
- **Residual risk:** Moderate risk of inconsistent pitch acceptance between tuner/UI and assessment until unified.
- **Implementation authorised?** `NO`

---

## TR-03 / `GAP-PROF-04` — Harmonica Non-Diatonic Syllabus Content in Units 5–8

- **R5 Status:** `POLICY RESOLVED (DEC-PROF-05 Option A & DEC-PROF-10 Option B); AWAITING SEPARATE AUTHORISED SYLLABUS MILESTONE`
- **Observed source facts:**
  - `packs/syllabus_harmonica.json` (`guidedUnits[4..7]`) introduces `Bb`, `Bm`, `F#m`, and live key adaptation without specifying draw-bending or multi-key harp switching.
  - `src/instruments/harmonica.js:22-39` (`HARMONICA_CHORD_MAP`) approximates `Bb`, `Bm`, `F#m` with two-note diatonic guide-tone dyads.
  - `M3_5I_R1_16_MODALITY_EXCEPTION_REGISTER.csv` flags `HMC-09` (Pitch bending) as `human_observed_or_future_hybrid`.
- **Impact:** An unbent 10-hole C-diatonic harmonica cannot natively play full `Bb`, `Bm`, or `F#m` chords or transpose live across keys, contradicting the approved initial core boundary.
- **Approved PO boundary:** `DEC-PROF-05` (Option A) and `DEC-PROF-10` (Option B) are both **APPROVED — PRODUCT OWNER** (policy resolved; no further PO selection is pending). Initial mandatory core is restricted to unbent 10-hole C-diatonic; non-diatonic/cross-harp material is assigned to a Future/Optional elective pathway and misleading mandatory/core content is queued for correction.
- **R5/R5.1 profile/documentation treatment:** `PROFILE_HARMONICA.md` documents Units 5–8 non-diatonic items as inconsistent with `DEC-PROF-05`, applies PO-approved `DEC-PROF-10` Option B via `HARMONICA_UNITS_5_8_CONTENT_DISPOSITION.csv` (assigning non-diatonic/cross-harp items to Future/Optional elective and queueing misleading mandatory content for correction), preserves all `HMC-01..11` IDs without editing `packs/syllabus_harmonica.json`, and keeps `PROF-HARMONICA` **DEFERRED**.
- **Recommended future technical action:** Execute a **separately authorised syllabus-editing milestone** (`FW-03`) to implement the already-approved `DEC-PROF-10` Option B disposition (moving non-diatonic/cross-harp content into the Future/Optional elective pathway and correcting misleading mandatory/core content in Units 5–8).
- **Owner:** Architect / Curriculum Author for implementation *(Product Owner approval on `DEC-PROF-10` Option B is already recorded and is not a pending action).*
- **Prerequisite evidence:** A **separately authorised syllabus-editing milestone** implementing `HARMONICA_UNITS_5_8_CONTENT_DISPOSITION.csv`. *(Note: `TR-01` octave-map remediation/verification in `FW-02` remains a separate technical sequencing dependency for Harmonica profile acceptance, not a condition on the already-approved `DEC-PROF-10` curriculum policy.)*
- **Target milestone:** Post-R5 Harmonica Syllabus Remediation Milestone (`FW-03`).
- **Residual risk:** Current `packs/syllabus_harmonica.json` remains unmodified and misaligned with `DEC-PROF-05`/`DEC-PROF-10` until the separately authorised syllabus milestone is completed; this residual risk is outstanding implementation, not Product Owner indecision (mitigated by keeping Harmonica deferred).
- **Implementation authorised?** `NO`

---

## TR-04 / `GAP-PROF-05` — Bass Unit 7 Double-Stops vs Monophonic-Only Runtime Detector

- **R5 Status:** `POLICY RESOLVED (DEC-PROF-09 Option A APPROVED); AWAITING SEPARATE AUTHORISED METADATA MILESTONE`
- **Observed source facts:**
  - `packs/syllabus_bass.json` (`guidedUnits[6]`) Unit 7 goal states: *"Weave lyrical upper-register bass fills and double-stops into worship songs while sight-reading Bass Clef."*
  - `src/core/assessment-contracts.js:10, 249, 261` explicitly excludes generic bass chord detection and restricts Bass to monophonic pitch, rhythm onset, and note duration (`low_freq_monophonic_pitch`).
- **Impact:** Unit 7 double-stops cannot be deterministically graded by the current monophonic Bass detector (`low_freq_monophonic_pitch`). Under approved `DEC-PROF-09` Option A, policy is settled, but syllabus/assessment metadata has not yet been updated to encode the non-gated formative classification.
- **Approved PO boundary:** `DEC-PROF-09` (Option A) is **APPROVED — PRODUCT OWNER** on 9 December 2026 (policy resolved; no further PO selection is pending): retain double-stops as taught/formative learning content, explicitly non-gated for deterministic progression until a validated polyphonic assessment method exists.
- **R5/R5.1 profile/documentation treatment:** `PROFILE_BASS.md` and `BASS_UNIT7_POLICY_DISPOSITION.md` apply PO-approved `DEC-PROF-09` Option A (taught/formative, explicitly non-gated; current detector is monophonic and cannot verify double-stops) while preserving all `BAS-01..11` IDs and leaving `packs/syllabus_bass.json` untouched pending a separate authorised milestone.
- **Recommended future technical action:** Execute a **separately authorised curriculum/assessment metadata alignment milestone** (`FW-04`) to encode the already-approved taught/formative, explicitly non-gated treatment in `packs/syllabus_bass.json` and learner UI copy. *(Any future polyphonic assessment capability requires separate R&D and physical-device validation; it is NOT required before encoding the approved non-gated policy, and no polyphonic detection is invented or implemented here.)*
- **Owner:** Architect / curriculum-assessment implementation owner *(Product Owner approval on `DEC-PROF-09` Option A is already recorded and is not a pending action).*
- **Prerequisite evidence:** A **separately authorised curriculum/assessment metadata alignment milestone** (`FW-04`). *(Separate R&D/validation is required only if polyphonic assessment is pursued in the future, not to apply the approved non-gated policy.)*
- **Target milestone:** Post-R5 Bass Curriculum/Assessment Metadata Alignment Milestone (`FW-04`).
- **Residual risk:** Syllabus/assessment metadata does not yet encode the approved `DEC-PROF-09` Option A policy until the separately authorised milestone is completed, and the current Bass detector remains monophonic and cannot validate double-stops; this residual risk is implementation/assessment capability, not Product Owner indecision.
- **Implementation authorised?** `NO`

---

## TR-05 / `GAP-PROF-06` — Six-Syllabus Schema & Metadata Asymmetry

- **R4 Status:** `REQUIRES SEPARATE AUTHORISED SCHEMA NORMALISATION MILESTONE`
- **Observed source facts:**
  - `packs/syllabus.json` (Ukulele) omits top-level `"instrument": "ukulele"`, whereas the other 5 `packs/syllabus_*.json` files include `"instrument"`.
  - `packs/syllabus_guitar.json` uses `schemaVersion: "7.0.5"` and `62` drills (`chords: 10`), whereas the other 5 syllabi use `schemaVersion: "7.0.0"` and `60` drills (`chords: 8`).
  - `packs/syllabus_piano.json`, `packs/syllabus_bass.json`, `packs/syllabus_harmonica.json`, and `packs/syllabus_harmonium.json` reuse legacy `drillLibrary` keys `"chords"` and `"strumming"` with instrument-specific meanings (keyboard comping, bass pocket grooves, harmonica breath chugging, harmonium bellows accompaniment).
- **Impact:** Generic validators and cross-instrument tooling risk misreading instrument identity, drill counts, or rhythmic semantics unless per-instrument semantic mappings are maintained.
- **Approved PO boundary:** `DEC-PROF-01..08` do not authorise JSON schema or syllabus edits.
- **R4 profile/documentation treatment:** All six profiles and `SIX_INSTRUMENT_PROFILE_COMPARISON.csv` document exact observed schema metadata and legacy key semantics without editing JSON or implying schema parity.
- **Recommended future technical action:** Execute a dedicated, separately authorised schema/metadata normalisation milestone with explicit `"instrument"` fields across all 6 packs, harmonised `schemaVersion`, per-instrument semantic key mapping, and loader backward-compatibility tests.
- **Owner:** Architect
- **Prerequisite evidence:** Schema migration impact review and automated loader compatibility tests.
- **Target milestone:** Future Authorised Schema Normalisation Milestone.
- **Residual risk:** Low-to-moderate validator fragility until normalised.
- **Implementation authorised?** `NO`
