# QCoach Studio M5.5.4 R1.3 — Known Limitations & Disclosures

**Milestone / Revision:** M5.5.4 R1.3 (`NOT AUTHORISED` — pending independent architect review)

1. **No Live-Device Audio TTS or Screen-Reader Narration Run:**
   Live OS/browser voice playback and NVDA/JAWS/VoiceOver/TalkBack screen-reader runs were not executed in this headless Linux container; automated tests continue to verify caption/speech parity, active-playing suppression, stale-cue discarding, and text fallback.
2. **Local HTTPS Capture Origin:**
   Because container Chromium policy blocks `http://localhost` and `http://127.0.0.1` (`ERR_BLOCKED_BY_ADMINISTRATOR`) while allowing `https://*`, captures were served over a real local HTTPS origin (`https://qcoach.localtest:<port>/index.html`, `window.isSecureContext === true`) loading all local assets over genuine HTTPS while blocking only external CDNs/Supabase/YouTube.
3. **No Remote / Production Actions:**
   No GitHub commits, pushes, PRs, deployments, publications, or Supabase operations were performed. Independent architect review owns acceptance.
