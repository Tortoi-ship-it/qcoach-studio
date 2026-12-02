# QCoach Studio — Manual GitHub Pages Publication Instructions (`v7.3.0-m3`)

No terminal commands, build tools, or Supabase database changes are required.

1. **Download and unzip** `qcoach_studio_v7_3_0_m3.zip` to a fresh folder on your computer.
2. **Open your GitHub repository** in your web browser: `https://github.com/Tortoi-ship-it/qcoach-studio` and make sure the branch selector at the top-left shows **`main`** (or your chosen review branch if testing a preview first).
3. Click **Add file** → **Upload files**.
4. **Select all extracted files and folders** inside the unzipped folder (including `index.html`, `sw.js`, `README.md`, `src/`, `packs/`, `tests/`, `docs/`, `scripts/`, `icons/`, `supabase/`, and the `M3_*.md` / `.txt` reports) and drag and drop them into the GitHub upload area.
5. Wait until all files finish uploading, enter a commit message such as `M3 Music Assessment and Competency (v7.3.0-m3)`, keep **Commit directly to the `main` branch** selected (or your review branch), and click **Commit changes**.
6. Wait 1–2 minutes for GitHub Pages to finish publishing.
7. **Refresh the app cleanly:** Open `https://tortoi-ship-it.github.io/qcoach-studio/` and press **Ctrl + Shift + R** (Windows) or **Cmd + Shift + R** (Mac) to activate the new Service Worker cache (`qcoach-studio-v7-3-0-m3`) without clearing your local progress.
8. **Quick verification after publish:**
   - Open the **Learn** tab (default view) and confirm the cyan **Placement & Competency** strip appears with **Mode: Guided**, **Independent Check: OFF**, and **Quick Placement / Recalibrate**.
   - Confirm primary navigation still shows exactly 4 tabs (**Learn**, **Stage**, **Songs**, **Tuner**) and instrument switching remains inside **Settings → My Learning Setup**.
   - No Supabase SQL migration needs to be run for M3.
