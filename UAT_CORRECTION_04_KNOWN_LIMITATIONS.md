# QCoach Studio — UAT Correction 04 Known Limitations
**Date:** 4 December 2026

1. **Offline Chromium CDP Harness:** Sandboxed VM Chromium blocks direct `http://127.0.0.1` and `https://` navigation (`net::ERR_BLOCKED_BY_ADMINISTRATOR`), so browser verification uses CDP `Page.setDocumentContent` with external requests blocked. Live GitHub Pages HTTPS UAT (real SW precache of all 451 artwork entries, real microphone sessions, and real browser speech synthesis) remains required for owner sign-off.
2. **Supabase Schema Proposal Only:** New rights-verification columns and server-side CHECK constraints are delivered solely as a SQL migration proposal in `UAT_CORRECTION_04_RIGHTS_AND_REQUEST_SPEC.md`; production database schema/RLS was not modified.
3. **Local Personal Audio-File Option:** Assessed only in `UAT_CORRECTION_04_LOCAL_AUDIO_RISK_ASSESSMENT.md`; not implemented pending legal/architectural approval.
4. **Governance Status:** Returned for independent architect review only — **not accepted, not owner-approved, and not authorised for publication**.
