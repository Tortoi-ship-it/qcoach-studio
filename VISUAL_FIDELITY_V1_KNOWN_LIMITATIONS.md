# QCoach Studio — Visual Fidelity V1 Known Limitations & Scope Boundaries

**Task Identifier:** `QCOACH-VISUAL-FIDELITY-V1`  
**Date:** 2026-12-03

1. **Client-Local Songbook Favourites & Recent Only (No Cross-Device Cloud Sync):**
   - Per governance rules (`PROTECTED_BOUNDARIES_AND_DATA_SAFETY.md`), Songbook Favourites and Recently Played history are persisted exclusively in client-side `localStorage`, partitioned cleanly between guest (`qcoach_vf_songbook_guest_*`) and signed-in accounts (`qcoach_vf_songbook_acct_<uid>_*`). No Supabase table, migration, or cloud-sync write path was added. Cross-device sync is intentionally not promised.
2. **Tuner Supported Instruments & Custom Tuning Editor:**
   - Chromatic string tuning remains strictly limited to **Guitar**, **Bass**, and **Ukulele** (with contextual High-G / Low-G presets on Ukulele). Piano, Harmonica, and Harmonium are not added to the chromatic tuner dropdown.
   - The decorative `Custom` button seen in the artist's Tuner render was intentionally omitted because QCoach does not have an existing custom tuning editor and no nonfunctional decorative controls are permitted.
3. **Recommended for You Rule:**
   - The `Recommended for You` section on the Songs page uses a transparent, deterministic filter on existing `getSongMusicalLevel(song)` metadata vs. the learner's current rating (`Matched to your level`), without repurposing `QCoach.dashboard` or inventing listening popularity.
4. **Hardware Microphone & Production Auth/Supabase Testing:**
   - Local verification ran in headless Chromium with all external/Supabase traffic blocked. Live hardware microphone pitch capture, authenticated Supabase cloud sync, and owner UAT on target mobile/desktop devices remain pending owner execution.
5. **M5.5.4 R1.3 Open Gate:**
   - Supplemental same-session Stage lifecycle (`R13-05`) and mobile long-title (`R13-09`) evidence has been placed in `R13_GATE_SUPPLEMENTAL_EVIDENCE/`. Independent architect acceptance of R1.3 and Visual Fidelity V1 remains pending; publication is NOT AUTHORISED.
