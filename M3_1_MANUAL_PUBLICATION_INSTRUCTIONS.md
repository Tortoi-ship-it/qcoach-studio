# QCoach Studio — M3.1 Manual GitHub Pages Publication Instructions (`v7.3.1-m3.1`)

No terminal commands, build tools, or Supabase database changes are required.

1. **Download and unzip** `qcoach_studio_v7_3_1_m3_1.zip` into a fresh folder on your computer.
2. **Open your GitHub repository** in your browser: `https://github.com/Tortoi-ship-it/qcoach-studio` and select your target branch (`main` or your review branch).
3. Click **Add file** → **Upload files**.
4. **Drag and drop all extracted files and folders** from the unzipped folder into the GitHub upload box (`index.html`, `sw.js`, `README.md`, `src/`, `packs/`, `tests/`, `docs/`, `scripts/`, `icons/`, `supabase/`, and the `M3_1_*.md` / `.txt` reports).
5. Wait for all uploads to finish, enter a commit message such as `M3.1 Runtime Integration & Assessment Integrity (v7.3.1-m3.1)`, keep **Commit directly to the branch** selected, and click **Commit changes**.
6. Wait 1–2 minutes for GitHub Pages to publish.
7. **Hard-refresh the app:** Open `https://tortoi-ship-it.github.io/qcoach-studio/` and press **Ctrl + Shift + R** (Windows) or **Cmd + Shift + R** (Mac) to activate Service Worker cache `qcoach-studio-v7-3-1-m3-1` without clearing your local progress.
8. **Quick UAT checks after publish:**
   - Confirm the Learn strip shows **Choose a starting point** (when no placement has been taken yet) and tapping **Choose Starting Point** opens the M3.1 Fast-Start Placement modal with Beginner / Experienced / Unsure routes.
   - Confirm toggling **Independent Check: ON** and starting a drill disables Wait Mode & Auto-Slowdown during the attempt and displays the post-attempt feedback card with separate Score and Confidence badges.
   - Confirm primary navigation remains 4 tabs (**Learn**, **Stage**, **Songs**, **Tuner**) and instrument switching stays in **Settings → My Learning Setup**.
   - No Supabase SQL migration needs to be run for M3.1.
