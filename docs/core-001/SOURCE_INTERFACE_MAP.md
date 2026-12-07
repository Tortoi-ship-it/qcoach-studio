# Source Interface Map

Every interface reused in this remediation was traced directly in the repository prior to coding:

| Domain | Source File | Reused Interface / Symbol | Usage |
|---|---|---|---|
| Auth provider & session | `index.html` | `qcoachSupabaseClient.auth.getSession()`, `getUser()`, `reauthenticate()`, `onAuthStateChange(event, session)`, `performFullSignOut()`, `qcoachCloudUser`, `qcoachCloudSession` | Provider-backed recent re-auth verification (`last_sign_in_at`), account-switch & sign-out invalidation, sign-in modal fallback |
| Volatile auth guard | `src/core/supabase-auth.js` | `QCoach.auth` | Reference pattern for strictly volatile memory auth state (never trusted from `localStorage`) |
| Account deletion UI & controller | `src/core/account-deletion.js`, `index.html` | `createAccountDeletionController()`, `createProviderReauthTracker()`, `mountAccountDeletionSettingsUi()`, `#settingsAccountDeletionPanel`, `#settingsDeleteStep1`, `#settingsDeleteStep2`, `#btnSettingsDeleteReauth`, `#settingsDeleteReauthStatus` | Two-step confirmation, provider re-auth gate, dormant `serverDeleteExecutor: null` |
| Coach modality & voice prefs | `src/coach/coach-profile.js`, `src/core/coach-speech.js` | `QCoach.coach.profile.getProfile({ user, storage })`, `QCoach.coachSpeech.getModality({ user, storage })`, `normalizeModality()` | Full modality (`text_only`, `voice_only`, `voice_text`) and account/guest-scoped voice preferences |
| Coach narration & cancellation | `src/coach/speech-engine.js`, `src/core/coach-speech.js` | `QCoach.coach.speechEngine.defaultSpeechEngine.speak(...)`, `.stop()`, `QCoach.coachSpeech.speechEngine.stop()` | Real Coach narration with caption/speech parity, deduplication, active-audio suppression, and cancellation |
| Evidence adapter | `src/coach/evidence-adapter.js` | `QCoach.coach.evidenceAdapter.buildCoachContext(...)` | Read-only validation of persisted competency gaps, placement context, and evidence provenance |
| Persisted last activity | `src/core/dashboard.js` | `QCoach.dashboard.getLastActivity({ user, instrumentId, storage })` | Scoped last activity (`id`, `type`, `title`, `instrumentId`, `updatedAt`) |
| Persisted assessment & placement | `src/core/assessment-store.js` | `QCoach.assessmentStore.loadInstrumentAssessmentState({ user, instrumentId, storage })` | Scoped `attempts`, `placement`, `competencyProfile` |
| Persisted daily plan | `index.html` | `getDailyPlanStorageKey(dateStr)` (`qcoach_u_<scope>_<inst?>plan_done_<YYYY-MM-DD>`), `state.latestPersonalisedPlan` | Verified persisted daily plan check for active `(scopeId, instrumentId, todayKey)` |
| Self-declared experience | `src/core/onboarding.js` | `QCoach.onboarding.readOnboardingState({ user, storage })` (`optionalExperience`) | Optional self-declared experience (`'returning'`, `'experienced'`); never inferred from account age/access |
| Cloud / offline status | `src/core/cloud-sync.js` | `QCoach.cloudSync.getSyncStatusSnapshot(user, { navigator })` | Fail-closed detection of `sync_failed`, `offline_pending`, and offline-without-local-history |
| Canonical Learn next action & placement | `index.html` | `getUnifiedLearnViewModel()`, `#btnLearnPrimaryCta`, `#weeklyPlanBlocks`, `#learnCurriculumGrid`, `switchTab()`, `renderLearnPathView()`, `openPlacementCheckModal()` | Next-action CTA routing and optional placement entry point (`autoStartPlacement: false`) |
| Audio & navigation lifecycle | `index.html` | `state.isPlaying`, `state.isCountingDown`, `startPlayback()`, `switchTab()`, `qcoach:instrument-changed`, `window.QCoachM57LiveBridge.getState()`, `pagehide` | Speech deferral during active audio and immediate cancellation on navigation, playback, or scope change |
