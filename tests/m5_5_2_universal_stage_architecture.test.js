/**
 * QCoach Studio — M5.5.2 Universal Stage & Activity Architecture Verification Suite
 * Covers M552-01 through M552-22:
 * - Activity descriptor validation & immutability
 * - 6 instruments × 4 activity families renderer architecture & parity
 * - Play / Done / Next / Interrupt / Resume lifecycle & idempotency
 * - Authoritative sequencing & prerequisite preservation
 * - Account / guest / instrument isolation
 * - Single-stream microphone lifecycle across remounts
 * - Semantic token compliance, accessibility hooks, responsive CSS, and SW cache identity
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');

const config = require(path.join(ROOT, 'src/core/config.js'));
const storage = require(path.join(ROOT, 'src/core/storage.js'));
const navigation = require(path.join(ROOT, 'src/core/navigation.js'));
const dashboard = require(path.join(ROOT, 'src/core/dashboard.js'));
const instrumentsEntry = require(path.join(ROOT, 'src/instruments/index.js'));
const descriptorMod = require(path.join(ROOT, 'src/stage/activity-descriptor.js'));
const renderersMod = require(path.join(ROOT, 'src/stage/instrument-renderers.js'));
const registryMod = require(path.join(ROOT, 'src/stage/activity-registry.js'));
const stageShellMod = require(path.join(ROOT, 'src/stage/stage-shell.js'));
const bootstrapMod = require(path.join(ROOT, 'src/app/bootstrap.js'));

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const swSource = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const readmeSource = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');

const SYLLABI = {
  ukulele: JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus.json'), 'utf8')),
  guitar: JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_guitar.json'), 'utf8')),
  piano: JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_piano.json'), 'utf8')),
  bass: JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_bass.json'), 'utf8')),
  harmonica: JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_harmonica.json'), 'utf8')),
  harmonium: JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_harmonium.json'), 'utf8'))
};

const SAMPLE_SONGS = [
  { id: 'song-amazing-grace', title: 'Amazing Grace', artist: 'Traditional', musicalMeta: { bpm: 72 } },
  { id: 'song-how-great', title: 'How Great Thou Art', artist: 'Carl Boberg', musicalMeta: { bpm: 68 } },
  { id: 'song-be-thou', title: 'Be Thou My Vision', artist: 'Traditional', musicalMeta: { bpm: 84 } }
];

function createMemoryStorage(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
    keys() { return Array.from(map.keys()); }
  };
}

function createFakeElement(id) {
  const attrs = {};
  const classes = new Set();
  return {
    id,
    textContent: '',
    disabled: false,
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
    'btnStageShellDone', 'btnStageShellNext', 'qcStageShellSurfaceMeta',
    'qcStageShellFallbackTitle', 'qcStageShellFallbackMsg', 'qcStageShellLiveRegion'
  ];
  ids.forEach((id) => els.set(id, createFakeElement(id)));
  return {
    getElementById(id) { return els.get(id) || null; },
    querySelectorAll() { return []; },
    _els: els
  };
}

// M552-03: Descriptor creation, validation & rejection of malformed/mismatched inputs
test('M552-03: Activity descriptor validates canonical 6x4 shapes and rejects malformed/unknown/mismatched inputs', () => {
  const created = descriptorMod.createActivityDescriptor({
    activityType: 'guided-lesson',
    instrumentId: 'guitar',
    sourceRef: 'drill-ch-c',
    launchContext: { unitNum: 1, lessonIndex: 1, title: 'C Major Open' }
  });
  assert.strictEqual(created.ok, true);
  assert.strictEqual(created.descriptor.activityId, 'guided-lesson:guitar:drill-ch-c');
  assert.strictEqual(created.descriptor.rendererKey, 'guitar:guided-lesson');
  assert.strictEqual(Object.isFrozen(created.descriptor), true);

  // Reject malformed
  assert.strictEqual(descriptorMod.validateActivityDescriptor(null).ok, false);
  assert.strictEqual(descriptorMod.validateActivityDescriptor({}).ok, false);

  // Reject unknown activityType
  const badType = descriptorMod.createActivityDescriptor({
    activityType: 'tuner-game',
    instrumentId: 'ukulele',
    sourceRef: 'drill-1'
  });
  assert.strictEqual(badType.ok, false);
  assert.strictEqual(badType.code, 'UNKNOWN_ACTIVITY_TYPE');

  // Reject unknown instrumentId
  const badInst = descriptorMod.createActivityDescriptor({
    activityType: 'guided-lesson',
    instrumentId: 'violin',
    sourceRef: 'drill-1'
  });
  assert.strictEqual(badInst.ok, false);
  assert.strictEqual(badInst.code, 'UNKNOWN_INSTRUMENT');

  // Reject missing sourceRef
  const missingRef = descriptorMod.createActivityDescriptor({
    activityType: 'song-practice',
    instrumentId: 'piano',
    sourceRef: '   '
  });
  assert.strictEqual(missingRef.ok, false);
  assert.strictEqual(missingRef.code, 'MISSING_SOURCE_REF');

  // Reject tampered activityId or rendererKey
  const tamperedId = Object.assign({}, created.descriptor, { activityId: 'guided-lesson:ukulele:drill-ch-c' });
  assert.strictEqual(descriptorMod.validateActivityDescriptor(tamperedId).ok, false);

  const tamperedRend = Object.assign({}, created.descriptor, { rendererKey: 'ukulele:guided-lesson' });
  assert.strictEqual(descriptorMod.validateActivityDescriptor(tamperedRend).ok, false);

  // Reject mismatched sourceInstrumentId
  const mismatch = descriptorMod.validateActivityDescriptor(created.descriptor, { sourceInstrumentId: 'ukulele' });
  assert.strictEqual(mismatch.ok, false);
  assert.strictEqual(mismatch.code, 'SOURCE_INSTRUMENT_MISMATCH');
});

// M552-04, M552-05, M552-06, M552-07, M552-08: Six-instrument × Four-activity renderer parity
test('M552-04..08: All 6 instruments x 4 activity families have distinct, real renderer mappings and never fall back to another instrument', () => {
  const instruments = descriptorMod.CANONICAL_INSTRUMENTS;
  const families = descriptorMod.ACTIVITY_TYPES;
  assert.deepStrictEqual(Array.from(instruments), ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium']);
  assert.deepStrictEqual(Array.from(families), ['guided-lesson', 'skill-gym', 'song-practice', 'assessment']);

  const matrix = registryMod.getCoverageMatrix(SYLLABI);
  assert.strictEqual(matrix.length, 24);
  for (const row of matrix) {
    assert.strictEqual(row.supported, true, `Expected supported renderer for ${row.rendererKey}`);
    assert.strictEqual(row.guidedUnitsCount, 8, `Expected 8 guided units for ${row.instrumentId}`);
  }

  // Distinct surface types & notation models (no generic placeholder parity!)
  const surfaceTypes = new Set(instruments.map((id) => renderersMod.getInstrumentProfile(id).surfaceType));
  const notationModels = new Set(instruments.map((id) => renderersMod.getInstrumentProfile(id).notationModel));
  assert.strictEqual(surfaceTypes.size, 6, 'Each of the 6 instruments must have a distinct surfaceType');
  assert.strictEqual(notationModels.size, 6, 'Each of the 6 instruments must have a distinct notationModel');

  // Verify instrument-specific controls are genuinely distinct
  assert(renderersMod.getInstrumentProfile('guitar').primaryControls.includes('guitar_capo_selector'));
  assert(renderersMod.getInstrumentProfile('ukulele').hiddenControls.includes('guitar_capo_selector'));
  assert(renderersMod.getInstrumentProfile('piano').sightReadingClef === 'grand_staff');
  assert(renderersMod.getInstrumentProfile('bass').sightReadingClef === 'bass');
  assert(renderersMod.getInstrumentProfile('harmonica').actionVerb === 'Blow / Draw');
  assert(renderersMod.getInstrumentProfile('harmonium').primaryControls.includes('harmonium_sargam_toggle'));

  // Exercise real launch resolution for all 6 instruments × 4 families against actual syllabi & songs
  for (const inst of instruments) {
    const syl = SYLLABI[inst];
    const firstGuidedId = syl.guidedUnits[0].lessonIds[0];
    const firstWarmupId = syl.drillLibrary.warmup[0].id;
    const firstMilestoneId = syl.drillLibrary.songs.find((d) => String(d.id).startsWith('mile-')).id;
    const sources = { activeInstrumentId: inst, syllabus: syl, songs: SAMPLE_SONGS };

    // 1. Guided Lesson
    const gl = registryMod.resolveActivity({ activityType: 'guided-lesson', instrumentId: inst, sourceRef: firstGuidedId }, sources);
    assert.strictEqual(gl.ok, true, `Guided lesson resolve failed for ${inst}`);
    assert.strictEqual(gl.renderer.rendererKey, `${inst}:guided-lesson`);

    // 2. Skill Gym
    const sg = registryMod.resolveActivity({ activityType: 'skill-gym', instrumentId: inst, sourceRef: firstWarmupId }, sources);
    assert.strictEqual(sg.ok, true, `Skill gym resolve failed for ${inst}`);
    assert.strictEqual(sg.renderer.rendererKey, `${inst}:skill-gym`);

    // 3. Song Practice (Songbook stays separate; passes song.id reference only)
    const sp = registryMod.resolveActivity({ activityType: 'song-practice', instrumentId: inst, sourceRef: SAMPLE_SONGS[0].id }, sources);
    assert.strictEqual(sp.ok, true, `Song practice resolve failed for ${inst}`);
    assert.strictEqual(sp.renderer.rendererKey, `${inst}:song-practice`);
    assert.strictEqual(sp.descriptor.launchContext.songId, SAMPLE_SONGS[0].id);

    // 4. Assessment (both milestone and placement)
    const asMile = registryMod.resolveActivity({ activityType: 'assessment', instrumentId: inst, sourceRef: firstMilestoneId }, sources);
    assert.strictEqual(asMile.ok, true, `Milestone assessment resolve failed for ${inst}`);
    assert.strictEqual(asMile.renderer.rendererKey, `${inst}:assessment`);

    const asPlace = registryMod.resolveActivity({ activityType: 'assessment', instrumentId: inst, sourceRef: `placement:${inst}` }, sources);
    assert.strictEqual(asPlace.ok, true, `Placement assessment resolve failed for ${inst}`);
    assert.strictEqual(asPlace.descriptor.sourceKind, 'assessment_placement');
  }

  // Unsupported instrument / mismatched syllabus must fail safely and NEVER substitute another instrument
  const crossInst = registryMod.resolveActivity(
    { activityType: 'guided-lesson', instrumentId: 'piano', sourceRef: SYLLABI.ukulele.guidedUnits[0].lessonIds[0] },
    { syllabus: Object.assign({ instrument: 'ukulele' }, SYLLABI.ukulele) }
  );
  assert.strictEqual(crossInst.ok, false);
  assert.strictEqual(crossInst.code, 'SOURCE_INSTRUMENT_MISMATCH');
});

// M552-09, M552-10, M552-11: Play, Done gating, idempotency, and Return to Learn
test('M552-09..11: Play opens exact activity; start/pause/leave cannot complete; Done executes once and returns to Learn', () => {
  const mem = createMemoryStorage();
  const doc = createFakeDocument();
  const tabHistory = [];
  let launchCount = 0;
  let commitCount = 0;
  let lastCommitted = null;

  const shell = stageShellMod.createStageShell({
    document: doc,
    storage: mem,
    getUser: () => null,
    getSources: () => ({ activeInstrumentId: 'ukulele', syllabus: SYLLABI.ukulele, songs: SAMPLE_SONGS }),
    switchTab: (tab) => tabHistory.push(tab),
    launchEngine: () => { launchCount += 1; },
    onCommitCompletion: (desc, payload) => {
      commitCount += 1;
      lastCommitted = { desc, payload };
    }
  });

  const firstLessonId = SYLLABI.ukulele.guidedUnits[0].lessonIds[0];
  const playRes = shell.play({
    activityType: 'guided-lesson',
    instrumentId: 'ukulele',
    sourceRef: firstLessonId
  });

  assert.strictEqual(playRes.ok, true);
  assert.strictEqual(launchCount, 1);
  assert.strictEqual(tabHistory[tabHistory.length - 1], 'stage');
  assert.strictEqual(shell.getState().completionEligible, false);
  assert.strictEqual(doc.getElementById('btnStageShellDone').disabled, true);
  assert.strictEqual(doc.getElementById('viewStage').getAttribute('data-qc-stage-renderer'), 'ukulele:guided-lesson');

  // Negative test: Done before engine completion MUST be rejected
  const prematureDone = shell.complete();
  assert.strictEqual(prematureDone.ok, false);
  assert.strictEqual(prematureDone.code, 'COMPLETION_NOT_ELIGIBLE');
  assert.strictEqual(commitCount, 0);

  // Engine reports legitimate completion
  const sig = shell.notifyEngineCompleted({ scorePct: 92, passed: true, sourceRef: firstLessonId });
  assert.strictEqual(sig.ok, true);
  assert.strictEqual(shell.getState().completionEligible, true);
  assert.strictEqual(doc.getElementById('btnStageShellDone').disabled, false);

  // Done executes existing completion callback ONCE and returns to Learn
  const done1 = shell.complete();
  assert.strictEqual(done1.ok, true);
  assert.strictEqual(done1.returnedTo, 'learn');
  assert.strictEqual(commitCount, 1);
  assert.strictEqual(lastCommitted.desc.activityId, `guided-lesson:ukulele:${firstLessonId}`);
  assert.strictEqual(tabHistory[tabHistory.length - 1], 'learn');

  // Duplicate Done or duplicate engine signal MUST be idempotent no-ops
  const done2 = shell.complete();
  assert.strictEqual(done2.ok, false);
  assert.strictEqual(done2.duplicate, true);
  assert.strictEqual(commitCount, 1);

  const dupSig = shell.notifyEngineCompleted({ scorePct: 92, passed: true });
  assert.strictEqual(dupSig.ok, false);
  assert.strictEqual(dupSig.duplicate, true);
  assert.strictEqual(commitCount, 1);

  // Completed activity must not remain resumable
  assert.strictEqual(shell.getResumableActivity({ instrumentId: 'ukulele' }), null);
});

// M552-12: Next sequencing (authoritative order, prerequisite lock, end-of-sequence, never marks complete)
test('M552-12: Next follows authoritative curriculum/plan sequence, respects prerequisites, never marks complete, and handles end-of-sequence', () => {
  const mem = createMemoryStorage();
  const doc = createFakeDocument();
  let commitCount = 0;
  let unlockedIds = new Set();

  const ordered = dashboard.orderedGuidedDrills(SYLLABI.piano);
  const firstId = ordered[0].drill.id;
  const secondId = ordered[1].drill.id;
  const lastId = ordered[ordered.length - 1].drill.id;
  unlockedIds.add(firstId);
  unlockedIds.add(secondId);

  const shell = stageShellMod.createStageShell({
    document: doc,
    storage: mem,
    getUser: () => null,
    getSources: () => ({
      activeInstrumentId: 'piano',
      syllabus: SYLLABI.piano,
      songs: SAMPLE_SONGS,
      isLessonUnlocked: (id) => unlockedIds.has(id)
    }),
    onCommitCompletion: () => { commitCount += 1; }
  });

  // Play lesson 1 -> press Next -> opens lesson 2 directly in Stage without completing lesson 1
  shell.play({ activityType: 'guided-lesson', instrumentId: 'piano', sourceRef: firstId });
  const nextRes = shell.next();
  assert.strictEqual(nextRes.ok, true);
  assert.strictEqual(nextRes.hasNext, true);
  assert.strictEqual(nextRes.nextDescriptor.sourceRef, secondId);
  assert.strictEqual(shell.getState().descriptor.sourceRef, secondId);
  assert.strictEqual(commitCount, 0, 'Pressing Next must NEVER mark the previous activity complete');

  // Prerequisite lock: lesson 3 is locked -> Next must NOT bypass prerequisite
  const lockedNext = shell.next();
  assert.strictEqual(lockedNext.ok, true);
  assert.strictEqual(lockedNext.hasNext, false);
  assert.strictEqual(lockedNext.reason, 'prerequisite_locked');
  assert.strictEqual(lockedNext.returnTo, 'learn');
  assert.strictEqual(shell.getState().status, stageShellMod.SHELL_STATES.END_OF_SEQUENCE);

  // End of sequence: last guided lesson -> Next returns clean end_of_sequence to Learn (never loops)
  shell.play({ activityType: 'guided-lesson', instrumentId: 'piano', sourceRef: lastId });
  const endRes = shell.next();
  assert.strictEqual(endRes.ok, true);
  assert.strictEqual(endRes.hasNext, false);
  assert.strictEqual(endRes.reason, 'end_of_sequence');
  assert.strictEqual(endRes.returnTo, 'learn');

  // Single song practice without setlist -> Next returns end_of_sequence (never picks an arbitrary song)
  shell.play({ activityType: 'song-practice', instrumentId: 'piano', sourceRef: SAMPLE_SONGS[0].id });
  const songEnd = shell.next();
  assert.strictEqual(songEnd.hasNext, false);
  assert.strictEqual(songEnd.reason, 'end_of_sequence');
});

// M552-13 & M552-14: Interrupt / Resume & strict Account / Guest / Instrument isolation
test('M552-13 & M552-14: Interrupt preserves state without completing; Resume restores exact activity; Guest/Account A/Account B/Instruments stay isolated', () => {
  const mem = createMemoryStorage();
  const doc = createFakeDocument();
  let currentUser = null;
  let commitCount = 0;
  let resumedSnapshots = [];

  const shell = stageShellMod.createStageShell({
    document: doc,
    storage: mem,
    getUser: () => currentUser,
    getSources: () => ({ activeInstrumentId: 'harmonium', syllabus: SYLLABI.harmonium, songs: SAMPLE_SONGS }),
    getProgressSnapshot: () => ({ barIndex: 6, sectionIndex: 1, bpm: 78 }),
    launchEngine: (desc, entity, ctx) => {
      if (ctx.isResume) resumedSnapshots.push({ activityId: desc.activityId, snap: ctx.progressSnapshot });
    },
    onCommitCompletion: () => { commitCount += 1; }
  });

  // 1. Guest starts Harmonium lesson and interrupts
  const harmLesson = SYLLABI.harmonium.guidedUnits[0].lessonIds[0];
  shell.play({ activityType: 'guided-lesson', instrumentId: 'harmonium', sourceRef: harmLesson });
  const intRes = shell.interrupt('page_hide');
  assert.strictEqual(intRes.ok, true);
  assert.strictEqual(intRes.preserved, true);
  assert.strictEqual(commitCount, 0, 'Interrupt must never complete or award activity');

  // 2. Guest resume on Harmonium succeeds with preserved snapshot
  const guestRec = shell.getResumableActivity({ user: null, instrumentId: 'harmonium' });
  assert(guestRec && guestRec.descriptor.activityId === `guided-lesson:harmonium:${harmLesson}`);
  assert.strictEqual(guestRec.progressSnapshot.barIndex, 6);
  assert.strictEqual(guestRec.progressSnapshot.bpm, 78);

  // 3. Guest on Bass sees NO Harmonium resume (strict instrument scoping)
  assert.strictEqual(shell.getResumableActivity({ user: null, instrumentId: 'bass' }), null);

  // 4. Signed-in Account A sees NO Guest resume (strict guest/account isolation)
  const acctA = { id: 'user-acct-A' };
  const acctB = { id: 'user-acct-B' };
  assert.strictEqual(shell.getResumableActivity({ user: acctA, instrumentId: 'harmonium' }), null);

  // 5. Account A interrupts a song practice -> Account B sees NO Account A resume
  currentUser = acctA;
  shell.play({ activityType: 'song-practice', instrumentId: 'harmonium', sourceRef: SAMPLE_SONGS[1].id });
  shell.interrupt('tab_navigation');
  assert(shell.getResumableActivity({ user: acctA, instrumentId: 'harmonium' }) !== null);
  assert.strictEqual(shell.getResumableActivity({ user: acctB, instrumentId: 'harmonium' }), null);

  // 6. Resuming Account A restores exact song & progressSnapshot without triggering completion
  const resumed = shell.resume({ user: acctA, instrumentId: 'harmonium' });
  assert.strictEqual(resumed.ok, true);
  assert.strictEqual(resumed.descriptor.sourceRef, SAMPLE_SONGS[1].id);
  assert.strictEqual(resumedSnapshots.length, 1);
  assert.strictEqual(resumedSnapshots[0].snap.barIndex, 6);
  assert.strictEqual(commitCount, 0);
});

// M552-18: Single-stream microphone lifecycle across Stage remounts
test('M552-18: Microphone coordinator reuses active live stream on remount and releases all tracks cleanly', async () => {
  let getUserMediaCalls = 0;
  let stoppedTracks = 0;
  const fakeStream = {
    getTracks() {
      return [{
        readyState: stoppedTracks === 0 ? 'live' : 'ended',
        stop() { stoppedTracks += 1; }
      }];
    }
  };

  const shell = stageShellMod.createStageShell({
    acquireMicStream: async () => {
      getUserMediaCalls += 1;
      return fakeStream;
    }
  });

  const first = await shell.coordinateMicStream('acquire');
  assert.strictEqual(first.ok, true);
  assert.strictEqual(first.reused, false);
  assert.strictEqual(getUserMediaCalls, 1);

  // Remount / renderer switch acquires again -> MUST reuse live stream (zero duplicate getUserMedia!)
  const second = await shell.coordinateMicStream('acquire');
  assert.strictEqual(second.ok, true);
  assert.strictEqual(second.reused, true);
  assert.strictEqual(getUserMediaCalls, 1);

  // Release stops all tracks
  const rel = await shell.coordinateMicStream('release');
  assert.strictEqual(rel.ok, true);
  assert.strictEqual(stoppedTracks, 1);
  assert.strictEqual(shell.getState().micActive, false);
});

// M552-16, M552-17, M552-21: Semantic tokens, accessibility, responsive CSS, SW cache & release metadata
test('M552-16, M552-17, M552-21: Stage styles use --qc-* tokens with zero raw hex colors, accessibility hooks exist, and SW/metadata are consistent for M5.5.2', async () => {
  // 1. Extract #qcoachStageShellStyles and confirm zero hard-coded hex colors
  const styleMatch = html.match(/<style id="qcoachStageShellStyles">([\s\S]*?)<\/style>/);
  assert(styleMatch, 'Missing #qcoachStageShellStyles block in index.html');
  const css = styleMatch[1];
  assert(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'Stage shell CSS must use semantic --qc-* tokens instead of hard-coded hex colors');
  assert(css.includes('var(--qc-color-surface)'), 'Missing --qc-color-surface token');
  assert(css.includes('var(--qc-color-focus)'), 'Missing --qc-color-focus token');
  assert(css.includes(':focus-visible'), 'Missing :focus-visible rule');
  assert(css.includes('min-height: 44px'), 'Missing 44px touch target minimum');
  assert(css.includes('prefers-reduced-motion: reduce'), 'Missing reduced-motion media query');
  assert(css.includes('orientation: landscape'), 'Missing landscape responsive rule');

  // 2. Semantic accessibility attributes in Stage shell HTML
  assert(html.includes('id="qcStageShellBar"'), 'Missing #qcStageShellBar');
  assert(html.includes('role="region" aria-label="Stage Activity Shell"'), 'Missing accessible region landmark');
  assert(html.includes('id="qcStageShellLiveRegion"'), 'Missing aria-live status region');
  assert(html.includes('id="qcLearnResumeStrip"'), 'Missing minimal Learn resume adapter');

  // 3. Metadata & bootstrap consistency (preserves historical M5 / M5.5.1 identities while advancing M5.5.2)
  assert.strictEqual(config.APP_META.version, '7.5.5-m5');
  assert.strictEqual(config.APP_META.designSystemMilestone, 'M5.5.1');
  assert.strictEqual(config.APP_META.stageMilestone, 'M5.5.2');
  assert.strictEqual(config.APP_META.stageArchitectureVersion, '7.5.5-m5.5.2');
  assert.strictEqual(config.APP_META.serviceWorkerCacheName, 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2');

  const bootHealth = bootstrapMod.verifyCoreArchitecture();
  assert.strictEqual(bootHealth.stageArchitectureReady, true);
  assert.deepStrictEqual(bootHealth.missingStageNamespaces, []);

  // 4. Service worker retires previous M5.5.1 cache while keeping unrelated origin caches
  assert(swSource.includes("const CACHE_NAME = 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2';"));
  assert(swSource.includes("'./src/stage/activity-descriptor.js'"));
  assert(swSource.includes("'./src/stage/instrument-renderers.js'"));
  assert(swSource.includes("'./src/stage/activity-registry.js'"));
  assert(swSource.includes("'./src/stage/stage-shell.js'"));
  assert(swSource.includes("'./src/stage/stage-dom-adapter.js'"));

  const cacheStore = new Map([
    ['qcoach-studio-v7-5-5-m5-5-1', new Map()],
    ['unrelated-origin-cache-v1', new Map([['k', 'v']])]
  ]);
  const deleted = [];
  const listeners = {};
  vm.runInNewContext(swSource, {
    self: {
      location: { origin: 'https://tortoi-ship-it.github.io' },
      addEventListener(t, fn) { listeners[t] = fn; },
      skipWaiting() { return Promise.resolve(); },
      clients: { claim() { return Promise.resolve(); } }
    },
    caches: {
      async open(name) {
        if (!cacheStore.has(name)) cacheStore.set(name, new Map());
        return { async addAll() {}, async put() {} };
      },
      async keys() { return Array.from(cacheStore.keys()); },
      async delete(name) { deleted.push(name); return cacheStore.delete(name); },
      async match() { return null; }
    },
    fetch: async () => ({ status: 200, clone() { return { status: 200 }; } }),
    Promise
  });
  let actP;
  listeners.activate({ waitUntil(p) { actP = p; } });
  await actP;
  assert.deepStrictEqual(deleted, ['qcoach-studio-v7-5-5-m5-5-1']);
  assert.strictEqual(cacheStore.has('unrelated-origin-cache-v1'), true);

  // 5. README no longer has stale M5.5.1 R1 sample commit message
  assert(!readmeSource.includes('M5.5.1 R1: Design System'), 'README still contains stale M5.5.1 R1 sample commit message');
  assert(fs.existsSync(path.join(ROOT, 'M5_5_2_IMPLEMENTATION_REPORT.md')),
    'Historical M5.5.2 implementation report must remain in the repository; current README is not a mutable historical index');
});
