/**
 * QCoach Studio — M5.5.2 R1.1 Real-Path Lifecycle & Origin Identity Integration Suite
 *
 * Exercises the REAL src/stage/stage-shell.js, REAL src/stage/stage-dom-adapter.js,
 * REAL src/stage/activity-registry.js, and REAL index.html functions:
 * - startChordListener / stopChordListener
 * - captureImmutableEngineOrigin / advanceOneSubdivision / startPlayback /
 *   beginImmediatePlayback / showListenPassSummaryIfReady
 *
 * Acceptance coverage:
 * - R1.1-01a..01h: Stage lifecycle-owned microphone release (replace, interrupt,
 *                  complete, same-owner remount reuse, AudioContext/setup failure,
 *                  permission denial, late getUserMedia resolution, fresh reacquisition)
 * - R1.1-02a..02e: Immutable engine-session origin identity captured at start and
 *                  carried through real drill/song/diagnosis callbacks without reading
 *                  mutable globals, stale/mismatched/missing fail-closed, idempotency
 * - R1.1-03: Real Stage lifecycle and callback wiring verification
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');

const descriptorMod = require(path.join(ROOT, 'src/stage/activity-descriptor.js'));
const renderersMod = require(path.join(ROOT, 'src/stage/instrument-renderers.js'));
const registryMod = require(path.join(ROOT, 'src/stage/activity-registry.js'));
const stageShellMod = require(path.join(ROOT, 'src/stage/stage-shell.js'));
const stageDomAdapterMod = require(path.join(ROOT, 'src/stage/stage-dom-adapter.js'));

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const UKULELE_SYLLABUS = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus.json'), 'utf8'));

function makeSampleSongs() {
  return [
    {
      id: 'song-grace',
      title: 'Amazing Grace',
      artist: 'Traditional',
      sourceType: 'youtube',
      youtubeUrl: '',
      autoSync: { beatOneOffsetSec: 0, playbackRate: 1.0, audioMixMode: 'beat_only' },
      musicalMeta: { bpm: 120, timeSignature: { beatsPerBar: 1, subdivisionsPerBeat: 1 } },
      sections: [{ id: 'sec-1', name: 'Verse 1', bars: [{ barIndex: 0, chordBeginner: 'C' }] }],
      masteryStats: { loopsCompleted: 0, maxCleanBpm: 0, bestListenScore: 0 }
    },
    {
      id: 'song-vision',
      title: 'Be Thou My Vision',
      artist: 'Traditional',
      sourceType: 'youtube',
      youtubeUrl: '',
      autoSync: { beatOneOffsetSec: 0, playbackRate: 1.0, audioMixMode: 'beat_only' },
      musicalMeta: { bpm: 120, timeSignature: { beatsPerBar: 1, subdivisionsPerBeat: 1 } },
      sections: [{ id: 'sec-1', name: 'Verse 1', bars: [{ barIndex: 0, chordBeginner: 'G' }] }],
      masteryStats: { loopsCompleted: 0, maxCleanBpm: 0, bestListenScore: 0 }
    }
  ];
}

function createMemoryStorage(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); }
  };
}

function createFakeElement(id) {
  const attrs = {};
  const classes = new Set();
  const listeners = {};
  return {
    id,
    textContent: '',
    innerHTML: '',
    className: '',
    disabled: false,
    style: {},
    paused: true,
    readyState: 0,
    currentTime: 0,
    src: '',
    muted: false,
    playbackRate: 1,
    pause() {},
    load() {},
    play() { return Promise.resolve(); },
    classList: {
      add(c) { classes.add(c); },
      remove(c) { classes.delete(c); },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        } else if (force) classes.add(c);
        else classes.delete(c);
      },
      contains(c) { return classes.has(c); }
    },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    removeAttribute(k) { delete attrs[k]; },
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    click() { (listeners.click || []).forEach((fn) => fn()); },
    _attrs: attrs,
    _classes: classes
  };
}

function createFakeDocument() {
  const els = new Map();
  const ids = [
    'viewLearnPath', 'viewStage', 'viewSongbook', 'viewTuner',
    'qcStageShellBar', 'qcStageShellFallback', 'qcStageShellActivityBadge',
    'qcStageShellInstrumentBadge', 'qcStageShellTitle', 'qcStageShellStatusPill',
    'btnStageShellBack', 'btnStageShellDone', 'btnStageShellNext',
    'btnStageShellFallbackLearn', 'qcStageShellSurfaceMeta',
    'qcStageShellFallbackTitle', 'qcStageShellFallbackMsg', 'qcStageShellLiveRegion',
    'qcLearnResumeStrip', 'qcLearnResumeTitle', 'btnLearnResumeActivity',
    'stageCountdownOverlay', 'countdownNumberDisplay', 'countdownChordCue',
    'playPauseIcon', 'playPauseLabel', 'btnPlayPause', 'hiddenAudioPlayer'
  ];
  ids.forEach((id) => els.set(id, createFakeElement(id)));
  const docListeners = {};
  return {
    readyState: 'complete',
    visibilityState: 'visible',
    getElementById(id) { return els.get(id) || null; },
    querySelectorAll() { return []; },
    addEventListener(ev, fn) { (docListeners[ev] = docListeners[ev] || []).push(fn); },
    _els: els,
    _docListeners: docListeners
  };
}

function extractFunctionSource(source, startSig, endMarker) {
  const s = source.indexOf(startSig);
  assert(s >= 0, `Could not find ${startSig} in index.html`);
  const e = source.indexOf(endMarker, s);
  assert(e > s, `Could not find end marker ${endMarker} after ${startSig}`);
  return source.slice(s, e);
}

/**
 * Boots a real integration host with REAL Stage modules and REAL index.html
 * playback, summary, and chord-listener functions.
 */
function createRealR11Host(opts) {
  const options = opts || {};
  const mem = createMemoryStorage(options.initialStorage || {});
  const doc = createFakeDocument();
  const shell = stageShellMod.createStageShell({ storage: mem, document: doc });

  // Extract REAL functions from index.html
  const playbackAdvanceAndStartCode = extractFunctionSource(
    html,
    '    function captureImmutableEngineOrigin(explicitOrigin = null) {',
    '    // =========================================================================\n    // Official YouTube IFrame Player Sync Engine'
  );
  const beginImmediateCode = extractFunctionSource(
    html,
    '    function beginImmediatePlayback(fromYouTubePlayer = false, explicitOrigin = null) {',
    '    // =========================================================================\n    // v3.0 REAL-TIME CHORD & STRUM LISTENING ENGINE'
  );
  const passSummaryCode = extractFunctionSource(
    html,
    '    function showListenPassSummaryIfReady(originSession = null) {',
    '    function chordListenLoop() {'
  );
  const micCode = extractFunctionSource(
    html,
    '    async function startChordListener() {',
    '    // =========================================================================\n    // QCOACH STUDIO v3.0 — INTERACTIVE DRILL GYM'
  );

  const logs = {
    tabs: [],
    toasts: [],
    learnRenders: 0,
    cloudSyncs: 0,
    proficiencyCalls: [],
    drillScores: [],
    streakCalls: 0,
    diagnosisCalls: [],
    audioContexts: [],
    rafQueue: [],
    intervalQueue: []
  };

  let rafSeq = 0;
  let intervalSeq = 0;
  let fakeNowMs = 1000;
  const songs = makeSampleSongs();

  const host = {
    QCoach: {
      activityDescriptor: descriptorMod,
      stageRenderers: renderersMod,
      activityRegistry: registryMod,
      stageShell: shell
    },
    document: doc,
    localStorage: mem,
    performance: { now: () => fakeNowMs },
    console,
    setTimeout,
    setInterval: (fn, ms) => {
      intervalSeq += 1;
      logs.intervalQueue.push({ id: intervalSeq, fn, ms, cleared: false });
      return intervalSeq;
    },
    clearInterval: (id) => {
      const item = logs.intervalQueue.find((x) => x.id === id);
      if (item) item.cleared = true;
    },
    requestAnimationFrame: (fn) => {
      rafSeq += 1;
      logs.rafQueue.push({ id: rafSeq, fn, cancelled: false });
      return rafSeq;
    },
    cancelAnimationFrame: (id) => {
      const item = logs.rafQueue.find((x) => x.id === id);
      if (item) item.cancelled = true;
    },
    QCOACH_GUIDED_UNITS: UKULELE_SYLLABUS.guidedUnits,
    QCOACH_DRILL_LIBRARY: UKULELE_SYLLABUS.drillLibrary,
    state: {
      songs,
      currentSongId: songs[0].id,
      activeDrillMeta: null,
      currentBarIndex: 0,
      currentSubdivisionIndex: 0,
      activeSectionIndex: 0,
      isPlaying: false,
      isCountingDown: false,
      countdownEnabled: false,
      countdownTimerId: null,
      loopEnabled: false,
      autoRampEnabled: false,
      loopsSinceRamp: 0,
      playMode: 'chord',
      listenEnabled: false,
      listenBarResults: { 0: 'hit' },
      globalMicWanted: false,
      ytSyncEnabled: false,
      waitModeEnabled: false,
      waitModePausedOnBar: false,
      smartDrillActive: false,
      smartDrillTargetBpm: 120,
      lastStepTimeMs: 0,
      rafId: null,
      latestPersonalisedPlan: null
    },
    listenEngine: {
      ctx: null,
      stream: null,
      source: null,
      analyser: null,
      rafId: null,
      freqData: null,
      timeData: null,
      prevRms: 0,
      lastOnsetMs: 0,
      onsetCount: 2,
      onBeatCount: 2
    },
    navigator: options.navigator || { mediaDevices: { getUserMedia: async () => null } },
    qcoachCloudUser: options.user || { id: 'acct-r11-test' },
    getActiveInstrument: () => options.instrumentId || 'ukulele',
    getCurrentSong: () => host.state.songs.find((s) => s.id === host.state.currentSongId) || host.state.songs[0],
    getCurrentSection: () => {
      const s = host.getCurrentSong();
      return (s && s.sections && s.sections[0]) || { id: 'sec-0', bars: [{ barIndex: 0, chordBeginner: 'C' }] };
    },
    getBarActiveChord: (bar) => (bar && bar.chordBeginner) || 'C',
    ensureAudioContext: () => ({ state: 'running', resume: () => Promise.resolve() }),
    playBeatClick: () => {},
    extractYouTubeVideoId: () => '',
    evaluateCompletedBeatForAutoSlowdown: () => {},
    triggerSubdivisionAudioAndCues: () => {},
    renderStageTick: () => {},
    syncAudioElementToBar: () => {},
    saveSongsToIndexedDB: () => {},
    recordDailyPracticeStreak: () => { logs.streakCalls += 1; },
    incrementTodayLessonsCompleted: () => {},
    recordProficiencySession: (payload) => {
      logs.proficiencyCalls.push(payload);
      return { eloDelta: 10, passedAllSubjects: payload.finalPct >= 65, failedSubjects: [], promotedToGrade: null, award: 'Pass' };
    },
    getLessonUnitNumber: () => 1,
    saveDrillScore: (key, pct, meta) => { logs.drillScores.push({ key, pct, meta }); },
    normalizeSongTitleKey: (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    renderLearnPathView: () => { logs.learnRenders += 1; },
    syncCloudProgressQuietly: () => { logs.cloudSyncs += 1; },
    showToast: (msg, level) => { logs.toasts.push({ msg, level }); },
    stopTunerMicrophone: () => {},
    resetListenSessionScores: () => {
      host.state.listenBarResults = { 0: 'hit' };
      host.listenEngine.onsetCount = 2;
      host.listenEngine.onBeatCount = 2;
    },
    renderAll: () => {},
    chordListenLoop: () => {},
    updateListenStageUi: () => {},
    stopPlayback: () => { host.state.isPlaying = false; host.state.isCountingDown = false; },
    switchTab: (tab) => { logs.tabs.push(tab); },
    isLessonUnlocked: () => true,
    launchInteractiveDrill: (drill) => {
      host.state.activeDrillMeta = drill;
      host.state.currentSongId = host.state.songs[0].id;
      host.state.currentBarIndex = 0;
      host.state.currentSubdivisionIndex = 0;
      host.resetListenSessionScores();
    },
    selectSongById: async (songId) => {
      host.state.activeDrillMeta = null;
      host.state.currentSongId = songId;
      host.state.currentBarIndex = 0;
      host.state.currentSubdivisionIndex = 0;
      host.resetListenSessionScores();
    },
    openCoachDiagnosisCard: (finalPct, chordPct, rhythmPct, stars, drillMeta, fluencyPct, evalOutcome, originArg) => {
      logs.diagnosisCalls.push({
        finalPct,
        chordPct,
        rhythmPct,
        stars,
        drillId: drillMeta ? drillMeta.id : null,
        passed: Boolean(evalOutcome && evalOutcome.passedAllSubjects),
        originArg
      });
    },
    AudioContext: options.AudioContext || function FakeAudioContext() {
      const ctxObj = {
        state: 'running',
        closed: false,
        closeCalls: 0,
        sources: [],
        resume: async () => { ctxObj.state = 'running'; },
        close: () => { ctxObj.closed = true; ctxObj.closeCalls += 1; },
        createMediaStreamSource: () => {
          const src = {
            connected: false,
            disconnected: false,
            connect() { src.connected = true; },
            disconnect() { src.disconnected = true; }
          };
          ctxObj.sources.push(src);
          return src;
        },
        createAnalyser: () => ({ fftSize: 4096, frequencyBinCount: 2048, smoothingTimeConstant: 0.5 })
      };
      logs.audioContexts.push(ctxObj);
      return ctxObj;
    }
  };
  host.window = host;
  host.addEventListener = () => {};

  vm.createContext(host);
  vm.runInContext(
    playbackAdvanceAndStartCode + '\n' + beginImmediateCode + '\n' + passSummaryCode + '\n' + micCode,
    host
  );

  const adapter = stageDomAdapterMod.init(host, doc, shell);

  return {
    host,
    doc,
    mem,
    shell,
    adapter,
    logs,
    advanceNow: (deltaMs) => { fakeNowMs += deltaMs; }
  };
}

function createMicHarness() {
  const state = {
    getUserMediaCalls: 0,
    shouldDeny: false,
    deferredResolver: null,
    tracks: []
  };

  function makeTrack(label) {
    const t = {
      label,
      readyState: 'live',
      stopCalls: 0,
      stop() {
        this.stopCalls += 1;
        this.readyState = 'ended';
      }
    };
    state.tracks.push(t);
    return t;
  }

  const navigator = {
    mediaDevices: {
      getUserMedia() {
        state.getUserMediaCalls += 1;
        if (state.shouldDeny) {
          const err = new Error('Permission denied');
          err.name = 'NotAllowedError';
          return Promise.reject(err);
        }
        if (state.deferredResolver) {
          return new Promise((resolve) => {
            const cb = state.deferredResolver;
            state.deferredResolver = null;
            cb(resolve);
          });
        }
        const tr = makeTrack(`track-${state.getUserMediaCalls}`);
        return Promise.resolve({ getTracks: () => [tr] });
      }
    }
  };

  return { state, makeTrack, navigator };
}

const DRILL_A = UKULELE_SYLLABUS.drillLibrary.chords.find((d) => d.id === UKULELE_SYLLABUS.guidedUnits[0].lessonIds[0]);
const DRILL_B = UKULELE_SYLLABUS.drillLibrary.chords.find((d) => d.id === UKULELE_SYLLABUS.guidedUnits[0].lessonIds[1]) || UKULELE_SYLLABUS.drillLibrary.warmup[0];

// ============================================================================
// R1.1-01a: Stage activity replacement releases old activity's microphone stream
// ============================================================================
test('R1.1-01a: Stage activity replacement releases old microphone stream, stops tracks once, closes AudioContext, and blocks stale reacquisition', async () => {
  const mic = createMicHarness();
  const { host, shell, logs } = createRealR11Host({ navigator: mic.navigator });

  const playA = shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_A.id });
  assert.strictEqual(playA.ok, true);
  await host.startChordListener();

  assert.strictEqual(mic.state.getUserMediaCalls, 1);
  assert.strictEqual(shell.getState().micActive, true);
  assert.strictEqual(shell.getState().micOwner, 'stage');
  assert.strictEqual(shell.getState().micOwnerSessionToken, playA.sessionToken);
  assert.strictEqual(mic.state.tracks[0].readyState, 'live');
  assert.strictEqual(mic.state.tracks[0].stopCalls, 0);
  const ctxA = logs.audioContexts[0];
  assert.strictEqual(ctxA.closed, false);

  // Replace A with B via Stage shell WITHOUT calling stopChordListener() manually
  const playB = shell.play({ activityType: 'song-practice', instrumentId: 'ukulele', sourceRef: 'song-grace' });
  assert.strictEqual(playB.ok, true);
  assert.notStrictEqual(playB.sessionToken, playA.sessionToken);

  assert.strictEqual(mic.state.tracks[0].stopCalls, 1, 'Replaced activity tracks must stop exactly once');
  assert.strictEqual(mic.state.tracks[0].readyState, 'ended');
  assert.strictEqual(ctxA.closed, true, 'Old AudioContext must be closed on replacement');
  assert.strictEqual(ctxA.sources[0].disconnected, true, 'Old MediaStreamAudioSource must be disconnected');
  assert.strictEqual(shell.getState().micActive, false);
  assert.strictEqual(shell.getState().micOwnerSessionToken, null);
  assert.strictEqual(host.state.listenEnabled, false);
  assert.strictEqual(host.listenEngine.stream, null);

  // Stale Activity A attempting to reacquire with its old sessionToken is rejected
  await host.startChordListener({ sessionToken: playA.sessionToken });
  assert.strictEqual(mic.state.getUserMediaCalls, 1, 'Stale owner must not reacquire microphone');
  assert.strictEqual(shell.getState().micActive, false);
});

// ============================================================================
// R1.1-01b: Interrupt releases active stream without false completion
// ============================================================================
test('R1.1-01b: Stage interrupt releases active microphone stream cleanly, avoids false completion, and keeps activity resumable', async () => {
  const mic = createMicHarness();
  const { host, shell, logs } = createRealR11Host({ navigator: mic.navigator });

  const playA = shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_A.id });
  await host.startChordListener();
  assert.strictEqual(shell.getState().micActive, true);
  assert.strictEqual(mic.state.tracks[0].stopCalls, 0);

  // Interrupt via Stage shell WITHOUT manually calling stopChordListener()
  const intRes = shell.interrupt('user_back_to_learn');
  assert.strictEqual(intRes.ok, true);
  assert.strictEqual(intRes.preserved, true);

  assert.strictEqual(mic.state.tracks[0].stopCalls, 1, 'Interrupt must stop active tracks exactly once');
  assert.strictEqual(mic.state.tracks[0].readyState, 'ended');
  assert.strictEqual(logs.audioContexts[0].closed, true);
  assert.strictEqual(shell.getState().micActive, false);
  assert.strictEqual(host.state.listenEnabled, false);
  assert.strictEqual(host.listenEngine.stream, null);
  assert.strictEqual(shell.getState().status, stageShellMod.SHELL_STATES.INTERRUPTED);
  assert.strictEqual(shell.getState().completionEligible, false, 'Interrupt must NEVER mark activity complete');
  assert(shell.getResumableActivity({ user: host.qcoachCloudUser, instrumentId: 'ukulele' }) !== null, 'Interrupted activity must remain resumable');

  // Stale interrupted session cannot reacquire mic
  await host.startChordListener({ sessionToken: playA.sessionToken });
  assert.strictEqual(mic.state.getUserMediaCalls, 1);
  assert.strictEqual(shell.getState().micActive, false);
});

// ============================================================================
// R1.1-01c: Completion releases active stream
// ============================================================================
test('R1.1-01c: Stage complete() releases active microphone stream and tracks exactly once', async () => {
  const mic = createMicHarness();
  const { host, shell, logs } = createRealR11Host({ navigator: mic.navigator });

  const playA = shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_A.id });
  await host.startChordListener();
  assert.strictEqual(shell.getState().micActive, true);

  // Legitimately complete A through real summary -> diagnosis path
  const originA = shell.captureOriginSession();
  host.showListenPassSummaryIfReady(originA);
  assert.strictEqual(shell.getState().status, stageShellMod.SHELL_STATES.COMPLETION_READY);

  const compRes = shell.complete();
  assert.strictEqual(compRes.ok, true);
  assert.strictEqual(mic.state.tracks[0].stopCalls, 1, 'complete() must stop active tracks exactly once');
  assert.strictEqual(mic.state.tracks[0].readyState, 'ended');
  assert.strictEqual(logs.audioContexts[0].closed, true);
  assert.strictEqual(shell.getState().micActive, false);
  assert.strictEqual(host.state.listenEnabled, false);
  assert.strictEqual(host.listenEngine.stream, null);

  // Subsequent explicit stopChordListener() must be idempotent (no double-stop)
  host.stopChordListener(true);
  assert.strictEqual(mic.state.tracks[0].stopCalls, 1);
  assert.strictEqual(playA.sessionToken, compRes.sessionToken);
});

// ============================================================================
// R1.1-01d: Same valid owner remount/re-request reuses stream without duplicate acquisition
// ============================================================================
test('R1.1-01d: Remount/re-request inside same valid owner session reuses live stream with zero duplicate getUserMedia calls', async () => {
  const mic = createMicHarness();
  const { host, shell } = createRealR11Host({ navigator: mic.navigator });

  const playA = shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_A.id });
  await host.startChordListener();
  assert.strictEqual(mic.state.getUserMediaCalls, 1);
  assert.strictEqual(shell.getState().micOwnerSessionToken, playA.sessionToken);

  // Simulate renderer remount clearing listenEnabled while session A remains active
  host.state.listenEnabled = false;
  await host.startChordListener();

  assert.strictEqual(mic.state.getUserMediaCalls, 1, 'Same valid owner must reuse live stream');
  assert.strictEqual(mic.state.tracks[0].stopCalls, 0);
  assert.strictEqual(mic.state.tracks[0].readyState, 'live');
  assert.strictEqual(shell.getState().micOwnerSessionToken, playA.sessionToken);
  assert.strictEqual(host.state.listenEnabled, true);
});

// ============================================================================
// R1.1-01e: Post-acquisition AudioContext / audio-node setup failure releases tracks & partial resources
// ============================================================================
test('R1.1-01e: AudioContext constructor or audio-node setup failure after getUserMedia stops all tracks and closes partial audio resources', async () => {
  // Part 1: Failure during AudioContext constructor
  const mic1 = createMicHarness();
  const h1 = createRealR11Host({
    navigator: mic1.navigator,
    AudioContext: function FailingCtorAudioContext() {
      throw new Error('AudioContext hardware init failed');
    }
  });
  h1.shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_A.id });
  await h1.host.startChordListener();

  assert.strictEqual(mic1.state.getUserMediaCalls, 1);
  assert.strictEqual(mic1.state.tracks[0].stopCalls, 1, 'Tracks must be stopped when AudioContext construction throws');
  assert.strictEqual(mic1.state.tracks[0].readyState, 'ended');
  assert.strictEqual(h1.shell.getState().micActive, false);
  assert.strictEqual(h1.host.listenEngine.stream, null);
  assert.strictEqual(h1.host.listenEngine.ctx, null);
  assert.strictEqual(h1.host.state.listenEnabled, false);

  // Part 2: Failure during source.connect() AFTER AudioContext was created and resumed
  const mic2 = createMicHarness();
  const createdPartialCtxs = [];
  const h2 = createRealR11Host({
    navigator: mic2.navigator,
    AudioContext: function FailingNodeAudioContext() {
      const ctxObj = {
        state: 'suspended',
        closed: false,
        sources: [],
        resume: async () => { ctxObj.state = 'running'; },
        close: () => { ctxObj.closed = true; },
        createMediaStreamSource: () => {
          const src = {
            disconnected: false,
            connect() { throw new Error('AudioNode connect failed'); },
            disconnect() { src.disconnected = true; }
          };
          ctxObj.sources.push(src);
          return src;
        },
        createAnalyser: () => ({ fftSize: 4096, frequencyBinCount: 2048, smoothingTimeConstant: 0.5 })
      };
      createdPartialCtxs.push(ctxObj);
      return ctxObj;
    }
  });
  h2.shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_A.id });
  await h2.host.startChordListener();

  assert.strictEqual(mic2.state.getUserMediaCalls, 1);
  assert.strictEqual(mic2.state.tracks[0].stopCalls, 1, 'Tracks must be stopped when audio-node setup throws');
  assert.strictEqual(mic2.state.tracks[0].readyState, 'ended');
  assert.strictEqual(createdPartialCtxs[0].closed, true, 'Partially created AudioContext must be closed on setup failure');
  assert.strictEqual(createdPartialCtxs[0].sources[0].disconnected, true, 'Partially created source node must be disconnected');
  assert.strictEqual(h2.shell.getState().micActive, false);
  assert.strictEqual(h2.host.listenEngine.stream, null);
  assert.strictEqual(h2.host.listenEngine.ctx, null);
  assert.strictEqual(h2.host.state.listenEnabled, false);
});

// ============================================================================
// R1.1-01f: Permission denial leaves no active stream and Stage recoverable
// ============================================================================
test('R1.1-01f: Permission denial leaves no active stream, no false completion, and Stage remains recoverable', async () => {
  const mic = createMicHarness();
  mic.state.shouldDeny = true;
  const { host, shell } = createRealR11Host({ navigator: mic.navigator });

  const playA = shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_A.id });
  await host.startChordListener();

  assert.strictEqual(mic.state.getUserMediaCalls, 1);
  assert.strictEqual(shell.getState().micActive, false);
  assert.strictEqual(host.listenEngine.stream, null);
  assert.strictEqual(host.state.listenEnabled, false);
  assert.strictEqual(shell.getState().completionEligible, false);
  assert.strictEqual(shell.getState().status, stageShellMod.SHELL_STATES.ACTIVE);

  // Recover after permission is granted
  mic.state.shouldDeny = false;
  await host.startChordListener();
  assert.strictEqual(mic.state.getUserMediaCalls, 2);
  assert.strictEqual(shell.getState().micActive, true);
  assert.strictEqual(shell.getState().micOwnerSessionToken, playA.sessionToken);
  assert.strictEqual(host.state.listenEnabled, true);
});

// ============================================================================
// R1.1-01g: Late getUserMedia resolution after replacement or interrupt is stopped immediately
// ============================================================================
test('R1.1-01g: Late getUserMedia resolution after Stage replacement or interrupt immediately stops tracks and never attaches', async () => {
  const mic = createMicHarness();
  const { host, shell } = createRealR11Host({ navigator: mic.navigator });

  // Case 1: Replacement while getUserMedia is pending
  let resolveLateA;
  mic.state.deferredResolver = (res) => { resolveLateA = res; };
  shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_A.id });
  const pendingA = host.startChordListener();

  // Replace with Song B BEFORE getUserMedia resolves
  shell.play({ activityType: 'song-practice', instrumentId: 'ukulele', sourceRef: 'song-grace' });
  const lateTrackA = mic.makeTrack('late-after-replace');
  resolveLateA({ getTracks: () => [lateTrackA] });
  await pendingA;

  assert.strictEqual(lateTrackA.stopCalls, 1, 'Late stream after replacement must stop immediately');
  assert.strictEqual(lateTrackA.readyState, 'ended');
  assert.strictEqual(host.listenEngine.stream, null);
  assert.strictEqual(host.state.listenEnabled, false);
  assert.strictEqual(shell.getState().micActive, false);

  // Case 2: Interrupt while getUserMedia is pending
  let resolveLateB;
  mic.state.deferredResolver = (res) => { resolveLateB = res; };
  const pendingB = host.startChordListener();

  shell.interrupt('visibility_hidden');
  const lateTrackB = mic.makeTrack('late-after-interrupt');
  resolveLateB({ getTracks: () => [lateTrackB] });
  await pendingB;

  assert.strictEqual(lateTrackB.stopCalls, 1, 'Late stream after interrupt must stop immediately');
  assert.strictEqual(lateTrackB.readyState, 'ended');
  assert.strictEqual(host.listenEngine.stream, null);
  assert.strictEqual(host.state.listenEnabled, false);
  assert.strictEqual(shell.getState().micActive, false);
});

// ============================================================================
// R1.1-01h: Subsequent new valid activity acquires a fresh stream after prior release
// ============================================================================
test('R1.1-01h: New valid activity acquires a fresh microphone stream cleanly after prior owner release', async () => {
  const mic = createMicHarness();
  const { host, shell } = createRealR11Host({ navigator: mic.navigator });

  const playA = shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_A.id });
  await host.startChordListener();
  assert.strictEqual(mic.state.tracks[0].readyState, 'live');

  // Replace with Drill B -> releases A's stream
  const playB = shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_B.id });
  assert.strictEqual(mic.state.tracks[0].stopCalls, 1);
  assert.strictEqual(mic.state.tracks[0].readyState, 'ended');
  assert.strictEqual(shell.getState().micActive, false);

  // New valid Activity B requests a fresh stream
  await host.startChordListener();
  assert.strictEqual(mic.state.getUserMediaCalls, 2);
  assert.strictEqual(mic.state.tracks[1].readyState, 'live');
  assert.strictEqual(mic.state.tracks[1].stopCalls, 0);
  assert.strictEqual(shell.getState().micActive, true);
  assert.strictEqual(shell.getState().micOwnerSessionToken, playB.sessionToken);
  assert.notStrictEqual(playB.sessionToken, playA.sessionToken);
  assert.strictEqual(host.state.listenEnabled, true);
});

// ============================================================================
// R1.1-02a & R1.1-02b: Real drill engine captures immutable origin at start;
// delayed real callback after replacement retains A even when mutable global points to B
// ============================================================================
test('R1.1-02a/b: Real drill playback callback closes over immutable origin A at start and retains A after B replaces it (even though mutable global points to B)', async () => {
  const mic = createMicHarness();
  const { host, shell, logs, advanceNow } = createRealR11Host({ navigator: mic.navigator });

  // Verify index.html showListenPassSummaryIfReady no longer reads state._qcActiveOriginSession
  const summarySrc = extractFunctionSource(
    html,
    '    function showListenPassSummaryIfReady(originSession = null) {',
    '    function chordListenLoop() {'
  );
  assert(!summarySrc.includes('_qcActiveOriginSession'), 'showListenPassSummaryIfReady must NEVER read mutable state._qcActiveOriginSession');

  // 1. Start Drill A through real Stage shell -> captures immutable origin A
  const playA = shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_A.id });
  assert.strictEqual(playA.ok, true);
  const originA = shell.captureOriginSession();
  assert.strictEqual(Object.isFrozen(originA), true);
  assert.strictEqual(originA.activityId, `guided-lesson:ukulele:${DRILL_A.id}`);
  assert.strictEqual(originA.sourceRef, DRILL_A.id);
  assert.strictEqual(originA.sessionToken, playA.sessionToken);

  // Enable listening & start real playback engine for Drill A (captures real tickLoop callback)
  await host.startChordListener();
  host.startPlayback(true);
  const tickLoopA = logs.rafQueue[logs.rafQueue.length - 1].fn;
  assert.strictEqual(typeof tickLoopA, 'function', 'Real beginImmediatePlayback must register tickLoop callback');

  // 2. Replace Drill A with Song B while A's tickLoop callback is still retained
  const playB = shell.play({ activityType: 'song-practice', instrumentId: 'ukulele', sourceRef: 'song-grace' });
  assert.strictEqual(playB.ok, true);
  const originB = shell.captureOriginSession();
  assert.notStrictEqual(originB.sessionToken, originA.sessionToken);

  // Regression assertion: mutable global state._qcActiveOriginSession NOW points to B!
  assert.strictEqual(host.state._qcActiveOriginSession.sessionToken, originB.sessionToken);
  assert.strictEqual(host.state._qcActiveOriginSession.sourceRef, 'song-grace');

  // 3. Simulate A's delayed real tickLoop executing after B is active (with listen enabled on B)
  await host.startChordListener();
  host.state.isPlaying = true;
  host.state.listenBarResults = { 0: 'hit' };
  advanceNow(1000);
  tickLoopA(host.performance.now());

  // 4. Verify A's retained real callback carried A's immutable origin — NOT B's global — and B stays incomplete!
  assert.strictEqual(logs.diagnosisCalls.length, 1);
  assert.deepStrictEqual(Object.assign({}, logs.diagnosisCalls[0].originArg), Object.assign({}, originA), 'Delayed real drill callback MUST carry immutable origin A, not mutable global B');
  assert.strictEqual(shell.getState().descriptor.sourceRef, 'song-grace');
  assert.strictEqual(shell.getState().sessionToken, originB.sessionToken);
  assert.strictEqual(shell.getState().completionEligible, false, 'Delayed callback from A must NEVER complete replacement B');
  assert.strictEqual(shell.getState().status, stageShellMod.SHELL_STATES.ACTIVE);
  assert.strictEqual(shell.complete().code, 'COMPLETION_NOT_ELIGIBLE');

  // 5. Also verify countdown-timer deferred path preserves immutable origin across async setInterval
  const playC = shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_A.id });
  const originC = shell.captureOriginSession();
  host.state.countdownEnabled = true;
  host.state.isPlaying = false;
  host.state.isCountingDown = false;
  host.startPlayback(false);
  const countdownInterval = logs.intervalQueue[logs.intervalQueue.length - 1];
  assert(countdownInterval && typeof countdownInterval.fn === 'function');

  // Replace C with D during countdown
  const playD = shell.play({ activityType: 'song-practice', instrumentId: 'ukulele', sourceRef: 'song-vision' });
  const originD = shell.captureOriginSession();
  assert.strictEqual(host.state._qcActiveOriginSession.sessionToken, originD.sessionToken);

  // Fire C's countdown to completion -> starts C's tickLoop -> fire C's tickLoop
  host.state.isCountingDown = true;
  countdownInterval.fn(); // remaining 2
  countdownInterval.fn(); // remaining 1
  countdownInterval.fn(); // remaining 0 -> beginImmediatePlayback(false, originC)
  const tickLoopC = logs.rafQueue[logs.rafQueue.length - 1].fn;
  await host.startChordListener();
  host.state.isPlaying = true;
  host.state.listenBarResults = { 0: 'hit' };
  advanceNow(1000);
  tickLoopC(host.performance.now());

  assert.strictEqual(logs.diagnosisCalls.length, 2);
  assert.deepStrictEqual(Object.assign({}, logs.diagnosisCalls[1].originArg), Object.assign({}, originC), 'Countdown-deferred callback MUST still carry origin C');
  assert.strictEqual(shell.getState().sessionToken, originD.sessionToken);
  assert.strictEqual(shell.getState().completionEligible, false, 'Countdown-deferred callback from C must NEVER complete D');
});

// ============================================================================
// R1.1-02c: Real song and diagnosis callback paths retain originating identity
// ============================================================================
test('R1.1-02c: Real song practice and diagnosis callback paths retain originating engine-start identity', async () => {
  const mic = createMicHarness();
  const { host, shell, logs, advanceNow } = createRealR11Host({ navigator: mic.navigator });

  // 1. Launch Song A -> start real playback -> complete Song A normally
  const playSongA = shell.play({ activityType: 'song-practice', instrumentId: 'ukulele', sourceRef: 'song-grace' });
  const originSongA = shell.captureOriginSession();
  await host.startChordListener();
  host.startPlayback(true);
  const tickSongA = logs.rafQueue[logs.rafQueue.length - 1].fn;

  advanceNow(1000);
  tickSongA(host.performance.now());

  assert.strictEqual(logs.diagnosisCalls.length, 1);
  assert.deepStrictEqual(Object.assign({}, logs.diagnosisCalls[0].originArg), Object.assign({}, originSongA));
  assert.strictEqual(shell.getState().status, stageShellMod.SHELL_STATES.COMPLETION_READY);
  assert.strictEqual(shell.getState().completionEligible, true);

  // 2. Start Song B -> capture tickSongB -> replace with Drill B -> delayed tickSongB arrives -> rejected
  shell.play({ activityType: 'song-practice', instrumentId: 'ukulele', sourceRef: 'song-vision' });
  const originSongB = shell.captureOriginSession();
  await host.startChordListener();
  host.startPlayback(true);
  const tickSongB = logs.rafQueue[logs.rafQueue.length - 1].fn;

  const playDrillB = shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_B.id });
  assert.strictEqual(host.state._qcActiveOriginSession.sessionToken, playDrillB.sessionToken);

  await host.startChordListener();
  host.state.isPlaying = true;
  host.state.listenBarResults = { 0: 'hit' };
  advanceNow(1000);
  tickSongB(host.performance.now());

  assert.strictEqual(logs.diagnosisCalls.length, 2);
  assert.deepStrictEqual(Object.assign({}, logs.diagnosisCalls[1].originArg), Object.assign({}, originSongB), 'Delayed song callback must retain Song B origin');
  assert.strictEqual(shell.getState().sessionToken, playDrillB.sessionToken);
  assert.strictEqual(shell.getState().completionEligible, false, 'Delayed Song B callback must NEVER complete Drill B');
  assert.strictEqual(playSongA.ok, true);
});

// ============================================================================
// R1.1-02d: Stale, mismatched, and missing origin identity fail closed
// ============================================================================
test('R1.1-02d: Missing, malformed, stale, or mismatched identity fails closed without substituting current identity', async () => {
  const mic = createMicHarness();
  const { host, shell } = createRealR11Host({ navigator: mic.navigator });

  const playB = shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_A.id });
  const originB = shell.captureOriginSession();
  assert.strictEqual(host.state._qcActiveOriginSession.sessionToken, playB.sessionToken);
  await host.startChordListener();

  // 1. Missing identity via real showListenPassSummaryIfReady() (no origin arg) MUST fail closed
  host.showListenPassSummaryIfReady();
  assert.strictEqual(shell.getState().completionEligible, false, 'Missing origin in showListenPassSummaryIfReady must fail closed');

  // 2. Missing identity via real wrapped openCoachDiagnosisCard (no 8th arg) MUST fail closed
  host.openCoachDiagnosisCard(95, 95, 95, '⭐⭐⭐', DRILL_A, 95, { passedAllSubjects: true });
  assert.strictEqual(shell.getState().completionEligible, false, 'Missing origin in openCoachDiagnosisCard must NOT substitute activeRunOriginSession');

  // 3. Malformed identity (missing sessionToken) fails closed
  host.openCoachDiagnosisCard(95, 95, 95, '⭐⭐⭐', DRILL_A, 95, { passedAllSubjects: true }, {
    activityId: originB.activityId,
    sourceRef: originB.sourceRef
  });
  assert.strictEqual(shell.getState().completionEligible, false);

  // 4. Mismatched activityId, sourceRef, or sessionToken all fail closed
  host.openCoachDiagnosisCard(95, 95, 95, '⭐⭐⭐', DRILL_A, 95, { passedAllSubjects: true }, {
    activityId: 'guided-lesson:ukulele:wrong-drill',
    sourceRef: originB.sourceRef,
    sessionToken: originB.sessionToken
  });
  assert.strictEqual(shell.getState().completionEligible, false);

  host.openCoachDiagnosisCard(95, 95, 95, '⭐⭐⭐', DRILL_A, 95, { passedAllSubjects: true }, {
    activityId: originB.activityId,
    sourceRef: 'wrong-source-ref',
    sessionToken: originB.sessionToken
  });
  assert.strictEqual(shell.getState().completionEligible, false);

  host.openCoachDiagnosisCard(95, 95, 95, '⭐⭐⭐', DRILL_A, 95, { passedAllSubjects: true }, {
    activityId: originB.activityId,
    sourceRef: originB.sourceRef,
    sessionToken: 'wrong-session-token#999'
  });
  assert.strictEqual(shell.getState().completionEligible, false);
});

// ============================================================================
// R1.1-02e: Valid completion succeeds through real path and duplicate is idempotent
// ============================================================================
test('R1.1-02e: Valid drill completion via real playback/diagnosis path preserves scores/progress and duplicate completion is idempotent', async () => {
  const mic = createMicHarness();
  const { host, shell, logs, advanceNow } = createRealR11Host({ navigator: mic.navigator });

  const playA = shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_A.id });
  const originA = shell.captureOriginSession();
  await host.startChordListener();
  host.startPlayback(true);
  const tickA = logs.rafQueue[logs.rafQueue.length - 1].fn;

  advanceNow(1000);
  tickA(host.performance.now());

  // Existing result handling ran intact
  assert.strictEqual(logs.proficiencyCalls.length, 1);
  assert.strictEqual(logs.drillScores.length, 1);
  assert.strictEqual(logs.drillScores[0].key, DRILL_A.id);
  assert.strictEqual(logs.streakCalls, 1);
  assert.strictEqual(logs.diagnosisCalls.length, 1);
  assert.strictEqual(logs.diagnosisCalls[0].finalPct, 100);
  assert.strictEqual(shell.getState().status, stageShellMod.SHELL_STATES.COMPLETION_READY);
  assert.strictEqual(shell.getState().completionEligible, true);

  // Duplicate valid completion notification is idempotent
  const dupNotify = shell.notifyEngineCompleted({
    activityId: originA.activityId,
    sourceRef: originA.sourceRef,
    sessionToken: originA.sessionToken,
    scorePct: 100
  });
  assert.strictEqual(dupNotify.ok, true);
  assert.strictEqual(dupNotify.duplicate, true);

  // First Done succeeds; second Done is idempotent rejection
  const done1 = shell.complete();
  assert.strictEqual(done1.ok, true);
  assert.strictEqual(done1.sessionToken, playA.sessionToken);
  const done2 = shell.complete();
  assert.strictEqual(done2.ok, false);
  assert.strictEqual(done2.code, 'ALREADY_COMPLETED');
  assert.strictEqual(done2.duplicate, true);
});
