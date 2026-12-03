# QCoach Studio M5.5.4 R1.2 — Known Limitations & Disclosures

**Milestone / Revision:** M5.5.4 R1.2 (`NOT AUTHORISED` — pending independent architect review)

1. **No Live-Device Audio TTS or Screen-Reader Narration Run:**
   Browser Web Speech API (`speechSynthesis`) voice selection and audio output depend on the user's device/OS voice packs. Automated tests verify caption/speech parity, no page-load autoplay, active-playing suppression, stale-cue discarding, and graceful text fallback; live-device listening and NVDA/JAWS/VoiceOver/TalkBack narration were not run in this headless Linux environment.
2. **Local HTTPS Capture Origin:**
   Because container Chromium policy blocks `http://localhost` and `http://127.0.0.1` (`ERR_BLOCKED_BY_ADMINISTRATOR`) while permitting `https://*`, browser captures were served from a real local HTTPS origin (`https://qcoach.localtest:<port>/index.html`, `window.isSecureContext === true`) with `--host-resolver-rules=MAP qcoach.localtest 127.0.0.1`, `--ignore-certificate-errors`, and fake media device flags, loading all local scripts and packs over genuine HTTPS while blocking only external CDNs/Supabase/YouTube.
3. **No Remote / Production Actions:**
   No GitHub commits, pushes, PRs, deployments, public publications, or Supabase operations were performed. Independent architect review owns acceptance.
