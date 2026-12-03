# QCoach Studio — M5.5.3 R1.1 Accessibility Report

## 1. F-02 Remediation Verification (`#m5LiveAnnouncer`)

- **Previous defect:** `#m5LiveAnnouncer` was nested inside `<details id="learnAchievementsDisclosure">` (closed by default), risking suppressed screen-reader announcements while `announceNewUnlocksOnce()` permanently marked the `awardKey` as announced.
- **Remediation:** Moved `#m5LiveAnnouncer` (`<div id="m5LiveAnnouncer" class="sr-only" aria-live="polite" aria-atomic="true"></div>`) to be a persistent direct child of `<main>`.
- **Automated Structural Verification (`R11-A11Y-01/02`):** Balanced `<details>`/`</details>` check confirms `#m5LiveAnnouncer` is completely outside `#learnAchievementsDisclosure`; single instance verified; `<main>` has no `hidden`, `aria-hidden="true"`, or `inert` attribute.
- **Live Headless Chromium DOM Verification (`M5_5_3_R1_1_VISUAL_EVIDENCE/r11_dom_evidence.json`):**
  - `achievementsDisclosureOpen: false`
  - `liveRegionParentTag: "MAIN"`
  - `insideAnyDetails: false`
  - `insideHiddenAncestor: false`
  - `ariaLive: "polite"`, `ariaAtomic: "true"`, `hasSrOnly: true`
  - `announcedText: "Achievement unlocked: First Clean Run. Completed your first clean drill run."`
- **One-Time Semantics Verification (`R11-A11Y-03/04`):** Real `src/core/achievement-ui.js` (`announceNewUnlocksOnce`) writes the new unlock once and emits zero duplicate announcements on re-render.

## 2. F-01 CTA & Keyboard Hierarchy
- Learn hero `#btnLearnPrimaryCta` is the single visually dominant primary action; removing the duplicate green `Continue:` button eliminates redundant tab stops for the same drill while preserving keyboard-operable lesson tiles (`data-guided-id`) and `⚡ Jump to Grade` test-out actions.

## 3. Manual Assistive-Technology Limitations (Explicit Disclosure)
- **No live screen reader (VoiceOver, NVDA, JAWS, TalkBack) was executed** in this headless Linux container. Static ARIA attributes, live Chromium DOM ancestry checks, and `announceNewUnlocksOnce` unit/integration tests verify DOM exposure and update semantics; physical screen-reader UAT remains deferred to owner UAT.
