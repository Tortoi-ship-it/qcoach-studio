# QCoach Studio — M3.2.1.2 Optional Manual UAT Guide (`v7.3.2.2-m3.2.1.2`)

*Note: Physical-device manual UAT is optional and is **not** a prerequisite for continuing development.*

## Quick Browser Verification Checklist (After Independent Acceptance & Optional Deployment)
1. **Hard-refresh PWA:** Press **Ctrl + Shift + R** (desktop) or reload twice (mobile) to activate service worker cache `qcoach-studio-v7-3-2-2-m3-2-1-2`.
2. **G7 & E7 Turnaround (`drill-ch-g7`):**
   - Select Ukulele, Guitar, Piano, or Harmonium in **Settings**, enable **Independent Mode (Metronome Only)**, and launch **G7 & E7 Turnaround** (`G7, G7, C, C, E7, E7, Am, Am`).
   - Play all 8 bars cleanly with distinct `E7` on bars 5–6; confirm `E7` is recognized rather than misclassified as `E`.
   - Repeat playing plain `E` major on bars 5–6; confirm Independent mastery is **not** awarded.
3. **Extended Chords (`Cmaj7`, `Fmaj7`, `G6`, `Am7`, `Dm7`, `A7`):**
   - Launch any drill containing `Cmaj7`, `Fmaj7`, `G6`, `Am7`, `Dm7`, or `A7` and confirm clean detection when voiced clearly and formative fallback when audio is muffled/ambiguous.
4. **Instrument Capability Boundaries:**
   - Switch to **Bass**: confirm `drill-ch-g7` remains monophonic root/pattern practice.
   - Switch to **Harmonica**: confirm single-note drills stay monophonic and `drill-ch-g7` (containing non-diatonic `E7`) stays formative/unassessable rather than awarding false mastery.
