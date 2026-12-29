#!/usr/bin/env node
'use strict';

/**
 * QCoach Studio — M4 Core Personalised Practice & Adaptive Learning Test Suite
 * Covers: A01, A02, A03, A04, A05, A06, A07, A08, A09, A10, A11, A15
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const contracts = require('../src/core/assessment-contracts.js');
require('./_helpers/register_w1_1_traceability_fixture.js').registerAuthoritativeWave1Fixtures(globalThis);
const assessmentEngine = require('../src/core/assessment-engine.js');
const assessmentStore = require('../src/core/assessment-store.js');
const dashboard = require('../src/core/dashboard.js');
const m4 = require('../src/core/personalised-practice.js');

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
    keys() { return Array.from(map.keys()); }
  };
}

function loadSyllabus(inst) {
  const file = inst === 'ukulele' ? 'syllabus.json' : `syllabus_${inst}.json`;
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'packs', file), 'utf8'));
}

function makeAttempt(overrides) {
  return Object.assign({
    schemaVersion: 1,
    engineVersion: 'm3.2.1-1.2.1',
    attemptId: `att_${Math.random().toString(36).slice(2, 10)}`,
    sessionId: 'sess_1',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    competencyBundleId: 'uke_chord_progression_v1',
    dimensions: ['chord_accuracy', 'strum_rhythm'],
    rubricId: 'uke_chord_progression_v1',
    rubricVersion: 'v1',
    passed: true,
    rubricPassScore: 72,
    requestedMode: 'guided',
    effectiveMode: 'guided',
    evidenceClass: 'audio_guided',
    score: 60,
    confidence: 'high',
    musicalOutcome: 'practised',
    assistanceUsed: { metronome: true },
    interrupted: false,
    downgradeReasons: [],
    qualifiesAsIndependentDemo: false,
    metrics: { timingScore: 62 },
    verification_status: 'client_reported',
    rawAudioRetained: false,
    rawAudioUploaded: false,
    recordedAt: '2026-12-01T10:00:00.000Z'
  }, overrides);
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

console.log('=== QCoach Studio M4 Core Personalised Practice Tests ===');

test('A01: Strict guest/account (A/B) and six-instrument isolation via real assessmentStore', () => {
  const storage = createMemoryStorage();
  const userA = { id: 'acct-A' };
  const userB = { id: 'acct-B' };
  const now = new Date('2026-12-02T12:00:00.000Z');

  // Record weak ukulele evidence for Account A only
  assessmentStore.recordAttempt(makeAttempt({
    attemptId: 'a_uke_1', instrumentId: 'ukulele', score: 48, recordedAt: '2026-12-01T09:00:00.000Z'
  }), { user: userA, instrumentId: 'ukulele', storage });
  assessmentStore.recordAttempt(makeAttempt({
    attemptId: 'a_uke_2', instrumentId: 'ukulele', score: 52, recordedAt: '2026-12-01T11:00:00.000Z'
  }), { user: userA, instrumentId: 'ukulele', storage });

  // Record strong piano evidence for Account B only
  assessmentStore.recordAttempt(makeAttempt({
    attemptId: 'b_pno_1', instrumentId: 'piano', taskId: 'drill-ch-c',
    competencyBundleId: 'pno_triads_harmony_v1',
    dimensions: ['chord_voicing_accuracy', 'onset_timing'],
    rubricId: 'pno_triads_harmony_v1', rubricPassScore: 78,
    score: 92, recordedAt: '2026-12-01T10:00:00.000Z'
  }), { user: userB, instrumentId: 'piano', storage });

  const planA_uke = m4.buildPersonalisedPracticePlan({
    instrumentId: 'ukulele', user: userA, storage, syllabus: loadSyllabus('ukulele'), now
  });
  const planA_gtr = m4.buildPersonalisedPracticePlan({
    instrumentId: 'guitar', user: userA, storage, syllabus: loadSyllabus('guitar'), now
  });
  const planB_uke = m4.buildPersonalisedPracticePlan({
    instrumentId: 'ukulele', user: userB, storage, syllabus: loadSyllabus('ukulele'), now
  });
  const planGuest_uke = m4.buildPersonalisedPracticePlan({
    instrumentId: 'ukulele', user: null, storage, syllabus: loadSyllabus('ukulele'), now
  });

  assert.strictEqual(planA_uke.diagnosis.weakSpots.length > 0, true, 'Account A ukulele should detect weak spot');
  assert.strictEqual(planA_gtr.reliableAttemptCount, 0, 'Account A guitar must not inherit ukulele attempts');
  assert.strictEqual(planA_gtr.diagnosis.weakSpots.length, 0);
  assert.strictEqual(planB_uke.reliableAttemptCount, 0, 'Account B ukulele must not see Account A attempts');
  assert.strictEqual(planGuest_uke.reliableAttemptCount, 0, 'Guest ukulele must not see Account A attempts');
});

test('A02: Deduplicates attemptId, excludes malformed/wrong-instrument, and bounds history scan to 250', () => {
  const now = new Date('2026-12-02T12:00:00.000Z');
  const attempts = [];
  // Add 260 valid ukulele attempts (older 10 should be bounded out)
  for (let i = 0; i < 260; i++) {
    const ts = new Date(Date.UTC(2026, 10, 1, 0, i, 0)).toISOString();
    attempts.push(makeAttempt({
      attemptId: `att_${String(i).padStart(3, '0')}`,
      instrumentId: 'ukulele',
      score: i < 10 ? 10 : 85,
      recordedAt: ts
    }));
  }
  // Inject duplicates, malformed, wrong instrument, invalid timestamp
  attempts.push(makeAttempt({ attemptId: 'att_259', instrumentId: 'ukulele', score: 20, recordedAt: '2026-12-01T12:00:00.000Z' }));
  attempts.push({ attemptId: '', instrumentId: 'ukulele', score: 10 });
  attempts.push(null);
  attempts.push(makeAttempt({ attemptId: 'wrong_inst', instrumentId: 'guitar', score: 15, recordedAt: '2026-12-01T12:00:00.000Z' }));
  attempts.push(makeAttempt({ attemptId: 'bad_ts', instrumentId: 'ukulele', score: 15, recordedAt: 'not-a-date' }));

  const ev = m4.ingestAssessmentEvidence({
    instrumentId: 'ukulele',
    assessmentState: { instrumentId: 'ukulele', attempts, masteryByBundle: {} },
    now
  });

  assert(ev.validAttempts.length <= m4.M4_CONFIG.maxAttemptsScanned, 'Must bound scanned attempts');
  assert.strictEqual(ev.excludedCounts.duplicate, 1, 'Duplicate attemptId counted once');
  assert.strictEqual(ev.excludedCounts.wrongInstrument, 1, 'Wrong-instrument attempt excluded');
  assert.strictEqual(ev.excludedCounts.malformed, 2, 'Malformed attempts excluded');
  assert.strictEqual(ev.excludedCounts.invalidTimestamp, 1, 'Invalid timestamp excluded');
  assert(!ev.reliableAttempts.some((a) => a.attemptId === 'att_000'), 'Oldest out-of-window attempt bounded out');
});

test('A03: Low confidence, unassessable, mic denied, silence, clipping, self-check, interrupted, and ambiguous chords NEVER create weak spot', () => {
  const now = new Date('2026-12-02T12:00:00.000Z');
  const badAttempts = [
    makeAttempt({ attemptId: 'low1', score: 20, confidence: 'low' }),
    makeAttempt({ attemptId: 'unass1', score: null, confidence: 'unassessable', evidenceClass: 'unassessable' }),
    makeAttempt({ attemptId: 'self1', score: 15, confidence: 'high', evidenceClass: 'self_check' }),
    makeAttempt({ attemptId: 'sil1', score: 0, confidence: 'medium', musicalOutcome: 'silence', metrics: { signalQuality: 'silence' } }),
    makeAttempt({ attemptId: 'clip1', score: 10, confidence: 'medium', musicalOutcome: 'clipping', metrics: { clipped: true } }),
    makeAttempt({ attemptId: 'mic1', score: 0, confidence: 'medium', musicalOutcome: 'mic_denied', metrics: { micDenied: true } }),
    makeAttempt({ attemptId: 'amb1', score: 30, confidence: 'medium', musicalOutcome: 'ambiguous_chord', metrics: { ambiguous: true } }),
    makeAttempt({ attemptId: 'int1', score: 25, confidence: 'high', interrupted: true })
  ];

  const plan = m4.buildPersonalisedPracticePlan({
    instrumentId: 'ukulele',
    assessmentState: { instrumentId: 'ukulele', attempts: badAttempts, masteryByBundle: {} },
    syllabus: loadSyllabus('ukulele'),
    now
  });

  assert.strictEqual(plan.reliableAttemptCount, 0, 'Zero disqualified attempts should enter reliable pool');
  assert.strictEqual(plan.diagnosis.weakSpots.length, 0, 'Disqualified observations must NEVER diagnose a weak spot');
  const focus = plan.blocks.find((b) => b.blockKey === 'focus');
  assert.strictEqual(focus.reasonCode, 'sparse_evidence_curriculum_next');
  assert.strictEqual(focus.isFallback, true);
});

test('A04 & A15: Six-instrument parity with canonical dimensions, rubrics, and Bass/Harmonica non-chord isolation', () => {
  const now = new Date('2026-12-02T12:00:00.000Z');
  const expectedPrimaryDim = {
    ukulele: 'chord_accuracy',
    guitar: 'chord_voicing_accuracy',
    piano: 'chord_voicing_accuracy',
    bass: 'low_freq_pitch_accuracy',
    harmonica: 'single_note_pitch',
    harmonium: 'chord_harmony_accuracy'
  };

  contracts.SUPPORTED_INSTRUMENTS.forEach((inst) => {
    const syllabus = loadSyllabus(inst);
    const bp = contracts.getInstrumentBlueprint(inst);
    const dimId = expectedPrimaryDim[inst];
    assert(bp.dimensions.some((d) => d.id === dimId), `${inst} blueprint must contain ${dimId}`);

    const firstDrill = syllabus.drillLibrary.chords[0];
    const rubric = contracts.resolveTaskRubric(inst, firstDrill);
    const attempts = [
      makeAttempt({
        attemptId: `${inst}_1`,
        instrumentId: inst,
        taskId: firstDrill.id,
        competencyBundleId: rubric.rubricId,
        dimensions: [dimId],
        rubricId: rubric.rubricId,
        rubricPassScore: rubric.passScore,
        score: rubric.passScore - 18,
        confidence: 'high',
        recordedAt: '2026-12-01T08:00:00.000Z'
      }),
      makeAttempt({
        attemptId: `${inst}_2`,
        instrumentId: inst,
        taskId: firstDrill.id,
        competencyBundleId: rubric.rubricId,
        dimensions: [dimId],
        rubricId: rubric.rubricId,
        rubricPassScore: rubric.passScore,
        score: rubric.passScore - 14,
        confidence: 'medium',
        recordedAt: '2026-12-01T10:00:00.000Z'
      })
    ];

    const plan = m4.buildPersonalisedPracticePlan({
      instrumentId: inst,
      assessmentState: { instrumentId: inst, attempts, masteryByBundle: {} },
      syllabus,
      now
    });

    assert.strictEqual(plan.instrumentId, inst);
    assert.strictEqual(plan.blocks.length, 4);
    assert.strictEqual(plan.totalMinutes, 10);
    assert.strictEqual(plan.diagnosis.weakSpots[0].dimensionId, dimId, `${inst} must diagnose canonical ${dimId}`);

    const focus = plan.blocks.find((b) => b.blockKey === 'focus');
    assert.strictEqual(focus.reasonCode, 'weak_spot_dimension_focus');
    assert(focus.targetDimensions.includes(dimId));
    assert.strictEqual(focus.isLocked, false);

    // Explicit check: Bass and Harmonica single-note never claim polyphonic chord dimensions
    if (inst === 'bass') {
      assert(!focus.targetDimensions.includes('chord_accuracy'));
      assert(!focus.targetDimensions.includes('chord_voicing_accuracy'));
      const spec = contracts.normalizeDrillToTaskSpec('bass', focus.drill);
      assert.strictEqual(spec.taskType, 'monophonic_note', 'Bass focus drill must remain monophonic');
    }
    if (inst === 'harmonica') {
      assert(!focus.targetDimensions.includes('chord_accuracy'));
      assert(!focus.targetDimensions.includes('chord_voicing_accuracy'));
    }
  });
});

test('A05: Explainability contract, deterministic repeat output, and deterministic tie-breakers', () => {
  const now = new Date('2026-12-02T12:00:00.000Z');
  const syllabus = loadSyllabus('piano');
  // Create exact tie on deficit & attempt count between note_melody_accuracy and chord_voicing_accuracy (both weight 0.24)
  const attempts = [
    makeAttempt({ attemptId: 'p1', instrumentId: 'piano', taskId: 'drill-sc-cmaj', dimensions: ['note_melody_accuracy'], rubricPassScore: 80, score: 60, recordedAt: '2026-12-01T08:00:00.000Z' }),
    makeAttempt({ attemptId: 'p2', instrumentId: 'piano', taskId: 'drill-sc-cmaj', dimensions: ['note_melody_accuracy'], rubricPassScore: 80, score: 60, recordedAt: '2026-12-01T09:00:00.000Z' }),
    makeAttempt({ attemptId: 'p3', instrumentId: 'piano', taskId: 'drill-ch-c', dimensions: ['chord_voicing_accuracy'], rubricPassScore: 80, score: 60, recordedAt: '2026-12-01T08:00:00.000Z' }),
    makeAttempt({ attemptId: 'p4', instrumentId: 'piano', taskId: 'drill-ch-c', dimensions: ['chord_voicing_accuracy'], rubricPassScore: 80, score: 60, recordedAt: '2026-12-01T09:00:00.000Z' })
  ];
  const state = { instrumentId: 'piano', attempts, masteryByBundle: {} };

  const plan1 = m4.buildPersonalisedPracticePlan({ instrumentId: 'piano', assessmentState: state, syllabus, now });
  const plan2 = m4.buildPersonalisedPracticePlan({ instrumentId: 'piano', assessmentState: state, syllabus, now });

  assert.deepStrictEqual(plan1, plan2, 'Repeated invocations must be 100% deterministic');
  // Lexicographical tie-breaker: chord_voicing_accuracy < note_melody_accuracy
  assert.strictEqual(plan1.diagnosis.weakSpots[0].dimensionId, 'chord_voicing_accuracy');
  plan1.blocks.forEach((b) => {
    assert(typeof b.activityId === 'string' && b.activityId.length > 0, `${b.blockKey} missing activityId`);
    assert.strictEqual(b.instrumentId, 'piano');
    assert(Array.isArray(b.targetDimensions));
    assert(typeof b.reasonCode === 'string' && b.reasonCode.length > 0);
    assert(typeof b.reasonText === 'string' && b.reasonText.length > 10);
    assert(b.evidenceSummary && typeof b.evidenceSummary === 'object');
    assert(typeof b.confidence === 'string');
  });
});

test('A06 & A07: Locked tasks never recommended; sparse/new learner gets honest fallback; Guided Path intact', () => {
  const now = new Date('2026-12-02T12:00:00.000Z');
  const syllabus = loadSyllabus('guitar');
  // Even if attempts reference a locked Unit 5 drill, unlocked enforcement must prevent recommending it
  const lockedDrillId = syllabus.guidedUnits[4].lessonIds[0];
  assert.strictEqual(dashboard.isLessonUnlocked(lockedDrillId, syllabus, {}, 1), false, 'Precondition: Unit 5 drill is locked at Grade 1');

  const planWithLockedEvidence = m4.buildPersonalisedPracticePlan({
    instrumentId: 'guitar',
    assessmentState: {
      instrumentId: 'guitar',
      attempts: [
        makeAttempt({ attemptId: 'l1', instrumentId: 'guitar', taskId: lockedDrillId, dimensions: ['chord_voicing_accuracy'], rubricPassScore: 72, score: 45, recordedAt: '2026-12-01T08:00:00.000Z' }),
        makeAttempt({ attemptId: 'l2', instrumentId: 'guitar', taskId: lockedDrillId, dimensions: ['chord_voicing_accuracy'], rubricPassScore: 72, score: 50, recordedAt: '2026-12-01T09:00:00.000Z' })
      ],
      masteryByBundle: {}
    },
    syllabus,
    scorecards: {},
    verifiedGrade: 1,
    now
  });

  planWithLockedEvidence.blocks.forEach((b) => {
    if (b.activityType === 'drill' && b.activityId) {
      assert.strictEqual(
        dashboard.isLessonUnlocked(b.activityId, syllabus, {}, 1),
        true,
        `Block ${b.blockKey} recommended locked drill ${b.activityId}`
      );
    }
  });

  // New learner sparse fallback
  const emptyPlan = m4.buildPersonalisedPracticePlan({
    instrumentId: 'guitar',
    assessmentState: { instrumentId: 'guitar', attempts: [], masteryByBundle: {} },
    syllabus,
    scorecards: {},
    verifiedGrade: 1,
    now
  });
  assert.strictEqual(emptyPlan.hasSufficientEvidence, false);
  assert.strictEqual(emptyPlan.diagnosis.weakSpots.length, 0);
  const focus = emptyPlan.blocks.find((b) => b.blockKey === 'focus');
  assert.strictEqual(focus.isFallback, true);
  assert(focus.reasonText.toLowerCase().includes('building your practice profile'));
  const guidedNext = dashboard.findNextEligibleGuidedStep(syllabus, {}, 1);
  assert.strictEqual(focus.activityId, guidedNext.step.drill.id, 'New learner fallback must match next eligible Guided Path step');
});

test('A08 & A09: Adaptive difficulty hysteresis, one-step movement, BPM timing guardrails, and zero grade/mastery mutation', () => {
  const syllabus = loadSyllabus('ukulele');
  const drill = syllabus.drillLibrary.chords[0]; // drill-ch-c (bpm 68, meter 4/4, passScore 72)

  // 1. Single high attempt -> HOLD (requires repeated reliable evidence)
  const oneHigh = m4.computeAdaptiveDifficulty({
    instrumentId: 'ukulele',
    drill,
    syllabus,
    reliableAttempts: [makeAttempt({ attemptId: 'h1', taskId: drill.id, score: 95, recordedAt: '2026-12-01T10:00:00.000Z' })]
  });
  assert.strictEqual(oneHigh.decision, 'hold');
  assert.strictEqual(oneHigh.stepDelta, 0);

  // 2. Mixed attempts (high then low) -> HOLD (hysteresis)
  const mixed = m4.computeAdaptiveDifficulty({
    instrumentId: 'ukulele',
    drill,
    syllabus,
    reliableAttempts: [
      makeAttempt({ attemptId: 'm1', taskId: drill.id, score: 92, recordedAt: '2026-12-01T09:00:00.000Z' }),
      makeAttempt({ attemptId: 'm2', taskId: drill.id, score: 65, recordedAt: '2026-12-01T10:00:00.000Z' })
    ]
  });
  assert.strictEqual(mixed.decision, 'hold');
  assert.strictEqual(mixed.stepDelta, 0);

  // 3. Repeated high reliable attempts -> STEP UP by at most +1 and bounded BPM
  const twoHigh = m4.computeAdaptiveDifficulty({
    instrumentId: 'ukulele',
    drill,
    syllabus,
    reliableAttempts: [
      makeAttempt({ attemptId: 'u1', taskId: drill.id, score: 90, recordedAt: '2026-12-01T09:00:00.000Z' }),
      makeAttempt({ attemptId: 'u2', taskId: drill.id, score: 94, recordedAt: '2026-12-01T10:00:00.000Z' })
    ]
  });
  assert.strictEqual(twoHigh.decision, 'step_up');
  assert.strictEqual(twoHigh.stepDelta, 1);
  assert.strictEqual(twoHigh.bpmAdjustmentSupported, true);
  assert(twoHigh.suggestedBpm > drill.bpm && twoHigh.suggestedBpm <= Math.round(drill.bpm * 1.10), 'BPM step up must stay within bounded metadata limit');
  assert.strictEqual(twoHigh.mutatesGradeOrMastery, false);

  // 4. Repeated low reliable attempts -> STEP DOWN by at most -1 and bounded BPM
  const twoLow = m4.computeAdaptiveDifficulty({
    instrumentId: 'ukulele',
    drill,
    syllabus,
    reliableAttempts: [
      makeAttempt({ attemptId: 'd1', taskId: drill.id, score: 50, recordedAt: '2026-12-01T09:00:00.000Z' }),
      makeAttempt({ attemptId: 'd2', taskId: drill.id, score: 55, recordedAt: '2026-12-01T10:00:00.000Z' })
    ]
  });
  assert.strictEqual(twoLow.decision, 'step_down');
  assert.strictEqual(twoLow.stepDelta, -1);
  assert(twoLow.suggestedBpm < drill.bpm && twoLow.suggestedBpm >= Math.round(drill.bpm * 0.85), 'BPM step down must stay within bounded metadata limit');

  // 5. A09: Drill WITHOUT authoritative BPM/meter metadata -> NEVER invents BPM
  const noTimingDrill = { id: 'drill-no-timing', title: 'Free Chord Check', tier: 'beginner', chords: ['C', 'G'] };
  const noTimingRes = m4.computeAdaptiveDifficulty({
    instrumentId: 'ukulele',
    drill: noTimingDrill,
    reliableAttempts: [
      makeAttempt({ attemptId: 'nt1', taskId: noTimingDrill.id, score: 92, recordedAt: '2026-12-01T09:00:00.000Z' }),
      makeAttempt({ attemptId: 'nt2', taskId: noTimingDrill.id, score: 95, recordedAt: '2026-12-01T10:00:00.000Z' })
    ]
  });
  assert.strictEqual(noTimingRes.bpmAdjustmentSupported, false);
  assert.strictEqual(noTimingRes.suggestedBpm, null, 'Must never invent BPM when timing metadata is absent');

  // 6. Formative/uncalibrated sight-reading drill -> HOLD, never invents universal threshold
  const uncalDrill = { id: 'drill-sr-1', title: 'Sight Reading', sightReadingMode: true };
  const uncalRes = m4.computeAdaptiveDifficulty({
    instrumentId: 'piano',
    drill: uncalDrill,
    reliableAttempts: [
      makeAttempt({ attemptId: 'uc1', instrumentId: 'piano', taskId: uncalDrill.id, score: 95, recordedAt: '2026-12-01T09:00:00.000Z' }),
      makeAttempt({ attemptId: 'uc2', instrumentId: 'piano', taskId: uncalDrill.id, score: 96, recordedAt: '2026-12-01T10:00:00.000Z' })
    ]
  });
  assert.strictEqual(uncalRes.decision, 'hold');
  assert.strictEqual(uncalRes.isFormativeOnly, true);
});

test('A10 & A11: Revision scheduling is deterministic, local-date/DST-safe, handles future/invalid timestamps, and NEVER mutates M3 mastery', () => {
  const syllabus = loadSyllabus('ukulele');
  // Local calendar DST boundary check (2026-03-07 + 2 days = 2026-03-09 across US DST spring-forward)
  assert.strictEqual(m4.addLocalCalendarDays('2026-03-07', 2), '2026-03-09');
  assert.strictEqual(m4.diffLocalCalendarDays('2026-03-07', '2026-03-09'), 2);
  assert.strictEqual(m4.addLocalCalendarDays('2026-10-31', 2), '2026-11-02');
  assert.strictEqual(m4.diffLocalCalendarDays('2026-10-31', '2026-11-02'), 2);

  // Build real M3 mastery record with 2 separate-session demos (MASTERY_CONFIRMED, 7d retention gate)
  let masteryRec = assessmentEngine.createEmptyMasteryRecord('uke_chord_progression_v1', 'ukulele');
  const { createCanonicalFinalizedAttempt } = require('./_helpers/register_w1_1_traceability_fixture.js');
  const demo1 = createCanonicalFinalizedAttempt(assessmentEngine, {
    attemptId: 'm3_d1', sessionId: 'sess_1', instrumentId: 'ukulele', taskId: 'drill-ch-c',
    competencyBundleId: 'uke_chord_progression_v1', score: 85, confidence: 'high', recordedAt: '2026-11-20T10:00:00.000Z'
  });
  const demo2 = createCanonicalFinalizedAttempt(assessmentEngine, {
    attemptId: 'm3_d2', sessionId: 'sess_2', instrumentId: 'ukulele', taskId: 'drill-tr-c-g',
    competencyBundleId: 'uke_chord_progression_v1', score: 88, confidence: 'high', recordedAt: '2026-11-24T10:00:00.000Z'
  });
  masteryRec = assessmentEngine.applyAttemptToMastery(masteryRec, demo1, { nowIso: demo1.recordedAt });
  masteryRec = assessmentEngine.applyAttemptToMastery(masteryRec, demo2, { nowIso: demo2.recordedAt });

  // Also include a future-timestamp attempt (clock skew > 15 min) and a minor skew (5 min)
  const futureAttempt = makeAttempt({
    attemptId: 'future_1', taskId: 'drill-ch-c', score: 50, recordedAt: '2026-12-05T12:00:00.000Z'
  });
  const minorSkewAttempt = makeAttempt({
    attemptId: 'skew_1', taskId: 'drill-ch-c', competencyBundleId: 'bundle_minor_skew',
    score: 80, recordedAt: '2026-12-02T12:05:00.000Z'
  });

  const assessmentState = {
    schemaVersion: 1,
    instrumentId: 'ukulele',
    attempts: [demo1, demo2, futureAttempt, minorSkewAttempt],
    masteryByBundle: {
      uke_chord_progression_v1: masteryRec,
      corrupt_bundle: { bundleId: 'corrupt_bundle', instrumentId: 'ukulele', lastPractisedAt: 'not-a-timestamp' }
    }
  };
  const beforeSnapshot = JSON.stringify(assessmentState);

  // Now = 2026-12-02T12:00:00Z -> 8 days after Nov 24 (7-day mastery_confirmed interval is DUE by 1 day!)
  const plan = m4.buildPersonalisedPracticePlan({
    instrumentId: 'ukulele',
    assessmentState,
    syllabus,
    now: new Date('2026-12-02T12:00:00.000Z')
  });

  // A11: Deep equality check — M3 state MUST be untouched!
  assert.strictEqual(JSON.stringify(assessmentState), beforeSnapshot, 'M4 must NEVER mutate M3 assessmentState or masteryByBundle');

  const due = plan.revisionSchedule.dueItems.find((i) => i.bundleId === 'uke_chord_progression_v1');
  assert(due, 'mastery_confirmed bundle should be due after >= 7 local days');
  assert.strictEqual(due.intervalDays, 7);
  assert.strictEqual(due.awardsMasteryOrRetention, false);

  // Minor skew bundle is clamped to today -> interval 3 days -> NOT due today
  const skewItem = plan.revisionSchedule.upcomingItems.find((i) => i.bundleId === 'bundle_minor_skew');
  assert(skewItem && !skewItem.isDue, 'Minor clock skew should clamp to today and not be immediately due');

  // Future timestamp (>15m) excluded
  assert(plan.revisionSchedule.clockSkewWarnings.some((w) => w.attemptId === 'future_1' && w.reason === 'future_timestamp_excluded'));
  assert(plan.revisionSchedule.skippedInvalid.some((s) => s.bundleId === 'corrupt_bundle'));
});

console.log(`\n${failed === 0 ? 'ALL' : 'SOME'} ${passed}/${passed + failed} M4 CORE PERSONALISED PRACTICE TESTS PASSED!`);
process.exit(failed === 0 ? 0 : 1);
