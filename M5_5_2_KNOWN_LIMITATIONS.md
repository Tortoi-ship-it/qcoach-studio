# QCoach Studio — M5.5.2 Known Limitations & Unverified Checks

In accordance with `02_PROJECT_CONTEXT_AND_GOVERNANCE.md`, checks that could not be executed in this sandbox are reported honestly as **Not verified/blocked** rather than claimed as passed.

## 1. Runtime, Device & Backend Checks Not Executed

| Area | Status | Reason & Owner Action |
|---|---|---|
| Live browser visual rendering across System / Light / Dark / Bright themes | **Not verified/blocked** | Automated CSS token and DOM contract tests ran in Node.js; no interactive GUI browser session was executed for screenshot inspection. Verify visually during owner UAT after architect acceptance. |
| Mobile / Tablet / Desktop responsive viewport & portrait/landscape touch testing | **Not verified/blocked** | Responsive media queries (`max-width: 640px`, `orientation: landscape`, `min-height: 44px`) are verified in source/tests; physical phone/tablet layout check is deferred to owner UAT. |
| Real hardware microphone permission & Web Audio live pitch detection across Stage remounts | **Not verified/blocked** | Single-stream coordination (`coordinateMicStream`) was verified with deterministic mock streams in Node.js (`M552-18`); physical microphone testing on HTTPS is deferred to owner UAT. |
| Screen-reader (NVDA / VoiceOver / TalkBack) & live keyboard traversal audit | **Not verified/blocked** | Semantic landmarks (`role="region"`, `role="alert"`, `aria-live="polite"`, `aria-disabled`, `:focus-visible`) are verified in source/tests; live assistive-tech walkthrough is deferred to owner UAT. |
| Live Supabase backend / pgTAP / cross-device sync | **Not verified/blocked** | No production or remote Supabase calls are permitted in this milestone; no `supabase/` files were modified. |

## 2. Intentional Scope Boundaries (Not Defects)

- **Broad Learn Workspace Redesign:** Intentionally deferred to **M5.5.3**. Only a minimal, hidden-when-empty `#qcLearnResumeStrip` adapter was added to `#viewLearnPath`.
- **Deep Mid-Bar Audio/State Resume:** Existing drill and song engines persist bar/section/BPM position via the new scoped `stage_resume_v1` snapshot and restore `currentBarIndex`/`activeSectionIndex` on resume; live in-progress pitch accuracy buffers and Web Audio synthesis nodes are intentionally transient and are not serialized to storage.
- **Songs Library, Tuner & Settings:** Kept strictly separate from Stage per the M5.5 UX Charter.
- **Publication Status:** **NOT AUTHORISED.** Owner manual upload to GitHub Pages may occur only after independent architect acceptance and explicit owner approval.
