/**
 * QCoach Studio — M5.5.2 R1 Integration & Rectification Verification Suite
 * Exercises the REAL src/stage/stage-dom-adapter.js, REAL src/stage/stage-shell.js,
 * REAL src/stage/activity-registry.js, and REAL index.html placement / chord-listener /
 * daily-plan / diagnosis callback boundaries in a deterministic VM/DOM harness.
 *
 * Acceptance coverage:
 * - R1-01a, R1-01b, R1-01c (Placement assessment completion, cancel, delayed stale callback)
 * - R1-02a, R1-02b, R1-02c (Real startChordListener/stopChordListener mic owner, track release, denial & late async)
 * - R1-03a, R1-03b, R1-03c (Real daily-plan adapter identity, authoritative Next + prerequisites, plan isolation)
 * - R1-04a, R1-04b, R1-04c (Captured origin identity across all real callback paths, stale rejection, idempotency)
 * - R1-05 (Real stage-dom-adapter.js & callback boundary integration)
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

const SAMPLE_SONGS = [
  { id: 'song-grace', title: 'Amazing Grace', artist: 'Traditional', musicalMeta: { bpm: 72 } },
  { id: 'song-vision', title: 'Be Thou My Vision', artist: 'Traditional', musicalMeta: { bpm: 80 } }
];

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
    disabled: false,
    style: {},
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
    'placementCheckModalBackdrop', 'placementStageTitle', 'placementStageDesc',
    'placementChordChips', 'placementMicStatus', 'guestPlacementResultBox',
    'guestPlacementScoreLine', 'guestPlacementChallengeLine'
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
 * Boots a real integration host combining:
 * - Real Stage shell + registry + renderers + descriptor
 * - Real openPlacementCheckModal / closePlacementCheckModal / applyPlacementResult extracted from index.html
 * - Real startChordListener / stopChordListener extracted from index.html
 * - Real src/stage/stage-dom-adapter.js initialized against the host
 */
function createRealIntegrationHost(opts) {
  const options = opts || {};
  const mem = createMemoryStorage(options.initialStorage || {});
  const doc = createFakeDocument();
  const shell = stageShellMod.createStageShell({ storage: mem, document: doc });

  const placementCode = extractFunctionSource(
    html,
    '    function openPlacementCheckModal() {',
    '    function advancePlacementStage() {'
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
    proficiencySaves: [],
    pendingPlanCalls: [],
    drillLaunches: [],
    songSelects: [],
    diagnosisCalls: [],
    tunerStops: 0
  };

  let proficiencyProfile = { verifiedGrade: 1, indicativeGrade: 0 };
  const unlockedSet = options.unlockedIds || new Set(UKULELE_SYLLABUS.guidedUnits[0].lessonIds);

  const host = {
    QCoach: {
      activityDescriptor: descriptorMod,
      stageRenderers: renderersMod,
      activityRegistry: registryMod,
      stageShell: shell
    },
    document: doc,
    localStorage: mem,
    performance: { now: () => 1000 },
    console,
    setTimeout,
    requestAnimationFrame: () => 101,
    cancelAnimationFrame: () => {},
    QCOACH_GUIDED_UNITS: UKULELE_SYLLABUS.guidedUnits,
    QCOACH_DRILL_LIBRARY: UKULELE_SYLLABUS.drillLibrary,
    QCOACH_GRADE_SPECS: {
      1: { label: 'Grade 1 · Novice' },
      2: { label: 'Grade 2 · Apprentice' },
      3: { label: 'Grade 3 · Rhythm Player' },
      4: { label: 'Grade 4 · Groove Specialist' },
      5: { label: 'Grade 5 · Band Player' }
    },
    placementState: { open: false, stageIdx: 0, verified: {}, stageReadyMs: 0 },
    state: {
      songs: SAMPLE_SONGS.slice(),
      currentBarIndex: 0,
      activeSectionIndex: 0,
      isPlaying: false,
      listenEnabled: false,
      globalMicWanted: false,
      ytSyncEnabled: false,
      waitModeEnabled: false,
      waitModePausedOnBar: false,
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
      lastOnsetMs: 0
    },
    navigator: options.navigator || { mediaDevices: { getUserMedia: async () => null } },
    qcoachCloudUser: options.user || { id: 'acct-test-1' },
    getActiveInstrument: () => options.instrumentId || 'ukulele',
    getActivePlacementStages: () => [
      { stage: 1, title: 'Stage 1', desc: 'C & Am', chords: ['C', 'Am'] },
      { stage: 2, title: 'Stage 2', desc: 'F & G', chords: ['F', 'G'] }
    ],
    CHORD_LIBRARY: { C: { frets: [0, 0, 0, 3] }, Am: { frets: [2, 0, 0, 0] }, F: { frets: [2, 0, 1, 0] }, G: { frets: [0, 2, 3, 2] } },
    formatFretCode: (f) => f.join('-'),
    updatePlacementListenBtnUi: () => {},
    getProficiencyProfile: () => Object.assign({}, proficiencyProfile),
    saveProficiencyProfile: (p) => { proficiencyProfile = Object.assign({}, p); logs.proficiencySaves.push(proficiencyProfile); },
    isCloudUserSignedIn: () => Boolean(host.qcoachCloudUser),
    renderLearnPathView: () => { logs.learnRenders += 1; },
    syncCloudProgressQuietly: () => { logs.cloudSyncs += 1; },
    showToast: (msg, level) => { logs.toasts.push({ msg, level }); },
    stopTunerMicrophone: () => { logs.tunerStops += 1; },
    resetListenSessionScores: () => {},
    renderAll: () => {},
    chordListenLoop: () => {},
    updateListenStageUi: () => {},
    stopPlayback: () => { host.state.isPlaying = false; },
    getCurrentSong: () => host.state.songs[0],
    getDailyPlanStorageKey: () => `qcoach_u_${host.qcoachCloudUser ? host.qcoachCloudUser.id : 'guest'}_daily_plan_2026-12-03`,
    isLessonUnlocked: (id) => unlockedSet.has(id),
    setPendingPracticePlanContext: (blockKey, targetId) => {
      logs.pendingPlanCalls.push({ blockKey, targetId });
    },
    switchTab: (tab) => { logs.tabs.push(tab); },
    launchInteractiveDrill: (drill, autoRamp) => {
      logs.drillLaunches.push({ drillId: drill && drill.id, autoRamp: Boolean(autoRamp) });
    },
    selectSongById: async (songId) => {
      logs.songSelects.push(songId);
    },
    openCoachDiagnosisCard: (finalPct, chordPct, rhythmPct, stars, drillMeta, fluencyPct, evalOutcome) => {
      logs.diagnosisCalls.push({ finalPct, passed: Boolean(evalOutcome && evalOutcome.passedAllSubjects) });
    },
    AudioContext: function FakeAudioContext() {
      this.state = 'running';
      this.closed = false;
      this.resume = async () => { this.state = 'running'; };
      this.close = () => { this.closed = true; };
      this.createMediaStreamSource = () => ({ connect() {} });
      this.createAnalyser = () => ({ fftSize: 4096, frequencyBinCount: 2048, smoothingTimeConstant: 0.5 });
    }
  };
  host.window = host;
  host.addEventListener = () => {};

  vm.createContext(host);
  vm.runInContext(placementCode + '\n' + micCode, host);

  // Initialize REAL src/stage/stage-dom-adapter.js against the real host functions
  const adapter = stageDomAdapterMod.init(host, doc, shell);

  return { host, doc, mem, shell, adapter, logs, getProficiency: () => proficiencyProfile };
}

// ============================================================================
// R1-01a, R1-01b, R1-01c: Real placement assessment completion, cancel, stale callback
// ============================================================================
test('R1-01a/b/c: Real placement completion notifies Stage and enables Done; cancel stays incomplete; delayed placement cannot complete replacement activity', () => {
  const { host, doc, shell, adapter, logs, getProficiency } = createRealIntegrationHost();

  // R1-01a: Launch placement from Stage -> complete real applyPlacementResult(3)
  const playRes = shell.play({
    activityType: 'assessment',
    instrumentId: 'ukulele',
    sourceRef: 'placement:ukulele',
    launchContext: { assessmentKind: 'placement' }
  });
  assert.strictEqual(playRes.ok, true);
  assert.strictEqual(host.placementState.open, true);
  assert.strictEqual(shell.getState().completionEligible, false);
  assert.strictEqual(doc.getElementById('btnStageShellDone').disabled, true);

  // Execute REAL applyPlacementResult(3) extracted from index.html (wrapped by stage-dom-adapter.js)
  host.applyPlacementResult(3);
  assert.strictEqual(getProficiency().indicativeGrade, 4, 'Existing placement grade persistence must remain intact');
  assert.strictEqual(host.placementState.open, false, 'Modal must close');
  assert(logs.learnRenders >= 1, 'Learn refresh must run');
  assert(logs.cloudSyncs >= 1, 'Cloud sync must run');
  assert.strictEqual(shell.getState().status, stageShellMod.SHELL_STATES.COMPLETION_READY);
  assert.strictEqual(shell.getState().completionEligible, true);
  assert.strictEqual(doc.getElementById('btnStageShellDone').disabled, false);

  const doneRes = shell.complete();
  assert.strictEqual(doneRes.ok, true);
  assert.strictEqual(doneRes.returnedTo, 'learn');

  // R1-01b: Launch placement -> cancel/dismiss via real closePlacementCheckModal() -> stays incomplete
  shell.play({
    activityType: 'assessment',
    instrumentId: 'ukulele',
    sourceRef: 'placement:ukulele',
    launchContext: { assessmentKind: 'placement' }
  });
  assert.strictEqual(host.placementState.open, true);
  host.closePlacementCheckModal();
  assert.strictEqual(host.placementState.open, false);
  assert.strictEqual(shell.getState().completionEligible, false);
  assert.strictEqual(shell.complete().code, 'COMPLETION_NOT_ELIGIBLE');

  // R1-01c: Launch placement A -> capture A's origin -> replace with guided lesson B -> delayed applyPlacementResult from A
  shell.play({
    activityType: 'assessment',
    instrumentId: 'ukulele',
    sourceRef: 'placement:ukulele',
    launchContext: { assessmentKind: 'placement' }
  });
  const placementOriginA = adapter.getCapturedPlacementOrigin();
  assert(placementOriginA && placementOriginA.sessionToken, 'Placement origin must be captured at launch');

  const firstLessonId = UKULELE_SYLLABUS.guidedUnits[0].lessonIds[0];
  shell.play({
    activityType: 'guided-lesson',
    instrumentId: 'ukulele',
    sourceRef: firstLessonId
  });
  const activeBefore = shell.getState();
  assert.strictEqual(activeBefore.descriptor.sourceRef, firstLessonId);

  // Delayed completion from placement A arrives while lesson B is active
  host.applyPlacementResult(4, placementOriginA);
  const activeAfter = shell.getState();
  assert.strictEqual(activeAfter.descriptor.sourceRef, firstLessonId);
  assert.strictEqual(activeAfter.completionEligible, false, 'Delayed placement A must NEVER complete replacement lesson B');
  assert.strictEqual(activeAfter.status, stageShellMod.SHELL_STATES.ACTIVE);
});

// ============================================================================
// R1-02a, R1-02b, R1-02c: Real startChordListener / stopChordListener mic coordination
// ============================================================================
test('R1-02a/b/c: Real chord listener uses single mic owner, reuses on remount, releases tracks once, handles denial & late async acquisition safely', async () => {
  let getUserMediaCalls = 0;
  let shouldDeny = false;
  let deferredResolver = null;
  const createdTracks = [];

  function makeFakeTrack(label) {
    const tr = {
      label,
      readyState: 'live',
      stopCalls: 0,
      stop() {
        this.stopCalls += 1;
        this.readyState = 'ended';
      }
    };
    createdTracks.push(tr);
    return tr;
  }

  const fakeNavigator = {
    mediaDevices: {
      getUserMedia() {
        getUserMediaCalls += 1;
        if (shouldDeny) {
          const err = new Error('Permission denied');
          err.name = 'NotAllowedError';
          return Promise.reject(err);
        }
        if (deferredResolver) {
          return new Promise((resolve) => {
            const cb = deferredResolver;
            deferredResolver = null;
            cb(resolve);
          });
        }
        const track = makeFakeTrack(`track-${getUserMediaCalls}`);
        return Promise.resolve({ getTracks: () => [track] });
      }
    }
  };

  const { host, shell } = createRealIntegrationHost({ navigator: fakeNavigator });

  // R1-02a: First real startChordListener() acquires 1 stream
  await host.startChordListener();
  assert.strictEqual(getUserMediaCalls, 1);
  assert.strictEqual(host.state.listenEnabled, true);
  assert.strictEqual(shell.getState().micActive, true);
  assert.strictEqual(createdTracks[0].readyState, 'live');

  // Remount / re-request: calling startChordListener() again reuses the existing stream (0 duplicate getUserMedia)
  host.state.listenEnabled = false; // Simulate Stage remount resetting UI flag while coordinator still owns live stream
  await host.startChordListener();
  assert.strictEqual(getUserMediaCalls, 1, 'Remount must reuse existing live stream without duplicate getUserMedia');
  assert.strictEqual(host.state.listenEnabled, true);
  assert.strictEqual(createdTracks[0].stopCalls, 0);

  // R1-02b: Real stopChordListener() releases all owned tracks exactly once
  host.stopChordListener(true);
  assert.strictEqual(createdTracks[0].stopCalls, 1);
  assert.strictEqual(createdTracks[0].readyState, 'ended');
  assert.strictEqual(host.listenEngine.stream, null);
  assert.strictEqual(host.state.listenEnabled, false);
  assert.strictEqual(shell.getState().micActive, false);

  // Calling stopChordListener() a second time does not double-stop tracks
  host.stopChordListener(true);
  assert.strictEqual(createdTracks[0].stopCalls, 1);

  // R1-02c (Part 1): Permission denial leaves no active stream and Stage remains recoverable
  shouldDeny = true;
  await host.startChordListener();
  assert.strictEqual(host.state.listenEnabled, false);
  assert.strictEqual(host.listenEngine.stream, null);
  assert.strictEqual(shell.getState().micActive, false);

  // Recoverable after permission granted
  shouldDeny = false;
  await host.startChordListener();
  assert.strictEqual(host.state.listenEnabled, true);
  assert.strictEqual(shell.getState().micActive, true);
  host.stopChordListener(true);

  // R1-02c (Part 2): Late-resolving getUserMedia after stop is immediately released and never attaches
  let resolveLateStream;
  deferredResolver = (res) => { resolveLateStream = res; };
  const pendingStart = host.startChordListener();
  // Stop/replace happens BEFORE getUserMedia resolves
  host.stopChordListener(true);
  const lateTrack = makeFakeTrack('late-stale-track');
  resolveLateStream({ getTracks: () => [lateTrack] });
  await pendingStart;

  assert.strictEqual(lateTrack.stopCalls, 1, 'Late-resolving stale stream must have its tracks stopped immediately');
  assert.strictEqual(lateTrack.readyState, 'ended');
  assert.strictEqual(host.listenEngine.stream, null, 'Late-resolving stream must never attach to listenEngine');
  assert.strictEqual(host.state.listenEnabled, false);
  assert.strictEqual(shell.getState().micActive, false);
});

// ============================================================================
// R1-03a, R1-03b, R1-03c: Real daily-plan adapter identity, authoritative Next & plan isolation
// ============================================================================
test('R1-03a/b/c: Real daily-plan adapter preserves block identity, Next follows authoritative plan & prerequisites, similar plans cannot cross-link, curriculum sequencing stays intact', async () => {
  const unit1Lessons = UKULELE_SYLLABUS.guidedUnits[0].lessonIds;
  const drillA = UKULELE_SYLLABUS.drillLibrary.chords.find((d) => d.id === unit1Lessons[0]) || UKULELE_SYLLABUS.drillLibrary.warmup[0];
  const drillLocked = UKULELE_SYLLABUS.drillLibrary.chords.find((d) => d.id === unit1Lessons[1]) || UKULELE_SYLLABUS.drillLibrary.transitions[0];
  const drillDone = UKULELE_SYLLABUS.drillLibrary.warmup[0];
  const unlockedIds = new Set([drillA.id, drillDone.id]); // drillLocked is intentionally locked!

  const { host, mem, shell, adapter } = createRealIntegrationHost({ unlockedIds });

  const planMorning = {
    planId: 'ukulele:2026-12-03:morning',
    dateKey: '2026-12-03',
    instrumentId: 'ukulele',
    blocks: [
      { blockKey: 'blk-warmup', activityType: 'drill', title: 'Warmup Focus', drill: drillA, completionTargetId: drillA.id },
      { blockKey: 'blk-already-done', activityType: 'drill', title: 'Already Done Block', drill: drillDone, completionTargetId: drillDone.id },
      { blockKey: 'blk-locked', activityType: 'drill', title: 'Locked Step', drill: drillLocked, completionTargetId: drillLocked.id },
      { blockKey: 'blk-song', activityType: 'song', title: 'Worship Song', songId: SAMPLE_SONGS[0].id, completionTargetId: `song:${SAMPLE_SONGS[0].id}` }
    ]
  };

  // Mark blk-already-done as completed in authoritative daily-plan storage
  mem.setItem(host.getDailyPlanStorageKey(), JSON.stringify({ 'blk-already-done': true }));

  // R1-03a: Launch block 0 through REAL stage-dom-adapter launchDailyPlanBlock()
  const launchRes = await adapter.launchDailyPlanBlock(planMorning, planMorning.blocks[0], 0);
  assert.strictEqual(launchRes.ok, true);
  const desc0 = shell.getState().descriptor;
  assert.strictEqual(desc0.sequenceContext.source, 'daily_plan');
  assert.strictEqual(desc0.sequenceContext.planId, 'ukulele:2026-12-03:morning');
  assert.strictEqual(desc0.sequenceContext.planBlockKey, 'blk-warmup');
  assert.strictEqual(desc0.launchContext.planBlockKey, 'blk-warmup');

  // R1-03b: Next skips completed blk-already-done AND prerequisite-locked blk-locked, resolving blk-song!
  const nextRes = shell.next();
  assert.strictEqual(nextRes.ok, true);
  assert.strictEqual(nextRes.hasNext, true);
  assert.strictEqual(nextRes.reason, 'next_daily_plan_block');
  assert.strictEqual(nextRes.nextDescriptor.sourceRef, SAMPLE_SONGS[0].id);
  assert.strictEqual(nextRes.nextDescriptor.sequenceContext.planBlockKey, 'blk-song');
  assert.strictEqual(nextRes.nextDescriptor.sequenceContext.planId, 'ukulele:2026-12-03:morning');

  // R1-03c (Part 1): Two plans with identical titles/family do NOT cross-link!
  // Re-launch blk-warmup from planMorning, then swap active plan to planEvening with identical titles & blockKeys
  await adapter.launchDailyPlanBlock(planMorning, planMorning.blocks[0], 0);
  host.state.latestPersonalisedPlan = {
    planId: 'ukulele:2026-12-03:evening',
    dateKey: '2026-12-03',
    instrumentId: 'ukulele',
    blocks: [
      { blockKey: 'blk-warmup', activityType: 'drill', title: 'Warmup Focus', drill: drillA },
      { blockKey: 'blk-song', activityType: 'song', title: 'Worship Song', songId: SAMPLE_SONGS[1].id }
    ]
  };
  const crossPlanNext = shell.next();
  assert.strictEqual(crossPlanNext.hasNext, false, 'Different planId must NEVER cross-link even with identical titles/blockKeys');
  assert.strictEqual(crossPlanNext.reason, 'plan_unavailable_or_stale');
  assert.strictEqual(crossPlanNext.returnTo, 'learn');

  // R1-03c (Part 2): Non-daily-plan guided lesson sequencing remains intact
  unlockedIds.add(unit1Lessons[1]);
  shell.play({ activityType: 'guided-lesson', instrumentId: 'ukulele', sourceRef: unit1Lessons[0] });
  const guidedNext = shell.next();
  assert.strictEqual(guidedNext.ok, true);
  assert.strictEqual(guidedNext.hasNext, true);
  assert.strictEqual(guidedNext.reason, 'next_guided_lesson');
  assert.strictEqual(guidedNext.nextDescriptor.sourceRef, unit1Lessons[1]);
});

// ============================================================================
// R1-04a, R1-04b, R1-04c: Originating session binding across drill, song & diagnosis callbacks
// ============================================================================
test('R1-04a/b/c: Real drill, song & diagnosis callbacks carry captured origin identity; stale/mismatched rejected; valid + duplicate idempotent', async () => {
  const { host, shell, adapter } = createRealIntegrationHost();

  const drillA = UKULELE_SYLLABUS.drillLibrary.chords.find((d) => d.id === UKULELE_SYLLABUS.guidedUnits[0].lessonIds[0]);

  // 1. Start Drill A via real wrapped launchInteractiveDrill -> captures originA
  host.launchInteractiveDrill(drillA, false);
  const originA = adapter.getCapturedActiveRunOrigin();
  assert(originA && originA.activityId === `guided-lesson:ukulele:${drillA.id}` && originA.sessionToken);

  // 2. Replace with Song B via real wrapped selectSongById -> captures originB
  await host.selectSongById(SAMPLE_SONGS[0].id);
  const originB = adapter.getCapturedActiveRunOrigin();
  assert(originB && originB.activityId === `song-practice:ukulele:${SAMPLE_SONGS[0].id}`);
  assert.notStrictEqual(originA.sessionToken, originB.sessionToken);

  // 3. Delayed diagnosis callback from Drill A arrives while Song B is active -> MUST NOT complete Song B!
  host.openCoachDiagnosisCard(95, 95, 95, 3, drillA, 95, { passedAllSubjects: true }, originA);
  assert.strictEqual(shell.getState().descriptor.sourceRef, SAMPLE_SONGS[0].id);
  assert.strictEqual(shell.getState().completionEligible, false, 'Stale callback from A must NOT complete replacement B');

  // 4. Missing or mismatched origin identity is strictly rejected (requireOriginBinding is enabled by adapter)
  assert.strictEqual(shell.notifyEngineCompleted({ scorePct: 90 }).code, 'MISSING_ORIGIN_IDENTITY');
  assert.strictEqual(
    shell.notifyEngineCompleted({ activityId: originB.activityId, sourceRef: originB.sourceRef, sessionToken: 'wrong-token' }).code,
    'SESSION_TOKEN_MISMATCH'
  );
  assert.strictEqual(
    shell.notifyEngineCompleted({ activityId: 'song-practice:ukulele:other', sourceRef: originB.sourceRef, sessionToken: originB.sessionToken }).code,
    'ACTIVITY_ID_MISMATCH'
  );
  assert.strictEqual(
    shell.notifyEngineCompleted({ activityId: originB.activityId, sourceRef: 'other-song', sessionToken: originB.sessionToken }).code,
    'SOURCE_REF_MISMATCH'
  );
  assert.strictEqual(shell.getState().completionEligible, false);

  // 5. Valid callback for Song B via real wrapped openCoachDiagnosisCard enables Done
  host.openCoachDiagnosisCard(88, 90, 86, 3, null, 88, { passedAllSubjects: true }, originB);
  assert.strictEqual(shell.getState().completionEligible, true);
  assert.strictEqual(shell.getState().status, stageShellMod.SHELL_STATES.COMPLETION_READY);

  // 6. Duplicate valid callback is idempotent
  const dup = shell.notifyEngineCompleted({
    activityId: originB.activityId,
    sourceRef: originB.sourceRef,
    sessionToken: originB.sessionToken,
    scorePct: 88
  });
  assert.strictEqual(dup.ok, true);
  assert.strictEqual(dup.duplicate, true);
});
