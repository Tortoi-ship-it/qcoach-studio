# QCoach Studio — UAT Correction 04 R1 Known Limitations
**Date:** 4 December 2026

1. **Server-Side Approval RPC Pending Separate DB Approval:** Catalogue approval in the Admin Queue is intentionally disabled (`Approval Pending Server RPC`) until `UAT_CORRECTION_04_R1_RIGHTS_MIGRATION_PROPOSAL.sql` is reviewed, approved, and applied to Supabase.
2. **Offline Headless Chromium Speech & Network Limits:** Because VM Chromium blocks direct `http://127.0.0.1` and `https://` navigation (`net::ERR_BLOCKED_BY_ADMINISTRATOR`) and has no audio output device, browser tests verify modality state, fallback text behavior, and single-fire deduplication without claiming speech audio actually played. Live HTTPS GitHub Pages UAT remains required for owner sign-off.
3. **M5.7 Excluded:** M5.7 Interactive Coach is intentionally not included and will begin only from the technically accepted C04 R1 baseline.
4. **Governance Status:** Returned for independent architect review only — **not accepted, not owner-approved, and not authorised for publication**.
