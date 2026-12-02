# QCoach Studio — M4 Manual Publication & Review Deployment Guide (`7.4.1-m4`)

> **Governance Notice (Project Charter & Quality Governance v1.2):**  
> This package (`7.4.1-m4`) is a **developer candidate submitted for independent review**. It is **not** accepted and **not** authorised for production publication by this correction task.  
> - **No production deployment, `main`-branch upload, or production Supabase/data/schema change is authorised** until independent review accepts the candidate **and** Joy gives explicit owner approval.  
> - The live GitHub Pages URL (`https://tortoi-ship-it.github.io/qcoach-studio/`) is the **public production app**, **not** an isolated staging environment. Do **not** upload directly to `main` as a default review step, and do **not** treat a GitHub Pages refresh as a safe staging test.  
> - **Supabase:** M4 requires **zero** database schema changes or SQL migrations.

---

## Stage 1 — Local Validation & QA (Safe, No GitHub or Production Impact)
Perform all initial verification locally before any hosted review:
1. Verify the candidate archive SHA-256 against the handoff manifest.
2. Unzip `QCoach_Studio_v7.4.1_M4_Personalised_Practice_Candidate.zip` into a clean local folder.
3. Confirm internal integrity (`CHECKSUMS_SHA256.txt`) and automated test results (`M4_RAW_TEST_LOG.txt`, `M4_QA_AND_TEST_REPORT.md`).
4. For local browser review in Guest mode, open the unzipped folder via a local static preview server (never pointing at production admin tools or modifying live production records).

---

## Stage 2 — Isolated Review Deployment (Optional Pre-Production UAT)
If you want to test the candidate on desktop/mobile browsers before approving production publication, use an **isolated review environment** — never the live `main` branch:
1. **Isolated Hosting:** Publish the unzipped candidate to a **separate review branch**, a **separate private/preview repository**, or a **separate static preview site** (for example, a dedicated review fork or preview deployment URL separate from `https://tortoi-ship-it.github.io/qcoach-studio/`).
2. **Isolated Backend (Recommended):** Where cloud sync or sign-in UAT is tested, point the review build at a **separate test Supabase project** rather than production data. Guest-mode UAT works 100% offline with zero Supabase access.
3. Run the checklist in `M4_MANUAL_UAT_GUIDE.md` in the isolated review environment and record any findings.

---

## Stage 3 — Production / `main` Branch Publication (ONLY After Independent Acceptance + Explicit Owner Approval)
Proceed to this stage **only after**:
- ChatGPT's independent review formally accepts `7.4.1-m4`, **and**
- Joy explicitly approves publishing to the live production `main` branch.

### Browser-Only GitHub Upload Steps for Owner (No Terminal Required)
1. Unzip the accepted `QCoach_Studio_v7.4.1_M4_Personalised_Practice_Candidate.zip` into a clean folder on your computer.
2. Open your browser to `https://github.com/Tortoi-ship-it/qcoach-studio` and verify the branch selector shows **`main`**.
3. **Upload root files:** Click **Add file → Upload files**, drag and drop `index.html`, `sw.js`, `README.md`, `CHECKSUMS_SHA256.txt`, and the `M4_*.md` / `M4_RAW_TEST_LOG.txt` files, enter a commit message such as `Release v7.4.1-m4 — M4 Personalised Practice & Adaptive Learning`, and click **Commit changes**.
4. **Upload `src/core/` files:** Open `src` → `core`, click **Add file → Upload files**, upload `src/core/config.js` and `src/core/personalised-practice.js`, and click **Commit changes**.
5. **Upload `docs/` and `tests/` files:**
   - Open `docs`, upload `docs/M4_ARCHITECTURE_AND_CONTRACTS.md`, and commit.
   - Open `tests`, upload the three M4 test files (`m4_personalised_practice_core.test.js`, `m4_song_links_and_learn_ui_integration.test.js`, `m4_c01_sibling_tier_bpm_regression.test.js`) plus the five version-aligned test files listed in `M4_CHANGE_INVENTORY.md`, and commit.
6. **Post-Publication Production Smoke Check (1–3 minutes after commit):**
   - Open `https://tortoi-ship-it.github.io/qcoach-studio/` and perform a hard refresh (`Ctrl+Shift+R` on desktop, or close and reopen the PWA on mobile).
   - Confirm **Today's 10-Min Personalised Plan** loads cleanly in Guest mode and service worker cache `qcoach-studio-v7-4-1-m4` activates.
