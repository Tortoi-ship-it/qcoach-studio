/**
 * QCoach Studio — M3.3 Consolidated Closure Test Suite (C-01..C-16)
 * Covers:
 * - Authoritative canonical taxonomy exact-set verification reading QCOACH_LEVELS / QCOACH_LEVEL_LABELS directly
 * - All 10 required DEC-M3-01 adaptive pool policy tests across (taskType, instrumentId, difficultyBand)
 * - Cumulative M3.3A + M3.3B coexistence integration verification
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const contracts = require('../src/core/assessment-contracts.js');
const engine = require('../src/core/assessment-engine.js');
const store = require('../src/core/assessment-store.js');

const ROOT = path.join(__dirname, '..');

// C-01: Canonical taxonomy exact-set test reading actual exported source definition
test('C-01: Canonical level taxonomy matches QCOACH_LEVELS / QCOACH_LEVEL_LABELS exactly and excludes legacy Beginner/Strummer', () => {
  const expected = [
    'Novice',
    'Apprentice',
    'Rhythm Player',
    'Groove Specialist',
    'Band Player',
    'Worship Leader',
    'Worship Arranger',
    'Maestro'
  ];
  assert.deepStrictEqual(contracts.QCOACH_LEVEL_LABELS, expected);
  assert.deepStrictEqual(contracts.QCOACH_LEVELS.map((l) => l.label), expected);
  assert.strictEqual(contracts.QCOACH_LEVEL_LABELS.includes('Beginner'), false);
  assert.strictEqual(contracts.QCOACH_LEVEL_LABELS.includes('Strummer'), false);

  // Verify every pack song's musicalLevel belongs to contracts.QCOACH_LEVEL_LABELS
  const canonicalSet = new Set(contracts.QCOACH_LEVEL_LABELS);
  const packFiles = fs.readdirSync(path.join(ROOT, 'packs'))
    .filter((f) => f.endsWith('.json') && !f.startsWith('syllabus') && f !== 'manifest.json');
  let count = 0;
  for (const pf of packFiles) {
    const pack = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs', pf), 'utf8'));
    for (const s of pack.songs) {
      count++;
      assert.ok(canonicalSet.has(s.musicalLevel), `${pf}/${s.id} has non-canonical level ${s.musicalLevel}`);
    }
  }
  assert.strictEqual(count, 216);
});

// DEC-M3-01 Required Tests 1–10 (C-04..C-08)
test('C-04/C-05/C-06/C-07/C-08: DEC-M3-01 adaptive pool policy across (taskType, instrumentId, difficultyBand)', () => {
  const ukeSyl = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus.json'), 'utf8'));
  const ukeDrills = Object.fromEntries(Object.values(ukeSyl.drillLibrary).flat().map((d) => [d.id, d]));
  const hcaSyl = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_harmonica.json'), 'utf8'));
  const hcaDrills = Object.fromEntries(Object.values(hcaSyl.drillLibrary).flat().map((d) => [d.id, d]));

  const ukeFoundationChords = [
    Object.assign({}, ukeDrills['drill-ch-c'], { unit: 1 }),
    Object.assign({}, ukeDrills['drill-ch-am'], { unit: 1 })
  ];

  // 1. Same (taskType, instrumentId, difficultyBand) returns stable deterministic policy
  const r1 = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_and_rhythm', instrumentId: 'ukulele', difficultyBand: 'foundation', eligibleItems: ukeFoundationChords
  });
  const r2 = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_and_rhythm', instrumentId: 'ukulele', difficultyBand: 'foundation', eligibleItems: ukeFoundationChords
  });
  assert.deepStrictEqual(r1, r2);
  assert.strictEqual(r1.poolStatus, 'sufficient');
  assert.strictEqual(r1.eligibleItemCount, 2);

  // 2. Same taskType across two instruments produces different eligibility/poolStatus (ukulele vs bass)
  const bassChordRes = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'bass', difficultyBand: 'foundation', eligibleItems: ukeFoundationChords
  });
  assert.strictEqual(bassChordRes.poolStatus, 'insufficient');
  assert.strictEqual(bassChordRes.eligibleItemCount, 0);
  assert.ok(bassChordRes.reasonCodes.includes('bass_monophonic_only_no_polyphonic_chords'));

  // 3. Same taskType + instrument across difficulty bands uses documented difficulty semantics
  assert.strictEqual(contracts.normalizeDifficultyBand('Novice'), 'foundation');
  assert.strictEqual(contracts.normalizeDifficultyBand('Groove Specialist'), 'developing');
  assert.strictEqual(contracts.normalizeDifficultyBand('Band Player'), 'proficient');
  assert.strictEqual(contracts.normalizeDifficultyBand('Maestro'), 'advanced');
  const devBandWithFoundationItems = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'developing', eligibleItems: ukeFoundationChords
  });
  assert.strictEqual(devBandWithFoundationItems.poolStatus, 'insufficient');
  assert.strictEqual(devBandWithFoundationItems.rejectedItems.length, 2);
  assert.strictEqual(devBandWithFoundationItems.rejectedItems[0].reason, 'difficulty_band_mismatch');

  // 4. Pool below guidance range is NOT padded with irrelevant items (returns limited_but_valid)
  const limitedPool = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'developing',
    eligibleItems: [
      Object.assign({}, ukeDrills['drill-ch-dm'], { unit: 3 }),
      Object.assign({}, ukeDrills['drill-ch-c'], { unit: 1 }) // wrong band -> must be rejected, not padded!
    ]
  });
  assert.strictEqual(limitedPool.eligibleItemCount, 1);
  assert.strictEqual(limitedPool.poolStatus, 'limited_but_valid');
  assert.ok(limitedPool.reasonCodes.includes('below_guidance_range_not_padded'));

  // 5. Empty valid pool returns explicit insufficient result, not false pass
  const emptyRes = contracts.resolveAdaptivePoolPolicy({
    taskType: 'canonical_scale_or_technical', instrumentId: 'guitar', difficultyBand: 'advanced', eligibleItems: []
  });
  assert.strictEqual(emptyRes.poolStatus, 'insufficient');
  assert.strictEqual(emptyRes.eligibleItemCount, 0);
  assert.ok(emptyRes.reasonCodes.includes('no_valid_eligible_items'));

  // 6. No universal fixed minimum is introduced
  assert.strictEqual(r1.universalFixedMinimum, false);
  assert.strictEqual(contracts.ADAPTIVE_POOL_SIZING_POLICY.universalFixedMinimum, false);
  assert.strictEqual(r1.guidanceRange.isGuidanceOnly, true);

  // 7. Rights-dependent song capstones remain unavailable before M6.8/M6.9 clearance
  const songCapstoneRes = contracts.resolveAdaptivePoolPolicy({
    taskType: 'milestone_capstone', instrumentId: 'ukulele', difficultyBand: 'foundation',
    eligibleItems: [{ id: 'mile-1', songKey: 'this little light of mine', unit: 1, chords: ['C', 'F', 'G'], meter: '4/4', bpm: 76 }]
  });
  assert.strictEqual(songCapstoneRes.poolStatus, 'insufficient');
  assert.strictEqual(songCapstoneRes.eligibleItemCount, 0);
  assert.ok(songCapstoneRes.reasonCodes.includes('rights_cleared_song_capstones_inactive'));

  // Original QCoach etude milestone IS eligible
  const origEtudeRes = contracts.resolveAdaptivePoolPolicy({
    taskType: 'milestone_capstone', instrumentId: 'ukulele', difficultyBand: 'foundation',
    eligibleItems: [contracts.getOriginalMilestoneTask('ukulele', 'mile-1')]
  });
  assert.strictEqual(origEtudeRes.eligibleItemCount, 1);
  assert.strictEqual(origEtudeRes.poolStatus, 'limited_but_valid');

  // 8. Bass never resolves polyphonic chord tasks (already verified above) & accepts monophonic sequences
  const bassMonoRes = contracts.resolveAdaptivePoolPolicy({
    taskType: 'melody_sequence', instrumentId: 'bass', difficultyBand: 'foundation',
    eligibleItems: [contracts.getOriginalMilestoneTask('bass', 'mile-1')]
  });
  assert.strictEqual(bassMonoRes.poolStatus, 'sufficient');
  assert.strictEqual(bassMonoRes.eligibleItemCount, 1);

  // 9. Harmonica non-diatonic tasks remain non-qualifying
  const hcaNonDiatonic = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'harmonica', difficultyBand: 'developing',
    eligibleItems: [Object.assign({}, hcaDrills['drill-ch-g7'], { unit: 3 })]
  });
  assert.strictEqual(hcaNonDiatonic.poolStatus, 'insufficient');
  assert.strictEqual(hcaNonDiatonic.eligibleItemCount, 0);

  // 10. Anti-repetition scope remains formal assessment & M3 mastery only (free practice unrestricted)
  assert.strictEqual(r1.antiRepetitionScope, 'formal_assessment_and_m3_mastery_only');
  assert.strictEqual(r1.freePracticeUnrestricted, true);
  assert.strictEqual(engine.isGuidedPathBlockedByMastery(), false);
});

// C-10 & C-11: Cumulative M3.3A + M3.3B coexistence integration test
test('C-10/C-11: M3.3A core integrity contracts and M3.3B six-instrument parity/taxonomy coexist in one cumulative tree', () => {
  // Verify M3.3A symbols present alongside M3.3B and M3.3C symbols on assessment-contracts.js
  const requiredSymbols = [
    // M3.3A
    'SUPPORTED_SIGHT_READING_MODES', 'classifySightReadingMode', 'NON_AUDIO_TASK_ALLOWLIST',
    'resolveNonAudioTaskRubric', 'ORIGINAL_MILESTONE_ASSESSMENT_TASKS', 'getOriginalMilestoneTask',
    'FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT', 'getCompetencyDiversityPolicy',
    'isTaskRelevantToCompetencyBundle', 'resolveDimensionReportingThresholds',
    // M3.3B
    'VERIFIED_SEQUENCE_TARGETS', 'ADAPTIVE_POOL_SIZING_POLICY', 'INSTRUMENT_APPLICABILITY_STATUSES',
    // M3.3C
    'ADAPTIVE_DIFFICULTY_BANDS', 'normalizeDifficultyBand', 'mapTaskTypeToPolicyClass', 'resolveAdaptivePoolPolicy'
  ];
  for (const sym of requiredSymbols) {
    assert.ok(contracts[sym] !== undefined, `Missing cumulative symbol on assessmentContracts: ${sym}`);
  }

  // End-to-end coexistence: Bass M3.3B sequence drills flow through M3.3A task-diversity mastery engine
  const bassSyl = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_bass.json'), 'utf8'));
  const bassById = Object.fromEntries(Object.values(bassSyl.drillLibrary).flat().map((d) => [d.id, d]));
  const specDm = contracts.normalizeDrillToTaskSpec('bass', bassById['drill-ch-dm']);
  const specKeyG = contracts.normalizeDrillToTaskSpec('bass', bassById['drill-tr-key-g']);
  assert.strictEqual(specDm.qualifiesForMastery, true);
  assert.strictEqual(specKeyG.qualifiesForMastery, true);

  let rec = engine.createEmptyMasteryRecord('bss_root_fifth_octave_v1', 'bass');
  rec = engine.applyAttemptToMastery(rec, {
    attemptId: 'b1', sessionId: 's1', instrumentId: 'bass', taskId: specDm.taskId,
    rubricId: 'bss_root_fifth_octave_v1', competencyBundleId: 'bss_root_fifth_octave_v1',
    dimensions: ['root_fifth_octave_pattern', 'pluck_onset_timing'],
    evidenceClass: 'audio_independent', confidence: 'high', score: 84, qualifiesAsIndependentDemo: true, recordedAt: '2026-12-01T10:00:00Z'
  });
  // Repeating same Bass drill in s2 blocked by M3.3A diversity
  rec = engine.applyAttemptToMastery(rec, {
    attemptId: 'b2-rep', sessionId: 's2', instrumentId: 'bass', taskId: specDm.taskId,
    rubricId: 'bss_root_fifth_octave_v1', competencyBundleId: 'bss_root_fifth_octave_v1',
    dimensions: ['root_fifth_octave_pattern', 'pluck_onset_timing'],
    evidenceClass: 'audio_independent', confidence: 'high', score: 86, qualifiesAsIndependentDemo: true, recordedAt: '2026-12-02T10:00:00Z'
  });
  assert.strictEqual(rec.state, 'independently_demonstrated');

  // Second distinct M3.3B Bass drill in s3 confirms mastery
  rec = engine.applyAttemptToMastery(rec, {
    attemptId: 'b3-dist', sessionId: 's3', instrumentId: 'bass', taskId: specKeyG.taskId,
    rubricId: 'bss_root_fifth_octave_v1', competencyBundleId: 'bss_root_fifth_octave_v1',
    dimensions: ['root_fifth_octave_pattern', 'pluck_onset_timing'],
    evidenceClass: 'audio_independent', confidence: 'high', score: 85, qualifiesAsIndependentDemo: true, recordedAt: '2026-12-03T10:00:00Z'
  });
  assert.strictEqual(rec.state, 'mastery_confirmed');
  assert.deepStrictEqual(rec.qualifyingIndependentDemos.map((d) => d.taskId), ['drill-ch-dm', 'drill-tr-key-g']);

  // Verify M3.3A formal exam draw persistence still present on store
  assert.strictEqual(typeof store.selectFormalAssessmentDraw, 'function');
});
