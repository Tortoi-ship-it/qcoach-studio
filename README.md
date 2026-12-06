# QCoach Studio — Six-Instrument Conservatory Coach & Worship Songbook



> **Current project status (6 December 2026):** Latest technically accepted implementation level is M6.3.1.1 (including M6.1 and M6.2). The controlling development plan is [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) Revision 2.0; [ROADMAP.md](ROADMAP.md) summarises the agreed sequence, including the M3 assessment/song-bank audit, M6.7–M6.9 governance and rights workstreams, M6.4–M6.6 analytics, and M7 readiness. Owner UAT remains deferred. Technical acceptance does not imply GitHub source equivalence, UAT approval, live Supabase activation, merge, deployment, or release.

**Live App:** [https://tortoi-ship-it.github.io/qcoach-studio/](https://tortoi-ship-it.github.io/qcoach-studio/)  
**Release:** `QCoach v7.5.5` (`v7.5.5-m5` / **M5.5.4** Focused Musician UX & Coach Presence, `7.5.5-m5.5.4`, built on architect-accepted `M5.5.3 R1.2` [lineage: `M5.5.3 R1.1`, `M5.5.2 R1.2`, `M5.5.1 R1.1`]) — Publication Status: **NOT AUTHORISED** (Architect Review Candidate)
**Candidate Workstream:** `Stage Visual Reconstruction V1` (Correction 01 — controlled, unnumbered workstream on accepted Visual Fidelity V1 Correction 01 / M5.5.4 R1.3 baseline) — **NOT ARCHITECT-ACCEPTED · NOT OWNER-APPROVED · NOT AUTHORISED FOR PUBLICATION**

---

## Our Purpose & Foundation

QCoach Studio is built on a simple, deeply held conviction: **music and musical instruments exist at their heart to praise, worship, and glorify God — Jesus Christ, the Savior of the world.**

Every feature in this app — from chord diagrams and strumming grooves to the Conservatory Coach and Songbook — exists to serve that purpose: helping players of every level grow in musical excellence so their playing can be offered in worship, gratitude, and joy.

---

## Current accepted implementation and repository status

The accepted implementation reference is M6.3.1.1. The repository contains M6.1, M6.2 and M6.3 implementation and regression-test paths. The current `main` HEAD recorded during the 6 December 2026 status check is `a608240f591d30ddcdf37d64d76b1cc078debaec`. A complete byte-for-byte comparison of every repository file against the accepted M6.3.1.1 archive has not been independently established; do not infer that from file presence alone.

## Project Development Plan

The authoritative unified development plan is maintained in [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) (Revision 2.0). The concise milestone sequence is in [ROADMAP.md](ROADMAP.md).


## Key Features
- **Focused Musician UX & Integrated Voice + Text Coach (`M5.5.4` — Candidate):**
  - **Stage-Only Control Ownership:** Beat/pattern cues and the Play/Pause-only transport dock live strictly inside Stage (`#viewStage`) and are hidden and `inert` on Learn, Songs, and Tuner. Restart, manual BPM `+/-`, BPM readout, speed presets, and Auto-Ramp are removed from active Stage (manual Tempo remains in Settings).
  - **Calm Focused Stage:** Quiet corner musical task title, dominant current chord/note + Up Next + notation/fingering + lyrics/bar timeline + melody contour, contextual `YouTube Sync` and `Wait for Me`, and completion-only `Done` / `Next` actions.
  - **Simplified Learn Workspace:** Single recommended next action with concise drill progress (`0 / 48`), plain **Lessons** / **Practice** labels, consolidated **Your progress** disclosure, and zero plan/instrument/routine-sync clutter on the hero.
  - **Integrated Primary Teacher (Voice + Text Default):** Consistent `QCoach` teacher across Learn and Stage backed by QCoach-owned `src/core/coach-speech.js` (`voice_text` default, `voice_only`, `text_only`; guest-local and account-scoped isolation; exact caption/speech parity; no page-load autoplay; active-playing speech suppression; graceful text fallback).
  - **Clean Shared Header & Friendly Settings:** Shared header shows `QCoach`, safe learner display name (`Guest` / `Learner` / trusted non-email profile name — never email), and selected practice level (`Beginner` / `Intermediate` / `Advanced`, preserving internal `expert`). Settings displays central `QCoach v7.5.5` + `Settings & Configuration`.
  - **Songs & Tuner:** Songs keeps search primary with a collapsed `Filters` disclosure; Tuner preserves its clean workflow and layout free of global practice controls.
- **Universal Stage & Activity Architecture (`M5.5.2 R1.2` — Accepted):** Shared Stage shell (`src/stage/`), 6-instrument × 4-activity renderer adapters, immutable origin binding, account-scoped Interrupt/Resume, and Stage-owned mic cleanup.
- **Design System & Four-Mode Appearance (`M5.5.1 R1.1` — Accepted):** Semantic `--qc-*` tokens across **System**, **Light**, **Dark**, and **Bright** themes.
- **Six-Instrument Conservatory Coach (Grade 1–8) & Offline-First PWA:** Equal first-class support for **Ukulele**, **Guitar**, **Piano**, **Bass**, **Harmonica**, and **Harmonium** with Service Worker cache key `qcoach-studio-v7-5-5-m5-6-r1` (retiring older `qcoach-studio-*` caches safely; lineage includes `qcoach-studio-v7-5-5-m5-6-r1` and `qcoach-studio-v7-5-5-m5-5-3`).

---

## Project Layout

- `index.html` — Application shell, local `.sr-only` utility, semantic design tokens, zero-flash theme bootstrap, M5.5.4 shared header, Stage-owned transport, focused Stage, simplified Learn, Songs, Tuner, and Settings drawer.
- `src/core/` — Shared modules including `config.js` (`displayVersion: '7.5.5'`), `navigation.js` (Stage-only control ownership), `coach-speech.js` (M5.5.4 Voice + Text adapter & safe display-name/level helpers), `dashboard.js`, `achievement-ui.js`, and all M0–M5 engines.
- `src/stage/` — Accepted M5.5.2 R1.2 Universal Stage shell and renderers.
- `src/instruments/` — Six instrument modules (`ukulele`, `guitar`, `piano`, `bass`, `harmonica`, `harmonium`).
- `sw.js` — Offline PWA service worker (`qcoach-studio-v7-5-5-m5-6-r1`).
- `tests/` — Automated M0 through M5.5.4 test suites (`39` test files / `94` Node test runs, including `m5_5_4_focused_musician_ux_and_coach_presence.test.js`, `visual_fidelity_v1.test.js`, and `visual_fidelity_v1_correction_01.test.js`).
- `M5_5_4_CHANGE_INVENTORY.md` — Current M5.5.4 source delta reconciled against the accepted M5.5.3 R1.2 GitHub UAT baseline (historical `M5_5_3_R1_2_CHANGE_INVENTORY.md`, `M5_5_3_R1_1_CHANGE_INVENTORY.md`, and `FILE_CHANGE_INVENTORY.md` retained for lineage).

---

## Running Automated Verification Locally

```bash
python3 scripts/validate_and_build_packs.py --check
python3 scripts/check_syntax_and_secrets.py
node --test tests/m5_5_4_focused_musician_ux_and_coach_presence.test.js
node --test tests/*.test.js
sha256sum -c CHECKSUMS_SHA256.txt
```

Publication is **NOT AUTHORISED** until independent architect review and owner approval.

---

## M5.5.4 R1.1 — UX Completion & Valid Stage Verification (Pending Architect Review)

- **Product display version:** `QCoach v7.5.5`
- **Internal revision / SW cache:** `M5.5.4 R1.1` / `qcoach-studio-v7-5-5-m5-5-4-r1-1`
- **Key fixes:** Real Learn/Songs-to-Stage activity launch wiring & fallback CSS specificity (`F-01`), Learn primary-surface simplification & plain language (`F-02`), contextual Voice + Text teacher lifecycle integration (`F-03`), conditional Stage `Up Next Diagram` hiding & clean HTTPS secure-origin visual evidence (`F-04`).
- **Manual Owner GitHub Upload (only after independent architect acceptance):**
  1. Download and unzip `QCoach_Studio_v7.5.5_M5.5.4_R1_1_UX_Completion_and_Valid_Stage_Verification.zip` on your computer.
  2. Open your `Tortoi-ship-it/qcoach-studio` repository on GitHub in your browser on the `main` branch.
  3. Click **Add file → Upload files**, drag all extracted source files and folders (`index.html`, `sw.js`, `manifest.webmanifest`, `src/`, `packs/`, `icons/`, `scripts/`, `tests/`, `supabase/`, `docs/`) into the upload box, enter a short commit message (e.g. `M5.5.4 R1.1 UX completion`), and click **Commit changes**.

---

## M5.5.4 R1.2 — Final Stage & Language Polish (Pending Architect Review)

- **Product display version:** `QCoach v7.5.5`
- **Internal revision / SW cache:** `M5.5.4 R1.2` / `qcoach-studio-v7-5-5-m5-5-4-r1-2`
- **Key polish:** Permanently hidden legacy Stage assessment banner (`R12-01`), single canonical Stage title with compact Bar readout (`R12-02`), plain learner-facing Learn/Coach copy (`Start Here`, `Steady Down-Strumming`, `R12-03`), and accurate DOM-presence vs rendered-visibility evidence sidecars (`R12-04`).

---

## M5.5.4 R1.3 — Single Stage Heading Correction (TECHNICALLY ACCEPTED — 2026-12-03)

- **Product display version:** `QCoach v7.5.5`
- **Internal revision / SW cache:** `M5.5.4 R1.3` / `qcoach-studio-v7-5-5-m5-5-4-r1-3`
- **Architect decision:** Technically accepted by independent architect on 2026-12-03 after the original R13-05 same-session lifecycle and R13-09 long-title mobile evidence gaps were closed by the Visual Fidelity V1 Correction 01 return. Owner UAT remains pending; publication is not authorised until owner approval.
- **Key fix:** Ensures `#qcStageShellTitle` is the sole visible Stage task/song title and `#stageSongContextMeta` holds the sole visible `Bar n/total` readout, while `#activeSectionBadge` renders only genuinely distinct song section names (e.g. `Chorus 1`) or stays cleanly hidden.

---

## Visual Fidelity V1 (`QCOACH-VISUAL-FIDELITY-V1` — TECHNICALLY ACCEPTED; OWNER UAT PENDING)

- **Status:** Technically accepted by the independent architect on 2026-12-03, including Correction 01. Owner UAT and owner publication approval remain outstanding. Production-authenticated/data-writing UAT is restricted pending an explicitly approved isolated staging environment.
- **Display Version:** `7.5.5` (unchanged) | **Service Worker Cache Key:** `qcoach-studio-v7-5-5-m5-6-r1`
- **Global Theme System:** Semantic `--qc-*` palettes mapped to the artist's three visual families (`dark` → Artist Dark, `light` → Artist Medium, `bright` → Artist Bright, `system` → OS-reactive Dark/Light) with WCAG 2.2 AA contrast.
- **Shared Responsive Shell:** Single adaptive `<nav id="qcPrimaryNav">` rendering as a 4-destination bottom dock on portrait (`< 768px`) and a compact horizontal header strip on tablet/desktop (`>= 768px`).
- **Four Principal Destinations:**
  - **Learn:** Welcoming greeting, canonical next-action hero with six locally bundled warm sketch-style SVG instrument illustrations (`assets/illustrations/*.svg`), truthful progress card, six subordinate shortcut tiles, readiness bar, and QCoach teacher note.
  - **Songs:** Prominent search, `All Songs / Favourites / Recent` segmented views, Browse by Language cards, deterministic level-matched recommendations, and client-local account/guest-isolated Favourites and Recently Played history (capped at 20 unique IDs, genuine play starts only; no cross-device cloud sync).
  - **Stage:** Compact segmented view strip (`Chords / Bars / Strum / Melody / YouTube`), owner-authorised four-chord rolling-window / final-four progression strip using instrument-specific diagrams for all six instruments, strumming pattern card, and R1.3 single-title / single-bar-readout invariants preserved.
  - **Tuner:** Illustrated dropdown restricted strictly to supported chromatic string instruments (**Ukulele**, **Guitar**, **Bass**), central gauge, target-string reference rows, and contextual Ukulele High-G / Low-G presets (no decorative Custom tuning editor).
- **Reports & Evidence:** See `VISUAL_FIDELITY_V1_IMPLEMENTATION_REPORT.md`, `VISUAL_FIDELITY_V1_CHANGE_INVENTORY.md`, `VISUAL_FIDELITY_V1_ACCEPTANCE_TRACEABILITY.md`, `VISUAL_FIDELITY_V1_QA_REPORT.md`, `VISUAL_FIDELITY_V1_KNOWN_LIMITATIONS.md`, `VISUAL_FIDELITY_V1_RELEASE_MANIFEST.md`, `VISUAL_FIDELITY_V1_RAW_TEST_LOG.txt`, `VISUAL_FIDELITY_V1_VISUAL_EVIDENCE/`, and `R13_GATE_SUPPLEMENTAL_EVIDENCE/`.

---

## Visual Fidelity V1 — Correction 01 (`QCOACH-VISUAL-FIDELITY-V1-CORRECTION-01` — TECHNICALLY ACCEPTED; OWNER UAT PENDING)

- **Status:** Narrow corrective return technically accepted by the independent architect on 2026-12-03. C01, C02 and C03 are closed. M5.5.4 R1.3 is technically accepted. Owner UAT and owner publication approval remain outstanding.
- **Closed Findings (`ARCHITECT_REVIEW_FINDINGS.md`):**
  - **C01:** Wait for Me uses canonical `state.waitModeEnabled` exclusively; dock proxy delegates once to `#btnToggleWaitMode`; genuine song Recent recording is centralized on the real `OFF → ON` transition only.
  - **C02:** Removed `truncate` / `ellipsis` / `nowrap` on `#qcStageShellTitle` and `.qc-stage-shell-title` so full long titles wrap legibly across lines at `360×800` and `390×844` with zero clipping, overlap, or horizontal overflow.
  - **C03:** Added runnable zero-dependency same-session Chromium CDP verification script (`python3 scripts/verify_r13_same_session_and_c01_c02.py`) capturing continuous-session 5-step R13-05 and mobile R13-09 supplemental evidence under `R13_GATE_SUPPLEMENTAL_EVIDENCE/`.
- **Reports & Logs:** See `VISUAL_FIDELITY_V1_CORRECTION_01_*` reports, `tests/visual_fidelity_v1_correction_01.test.js`, and `ARCHITECT_ACCEPTANCE_RECORD_2026-12-03.md`.
