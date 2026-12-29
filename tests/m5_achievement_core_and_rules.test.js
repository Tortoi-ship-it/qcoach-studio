/**
 * QCoach Studio — M5 Core Rules, Anti-Abuse & Six-Instrument Parity Tests
 * Covers M5_TEST_PLAN.md Sections A & B and Acceptance Criteria M5-01..M5-06, M5-12.
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const catalogue = require(path.join(ROOT, 'src/core/achievement-catalogue.js'));
const engine = require(path.join(ROOT, 'src/core/achievement-engine.js'));
const contracts = require(path.join(ROOT, 'src/core/assessment-contracts.js'));
require('./_helpers/register_w1_1_traceability_fixture.js').registerAuthoritativeWave1Fixtures(globalThis);

const ALL_INSTRUMENTS = ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];
const SYLLABUS_FILES = {
  ukulele: 'packs/syllabus.json',
  guitar: 'packs/syllabus_guitar.json',
  piano: 'packs/syllabus_piano.json',
  bass: 'packs/syllabus_bass.json',
  harmonica: 'packs/syllabus_harmonica.json',
  harmonium: 'packs/syllabus_harmonium.json'
};

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(err);
    failed++;
  }
}

const assessmentEngine = require(path.join(ROOT, 'src/core/assessment-engine.js'));
const { createCanonicalFinalizedAttempt } = require('./_helpers/register_w1_1_traceability_fixture.js');

function makeAttempt(overrides) {
  const o = overrides || {};
  const isIndep = (o.evidenceClass === undefined || o.evidenceClass === 'audio_independent') &&
    o.qualifiesAsIndependentDemo !== false &&
    o.interrupted !== true &&
    o.verification_status !== 'forged_server_verified';
  if (isIndep && !o._rawUnfinalized && (!o.rubricVersion || o.rubricVersion === 'v1')) {
    const fin = createCanonicalFinalizedAttempt(assessmentEngine, {
      attemptId: o.attemptId || `att_${Math.random().toString(36).slice(2, 10)}`,
      sessionId: o.sessionId || 'sess_1',
      instrumentId: o.instrumentId || 'ukulele',
      taskId: o.taskId || 'drill-ch-c',
      competencyBundleId: o.competencyBundleId || o.taskId || 'drill-ch-c',
      dimensions: o.dimensions,
      score: o.score !== undefined ? o.score : 75,
      confidence: o.confidence || 'high',
      evidenceClass: o.evidenceClass || 'audio_independent',
      recordedAt: o.recordedAt || '2026-12-01T10:00:00.000Z'
    });
    if (o.metrics) fin.metrics = o.metrics;
    if (o.timingMetadataAvailable !== undefined) fin.timingMetadataAvailable = o.timingMetadataAvailable;
    if (o.bpm !== undefined) fin.bpm = o.bpm;
    return fin;
  }
  return Object.assign({
    attemptId: `att_${Math.random().toString(36).slice(2, 10)}`,
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    competencyBundleId: 'drill-ch-c',
    rubricId: 'uke_chord_progression_v1',
    rubricVersion: 'v1',
    passed: true,
    dimensions: ['chord_accuracy', 'strum_rhythm'],
    score: 75,
    confidence: 'high',
    evidenceClass: 'audio_independent',
    qualifiesAsIndependentDemo: true,
    interrupted: false,
    verification_status: 'client_reported',
    recordedAt: '2026-12-01T10:00:00.000Z',
    sessionId: 'sess_1',
    metrics: {}
  }, o);
}

console.log('=== QCoach Studio M5 Core Rules & Six-Instrument Parity Tests ===');

test('M5-01: Catalogue schema, semver versioning, deterministic ordering, and all 5 Charter outcome families', () => {
  assert(Array.isArray(catalogue.ACHIEVEMENT_DEFINITIONS) && catalogue.ACHIEVEMENT_DEFINITIONS.length >= 14);
  const families = new Set();
  const ids = new Set();
  for (const def of catalogue.ACHIEVEMENT_DEFINITIONS) {
    const check = catalogue.validateAchievementDefinition(def);
    assert.strictEqual(check.valid, true, `Definition ${def.id} failed schema check: ${check.errors.join(', ')}`);
    assert(!ids.has(def.id), `Duplicate definition id: ${def.id}`);
    ids.add(def.id);
    families.add(def.family);
  }
  assert(families.has('improvement'));
  assert(families.has('personal_best'));
  assert(families.has('musical_milestone'));
  assert(families.has('practice_consistency'));
  // 5th Charter outcome family: abuse-resistant reward rules
  assert(catalogue.REJECTED_NON_QUALIFYING_EVENT_TYPES.includes('app_open'));
  assert(catalogue.REJECTED_NON_QUALIFYING_EVENT_TYPES.includes('song_loaded'));
  assert(catalogue.REJECTED_NON_QUALIFYING_EVENT_TYPES.includes('lesson_open'));
  assert(catalogue.REJECTED_NON_QUALIFYING_EVENT_TYPES.includes('drill_launch'));
  assert(catalogue.REJECTED_NON_QUALIFYING_EVENT_TYPES.includes('elapsed_time'));
});

test('M5-02: Improvement rewards enforce 5pp boundary, 2+2 obs, reliability, comparability, and no regression', () => {
  const now = '2026-12-02T12:00:00.000Z';

  // Exact +5.0pp boundary (70, 70 -> 75, 75) PASSES
  const exactPass = [
    makeAttempt({ attemptId: 'a1', score: 70, recordedAt: '2026-11-28T10:00:00Z' }),
    makeAttempt({ attemptId: 'a2', score: 70, recordedAt: '2026-11-29T10:00:00Z' }),
    makeAttempt({ attemptId: 'a3', score: 75, recordedAt: '2026-11-30T10:00:00Z' }),
    makeAttempt({ attemptId: 'a4', score: 75, recordedAt: '2026-12-01T10:00:00Z' })
  ];
  const resExact = engine.evaluateImprovementRewards(exactPass, { instrumentId: 'ukulele', now });
  assert.strictEqual(resExact.awards.length, 1);
  assert.strictEqual(resExact.awards[0].details.deltaPct, 5);
  assert.strictEqual(resExact.awards[0].details.baselineCount, 2);
  assert.strictEqual(resExact.awards[0].details.subsequentCount, 2);
  assert(resExact.awards[0].rationale.includes('70% to 75%'));

  // Below threshold (+4.9pp: 70, 70 -> 74.9, 74.9) FAILS
  const belowThreshold = [
    makeAttempt({ attemptId: 'b1', score: 70, recordedAt: '2026-11-28T10:00:00Z' }),
    makeAttempt({ attemptId: 'b2', score: 70, recordedAt: '2026-11-29T10:00:00Z' }),
    makeAttempt({ attemptId: 'b3', score: 74.9, recordedAt: '2026-11-30T10:00:00Z' }),
    makeAttempt({ attemptId: 'b4', score: 74.9, recordedAt: '2026-12-01T10:00:00Z' })
  ];
  const resBelow = engine.evaluateImprovementRewards(belowThreshold, { instrumentId: 'ukulele', now });
  assert.strictEqual(resBelow.awards.length, 0);
  assert.strictEqual(resBelow.progress.length, 1);

  // Configurable threshold override (e.g., 10pp) rejects +5pp
  const resCustom = engine.evaluateImprovementRewards(exactPass, {
    instrumentId: 'ukulele',
    now,
    config: { improvementThresholdPct: 10 }
  });
  assert.strictEqual(resCustom.awards.length, 0);

  // Sparse observations (only 3 attempts: 2 baseline + 1 subsequent) FAILS
  const resSparse = engine.evaluateImprovementRewards(exactPass.slice(0, 3), { instrumentId: 'ukulele', now });
  assert.strictEqual(resSparse.awards.length, 0);

  // Unreliable evidence (low confidence, self_check, interrupted, ambiguous, silence) excluded
  const unreliableMix = [
    makeAttempt({ attemptId: 'u1', score: 60, recordedAt: '2026-11-28T10:00:00Z' }),
    makeAttempt({ attemptId: 'u2', score: 60, confidence: 'low', recordedAt: '2026-11-29T10:00:00Z' }),
    makeAttempt({ attemptId: 'u3', score: 90, evidenceClass: 'self_check', recordedAt: '2026-11-30T10:00:00Z' }),
    makeAttempt({ attemptId: 'u4', score: 92, interrupted: true, recordedAt: '2026-12-01T09:00:00Z' }),
    makeAttempt({ attemptId: 'u5', score: 95, metrics: { ambiguous: true }, recordedAt: '2026-12-01T10:00:00Z' })
  ];
  const resUnrel = engine.evaluateImprovementRewards(unreliableMix, { instrumentId: 'ukulele', now });
  assert.strictEqual(resUnrel.awards.length, 0);

  // Incomparable rubrics / tasks NEVER compared together
  const incomparable = [
    makeAttempt({ attemptId: 'i1', taskId: 'drill-ch-c', rubricId: 'uke_chord_progression_v1', score: 60, recordedAt: '2026-11-28T10:00:00Z' }),
    makeAttempt({ attemptId: 'i2', taskId: 'drill-ch-c', rubricId: 'uke_chord_progression_v1', score: 60, recordedAt: '2026-11-29T10:00:00Z' }),
    makeAttempt({ attemptId: 'i3', taskId: 'drill-ch-g', rubricId: 'uke_chord_progression_v1', score: 90, recordedAt: '2026-11-30T10:00:00Z' }),
    makeAttempt({ attemptId: 'i4', taskId: 'drill-ch-c', rubricId: 'uke_single_note_v1', score: 95, recordedAt: '2026-12-01T10:00:00Z' })
  ];
  const resIncomp = engine.evaluateImprovementRewards(incomparable, { instrumentId: 'ukulele', now });
  assert.strictEqual(resIncomp.awards.length, 0);

  // Material regression in latest primary score (baseline 70,70 -> subsequent 90, 65) blocks award
  const regressed = [
    makeAttempt({ attemptId: 'r1', score: 70, recordedAt: '2026-11-28T10:00:00Z' }),
    makeAttempt({ attemptId: 'r2', score: 70, recordedAt: '2026-11-29T10:00:00Z' }),
    makeAttempt({ attemptId: 'r3', score: 95, recordedAt: '2026-11-30T10:00:00Z' }),
    makeAttempt({ attemptId: 'r4', score: 65, recordedAt: '2026-12-01T10:00:00Z' })
  ];
  const resReg = engine.evaluateImprovementRewards(regressed, { instrumentId: 'ukulele', now });
  assert.strictEqual(resReg.awards.length, 0);
});

test('M5-03: Personal bests partition strictly by instrument/task/rubric/metric and respect timing & song guardrails', () => {
  const now = '2026-12-02T12:00:00.000Z';
  const attempts = [
    makeAttempt({ attemptId: 'p1', instrumentId: 'ukulele', taskId: 'drill-ch-c', rubricId: 'uke_chord_progression_v1', score: 78, timingMetadataAvailable: true, bpm: 84, recordedAt: '2026-12-01T10:00:00Z' }),
    makeAttempt({ attemptId: 'p2', instrumentId: 'ukulele', taskId: 'drill-ch-c', rubricId: 'uke_chord_progression_v1', score: 86, timingMetadataAvailable: true, bpm: 92, recordedAt: '2026-12-01T11:00:00Z' }),
    // Same task, different rubric version -> separate context
    makeAttempt({ attemptId: 'p3', instrumentId: 'ukulele', taskId: 'drill-ch-c', rubricId: 'uke_chord_progression_v1', rubricVersion: 'v2', score: 80, timingMetadataAvailable: false, bpm: 120, recordedAt: '2026-12-01T12:00:00Z' }),
    // Different instrument -> excluded from ukulele evaluation
    makeAttempt({ attemptId: 'p4', instrumentId: 'guitar', taskId: 'drill-ch-c', rubricId: 'gtr_chord_voicing_v1', score: 99, recordedAt: '2026-12-01T12:05:00Z' })
  ];

  const pbRes = engine.evaluatePersonalBests(attempts, [], { instrumentId: 'ukulele', now });
  const scorePbs = pbRes.personalBests.filter((p) => p.metric === 'score_pct');
  const tempoPbs = pbRes.personalBests.filter((p) => p.metric === 'clean_bpm');
  assert.strictEqual(scorePbs.length, 2, 'v1 and v2 rubrics must remain separate PB contexts');
  assert.strictEqual(scorePbs.find((p) => p.rubricVersion === 'v1').value, 86);
  assert.strictEqual(scorePbs.find((p) => p.rubricVersion === 'v2').value, 80);
  // Tempo PB only emitted where timingMetadataAvailable === true (v2 had timingMetadataAvailable: false)
  assert.strictEqual(tempoPbs.length, 1);
  assert.strictEqual(tempoPbs[0].value, 92);

  // Song PB: allowed for Ukulele chord chart, REJECTED for Bass & Harmonica chord-only charts
  const songEventBase = {
    eventType: 'song_complete',
    sourceRef: 'amazing_grace',
    score: 91,
    occurredAt: '2026-12-01T10:00:00Z',
    localDate: '2026-12-01',
    meta: { songTitle: 'Amazing Grace', chartType: 'chord_chart', comparableMetadata: true }
  };
  const ukeSongPb = engine.evaluatePersonalBests([], [Object.assign({ instrumentId: 'ukulele' }, songEventBase)], { instrumentId: 'ukulele', now });
  assert.strictEqual(ukeSongPb.personalBests.length, 1);

  const bassSongPb = engine.evaluatePersonalBests([], [Object.assign({ instrumentId: 'bass' }, songEventBase)], { instrumentId: 'bass', now });
  assert.strictEqual(bassSongPb.personalBests.length, 0, 'Bass must NOT infer bassline PB from chord-only song chart');

  const hcaSongPb = engine.evaluatePersonalBests([], [Object.assign({ instrumentId: 'harmonica' }, songEventBase)], { instrumentId: 'harmonica', now });
  assert.strictEqual(hcaSongPb.personalBests.length, 0, 'Harmonica must NOT infer hole-selection PB from chord-only song chart');
});

test('M5-04: Musical milestones consume M3 read-only (deep-equality) and require M4 exact completion matcher', () => {
  const m3State = {
    schemaVersion: 1,
    instrumentId: 'piano',
    attempts: [
      makeAttempt({ attemptId: 'm1', instrumentId: 'piano', taskId: 'drill-sc-cmaj', competencyBundleId: 'drill-sc-cmaj', rubricId: 'pno_melody_onset_v1', score: 85, sessionId: 's1', recordedAt: '2026-11-20T10:00:00Z' }),
      makeAttempt({ attemptId: 'm2', instrumentId: 'piano', taskId: 'drill-sc-cmaj', competencyBundleId: 'drill-sc-cmaj', rubricId: 'pno_melody_onset_v1', score: 88, sessionId: 's2', recordedAt: '2026-11-22T10:00:00Z' })
    ],
    masteryByBundle: {
      'drill-sc-cmaj': {
        state: 'retention_confirmed',
        qualifyingIndependentDemos: [
          { attemptId: 'm1', sessionId: 's1', recordedAt: '2026-11-20T10:00:00Z' },
          { attemptId: 'm2', sessionId: 's2', recordedAt: '2026-11-22T10:00:00Z' }
        ],
        retentionChecks: [{ attemptId: 'm3', recordedAt: '2026-12-01T10:00:00Z' }],
        masteryConfirmedAt: '2026-11-22T10:00:00Z',
        retentionConfirmedAt: '2026-12-01T10:00:00Z'
      }
    }
  };
  const m3SnapshotBefore = JSON.stringify(m3State);

  const planEvents = [
    // Unconfirmed / launch-only -> MUST NOT AWARD
    { eventType: 'plan_block_complete', instrumentId: 'piano', sourceRef: 'warmup', localDate: '2026-12-01', occurredAt: '2026-12-01T10:00:00Z', meta: { exactMatcherConfirmed: false, blockKey: 'warmup' } },
    // Wrong instrument -> MUST NOT AWARD for piano
    { eventType: 'plan_block_complete', instrumentId: 'guitar', sourceRef: 'focus', localDate: '2026-12-01', occurredAt: '2026-12-01T10:05:00Z', meta: { exactMatcherConfirmed: true, blockKey: 'focus' } },
    // True exact match -> MUST AWARD
    { eventType: 'plan_block_complete', instrumentId: 'piano', sourceRef: 'focus', localDate: '2026-12-01', occurredAt: '2026-12-01T10:10:00Z', meta: { exactMatcherConfirmed: true, blockKey: 'focus', expectedDrillId: 'drill-sc-cmaj' } }
  ];

  const syllabus = { guidedUnits: [{ unit: 1, title: 'Foundations', lessonIds: ['d1', 'd2'] }] };
  const scorecards = { d1: { passed: true, updated_at: '2026-12-01T10:00:00Z' }, d2: { passed: true, updated_at: '2026-12-01T10:15:00Z' } };

  const res = engine.evaluateMusicalMilestones({
    instrumentId: 'piano',
    assessmentState: m3State,
    planCompletionEvents: planEvents,
    syllabus,
    scorecards,
    now: '2026-12-02T12:00:00Z'
  });

  // Verify M3 state is 100% unmodified
  assert.strictEqual(JSON.stringify(m3State), m3SnapshotBefore, 'M5 MUST NOT mutate M3 assessment state');

  const ids = res.awards.map((a) => a.achievementId);
  assert(ids.includes('first_independent_demo'));
  assert(ids.includes('repeated_independent_demo'));
  assert(ids.includes('mastery_confirmed'));
  assert(ids.includes('skill_retained'));
  assert.strictEqual(ids.filter((id) => id === 'plan_block_completed').length, 1);
  assert(ids.includes('unit_completed'));
});

test('M5-05: 3/7/14 qualifying local-calendar practice days (consecutive vs total, DST/midnight, duplicates, multi-instrument)', () => {
  const now = '2026-12-14T18:00:00.000Z';
  // Build 14 consecutive local days with multiple events & multiple instruments on the same day
  const events = [];
  for (let d = 1; d <= 14; d++) {
    const dk = `2026-12-${String(d).padStart(2, '0')}`;
    // 2 events on same day across different instruments -> MUST count as 1 qualifying day
    events.push({
      clientEventId: `ev_${d}_a`,
      eventType: 'drill_complete',
      instrumentId: 'ukulele',
      sourceRef: 'drill-ch-c',
      localDate: dk,
      occurredAt: `${dk}T00:01:00.000Z`
    });
    events.push({
      clientEventId: `ev_${d}_b`,
      eventType: 'song_complete',
      instrumentId: 'guitar',
      sourceRef: 'song_1',
      localDate: dk,
      occurredAt: `${dk}T23:58:00.000Z`
    });
  }
  // Add non-qualifying events that MUST be ignored
  events.push({ eventType: 'app_open', instrumentId: 'ukulele', sourceRef: 'app', localDate: '2026-11-15', occurredAt: '2026-11-15T10:00:00Z' });
  events.push({ eventType: 'song_loaded', instrumentId: 'piano', sourceRef: 'song_2', localDate: '2026-11-16', occurredAt: '2026-11-16T10:00:00Z' });

  const res = engine.evaluatePracticeConsistency(events, { now, todayLocalDate: '2026-12-14' });
  assert.strictEqual(res.summary.totalQualifyingDays, 14);
  assert.strictEqual(res.summary.currentStreakDays, 14);
  assert.strictEqual(res.summary.bestStreakDays, 14);
  assert.strictEqual(res.summary.qualifyingDaysLast7, 7);
  assert.strictEqual(res.summary.qualifyingDaysLast30, 14);

  const awardedIds = res.awards.map((a) => a.achievementId).sort();
  assert.deepStrictEqual(awardedIds, [
    'streak_14_days',
    'streak_3_days',
    'streak_7_days',
    'total_days_14',
    'total_days_3',
    'total_days_7'
  ]);

  // Gap test: 3 total non-consecutive days unlocks total_days_3 ONLY, NOT streak_3_days
  const nonConsec = ['2026-12-01', '2026-12-03', '2026-12-05'].map((dk, idx) => ({
    clientEventId: `nc_${idx}`,
    eventType: 'drill_complete',
    instrumentId: 'harmonium',
    sourceRef: 'drill-1',
    localDate: dk,
    occurredAt: `${dk}T10:00:00Z`
  }));
  const resGap = engine.evaluatePracticeConsistency(nonConsec, { now: '2026-12-05T18:00:00Z', todayLocalDate: '2026-12-05' });
  assert.strictEqual(resGap.summary.totalQualifyingDays, 3);
  assert.strictEqual(resGap.summary.currentStreakDays, 1);
  assert(resGap.awards.some((a) => a.achievementId === 'total_days_3'));
  assert(!resGap.awards.some((a) => a.achievementId === 'streak_3_days'));

  // DST transition day-diff check (US spring forward 2026-03-08 / fall back 2026-11-01)
  assert.strictEqual(engine.diffLocalDays('2026-03-07', '2026-03-08'), 1);
  assert.strictEqual(engine.diffLocalDays('2026-03-08', '2026-03-09'), 1);
  assert.strictEqual(engine.diffLocalDays('2026-10-31', '2026-11-01'), 1);
  assert.strictEqual(engine.diffLocalDays('2026-11-01', '2026-11-02'), 1);
});

test('M5-12: Trust class transitions forbid client/guest escalation to server_verified and distinguish activity validation', () => {
  assert.strictEqual(catalogue.isAllowedTrustTransition('guest_local', 'client_reported', 'guest_import'), true);
  assert.strictEqual(catalogue.isAllowedTrustTransition('guest_local', 'server_validated_activity', 'guest_import'), false);
  assert.strictEqual(catalogue.isAllowedTrustTransition('guest_local', 'server_verified', 'guest_import'), false);
  assert.strictEqual(catalogue.isAllowedTrustTransition('client_reported', 'server_verified', 'client_sync'), false);
  assert.strictEqual(catalogue.isAllowedTrustTransition('client_reported', 'server_verified', 'server_activity_validator'), false);
  assert.strictEqual(catalogue.isAllowedTrustTransition('client_reported', 'server_validated_activity', 'server_activity_validator'), true);
  assert.strictEqual(catalogue.isAllowedTrustTransition('client_reported', 'server_verified', 'trusted_assessment_service'), true);

  assert.strictEqual(catalogue.getTrustDisplay('server_validated_activity').isVerifiedPerformance, false);
  assert.strictEqual(catalogue.getTrustDisplay('client_reported').isVerifiedPerformance, false);
  assert.strictEqual(catalogue.getTrustDisplay('guest_local').isVerifiedPerformance, false);
  assert.strictEqual(catalogue.getTrustDisplay('server_verified').isVerifiedPerformance, true);
});

test('M5-06 (Section B): Equal six-instrument integration against real syllabi and assessment contracts', () => {
  const now = '2026-12-02T12:00:00Z';
  for (const inst of ALL_INSTRUMENTS) {
    const profile = catalogue.getInstrumentAchievementProfile(inst);
    assert(profile && profile.dimensions.length >= 4, `Missing dimensions for ${inst}`);
    assert(profile.rubrics.length >= 2, `Missing rubrics for ${inst}`);

    const syllabus = JSON.parse(fs.readFileSync(path.join(ROOT, SYLLABUS_FILES[inst]), 'utf8'));
    const unit1 = syllabus.guidedUnits.find((u) => u.unit === 1);
    assert(unit1 && unit1.lessonIds.length > 0, `Missing Unit 1 for ${inst}`);

    const firstRubric = profile.rubrics[0];
    const firstDrillId = unit1.lessonIds[0];

    const attempts = [
      makeAttempt({ attemptId: `${inst}_1`, instrumentId: inst, taskId: firstDrillId, competencyBundleId: firstDrillId, rubricId: firstRubric.rubricId, dimensions: firstRubric.dimensions, score: 72, recordedAt: '2026-11-28T10:00:00Z', sessionId: 's1' }),
      makeAttempt({ attemptId: `${inst}_2`, instrumentId: inst, taskId: firstDrillId, competencyBundleId: firstDrillId, rubricId: firstRubric.rubricId, dimensions: firstRubric.dimensions, score: 74, recordedAt: '2026-11-29T10:00:00Z', sessionId: 's1' }),
      makeAttempt({ attemptId: `${inst}_3`, instrumentId: inst, taskId: firstDrillId, competencyBundleId: firstDrillId, rubricId: firstRubric.rubricId, dimensions: firstRubric.dimensions, score: 82, recordedAt: '2026-11-30T10:00:00Z', sessionId: 's2' }),
      makeAttempt({ attemptId: `${inst}_4`, instrumentId: inst, taskId: firstDrillId, competencyBundleId: firstDrillId, rubricId: firstRubric.rubricId, dimensions: firstRubric.dimensions, score: 84, recordedAt: '2026-12-01T10:00:00Z', sessionId: 's2' })
    ];

    const res = engine.evaluateAllAchievements({
      instrumentId: inst,
      assessmentState: {
        attempts,
        masteryByBundle: {
          [firstDrillId]: {
            state: 'mastery_confirmed',
            qualifyingIndependentDemos: [
              { attemptId: `${inst}_1`, sessionId: 's1', recordedAt: '2026-11-28T10:00:00Z' },
              { attemptId: `${inst}_3`, sessionId: 's2', recordedAt: '2026-11-30T10:00:00Z' }
            ],
            masteryConfirmedAt: '2026-11-30T10:00:00Z'
          }
        }
      },
      syllabus,
      scorecards: Object.fromEntries(unit1.lessonIds.map((id) => [id, { passed: true, updated_at: '2026-12-01T12:00:00Z' }])),
      now
    });

    const ids = res.awards.map((a) => a.achievementId);
    assert(ids.includes('clear_improvement'), `${inst} missing clear_improvement`);
    assert(ids.includes('personal_best_score'), `${inst} missing personal_best_score`);
    assert(ids.includes('first_independent_demo'), `${inst} missing first_independent_demo`);
    assert(ids.includes('mastery_confirmed'), `${inst} missing mastery_confirmed`);
    assert(ids.includes('unit_completed'), `${inst} missing unit_completed`);
  }
});

console.log(`ALL ${passed}/${passed + failed} M5 CORE RULES & SIX-INSTRUMENT TESTS PASSED!`);
if (failed > 0) process.exit(1);
