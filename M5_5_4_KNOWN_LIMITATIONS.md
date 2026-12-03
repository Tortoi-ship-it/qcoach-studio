# QCoach Studio M5.5.4 — Known Limitations & Deviations

**Milestone:** M5.5.4 (`NOT AUTHORISED` — pending independent architect review)

1. **No Live Device Audio / Screen-Reader Narration Run:**  
   Browser Web Speech API (`speechSynthesis`) voice selection and audio output depend on the end-user's OS/browser installed voice packs. Automated tests verify exact caption/speech parity, no page-load autoplay, active-playing suppression, and graceful text fallback across missing-API, empty-voice, autoplay-blocked, and synthesis-error scenarios, while live audio playback and screen-reader narration (NVDA/JAWS/VoiceOver/TalkBack) were not run in this headless Linux container.
2. **Headless Chromium Sandbox Capture Harness:**  
   Container enterprise browser policy blocks `Page.navigate` to `http://127.0.0.1` and `file://` URLs. Visual captures in `M5_5_4_VISUAL_EVIDENCE/` were rendered in real `/usr/bin/chromium` (`156.0.8078.73`) via CDP `Page.setDocumentContent` with local `./src/*.js` and `./packs/*.json` served deterministically and external CDNs blocked. Because `about:blank` is not a secure HTTPS origin, the microphone toast notice appears in some headless captures (normal expected behavior on non-HTTPS origins).
3. **External SHA-256 Sidecar Extension:**  
   In addition to `SHA256SUMS.txt` and `CHECKSUMS_SHA256.txt` inside the archive, the external ZIP SHA-256 sidecar is presented with a `.sha256.txt` suffix for chat viewer compatibility.
4. **No Remote / Production Actions:**  
   No GitHub commits, pushes, PRs, deployments, public publications, or Supabase operations were performed. Owner UAT and independent architect review remain pending.
