/**
 * QCoach Studio — M3.3C.1 Adaptive Pool Competency-Equivalence Test Suite (C31-01..C31-14)
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const contracts = require('../src/core/assessment-contracts.js');
const engine = require('../src/core/assessment-engine.js');

const ROOT = path.join(__dirname, '..');
const ukeSyl = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus.json'), 'utf8'));
const ukeDrills = Object.fromEntries(Object.values(ukeSyl.drillLibrary).flat().map((d) => [d.id, d]));
const bassSyl = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_bass.json'), 'utf8'));
const bassDrills = Object.fromEntries(Object.values(bassSyl.drillLibrary).flat().map((d) => [d.id, d]));
const hcaSyl = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_harmonica.json'), 'utf8'));
const hcaDrills = Object.fromEntries(Object.values(hcaSyl.drillLibrary).flat().map((d) => [d.id, d]));

// C31-01: Two eligible tasks sharing competency intent, difficulty, modality, and rubric/target are admitted
test('C31-01: Equivalent eligible tasks sharing competency intent, difficulty, modality and rubric/target are both admitted', () => {
  const items = [
    Object.assign({}, ukeDrills['drill-ch-dm'], { unit: 3 }),
    Object.assign({}, ukeDrills['drill-ch-d-a'], { unit: 3 })
  ];
  const res = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'developing', eligibleItems: items
  });
  assert.strictEqual(res.poolStatus, 'sufficient');
  assert.deepStrictEqual(res.acceptedItemIds, ['drill-ch-dm', 'drill-ch-d-a']);
  assert.strictEqual(res.rejectedItems.length, 0);
  assert.ok(res.equivalenceAnchor && res.equivalenceAnchor.equivalenceKey.includes('uke_chord_progression_v1'));
});

// C31-02: Two individually eligible tasks with different competency intent cannot inflate same pool
test('C31-02: Individually eligible tasks with different competency intent are rejected with competency_intent_mismatch', () => {
  const items = [
    Object.assign({}, ukeDrills['drill-ch-dm'], { unit: 3 }), // chord_accuracy+strum_rhythm
    Object.assign({}, ukeDrills['drill-ch-d-a'], { unit: 3, competencyIntent: 'dynamic_accompaniment_arrangement' })
  ];
  assert.strictEqual(contracts.normalizeDrillToTaskSpec('ukulele', items[0]).qualifiesForMastery, true);
  assert.strictEqual(contracts.normalizeDrillToTaskSpec('ukulele', items[1]).qualifiesForMastery, true);

  const res = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'developing', eligibleItems: items
  });
  assert.deepStrictEqual(res.acceptedItemIds, ['drill-ch-dm']);
  assert.strictEqual(res.eligibleItemCount, 1);
  assert.strictEqual(res.poolStatus, 'limited_but_valid');
  assert.deepStrictEqual(res.rejectedItems, [{ id: 'drill-ch-d-a', reason: 'competency_intent_mismatch' }]);
});

// C31-03: Same competency intent but incompatible rubric -> rejected with rubric_incompatible
test('C31-03: Same competency intent with incompatible rubric is rejected with rubric_incompatible', () => {
  const itemA = Object.assign({}, ukeDrills['drill-ch-dm'], { unit: 3, competencyIntent: 'worship_harmony' });
  const itemB = Object.assign({}, ukeDrills['drill-ch-d-a'], { unit: 3, competencyIntent: 'worship_harmony', rubricId: 'uke_single_note_v1' });

  const res = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'developing', eligibleItems: [itemA, itemB]
  });
  assert.deepStrictEqual(res.acceptedItemIds, ['drill-ch-dm']);
  assert.deepStrictEqual(res.rejectedItems, [{ id: 'drill-ch-d-a', reason: 'rubric_incompatible' }]);
});

// C31-04: Same competency & rubric but incompatible target type or response type -> rejected
test('C31-04: Same competency/rubric with incompatible targetType (1-chord vs multi-chord) or responseType is rejected', () => {
  // drill-ch-c (1-chord -> chord_and_rhythm) vs drill-tr-c-g (multi-chord -> chord_progression), both uke_chord_progression_v1
  const oneChord = Object.assign({}, ukeDrills['drill-ch-c'], { unit: 1 });
  const multiChord = Object.assign({}, ukeDrills['drill-tr-c-g'], { unit: 1 });
  const resTarget = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_or_rhythm_competency', instrumentId: 'ukulele', difficultyBand: 'foundation', eligibleItems: [multiChord, oneChord]
  });
  assert.deepStrictEqual(resTarget.acceptedItemIds, ['drill-tr-c-g']);
  assert.deepStrictEqual(resTarget.rejectedItems, [{ id: 'drill-ch-c', reason: 'target_type_mismatch' }]);

  // Incompatible responseType
  const midiResp = Object.assign({}, ukeDrills['drill-tr-c-f'], { unit: 1, responseType: 'web_midi_event' });
  const resResp = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'foundation', eligibleItems: [multiChord, midiResp]
  });
  assert.deepStrictEqual(resResp.acceptedItemIds, ['drill-tr-c-g']);
  assert.deepStrictEqual(resResp.rejectedItems, [{ id: 'drill-tr-c-f', reason: 'response_type_mismatch' }]);
});

// C31-05: Incomparable difficulty bands rejected
test('C31-05: Difficulty bands that are not comparable under documented mapping are rejected', () => {
  const res = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'developing',
    eligibleItems: [
      Object.assign({}, ukeDrills['drill-ch-dm'], { unit: 3 }),
      Object.assign({}, ukeDrills['drill-tr-key-d'], { unit: 5 }) // proficient != developing
    ]
  });
  assert.deepStrictEqual(res.acceptedItemIds, ['drill-ch-dm']);
  assert.deepStrictEqual(res.rejectedItems, [{ id: 'drill-tr-key-d', reason: 'difficulty_band_mismatch' }]);
});

// C31-06, C31-07, C31-08: Unsupported instrument modality, Bass polyphonic rejection, Harmonica non-diatonic rejection
test('C31-06/C31-07/C31-08: Unsupported instrument modality, Bass polyphonic chord, and Harmonica non-diatonic fail closed', () => {
  // Bass polyphonic chord request
  const bassPoly = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'bass', difficultyBand: 'developing',
    eligibleItems: [Object.assign({}, ukeDrills['drill-ch-dm'], { unit: 3 })]
  });
  assert.strictEqual(bassPoly.poolStatus, 'insufficient');
  assert.strictEqual(bassPoly.eligibleItemCount, 0);

  // Bass monophonic sequence pool rejects forced polyphonic candidate
  const bassMix = contracts.resolveAdaptivePoolPolicy({
    taskType: 'melody_sequence', instrumentId: 'bass', difficultyBand: 'developing',
    eligibleItems: [
      Object.assign({}, bassDrills['drill-ch-dm'], { unit: 3 }),
      Object.assign({}, bassDrills['drill-ch-d-a'], { unit: 3, forcePolyphonicChord: true })
    ]
  });
  assert.deepStrictEqual(bassMix.acceptedItemIds, ['drill-ch-dm']);
  assert.deepStrictEqual(bassMix.rejectedItems, [{ id: 'drill-ch-d-a', reason: 'instrument_modality_unsupported' }]);

  // Harmonica non-diatonic drill-ch-g7 (contains E7)
  const hcaBad = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'harmonica', difficultyBand: 'developing',
    eligibleItems: [Object.assign({}, hcaDrills['drill-ch-g7'], { unit: 3 })]
  });
  assert.strictEqual(hcaBad.poolStatus, 'insufficient');
  assert.strictEqual(hcaBad.eligibleItemCount, 0);
  assert.deepStrictEqual(hcaBad.rejectedItems, [{ id: 'drill-ch-g7', reason: 'instrument_modality_unsupported' }]);
});

// C31-09 & C31-10: Empty valid equivalence group returns insufficient; 1 valid + several incompatible counts only 1
test('C31-09/C31-10: Empty equivalence group returns insufficient; 1 valid + incompatible items never inflates pool count', () => {
  const emptyGrp = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'developing',
    competencyIntent: 'nonexistent_competency',
    eligibleItems: [Object.assign({}, ukeDrills['drill-ch-dm'], { unit: 3 })]
  });
  assert.strictEqual(emptyGrp.poolStatus, 'insufficient');
  assert.strictEqual(emptyGrp.eligibleItemCount, 0);
  assert.ok(emptyGrp.reasonCodes.includes('competency_intent_mismatch'));

  const mixed = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'developing',
    eligibleItems: [
      Object.assign({}, ukeDrills['drill-ch-dm'], { unit: 3 }), // valid anchor
      Object.assign({}, ukeDrills['drill-sc-pent'], { unit: 3 }), // competency mismatch
      Object.assign({}, ukeDrills['drill-ch-c'], { unit: 3 }), // targetType mismatch (1-chord vs progression)
      Object.assign({}, ukeDrills['drill-tr-key-d'], { unit: 5 }), // difficulty mismatch
      { id: 'mile-3', songKey: 'here i am lord', unit: 3 } // uncleared song capstone
    ]
  });
  assert.strictEqual(mixed.eligibleItemCount, 1);
  assert.deepStrictEqual(mixed.acceptedItemIds, ['drill-ch-dm']);
  assert.strictEqual(mixed.poolStatus, 'limited_but_valid');
  assert.strictEqual(mixed.rejectedItems.length, 4);
});

// C31-11, C31-12, C31-13: Determinism, rights-dependent capstone inactive, free practice unrestricted
test('C31-11/C31-12/C31-13: Identical inputs return deterministic results/reasons; song capstones inactive; free practice unrestricted', () => {
  const params = {
    taskType: 'milestone_capstone', instrumentId: 'ukulele', difficultyBand: 'foundation',
    eligibleItems: [
      { id: 'mile-1', songKey: 'this little light of mine', unit: 1 },
      contracts.getOriginalMilestoneTask('ukulele', 'mile-1')
    ]
  };
  const a = contracts.resolveAdaptivePoolPolicy(params);
  const b = contracts.resolveAdaptivePoolPolicy(params);
  assert.deepStrictEqual(a, b);
  assert.deepStrictEqual(a.acceptedItemIds, ['orig-uke-mile-1']);
  assert.deepStrictEqual(a.rejectedItems, [{ id: 'mile-1', reason: 'song_capstone_adapter_inactive_pending_m6_8_m6_9' }]);
  assert.strictEqual(a.freePracticeUnrestricted, true);
  assert.strictEqual(a.antiRepetitionScope, 'formal_assessment_and_m3_mastery_only');
  assert.strictEqual(engine.isGuidedPathBlockedByMastery(), false);
});

// =========================================================================
// M3.3C.1-R1: Requested Task-Type Enforcement & Fail-Closed Difficulty (R1-01..R1-14)
// =========================================================================

test('R1-01/R1-02/R1-03: Requested taskType compatibility enforced per candidate before anchor selection', () => {
  // R1-01: Request chord_progression, provide mastery-eligible melody_sequence -> requested_task_type_mismatch
  const r101 = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'developing',
    eligibleItems: [Object.assign({}, ukeDrills['drill-sc-pent'], { unit: 3 })]
  });
  assert.strictEqual(r101.poolStatus, 'insufficient');
  assert.strictEqual(r101.eligibleItemCount, 0);
  assert.strictEqual(r101.equivalenceAnchor, null);
  assert.deepStrictEqual(r101.rejectedItems, [{ id: 'drill-sc-pent', reason: 'requested_task_type_mismatch' }]);
  assert.ok(r101.reasonCodes.includes('requested_task_type_mismatch'));

  // R1-02: Request chord_progression, provide eligible chord_and_rhythm (1-chord) -> requested_task_type_mismatch
  const r102 = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'foundation',
    eligibleItems: [Object.assign({}, ukeDrills['drill-ch-c'], { unit: 1 })]
  });
  assert.strictEqual(r102.poolStatus, 'insufficient');
  assert.strictEqual(r102.eligibleItemCount, 0);
  assert.deepStrictEqual(r102.rejectedItems, [{ id: 'drill-ch-c', reason: 'requested_task_type_mismatch' }]);

  // R1-03: Request melody_sequence, provide chord candidate -> requested_task_type_mismatch
  const r103 = contracts.resolveAdaptivePoolPolicy({
    taskType: 'melody_sequence', instrumentId: 'ukulele', difficultyBand: 'developing',
    eligibleItems: [Object.assign({}, ukeDrills['drill-ch-dm'], { unit: 3 })]
  });
  assert.strictEqual(r103.poolStatus, 'insufficient');
  assert.strictEqual(r103.eligibleItemCount, 0);
  assert.deepStrictEqual(r103.rejectedItems, [{ id: 'drill-ch-dm', reason: 'requested_task_type_mismatch' }]);
});

test('R1-04/R1-05/R1-06: Mixed candidate order invariance (no first-item hijack) and explicit anchor cannot bypass requested taskType', () => {
  const compatible1 = Object.assign({}, ukeDrills['drill-ch-dm'], { unit: 3 });
  const compatible2 = Object.assign({}, ukeDrills['drill-ch-d-a'], { unit: 3 });
  const incompatibleMelody = Object.assign({}, ukeDrills['drill-sc-pent'], { unit: 3 });
  const incompatibleOneChord = Object.assign({}, ukeDrills['drill-ch-c'], { unit: 3 });

  const forward = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'developing',
    eligibleItems: [compatible1, incompatibleMelody, compatible2, incompatibleOneChord]
  });
  const reversed = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'developing',
    eligibleItems: [incompatibleOneChord, compatible2, incompatibleMelody, compatible1]
  });

  assert.deepStrictEqual(forward.acceptedItemIds.slice().sort(), ['drill-ch-d-a', 'drill-ch-dm']);
  assert.deepStrictEqual(reversed.acceptedItemIds.slice().sort(), ['drill-ch-d-a', 'drill-ch-dm']);
  assert.deepStrictEqual(forward.equivalenceAnchor, reversed.equivalenceAnchor);
  assert.strictEqual(forward.poolStatus, 'sufficient');
  assert.strictEqual(reversed.poolStatus, 'sufficient');

  // R1-06: Explicit caller anchor pointing at melody rubric still cannot bypass requested chord_progression
  const bypassAttempt = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'developing',
    competencyIntent: 'fluency+single_note_pitch', rubricId: 'uke_single_note_v1', targetType: 'melody_sequence',
    eligibleItems: [incompatibleMelody]
  });
  assert.strictEqual(bypassAttempt.poolStatus, 'insufficient');
  assert.strictEqual(bypassAttempt.eligibleItemCount, 0);
  assert.deepStrictEqual(bypassAttempt.rejectedItems, [{ id: 'drill-sc-pent', reason: 'requested_task_type_mismatch' }]);
});

test('R1-07/R1-08/R1-09/R1-10: Missing candidate difficulty fails closed as difficulty_metadata_missing; invalid fails as difficulty_metadata_invalid', () => {
  // R1-07: Candidate with NO difficultyBand, unit, or level -> difficulty_metadata_missing (never borrows requested diffBand!)
  const noDiff = Object.assign({}, ukeDrills['drill-ch-dm']);
  delete noDiff.difficultyBand;
  delete noDiff.unit;
  delete noDiff.level;
  const r107 = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'developing',
    eligibleItems: [noDiff]
  });
  assert.strictEqual(r107.poolStatus, 'insufficient');
  assert.strictEqual(r107.eligibleItemCount, 0);
  assert.deepStrictEqual(r107.rejectedItems, [{ id: 'drill-ch-dm', reason: 'difficulty_metadata_missing' }]);
  assert.ok(r107.reasonCodes.includes('difficulty_metadata_missing'));

  // R1-08: Candidate with invalid/unmappable difficulty -> difficulty_metadata_invalid
  const badDiff = Object.assign({}, ukeDrills['drill-ch-dm'], { difficultyBand: 'super_expert_99' });
  const r108 = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'developing',
    eligibleItems: [badDiff]
  });
  assert.strictEqual(r108.poolStatus, 'insufficient');
  assert.strictEqual(r108.eligibleItemCount, 0);
  assert.deepStrictEqual(r108.rejectedItems, [{ id: 'drill-ch-dm', reason: 'difficulty_metadata_invalid' }]);
  assert.ok(r108.reasonCodes.includes('difficulty_metadata_invalid'));

  // R1-09: Authoritative mapped level ('Rhythm Player' -> developing) accepted
  const goodLevel = Object.assign({}, ukeDrills['drill-ch-dm'], { level: 'Rhythm Player' });
  const r109 = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'developing',
    eligibleItems: [goodLevel]
  });
  assert.deepStrictEqual(r109.acceptedItemIds, ['drill-ch-dm']);
  assert.strictEqual(r109.poolStatus, 'limited_but_valid');

  // R1-10: Authoritative mapped level in different band ('Maestro' -> advanced != developing) rejected as difficulty_band_mismatch
  const wrongLevel = Object.assign({}, ukeDrills['drill-ch-dm'], { level: 'Maestro' });
  const r110 = contracts.resolveAdaptivePoolPolicy({
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'developing',
    eligibleItems: [wrongLevel]
  });
  assert.strictEqual(r110.poolStatus, 'insufficient');
  assert.deepStrictEqual(r110.rejectedItems, [{ id: 'drill-ch-dm', reason: 'difficulty_band_mismatch' }]);
});

test('R1-11/R1-12/R1-13: Deterministic repeat output with unique reasonCodes and preserved invariants', () => {
  const input = {
    taskType: 'chord_progression', instrumentId: 'ukulele', difficultyBand: 'developing',
    eligibleItems: [
      Object.assign({}, ukeDrills['drill-sc-pent'], { unit: 3 }),
      Object.assign({}, ukeDrills['drill-ch-dm']), // missing difficulty
      Object.assign({}, ukeDrills['drill-ch-d-a'], { difficultyBand: 'invalid_band' })
    ]
  };
  const out1 = contracts.resolveAdaptivePoolPolicy(input);
  const out2 = contracts.resolveAdaptivePoolPolicy(input);
  assert.deepStrictEqual(out1, out2);
  assert.strictEqual(new Set(out1.reasonCodes).size, out1.reasonCodes.length, 'reasonCodes must be deduplicated');
  assert.strictEqual(out1.universalFixedMinimum, false);
  assert.strictEqual(out1.freePracticeUnrestricted, true);
});
