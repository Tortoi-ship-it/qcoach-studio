# QCoach Studio — M5.5.3 Learn Workspace UX Audit & Dependency Map

## 1. Before vs. After Section Inventory & Hierarchy Map

| Before (M5.5.2 R1.2) | Visual Weight Before | After (M5.5.3 Target) | Priority Tier |
|---|---|---|---|
| `#qcLearnResumeStrip` | Separate banner above hero; competed equally with `#btnLearnPrimaryCta` | Integrated in `#learnPriorityActionZone`; takes sole primary accent when visible while `#btnLearnPrimaryCta` demotes to `.qc-learn-cta-secondary` | **Priority 1** |
| `#learnHeroCard` (`#learnHeroNextReason` expanded) | Competed with 5 stacked cards below | Single calm focal hero; `#learnHeroNextReason` tucked into `<details id="learnHeroDetails">`; quiet `#learnSyncStatusBar` footer | **Priority 1** |
| `#learnMigrationBanner` | Full card in top stack | Conditional subordinate banner below hero (hidden unless decision genuinely pending) | **Priority 1 (Conditional)** |
| `#m3PostAttemptFeedbackPanel` | Full card in top stack | Contextual subordinate banner (hidden until real attempt evidence exists) | **Priority 1 (Contextual)** |
| `#learnRankBadge`, `#learnEffortPoints`, `#learnDailyRingPill`, `#learnStreakCount`, `#learnRatingNumber`, `#learnRatingPillars` | All 8+ numeric metrics shown simultaneously in right rail | `#learnRankBadge` + `#learnDailyRingPill` in calm `#learnProgressSummaryStrip` (Priority 2); Effort, Streak, Readiness %, 4 Pillars, Gate-Pass targets disclosed in `<details id="learnProgressDetailsDisclosure">` (Priority 4) | **Priority 2 / 4** |
| `#btnLearnModePath` / `#btnLearnModeGym` + `#btnPreviewSightReading` + `#btnOpenChordRush` | Buried below 5 cards; Sight-Reading & Chord Rush competed beside pathway toggle | `#learnPathwayBar` placed immediately below Priority 2 with `aria-pressed`/`aria-controls`; Sight-Reading & Chord Rush moved inside Open Skill Gym header | **Priority 3** |
| `#learnGuidedPathContainer` / `#learnSkillGymContainer` | Active pathway below 5 stacked cards | Primary 2/3 column on desktop (`>=1024px`) and first workspace section on mobile/tablet | **Priority 3** |
| `#coachWeakSpotCard` | Right rail top | Compact subordinate card at top of `#learnSupportingRail` (never a competing hero) | **Priority 4** |
| `#learnPersonalisedPracticeCard` (M4) | Full 4-column card above pathways | Disclosed in `<details id="learnPlanDisclosure">` with `#weeklyPlanProgressBadge` visible in summary | **Priority 4** |
| `#learnM3AssessmentStrip` (M3) | Full card above pathways | Disclosed in `<details id="learnPlacementDisclosure">` with `#m3PlacementBadge` visible in summary | **Priority 4** |
| `#learnM5MotivationCard` (M5) | Full card above pathways | Disclosed in `<details id="learnAchievementsDisclosure">` with restrained summary | **Priority 4** |

## 2. DOM Listener, Selector & Dynamic Renderer Dependency Map

| DOM Anchor / ID(s) | Dynamic Renderer / Consumer | Event Listener(s) | Preservation Status |
|---|---|---|---|
| `#qcLearnResumeStrip`, `#qcLearnResumeTitle`, `#btnLearnResumeActivity` | `src/stage/stage-dom-adapter.js` (`refreshLearnResumeStrip`) + `syncLearnResumeHeroPrecedence()` | Click -> `shell.resume(...)` | **100% preserved** (`src/stage/*` untouched) |
| `#learnHeroCard`, `#learnHeroInstrumentIcon`, `#learnHeroInstrumentLabel`, `#learnHeroDrillsBadge`, `#learnHeroPlanBadge`, `#learnHeroNextTitle`, `#learnHeroNextSubtitle`, `#learnHeroNextReason`, `#btnLearnPrimaryCta`, `#learnHeroSyncBadge`, `#learnHeroSyncMessage`, `#btnLearnOpenAuth` | `renderUnifiedLearnHero()` consuming `QCoach.dashboard.buildDashboardViewModel()` | `#btnLearnPrimaryCta` onclick; `#btnLearnOpenAuth` click | **100% preserved** |
| `#learnMigrationBanner`, `#learnMigrationBannerText`, `#btnLearnReviewMigration` | `renderUnifiedLearnHero()` | Click -> guest migration modal | **100% preserved** |
| `#m3PostAttemptFeedbackPanel`, `#m3Feedback*`, `#btnM3DismissFeedback` | `renderM3PostAttemptFeedback()` | Click -> dismiss panel | **100% preserved** |
| `#learnRankBadge`, `#learnDailyRingPill`, `#learnDailyRingCount`, `#learnEffortPoints`, `#learnStreakCount`, `#learnStarsCount`, `#learnRankProgressLabel`, `#learnRankProgressBar`, `#learnRatingNumber`, `#learnRatingPillars`, `#learnGradeGrindLabel`, `#learnGradeExamTarget`, `#learnPromotionGateBanner` | `renderLearnPathView()` | `#btnStartPlacementCheck`, `#btnOpenCloudAuth` clicks | **100% preserved** |
| `#btnLearnModePath`, `#btnLearnModeGym`, `#learnGuidedPathContainer`, `#learnSkillGymContainer` | `renderLearnPathView()` (now also updates `aria-pressed`) | Click -> sets `state.activeLearnMode` + `renderLearnPathView()` | **100% preserved + ARIA enhanced** |
| `#indicativePlacementCard`, `#guidedUnitsList`, `#btnStartBelowIndicative`, `#btnVerifyIndicativeNow` | `renderLearnPathView()` | Click -> gate-pass / start-below actions | **100% preserved** |
| `#dailyChallengeCard`, `#btnStartDailyChallenge`, `#btnPreviewSightReading`, `#btnOpenChordRush`, `#learnSkillTabs`, `.learn-pane-btn`, `#earTrainerPanel`, `#learnCurriculumGrid` | `renderLearnPathView()` (now also updates `aria-pressed` on `.learn-pane-btn`) | Pane clicks, daily challenge, sight-reading, Chord Rush, ear quiz | **100% preserved + ARIA enhanced** |
| `#coachWeakSpotCard`, `#btnCoachSmartAction`, `#btnDrillWeakSpotsWait`, `#btnDrillWeakSpots` | `renderCoachWeakSpotCard()` | Dynamic `.onclick` handlers | **100% preserved** |
| `#learnPersonalisedPracticeCard`, `#weeklyPlanProgressBadge`, `#m4PlanSummary`, `#weeklyPlanBlocks` | `renderWeeklyPracticePlan()` | Block clicks -> `QCoach.stageDomAdapter.launchDailyPlanBlock()` | **100% preserved** |
| `#learnM3AssessmentStrip`, `#m3PlacementBadge`, `#m3ModeBadge`, `#btnM3ToggleIndependentMode`, `#btnM3QuickPlacement` | `updateM3LearnStripUi()` | Independent mode toggle + Quick Placement modal | **100% preserved** |
| `#learnM5MotivationCard`, `#m5MotivationContent`, `#m5LiveAnnouncer` | `QCoach.achievementUi.renderAchievementsPanel()` | Detail modal triggers | **100% preserved** |

## 3. Regression-Risk Register & Mitigations

| Risk | Mitigation Implemented | Verification |
|---|---|---|
| Moving DOM sections breaks `getElementById` listeners or dynamic renderers | Preserved every single existing ID verbatim; wrapped secondary sections in `<details>` without renaming inner targets | `58/58` tests + live Chromium render |
| `.qc-learn-resume-strip { display: flex }` overrides `.hidden` | Added `.qc-learn-resume-strip.hidden { display: none !important; }` | Verified `resumeDisplay: 'none'` in live Chromium |
| Tailwind `lg:col-span-8/4` missing in offline static CSS | Added pure semantic `.qc-learn-workspace-grid` (`minmax(0, 2fr) minmax(0, 1fr)` at `>=1024px`) | Verified in offline Chromium screenshots |
| Two competing primary CTAs when Resume is active | Added `syncLearnResumeHeroPrecedence()` + `MutationObserver` demoting `#btnLearnPrimaryCta` to `.qc-learn-cta-secondary` | Verified in `M553-02` + `learn_state_resume_390x844_dark.png` |
| Forking recommendation logic | Zero edits to `src/core/dashboard.js` or `getUnifiedLearnViewModel()` | Diff audit + `M553-03` |
