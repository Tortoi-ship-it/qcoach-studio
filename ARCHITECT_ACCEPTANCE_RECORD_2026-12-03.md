# QCoach Studio — Independent Architect Acceptance Record

**Decision date:** 2026-12-03  
**Accepted candidate:** `QCoach_Studio_Visual_Fidelity_V1_Correction_01_Complete_Return.zip`  
**Candidate SHA-256:** `78977620fd799602fa939d542dd58c6f02a95bbf011eb7dc98afff60ba48c1e9`  
**Working baseline:** `QCoach_Studio_Visual_Fidelity_V1_Complete_Return.zip`  
**Working baseline SHA-256:** `e3163d5d24d7c5a60e9109bf611bb8d4f36e171bf066b3338adf4014dcd8a773`  
**Governing Visual Fidelity brief:** V2.2  
**Display version:** `7.5.5`  
**Service worker cache key:** `qcoach-studio-v7-5-5-m5-5-4-r1-3-1`

## 1. Architect decision

**TECHNICAL ACCEPTANCE GRANTED** for:

- M5.5.4 R1.3 — Single Stage Heading Correction.
- QCOACH-VISUAL-FIDELITY-V1.
- QCOACH-VISUAL-FIDELITY-V1-CORRECTION-01.

This is technical/source acceptance only. It is not owner UAT, production approval, GitHub publication, deployment approval, or authorisation for production data writes.

## 2. Corrective findings closed

### C01 — Wait for Me canonical state and Recent recording

- Stage dock reads canonical `state.waitModeEnabled`.
- Dock proxy delegates exactly once to `#btnToggleWaitMode`.
- Label and `aria-pressed` follow the canonical state.
- Genuine song Recent recording occurs once on OFF → ON and does not occur on ON → OFF, non-song activity, song selection, startup, or rerender.
- Independently executed Chromium/CDP verification passed.

### C02 / R13-09 — Complete mobile Stage title

- Removed title ellipsis, nowrap and clipping constraints.
- Full long title wraps on mobile at 360×800 and 390×844.
- Browser evidence confirms a single visible bar readout, no title clipping/overlap and no horizontal page overflow.
- Additional independent data-path check changed an actual song model title, selected it through `selectSongById()`, and confirmed `getCurrentSong()` and `#qcStageShellTitle` carried the complete title through the normal render path. The canonical title wrapped to two lines at 360 px; one bar readout remained visible with no horizontal overflow.

### C03 / R13-05 — Same-session Stage lifecycle

- A fresh independent run (`vf-c01-20261203T141109Z-a0decd7b`) of the runnable Python 3 + Chromium/CDP verification script exercised one browser page, one active Stage DOM/title node and one continuous session.
- Five steps passed: song launch, bar advance, section update, rerender, and song-to-guided-activity switch.
- Every step retained exactly one visible `Bar n/total` readout; the section badge changed only when distinct and hid on activity switch.
- Existing R1.3 browser evidence covers guided lesson, weak-spot drill, equal-title song section, distinct song section, and all six instruments.

## 3. Independent verification results

| Check | Independent result |
|---|---:|
| ZIP integrity | Passed |
| Candidate checksum manifest | All entries passed |
| Working-baseline SHA-256 | Exact match |
| Pre-existing files changed vs baseline | `index.html`, `README.md` only |
| Pre-existing files deleted | 0 |
| Newly added files | 25 (tests, browser verifier, reports and evidence) |
| Protected Stage/instrument/pack/Supabase/core boundaries | No changes found |
| Pack/syllabus validation | 6 syllabi, 6 song packs, 216 unique songs, 0 errors |
| Syntax validation | 0 errors |
| Secret scan | 0 findings |
| Full Node test suite | 94/94 passed, 0 failed, 0 skipped |
| Fresh Chromium/CDP C01/C02/C03 run | All checks passed |

## 4. Non-blocking visual observation

Some compact Stage screenshots show the song/activity title and `Bar n/total` with very little visual separation on a single line. The elements do not overlap and the required canonical title/bar invariants pass. This is recorded as a minor presentation-polish opportunity, not an acceptance blocker.

## 5. UAT and publication constraints

- The repository owner must manually upload and commit the supplied clean GitHub UAT ZIP. No GitHub write or deployment was performed by the architect.
- The production Supabase project URL `https://ismsbmehuzzgypdovawu.supabase.co` remains hardcoded in the current source configuration. Automated browser verification blocked Supabase/external network traffic; no authenticated production calls, migrations or production data writes were made. The independent C01/C02/C03 screenshots and JSON sidecars from run `vf-c01-20261203T141109Z-a0decd7b` are included under `R13_GATE_SUPPLEMENTAL_EVIDENCE/`.
- Do not conduct authenticated or data-writing UAT against production until the owner explicitly approves the environment and data plan. Prefer a verified isolated staging project; the historical staging reference is not itself proof of readiness.
- After the owner uploads the package, the owner should provide the resulting `main` commit SHA and GitHub Pages URL. The architect will inspect repository source and deployed preview against this accepted candidate.
- Owner UAT begins when the owner is ready.

## 6. Scope and governance

This acceptance does not resolve the separate roadmap numbering conflict between Charter M6/M7 and the proposed M5.6/M5.7/M5.8 coach sequence. No milestone has been silently renumbered and no future milestone is authorised by this record.
