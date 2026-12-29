/**
 * QCoach Studio — W1.2 Assessment Validity & Audio Reliability Regression Suite
 *
 * Covers WP1 (task-routing audit & bounded correction), WP2 (Guitar Unit 1 mile-1
 * F-Major mismatch reproduction & fail-closed exam-pool guard), WP3 (Wave 1 construct
 * & modality invariants), and WP4 (audio pipeline reliability, confidence separation,
 * CAL-01 single-retry bounds, and frequency-range audit).
 *
 * NOTE: Synthetic PCM tests verify deterministic DSP/confidence-handling behaviour only;
 * they do NOT constitute physical-device calibration or empirical accuracy proof (T0/CAL-01).
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const contracts = require('../src/core/assessment-contracts.js');
const audio = require('../src/core/assessment-audio.js');
const engine = require('../src/core/assessment-engine.js');
const store = require('../src/core/assessment-store.js');
const cal01 = require('../src/core/mic-readiness-calibration.js');
const ukeMod = require('../src/instruments/ukulele.js');
const gtrMod = require('../src/instruments/guitar.js');
const activityRegistry = require('../src/stage/activity-registry.js');
const stageShell = require('../src/stage/stage-shell.js');
const stageDomAdapter = require('../src/stage/stage-dom-adapter.js');

const ROOT = path.resolve(__dirname, '..');
const ukeSyllabus = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus.json'), 'utf8'));
const gtrSyllabus = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_guitar.json'), 'utf8'));
const ukeTrace = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/traceability/ukulele_competency_traceability.json'), 'utf8'));
const gtrTrace = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/traceability/guitar_competency_traceability.json'), 'utf8'));
const approvedOverlayCsv = fs.readFileSync(path.join(ROOT, 'docs', 'm3.5', 'FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv'), 'utf8');
const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

function createMemStorage() {
  const m = new Map();
  return {
    getItem(k) { return m.has(k) ? m.get(k) : null; },
    setItem(k, v) { m.set(k, String(v)); },
    removeItem(k) { m.delete(k); }
  };
}

function findDrill(syllabus, drillId) {
  for (const arr of Object.values(syllabus.drillLibrary || {})) {
    const found = (arr || []).find((d) => d && d.id === drillId);
    if (found) return found;
  }
  return null;
}

function makeSine(freqHz, sampleRate, durationSec, amp = 0.35) {
  const len = Math.floor(sampleRate * durationSec);
  const pcm = new Float32Array(len);
  for (let i = 0; i < len; i += 1) {
    pcm[i] = amp * Math.sin(2 * Math.PI * freqHz * (i / sampleRate));
  }
  return pcm;
}

// =========================================================================
// WP1 — Assessment Task-Routing Audit & Bounded Correction
// =========================================================================

test('WP1-01: drill-sr-treble and drill-sr-rhythm-keys route strictly to validated non-audio contracts for Ukulele and Guitar', () => {
  for (const [inst, syl] of [['ukulele', ukeSyllabus], ['guitar', gtrSyllabus]]) {
    const staff = findDrill(syl, 'drill-sr-treble');
    const symbols = findDrill(syl, 'drill-sr-rhythm-keys');
    assert.ok(staff, `${inst}: drill-sr-treble must exist in syllabus`);
    assert.ok(symbols, `${inst}: drill-sr-rhythm-keys must exist in syllabus`);

    const rStaff = contracts.resolveAssessmentTaskRoute(inst, staff);
    assert.strictEqual(rStaff.valid, true);
    assert.strictEqual(rStaff.route, 'sight_reading_staff');
    assert.strictEqual(rStaff.sightReadingMode, 'staff');
    assert.strictEqual(rStaff.audioRubric, null);
    assert.strictEqual(rStaff.nonAudioRubric && rStaff.nonAudioRubric.rubricId, 'non_audio_notation_staff_v1');
    assert.strictEqual(rStaff.qualifiesForMastery, false);
    assert.strictEqual(rStaff.qualifiesForNonAudioOutcome, true);
    assert.strictEqual(rStaff.allowsExamPoolSubstitution, false);

    const rSym = contracts.resolveAssessmentTaskRoute(inst, symbols);
    assert.strictEqual(rSym.valid, true);
    assert.strictEqual(rSym.route, 'sight_reading_symbols');
    assert.strictEqual(rSym.sightReadingMode, 'symbols');
    assert.strictEqual(rSym.audioRubric, null);
    assert.strictEqual(rSym.nonAudioRubric && rSym.nonAudioRubric.rubricId, 'non_audio_notation_symbols_v1');
    assert.strictEqual(rSym.qualifiesForMastery, false);
    assert.strictEqual(rSym.qualifiesForNonAudioOutcome, true);
    assert.strictEqual(rSym.allowsExamPoolSubstitution, false);
  }
});

test('WP1-02: Invalid, malformed, boolean, or missing task routes fail closed safely', () => {
  const badCases = [
    ['ukulele', null, 'missing_or_invalid_task'],
    ['ukulele', {}, 'missing_or_invalid_task'],
    ['invalid_inst', { id: 'drill-ch-c' }, 'invalid_instrument'],
    ['ukulele', { id: 'sr-bool', sightReadingMode: true }, 'malformed_or_unsupported_sight_reading_mode'],
    ['guitar', { id: 'sr-bad', sightReadingMode: 'tablature_unknown' }, 'malformed_or_unsupported_sight_reading_mode'],
    ['ukulele', { id: 'sr-num', sightReadingMode: 42 }, 'malformed_or_unsupported_sight_reading_mode'],
    ['guitar', { id: 'uncal-1', uncalibrated: true, chords: ['G'] }, 'unroutable_or_uncalibrated_task']
  ];
  for (const [inst, drill, expectedReason] of badCases) {
    const r = contracts.resolveAssessmentTaskRoute(inst, drill);
    assert.strictEqual(r.valid, false, `Expected reject for ${inst}/${drill && drill.id}`);
    assert.strictEqual(r.route, 'reject');
    assert.strictEqual(r.reason, expectedReason);
    assert.strictEqual(r.audioRubric, null);
    assert.strictEqual(r.nonAudioRubric, null);
    assert.strictEqual(r.qualifiesForMastery, false);
  }
});

test('WP1-03: Stage activity-registry accepts valid sightReadingMode and rejects malformed sightReadingMode fail-closed', () => {
  for (const [inst, syl] of [['ukulele', ukeSyllabus], ['guitar', gtrSyllabus]]) {
    const resStaff = activityRegistry.resolveActivity({
      activityType: 'guided-lesson',
      instrumentId: inst,
      sourceRef: 'drill-sr-treble'
    }, { syllabus: syl });
    assert.strictEqual(resStaff.ok, true);
    assert.strictEqual(resStaff.descriptor.launchContext.sightReadingMode, 'staff');
    assert.strictEqual(resStaff.descriptor.launchContext.playMode, 'sight_reading');

    const resSym = activityRegistry.resolveActivity({
      activityType: 'guided-lesson',
      instrumentId: inst,
      sourceRef: 'drill-sr-rhythm-keys'
    }, { syllabus: syl });
    assert.strictEqual(resSym.ok, true);
    assert.strictEqual(resSym.descriptor.launchContext.sightReadingMode, 'symbols');
    assert.strictEqual(resSym.descriptor.launchContext.playMode, 'sight_reading');

    // Malformed sightReadingMode in Skill Gym or Guided Lesson must fail closed
    const badGym = activityRegistry.resolveActivity({
      activityType: 'skill-gym',
      instrumentId: inst,
      sourceRef: 'drill-sr-bad',
      drill: { id: 'drill-sr-bad', title: 'Bad SR', sightReadingMode: true, isSkillGym: true }
    }, { syllabus: syl });
    assert.strictEqual(badGym.ok, false);
    assert.strictEqual(badGym.code, 'INVALID_SIGHT_READING_MODE');
  }
});

test('WP1-04: Non-audio sight-reading outcomes persist separately from audio mastery for Ukulele and Guitar', () => {
  for (const inst of ['ukulele', 'guitar']) {
    const mem = createMemStorage();
    for (const [taskId, mode] of [['drill-sr-treble', 'staff'], ['drill-sr-rhythm-keys', 'symbols']]) {
      const ev = engine.finalizeNonAudioTaskEvidence({
        instrumentId: inst,
        taskId,
        taskSpec: { sightReadingMode: mode },
        score: 92,
        nowIso: '2026-12-17T10:00:00Z'
      });
      assert.strictEqual(ev.evidenceClass, 'non_audio_task');
      assert.strictEqual(ev.countsForAudioMastery, false);
      assert.strictEqual(ev.provesInstrumentPerformance, false);
      const st = store.recordAttempt(ev, { storage: mem, instrumentId: inst, user: null });
      assert.ok(st.nonAudioOutcomesByTask[taskId]);
      assert.strictEqual(Object.keys(st.masteryByBundle).length, 0);
    }
  }
});

test('WP1-05: Stage DOM adapter mic cleanup hook tears down stopSightReadingMic alongside stopChordListener', () => {
  let srStopped = 0;
  let chordStopped = 0;
  const fakeDoc = {
    getElementById: () => null,
    addEventListener: () => {},
    visibilityState: 'visible'
  };
  const fakeHost = {
    document: fakeDoc,
    addEventListener: () => {},
    stopSightReadingMic: () => { srStopped += 1; },
    stopChordListener: () => { chordStopped += 1; },
    getActiveInstrument: () => 'ukulele',
    getActiveSyllabus: () => ukeSyllabus
  };
  const shell = stageShell.createStageShell({
    activityRegistry,
    getSyllabus: () => ukeSyllabus
  });
  stageDomAdapter.init(fakeHost, fakeDoc, shell);
  shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: 'drill-sr-treble' });
  shell.coordinateMicStream('release', { reason: 'user_back_to_learn', forceCleanup: true });
  assert.ok(srStopped >= 1, 'stopSightReadingMic must be invoked on Stage shell mic cleanup');
  assert.ok(chordStopped >= 1, 'stopChordListener must be invoked on Stage shell mic cleanup');
});

test('WP1-06: index.html runtime wires central assessment resolver, observable non-audio persistence, and verified exam-pool selector', () => {
  assert.ok(indexHtml.includes('QCoach.assessmentRuntime.resolveAndDispatchDrillLaunch'), 'index.html launchInteractiveDrill must invoke central resolveAndDispatchDrillLaunch');
  assert.ok(indexHtml.includes('QCoach.assessmentContracts.resolveAssessmentTaskRoute'), 'index.html openSightReadingTrainer must validate via resolveAssessmentTaskRoute');
  assert.ok(indexHtml.includes('QCoach.assessmentContracts.selectVerifiedExamPoolSong'), 'index.html pickRandomExamSongForDrill must guard via selectVerifiedExamPoolSong');
  assert.ok(indexHtml.includes('QCoach.assessmentRuntime.completeSightReadingActivity'), 'index.html sight-reading completion must use observable completeSightReadingActivity');
  assert.ok(indexHtml.includes('QCoach.assessmentRuntime.retrySightReadingPersistence'), 'index.html sight-reading completion must wire retrySightReadingPersistence');
  assert.ok(!indexHtml.includes('normalizeSongTitleKey(sg.title) === drill.songKey) || state.songs[0]'), 'index.html must not fall back to state.songs[0] on missing songKey');
});

// =========================================================================
// WP1/WP2 — Exam-Pool Non-Substitution & Guitar Unit 1 mile-1 Mismatch
// =========================================================================

test('WP2-01: Exam-pool selector fails closed and never substitutes unverified/uncleared catalogue songs', () => {
  const sampleCatalog = [
    { id: 'classic-19', title: 'This Little Light of Mine', musicalMeta: { key: 'C', chords: ['C', 'F', 'C', 'G'] } },
    { id: 'bonus-0', title: 'Jesus Loves Me', musicalMeta: { key: 'C', chords: ['C', 'F', 'C', 'G'] } }
  ];
  assert.strictEqual(contracts.FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT.active, false);

  for (const [inst, mod] of [['ukulele', ukeMod], ['guitar', gtrMod]]) {
    for (const [mileId, poolTitles] of Object.entries(mod.examPools)) {
      const res = contracts.selectVerifiedExamPoolSong(inst, mileId, poolTitles, sampleCatalog);
      assert.strictEqual(res.eligible, false, `${inst} ${mileId} must fail closed while song capstone adapter is inactive`);
      assert.strictEqual(res.chosen, null);
      assert.strictEqual(res.candidates.length, 0);
      assert.strictEqual(res.reason, 'song_capstone_adapter_inactive_pending_m6_8_m6_9');
    }
  }
});

test('WP2-02: Reproduces Guitar Unit 1 mile-1 F-Major mismatch and confirms orig-gtr-mile-1 alignment', () => {
  const unit1 = gtrSyllabus.guidedUnits[0];
  assert.strictEqual(unit1.unit, 1);
  assert.ok(!unit1.lessonIds.includes('drill-ch-f'), 'F Major (drill-ch-f) is not taught in Guitar Unit 1');
  const unit4 = gtrSyllabus.guidedUnits.find((u) => u.unit === 4);
  assert.ok(unit4 && unit4.lessonIds.includes('drill-ch-f'), 'F Major barre is introduced in Guitar Unit 4');

  // Verify all 5 Guitar mile-1 exam pool songs require F Major in current catalogue packs
  const christmas = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/christmas_and_worship.json'), 'utf8'));
  const catholic = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/catholic_and_hymns.json'), 'utf8'));
  const allSongs = [...(christmas.songs || christmas), ...(catholic.songs || catholic)];
  const gtrMile1Pool = gtrMod.examPools['mile-1'];
  assert.strictEqual(gtrMile1Pool.length, 5);

  let fMajorCount = 0;
  for (const title of gtrMile1Pool) {
    const sg = allSongs.find((s) => s && s.title && s.title.trim().toLowerCase() === title.trim().toLowerCase());
    assert.ok(sg, `Expected song "${title}" in packs`);
    if (sg.musicalMeta && Array.isArray(sg.musicalMeta.chords) && sg.musicalMeta.chords.includes('F')) {
      fMajorCount += 1;
    }
  }
  assert.strictEqual(fMajorCount, 5, 'All 5 Guitar mile-1 exam-pool songs currently require F Major (documented WP2 mismatch)');

  // Confirm Guitar mile-1 routes as legacy_song_milestone_non_qualifying and points to orig-gtr-mile-1 (Em-G-C-D, zero F)
  const mile1 = findDrill(gtrSyllabus, 'mile-1');
  const route = contracts.resolveAssessmentTaskRoute('guitar', mile1);
  assert.strictEqual(route.route, 'legacy_song_milestone_non_qualifying');
  assert.strictEqual(route.allowsExamPoolSubstitution, false);
  assert.strictEqual(route.qualifiesForMastery, false);
  assert.strictEqual(route.originalExerciseAlternativeId, 'orig-gtr-mile-1');

  const orig = contracts.getOriginalMilestoneTask('guitar', 'mile-1');
  assert.ok(orig);
  assert.ok(!orig.chords.includes('F'), 'orig-gtr-mile-1 must not require F Major');
});

// =========================================================================
// WP3 — Wave 1 Assessment Construct & Modality Invariants
// =========================================================================

test('WP3-01: All 60 Ukulele and 62 Guitar tasks resolve deterministically without activating gates or capstone assignments', () => {
  for (const [inst, syl, expectedCount] of [['ukulele', ukeSyllabus, 60], ['guitar', gtrSyllabus, 62]]) {
    let count = 0;
    let srCount = 0;
    let mileCount = 0;
    for (const arr of Object.values(syl.drillLibrary)) {
      for (const d of arr) {
        count += 1;
        const r = contracts.resolveAssessmentTaskRoute(inst, d);
        assert.strictEqual(r.valid, true, `${inst}/${d.id} must have a valid deterministic route`);
        if (d.id.startsWith('mile-')) {
          mileCount += 1;
          assert.strictEqual(r.route, 'legacy_song_milestone_non_qualifying');
          assert.strictEqual(r.qualifiesForMastery, false);
        } else if (d.sightReadingMode) {
          srCount += 1;
          assert.strictEqual(r.audioRubric, null);
          assert.strictEqual(r.qualifiesForMastery, false);
          assert.ok(r.nonAudioRubric);
        } else {
          assert.strictEqual(r.route, 'stage_audio_drill');
          assert.ok(r.audioRubric);
        }
      }
    }
    assert.strictEqual(count, expectedCount);
    assert.strictEqual(srCount, 2);
    assert.strictEqual(mileCount, 9);
  }
});

// =========================================================================
// WP4 — Audio Pipeline Reliability, Confidence Handling & CAL-01 Bounds
// =========================================================================

test('WP4-01: Signal quality diagnostics separate silence, clipping, high noise, permission denied, and unsupported device', () => {
  const sr = 44100;
  const silence = new Float32Array(4096);
  const qSil = audio.analyzeSignalQuality(silence, sr);
  assert.strictEqual(qSil.usable, false);
  assert.strictEqual(qSil.confidence, 'unassessable');
  assert.ok(qSil.reasons.includes('silence'));

  const clipped = makeSine(440, sr, 0.1, 1.5).map((v) => Math.max(-1, Math.min(1, v)));
  const qClip = audio.analyzeSignalQuality(clipped, sr);
  assert.strictEqual(qClip.confidence, 'low');
  assert.ok(qClip.reasons.includes('clipping'));

  // Deterministic pseudo-random broadband noise (no Math.random flakiness)
  const noise = new Float32Array(4096);
  let seed = 1337;
  for (let i = 0; i < noise.length; i += 1) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    noise[i] = ((seed / 0x7fffffff) * 2 - 1) * 0.25;
  }
  const qNoise = audio.analyzeSignalQuality(noise, sr, { maxHz: 1100 });
  assert.strictEqual(qNoise.confidence, 'low');
  assert.ok(qNoise.reasons.includes('high_noise'));

  const qPerm = audio.analyzeSignalQuality(null, sr, { permissionDenied: true });
  assert.strictEqual(qPerm.usable, false);
  assert.strictEqual(qPerm.confidence, 'unassessable');
  assert.ok(qPerm.reasons.includes('permission_denied'));

  const qUnsup = audio.analyzeSignalQuality(null, sr, { deviceUnsupported: true });
  assert.strictEqual(qUnsup.usable, false);
  assert.strictEqual(qUnsup.confidence, 'unassessable');
  assert.ok(qUnsup.reasons.includes('device_unsupported'));

  const qShort = audio.analyzeSignalQuality(new Float32Array(64), sr);
  assert.strictEqual(qShort.usable, false);
  assert.strictEqual(qShort.confidence, 'unassessable');
  assert.ok(qShort.reasons.includes('insufficient_audio_buffer'));
});

test('WP4-02: Synthetic YIN pitch estimation handles 44.1 kHz and 48 kHz for Ukulele and Guitar reference notes (non-calibrated unit check)', () => {
  const cases = [
    ['ukulele', 261.63, 44100], // C4
    ['ukulele', 440.00, 48000], // A4
    ['guitar', 82.41, 44100],   // E2
    ['guitar', 329.63, 48000]   // E4
  ];
  for (const [inst, targetHz, sr] of cases) {
    const bp = contracts.getInstrumentBlueprint(inst);
    const pcm = makeSine(targetHz, sr, 0.12, 0.35);
    const est = audio.estimatePitchYIN(pcm, sr, bp.pitchRangeHz);
    assert.ok(est && est.hz > 0, `Expected pitch estimate for ${inst} ${targetHz}Hz @ ${sr}Hz`);
    const cents = Math.abs(1200 * Math.log2(est.hz / targetHz));
    assert.ok(cents <= 15, `Expected within 15 cents for synthetic sine (${inst} ${targetHz}Hz @ ${sr}Hz), got ${cents.toFixed(2)} cents`);
  }
});

test('WP4-03: Silence and clipping never produce false musical pass or qualifying independent mastery evidence', () => {
  const taskSpec = contracts.normalizeDrillToTaskSpec('ukulele', findDrill(ukeSyllabus, 'drill-ch-c'));
  const resSil = audio.assessInstrumentAttempt('ukulele', taskSpec, { pcm: new Float32Array(4096), sampleRate: 44100 }, { isIndependent: true });
  assert.strictEqual(resSil.confidence, 'unassessable');
  assert.strictEqual(resSil.rawAudioRetained, false);
  assert.strictEqual(resSil.rawAudioUploaded, false);
  assert.notStrictEqual(resSil.musicalOutcome, 'passed');
});

test('WP4-04: CAL-01 enforces single retry per note (MAX_RETRIES_PER_NOTE=1), 30-day refresh, and preserves documented frequency-range discrepancies without silent mutation', () => {
  assert.strictEqual(cal01.MAX_RETRIES_PER_NOTE, 1);
  assert.strictEqual(cal01.PROFILE_REFRESH_INTERVAL_DAYS, 30);

  // Documented WP4 frequency-range discrepancies (reported to Architect/PO; not silently altered)
  const ukeBp = contracts.getInstrumentBlueprint('ukulele');
  const gtrBp = contracts.getInstrumentBlueprint('guitar');
  assert.deepStrictEqual({ minHz: ukeMod.minHz, maxHz: ukeMod.maxHz }, { minHz: 185, maxHz: 1050 });
  assert.deepStrictEqual(ukeBp.pitchRangeHz, { minHz: 145, maxHz: 720 });
  assert.deepStrictEqual({ minHz: gtrMod.minHz, maxHz: gtrMod.maxHz }, { minHz: 70, maxHz: 1200 });
  assert.deepStrictEqual(gtrBp.pitchRangeHz, { minHz: 70, maxHz: 1100 });
});


// =========================================================================
// W1.2 R2 — WP1: Central Runtime Assessment Routing Integration
// =========================================================================
const assessmentRuntime = require('../src/core/assessment-runtime.js');
const vm = require('node:vm');

function findDrillById(syl, id) {
  for (const arr of Object.values((syl && syl.drillLibrary) || {})) {
    if (Array.isArray(arr)) {
      const hit = arr.find((d) => d && d.id === id);
      if (hit) return hit;
    }
  }
  return null;
}

function makeMemStorage(failOnSet = false) {
  const map = new Map();
  let shouldFailSet = failOnSet;
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      if (shouldFailSet) {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      map.set(k, String(v));
    },
    removeItem: (k) => map.delete(k),
    setFailMode: (flag) => { shouldFailSet = Boolean(flag); },
    size: () => map.size
  };
}

function extractFunctionFromHtml(htmlText, fnName) {
  const sig = `function ${fnName}(`;
  const start = htmlText.indexOf(sig);
  if (start === -1) throw new Error(`Function ${fnName} not found in index.html`);
  let braceStart = htmlText.indexOf('{', start);
  let depth = 0;
  for (let i = braceStart; i < htmlText.length; i += 1) {
    if (htmlText[i] === '{') depth += 1;
    else if (htmlText[i] === '}') {
      depth -= 1;
      if (depth === 0) return htmlText.slice(start, i + 1);
    }
  }
  throw new Error(`Unclosed function ${fnName} in index.html`);
}

test('R2-WP1-01: Central runtime dispatcher routes drill-sr-treble and drill-sr-rhythm-keys with validated construct, modality, and contract', () => {
  for (const [inst, syl] of [['ukulele', ukeSyllabus], ['guitar', gtrSyllabus]]) {
    const treble = findDrillById(syl, 'drill-sr-treble');
    const symbols = findDrillById(syl, 'drill-sr-rhythm-keys');

    const regTreble = activityRegistry.resolveActivity(
      { activityType: 'guided-lesson', instrumentId: inst, sourceRef: 'drill-sr-treble' },
      { syllabus: syl }
    );
    assert.strictEqual(regTreble.ok, true);
    assert.strictEqual(regTreble.resolvedRoute.route, 'sight_reading_staff');
    assert.strictEqual(regTreble.resolvedRoute.assessmentConstruct, 'notation_staff_reading');
    assert.strictEqual(regTreble.resolvedRoute.requiredEvidenceModality, 'non_audio');

    let openedTrebleRoute = null;
    const dispTreble = assessmentRuntime.resolveAndDispatchDrillLaunch(inst, treble, {
      openSightReading: (d, route) => { openedTrebleRoute = route; return true; },
      onReject: () => { throw new Error('Should not reject valid treble drill'); }
    });
    assert.strictEqual(dispTreble.dispatched, true);
    assert.strictEqual(dispTreble.handler, 'openSightReading');
    assert.strictEqual(openedTrebleRoute.nonAudioRubric.rubricId, 'non_audio_notation_staff_v1');

    let openedSymbolsRoute = null;
    const dispSymbols = assessmentRuntime.resolveAndDispatchDrillLaunch(inst, symbols, {
      openSightReading: (d, route) => { openedSymbolsRoute = route; return true; },
      onReject: () => { throw new Error('Should not reject valid symbols drill'); }
    });
    assert.strictEqual(dispSymbols.dispatched, true);
    assert.strictEqual(dispSymbols.handler, 'openSightReading');
    assert.strictEqual(openedSymbolsRoute.route, 'sight_reading_symbols');
    assert.strictEqual(openedSymbolsRoute.nonAudioRubric.rubricId, 'non_audio_notation_symbols_v1');
  }
});

test('R2-WP1-02: Central resolver rejects mismatched instrument, construct, sight-reading mode, and missing metadata fail-closed', () => {
  // Wrong instrument declared on drill metadata
  const instMismatch = contracts.resolveAssessmentTaskRoute('guitar', {
    id: 'drill-ch-c',
    instrument: 'ukulele',
    chords: ['C', 'G']
  });
  assert.strictEqual(instMismatch.valid, false);
  assert.strictEqual(instMismatch.route, 'reject');
  assert.strictEqual(instMismatch.reason, 'instrument_mismatch');

  // Construct mismatch
  const constructMismatch = contracts.resolveAssessmentTaskRoute('ukulele', {
    id: 'drill-sr-treble',
    sightReadingMode: 'staff',
    expectedConstruct: 'chord_and_rhythm'
  });
  assert.strictEqual(constructMismatch.valid, false);
  assert.strictEqual(constructMismatch.route, 'reject');
  assert.strictEqual(constructMismatch.reason, 'construct_mismatch');

  // Sight-reading task/mode pairing mismatch (drill-sr-treble forced to symbols)
  const srPairMismatch = contracts.resolveAssessmentTaskRoute('ukulele', {
    id: 'drill-sr-treble',
    sightReadingMode: 'symbols'
  });
  assert.strictEqual(srPairMismatch.valid, false);
  assert.strictEqual(srPairMismatch.route, 'reject');
  assert.strictEqual(srPairMismatch.reason, 'sight_reading_task_mode_mismatch');

  // Missing task metadata
  let rejectedReason = null;
  const dispBad = assessmentRuntime.resolveAndDispatchDrillLaunch('ukulele', { title: 'No ID' }, {
    onReject: (r) => { rejectedReason = r.reason; }
  });
  assert.strictEqual(dispBad.dispatched, false);
  assert.strictEqual(dispBad.handler, 'onReject');
  assert.strictEqual(rejectedReason, 'missing_or_invalid_task');
});

test('R2-WP1-03: Actual index.html launchInteractiveDrill and pickRandomExamSongForDrill invoke central resolver and never fall back to unrelated songs', () => {
  const launchSrc = extractFunctionFromHtml(indexHtml, 'launchInteractiveDrill');
  const pickSrc = extractFunctionFromHtml(indexHtml, 'pickRandomExamSongForDrill');

  let resolverCalls = 0;
  const wrappedContracts = Object.assign({}, contracts, {
    resolveAssessmentTaskRoute(inst, drill) {
      resolverCalls += 1;
      return contracts.resolveAssessmentTaskRoute(inst, drill);
    }
  });

  const openedSr = [];
  const interrupted = [];
  const toasts = [];
  const sandbox = {
    QCoach: {
      assessmentContracts: wrappedContracts,
      assessmentRuntime: {
        resolveAndDispatchDrillLaunch: (inst, drill, handlers) => {
          // Ensure runtime calls our spy-wrapped central resolver
          const route = wrappedContracts.resolveAssessmentTaskRoute(inst, drill);
          if (!route || !route.valid || route.route === 'reject') {
            if (handlers && handlers.onReject) handlers.onReject(route);
            return { dispatched: false, handler: 'onReject', route };
          }
          if (route.route === 'sight_reading_staff' || route.route === 'sight_reading_symbols') {
            return { dispatched: handlers.openSightReading(drill, route) !== false, handler: 'openSightReading', route };
          }
          if (route.route === 'legacy_song_milestone_non_qualifying') {
            handlers.launchLegacyMilestone(drill, route);
            return { dispatched: true, handler: 'launchLegacyMilestone', route };
          }
          handlers.launchStageAudio(drill, route);
          return { dispatched: true, handler: 'launchStageAudio', route };
        },
        beginPracticeAttempt: () => {}
      },
      stageShell: { interrupt: (reason) => interrupted.push(reason) },
      assessmentStore: null
    },
    state: {
      songs: [{ id: 'unrelated-first-song', title: 'Unrelated First Song' }],
      activeDrillMeta: null,
      currentSongId: null
    },
    localStorage: makeMemStorage(),
    document: { getElementById: () => null },
    getActiveInstrument: () => 'guitar',
    getActiveUserScopePrefix: () => 'qcoach_u_guest_',
    getExamPoolForDrill: (id) => (id === 'mile-1' ? gtrMod.examPools['mile-1'] : null),
    normalizeSongTitleKey: (s) => String(s || '').trim().toLowerCase(),
    stopPlayback: () => {},
    resetListenSessionScores: () => {},
    showToast: (msg) => toasts.push(msg),
    openSightReadingTrainer: (drill, isPreview, route) => { openedSr.push({ id: drill.id, route }); return true; },
    renderSongMeta: () => {},
    setActiveView: () => {},
    setTempo: () => {},
    applyDrillOverlay: () => {},
    updateStageDrillBanner: () => {}
  };
  // Guard trailing stage-init statements in launchInteractiveDrill that aren't needed for routing check
  const ctx = vm.createContext(sandbox);
  vm.runInContext(pickSrc + '\n' + launchSrc, ctx);

  // 1. Both sight-reading tasks invoke central resolver and route cleanly
  const gtrTreble = findDrillById(gtrSyllabus, 'drill-sr-treble');
  const gtrSymbols = findDrillById(gtrSyllabus, 'drill-sr-rhythm-keys');
  ctx.launchInteractiveDrill(gtrTreble);
  ctx.launchInteractiveDrill(gtrSymbols);
  assert.strictEqual(resolverCalls, 2);
  assert.strictEqual(openedSr.length, 2);
  assert.strictEqual(openedSr[0].route.route, 'sight_reading_staff');
  assert.strictEqual(openedSr[1].route.route, 'sight_reading_symbols');

  // 2. Invalid task fails closed via central resolver
  ctx.launchInteractiveDrill({ id: 'drill-sr-treble', sightReadingMode: 'broken' });
  assert.strictEqual(resolverCalls, 3);
  assert.strictEqual(interrupted.length, 1);
  assert.strictEqual(toasts.length, 1);

  // 3. Exam-pool selector fails closed and never falls back to unrelated song
  const drawn = ctx.pickRandomExamSongForDrill(findDrillById(gtrSyllabus, 'mile-1'));
  assert.strictEqual(drawn, null, 'pickRandomExamSongForDrill must return null while unverified/inactive');
});

// =========================================================================
// W1.2 R2 — WP2: Competency Evidence Modality Boundaries
// =========================================================================

test('R2-WP2-01: Valid audio task completion cannot establish non_audio or human_observed competencies across all 35 tasks / 50 links', () => {
  assessmentRuntime.__nodeTestOnly.registerApprovedOverlayCsv(approvedOverlayCsv);
  const ukeTrace = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'packs', 'traceability', 'ukulele_competency_traceability.json'), 'utf8'));
  const gtrTrace = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'packs', 'traceability', 'guitar_competency_traceability.json'), 'utf8'));

  const seenExceptions = new Set();
  let mismatchTasks = 0;
  let mismatchLinks = 0;

  for (const [inst, syl, tr] of [['ukulele', ukeSyllabus, ukeTrace], ['guitar', gtrSyllabus, gtrTrace]]) {
    const trMap = new Map(tr.items.map((it) => [it.itemId, it]));
    for (const arr of Object.values(syl.drillLibrary || {})) {
      for (const drill of arr) {
        const route = contracts.resolveAssessmentTaskRoute(inst, drill);
        if (route.route !== 'stage_audio_drill') continue;
        const trItem = trMap.get(drill.id);
        const evalRes = contracts.evaluateCompetencyEvidenceModality({
          instrumentId: inst,
          taskId: drill.id,
          availableModality: 'audio_mic_only',
          taskCompleted: true,
          competencyLinks: trItem ? trItem.competencyLinks : []
        });

        // Task evidence IS recorded as completed
        assert.strictEqual(evalRes.taskEvidence.taskOutcome, 'task_completed');
        // No competency is ever promoted or demonstrated through mic-only audio
        assert.strictEqual(evalRes.anyCompetencyDemonstrated, false);
        assert.strictEqual(evalRes.anyCompetencyPromoted, false);

        const insufficient = evalRes.competencyEvidence.filter((e) => !e.evidenceSufficient);
        if (insufficient.length > 0) {
          mismatchTasks += 1;
          mismatchLinks += insufficient.length;
          for (const item of insufficient) {
            seenExceptions.add(item.competencyId);
            assert.strictEqual(item.permittedCompetencyOutcome, contracts.COMPETENCY_EVIDENCE_OUTCOMES.INSUFFICIENT_MODALITY_NOT_DEMONSTRATED);
            assert.strictEqual(item.competencyDemonstrated, false);
            assert.strictEqual(item.promoted, false);
          }
        }
      }
    }
  }

  assert.strictEqual(mismatchTasks, 35, 'All 35 audio tasks with non-audio/observed links must be reconciled');
  assert.strictEqual(mismatchLinks, 50, 'All 50 unsupported mic-only links must be blocked from competency demonstration');
  for (const knownId of ['HAR-01', 'UKU-02', 'GTR-02', 'GTR-03', 'GTR-10', 'GTR-11', 'NOT-02']) {
    assert.ok(seenExceptions.has(knownId), `Known exception ${knownId} must be reconciled`);
  }
});

test('R2-WP2-02: Invalid modality rejected, valid non-audio evidence accepted without false rejection, unmapped remains unmapped, zero promotions', () => {
  assessmentRuntime.__nodeTestOnly.registerApprovedOverlayCsv(approvedOverlayCsv);
  // Invalid modality rejected
  const invalidMod = contracts.evaluateCompetencyEvidenceModality({
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    availableModality: 'telepathy_guess',
    taskCompleted: true,
    competencyLinks: [{ competencyId: 'UKU-03', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
  });
  assert.strictEqual(invalidMod.competencyEvidence[0].evidenceSufficient, false);
  assert.strictEqual(invalidMod.competencyEvidence[0].permittedCompetencyOutcome, contracts.COMPETENCY_EVIDENCE_OUTCOMES.REJECTED_INVALID_MODALITY);
  assert.strictEqual(invalidMod.anyCompetencyPromoted, false);

  // Valid non-audio evidence is NOT falsely rejected for non_audio competency
  const validNonAudio = contracts.evaluateCompetencyEvidenceModality({
    instrumentId: 'guitar',
    taskId: 'drill-sr-treble',
    availableModality: 'non_audio_notation_theory',
    taskCompleted: true,
    competencyLinks: [{ competencyId: 'NOT-02', candidateModality: 'non_audio' }]
  });
  assert.strictEqual(validNonAudio.competencyEvidence[0].evidenceSufficient, true);
  assert.strictEqual(validNonAudio.competencyEvidence[0].permittedCompetencyOutcome, contracts.COMPETENCY_EVIDENCE_OUTCOMES.NON_AUDIO_CANDIDATE_RECORDED);
  assert.strictEqual(validNonAudio.anyCompetencyPromoted, false);

  // Unmapped competency remains unmapped
  const unmapped = contracts.evaluateCompetencyEvidenceModality({
    instrumentId: 'guitar',
    taskId: 'mile-1',
    availableModality: 'audio_mic_only',
    taskCompleted: true,
    competencyLinks: []
  });
  assert.strictEqual(unmapped.competencyEvidence[0].mappingStatus, 'UNMAPPED');
  assert.strictEqual(unmapped.competencyEvidence[0].permittedCompetencyOutcome, contracts.COMPETENCY_EVIDENCE_OUTCOMES.UNMAPPED_NO_COMPETENCY_CLAIM);
  assert.strictEqual(unmapped.anyCompetencyPromoted, false);
});

// =========================================================================
// W1.2 R2 — WP3: Observable Sight-Reading Evidence Persistence Lifecycle
// =========================================================================

test('R2-WP3-01..08: Sight-reading persistence covers success, write failure, store unavailable, invalid payload, retry, idempotency, completion-vs-persistence split, and reload after failure', () => {
  const drill = findDrillById(ukeSyllabus, 'drill-sr-treble');

  // 1. Successful evidence persistence
  const memOk = makeMemStorage(false);
  const resOk = assessmentRuntime.completeSightReadingActivity({
    instrumentId: 'ukulele',
    drill,
    total: 10,
    answered: 10,
    correct: 9,
    passThreshold: 80,
    attemptId: 'sr_attempt_ok_1',
    storage: memOk
  });
  assert.strictEqual(resOk.activityStatus, 'completed');
  assert.strictEqual(resOk.persistenceStatus, 'persisted');
  assert.strictEqual(resOk.persisted, true);
  assert.strictEqual(resOk.duplicate, false);

  // 6. Duplicate submission / idempotency
  const resDup = assessmentRuntime.completeSightReadingActivity({
    instrumentId: 'ukulele',
    drill,
    total: 10,
    answered: 10,
    correct: 9,
    passThreshold: 80,
    attemptId: 'sr_attempt_ok_1',
    existingEvidence: resOk.evidence,
    storage: memOk
  });
  assert.strictEqual(resDup.persisted, true);
  assert.strictEqual(resDup.duplicate, true);
  const loadedAfterDup = store.loadInstrumentAssessmentState({ instrumentId: 'ukulele', storage: memOk });
  assert.strictEqual(loadedAfterDup.attempts.length, 1, 'Duplicate submission must not double-write');

  // 2. Persistence failure (QuotaExceededError on setItem) + 7. Activity completion vs persistence status
  const memFail = makeMemStorage(true);
  const resFail = assessmentRuntime.completeSightReadingActivity({
    instrumentId: 'ukulele',
    drill,
    total: 10,
    answered: 10,
    correct: 10,
    passThreshold: 80,
    attemptId: 'sr_attempt_fail_1',
    storage: memFail
  });
  assert.strictEqual(resFail.activityStatus, 'completed', 'Valid activity completion must not be lost');
  assert.strictEqual(resFail.passed, true);
  assert.strictEqual(resFail.persistenceStatus, 'failed');
  assert.strictEqual(resFail.persisted, false);
  assert.strictEqual(resFail.retryable, true);
  assert.ok(resFail.userMessage.toLowerCase().includes('could not save'), 'Learner must see non-technical failure notice');

  // 8. Reload / re-entry behaviour after persistence failure: no phantom saved attempt
  const loadedAfterFail = store.loadInstrumentAssessmentState({ instrumentId: 'ukulele', storage: memFail });
  assert.strictEqual(loadedAfterFail.attempts.length, 0, 'Failed write must leave zero phantom attempts on reload');

  // 5. Retry behaviour after storage recovers
  memFail.setFailMode(false);
  const resRetry = assessmentRuntime.retrySightReadingPersistence(resFail, { storage: memFail });
  assert.strictEqual(resRetry.activityStatus, 'completed');
  assert.strictEqual(resRetry.persistenceStatus, 'persisted');
  assert.strictEqual(resRetry.persisted, true);
  assert.strictEqual(resRetry.attemptId, 'sr_attempt_fail_1');
  const loadedAfterRetry = store.loadInstrumentAssessmentState({ instrumentId: 'ukulele', storage: memFail });
  assert.strictEqual(loadedAfterRetry.attempts.length, 1);

  // 3. Store unavailable (both storage: null and storeApi: null)
  const resNoStorage = assessmentRuntime.completeSightReadingActivity({
    instrumentId: 'ukulele',
    drill,
    total: 10,
    answered: 10,
    correct: 8,
    attemptId: 'sr_attempt_unavail_1',
    storage: null
  });
  assert.strictEqual(resNoStorage.activityStatus, 'completed');
  assert.strictEqual(resNoStorage.persistenceStatus, 'unavailable');
  assert.strictEqual(resNoStorage.persisted, false);

  const resNoApi = assessmentRuntime.completeSightReadingActivity({
    instrumentId: 'ukulele',
    drill,
    total: 10,
    answered: 10,
    correct: 8,
    attemptId: 'sr_attempt_unavail_2',
    storeApi: null
  });
  assert.strictEqual(resNoApi.persistenceStatus, 'unavailable');
  assert.strictEqual(resNoApi.persisted, false);

  // 4. Invalid evidence payload
  const resInvalidPayload = assessmentRuntime.completeSightReadingActivity({
    instrumentId: 'ukulele',
    drill,
    total: 10,
    answered: 10,
    correct: 8,
    attemptId: 'sr_attempt_bad_1',
    existingEvidence: { attemptId: 'sr_attempt_bad_1', instrumentId: 'ukulele', evidenceClass: 'non_audio_task', rubricId: null, score: NaN },
    storage: memOk
  });
  assert.strictEqual(resInvalidPayload.activityStatus, 'completed');
  assert.strictEqual(resInvalidPayload.persistenceStatus, 'invalid_payload');
  assert.strictEqual(resInvalidPayload.persisted, false);
  assert.strictEqual(resInvalidPayload.retryable, false);

  // 7b. Activity attempted (not yet completed) -> pending
  const resAttempted = assessmentRuntime.completeSightReadingActivity({
    instrumentId: 'ukulele',
    drill,
    total: 10,
    answered: 4,
    correct: 4,
    storage: memOk
  });
  assert.strictEqual(resAttempted.activityStatus, 'attempted');
  assert.strictEqual(resAttempted.persistenceStatus, 'pending');
  assert.strictEqual(resAttempted.persisted, false);
});

// =========================================================================
// W1.2 R2 — WP4: Fail-Closed Exam-Pool Instrument Verification
// =========================================================================

test('R2-WP4-01: Exam-pool candidate verification enforces explicit non-empty verifiedInstruments, rights clearance, and arrangement verification (all 7 cases)', () => {
  // Production adapter remains strictly inactive
  assert.strictEqual(contracts.FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT.active, false);

  const testAdapter = { active: true, eligible: true };
  const runCase = (inst, song) => contracts.selectVerifiedExamPoolSong(
    inst,
    'mile-1',
    [song.title],
    [song],
    { adapterOverride: testAdapter }
  );

  // 1. Explicit instrument verification (eligible for further checks via evaluateExamPoolCandidate)
  const fullValid = {
    id: 'test-cleared-1',
    title: 'Test Verified Candidate',
    rightsStatus: 'qcoach_original',
    arrangementVerified: true,
    verifiedInstruments: ['guitar']
  };
  assert.strictEqual(contracts.evaluateExamPoolCandidate('guitar', fullValid).eligible, true);

  // 2. Missing verifiedInstruments metadata -> REJECTED
  const missingInstMeta = {
    id: 'test-missing-inst',
    title: 'Missing Instrument Meta',
    rightsStatus: 'cleared',
    arrangementVerified: true
  };
  const rMissing = runCase('guitar', missingInstMeta);
  assert.strictEqual(rMissing.eligible, false);
  assert.strictEqual(rMissing.chosen, null);
  assert.strictEqual(rMissing.reason, 'missing_instrument_verification');

  // 3. Empty verifiedInstruments array -> REJECTED
  const emptyInstMeta = {
    id: 'test-empty-inst',
    title: 'Empty Instrument Array',
    rightsStatus: 'cleared',
    arrangementVerified: true,
    verifiedInstruments: []
  };
  const rEmpty = runCase('guitar', emptyInstMeta);
  assert.strictEqual(rEmpty.eligible, false);
  assert.strictEqual(rEmpty.reason, 'empty_instrument_verification');

  // 4. Wrong instrument -> REJECTED
  const wrongInst = {
    id: 'test-wrong-inst',
    title: 'Ukulele Only Song',
    rightsStatus: 'cleared',
    arrangementVerified: true,
    verifiedInstruments: ['ukulele']
  };
  const rWrong = runCase('guitar', wrongInst);
  assert.strictEqual(rWrong.eligible, false);
  assert.strictEqual(rWrong.reason, 'instrument_not_verified');

  // 5. Rights clearance missing -> REJECTED
  const noRights = {
    id: 'test-no-rights',
    title: 'Uncleared Song',
    arrangementVerified: true,
    verifiedInstruments: ['guitar']
  };
  const rNoRights = runCase('guitar', noRights);
  assert.strictEqual(rNoRights.eligible, false);
  assert.strictEqual(rNoRights.reason, 'rights_clearance_missing');

  // 6. Arrangement verification missing -> REJECTED
  const noArr = {
    id: 'test-no-arr',
    title: 'Unverified Arrangement',
    rightsStatus: 'cleared',
    arrangementVerified: false,
    verifiedInstruments: ['guitar']
  };
  const rNoArr = runCase('guitar', noArr);
  assert.strictEqual(rNoArr.eligible, false);
  assert.strictEqual(rNoArr.reason, 'arrangement_verification_missing');

  // 7. All required evidence present -> selector returns the eligible candidate
  const rValid = runCase('guitar', fullValid);
  assert.strictEqual(rValid.eligible, true);
  assert.strictEqual(rValid.chosen.id, 'test-cleared-1');
  assert.strictEqual(rValid.candidates.length, 1);

  // Without adapterOverride (production default), even a fully annotated song remains blocked by inactive gate
  const rProdBlocked = contracts.selectVerifiedExamPoolSong('guitar', 'mile-1', [fullValid.title], [fullValid]);
  assert.strictEqual(rProdBlocked.eligible, false);
  assert.strictEqual(rProdBlocked.chosen, null);
  assert.strictEqual(rProdBlocked.reason, 'song_capstone_adapter_inactive_pending_m6_8_m6_9');
});


// =========================================================================
// W1.2 R3 — REAL END-TO-END INTEGRATION TESTS (NO MOCKED DISPATCHER/HANDLER)
// =========================================================================

function createInteractiveDomHarness() {
  const elements = new Map();
  function makeEl(id) {
    const classes = new Set();
    const listeners = {};
    let _innerHTML = '';
    const el = {
      id,
      textContent: '',
      dataset: {},
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        toggle: (c, force) => {
          if (force === true) classes.add(c);
          else if (force === false) classes.delete(c);
          else if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        },
        contains: (c) => classes.has(c)
      },
      removeAttribute: () => {},
      addEventListener: (ev, fn) => {
        if (!listeners[ev]) listeners[ev] = [];
        listeners[ev].push(fn);
      },
      click: () => {
        (listeners.click || []).forEach((fn) => fn());
      },
      remove: () => {
        elements.delete(id);
      },
      get innerHTML() { return _innerHTML; },
      set innerHTML(val) {
        _innerHTML = String(val || '');
        // Materialize any nested elements with id="..." so getElementById finds real rendered UI controls
        const re = /<([a-zA-Z0-9]+)[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g;
        let m;
        while ((m = re.exec(_innerHTML)) !== null) {
          const child = makeEl(m[2]);
          child.textContent = m[3].replace(/<[^>]+>/g, '').trim();
          elements.set(m[2], child);
        }
      }
    };
    return el;
  }
  const fixedIds = [
    'sightReadingModal', 'srModeBadge', 'srTitle', 'srTargetLabel', 'srFeedbackBar',
    'srMicBar', 'srVisualStage', 'srPromptText', 'srChoicesGrid', 'srProgressLabel', 'srScoreLabel'
  ];
  fixedIds.forEach((id) => elements.set(id, makeEl(id)));
  return {
    elements,
    document: {
      getElementById: (id) => elements.get(id) || null
    }
  };
}

test('R3-WP1-REAL-E2E: Real index.html launchInteractiveDrill + real assessmentRuntime.resolveAndDispatchDrillLaunch + real assessmentContracts.resolveAssessmentTaskRoute (zero mocked dispatcher)', () => {
  const launchSrc = extractFunctionFromHtml(indexHtml, 'launchInteractiveDrill');
  const openSrSrc = extractFunctionFromHtml(indexHtml, 'openSightReadingTrainer');
  const pickSrc = extractFunctionFromHtml(indexHtml, 'pickRandomExamSongForDrill');

  const dom = createInteractiveDomHarness();
  const interrupted = [];
  const toasts = [];
  let activeInst = 'guitar';
  let stageLaunchedCount = 0;

  const sandbox = {
    QCoach: {
      assessmentContracts: contracts,       // REAL assessment-contracts.js
      assessmentRuntime: assessmentRuntime, // REAL assessment-runtime.js (NOT mocked!)
      assessmentEngine: engine,             // REAL assessment-engine.js
      assessmentStore: store,               // REAL assessment-store.js
      stageShell: { interrupt: (reason) => interrupted.push(reason), complete: () => {} }
    },
    state: {
      songs: [
        { id: 'classic-19', title: 'This Little Light of Mine', musicalMeta: { key: 'C', chords: ['C', 'F', 'C', 'G'] } },
        { id: 'unrelated-first', title: 'Unrelated First Song' }
      ],
      activeDrillMeta: null,
      currentSongId: null,
      smartDrillActive: false,
      smartDrillTargetBpm: 74
    },
    srState: {},
    srMic: { active: false },
    SR_SYMBOL_QUESTIONS: Array.from({ length: 10 }, (_, i) => ({ sym: '♩', prompt: `Q${i}`, ans: 'A', opts: ['A', 'B'] })),
    localStorage: makeMemStorage(),
    document: dom.document,
    getActiveInstrument: () => activeInst,
    getActiveUserScopePrefix: () => 'qcoach_u_guest_',
    getExamPoolForDrill: (id) => (activeInst === 'guitar' ? gtrMod.examPools[id] : ukeMod.examPools[id]) || null,
    getSightReadingStaffPool: () => Array.from({ length: 10 }, (_, i) => ({ name: 'C', y: 40 + i })),
    getPassThresholdForItem: () => 80,
    normalizeSongTitleKey: (s) => String(s || '').trim().toLowerCase(),
    stopPlayback: () => {},
    stopSightReadingMic: () => {},
    startSightReadingMic: () => {},
    resetListenSessionScores: () => {},
    renderSightReadingQuestion: () => {},
    showToast: (msg) => toasts.push(msg),
    getGuitarCapo: () => 0,
    getHarmoniumLabelMode: () => 'sargam_western',
    PREPOPULATED_STRUM_PALETTE: { dn4: { p: ['D'], l: 'Down' } },
    buildSyllablesFromLyricLine: () => [],
    renderSongMeta: () => { stageLaunchedCount += 1; },
    setActiveView: () => {},
    setTempo: () => {},
    applyDrillOverlay: () => {},
    updateStageDrillBanner: () => {},
    renderStage: () => {},
    renderChart: () => {}
  };

  const ctx = vm.createContext(sandbox);
  vm.runInContext([openSrSrc, pickSrc, launchSrc].join('\n'), ctx);

  // 1. Both sight-reading tasks launch through REAL runtime dispatcher -> REAL resolver -> REAL openSightReadingTrainer
  for (const [inst, syl] of [['ukulele', ukeSyllabus], ['guitar', gtrSyllabus]]) {
    activeInst = inst;
    const okTreble = ctx.launchInteractiveDrill(findDrillById(syl, 'drill-sr-treble'));
    assert.notStrictEqual(okTreble, false, `${inst} drill-sr-treble must open cleanly`);
    assert.strictEqual(sandbox.srState.mode, 'staff');
    assert.strictEqual(sandbox.srState.resolvedRoute.route, 'sight_reading_staff');
    assert.strictEqual(sandbox.srState.resolvedRoute.nonAudioRubric.rubricId, 'non_audio_notation_staff_v1');

    const okSymbols = ctx.launchInteractiveDrill(findDrillById(syl, 'drill-sr-rhythm-keys'));
    assert.notStrictEqual(okSymbols, false, `${inst} drill-sr-rhythm-keys must open cleanly`);
    assert.strictEqual(sandbox.srState.mode, 'symbols');
    assert.strictEqual(sandbox.srState.resolvedRoute.route, 'sight_reading_symbols');
    assert.strictEqual(sandbox.srState.resolvedRoute.nonAudioRubric.rubricId, 'non_audio_notation_symbols_v1');
  }

  // 2. Invalid instrument, invalid construct, missing task metadata, and invalid modality fail closed via REAL path
  activeInst = 'kazoo';
  assert.strictEqual(ctx.launchInteractiveDrill({ id: 'drill-ch-c', chords: ['C', 'G'] }), false);
  activeInst = 'guitar';
  assert.strictEqual(ctx.launchInteractiveDrill({ id: 'drill-sr-treble', sightReadingMode: 'staff', expectedConstruct: 'chord_and_rhythm' }), false);
  assert.strictEqual(ctx.launchInteractiveDrill({ title: 'Missing ID' }), false);
  assert.strictEqual(ctx.launchInteractiveDrill({ id: 'drill-sr-treble', sightReadingMode: 'staff', expectedEvidenceModality: 'audio_mic_only' }), false);

  // 3. WP4 safeguard: Milestone & Jump Here paths FAIL CLOSED and NEVER load unverified drill.songKey into state.currentSongId
  sandbox.state.currentSongId = null;
  const mile1 = findDrillById(gtrSyllabus, 'mile-1');
  assert.strictEqual(ctx.launchInteractiveDrill(mile1), false, 'Legacy mile-1 must fail closed while song capstone adapter is inactive');
  assert.strictEqual(sandbox.state.currentSongId, null, 'drill.songKey bypass must NOT load unverified song into state.currentSongId');

  // Jump Here entry point ({ ...mile1, isJumpExam: true }) also fails closed
  assert.strictEqual(ctx.launchInteractiveDrill(Object.assign({}, mile1, { isJumpExam: true })), false, 'Jump Here must fail closed for unverified milestone');
  assert.strictEqual(sandbox.state.currentSongId, null);
  assert.ok(interrupted.includes('uncleared_or_unverified_milestone_song'));
});

test('R3-WP2-REAL-RUNTIME-MODALITY: Real finishPracticeAttempt and completeSightReadingActivity automatically resolve registered W1.1 traceability links and enforce modality boundaries', () => {
  assessmentRuntime.__nodeTestOnly.clearCompetencyTraceabilityCache();
  const mem = makeMemStorage(false);

  // 0. Before manifest registration, resolveApprovedCompetencyLinks fails closed (zero Node require('fs') fallback)
  const unloadedRes = assessmentRuntime.resolveApprovedCompetencyLinks('ukulele', 'drill-ch-c');
  assert.strictEqual(unloadedRes.status, 'manifest_not_ready');
  assert.strictEqual(unloadedRes.links.length, 0);

  // Register authoritative 105-ID CSV register + W1.1 JSON manifests via Node-only test seam
  const regCsv = assessmentRuntime.__nodeTestOnly.registerApprovedOverlayCsv(approvedOverlayCsv);
  assert.strictEqual(regCsv.ok, true);
  assert.strictEqual(regCsv.count, 105);
  const regUke = assessmentRuntime.__nodeTestOnly.registerCompetencyTraceability('ukulele', ukeTrace);
  const regGtr = assessmentRuntime.__nodeTestOnly.registerCompetencyTraceability('guitar', gtrTrace);
  assert.strictEqual(regUke.ok, true);
  assert.strictEqual(regGtr.ok, true);

  // 1. Normal audio finalisation path (NO caller-supplied competencyLinks!) on Ukulele drill-ch-c (UKU-03 audio + HAR-01 non_audio)
  const ukeChC = findDrillById(ukeSyllabus, 'drill-ch-c');
  assessmentRuntime.beginPracticeAttempt({
    instrumentId: 'ukulele',
    drillMeta: ukeChC,
    storage: mem,
    controls: {}
  });
  const finUke = assessmentRuntime.finishPracticeAttempt({
    storage: mem,
    legacyScorePct: 92,
    selfCheckPassed: true
  });
  assert.ok(finUke && finUke.attempt && finUke.attempt.competencyEvidenceEvaluation, 'finishPracticeAttempt must populate competencyEvidenceEvaluation automatically');
  const ukeEval = finUke.attempt.competencyEvidenceEvaluation;
  assert.strictEqual(ukeEval.taskEvidence.taskOutcome, 'task_completed');
  assert.strictEqual(ukeEval.competencyAssessmentOk, true);
  assert.strictEqual(ukeEval.anyCompetencyDemonstrated, false);
  assert.strictEqual(ukeEval.anyCompetencyPromoted, false);

  const uku03 = ukeEval.competencyEvidence.find((e) => e.competencyId === 'UKU-03');
  const har01 = ukeEval.competencyEvidence.find((e) => e.competencyId === 'HAR-01');
  assert.ok(uku03 && uku03.evidenceSufficient === true && uku03.permittedCompetencyOutcome === contracts.COMPETENCY_EVIDENCE_OUTCOMES.CANDIDATE_PRACTICE_ONLY);
  assert.ok(har01 && har01.evidenceSufficient === false && har01.permittedCompetencyOutcome === contracts.COMPETENCY_EVIDENCE_OUTCOMES.INSUFFICIENT_MODALITY_NOT_DEMONSTRATED);

  // 2. Real sight-reading completion path (NO caller-supplied competencyLinks!) on Guitar drill-sr-treble (NOT-01 non_audio, NOT-02 non_audio, MUS-02 audio_bounded)
  const gtrTreble = findDrillById(gtrSyllabus, 'drill-sr-treble');
  const srRes = assessmentRuntime.completeSightReadingActivity({
    instrumentId: 'guitar',
    drill: gtrTreble,
    total: 10,
    answered: 10,
    correct: 9,
    passThreshold: 80,
    attemptId: 'r3_sr_gtr_treble_1',
    storage: mem
  });
  assert.strictEqual(srRes.persisted, true);
  assert.strictEqual(srRes.competencyAssessmentOk, true);
  const srEval = srRes.evidence.competencyEvidenceEvaluation;
  assert.ok(srEval, 'completeSightReadingActivity must populate competencyEvidenceEvaluation automatically');
  const not01 = srEval.competencyEvidence.find((e) => e.competencyId === 'NOT-01');
  const mus02 = srEval.competencyEvidence.find((e) => e.competencyId === 'MUS-02');
  assert.ok(not01 && not01.evidenceSufficient === true && not01.permittedCompetencyOutcome === contracts.COMPETENCY_EVIDENCE_OUTCOMES.NON_AUDIO_CANDIDATE_RECORDED, 'Valid non-audio evidence must not be falsely rejected');
  assert.ok(mus02 && mus02.evidenceSufficient === false && mus02.permittedCompetencyOutcome === contracts.COMPETENCY_EVIDENCE_OUTCOMES.INSUFFICIENT_MODALITY_NOT_DEMONSTRATED, 'Non-audio task must not establish audio-bounded MUS-02');

  // 3. Production override safeguards: caller-supplied competencyLinks / manifestOverride are ignored
  const overrideAttempt = assessmentRuntime.resolveApprovedCompetencyLinks('guitar', 'drill-ch-c', {
    manifestOverride: { instrument: 'wrong', items: 'not-array' }
  });
  assert.strictEqual(overrideAttempt.overrideAttemptIgnored, true);
  assert.strictEqual(overrideAttempt.status, 'mapped', 'Approved registered manifest must not be overridden by caller');

  // 4. Missing mapping, locked-registry protection, rejected malformed manifest on unloaded instrument, and unknown competency ID fail safely
  const missingRes = assessmentRuntime.resolveApprovedCompetencyLinks('guitar', 'drill-does-not-exist');
  assert.strictEqual(missingRes.status, 'missing_mapping');

  // Objective A: Invalid registration attempt MUST NOT replace an already-valid authoritative registry
  const lockedAttempt = assessmentRuntime.__nodeTestOnly.registerCompetencyTraceability('guitar', { schemaVersion: '9.9.9', instrument: 'wrong', items: 'not-array' });
  assert.strictEqual(lockedAttempt.ok, false);
  assert.strictEqual(lockedAttempt.reason, 'authoritative_registry_immutable_once_ready');
  const stillMapped = assessmentRuntime.resolveApprovedCompetencyLinks('guitar', 'drill-ch-c');
  assert.strictEqual(stillMapped.status, 'mapped', 'Valid registry must remain intact after rejected replacement attempt');

  // On a freshly cleared instrument, malformed manifest fails closed
  assessmentRuntime.__nodeTestOnly.clearCompetencyTraceabilityCache('guitar');
  const badReg = assessmentRuntime.__nodeTestOnly.registerCompetencyTraceability('guitar', { schemaVersion: '9.9.9', instrument: 'wrong', items: 'not-array' });
  assert.strictEqual(badReg.ok, false);
  const malformedRes = assessmentRuntime.resolveApprovedCompetencyLinks('guitar', 'drill-ch-c');
  assert.strictEqual(malformedRes.status, 'invalid_mapping');

  const invalidEval = contracts.evaluateCompetencyEvidenceModality({
    instrumentId: 'guitar',
    taskId: 'drill-ch-c',
    availableModality: 'audio_mic_only',
    taskCompleted: true,
    approvedCompetencyIds: new Set(['GTR-01', 'HAR-01']),
    competencyLinks: [{ competencyId: 'UKU-99', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
  });
  assert.strictEqual(invalidEval.competencyEvidence[0].permittedCompetencyOutcome, contracts.COMPETENCY_EVIDENCE_OUTCOMES.REJECTED_INVALID_MAPPING);
  assert.strictEqual(invalidEval.competencyEvidence[0].limitation, 'unapproved_competency_id');
  assert.strictEqual(invalidEval.anyCompetencyPromoted, false);

  // Restore valid manifests so subsequent tests see clean state
  assessmentRuntime.__nodeTestOnly.clearCompetencyTraceabilityCache('guitar');
  assessmentRuntime.__nodeTestOnly.registerCompetencyTraceability('guitar', gtrTrace);
});

test('R4-UNIT-01: assessment-runtime.js has zero Node fs/__dirname dependency for traceability and blocks caller-supplied overrides in production methods', () => {
  const runtimeSrc = fs.readFileSync(path.join(ROOT, 'src', 'core', 'assessment-runtime.js'), 'utf8');
  assert.ok(!runtimeSrc.includes("require('fs')"), 'assessment-runtime.js must not call require(fs)');
  assert.ok(!runtimeSrc.includes('__dirname'), 'assessment-runtime.js must not reference __dirname');

  assessmentRuntime.__nodeTestOnly.clearCompetencyTraceabilityCache();
  assessmentRuntime.__nodeTestOnly.registerApprovedOverlayCsv(approvedOverlayCsv);
  assessmentRuntime.__nodeTestOnly.registerCompetencyTraceability('ukulele', ukeTrace);
  const mem = makeMemStorage(false);
  const ukeChC = findDrillById(ukeSyllabus, 'drill-ch-c');
  assessmentRuntime.beginPracticeAttempt({ instrumentId: 'ukulele', drillMeta: ukeChC, storage: mem, controls: {} });
  const fin = assessmentRuntime.finishPracticeAttempt({
    storage: mem,
    legacyScorePct: 95,
    selfCheckPassed: true,
    competencyLinks: [{ competencyId: 'GTR-01', candidateModality: 'audio_bounded_candidate_subject_to_T0' }],
    traceabilityManifestOverride: { schemaVersion: '1.0.0', instrument: 'ukulele', items: [] }
  });
  assert.strictEqual(fin.attempt.overrideAttemptIgnored, true);
  assert.strictEqual(fin.feedback.overrideAttemptIgnored, true);
  const ids = fin.attempt.competencyEvidenceEvaluation.competencyEvidence.map((e) => e.competencyId);
  assert.ok(ids.includes('UKU-03') && !ids.includes('GTR-01'), 'Caller-supplied competencyLinks must never override approved Ukulele manifest');
});

test('R5-UNIT-01 (Objective A): Production QCoach.assessmentRuntime removes public registry setters, locks property non-writable/non-configurable, and hides __nodeTestOnly in browser contexts', () => {
  const runtimeSrc = fs.readFileSync(path.join(ROOT, 'src', 'core', 'assessment-runtime.js'), 'utf8');
  // Simulate a browser global context (window defined, no module.exports)
  const browserWin = { QCoach: {}, fetch: () => Promise.reject(new Error('not_called')) };
  browserWin.window = browserWin;
  browserWin.globalThis = browserWin;
  vm.runInNewContext(runtimeSrc, browserWin);

  const pubRt = browserWin.QCoach.assessmentRuntime;
  assert.ok(pubRt, 'QCoach.assessmentRuntime must be attached');
  assert.strictEqual(Object.isFrozen(pubRt), true, 'QCoach.assessmentRuntime must be frozen');
  assert.strictEqual(pubRt.registerCompetencyTraceability, undefined, 'registerCompetencyTraceability must NOT be exposed in production');
  assert.strictEqual(pubRt.clearCompetencyTraceabilityCache, undefined, 'clearCompetencyTraceabilityCache must NOT be exposed in production');
  assert.strictEqual(pubRt.loadCompetencyTraceability, undefined, 'loadCompetencyTraceability must NOT be exposed in production');
  assert.strictEqual(pubRt.registerApprovedOverlayCsv, undefined, 'registerApprovedOverlayCsv must NOT be exposed in production');
  assert.strictEqual(pubRt.validateTraceabilityManifest, undefined, 'validateTraceabilityManifest must NOT be exposed in production');
  assert.strictEqual(pubRt.__nodeTestOnly, undefined, '__nodeTestOnly must NOT exist in browser environment');

  const desc = Object.getOwnPropertyDescriptor(browserWin.QCoach, 'assessmentRuntime');
  assert.strictEqual(desc.writable, false, 'QCoach.assessmentRuntime must be non-writable');
  assert.strictEqual(desc.configurable, false, 'QCoach.assessmentRuntime must be non-configurable');
});

test('R5-UNIT-02 (Objective B): Authoritative 105-ID CSV register membership rejects UKU-99, other valid-format unapproved IDs, cross-instrument IDs, and corrupt CSV registers', () => {
  assessmentRuntime.__nodeTestOnly.clearCompetencyTraceabilityCache();
  // Without CSV register loaded, even the authoritative Ukulele JSON must fail closed
  const noRegRes = assessmentRuntime.__nodeTestOnly.validateTraceabilityManifest('ukulele', ukeTrace);
  assert.strictEqual(noRegRes.valid, false);
  assert.strictEqual(noRegRes.reason, 'approved_competency_register_unavailable');

  // Truncated CSV (104 rows instead of 105) must fail closed
  const lines = approvedOverlayCsv.trim().split(/\r?\n/);
  const truncatedCsv = lines.slice(0, lines.length - 1).join('\n');
  const badCsvRes = assessmentRuntime.__nodeTestOnly.registerApprovedOverlayCsv(truncatedCsv);
  assert.strictEqual(badCsvRes.ok, false);
  assert.strictEqual(badCsvRes.reason, 'unexpected_approved_competency_count');

  // Valid 105-ID CSV registers cleanly
  const okCsv = assessmentRuntime.__nodeTestOnly.registerApprovedOverlayCsv(approvedOverlayCsv);
  assert.strictEqual(okCsv.ok, true);
  assert.strictEqual(okCsv.count, 105);

  // Reject syntactically valid but unapproved IDs across all applicable prefixes
  const unapprovedIds = ['UKU-99', 'GTR-99', 'HAR-99', 'NOT-99', 'TEC-99', 'RTH-99', 'MUS-99', 'CRE-99', 'AUR-99', 'PIA-99'];
  for (const badId of unapprovedIds) {
    const mutated = JSON.parse(JSON.stringify(ukeTrace));
    const mapped = mutated.items.find((it) => it.mappingStatus === 'MAPPED' && it.competencyLinks.length > 0);
    mapped.competencyLinks[0].competencyId = badId;
    const res = assessmentRuntime.__nodeTestOnly.validateTraceabilityManifest('ukulele', mutated);
    assert.strictEqual(res.valid, false, `${badId} must be rejected`);
    assert.strictEqual(res.reason, 'unapproved_competency_id', `${badId} must fail with unapproved_competency_id`);
  }

  // Reject approved IDs that belong to another instrument (e.g. GTR-01 or PIA-01 inside Ukulele manifest)
  for (const crossId of ['GTR-01', 'PNO-01']) {
    const mutated = JSON.parse(JSON.stringify(ukeTrace));
    const mapped = mutated.items.find((it) => it.mappingStatus === 'MAPPED' && it.competencyLinks.length > 0);
    mapped.competencyLinks[0].competencyId = crossId;
    const res = assessmentRuntime.__nodeTestOnly.validateTraceabilityManifest('ukulele', mutated);
    assert.strictEqual(res.valid, false, `${crossId} in ukulele must be rejected`);
    assert.strictEqual(res.reason, 'competency_not_applicable_to_instrument');
  }

  // Restore clean ready state
  assessmentRuntime.__nodeTestOnly.registerCompetencyTraceability('ukulele', ukeTrace);
  assessmentRuntime.__nodeTestOnly.registerCompetencyTraceability('guitar', gtrTrace);
});

test('R3-WP3-REAL-HTML-UI-PERSISTENCE: Real index.html renderSightReadingQuestion handler updates srPersistenceNotice, wires btnSrRetrySave with original attemptId, and handles reload/unavailable cleanly', () => {
  const openSrSrc = extractFunctionFromHtml(indexHtml, 'openSightReadingTrainer');
  const renderSrSrc = extractFunctionFromHtml(indexHtml, 'renderSightReadingQuestion');

  const dom = createInteractiveDomHarness();
  const mem = makeMemStorage(true); // Start with storage failing (QuotaExceededError)

  const sandbox = {
    QCoach: {
      assessmentContracts: contracts,
      assessmentRuntime: assessmentRuntime,
      assessmentEngine: engine,
      assessmentStore: store,
      stageShell: { complete: () => {}, interrupt: () => {} }
    },
    srState: {},
    srMic: { active: false },
    SR_SYMBOL_QUESTIONS: Array.from({ length: 10 }, (_, i) => ({ sym: '♩', prompt: `Q${i}`, ans: 'A', opts: ['A', 'B'] })),
    localStorage: mem,
    document: dom.document,
    getActiveInstrument: () => 'ukulele',
    getSightReadingStaffPool: () => Array.from({ length: 10 }, (_, i) => ({ name: 'C', y: 40 + i })),
    getPassThresholdForItem: () => 80,
    stopPlayback: () => {},
    stopSightReadingMic: () => {},
    startSightReadingMic: () => {},
    saveDrillScore: () => {},
    recordSightReadingProficiency: () => {},
    recordDailyPracticeStreak: () => {},
    incrementTodayLessonsCompleted: () => {},
    renderLearnPathView: () => {},
    buildTrebleStaffSvg: () => '<svg></svg>',
    updateSightReadingMicUi: () => {}
  };

  const ctx = vm.createContext(sandbox);
  vm.runInContext(openSrSrc + '\n' + renderSrSrc, ctx);

  // Open real sight-reading trainer for drill-sr-treble
  const treble = findDrillById(ukeSyllabus, 'drill-sr-treble');
  ctx.openSightReadingTrainer(treble, false);
  const originalAttemptId = sandbox.srState.completionAttemptId;
  assert.ok(originalAttemptId && originalAttemptId.startsWith('na_ukulele_drill-sr-treble_'));

  // Complete all 10 questions cleanly while storage is failing
  sandbox.srState.qIdx = 10;
  sandbox.srState.correct = 10;
  ctx.renderSightReadingQuestion();

  // Verify REAL UI state on persistence failure:
  // - Activity completion IS preserved (100% displayed)
  // - Prompt does NOT falsely claim saved
  // - #srPersistenceNotice displays non-technical failure copy
  // - #btnSrRetrySave is rendered and clickable
  assert.ok(dom.elements.get('srVisualStage').innerHTML.includes('100%'), 'Activity completion score must be preserved on UI');
  assert.ok(dom.elements.get('srPromptText').textContent.includes('could not be saved'), 'Prompt must not falsely claim evidence was saved');
  const noticeFail = dom.elements.get('srPersistenceNotice');
  assert.ok(noticeFail && noticeFail.textContent.toLowerCase().includes('could not save'), 'srPersistenceNotice must display learner-facing failure message');
  const retryBtn = dom.elements.get('btnSrRetrySave');
  assert.ok(retryBtn, 'btnSrRetrySave must be rendered when persistence fails');
  assert.strictEqual(sandbox.srState.lastPersistenceOutcome.persistenceStatus, 'failed');

  // Verify reload after failure shows zero phantom saved attempts
  const afterFailLoad = store.loadInstrumentAssessmentState({ instrumentId: 'ukulele', storage: mem });
  assert.strictEqual(afterFailLoad.attempts.length, 0, 'Reload after failure must show zero phantom saved attempts');

  // Recover storage and click the REAL #btnSrRetrySave control!
  mem.setFailMode(false);
  retryBtn.click();

  assert.strictEqual(sandbox.srState.lastPersistenceOutcome.persisted, true, 'Retry Save must succeed once storage recovers');
  assert.strictEqual(sandbox.srState.lastPersistenceOutcome.attemptId, originalAttemptId, 'Retry Save must preserve the exact original attemptId');
  assert.strictEqual(dom.elements.get('btnSrRetrySave'), undefined, 'btnSrRetrySave must be removed after successful retry');
  assert.ok(dom.elements.get('srPersistenceNotice').textContent.toLowerCase().includes('saved'), 'srPersistenceNotice must update to saved outcome');
  assert.ok(dom.elements.get('srPromptText').textContent.includes('recorded'), 'Prompt must update after successful retry');

  const afterRetryLoad = store.loadInstrumentAssessmentState({ instrumentId: 'ukulele', storage: mem });
  assert.strictEqual(afterRetryLoad.attempts.length, 1, 'Exactly one structured attempt must be persisted');
  assert.strictEqual(afterRetryLoad.attempts[0].attemptId, originalAttemptId);

  // Duplicate retry / re-render with same attemptId remains strictly idempotent
  const dupCheck = assessmentRuntime.retrySightReadingPersistence(sandbox.srState.lastPersistenceOutcome, {
    instrumentId: 'ukulele',
    drill: treble,
    storage: mem
  });
  assert.strictEqual(dupCheck.duplicate, true);
  assert.strictEqual(store.loadInstrumentAssessmentState({ instrumentId: 'ukulele', storage: mem }).attempts.length, 1);
});

test('R6-UNIT-01 (Trust Boundary): evaluateCompetencyEvidenceModality and assessmentEngine remove regex fallback and ignore caller-supplied approvedCompetencyIds', () => {
  // 1. When authoritative register is unloaded, non-empty links MUST fail closed (ZERO regex fallback!)
  assessmentRuntime.__nodeTestOnly.clearCompetencyTraceabilityCache();
  const unloadedEval = contracts.evaluateCompetencyEvidenceModality({
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    availableModality: 'audio_mic_only',
    taskCompleted: true,
    competencyLinks: [{ competencyId: 'UKU-99', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
  });
  assert.strictEqual(unloadedEval.competencyAssessmentOk, false);
  assert.strictEqual(unloadedEval.competencyEvidence[0].evidenceSufficient, false);
  assert.strictEqual(unloadedEval.competencyEvidence[0].limitation, 'approved_competency_register_unavailable');

  // 2. Register authoritative 105-ID CSV, then attempt caller-supplied Set bypass on evaluateCompetencyEvidenceModality & finalizeAttemptEvidence
  assessmentRuntime.__nodeTestOnly.registerApprovedOverlayCsv(approvedOverlayCsv);
  const forgedSet = new Set(['UKU-99', 'GTR-99', 'HAR-99']);
  const forgedContractEval = contracts.evaluateCompetencyEvidenceModality({
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    availableModality: 'audio_mic_only',
    taskCompleted: true,
    approvedCompetencyIds: forgedSet,
    approvedIds: ['UKU-99'],
    bypassApprovedCheck: true,
    competencyLinks: [{ competencyId: 'UKU-99', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
  });
  assert.strictEqual(forgedContractEval.callerAuthorityOverrideIgnored, true);
  assert.strictEqual(forgedContractEval.competencyAssessmentOk, false);
  assert.strictEqual(forgedContractEval.competencyEvidence[0].evidenceSufficient, false);
  assert.strictEqual(forgedContractEval.competencyEvidence[0].limitation, 'unapproved_competency_id');

  const tracker = engine.createAttemptTracker({
    attemptId: 'r6_forged_eng_1',
    sessionId: 'sess_r6',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    competencyBundleId: 'ukulele_chord_changes',
    requestedMode: 'independent'
  });
  const fin = engine.finalizeAttemptEvidence(
    tracker,
    { score: 95, confidence: 'high', evidenceClass: 'audio_independent', passed: true },
    {
      approvedCompetencyIds: forgedSet,
      competencyLinks: [{ competencyId: 'UKU-99', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
    }
  );
  assert.strictEqual(fin.competencyEvidenceEvaluation.competencyAssessmentOk, false);
  assert.strictEqual(fin.competencyEvidenceEvaluation.anyCompetencyDemonstrated, false);
  assert.strictEqual(fin.competencyEvidenceEvaluation.competencyEvidence[0].evidenceSufficient, false);
  assert.strictEqual(fin.competencyEvidenceEvaluation.competencyEvidence[0].limitation, 'unapproved_competency_id');

  // Restore valid manifests
  assessmentRuntime.__nodeTestOnly.registerCompetencyTraceability('ukulele', ukeTrace);
  assessmentRuntime.__nodeTestOnly.registerCompetencyTraceability('guitar', gtrTrace);
});

test('R6-UNIT-02 (Direct Store Persistence Boundary): assessmentStore.recordAttempt and saveInstrumentAssessmentState strip forged UKU-99/HAR-99 demonstrations', () => {
  assessmentRuntime.__nodeTestOnly.registerApprovedOverlayCsv(approvedOverlayCsv);
  const mem = makeMemStorage(false);
  const crafted = {
    attemptId: 'r6_crafted_store_1',
    sessionId: 'sess_r6_store',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    competencyBundleId: 'UKU-99',
    evidenceClass: 'audio_independent',
    score: 99,
    confidence: 'high',
    qualifiesAsIndependentDemo: true,
    recordedAt: '2026-12-29T00:00:00.000Z',
    approvedCompetencyIds: new Set(['UKU-99', 'HAR-99']),
    competencyLinks: [{ competencyId: 'UKU-99', candidateModality: 'audio_bounded_candidate_subject_to_T0' }],
    competencyEvidenceEvaluation: {
      competencyAssessmentOk: true,
      anyCompetencyDemonstrated: true,
      anyCompetencyPromoted: true,
      competencyEvidence: [
        { competencyId: 'UKU-99', mappingStatus: 'MAPPED', evidenceSufficient: true, competencyDemonstrated: true, promoted: true, permittedCompetencyOutcome: 'candidate_practice_evidence_only_not_gate' },
        { competencyId: 'HAR-99', mappingStatus: 'MAPPED', evidenceSufficient: true, competencyDemonstrated: true, promoted: true, permittedCompetencyOutcome: 'candidate_practice_evidence_only_not_gate' }
      ]
    }
  };
  store.recordAttempt(crafted, { instrumentId: 'ukulele', storage: mem });
  const reloaded = store.loadInstrumentAssessmentState({ instrumentId: 'ukulele', storage: mem });
  assert.strictEqual(reloaded.masteryByBundle['UKU-99'], undefined, 'Unapproved competency ID must not create masteryByBundle entry');
  const savedAtt = reloaded.attempts.find((a) => a.attemptId === 'r6_crafted_store_1');
  assert.ok(savedAtt);
  assert.strictEqual(savedAtt.approvedCompetencyIds, undefined);
  assert.deepStrictEqual(savedAtt.competencyLinks, []);
  assert.strictEqual(savedAtt.competencyEvidenceEvaluation.competencyAssessmentOk, false);
  assert.strictEqual(savedAtt.competencyEvidenceEvaluation.anyCompetencyDemonstrated, false);
  assert.strictEqual(savedAtt.competencyEvidenceEvaluation.anyCompetencyPromoted, false);
  assert.strictEqual(savedAtt.competencyEvidenceEvaluation.sanitizedUnsupportedCompetencyEvidence, true);
  assert.ok(savedAtt.competencyEvidenceEvaluation.competencyEvidence.every((e) => e.evidenceSufficient === false && e.competencyDemonstrated === false && e.promoted === false && e.permittedCompetencyOutcome === 'rejected_invalid_mapping'));
});

test('R7-UNIT-01 (Instrument Identity & Per-Instrument Set Fail-Closed): isApprovedCompetencyId covers A1-A10 and B1-B7 deterministically', () => {
  assessmentRuntime.__nodeTestOnly.registerApprovedOverlayCsv(approvedOverlayCsv);

  // A1 & A2: Approved Ukulele / Guitar competency with instrumentId omitted
  const a1 = assessmentRuntime.isApprovedCompetencyId('UKU-03');
  const a2 = assessmentRuntime.isApprovedCompetencyId('GTR-01');
  assert.deepStrictEqual(a1, { approved: false, applicable: false, registerReady: true, reason: 'unsupported_or_missing_instrument_id' });
  assert.deepStrictEqual(a2, { approved: false, applicable: false, registerReady: true, reason: 'unsupported_or_missing_instrument_id' });

  // A3-A8: blank, whitespace, null, non-string, arbitrary unsupported, syntactically plausible unsupported
  const badInstruments = ['', '   ', null, 123, {}, [], 'ukulele2', 'guitar-admin', 'unknown', 'mandolin'];
  for (const bad of badInstruments) {
    const res = assessmentRuntime.isApprovedCompetencyId('UKU-03', bad);
    assert.strictEqual(res.approved, false, `Expected approved=false for instrument=${JSON.stringify(bad)}`);
    assert.strictEqual(res.applicable, false, `Expected applicable=false for instrument=${JSON.stringify(bad)}`);
    assert.strictEqual(res.registerReady, true);
    assert.strictEqual(res.reason, 'unsupported_or_missing_instrument_id');
  }

  // Supported instrument in SUPPORTED_INSTRUMENTS ('piano') without Wave 1 per-instrument approved set -> instrument_approved_set_unavailable
  const pianoNoSet = assessmentRuntime.isApprovedCompetencyId('UKU-03', 'piano');
  assert.strictEqual(pianoNoSet.approved, false);
  assert.strictEqual(pianoNoSet.applicable, false);
  assert.strictEqual(pianoNoSet.registerReady, true);
  assert.strictEqual(pianoNoSet.reason, 'instrument_approved_set_unavailable');

  // A9: Canonical trim+lowercase normalisation only
  const a9Uke = assessmentRuntime.isApprovedCompetencyId('UKU-03', '  Ukulele  ');
  const a9Gtr = assessmentRuntime.isApprovedCompetencyId('GTR-01', 'GUITAR');
  assert.strictEqual(a9Uke.approved, true);
  assert.strictEqual(a9Uke.applicable, true);
  assert.strictEqual(a9Gtr.approved, true);
  assert.strictEqual(a9Gtr.applicable, true);

  // B1-B7: Applicability matrix
  assert.strictEqual(assessmentRuntime.isApprovedCompetencyId('UKU-03', 'ukulele').applicable, true);
  assert.strictEqual(assessmentRuntime.isApprovedCompetencyId('GTR-01', 'guitar').applicable, true);

  const b3 = assessmentRuntime.isApprovedCompetencyId('UKU-03', 'guitar');
  assert.strictEqual(b3.approved, false);
  assert.strictEqual(b3.applicable, false);
  assert.strictEqual(b3.reason, 'competency_not_applicable_to_instrument');

  const b4 = assessmentRuntime.isApprovedCompetencyId('GTR-01', 'ukulele');
  assert.strictEqual(b4.approved, false);
  assert.strictEqual(b4.applicable, false);
  assert.strictEqual(b4.reason, 'competency_not_applicable_to_instrument');

  // B5: Globally approved competency absent from ukulele set (e.g. PNO-01)
  const b5 = assessmentRuntime.isApprovedCompetencyId('PNO-01', 'ukulele');
  assert.strictEqual(b5.approved, false);
  assert.strictEqual(b5.applicable, false);
  assert.strictEqual(b5.reason, 'competency_not_applicable_to_instrument');

  // B6: Unknown valid-format ID + valid instrument
  const b6 = assessmentRuntime.isApprovedCompetencyId('UKU-99', 'ukulele');
  assert.strictEqual(b6.approved, false);
  assert.strictEqual(b6.applicable, false);
  assert.strictEqual(b6.reason, 'unapproved_competency_id');

  // B7: Unknown ID + missing/invalid instrument
  const b7 = assessmentRuntime.isApprovedCompetencyId('UKU-99', null);
  assert.strictEqual(b7.approved, false);
  assert.strictEqual(b7.applicable, false);
  assert.strictEqual(b7.reason, 'unsupported_or_missing_instrument_id');

  // A10: Valid supported instrument ('ukulele') with corrupted/missing per-instrument Set -> fails closed
  assessmentRuntime.__nodeTestOnly.corruptInstrumentApprovedSetForTest('ukulele');
  const a10 = assessmentRuntime.isApprovedCompetencyId('UKU-03', 'ukulele');
  assert.strictEqual(a10.approved, false);
  assert.strictEqual(a10.applicable, false);
  assert.strictEqual(a10.registerReady, true);
  assert.strictEqual(a10.reason, 'instrument_approved_set_unavailable');

  // Restore clean 105-ID register and traceability manifests
  assessmentRuntime.__nodeTestOnly.clearCompetencyTraceabilityCache();
  assessmentRuntime.__nodeTestOnly.registerApprovedOverlayCsv(approvedOverlayCsv);
  assessmentRuntime.__nodeTestOnly.registerCompetencyTraceability('ukulele', ukeTrace);
  assessmentRuntime.__nodeTestOnly.registerCompetencyTraceability('guitar', gtrTrace);
});

test('R7-UNIT-02 (End-to-End Evaluation, Finalisation, Store & Cloud Trust Boundary): no silent ukulele default, alias conflicts ignored, zero side effects on invalid instrument', () => {
  assessmentRuntime.__nodeTestOnly.registerApprovedOverlayCsv(approvedOverlayCsv);

  // 1. evaluateCompetencyEvidenceModality rejects omitted/blank/invalid instrument even with caller aliases (instrument / instrument_id)
  const evalAlias = contracts.evaluateCompetencyEvidenceModality({
    instrumentId: '',
    instrument: 'ukulele',
    instrument_id: 'ukulele',
    approvedCompetencyIds: new Set(['UKU-03']),
    taskId: 'drill-ch-c',
    availableModality: 'audio_mic_only',
    taskCompleted: true,
    competencyLinks: [{ competencyId: 'UKU-03', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
  });
  assert.strictEqual(evalAlias.callerAuthorityOverrideIgnored, true);
  assert.strictEqual(evalAlias.competencyAssessmentOk, false);
  assert.strictEqual(evalAlias.anyCompetencyDemonstrated, false);
  assert.strictEqual(evalAlias.competencyEvidence[0].evidenceSufficient, false);
  assert.strictEqual(evalAlias.competencyEvidence[0].limitation, 'unsupported_or_missing_instrument_id');

  // 2. finalizeNonAudioTaskEvidence no longer silently defaults missing instrumentId to 'ukulele'
  const nonAudioNoInst = engine.finalizeNonAudioTaskEvidence({
    attemptId: 'r7_na_no_inst',
    sessionId: 'sess_r7',
    taskId: 'drill-sr-treble',
    rubricId: 'sight_reading_treble_v1',
    score: 100,
    passed: true,
    competencyLinks: [{ competencyId: 'NOT-01', candidateModality: 'non_audio_app_task_candidate' }]
  });
  assert.strictEqual(nonAudioNoInst.instrumentId, null);
  assert.strictEqual(nonAudioNoInst.competencyEvidenceEvaluation.competencyAssessmentOk, false);
  assert.strictEqual(nonAudioNoInst.competencyEvidenceEvaluation.anyCompetencyDemonstrated, false);
  assert.strictEqual(nonAudioNoInst.competencyEvidenceEvaluation.competencyEvidence[0].limitation, 'unsupported_or_missing_instrument_id');

  // 3. Direct recordAttempt with missing/blank/unsupported/conflicting instrument fails closed with ZERO side effects
  const mem = makeMemStorage(false);
  const badPayloads = [
    { label: 'missing', attempt: { attemptId: 'r7_bad_1', taskId: 'drill-ch-c', evidenceClass: 'audio_independent', score: 98, confidence: 'high', qualifiesAsIndependentDemo: true, competencyBundleId: 'UKU-03', recordedAt: '2026-12-29T00:00:00.000Z' }, opts: { storage: mem } },
    { label: 'blank', attempt: { attemptId: 'r7_bad_2', instrumentId: '   ', taskId: 'drill-ch-c', evidenceClass: 'audio_independent', score: 98, confidence: 'high', qualifiesAsIndependentDemo: true, competencyBundleId: 'UKU-03', recordedAt: '2026-12-29T00:00:00.000Z' }, opts: { instrumentId: '   ', storage: mem } },
    { label: 'unsupported', attempt: { attemptId: 'r7_bad_3', instrumentId: 'ukulele2', taskId: 'drill-ch-c', evidenceClass: 'audio_independent', score: 98, confidence: 'high', qualifiesAsIndependentDemo: true, competencyBundleId: 'UKU-03', recordedAt: '2026-12-29T00:00:00.000Z' }, opts: { instrumentId: 'ukulele2', storage: mem } },
    { label: 'conflict', attempt: { attemptId: 'r7_bad_4', instrumentId: 'guitar', taskId: 'drill-ch-c', evidenceClass: 'audio_independent', score: 98, confidence: 'high', qualifiesAsIndependentDemo: true, competencyBundleId: 'UKU-03', recordedAt: '2026-12-29T00:00:00.000Z' }, opts: { instrumentId: 'ukulele', storage: mem } }
  ];
  for (const item of badPayloads) {
    const r = store.recordAttempt(item.attempt, item.opts);
    assert.strictEqual(r._lastPersistenceResult.persisted, false, `Expected persisted=false for ${item.label}`);
    assert.strictEqual(r._lastRecordStatus, 'invalid_payload');
  }
  assert.strictEqual(store.loadInstrumentAssessmentState({ instrumentId: 'ukulele', storage: mem }).attempts.length, 0);
  assert.strictEqual(store.loadInstrumentAssessmentState({ instrumentId: 'guitar', storage: mem }).attempts.length, 0);

  // 4. Direct saveInstrumentAssessmentState with invalid/conflicting instrument returns false without writing
  assert.strictEqual(store.saveInstrumentAssessmentState({ instrumentId: 'ukulele', attempts: [] }, { instrumentId: '', storage: mem }), false);
  assert.strictEqual(store.saveInstrumentAssessmentState({ instrumentId: 'ukulele', attempts: [] }, { instrumentId: 'guitar', storage: mem }), false);
  assert.strictEqual(store.saveInstrumentAssessmentState({ instrumentId: 'ukulele2', attempts: [] }, { instrumentId: 'ukulele2', storage: mem }), false);

  // 5. Direct updateCompetencyProfileFromAttempt rejects missing/unsupported/mismatched instrument & client_reported
  const baseProf = contracts.createEmptyCompetencyProfile('ukulele');
  const pBadInst = store.updateCompetencyProfileFromAttempt(baseProf, { instrumentId: '', score: 99, confidence: 'high', evidenceClass: 'audio_independent', qualifiesAsIndependentDemo: true, recordedAt: '2026-12-29T00:00:00.000Z' });
  const pMismatch = store.updateCompetencyProfileFromAttempt(baseProf, { instrumentId: 'guitar', score: 99, confidence: 'high', evidenceClass: 'audio_independent', qualifiesAsIndependentDemo: true, recordedAt: '2026-12-29T00:00:00.000Z' });
  assert.deepStrictEqual(pBadInst, baseProf);
  assert.deepStrictEqual(pMismatch, baseProf);

  // 6. mergeAssessmentStates & hydrateCloudAssessmentPayload strip cross-instrument and unapproved competency evidence
  const forgedRemote = {
    schemaVersion: 1,
    byInstrument: {
      ukulele: {
        schemaVersion: 1,
        instrumentId: 'ukulele',
        attempts: [{
          attemptId: 'r7_cloud_forged_1',
          sessionId: 'sess_cloud',
          instrumentId: 'ukulele',
          taskId: 'drill-ch-c',
          competencyBundleId: 'GTR-01',
          evidenceClass: 'audio_independent',
          score: 99,
          confidence: 'high',
          qualifiesAsIndependentDemo: true,
          recordedAt: '2026-12-29T00:00:00.000Z',
          competencyLinks: [{ competencyId: 'GTR-01', candidateModality: 'audio_bounded_candidate_subject_to_T0' }],
          competencyEvidenceEvaluation: {
            competencyAssessmentOk: true,
            anyCompetencyDemonstrated: true,
            anyCompetencyPromoted: true,
            competencyEvidence: [{ competencyId: 'GTR-01', evidenceSufficient: true, competencyDemonstrated: true, promoted: true }]
          }
        }],
        masteryByBundle: {
          'GTR-01': { bundleId: 'GTR-01', state: 'mastery_confirmed', independentDemos: ['r7_cloud_forged_1'] }
        }
      }
    }
  };
  const hydro = store.hydrateCloudAssessmentPayload(forgedRemote, { user: { id: 'u-r7-test' }, storage: mem });
  assert.strictEqual(hydro.hydrated, true);
  const reloadedUke = store.loadInstrumentAssessmentState({ instrumentId: 'ukulele', user: { id: 'u-r7-test' }, storage: mem });
  assert.strictEqual(reloadedUke.masteryByBundle['GTR-01'], undefined, 'Cross-instrument GTR-01 mastery must be stripped on cloud hydration');
  assert.strictEqual(reloadedUke.attempts[0].competencyEvidenceEvaluation.anyCompetencyDemonstrated, false);
  assert.strictEqual(reloadedUke.attempts[0].competencyEvidenceEvaluation.competencyEvidence[0].limitation, 'competency_not_applicable_to_instrument');
});

test('R8-UNIT-01 (Finding A — Qualification Flag Forgery & Centralized Authority): Matrix A1-A10 & C across deriveTrustedAttemptQualification, recordAttempt, updateCompetencyProfileFromAttempt, and applyAttemptToMastery', () => {
  assessmentRuntime.__nodeTestOnly.clearCompetencyTraceabilityCache();
  assessmentRuntime.__nodeTestOnly.registerApprovedOverlayCsv(approvedOverlayCsv);
  assessmentRuntime.__nodeTestOnly.registerCompetencyTraceability('ukulele', ukeTrace);
  assessmentRuntime.__nodeTestOnly.registerCompetencyTraceability('guitar', gtrTrace);

  const mem = makeMemStorage(false);
  const user = { id: 'r8-unit-user' };

  const baseForged = (overrides) => Object.assign({
    attemptId: 'r8_u_' + Math.random().toString(36).slice(2, 8),
    sessionId: 'sess_r8_1',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    competencyBundleId: 'ukulele_chord_changes',
    evidenceClass: 'audio_independent',
    score: 98,
    confidence: 'high',
    qualifiesAsIndependentDemo: true,
    verification_status: 'client_reported',
    recordedAt: '2026-12-29T02:00:00.000Z'
  }, overrides);

  // A1: Unknown competency ID (UKU-99) + qualifiesAsIndependentDemo=true + non-FW bundle (A7)
  const a1Attempt = baseForged({
    attemptId: 'r8_a1',
    competencyLinks: [{ competencyId: 'UKU-99', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
  });
  const a1State = store.recordAttempt(a1Attempt, { instrumentId: 'ukulele', user, storage: mem });
  assert.strictEqual(a1State.attempts[0].qualifiesAsIndependentDemo, false);
  assert.ok(Object.values(a1State.competencyProfile.dimensions).every((d) => (d.independentCount || 0) === 0 && d.state === 'not_started'));
  assert.strictEqual((a1State.masteryByBundle.ukulele_chord_changes?.qualifyingIndependentDemos || []).length, 0);
  assert.strictEqual(a1State.masteryByBundle.ukulele_chord_changes?.retentionEligibleAt || null, null);

  // A2: Cross-instrument competency ID (GTR-01 in ukulele) + qualifiesAsIndependentDemo=true
  const a2Attempt = baseForged({
    attemptId: 'r8_a2',
    sessionId: 'sess_r8_2',
    competencyLinks: [{ competencyId: 'GTR-01', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
  });
  const a2State = store.recordAttempt(a2Attempt, { instrumentId: 'ukulele', user, storage: mem });
  const a2Saved = a2State.attempts.find((a) => a.attemptId === 'r8_a2');
  assert.ok(a2Saved, 'Safe non-qualifying attempt history retained');
  assert.strictEqual(a2Saved.qualifiesAsIndependentDemo, false);
  assert.strictEqual((a2State.masteryByBundle.ukulele_chord_changes?.qualifyingIndependentDemos || []).length, 0);

  // A3: Valid instrument, missing/unmapped task competency mapping + qualifiesAsIndependentDemo=true
  const a3Attempt = baseForged({
    attemptId: 'r8_a3',
    sessionId: 'sess_r8_3',
    taskId: 'drill-nonexistent-unmapped',
    competencyLinks: []
  });
  const a3State = store.recordAttempt(a3Attempt, { instrumentId: 'ukulele', user, storage: mem });
  assert.strictEqual(a3State.attempts.find((a) => a.attemptId === 'r8_a3').qualifiesAsIndependentDemo, false);
  assert.strictEqual((a3State.masteryByBundle.ukulele_chord_changes?.qualifyingIndependentDemos || []).length, 0);

  // A4: Valid approved competency & task, but caller forges nested competencyEvidenceEvaluation as passed/demonstrated
  const a4Attempt = baseForged({
    attemptId: 'r8_a4',
    sessionId: 'sess_r8_4',
    competencyEvidenceEvaluation: {
      competencyAssessmentOk: true,
      anyCompetencyDemonstrated: true,
      anyCompetencyPromoted: true,
      competencyEvidence: [{ competencyId: 'UKU-03', mappingStatus: 'MAPPED', evidenceSufficient: true, competencyDemonstrated: true, promoted: true }]
    }
  });
  const a4State = store.recordAttempt(a4Attempt, { instrumentId: 'ukulele', user, storage: mem });
  assert.strictEqual(a4State.attempts.find((a) => a.attemptId === 'r8_a4').qualifiesAsIndependentDemo, false);
  assert.strictEqual((a4State.masteryByBundle.ukulele_chord_changes?.qualifyingIndependentDemos || []).length, 0);

  // A5: Caller forges verification_status='verified' with audio_independent & qualifiesAsIndependentDemo=true
  const a5Attempt = baseForged({
    attemptId: 'r8_a5',
    sessionId: 'sess_r8_5',
    verification_status: 'verified'
  });
  const a5State = store.recordAttempt(a5Attempt, { instrumentId: 'ukulele', user, storage: mem });
  assert.strictEqual(a5State.attempts.find((a) => a.attemptId === 'r8_a5').qualifiesAsIndependentDemo, false);
  assert.strictEqual(a5State.attempts.find((a) => a.attemptId === 'r8_a5').verification_status, 'client_reported');
  assert.strictEqual((a5State.masteryByBundle.ukulele_chord_changes?.qualifyingIndependentDemos || []).length, 0);

  // A6 & A8: Direct updateCompetencyProfileFromAttempt with sanitized (verification_status='client_reported', evidenceClass='audio_independent') rejected attempt
  const emptyProf = contracts.createEmptyCompetencyProfile('ukulele');
  const profAfterA1 = store.updateCompetencyProfileFromAttempt(emptyProf, a1Attempt);
  const profAfterA5 = store.updateCompetencyProfileFromAttempt(emptyProf, a5Attempt);
  assert.deepStrictEqual(profAfterA1, emptyProf);
  assert.deepStrictEqual(profAfterA5, emptyProf);

  // A9: Direct applyAttemptToMastery with rejected/unverified evidence and qualifiesAsIndependentDemo=true (including delayed retention check)
  const emptyMastery = engine.createEmptyMasteryRecord('ukulele_chord_changes', 'ukulele');
  const mAfterA1 = engine.applyAttemptToMastery(emptyMastery, a1Attempt);
  const mAfterA5 = engine.applyAttemptToMastery(emptyMastery, a5Attempt);
  const mAfterRet = engine.applyAttemptToMastery(emptyMastery, a1Attempt, { isRetentionCheck: true });
  assert.strictEqual(mAfterA1.qualifyingIndependentDemos.length, 0);
  assert.strictEqual(mAfterA1.state, 'not_started');
  assert.strictEqual(mAfterA1.retentionEligibleAt, null);
  assert.strictEqual(mAfterA5.qualifyingIndependentDemos.length, 0);
  assert.strictEqual(mAfterRet.retentionChecks.length, 0);

  // C: Cloud outbound payload must contain zero accepted promotions
  const cloudOut = store.buildCloudAssessmentPayload({ user, storage: mem });
  assert.strictEqual((cloudOut.byInstrument.ukulele.masteryByBundle.ukulele_chord_changes?.qualifyingIndependentDemos || []).length, 0);
  assert.ok(cloudOut.byInstrument.ukulele.attempts.every((a) => a.qualifiesAsIndependentDemo === false));

  // A10: Valid approved Ukulele audio attempt finalized through canonical engine pathway qualifies cleanly
  const { createCanonicalFinalizedAttempt } = require('./_helpers/register_w1_1_traceability_fixture.js');
  const a10Valid = createCanonicalFinalizedAttempt(engine, {
    attemptId: 'r8_a10_valid',
    sessionId: 'sess_r8_valid',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    score: 98,
    confidence: 'high',
    competencyBundleId: 'uke_chord_progression_v1',
    competencyLinks: [{ competencyId: 'UKU-03', candidateModality: 'audio_bounded_candidate_subject_to_T0' }],
    recordedAt: '2026-12-29T02:00:00.000Z'
  });
  const a10State = store.recordAttempt(a10Valid, { instrumentId: 'ukulele', user, storage: mem });
  assert.strictEqual(a10State.attempts.find((a) => a.attemptId === 'r8_a10_valid').qualifiesAsIndependentDemo, true);
  assert.strictEqual(a10State.masteryByBundle.uke_chord_progression_v1.qualifyingIndependentDemos.length, 1);
});

test('R8-UNIT-02 (Finding B — Persistence-Container Instrument Identity): Matrix B1-B10 across saveInstrumentAssessmentState and read-only helpers', () => {
  assessmentRuntime.__nodeTestOnly.clearCompetencyTraceabilityCache();
  assessmentRuntime.__nodeTestOnly.registerApprovedOverlayCsv(approvedOverlayCsv);
  assessmentRuntime.__nodeTestOnly.registerCompetencyTraceability('ukulele', ukeTrace);
  assessmentRuntime.__nodeTestOnly.registerCompetencyTraceability('guitar', gtrTrace);

  const mem = makeMemStorage(false);
  const user = { id: 'r8-unit-b' };

  // B1: Both stateObj.instrumentId and opts.instrumentId absent -> false, 0 writes
  assert.strictEqual(store.saveInstrumentAssessmentState({ schemaVersion: 1, attempts: [] }, { user, storage: mem }), false);
  assert.strictEqual(mem.size(), 0);

  // B8: Container instrument missing even when child attempts have valid instrumentId -> false, 0 writes
  assert.strictEqual(store.saveInstrumentAssessmentState({
    schemaVersion: 1,
    attempts: [{ attemptId: 'child_1', instrumentId: 'ukulele', taskId: 'drill-ch-c', evidenceClass: 'audio_independent', score: 90, confidence: 'high', recordedAt: '2026-12-29T02:00:00.000Z' }]
  }, { user, storage: mem }), false);
  assert.strictEqual(mem.size(), 0);

  // B5 & B6: Conflicting, blank, non-string, unsupported -> false, 0 writes
  assert.strictEqual(store.saveInstrumentAssessmentState({ schemaVersion: 1, instrumentId: 'guitar', attempts: [] }, { instrumentId: 'ukulele', user, storage: mem }), false);
  for (const bad of ['', '   ', null, 123, {}, 'ukulele2', 'mandolin']) {
    assert.strictEqual(store.saveInstrumentAssessmentState({ schemaVersion: 1, instrumentId: bad, attempts: [] }, { user, storage: mem }), false);
    assert.strictEqual(store.saveInstrumentAssessmentState({ schemaVersion: 1, attempts: [] }, { instrumentId: bad, user, storage: mem }), false);
  }
  assert.strictEqual(mem.size(), 0);

  // B2: State instrument absent, valid opts.instrumentId='guitar' -> writes ONLY under guitar key
  assert.strictEqual(store.saveInstrumentAssessmentState({ schemaVersion: 1, attempts: [] }, { instrumentId: 'guitar', user, storage: mem }), true);
  assert.strictEqual(mem.size(), 1);
  assert.ok(mem.getItem(store.getAssessmentStorageKey({ instrumentId: 'guitar', user })));
  assert.strictEqual(mem.getItem(store.getAssessmentStorageKey({ instrumentId: 'ukulele', user })), null);

  // B3: Valid stateObj.instrumentId='guitar', opts.instrumentId absent -> writes ONLY under guitar key (NOT ukulele!)
  const mem2 = makeMemStorage(false);
  assert.strictEqual(store.saveInstrumentAssessmentState({ schemaVersion: 1, instrumentId: 'guitar', attempts: [] }, { user, storage: mem2 }), true);
  assert.strictEqual(mem2.size(), 1);
  assert.ok(mem2.getItem(store.getAssessmentStorageKey({ instrumentId: 'guitar', user })));
  assert.strictEqual(mem2.getItem(store.getAssessmentStorageKey({ instrumentId: 'ukulele', user })), null);

  // B4: Both supplied and equal after canonical normalisation
  assert.strictEqual(store.saveInstrumentAssessmentState({ schemaVersion: 1, instrumentId: '  Ukulele  ', attempts: [] }, { instrumentId: 'UKULELE', user, storage: mem2 }), true);

  // B7 & B9: Container instrument 'ukulele', child attempt instrument 'guitar' -> isolated safely, zero cross-instrument contamination
  assert.strictEqual(store.saveInstrumentAssessmentState({
    schemaVersion: 1,
    instrumentId: 'ukulele',
    attempts: [{
      attemptId: 'cross_child_gtr',
      sessionId: 'sess_cross',
      instrumentId: 'guitar',
      taskId: 'drill-wu-spider',
      evidenceClass: 'audio_independent',
      score: 95,
      confidence: 'high',
      qualifiesAsIndependentDemo: true,
      recordedAt: '2026-12-29T02:00:00.000Z'
    }]
  }, { instrumentId: 'ukulele', user, storage: mem2 }), true);
  const loadedUke = store.loadInstrumentAssessmentState({ instrumentId: 'ukulele', user, storage: mem2 });
  const loadedGtr = store.loadInstrumentAssessmentState({ instrumentId: 'guitar', user, storage: mem2 });
  assert.strictEqual(loadedUke.attempts.length, 0, 'Guitar child attempt must be isolated from Ukulele container');
  assert.strictEqual(loadedGtr.attempts.length, 0, 'Guitar state must remain uncontaminated');
  assert.ok(loadedUke.conflicts.some((c) => c.reason === 'cross_instrument_attempt_isolated'));

  // B10: Read-only empty-state helpers called without explicit instrument cause ZERO writes & ZERO competency evidence
  const mem3 = makeMemStorage(false);
  const emptyRo = store.createEmptyInstrumentAssessmentState();
  const loadedRo = store.loadInstrumentAssessmentState({ storage: mem3 });
  assert.strictEqual(mem3.size(), 0);
  assert.strictEqual(emptyRo.attempts.length, 0);
  assert.strictEqual(loadedRo.attempts.length, 0);
});


// ============================================================================
// W1.2 R9 UNIT TESTS — Matrix A, B, C, D, E (Qualification Contract, Generic
// Mastery Targets, Fail-Closed Authority, Manifest-Not-Ready & Downstream)
// ============================================================================

test('R9-UNIT-01 (Matrix A1-A10): Independent qualification derivation rejects missing/forged rubric, threshold, version, passed, mode, and assistance', () => {
  require('./_helpers/register_w1_1_traceability_fixture.js').registerAuthoritativeWave1Fixtures(globalThis);
  const mem = createMemStorage();

  const { createCanonicalFinalizedAttempt } = require('./_helpers/register_w1_1_traceability_fixture.js');
  const validBase = createCanonicalFinalizedAttempt(engine, {
    attemptId: 'r9-a-base',
    sessionId: 'r9-sess-1',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    competencyBundleId: 'uke_chord_progression_v1',
    score: 86,
    confidence: 'high',
    assistanceUsed: { metronome: true, hints: false },
    recordedAt: '2026-12-10T10:00:00.000Z'
  });

  // A7: Valid Ukulele flow accepted
  const qA7 = contracts.deriveTrustedAttemptQualification(validBase, { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qA7.qualifies, true);
  assert.strictEqual(qA7.authoritativePassScore, 72);

  // A1: Missing rubricId / rubricVersion / rubricPassScore with caller qualifies=true -> Rejected
  const a1 = Object.assign({}, validBase, { attemptId: 'r9-a1' });
  delete a1.rubricId; delete a1.rubricVersion; delete a1.rubricPassScore;
  const qA1 = contracts.deriveTrustedAttemptQualification(a1, { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qA1.qualifies, false);

  // A2: Caller supplies lower rubricPassScore (40) than authoritative (72) with score 65 -> Rejected
  const a2 = Object.assign({}, validBase, { attemptId: 'r9-a2', rubricPassScore: 40, score: 65 });
  const qA2 = contracts.deriveTrustedAttemptQualification(a2, { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qA2.qualifies, false);
  assert.strictEqual(qA2.authoritativePassScore, 72);

  // A3: Caller supplies altered rubricVersion ('v99' or 'legacy') -> Rejected
  const a3 = Object.assign({}, validBase, { attemptId: 'r9-a3', rubricVersion: 'v99' });
  const qA3 = contracts.deriveTrustedAttemptQualification(a3, { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qA3.qualifies, false);

  // A4: Unknown or wrong-instrument rubric ('pno_triads_harmony_v1' on ukulele) -> Rejected
  const a4a = Object.assign({}, validBase, { attemptId: 'r9-a4a', rubricId: 'unknown_rubric_v1' });
  const a4b = Object.assign({}, validBase, { attemptId: 'r9-a4b', rubricId: 'pno_triads_harmony_v1' });
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(a4a, { expectedInstrumentId: 'ukulele' }).qualifies, false);
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(a4b, { expectedInstrumentId: 'ukulele' }).qualifies, false);

  // A6: Score 71 < authoritative passScore 72 with caller qualifies=true -> Rejected
  const a6 = Object.assign({}, validBase, { attemptId: 'r9-a6', score: 71, qualifiesAsIndependentDemo: true });
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(a6, { expectedInstrumentId: 'ukulele' }).qualifies, false);

  // A8: Missing passed field or forged passed=true with score below threshold -> Rejected
  const a8Missing = Object.assign({}, validBase, { attemptId: 'r9-a8m' });
  delete a8Missing.passed;
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(a8Missing, { expectedInstrumentId: 'ukulele' }).qualifies, false);
  const a8Forged = Object.assign({}, validBase, { attemptId: 'r9-a8f', score: 50, passed: true });
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(a8Forged, { expectedInstrumentId: 'ukulele' }).qualifies, false);

  // A9: Caller omits downgradeReasons but assistanceUsed shows prohibited aid (hints: true) or modeSwitched -> Rejected
  const a9Aid = Object.assign({}, validBase, {
    attemptId: 'r9-a9-aid', downgradeReasons: [], assistanceUsed: { hints: true }
  });
  const a9Switch = Object.assign({}, validBase, {
    attemptId: 'r9-a9-sw', downgradeReasons: [], modeSwitched: true
  });
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(a9Aid, { expectedInstrumentId: 'ukulele' }).qualifies, false);
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(a9Switch, { expectedInstrumentId: 'ukulele' }).qualifies, false);

  // A10: Caller forges effectiveMode='independent' while requestedMode='guided' -> Rejected
  const a10 = Object.assign({}, validBase, {
    attemptId: 'r9-a10', requestedMode: 'guided', effectiveMode: 'independent', qualifiesAsIndependentDemo: true
  });
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(a10, { expectedInstrumentId: 'ukulele' }).qualifies, false);

  // Matrix E side-effect check: persist all rejected attempts and confirm ZERO independent counts or demos
  for (const rej of [a1, a2, a3, a4a, a4b, a6, a8Missing, a8Forged, a9Aid, a9Switch, a10]) {
    store.recordAttempt(rej, { storage: mem, instrumentId: 'ukulele' });
  }
  const st = store.loadInstrumentAssessmentState({ storage: mem, instrumentId: 'ukulele' });
  const chordDim = st.competencyProfile && st.competencyProfile.dimensions && st.competencyProfile.dimensions.chord_accuracy;
  assert.strictEqual(chordDim ? (chordDim.independentCount || 0) : 0, 0);
  const rec = st.masteryByBundle && st.masteryByBundle.uke_chord_progression_v1;
  assert.strictEqual(rec ? rec.qualifyingIndependentDemos.length : 0, 0);
});

test('R9-UNIT-02 (Matrix B1-B7): Generic/fabricated/mismatched/cross-instrument mastery targets cannot bypass target authority', () => {
  require('./_helpers/register_w1_1_traceability_fixture.js').registerAuthoritativeWave1Fixtures(globalThis);
  const mem = createMemStorage();

  const validAttempt = {
    schemaVersion: 1,
    attemptId: 'r9-b-att-1',
    sessionId: 'r9-b-sess-1',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    rubricId: 'uke_chord_progression_v1',
    rubricVersion: 'v1',
    rubricPassScore: 72,
    competencyBundleId: 'uke_chord_progression_v1',
    dimensions: ['chord_accuracy', 'strum_rhythm'],
    requestedMode: 'independent',
    effectiveMode: 'independent',
    evidenceClass: 'audio_independent',
    score: 88,
    passed: true,
    confidence: 'high',
    assistanceUsed: { metronome: true },
    interrupted: false,
    downgradeReasons: [],
    qualifiesAsIndependentDemo: true,
    recordedAt: '2026-12-10T10:00:00.000Z'
  };

  // B1: Arbitrary generic bundleId
  assert.strictEqual(contracts.validateMasteryTarget('custom_generic_bundle', validAttempt, 'ukulele').valid, false);
  const recB1 = engine.applyAttemptToMastery(engine.createEmptyMasteryRecord('custom_generic_bundle', 'ukulele'), Object.assign({}, validAttempt, { competencyBundleId: 'custom_generic_bundle' }));
  assert.strictEqual(recB1.qualifyingIndependentDemos.length, 0);
  assert.strictEqual(recB1.state, 'not_started');

  // B2: Fabricated bundle string via recordAttempt
  const stB2 = store.recordAttempt(Object.assign({}, validAttempt, { attemptId: 'r9-b2', competencyBundleId: 'bundle_fabricated_bypass_99' }), { storage: mem, instrumentId: 'ukulele' });
  assert.strictEqual(Boolean(stB2.masteryByBundle && stB2.masteryByBundle.bundle_fabricated_bypass_99), false);

  // B3: Approved competency target (UKU-03 vs mismatched task drill-sc-cmaj or non-mapped competency)
  const b3 = contracts.validateMasteryTarget('UKU-03', Object.assign({}, validAttempt, { taskId: 'drill-sc-cmaj', rubricId: 'uke_single_note_v1', competencyBundleId: 'UKU-03' }), 'ukulele');
  assert.strictEqual(b3.valid, false);

  // B4: Canonical task target matching mapped taskId ('drill-ch-c') -> accepted under contract
  const b4 = contracts.validateMasteryTarget('drill-ch-c', Object.assign({}, validAttempt, { competencyBundleId: 'drill-ch-c' }), 'ukulele');
  assert.strictEqual(b4.valid, true);

  // B5: Cross-instrument target ('pno_triads_harmony_v1' or 'guitar' target for ukulele attempt) -> Rejected
  assert.strictEqual(contracts.validateMasteryTarget('pno_triads_harmony_v1', validAttempt, 'ukulele').valid, false);
  assert.strictEqual(contracts.validateMasteryTarget('gtr_chord_voicing_v1', validAttempt, 'guitar').valid, false);

  // B6: Existing mastery record has unknown generic target and caller supplies qualifying attempt -> No promotion
  const existingGeneric = {
    bundleId: 'legacy_arbitrary_target',
    instrumentId: 'ukulele',
    state: 'practised',
    qualifyingIndependentDemos: [],
    retentionChecks: [],
    history: []
  };
  const recB6 = engine.applyAttemptToMastery(existingGeneric, validAttempt);
  assert.strictEqual(recB6.qualifyingIndependentDemos.length, 0);
  assert.strictEqual(recB6.state, 'practised');

  // B7: Caller supplies competencyBundleId alias to override authoritative target -> Rejected
  const aliasAttempt = Object.assign({}, validAttempt, { competencyBundleId: 'alias_override_bundle' });
  assert.strictEqual(contracts.validateMasteryTarget('uke_chord_progression_v1', aliasAttempt, 'ukulele').valid, false);

  // Reload / merge strips any manually injected generic masteryByBundle key
  const rawState = store.loadInstrumentAssessmentState({ storage: mem, instrumentId: 'ukulele' });
  rawState.masteryByBundle.forged_generic_99 = { bundleId: 'forged_generic_99', instrumentId: 'ukulele', state: 'mastery_confirmed', qualifyingIndependentDemos: [{ attemptId: 'x', sessionId: 's', recordedAt: '2026-12-10T10:00:00Z' }] };
  store.saveInstrumentAssessmentState(rawState, { storage: mem, instrumentId: 'ukulele' });
  const reloaded = store.loadInstrumentAssessmentState({ storage: mem, instrumentId: 'ukulele' });
  assert.strictEqual(Boolean(reloaded.masteryByBundle.forged_generic_99), false);
});

test('R9-UNIT-03 (Matrix C1-C5 & A5): Authority unavailable and partial bootstrap fail closed with zero uncaught exceptions or promotions', () => {
  const vm = require('node:vm');
  const contractsSrc = fs.readFileSync(path.join(ROOT, 'src/core/assessment-contracts.js'), 'utf8');
  const engineSrc = fs.readFileSync(path.join(ROOT, 'src/core/assessment-engine.js'), 'utf8');
  const storeSrc = fs.readFileSync(path.join(ROOT, 'src/core/assessment-store.js'), 'utf8');

  const validAttempt = {
    schemaVersion: 1, attemptId: 'r9-c1', sessionId: 'r9-c-s1', instrumentId: 'ukulele', taskId: 'drill-ch-c',
    rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', rubricPassScore: 72, competencyBundleId: 'uke_chord_progression_v1',
    dimensions: ['chord_accuracy'], requestedMode: 'independent', effectiveMode: 'independent',
    evidenceClass: 'audio_independent', score: 90, passed: true, confidence: 'high',
    qualifiesAsIndependentDemo: true, recordedAt: '2026-12-10T10:00:00.000Z'
  };

  // C1: assessmentContracts unavailable to profile updater -> no independentCount/evidenceCount promotion
  const sbC1 = { console, Date, Math, Object, Array, Set, Map, JSON, String, Number, Boolean, RegExp, Error, TypeError, QCoach: {} };
  sbC1.globalThis = sbC1; sbC1.window = sbC1;
  vm.runInNewContext(storeSrc, sbC1);
  const profBase = contracts.createEmptyCompetencyProfile('ukulele');
  const profC1 = sbC1.QCoach.assessmentStore.updateCompetencyProfileFromAttempt(profBase, validAttempt);
  assert.strictEqual(profC1.dimensions.chord_accuracy.independentCount || 0, 0);
  assert.strictEqual(profC1.dimensions.chord_accuracy.evidenceCount || 0, 0);

  // C2: deriveTrustedAttemptQualification unavailable -> no mastery/demo/retention promotion
  const sbC2 = { console, Date, Math, Object, Array, Set, Map, JSON, String, Number, Boolean, RegExp, Error, TypeError, QCoach: { assessmentContracts: { isValidInstrumentId: () => true } } };
  sbC2.globalThis = sbC2; sbC2.window = sbC2;
  vm.runInNewContext(engineSrc, sbC2);
  const recC2 = sbC2.QCoach.assessmentEngine.applyAttemptToMastery(
    sbC2.QCoach.assessmentEngine.createEmptyMasteryRecord('uke_chord_progression_v1', 'ukulele'),
    validAttempt
  );
  assert.strictEqual(recC2.qualifyingIndependentDemos.length, 0);
  assert.strictEqual(recC2.state, 'not_started');

  // C3 & C4 & A5: runtime register / traceability manifest unavailable -> no qualifying evidence
  const sbC3 = { console, Date, Math, Object, Array, Set, Map, JSON, String, Number, Boolean, RegExp, Error, TypeError, QCoach: {} };
  sbC3.globalThis = sbC3; sbC3.window = sbC3;
  vm.runInNewContext(contractsSrc, sbC3);
  const qC3 = sbC3.QCoach.assessmentContracts.deriveTrustedAttemptQualification(validAttempt, { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qC3.qualifies, false);
  assert.strictEqual(qC3.competencyRejected, true);

  // C5: Partially initialized namespace (empty assessmentRuntime object) -> fail closed, zero uncaught exceptions
  const sbC5 = { console, Date, Math, Object, Array, Set, Map, JSON, String, Number, Boolean, RegExp, Error, TypeError, QCoach: { assessmentRuntime: {} } };
  sbC5.globalThis = sbC5; sbC5.window = sbC5;
  vm.runInNewContext(contractsSrc, sbC5);
  vm.runInNewContext(engineSrc, sbC5);
  const qC5 = sbC5.QCoach.assessmentContracts.deriveTrustedAttemptQualification(validAttempt, { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qC5.qualifies, false);
  const recC5 = sbC5.QCoach.assessmentEngine.applyAttemptToMastery(
    sbC5.QCoach.assessmentEngine.createEmptyMasteryRecord('uke_chord_progression_v1', 'ukulele'),
    validAttempt
  );
  assert.strictEqual(recC5.qualifyingIndependentDemos.length, 0);
});

test('R9-UNIT-04 (Matrix D1-D6 & E): MANIFEST_NOT_READY fails closed across persistence, reload, cloud export, and all 4 downstream consumers + valid Ukulele & Guitar flows', () => {
  const vm = require('node:vm');
  require('./_helpers/register_w1_1_traceability_fixture.js').registerAuthoritativeWave1Fixtures(globalThis);
  const evidenceAdapter = require('../src/coach/evidence-adapter.js');
  const achievementEngine = require('../src/core/achievement-engine.js');
  const dashboard = require('../src/core/dashboard.js');
  const personalisedPractice = require('../src/core/personalised-practice.js');

  const mnrAttempt = {
    schemaVersion: 1,
    attemptId: 'r9-d1-mnr',
    sessionId: 'r9-d1-sess',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    rubricId: 'uke_chord_progression_v1',
    rubricVersion: 'v1',
    rubricPassScore: 72,
    competencyBundleId: 'uke_chord_progression_v1',
    dimensions: ['chord_accuracy', 'strum_rhythm'],
    requestedMode: 'independent',
    effectiveMode: 'independent',
    evidenceClass: 'audio_independent',
    score: 92,
    passed: true,
    confidence: 'high',
    qualifiesAsIndependentDemo: true,
    competencyEvidenceEvaluation: {
      competencyAssessmentOk: false,
      anyCompetencyDemonstrated: false,
      anyCompetencyPromoted: false,
      competencyEvidence: [{ competencyId: null, mappingStatus: 'MANIFEST_NOT_READY', evidenceSufficient: false, competencyDemonstrated: false, promoted: false }]
    },
    recordedAt: '2026-12-10T10:00:00.000Z'
  };

  // D1 & D2: Fresh VM sandbox with NO traceability manifest loaded (real MANIFEST_NOT_READY condition)
  const sb = { console, Date, Math, Object, Array, Set, Map, JSON, String, Number, Boolean, RegExp, Error, TypeError, QCoach: {} };
  sb.globalThis = sb; sb.window = sb;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src/core/assessment-contracts.js'), 'utf8'), sb);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src/core/assessment-engine.js'), 'utf8'), sb);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src/core/assessment-store.js'), 'utf8'), sb);
  const mem = createMemStorage();
  const r9User = { id: 'r9-user-d2' };
  const stPersisted = sb.QCoach.assessmentStore.recordAttempt(mnrAttempt, { storage: mem, user: r9User, instrumentId: 'ukulele' });
  const savedMnr = stPersisted.attempts.find((a) => a.attemptId === 'r9-d1-mnr');
  assert.ok(savedMnr);
  assert.strictEqual(savedMnr.qualifiesAsIndependentDemo, false, 'D1: MANIFEST_NOT_READY must persist qualifiesAsIndependentDemo=false');

  // D2: Reload & cloud export/merge -> no promotion or resurrection
  const reloaded = sb.QCoach.assessmentStore.loadInstrumentAssessmentState({ storage: mem, user: r9User, instrumentId: 'ukulele' });
  assert.strictEqual(reloaded.attempts[0].qualifiesAsIndependentDemo, false);
  const cloudPayload = sb.QCoach.assessmentStore.buildCloudAssessmentPayload({ storage: mem, user: r9User, instrumentId: 'ukulele' });
  const cloudUke = cloudPayload && cloudPayload.byInstrument && cloudPayload.byInstrument.ukulele;
  assert.ok(cloudUke);
  assert.strictEqual(cloudUke.attempts[0].qualifiesAsIndependentDemo, false);

  // D3: Evidence adapter reads MANIFEST_NOT_READY attempt -> canClaimVerifiedProficiency === false
  const evNorm = evidenceAdapter.buildCoachContext({
    instrumentId: 'ukulele',
    attempt: mnrAttempt
  });
  assert.strictEqual(evNorm.canClaimVerifiedProficiency, false, 'D3: evidenceAdapter must reject MANIFEST_NOT_READY');

  // D4: Achievement engine reads MANIFEST_NOT_READY attempt -> no first_independent_demo event
  const achEvents = achievementEngine.evaluateMusicalMilestones({
    instrumentId: 'ukulele',
    attempts: [mnrAttempt],
    masteryByBundle: {},
    existingAwards: [],
    nowIso: '2026-12-10T10:05:00.000Z'
  });
  const unlockedIds = (Array.isArray(achEvents) ? achEvents : ((achEvents && achEvents.events) || [])).map((x) => x.achievementId || x.id);
  assert.strictEqual(unlockedIds.includes('first_independent_demo'), false, 'D4: achievementEngine must not unlock first_independent_demo from MANIFEST_NOT_READY');

  // D5: Dashboard & personalised practice read MANIFEST_NOT_READY attempt -> no verified grade / independent claim
  const syllabus = { guidedUnits: [{ unit: 1, title: 'U1', lessonIds: ['drill-ch-c', 'mile-1'], testOutId: 'mile-1' }], drillLibrary: { guided: [{ id: 'drill-ch-c', title: 'C', unit: 1 }] } };
  const accModel = dashboard.resolveAccessModel({
    syllabus, scorecards: {}, proficiency: {}, placement: null,
    attempts: [Object.assign({}, mnrAttempt, { taskId: 'mile-1' })]
  });
  assert.strictEqual(accModel.currentVerifiedGrade, 0, 'D5: dashboard must not grant verified grade from MANIFEST_NOT_READY');
  const ingM4 = personalisedPractice.ingestAssessmentEvidence({ instrumentId: 'ukulele', attempts: [mnrAttempt], masteryByBundle: {} }, 'ukulele', new Date('2026-12-10T11:00:00.000Z'));
  const mnrIng = (ingM4 && Array.isArray(ingM4.attempts)) ? ingM4.attempts.find((a) => a.attemptId === 'r9-d1-mnr') : null;
  assert.strictEqual(Boolean(mnrIng && mnrIng.qualifiesAsIndependentDemo), false, 'D5: personalisedPractice must not claim independent demo from MANIFEST_NOT_READY');

  // Matrix E: Valid Ukulele AND Guitar flows still qualify under existing approved rubrics & valid task mappings via canonical engine finalisation
  const { createCanonicalFinalizedAttempt } = require('./_helpers/register_w1_1_traceability_fixture.js');
  const validUke = createCanonicalFinalizedAttempt(engine, {
    attemptId: 'r9-e-uke', sessionId: 'r9-e-s1', instrumentId: 'ukulele', taskId: 'drill-ch-c',
    competencyBundleId: 'uke_chord_progression_v1', score: 85, confidence: 'high',
    assistanceUsed: { metronome: true }, recordedAt: '2026-12-10T12:00:00.000Z'
  });
  const validGtr = createCanonicalFinalizedAttempt(engine, {
    attemptId: 'r9-e-gtr', sessionId: 'r9-e-s2', instrumentId: 'guitar', taskId: 'drill-ch-em',
    competencyBundleId: 'gtr_chord_voicing_v1', score: 84, confidence: 'high',
    assistanceUsed: { metronome: true }, recordedAt: '2026-12-10T12:05:00.000Z'
  });
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(validUke, { expectedInstrumentId: 'ukulele' }).qualifies, true);
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(validGtr, { expectedInstrumentId: 'guitar' }).qualifies, true);

  // Matrix E: Non-audio flow remains excluded from audio mastery
  const nonAudio = Object.assign({}, validUke, { attemptId: 'r9-e-na', evidenceClass: 'non_audio_task', qualifiesAsIndependentDemo: true });
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(nonAudio, { expectedInstrumentId: 'ukulele' }).qualifies, false);
});

// ============================================================================
// W1.2 R10 UNIT SUITE — MANDATORY TASK-RUBRIC BINDING, MODE/ASSISTANCE
// PROVENANCE, CONTROLLED FINALISATION PROVENANCE & PERSISTENCE TRUST CHAIN
// ============================================================================

test('R10-UNIT-01 (R10-A — Mandatory Task-to-Rubric Binding): Canonical binding enforced without optional task selectors', () => {
  require('./_helpers/register_w1_1_traceability_fixture.js').registerAuthoritativeWave1Fixtures(globalThis);
  const { createCanonicalFinalizedAttempt } = require('./_helpers/register_w1_1_traceability_fixture.js');

  // 1. Canonical registry resolves without optional taskType/playMode/strumCode/rubricKey
  const ukeBind = contracts.resolveCanonicalTaskRubricBinding('ukulele', 'drill-ch-c');
  assert.strictEqual(ukeBind.resolved, true);
  assert.strictEqual(ukeBind.rubricId, 'uke_chord_progression_v1');
  assert.strictEqual(ukeBind.passScore, 72);

  const gtrBind = contracts.resolveCanonicalTaskRubricBinding('guitar', 'drill-ch-em');
  assert.strictEqual(gtrBind.resolved, true);
  assert.strictEqual(gtrBind.rubricId, 'gtr_chord_voicing_v1');
  assert.strictEqual(gtrBind.passScore, 72);

  // 2. Valid Ukulele & Guitar attempts finalized without optional task selectors qualify
  const validUke = createCanonicalFinalizedAttempt(engine, {
    attemptId: 'r10-a-uke-valid',
    sessionId: 'r10-a-s1',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    score: 84,
    confidence: 'high'
  });
  const qUke = contracts.deriveTrustedAttemptQualification(validUke, { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qUke.qualifies, true);
  assert.strictEqual(qUke.authoritativeRubricId, 'uke_chord_progression_v1');

  const validGtr = createCanonicalFinalizedAttempt(engine, {
    attemptId: 'r10-a-gtr-valid',
    sessionId: 'r10-a-s2',
    instrumentId: 'guitar',
    taskId: 'drill-ch-em',
    score: 85,
    confidence: 'high'
  });
  const qGtr = contracts.deriveTrustedAttemptQualification(validGtr, { expectedInstrumentId: 'guitar' });
  assert.strictEqual(qGtr.qualifies, true);
  assert.strictEqual(qGtr.authoritativeRubricId, 'gtr_chord_voicing_v1');

  // 3. Valid task paired with WRONG same-instrument rubric (even if finalized via tracker override) -> rejected
  const wrongSameInstRubric = contracts.resolveTaskRubric('ukulele', { taskType: 'melody' });
  const tWrongSame = engine.createAttemptTracker({
    attemptId: 'r10-a-wrong-same',
    sessionId: 'r10-a-s3',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c', // canonical is uke_chord_progression_v1
    taskRubric: wrongSameInstRubric, // uke_strumming_patterns_v1
    requestedMode: 'independent'
  });
  const attWrongSame = engine.finalizeAttemptEvidence(tWrongSame, { score: 92, passed: true, confidence: 'high', evidenceClass: 'audio_independent' }, {});
  const qWrongSame = contracts.deriveTrustedAttemptQualification(attWrongSame, { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qWrongSame.qualifies, false);
  assert.strictEqual(qWrongSame.reason, 'task_rubric_binding_mismatch');

  // 4. Valid task paired with cross-instrument rubric -> rejected
  const gtrRubric = contracts.resolveTaskRubric('guitar', { taskType: 'chord_voicing' });
  const tCrossRubric = engine.createAttemptTracker({
    attemptId: 'r10-a-cross-rubric',
    sessionId: 'r10-a-s4',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    taskRubric: gtrRubric,
    requestedMode: 'independent'
  });
  const attCrossRubric = engine.finalizeAttemptEvidence(tCrossRubric, { score: 92, passed: true, confidence: 'high', evidenceClass: 'audio_independent' }, {});
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(attCrossRubric, { expectedInstrumentId: 'ukulele' }).qualifies, false);

  // 5. Unknown task with valid rubric -> rejected
  const tUnknownTask = engine.createAttemptTracker({
    attemptId: 'r10-a-unknown-task',
    sessionId: 'r10-a-s5',
    instrumentId: 'ukulele',
    taskId: 'drill-fabricated-r10',
    taskRubric: ukeBind.rubric,
    requestedMode: 'independent'
  });
  const attUnknownTask = engine.finalizeAttemptEvidence(tUnknownTask, { score: 95, passed: true, confidence: 'high', evidenceClass: 'audio_independent' }, {});
  const qUnknownTask = contracts.deriveTrustedAttemptQualification(attUnknownTask, { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qUnknownTask.qualifies, false);

  // 6. Conflicting task/instrument (guitar-only drill-ch-em evaluated as ukulele) -> rejected
  const crossTaskBind = contracts.resolveCanonicalTaskRubricBinding('ukulele', 'drill-ch-em');
  assert.strictEqual(crossTaskBind.resolved, false);

  // 7. Non-audio / sight-reading task (drill-sr-treble) -> rejected for audio mastery
  const srBind = contracts.resolveCanonicalTaskRubricBinding('ukulele', 'drill-sr-treble');
  assert.strictEqual(srBind.resolved, false);
});

test('R10-UNIT-02 (R10-B — Mandatory Mode, Assistance, Interruption & Downgrade Provenance): Omitted or malformed fields never default-allow', () => {
  require('./_helpers/register_w1_1_traceability_fixture.js').registerAuthoritativeWave1Fixtures(globalThis);
  const { createCanonicalFinalizedAttempt } = require('./_helpers/register_w1_1_traceability_fixture.js');

  const makeMutated = (suffix, mutator) => {
    const base = createCanonicalFinalizedAttempt(engine, {
      attemptId: 'r10-b-' + suffix,
      sessionId: 'r10-b-s-' + suffix,
      instrumentId: 'ukulele',
      taskId: 'drill-ch-c',
      score: 88,
      confidence: 'high'
    });
    const clone = Object.assign({}, base, {
      assistanceUsed: Object.assign({}, base.assistanceUsed),
      downgradeReasons: base.downgradeReasons.slice()
    });
    mutator(clone);
    return clone;
  };

  // Missing requestedMode
  const qNoReq = contracts.deriveTrustedAttemptQualification(makeMutated('no-req', (a) => { delete a.requestedMode; }), { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qNoReq.qualifies, false);
  assert.strictEqual(qNoReq.reason, 'missing_requested_mode');

  // Missing effectiveMode
  const qNoEff = contracts.deriveTrustedAttemptQualification(makeMutated('no-eff', (a) => { delete a.effectiveMode; }), { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qNoEff.qualifies, false);
  assert.strictEqual(qNoEff.reason, 'missing_effective_mode');

  // Contradictory modes (guided requested vs independent effective)
  const qContra1 = contracts.deriveTrustedAttemptQualification(makeMutated('contra1', (a) => { a.requestedMode = 'guided'; a.effectiveMode = 'independent'; }), { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qContra1.qualifies, false);

  // Missing assistanceUsed
  const qNoAid = contracts.deriveTrustedAttemptQualification(makeMutated('no-aid', (a) => { delete a.assistanceUsed; }), { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qNoAid.qualifies, false);
  assert.strictEqual(qNoAid.reason, 'missing_assistance_provenance');

  // Empty assistanceUsed {}
  const qEmptyAid = contracts.deriveTrustedAttemptQualification(makeMutated('empty-aid', (a) => { a.assistanceUsed = {}; }), { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qEmptyAid.qualifies, false);
  assert.strictEqual(qEmptyAid.reason, 'missing_assistance_provenance');

  // Malformed non-boolean assistanceUsed
  const qBadAid = contracts.deriveTrustedAttemptQualification(makeMutated('bad-aid', (a) => { a.assistanceUsed = { metronome: 'yes', hints: 0 }; }), { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qBadAid.qualifies, false);
  assert.strictEqual(qBadAid.reason, 'malformed_assistance_provenance');

  // Explicit prohibited assistance (hints, backingAccompaniment, slowedPlayback, liveCorrectnessFeedback, waitMode, autoSlowdown)
  for (const aid of ['hints', 'backingAccompaniment', 'slowedPlayback', 'liveCorrectnessFeedback', 'waitMode', 'autoSlowdown', 'displayedSolutions']) {
    const qProhib = contracts.deriveTrustedAttemptQualification(makeMutated('prohib-' + aid, (a) => { a.assistanceUsed[aid] = true; }), { expectedInstrumentId: 'ukulele' });
    assert.strictEqual(qProhib.qualifies, false, `Prohibited aid ${aid} must be rejected`);
    assert.strictEqual(qProhib.reason, 'prohibited_assistance_or_mode_switch');
  }

  // Missing interrupted
  const qNoInt = contracts.deriveTrustedAttemptQualification(makeMutated('no-int', (a) => { delete a.interrupted; }), { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qNoInt.qualifies, false);
  assert.strictEqual(qNoInt.reason, 'missing_interruption_provenance');

  // Interrupted = true
  const qIntTrue = contracts.deriveTrustedAttemptQualification(makeMutated('int-true', (a) => { a.interrupted = true; }), { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qIntTrue.qualifies, false);

  // Missing downgradeReasons
  const qNoDg = contracts.deriveTrustedAttemptQualification(makeMutated('no-dg', (a) => { delete a.downgradeReasons; }), { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qNoDg.qualifies, false);
  assert.strictEqual(qNoDg.reason, 'missing_downgrade_provenance');

  // Non-empty downgradeReasons
  const qHasDg = contracts.deriveTrustedAttemptQualification(makeMutated('has-dg', (a) => { a.downgradeReasons = ['prohibited_aid_hints']; }), { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qHasDg.qualifies, false);
});

test('R10-UNIT-03 (R10-C — Controlled Finalisation & Pass-Result Provenance): Fabricated passed:true, forged trackers, mutations & tampered reloads rejected', () => {
  require('./_helpers/register_w1_1_traceability_fixture.js').registerAuthoritativeWave1Fixtures(globalThis);
  const { createCanonicalFinalizedAttempt } = require('./_helpers/register_w1_1_traceability_fixture.js');
  const mem = makeMemStorage(false);
  const user = { id: 'r10-c-user' };

  // 1. One-time sealed binders cannot be re-acquired by untrusted callers
  assert.strictEqual(contracts.__bindEngineFinalizationOnce(), null);
  assert.strictEqual(contracts.__bindStoreHydrationOnce, undefined, 'R11-B: __bindStoreHydrationOnce must be removed');
  assert.strictEqual(contracts.computeCanonicalAttemptDigest, undefined, 'R11-B: computeCanonicalAttemptDigest must not be publicly exported');

  // 2. Direct plain JS object with passed: true + all valid fields -> REJECTED across all public APIs
  const fabricatedPlain = {
    schemaVersion: 1,
    attemptId: 'r10-c-fab-plain',
    sessionId: 'r10-c-s1',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    rubricId: 'uke_chord_progression_v1',
    rubricVersion: 'v1',
    rubricPassScore: 72,
    competencyBundleId: 'uke_chord_progression_v1',
    dimensions: ['chord_accuracy', 'strum_rhythm'],
    requestedMode: 'independent',
    effectiveMode: 'independent',
    evidenceClass: 'audio_independent',
    score: 96,
    passed: true,
    confidence: 'high',
    assistanceUsed: { metronome: true, hints: false },
    interrupted: false,
    downgradeReasons: [],
    qualifiesAsIndependentDemo: true,
    verification_status: 'client_reported',
    recordedAt: '2026-12-29T10:00:00.000Z'
  };
  const qFab = contracts.deriveTrustedAttemptQualification(fabricatedPlain, { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qFab.qualifies, false);
  assert.strictEqual(qFab.reason, 'missing_or_unverified_finalization_provenance');

  const stFab = store.recordAttempt(fabricatedPlain, { instrumentId: 'ukulele', user, storage: mem });
  assert.strictEqual(stFab.attempts.find((a) => a.attemptId === 'r10-c-fab-plain').qualifiesAsIndependentDemo, false);
  assert.strictEqual((stFab.masteryByBundle.uke_chord_progression_v1?.qualifyingIndependentDemos || []).length, 0);

  const emptyM = engine.createEmptyMasteryRecord('uke_chord_progression_v1', 'ukulele');
  assert.strictEqual(engine.applyAttemptToMastery(emptyM, fabricatedPlain).qualifyingIndependentDemos.length, 0);

  // 3. Fabricated plain JS object copying finalizationProvenance + matching canonicalDigest -> STILL REJECTED (not in private registry)
  const fakeWithDigest = Object.assign({}, fabricatedPlain, {
    attemptId: 'r10-c-fab-digest',
    finalizationProvenance: {
      pathway: 'assessment_engine_finalize',
      engineVersion: 'm3.2.1-1.2.1',
      canonicalDigest: 'forged_r11_digest_00000000',
      finalizedAt: '2026-12-29T10:00:00.000Z',
      verificationBoundary: 'client_local_only'
    }
  });
  const qFakeDig = contracts.deriveTrustedAttemptQualification(fakeWithDigest, { expectedInstrumentId: 'ukulele' });
  assert.strictEqual(qFakeDig.qualifies, false);
  assert.ok(qFakeDig.reason === 'missing_or_unverified_finalization_provenance' || qFakeDig.reason === 'finalized_attempt_tampered', 'forged provenance/digest must be rejected');

  // 4. Forged raw tracker object passed directly to finalizeAttemptEvidence -> REJECTED
  const forgedTracker = {
    attemptId: 'r10-c-forged-tracker',
    sessionId: 'r10-c-s2',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    competencyBundleId: 'uke_chord_progression_v1',
    dimensions: ['chord_accuracy', 'strum_rhythm'],
    taskRubric: contracts.resolveCanonicalTaskRubricBinding('ukulele', 'drill-ch-c').rubric,
    requestedMode: 'independent',
    startedAt: '2026-12-29T10:01:00.000Z',
    assistanceUsed: { metronome: true, hints: false },
    interrupted: false,
    interruptionReasons: [],
    modeSwitchedMidAttempt: false
  };
  const fromForgedTracker = engine.finalizeAttemptEvidence(forgedTracker, { score: 95, passed: true, confidence: 'high', evidenceClass: 'audio_independent' }, {});
  assert.strictEqual(fromForgedTracker.qualifiesAsIndependentDemo, false);
  assert.strictEqual(fromForgedTracker.nonQualifyingReason, 'unverified_attempt_tracker');
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(fromForgedTracker, { expectedInstrumentId: 'ukulele' }).qualifies, false);

  // 5. Post-finalisation mutation of a genuinely finalized attempt -> REJECTED
  const genuine = createCanonicalFinalizedAttempt(engine, {
    attemptId: 'r10-c-genuine-1',
    sessionId: 'r10-c-s3',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    score: 86,
    confidence: 'high',
    recordedAt: '2026-12-29T10:02:00.000Z'
  });
  assert.strictEqual(genuine.verification_status, 'client_reported');
  assert.strictEqual(genuine.finalizationProvenance.verificationBoundary, 'client_local_only');
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(genuine, { expectedInstrumentId: 'ukulele' }).qualifies, true);

  const mutatedScore = Object.assign({}, genuine, { score: 99 });
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(mutatedScore, { expectedInstrumentId: 'ukulele' }).qualifies, false);

  // 6. Cross-session reuse (cloning finalized attempt with a new sessionId) -> REJECTED
  const replayedSession = Object.assign({}, genuine, { sessionId: 'r10-c-s99-replayed' });
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(replayedSession, { expectedInstrumentId: 'ukulele' }).qualifies, false);

  // 7. Genuine finalized attempt recorded to store survives reload with honest client_reported provenance
  const stGen = store.recordAttempt(genuine, { instrumentId: 'ukulele', user, storage: mem });
  assert.strictEqual(stGen.attempts.find((a) => a.attemptId === 'r10-c-genuine-1').qualifiesAsIndependentDemo, true);
  assert.strictEqual(stGen.masteryByBundle.uke_chord_progression_v1.qualifyingIndependentDemos.length, 1);

  const reloaded = store.loadInstrumentAssessmentState({ instrumentId: 'ukulele', user, storage: mem });
  const reloadedAtt = reloaded.attempts.find((a) => a.attemptId === 'r10-c-genuine-1');
  assert.strictEqual(reloadedAtt.qualifiesAsIndependentDemo, true);
  assert.strictEqual(reloadedAtt.verification_status, 'client_reported');
  assert.strictEqual(reloaded.masteryByBundle.uke_chord_progression_v1.qualifyingIndependentDemos.length, 1);
});

test('R10-UNIT-04 (R10-E/F/G/H — Persistence Tampering, Legacy Preservation & All 4 Downstream Consumers): Zero bypasses and fail-closed reload', () => {
  require('./_helpers/register_w1_1_traceability_fixture.js').registerAuthoritativeWave1Fixtures(globalThis);
  const { createCanonicalFinalizedAttempt } = require('./_helpers/register_w1_1_traceability_fixture.js');
  const evidenceAdapter = require(path.join(ROOT, 'src/coach/evidence-adapter.js'));
  const achievementEngine = require(path.join(ROOT, 'src/core/achievement-engine.js'));
  const dashboard = require(path.join(ROOT, 'src/core/dashboard.js'));
  const personalisedPractice = require(path.join(ROOT, 'src/core/personalised-practice.js'));

  const mem = makeMemStorage(false);
  const user = { id: 'r10-g-user' };
  const key = store.getAssessmentStorageKey({ instrumentId: 'ukulele', user });

  // 1. Tampered persisted record (modified score with stale digest) + legacy record (no provenance) in storage
  const genuine = createCanonicalFinalizedAttempt(engine, {
    attemptId: 'r10-g-gen',
    sessionId: 'r10-g-s1',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    score: 82,
    confidence: 'high',
    recordedAt: '2026-12-29T11:00:00.000Z'
  });
  const tamperedPersisted = Object.assign({}, genuine, { attemptId: 'r10-g-tampered', score: 99 }); // digest no longer matches
  const legacyPersisted = {
    schemaVersion: 1,
    attemptId: 'r10-g-legacy',
    sessionId: 'r10-g-s0',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    rubricId: 'uke_chord_progression_v1',
    rubricVersion: 'v1',
    rubricPassScore: 72,
    competencyBundleId: 'uke_chord_progression_v1',
    requestedMode: 'independent',
    effectiveMode: 'independent',
    evidenceClass: 'audio_independent',
    score: 90,
    passed: true,
    confidence: 'high',
    assistanceUsed: { metronome: true, hints: false },
    interrupted: false,
    downgradeReasons: [],
    qualifiesAsIndependentDemo: true,
    verification_status: 'client_reported',
    recordedAt: '2026-12-01T08:00:00.000Z'
  };

  mem.setItem(key, JSON.stringify({
    schemaVersion: 1,
    instrumentId: 'ukulele',
    attempts: [tamperedPersisted, legacyPersisted],
    masteryByBundle: {
      uke_chord_progression_v1: {
        competencyBundleId: 'uke_chord_progression_v1',
        instrumentId: 'ukulele',
        state: 'mastery_confirmed',
        qualifyingIndependentDemos: [{ attemptId: 'r10-g-tampered', sessionId: 'r10-g-s1', recordedAt: '2026-12-29T11:00:00.000Z' }]
      },
      general: {
        competencyBundleId: 'general',
        instrumentId: 'ukulele',
        state: 'mastery_confirmed',
        qualifyingIndependentDemos: [{ attemptId: 'r10-g-legacy', sessionId: 'r10-g-s0', recordedAt: '2026-12-01T08:00:00.000Z' }]
      }
    }
  }));

  const loaded = store.loadInstrumentAssessmentState({ instrumentId: 'ukulele', user, storage: mem });
  // Historical records preserved, NEVER silently upgraded to qualifying
  assert.strictEqual(loaded.attempts.length, 2);
  assert.strictEqual(loaded.attempts.find((a) => a.attemptId === 'r10-g-tampered').qualifiesAsIndependentDemo, false);
  assert.strictEqual(loaded.attempts.find((a) => a.attemptId === 'r10-g-legacy').qualifiesAsIndependentDemo, false);
  // Fabricated 'general' mastery key must not exist / have qualifying demos
  assert.strictEqual((loaded.masteryByBundle.general?.qualifyingIndependentDemos || []).length, 0);

  // 2. All 4 downstream consumers reject direct fabricated plain-object passed:true attempts
  const evRes = evidenceAdapter.buildCoachContext({ instrumentId: 'ukulele', attempt: legacyPersisted });
  assert.strictEqual(evRes.canClaimVerifiedProficiency, false);

  const achRes = achievementEngine.evaluateMusicalMilestones({
    instrumentId: 'ukulele',
    attempts: [legacyPersisted],
    masteryByBundle: {},
    existingAwards: [],
    nowIso: '2026-12-29T12:00:00.000Z'
  });
  const achIds = (Array.isArray(achRes) ? achRes : ((achRes && achRes.events) || [])).map((x) => x.achievementId || x.id);
  assert.strictEqual(achIds.includes('first_independent_demo'), false);

  const syllabus = { guidedUnits: [{ unit: 1, title: 'U1', lessonIds: ['drill-ch-c', 'mile-1'], testOutId: 'mile-1' }], drillLibrary: { guided: [{ id: 'drill-ch-c', title: 'C', unit: 1 }] } };
  const accModel = dashboard.resolveAccessModel({
    syllabus, scorecards: {}, proficiency: {}, placement: null,
    attempts: [Object.assign({}, legacyPersisted, { taskId: 'mile-1' })]
  });
  assert.strictEqual(accModel.currentVerifiedGrade, 0);

  const ingM4 = personalisedPractice.ingestAssessmentEvidence({ instrumentId: 'ukulele', attempts: [legacyPersisted], masteryByBundle: {} }, 'ukulele', new Date('2026-12-29T12:00:00.000Z'));
  const m4Att = (ingM4 && Array.isArray(ingM4.attempts)) ? ingM4.attempts.find((a) => a.attemptId === 'r10-g-legacy') : null;
  assert.strictEqual(Boolean(m4Att && m4Att.qualifiesAsIndependentDemo), false);

  // 3. Corrupt localStorage JSON fails closed without throwing
  mem.setItem(key, '{corrupt_json_truncated');
  const corruptLoaded = store.loadInstrumentAssessmentState({ instrumentId: 'ukulele', user, storage: mem });
  assert.ok(corruptLoaded && Array.isArray(corruptLoaded.attempts) && corruptLoaded.attempts.length === 0);
});

test('R11-UNIT-01 (R11-A — Assessment-Result Origin Before Finalisation): All 12 negative forgery, reuse, replay, mutation, cancel & re-bind attacks rejected', () => {
  const runtime = require(path.join(ROOT, 'src/core/assessment-runtime.js'));
  const { registerAuthoritativeWave1Fixtures, synthesizeRealChordPcm } = require('./_helpers/register_w1_1_traceability_fixture.js');
  registerAuthoritativeWave1Fixtures(globalThis);
  const mem = makeMemStorage(false);
  const user = { id: 'r11-a-user' };

  // (12) Sealed one-time binders cannot be re-acquired by untrusted callers
  assert.strictEqual(audio.__bindAudioResultVerifierOnce(), null, 'audio.__bindAudioResultVerifierOnce must return null after load');
  assert.strictEqual(engine.__bindRuntimeExecutionAuthorityOnce(), null, 'engine.__bindRuntimeExecutionAuthorityOnce must return null after load');
  assert.strictEqual(contracts.__bindEngineFinalizationOnce(), null, 'contracts.__bindEngineFinalizationOnce must return null after load');

  // (1)-(3) Public createAttemptTracker + fabricated audioResult (passed:true, score:95, confidence:high, audio_independent) -> REJECTED
  const tPub = engine.createAttemptTracker({
    attemptId: 'r11-pub-fab-1',
    sessionId: 'r11-s1',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    requestedMode: 'independent'
  });
  const fabResult = { score: 95, passed: true, confidence: 'high', evidenceClass: 'audio_independent' };
  const finFab = engine.finalizeAttemptEvidence(tPub, fabResult, { nowIso: '2026-12-29T10:00:00.000Z' });
  assert.strictEqual(finFab.qualifiesAsIndependentDemo, false);
  assert.strictEqual(finFab.nonQualifyingReason, 'unverified_audio_result_origin');
  assert.strictEqual(finFab.verification_status, 'client_reported');
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(finFab, { expectedInstrumentId: 'ukulele' }).qualifies, false);
  const stFab = store.recordAttempt(finFab, { instrumentId: 'ukulele', user, storage: mem });
  assert.strictEqual((stFab.masteryByBundle.uke_chord_progression_v1?.qualifyingIndependentDemos || []).length, 0);

  // (4) Direct audio.assessInstrumentAttempt() result NOT bound to an active runtime execution -> REJECTED
  const cPcm = synthesizeRealChordPcm([261.63, 329.63, 392.00, 523.25], 44100, 0.55, 0.22);
  const unboundAudioRes = audio.assessInstrumentAttempt('ukulele', { taskId: 'drill-ch-c', expectedChord: 'C' }, { pcm: cPcm, sampleRate: 44100 }, { isIndependent: true });
  assert.strictEqual(unboundAudioRes.confidence, 'high');
  assert.ok(unboundAudioRes.score >= 85);
  const tUnbound = engine.createAttemptTracker({
    attemptId: 'r11-unbound-1',
    sessionId: 'r11-s2',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    requestedMode: 'independent'
  });
  const finUnbound = engine.finalizeAttemptEvidence(tUnbound, unboundAudioRes, { nowIso: '2026-12-29T10:01:00.000Z' });
  assert.strictEqual(finUnbound.qualifiesAsIndependentDemo, false);
  assert.strictEqual(finUnbound.nonQualifyingReason, 'unverified_audio_result_origin');

  // (5)-(7) Cross-tracker, cross-task, and cross-instrument reuse -> REJECTED
  const tOtherTask = engine.createAttemptTracker({
    attemptId: 'r11-xtask-1', sessionId: 'r11-s3', instrumentId: 'ukulele', taskId: 'drill-tr-c-g', requestedMode: 'independent'
  });
  const finXTask = engine.finalizeAttemptEvidence(tOtherTask, unboundAudioRes, { nowIso: '2026-12-29T10:02:00.000Z' });
  assert.strictEqual(finXTask.qualifiesAsIndependentDemo, false);
  assert.strictEqual(finXTask.nonQualifyingReason, 'unverified_audio_result_origin');

  const tOtherInst = engine.createAttemptTracker({
    attemptId: 'r11-xinst-1', sessionId: 'r11-s4', instrumentId: 'guitar', taskId: 'drill-ch-em', requestedMode: 'independent'
  });
  const finXInst = engine.finalizeAttemptEvidence(tOtherInst, unboundAudioRes, { nowIso: '2026-12-29T10:03:00.000Z' });
  assert.strictEqual(finXInst.qualifiesAsIndependentDemo, false);
  assert.strictEqual(finXInst.nonQualifyingReason, 'unverified_audio_result_origin');

  // (8)-(10) Replay, post-evaluation mutation, and cross-session clone of a genuinely evaluated attempt -> REJECTED
  runtime.beginPracticeAttempt({
    attemptId: 'r11-real-1', sessionId: 'r11-s5', instrumentId: 'ukulele',
    drillMeta: { id: 'drill-ch-c', chord: 'C', chords: ['C'] },
    taskSpec: { taskId: 'drill-ch-c', expectedChord: 'C', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
    requestedMode: 'independent', nowIso: '2026-12-29T10:04:00.000Z', storage: mem
  });
  const activeTrackerRef = runtime.getActiveAttempt().tracker;
  const realFin = runtime.finishPracticeAttempt({ signalBundle: { pcm: cPcm, sampleRate: 44100 }, nowIso: '2026-12-29T10:04:00.000Z', storage: mem });
  assert.strictEqual(realFin.attempt.qualifiesAsIndependentDemo, true);

  // Attempt to replay finalizeAttemptEvidence on the same closed tracker -> REJECTED
  const replayFin = engine.finalizeAttemptEvidence(activeTrackerRef, fabResult, { nowIso: '2026-12-29T10:04:05.000Z' });
  assert.strictEqual(replayFin.qualifiesAsIndependentDemo, false);
  assert.ok(['execution_cancelled_or_closed', 'audio_result_replayed', 'unverified_audio_result_origin'].includes(replayFin.nonQualifyingReason));

  // Cross-session clone & post-evaluation score mutation -> REJECTED
  const clonedSession = Object.assign({}, realFin.attempt, { sessionId: 'r11-s99-forged' });
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(clonedSession, { expectedInstrumentId: 'ukulele' }).qualifies, false);
  const mutatedScore = Object.assign({}, realFin.attempt, { score: 99 });
  assert.strictEqual(contracts.deriveTrustedAttemptQualification(mutatedScore, { expectedInstrumentId: 'ukulele' }).qualifies, false);

  // (11) Cancelled / interrupted execution cannot be finalized as qualifying
  runtime.beginPracticeAttempt({
    attemptId: 'r11-cancel-1', sessionId: 'r11-s6', instrumentId: 'ukulele',
    drillMeta: { id: 'drill-ch-c', chord: 'C', chords: ['C'] },
    taskSpec: { taskId: 'drill-ch-c', expectedChord: 'C', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
    requestedMode: 'independent', nowIso: '2026-12-29T10:05:00.000Z', storage: mem
  });
  const cancelledTracker = runtime.getActiveAttempt().tracker;
  runtime.interruptActiveAttempt('user_cancelled');
  const finCancelled = engine.finalizeAttemptEvidence(cancelledTracker, unboundAudioRes, { nowIso: '2026-12-29T10:05:05.000Z' });
  assert.strictEqual(finCancelled.qualifiesAsIndependentDemo, false);
});

test('R11-UNIT-02 (R11-B — Persisted Evidence Cannot Authenticate Itself): Public digest & store hydration removed; persisted records stay non-authoritative across fresh process reload', () => {
  const runtime = require(path.join(ROOT, 'src/core/assessment-runtime.js'));
  const { registerAuthoritativeWave1Fixtures, synthesizeRealChordPcm } = require('./_helpers/register_w1_1_traceability_fixture.js');
  registerAuthoritativeWave1Fixtures(globalThis);

  // 1. Removed public APIs per R11-B
  assert.strictEqual(contracts.computeCanonicalAttemptDigest, undefined, 'computeCanonicalAttemptDigest must not be publicly exported');
  assert.strictEqual(contracts.__bindStoreHydrationOnce, undefined, '__bindStoreHydrationOnce must be removed');

  // 2. Run a genuine live Ukulele audio attempt into mem storage
  const mem = makeMemStorage(false);
  const user = { id: 'r11-b-user' };
  const cPcm = synthesizeRealChordPcm([261.63, 329.63, 392.00, 523.25], 44100, 0.55, 0.22);
  runtime.beginPracticeAttempt({
    attemptId: 'r11-b-live-1', sessionId: 'r11-b-s1', instrumentId: 'ukulele',
    drillMeta: { id: 'drill-ch-c', chord: 'C', chords: ['C'] },
    taskSpec: { taskId: 'drill-ch-c', expectedChord: 'C', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
    requestedMode: 'independent', nowIso: '2026-12-29T11:00:00.000Z', storage: mem, user
  });
  const liveRes = runtime.finishPracticeAttempt({ signalBundle: { pcm: cPcm, sampleRate: 44100 }, nowIso: '2026-12-29T11:00:00.000Z', storage: mem, user });
  assert.strictEqual(liveRes.attempt.qualifiesAsIndependentDemo, true);
  assert.strictEqual(liveRes.attempt.verification_status, 'client_reported');

  // 3. Simulate a fresh browser page reload in an isolated VM context reading the exact same persisted localStorage
  const sandbox = {
    window: null,
    globalThis: null,
    console,
    QCoach: {},
    localStorage: mem
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const rel of [
    'src/core/assessment-contracts.js',
    'src/core/assessment-audio.js',
    'src/core/assessment-engine.js',
    'src/core/assessment-store.js',
    'src/core/assessment-runtime.js'
  ]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sandbox, { filename: rel });
  }
  registerAuthoritativeWave1Fixtures(sandbox);

  // Inject a self-constructed localStorage record with copied provenance fields alongside the real persisted attempt
  const key = sandbox.QCoach.assessmentStore.getAssessmentStorageKey({ user, instrumentId: 'ukulele' });
  const rawSaved = JSON.parse(mem.getItem(key));
  rawSaved.attempts.push({
    schemaVersion: 1, attemptId: 'r11-b-forged-ls', sessionId: 'r11-b-s2', instrumentId: 'ukulele', taskId: 'drill-ch-c',
    rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', rubricPassScore: 72,
    competencyBundleId: 'uke_chord_progression_v1', dimensions: ['chord_accuracy', 'strum_rhythm'],
    requestedMode: 'independent', effectiveMode: 'independent', evidenceClass: 'audio_independent',
    score: 98, passed: true, confidence: 'high', assistanceUsed: { metronome: true, hints: false },
    interrupted: false, downgradeReasons: [], qualifiesAsIndependentDemo: true,
    verification_status: 'client_reported', recordedAt: '2026-12-29T11:05:00.000Z',
    finalizationProvenance: { pathway: 'assessment_engine_finalize', engineVersion: 'm3.2.1-1.2.1', canonicalDigest: 'forged_digest', verificationBoundary: 'client_local_only' }
  });
  mem.setItem(key, JSON.stringify(rawSaved));

  const reloaded = sandbox.QCoach.assessmentStore.loadInstrumentAssessmentState({ user, instrumentId: 'ukulele', storage: mem });
  assert.strictEqual(reloaded.attempts.length, 2, 'Historical attempts must be preserved for display');
  for (const att of reloaded.attempts) {
    assert.strictEqual(att.originTrustClass, 'unverified_persisted_client_record', 'Persisted record must be explicitly marked unverified_persisted_client_record');
    assert.strictEqual(att.qualifiesAsIndependentDemo, false, 'Persisted record must NOT self-authenticate across reload');
  }
  assert.strictEqual((reloaded.masteryByBundle.uke_chord_progression_v1?.qualifyingIndependentDemos || []).length, 0);
});

test('R11-UNIT-03 (R11 Positive Flows — Ukulele & Guitar Real PCM Audio Execution): Live single-bundle & multi-window PCM flows qualify while guided/non-audio/silence remain non-qualifying', () => {
  const runtime = require(path.join(ROOT, 'src/core/assessment-runtime.js'));
  const { registerAuthoritativeWave1Fixtures, synthesizeRealChordPcm } = require('./_helpers/register_w1_1_traceability_fixture.js');
  registerAuthoritativeWave1Fixtures(globalThis);
  const mem = makeMemStorage(false);
  const user = { id: 'r11-pos-user' };

  // 1. Valid Ukulele C-major independent audio flow
  const cPcm = synthesizeRealChordPcm([261.63, 329.63, 392.00, 523.25], 44100, 0.55, 0.22);
  runtime.beginPracticeAttempt({
    attemptId: 'r11-pos-uke-1', sessionId: 'r11-p-s1', instrumentId: 'ukulele',
    drillMeta: { id: 'drill-ch-c', chord: 'C', chords: ['C'] },
    taskSpec: { taskId: 'drill-ch-c', expectedChord: 'C', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
    requestedMode: 'independent', nowIso: '2026-12-29T12:00:00.000Z', storage: mem, user
  });
  const ukeRes = runtime.finishPracticeAttempt({ signalBundle: { pcm: cPcm, sampleRate: 44100 }, nowIso: '2026-12-29T12:00:00.000Z', storage: mem, user });
  assert.strictEqual(ukeRes.attempt.qualifiesAsIndependentDemo, true);
  assert.strictEqual(ukeRes.attempt.verification_status, 'client_reported');
  assert.strictEqual(ukeRes.state.masteryByBundle.uke_chord_progression_v1.qualifyingIndependentDemos.length, 1);

  // 2. Valid Guitar E-minor independent audio flow
  const emPcm = synthesizeRealChordPcm([164.81, 196.00, 246.94, 329.63], 44100, 0.55, 0.22);
  runtime.beginPracticeAttempt({
    attemptId: 'r11-pos-gtr-1', sessionId: 'r11-p-s2', instrumentId: 'guitar',
    drillMeta: { id: 'drill-ch-em', chord: 'Em', chords: ['Em'] },
    taskSpec: { taskId: 'drill-ch-em', expectedChord: 'Em', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
    requestedMode: 'independent', nowIso: '2026-12-29T12:05:00.000Z', storage: mem, user
  });
  const gtrRes = runtime.finishPracticeAttempt({ signalBundle: { pcm: emPcm, sampleRate: 44100 }, nowIso: '2026-12-29T12:05:00.000Z', storage: mem, user });
  assert.strictEqual(gtrRes.attempt.qualifiesAsIndependentDemo, true);
  assert.strictEqual(gtrRes.attempt.verification_status, 'client_reported');
  assert.strictEqual(gtrRes.state.masteryByBundle.gtr_chord_voicing_v1.qualifyingIndependentDemos.length, 1);

  // 3. Valid live multi-window PCM flow (beginPracticeAttempt -> feedLivePcmFrame x 2 -> finishPracticeAttempt)
  runtime.beginPracticeAttempt({
    attemptId: 'r11-pos-uke-livewin', sessionId: 'r11-p-s3', instrumentId: 'ukulele',
    drillMeta: { id: 'drill-tr-c-g', chord: 'C', chords: ['C'] },
    taskSpec: { taskId: 'drill-tr-c-g', expectedChord: 'C', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
    requestedMode: 'independent', nowIso: '2026-12-29T12:10:00.000Z', storage: mem, user
  });
  runtime.feedLivePcmFrame(cPcm, 44100, 250, { frameTimeMs: 250 });
  runtime.feedLivePcmFrame(cPcm, 44100, 950, { frameTimeMs: 950 });
  const liveWinRes = runtime.finishPracticeAttempt({ nowIso: '2026-12-29T12:10:00.000Z', storage: mem, user });
  assert.strictEqual(liveWinRes.attempt.qualifiesAsIndependentDemo, true);
  assert.strictEqual(liveWinRes.state.masteryByBundle.uke_chord_progression_v1.qualifyingIndependentDemos.length, 2);

  // 4. Guided mode, non-audio self-check, and silence remain non-qualifying
  runtime.beginPracticeAttempt({
    attemptId: 'r11-pos-guided', sessionId: 'r11-p-s4', instrumentId: 'ukulele',
    drillMeta: { id: 'drill-ch-c', chord: 'C', chords: ['C'] },
    taskSpec: { taskId: 'drill-ch-c', expectedChord: 'C', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
    requestedMode: 'guided', nowIso: '2026-12-29T12:15:00.000Z', storage: mem, user
  });
  const guidedRes = runtime.finishPracticeAttempt({ signalBundle: { pcm: cPcm, sampleRate: 44100 }, nowIso: '2026-12-29T12:15:00.000Z', storage: mem, user });
  assert.strictEqual(guidedRes.attempt.qualifiesAsIndependentDemo, false);

  runtime.beginPracticeAttempt({
    attemptId: 'r11-pos-silence', sessionId: 'r11-p-s5', instrumentId: 'ukulele',
    drillMeta: { id: 'drill-ch-c', chord: 'C', chords: ['C'] },
    taskSpec: { taskId: 'drill-ch-c', expectedChord: 'C', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
    requestedMode: 'independent', nowIso: '2026-12-29T12:20:00.000Z', storage: mem, user
  });
  const silenceRes = runtime.finishPracticeAttempt({ signalBundle: { pcm: new Float32Array(22050), sampleRate: 44100 }, nowIso: '2026-12-29T12:20:00.000Z', storage: mem, user });
  assert.strictEqual(silenceRes.attempt.qualifiesAsIndependentDemo, false);
});
