# T0 Physical-Device Audio Calibration & DSP Dependency Plan (`GAP-M35G-001` / `TR-02`)

- **Document Status:** **PROPOSAL ONLY — NOT EXECUTED**
- **Related Gaps:** `GAP-M35G-001` (P0 — remains **OPEN**), `TR-01` (`GAP-PROF-02`), `TR-02` (`GAP-PROF-03`)
- **Non-Fabrication Notice:** Zero physical-device calibration trials have been executed in R4. No empirical results are fabricated, and no pitch-detection thresholds, frequency bounds, or competency `Ready` promotions are declared validated by this document.

---

## 1. Purpose & Scope
Establish a reproducible, auditable physical-device benchmark protocol to:
1. Collect empirical pitch-detection, onset, and sustain accuracy data across consumer mobile and desktop microphones for all 6 instruments (`ukulele`, `guitar`, `piano`, `bass`, `harmonica`, `harmonium`).
2. Supply prerequisite empirical evidence to resolve `TR-02` (`GAP-PROF-03`) frequency-bound discrepancies (`ukulele`, `guitar`, `bass`) and verify `TR-01` (`GAP-PROF-02`) Harmonica `C5–C6` Hole 4–7 octave alignment.
3. Gate future `Ready` eligibility for the `59` `audio_bounded_candidate_subject_to_T0` competencies in `PROFILE_COMPETENCY_CROSSWALK.csv`.

---

## 2. Test Matrix Specification

### 2.1 Device, Microphone, OS & Browser Coverage
- **Minimum Device Cohort (6 physical devices):**
  - 2× Android smartphones (1 mid-range, 1 budget; Chrome current stable)
  - 2× iOS smartphones/tablets (iPhone + iPad; Safari WebKit current stable)
  - 2× Desktop/Laptops (1 Windows/Chrome, 1 macOS/Safari or Chrome, built-in mic + 1 USB reference mic)
- **Audio Capture Settings:** Log `AudioContext.sampleRate` (`44100 Hz` and `48000 Hz`), browser AGC/noise-suppression/echo-cancellation flags (`false` vs default), and buffer/FFT window sizes.

### 2.2 Test Frequencies & Musical Targets
- **Synthetic Reference Sweeps (calibrated speaker playback at fixed distance `0.5 m`):** Pure sine + instrument-like harmonic complexes covering boundary frequencies:
  - Bass: `36 Hz`, `38 Hz`, `41.20 Hz (E1)`, `55.00 Hz (A1)`, `73.42 Hz (D2)`, `98.00 Hz (G2)`, `196–420 Hz`
  - Guitar: `70 Hz`, `82.41 Hz (E2)` through `1100 Hz` and `1200 Hz`
  - Ukulele: `145 Hz`, `185 Hz`, `196.00 Hz (Low-G G3)`, `261.63 Hz (C4)` through `720 Hz` and `1050 Hz`
  - Harmonica: `240 Hz`, `261.63 Hz (Hole 1 Blow C4)`, `523.25 Hz (Hole 4 Blow C5)` through `1046.50 Hz (Hole 7 Blow C6)` and `2093.00 Hz (Hole 10 Blow C7)`
  - Piano (`60–2100 Hz`, `C2–C6`) & Harmonium (`110–1800 Hz`, `C3–C6`) spot-checks
- **Live Acoustic Instrument Captures:** Real physical instruments played by human players (in-tune target notes, deliberate ±30/50 cent detuned negatives, adjacent-string/hole bleed negatives, and silence/speech negatives).

### 2.3 Signal Levels, Room Noise & SNR Conditions
- **Signal Levels:** Measure SPL at device mic (`60 dBA` quiet playing, `72 dBA` normal playing, `82 dBA` loud playing) using a calibrated SPL meter.
- **Acoustic Environments (3 SNR tiers):**
  - Quiet room (`< 35 dBA` ambient; `SNR >= 25 dB`)
  - Typical home room (`45–50 dBA` ambient fan/AC; `SNR ~ 15–20 dB`)
  - Noisy/reverberant room (`55–60 dBA` ambient; `SNR ~ 10 dB`)

---

## 3. Trial Design, Statistical Criteria & Acceptance Thresholds (Proposed)
- **Repeated Trials:** Minimum `N = 30` independent captures per `(instrument, frequency/target, SNR tier, device class)` cell (plus `N = 30` negative/out-of-tune/silence trials per cell).
- **Metrics & Confidence Intervals:**
  - Compute **True Positive Rate (TPR / Recall)**, **False Positive Rate (FPR)**, **False Negative Rate (FNR)**, **Octave-Error Rate**, and **Onset Timing Error (median & 95th percentile ms)** with **95% Wilson score confidence intervals**.
- **Proposed Pass Criteria (Subject to Architect/PO Sign-Off Prior to Execution):**
  - Target pitch-class & octave accuracy: `TPR >= 95%` (lower 95% CI bound `>= 90%`) at Quiet & Typical Home SNR; `FPR <= 3%` on detuned (`>= 50 cents` off) and non-instrument noise trials; octave-error rate `<= 2%`.
  - No automatic `Ready` promotion: all results must be reviewed against `EVIDENCE_AND_RELIABILITY_REVIEW_PROTOCOL.md` (M3.5E v2).

---

## 4. Raw Evidence Retention & Auditability
- Retain raw uncompressed `WAV` captures (`16-bit / 48 kHz`), per-trial JSON metadata (`device_id`, `os`, `browser`, `sample_rate`, `spl_dba`, `snr_db`, `ground_truth_hz`, `detected_hz`, `cents_error`, `pass_fail`, `timestamp`), analysis scripts, and SHA-256 manifests in a dedicated T0 evidence archive.

---

## 5. Exact Affected Runtime Constants & Ownership Matrix (`TR-02` / `GAP-PROF-03`)

*No DSP constants are modified or selected in R5. Final canonical bounds may be chosen ONLY after T0 empirical evidence is collected and reviewed.*

| Instrument | Module Constant (`src/instruments/*.js`) | Assessment Contract (`src/core/assessment-contracts.js`) | Owner Role | Prerequisite Evidence |
|---|---|---|---|---|
| **Ukulele** (`PROF-UKULELE`) | `src/instruments/ukulele.js:107-108` (`minHz: 185, maxHz: 1050`) | `src/core/assessment-contracts.js:195` (`minHz: 145, maxHz: 720`) | Architect & Audio Engineering | T0 sweeps `145–1050 Hz` incl. Low-G (`196 Hz`) & upper frets across 6-device cohort |
| **Guitar** (`PROF-GUITAR`) | `src/instruments/guitar.js:96-97` (`minHz: 70, maxHz: 1200`) | `src/core/assessment-contracts.js:212` (`minHz: 70, maxHz: 1100`) | Architect & Audio Engineering | T0 sweeps `70–1200 Hz` across acoustic & clean-electric guitars |
| **Bass** (`PROF-BASS`) | `src/instruments/bass.js:77-78` (`minHz: 38, maxHz: 420`) | `src/core/assessment-contracts.js:248` (`minHz: 36, maxHz: 420`) | Architect & Audio Engineering | T0 sweeps `36–420 Hz` incl. open `E1 (41.20 Hz)` & consumer phone low-end roll-off |
| **Harmonica** (`PROF-HARMONICA`) | `src/instruments/harmonica.js:11-20` (`HARMONICA_SCALE_MAP` `C4–C5` — `TR-01`) | `src/core/assessment-contracts.js:331-337` (`C5–C6`) | Architect & Audio Engineering | Physical 10-hole C Richter harp capture verifying `Hole 4 Blow = C5 (523.25 Hz)` |
