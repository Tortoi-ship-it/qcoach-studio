# QCoach Studio — M5.5.3 Local Review Instructions

These instructions let the Product Owner or Independent Architect review the redesigned Learn workspace locally with **zero GitHub commits, zero public deployment, and zero production Supabase writes**.

## 1. Extract & Verify Archive Integrity

```bash
unzip -t QCoach_Studio_v7.5.5_M5.5.3_Learn_Workspace_Redesign.zip
mkdir qcoach-m553-review && cd qcoach-m553-review
unzip ../QCoach_Studio_v7.5.5_M5.5.3_Learn_Workspace_Redesign.zip
sha256sum -c CHECKSUMS_SHA256.txt
```

## 2. Run Automated Verification Locally

```bash
python3 scripts/validate_and_build_packs.py --check
python3 scripts/check_syntax_and_secrets.py
node --test tests/m5_5_3_learn_workspace_redesign.test.js
node --test tests/*.test.js
```

## 3. Preview Locally in Your Browser (Guest-First, Offline-Safe)

1. Start a local static server in the extracted folder:
   ```bash
   python3 -m http.server 8080
   ```
2. Open `http://localhost:8080/index.html` in Chrome, Safari, Edge, or Firefox (use an Incognito/Private window for a clean guest first-run check).
3. **Inspect the Learn hierarchy:**
   - Confirm **Priority 1** (`C Major Mastery` / `Start Learning`) is the single obvious primary CTA, with `"Why this step"` tucked cleanly into its disclosure.
   - Confirm **Priority 2** (`Grade 1 · Novice` + `Today: 0/3`) stays simple and calm.
   - Switch between **Guided Path** and **Skill Gym** (`Priority 3`) and inspect all 7 Skill Gym category tabs, Daily Challenge, Sight-Reading, and 60s Chord Rush.
   - Expand each supporting disclosure (`Today's 10-Min Plan`, `Readiness & 4 Pillars`, `Placement & Check Mode`, `Achievements & Milestones`) in **Priority 4** to verify every capability remains intact.
4. **Verify Resume Precedence:**
   - Click **Start Learning** to launch a drill in Stage, then click **← Learn** in the Stage bar to interrupt it.
   - Confirm `#qcLearnResumeStrip` (`▶ Resume in Stage`) takes primary accent emphasis and `#btnLearnPrimaryCta` steps back to a secondary outline button.
5. **Verify Themes & Viewports:**
   - Open the three-dot menu (**⋮ → Settings**) and switch between **System**, **Light**, **Dark**, and **Bright**, and resize your browser across mobile (`360px` / `390px`), tablet (`768px` / `1024px`), and desktop (`1440px`).
6. Do **not** sign in with production credentials or run any SQL migrations during local review.
