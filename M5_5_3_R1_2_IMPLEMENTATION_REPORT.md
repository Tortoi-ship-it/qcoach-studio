# QCoach Studio M5.5.3 R1.2 — Implementation Report

**Milestone / Revision:** M5.5.3 R1.2 (Narrow Accessibility-Visibility Corrective Revision — `NOT AUTHORISED` / pending independent architect review)  
**Working Correction Baseline:** `QCoach_Studio_v7.5.5_M5.5.3_R1_1_Not_Accepted_Correction_Baseline.zip` (`308f598c6988f1342dfe9f519a49a65f7b35403a416ce3e4b97b668bf10475c1`)  
**Accepted Predecessor:** `QCoach_Studio_v7.5.5_M5.5.2_R1_2_Universal_Stage_Architecture.zip` (`9b819daa0f82512e896ec0ee84e631b5cfc6cc133d2e3045ff1715b385b7470f`)

---

## 1. Root Cause of `F-R12-A11Y-01`

In M5.5.3 R1.1, `#m5LiveAnnouncer` was correctly moved out of collapsed `<details id="learnAchievementsDisclosure">` into a persistent direct child of `<main>` with `class="sr-only" aria-live="polite" aria-atomic="true"`. However, neither the locally authored `<style>` blocks nor the embedded compiled Tailwind stylesheet in `index.html` defined `.sr-only`. When the external Tailwind CDN (`https://cdn.tailwindcss.com/3.4.17`) was blocked or unavailable offline, `#m5LiveAnnouncer` had no visually-hidden styling and rendered its announcement text visibly on screen.

## 2. Narrow Remediation Implemented

### A. Locally Guaranteed `.sr-only` Utility (`index.html`)
Added a self-contained `.sr-only` CSS rule inside the earliest local `<style>` block in `<head>` of `index.html` (before `<body>` and completely independent of Tailwind CDN):

```css
/* Locally guaranteed visually-hidden utility; do not depend on Tailwind CDN. */
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
```

- Covers `#m5LiveAnnouncer` as well as all other existing `.sr-only` consumers in `index.html` (`#qcStageShellLiveRegion`, `label[for="selectGuitarCapo"]`, and `label[for="selectHarmoniumSa"]`).
- Avoids all forbidden hiding techniques (`display: none`, `visibility: hidden`, `content-visibility: hidden`, `hidden`, `aria-hidden="true"`, `inert`, and opacity-only hiding).
- Preserves `#m5LiveAnnouncer` as a single persistent direct child of `<main>` outside all `<details>` subtrees.

### B. Focused Regression Suite (`tests/m5_5_3_r1_2_accessible_live_region_visibility.test.js`)
Added 4 dedicated tests verifying:
1. Local `<head>` `<style>` defines `.sr-only` with required visually-hidden clipping/out-of-flow declarations and zero forbidden properties (`R12-A11Y-01`).
2. Exactly one `#m5LiveAnnouncer` exists outside all balanced `<details>` subtrees with `class="sr-only"`, `aria-live="polite"`, `aria-atomic="true"`, and no `hidden`/`aria-hidden="true"`/`inert` attributes (`R12-A11Y-04`).
3. Real `src/core/achievement-ui.js` announces a newly unlocked award once and suppresses duplicate re-renders (`R12-A11Y-05`).
4. Root `README.md` accurately identifies M5.5.3 R1.2 (`NOT AUTHORISED`), `qcoach-studio-v7-5-5-m5-5-3`, and `M5_5_3_R1_2_CHANGE_INVENTORY.md` (`R12-REL-01`).

### C. Release Documentation Update (`README.md`)
Updated root `README.md` to identify **M5.5.3 R1.2** (`NOT AUTHORISED`), the local `.sr-only` live-region guarantee, exact test counts (`33` test files / `67` Node test runs), and `M5_5_3_R1_2_CHANGE_INVENTORY.md`, while preserving historical R1.1 lineage references so all R1.1 regression tests remain untouched and green.

## 3. Protected Paths & Scope Compliance

- `src/core/achievement-ui.js`, `sw.js`, `src/core/config.js`, `src/core/dashboard.js`, `src/core/navigation.js`, `src/stage/*`, `src/instruments/*`, `packs/*`, `supabase/*`, and all M0–M5 engines remain **100% byte-for-byte identical** to the R1.1 baseline.
- No dependencies added, no CTA or Learn layout redesign, and no GitHub/Supabase/deployment actions executed.
