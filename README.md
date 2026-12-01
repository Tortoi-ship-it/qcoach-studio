# QCoach Studio — Six-Instrument Conservatory Coach & Worship Songbook

**Live App:** [https://tortoi-ship-it.github.io/qcoach-studio/](https://tortoi-ship-it.github.io/qcoach-studio/)  
**Release:** v7.2.3-m2 (Milestone 2 — UX, Onboarding, Six-Instrument Progress Migration & Server-Authoritative Entitlements — Targeted Remediation)

---

## Our Purpose & Foundation

QCoach Studio is built on a simple, deeply held conviction: **music and musical instruments exist at their heart to praise, worship, and glorify God — Jesus Christ, the Savior of the world.**

Every feature in this app — from chord diagrams and strumming grooves to the Conservatory Coach and Songbook — exists to serve that purpose: helping players of every level grow in musical excellence so their playing can be offered in worship, gratitude, and joy.

### Musical Character & Songbook Ethos
- **Contemporary at heart, rooted in craft:** QCoach Studio is designed for today's players — spanning modern praise & worship, contemporary gospel, classic hymns, acoustic folk, and current genres such as Christian hip-hop whenever they glorify God — while honoring musical discipline and classical heritage.
- **Thoughtfully curated Songbook:** Centered on Christian praise & worship, gospel, Catholic & classic hymns, and faith-rooted music in English, Romanized Hindi, Romanized Marathi, and beyond — alongside wholesome, uplifting songs that honorably celebrate human love, joy, sorrow, gratitude, and life's deeper relationships.

---

## Key Features
- **Six-Instrument Conservatory Coach (Grade 1–8 · Pass / Merit / Distinction):** Equal first-class support for **Ukulele**, **Guitar**, **Piano**, **Bass**, **Harmonica**, and **Harmonium** with multi-subject proficiency tracking (**Precision**, **Timing**, **Fluency**, and **Reading** for Grades 6–8), Gate-Pass Exams, and **⚡ Jump Here** unit exams.
- **Modular Zero-Build Architecture (M1):** Clean separation of shared application services (`src/core/`), six instrument modules (`src/instruments/`), and shell bootstrap (`src/app/bootstrap.js`) with zero required build tools and full GitHub Pages / offline PWA compatibility. See `docs/M1_ARCHITECTURE_AND_CONTRACTS.md`.
- **Interactive Stage & Real-Time Mic Listening:** Live chord detection, adaptive noise gate, High-G / Low-G precision Tuner, Wait-for-Me mode, and bar-by-bar post-play diagnosis.
- **Fuzzy & Romanized Devanagari Songbook Search:** Search by title, artist/band, or lyrics with typo tolerance and Hindi/Marathi transliteration matching.
- **Offline-First PWA with Cloud Sync:** Works offline via Service Worker (`sw.js`) + IndexedDB, with optional Supabase sync for cloud-synced drill scorecards (`drill_scorecards`, stored as `client_reported` by default while reserving `server_verified` for future trusted server-side assessment), song mastery, and moderated community song requests.
- **Fail-Safe Copyright Policy:** Only verified Public Domain works store full lyrics; copyrighted works default automatically to chords + time-synced cues + YouTube reference.

---

## Project Layout

- `index.html` — Application shell, stage/songbook/learn/tuner views, and compatibility wiring.
- `src/core/` — Shared modules (`config`, `diagnostics`, `date-utils`, `contracts`, `storage`, `state`, `navigation`, `supabase-auth`, `practice-session`, `content-loader`, `ui-components`, `onboarding`, `dashboard`, `progress-migration`, `plan-catalogue`, `entitlements`, `billing-boundary`, `cloud-sync`).
- `src/instruments/` — Instrument registry (`registry.js`), six dedicated instrument modules (`ukulele.js`, `guitar.js`, `piano.js`, `bass.js`, `harmonica.js`, `harmonium.js`), and registration entrypoint (`index.js`).
- `src/app/bootstrap.js` — Application shell startup verification and service worker registration.
- `packs/` — Six instrument syllabi (`syllabus*.json`), six song packs, and `manifest.json`.
- `sw.js` & `manifest.webmanifest` — Offline PWA service worker (`qcoach-studio-v7-2-3-m2`) and six-instrument web app manifest.
- `supabase/` — Canonical M0 hardened database schema, historical M0 migrations (authorised post-deployment overlay preserved intact), pgTAP security tests, and updated migration-safety instructions (`supabase/MIGRATION_INSTRUCTIONS.md`).
- `tests/` — Automated M0 (`m0_app_regression.test.js`), M1 (`m1_architecture_and_instruments.test.js`), M2 (`m2_ux_migration_and_entitlements.test.js`), and M2 remediation integration (`m2_remediation_integration.test.js`) test suites.
- `docs/M1_ARCHITECTURE_AND_CONTRACTS.md` — M1 architecture map and data contracts.

---

## Running Automated Verification Locally (Optional)

```bash
python3 scripts/validate_and_build_packs.py --packs-dir packs --check
python3 scripts/check_syntax_and_secrets.py
node tests/m0_app_regression.test.js
node tests/m1_architecture_and_instruments.test.js
node tests/m2_ux_migration_and_entitlements.test.js
node tests/m2_remediation_integration.test.js
node tests/m2_final_remediation_v722.test.js
```

---

## Deploying to GitHub Pages (Click-by-Click Web Browser Steps)

No terminal or build step is needed:

1. Unzip the delivered QCoach Studio ZIP file to a folder on your computer.
2. Open your repository in a web browser: `https://github.com/Tortoi-ship-it/qcoach-studio` (ensure you are on the `main` branch).
3. Click **Add file** → **Upload files**.
4. Drag and drop all extracted files and folders from the unzipped folder (including the new `src/` and `docs/` folders, updated `index.html`, `sw.js`, `manifest.webmanifest`, `README.md`, `tests/`, `scripts/`, and `M1_IMPLEMENTATION_REPORT.md`) into the GitHub upload area.
5. Wait for all files to finish uploading, enter a short commit message (for example, `M1 modular architecture and six-instrument foundation`), keep **Commit directly to the `main` branch** selected, and click **Commit changes**.
6. Wait 1–2 minutes for GitHub Pages to publish, then open `https://tortoi-ship-it.github.io/qcoach-studio/` and press **Ctrl + Shift + R** (hard refresh) without clearing browser storage.
