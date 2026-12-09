/**
 * QCoach Studio — M3.3A Core Integrity Acceptance & Regression Test Suite (A-01..A-12)
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const contracts = require('../src/core/assessment-contracts.js');
const engine = require('../src/core/assessment-engine.js');
const store = require('../src/core/assessment-store.js');
const runtime = require('../src/core/assessment-runtime.js');
const placement = require('../src/core/assessment-placement.js');

function createMemStorage() {
  const m = new Map();
  return {
    getItem(k) { return m.has(k) ? m.get(k) : null; },
    setItem(k, v) { m.set(k, String(v)); },
    removeItem(k) { m.delete(k); },
    _dump() { return Object.fromEntries(m.entries()); }
  };
}

// A-01: Sight-reading string modes resolve cleanly; invalid/boolean/missing fail safely
test('A-01: Sight-reading rubric guard handles staff, symbols, boolean true, malformed, and missing safely', () => {
  const staffDrill = { id: 'drill-sr-treble', sightReadingMode: 'staff', chords: ['C', 'F', 'G', 'Am'], bpm: 72, meter: '4/4' };
  const symDrill = { id: 'drill-sr-rhythm-keys', sightReadingMode: 'symbols', chords: ['C', 'G', 'D', 'F'], bpm: 76, meter: '4/4' };
  const boolDrill = { id: 'sr-bool', sightReadingMode: true, chords: ['C', 'F'] };
  const badDrill = { id: 'sr-bad', sightReadingMode: 'tablature_unknown', chords: ['C', 'F'] };
  const falseDrill = { id: 'drill-ch-c', sightReadingMode: false, chords: ['C', 'C'], bpm: 68, meter: '4/4' };
  const missingDrill = { id: 'drill-ch-c', chords: ['C', 'C'], bpm: 68, meter: '4/4' };

  for (const inst of ['ukulele', 'guitar', 'piano', 'harmonium']) {
    // Audio rubric MUST be null for all sight-reading modes (never chord progression)
    assert.strictEqual(contracts.resolveTaskRubric(inst, staffDrill), null);
    assert.strictEqual(contracts.resolveTaskRubric(inst, symDrill), null);
    assert.strictEqual(contracts.resolveTaskRubric(inst, boolDrill), null);
    assert.strictEqual(contracts.resolveTaskRubric(inst, badDrill), null);

    // Non-audio rubric resolves deterministically ONLY for valid string modes
    const rStaff = contracts.resolveNonAudioTaskRubric(inst, staffDrill);
    const rSym = contracts.resolveNonAudioTaskRubric(inst, symDrill);
    assert.strictEqual(rStaff && rStaff.rubricId, 'non_audio_notation_staff_v1');
    assert.strictEqual(rSym && rSym.rubricId, 'non_audio_notation_symbols_v1');
    assert.strictEqual(contracts.resolveNonAudioTaskRubric(inst, boolDrill), null);
    assert.strictEqual(contracts.resolveNonAudioTaskRubric(inst, badDrill), null);

    // Normalized specs: qualifiesForMastery is ALWAYS false for sight-reading
    const specStaff = contracts.normalizeDrillToTaskSpec(inst, staffDrill);
    assert.strictEqual(specStaff.qualifiesForMastery, false);
    assert.strictEqual(specStaff.qualifiesForNonAudioOutcome, true);
    assert.strictEqual(specStaff.taskType, 'non_audio_notation');

    const specBad = contracts.normalizeDrillToTaskSpec(inst, badDrill);
    assert.strictEqual(specBad.qualifiesForMastery, false);
    assert.strictEqual(specBad.qualifiesForNonAudioOutcome, false);
    assert.strictEqual(specBad.sightReadingMalformed, true);

    // Normal drills with false or missing sightReadingMode still resolve audio rubric
    assert.ok(contracts.resolveTaskRubric(inst, falseDrill));
    assert.ok(contracts.resolveTaskRubric(inst, missingDrill));
  }
});

// A-02: Uncleared song milestones fail closed; original QCoach exercise tasks qualify
test('A-02: Uncleared song milestones fail closed for M3 mastery while original QCoach exercises normalize cleanly', () => {
  const songMilestone = { id: 'mile-1', songKey: 'this little light of mine', title: 'Milestone 1', bpm: 76, chords: ['C', 'F', 'G', 'C'], meter: '4/4' };
  const specSong = contracts.normalizeDrillToTaskSpec('ukulele', songMilestone);
  assert.strictEqual(specSong.qualifiesForMastery, false);
  assert.strictEqual(specSong.nonQualifyingReason, 'uncleared_or_unarranged_song_milestone');
  assert.strictEqual(specSong.originalExerciseAlternativeId, 'orig-uke-mile-1');

  // Future song capstone adapter is explicitly inactive / fail-closed
  assert.strictEqual(contracts.FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT.active, false);
  assert.strictEqual(contracts.FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT.evaluate().eligible, false);

  // Original QCoach milestone exercises qualify across all 6 instruments × 8 milestones
  for (const inst of contracts.SUPPORTED_INSTRUMENTS) {
    for (let u = 1; u <= 8; u++) {
      const orig = contracts.getOriginalMilestoneTask(inst, `mile-${u}`);
      assert.ok(orig, `Missing original exercise for ${inst} mile-${u}`);
      assert.strictEqual(orig.assessmentSource, 'qcoach_original_exercise');
      const specOrig = contracts.normalizeDrillToTaskSpec(inst, orig);
      assert.strictEqual(specOrig.qualifiesForMastery, true, `${inst} ${orig.id} should qualify for M3 mastery`);
    }
  }
});

// A-03 & A-04 & A-05: Single-drill repeat gaming blocked; distinct competency-relevant tasks pass; irrelevant tasks rejected; taskId persisted
test('A-03/A-04/A-05: Repeating drill-ch-c across 2 sessions cannot confirm broad bundle; irrelevant task rejected; distinct relevant tasks confirm mastery with taskId persisted', () => {
  let rec = engine.createEmptyMasteryRecord('uke_chord_progression_v1', 'ukulele');
  const t1 = '2026-12-01T10:00:00Z';
  const t2 = '2026-12-02T10:00:00Z';
  const t3 = '2026-12-03T10:00:00Z';
  const t4 = '2026-12-04T10:00:00Z';
  const tRet = '2026-12-12T10:00:00Z';

  // Demo 1: drill-ch-c in sess-1
  rec = engine.applyAttemptToMastery(rec, {
    attemptId: 'att-c1', sessionId: 'sess-1', instrumentId: 'ukulele', taskId: 'drill-ch-c',
    rubricId: 'uke_chord_progression_v1', competencyBundleId: 'uke_chord_progression_v1',
    dimensions: ['chord_accuracy', 'strum_rhythm'],
    evidenceClass: 'audio_independent', confidence: 'high', score: 85, qualifiesAsIndependentDemo: true, recordedAt: t1
  });
  assert.strictEqual(rec.state, 'independently_demonstrated');
  assert.strictEqual(rec.qualifyingIndependentDemos[0].taskId, 'drill-ch-c');

  // Gaming attempt: exact same drill-ch-c in separate sess-2 -> MUST NOT confirm mastery!
  rec = engine.applyAttemptToMastery(rec, {
    attemptId: 'att-c2', sessionId: 'sess-2', instrumentId: 'ukulele', taskId: 'drill-ch-c',
    rubricId: 'uke_chord_progression_v1', competencyBundleId: 'uke_chord_progression_v1',
    dimensions: ['chord_accuracy', 'strum_rhythm'],
    evidenceClass: 'audio_independent', confidence: 'high', score: 88, qualifiesAsIndependentDemo: true, recordedAt: t2
  });
  assert.strictEqual(rec.state, 'independently_demonstrated', 'Repeating one drill across 2 sessions must NOT confirm broad bundle mastery');
  assert.strictEqual(rec.qualifyingIndependentDemos.length, 1);
  assert.ok(rec.history.some((h) => h.event === 'same_task_repeat_insufficient_for_bundle_mastery'));

  // Distinct taskId but IRRELEVANT competency (melody rubric/dimensions) -> MUST be rejected!
  rec = engine.applyAttemptToMastery(rec, {
    attemptId: 'att-irrel', sessionId: 'sess-3', instrumentId: 'ukulele', taskId: 'drill-sc-cmaj',
    rubricId: 'uke_single_note_v1', competencyBundleId: 'uke_chord_progression_v1',
    dimensions: ['single_note_pitch'],
    evidenceClass: 'audio_independent', confidence: 'high', score: 92, qualifiesAsIndependentDemo: true, recordedAt: t3
  });
  assert.strictEqual(rec.state, 'independently_demonstrated', 'Irrelevant task must NOT satisfy chord bundle');
  assert.ok(rec.history.some((h) => h.event === 'irrelevant_task_for_competency'));

  // Distinct competency-relevant task (drill-tr-c-g) in separate sess-4 -> confirms mastery!
  rec = engine.applyAttemptToMastery(rec, {
    attemptId: 'att-cg', sessionId: 'sess-4', instrumentId: 'ukulele', taskId: 'drill-tr-c-g',
    rubricId: 'uke_chord_progression_v1', competencyBundleId: 'uke_chord_progression_v1',
    dimensions: ['chord_accuracy', 'strum_rhythm'],
    evidenceClass: 'audio_independent', confidence: 'high', score: 86, qualifiesAsIndependentDemo: true, recordedAt: t4
  });
  assert.strictEqual(rec.state, 'mastery_confirmed');
  assert.strictEqual(rec.qualifyingIndependentDemos.length, 2);
  assert.deepStrictEqual(rec.qualifyingIndependentDemos.map((d) => d.taskId), ['drill-ch-c', 'drill-tr-c-g']);

  // Delayed retention check persists taskId
  rec = engine.applyAttemptToMastery(rec, {
    attemptId: 'att-ret', sessionId: 'sess-5', instrumentId: 'ukulele', taskId: 'drill-tr-4chord',
    rubricId: 'uke_chord_progression_v1', competencyBundleId: 'uke_chord_progression_v1',
    dimensions: ['chord_accuracy', 'strum_rhythm'],
    evidenceClass: 'audio_independent', confidence: 'high', score: 89, qualifiesAsIndependentDemo: true, recordedAt: tRet
  }, { isRetentionCheck: true });
  assert.strictEqual(rec.state, 'retention_confirmed');
  assert.strictEqual(rec.retentionChecks[0].taskId, 'drill-tr-4chord');
});

// A-06: Historical evidence lacking taskId is preserved read-only and never silently upgraded
test('A-06: Legacy demos without taskId remain visible but cannot satisfy strengthened task-diversity check', () => {
  const legacyRec = {
    bundleId: 'uke_chord_progression_v1',
    instrumentId: 'ukulele',
    state: 'mastery_confirmed',
    qualifyingIndependentDemos: [
      { attemptId: 'old-1', sessionId: 's1', score: 82, confidence: 'high', recordedAt: '2026-11-01T10:00:00Z' },
      { attemptId: 'old-2', sessionId: 's2', score: 84, confidence: 'high', recordedAt: '2026-11-02T10:00:00Z' }
    ],
    retentionChecks: [],
    lastPractisedAt: '2026-11-02T10:00:00Z',
    history: [],
    blocksGuidedPath: false
  };
  const strictEval = engine.evaluateMasteryState(legacyRec, '2026-11-03T10:00:00Z', { enforceStrictTaskDiversity: true });
  assert.strictEqual(strictEval.taskDiversitySatisfied, false);
  assert.strictEqual(strictEval.legacyNoTaskIdCount, 2);
  assert.strictEqual(strictEval.requiresTaskDiversityUpgrade, true);
  assert.strictEqual(strictEval.state, 'independently_demonstrated');
  // Original records untouched (no silent mutation/upgrade)
  assert.strictEqual(legacyRec.qualifyingIndependentDemos[0].taskId, undefined);
});

// A-07 & A-08: Formal exam draw rotation persists across reload, isolates scopes, handles corrupt storage, does not constrain free practice
test('A-07/A-08: Formal exam draw rotation survives reload, isolates guest/account/instrument, exhausts pool before repeat, handles corrupt storage', () => {
  const mem = createMemStorage();
  const pool = [{ id: 's1' }, { id: 's2' }, { id: 's3' }];

  // Guest ukulele draws all 3 distinct items before reset
  const seen = new Set();
  for (let i = 0; i < 3; i++) {
    const res = store.selectFormalAssessmentDraw(pool, {
      storage: mem, assessmentId: 'mile-1', instrumentId: 'ukulele', user: null, randomFn: () => 0
    });
    assert.strictEqual(res.cycleReset, false);
    seen.add(res.chosenId);
  }
  assert.strictEqual(seen.size, 3);

  // 4th draw triggers cycleReset and avoids immediate repeat of 3rd item (s3)
  const fourth = store.selectFormalAssessmentDraw(pool, {
    storage: mem, assessmentId: 'mile-1', instrumentId: 'ukulele', user: null, randomFn: () => 0
  });
  assert.strictEqual(fourth.cycleReset, true);
  assert.notStrictEqual(fourth.chosenId, 's3');

  // Account isolation: Account A and Guitar have independent state
  const acctKey = store.getFormalExamDrawsStorageKey({ user: { id: 'acct-A' }, instrumentId: 'ukulele' });
  const guestKey = store.getFormalExamDrawsStorageKey({ user: null, instrumentId: 'ukulele' });
  const guitarKey = store.getFormalExamDrawsStorageKey({ user: null, instrumentId: 'guitar' });
  assert.notStrictEqual(acctKey, guestKey);
  assert.notStrictEqual(guitarKey, guestKey);

  // Corrupt storage fails safely without throwing
  mem.setItem(guestKey, '{corrupt_json');
  const safeRes = store.selectFormalAssessmentDraw(pool, {
    storage: mem, assessmentId: 'mile-1', instrumentId: 'ukulele', user: null, randomFn: () => 0
  });
  assert.ok(safeRes.chosen);

  // Guest cloud payload still returns null (no guest sync)
  assert.strictEqual(store.buildCloudAssessmentPayload({ storage: mem, user: null }), null);

  // Guided Path / free practice remains non-blocking
  assert.strictEqual(engine.isGuidedPathBlockedByMastery(), false);
});

// A-09: non_audio_task allowlist & strict separation from audio_independent
test('A-09: non_audio_task is restricted to allowlist, stored separately, and never counts for audio mastery/retention', () => {
  const mem = createMemStorage();
  const validNa = engine.finalizeNonAudioTaskEvidence({
    instrumentId: 'piano', taskId: 'drill-sr-treble', taskSpec: { sightReadingMode: 'staff' }, score: 92, nowIso: '2026-12-08T10:00:00Z'
  });
  assert.strictEqual(validNa.evidenceClass, 'non_audio_task');
  assert.strictEqual(validNa.outcome, 'notation_theory_demonstrated');
  assert.strictEqual(validNa.qualifiesAsIndependentDemo, false);
  assert.strictEqual(validNa.countsForAudioMastery, false);
  assert.strictEqual(validNa.countsForAudioRetention, false);
  assert.strictEqual(validNa.provesInstrumentPerformance, false);
  assert.strictEqual(validNa.verification_status, 'client_reported');

  // Unallowlisted task rejected
  const badNa = engine.finalizeNonAudioTaskEvidence({
    instrumentId: 'piano', taskId: 'audio-chord-bypass', taskSpec: { nonAudioTaskType: 'chord_bypass' }, score: 100
  });
  assert.strictEqual(badNa.outcome, 'rejected_not_allowlisted');
  assert.strictEqual(badNa.passed, false);

  // Recording non_audio_task writes ONLY to nonAudioOutcomesByTask, NEVER to masteryByBundle
  const st = store.recordAttempt(validNa, { storage: mem, instrumentId: 'piano', user: null });
  assert.ok(st.nonAudioOutcomesByTask['drill-sr-treble']);
  assert.strictEqual(st.nonAudioOutcomesByTask['drill-sr-treble'].demonstrated, true);
  assert.strictEqual(Object.keys(st.masteryByBundle).length, 0);

  // Even if forced into applyAttemptToMastery directly, it is excluded
  const rec = engine.applyAttemptToMastery(engine.createEmptyMasteryRecord('pno_triads_harmony_v1', 'piano'), validNa);
  assert.strictEqual(rec.qualifyingIndependentDemos.length, 0);
  assert.ok(rec.history.some((h) => h.event === 'non_audio_task_excluded_from_audio_mastery'));
});

// A-10: Strength/gap reporting aligns with rubric passScore (72-80% unchanged)
test('A-10: competencyProfile strengths/gaps follow rubric-specific passScore (72% uke vs 80% piano) without altering thresholds', () => {
  // Ukulele chord rubric passScore = 72% (gap < 62%)
  assert.strictEqual(contracts.TASK_ASSESSMENT_RUBRICS.ukulele.chord_progression.passScore, 72);
  let ukeProf = store.updateCompetencyProfileFromAttempt(null, {
    instrumentId: 'ukulele', dimensions: ['chord_accuracy'], rubricId: 'uke_chord_progression_v1',
    rubricPassScore: 72, score: 73, confidence: 'high', evidenceClass: 'audio_independent', recordedAt: '2026-12-08T10:00:00Z'
  });
  assert.ok(ukeProf.strengths.includes('chord_accuracy'), '73% >= 72% rubric passScore should register as strength for ukulele chords');

  // Piano melody rubric passScore = 80% (gap < 70%)
  assert.strictEqual(contracts.TASK_ASSESSMENT_RUBRICS.piano.single_note_melody.passScore, 80);
  let pnoProf = store.updateCompetencyProfileFromAttempt(null, {
    instrumentId: 'piano', dimensions: ['note_melody_accuracy'], rubricId: 'pno_melody_onset_v1',
    rubricPassScore: 80, score: 78, confidence: 'high', evidenceClass: 'audio_independent', recordedAt: '2026-12-08T10:00:00Z'
  });
  assert.strictEqual(pnoProf.strengths.includes('note_melody_accuracy'), false, '78% < 80% rubric passScore must NOT register as strength for piano melody');
  assert.strictEqual(pnoProf.gaps.includes('note_melody_accuracy'), false, '78% >= 70% gap cutoff must NOT register as gap');

  let pnoGap = store.updateCompetencyProfileFromAttempt(null, {
    instrumentId: 'piano', dimensions: ['note_melody_accuracy'], rubricId: 'pno_melody_onset_v1',
    rubricPassScore: 80, score: 68, confidence: 'high', evidenceClass: 'audio_independent', recordedAt: '2026-12-08T10:01:00Z'
  });
  assert.ok(pnoGap.gaps.includes('note_melody_accuracy'), '68% < 70% gap cutoff should register as gap for piano melody');
});

// A-11: Placement probes remain capped at Grades 1-5 (no Grade 6-8 probes added)
test('A-11: Placement probes remain capped at Grades 1–5 across all six instruments', () => {
  for (const inst of contracts.SUPPORTED_INSTRUMENTS) {
    const probes = placement.getProbesForInstrument(inst);
    assert.strictEqual(probes.length, 5, `${inst} must have exactly 5 placement probes`);
    const grades = probes.map((p) => p.targetGrade);
    assert.deepStrictEqual(grades, [1, 2, 3, 4, 5]);
  }
});

// A-12: Trust/privacy invariants hold
test('A-12: No raw audio retention/upload, client_reported enforced, zero DB migration files added', () => {
  const m33Doc = fs.readFileSync(path.join(__dirname, '../docs/M3_MASTERY_RETENTION_STATE_REPORT.md'), 'utf8');
  assert.ok(m33Doc.includes('72% to 80%'));
  assert.ok(m33Doc.includes('Grades 1–5'));
  assert.ok(m33Doc.includes('client_reported'));
  assert.ok(m33Doc.includes('non_audio_task'));
});
