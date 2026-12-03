# QCoach Studio M5.5.3 R1.2 — Accessibility Verification Report

**Milestone / Revision:** M5.5.3 R1.2 (`NOT AUTHORISED` — pending independent architect review)  
**Finding Addressed:** `F-R12-A11Y-01` (P1 — `#m5LiveAnnouncer` visibly rendered when external Tailwind CDN unavailable)

---

## 1. Visually-Hidden Live Region Verification (CDN Blocked)

`#m5LiveAnnouncer` is now guaranteed to be visually hidden by a locally authored `.sr-only` rule in the earliest `<style>` block of `<head>` in `index.html`, with zero dependency on `https://cdn.tailwindcss.com/3.4.17`.

### Verified Computed Style in Chromium (`156.0.8078.73`, Tailwind CDN Blocked)

| Property | Desktop (1440×900) | Mobile (360×800) | Compliance |
|---|---|---|---|
| `position` | `absolute` | `absolute` | Pass (out of normal flow) |
| `width` / `height` | `1px` / `1px` | `1px` / `1px` | Pass (`<= 1px`) |
| `padding` / `margin` | `0px` / `-1px` | `0px` / `-1px` | Pass |
| `overflow` | `hidden` | `hidden` | Pass |
| `clip` | `rect(0px, 0px, 0px, 0px)` | `rect(0px, 0px, 0px, 0px)` | Pass |
| `clipPath` | `inset(50%)` | `inset(50%)` | Pass |
| `whiteSpace` | `nowrap` | `nowrap` | Pass |
| `borderTopWidth` | `0px` | `0px` | Pass |
| `display` / `visibility` / `opacity` | `block` / `visible` / `1` | `block` / `visible` / `1` | Pass (not hidden from AT) |
| Bounding Rect | `1 × 1 px` | `1 × 1 px` | Pass |
| Horizontal Overflow | `0 px` | `0 px` | Pass |

## 2. DOM Persistence, ARIA Semantics & Accessibility Tree

- **Single Element:** Exactly one `#m5LiveAnnouncer` exists in `index.html`.
- **Persistent Placement:** Direct child of `<main>`; `insideAnyDetails: false`, `insideHiddenAncestor: false`, `insideAriaHiddenAncestor: false`, `insideInertAncestor: false`, while `#learnAchievementsDisclosure.open === false`.
- **ARIA Attributes:** `aria-live="polite"`, `aria-atomic="true"`, `hidden: false`, `aria-hidden: null`, `inert: false`.
- **Chromium AX Tree (`Accessibility.getPartialAXTree`):** `ignored: false`, `role: "generic"`, `properties: { live: "polite", atomic: true, relevant: "additions text" }`.
- **Once-Only Behavior:** Verified via unmodified `src/core/achievement-ui.js` (`announceNewUnlocksOnce` returned `1` on first unlock, `0` on duplicate render).
- **Other `.sr-only` Consumers Protected:** `#qcStageShellLiveRegion`, `label[for="selectGuitarCapo"]`, and `label[for="selectHarmoniumSa"]` now also inherit the local `.sr-only` rule deterministically offline.

## 3. Assistive Technology Limitation

Live screen-reader audio narration (NVDA, JAWS, VoiceOver, or TalkBack) was **not** executed in this Linux container environment; verification relies on static CSS/DOM assertions, real `achievement-ui.js` unit/browser checks, headless Chromium computed styles, AX-tree inspection, and visual screenshot review.
