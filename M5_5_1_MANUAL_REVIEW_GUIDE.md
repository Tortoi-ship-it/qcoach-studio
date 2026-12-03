# M5.5.1 Manual Review & Owner Publication Guide

This guide is for the **Architect** (independent review) and **Product Owner** (manual UAT and optional publication). The developer has no GitHub access and made no commits, deployments, or database changes.

---

## 1. Local Verification Checklist (Desktop & Mobile Browsers)

1. Unzip the returned M5.5.1 package locally and open `index.html` via a local web server (e.g. `python3 -m http.server 8000` then browse to `http://localhost:8000/index.html`) or in a staging preview.
2. **Default & System Mode (T-01, T-02, T-03):**
   - Clear site storage (`localStorage`), reload, and confirm no persistent theme switcher appears in the top header on Learn or Stage (T-16).
   - Open the three-dot menu (`⋮`) → **Settings** → **Appearance** (T-15).
   - Verify **System** is selected by default (`✓ System`) and readout shows `System — Light` or `System — Dark` matching your OS.
   - Toggle your OS/browser dark mode and confirm the app updates live without reloading.
3. **Explicit Modes & Bright Distinctness (T-04, T-05, T-06):**
   - Select **Light**, **Dark**, and **Bright** in Settings. Confirm immediate switching with no page reload.
   - Confirm **Bright** displays the warm sunlit cream + deep indigo + royal violet palette (distinct from neutral **Light**).
   - Toggle OS dark mode while an explicit theme is active and confirm the explicit choice stays locked.
   - Reload the page and confirm the selected guest theme persists with no wrong-theme flash.
4. **All Four Destinations & Six Instruments (T-17, T-18):**
   - Check **Learn**, **Stage**, **Songs**, and **Tuner** in Light, Dark, and Bright across mobile (`360×800`, `390×844`), tablet (`768×1024`), and desktop (`1366×768`).
   - Switch through Ukulele, Guitar, Piano, Bass, Harmonica, and Harmonium in Settings and confirm fretboards, keyboards, notation, and tuner gauges remain legible.
5. **Accessibility (T-19):**
   - Use `Tab` to enter the Appearance radio group and `ArrowLeft`/`ArrowRight` to switch themes; verify visible focus rings.
   - Enable OS "Reduce motion" and confirm transitions/pulse animations stop.
6. **Optional Non-Production Account Sync Check (T-08 – T-13):**
   - As Guest, choose `Bright`. Sign in to a fresh test account and confirm it defaults to `System` (no guest leakage).
   - Choose `Dark` while signed in; verify Settings shows `Synced to your account`.
   - Open a second browser/incognito window, sign in to the same test account, and confirm `Dark` hydrates automatically.
   - Sign out and confirm Guest returns to `Bright`.

---

## 2. Owner Manual GitHub Publication Steps (Browser-Only, After Approval)

Only perform these steps after architect inspection and owner approval:

1. Open your GitHub repository `Tortoi-ship-it/qcoach-studio` on the `main` branch in your web browser.
2. Unzip the approved M5.5.1 package on your computer.
3. Click **Add file → Upload files** in GitHub, drag in the updated files (`index.html`, `src/core/ui-components.js`, `src/core/config.js`, `src/app/bootstrap.js`, `tests/m5_5_1_design_system_and_theme_foundation.test.js`, and the `M5_5_1_*.md` / `CHECKSUMS_SHA256.txt` files) preserving their folder paths.
4. Add a commit message such as `M5.5.1: Design System & 4-Mode Appearance Foundation` and click **Commit changes**.
5. No Supabase SQL migration is needed for M5.5.1.
