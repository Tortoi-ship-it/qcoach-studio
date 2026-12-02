# QCoach Studio — M3.2.1 Manual UAT & Browser Upload Guide (`v7.3.2-m3.2.1`)

*Do not upload to production until independent review accepts M3.2.1 and you authorise publication.*

## Part 1: Click-by-Click GitHub Upload (When Authorised)
1. Unzip `qcoach_studio_v7_3_2_1_m3_2_1.zip` into a fresh folder on your computer.
2. Open `https://github.com/Tortoi-ship-it/qcoach-studio` in your browser and select your target branch.
3. Click **Add file** → **Upload files**, drag and drop all extracted files and folders, enter commit message `M3.2.1 Corrective: Real Independent Controls, Sequence & Progression Evidence (v7.3.2-m3.2.1)`, and click **Commit changes**.
4. Wait 1–2 minutes, open `https://tortoi-ship-it.github.io/qcoach-studio/`, and press **Ctrl + Shift + R** (Windows) or **Cmd + Shift + R** (Mac) to activate Service Worker cache `qcoach-studio-v7-3-2-m3-2-1`.
5. No Supabase migration is required.

## Part 2: Owner Manual UAT Checklist (At Your Convenience)
1. **Independent Mode Real Controls:** Toggle **Independent Check: ON**, launch a drill, and try clicking Wait Mode, YouTube Sync, Voice Coach, Next Diagram, or Audition Chord — verify they are blocked/taint the attempt while the Metronome (`btnMuteBeat`) remains usable, and verify your Guided settings restore when you finish or tap **Learn**.
2. **Full Scale Sequence:** Launch `C Major Scale` on any of the 6 instruments; verify playing only the first note does NOT qualify for mastery, whereas playing the full ascending scale cleanly does.
3. **Full Chord Progression:** Launch a multi-chord progression (e.g., `C–F–G–C`); verify playing only `C` does NOT qualify for mastery, whereas playing all chord changes in order does.
