# QCoach Studio — Six-Instrument Conservatory Coach & Worship Songbook

**Live App:** [https://tortoi-ship-it.github.io/qcoach-studio/](https://tortoi-ship-it.github.io/qcoach-studio/)  
**Release:** `v7.5.5-m5` / Learn Workspace Redesign `M5.5.3 R1.2` (`7.5.5-m5.5.3`, narrow accessibility-visibility corrective candidate built on the `M5.5.3 R1.1` correction baseline, accepted `M5.5.1 R1.1` design system, and accepted `M5.5.2 R1.2` Universal Stage architecture) — Publication Status: **NOT AUTHORISED** (Architect Review Candidate)

---

## Our Purpose & Foundation

QCoach Studio is built on a simple, deeply held conviction: **music and musical instruments exist at their heart to praise, worship, and glorify God — Jesus Christ, the Savior of the world.**

Every feature in this app — from chord diagrams and strumming grooves to the Conservatory Coach and Songbook — exists to serve that purpose: helping players of every level grow in musical excellence so their playing can be offered in worship, gratitude, and joy.

### Musical Character & Songbook Ethos
- **Contemporary at heart, rooted in craft:** QCoach Studio is designed for today's players — spanning modern praise & worship, contemporary gospel, classic hymns, acoustic folk, and current genres such as Christian hip-hop whenever they glorify God — while honoring musical discipline and classical heritage.
- **Thoughtfully curated Songbook:** Centered on Christian praise & worship, gospel, Catholic & classic hymns, and faith-rooted music in English, Romanized Hindi, Romanized Marathi, and beyond — alongside wholesome, uplifting songs that honorably celebrate human love, joy, sorrow, gratitude, and life's deeper relationships.

---

## Key Features
- **Broad Learn Workspace Redesign (`M5.5.3 R1.2` — Default Landing View):** Calm, musician-first Learn launchpad organised around a strict Priority 1→4 hierarchy: one dominant canonical next-action hero (`#learnHeroCard`, backed solely by `QCoach.dashboard` with coherent Stage resume precedence and no duplicate Guided Path `Continue:` CTA), a simple truthful progress strip (`#learnProgressSummaryStrip`), clear **Guided Path** / **Skill Gym** switching with programmatic `aria-pressed` semantics, and progressively disclosed supporting guidance (`Coach's Note`, `Today's 10-Min Plan`, `Readiness & 4 Pillars`, `Placement & Check Mode`, `Achievements & Milestones`) paired with a persistent `#m5LiveAnnouncer` polite live region outside collapsed disclosures and backed by a locally authored `.sr-only` CSS utility that remains visually hidden even when the external Tailwind CDN is unavailable.
- **Universal Stage & Activity Architecture (`M5.5.2 R1.2` — Accepted):** Shared musician-centric Stage shell (`src/stage/`), validated activity descriptors and registry, explicit 6-instrument × 4-activity renderer adapters (Guided Lesson, Skill Gym, Song Practice, Assessment), strict Play/Done/Next and account-scoped Interrupt/Resume lifecycles, Stage-owned microphone lifecycle cleanup, and immutable engine-session origin identity across playback and Wait Mode continuations.
- **Design System & Four-Mode Appearance Foundation (`M5.5.1 R1.1` — Accepted):** Semantic CSS token architecture (`--qc-*`) supporting **System** (default, live OS light/dark tracking), **Light**, **Dark**, and a distinct **Bright** palette. Appearance controls live exclusively in **Settings → Appearance** (reached via the three-dot `⋮` menu). Guest preference persists locally (`qcoach_theme_pref_v2`), while signed-in preference syncs across devices via Supabase Auth `user_metadata.qcoach_preferences.appearance.themePreference` with per-UID serialized write ordering, cached-account zero-flash startup preservation, and strict guest/account isolation.
- **First-Run Instrument Setup & Settings-Only Switching (M2.3):** New guests and newly signed-in learners without a confirmed instrument preference choose one of six instruments with equal prominence on first use, while existing deliberate selections and per-instrument progress are preserved intact. Post-onboarding instrument changes live exclusively in **Settings → My Learning Setup**.
- **Six-Instrument Conservatory Coach (Grade 1–8 · Pass / Merit / Distinction):** Equal first-class support for **Ukulele**, **Guitar**, **Piano**, **Bass**, **Harmonica**, and **Harmonium** with multi-subject proficiency tracking (**Precision**, **Timing**, **Fluency**, and **Reading** for Grades 6–8), Gate-Pass Exams, and **⚡ Jump Here** unit exams.
- **Competency Assessment, Personalised Practice & Achievements (M3–M5):** Independent audio-backed placement/competency checks (`assessment-*`), explainable 10-minute practice plans (`personalised-practice.js`), and trust-verified achievements (`achievement-*`).
- **Modular Zero-Build Architecture (M1):** Clean separation of shared application services (`src/core/`), six instrument modules (`src/instruments/`), and shell bootstrap (`src/app/bootstrap.js`) with zero required build tools and full GitHub Pages / offline PWA compatibility.
- **Interactive Stage & Real-Time Mic Listening:** Live chord detection, adaptive noise gate, High-G / Low-G precision Tuner, Wait-for-Me mode, and bar-by-bar post-play diagnosis.
- **Fuzzy & Romanized Devanagari Songbook Search:** Search by title, artist/band, or lyrics with typo tolerance and Hindi/Marathi transliteration matching.
- **Offline-First PWA with Cloud Sync:** Works offline via Service Worker (`sw.js`, cache key `qcoach-studio-v7-5-5-m5-5-3`) + IndexedDB, with optional Supabase sync for cloud-synced drill scorecards (`drill_scorecards`, stored as `client_reported` by default while reserving `server_verified` for trusted server-side assessment), song mastery, and moderated community song requests.
- **Fail-Safe Copyright Policy:** Only verified Public Domain works store full lyrics; copyrighted works default automatically to chords + time-synced cues + YouTube reference.

---

## Project Layout

- `index.html` — Application shell, locally guaranteed `.sr-only` visually-hidden utility, semantic design tokens (`#qcoachDesignTokens`, `#qcoachThemeStyles`), synchronous zero-flash theme bootstrap, M5.5.3 Learn workspace, persistent `#m5LiveAnnouncer`, Stage/Songbook/Tuner views, first-run onboarding modal, and Settings drawer.
- `src/core/` — Shared modules (`config`, `diagnostics`, `date-utils`, `contracts`, `storage`, `state`, `navigation`, `supabase-auth`, `practice-session`, `content-loader`, `ui-components` [includes `QCoach.appearance`], `onboarding`, `dashboard`, `progress-migration`, `plan-catalogue`, `entitlements`, `billing-boundary`, `cloud-sync`, `assessment-*`, `personalised-practice`, `achievement-*`).
- `src/stage/` — Accepted M5.5.2 R1.2 Universal Stage shell (`activity-descriptor.js`, `instrument-renderers.js`, `activity-registry.js`, `stage-shell.js`, `stage-dom-adapter.js`).
- `src/instruments/` — Instrument registry (`registry.js`), six dedicated instrument modules (`ukulele.js`, `guitar.js`, `piano.js`, `bass.js`, `harmonica.js`, `harmonium.js`), and registration entrypoint (`index.js`).
- `src/app/bootstrap.js` — Application shell startup verification (including `appearance` and all 6 instruments) and service worker registration.
- `packs/` — Six instrument syllabi (`syllabus*.json`), six song packs, and `manifest.json`.
- `sw.js` & `manifest.webmanifest` — Offline PWA service worker (`qcoach-studio-v7-5-5-m5-5-3` with scoped QCoach-only old-cache retirement) and six-instrument web app manifest.
- `supabase/` — Canonical M0–M5 database schema, migrations (untouched in M5.5.x), pgTAP security tests, and migration-safety instructions (`supabase/MIGRATION_INSTRUCTIONS.md`).
- `tests/` — Automated M0 through M5.5.3 R1.2 test suites (`33` test files / `67` Node test runs, including `m5_5_3_learn_workspace_redesign.test.js`, `m5_5_3_r1_1_remediation_regression.test.js`, and `m5_5_3_r1_2_accessible_live_region_visibility.test.js`).
- `M5_5_3_R1_2_CHANGE_INVENTORY.md` — Current M5.5.3 R1.2 source delta reconciled against the M5.5.3 R1.1 baseline (`M5_5_3_R1_1_CHANGE_INVENTORY.md` and `FILE_CHANGE_INVENTORY.md` are retained as historical records).
- `docs/` — Architecture maps and data contracts (`M1`–`M4`).
- `06_SOURCE_BASELINE/` — Verified immutable M5 v1.6 source baseline archive (`QCoach_Studio_v7.5.5_M5_v1.6_corrected_test_baseline.zip`).

---

## Running Automated Verification Locally

```bash
python3 scripts/validate_and_build_packs.py --check
python3 scripts/check_syntax_and_secrets.py
node --test tests/m5_5_3_learn_workspace_redesign.test.js
node --test tests/m5_5_3_r1_1_remediation_regression.test.js
node --test tests/m5_5_3_r1_2_accessible_live_region_visibility.test.js
node --test tests/*.test.js
sha256sum -c CHECKSUMS_SHA256.txt
```

---

## Deploying to GitHub Pages (Owner-Only Manual Steps After Approval)

Publication is **NOT AUTHORISED** until architect acceptance and owner approval. Once approved, no terminal or build step is needed:

1. Unzip the approved QCoach Studio ZIP file to a folder on your computer.
2. Open your repository in a web browser: `https://github.com/Tortoi-ship-it/qcoach-studio` (ensure you are on the `main` branch).
3. Click **Add file** → **Upload files**.
4. Drag and drop the extracted application files and folders (excluding `06_SOURCE_BASELINE/` if you prefer not to upload the historical baseline archive) into the GitHub upload area.
5. Enter a clear commit message (for example, `M5.5.3 R1.2: Learn Workspace Accessibility Visibility Correction (v7.5.5-m5.5.3)`), keep **Commit directly to the `main` branch** selected, and click **Commit changes**.
6. Wait 1–2 minutes for GitHub Pages to publish, then open `https://tortoi-ship-it.github.io/qcoach-studio/` and perform a hard refresh (**Ctrl + Shift + R**) without clearing browser storage.
