# QCoach Studio M5.5.3 R1.1 — Known Limitations & Out-of-Scope Boundaries

**Milestone / Revision:** M5.5.3 R1.1 (Narrow Corrective Revision — `NOT AUTHORISED` / pending independent architect review)  
**Working Correction Baseline:** `QCoach_Studio_v7.5.5_M5.5.3_Initial_Return_NOT_ACCEPTED.zip` (`4fdc92f3f10a75e1383575b75de21f0a643b9949ada30cdc3bdea68b8a6711e0`)

---

## 1. Out-of-Scope Inherited Issues (Explicitly Preserved Unchanged)

- **Global Mobile Header / Instrument Strip Text Overlap (`NEXT: G` / `Island Groove`):**  
  As noted in the architect review, narrow mobile viewports can exhibit overlapping text (`"NEXT: G"` and `"Island Groove"`) in the inherited global header / instrument strip outside the Learn workspace. Modifying the global header, navigation chrome, or `src/core/navigation.js` is explicitly out of scope for M5.5.3 R1.1 and was not altered. This item remains tracked for a separate scoped revision.

## 2. Verification & Environment Limitations

- **No Live Assistive Technology / Screen Reader Run:**  
  Accessibility verification for `#m5LiveAnnouncer` (F-02) was performed via automated static DOM hierarchy checks, Node unit/regression tests calling the real `src/core/achievement-ui.js` (`announceNewUnlocksOnce` / `resetAnnouncedUnlocksForTests`), and headless Chromium live DOM inspection (`aria-live="polite"`, `aria-atomic="true"`, persistent `<main>` parent outside any `<details>`, `hidden`, `aria-hidden="true"`, or `inert` ancestor). Live narration on NVDA, JAWS, VoiceOver, or TalkBack was **not** executed in this sandbox.
- **Headless Chromium Sandbox Policy:**  
  Container browser policy blocks `Page.navigate` to `http://127.0.0.1` and `file://` URLs (`net::ERR_BLOCKED_BY_ADMINISTRATOR`). All five fresh R1.1 visual evidence screenshots and DOM telemetry (`M5_5_3_R1_1_VISUAL_EVIDENCE/`) were captured in `/usr/bin/chromium` via CDP `Page.setDocumentContent` on `about:blank` with local `./src/*.js` inlined and an in-memory `localStorage` shim. Reviewers should also spot-check the unzipped app over a local HTTP server in a standard desktop/mobile browser (see `M5_5_3_R1_1_LOCAL_REVIEW_INSTRUCTIONS.md`).
- **Offline Local-Only Verification:**  
  No GitHub/remote repository actions, commits, pushes, deployments, public publications, or live Supabase/database schema operations were performed.
- **Unchanged Protected Subsystems:**  
  Per R1.1 governance, `sw.js`, `src/core/config.js`, `src/core/achievement-ui.js`, `src/core/dashboard.js`, `src/core/navigation.js`, `src/stage/*`, `src/instruments/*`, `packs/*`, and `supabase/*` were left byte-for-byte identical to the M5.5.3 initial return.
