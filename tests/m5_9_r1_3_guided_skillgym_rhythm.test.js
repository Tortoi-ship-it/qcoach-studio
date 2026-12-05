/**
 * QCoach Studio — M5.9 R1.3 Focused Verification Suite
 * Covers:
 * - Distinct dedicated secondary pages for Guided Path & Skill Gym (4 primary tabs unchanged)
 * - Six-instrument Skill Gym category integrity from real syllabus packs (zero leakage, zero fabrication)
 * - Deterministic reviewed Triads allowlist (Piano & Harmonium only; zero false positives on Bass/Harmonica/Ukulele/Guitar)
 * - Canonical Stage rhythm grid (4/4 1 & 2 & 3 & 4 &, 3/4 1 & 2 & 3 &, 6/8 1 2 3 4 5 6, rests preserved)
 * - Deterministic transport timing at exact bar boundaries (-1ms, 0ms, +1ms), 3 consecutive bars x 3 loops,
 *   pause/resume/stop/repeat, BPM change, and instrument-specific semantics (Ukulele/Guitar vs Bass vs Piano/Harmonium/Harmonica)
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const swSource = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

const config = require(path.join(ROOT, 'src/core/config.js'));
const navigation = require(path.join(ROOT, 'src/core/navigation.js'));
const secondaryScreens = require(path.join(ROOT, 'src/core/secondary-screens.js'));
const rhythmGrid = require(path.join(ROOT, 'src/stage/rhythm-grid.js'));

const CANONICAL_GRADE_SPECS = {
  1: { label: 'Grade 1 · Novice', minCleanRuns: 6, req: { precision: 65, timing: 60, fluency: 60, reading: 0 } },
  2: { label: 'Grade 2 · Apprentice', minCleanRuns: 8, req: { precision: 68, timing: 65, fluency: 65, reading: 0 } },
  3: { label: 'Grade 3 · Rhythm Player', minCleanRuns: 10, req: { precision: 72, timing: 70, fluency: 68, reading: 0 } },
  4: { label: 'Grade 4 · Groove Specialist', minCleanRuns: 12, req: { precision: 74, timing: 72, fluency: 70, reading: 0 } },
  5: { label: 'Grade 5 · Band Player', minCleanRuns: 14, req: { precision: 76, timing: 75, fluency: 72, reading: 0 } },
  6: { label: 'Grade 6 · Worship Leader', minCleanRuns: 16, req: { precision: 78, timing: 76, fluency: 75, reading: 75 } },
  7: { label: 'Grade 7 · Worship Arranger', minCleanRuns: 18, req: { precision: 80, timing: 78, fluency: 78, reading: 85 } },
  8: { label: 'Grade 8 · Maestro', minCleanRuns: 20, req: { precision: 82, timing: 80, fluency: 80, reading: 90 } }
};

const SYLLABUS_PACKS = [
  ['ukulele', 'packs/syllabus.json'],
  ['guitar', 'packs/syllabus_guitar.json'],
  ['piano', 'packs/syllabus_piano.json'],
  ['bass', 'packs/syllabus_bass.json'],
  ['harmonica', 'packs/syllabus_harmonica.json'],
  ['harmonium', 'packs/syllabus_harmonium.json']
];

test('M5.9-R1.3-01: Guided Path and Skill Gym are distinct dedicated secondary pages while primary nav remains strictly 4 tabs', () => {
  assert.deepStrictEqual(Array.from(navigation.VALID_TABS), ['learn', 'stage', 'songbook', 'tuner']);
  assert.strictEqual(secondaryScreens.SECONDARY_SCREEN_IDS.includes('guided-path'), true);
  assert.strictEqual(secondaryScreens.SECONDARY_SCREEN_IDS.includes('skill-gym'), true);
  // All 8 original M5.9 secondary screens preserved
  for (const sid of ['welcome', 'instrument-selection', 'my-journey', 'level-readiness', 'my-progress', 'achievements', 'settings', 'coach-preferences']) {
    assert.strictEqual(secondaryScreens.SECONDARY_SCREEN_IDS.includes(sid), true, `Missing original M5.9 screen: ${sid}`);
  }
  assert(html.includes("openSecondaryScreen('guided-path'"), 'Learn Guided Path tile must open dedicated guided-path page');
  assert(html.includes("openSecondaryScreen('skill-gym'"), 'Learn Skill Gym tile must open dedicated skill-gym page');
  assert.strictEqual(config.APP_META.serviceWorkerCacheName, 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2');
  assert(swSource.includes("const CACHE_NAME = 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2';"));
  assert(swSource.includes("'./src/stage/rhythm-grid.js'"));
});

test('M5.9-R1.3-02: Guided Path builds canonical Grade 1-8 units/lessons per instrument and shows truthful unavailable state when missing', () => {
  const ukeSyl = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus.json'), 'utf8'));
  const vm = secondaryScreens.buildGuidedPathViewModel({
    instrumentId: 'ukulele',
    instrumentLabel: 'Ukulele',
    gradeSpecs: CANONICAL_GRADE_SPECS,
    syllabus: ukeSyl,
    learnStats: { verifiedGrade: 2, gradeAttainments: { 1: 'Distinction' } },
    scorecards: {}
  });
  assert.strictEqual(vm.hasCanonicalCurriculum, true);
  assert.strictEqual(vm.units.length, 8);
  assert.strictEqual(vm.units[0].status, 'completed');
  assert.strictEqual(vm.units[0].attainment, 'Distinction');
  assert.strictEqual(vm.units[1].status, 'current');
  assert.strictEqual(vm.units[1].unlocked, true);
  assert.strictEqual(vm.units[2].status, 'locked');
  assert.strictEqual(vm.units[2].unlocked, false);
  assert(vm.units[1].lessons.every((l) => l.launchable === true && l.drill && l.drill.id === l.id));
  assert(vm.units[2].lessons.every((l) => l.launchable === false));

  const vmMissing = secondaryScreens.buildGuidedPathViewModel({
    instrumentId: 'piano',
    gradeSpecs: null,
    syllabus: null
  });
  assert.strictEqual(vmMissing.hasCanonicalCurriculum, false);
  assert.strictEqual(vmMissing.units.length, 0);
});

test('M5.9-R1.3-03: Skill Gym category index matches non-empty drillLibrary keys for all 6 instruments and enforces reviewed Triads allowlist', () => {
  for (const [instId, relPath] of SYLLABUS_PACKS) {
    const syl = JSON.parse(fs.readFileSync(path.join(ROOT, relPath), 'utf8'));
    const expectedNonEmptyKeys = Object.keys(syl.drillLibrary).filter((k) => Array.isArray(syl.drillLibrary[k]) && syl.drillLibrary[k].length > 0);
    const vm = secondaryScreens.buildSkillGymCategoriesViewModel({
      instrumentId: instId,
      syllabus: syl,
      scorecards: {}
    });
    assert.strictEqual(vm.hasDrillLibrary, true, `${instId} must have drillLibrary`);

    const nonDerivedKeys = vm.categories.filter((c) => !c.isDerivedFilter).map((c) => c.key);
    assert.deepStrictEqual(nonDerivedKeys, expectedNonEmptyKeys, `${instId} categories must match exact non-empty drillLibrary keys`);

    // Verify Triads exposure strictly for Piano & Harmonium (zero false positive for Bass/Harmonica/Ukulele/Guitar)
    const triadsCat = vm.categories.find((c) => c.key === 'triads');
    if (instId === 'piano' || instId === 'harmonium') {
      assert(triadsCat, `${instId} must expose Triads category`);
      assert.strictEqual(triadsCat.drillCount, 6);
      const tDrills = secondaryScreens.buildSkillGymCategoryDrillsViewModel({ instrumentId: instId, syllabus: syl, scorecards: {} }, 'triads');
      assert.deepStrictEqual(
        tDrills.drills.map((d) => d.id),
        ['drill-ch-c', 'drill-ch-am', 'drill-ch-f', 'drill-ch-g', 'drill-ch-dm', 'drill-wu-buzz']
      );
      assert.strictEqual(tDrills.drills.some((d) => d.id === 'drill-ek-ear-triads'), false, 'Ear cadence drill must not be misclassified as triad voicing');
    } else {
      assert.strictEqual(triadsCat, undefined, `${instId} must NOT expose Triads category`);
    }

    // Verify Strumming category drill list contains only this instrument's strumming drills
    const strumDrills = secondaryScreens.buildSkillGymCategoryDrillsViewModel({ instrumentId: instId, syllabus: syl, scorecards: {} }, 'strumming');
    assert.strictEqual(strumDrills.hasDrills, true);
    assert.strictEqual(strumDrills.drills.length, syl.drillLibrary.strumming.length);
  }

  // Empty/missing drillLibrary -> truthful unavailable state
  const vmEmpty = secondaryScreens.buildSkillGymCategoriesViewModel({ instrumentId: 'ukulele', syllabus: { drillLibrary: {} } });
  assert.strictEqual(vmEmpty.hasDrillLibrary, false);
  assert.strictEqual(vmEmpty.categories.length, 0);
});

test('M5.9-R1.3-04: Stage rhythm grid maps 4/4 (1 & 2 & 3 & 4 &), 3/4 (1 & 2 & 3 &), and 6/8 (1 2 3 4 5 6) preserving all rests', () => {
  // 4/4 Island Strum (8 slots with 2 rests)
  const island = rhythmGrid.buildRhythmEvents(['D', '-', 'D', 'U', '-', 'U', 'D', 'U'], {
    beatsPerBar: 4, subdivisionsPerBeat: 2, bpm: 100, instrumentId: 'ukulele', barIndex: 0
  });
  assert.strictEqual(island.supported, true);
  assert.strictEqual(island.meterLabel, '4/4');
  assert.strictEqual(island.events.length, 8, 'Rests must never be compressed away');
  assert.deepStrictEqual(island.events.map((e) => e.countLabel), ['1', '&', '2', '&', '3', '&', '4', '&']);
  assert.deepStrictEqual(island.events.map((e) => e.isBeat), [true, false, true, false, true, false, true, false]);
  assert.deepStrictEqual(island.events.map((e) => e.stroke), ['D', 'REST', 'D', 'U', 'REST', 'U', 'D', 'U']);
  assert.deepStrictEqual(island.events.map((e) => e.displaySymbol), ['D', '—', 'D', 'U', '—', 'U', 'D', 'U']);

  // 3/4 Waltz (6 slots)
  const waltz = rhythmGrid.buildRhythmEvents(['D', '-', 'D', 'U', 'D', 'U'], {
    beatsPerBar: 3, subdivisionsPerBeat: 2, bpm: 90, instrumentId: 'guitar', barIndex: 0
  });
  assert.strictEqual(waltz.meterLabel, '3/4');
  assert.deepStrictEqual(waltz.events.map((e) => e.countLabel), ['1', '&', '2', '&', '3', '&']);
  assert.deepStrictEqual(waltz.events.map((e) => e.isBeat), [true, false, true, false, true, false]);

  // 6/8 Compound meter (6 eighth-note pulses, primary compound beats on 1 and 4)
  const rolling68 = rhythmGrid.buildRhythmEvents(['D', '-', 'D', 'U', 'D', 'U'], {
    beatsPerBar: 6, subdivisionsPerBeat: 1, bpm: 84, instrumentId: 'ukulele', barIndex: 0
  });
  assert.strictEqual(rolling68.meterLabel, '6/8');
  assert.deepStrictEqual(rolling68.events.map((e) => e.countLabel), ['1', '2', '3', '4', '5', '6']);
  assert.deepStrictEqual(rolling68.events.map((e) => e.isBeat), [true, false, false, true, false, false]);

  // Bass respects plucking semantics (never guitar strum labels)
  const bass = rhythmGrid.buildRhythmEvents(['D', '-', 'D', 'U', '-', 'U', 'D', 'U'], {
    beatsPerBar: 4, subdivisionsPerBeat: 2, bpm: 90, instrumentId: 'bass', barIndex: 0
  });
  assert.strictEqual(bass.supported, true);
  assert.strictEqual(bass.eyebrow, 'Bass Plucking Pattern');
  assert.strictEqual(bass.events[0].stroke, 'PICK');
  assert.strictEqual(bass.events[0].displaySymbol, 'P');
  assert.strictEqual(bass.events[1].stroke, 'REST');

  // Non-strummed instruments show NO strumming arrows
  for (const inst of ['piano', 'harmonium', 'harmonica']) {
    const res = rhythmGrid.buildRhythmEvents(['D', '-', 'D', 'U', '-', 'U', 'D', 'U'], {
      beatsPerBar: 4, subdivisionsPerBeat: 2, bpm: 90, instrumentId: inst
    });
    assert.strictEqual(res.supported, false, `${inst} must not show strumming UI`);
    assert.strictEqual(res.events.length, 0);
  }
});

test('M5.9-R1.3-05: Deterministic Stage transport boundary math (-1ms, 0ms, +1ms), 3 consecutive bars x 3 loops, pause/resume/stop, and BPM change', () => {
  // 120 BPM in 4/4 eighth-note grid: beat = 500ms, slot = 250ms, bar = 2000ms
  const cfg = { bpm: 120, beatsPerBar: 4, subdivisionsPerBeat: 2, barCount: 3, loopEnabled: true };

  // Exact bar 0 -> bar 1 boundary: 1999ms, 2000ms, 2001ms
  const pre = rhythmGrid.resolveTransportPosition({ ...cfg, elapsedMs: 1999 });
  const exact = rhythmGrid.resolveTransportPosition({ ...cfg, elapsedMs: 2000 });
  const post = rhythmGrid.resolveTransportPosition({ ...cfg, elapsedMs: 2001 });
  assert.strictEqual(pre.barIndex, 0);
  assert.strictEqual(pre.positionIndex, 7);
  assert.strictEqual(exact.barIndex, 1);
  assert.strictEqual(exact.positionIndex, 0);
  assert.strictEqual(post.barIndex, 1);
  assert.strictEqual(post.positionIndex, 0);

  // 3 consecutive bars x 3 complete loops = 72 eighth-note steps without skip, duplicate, or stale index
  let cur = { barIndex: 0, positionIndex: 0, loopIndex: 0 };
  const visited = [];
  for (let step = 0; step < 3 * 3 * 8; step++) {
    const tPos = rhythmGrid.resolveTransportPosition({ ...cfg, elapsedMs: step * 250 });
    assert.strictEqual(cur.barIndex, tPos.barIndex, `Bar mismatch at step ${step}`);
    assert.strictEqual(cur.positionIndex, tPos.positionIndex, `Slot mismatch at step ${step}`);
    assert.strictEqual(cur.loopIndex, tPos.loopIndex, `Loop mismatch at step ${step}`);
    visited.push(`${cur.loopIndex}:${cur.barIndex}:${cur.positionIndex}`);
    cur = rhythmGrid.stepTransportState(cur, { totalSubs: 8, barCount: 3, loopEnabled: true });
  }
  assert.strictEqual(new Set(visited).size, 72, 'All 72 loop:bar:slot states must be unique with zero repeats/skips');
  assert.strictEqual(cur.loopIndex, 3);
  assert.strictEqual(cur.barIndex, 0);
  assert.strictEqual(cur.positionIndex, 0);

  // Pause freezes highlight, resume continues, stop resets to -1
  assert.strictEqual(rhythmGrid.resolveActiveSlotIndex({ isPlaying: true, isCountingDown: false, isPaused: false, currentSubdivisionIndex: 5, totalSlots: 8 }), 5);
  assert.strictEqual(rhythmGrid.resolveActiveSlotIndex({ isPlaying: false, isCountingDown: false, isPaused: true, currentSubdivisionIndex: 5, totalSlots: 8 }), 5);
  assert.strictEqual(rhythmGrid.resolveActiveSlotIndex({ isPlaying: false, isCountingDown: false, isPaused: false, currentSubdivisionIndex: 5, totalSlots: 8 }), -1);

  // Tempo change: 60 BPM -> beat = 1000ms, slot = 500ms, bar = 4000ms
  const slowBoundary = rhythmGrid.resolveTransportPosition({ bpm: 60, beatsPerBar: 4, subdivisionsPerBeat: 2, barCount: 3, elapsedMs: 4000 });
  assert.strictEqual(slowBoundary.barIndex, 1);
  assert.strictEqual(slowBoundary.positionIndex, 0);
});
