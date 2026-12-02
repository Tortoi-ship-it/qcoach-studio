#!/usr/bin/env node
'use strict';

/**
 * QCoach Studio — M4 C-01 Regression Test Suite
 * Verifies that adaptive BPM adjustments computed for an original drill are NEVER
 * carried across an unlocked sibling-tier substitution (both in core engine and
 * in real index.html Learn UI launch metadata), across all six instruments.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const config = require('../src/core/config.js');
const contracts = require('../src/core/assessment-contracts.js');
const assessmentEngine = require('../src/core/assessment-engine.js');
const assessmentStore = require('../src/core/assessment-store.js');
const dashboard = require('../src/core/dashboard.js');
const dateUtils = require('../src/core/date-utils.js');
const storageMod = require('../src/core/storage.js');
const m4 = require('../src/core/personalised-practice.js');

const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

function loadSyllabus(inst) {
  const file = inst === 'ukulele' ? 'syllabus.json' : `syllabus_${inst}.json`;
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'packs', file), 'utf8'));
}

function makeHighAttempt(inst, drill, rubric, idx, iso) {
  return {
    schemaVersion: 1,
    engineVersion: 'm3.2.1-1.2.1',
    attemptId: `c01_${inst}_${idx}`,
    sessionId: `sess_${idx}`,
    instrumentId: inst,
    taskId: drill.id,
    competencyBundleId: rubric.rubricId,
    dimensions: rubric.dimensions.slice(),
    rubricId: rubric.rubricId,
    rubricPassScore: rubric.passScore,
    requestedMode: 'guided',
    effectiveMode: 'guided',
    evidenceClass: 'audio_guided',
    score: Math.min(98, rubric.passScore + 18),
    confidence: 'high',
    musicalOutcome: 'practised',
    assistanceUsed: { metronome: true },
    interrupted: false,
    downgradeReasons: [],
    qualifiesAsIndependentDemo: false,
    metrics: { timingScore: 92 },
    verification_status: 'client_reported',
    rawAudioRetained: false,
    rawAudioUploaded: false,
    recordedAt: iso
  };
}

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err && err.stack ? err.stack : err}`);
    failed++;
  }
}

console.log('=== QCoach Studio M4 C-01 Sibling-Tier BPM Regression Tests ===');

test('C01-01: Across all 6 real syllabi, sibling-tier substitution suppresses original-drill BPM override and preserves sibling authoritative BPM', () => {
  const now = new Date('2026-12-02T12:00:00.000Z');

  contracts.SUPPORTED_INSTRUMENTS.forEach((inst) => {
    const syllabus = loadSyllabus(inst);
    const begDrill = syllabus.drillLibrary.chords.find((d) => d.tier === 'beginner' && typeof d.bpm === 'number');
    const interDrill = syllabus.drillLibrary.chords.find((d) => d.tier === 'intermediate' && typeof d.bpm === 'number' && d.bpm !== begDrill.bpm);
    assert(begDrill && interDrill, `${inst} must have real beginner/intermediate chord drills with differing BPM`);
    assert.notStrictEqual(begDrill.bpm, interDrill.bpm, `${inst} test precondition: differing BPMs`);

    const rubric = contracts.resolveTaskRubric(inst, begDrill);
    assert(rubric, `${inst} beginner drill must have a task rubric`);

    const attempts = [
      makeHighAttempt(inst, begDrill, rubric, 1, '2026-12-01T09:00:00.000Z'),
      makeHighAttempt(inst, begDrill, rubric, 2, '2026-12-01T11:00:00.000Z')
    ];

    // A) Precondition: When sibling is LOCKED (verifiedGrade=1), original drill DOES produce a BPM adjustment
    const noSub = m4.computeAdaptiveDifficulty({
      instrumentId: inst,
      drill: begDrill,
      syllabus,
      scorecards: {},
      verifiedGrade: 1,
      reliableAttempts: attempts
    });
    assert.strictEqual(noSub.decision, 'step_up', `${inst} should step_up`);
    assert.strictEqual(noSub.drillSubstituted, false, `${inst} should NOT substitute when intermediate sibling is locked`);
    assert.strictEqual(noSub.finalDrillId, begDrill.id);
    assert.strictEqual(noSub.bpmAdjustmentSupported, true);
    assert(typeof noSub.suggestedBpm === 'number' && noSub.suggestedBpm > begDrill.bpm, `${inst} no-sub path should compute bounded BPM increase`);
    const origAdjustedBpm = noSub.suggestedBpm;

    // B) Sibling-tier substitution branch: When intermediate sibling is UNLOCKED (verifiedGrade=3),
    //    computeAdaptiveDifficulty substitutes the sibling AND MUST NOT carry origAdjustedBpm!
    const withSub = m4.computeAdaptiveDifficulty({
      instrumentId: inst,
      drill: begDrill,
      syllabus,
      scorecards: {},
      verifiedGrade: 4,
      reliableAttempts: attempts
    });
    assert.strictEqual(withSub.decision, 'step_up', `${inst} should step_up`);
    assert.strictEqual(withSub.drillSubstituted, true, `${inst} MUST enter sibling-tier substitution branch`);
    assert.strictEqual(withSub.originalDrillId, begDrill.id);
    assert.strictEqual(withSub.finalDrillId, withSub.suggestedDrillId);
    assert.notStrictEqual(withSub.finalDrillId, begDrill.id);
    assert.strictEqual(withSub.suggestedBpm, null, `${inst} must suppress BPM override on sibling substitution (must not carry ${origAdjustedBpm})`);
    assert.strictEqual(withSub.bpmDelta, 0);
    assert.strictEqual(withSub.bpmAdjustmentSupported, false);
    assert.strictEqual(withSub.bpmSuppressionReason, 'sibling_tier_substitution_uses_target_bpm');

    const chosenSibling = syllabus.drillLibrary.chords.find((d) => d.id === withSub.finalDrillId);
    assert(chosenSibling, `${inst} substituted sibling must exist in syllabus`);
    assert.strictEqual(withSub.sourceBpm, chosenSibling.bpm, `${inst} sourceBpm must reflect substituted sibling BPM, not original drill BPM`);

    // C) Full buildPersonalisedPracticePlan verification (when begDrill is next eligible step or active focus)
    // Unlock Unit 3 (verifiedGrade=3) and pass nothing in Unit 1/2? At verifiedGrade=3, Units 1-2 are completed so next guided is Unit 3;
    // Pass scorecards for begDrill? To force begDrill as initial focusDrill while interDrill is unlocked, test via direct plan with scorecards unlocking interDrill.
    const plan = m4.buildPersonalisedPracticePlan({
      instrumentId: inst,
      assessmentState: { instrumentId: inst, attempts, masteryByBundle: {} },
      syllabus,
      scorecards: {},
      verifiedGrade: 4,
      now
    });
    const focus = plan.blocks.find((b) => b.blockKey === 'focus');
    if (focus.difficultyDecision && focus.difficultyDecision.drillSubstituted) {
      assert.strictEqual(focus.difficultyDecision.suggestedBpm, null);
      assert.strictEqual(focus.drill.bpm, focus.difficultyDecision.sourceBpm);
    }
  });
});

test('C01-02: Real index.html Learn UI launch metadata uses sibling authoritative BPM on substitution and bounded BPM when no tier change', () => {
  const extractFn = (src, startMarker, endMarker) => {
    const s = src.indexOf(startMarker);
    const e = src.indexOf(endMarker, s);
    assert(s >= 0 && e > s, `Failed to extract ${startMarker}`);
    return src.slice(s, e);
  };

  const planCtxCode = extractFn(indexHtml, 'function getDailyPlanStorageKey(dateStr)', 'function getActiveUserScopePrefix()');
  const renderPlanCode = extractFn(indexHtml, 'function escapeM4Html(str)', '// 📲 PWA SERVICE WORKER & INSTALL PROMPT');

  const ukeSyl = loadSyllabus('ukulele');
  const begDrill = ukeSyl.drillLibrary.chords.find((d) => d.id === 'drill-ch-c'); // 68 BPM, Unit 1 Lesson 1
  const interDrill = ukeSyl.drillLibrary.chords.find((d) => d.id === 'drill-ch-dm'); // 70 BPM, Unit 3
  assert.strictEqual(begDrill.bpm, 68);
  assert.strictEqual(interDrill.bpm, 70);

  const rubric = contracts.resolveTaskRubric('ukulele', begDrill);
  const attempts = [
    makeHighAttempt('ukulele', begDrill, rubric, 1, '2026-12-01T09:00:00.000Z'),
    makeHighAttempt('ukulele', begDrill, rubric, 2, '2026-12-01T11:00:00.000Z')
  ];

  // Build scorecards that unlock drill-ch-dm (by passing its prerequisite in Unit 2/3) while keeping drill-ch-c as Unit 1 next unpassed step!
  // Wait: passing all lessons before drill-ch-dm except drill-ch-c: let's find drill-ch-dm's exact predecessor in guidedUnits
  // Mark drill-ch-dm passed so it is unlocked while Unit 1 Lesson 1 (drill-ch-c) remains the next eligible Guided Path step
  const scorecardsUnlockingDmOnly = {
    'drill-ch-dm': { drill_id: 'drill-ch-dm', passed: true, best_score: 85, attempt_count: 1 }
  };
  assert.strictEqual(dashboard.isLessonUnlocked('drill-ch-dm', ukeSyl, scorecardsUnlockingDmOnly, 1), true, 'Precondition: drill-ch-dm unlocked');
  assert.strictEqual(dashboard.findNextEligibleGuidedStep(ukeSyl, scorecardsUnlockingDmOnly, 1).step.drill.id, 'drill-ch-c', 'Precondition: next guided step is drill-ch-c');

  function runUiScenario(scorecards) {
    const storeMap = new Map();
    const fakeLocalStorage = {
      getItem: (k) => (storeMap.has(k) ? storeMap.get(k) : null),
      setItem: (k, v) => storeMap.set(String(k), String(v)),
      removeItem: (k) => storeMap.delete(k)
    };
    // Seed real M3 assessment state in fakeLocalStorage for guest ukulele
    attempts.forEach((a) => assessmentStore.recordAttempt(a, { user: null, instrumentId: 'ukulele', storage: fakeLocalStorage }));

    const listeners = {};
    const wrapEl = {
      innerHTML: '',
      querySelector(sel) {
        const m = sel.match(/data-plan-block="([^"]+)"/);
        return m ? { addEventListener: (ev, fn) => { if (ev === 'click') listeners[m[1]] = fn; } } : null;
      }
    };
    const launched = [];
    const sandbox = {
      console, Date, Math, JSON, Object, Array, String, Number, Boolean,
      localStorage: fakeLocalStorage,
      QCoach: {
        config, dateUtils, storage: storageMod, dashboard,
        assessmentContracts: contracts, assessmentEngine, assessmentStore,
        personalisedPractice: m4
      },
      QCOACH_GUIDED_UNITS: ukeSyl.guidedUnits,
      QCOACH_DRILL_LIBRARY: ukeSyl.drillLibrary,
      qcoachCloudUser: null,
      state: { pendingPlanContext: null, songs: [], latestPersonalisedPlan: null },
      document: {
        getElementById(id) {
          if (id === 'weeklyPlanBlocks') return wrapEl;
          if (id === 'weeklyPlanProgressBadge') return { textContent: '' };
          if (id === 'm4PlanSummary') return { textContent: '' };
          return null;
        }
      },
      getLocalDateKey: () => '2026-12-02',
      getActiveAccountScopeId: () => 'guest',
      getActiveInstrument: () => 'ukulele',
      getActiveUserScopePrefix: () => 'qcoach_u_guest_',
      getDrillScorecardsMap: () => scorecards,
      getProficiencyProfile: () => ({ verifiedGrade: 1 }),
      launchInteractiveDrill: (drill) => { launched.push(drill); },
      selectSongById: async () => {},
      setActiveView: () => {}
    };
    vm.createContext(sandbox);
    vm.runInContext(planCtxCode + '\n' + renderPlanCode, sandbox);
    sandbox.renderWeeklyPracticePlan();
    listeners.focus();
    return { plan: sandbox.state.latestPersonalisedPlan, html: wrapEl.innerHTML, launchedFocus: launched[0] };
  }

  // Case 1: Sibling tier (drill-ch-dm, 70 BPM) is UNLOCKED -> substitutes drill-ch-dm, launches at 70 BPM (NOT 73 BPM!)
  const subRun = runUiScenario(scorecardsUnlockingDmOnly);
  const subFocus = subRun.plan.blocks.find((b) => b.blockKey === 'focus');
  assert.strictEqual(subFocus.activityId, 'drill-ch-dm', 'Plan focus block must substitute unlocked sibling drill-ch-dm');
  assert.strictEqual(subFocus.difficultyDecision.drillSubstituted, true);
  assert.strictEqual(subFocus.difficultyDecision.suggestedBpm, null);
  assert.strictEqual(subRun.launchedFocus.id, 'drill-ch-dm');
  assert.strictEqual(subRun.launchedFocus.bpm, 70, 'Launched sibling drill MUST retain its own authoritative 70 BPM (not inherited 73 BPM)');
  assert(!subRun.html.includes('73 BPM'), 'Rendered UI card must NOT show original drill adjusted 73 BPM');

  // Case 2: No tier change (drill-ch-dm is LOCKED) -> stays on drill-ch-c, launches at bounded 73 BPM
  const sameRun = runUiScenario({});
  const sameFocus = sameRun.plan.blocks.find((b) => b.blockKey === 'focus');
  assert.strictEqual(sameFocus.activityId, 'drill-ch-c');
  assert.strictEqual(sameFocus.difficultyDecision.drillSubstituted, false);
  assert.strictEqual(sameFocus.difficultyDecision.suggestedBpm, 73);
  assert.strictEqual(sameRun.launchedFocus.id, 'drill-ch-c');
  assert.strictEqual(sameRun.launchedFocus.bpm, 73, 'Same-drill step-up should launch at bounded 73 BPM');
  assert(sameRun.html.includes('73 BPM'), 'Rendered UI card should show bounded 73 BPM for same-drill step-up');
});

test('C01-03: BPM adjustment remains strictly gated on authoritative timing metadata', () => {
  const noTimingDrill = { id: 'drill-no-timing', title: 'Untimed Chord Drill', tier: 'beginner', chords: ['C', 'G'] };
  const rubric = contracts.resolveTaskRubric('ukulele', noTimingDrill);
  const res = m4.computeAdaptiveDifficulty({
    instrumentId: 'ukulele',
    drill: noTimingDrill,
    reliableAttempts: [
      makeHighAttempt('ukulele', noTimingDrill, rubric, 1, '2026-12-01T09:00:00.000Z'),
      makeHighAttempt('ukulele', noTimingDrill, rubric, 2, '2026-12-01T11:00:00.000Z')
    ]
  });
  assert.strictEqual(res.bpmAdjustmentSupported, false);
  assert.strictEqual(res.suggestedBpm, null);
  assert.strictEqual(res.sourceBpm, null);
});

console.log(`\n${failed === 0 ? 'ALL' : 'SOME'} ${passed}/${passed + failed} M4 C-01 SIBLING-TIER BPM REGRESSION TESTS PASSED!`);
process.exit(failed === 0 ? 0 : 1);
