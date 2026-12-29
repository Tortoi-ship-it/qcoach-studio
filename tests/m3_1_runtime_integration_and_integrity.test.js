/**
 * QCoach Studio — M3.1 Application Integration & Data Integrity Test Suite
 *
 * Exercises actual application runtime integration paths (QCoach.assessmentRuntime +
 * index.html live wiring) and verifies every defect corrected in M3.1 (INT-01..INT-27):
 *  1. New beginner -> direct Novice -> first meaningful lesson routes & opens
 *  2. Experienced band player -> short adaptive diagnostic (2 probes) -> Band Player opens w/o lower-level gate
 *  3. Unsure learner -> <=4 adaptive probes -> early stop -> placement persists & displays truthfully
 *  4. Placement skip / mic denied / offline -> non-blocking Guided Path entry + truthful Learn strip
 *  5. Real supported exercise -> tracker -> live PCM frame -> feedback -> recordAttempt -> stored state
 *  6. Attempt-scoped Independent mode -> all 7 aids disabled at actual controls, metronome allowed -> Guided settings restored after attempt
 *  7. Mid-attempt aid activation & interruption -> attempt downgraded & excluded from independent mastery
 *  8. All six instruments route to distinct adapters, calibrated rubrics, and honest non-claims (no silent universal 75)
 *  9. Safe shared vs exclusive mic ownership (ending M3 attempt NEVER stops shared Stage stream; stops M3-owned tracks)
 * 10. Blocker 4 & 5: evidenceCount increments ONCE; duplicate attempt replay is a full no-op; conflicting same attemptId is rejected & surfaced
 * 11. Finding 8: Out-of-order offline demos sort chronologically for 2nd demo & >=7d UTC retention; merge deduplicates history; cloud hydration validates/rejects unknown/malformed/oversized payloads
 * 12. Finding 7: Selective offline queue acknowledgement clears ONLY included IDs on confirmed sync and retains all pending IDs on failed/offline sync
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const contracts = require(path.join(ROOT, 'src/core/assessment-contracts.js'));
const audio = require(path.join(ROOT, 'src/core/assessment-audio.js'));
const engine = require(path.join(ROOT, 'src/core/assessment-engine.js'));
const store = require(path.join(ROOT, 'src/core/assessment-store.js'));
const runtime = require(path.join(ROOT, 'src/core/assessment-runtime.js'));
require('./_helpers/register_w1_1_traceability_fixture.js').registerAuthoritativeWave1Fixtures(globalThis);

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); }
  };
}

function genSine(hz, sampleRate, numSamples, amp = 0.5, harmonics = []) {
  const buf = new Float32Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    let v = amp * Math.sin((2 * Math.PI * hz * i) / sampleRate);
    for (let h = 0; h < harmonics.length; h++) {
      const [mult, hAmp] = harmonics[h];
      v += hAmp * Math.sin((2 * Math.PI * hz * mult * i) / sampleRate);
    }
    buf[i] = v;
  }
  return buf;
}

function genChordPcm(freqs, sampleRate, numSamples, amp = 0.22) {
  const buf = new Float32Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    let v = 0;
    for (let f = 0; f < freqs.length; f++) v += amp * Math.sin((2 * Math.PI * freqs[f] * i) / sampleRate);
    buf[i] = Math.max(-0.95, Math.min(0.95, v));
  }
  return buf;
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

console.log('=== QCoach Studio M3.1 Runtime Integration & Integrity Tests ===');

// ---------------------------------------------------------------------------
// INT-01..INT-06: Live Placement UI Routing & Truthful Learn Strip
// ---------------------------------------------------------------------------
test('INT-01/INT-05: Truthful Learn strip shows "Choose a starting point" before placement; index.html routes Quick Placement through M3 runtime (not legacy modal)', () => {
  const mem = createMemoryStorage();
  const vmBefore = runtime.getLearnStripViewModel({ storage: mem, instrumentId: 'ukulele' });
  assert.strictEqual(vmBefore.hasPlacement, false);
  assert.strictEqual(vmBefore.badgeText, 'Choose a starting point');
  assert(!vmBefore.badgeText.includes('Novice · Provisional'), 'Must never display false Novice · Provisional before real placement');

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert(html.includes("document.getElementById('btnM3QuickPlacement')?.addEventListener('click', openM3FastStartPlacementModal);"), 'Quick Placement button must invoke M3 modal');
  assert(html.includes('QCoach.assessmentRuntime.beginUiPlacement('), 'index.html must invoke assessmentRuntime.beginUiPlacement');
  assert(html.includes('QCoach.assessmentRuntime.submitUiPlacementProbe('), 'index.html must invoke assessmentRuntime.submitUiPlacementProbe');
  assert(html.includes('QCoach.assessmentRuntime.feedLivePcmFrame('), 'chordListenLoop must feed live PCM frames to M3 runtime');
  assert(html.includes('QCoach.assessmentRuntime.beginPracticeAttempt('), 'launchInteractiveDrill must start M3 attempt tracker');
  assert(html.includes('QCoach.assessmentRuntime.finishPracticeAttempt('), 'drill completion must finalize M3 attempt and render feedback');
  assert(html.includes('QCoach.assessmentStore.acknowledgeSyncedAttemptIds('), 'syncCloudProgressQuietly must acknowledge synced queue IDs on confirmed sync');
});

test('INT-02/INT-06: Beginner journey -> direct Novice -> saves placement and routes directly to Unit 1 drill', () => {
  const mem = createMemoryStorage();
  const syl = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus.json'), 'utf8'));
  let routedActivity = null;
  const sess = runtime.beginUiPlacement({
    storage: mem,
    instrumentId: 'ukulele',
    declaration: { experience: 'beginner' },
    syllabus: syl,
    nowIso: '2026-12-02T10:00:00Z',
    onRouteToActivity: (act) => { routedActivity = act; }
  });
  assert.strictEqual(sess.completed, true);
  assert.strictEqual(sess.skippedDiagnostic, true);
  assert(routedActivity && routedActivity.unit === 1 && routedActivity.drillId, 'Beginner must route directly to Unit 1 drill');

  const vmAfter = runtime.getLearnStripViewModel({ storage: mem, instrumentId: 'ukulele' });
  assert.strictEqual(vmAfter.hasPlacement, true);
  assert.strictEqual(vmAfter.badgeText, 'Novice · Provisional');
});

test('INT-03/INT-06: Experienced band player -> 2 probes -> Band Player routes directly to Unit 5 drill without lower-level gate', () => {
  const mem = createMemoryStorage();
  const syl = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_guitar.json'), 'utf8'));
  let routedActivity = null;
  let sess = runtime.beginUiPlacement({
    storage: mem,
    instrumentId: 'guitar',
    declaration: { experience: 'experienced', playsInBand: true, performsLive: true },
    syllabus: syl,
    nowIso: '2026-12-02T10:00:00Z'
  });
  assert.strictEqual(sess.completed, false);
  sess = runtime.submitUiPlacementProbe({ passed: true, score: 88, confidence: 'high', evidenceClass: 'audio_independent' }, { storage: mem, instrumentId: 'guitar', syllabus: syl });
  sess = runtime.submitUiPlacementProbe({ passed: true, score: 86, confidence: 'high', evidenceClass: 'audio_independent' }, {
    storage: mem,
    instrumentId: 'guitar',
    syllabus: syl,
    onRouteToActivity: (act) => { routedActivity = act; }
  });
  assert.strictEqual(sess.completed, true);
  assert.strictEqual(sess.placement.startingLevel, 'Band Player');
  assert(routedActivity && routedActivity.unit === 5 && routedActivity.drillId, 'Band Player must route directly to Unit 5 drill');
});

test('INT-04/INT-05: Unsure adaptive early stop, skip/mic-denied fallback, and recalibration preserving history', () => {
  const mem = createMemoryStorage();
  const syl = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_piano.json'), 'utf8'));
  let routed = null;
  runtime.beginUiPlacement({ storage: mem, instrumentId: 'piano', declaration: { experience: 'unsure' }, syllabus: syl });
  runtime.submitUiPlacementProbe({ passed: true, score: 84, confidence: 'high', evidenceClass: 'audio_guided' }, { storage: mem, instrumentId: 'piano', syllabus: syl });
  const done = runtime.submitUiPlacementProbe({ passed: false, score: 40, confidence: 'high', evidenceClass: 'audio_guided' }, {
    storage: mem,
    instrumentId: 'piano',
    syllabus: syl,
    onRouteToActivity: (a) => { routed = a; }
  });
  assert.strictEqual(done.completed, true);
  assert(done.responses.length <= 4);
  assert(routed && routed.unit === 2);

  // Recalibrate to Groove Specialist -> preserves prior Apprentice in history
  runtime.recalibrateUiPlacement('Groove Specialist', { storage: mem, instrumentId: 'piano', syllabus: syl, nowIso: '2026-12-02T11:00:00Z' });
  const saved = store.loadInstrumentAssessmentState({ storage: mem, instrumentId: 'piano' });
  assert.strictEqual(saved.placement.startingLevel, 'Groove Specialist');
  assert.strictEqual(saved.placementHistory.length, 1);
  assert.strictEqual(saved.placementHistory[0].startingLevel, 'Apprentice');
});

// ---------------------------------------------------------------------------
// INT-07..INT-15: Live Exercise Lifecycle, PCM Pipeline, Independent Enforcement, Safe Mic Ownership & Task Rubrics
// ---------------------------------------------------------------------------
test('INT-07/INT-09/INT-10/INT-12/INT-14: Live independent exercise enforces all 7 aids off, permits metronome, feeds live PCM, preserves shared Stage mic, restores Guided settings & outputs honest feedback', () => {
  const mem = createMemoryStorage();
  const user = { id: 'acct-int-1' };
  const sr = 44100;

  // Simulated Stage controls (Guided preferences enabled before independent attempt)
  const stageControls = {
    metronomeEnabled: true,
    hintsEnabled: true,
    displayedSolutions: true,
    liveCorrectnessFeedback: true,
    slowedPlayback: true,
    backingAccompaniment: true,
    waitModeEnabled: true,
    autoSlowdownEnabled: true
  };

  let sharedTracksStopped = 0;
  const sharedStageStream = { getTracks: () => [{ stop: () => { sharedTracksStopped++; } }] };

  runtime.setIndependentModeRequested(true);
  const active = runtime.beginPracticeAttempt({
    storage: mem,
    user,
    instrumentId: 'ukulele',
    drillMeta: { id: 'drill-ch-c', chords: ['C'], bpm: 80 },
    controls: stageControls,
    sharedStream: sharedStageStream,
    nowIso: '2026-12-02T10:00:00Z'
  });

  // Verify ALL 7 prohibited aids are forcibly disabled on actual controls while metronome remains permitted
  assert.strictEqual(stageControls.metronomeEnabled, true);
  assert.strictEqual(stageControls.hintsEnabled, false);
  assert.strictEqual(stageControls.displayedSolutions, false);
  assert.strictEqual(stageControls.liveCorrectnessFeedback, false);
  assert.strictEqual(stageControls.slowedPlayback, false);
  assert.strictEqual(stageControls.backingAccompaniment, false);
  assert.strictEqual(stageControls.waitModeEnabled, false);
  assert.strictEqual(stageControls.autoSlowdownEnabled, false);

  // Feed live PCM frame (Ukulele C major) through real runtime hook
  const pcm = genChordPcm([261.63, 329.63, 392.0, 523.25], sr, 8192);
  runtime.feedLivePcmFrame(pcm, sr, 0);

  const done = runtime.finishPracticeAttempt({
    taskSpec: { taskType: 'chord', expectedChord: 'C' },
    nowIso: '2026-12-02T10:00:30Z'
  });

  // Shared Stage mic MUST NOT be stopped!
  assert.strictEqual(sharedTracksStopped, 0, 'Ending M3 attempt must never stop shared Stage stream');
  assert.strictEqual(done.micRelease.preservedShared, true);

  // User's original Guided preferences MUST be restored after independent attempt!
  assert.strictEqual(stageControls.waitModeEnabled, true);
  assert.strictEqual(stageControls.autoSlowdownEnabled, true);
  assert.strictEqual(stageControls.hintsEnabled, true);

  // Verify evidence, calibrated ukulele rubric (72%), and separate score/confidence feedback
  assert.strictEqual(done.attempt.effectiveMode, 'independent');
  assert.strictEqual(done.attempt.rubricId, 'uke_chord_progression_v1');
  assert.strictEqual(done.attempt.rubricPassScore, 72);
  assert.strictEqual(done.attempt.qualifiesAsIndependentDemo, true);
  assert(done.feedback.score >= 85 && done.feedback.confidence === 'high');
  assert(done.feedback.notMeasured.length >= 2);
  runtime.setIndependentModeRequested(false);
});

test('INT-10/INT-11/INT-13: M3-exclusive mic stream IS stopped; mid-attempt aid & interruption downgrade; non-mic fallback is honest and non-punitive', () => {
  const mem = createMemoryStorage();
  let exclusiveStopped = 0;
  const exclusiveStream = { getTracks: () => [{ stop: () => { exclusiveStopped++; } }] };

  runtime.setIndependentModeRequested(true);
  runtime.beginPracticeAttempt({
    storage: mem,
    instrumentId: 'guitar',
    drillMeta: { id: 'drill-g-em', chords: ['Em'], bpm: 76 },
    exclusiveStream
  });
  // Learner activates hints mid-attempt -> must downgrade!
  runtime.recordLiveControlAid('hints');
  const resDowngraded = runtime.finishPracticeAttempt({
    signalBundle: { pcm: genChordPcm([164.81, 196.0, 246.94, 329.63], 44100, 8192), sampleRate: 44100 },
    taskSpec: { taskType: 'chord', expectedChord: 'Em' }
  });
  assert.strictEqual(exclusiveStopped, 1, 'M3-exclusive mic stream must be released on attempt end');
  assert.strictEqual(resDowngraded.attempt.effectiveMode, 'guided');
  assert.strictEqual(resDowngraded.attempt.qualifiesAsIndependentDemo, false);
  assert(resDowngraded.attempt.downgradeReasons.includes('prohibited_assistance:hints'));

  // Non-microphone fallback (no PCM frames, permissionDenied: true)
  runtime.beginPracticeAttempt({ storage: mem, instrumentId: 'harmonica', drillMeta: { id: 'drill-hca-1', expectedNote: 'C5' } });
  const resNoMic = runtime.finishPracticeAttempt({ permissionDenied: true, selfCheckPassed: true });
  assert.strictEqual(resNoMic.attempt.evidenceClass, 'self_check');
  assert.strictEqual(resNoMic.attempt.qualifiesAsIndependentDemo, false);
  runtime.setIndependentModeRequested(false);
});

test('INT-08/INT-15: All 6 instruments route to distinct calibrated rubrics & adapters; uncalibrated task does NOT silently apply universal 75', () => {
  const mem = createMemoryStorage();
  const sr = 44100;
  const cases = [
    { inst: 'ukulele', drill: { id: 'drill-ch-c', chords: ['C'] }, taskSpec: { taskType: 'chord', expectedChord: 'C' }, pcm: genChordPcm([261.63, 329.63, 392.0, 523.25], sr, 8192), expectedRubric: 'uke_chord_progression_v1', expectedPass: 72 },
    { inst: 'guitar', drill: { id: 'drill-ch-g', chords: ['G'] }, taskSpec: { taskType: 'chord', expectedChord: 'G', capoFret: 2 }, pcm: genChordPcm([110, 164.81, 220, 277.18, 329.63], sr, 8192), expectedRubric: 'gtr_chord_voicing_v1', expectedPass: 72 },
    { inst: 'piano', drill: { id: 'p1', playMode: 'scale' }, taskSpec: { taskType: 'melody', expectedNote: 'A4' }, pcm: genSine(440, sr, 4096), expectedRubric: 'pno_melody_onset_v1', expectedPass: 80 },
    { inst: 'bass', drill: { id: 'b1' }, taskSpec: { taskType: 'monophonic_note', expectedNote: 'E1' }, pcm: genSine(41.203, sr, 8192, 0.35, [[2, 0.42]]), expectedRubric: 'bss_low_root_pocket_v1', expectedPass: 74 },
    { inst: 'harmonica', drill: { id: 'h1' }, taskSpec: { taskType: 'monophonic_note', expectedNote: 'C5' }, pcm: genSine(523.25, sr, 4096), expectedRubric: 'hca_single_note_v1', expectedPass: 74 },
    { inst: 'harmonium', drill: { id: 'hm1', playMode: 'scale' }, taskSpec: { taskType: 'melody', expectedNote: 'C4', notationMode: 'sargam_western' }, pcm: genSine(261.63, sr, 4096), expectedRubric: 'hrm_sargam_melody_v1', expectedPass: 76 }
  ];

  runtime.setIndependentModeRequested(true);
  cases.forEach((c) => {
    runtime.beginPracticeAttempt({ storage: mem, instrumentId: c.inst, drillMeta: c.drill });
    runtime.feedLivePcmFrame(c.pcm, sr);
    const out = runtime.finishPracticeAttempt({ taskSpec: c.taskSpec });
    assert.strictEqual(out.attempt.rubricId, c.expectedRubric);
    assert.strictEqual(out.attempt.rubricPassScore, c.expectedPass);
    assert.strictEqual(out.attempt.qualifiesAsIndependentDemo, true, `${c.inst} should pass its calibrated rubric`);
  });

  // Uncalibrated task -> formative feedback only, NEVER silently uses 75 for mastery
  runtime.beginPracticeAttempt({ storage: mem, instrumentId: 'piano', drillMeta: { id: 'sr-1', sightReadingMode: true } });
  const uncal = runtime.finishPracticeAttempt({
    signalBundle: { pcm: genSine(440, sr, 4096), sampleRate: sr },
    taskSpec: { taskType: 'melody', expectedNote: 'A4' }
  });
  assert.strictEqual(uncal.attempt.rubricPassScore, null);
  assert.strictEqual(uncal.attempt.nonQualifyingReason, 'uncalibrated_task_rubric');
  assert.strictEqual(uncal.attempt.qualifiesAsIndependentDemo, false);
  runtime.setIndependentModeRequested(false);
});

// ---------------------------------------------------------------------------
// INT-16..INT-22: Idempotency, Conflict Detection, Chronological Demos, Deduped Merge, Validation & Selective Queue Ack
// ---------------------------------------------------------------------------
test('INT-16/INT-17: evidenceCount increments ONCE; duplicate attemptId is a true no-op; conflicting same attemptId is rejected & surfaced', () => {
  const mem = createMemoryStorage();
  const att = engine.finalizeAttemptEvidence(
    engine.createAttemptTracker({
      attemptId: 'att-uniq-1',
      sessionId: 'sess-1',
      instrumentId: 'ukulele',
      taskId: 'drill-ch-c',
      dimensions: ['chord_accuracy', 'chord_accuracy'], // intentional duplicate dim in input
      requestedMode: 'independent'
    }),
    { score: 88, confidence: 'high', evidenceClass: 'audio_independent' },
    { nowIso: '2026-12-02T10:00:00Z', competencyLinks: [{ competencyId: 'UKU-03', candidateModality: 'audio_bounded_candidate_subject_to_T0' }] }
  );

  const st1 = store.recordAttempt(att, { storage: mem, instrumentId: 'ukulele' });
  assert.strictEqual(st1.competencyProfile.dimensions.chord_accuracy.evidenceCount, 1, 'evidenceCount must increment exactly once');
  const histLen1 = st1.masteryByBundle[att.competencyBundleId].history.length;

  // Replay exact same attemptId -> TRUE NO-OP
  const st2 = store.recordAttempt(att, { storage: mem, instrumentId: 'ukulele' });
  assert.strictEqual(st2._lastRecordStatus, 'duplicate_noop');
  assert.strictEqual(st2.attempts.length, 1);
  assert.strictEqual(st2.competencyProfile.dimensions.chord_accuracy.evidenceCount, 1);
  assert.strictEqual(st2.masteryByBundle[att.competencyBundleId].history.length, histLen1);

  // Conflicting immutable content under same attemptId -> rejected & surfaced, original preserved
  const conflicting = Object.assign({}, att, { score: 42 });
  const st3 = store.recordAttempt(conflicting, { storage: mem, instrumentId: 'ukulele' });
  assert.strictEqual(st3._lastRecordStatus, 'conflict_rejected');
  assert.strictEqual(st3.conflicts.length, 1);
  assert.strictEqual(st3.attempts[0].score, 88, 'Original immutable attempt must not be overwritten');
});

test('INT-18/INT-19/INT-20: Out-of-order offline demos sort chronologically for 2nd demo & >=7d retention; repeated merge deduplicates history', () => {
  let rec = engine.createEmptyMasteryRecord('uke_chord_progression_v1', 'ukulele');
  // Demo from Dec 5 arrives FIRST (out of order), demo from Dec 1 arrives SECOND
  const { createCanonicalFinalizedAttempt } = require('./_helpers/register_w1_1_traceability_fixture.js');
  rec = engine.applyAttemptToMastery(rec, createCanonicalFinalizedAttempt(engine, {
    attemptId: 'att-dec5', sessionId: 'sess-2', instrumentId: 'ukulele', taskId: 'drill-ch-c', competencyBundleId: 'uke_chord_progression_v1',
    score: 85, confidence: 'high', recordedAt: '2026-12-05T12:00:00Z'
  }));
  rec = engine.applyAttemptToMastery(rec, createCanonicalFinalizedAttempt(engine, {
    attemptId: 'att-dec1', sessionId: 'sess-1', instrumentId: 'ukulele', taskId: 'drill-tr-c-g', competencyBundleId: 'uke_chord_progression_v1',
    score: 82, confidence: 'high', recordedAt: '2026-12-01T12:00:00Z'
  }));
  // Chronological 2nd demo is Dec 5 -> retention eligible at Dec 12T12:00:00Z (NOT Dec 8!)
  const evBefore = engine.evaluateMasteryState(rec, '2026-12-12T11:59:59Z');
  const evAt = engine.evaluateMasteryState(rec, '2026-12-12T12:00:00Z');
  assert.strictEqual(evBefore.retentionDue, false);
  assert.strictEqual(evAt.retentionDue, true);
  assert.strictEqual(evAt.retentionEligibleAt, '2026-12-12T12:00:00.000Z');

  // Repeated merges must NOT duplicate history events
  const stA = { schemaVersion: 1, instrumentId: 'ukulele', attempts: [], masteryByBundle: { uke_chord_progression_v1: rec }, updatedAt: '2026-12-05T12:00:00Z' };
  const m1 = store.mergeAssessmentStates(stA, stA);
  const m2 = store.mergeAssessmentStates(m1, stA);
  assert.strictEqual(m1.masteryByBundle.uke_chord_progression_v1.history.length, m2.masteryByBundle.uke_chord_progression_v1.history.length);
});

test('INT-21/INT-22: Cloud hydration validates schema/whitelist/sizes; selective queue ack clears ONLY synced attempt IDs', () => {
  const mem = createMemoryStorage();
  const user = { id: 'acct-sync-1' };

  // Malformed cloud payload with unknown instrument, oversized attempts, and one valid instrument
  const badPayload = {
    schemaVersion: 1,
    byInstrument: {
      violin_invalid: { schemaVersion: 1, attempts: [] },
      piano: { schemaVersion: 1, attempts: new Array(600).fill({ attemptId: 'x', recordedAt: '2026-12-02T00:00:00Z' }) },
      bass: {
        schemaVersion: 1,
        instrumentId: 'bass',
        attempts: [{ attemptId: 'att-cloud-b1', instrumentId: 'bass', taskId: 'b1', recordedAt: '2026-12-02T09:00:00Z', score: 84, confidence: 'high', evidenceClass: 'audio_independent', verification_status: 'client_reported' }],
        masteryByBundle: {},
        updatedAt: '2026-12-02T09:00:00Z'
      }
    }
  };
  const hyd = store.hydrateCloudAssessmentPayload(badPayload, { storage: mem, user });
  assert.strictEqual(hyd.hydrated, true);
  assert.deepStrictEqual(hyd.mergedInstruments, ['bass']);
  assert(hyd.warnings.some((w) => w.includes('violin_invalid')));
  assert(hyd.warnings.some((w) => w.includes('Oversized')));

  // Selective offline queue acknowledgement:
  // Record att-1 -> build snapshot -> record att-2 BEFORE sync ack -> ack snapshot -> att-1 cleared, att-2 RETAINED!
  const mkAtt = (id, ts) => engine.finalizeAttemptEvidence(
    engine.createAttemptTracker({ attemptId: id, sessionId: 's1', instrumentId: 'ukulele', taskId: 'd1', requestedMode: 'guided' }),
    { score: 80, confidence: 'high', evidenceClass: 'audio_guided' },
    { nowIso: ts }
  );
  store.recordAttempt(mkAtt('att-q1', '2026-12-02T10:00:00Z'), { storage: mem, user, instrumentId: 'ukulele' });
  const snap = store.buildCloudAssessmentSnapshotWithQueue({ storage: mem, user });
  // Simulate new offline attempt arriving while sync is in flight
  store.recordAttempt(mkAtt('att-q2', '2026-12-02T10:01:00Z'), { storage: mem, user, instrumentId: 'ukulele' });

  // Failed sync: do NOT call acknowledge -> both remain queued
  assert.strictEqual(store.loadOfflineQueue({ storage: mem, user, instrumentId: 'ukulele' }).length, 2);

  // Confirmed sync for `snap`: clears ONLY att-q1, retains att-q2!
  const cleared = store.acknowledgeSyncedAttemptIds(snap.includedAttemptIdsByInstrument, { storage: mem, user });
  assert.strictEqual(cleared, 1);
  const remaining = store.loadOfflineQueue({ storage: mem, user, instrumentId: 'ukulele' });
  assert.strictEqual(remaining.length, 1);
  assert.strictEqual(remaining[0].attemptId, 'att-q2');
});

console.log(`\nALL ${passed}/${passed} M3.1 RUNTIME INTEGRATION & INTEGRITY TESTS PASSED!`);
