'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { webcrypto } = require('node:crypto');
const vm = require('node:vm');

const REPO_ROOT = path.resolve(__dirname, '..');

// Bootstrap QCoach browser-style globals cleanly for Node tests
globalThis.window = globalThis;
globalThis.QCoach = globalThis.QCoach || {};

// Load authoritative QCoach modules in app order
const contracts = require(path.join(REPO_ROOT, 'src/core/assessment-contracts.js'));
const audio = require(path.join(REPO_ROOT, 'src/core/assessment-audio.js'));
require(path.join(REPO_ROOT, 'src/instruments/registry.js'));
require(path.join(REPO_ROOT, 'src/instruments/ukulele.js'));
require(path.join(REPO_ROOT, 'src/instruments/guitar.js'));
require(path.join(REPO_ROOT, 'src/instruments/bass.js'));
require(path.join(REPO_ROOT, 'src/instruments/harmonica.js'));
require(path.join(REPO_ROOT, 'src/instruments/piano.js'));
require(path.join(REPO_ROOT, 'src/instruments/harmonium.js'));
require(path.join(REPO_ROOT, 'src/instruments/index.js'));
const micReadiness = require(path.join(REPO_ROOT, 'src/core/mic-readiness-calibration.js'));

// ---------------------------------------------------------------------------
// Test helpers: synthetic PCM signals & in-memory IndexedDB mock
// ---------------------------------------------------------------------------

function makeSinePcm(hz, sampleRate = 44100, length = 4096, amplitude = 0.25) {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    buf[i] = amplitude * Math.sin(2 * Math.PI * hz * (i / sampleRate));
  }
  return buf;
}

function makeWindows(hz, count = 12, sampleRate = 44100, length = 4096, amplitude = 0.25) {
  const out = [];
  for (let i = 0; i < count; i += 1) {
    out.push(makeSinePcm(hz, sampleRate, length, amplitude));
  }
  return out;
}

function makeSilenceWindows(count = 12, length = 4096) {
  const out = [];
  for (let i = 0; i < count; i += 1) {
    out.push(new Float32Array(length));
  }
  return out;
}

function makeWhiteNoiseWindows(count = 12, length = 4096, amplitude = 0.2) {
  const out = [];
  let seed = 1337;
  for (let w = 0; w < count; w += 1) {
    const buf = new Float32Array(length);
    for (let i = 0; i < length; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      buf[i] = ((seed / 0xffffffff) * 2 - 1) * amplitude;
    }
    out.push(buf);
  }
  return out;
}

function createFakeIndexedDB() {
  const databases = new Map();

  function makeReq(executor) {
    const req = { result: undefined, error: null, onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null };
    queueMicrotask(() => executor(req));
    return req;
  }

  return {
    _databases: databases,
    open(dbName, version) {
      return makeReq((req) => {
        let dbState = databases.get(dbName);
        const needsUpgrade = !dbState || dbState.version < version;
        if (!dbState) {
          dbState = { version, stores: new Map() };
          databases.set(dbName, dbState);
        }
        const db = {
          objectStoreNames: {
            contains(name) { return dbState.stores.has(name); }
          },
          createObjectStore(name, opts) {
            const storeMap = new Map();
            dbState.stores.set(name, { keyPath: opts && opts.keyPath, rows: storeMap });
            return { createIndex() {} };
          },
          transaction(storeName) {
            const tx = { error: null, oncomplete: null, onabort: null, onerror: null };
            const storeState = dbState.stores.get(storeName);
            const scheduleComplete = () => {
              queueMicrotask(() => {
                if (typeof tx.oncomplete === 'function') tx.oncomplete();
              });
            };
            tx.objectStore = () => ({
              get(key) {
                return makeReq((r) => {
                  const val = storeState.rows.get(key);
                  r.result = val !== undefined ? structuredClone(val) : undefined;
                  if (typeof r.onsuccess === 'function') r.onsuccess({ target: r });
                  scheduleComplete();
                });
              },
              getAll() {
                return makeReq((r) => {
                  r.result = Array.from(storeState.rows.values()).map((v) => structuredClone(v));
                  if (typeof r.onsuccess === 'function') r.onsuccess({ target: r });
                  scheduleComplete();
                });
              },
              add(val) {
                return makeReq((r) => {
                  const k = val[storeState.keyPath];
                  storeState.rows.set(k, structuredClone(val));
                  r.result = k;
                  if (typeof r.onsuccess === 'function') r.onsuccess({ target: r });
                  scheduleComplete();
                });
              },
              delete(key) {
                return makeReq((r) => {
                  storeState.rows.delete(key);
                  r.result = undefined;
                  if (typeof r.onsuccess === 'function') r.onsuccess({ target: r });
                  scheduleComplete();
                });
              },
              clear() {
                return makeReq((r) => {
                  storeState.rows.clear();
                  r.result = undefined;
                  if (typeof r.onsuccess === 'function') r.onsuccess({ target: r });
                  scheduleComplete();
                });
              }
            });
            return tx;
          },
          close() {}
        };
        req.result = db;
        if (needsUpgrade && typeof req.onupgradeneeded === 'function') {
          dbState.version = version;
          req.onupgradeneeded({ target: req });
        }
        if (typeof req.onsuccess === 'function') req.onsuccess({ target: req });
      });
    }
  };
}

function makeFakeTrack(overrides = {}) {
  const settings = Object.assign({
    deviceId: 'opaque-device-abc123',
    groupId: 'opaque-group-xyz',
    sampleRate: 48000,
    channelCount: 1,
    autoGainControl: false,
    noiseSuppression: false,
    echoCancellation: false
  }, overrides.settings || {});
  return {
    readyState: overrides.readyState || 'live',
    muted: overrides.muted === true,
    enabled: overrides.enabled !== false,
    label: overrides.label || 'Built-in Microphone',
    getSettings() { return Object.assign({}, settings); }
  };
}

function makeController(fakeIdb) {
  return new micReadiness.MicReadinessController({
    indexedDBImpl: fakeIdb || createFakeIndexedDB(),
    cryptoImpl: webcrypto,
    softwareVersion: '7.5.5'
  });
}

// ---------------------------------------------------------------------------
// Authoritative instrument note-pair resolution & Harmonica guard (AC04, AC17)
// ---------------------------------------------------------------------------

test('CAL01-AC04 & AC17: authoritative note pairs resolved for 5 supported instruments and Harmonica disabled pending FW-02', () => {
  const uke = micReadiness.resolveReferenceNotePair('ukulele', { ukuleleGMode: 'high' });
  assert.equal(uke.supported, true);
  assert.deepEqual(uke.notes.map((n) => n.name), ['C4', 'A4']);

  const ukeLowG = micReadiness.resolveReferenceNotePair('ukulele', { ukuleleGMode: 'low' });
  assert.equal(ukeLowG.supported, true);
  assert.deepEqual(ukeLowG.notes.map((n) => n.name), ['G3', 'A4']);

  const guitar = micReadiness.resolveReferenceNotePair('guitar');
  assert.equal(guitar.supported, true);
  assert.deepEqual(guitar.notes.map((n) => n.name), ['E2', 'E4']);

  const guitarCapo = micReadiness.resolveReferenceNotePair('guitar', { capoFret: 2 });
  assert.equal(guitarCapo.supported, true);
  assert.deepEqual(guitarCapo.notes.map((n) => n.name), ['F#2', 'F#4']);

  const bass = micReadiness.resolveReferenceNotePair('bass');
  assert.equal(bass.supported, true);
  assert.deepEqual(bass.notes.map((n) => n.name), ['E1', 'G2']);

  const piano = micReadiness.resolveReferenceNotePair('piano');
  assert.equal(piano.supported, true);
  assert.deepEqual(piano.notes.map((n) => n.name), ['C4', 'C5']);

  const harmonium = micReadiness.resolveReferenceNotePair('harmonium', { harmoniumSaPc: 0 });
  assert.equal(harmonium.supported, true);
  assert.deepEqual(harmonium.notes.map((n) => n.name), ['C4', 'C5']);

  const harmoniumD = micReadiness.resolveReferenceNotePair('harmonium', { harmoniumSaPc: 2 });
  assert.equal(harmoniumD.supported, true);
  assert.deepEqual(harmoniumD.notes.map((n) => n.name), ['D4', 'D5']);

  // CAL01-AC17: Harmonica must remain disabled with explicit FW-02 reason
  const harmonica = micReadiness.resolveReferenceNotePair('harmonica');
  assert.equal(harmonica.supported, false);
  assert.equal(harmonica.reasonCode, 'HARMONICA_OCTAVE_CONFLICT_PENDING_FW02');
  assert.equal(harmonica.notes.length, 0);
  assert.match(harmonica.message, /FW-02/i);
});

// ---------------------------------------------------------------------------
// Minimum Tests 1–18 from 04_ACCEPTANCE_AND_TESTS.md
// ---------------------------------------------------------------------------

test('Test 1: No existing profile -> prompt appears only after existing microphone access is available', async () => {
  const ctrl = makeController();
  const track = makeFakeTrack();
  const snap = await ctrl.evaluateActiveInput({
    activeTrack: track,
    audioContext: { sampleRate: 48000 },
    nowUtc: '2026-12-11T10:00:00.000Z'
  });
  assert.equal(snap.state, micReadiness.LIFECYCLE_STATES.NO_PROFILE);
  assert.equal(snap.requiresPrompt, true);
});

test('Test 2, 3, 4: First note advances to 2 of 2, second note saves profile, and existing valid profile silently reuses without prompt', async () => {
  const fakeIdb = createFakeIndexedDB();
  const ctrl = makeController(fakeIdb);
  const track = makeFakeTrack();

  const session = new micReadiness.TwoNoteReadinessSession({ instrumentId: 'ukulele' });
  const p1 = session.getCurrentPrompt();
  assert.equal(p1.progressLabel, '1 of 2');
  assert.equal(p1.targetNote.name, 'C4');

  // Test 3: First target note recognised -> advances to second note
  const r1 = session.submitNoteCapture({ sampleRate: 44100, windows: makeWindows(261.63) });
  assert.equal(r1.advanced, true);
  assert.equal(r1.status, 'AWAITING_NOTE');
  assert.equal(r1.prompt.progressLabel, '2 of 2');
  assert.equal(r1.prompt.targetNote.name, 'A4');

  // Test 4: Second target note recognised -> profile saved
  const r2 = session.submitNoteCapture({ sampleRate: 44100, windows: makeWindows(440.0) });
  assert.equal(r2.completed, true);
  assert.equal(r2.status, 'PASSED');

  const saveRes = await ctrl.saveFromCompletedSession({
    session,
    activeTrack: track,
    audioContext: { sampleRate: 48000 },
    nowUtc: '2026-12-11T10:00:00.000Z'
  });
  assert.equal(saveRes.ok, true);
  assert.ok(saveRes.profile.profile_id.startsWith('calprof_'));

  // Test 2: Existing valid profile -> silent automatic reuse; no prompt
  const ctrl2 = makeController(fakeIdb);
  const reuseSnap = await ctrl2.evaluateActiveInput({
    activeTrack: track,
    audioContext: { sampleRate: 48000 },
    nowUtc: '2026-12-12T10:00:00.000Z'
  });
  assert.equal(reuseSnap.state, micReadiness.LIFECYCLE_STATES.EXACT_MATCH_REUSE);
  assert.equal(reuseSnap.requiresPrompt, false);
  assert.equal(reuseSnap.activeProfileId, saveRes.profile.profile_id);
});

test('Test 5: Wrong pitch class -> retry shown once; no profile saved after final failure', async () => {
  const ctrl = makeController();
  const session = new micReadiness.TwoNoteReadinessSession({ instrumentId: 'ukulele' });
  // Target is C4 (261.63 Hz); play D4 (293.66 Hz)
  const attempt1 = session.submitNoteCapture({ sampleRate: 44100, windows: makeWindows(293.66) });
  assert.equal(attempt1.status, 'RETRY_NEEDED');
  assert.equal(attempt1.retryOffered, true);
  assert.equal(attempt1.evaluation.reasonCode, 'WRONG_PITCH_CLASS');
  assert.equal(attempt1.prompt.retriesRemaining, 0);

  const attempt2 = session.submitNoteCapture({ sampleRate: 44100, windows: makeWindows(293.66) });
  assert.equal(attempt2.status, 'FAILED');
  assert.equal(attempt2.retryOffered, false);
  assert.equal(session.buildProfilePayload(), null);

  const saveRes = await ctrl.saveFromCompletedSession({ session, activeTrack: makeFakeTrack() });
  assert.equal(saveRes.ok, false);
  assert.equal(saveRes.errorCode, 'SESSION_NOT_PASSED');
});

test('Test 6: Wrong octave -> retry shown once; no profile saved after final failure', async () => {
  const ctrl = makeController();
  const session = new micReadiness.TwoNoteReadinessSession({ instrumentId: 'piano' });
  // Target is C4 (261.63 Hz); play C5 (523.25 Hz) -> same pitch class, wrong octave
  const attempt1 = session.submitNoteCapture({ sampleRate: 44100, windows: makeWindows(523.25) });
  assert.equal(attempt1.status, 'RETRY_NEEDED');
  assert.equal(attempt1.retryOffered, true);
  assert.equal(attempt1.evaluation.reasonCode, 'WRONG_OCTAVE');

  const attempt2 = session.submitNoteCapture({ sampleRate: 44100, windows: makeWindows(523.25) });
  assert.equal(attempt2.status, 'FAILED');
  assert.equal(session.buildProfilePayload(), null);

  const saveRes = await ctrl.saveFromCompletedSession({ session, activeTrack: makeFakeTrack() });
  assert.equal(saveRes.ok, false);
});

test('Test 7: Low/invalid confidence (silence or noise) -> retry shown; no profile saved', async () => {
  const ctrl = makeController();
  const session = new micReadiness.TwoNoteReadinessSession({ instrumentId: 'ukulele' });

  const attempt1 = session.submitNoteCapture({ sampleRate: 44100, windows: makeSilenceWindows() });
  assert.equal(attempt1.status, 'RETRY_NEEDED');
  assert.equal(attempt1.evaluation.passed, false);

  const attempt2 = session.submitNoteCapture({ sampleRate: 44100, windows: makeWhiteNoiseWindows() });
  assert.equal(attempt2.status, 'FAILED');
  assert.equal(attempt2.evaluation.passed, false);

  const saveRes = await ctrl.saveFromCompletedSession({ session, activeTrack: makeFakeTrack() });
  assert.equal(saveRes.ok, false);
});

test('Test 8: Mic permission denied -> preserves non-mic fallback and does not prompt calibration', async () => {
  const ctrl = makeController();
  const snap = await ctrl.evaluateActiveInput({ permissionDenied: true });
  assert.equal(snap.state, micReadiness.LIFECYCLE_STATES.MICROPHONE_UNAVAILABLE);
  assert.equal(snap.micPermissionDenied, true);
  assert.equal(snap.requiresPrompt, false);
  assert.match(snap.userExplanation, /non-microphone/i);
});

test('Test 9: Profile contains target-note evidence and capture signature, SHA-256 integrity, and rejects raw audio/PCM/WAV', async () => {
  const fakeIdb = createFakeIndexedDB();
  const ctrl = makeController(fakeIdb);
  const track = makeFakeTrack();
  const session = new micReadiness.TwoNoteReadinessSession({ instrumentId: 'ukulele' });
  session.submitNoteCapture({ sampleRate: 44100, windows: makeWindows(261.63) });
  session.submitNoteCapture({ sampleRate: 44100, windows: makeWindows(440.0) });

  const saveRes = await ctrl.saveFromCompletedSession({
    session,
    activeTrack: track,
    audioContext: { sampleRate: 48000 },
    nowUtc: '2026-12-11T10:00:00.000Z'
  });
  assert.equal(saveRes.ok, true);

  const profile = saveRes.profile;
  assert.equal(profile.calibration_payload.readiness_scope, 'INPUT_PATH_READINESS_ONLY');
  assert.equal(profile.calibration_payload.is_laboratory_calibration, false);
  assert.equal(profile.calibration_payload.notes_tested.length, 2);
  assert.deepEqual(profile.calibration_payload.notes_tested.map((n) => n.note), ['C4', 'A4']);
  assert.equal(profile.capture_signature.settings.sampleRate, 48000);
  assert.match(profile.profile_integrity_sha256, /^[a-f0-9]{64}$/);
  assert.equal(micReadiness.scanForForbiddenContent(profile).length, 0);

  // Reject raw audio / typed array / forbidden key if injected
  const badPayload = Object.assign({}, profile.calibration_payload, { pcm_samples: [0.1, -0.1] });
  await assert.rejects(
    micReadiness.createReadinessProfileEnvelope({
      calibrationPayload: badPayload,
      captureIdentity: profile.capture_identity,
      captureSignature: profile.capture_signature,
      nowUtc: '2026-12-11T10:00:00.000Z',
      cryptoImpl: webcrypto
    }),
    /Profile content policy violation/
  );

  // Tampering fails SHA-256 validation
  const tampered = structuredClone(profile);
  tampered.calibration_payload.instrument_id = 'guitar';
  const vCheck = await micReadiness.validateReadinessProfileEnvelope(tampered, { cryptoImpl: webcrypto });
  assert.equal(vCheck.valid, false);
  assert.equal(vCheck.errorCode, 'INTEGRITY_MISMATCH');
});

test('Test 10, 11, 12, 13: Reuse under 30 days, changed deviceId, changed basic capture setting, and no-deviceId fallback at <30d vs >=30d', async () => {
  const fakeIdb = createFakeIndexedDB();
  const ctrl = makeController(fakeIdb);
  const trackA = makeFakeTrack({ settings: { deviceId: 'dev-A', sampleRate: 48000, autoGainControl: false } });

  const session = new micReadiness.TwoNoteReadinessSession({ instrumentId: 'ukulele' });
  session.submitNoteCapture({ sampleRate: 44100, windows: makeWindows(261.63) });
  session.submitNoteCapture({ sampleRate: 44100, windows: makeWindows(440.0) });
  await ctrl.saveFromCompletedSession({
    session,
    activeTrack: trackA,
    audioContext: { sampleRate: 48000 },
    nowUtc: '2026-12-01T00:00:00.000Z'
  });

  // Test 10: Same device & signature at 29 days -> reuse
  const snap29 = await ctrl.evaluateActiveInput({
    activeTrack: trackA,
    audioContext: { sampleRate: 48000 },
    nowUtc: '2026-12-30T00:00:00.000Z'
  });
  assert.equal(snap29.state, micReadiness.LIFECYCLE_STATES.EXACT_MATCH_REUSE);
  assert.equal(snap29.requiresPrompt, false);

  // At 30 days -> recheck required
  const snap30 = await ctrl.evaluateActiveInput({
    activeTrack: trackA,
    audioContext: { sampleRate: 48000 },
    nowUtc: '2026-12-31T00:00:00.000Z'
  });
  assert.equal(snap30.state, micReadiness.LIFECYCLE_STATES.RECALIBRATION_REQUIRED);
  assert.equal(snap30.reasonCode, 'REFRESH_INTERVAL_30_DAYS_REACHED');
  assert.equal(snap30.requiresPrompt, true);

  // Test 11: Changed known device ID -> recheck required
  const trackB = makeFakeTrack({ settings: { deviceId: 'dev-B', sampleRate: 48000, autoGainControl: false } });
  const snapDiffDev = await ctrl.evaluateActiveInput({
    activeTrack: trackB,
    audioContext: { sampleRate: 48000 },
    nowUtc: '2026-12-10T00:00:00.000Z'
  });
  assert.equal(snapDiffDev.state, micReadiness.LIFECYCLE_STATES.NO_MATCH_NEW_DEVICE);
  assert.equal(snapDiffDev.reasonCode, 'DIFFERENT_MICROPHONE_SELECTED');
  assert.equal(snapDiffDev.requiresPrompt, true);

  // Test 12: Material known basic capture-setting change -> recheck required
  const trackChangedSetting = makeFakeTrack({ settings: { deviceId: 'dev-A', sampleRate: 44100, autoGainControl: true } });
  const snapChangedSetting = await ctrl.evaluateActiveInput({
    activeTrack: trackChangedSetting,
    audioContext: { sampleRate: 48000 },
    nowUtc: '2026-12-10T00:00:00.000Z'
  });
  assert.equal(snapChangedSetting.state, micReadiness.LIFECYCLE_STATES.RECALIBRATION_REQUIRED);
  assert.equal(snapChangedSetting.reasonCode, 'CAPTURE_SIGNATURE_CHANGED');
  assert.equal(snapChangedSetting.requiresPrompt, true);

  // Test 13: No deviceId -> R1.6 fallback reuse under 30 days; recheck at 30 days
  const trackNoId = makeFakeTrack({ settings: { deviceId: '', sampleRate: 48000, autoGainControl: false } });
  const snapNoIdReuse = await ctrl.evaluateActiveInput({
    activeTrack: trackNoId,
    audioContext: { sampleRate: 48000 },
    nowUtc: '2026-12-15T00:00:00.000Z'
  });
  assert.equal(snapNoIdReuse.state, micReadiness.LIFECYCLE_STATES.EXACT_MATCH_REUSE);
  assert.equal(snapNoIdReuse.reasonCode, 'IDENTITY_UNAVAILABLE_REUSE_UNDER_30_DAYS');
  assert.equal(snapNoIdReuse.requiresPrompt, false);

  const snapNoId30 = await ctrl.evaluateActiveInput({
    activeTrack: trackNoId,
    audioContext: { sampleRate: 48000 },
    nowUtc: '2026-12-31T00:00:00.000Z'
  });
  assert.equal(snapNoId30.state, micReadiness.LIFECYCLE_STATES.RECALIBRATION_REQUIRED);
  assert.equal(snapNoId30.reasonCode, 'REFRESH_INTERVAL_30_DAYS_REACHED');
  assert.equal(snapNoId30.requiresPrompt, true);
});

test('Test 14: Temporary noisy room / silence / clipping does NOT erase or invalidate a valid profile', async () => {
  const fakeIdb = createFakeIndexedDB();
  const ctrl = makeController(fakeIdb);
  const track = makeFakeTrack();
  const session = new micReadiness.TwoNoteReadinessSession({ instrumentId: 'ukulele' });
  session.submitNoteCapture({ sampleRate: 44100, windows: makeWindows(261.63) });
  session.submitNoteCapture({ sampleRate: 44100, windows: makeWindows(440.0) });
  const saved = await ctrl.saveFromCompletedSession({
    session,
    activeTrack: track,
    audioContext: { sampleRate: 48000 },
    nowUtc: '2026-12-11T10:00:00.000Z'
  });

  const snapNoisy = await ctrl.evaluateActiveInput({
    activeTrack: track,
    audioContext: { sampleRate: 48000 },
    signalDiagnostics: { isClipping: true, isNearSilence: true, highRoomNoise: true, reasons: ['high_noise', 'silence'] },
    nowUtc: '2026-12-11T10:05:00.000Z'
  });
  assert.equal(snapNoisy.state, micReadiness.LIFECYCLE_STATES.EXACT_MATCH_REUSE);
  assert.equal(snapNoisy.activeProfileId, saved.profile.profile_id);
  assert.equal(snapNoisy.lastHealthCheck.capture_health_status, 'SESSION_QUALITY_WARNING');
  assert.equal(snapNoisy.lastHealthCheck.should_invalidate_profile, false);

  // Confirm stored profile is still intact in IndexedDB
  const loaded = await ctrl.store.loadAllValidatedProfiles();
  assert.equal(loaded.ok, true);
  assert.equal(loaded.profiles.length, 1);
  assert.equal(loaded.profiles[0].profile_id, saved.profile.profile_id);
});

test('Test 15: Device change during active recording is deferred safely until recording stops', async () => {
  const fakeIdb = createFakeIndexedDB();
  const ctrl = makeController(fakeIdb);
  const trackA = makeFakeTrack({ settings: { deviceId: 'dev-A' } });
  const trackB = makeFakeTrack({ settings: { deviceId: 'dev-B' } });

  const session = new micReadiness.TwoNoteReadinessSession({ instrumentId: 'ukulele' });
  session.submitNoteCapture({ sampleRate: 44100, windows: makeWindows(261.63) });
  session.submitNoteCapture({ sampleRate: 44100, windows: makeWindows(440.0) });
  await ctrl.saveFromCompletedSession({
    session,
    activeTrack: trackA,
    audioContext: { sampleRate: 48000 },
    nowUtc: '2026-12-11T10:00:00.000Z'
  });

  const deferredRes = ctrl.handleDeviceChange({ isRecording: true });
  assert.equal(deferredRes.deferred, true);
  assert.equal(ctrl.getSnapshot().deferredDeviceChangePending, true);
  assert.equal(ctrl.getSnapshot().state, micReadiness.LIFECYCLE_STATES.PROFILE_VALID);

  const flushedRes = await ctrl.flushDeferredDeviceChange({
    activeTrack: trackB,
    audioContext: { sampleRate: 48000 },
    nowUtc: '2026-12-11T10:01:00.000Z'
  });
  assert.equal(flushedRes.flushed, true);
  assert.equal(flushedRes.snapshot.deferredDeviceChangePending, false);
  assert.equal(flushedRes.snapshot.state, micReadiness.LIFECYCLE_STATES.NO_MATCH_NEW_DEVICE);
  assert.equal(flushedRes.snapshot.requiresPrompt, true);
});

test('Test 16, 17, 18 (Integration & Governance): No duplicate getUserMedia, input-path-only framing, no score/competency mutation, SW asset registered', () => {
  const indexHtml = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
  const swJs = fs.readFileSync(path.join(REPO_ROOT, 'sw.js'), 'utf8');
  const calJs = fs.readFileSync(path.join(REPO_ROOT, 'src/core/mic-readiness-calibration.js'), 'utf8');

  // Script loaded in index.html & precached in sw.js
  assert.match(indexHtml, /<script src="\.\/src\/core\/mic-readiness-calibration\.js"><\/script>/);
  assert.match(swJs, /'\.\/src\/core\/mic-readiness-calibration\.js'/);

  // CAL01-AC02: Zero getUserMedia calls inside mic-readiness-calibration.js, and index.html does not add any new getUserMedia call
  assert.equal(/getUserMedia/.test(calJs), false, 'mic-readiness-calibration.js must never call getUserMedia directly');
  const getUserMediaMatches = indexHtml.match(/getUserMedia\s*\(/g) || [];
  assert.equal(getUserMediaMatches.length, 6, 'index.html must retain only its exact 6 baseline getUserMedia( sites without adding any new call');

  // CAL01-AC13: Zero network/cloud/telemetry calls and zero localStorage usage in calibration module
  assert.equal(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|supabase/i.test(calJs), false);
  assert.equal(/\blocalStorage\b|\bsessionStorage\b/.test(calJs), false);

  // CAL01-AC16 & Test 16: Changing instrument uses existing mic stream and frames profile as input-path readiness only
  assert.match(micReadiness.UI_COPY.READINESS_DISCLAIMER, /microphone input path/i);
  assert.match(indexHtml, /id="micReadinessModal"/);
  assert.match(indexHtml, /id="settingsMicReadinessSection"/);

  // Test 17: Calibration module code never imports or mutates assessment-store, competency, or readiness state
  const calCodeOnly = calJs.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.equal(/assessmentStore|recordAttempt|competency|skillLevel|readyState\s*=[^=]/.test(calCodeOnly), false);

  // Verify assessment-contracts and assessment-audio remain untouched in memory/behavior
  const bpUke = contracts.getInstrumentBlueprint('ukulele');
  assert.equal(bpUke.pitchRangeHz.minHz, 145);
  assert.equal(bpUke.pitchRangeHz.maxHz, 720);
  const yinCheck = audio.estimatePitchYIN(makeSinePcm(440), 44100, { minHz: 145, maxHz: 720 });
  assert.ok(Math.abs(yinCheck.hz - 440) < 2);
});

test('End-to-end synthetic two-note readiness pass across all 5 supported instruments and forgetSavedProfile reset', async () => {
  const instruments = ['ukulele', 'guitar', 'bass', 'piano', 'harmonium'];
  for (const inst of instruments) {
    const fakeIdb = createFakeIndexedDB();
    const ctrl = makeController(fakeIdb);
    const session = new micReadiness.TwoNoteReadinessSession({ instrumentId: inst });
    assert.equal(session.resolution.supported, true, `${inst} should be supported`);
    const [n1, n2] = session.resolution.notes;

    const r1 = session.submitNoteCapture({ sampleRate: 44100, windows: makeWindows(n1.hz, 12, 44100, 4096) });
    assert.equal(r1.advanced, true, `${inst} note 1 (${n1.name}, ${n1.hz} Hz) should advance`);

    const r2 = session.submitNoteCapture({ sampleRate: 44100, windows: makeWindows(n2.hz, 12, 44100, 4096) });
    assert.equal(r2.completed, true, `${inst} note 2 (${n2.name}, ${n2.hz} Hz) should complete`);

    const saved = await ctrl.saveFromCompletedSession({
      session,
      activeTrack: makeFakeTrack(),
      audioContext: { sampleRate: 48000 },
      nowUtc: '2026-12-11T10:00:00.000Z'
    });
    assert.equal(saved.ok, true, `${inst} profile should save`);

    const forgot = await ctrl.forgetSavedProfile();
    assert.equal(forgot.ok, true, `${inst} forgetSavedProfile should succeed`);
    assert.equal(forgot.snapshot.state, micReadiness.LIFECYCLE_STATES.USER_DELETED);
  }
});

// ---------------------------------------------------------------------------
// R1.1 Defect A Regression Tests (R11-AC01 through R11-AC04)
// ---------------------------------------------------------------------------

test('R1.1 Defect A (R11-AC01..04): Sparse-window rejection, 6-of-12 boundary, majority rule, short-batch fail-closed, and >12 scaling', () => {
  const target = { name: 'A4', midi: 69, hz: 440.0 };
  const matchFrame = () => makeSinePcm(440.0, 44100, 4096, 0.25);
  const wrongFrame = () => makeSinePcm(329.63, 44100, 4096, 0.25); // E4 (confident wrong pitch class)
  const silenceFrame = () => new Float32Array(4096);

  const buildBatch = (nMatch, nWrong, nSilence) => [
    ...Array.from({ length: nMatch }, matchFrame),
    ...Array.from({ length: nWrong }, wrongFrame),
    ...Array.from({ length: nSilence }, silenceFrame)
  ];

  // 1. 1 matching / 12 total, 1 confident -> FAIL
  const r1 = micReadiness.evaluateNoteCapture({ instrumentId: 'ukulele', targetNote: target, sampleRate: 44100, windows: buildBatch(1, 0, 11) });
  assert.equal(r1.passed, false);
  assert.equal(r1.matchedWindows, 1);
  assert.equal(r1.confidentWindows, 1);
  assert.equal(r1.totalWindows, 12);
  assert.equal(r1.reasonCode, 'INSUFFICIENT_SUSTAINED_MATCH');

  // 2. 5 matching / 12 total, 5 confident -> FAIL
  const r2 = micReadiness.evaluateNoteCapture({ instrumentId: 'ukulele', targetNote: target, sampleRate: 44100, windows: buildBatch(5, 0, 7) });
  assert.equal(r2.passed, false);
  assert.equal(r2.matchedWindows, 5);
  assert.equal(r2.confidentWindows, 5);
  assert.equal(r2.totalWindows, 12);
  assert.equal(r2.reasonCode, 'INSUFFICIENT_SUSTAINED_MATCH');

  // 3. 6 matching / 12 total, 6 confident -> PASS
  const r3 = micReadiness.evaluateNoteCapture({ instrumentId: 'ukulele', targetNote: target, sampleRate: 44100, windows: buildBatch(6, 0, 6) });
  assert.equal(r3.passed, true);
  assert.equal(r3.matchedWindows, 6);
  assert.equal(r3.confidentWindows, 6);
  assert.equal(r3.totalWindows, 12);
  assert.equal(r3.reasonCode, 'NOTE_RECOGNISED');

  // 4. 6 matching / 12 total, 12 confident -> PASS under majority rule (ceil(12/2) === 6)
  const r4 = micReadiness.evaluateNoteCapture({ instrumentId: 'ukulele', targetNote: target, sampleRate: 44100, windows: buildBatch(6, 6, 0) });
  assert.equal(r4.passed, true);
  assert.equal(r4.matchedWindows, 6);
  assert.equal(r4.confidentWindows, 12);
  assert.equal(r4.totalWindows, 12);

  // 5. 5 matching / 12 total, 12 confident -> FAIL
  const r5 = micReadiness.evaluateNoteCapture({ instrumentId: 'ukulele', targetNote: target, sampleRate: 44100, windows: buildBatch(5, 7, 0) });
  assert.equal(r5.passed, false);
  assert.equal(r5.matchedWindows, 5);
  assert.equal(r5.confidentWindows, 12);
  assert.equal(r5.totalWindows, 12);

  // 6. 6 matching / 12 total, 7 confident -> PASS
  const r6 = micReadiness.evaluateNoteCapture({ instrumentId: 'ukulele', targetNote: target, sampleRate: 44100, windows: buildBatch(6, 1, 5) });
  assert.equal(r6.passed, true);
  assert.equal(r6.matchedWindows, 6);
  assert.equal(r6.confidentWindows, 7);
  assert.equal(r6.totalWindows, 12);

  // 7. Fewer than 12 supplied frames (4 and 11) -> FAIL closed with INSUFFICIENT_CAPTURE_FRAMES
  const rShort4 = micReadiness.evaluateNoteCapture({ instrumentId: 'ukulele', targetNote: target, sampleRate: 44100, windows: buildBatch(4, 0, 0) });
  assert.equal(rShort4.passed, false);
  assert.equal(rShort4.reasonCode, 'INSUFFICIENT_CAPTURE_FRAMES');
  assert.equal(rShort4.totalWindows, 4);
  assert.equal(rShort4.matchedWindows, 4);

  const rShort11 = micReadiness.evaluateNoteCapture({ instrumentId: 'ukulele', targetNote: target, sampleRate: 44100, windows: buildBatch(11, 0, 0) });
  assert.equal(rShort11.passed, false);
  assert.equal(rShort11.reasonCode, 'INSUFFICIENT_CAPTURE_FRAMES');
  assert.equal(rShort11.totalWindows, 11);

  // 8. More than 12 supplied frames (16 frames -> requires max(6, ceil(16/2)) = 8)
  const r16Fail = micReadiness.evaluateNoteCapture({ instrumentId: 'ukulele', targetNote: target, sampleRate: 44100, windows: buildBatch(7, 0, 9) });
  assert.equal(r16Fail.passed, false);
  assert.equal(r16Fail.totalWindows, 16);
  assert.equal(r16Fail.matchedWindows, 7);

  const r16Pass = micReadiness.evaluateNoteCapture({ instrumentId: 'ukulele', targetNote: target, sampleRate: 44100, windows: buildBatch(8, 0, 8) });
  assert.equal(r16Pass.passed, true);
  assert.equal(r16Pass.totalWindows, 16);
  assert.equal(r16Pass.matchedWindows, 8);
});

// ---------------------------------------------------------------------------
// Real index.html CAL-01 Bridge VM Harness (Exercises Production Bridge Directly)
// ---------------------------------------------------------------------------

function bootRealCal01BridgeHarness(opts = {}) {
  const html = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
  const startMarker = '    // =========================================================================\n    // FW-01 CAL-01: Two-Note Microphone Input-Readiness UI & Lifecycle Bridge';
  const endMarker = '    // === M3.1 LIVE ASSESSMENT & COMPETENCY RUNTIME BRIDGE ===';
  const sIdx = html.indexOf(startMarker);
  const eIdx = html.indexOf(endMarker, sIdx);
  assert.ok(sIdx > 0 && eIdx > sIdx, 'Could not locate CAL-01 bridge in index.html');
  const bridgeCode = html.slice(sIdx, eIdx);

  const elements = new Map();
  function makeEl(id) {
    const classes = new Set(id === 'micReadinessModal' ? ['hidden'] : []);
    const listeners = {};
    return {
      id,
      textContent: '',
      className: '',
      disabled: false,
      classList: {
        add(c) { classes.add(c); },
        remove(c) { classes.delete(c); },
        contains(c) { return classes.has(c); }
      },
      addEventListener(ev, fn) {
        listeners[ev] = listeners[ev] || [];
        listeners[ev].push(fn);
      },
      click() {
        (listeners.click || []).forEach((fn) => fn());
      }
    };
  }
  const elIds = [
    'micReadinessModal', 'micReadinessProgress', 'micReadinessNoteCard', 'micReadinessTargetNote',
    'micReadinessInstruction', 'micReadinessStatusText', 'micReadinessOutcomeText',
    'btnMicReadinessAction', 'btnMicReadinessDismiss', 'btnMicReadinessCloseX',
    'btnStartMicReadinessCheck', 'btnForgetMicReadinessProfile',
    'micReadinessSettingsStatus', 'micReadinessSettingsDetail', 'settingsModalBackdrop'
  ];
  elIds.forEach((id) => elements.set(id, makeEl(id)));

  const mediaListeners = {};
  const fakeIdb = opts.indexedDBImpl || createFakeIndexedDB();
  let activeAttempt = null;
  let startChordCalls = 0;

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Float32Array,
    indexedDB: fakeIdb,
    crypto: webcrypto,
    document: {
      getElementById(id) { return elements.get(id) || null; }
    },
    navigator: {
      mediaDevices: {
        addEventListener(ev, fn) {
          mediaListeners[ev] = mediaListeners[ev] || [];
          mediaListeners[ev].push(fn);
        },
        dispatchDeviceChange() {
          (mediaListeners.devicechange || []).forEach((fn) => fn());
        }
      }
    },
    state: {
      activeInstrument: opts.instrumentId || 'ukulele',
      isPlaying: false,
      tunerStream: null,
      tunerAnalyser: null,
      audioCtx: null,
      capoFret: 0
    },
    listenEngine: {
      stream: null,
      ctx: null,
      analyser: null
    },
    tunerPluckState: { gMode: 'high' },
    getActiveInstrument() { return sandbox.state.activeInstrument; },
    startChordListener(callOpts) {
      startChordCalls += 1;
      if (typeof opts.onStartChordListener === 'function') {
        opts.onStartChordListener(sandbox, callOpts);
      }
    },
    showToast() {},
    QCoach: {
      config: { APP_META: { displayVersion: '7.5.5' } },
      micReadiness,
      assessmentContracts: contracts,
      assessmentAudio: audio,
      instruments: globalThis.QCoach.instruments,
      assessmentRuntime: {
        getActiveAttempt() { return activeAttempt; },
        getRuntimeState() { return { activeAttempt }; }
      }
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(bridgeCode, sandbox);

  // Inject our Node webcrypto and fakeIndexedDB into the bridge's controller store
  const ctrl = sandbox.QCoach.micReadinessController;
  ctrl.cryptoImpl = webcrypto;
  ctrl.store.indexedDBImpl = fakeIdb;
  ctrl.store.cryptoImpl = webcrypto;

  return {
    sandbox,
    elements,
    controller: ctrl,
    bridge: sandbox.QCoach.micReadinessBridge,
    setActiveAttempt(val) { activeAttempt = val; },
    getStartChordCalls() { return startChordCalls; }
  };
}

function makeFakeStream(track) {
  return { getAudioTracks() { return track ? [track] : []; } };
}

function makeFakeAnalyser(hz = 261.63) {
  return {
    fftSize: 4096,
    getFloatTimeDomainData(buf) {
      const tone = makeSinePcm(hz, 44100, buf.length, 0.25);
      buf.set(tone);
    }
  };
}

async function seedValidProfileInBridge(controller, track, audioContext = { sampleRate: 48000 }) {
  const sess = new micReadiness.TwoNoteReadinessSession({ instrumentId: 'ukulele' });
  sess.submitNoteCapture({ sampleRate: 44100, windows: makeWindows(261.63, 12) });
  sess.submitNoteCapture({ sampleRate: 44100, windows: makeWindows(440.0, 12) });
  const res = await controller.saveFromCompletedSession({
    session: sess,
    activeTrack: track,
    audioContext,
    nowUtc: new Date().toISOString()
  });
  assert.equal(res.ok, true);
  return res.profile;
}

// ---------------------------------------------------------------------------
// R1.1 Defect B Integration Tests (R11-AC05 through R11-AC07)
// ---------------------------------------------------------------------------

test('R1.1 Defect B (R11-AC05..07): App bridge defers devicechange during recording, flushes once at safe boundary, skips when not pending, and rejects stale streams', async () => {
  const h = bootRealCal01BridgeHarness();
  const trackA = makeFakeTrack({ settings: { deviceId: 'dev-A' } });
  const trackB = makeFakeTrack({ settings: { deviceId: 'dev-B' } });
  await seedValidProfileInBridge(h.controller, trackA);

  h.sandbox.listenEngine.stream = makeFakeStream(trackA);
  h.sandbox.listenEngine.ctx = { sampleRate: 48000 };
  h.sandbox.listenEngine.analyser = makeFakeAnalyser(261.63);

  let evalCalls = 0;
  const origEval = h.controller.evaluateActiveInput.bind(h.controller);
  h.controller.evaluateActiveInput = async (...args) => {
    evalCalls += 1;
    return origEval(...args);
  };

  // No pending flag -> safe boundary flush does NOT trigger redundant recheck
  const noOpRes = await h.sandbox.flushDeferredMicDeviceChange();
  assert.equal(noOpRes.flushed, false);
  assert.equal(evalCalls, 0);

  // Active assessment recording in progress -> devicechange MUST defer without calling evaluateActiveInput
  h.setActiveAttempt({ id: 'attempt-1' });
  h.sandbox.navigator.mediaDevices.dispatchDeviceChange();
  assert.equal(h.controller.deferredDeviceChangePending, true);
  assert.equal(evalCalls, 0);

  // Swap to new device B and reach safe boundary (assessment ended)
  h.sandbox.listenEngine.stream = makeFakeStream(trackB);
  h.setActiveAttempt(null);
  const flush1 = await h.sandbox.flushDeferredMicDeviceChange();
  assert.equal(flush1.flushed, true);
  assert.equal(evalCalls, 1);
  assert.equal(h.controller.deferredDeviceChangePending, false);
  assert.equal(flush1.snapshot.state, micReadiness.LIFECYCLE_STATES.NO_MATCH_NEW_DEVICE);

  // Calling flush again does NOT re-evaluate redundantly
  const flush2 = await h.sandbox.flushDeferredMicDeviceChange();
  assert.equal(flush2.flushed, false);
  assert.equal(evalCalls, 1);

  // Stale/ended stream at safe boundary retains pending flag and NEVER yields healthy reuse
  const endedTrack = makeFakeTrack({ readyState: 'ended', settings: { deviceId: 'dev-A' } });
  h.setActiveAttempt({ id: 'attempt-2' });
  h.sandbox.navigator.mediaDevices.dispatchDeviceChange();
  h.setActiveAttempt(null);
  h.sandbox.listenEngine.stream = makeFakeStream(endedTrack);
  const staleFlush = await h.sandbox.flushDeferredMicDeviceChange();
  assert.equal(staleFlush.flushed, false);
  assert.equal(staleFlush.retainedPending, true);
  assert.equal(h.controller.deferredDeviceChangePending, true);

  // Direct evaluation of a stale/ended track never yields EXACT_MATCH_REUSE
  const staleEval = await origEval({ activeTrack: endedTrack, audioContext: { sampleRate: 48000 } });
  assert.notEqual(staleEval.state, micReadiness.LIFECYCLE_STATES.EXACT_MATCH_REUSE);
  assert.equal(staleEval.reasonCode, 'AUDIO_TRACK_NOT_LIVE');
});

// ---------------------------------------------------------------------------
// R1.1 Defect C Integration Tests (R11-AC08 through R11-AC11)
// ---------------------------------------------------------------------------

test('R1.1 Defect C (R11-AC08..11): Settings manual recheck forces modal across Stage, Tuner, and no-active-stream flows while automatic reuse stays silent', async () => {
  const trackA = makeFakeTrack({ settings: { deviceId: 'dev-A' } });

  // 1. Normal automatic path silently reuses valid profile without opening modal
  const hAuto = bootRealCal01BridgeHarness();
  await seedValidProfileInBridge(hAuto.controller, trackA);
  await hAuto.sandbox.maybeTriggerMicReadinessCheck({
    stream: makeFakeStream(trackA),
    audioContext: { sampleRate: 48000 },
    analyser: makeFakeAnalyser(261.63),
    source: 'stage'
  });
  assert.equal(hAuto.elements.get('micReadinessModal').classList.contains('hidden'), true);

  // 2. Settings recheck with already-active Stage stream forces fresh session
  hAuto.sandbox.listenEngine.stream = makeFakeStream(trackA);
  hAuto.sandbox.listenEngine.ctx = { sampleRate: 48000 };
  hAuto.sandbox.listenEngine.analyser = makeFakeAnalyser(261.63);
  hAuto.elements.get('btnStartMicReadinessCheck').click();
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(hAuto.elements.get('micReadinessModal').classList.contains('hidden'), false);

  // 3. Settings recheck with already-active Tuner stream forces fresh session
  const hTuner = bootRealCal01BridgeHarness();
  await seedValidProfileInBridge(hTuner.controller, trackA);
  hTuner.sandbox.state.tunerStream = makeFakeStream(trackA);
  hTuner.sandbox.state.audioCtx = { sampleRate: 48000 };
  hTuner.sandbox.state.tunerAnalyser = makeFakeAnalyser(261.63);
  hTuner.elements.get('btnStartMicReadinessCheck').click();
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(hTuner.elements.get('micReadinessModal').classList.contains('hidden'), false);

  // 4. Settings recheck with NO active stream preserves force intent across startChordListener -> maybeTriggerMicReadinessCheck (without forceOpen)
  const hNoStream = bootRealCal01BridgeHarness({
    onStartChordListener(sb) {
      // Simulate existing Stage permission success calling maybeTriggerMicReadinessCheck WITHOUT { forceOpen: true }
      sb.maybeTriggerMicReadinessCheck({
        stream: makeFakeStream(trackA),
        audioContext: { sampleRate: 48000 },
        analyser: makeFakeAnalyser(261.63),
        source: 'stage'
      });
    }
  });
  await seedValidProfileInBridge(hNoStream.controller, trackA);
  hNoStream.elements.get('btnStartMicReadinessCheck').click();
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(hNoStream.getStartChordCalls(), 1);
  assert.equal(hNoStream.elements.get('micReadinessModal').classList.contains('hidden'), false);
  assert.equal(hNoStream.bridge.getUiState().pendingManualRecheck, false);

  // 5. Permission denial clears pendingManualRecheck, does not open modal, and preserves non-mic fallback
  const hDenied = bootRealCal01BridgeHarness({
    onStartChordListener(sb) {
      sb.notifyMicReadinessUnavailable({ permissionDenied: true });
    }
  });
  await seedValidProfileInBridge(hDenied.controller, trackA);
  hDenied.elements.get('btnStartMicReadinessCheck').click();
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(hDenied.elements.get('micReadinessModal').classList.contains('hidden'), true);
  assert.equal(hDenied.bridge.getUiState().pendingManualRecheck, false);
  assert.equal(hDenied.controller.getSnapshot().state, micReadiness.LIFECYCLE_STATES.MICROPHONE_UNAVAILABLE);
});

// ---------------------------------------------------------------------------
// R1.1 Adjacent Lifecycle Robustness Test (R11-AC12): Modal Dismissal Cancellation
// ---------------------------------------------------------------------------

test('R1.1 Lifecycle (R11-AC12): Dismissing modal during active note capture resolves capture Promise promptly without hanging', async () => {
  const h = bootRealCal01BridgeHarness();
  const trackA = makeFakeTrack({ settings: { deviceId: 'dev-A' } });

  await h.sandbox.maybeTriggerMicReadinessCheck({
    stream: makeFakeStream(trackA),
    audioContext: { sampleRate: 48000 },
    analyser: makeFakeAnalyser(261.63),
    source: 'stage'
  }, { forceOpen: true });
  assert.equal(h.elements.get('micReadinessModal').classList.contains('hidden'), false);

  // Start automatic capture (12 x 200ms = 2.4s if not cancelled), then dismiss after 30ms
  const capturePromise = h.bridge.runAutomaticNoteCapture();
  assert.equal(h.bridge.getUiState().capturing, true);

  setTimeout(() => {
    h.elements.get('btnMicReadinessDismiss').click();
  }, 30);

  // Must resolve well before 2.4s (within 500ms) — proves Promise does not hang
  const outcome = await Promise.race([
    capturePromise.then(() => 'RESOLVED_CLEANLY'),
    new Promise((resolve) => setTimeout(() => resolve('TIMED_OUT_HANGING'), 500))
  ]);
  assert.equal(outcome, 'RESOLVED_CLEANLY');
  assert.equal(h.bridge.getUiState().capturing, false);
  assert.equal(h.elements.get('micReadinessModal').classList.contains('hidden'), true);

  // No profile saved on dismissed capture
  const loaded = await h.controller.store.loadAllValidatedProfiles();
  assert.equal(loaded.profiles.length, 0);
});
