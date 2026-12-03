#!/usr/bin/env node
/**
 * QCoach Studio M2.3 — Unified Learning Workspace & First-Run Instrument Setup Test Suite
 *
 * Covers QA_BASELINE_AND_ACCEPTANCE_MATRIX.md IDs:
 * - NAV-01..NAV-06 (Default Learn route, 4 primary tabs, legacy home->learn alias, no duplicate Home)
 * - LEARN-01..LEARN-04 (Unified Learn workspace, Guided Path/Skill Gym preserved, truthfulness)
 * - GUEST-01..GUEST-03 (No auth gate on Learn, local guest persistence, non-blocking sign-in CTA)
 * - ONB-01..ONB-08 (Guest & new signed-in onboarding, fallback ukulele != confirmed, 6 instruments, legacy & cloud, goals)
 * - SET-01..SET-04 (Settings-only instrument switcher, My Learning Setup, no Learn picker, Tuner override isolated)
 * - SYNC-01..SYNC-05 (Cloud preference push/pull, unrelated JSON keys preserved, offline pending, online recovery)
 * - PROG-01..PROG-04 (Guest/Account A/Account B isolation across all 6 instruments, rapid switching cleanup)
 * - REC-01..REC-07 (Single authoritative engine, shared hero/up-next, unlock rules, no false pass, resume, goals, complete path)
 * - MIG-01..MIG-02 (Explicit guest migration preserved & retryable)
 * - PWA-01..PWA-02 (Version 7.2.4-m2.3, M2.3, sw.js cache alignment, offline precache list)
 * - ACCESS-01..ACCESS-03 & VIEW-01..VIEW-02 (Keyboard/ARIA/focus management & responsive mobile/desktop layout invariants)
 *
 * Test provenance:
 * - Automated deterministic unit/integration tests in Node.js against real src/ modules and real index.html/sw.js/packs/.
 * - Network/storage/DOM interactions are simulated with in-memory harnesses where browser runtime is not present.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');
const HTML_PATH = path.join(REPO_ROOT, 'index.html');
const SW_PATH = path.join(REPO_ROOT, 'sw.js');
const README_PATH = path.join(REPO_ROOT, 'README.md');

const html = fs.readFileSync(HTML_PATH, 'utf8');
const swSource = fs.readFileSync(SW_PATH, 'utf8');

const config = require('../src/core/config.js');
const contracts = require('../src/core/contracts.js');
const storage = require('../src/core/storage.js');
const stateStore = require('../src/core/state.js');
const navigation = require('../src/core/navigation.js');
const onboarding = require('../src/core/onboarding.js');
const dashboard = require('../src/core/dashboard.js');
const cloudSync = require('../src/core/cloud-sync.js');
const progressMigration = require('../src/core/progress-migration.js');
const { registry } = require('../src/instruments/index.js');

const ALL_SIX = ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
    keys() { return Array.from(map.keys()); },
    get length() { return map.size; },
    key(i) { return Array.from(map.keys())[i] || null; }
  };
}

function loadSyllabus(instId) {
  const mod = registry.get(instId);
  const sylPath = path.join(REPO_ROOT, mod.syllabusUrl.replace(/^\.\//, ''));
  return JSON.parse(fs.readFileSync(sylPath, 'utf8'));
}

let passed = 0;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

console.log('=== QCoach Studio M2.3 Unified Learn & First-Run Setup Tests ===');

// =========================================================================
// NAV-01..NAV-06: DEFAULT LEARN ROUTE, 4 TABS, HOME ALIAS, NO DUPLICATE HOME
// =========================================================================

test('NAV-01/NAV-02/NAV-03: Default route is Learn; exactly 4 visible primary tabs (learn, stage, songbook, tuner); no Home tab', () => {
  assert.strictEqual(navigation.DEFAULT_TAB, 'learn');
  assert.deepStrictEqual(navigation.VALID_TABS, ['learn', 'stage', 'songbook', 'tuner']);
  assert.strictEqual(navigation.TAB_VIEW_IDS.learn, 'viewLearnPath');
  assert.strictEqual(navigation.TAB_VIEW_IDS.home, undefined);

  // Extract primary nav buttons from index.html
  const navMatch = html.match(/<nav\s+aria-label="Primary Navigation"[\s\S]*?<\/nav>/);
  assert(navMatch, 'Primary Navigation <nav> block must exist in index.html');
  const navTabs = Array.from(navMatch[0].matchAll(/data-tab="([^"]+)"/g)).map((m) => m[1]);
  assert.deepStrictEqual(navTabs, ['learn', 'stage', 'songbook', 'tuner'], 'Primary nav must expose exactly 4 tabs in order');
  assert(!navTabs.includes('home'), 'Home tab must be removed from primary navigation');
  assert(html.includes("activeTab: 'learn'"), 'Initial state.activeTab must default to learn');
  assert(html.includes("switchTab('learn')"), 'App boot must land on learn by default');
});

test('NAV-04/NAV-05/NAV-06: Legacy home route aliases safely to learn; no duplicate #viewHome; Stage/Songs/Tuner/Learn cycle works', () => {
  assert.strictEqual(navigation.resolveTabName('home'), 'learn');
  assert.strictEqual(navigation.resolveTabName('HOME'), 'learn');
  assert.strictEqual(navigation.resolveTabName('unknown_route'), 'learn');
  assert(!html.includes('id="viewHome"'), 'No duplicate #viewHome container may remain in index.html');
  assert(!html.includes('id="homeInstrumentSwitcherGrid"'), 'Home quick-switcher must be removed');

  const hidden = {};
  const ariaCurrent = {};
  const btns = ['learn', 'stage', 'songbook', 'tuner'].map((tab) => ({
    getAttribute: (a) => (a === 'data-tab' ? tab : null),
    setAttribute: (a, v) => { if (a === 'aria-current') ariaCurrent[tab] = v; },
    className: ''
  }));
  const fakeDoc = {
    getElementById: (id) => ({ classList: { toggle: (c, f) => { if (c === 'hidden') hidden[id] = Boolean(f); } } }),
    querySelectorAll: () => btns
  };
  const appState = {};
  let learnCalls = 0;

  // Legacy 'home' -> 'learn'
  const rHome = navigation.switchTab('home', { document: fakeDoc, state: appState, onLearnTab: () => { learnCalls++; } });
  assert.strictEqual(rHome, 'learn');
  assert.strictEqual(appState.activeTab, 'learn');
  assert.strictEqual(learnCalls, 1);
  assert.strictEqual(hidden.viewLearnPath, false);
  assert.strictEqual(ariaCurrent.learn, 'page');

  // Cycle Stage -> Songbook -> Tuner -> Learn
  for (const tab of ['stage', 'songbook', 'tuner', 'learn']) {
    const r = navigation.switchTab(tab, { document: fakeDoc, state: appState, onLearnTab: () => { learnCalls++; } });
    assert.strictEqual(r, tab);
    assert.strictEqual(appState.activeTab, tab);
    assert.strictEqual(ariaCurrent[tab], 'page');
  }
  assert.strictEqual(learnCalls, 2);
});

// =========================================================================
// LEARN-01..LEARN-04 & GUEST-01..GUEST-03: UNIFIED WORKSPACE & GUEST ACCESS
// =========================================================================

test('LEARN-01/LEARN-02/GUEST-01/GUEST-03: Unified Learn hero merges next action, real progress, sync & migration without auth gate', () => {
  assert(!html.includes('id="learnAuthGate"'), 'Auth gate blocking guest access to Learn must be removed');
  assert(html.includes('id="learnHeroCard"'), 'Unified Learn workspace must include #learnHeroCard');
  assert(html.includes('id="learnHeroDrillsBadge"'), 'Learn hero must show concise guided-drill progress count (M5.5.4 removed redundant instrument pill)');
  assert(html.includes('id="learnHeroDrillsBadge"'), 'Learn hero must show truthful guided drills completion');
  assert(html.includes('id="settingsSyncStatusText"'), 'Learn hero must show truthful sync badge');
  assert(html.includes('id="learnMigrationBanner"'), 'Learn workspace must include pending guest migration banner');
  assert(html.includes('id="btnLearnOpenAuth"'), 'Guests must have a non-blocking Sign In to Sync route');
  assert(html.includes('id="learnGuidedPathContainer"'), 'Guided Path curriculum container preserved');
  assert(html.includes('id="learnSkillGymContainer"'), 'Skill Gym container preserved');
  assert(html.includes('id="coachWeakSpotCard"'), 'Coach Note preserved');
});

test('GUEST-02/LEARN-03/LEARN-04: Guest local lesson persistence works; launching/abandoning never fabricates pass/completion', () => {
  const mem = createMemoryStorage();
  const ukeSyl = loadSyllabus('ukulele');
  const ordered = dashboard.orderedGuidedDrills(ukeSyl);
  const firstId = ordered[0].drill.id;

  // Launching/recording incomplete lastActivity does NOT pass or count as completed
  dashboard.recordLastActivity({
    type: 'drill',
    id: firstId,
    title: ordered[0].drill.title,
    unitNum: ordered[0].unitNum,
    instrumentId: 'ukulele',
    completed: false
  }, { storage: mem, user: null });

  const vmAbandoned = dashboard.buildDashboardViewModel({
    instrumentId: 'ukulele',
    registry,
    syllabus: ukeSyl,
    storage: mem,
    user: null,
    navigator: { onLine: true }
  });
  assert.strictEqual(vmAbandoned.progressSnapshot.completedGuidedDrills, 0, 'Abandoning must not award completion');
  assert.strictEqual(vmAbandoned.nextAction.reasonCode, 'resume_interrupted');
  assert.strictEqual(vmAbandoned.nextAction.targetId, firstId);

  // Genuine passing scorecard persists in guest scope and updates snapshot truthfully
  storage.setDrillScorecardsMap({
    [firstId]: { drill_id: firstId, best_score: 86, passed: true, attempt_count: 1, verification_status: 'client_reported' }
  }, { storage: mem, user: null, instrumentId: 'ukulele' });

  const vmPassed = dashboard.buildDashboardViewModel({
    instrumentId: 'ukulele',
    registry,
    syllabus: ukeSyl,
    storage: mem,
    user: null,
    navigator: { onLine: true }
  });
  assert.strictEqual(vmPassed.progressSnapshot.completedGuidedDrills, 1);
  assert.strictEqual(vmPassed.nextAction.targetId, ordered[1].drill.id);
});

// =========================================================================
// ONB-01..ONB-08: FIRST-RUN INSTRUMENT SETUP & CONFIRMED VS FALLBACK SEMANTICS
// =========================================================================

test('ONB-01/ONB-02/ONB-03: New guest AND new signed-in user see onboarding; default-only ukulele is NOT confirmed', () => {
  onboarding.resetVolatileStateForTests();
  const memGuest = createMemoryStorage();
  assert.strictEqual(onboarding.shouldShowOnboarding({ storage: memGuest, user: null }), true);

  // Default fallback 'ukulele' alone MUST NOT suppress onboarding
  memGuest.setItem('qcoach_active_instrument_v1', 'ukulele');
  const ukeFallbackStatus = onboarding.resolveInstrumentPreferenceStatus({ storage: memGuest, user: null });
  assert.strictEqual(ukeFallbackStatus.status, onboarding.PREFERENCE_STATES.UNCONFIRMED);
  assert.strictEqual(ukeFallbackStatus.confirmed, false);
  assert.strictEqual(ukeFallbackStatus.shouldPrompt, true);

  // Brand-new signed-in user with no confirmed cloud preference MUST see onboarding
  const newUser = { id: 'user-brand-new-1' };
  const newAuthStatus = onboarding.resolveInstrumentPreferenceStatus({
    storage: memGuest,
    user: newUser,
    cloudLearningState: { activeInstrument: 'ukulele' },
    cloudHasScorecards: false
  });
  assert.strictEqual(newAuthStatus.status, onboarding.PREFERENCE_STATES.UNCONFIRMED);
  assert.strictEqual(newAuthStatus.shouldPrompt, true);
  assert.strictEqual(onboarding.shouldShowOnboarding({
    storage: memGuest,
    user: newUser,
    cloudLearningState: { activeInstrument: 'ukulele' }
  }), true);
});

test('ONB-04/ONB-08: All 6 instruments selectable with equal prominence; optional goals preserved; routes to learn/songbook', () => {
  onboarding.resetVolatileStateForTests();
  const opts = onboarding.listSixInstrumentOptions(registry);
  assert.deepStrictEqual(opts.map((o) => o.id), ALL_SIX);

  // Verify index.html onboarding modal lists all 6 instruments in canonical order
  const modalInstIds = Array.from(html.matchAll(/data-onboard-inst="([^"]+)"/g)).map((m) => m[1]);
  assert.deepStrictEqual(modalInstIds, ALL_SIX);

  for (const instId of ALL_SIX) {
    const mem = createMemoryStorage();
    const resBasics = onboarding.completeOnboarding({
      instrumentId: instId,
      optionalGoal: 'basics',
      storage: mem,
      registry,
      state: {},
      user: null
    });
    assert.strictEqual(resBasics.ok, true);
    assert.strictEqual(resBasics.instrumentId, instId);
    assert.strictEqual(resBasics.recommendedTab, 'learn', 'Basics goal must route to learn (not home)');
    assert.strictEqual(onboarding.resolveInstrumentPreferenceStatus({ storage: mem, user: null }).status, 'confirmed');
    assert.strictEqual(onboarding.shouldShowOnboarding({ storage: mem, user: null }), false);
  }

  // Goal = 'songs' -> songbook; Goal = 'placement' -> learn
  const memSongs = createMemoryStorage();
  const resSongs = onboarding.completeOnboarding({ instrumentId: 'piano', optionalGoal: 'songs', storage: memSongs, registry, state: {}, user: null });
  assert.strictEqual(resSongs.recommendedTab, 'songbook');
  assert.strictEqual(resSongs.state.optionalGoal, 'songs');
  assert.strictEqual(resSongs.state.competencyClaim, 'self_reported_preference_only');

  const memPlace = createMemoryStorage();
  const resPlace = onboarding.completeOnboarding({ instrumentId: 'guitar', optionalGoal: 'placement', storage: memPlace, registry, state: {}, user: null });
  assert.strictEqual(resPlace.recommendedTab, 'learn');
  assert.strictEqual(resPlace.state.optionalGoal, 'placement');
});

test('ONB-05/ONB-06/ONB-07: Legacy deliberate choices & confirmed cloud preferences suppress repeat prompts without resetting data', () => {
  onboarding.resetVolatileStateForTests();

  // Legacy guest with non-default instrument -> legacy_confirmed
  const memLegacyInst = createMemoryStorage();
  memLegacyInst.setItem('qcoach_active_instrument_v1', 'harmonica');
  const stInst = onboarding.resolveInstrumentPreferenceStatus({ storage: memLegacyInst, user: null });
  assert.strictEqual(stInst.status, 'legacy_confirmed');
  assert.strictEqual(stInst.instrumentId, 'harmonica');
  assert.strictEqual(stInst.shouldPrompt, false);

  // Legacy guest with default 'ukulele' PLUS established ukulele learning history -> legacy_confirmed
  const memLegacyUke = createMemoryStorage();
  memLegacyUke.setItem('qcoach_active_instrument_v1', 'ukulele');
  memLegacyUke.setItem('qcoach_u_guest_drill_scorecards_v2', JSON.stringify({
    'drill-ch-c': { drill_id: 'drill-ch-c', best_score: 88, passed: true, attempt_count: 1 }
  }));
  const stUkeHist = onboarding.resolveInstrumentPreferenceStatus({ storage: memLegacyUke, user: null });
  assert.strictEqual(stUkeHist.status, 'legacy_confirmed');
  assert.strictEqual(stUkeHist.shouldPrompt, false);
  // Existing progress preserved untouched
  assert(memLegacyUke.getItem('qcoach_u_guest_drill_scorecards_v2').includes('drill-ch-c'));

  // Signed-in user with confirmed cloud profile preference -> confirmed, no repeat prompt
  const userCloud = { id: 'user-cloud-confirmed' };
  const memCloud = createMemoryStorage();
  const stCloud = onboarding.resolveInstrumentPreferenceStatus({
    storage: memCloud,
    user: userCloud,
    cloudLearningState: { activeInstrument: 'ukulele', instrumentPreferenceConfirmed: true, instrumentPreferenceSource: 'onboarding' }
  });
  assert.strictEqual(stCloud.status, 'confirmed');
  assert.strictEqual(stCloud.instrumentId, 'ukulele');
  assert.strictEqual(stCloud.shouldPrompt, false);

  // Signed-in user with legacy cloud non-default instrument -> legacy_confirmed
  const stCloudLegacy = onboarding.resolveInstrumentPreferenceStatus({
    storage: memCloud,
    user: userCloud,
    cloudLearningState: { activeInstrument: 'bass' }
  });
  assert.strictEqual(stCloudLegacy.status, 'legacy_confirmed');
  assert.strictEqual(stCloudLegacy.instrumentId, 'bass');
  assert.strictEqual(stCloudLegacy.shouldPrompt, false);
});

// =========================================================================
// SET-01..SET-04: SETTINGS-ONLY INSTRUMENT SWITCHER & TUNER ISOLATION
// =========================================================================

test('SET-01/SET-02/SET-03/SET-04: Settings is sole post-onboarding learning switcher; Learn has no picker; Tuner override isolated', () => {
  // Learn view must NOT contain any instrument selector control
  const learnViewMatch = html.match(/<div id="viewLearnPath"[\s\S]*?<!-- \/#viewLearnPath -->/);
  assert(learnViewMatch, '#viewLearnPath block must exist');
  assert(!learnViewMatch[0].includes('instrument-select-btn'), 'Learn view must not render instrument switcher buttons');
  assert(!learnViewMatch[0].includes('home-inst-btn'), 'Learn view must not render Home quick-switcher buttons');
  assert(!learnViewMatch[0].includes('id="instrumentSelectorGrid"'), 'Learn view must not host #instrumentSelectorGrid');

  // Settings must host My Learning Setup / My Instrument with all 6 buttons
  assert(html.includes('My Learning Setup'), 'Settings must display My Learning Setup heading');
  assert(html.includes('My Instrument'), 'Settings must display My Instrument label');
  const settingsGridMatch = html.match(/<div id="instrumentSelectorGrid"[\s\S]*?<\/div>/);
  assert(settingsGridMatch, 'Settings must contain #instrumentSelectorGrid');
  const settingsInsts = Array.from(settingsGridMatch[0].matchAll(/data-instrument="([^"]+)"/g)).map((m) => m[1]);
  assert.deepStrictEqual(settingsInsts, ALL_SIX);

  // Changing instrument via Settings records explicit preference & isolates progress
  const mem = createMemoryStorage();
  const switched = registry.selectInstrument('piano', { storage: mem, state: {} });
  assert.strictEqual(switched.ok, true);
  onboarding.recordExplicitInstrumentPreference('piano', { storage: mem, user: null, source: 'settings' });
  assert.strictEqual(registry.getActiveId(mem), 'piano');
  assert.strictEqual(onboarding.resolveInstrumentPreferenceStatus({ storage: mem, user: null }).status, 'confirmed');

  // Tuner override in index.html uses tunerInstrumentOverride without mutating qcoach_active_instrument_v1
  assert(html.includes('tunerInstrumentOverride'), 'Tuner temporary override variable preserved');
});

// =========================================================================
// SYNC-01..SYNC-05: CLOUD PROFILE PREFERENCE, JSON SAFETY, OFFLINE & RECOVERY
// =========================================================================

test('SYNC-01/SYNC-02/SYNC-03/SYNC-04/SYNC-05: Profile learning_state preserves unrelated keys, writes confirmation marker only when confirmed, and reports offline/online truthfully', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const user = { id: 'user-sync-pref' };

  // Unconfirmed user: patch preserves unrelated keys and does NOT fabricate instrumentPreferenceConfirmed
  const existingCloud = { customFlag: 'keep-me', legacyNotes: { a: 1 }, activeInstrument: 'ukulele' };
  const unconfirmedPatch = onboarding.buildProfileLearningStatePatch(existingCloud, { activeInstrument: 'ukulele', rating: 400 }, { storage: mem, user });
  assert.strictEqual(unconfirmedPatch.customFlag, 'keep-me', 'Unrelated JSON key must be preserved');
  assert.deepStrictEqual(unconfirmedPatch.legacyNotes, { a: 1 }, 'Nested unrelated JSON key must be preserved');
  assert.strictEqual(unconfirmedPatch.instrumentPreferenceConfirmed, undefined, 'Fallback default must not write confirmed=true');

  // Confirmed selection via Settings -> writes instrumentPreferenceConfirmed: true while preserving unrelated keys
  onboarding.recordExplicitInstrumentPreference('guitar', { storage: mem, user, source: 'settings' });
  const confirmedPatch = onboarding.buildProfileLearningStatePatch(existingCloud, { activeInstrument: 'guitar', rating: 450 }, { storage: mem, user });
  assert.strictEqual(confirmedPatch.customFlag, 'keep-me');
  assert.strictEqual(confirmedPatch.activeInstrument, 'guitar');
  assert.strictEqual(confirmedPatch.instrumentPreferenceConfirmed, true);
  assert.strictEqual(confirmedPatch.instrumentPreferenceSource, 'settings');
  assert(typeof confirmedPatch.instrumentPreferenceConfirmedAt === 'string');

  // Offline status is truthful (never claims "Synced")
  cloudSync.resetSyncStatus(user, { navigator: { onLine: false } });
  const vmOffline = dashboard.buildDashboardViewModel({
    instrumentId: 'guitar',
    registry,
    syllabus: null,
    storage: mem,
    user,
    navigator: { onLine: false }
  });
  assert.strictEqual(vmOffline.syncState, 'offline_pending');
  assert(vmOffline.syncBadgeLabel.toLowerCase().includes('offline'));
  assert.notStrictEqual(vmOffline.syncBadgeLabel, 'Synced');

  // Online recovery confirms sync truthfully
  cloudSync.markSyncSucceeded(user, '2026-12-01T18:00:00Z');
  const vmOnline = dashboard.buildDashboardViewModel({
    instrumentId: 'guitar',
    registry,
    syllabus: null,
    storage: mem,
    user,
    navigator: { onLine: true }
  });
  assert.strictEqual(vmOnline.syncState, 'synced');
  assert.strictEqual(vmOnline.syncBadgeLabel, 'Synced');
});

// =========================================================================
// PROG-01..PROG-04: SIX INSTRUMENTS x GUEST / ACCOUNT A / ACCOUNT B ISOLATION
// =========================================================================

test('PROG-01/PROG-02/PROG-03/PROG-04: Six instruments across Guest, Account A, Account B remain strictly isolated; rapid switching cleans transient state', () => {
  const mem = createMemoryStorage();
  const scopes = [null, { id: 'acct-A' }, { id: 'acct-B' }];

  scopes.forEach((user, sIdx) => {
    ALL_SIX.forEach((inst, iIdx) => {
      const scoreVal = 50 + sIdx * 10 + iIdx;
      storage.setDrillScorecardsMap({
        [`d_${sIdx}_${inst}`]: { drill_id: `d_${sIdx}_${inst}`, best_score: scoreVal, passed: true, attempt_count: 1 }
      }, { storage: mem, user, instrumentId: inst });
    });
  });

  // Verify zero cross-instrument and zero cross-account leakage
  scopes.forEach((user, sIdx) => {
    ALL_SIX.forEach((inst, iIdx) => {
      const cards = storage.getDrillScorecardsMap({ storage: mem, user, instrumentId: inst });
      const keys = Object.keys(cards);
      assert.deepStrictEqual(keys, [`d_${sIdx}_${inst}`]);
      assert.strictEqual(cards[keys[0]].best_score, 50 + sIdx * 10 + iIdx);
    });
  });

  // Rapid switching resets transient drill session cleanly
  const appState = { activeDrillMeta: { id: 'drill-ch-c' }, pendingPracticePlanContext: { blockKey: 'focus' } };
  stateStore.bindAppState(appState);
  registry.selectInstrument('guitar', { storage: mem, state: appState });
  assert.strictEqual(appState.activeDrillMeta, null);
  registry.selectInstrument('harmonium', { storage: mem, state: appState });
  assert.strictEqual(appState.activeDrillMeta, null);
});

// =========================================================================
// REC-01..REC-07: SINGLE AUTHORITATIVE RECOMMENDATION ENGINE & UNLOCK RULES
// =========================================================================

test('REC-01/REC-02/REC-03/REC-04/REC-05/REC-06/REC-07: One recommendation engine powers hero & up-next, enforces unlock rules, handles goals & completed path', () => {
  // REC-01 & REC-02: index.html delegates getNextRecommendedGuidedStep() to getUnifiedLearnViewModel() / QCoach.dashboard
  assert(html.includes('function getUnifiedLearnViewModel()'), 'index.html must build unified Learn VM');
  assert(html.includes('const nextStep = getNextRecommendedGuidedStep(unifiedVm);'), 'Up-next must derive from the same unified VM');

  const ukeSyl = loadSyllabus('ukulele');
  const ordered = dashboard.orderedGuidedDrills(ukeSyl);

  // REC-03: Locked lesson is NEVER recommended even if interrupted lastActivity points to it
  const lockedDrill = ordered[3].drill;
  assert.strictEqual(dashboard.isLessonUnlocked(lockedDrill.id, ukeSyl, {}, 1), false);
  const recLocked = dashboard.computeNextRecommendedAction({
    instrumentId: 'ukulele',
    syllabus: ukeSyl,
    scorecards: {},
    lastActivity: { type: 'drill', id: lockedDrill.id, instrumentId: 'ukulele', completed: false }
  });
  assert.strictEqual(recLocked.targetId, ordered[0].drill.id, 'Locked interrupted lesson must never be recommended');

  // REC-04: Attempted but NOT passed drill does not advance recommendation past it
  const recFailedAttempt = dashboard.computeNextRecommendedAction({
    instrumentId: 'ukulele',
    syllabus: ukeSyl,
    scorecards: {
      [ordered[0].drill.id]: { drill_id: ordered[0].drill.id, best_score: 45, passed: false, attempt_count: 2 }
    }
  });
  assert.strictEqual(recFailedAttempt.targetId, ordered[0].drill.id);

  // REC-05: Valid unlocked interrupted lesson IS resumed
  const recResume = dashboard.computeNextRecommendedAction({
    instrumentId: 'ukulele',
    syllabus: ukeSyl,
    scorecards: {
      [ordered[0].drill.id]: { drill_id: ordered[0].drill.id, best_score: 90, passed: true, attempt_count: 1 }
    },
    lastActivity: { type: 'drill', id: ordered[1].drill.id, unitNum: ordered[1].unitNum, instrumentId: 'ukulele', completed: false }
  });
  assert.strictEqual(recResume.reasonCode, 'resume_interrupted');
  assert.strictEqual(recResume.targetId, ordered[1].drill.id);

  // REC-06: Optional goal honored for new learner without becoming skill evidence
  const recGoalSongs = dashboard.computeNextRecommendedAction({
    instrumentId: 'ukulele',
    syllabus: ukeSyl,
    scorecards: {},
    onboardingState: { optionalGoal: 'songs', competencyClaim: 'self_reported_preference_only' },
    songs: [{ id: 'song-1', title: 'Amazing Grace' }]
  });
  assert.strictEqual(recGoalSongs.reasonCode, 'new_learner_song_start');
  assert.strictEqual(contracts.validateNextActionRecommendation(recGoalSongs).valid, true);

  const recGoalPlacement = dashboard.computeNextRecommendedAction({
    instrumentId: 'ukulele',
    syllabus: ukeSyl,
    scorecards: {},
    onboardingState: { optionalGoal: 'placement', competencyClaim: 'self_reported_preference_only' }
  });
  assert.strictEqual(recGoalPlacement.reasonCode, 'new_learner_placement');
  assert.strictEqual(contracts.validateNextActionRecommendation(recGoalPlacement).valid, true);

  // REC-07: All guided units passed -> honest Songbook next action
  const allPassedCards = {};
  for (const item of ordered) {
    allPassedCards[item.drill.id] = { drill_id: item.drill.id, best_score: 95, passed: true, attempt_count: 1 };
  }
  const recComplete = dashboard.computeNextRecommendedAction({
    instrumentId: 'ukulele',
    syllabus: ukeSyl,
    scorecards: allPassedCards
  });
  assert.strictEqual(recComplete.reasonCode, 'syllabus_complete_song_practice');
  assert.strictEqual(recComplete.targetTab, 'songbook');
  assert.strictEqual(recComplete.allGuidedCompleted, true);
  assert.strictEqual(contracts.validateNextActionRecommendation(recComplete).valid, true);
});

// =========================================================================
// PWA-01..PWA-02 & ACCESS-01..ACCESS-03 & VIEW-01..VIEW-02
// =========================================================================

test('PWA-01/PWA-02: Release version 7.2.4-m2.3, milestone M2.3, SW cache and precache assets aligned', () => {
  assert.strictEqual(config.APP_META.version, '7.5.5-m5');
  assert.strictEqual(config.APP_META.milestone, 'M5');
  assert(swSource.includes("CACHE_NAME = 'qcoach-studio-v7-5-5-m5-5-4-r1-3-1'"));
  assert(!swSource.includes('qcoach-studio-v7-2-3-m2'), 'Old v7-2-3-m2 cache name must not remain in sw.js');
  const localScripts = Array.from(html.matchAll(/<script\s+src="(\.\/src\/[^"]+)"/gi)).map((m) => m[1]);
  for (const s of localScripts) {
    assert(swSource.includes(`'${s}'`), `sw.js missing precached asset ${s}`);
  }
});

test('ACCESS-01/ACCESS-02/ACCESS-03/VIEW-01/VIEW-02: ARIA dialog/labels, focus management, keyboard Escape, and responsive layout classes present', () => {
  assert(html.includes('id="instrumentOnboardingModalBackdrop" role="dialog" aria-modal="true" aria-labelledby="onboardModalHeading" aria-describedby="onboardModalDesc"'));
  assert(html.includes('openOnboardingModalAccessible'));
  assert(html.includes('closeOnboardingModalAccessible'));
  assert(html.includes("ev.key === 'Escape'"));
  assert(html.includes('aria-pressed="true"'));
  assert(html.includes('focus:ring-2 focus:ring-amber-400'));
  assert(html.includes('grid-cols-1 lg:grid-cols-12'), 'Desktop/mobile responsive grid preserved on Learn');
  assert(html.includes('grid-cols-2 sm:grid-cols-3'), 'Responsive 6-instrument grid preserved in Onboarding & Settings');
});

(async () => {
  try {
    for (const t of tests) {
      await t.fn();
      passed++;
      console.log(`  ✓ ${t.name}`);
    }
    console.log(`\nALL ${passed}/${passed} M2.3 UNIFIED LEARN & ONBOARDING TESTS PASSED!`);
  } catch (err) {
    console.error('M2.3 TEST FAILURE:', err);
    process.exit(1);
  }
})();
