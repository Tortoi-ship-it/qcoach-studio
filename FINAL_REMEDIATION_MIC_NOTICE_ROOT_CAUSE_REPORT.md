# QCoach Studio — Microphone-Unavailable Notice Root-Cause Report (R2)
**Date:** 4 December 2026  
**Product Display Version:** `7.5.5` (SW cache `qcoach-studio-v7-5-5-m5-6-r1`)  
**Status:** Returned for independent architect review (not accepted; not owner-approved; not authorised for publication).

## 1. Root-Cause Investigation (Production + Harness)
Investigation confirmed that repeated microphone-unavailable notices were **not solely a harness artefact** — they were caused by **three real production defects** that were amplified by the `about:blank` offline capture harness:

1. **No deduplication in `showToast()` (`index.html`):** `showToast(message, type)` unconditionally created and appended a new `<div>` into `#toastContainer` on every call, with no canonical notice key, no active-notice map, no dismiss control, no `role="status"` / `aria-live` semantics, and no automatic cleanup when conditions resolved.
2. **Double-trigger on drill launch & unconditional passive Stage entry (`index.html`):**
   - `switchTab('stage')` unconditionally invoked `startChordListener()` on every Stage entry whenever `!state.listenEnabled`.
   - `launchDrillOnStage()` called `switchTab('stage')` (trigger #1) and then immediately called `if (!state.listenEnabled) startChordListener()` (trigger #2) in the same synchronous tick.
   - In a real HTTPS production browser where a user **denied microphone permission (`NotAllowedError`)** or had **no microphone hardware (`NotFoundError`)**, `state.listenEnabled` remained `false`, so launching a drill, switching tabs, or pressing Play stacked duplicate warning banners.
3. **Passive warning on insecure-context entry:** In insecure contexts (`window.isSecureContext === false`, `!navigator.mediaDevices`), merely entering Stage passively triggered the HTTPS warning toast even when the learner had not attempted a microphone-dependent action.

## 2. Implemented Remediation (`index.html`)
No protected modules (`src/stage/*`, `src/instruments/*`, audio/pitch/assessment engines) were modified. All changes are surgical to the notice UI and caller triggers in `index.html`:

- **Keyed deduplication (`classifyNoticeKey`, `showToast`, `dismissToast`, `clearMicNotice`):**
  - All microphone-related warnings normalize to canonical key `'mic_notice'`.
  - Repeated identical triggers retain the existing DOM node in place, reset its auto-dismiss timer, increment `_qcNoticeStats.deduplicated`, and **do not** mutate text or re-append (preventing duplicate screen-reader live-region announcements).
  - Different errors under `'mic_notice'` (e.g., `NotAllowedError` → `NotFoundError`) update the existing node's text span in place (still at most 1 DOM node).
- **Accessibility:** `#toastContainer` carries `role="region" aria-label="Notifications"`; each notice carries `role="status" aria-live="polite" aria-atomic="true"` and an accessible `×` dismiss button (`aria-label="Dismiss notice"`), without stealing focus.
- **Contextual gating & lifecycle cleanup:**
  - `switchTab('stage')` passes `{ trigger: 'auto_stage_entry' }` to `startChordListener()`; in insecure contexts without `navigator.mediaDevices`, passive Stage entry returns silently without showing a warning. Explicit microphone actions (`user_action` / direct calls) show at most one concise notice.
  - Removed the redundant second `startChordListener()` call in `launchDrillOnStage()`.
  - `clearMicNotice()` automatically removes any active microphone notice when: (a) `startChordListener()` acquires a live microphone stream, (b) Tuner acquires a hardware microphone, (c) the learner switches instruments in `syncInstrumentUi()`, or (d) the learner leaves Stage/Tuner via `switchTab()`.

## 3. State / Event Trace & Browser Evidence
Full machine-readable trace: `FINAL_REMEDIATION_EVIDENCE/final_remediation_browser_trace.json` (run `rem-r1-r2-20261204T092533Z`, 0 console errors).

| Context (Accurately Labeled) | Step / Event | Visible Notices | `announcements` | `deduplicated` | Screenshot |
|---|---|---:|---:|---:|---|
| `harness_only_about_blank_insecure` | 1. Initial page load | 0 | 0 | 0 | — |
| `harness_only_about_blank_insecure` | 2. Repeated passive Stage mounts (`Learn <-> Stage x3`) | 0 | 0 | 0 | `r2_harness_insecure_stage_zero_notices.png` |
| `harness_only_about_blank_insecure` | 3. Explicit mic action (`user_action`) x3 | **1** | **1** | **2** | `r2_harness_insecure_explicit_single_notice.png` |
| `harness_only_about_blank_insecure` | 4. Instrument switch (`Guitar -> Piano`) | 0 | 1 | 2 | — |
| `harness_only_about_blank_insecure` | 5. Explicit action + Dismiss (`×`) click | 0 | 2 | 2 | — |
| `harness_simulated_https_media_devices` | 1. Working mic granted on Stage | **0** | 0 | 0 | `r2_harness_sim_https_working_mic_zero_notices.png` |
| `harness_simulated_https_media_devices` | 2. `NotAllowedError` x3 on Stage (+ Learn→Stage remount) | **1** | **1** (on Stage x3) | **2** | `r2_harness_sim_https_permission_denied_single_notice.png` |
| `harness_simulated_https_media_devices` | 3. `NotFoundError` x2 (updates in place) | **1** | updated in place | +1 | — |
| `harness_simulated_https_media_devices` | 4. Mic permission restored (resolved) | **0** | cleared | — | — |
