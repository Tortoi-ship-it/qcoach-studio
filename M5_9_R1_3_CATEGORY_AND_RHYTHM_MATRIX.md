# QCoach Studio — M5.9 R1.3 Six-Instrument Category, Triads & Rhythm Mapping Matrix

## 1. Instrument × Skill Gym Category Coverage Matrix
| Instrument | `chords` | `transitions` | `strumming` (Display Label) | `warmup` | `scales` | `earkeys` | `songs` | `triads` (Reviewed Allowlist) |
| :--- | :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **Ukulele** | 8 | 10 | 14 (Strumming) | 5 | 8 | 6 | 9 | Not shown (0) |
| **Guitar** | 10 | 10 | 14 (Strumming) | 5 | 8 | 6 | 9 | Not shown (0) |
| **Piano** | 8 | 10 | 14 (Rhythm & Groove) | 5 | 8 | 6 | 9 | **6 drills** |
| **Bass** | 8 | 10 | 14 (Plucking & Groove) | 5 | 8 | 6 | 9 | Not shown (0) |
| **Harmonica** | 8 | 10 | 14 (Rhythm & Groove) | 5 | 8 | 6 | 9 | Not shown (0) |
| **Harmonium** | 8 | 10 | 14 (Rhythm & Groove) | 5 | 8 | 6 | 9 | **6 drills** |

## 2. Reviewed Triads Classification List & Rationale
- **Included for Piano & Harmonium only (`TRIAD_DRILL_ALLOWLIST_BY_INSTRUMENT`):**
  1. `drill-ch-c` — C Major Triad (C–E–G)
  2. `drill-ch-am` — A Minor Triad (A–C–E)
  3. `drill-ch-f` — F Major Triad (F–A–C)
  4. `drill-ch-g` — G Major Triad (G–B–D)
  5. `drill-ch-dm` — D Minor & E Minor Triads
  6. `drill-wu-buzz` — Broken-Triad Evenness Check
- **Excluded (Zero False Positives):** `drill-ek-ear-triads` (*"I–IV–V–vi Worship Cadence Fluency"*) is an ear-training cadence drill across all 6 instruments, not a triad voicing drill, and is deliberately excluded so Ukulele, Guitar, Bass, and Harmonica do not falsely expose a Triads category.

## 3. Meter & Pattern Catalogue Mapping (`src/stage/rhythm-grid.js`)
- **4/4 Eighth-Note Patterns (8 slots → `1 & 2 & 3 & 4 &`):** `island`/`isl4`, `folk4`/`flk4`, `down4`/`dn4`, `shuffle4`, `calypso4`/`bal4`, `syn4`, `ich4`, `chk4`, `drv4`, `keh4`, `arpeggio4`/`arp4`, `trv4`, `rif4`, `wlk4`, `srf4`.
- **3/4 Eighth-Note Patterns (6 slots → `1 & 2 & 3 &`):** `waltz3`/`wlz3`, `gentle3`/`dn3`, `wch3`, `arpeggio3`/`arp3`, `rif3`.
- **6/8 Compound Meter Patterns (6 pulses → `1 2 3 4 5 6`, compound beats on 1 & 4):** `rolling68`/`rol6`, `ballad68`, `dn6`, `arp6`, `dad6`.
