# M3.5K-PROFILES (R5) — Decisions and Blockers

- **Date:** 9 December 2026
- **Return Version:** R5
- **PO Profile Decisions (`DEC-PROF-01`–`DEC-PROF-10`):** **10/10 `APPROVED — PRODUCT OWNER`** (`PROFILE_DECISION_REGISTER.csv`). Zero open profile-level policy decisions remain in M3.5K.
- **Profile Acceptance States (`PROFILE_ACCEPTANCE_REGISTER.csv`):**
  - `ACCEPTED — PRODUCT OWNER` (Profile-Definition Scope Only): `PROF-PIANO`, `PROF-HARMONIUM`
  - `ACCEPTED WITH CONDITIONS — PRODUCT OWNER` (Profile-Definition Scope): `PROF-UKULELE`, `PROF-GUITAR`, `PROF-BASS` (`DEC-PROF-09` applied)
  - `DEFERRED`: `PROF-HARMONICA` (`DEC-PROF-10` applied at policy level; code & syllabus milestones pending)
- **Active Blockers & Residual Dependencies (Mapped to `FOLLOW_ON_INTEGRATED_WORK_PLAN.md`):**
  1. `GAP-M35G-001` (P0, `FW-01`): T0 physical-device calibration study not yet executed (protocol proposed only; blocks `TR-02` DSP bounds and `59` audio-bounded competencies).
  2. `TR-01` / `GAP-PROF-02` (P0, `FW-02`): Separate authorised code-fix milestone needed to align `src/instruments/harmonica.js` `HARMONICA_SCALE_MAP` to `C5–C6` + physical verification. Blocks `PROF-HARMONICA` acceptance.
  3. `TR-03` / `GAP-PROF-04` (P1, `FW-03`): Separate authorised syllabus milestone needed to encode `HARMONICA_UNITS_5_8_CONTENT_DISPOSITION.csv` (`DEC-PROF-10` Option B). Blocks `PROF-HARMONICA` acceptance.
  4. `TR-04` / `GAP-PROF-05` (P1, `FW-04`): Separate authorised metadata milestone needed to encode Bass Unit 7 double-stops as `formative_non_gated` (`DEC-PROF-09` Option A).
  5. `TR-05` / `GAP-PROF-06` (P2, `FW-05`): Separate authorised cross-instrument schema/metadata normalisation milestone.
  6. `GAP-PROF-01` & **GitHub Publication Blocker** (`FW-06`): Sandbox has no GitHub write credentials and browser write actions are disabled by policy. R5 is packaged as `QCoach_M3_5K_PROFILES_R5_2026-12-09.zip` with `GitHub Publication: PENDING — NOT PUBLISHED`.
  7. `105` M3.5I-R1 `PO_decision_* = PENDING` classifications (`FW-07`): Outside M3.5K profile-definition closure; `Ready = 0`.
