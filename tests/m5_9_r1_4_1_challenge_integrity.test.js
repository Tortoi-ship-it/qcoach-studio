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
const config = require(path.join(ROOT, 'src/core/config.js'));
const secondarySrc = fs.readFileSync(path.join(ROOT, 'src/core/secondary-screens.js'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

function loadSyllabus(filename) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'packs', filename), 'utf8'));
}

test('M5.9-R1.4.1-01: 60-Second Chord Identification is truthfully labelled, deterministic, single-expiry, and rejects stale callbacks', () => {
  const cat = challenges.getChallengeCatalogue({ instrumentId: 'ukulele', syllabus: loadSyllabus('syllabus.json') });
  const chord = cat.find((c) => c.id === 'chord-play-60s');
  assert(chord, 'chord-play-60s must exist');
  assert.strictEqual(chord.title, '60-Second Chord Identification');
  assert.strictEqual(chord.measurementType, 'identification_response');
  assert(/selected answers/i.test(chord.limitation));
  assert(/not acoustic/i.test(chord.limitation));

  let now = 10000;
  const ctrl = challenges.createChallengeController({ now: () => now });
  const s = ctrl.startAttempt(chord, 'ukulele');
  assert.strictEqual(s.ok, true);
  const id = s.attempt.attemptId;

  // Record 2 correct, 1 incorrect
  assert.strictEqual(ctrl.recordResponse(id, { correct: true, selectedLabel: 'C', expectedLabel: 'C' }).ok, true);
  assert.strictEqual(ctrl.recordResponse(id, { correct: false, selectedLabel: 'G', expectedLabel: 'Am' }).ok, true);
  assert.strictEqual(ctrl.recordResponse(id, { correct: true, selectedLabel: 'F', expectedLabel: 'F' }).ok, true);

  // Advance to 59,999ms -> not expired
  now = 69999;
  const pre = ctrl.checkExpiry(id);
  assert.strictEqual(pre.ok, true);
  assert.strictEqual(pre.expired, false);

  // Advance to 60,000ms -> expires exactly once
  now = 70000;
  const exp1 = ctrl.checkExpiry(id);
  assert.strictEqual(exp1.ok, true);
  assert.strictEqual(exp1.expired, true);
  assert.strictEqual(exp1.result.promptsAttempted, 3);
  assert.strictEqual(exp1.result.correctResponses, 2);
  assert.strictEqual(exp1.result.errors, 1);
  assert.strictEqual(exp1.result.accuracyPct, 67);
  assert.strictEqual(exp1.result.measurementType, 'identification_response');

  // Second expiry check & late response are rejected
  const exp2 = ctrl.checkExpiry(id);
  assert.strictEqual(exp2.ok, false);
  const late = ctrl.recordResponse(id, { correct: true });
  assert.strictEqual(late.ok, false);
  assert.strictEqual(late.reason, 'stale_or_inactive_attempt');

  // Empty attempt must not fabricate accuracy or count unanswered prompts as correct
  const s2 = ctrl.startAttempt(chord, 'ukulele');
  now += 60000;
  const emptyExp = ctrl.checkExpiry(s2.attempt.attemptId);
  assert.strictEqual(emptyExp.expired, true);
  assert.strictEqual(emptyExp.result.promptsAttempted, 0);
  assert.strictEqual(emptyExp.result.correctResponses, 0);
  assert.strictEqual(emptyExp.result.accuracyPct, null);
});

test('M5.9-R1.4.1-02: Rhythm Challenge uses canonical QCoach.rhythmGrid, enforces 1 scored tap per active slot, handles rests/boundaries/misses/denominator', () => {
  const cat = challenges.getChallengeCatalogue({ instrumentId: 'guitar', syllabus: loadSyllabus('syllabus_guitar.json') });
  const rhythm = cat.find((c) => c.id === 'rhythm-challenge');
  assert(rhythm && rhythm.supported);
  assert.strictEqual(rhythm.bpm, 80); // 1 eighth-note slot = 375ms; pattern ['D','-','D','U','-','U','D','U'] (6 active slots/bar)

  let now = 0;
  const ctrl = challenges.createChallengeController({ now: () => now });
  const s = ctrl.startAttempt(rhythm, 'guitar');
  assert.strictEqual(s.ok, true);
  const id = s.attempt.attemptId;

  // Slot 0 ('D' at 0ms): on-time tap at 20ms -> scored
  now = 20;
  const t1 = ctrl.recordRhythmTap(id);
  assert.strictEqual(t1.ok, true);
  assert.strictEqual(t1.scored, true);
  assert.strictEqual(t1.outcome, 'on_time_hit');
  assert.strictEqual(t1.nearestGlobalSlot, 0);

  // Duplicate tap on same Slot 0 at 60ms -> ignored, does NOT inflate score or denominator
  now = 60;
  const tDup = ctrl.recordRhythmTap(id);
  assert.strictEqual(tDup.ok, true);
  assert.strictEqual(tDup.scored, false);
  assert.strictEqual(tDup.duplicateIgnored, true);
  assert.strictEqual(tDup.outcome, 'duplicate_slot_ignored');
  assert.strictEqual(tDup.attempt.correctResponses, 1);
  assert.strictEqual(tDup.attempt.duplicateTapsIgnored, 1);

  // Slot 1 ('-' rest at 375ms): tapping on rest -> rest_tap_error
  now = 380;
  const tRest = ctrl.recordRhythmTap(id);
  assert.strictEqual(tRest.scored, false);
  assert.strictEqual(tRest.outcome, 'rest_tap_error');
  assert.strictEqual(tRest.attempt.restOrOffBeatTaps, 1);

  // Slot 2 ('D' at 750ms): boundary +150ms (900ms) -> on-time hit
  now = 900;
  const tBoundaryOk = ctrl.recordRhythmTap(id);
  assert.strictEqual(tBoundaryOk.scored, true);
  assert.strictEqual(tBoundaryOk.nearestGlobalSlot, 2);
  assert.strictEqual(tBoundaryOk.offsetMs, 150);

  // Slot 3 ('U' at 1125ms): outside boundary +151ms (1276ms) -> off_beat_error
  now = 1276;
  const tBoundaryLate = ctrl.recordRhythmTap(id);
  assert.strictEqual(tBoundaryLate.scored, false);
  assert.strictEqual(tBoundaryLate.outcome, 'off_beat_error');

  // Early Finish after 1 bar (3000ms = 6 elapsed active slots of fixed 24-slot 4-bar denominator) -> Incomplete Attempt
  now = 3000;
  const done = ctrl.completeAttempt(id);
  assert.strictEqual(done.ok, true);
  assert.strictEqual(done.state, 'incomplete');
  assert.strictEqual(done.result.expectedActiveSlots, 24);
  assert.strictEqual(done.result.elapsedActiveSlots, 6);
  assert.strictEqual(done.result.correctResponses, 2);
  assert.strictEqual(done.result.missedElapsedSlots, 4);
  assert.strictEqual(done.result.duplicateTapsIgnored, 1);
  assert.strictEqual(done.result.restOrOffBeatTaps, 2);
  assert.strictEqual(done.result.accuracyPct, null);
  assert(done.result.denominatorLabel.includes('Incomplete Attempt: 2 on-time / 6 elapsed active slots'));
});

test('M5.9-R1.4.1-03: Rhythm pause/resume and cancel suspend scoring and prevent background scoring', () => {
  const cat = challenges.getChallengeCatalogue({ instrumentId: 'ukulele', syllabus: loadSyllabus('syllabus.json') });
  const rhythm = cat.find((c) => c.id === 'rhythm-challenge');
  let now = 1000;
  const ctrl = challenges.createChallengeController({ now: () => now });
  const s = ctrl.startAttempt(rhythm, 'ukulele');
  const id = s.attempt.attemptId;

  // Pause at 1000ms
  const p = ctrl.pauseAttempt(id);
  assert.strictEqual(p.ok, true);
  assert.strictEqual(p.state, 'paused');

  // Tap while paused must be rejected
  now = 6000;
  const tapWhilePaused = ctrl.recordRhythmTap(id);
  assert.strictEqual(tapWhilePaused.ok, false);
  assert.strictEqual(tapWhilePaused.reason, 'stale_or_inactive_attempt');

  // Resume after 5000ms pause: elapsed time must exclude paused duration (still 0ms elapsed)
  const r = ctrl.resumeAttempt(id);
  assert.strictEqual(r.ok, true);
  const tapAfterResume = ctrl.recordRhythmTap(id);
  assert.strictEqual(tapAfterResume.ok, true);
  assert.strictEqual(tapAfterResume.nearestGlobalSlot, 0);
  assert.strictEqual(tapAfterResume.scored, true);

  // Cancel prevents further scoring
  assert.strictEqual(ctrl.cancelAttempt(id).ok, true);
  assert.strictEqual(ctrl.recordRhythmTap(id).ok, false);
  assert.strictEqual(ctrl.getAttemptSnapshot(), null);
});

test('M5.9-R1.4.1-04: Skill Challenge uses real active-instrument syllabus drills and is visibly self-reported', () => {
  const map = [
    ['ukulele', 'syllabus.json'],
    ['guitar', 'syllabus_guitar.json'],
    ['piano', 'syllabus_piano.json'],
    ['bass', 'syllabus_bass.json'],
    ['harmonica', 'syllabus_harmonica.json'],
    ['harmonium', 'syllabus_harmonium.json']
  ];
  for (const [inst, file] of map) {
    const syl = loadSyllabus(file);
    const cat = challenges.getChallengeCatalogue({ instrumentId: inst, syllabus: syl });
    const sk = cat.find((c) => c.id === 'skill-challenge');
    assert(sk && sk.supported, `${inst} must have a real syllabus drill`);
    assert(sk.sourceDrillId, `${inst} must bind sourceDrillId`);
    assert.strictEqual(sk.measurementType, 'self_reported_checkpoint');
    assert(/self-reported/i.test(sk.title));
    assert(/does not.*verified mastery/i.test(sk.limitation));

    const ctrl = challenges.createChallengeController({ now: () => 1000 });
    const s = ctrl.startAttempt(sk, inst);
    ctrl.recordResponse(s.attempt.attemptId, { correct: true });
    const fin = ctrl.completeAttempt(s.attempt.attemptId);
    assert.strictEqual(fin.result.selfReported, true);
    assert.strictEqual(fin.result.measurementType, 'self_reported_checkpoint');
  }
});

test('M5.9-R1.4.1-05: Sight Reading renders authentic 5-line SVG staff with Piano Treble & Bass Clef, ledger lines, and zero pre-answer hints', () => {
  const pianoCat = challenges.getChallengeCatalogue({ instrumentId: 'piano', syllabus: loadSyllabus('syllabus_piano.json') });
  const bassCat = challenges.getChallengeCatalogue({ instrumentId: 'bass', syllabus: loadSyllabus('syllabus_bass.json') });
  const ukeCat = challenges.getChallengeCatalogue({ instrumentId: 'ukulele', syllabus: loadSyllabus('syllabus.json') });

  const pSight = pianoCat.find((c) => c.id === 'sight-reading-challenge');
  const bSight = bassCat.find((c) => c.id === 'sight-reading-challenge');
  const uSight = ukeCat.find((c) => c.id === 'sight-reading-challenge');

  assert.strictEqual(pSight.supported, true);
  assert.strictEqual(pSight.clefScopeLabel, 'Piano · Treble Staff');
  assert.strictEqual(bSight.supported, true);
  assert.strictEqual(bSight.clefScopeLabel, 'Bass · Bass Clef');
  assert.strictEqual(uSight.supported, false);

  // Verify every Piano and Bass prompt renders 5 staff lines + clef + exact ledger lines + ZERO note-name hints
  for (const pool of [pSight.promptPool, bSight.promptPool]) {
    for (const item of pool) {
      const svg = challenges.renderStaffNotationSvg(item);
      assert(svg.includes('<svg'), 'Must render SVG');
      const staffLineMatches = svg.match(/x1="20" y1="/g) || [];
      assert.strictEqual(staffLineMatches.length, 5, 'Must draw exactly 5 staff lines');
      assert(svg.includes(`data-staff-clef="${item.clef}"`), 'Clef must match');
      assert(svg.includes(`data-ledger-count="${item.ledgerSteps.length}"`), 'Ledger line count must match');
      // Zero pre-answer text hints: note name (e.g. C4, E2, A5) must NOT appear anywhere in the SVG
      assert.strictEqual(svg.includes(item.note), false, `SVG must not leak note name ${item.note}`);
      assert.strictEqual(/middle C|bottom line|space|line \d/i.test(svg), false, 'SVG must not contain textual position hints');
    }
  }

  // Ledger-line spot check: C4 & A5 on Treble; E2 & C4 on Bass
  const trebleC4 = pSight.promptPool.find((n) => n.note === 'C4');
  const trebleA5 = pSight.promptPool.find((n) => n.note === 'A5');
  const bassE2 = bSight.promptPool.find((n) => n.note === 'E2');
  assert.deepStrictEqual([...trebleC4.ledgerSteps], [-2]);
  assert.deepStrictEqual([...trebleA5.ledgerSteps], [10]);
  assert.deepStrictEqual([...bassE2.ledgerSteps], [-2]);

  // Post-answer reveal only after response
  const ctrl = challenges.createChallengeController({ now: () => 5000 });
  const st = ctrl.startAttempt(pSight, 'piano');
  assert.strictEqual(st.attempt.lastFeedback, null, 'No answer revealed before first response');
  const r1 = ctrl.recordResponse(st.attempt.attemptId, { correct: false, selectedLabel: 'G4', expectedLabel: 'C4' });
  assert.strictEqual(r1.attempt.lastFeedback.expected, 'C4');
  assert.strictEqual(r1.attempt.lastFeedback.correct, false);
});

test('M5.9-R1.4.1-06: SW cache key bumped to m5-9-r1-4-1 and secondary-screens UI hooks canonical rhythm tap & teardown', () => {
  assert.strictEqual(config.APP_META.serviceWorkerCacheName, 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2');
  assert(swSrc.includes("const CACHE_NAME = 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2';"));
  assert(secondarySrc.includes('ctrl.recordRhythmTap(cur.attemptId)'), 'UI must delegate rhythm tap to canonical controller');
  assert(secondarySrc.includes('QCoach.challenges.renderStaffNotationSvg(targetObj)'), 'UI must render 5-line SVG staff');
  assert(secondarySrc.includes('data-self-reported-badge="true"'), 'UI must show self-reported badge on Skill Challenge');
  assert(secondarySrc.includes('suspendOrCancelActiveChallenge'), 'UI must suspend/cancel challenge on Stage exit or route teardown');
});
