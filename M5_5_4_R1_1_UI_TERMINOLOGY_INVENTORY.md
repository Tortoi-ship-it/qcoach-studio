# QCoach Studio M5.5.4 R1.1 — UI Terminology & Learn Simplification Audit

## Learn Primary-Surface Audit (F-02)

| Location / Element | Before (M5.5.4 Initial) | Action | After (M5.5.4 R1.1) | Reason |
|---|---|---|---|---|
| Hero progress badge (`#learnHeroDrillsBadge`) | `0 / 48` | Simplify / clarify | `0 / 48 lessons` | Single compact progress signal on the default Learn surface. |
| Progress summary strip (`#learnProgressSummaryStrip`) | Visible on primary surface (`LEVEL · Grade 1 · Novice`, `🎯 Today: 0/3`) | Move | Moved inside collapsed `Your progress` disclosure (`Curriculum stage`) | Eliminates duplicate level badge beside header `Beginner` and removes daily counter competition on primary surface while preserving live metrics. |
| Active unit header eyebrow | `▶ CURRENT FOCUS · GRADE 1 · NOVICE · 0/6 DONE · PASS ≥ 65%` | Replace | `Your current lessons` | Removes administrative all-caps label, duplicate grade/novice tag, duplicate done count, and raw pass threshold from default view. |
| Active unit header secondary CTA | `⚡ Jump to Grade 2` | Move | Removed from primary unit header; preserved as `⚡ Jump Here` inside collapsed `All units & basics` in `Your progress` | Keeps one clear primary CTA on the default surface without deleting test-out capability. |
| Lesson tile status (`subStatus`) | `Mastered · X%`, `▶ Up Next · Pass ≥ 65%`, `Unlocked · Pass ≥ 65%`, `🔒 Pass "..." first` | Simplify | `Completed · X%`, `Up next`, `Ready to play`, `Complete "..." first` | Plain musician-facing language; removes raw pass-threshold machinery from default lesson cards. |
| Full Journey disclosure | `🗺️ Full Journey: Unit 0 Basics & Units 1–8 (0/48 Mastered)` on main Learn column | Move & rename | Moved into `Your progress` as `All units & basics` (no duplicate `0/48 Mastered`) | Eliminates competing second `0/48` total on the primary surface. |
| Skill details copy (inside `Your progress`) | `Grade 1 Grind: 0 / 6 clean runs`, `Gate-Pass Exam: ...` | Simplify | `Grade 1 practice: 0 / 6 clean runs`, `Level check target: ...` | Replaces internal/administrative jargon with plain learner language while keeping internal IDs and thresholds intact. |

## Stage Presentation Audit (F-03 & F-04)

| Location / Element | Before (M5.5.4 Initial) | Action | After (M5.5.4 R1.1) | Reason |
|---|---|---|---|---|
| Stage Fallback (`#qcStageShellFallback`) | Permanently visible due to `.qc-stage-fallback { display: flex; }` overriding `.hidden` | Fix CSS specificity | Hidden in `IDLE` and `ACTIVE`; visible only on genuine `ERROR` / `END_OF_SEQUENCE` | Resolves F-01 false `Activity unavailable` display while preserving negative-path safeguard. |
| Stage Coach Strip (`#stageCoachStrip`) | Static caption + `🔊 Listen` + Modality selector | Enhance | Contextual lifecycle caption + compact `❓ Help` + `🔊 Listen` + Modality selector + quiet fallback hint | Integrates QCoach teacher into real `activity_ready`, `help_requested`, `step_changed`, and verified `activity_completed` events. |
| Up Next Diagram row (`#optionalNextFretboardRow`) | Visible empty `Up Next Diagram:` box when no valid diagram existed or SVG collapsed offline | Fix conditional predicate & SVG width | Hidden (`hidden`, `aria-hidden="true"`, `.hidden { display: none !important }`) when no distinct valid SVG exists; crisp mini diagram when present | Eliminates empty placeholder box (F-04). |
