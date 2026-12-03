# QCoach Studio M5.5.3 R1.2 — Known Limitations & Out-of-Scope Boundaries

**Milestone / Revision:** M5.5.3 R1.2 (`NOT AUTHORISED` — pending independent architect review)

---

## 1. Out-of-Scope Inherited Issues (Preserved Unchanged)

- **Global Mobile Header / Instrument Strip Text Overlap (`NEXT: G` / `Island Groove`):**  
  Narrow mobile viewports (`360×800`) continue to show the pre-existing global header / instrument strip overlap outside the Learn workspace. Per R1.2 governance, global header, navigation, and Stage chrome were left untouched.

## 2. Verification & Environment Limitations

- **No Live Screen-Reader Run:**  
  Live narration on NVDA, JAWS, VoiceOver, or TalkBack was not executed in this Linux sandbox. Accessibility verification is grounded in static CSS/DOM regression tests, real `src/core/achievement-ui.js` once-only tests, headless Chromium `getComputedStyle()` and bounding-rect checks with Tailwind CDN blocked, Chromium Accessibility Tree (`Accessibility.getPartialAXTree`) verification, and visual inspection of desktop and mobile screenshots.
- **Headless Chromium Sandbox Network Policy:**  
  Container browser policy blocks `Page.navigate` to `http://127.0.0.1` and `file://` URLs (`net::ERR_BLOCKED_BY_ADMINISTRATOR`). Fresh R1.2 browser verification ran in `/usr/bin/chromium` (`156.0.8078.73`) using CDP `Page.setDocumentContent` on `about:blank` with local `./src/*.js` and `./packs/*.json` served deterministically, while keeping `<script src="https://cdn.tailwindcss.com/3.4.17"></script>` intact and actively blocking it via CDP `Network.setBlockedURLs` (`blockedReason: "inspector"`, `typeof window.tailwind === "undefined"`).
- **Offline Local-Only Delivery:**  
  No GitHub/remote repository operations, commits, pushes, PRs, deployments, public publications, or live Supabase/schema operations were executed. Owner UAT remains pending at the owner's convenience.
