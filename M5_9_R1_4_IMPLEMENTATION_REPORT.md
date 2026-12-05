# QCoach Studio — M5.9 R1.4 Implementation Report

- **Date:** 5 December 2026
- **Milestone:** M5.9 R1.4 (Learn IA Distinction, Non-Responsive Navigation Fix & Dedicated Challenges Secondary Screen)
- **Status:** **For Independent Review and Owner UAT** (not architect-accepted, not UAT-passed; no GitHub commit/push/deployment performed)
- **Source Baseline:** M5.9 R1.3.1 (`QCoach_Studio_M5_9_R1_3_1_Return_2026-12-05.zip`, SHA-256 `71a8b3208d08cbb2889e5271919d090114ba75f1eede065d4c032a569f18ff31`; GitHub `main` @ `643a83d205950ef66d7749c35881164e9d95bf33`)
- **Display Version:** `7.5.5` (unchanged)
- **Service Worker Cache Key:** `qcoach-studio-v7-5-5-m5-9-r1-4`

## 1. Root Cause & Fix for Non-Responsive Guided Path / Skill Gym Navigation
- **Root Cause Identified:**
  1. `[data-learn-shortcut]` tiles in `index.html` relied on a one-time per-element `.forEach()` listener binding instead of delegated `document` click handling with `ev.target.closest('[data-learn-shortcut]')`, and ignored the `{ ok }` return value of `openSecondaryScreen(...)` (which silently failed when a stale SW served an older `secondary-screens.js` without `guided-path`/`skill-gym` registered).
  2. `.qc-sec-host` used `z-index: 60` without explicit `pointer-events: auto`, and `renderSkillGymHtml` rendered `id="qcSecondaryHeading"` instead of `id="qcSecondaryScreenHeading"` (referenced by `aria-labelledby`).
  3. Launching a Guided Path lesson did not record return context for returning from Stage back to Guided Path.
- **Fixes Implemented:**
  - Replaced per-element tile bindings with a resilient delegated `document.addEventListener('click', ...)` handler using `ev.target.closest('[data-learn-shortcut]')`, verifying `res && res.ok`, and adding `touch-action: manipulation` on shortcut tiles.
  - Added rapid double-tap idempotency guard in `openSecondaryScreen()`, raised `.qc-sec-host` to `z-index: 90; pointer-events: auto;`, aligned heading IDs, and added `consumeLastGuidedPathReturn()` so Stage Back returns cleanly to Guided Path.

## 2. Learn Information Architecture & Dedicated Challenges (`src/core/challenges.js`, `src/core/secondary-screens.js`, `index.html`)
- **Four Distinct Concepts:** Guided Practice stays the default coach-led Learn hero experience (no redundant standalone Guided Practice button on Learn); **Guided Path**, **Skill Gym**, and **Challenges** are three clear, tappable secondary destinations on Learn; primary navigation remains strictly four tabs (`Learn`, `Songs`, `Stage`, `Tuner`).
- **Challenges Secondary Screen (`challenges`):**
  - Distinct flow: **Index → Detail/Instructions (`ready`) → Explicit Start (`in_progress`) → Result (`completed`) / Cancel (`cancelled`)**, with monotonic `attemptId` rejecting duplicate starts and stale/post-cancel callbacks.
  - **60-Second Chord Play:** Real monotonic 60-second timer, observed chord prompt responses across all 6 instruments.
  - **Rhythm Challenge:** Canonical `QCoach.rhythmGrid` timing, gated strictly to Ukulele, Guitar, and Bass (explicit unavailable state on Piano, Harmonium, Harmonica).
  - **Skill Challenge:** Bounded challenge lifecycle wrapping a real active-instrument drill from the syllabus.
  - **Sight Reading Challenge:** Gated strictly to Piano (Treble/Grand Staff) and Bass (Bass Clef); explicit unavailable state on Ukulele, Guitar, Harmonica, and Harmonium.
  - Zero new `localStorage`/`IndexedDB` keys, zero DB writes, zero leaderboards/sharing, zero fabricated scores.

## 3. Verification & Evidence
- **Baseline Tests (before edits):** `182 passed, 0 failed, 0 skipped` (`M5_9_R1_4_BASELINE_RAW_TEST_LOG.txt`).
- **Full Regression + Focused R1.4 Suite:** `node --test tests/*.test.js` -> **186 passed, 0 failed, 0 skipped** (`M5_9_R1_4_RAW_TEST_LOG.txt`, including `tests/m5_9_r1_4_challenges_and_nav.test.js`).
- **Live Headless Chromium Verification (`scripts/verify_m5_9_r1_4_browser.py`):** Real coordinate taps (`Input.dispatchMouseEvent`) verified Guided Path, Skill Gym, and Challenges across `360×800`, `390×844`, `1024×768`, and `1440×900` in Bright, Dark, and Light themes with 0 console errors, 0 exceptions, and 6 screenshots under `M5_9_R1_4_BROWSER_EVIDENCE/`.
- **Stage Exit Auto-Pause & Rhythm Regression:** R1.3.1 Stage Exit Auto-Pause verified for opening Challenges from Stage; R1.3 rhythm grid and all 8 original M5.9 secondary screens preserved.
- **Protected Modules:** `src/coach/qa-engine.js`, `src/coach/guided-practice.js`, `src/coach/longitudinal-engine.js`, and all Supabase schemas untouched.
