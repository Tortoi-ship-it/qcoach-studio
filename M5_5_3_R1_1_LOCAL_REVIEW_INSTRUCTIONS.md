# QCoach Studio M5.5.3 R1.1 — Local Review & Verification Instructions

**Release Status:** `NOT AUTHORISED` — Local review package pending independent architect sign-off. Do **not** deploy, publish, push to production, or run live Supabase migrations from this package.

---

## 1. Extract & Verify Archive Integrity

```bash
unzip -q QCoach_Studio_v7.5.5_M5.5.3_R1_1_Learn_Workspace_Redesign.zip -d qcoach_m553_r11
cd qcoach_m553_r11
sha256sum -c CHECKSUMS_SHA256.txt
```

Expected result: every listed file reports `OK` with zero failures.

## 2. Run Automated Validation & Regression Suite

Requires Python 3.11+ and Node.js 18+:

```bash
python3 scripts/validate_and_build_packs.py --check
python3 scripts/check_syntax_and_secrets.py
node --test tests/m5_5_3_learn_workspace_redesign.test.js
node --test tests/m5_5_3_r1_1_remediation_regression.test.js
node --test tests/*.test.js
```

Expected results:
- Pack validator: `6` packs / `216` songs / `194` YouTube-synced, `0` errors.
- Syntax & secret scan: `4` inline scripts + `sw.js` + `43` `src/` modules OK; `59` client files secret scan OK (`0` secrets).
- Full Node test suite: `32` test files / `63` test runs passed, `0` failed, `0` skipped.

## 3. Local Browser Spot-Check (No Production Writes)

Serve the extracted directory locally over loopback HTTP:

```bash
python3 -m http.server 8080 --bind 127.0.0.1
```

Open `http://127.0.0.1:8080/index.html` in a local browser (use a private/incognito window to avoid stale Service Worker cache entries) and verify the three R1.1 corrections:

1. **F-01 (No Duplicate Primary CTA):**
   - On the Learn workspace (`#viewLearnPath`), confirm the canonical hero CTA is the single prominent green primary action for the next drill.
   - Confirm there is **no** second standalone green `▶ Continue: …` button above the lesson cards when the next guided step matches the hero drill.
   - Confirm the active lesson tile (`data-guided-id`), lock/prerequisite states, and `⚡ Jump to Grade` control remain intact.
2. **F-02 (Persistent Live Region):**
   - Keep `<details id="learnAchievementsDisclosure">` closed.
   - Inspect `#m5LiveAnnouncer` in DevTools and verify it is a direct child of `<main>` (outside `<details>`, `hidden`, `aria-hidden="true"`, and `inert`), with `class="sr-only"`, `aria-live="polite"`, and `aria-atomic="true"`.
3. **F-03 (Documentation & Inventory Accuracy):**
   - Inspect `README.md`, `FILE_CHANGE_INVENTORY.md` (historical M5.5.1 R1.1 banner), and `M5_5_3_R1_1_CHANGE_INVENTORY.md`.

## 4. Inspect Captured Visual & DOM Evidence

Fresh R1.1 headless Chromium screenshots and DOM telemetry are bundled in `M5_5_3_R1_1_VISUAL_EVIDENCE/`:
- `r11_desktop_1440x900_light.png`
- `r11_mobile_360x800_dark.png`
- `r11_resume_390x844_dark.png`
- `r11_achievements_closed_live_announcer_1440x900_light.png`
- `r11_achievements_opened_1440x900_light.png`
- `r11_dom_evidence.json`
