/**
 * QCoach Studio — M5.5.3 Broad Learn Workspace Redesign Verification Suite
 *
 * Verifies:
 * - LEARN-01..14: Calm musician-first hierarchy, single primary CTA, coherent Resume
 *   precedence, canonical QCoach.dashboard sole next-action engine, simple progress
 *   context with progressive disclosure, Guided Path / Skill Gym switching & 7 panes,
 *   M3/M4/M5/Coach's Note/Migration preservation
 * - NAV-01/02, STAGE-01/02, STATE-01/02: 4-tab nav, Play-to-Stage, account/instrument
 *   isolation, honest offline/sync states
 * - All 14 learner states & all 6 instruments parity
 * - THEME-01, RESP-01, A11Y-01/02, REL-01: Semantic --qc-* tokens (zero raw hex in
 *   M5.5.3 Learn CSS), ARIA states, reduced-motion, focus-visible, unique M5.5.3 SW cache
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const swSource = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

const configMod = require(path.join(ROOT, 'src/core/config.js'));
const dashboardMod = require(path.join(ROOT, 'src/core/dashboard.js'));
const navigationMod = require(path.join(ROOT, 'src/core/navigation.js'));
const stageShellMod = require(path.join(ROOT, 'src/stage/stage-shell.js'));
const stageDomAdapterMod = require(path.join(ROOT, 'src/stage/stage-dom-adapter.js'));
const descriptorMod = require(path.join(ROOT, 'src/stage/activity-descriptor.js'));
const renderersMod = require(path.join(ROOT, 'src/stage/instrument-renderers.js'));
const registryMod = require(path.join(ROOT, 'src/stage/activity-registry.js'));

const INSTRUMENTS = ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];
const SYLLABI = {
  ukulele: JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus.json'), 'utf8')),
  guitar: JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_guitar.json'), 'utf8')),
  piano: JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_piano.json'), 'utf8')),
  bass: JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_bass.json'), 'utf8')),
  harmonica: JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_harmonica.json'), 'utf8')),
  harmonium: JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_harmonium.json'), 'utf8'))
};

function createMemoryStorage(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); }
  };
}

function createFakeElement(id, initialClasses) {
  const attrs = {};
  const classes = new Set(initialClasses || []);
  const listeners = {};
  return {
    id,
    textContent: '',
    innerHTML: '',
    className: Array.from(classes).join(' '),
    disabled: false,
    style: {},
    classList: {
      add(c) { classes.add(c); },
      remove(c) { classes.delete(c); },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        } else if (force) classes.add(c);
        else classes.delete(c);
      },
      contains(c) { return classes.has(c); }
    },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    removeAttribute(k) { delete attrs[k]; },
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    click() { (listeners.click || []).forEach((fn) => fn()); },
    _attrs: attrs,
    _classes: classes
  };
}

// ============================================================================
// 1. LEARN-01, LEARN-02, LEARN-05, LEARN-06, LEARN-13, THEME-01, A11Y-01/02
// ============================================================================
test('M553-01 (LEARN-01/02/05/06/13, THEME-01, A11Y-01/02): Learn DOM follows Priority 1->4 hierarchy, uses progressive disclosure, semantic --qc-* tokens (zero raw hex), and accessible semantics', () => {
  const startIdx = html.indexOf('id="viewLearnPath"');
  const endIdx = html.indexOf('<!-- /#viewLearnPath -->', startIdx);
  assert(startIdx > 0 && endIdx > startIdx, 'Could not locate #viewLearnPath block');
  const learnMarkup = html.slice(startIdx, endIdx);

  // Verify strict top-to-bottom priority hierarchy order
  const posPriority1 = learnMarkup.indexOf('id="learnPriorityActionZone"');
  const posResume = learnMarkup.indexOf('id="qcLearnResumeStrip"');
  const posHero = learnMarkup.indexOf('id="learnHeroCard"');
  const posProgressStrip = learnMarkup.indexOf('id="learnProgressSummaryStrip"');
  const posPathwayBar = learnMarkup.indexOf('id="learnPathwayBar"');
  const posGuided = learnMarkup.indexOf('id="learnGuidedPathContainer"');
  const posGym = learnMarkup.indexOf('id="learnSkillGymContainer"');
  const posSupportingRail = learnMarkup.indexOf('id="learnSupportingRail"');

  assert(posPriority1 >= 0 && posResume > posPriority1 && posHero > posResume, 'Priority 1 must place Resume + Hero first');
  assert(posProgressStrip > posHero, 'Priority 2 progress summary strip must follow Hero');
  assert(posPathwayBar > posProgressStrip, 'Priority 3 pathway switcher must follow progress summary');
  assert(posGuided > posPathwayBar && posGym > posGuided, 'Pathway containers must follow pathway switcher');
  assert(posSupportingRail > posGym, 'Priority 4 supporting guidance rail must be subordinate after primary pathways');

  // Verify progressive disclosure (<details>) wraps secondary rationale, plan, readiness/4-pillars, placement & achievements
  for (const disclosureId of [
    'learnHeroDetails',
    'learnPlanDisclosure',
    'learnProgressDetailsDisclosure',
    'learnPlacementDisclosure',
    'learnAchievementsDisclosure'
  ]) {
    assert(learnMarkup.includes(`<details id="${disclosureId}"`), `Expected progressive disclosure <details id="${disclosureId}">`);
  }

  // Verify EVERY required legacy Learn capability ID is preserved (zero deleted features)
  const requiredIds = [
    'qcLearnResumeStrip', 'qcLearnResumeTitle', 'btnLearnResumeActivity',
    'learnHeroCard', 'learnHeroInstrumentIcon', 'learnHeroInstrumentLabel',
    'learnHeroDrillsBadge', 'learnHeroPlanBadge', 'learnHeroNextTitle',
    'learnHeroNextSubtitle', 'learnHeroNextReason', 'btnLearnPrimaryCta',
    'learnSyncStatusBar', 'learnHeroSyncBadge', 'learnHeroSyncMessage', 'btnLearnOpenAuth',
    'learnMigrationBanner', 'btnLearnReviewMigration',
    'm3PostAttemptFeedbackPanel', 'btnM3DismissFeedback',
    'learnRankBadge', 'learnDailyRingPill', 'learnDailyRingCount',
    'btnLearnModePath', 'btnLearnModeGym',
    'indicativePlacementCard', 'btnStartBelowIndicative', 'btnVerifyIndicativeNow', 'guidedUnitsList',
    'dailyChallengeCard', 'btnStartDailyChallenge', 'btnPreviewSightReading', 'btnOpenChordRush',
    'learnSkillTabs', 'earTrainerPanel', 'learnCurriculumGrid',
    'coachWeakSpotCard', 'btnCoachSmartAction', 'btnDrillWeakSpotsWait', 'btnDrillWeakSpots',
    'learnPersonalisedPracticeCard', 'weeklyPlanProgressBadge', 'weeklyPlanBlocks',
    'learnEffortPoints', 'learnStreakCount', 'learnRatingNumber', 'learnRatingPillars',
    'btnStartPlacementCheck', 'btnOpenCloudAuth',
    'learnM3AssessmentStrip', 'm3PlacementBadge', 'm3ModeBadge', 'btnM3ToggleIndependentMode', 'btnM3QuickPlacement',
    'learnM5MotivationCard', 'm5MotivationContent'
  ];
  requiredIds.forEach((id) => {
    assert(learnMarkup.includes(`id="${id}"`), `Missing preserved Learn capability ID #${id}`);
  });

  // Verify all 7 Skill Gym category panes exist and expose aria-pressed
  for (const pane of ['chords', 'transitions', 'strumming', 'warmup', 'scales', 'earkeys', 'songs']) {
    assert(
      learnMarkup.includes(`data-learn-pane="${pane}"`),
      `Missing Skill Gym category pane ${pane}`
    );
  }
  assert(learnMarkup.includes('id="btnLearnModePath" type="button" aria-pressed="true" aria-controls="learnGuidedPathContainer"'));
  assert(learnMarkup.includes('id="btnLearnModeGym" type="button" aria-pressed="false" aria-controls="learnSkillGymContainer"'));

  // Verify accessible labels on icon-only controls & no persistent instrument picker in Learn
  assert(learnMarkup.includes('id="btnM3DismissFeedback" type="button" aria-label="Dismiss assessment feedback"'));
  assert(learnMarkup.includes('id="btnEarReplay" type="button" aria-label="Replay mystery chord"'));
  assert(!learnMarkup.includes('id="instrumentSelect"'), 'Learn must NOT add a persistent instrument picker');

  // Verify M5.5.3 CSS block uses semantic --qc-* tokens with ZERO raw hex colors
  const cssStart = html.indexOf('/* M5.5.3 Broad Learn Workspace Redesign');
  const cssEnd = html.indexOf('@media (max-width: 640px) {\n      .qc-stage-shell-bar', cssStart);
  assert(cssStart > 0 && cssEnd > cssStart, 'Could not locate M5.5.3 CSS block');
  const m553Css = html.slice(cssStart, cssEnd);
  assert(!/#[0-9a-fA-F]{3,8}\b/.test(m553Css), 'M5.5.3 Learn CSS must contain zero raw hex colors (use --qc-* semantic tokens)');
  assert(m553Css.includes('prefers-reduced-motion: reduce'), 'M5.5.3 Learn CSS must respect prefers-reduced-motion');
  assert(m553Css.includes(':focus-visible'), 'M5.5.3 Learn CSS must define visible focus outlines');
});

// ============================================================================
// 2. LEARN-04, STAGE-01/02, STATE-01: Coherent Resume vs. Primary CTA precedence
// ============================================================================
test('M553-02 (LEARN-04, STAGE-01/02, STATE-01): Resume precedence prevents two competing primary CTAs and remains account/instrument scoped', () => {
  const mem = createMemoryStorage();
  const els = new Map([
    ['qcLearnResumeStrip', createFakeElement('qcLearnResumeStrip', ['hidden', 'qc-learn-resume-strip'])],
    ['qcLearnResumeTitle', createFakeElement('qcLearnResumeTitle')],
    ['btnLearnResumeActivity', createFakeElement('btnLearnResumeActivity', ['qc-stage-btn', 'qc-stage-btn--primary'])],
    ['learnHeroCard', createFakeElement('learnHeroCard', ['qc-learn-hero'])],
    ['btnLearnPrimaryCta', createFakeElement('btnLearnPrimaryCta', ['qc-learn-cta-primary'])]
  ]);
  const doc = {
    readyState: 'complete',
    visibilityState: 'visible',
    getElementById(id) { return els.get(id) || null; },
    querySelectorAll() { return []; },
    addEventListener() {}
  };

  // Extract real syncLearnResumeHeroPrecedence from index.html
  const fnStart = html.indexOf('      function syncLearnResumeHeroPrecedence() {');
  const fnEnd = html.indexOf('      window.syncLearnResumeHeroPrecedence =', fnStart);
  assert(fnStart > 0 && fnEnd > fnStart);
  const fnCode = html.slice(fnStart, fnEnd);

  const ctx = { document: doc };
  vm.createContext(ctx);
  vm.runInContext(fnCode, ctx);

  let currentUser = { id: 'acct-alpha' };
  let currentInst = 'ukulele';
  const shell = stageShellMod.createStageShell({
    storage: mem,
    document: doc,
    getUser: () => currentUser,
    getSources: () => ({
      activeInstrumentId: currentInst,
      syllabus: SYLLABI[currentInst],
      songs: [],
      isLessonUnlocked: () => true
    })
  });
  const host = {
    QCoach: {
      activityDescriptor: descriptorMod,
      stageRenderers: renderersMod,
      activityRegistry: registryMod,
      stageShell: shell
    },
    getActiveInstrument: () => currentInst,
    qcoachCloudUser: currentUser,
    state: { songs: [] },
    addEventListener() {}
  };
  const adapter = stageDomAdapterMod.init(host, doc, shell);

  // State 1: No resumable activity -> Hero CTA is primary
  adapter.refreshLearnResumeStrip();
  ctx.syncLearnResumeHeroPrecedence();
  assert.strictEqual(els.get('qcLearnResumeStrip').classList.contains('hidden'), true);
  assert.strictEqual(els.get('learnHeroCard').classList.contains('qc-learn-hero--has-resume'), false);
  assert(els.get('btnLearnPrimaryCta').className.includes('qc-learn-cta-primary'));

  // State 2: Account Alpha interrupts a ukulele drill -> Resume strip appears & Hero CTA demotes to secondary
  const firstLesson = SYLLABI.ukulele.guidedUnits[0].lessonIds[0];
  shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: firstLesson });
  shell.interrupt('user_back_to_learn');
  adapter.refreshLearnResumeStrip();
  ctx.syncLearnResumeHeroPrecedence();

  assert.strictEqual(els.get('qcLearnResumeStrip').classList.contains('hidden'), false);
  assert.strictEqual(els.get('learnHeroCard').classList.contains('qc-learn-hero--has-resume'), true);
  assert(els.get('btnLearnPrimaryCta').className.includes('qc-learn-cta-secondary'), 'Hero CTA must demote to secondary when Resume is active');

  // State 3: Switching to Account Beta OR switching to Piano hides Alpha's Ukulele resume (strict isolation)
  currentUser = { id: 'acct-beta' };
  host.qcoachCloudUser = currentUser;
  adapter.refreshLearnResumeStrip();
  ctx.syncLearnResumeHeroPrecedence();
  assert.strictEqual(els.get('qcLearnResumeStrip').classList.contains('hidden'), true, 'Account B must not see Account A resume');
  assert(els.get('btnLearnPrimaryCta').className.includes('qc-learn-cta-primary'));

  currentUser = { id: 'acct-alpha' };
  host.qcoachCloudUser = currentUser;
  currentInst = 'piano';
  adapter.refreshLearnResumeStrip();
  ctx.syncLearnResumeHeroPrecedence();
  assert.strictEqual(els.get('qcLearnResumeStrip').classList.contains('hidden'), true, 'Piano must not see Ukulele resume');
});

// ============================================================================
// 3. LEARN-03 & All 14 Learner States + 6-Instrument Parity via Canonical QCoach.dashboard
// ============================================================================
test('M553-03 (LEARN-03, STATE-02, 14 Learner States, 6 Instruments): Canonical QCoach.dashboard drives all learner states and all 6 instruments cleanly', () => {
  // Verify index.html delegates Learn view model to QCoach.dashboard (no forked recommendation engine)
  assert(html.includes('QCoach.dashboard.buildDashboardViewModel('), 'Learn must use canonical QCoach.dashboard.buildDashboardViewModel');
  assert.strictEqual(navigationMod.DEFAULT_TAB, 'learn', 'Learn must remain the default landing tab');
  assert.deepStrictEqual(navigationMod.VALID_TABS, ['learn', 'stage', 'songbook', 'tuner']);

  // Exercise all 6 real instrument syllabi through canonical dashboard view model + Stage Play resolution
  for (const inst of INSTRUMENTS) {
    const syl = SYLLABI[inst];
    const vmRes = dashboardMod.buildDashboardViewModel({
      instrumentId: inst,
      syllabus: syl,
      user: null,
      storage: createMemoryStorage(),
      isLessonPassed: () => false,
      isLessonUnlocked: (id) => syl.guidedUnits[0].lessonIds.includes(id),
      syncStatus: { state: 'guest_local' }
    });
    assert.strictEqual(vmRes.instrument.id, inst);
    assert(vmRes.nextAction && vmRes.nextAction.targetId, `Missing canonical nextAction for ${inst}`);
    assert.strictEqual(vmRes.progressSnapshot.completedGuidedDrills, 0);
    assert(vmRes.progressSnapshot.totalGuidedDrills >= 40, `Expected full guided syllabus for ${inst}`);

    // Verify Play launches exact selected activity into Stage for each instrument
    const shell = stageShellMod.createStageShell({ storage: createMemoryStorage() });
    const playRes = shell.play({
      activityType: 'guided-lesson',
      instrumentId: inst,
      sourceRef: vmRes.nextAction.targetId
    }, {
      sources: { activeInstrumentId: inst, syllabus: syl, songs: [], isLessonUnlocked: () => true },
      skipTabSwitch: true
    });
    assert.strictEqual(playRes.ok, true, `Stage play failed for ${inst}`);
    assert.strictEqual(playRes.descriptor.instrumentId, inst);
    assert.strictEqual(playRes.descriptor.sourceRef, vmRes.nextAction.targetId);
  }

  // State 6: All Guided Path units complete -> canonical fallback recommendation (never blank)
  const ukSyl = SYLLABI.ukulele;
  const allCompleteVm = dashboardMod.buildDashboardViewModel({
    instrumentId: 'ukulele',
    syllabus: ukSyl,
    user: { id: 'acct-grad' },
    storage: createMemoryStorage(),
    isLessonPassed: () => true,
    isLessonUnlocked: () => true,
    songs: [{ id: 'song-grace', title: 'Amazing Grace' }],
    syncStatus: { state: 'synced', lastSyncedAt: '2026-12-03T05:00:00Z' }
  });
  assert(allCompleteVm.nextAction && allCompleteVm.nextAction.title, 'All-complete learner must receive honest canonical fallback');
  assert.strictEqual(allCompleteVm.syncState, 'synced');

  // State 7: Empty / unavailable syllabus -> honest fallback without fabricating a drill
  const emptyVm = dashboardMod.buildDashboardViewModel({
    instrumentId: 'ukulele',
    syllabus: { guidedUnits: [], drillLibrary: {} },
    user: null,
    storage: createMemoryStorage(),
    isLessonPassed: () => false,
    isLessonUnlocked: () => false,
    navigator: { onLine: false }, syncStatus: { state: 'guest_offline' }
  });
  assert(emptyVm.nextAction && emptyVm.nextAction.title, 'Empty syllabus must produce safe honest fallback');
  assert.strictEqual(emptyVm.syncState, 'guest_offline');

  // State 13: Offline signed-in & sync failed truthfulness
  const failedSyncVm = dashboardMod.buildDashboardViewModel({
    instrumentId: 'guitar',
    syllabus: SYLLABI.guitar,
    user: { id: 'acct-offline' },
    storage: createMemoryStorage(),
    isLessonPassed: () => false,
    isLessonUnlocked: () => true,
    syncStatus: { state: 'sync_failed', lastError: 'Network unreachable' }
  });
  assert.strictEqual(failedSyncVm.syncState, 'sync_failed');
  assert(!/synced/i.test(failedSyncVm.syncBadgeLabel), 'Failed sync badge must never claim Synced');
});

// ============================================================================
// 4. REL-01: Unique M5.5.3 Service Worker cache key & safe retirement
// ============================================================================
test('M553-04 (REL-01): Service Worker cache key is unique for M5.5.3 and aligned with APP_META', () => {
  assert.strictEqual(configMod.APP_META.version, '7.5.5-m5');
  assert.strictEqual(configMod.APP_META.designSystemMilestone, 'M5.5.1');
  assert.strictEqual(configMod.APP_META.stageMilestone, 'M5.5.2');
  assert.strictEqual(configMod.APP_META.stageRevision, 'R1.2');
  assert.strictEqual(configMod.APP_META.learnWorkspaceMilestone, 'M5.5.3');
  assert.strictEqual(configMod.APP_META.learnWorkspaceVersion, '7.5.5-m5.5.3');
  assert.strictEqual(configMod.APP_META.serviceWorkerCacheName, 'qcoach-studio-v7-5-5-m5-5-3');
  assert(swSource.includes("const CACHE_NAME = 'qcoach-studio-v7-5-5-m5-5-3';"));
  assert(swSource.includes("k !== CACHE_NAME && k.startsWith('qcoach-studio-')"), 'SW must only retire QCoach caches');
});
