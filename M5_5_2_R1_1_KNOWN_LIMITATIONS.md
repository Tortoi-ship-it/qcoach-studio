# QCoach Studio — M5.5.2 R1.1 Known Limitations & Deferred Checks

**Working Candidate Source:** `QCoach_Studio_v7.5.5_M5.5.2_R1_Universal_Stage_Architecture.zip` (`9e89a55d4b73a9a812f5d17338bc954e93fe95460d55fe46fcfff0d1eb9b4fe8`)  
**Accepted Immutable Foundation:** `QCoach_Studio_v7.5.5_M5.5.1_R1_1_Design_System_Foundation.zip` (`236d012ab9f8b5ef42d5949427f734f8ea52f336ec866d33f2f399ae1127fb63`)

## What Was Not Tested (and Why)

1. **Live Browser Visual & Interactive QA:** Not performed in this developer sandbox because headless/physical browser UAT is explicitly deferred to the owner after independent review.
2. **Physical Microphone Hardware & OS Permission Dialogs:** `navigator.mediaDevices.getUserMedia`, `MediaStreamTrack`, `AudioContext`, `requestAnimationFrame`, and `setInterval` were exercised via deterministic boundary fakes in Node's `vm` harness. Real browser/OS permission prompts, Bluetooth/USB audio device switching, and hardware echo/latency behaviour require physical-device UAT.
3. **Live Supabase & Hosted Preview Verification:** Strictly prohibited by developer workflow boundaries (no GitHub access, no live Supabase modifications, no deployments).
4. **Assistive-Technology (Screen Reader / Keyboard-Only) UAT:** Live VoiceOver / NVDA / TalkBack testing is deferred to owner UAT.

## Technical Notes & Assumptions

- **Direct Legacy Calls Without Stage Session:** If `showListenPassSummaryIfReady()` or `openCoachDiagnosisCard()` is invoked outside a Stage-managed session (where `originSession` is `null`), existing diagnosis UI and score display still function normally, while Stage shell completion intentionally fails closed (`completionEligible` remains `false`).
- **Tuner Microphone Independence:** The Stage microphone coordinator (`owner: 'stage'`) only owns Stage chord-listening streams. Non-Stage microphone consumers (such as Tuner) are not globally stopped by Stage lifecycle transitions; `startChordListener()` preserves the existing `stopTunerMicrophone(true)` handoff when entering Stage listening.
- **Renderer Coverage Matrix:** `M5_5_2_RENDERER_COVERAGE_MATRIX.md` was not modified because all six instruments × four activity families and their renderer mappings remained completely unchanged in R1.1.
- **Deviations from R1.1 Kit:** None.
