# QCoach Studio — M3.2.1.1 Optional Manual UAT Guide (`v7.3.2.1-m3.2.1.1`)

*Note: Physical-device manual UAT is optional and is **not** a prerequisite for continuing development.*

## Quick Browser Verification Checklist (After Acceptance & Optional Deployment)
1. **Hard-refresh PWA:** Open the app and press **Ctrl + Shift + R** (desktop) or reload twice (mobile) to activate service worker cache `qcoach-studio-v7-3-2-1-m3-2-1-1`.
2. **Repeated-Chord Shortened Attempt (Negative Check):**
   - Select Ukulele, Guitar, Piano, or Harmonium in **Settings**.
   - Enable **Independent Mode (Metronome Only)** and launch **D Minor & E Minor** (`drill-ch-dm`, 8 bars: `Dm → Dm → Em → Em → Dm → Dm → Em → Em` at 70 BPM).
   - Play only 4 bars (`Dm → Em → Dm → Em`) and finish.
   - **Expected:** Independent mastery is **not** awarded; feedback notes missing repeated bar(s); Guided Path remains unblocked.
3. **Sustained Chord Without Re-Articulation (Honest Fallback Check):**
   - On a repeated-chord drill, hold the opening chord continuously across two bars without re-strumming/re-articulating Bar 2.
   - **Expected:** Result is formative/unassessable (`missing_rearticulation_evidence`), not Independent mastery and not a punitive failure.
4. **Full Repeated-Chord Performance (Positive Check):**
   - Play all 8 bars of `drill-ch-dm` in time with clear bar-1 downbeat re-articulation on each repeated bar.
   - **Expected:** Recognizes all 8 ordered occurrences and awards qualifying Independent demonstration if score and confidence meet the rubric.
5. **Bass & One-Chord Regression Check:**
   - Switch to **Bass** in Settings and verify `drill-ch-dm` remains monophonic root/pattern practice (never polyphonic chord progression).
   - Switch back to **Ukulele** and verify `drill-ch-c` (C Major Mastery) remains single-chord evaluation.
