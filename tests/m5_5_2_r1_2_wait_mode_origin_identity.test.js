/**
 * QCoach Studio — M5.5.2 R1.2 Real-Path Wait Mode Origin Identity Integration Suite
 *
 * Exercises the REAL src/stage/stage-shell.js, REAL src/stage/stage-dom-adapter.js,
 * REAL src/stage/activity-registry.js, and REAL index.html functions:
 * - captureImmutableEngineOrigin / isOriginSessionCurrentForEngine /
 *   createEngineAdvanceContinuation / advanceOneSubdivision / startPlayback /
 *   beginImmediatePlayback / showListenPassSummaryIfReady / stopPlayback
 * - CHORD_PC_ROOTS / getChordPitchClassTemplate / computeChromaCosine /
 *   chordListenLoop (actual Wait Mode hit branch + 120 ms timer)
 * - Real btnWaitModeSkip click event listener block from index.html
 *
 * Acceptance coverage:
 * - R1.2-01..03: Engine-bound continuation, real chordListenLoop Wait Mode hit
 *                timer capture before scheduling, legitimate A completion
 * - R1.2-04:     Real btnWaitModeSkip click listener advances via active engine continuation
 * - R1.2-05..06: Delayed A hit timer retains A after B replaces A and is rejected
 *                BEFORE mutating B's shared playback/mastery/Stage state
 * - R1.2-07:     Replacement activity B completes normally via real Wait Mode hit & Skip
 * - R1.2-08:     Fail-closed on missing/malformed origin when Stage active; legacy preserved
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

const DRILL_A = UKULELE_SYLLABUS.drillLibrary.chords.find(
  (d) => d.id === UKULELE_SYLLABUS.guidedUnits[0].lessonIds[0]
);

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
      sections: [{
        id: 'sec-1',
        name: 'Verse 1',
        bars: [
          { barIndex: 0, chordBeginner: 'G' },
          { barIndex: 1, chordBeginner: 'G' }
        ]
      }],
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
    _classes: classes,
    _listeners: listeners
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
    'playPauseIcon', 'playPauseLabel', 'btnPlayPause', 'hiddenAudioPlayer',
    'listenMicLevelBar', 'placementMicLevelBar', 'btnWaitModeSkip'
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

function extractSource(source, startSig, endMarker) {
  const s = source.indexOf(startSig);
  assert(s >= 0, `Could not find ${startSig} in index.html`);
  const e = source.indexOf(endMarker, s);
  assert(e > s, `Could not find end marker ${endMarker} after ${startSig}`);
  return source.slice(s, e);
}

/**
 * Generates deterministic FFT magnitude & time-domain frames for a target chord's frequencies
 * so the REAL chordListenLoop() chromagram pipeline recognizes a genuine chord hit.
 */
function fillChordFrames(timeData, freqData, freqsHz, sampleRate, fftSize) {
  for (let i = 0; i < timeData.length; i++) {
    timeData[i] = 0.08 * Math.sin((2 * Math.PI * freqsHz[0] * i) / sampleRate);
  }
  freqData.fill(0);
  const binHz = sampleRate / fftSize;
  freqsHz.forEach((f) => {
    const bin = Math.round(f / binHz);
    if (bin >= 0 && bin < freqData.length) {
      freqData[bin] = 240;
    }
  });
}

function createRealWaitModeHost(opts) {
  const options = opts || {};
  const mem = createMemoryStorage(options.initialStorage || {});
  const doc = createFakeDocument();
  const shell = stageShellMod.createStageShell({ storage: mem, document: doc });

  // Extract REAL functions and REAL event handler block from index.html
  const playbackCoreCode = extractSource(
    html,
    '    function captureImmutableEngineOrigin(explicitOrigin = null) {',
    '    // =========================================================================\n    // Official YouTube IFrame Player Sync Engine'
  );
  const beginImmediateCode = extractSource(
    html,
    '    function beginImmediatePlayback(fromYouTubePlayer = false, explicitOrigin = null) {',
    '    // =========================================================================\n    // v3.0 REAL-TIME CHORD & STRUM LISTENING ENGINE'
  );
  const chordTemplateCode = extractSource(
    html,
    '    const CHORD_PC_ROOTS = {',
    '    function updateListenStageUi() {'
  );
  const summaryAndListenLoopCode = extractSource(
    html,
    '    function showListenPassSummaryIfReady(originSession = null) {',
    '    async function startChordListener() {'
  );
  const stopPlaybackCode = extractSource(
    html,
    '    function stopPlayback() {',
    '    // High-G / Low-G Ukulele Tuning Mode'
  );
  const waitSkipListenerCode = extractSource(
    html,
    "      const btnWaitSkip = document.getElementById('btnWaitModeSkip');",
    "      document.getElementById('btnOpenChordRush')?.addEventListener"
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
    timers: [],
    rafQueue: [],
    waitBannerCalls: []
  };

  let timerSeq = 0;
  let rafSeq = 0;
  let fakeNowMs = 1000;
  let activeChordFreqs = [261.63, 329.63, 392.00]; // C major: C4, E4, G4
  const songs = makeSampleSongs();
  const SAMPLE_RATE = 44100;
  const FFT_SIZE = 4096;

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
    setTimeout: (fn, ms) => {
      timerSeq += 1;
      const entry = { id: timerSeq, fn, ms, executed: false };
      logs.timers.push(entry);
      return timerSeq;
    },
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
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
    ytPlayer: null,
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
      listenEnabled: true,
      listenBarResults: {},
      listenChordStats: {},
      listenTimingStats: { onBeat: 0, early: 0, late: 0 },
      listenLastStatus: 'idle',
      listenLastFeedback: '',
      listenHoldUntilMs: 0,
      globalMicWanted: true,
      ytSyncEnabled: false,
      waitModeEnabled: true,
      waitModePausedOnBar: false,
      smartDrillActive: false,
      smartDrillTargetBpm: 120,
      lastStepTimeMs: 1000,
      rafId: null,
      latestPersonalisedPlan: null
    },
    listenEngine: {
      ctx: { sampleRate: SAMPLE_RATE, state: 'running', close() {} },
      stream: { getTracks: () => [{ readyState: 'live', stop() {} }] },
      source: { disconnect() {} },
      analyser: {
        fftSize: FFT_SIZE,
        frequencyBinCount: FFT_SIZE / 2,
        getFloatTimeDomainData(arr) {
          fillChordFrames(arr, host.listenEngine.freqData, activeChordFreqs, SAMPLE_RATE, FFT_SIZE);
        },
        getByteFrequencyData(arr) {
          fillChordFrames(host.listenEngine.timeData, arr, activeChordFreqs, SAMPLE_RATE, FFT_SIZE);
        }
      },
      rafId: null,
      freqData: new Uint8Array(FFT_SIZE / 2),
      timeData: new Float32Array(FFT_SIZE),
      prevRms: 0,
      lastOnsetMs: 0,
      confirmCount: 0,
      confirmChord: '',
      onsetCount: 2,
      onBeatCount: 2
    },
    qcoachCloudUser: options.user || { id: 'acct-r12-test' },
    getActiveInstrument: () => 'ukulele',
    getEffectiveDifficultyMode: () => 'beginner',
    getCurrentSong: () => host.state.songs.find((s) => s.id === host.state.currentSongId) || host.state.songs[0],
    getCurrentSection: () => {
      const s = host.getCurrentSong();
      return (s && s.sections && s.sections[0]) || { id: 'sec-0', bars: [{ barIndex: 0, chordBeginner: 'C' }] };
    },
    getBarActiveChord: (bar) => (bar && bar.chordBeginner) || 'C',
    ensureAudioContext: () => ({ state: 'running', resume: () => Promise.resolve() }),
    playBeatClick: () => {},
    stopVocalHumVoice: () => {},
    pauseYouTubeIfActive: () => {},
    extractYouTubeVideoId: () => '',
    evaluateCompletedBeatForAutoSlowdown: () => {},
    triggerSubdivisionAudioAndCues: () => {},
    renderStageTick: () => {},
    renderTeleprompterAndContour: () => {},
    syncAudioElementToBar: () => {},
    saveSongsToIndexedDB: () => {},
    recordDailyPracticeStreak: () => { logs.streakCalls += 1; },
    incrementTodayLessonsCompleted: () => {},
    recordProficiencySession: (payload) => {
      logs.proficiencyCalls.push(payload);
      return { eloDelta: 10, passedAllSubjects: payload.finalPct >= 65, failedSubjects: [], promotedToGrade: null, award: 'Pass' };
    },
    getLessonUnitNumber: () => 1,
    getUnitMasteryRules: () => ({ chordThresh: 0.65, timingWindowMs: 175, passPct: 65 }),
    saveDrillScore: (key, pct, meta) => { logs.drillScores.push({ key, pct, meta }); },
    normalizeSongTitleKey: (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    renderLearnPathView: () => { logs.learnRenders += 1; },
    syncCloudProgressQuietly: () => { logs.cloudSyncs += 1; },
    showToast: (msg, level) => { logs.toasts.push({ msg, level }); },
    resetListenSessionScores: () => {
      host.state.listenBarResults = {};
      host.listenEngine.confirmCount = 0;
      host.listenEngine.confirmChord = '';
      host.listenEngine.prevRms = 0;
      host.listenEngine.lastOnsetMs = 0;
      host.listenEngine.onsetCount = 2;
      host.listenEngine.onBeatCount = 2;
    },
    renderAll: () => {},
    updateListenStageUi: () => {},
    updateWaitModeBanner: (show, chord) => { logs.waitBannerCalls.push({ show, chord }); },
    switchTab: (tab) => { logs.tabs.push(tab); },
    isLessonUnlocked: () => true,
    launchInteractiveDrill: (drill) => {
      host.stopPlayback();
      host.state.activeDrillMeta = drill;
      host.state.currentSongId = host.state.songs[0].id;
      host.state.currentBarIndex = 0;
      host.state.currentSubdivisionIndex = 0;
      host.resetListenSessionScores();
    },
    selectSongById: async (songId) => {
      host.stopPlayback();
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
    }
  };
  host.window = host;
  host.addEventListener = () => {};

  vm.createContext(host);
  vm.runInContext(
    playbackCoreCode + '\n' +
    beginImmediateCode + '\n' +
    chordTemplateCode + '\n' +
    summaryAndListenLoopCode + '\n' +
    stopPlaybackCode + '\n' +
    waitSkipListenerCode,
    host
  );

  const adapter = stageDomAdapterMod.init(host, doc, shell);

  function triggerRealChordHit(freqsHz) {
    activeChordFreqs = freqsHz;
    host.listenEngine.prevRms = 0;
    host.listenEngine.confirmCount = 0;
    host.listenEngine.confirmChord = '';
    // Frame 1: onset detected (confirmCount = 1)
    fakeNowMs += 300;
    host.chordListenLoop();
    // Frame 2: sustained/second confirmation frame (confirmCount = 2 -> isHit === true)
    host.listenEngine.prevRms = 0;
    fakeNowMs += 300;
    host.chordListenLoop();
  }

  return {
    host,
    doc,
    shell,
    adapter,
    logs,
    triggerRealChordHit,
    advanceNow: (deltaMs) => { fakeNowMs += deltaMs; }
  };
}

// ============================================================================
// Scenario 1 (R1.2-01, R1.2-02, R1.2-03): Real Wait Mode microphone-hit path
// ============================================================================
test('R1.2-01/02/03: Real chordListenLoop Wait Mode hit captures engine-bound continuation before 120ms timer and completes active Stage activity A once', () => {
  // Mandatory source assertions: zero-argument advanceOneSubdivision() must not exist anywhere in index.html
  assert(!html.includes('advanceOneSubdivision()'), 'No zero-argument advanceOneSubdivision() call may remain in index.html');
  const listenLoopSrc = extractSource(html, '    function chordListenLoop() {', '    async function startChordListener() {');
  assert(listenLoopSrc.includes('const scheduledEngineAdvance ='), 'chordListenLoop must capture scheduledEngineAdvance before setTimeout');
  const skipSrc = extractSource(html, "      const btnWaitSkip = document.getElementById('btnWaitModeSkip');", "      document.getElementById('btnOpenChordRush')?.addEventListener");
  assert(skipSrc.includes('const activeEngineAdvance ='), 'btnWaitModeSkip must invoke activeEngineAdvance');

  const { host, shell, logs, triggerRealChordHit } = createRealWaitModeHost();

  // Start Stage activity A (1-bar C major drill) and real playback in Wait Mode
  const playA = shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_A.id });
  assert.strictEqual(playA.ok, true);
  const originA = shell.captureOriginSession();

  host.state.listenEnabled = true;
  host.state.waitModeEnabled = true;
  host.startPlayback(true);
  assert.strictEqual(typeof host.state._qcActiveEngineAdvance, 'function', 'Engine start must create origin-bound continuation');
  assert.deepStrictEqual(
    Object.assign({}, host.state._qcActiveEngineAdvance.__qcOriginSession),
    Object.assign({}, originA)
  );

  // Simulate Wait Mode pausing on the final bar/subdivision awaiting chord C
  host.state.waitModePausedOnBar = true;
  host.state.currentBarIndex = 0;
  host.state.currentSubdivisionIndex = 0;
  assert.strictEqual(logs.timers.length, 0);

  // Run REAL chordListenLoop() with real C major chord frequencies (C4, E4, G4)
  triggerRealChordHit([261.63, 329.63, 392.00]);

  assert.strictEqual(host.state.listenLastStatus, 'hit', 'Real chordListenLoop must detect C major hit');
  assert.strictEqual(host.state.waitModePausedOnBar, false, 'Hit must clear waitModePausedOnBar');
  assert.strictEqual(logs.timers.length, 1, 'Real Wait Mode hit branch must schedule 120ms timer');
  assert.strictEqual(logs.timers[0].ms, 120);

  // Execute the scheduled 120 ms timer while A is still active
  logs.timers[0].fn();

  assert.strictEqual(logs.diagnosisCalls.length, 1);
  assert.deepStrictEqual(
    Object.assign({}, logs.diagnosisCalls[0].originArg),
    Object.assign({}, originA),
    'Wait Mode hit continuation must carry immutable origin A'
  );
  assert.strictEqual(shell.getState().status, stageShellMod.SHELL_STATES.COMPLETION_READY);
  assert.strictEqual(shell.getState().completionEligible, true);

  // Done executes once and is idempotent
  const done1 = shell.complete();
  assert.strictEqual(done1.ok, true);
  assert.strictEqual(done1.sessionToken, playA.sessionToken);
  const done2 = shell.complete();
  assert.strictEqual(done2.ok, false);
  assert.strictEqual(done2.code, 'ALREADY_COMPLETED');
});

// ============================================================================
// Scenario 2 (R1.2-04): Real btnWaitModeSkip click listener path
// ============================================================================
test('R1.2-04: Real btnWaitModeSkip click listener advances via active engine-bound continuation and completes Stage activity once', () => {
  const { host, doc, shell, logs } = createRealWaitModeHost();

  const playSongA = shell.play({ activityType: 'song-practice', instrumentId: 'ukulele', sourceRef: 'song-grace' });
  assert.strictEqual(playSongA.ok, true);
  const originSongA = shell.captureOriginSession();

  host.state.listenEnabled = true;
  host.state.waitModeEnabled = true;
  host.startPlayback(true);
  host.state.waitModePausedOnBar = true;
  host.state.currentBarIndex = 0;
  host.state.currentSubdivisionIndex = 0;

  // Click REAL btnWaitModeSkip listener extracted from index.html
  doc.getElementById('btnWaitModeSkip').click();

  assert.strictEqual(host.state.waitModePausedOnBar, false);
  assert.strictEqual(logs.diagnosisCalls.length, 1);
  assert.deepStrictEqual(
    Object.assign({}, logs.diagnosisCalls[0].originArg),
    Object.assign({}, originSongA),
    'Real btnWaitModeSkip listener must propagate active engine origin'
  );
  assert.strictEqual(shell.getState().status, stageShellMod.SHELL_STATES.COMPLETION_READY);
  assert.strictEqual(shell.getState().completionEligible, true);

  const doneRes = shell.complete();
  assert.strictEqual(doneRes.ok, true);
  assert.strictEqual(doneRes.sessionToken, playSongA.sessionToken);
});

// ============================================================================
// Scenario 3 (R1.2-05, R1.2-06): Delayed hit from A after B replaces A is
// rejected BEFORE any shared playback/mastery/Stage state mutation
// ============================================================================
test('R1.2-05/06: Delayed Wait Mode hit timer from A retains A after B replaces A and is rejected before mutating B shared state', () => {
  const { host, shell, logs, triggerRealChordHit } = createRealWaitModeHost();

  // 1. Start A (Drill A, C major) and trigger REAL chordListenLoop hit to schedule 120ms timer
  const playA = shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_A.id });
  const originA = shell.captureOriginSession();
  host.state.listenEnabled = true;
  host.state.waitModeEnabled = true;
  host.startPlayback(true);
  const engineAdvanceA = host.state._qcActiveEngineAdvance;
  host.state.waitModePausedOnBar = true;

  triggerRealChordHit([261.63, 329.63, 392.00]);
  assert.strictEqual(logs.timers.length, 1, 'A must have scheduled its 120ms Wait Mode hit timer');
  const staleTimerFromA = logs.timers[0];

  // 2. Replace A with B (Song Vision, 2 bars, G major) BEFORE A's 120ms timer fires
  const playB = shell.play({ activityType: 'song-practice', instrumentId: 'ukulele', sourceRef: 'song-vision' });
  const originB = shell.captureOriginSession();
  assert.notStrictEqual(originB.sessionToken, originA.sessionToken);

  // Start B's playback in Wait Mode and pause on bar 0 awaiting G
  host.state.listenEnabled = true;
  host.state.waitModeEnabled = true;
  host.startPlayback(true);
  host.state.currentBarIndex = 0;
  host.state.currentSubdivisionIndex = 0;
  host.state.waitModePausedOnBar = true;
  host.state.listenBarResults = { 0: 'miss' };

  // Confirm mutable globals now point to B while A's captured continuation still carries A
  assert.strictEqual(host.state._qcActiveOriginSession.sessionToken, originB.sessionToken);
  assert.strictEqual(host.state._qcActiveEngineAdvance.__qcOriginSession.sessionToken, originB.sessionToken);
  assert.strictEqual(engineAdvanceA.__qcOriginSession.sessionToken, originA.sessionToken);

  const songB = host.getCurrentSong();
  assert.strictEqual(songB.id, 'song-vision');

  // Capture complete BEFORE snapshot of B's shared playback, listen, mastery, and Stage state
  const beforeB = {
    sessionToken: shell.getState().sessionToken,
    status: shell.getState().status,
    completionEligible: shell.getState().completionEligible,
    currentSongId: host.state.currentSongId,
    currentBarIndex: host.state.currentBarIndex,
    currentSubdivisionIndex: host.state.currentSubdivisionIndex,
    isPlaying: host.state.isPlaying,
    waitModeEnabled: host.state.waitModeEnabled,
    waitModePausedOnBar: host.state.waitModePausedOnBar,
    listenBarResults: JSON.stringify(host.state.listenBarResults),
    loopsCompleted: songB.masteryStats.loopsCompleted,
    maxCleanBpm: songB.masteryStats.maxCleanBpm,
    bestListenScore: songB.masteryStats.bestListenScore,
    diagnosisCount: logs.diagnosisCalls.length,
    streakCalls: logs.streakCalls,
    drillScoresCount: logs.drillScores.length
  };

  // 3. Fire A's delayed 120ms timer while B is actively playing!
  staleTimerFromA.fn();

  // Capture AFTER snapshot and assert ZERO mutations to B's shared state
  const afterB = {
    sessionToken: shell.getState().sessionToken,
    status: shell.getState().status,
    completionEligible: shell.getState().completionEligible,
    currentSongId: host.state.currentSongId,
    currentBarIndex: host.state.currentBarIndex,
    currentSubdivisionIndex: host.state.currentSubdivisionIndex,
    isPlaying: host.state.isPlaying,
    waitModeEnabled: host.state.waitModeEnabled,
    waitModePausedOnBar: host.state.waitModePausedOnBar,
    listenBarResults: JSON.stringify(host.state.listenBarResults),
    loopsCompleted: songB.masteryStats.loopsCompleted,
    maxCleanBpm: songB.masteryStats.maxCleanBpm,
    bestListenScore: songB.masteryStats.bestListenScore,
    diagnosisCount: logs.diagnosisCalls.length,
    streakCalls: logs.streakCalls,
    drillScoresCount: logs.drillScores.length
  };

  assert.deepStrictEqual(afterB, beforeB, 'Stale Wait Mode timer from A must be rejected BEFORE mutating any shared state belonging to B');
  assert.strictEqual(shell.getState().status, stageShellMod.SHELL_STATES.ACTIVE);
  assert.strictEqual(shell.getState().completionEligible, false);
  assert.strictEqual(playA.ok, true);
  assert.strictEqual(playB.ok, true);
});

// ============================================================================
// Scenario 4 (R1.2-07): B remains fully functional and completes normally
// after A's stale timer is rejected (tested on both hit & Skip paths)
// ============================================================================
test('R1.2-07: Replacement activity B completes normally via real Wait Mode hit and Skip after A stale timer is rejected', () => {
  const { host, doc, shell, logs, triggerRealChordHit } = createRealWaitModeHost();

  // Start A -> schedule stale timer -> replace with B -> reject stale A timer
  shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_A.id });
  const originA = shell.captureOriginSession();
  host.state.listenEnabled = true;
  host.state.waitModeEnabled = true;
  host.startPlayback(true);
  host.state.waitModePausedOnBar = true;
  triggerRealChordHit([261.63, 329.63, 392.00]);
  const staleTimerA = logs.timers[0];

  const playB = shell.play({ activityType: 'song-practice', instrumentId: 'ukulele', sourceRef: 'song-vision' });
  const originB = shell.captureOriginSession();
  host.state.listenEnabled = true;
  host.state.waitModeEnabled = true;
  host.startPlayback(true);

  // Fire stale A timer -> rejected
  staleTimerA.fn();
  assert.strictEqual(shell.getState().status, stageShellMod.SHELL_STATES.ACTIVE);
  assert.strictEqual(shell.getState().completionEligible, false);

  // Now complete B's 2 bars via B's REAL Wait Mode hit path (G major: G4=392Hz, B4=493.88Hz, D5=587.33Hz)
  host.state.currentBarIndex = 0;
  host.state.currentSubdivisionIndex = 0;
  host.state.waitModePausedOnBar = true;
  triggerRealChordHit([392.00, 493.88, 587.33]);
  assert.strictEqual(logs.timers.length, 2);
  logs.timers[1].fn(); // Advances B from bar 0 -> bar 1
  assert.strictEqual(host.state.currentBarIndex, 1);
  assert.strictEqual(shell.getState().completionEligible, false);

  // Bar 1 (final bar of B): real hit -> schedules timer -> completes B
  host.state.waitModePausedOnBar = true;
  triggerRealChordHit([392.00, 493.88, 587.33]);
  assert.strictEqual(logs.timers.length, 3);
  logs.timers[2].fn();

  assert.strictEqual(logs.diagnosisCalls.length, 1);
  assert.deepStrictEqual(
    Object.assign({}, logs.diagnosisCalls[0].originArg),
    Object.assign({}, originB),
    'B must complete with its own immutable origin B'
  );
  assert.strictEqual(shell.getState().status, stageShellMod.SHELL_STATES.COMPLETION_READY);
  assert.strictEqual(shell.getState().completionEligible, true);

  // A's stale identity still cannot notify or commit B
  const staleRes = shell.notifyEngineCompleted({
    activityId: originA.activityId,
    sourceRef: originA.sourceRef,
    sessionToken: originA.sessionToken,
    scorePct: 99
  });
  assert.strictEqual(staleRes.ok, false);
  assert.strictEqual(staleRes.code, 'SESSION_TOKEN_MISMATCH');

  const doneB = shell.complete();
  assert.strictEqual(doneB.ok, true);
  assert.strictEqual(doneB.sessionToken, playB.sessionToken);

  // Also verify real Skip path on a fresh replacement activity C
  const playC = shell.play({ activityType: 'song-practice', instrumentId: 'ukulele', sourceRef: 'song-grace' });
  const originC = shell.captureOriginSession();
  host.state.listenEnabled = true;
  host.state.waitModeEnabled = true;
  host.startPlayback(true);
  host.state.waitModePausedOnBar = true;

  doc.getElementById('btnWaitModeSkip').click();
  assert.strictEqual(logs.diagnosisCalls.length, 2);
  assert.deepStrictEqual(Object.assign({}, logs.diagnosisCalls[1].originArg), Object.assign({}, originC));
  assert.strictEqual(shell.getState().status, stageShellMod.SHELL_STATES.COMPLETION_READY);
  assert.strictEqual(shell.complete().sessionToken, playC.sessionToken);
});

// ============================================================================
// Scenario 5 (R1.2-08): Missing/malformed origin fails closed when Stage is
// active; non-Stage legacy playback remains preserved
// ============================================================================
test('R1.2-08: Engine continuation fails closed on missing/malformed origin during active Stage session and preserves non-Stage legacy playback', () => {
  const { host, shell, logs } = createRealWaitModeHost();

  // 1. Active Stage session with a continuation bound to missing/malformed origin -> MUST fail closed
  shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: DRILL_A.id });
  host.state.isPlaying = true;
  host.state.currentBarIndex = 0;
  host.state.currentSubdivisionIndex = 0;

  const missingOriginAdvance = host.createEngineAdvanceContinuation(null);
  assert.strictEqual(missingOriginAdvance(), false, 'Missing origin continuation must fail closed while Stage is active');
  const malformedOriginAdvance = host.createEngineAdvanceContinuation({ activityId: 'guided-lesson:ukulele:drill-ch-c', sourceRef: DRILL_A.id });
  assert.strictEqual(malformedOriginAdvance(), false, 'Malformed origin continuation (missing sessionToken) must fail closed while Stage is active');
  assert.strictEqual(host.state.currentBarIndex, 0);
  assert.strictEqual(shell.getState().completionEligible, false);
  assert.strictEqual(logs.diagnosisCalls.length, 0);

  // 2. Non-Stage legacy playback (fresh host with IDLE Stage shell and no active Stage descriptor/session) still advances normally
  const legacy = createRealWaitModeHost();
  assert.strictEqual(legacy.shell.getState().status, stageShellMod.SHELL_STATES.IDLE);
  legacy.host.state.isPlaying = true;
  legacy.host.state.listenEnabled = true;
  legacy.host.state.listenBarResults = { 0: 'hit' };
  legacy.host.state.currentSongId = 'song-grace';
  legacy.host.state.currentBarIndex = 0;
  legacy.host.state.currentSubdivisionIndex = 0;

  const legacyAdvance = legacy.host.createEngineAdvanceContinuation(null);
  assert.strictEqual(legacyAdvance(), true, 'Legacy non-Stage playback must continue to work');
  assert.strictEqual(legacy.host.getCurrentSong().masteryStats.loopsCompleted, 1);
  assert.strictEqual(legacy.shell.getState().completionEligible, false, 'Legacy pass must not falsely complete Stage');
});
