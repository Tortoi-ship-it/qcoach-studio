# Bass Unit 7 Double-Stops Policy Disposition (`DEC-PROF-09` — Option A Approved)

- **Decision ID:** `DEC-PROF-09`
- **Status:** **APPROVED — PRODUCT OWNER (Option A)** on 9 December 2026
- **Affected Profile:** `PROF-BASS` (`Bass`) — `ACCEPTED WITH CONDITIONS — PRODUCT OWNER` (profile-definition scope)
- **Related Technical Contradiction & Gap:** `TR-04` / `GAP-PROF-05`
- **Implementation Authorised in R5?** **NO** (`packs/syllabus_bass.json` and `src/core/assessment-contracts.js` are untouched in R5.)

---

## 1. Binding Policy Statement (`DEC-PROF-09` Option A)
1. **Taught / Formative, Explicitly Non-Gated:** Bass Unit 7 double-stops (`packs/syllabus_bass.json`, `guidedUnits[6]` — *"Weave lyrical upper-register bass fills and double-stops into worship songs while sight-reading Bass Clef"*) are retained as **taught/formative learning content** and are **explicitly non-gated for deterministic progression** until a validated polyphonic assessment method exists.
2. **Honest Detector Boundary:** The current runtime Bass detector (`src/core/assessment-contracts.js:10, 249, 261`) is strictly **monophonic** (`low_freq_monophonic_pitch`, `rhythm_onset`, `note_duration`) and **cannot verify simultaneous double-stops**. Double-stops must never be described as deterministically assessed by the current Bass detector.
3. **Preservation of Musical Intent & Competency IDs:** Unit 7 musical intent and all `11` Bass competency IDs (`BAS-01`–`BAS-11`) are preserved without deletion, merging, or renumbering.

## 2. Required Future Implementation Work (Separate Authorisation Required)
- **Target Milestone:** Follow-On Workstream `FW-04` (`FOLLOW_ON_INTEGRATED_WORK_PLAN.md`).
- **Exact Metadata Encoding Needed:**
  1. Add explicit `assessmentGate: "formative_non_gated"` (or schema-normalised equivalent under `FW-05`) to the Unit 7 double-stop objective in `packs/syllabus_bass.json`.
  2. Add learner-facing copy clarifying that Unit 7 double-stops are expressive/formative practice and are not audio-gated by the monophonic Bass rubric.
  3. Keep `src/core/assessment-contracts.js` monophonic non-claim intact unless a separate future polyphonic low-frequency DSP R&D study passes T0 physical-device validation.
