# QCoach Studio — Visual Fidelity V1 Correction 01 Known Limitations

**Task Identifier:** `QCOACH-VISUAL-FIDELITY-V1-CORRECTION-01`  
**Date:** 2026-12-03

1. **Narrow Corrective Scope Only:** Only findings `C01`, `C02`, and `C03` from `ARCHITECT_REVIEW_FINDINGS.md` were modified. The six V2.2 secondary-screen layouts remain intentionally out of scope for this corrective return.
2. **Offline / Local Browser Verification Environment:** `scripts/verify_r13_same_session_and_c01_c02.py` runs in headless Chromium with all external/Supabase traffic blocked and uses an in-memory `localStorage` fallback on the opaque `about:blank` document harness. Live hardware microphone input, authenticated Supabase cloud sync, and owner UAT on target mobile/desktop browsers remain pending owner execution.
3. **All Prior Visual Fidelity V1 Limitations Remain Applicable:** See `VISUAL_FIDELITY_V1_KNOWN_LIMITATIONS.md` (client-local Songbook Favourites/Recent only with no cloud sync; Tuner strictly limited to Ukulele, Guitar, Bass with no Custom editor).
4. **Independent Gate Status:** Both Visual Fidelity V1 Correction 01 and M5.5.4 R1.3 remain **NOT ACCEPTED** pending independent architect review. Publication is **NOT AUTHORISED**.
