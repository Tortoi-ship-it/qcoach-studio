'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');

function registerAuthoritativeWave1Fixtures(targetGlobal) {
  const g = targetGlobal || globalThis;
  const rtPath = path.join(ROOT, 'src/core/assessment-runtime.js');
  let rt = null;
  if (g === globalThis) {
    rt = require(rtPath);
  } else {
    if (!g.QCoach) g.QCoach = {};
    if (!g.QCoach.assessmentRuntime) {
      const prevModule = g.module;
      const prevExports = g.exports;
      const mod = { exports: {} };
      g.module = mod;
      g.exports = mod.exports;
      vm.runInContext(fs.readFileSync(rtPath, 'utf8'), g, { filename: rtPath });
      rt = mod.exports && mod.exports.__nodeTestOnly ? mod.exports : g.QCoach.assessmentRuntime;
      g.module = prevModule;
      g.exports = prevExports;
    } else {
      rt = g.QCoach.assessmentRuntime;
    }
  }
  if (!rt || !rt.__nodeTestOnly) return false;
  const csvText = fs.readFileSync(path.join(ROOT, 'docs/m3.5/FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv'), 'utf8');
  const ukeJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/traceability/ukulele_competency_traceability.json'), 'utf8'));
  const gtrJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/traceability/guitar_competency_traceability.json'), 'utf8'));
  rt.__nodeTestOnly.registerApprovedOverlayCsv(csvText);
  rt.__nodeTestOnly.registerCompetencyTraceability('ukulele', ukeJson);
  rt.__nodeTestOnly.registerCompetencyTraceability('guitar', gtrJson);
  return true;
}

function synthesizeRealChordPcm(freqsHz, sampleRate, durationSec, amplitude) {
  const sr = sampleRate || 44100;
  const n = Math.floor(sr * (durationSec || 0.55));
  const pcm = new Float32Array(n);
  const amp = typeof amplitude === 'number' ? amplitude : 0.22;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const env = i < 400 ? (i / 400) : (i > n - 400 ? ((n - i) / 400) : 1.0);
    let v = 0;
    for (let f = 0; f < freqsHz.length; f++) {
      const hz = freqsHz[f];
      v += Math.sin(2 * Math.PI * hz * t) + 0.35 * Math.sin(2 * Math.PI * hz * 2 * t);
    }
    pcm[i] = (v / Math.max(1, freqsHz.length)) * amp * env;
  }
  return pcm;
}

/**
 * W1.2 R11-A: Positive test helper that executes the REAL approved audio assessment pathway:
 * assessmentRuntime.beginPracticeAttempt -> real synthesized PCM signalBundle (+ real beat grid when calibrating score) -> assessmentRuntime.finishPracticeAttempt.
 * Never fabricates audioResult objects or bypasses assessment-audio / assessment-runtime origin binding.
 */
function createCanonicalFinalizedAttempt(engine, params) {
  const p = params || {};
  const inst = (typeof p.instrumentId === 'string' && p.instrumentId.trim()) ? p.instrumentId.trim().toLowerCase() : 'ukulele';
  const taskId = p.taskId || 'drill-ch-c';
  const rt = p.runtime
    || (typeof globalThis !== 'undefined' && globalThis.QCoach && globalThis.QCoach.assessmentRuntime)
    || require(path.join(ROOT, 'src/core/assessment-runtime.js'));
  const contracts = (typeof globalThis !== 'undefined' && globalThis.QCoach && globalThis.QCoach.assessmentContracts)
    || require(path.join(ROOT, 'src/core/assessment-contracts.js'));

  const binding = (contracts && typeof contracts.resolveCanonicalTaskRubricBinding === 'function')
    ? contracts.resolveCanonicalTaskRubricBinding(inst, taskId)
    : null;
  const rubricType = binding && binding.resolved && binding.rubric ? binding.rubric.taskType : 'chord_and_rhythm';
  const isMono = rubricType === 'monophonic_note' || rubricType === 'melody_sequence' || inst === 'bass' || inst === 'harmonica';

  const isGuitarEm = inst === 'guitar' && (taskId === 'drill-gtr-em' || taskId.indexOf('em') !== -1);
  const expectedChord = p.expectedChord || (isGuitarEm ? 'Em' : 'C');
  const expectedNote = p.expectedNote || (inst === 'bass' ? 'A2' : (inst === 'harmonica' ? 'C5' : 'C4'));
  const expectedHz = inst === 'bass' ? 110.0 : (inst === 'harmonica' ? 523.25 : 261.63);

  const wantsSilence = p.confidence === 'unassessable' || p.evidenceClass === 'unassessable';
  const targetScore = typeof p.score === 'number' ? p.score : 95;
  const wantsHardFail = targetScore < 60;

  let pcm;
  if (wantsSilence) {
    pcm = new Float32Array(22050);
  } else if (isMono) {
    // Real monophonic pitch PCM (for bass/harmonica/melody tasks)
    const hz = wantsHardFail ? (expectedHz * 1.189) : expectedHz;
    pcm = synthesizeRealChordPcm([hz], 44100, 0.55, 0.24);
  } else if (wantsHardFail) {
    // Deliberately discordant/wrong chord (F# + C#) relative to expected C or Em
    pcm = synthesizeRealChordPcm([369.99, 554.37, 466.16], 44100, 0.55, 0.22);
  } else if (expectedChord === 'Em') {
    // Real E minor triad (E3, G3, B3, E4)
    pcm = synthesizeRealChordPcm([164.81, 196.00, 246.94, 329.63], 44100, 0.55, 0.22);
  } else {
    // Real C major triad (C4, E4, G4, C5)
    pcm = synthesizeRealChordPcm([261.63, 329.63, 392.00, 523.25], 44100, 0.55, 0.22);
  }

  // Real beat-grid onset alignment when a specific score in [60, 99] is requested
  let expectedBeatsMs = undefined;
  let observedOnsetsMs = undefined;
  if (!wantsSilence && !wantsHardFail && typeof p.score === 'number' && p.score < 98) {
    const totalBeats = 100;
    expectedBeatsMs = [];
    for (let b = 0; b < totalBeats; b++) expectedBeatsMs.push(100 + b * 500);
    const desiredRhythm = Math.max(20, Math.min(100, 2 * Math.floor(targetScore) - 100 + (targetScore < 82 ? 1 : 0)));
    const kept = Math.max(20, Math.min(totalBeats, desiredRhythm));
    observedOnsetsMs = expectedBeatsMs.slice(0, kept);
  }

  const ephemeralStorage = {
    _m: Object.create(null),
    getItem(k) { return Object.prototype.hasOwnProperty.call(this._m, k) ? this._m[k] : null; },
    setItem(k, v) { this._m[k] = String(v); },
    removeItem(k) { delete this._m[k]; }
  };

  const nowIso = p.recordedAt || p.nowIso || '2026-12-01T10:00:00.000Z';
  const prevActive = typeof rt.getActiveAttempt === 'function' ? rt.getActiveAttempt() : null;
  if (prevActive && typeof rt.interruptActiveAttempt === 'function') {
    rt.interruptActiveAttempt('fixture_reset');
  }

  const drillMeta = isMono
    ? { id: taskId, expectedNote, expectedHz, note: expectedNote }
    : { id: taskId, chord: expectedChord, chords: [expectedChord], targetChord: expectedChord };
  const taskSpec = isMono
    ? { taskId, taskType: rubricType, expectedNote, expectedHz, expectedBeatsMs: expectedBeatsMs || [] }
    : { taskId, taskType: rubricType, expectedChord, candidateChords: ['C', 'G', 'Am', 'F', 'Dm', 'Em'], candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true, expectedBeatsMs: expectedBeatsMs || [] };

  rt.beginPracticeAttempt({
    attemptId: p.attemptId,
    sessionId: p.sessionId || 'sess-1',
    instrumentId: inst,
    drillMeta,
    taskSpec,
    competencyBundleId: p.competencyBundleId,
    requestedMode: p.requestedMode || 'independent',
    taskRubric: p.taskRubric !== undefined ? p.taskRubric : (binding && binding.resolved && binding.rubric ? binding.rubric : undefined),
    nowIso,
    storage: ephemeralStorage
  });

  const signalBundle = { pcm, sampleRate: 44100 };
  if (observedOnsetsMs) signalBundle.observedOnsetsMs = observedOnsetsMs;

  const finished = rt.finishPracticeAttempt({
    signalBundle,
    nowIso,
    storage: ephemeralStorage
  });

  return finished ? finished.attempt : null;
}

module.exports = {
  createCanonicalFinalizedAttempt,
  registerAuthoritativeWave1Fixtures,
  synthesizeRealChordPcm
};
