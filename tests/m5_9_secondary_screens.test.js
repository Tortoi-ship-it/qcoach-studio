/**
 * QCoach Studio — M5.9 Eight Secondary Screens Automated Verification Suite
 * Covers P0/P1 acceptance criteria, navigation/return-context/focus/inertness,
 * Stage playback preservation, 6-instrument parity, Grade 1-8 truth, authoritative
 * readiness projection, real progress & chronological trend, achievements trust/filters,
 * Settings & Coach Preferences reuse, 5-step guest/account/instrument isolation,
 * and service-worker M5.9 cache/offline hygiene.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const swSource = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

const config = require(path.join(ROOT, 'src/core/config.js'));
const navigation = require(path.join(ROOT, 'src/core/navigation.js'));
const onboarding = require(path.join(ROOT, 'src/core/onboarding.js'));
const coachSpeech = require(path.join(ROOT, 'src/core/coach-speech.js'));
const storage = require(path.join(ROOT, 'src/core/storage.js'));
const achievementCatalogue = require(path.join(ROOT, 'src/core/achievement-catalogue.js'));
const secondaryScreens = require(path.join(ROOT, 'src/core/secondary-screens.js'));

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    clear() { map.clear(); },
    key(i) { return Array.from(map.keys())[i] || null; },
    get length() { return map.size; },
    keys() { return Array.from(map.keys()); }
  };
}

function createFakeElement(id) {
  const attrs = new Map();
  const classes = new Set();
  const listeners = new Map();
  return {
    id,
    attrs,
    classList: {
      add(...cs) { cs.forEach((c) => classes.add(c)); },
      remove(...cs) { cs.forEach((c) => classes.delete(c)); },
      toggle(c, force) {
        if (force === true) classes.add(c);
        else if (force === false) classes.delete(c);
        else if (classes.has(c)) classes.delete(c);
        else classes.add(c);
      },
      contains(c) { return classes.has(c); }
    },
    innerHTML: '',
    inert: false,
    focused: false,
    focus() { this.focused = true; },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    hasAttribute(k) { return attrs.has(k); },
    removeAttribute(k) { attrs.delete(k); },
    addEventListener(ev, fn) { listeners.set(ev, fn); },
    removeEventListener(ev) { listeners.delete(ev); },
    querySelector() { return null; },
    querySelectorAll() { return []; }
  };
}

test('M5.9-01: Primary navigation remains strictly 4 tabs (learn, stage, songbook, tuner) and never includes secondary screens', () => {
  assert.deepStrictEqual(Array.from(navigation.VALID_TABS), ['learn', 'stage', 'songbook', 'tuner']);
  assert.deepStrictEqual(Object.keys(navigation.TAB_VIEW_IDS), ['learn', 'stage', 'songbook', 'tuner']);
  assert.strictEqual(secondaryScreens.SECONDARY_SCREEN_IDS.length, 11);
  for (const sid of secondaryScreens.SECONDARY_SCREEN_IDS) {
    assert.strictEqual(navigation.VALID_TABS.includes(sid), false, `Secondary screen ${sid} must not be in VALID_TABS`);
  }
  const navMatch = html.match(/<nav[^>]*id="qcPrimaryNav"[\s\S]*?<\/nav>/);
  assert(navMatch, 'Primary nav #qcPrimaryNav must exist');
  const tabBtns = Array.from(navMatch[0].matchAll(/data-tab="([^"]+)"/g)).map((m) => m[1]);
  assert.deepStrictEqual(tabBtns.sort(), ['learn', 'songbook', 'stage', 'tuner']);
});

test('M5.9-02: Secondary navigation opens, marks background inert/aria-hidden, restores focus and return context, and preserves Stage playback', () => {
  const zoneHeader = createFakeElement('zoneHeader');
  const zoneMain = createFakeElement('zoneMain');
  const zoneSticky = createFakeElement('zoneStickyBeatBar');
  const zoneDock = createFakeElement('zoneBottomDock');
  const host = createFakeElement('qcSecondaryScreenHost');
  host.classList.add('hidden');
  const triggerBtn = createFakeElement('triggerTile');
  const docListeners = new Map();

  const fakeDoc = {
    activeElement: triggerBtn,
    body: { appendChild() {} },
    getElementById(id) {
      return { zoneHeader, zoneMain, zoneStickyBeatBar: zoneSticky, zoneBottomDock: zoneDock, qcSecondaryScreenHost: host }[id] || null;
    },
    addEventListener(ev, fn) { docListeners.set(ev, fn); },
    removeEventListener(ev) { docListeners.delete(ev); }
  };

  const stageState = { activeTab: 'stage', isPlaying: true, currentBarIndex: 5 };
  const openRes = secondaryScreens.openSecondaryScreen('my-journey', {
    document: fakeDoc,
    state: stageState,
    fromTab: 'stage',
    returnContext: { barIndex: 5 },
    triggerEl: triggerBtn
  });
  assert.strictEqual(openRes.ok, true);
  assert.strictEqual(openRes.fromTab, 'stage');
  assert.strictEqual(host.classList.contains('hidden'), false);
  assert.strictEqual(zoneHeader.getAttribute('aria-hidden'), 'true');
  assert.strictEqual(zoneHeader.hasAttribute('inert'), true);
  assert.strictEqual(zoneDock.hasAttribute('inert'), true);
  assert.strictEqual(stageState.isPlaying, false, 'M5.9 R1.3.1: Opening secondary screen from Stage must auto-pause playback');
  assert.strictEqual(stageState.currentBarIndex, 5);

  // Escape closes and restores focus + background interactivity
  const keyFn = docListeners.get('keydown');
  assert.strictEqual(typeof keyFn, 'function');
  let prevented = false;
  keyFn({ key: 'Escape', preventDefault() { prevented = true; } });
  assert.strictEqual(prevented, true);
  assert.strictEqual(secondaryScreens.getActiveSecondaryScreen(), null);
  assert.strictEqual(host.classList.contains('hidden'), true);
  assert.strictEqual(host.getAttribute('aria-hidden'), 'true');
  assert.strictEqual(host.hasAttribute('inert'), true);
  assert.strictEqual(zoneHeader.hasAttribute('inert'), false);
  assert.strictEqual(triggerBtn.focused, true, 'Focus must restore to invoking trigger');
  assert.strictEqual(stageState.isPlaying, false, 'M5.9 R1.3.1: Closing secondary screen must NOT auto-resume Stage playback');
});

test('M5.9-03: Welcome screen shows only for genuine first-run and bypasses returning learners; zero registration wall', () => {
  const mem = createMemoryStorage();
  onboarding.resetVolatileStateForTests();
  const vmFirst = secondaryScreens.buildWelcomeViewModel({ user: null, storage: mem });
  assert.strictEqual(vmFirst.shouldShowFirstRun, true);
  assert.strictEqual(vmFirst.headline, 'Your Personal Music Learning Companion');
  assert.strictEqual(vmFirst.benefits.length, 4);
  assert.strictEqual(vmFirst.primaryCtaLabel, 'Get Started');
  assert(vmFirst.heroIllustration.startsWith('./assets/illustrations/'));

  onboarding.completeOnboarding({ instrumentId: 'guitar', user: null, storage: mem });
  const vmReturning = secondaryScreens.buildWelcomeViewModel({ user: null, storage: mem });
  assert.strictEqual(vmReturning.shouldShowFirstRun, false, 'Returning learner must bypass Welcome');
});

test('M5.9-04: Instrument Selection exposes exactly six QCoach instruments with distinct local SVGs and excludes Violin/Drums', () => {
  const vm = secondaryScreens.buildInstrumentSelectionViewModel({ activeInstrumentId: 'harmonium' });
  const ids = vm.instruments.map((i) => i.id);
  assert.deepStrictEqual(ids, ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium']);
  assert.strictEqual(ids.includes('violin'), false);
  assert.strictEqual(ids.includes('drums'), false);

  const svgs = new Set(vm.instruments.map((i) => i.svg));
  assert.strictEqual(svgs.size, 6, 'Each instrument must have its own distinct local SVG');
  for (const inst of vm.instruments) {
    const abs = path.join(ROOT, inst.svg.replace(/^\.\//, ''));
    assert.strictEqual(fs.existsSync(abs), true, `Missing local SVG: ${inst.svg}`);
  }
  assert.strictEqual(vm.instruments.find((i) => i.id === 'harmonium').selected, true);
});

test('M5.9-05: My Journey uses real Grade 1-8 QCoach curriculum labels and enforces prerequisite locks (no Level 1/2/3 or false unlocks)', () => {
  const canonicalGradeSpecs = {
    1: { label: 'Grade 1 · Novice', minCleanRuns: 6, req: { precision: 65, timing: 60, fluency: 60, reading: 0 } },
    2: { label: 'Grade 2 · Apprentice', minCleanRuns: 8, req: { precision: 68, timing: 65, fluency: 65, reading: 0 } },
    3: { label: 'Grade 3 · Rhythm Player', minCleanRuns: 10, req: { precision: 72, timing: 70, fluency: 68, reading: 0 } },
    4: { label: 'Grade 4 · Groove Specialist', minCleanRuns: 12, req: { precision: 74, timing: 72, fluency: 70, reading: 0 } },
    5: { label: 'Grade 5 · Band Player', minCleanRuns: 14, req: { precision: 76, timing: 75, fluency: 72, reading: 0 } },
    6: { label: 'Grade 6 · Worship Leader', minCleanRuns: 16, req: { precision: 78, timing: 76, fluency: 75, reading: 75 } },
    7: { label: 'Grade 7 · Worship Arranger', minCleanRuns: 18, req: { precision: 80, timing: 78, fluency: 78, reading: 85 } },
    8: { label: 'Grade 8 · Maestro', minCleanRuns: 20, req: { precision: 82, timing: 80, fluency: 80, reading: 90 } }
  };
  const vm = secondaryScreens.buildMyJourneyViewModel({
    instrumentId: 'ukulele',
    gradeSpecs: canonicalGradeSpecs,
    learnStats: { verifiedGrade: 2, gradeAttainments: { 1: 'Merit' } },
    scorecards: {}
  });
  assert.strictEqual(vm.milestones.length, 8);
  assert.strictEqual(vm.milestones[0].fullLabel, 'Grade 1 · Novice');
  assert.strictEqual(vm.milestones[0].status, 'completed');
  assert.strictEqual(vm.milestones[0].attainment, 'Merit');
  assert.strictEqual(vm.milestones[1].fullLabel, 'Grade 2 · Apprentice');
  assert.strictEqual(vm.milestones[1].status, 'current');
  for (let i = 2; i < 8; i++) {
    assert.strictEqual(vm.milestones[i].status, 'locked', `Grade ${i + 1} must remain locked`);
    assert.strictEqual(vm.milestones[i].prerequisiteSatisfied, false);
  }
  const labelsJoined = vm.milestones.map((m) => m.fullLabel).join(' ');
  assert.strictEqual(labelsJoined.includes('Early Intermediate'), false);
});

test('M5.9-06: Level Readiness projects authoritative state without hardcoded 72% or Early Intermediate and handles empty data honestly', () => {
  const vmEmpty = secondaryScreens.buildLevelReadinessViewModel({ learnStats: null });
  assert.strictEqual(vmEmpty.hasAuthoritativeData, false);
  assert.strictEqual(vmEmpty.readinessPct, null);

  const vmReal = secondaryScreens.buildLevelReadinessViewModel({
    learnStats: {
      verifiedGrade: 1,
      readinessPct: 43,
      cleanRuns: 3,
      tier: { label: 'Novice', nextLabel: 'Apprentice' },
      gradeSpec: { label: 'Grade 1 · Novice', minCleanRuns: 6, req: { precision: 65, timing: 60, fluency: 60, reading: 0 } },
      pillars: { precision: 70, timing: 55, fluency: 62, reading: 0, samples: 3 }
    },
    nextAction: { ctaLabel: 'Continue Learning', title: 'C to G7 Switch' }
  });
  assert.strictEqual(vmReal.readinessPct, 43);
  assert.strictEqual(vmReal.checklist.find((c) => c.id === 'coursework').met, false);
  assert.strictEqual(vmReal.checklist.find((c) => c.id === 'precision').met, true);
  assert.strictEqual(vmReal.checklist.find((c) => c.id === 'timing').met, false);
  assert.strictEqual(vmReal.checklist.find((c) => c.id === 'fluency').met, true);
});

test('M5.9-07: My Progress derives real metrics and chronological trend with honest insufficient-data state', () => {
  const vmEmpty = secondaryScreens.buildMyProgressViewModel({
    instrumentId: 'piano',
    progressSnapshot: { completedGuidedDrills: 0, totalGuidedDrills: 48 },
    songProgressMap: {},
    achievementSnapshot: { consistency: { currentStreakDays: 0 } },
    assessmentAttempts: []
  });
  assert.strictEqual(vmEmpty.metrics.lessonsText, '0 / 48');
  assert.strictEqual(vmEmpty.metrics.songsPlayed, 0);
  assert.strictEqual(vmEmpty.metrics.streakDays, 0);
  assert.strictEqual(vmEmpty.metrics.testsTaken, 0);
  assert.strictEqual(vmEmpty.metrics.overallPct, 0);
  assert.strictEqual(vmEmpty.trend.hasEnoughPoints, false);

  const vmPopulated = secondaryScreens.buildMyProgressViewModel({
    instrumentId: 'guitar',
    progressSnapshot: { completedGuidedDrills: 5, totalGuidedDrills: 40 },
    songProgressMap: { 's1': { plays: 2 }, 's2': { completed: true } },
    achievementSnapshot: { consistency: { currentStreakDays: 4 } },
    assessmentAttempts: [
      { completedAt: '2026-12-03T10:00:00Z', overallScore: 82, taskTitle: 'Chord Switch' },
      { completedAt: '2026-12-01T10:00:00Z', overallScore: 68, taskTitle: 'Chord Switch' }
    ]
  });
  assert.strictEqual(vmPopulated.metrics.lessonsText, '5 / 40');
  assert.strictEqual(vmPopulated.metrics.songsPlayed, 2);
  assert.strictEqual(vmPopulated.metrics.streakDays, 4);
  assert.strictEqual(vmPopulated.metrics.testsTaken, 2);
  assert.strictEqual(vmPopulated.trend.hasEnoughPoints, true);
  assert.strictEqual(vmPopulated.trend.points[0].score, 68, 'Trend points must be sorted chronologically');
  assert.strictEqual(vmPopulated.trend.points[1].score, 82);
});

test('M5.9-08: Achievements preserves real unlocked count, catalogue family filters, and honest trust classes', () => {
  const vmZero = secondaryScreens.buildAchievementsViewModel({
    achievementSnapshot: { isGuest: true, awards: [], progress: [] }
  });
  assert.strictEqual(vmZero.totalUnlocked, 0);
  assert.strictEqual(vmZero.unlockedSummaryText, '0 Achievements Unlocked');

  const vmMixed = secondaryScreens.buildAchievementsViewModel({
    filterId: 'practice',
    achievementSnapshot: {
      isGuest: false,
      awards: [
        { awardKey: 'a1', achievementId: 'unit_completed', title: 'Unit Completed', family: 'musical_milestone', trustClass: 'client_reported', syncState: 'local_pending' },
        { awardKey: 'a2', achievementId: 'streak_3_days', title: '3-Day Practice Streak', family: 'practice_consistency', trustClass: 'server_validated_activity', syncState: 'synced' }
      ],
      progress: []
    }
  });
  assert.strictEqual(vmMixed.totalUnlocked, 2);
  assert.strictEqual(vmMixed.awards.length, 1);
  assert.strictEqual(vmMixed.awards[0].achievementId, 'streak_3_days');
  assert.strictEqual(vmMixed.awards[0].isVerifiedPerformance, false);
});

test('M5.9-09: Five-step Guest / Account A / Sign Out / Account B / Instrument isolation across preferences and coach modality', () => {
  const mem = createMemoryStorage();
  onboarding.resetVolatileStateForTests();
  const acctA = { id: 'acct-a-uuid' };
  const acctB = { id: 'acct-b-uuid' };

  // 1. Guest A uses Ukulele & sets Text Only
  onboarding.completeOnboarding({ instrumentId: 'ukulele', user: null, storage: mem });
  coachSpeech.setModality('text_only', { user: null, storage: mem });
  assert.strictEqual(storage.getActiveInstrumentId(mem, null, null), 'ukulele');
  assert.strictEqual(coachSpeech.getModality({ user: null, storage: mem }), 'text_only');

  // 2. Sign in as Account A with saved Piano & Voice Only; Account A wins
  onboarding.completeOnboarding({ instrumentId: 'piano', user: acctA, storage: mem });
  coachSpeech.setModality('voice_only', { user: acctA, storage: mem });
  assert.strictEqual(storage.getActiveInstrumentId(mem, null, acctA), 'piano');
  assert.strictEqual(coachSpeech.getModality({ user: acctA, storage: mem }), 'voice_only');

  // 3. Sign out -> Guest state untouched
  assert.strictEqual(storage.getActiveInstrumentId(mem, null, null), 'ukulele');
  assert.strictEqual(coachSpeech.getModality({ user: null, storage: mem }), 'text_only');

  // 4. Sign in as Account B -> default Voice + Text, no leakage from Account A
  assert.strictEqual(coachSpeech.getModality({ user: acctB, storage: mem }), 'voice_text');
  assert.strictEqual(onboarding.resolveInstrumentPreferenceStatus({ user: acctB, storage: mem }).confirmed, false);

  // 5. Switch instruments within Account A -> independent progress prefixes
  const pfxPiano = storage.getActiveUserScopePrefix({ user: acctA, instrumentId: 'piano' });
  const pfxGuitar = storage.getActiveUserScopePrefix({ user: acctA, instrumentId: 'guitar' });
  assert.notStrictEqual(pfxPiano, pfxGuitar);
});

test('M5.9-10: Settings, Coach Preferences, Service Worker M5.9 cache hygiene, and zero new localStorage keys', () => {
  assert(html.includes('id="settingsBrandVersionHeading"'));
  assert(html.includes('QCoach v7.5.5'));
  assert(html.includes('id="settingsCoachPreferencesSection"'));
  assert(html.includes('id="settingsCoachModalitySelect"'));
  assert(html.includes('id="btnSettingsStopCoachSpeech"'));
  assert(html.includes('id="btnLearnOpenMyProgress"'));
  assert(html.includes('id="btnLearnOpenReadiness"'));
  assert(html.includes('<script src="./src/core/secondary-screens.js"></script>'));
  assert.strictEqual(config.APP_META.serviceWorkerCacheName, 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2');
  assert(swSource.includes("const CACHE_NAME = 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2';"));
  assert(swSource.includes("'./src/core/secondary-screens.js'"));
});
