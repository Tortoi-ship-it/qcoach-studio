# QCoach Studio M5.5.4 R1.1 — Known Limitations & Disclosures

**Milestone / Revision:** M5.5.4 R1.1 (`NOT AUTHORISED` — pending independent architect review)

1. **No Live-Device Audio TTS or Screen-Reader Narration Run:**
   Browser Web Speech API (`speechSynthesis`) voice playback depends on the end-user's OS/browser voice packs and audio hardware. Automated Node tests verify exact caption/speech parity, no passive page-load autoplay, active-playing suppression, stale-cue discarding, and graceful text fallback across missing-API, empty-voice, autoplay-blocked, and synthesis-error paths, while live-device audio listening and NVDA/JAWS/VoiceOver/TalkBack screen-reader runs were not executed in this headless Linux container.
2. **Local Secure-Origin Capture Configuration:**
   Container enterprise Chromium policy blocks `http://localhost` and `http://127.0.0.1` (`ERR_BLOCKED_BY_ADMINISTRATOR`) while allowing `https://*`. Browser verification and screenshots were therefore served over a real local HTTPS origin (`https://qcoach.localtest:<port>/index.html`, `window.isSecureContext === true`) with Chromium `--host-resolver-rules=MAP qcoach.localtest 127.0.0.1`, `--ignore-certificate-errors`, and fake media stream flags (`--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`), blocking only external CDNs/Supabase/YouTube so all local app files, scripts, and packs loaded over genuine HTTPS.
3. **External SHA-256 Sidecar Extension:**
   In addition to `CHECKSUMS_SHA256.txt` and `SHA256SUMS.txt` inside the archive, the external ZIP checksum sidecar is delivered with a `.sha256.txt` suffix for chat viewer compatibility.
4. **No Remote / Production Actions:**
   No GitHub commits, pushes, PRs, deployments, public publications, or Supabase changes were performed. Independent architect review and owner UAT remain pending.
