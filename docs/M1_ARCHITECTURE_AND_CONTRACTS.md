# QCoach Studio — M1 Architecture Map & Data Contracts

**Milestone:** M1 — Application Architecture and Six-Instrument Foundation  
**Version:** v7.1.0-m1  
**Baseline:** `qcoach_studio_v7_0_5_m0_live_ready.zip` (SHA-256: `bfa38163faab69c709f65f2e5d6c63ba9cba12a183b9a6ca129632fcfe36572c`)  
**Date:** 2026-12-01  

---

## 1. Architecture Before vs. After (M1.1)

### Before M1 (v7.0.5 M0 Baseline)
- **Single monolithic script:** ~17,640 lines of inline JavaScript inside `index.html` combining configuration, state, storage, auth, navigation, content loading, audio synthesis, pitch detection, and all six instruments' definitions.
- **Scattered instrument logic:** Ukulele, Guitar, Piano, Bass, Harmonica, and Harmonium chord libraries, tunings, placement stages, exam pools, and stage-sync profiles were interleaved across lines 2183–14320. Harmonium lacked an explicit entry in `QCOACH_EXAM_POOLS_BY_INSTRUMENT`.
- **Instrument-switch leakage risks:** Switching instruments did not clear transient drill/plan/exam state (`pendingPlanContext`, `activeDrillMeta`, `smartDrillActive`, `qcoachLastExamSongByDrill`), and async syllabus fetches lacked a request-sequence guard against rapid switching.
- **Duplicate PWA manifest:** `index.html` declared `<link rel="manifest" href="./manifest.webmanifest" />` and also injected a second stale `data:application/manifest+json` link at boot.

### After M1 (v7.1.0-m1 Modular Architecture)
- **Zero-build-pipeline dual-environment JS modules** under `src/` loaded via relative `<script src="./src/...">` tags (compatible with GitHub Pages subpaths, offline PWA Service Worker, local `file://`, and Node.js `require()` testing).
- **Clear separation of shared core vs. six first-class instrument modules:**
  - `src/core/` — 11 focused shared foundation modules.
  - `src/instruments/` — 1 instrument registry + 6 equal instrument modules + 1 registration entrypoint.
  - `src/app/` — 1 application shell bootstrapper.
- **Backward-compatible global facade:** `index.html` retains compatibility aliases (`CHORD_LIBRARY`, `GUITAR_CHORD_LIBRARY`, `QCOACH_EXAM_POOLS_BY_INSTRUMENT`, etc.) backed directly by `window.QCoach.*`, preserving all existing learner journeys and all 16 M0 regression tests without a rewrite.

---

## 2. Module Structure & Responsibilities (M1.2 & M1.3)

### Core Application Foundation (`src/core/`)
| Module | Responsibility |
|---|---|
| `src/core/config.js` | Non-secret app metadata (`APP_META`), storage key constants (`STORAGE_KEYS`), public Supabase defaults (`SUPABASE_PUBLIC_DEFAULTS`), content paths, pitch classes, and enharmonic map. |
| `src/core/diagnostics.js` | Bounded 120-entry diagnostic ring buffer, secret-redacting log sanitizer, `safeRun()` helper, and global `error`/`unhandledrejection` handlers. |
| `src/core/date-utils.js` | Local calendar-day helpers (`getLocalDateKey`, `getPreviousLocalDateKey`) preventing UTC/DST boundary bugs. |
| `src/core/contracts.js` | Runtime schema validators for all 8 M1.4 data contracts (instrument metadata, syllabus, units, drills, songs/packs, scorecards, progress scope, asset refs). |
| `src/core/storage.js` | Single source of truth for guest/account and six-instrument storage key scoping (`qcoach_u_<uid>_<inst>_*`), account-scoped streaks, legacy guest-only migration, and scorecards map. |
| `src/core/state.js` | Shared state binding, lightweight pub/sub event bus (`on`/`off`/`emit`), and `resetTransientInstrumentSession()` to prevent state leakage on instrument/account switch. |
| `src/core/navigation.js` | Top-level screen coordinator (`stage`, `songbook`, `learn`, `tuner`) with view toggling, active tab styling, and audio/mic handoff hooks. |
| `src/core/supabase-auth.js` | Fail-closed volatile admin role state (`resetVerifiedAdminState`, `setVerifiedCloudRole`, `isCurrentUserAdmin`), user switch reset, and browser config guard rejecting `sb_secret_*`. |
| `src/core/practice-session.js` | Practice-session lifecycle: pending daily-plan context tracking, completion-only streak increments, and drill scorecard persistence honoring `server_verified` protection. |
| `src/core/content-loader.js` | Race-safe syllabus loader (request sequence token prevents stale async fetches from overwriting after rapid instrument switching), contract validation before render, and embedded offline fallback. |
| `src/core/ui-components.js` | Shared UI primitives (`escapeHtml`, instrument selector button state sync). |

### Instrument Registry & Six Instrument Modules (`src/instruments/`)
| Module | Family | Playing Model | Notation Model | Key Capabilities |
|---|---|---|---|---|
| `src/instruments/registry.js` | Registry | — | — | Registration, contract validation, canonical discovery, active selection, safe switching (clears transient state), exam pool lookup, legacy compatibility maps. |
| `src/instruments/ukulele.js` | `fretted` | `strum_pick_reentrant` | `chord_diagram_and_tab` | G4-C4-E4-A4 + Low-G tuner, 21 open + 14 high chords, scale wires, TAB patterns, 4 placement stages, 9 exam pools. |
| `src/instruments/guitar.js` | `fretted` | `strum_pick_6string` | `chord_diagram_capo_and_tab` | E2-A2-D3-G3-B3-E4 tuner, 25 chords, capo support, scale wires, TAB patterns, 4 placement stages, guitar exam pools. |
| `src/instruments/piano.js` | `keyboard` | `two_hand_keyboard_sustain` | `keyboard_western_and_staff` | C2-C6 range, LH root/fifth + RH triad voicing generator, ballad sustain pad vs rhythmic comping stage sync, 4 placement stages, piano exam pools. |
| `src/instruments/bass.js` | `fretted` | `pocket_root_fifth_bass` | `bass_clef_and_root_tab` | E1-A1-D2-G2 tuner, 12-key root/fifth/octave positions, Pocket vs Walk-Up stage sync, bass clef support, 4 placement stages, bass exam pools. |
| `src/instruments/harmonica.js` | `wind` | `diatonic_blow_draw_reed` | `blow_draw_hole_tab` | C4-C7 diatonic key of C, blow `+` / draw `-` scale & chord maps, vocal-aware Breathe & Listen vs Fill stage sync, 4 placement stages, harmonica exam pools. |
| `src/instruments/harmonium.js` | `keyboard` | `bellows_sargam_keyboard` | `keyboard_sargam_western` | C3-C6 range, movable-Sa Sargam + Western notation, LH bellows pad vs Bhajan/Worship comping stage sync, 4 placement stages, dedicated harmonium exam pools. |
| `src/instruments/index.js` | Entrypoint | — | — | Registers all 6 instruments in canonical order into `QCoach.instruments`. |

### Application Shell (`src/app/`)
| Module | Responsibility |
|---|---|
| `src/app/bootstrap.js` | Verifies all 12 core namespaces and all 6 instruments at startup, installs global error handlers, and registers `./sw.js` cleanly without duplicate manifest injection. |

---

## 3. Content & Data Contracts (M1.4)

All contracts are enforced at runtime by `src/core/contracts.js` without renaming existing identifiers or breaking existing learner data:

1. **Instrument Metadata:** `{ id, label, status ('active'|'planned'), tuning: string[>=2], minHz < maxHz, syllabusUrl ('./packs/...'), family ('fretted'|'keyboard'|'wind') }`.
2. **Syllabus & Learning Paths:** `{ drillLibrary: Record<paneKey, Drill[]>, guidedUnits: GuidedUnit[], rankThresholds? }`. Every `lessonId` and `testOutId` in `guidedUnits` must resolve in `drillLibrary`.
3. **Grade, Unit & Lesson:** `{ unit: number >= 0, title: string, lessonIds: string[>=1], testOutId?: string }`.
4. **Exercise / Drill Definition:** `{ id: string, title: string, bpm?: 20..260, ... }`.
5. **Song & Content-Pack References:** Pack manifest `{ packs: [{ id, url: './packs/...' }] }`; song records `{ id: string, title: string, sections?: Array, chords?: Array }`.
6. **Practice-Session Results (Scorecard):** `{ drill_id: string, best_score: 0..100, verification_status: 'client_reported' | 'server_verified' }`. Browser clients write only `client_reported` and never overwrite `server_verified`.
7. **Learner Progress Scope:** `{ accountId: string, instrumentId: string }` mapped deterministically to `qcoach_u_<accountId>_<instrumentSuffix>*` (with account-scoped streaks `qcoach_acct_<accountId>_streak_*` shared across all 6 instruments).
8. **Asset & Audio References:** Must be relative (`./...`) for GitHub Pages subpath compatibility; leading `/` and `javascript:` URIs are rejected.

---

## 4. Staged Migration Roadmap Beyond M1

- **Completed in M1:** Core foundation modules, six-instrument registry & modules, data contract validation, race-safe syllabus loader, clean instrument-switch state reset, PWA precaching of all modules, and M1 automated test suite.
- **Deferred to later milestones (out of scope for M1):** Audio DSP/tuner extraction (M3), onboarding/entitlement UX (M2), adaptive practice engine (M4), gamification expansion (M5), analytics dashboards (M6), and Capacitor native packaging (M7).
