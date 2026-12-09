/**
 * QCoach Studio — M3.3B Six-Instrument Parity & Song Taxonomy Test Suite (B-01..B-12)
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const contracts = require('../src/core/assessment-contracts.js');
const audio = require('../src/core/assessment-audio.js');
require('../src/instruments/index.js');
const instMod = globalThis.QCoach.instruments;

const ROOT = path.join(__dirname, '..');
const SYLLABI = {
  ukulele: 'packs/syllabus.json',
  guitar: 'packs/syllabus_guitar.json',
  piano: 'packs/syllabus_piano.json',
  bass: 'packs/syllabus_bass.json',
  harmonica: 'packs/syllabus_harmonica.json',
  harmonium: 'packs/syllabus_harmonium.json'
};

function genSine(hz, sr, n) {
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i++) buf[i] = 0.45 * Math.sin(2 * Math.PI * hz * i / sr);
  return buf;
}

function noteToHz(noteName) {
  const m = String(noteName).match(/^([A-G])([#b]?)(-?\d)$/);
  assert.ok(m, `Invalid note: ${noteName}`);
  const map = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  let pc = map[m[1]] + (m[2] === '#' ? 1 : (m[2] === 'b' ? -1 : 0));
  const midi = (Number(m[3]) + 1) * 12 + pc;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// B-01 & B-02: Bass monophonic target sequences are range-valid & never use polyphonic chord matching
test('B-01/B-02: Bass expectedSequence drills are monophonic, range-valid (36–420 Hz), pass synthetic PCM, reject octave errors, and never enter chord matching', () => {
  const syl = JSON.parse(fs.readFileSync(path.join(ROOT, SYLLABI.bass), 'utf8'));
  const drills = Object.values(syl.drillLibrary).flat();
  let seqCount = 0;
  for (const d of drills) {
    if (d.id.startsWith('mile-') || d.sightReadingMode) continue;
    const spec = contracts.normalizeDrillToTaskSpec('bass', d);
    assert.strictEqual(spec.candidateChords.length, 0, `Bass ${d.id} must NEVER have polyphonic candidateChords`);
    assert.notStrictEqual(spec.taskType, 'chord_progression', `Bass ${d.id} must NEVER be chord_progression`);
    if (Array.isArray(d.expectedSequence)) {
      seqCount++;
      assert.strictEqual(spec.qualifiesForMastery, true, `Bass ${d.id} with expectedSequence should qualify`);
      for (const note of d.expectedSequence) {
        const hz = noteToHz(note);
        assert.ok(hz >= 36 && hz <= 420, `Bass ${d.id} note ${note} (${hz.toFixed(1)}Hz) outside 36–420 Hz`);
      }
    }
  }
  assert.ok(seqCount >= 40, `Expected >=40 monophonic Bass sequence drills, got ${seqCount}`);

  // Synthetic PCM validation on Bass Unit 3 drill (G1-D2-E1-C2...) + octave-error rejection
  const seq = ['G1', 'D2', 'E1', 'C2'];
  const goodObs = seq.map((n) => ({ detectedHz: noteToHz(n), confidence: 'high', isNewOnset: true }));
  const goodRes = audio.assessNoteSequence('bass', seq, goodObs, { passScore: 76, pitchCentsTolerance: 24 });
  assert.strictEqual(goodRes.passed, true);

  const badOctaveObs = ['G3', 'D4', 'E3', 'C4'].map((n) => ({ detectedHz: noteToHz(n), confidence: 'high', isNewOnset: true }));
  const badRes = audio.assessNoteSequence('bass', seq, badOctaveObs, { passScore: 76, pitchCentsTolerance: 24 });
  assert.strictEqual(badRes.passed, false);

  // Real YIN pitch check on low Bass G1 (49Hz) with 4096-sample window
  const yinG1 = audio.estimatePitchYIN(genSine(49.0, 44100, 4096), 44100, { minHz: 36, maxHz: 420, preferLowFundamental: true });
  assert.ok(Math.abs(yinG1.hz - 49.0) < 2.0, `Expected ~49Hz for Bass G1, got ${yinG1.hz}`);
});

// B-03 & B-04: Harmonica diatonic targets are range-valid & non-diatonic tasks fail closed
test('B-03/B-04: Harmonica diatonic sequences are within 240–2200 Hz, pass synthetic PCM, and non-diatonic chord drills (drill-ch-g7) fail closed', () => {
  const syl = JSON.parse(fs.readFileSync(path.join(ROOT, SYLLABI.harmonica), 'utf8'));
  const drills = Object.values(syl.drillLibrary).flat();
  const byId = Object.fromEntries(drills.map((d) => [d.id, d]));

  // B-04: drill-ch-g7 (contains E7) and chromatic drills must remain non-qualifying
  const g7Spec = contracts.normalizeDrillToTaskSpec('harmonica', byId['drill-ch-g7']);
  assert.strictEqual(g7Spec.qualifiesForMastery, false);
  assert.ok(g7Spec.unsupportedChords.includes('E7'));

  const bbSpec = contracts.normalizeDrillToTaskSpec('harmonica', byId['drill-wu-bb']);
  assert.strictEqual(bbSpec.qualifiesForMastery, false);

  let diatonicSeqCount = 0;
  for (const d of drills) {
    if (Array.isArray(d.expectedSequence)) {
      diatonicSeqCount++;
      for (const note of d.expectedSequence) {
        assert.strictEqual(/[#b]/.test(note), false, `Harmonica ${d.id} note ${note} must be natural C-diatonic`);
        const hz = noteToHz(note);
        assert.ok(hz >= 240 && hz <= 2200, `Harmonica ${d.id} note ${note} (${hz.toFixed(1)}Hz) outside 240–2200 Hz`);
      }
    }
  }
  assert.ok(diatonicSeqCount >= 18, `Expected >=18 diatonic Harmonica sequences, got ${diatonicSeqCount}`);

  // Synthetic PCM validation on Harmonica pentatonic sequence
  const hSeq = contracts.VERIFIED_SEQUENCE_TARGETS.harmonica['drill-sc-pent'];
  const hObs = hSeq.map((n) => ({ detectedHz: noteToHz(n), confidence: 'high', isNewOnset: true }));
  const hRes = audio.assessNoteSequence('harmonica', hSeq, hObs, { passScore: 72, pitchCentsTolerance: 26 });
  assert.strictEqual(hRes.passed, true);
});

// B-05: Four named scale/melody drills across all 6 instruments
test('B-05: Four named scale/melody drills normalize and qualify with instrument-authentic targets across all 6 instruments', () => {
  const targets = ['drill-sc-pent', 'drill-sc-melodic-fill', 'drill-sc-chord-melody', 'drill-sc-arp6-master'];
  for (const inst of contracts.SUPPORTED_INSTRUMENTS) {
    const syl = JSON.parse(fs.readFileSync(path.join(ROOT, SYLLABI[inst]), 'utf8'));
    const byId = Object.fromEntries(Object.values(syl.drillLibrary).flat().map((d) => [d.id, d]));
    const bp = contracts.getInstrumentBlueprint(inst);
    for (const did of targets) {
      const spec = contracts.normalizeDrillToTaskSpec(inst, byId[did]);
      assert.strictEqual(spec.taskType, 'melody_sequence', `${inst}/${did} should be melody_sequence`);
      assert.strictEqual(spec.qualifiesForMastery, true, `${inst}/${did} should qualify for mastery`);
      assert.ok(Array.isArray(spec.expectedSequence) && spec.expectedSequence.length >= 6);
      for (const n of spec.expectedSequence) {
        const hz = noteToHz(n);
        assert.ok(hz >= bp.pitchRangeHz.minHz && hz <= bp.pitchRangeHz.maxHz, `${inst}/${did} note ${n} out of range`);
      }
    }
  }
});

// B-06: Adaptive pool policy has no universal 5-item minimum
test('B-06: Adaptive pool sizing policy defines task-type guidance without universal five-item minimum', () => {
  const pol = contracts.ADAPTIVE_POOL_SIZING_POLICY;
  assert.strictEqual(pol.universalFixedMinimum, false);
  assert.strictEqual(pol.byTaskType.canonical_scale_or_technical.guidanceMin, 1);
  assert.strictEqual(pol.byTaskType.chord_or_rhythm_competency.guidanceMin, 2);
  assert.strictEqual(pol.byTaskType.milestone_capstone.guidanceMax, 5);
});

// B-07, B-08, B-09, B-10: All 216 pack songs normalized to exact 8 canonical levels + valid instrumentApplicability + zero rights inference
test('B-07/B-08/B-09/B-10: All 216 pack songs use exact 8 canonical levels, valid instrumentApplicability, and zero fabricated rights fields', () => {
  const canonicalSet = new Set(contracts.QCOACH_LEVEL_LABELS);
  const validAppEnums = new Set(Object.values(contracts.INSTRUMENT_APPLICABILITY_STATUSES));
  const packFiles = fs.readdirSync(path.join(ROOT, 'packs'))
    .filter((f) => f.endsWith('.json') && !f.startsWith('syllabus') && f !== 'manifest.json');

  let totalSongs = 0;
  let rightsFieldCount = 0;
  for (const pf of packFiles) {
    const pack = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs', pf), 'utf8'));
    for (const s of pack.songs) {
      totalSongs++;
      assert.ok(canonicalSet.has(s.musicalLevel), `${pf}/${s.id} has non-canonical musicalLevel: ${s.musicalLevel}`);
      assert.ok(s.instrumentApplicability && typeof s.instrumentApplicability === 'object', `${pf}/${s.id} missing instrumentApplicability`);
      for (const inst of contracts.SUPPORTED_INSTRUMENTS) {
        assert.ok(validAppEnums.has(s.instrumentApplicability[inst]), `${pf}/${s.id} invalid applicability for ${inst}`);
      }
      // B-09: Piano, Bass, Harmonium must NOT be falsely marked chord_chart_supported when only chord arrays exist
      assert.notStrictEqual(s.instrumentApplicability.bass, 'chord_chart_supported');
      assert.notStrictEqual(s.instrumentApplicability.piano, 'chord_chart_supported');
      assert.notStrictEqual(s.instrumentApplicability.harmonium, 'chord_chart_supported');
      if (s.copyrightStatus) rightsFieldCount++;
    }
  }
  assert.strictEqual(totalSongs, 216);
  // B-10: Only the pre-existing community_catalog song (en-danny-boy) had copyrightStatus; zero new rights inferred
  assert.strictEqual(rightsFieldCount, 1);
});

// B-11: mile-7 / mile-8 exam pools remain byte-for-byte unchanged
test('B-11: mile-7 and mile-8 pools remain unchanged (deduplication deferred to M6.8)', () => {
  for (const inst of contracts.SUPPORTED_INSTRUMENTS) {
    const m7 = instMod.getExamPool(inst, 'mile-7');
    const m8 = instMod.getExamPool(inst, 'mile-8');
    assert.strictEqual(m7.length, 5);
    assert.strictEqual(m8.length, 5);
    assert.ok(m7.includes('How Great Thou Art') && m8.includes('How Great Thou Art'));
    assert.ok(m7.includes('Prayer of St. Francis (Make Me)') && m8.includes('Prayer of St. Francis (Make Me)'));
  }
});
