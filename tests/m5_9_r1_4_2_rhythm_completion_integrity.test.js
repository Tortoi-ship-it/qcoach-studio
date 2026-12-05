'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const rhythmGrid = require(path.join(ROOT, 'src/stage/rhythm-grid.js'));
globalThis.QCoach = globalThis.QCoach || {};
globalThis.QCoach.rhythmGrid = rhythmGrid;
const challenges = require(path.join(ROOT, 'src/core/challenges.js'));
const sylUke = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus.json'), 'utf8'));

function getRhythmDef() {
  return challenges.getChallengeCatalogue({ instrumentId: 'ukulele', syllabus: sylUke })
    .find((c) => c.id === 'rhythm-challenge');
}

test('M5.9-R1.4.2-A1: Early Finish after 1 bar returns Incomplete Attempt with fixed 24-slot denominator and no completed score', () => {
  const def = getRhythmDef();
  let now = 0;
  const ctrl = challenges.createChallengeController({ now: () => now });
  const started = ctrl.startAttempt(def, 'ukulele');
  assert.strictEqual(started.ok, true);
  const id = started.attempt.attemptId;

  // Hit all 6 active slots in bar 1 (slots 0, 2, 3, 5, 6, 7 at 375ms/slot)
  for (const s of [0, 2, 3, 5, 6, 7]) {
    now = s * 375;
    assert.strictEqual(ctrl.recordRhythmTap(id).scored, true);
  }

  // User clicks Finish early at 3000ms (1 bar of 4)
  now = 3000;
  const early = ctrl.completeAttempt(id);
  assert.strictEqual(early.ok, true);
  assert.strictEqual(early.state, 'incomplete');
  assert.strictEqual(early.result.state, 'incomplete');
  assert.strictEqual(early.result.incomplete, true);
  assert.strictEqual(early.result.completed, false);
  assert.strictEqual(early.result.statusLabel, 'Incomplete Attempt');
  assert.strictEqual(early.result.expectedActiveSlots, 24, 'Full 4-bar denominator must stay fixed at 24');
  assert.strictEqual(early.result.elapsedActiveSlots, 6);
  assert.strictEqual(early.result.correctResponses, 6);
  assert.strictEqual(early.result.missedElapsedSlots, 0);
  assert.strictEqual(early.result.accuracyPct, null, 'Early finish must not award a completed percentage score');
  assert.strictEqual(ctrl.getSessionResult('ukulele', 'rhythm-challenge'), null, 'Incomplete attempt must not be saved as a completed session result');
});

test('M5.9-R1.4.2-A2: Early Finish after a few beats classifies as Incomplete Attempt without shrinking denominator', () => {
  const def = getRhythmDef();
  let now = 0;
  const ctrl = challenges.createChallengeController({ now: () => now });
  const id = ctrl.startAttempt(def, 'ukulele').attempt.attemptId;

  now = 0;
  ctrl.recordRhythmTap(id);
  now = 750;
  ctrl.recordRhythmTap(id);

  // Finish after 2 beats (1500ms = 4 slots -> 3 active elapsed slots)
  now = 1500;
  const early = ctrl.completeAttempt(id);
  assert.strictEqual(early.ok, true);
  assert.strictEqual(early.state, 'incomplete');
  assert.strictEqual(early.result.expectedActiveSlots, 24);
  assert.strictEqual(early.result.elapsedActiveSlots, 3);
  assert.strictEqual(early.result.missedElapsedSlots, 1);
  assert.strictEqual(early.result.accuracyPct, null);
  assert(early.result.incompleteNotice && early.result.incompleteNotice.includes('Incomplete attempts'));
});

test('M5.9-R1.4.2-A3: Natural 4-bar completion uses fixed 24-slot denominator and marks Completed', () => {
  const def = getRhythmDef();
  let now = 0;
  const ctrl = challenges.createChallengeController({ now: () => now });
  const id = ctrl.startAttempt(def, 'ukulele').attempt.attemptId;

  // Hit 12 active slots across bars 1 and 2 (slots 0,2,3,5,6,7 and 8,10,11,13,14,15)
  for (const s of [0, 2, 3, 5, 6, 7, 8, 10, 11, 13, 14, 15]) {
    now = s * 375;
    assert.strictEqual(ctrl.recordRhythmTap(id).scored, true);
  }
  // Duplicate tap on slot 15 must not increase hits
  now = 15 * 375 + 40;
  assert.strictEqual(ctrl.recordRhythmTap(id).duplicateIgnored, true);
  // Rest tap on slot 17 (bar 3 slot 1 = '-') must not increase hits
  now = 17 * 375;
  assert.strictEqual(ctrl.recordRhythmTap(id).outcome, 'rest_tap_error');

  // Natural expiry at 12,000ms (4 bars at 80 BPM)
  now = 12000;
  const exp = ctrl.checkExpiry(id);
  assert.strictEqual(exp.ok, true);
  assert.strictEqual(exp.expired, true);
  assert.strictEqual(exp.result.state, 'completed');
  assert.strictEqual(exp.result.completed, true);
  assert.strictEqual(exp.result.incomplete, false);
  assert.strictEqual(exp.result.expectedActiveSlots, 24);
  assert.strictEqual(exp.result.correctResponses, 12);
  assert.strictEqual(exp.result.missedSlots, 12);
  assert.strictEqual(exp.result.duplicateTapsIgnored, 1);
  assert.strictEqual(exp.result.restOrOffBeatTaps, 1);
  assert.strictEqual(exp.result.accuracyPct, 50);
  assert.strictEqual(ctrl.getSessionResult('ukulele', 'rhythm-challenge').accuracyPct, 50);
});

test('M5.9-R1.4.2-A4: Repeated completion callbacks are strictly idempotent and mid-attempt config mutations cannot change denominator', () => {
  const mutableDef = { ...getRhythmDef(), pattern: [...getRhythmDef().pattern] };
  let now = 0;
  const ctrl = challenges.createChallengeController({ now: () => now });
  const id = ctrl.startAttempt(mutableDef, 'ukulele').attempt.attemptId;

  // Attempt to mutate external challenge definition mid-attempt
  mutableDef.bpm = 140;
  mutableDef.barCount = 1;
  mutableDef.pattern.push('D', 'D');

  now = 12000;
  const first = ctrl.completeAttempt(id, { expired: true });
  assert.strictEqual(first.ok, true);
  assert.strictEqual(first.result.expectedActiveSlots, 24, 'Frozen denominator must ignore external mid-attempt mutation');

  // Second completion call (rapid double-click / duplicate callback) must be rejected cleanly
  const second = ctrl.completeAttempt(id, { expired: true });
  assert.strictEqual(second.ok, false);
  assert.strictEqual(second.reason, 'stale_or_inactive_attempt');
});
