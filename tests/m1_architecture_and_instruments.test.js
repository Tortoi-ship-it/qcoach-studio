#!/usr/bin/env node
/**
 * QCoach Studio M1 — Architecture, Six-Instrument & PWA Verification Test Suite
 * Exercises real M1 modules (src/core/*, src/instruments/*, src/app/bootstrap.js),
 * real packs/*.json files, index.html module wiring, and sw.js offline caching.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const REPO_ROOT = path.resolve(__dirname, '..');
const HTML_PATH = path.join(REPO_ROOT, 'index.html');
const SW_PATH = path.join(REPO_ROOT, 'sw.js');
const MANIFEST_PATH = path.join(REPO_ROOT, 'manifest.webmanifest');

const html = fs.readFileSync(HTML_PATH, 'utf8');
const swSource = fs.readFileSync(SW_PATH, 'utf8');
const manifestJson = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

// Load M1 modules directly in Node
const config = require('../src/core/config.js');
const diagnostics = require('../src/core/diagnostics.js');
const dateUtils = require('../src/core/date-utils.js');
const contracts = require('../src/core/contracts.js');
const storage = require('../src/core/storage.js');
const stateStore = require('../src/core/state.js');
const navigation = require('../src/core/navigation.js');
const auth = require('../src/core/supabase-auth.js');
const practiceSession = require('../src/core/practice-session.js');
const contentLoader = require('../src/core/content-loader.js');
const ui = require('../src/core/ui-components.js');
const { registry } = require('../src/instruments/index.js');
const bootstrap = require('../src/app/bootstrap.js');

const ALL_SIX = ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); }
  };
}

let passed = 0;
const asyncTests = [];

function test(name, fn) {
  asyncTests.push({ name, fn });
}

console.log('=== QCoach Studio M1 Architecture & Six-Instrument Tests ===');

// 1. Instrument registry completeness & distinct musical models
test('Instrument registry contains all six instruments in canonical order with active status', () => {
  assert.deepStrictEqual(registry.listIds(), ALL_SIX);
  for (const id of ALL_SIX) {
    const mod = registry.get(id);
    assert(mod, `Missing module for ${id}`);
    assert.strictEqual(mod.id, id);
    assert.strictEqual(mod.status, 'active');
    const check = contracts.validateInstrumentMetadata(mod);
    assert.strictEqual(check.valid, true, `Metadata invalid for ${id}: ${check.errors.join(', ')}`);
  }
});

test('Six instruments preserve distinct playing and notation models (not forced into one model)', () => {
  const models = new Set(ALL_SIX.map((id) => registry.get(id).playingModel));
  const notations = new Set(ALL_SIX.map((id) => registry.get(id).notationModel));
  assert.strictEqual(models.size, 6, 'Each instrument should retain its own playingModel');
  assert.strictEqual(notations.size, 6, 'Each instrument should retain its own notationModel');
  assert.strictEqual(registry.get('ukulele').capabilities.supportsHighLowG, true);
  assert.strictEqual(registry.get('guitar').capabilities.supportsCapo, true);
  assert.strictEqual(registry.get('piano').capabilities.supportsTwoHandVoicing, true);
  assert.strictEqual(registry.get('bass').capabilities.supportsBassClef, true);
  assert.strictEqual(registry.get('harmonica').capabilities.supportsBlowDrawTab, true);
  assert.strictEqual(registry.get('harmonium').capabilities.supportsSargam, true);
});

// 2. Loading and selecting every instrument
test('Every instrument can be selected and provides placement stages, exam pools, and chord/sync APIs', () => {
  const memStore = createMemoryStorage();
  const appState = { pendingPlanContext: null, activeDrillMeta: null, smartDrillActive: false };

  for (const id of ALL_SIX) {
    const res = registry.selectInstrument(id, { storage: memStore, state: appState });
    assert.strictEqual(res.ok, true, `Failed to select ${id}`);
    assert.strictEqual(registry.getActiveId(memStore), id);
    const mod = registry.getActive(memStore);
    assert.strictEqual(mod.id, id);
    assert(Array.isArray(mod.placementStages) && mod.placementStages.length === 4, `${id} must have 4 placement stages`);
    const pool = registry.getExamPool(id, 'mile-1');
    assert(Array.isArray(pool) && pool.length >= 5, `${id} mile-1 exam pool must have >=5 songs`);
  }

  // Verify instrument-specific stage sync profiles
  assert.strictEqual(registry.get('ukulele').getStageSyncProfile({ bpm: 76 }), null);
  assert.strictEqual(registry.get('guitar').getStageSyncProfile({ bpm: 76 }), null);
  assert.strictEqual(registry.get('piano').getStageSyncProfile({ bpm: 70, totalSubs: 8 }).role, 'pad');
  assert.strictEqual(registry.get('piano').getStageSyncProfile({ bpm: 100, totalSubs: 8 }).role, 'comp');
  assert.strictEqual(registry.get('harmonium').getStageSyncProfile({ bpm: 70, totalSubs: 8 }).landLabel, '1 · REED');
  assert.strictEqual(registry.get('bass').getStageSyncProfile({ totalSubs: 8, roleOverride: 'walk' }).landLabel, '1 · WALK');
  assert.strictEqual(registry.get('harmonica').getStageSyncProfile({ chordName: 'G', totalSubs: 8, vocalActive: false }).landLabel, '1 · DRAW (-)');
  assert.strictEqual(registry.get('harmonica').getStageSyncProfile({ chordName: 'C', totalSubs: 8, vocalActive: true }).role, 'breathe_listen');
});

// 3. Instrument-to-content mapping & contract validation across all real packs/*.json
test('All six instrument syllabus files exist on disk and pass M1.4 syllabus contract validation', () => {
  for (const id of ALL_SIX) {
    const mod = registry.get(id);
    const fullPath = path.join(REPO_ROOT, mod.syllabusUrl.replace(/^\.\//, ''));
    assert(fs.existsSync(fullPath), `Missing syllabus file for ${id}: ${fullPath}`);
    const data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    const check = contracts.validateSyllabus(data, id);
    assert.strictEqual(check.valid, true, `Syllabus contract failed for ${id}: ${check.errors.join('; ')}`);
    assert.strictEqual(data.guidedUnits.length, 8, `${id} syllabus should have 8 guided units`);
  }
});

test('packs/manifest.json and all 6 hosted song packs pass M1.4 song & manifest contracts', () => {
  const manifestPath = path.join(REPO_ROOT, 'packs', 'manifest.json');
  const packManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const mCheck = contracts.validatePackManifest(packManifest);
  assert.strictEqual(mCheck.valid, true, `Pack manifest invalid: ${mCheck.errors.join('; ')}`);
  assert.strictEqual(packManifest.packs.length, 6);

  let totalSongsChecked = 0;
  for (const packEntry of packManifest.packs) {
    const packPath = path.join(REPO_ROOT, packEntry.url.replace(/^\.\//, ''));
    assert(fs.existsSync(packPath), `Missing pack file: ${packPath}`);
    const packData = JSON.parse(fs.readFileSync(packPath, 'utf8'));
    const songs = Array.isArray(packData) ? packData : (packData.songs || []);
    const { validSongs, invalidSongs } = contentLoader.filterValidSongs(songs);
    assert.strictEqual(invalidSongs.length, 0, `Invalid songs in ${packEntry.id}: ${JSON.stringify(invalidSongs[0])}`);
    totalSongsChecked += validSongs.length;
  }
  assert(totalSongsChecked >= 216, `Expected at least 216 songs across packs, found ${totalSongsChecked}`);
});

// 4. Instrument switching without state leakage + async syllabus race guard
test('Switching instruments clears transient drill/plan/exam state with zero leakage', () => {
  const memStore = createMemoryStorage();
  const appState = {
    pendingPlanContext: { blockKey: 'warmup', expectedDrillId: 'drill-wu-spider', instrument: 'ukulele' },
    activeDrillMeta: { id: 'drill-ch-c' },
    smartDrillActive: true,
    smartDrillStageIdx: 2
  };
  globalThis.qcoachLastExamSongByDrill = { 'mile-1': 'song-123' };

  const res = registry.selectInstrument('piano', { storage: memStore, state: appState });
  assert.strictEqual(res.ok, true);
  assert.strictEqual(appState.pendingPlanContext, null);
  assert.strictEqual(appState.activeDrillMeta, null);
  assert.strictEqual(appState.smartDrillActive, false);
  assert.strictEqual(appState.smartDrillStageIdx, 0);
  assert.strictEqual(Object.keys(globalThis.qcoachLastExamSongByDrill).length, 0);
});

test('Rapid instrument switching ignores stale in-flight syllabus fetch responses', async () => {
  const ukeSyllabus = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'packs/syllabus.json'), 'utf8'));
  const harmSyllabus = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'packs/syllabus_harmonium.json'), 'utf8'));

  let resolveSlowFetch;
  const mockFetch = (url) => {
    if (url.includes('syllabus.json')) {
      return new Promise((resolve) => {
        resolveSlowFetch = () => resolve({ ok: true, json: async () => ukeSyllabus });
      });
    }
    return Promise.resolve({ ok: true, json: async () => harmSyllabus });
  };

  const appliedHistory = [];
  const p1 = contentLoader.loadInstrumentSyllabus('ukulele', {
    fetch: mockFetch,
    protocol: 'https:',
    onApply: (_data, meta) => appliedHistory.push(meta.instrumentId + ':' + meta.source)
  });
  const p2 = contentLoader.loadInstrumentSyllabus('harmonium', {
    fetch: mockFetch,
    protocol: 'https:',
    onApply: (_data, meta) => appliedHistory.push(meta.instrumentId + ':' + meta.source)
  });

  const r2 = await p2;
  assert.strictEqual(r2.instrumentId, 'harmonium');
  assert.strictEqual(r2.source, 'remote');
  assert.strictEqual(r2.stale, false);

  // Now resolve the slow earlier ukulele fetch — must be ignored as stale
  resolveSlowFetch();
  const r1 = await p1;
  assert.strictEqual(r1.stale, true);
  assert.strictEqual(r1.source, 'stale_ignored');
  assert.deepStrictEqual(appliedHistory, ['harmonium:remote']);
});

// 5 & 6. Guest/signed-in state and 6-instrument progress isolation
test('Account and six-instrument progress are strictly isolated while account streak is shared', () => {
  const memStore = createMemoryStorage();
  const userA = { id: 'acct-alpha' };
  const userB = { id: 'acct-beta' };

  // Save different scores across all 6 instruments for User A
  ALL_SIX.forEach((inst, idx) => {
    practiceSession.saveDrillScorecard('mile-1', 60 + idx * 5, { passed: true }, {
      storage: memStore,
      user: userA,
      instrumentId: inst
    });
  });

  // Verify each instrument kept its own distinct score for User A
  ALL_SIX.forEach((inst, idx) => {
    const scores = storage.getDrillScoresMap({ storage: memStore, user: userA, instrumentId: inst });
    assert.strictEqual(scores['mile-1'], 60 + idx * 5, `Score mismatch for User A on ${inst}`);
  });

  // Verify User B and Guest have zero leakage from User A
  assert.deepStrictEqual(storage.getDrillScoresMap({ storage: memStore, user: userB, instrumentId: 'ukulele' }), {});
  assert.deepStrictEqual(storage.getDrillScoresMap({ storage: memStore, user: null, instrumentId: 'piano' }), {});

  // Verify account streak shares across instruments for User A and isolates User B
  assert.strictEqual(practiceSession.recordDailyPracticeStreak(new Date(2026, 11, 1, 9, 0), { storage: memStore, user: userA }), 1);
  assert.strictEqual(practiceSession.recordDailyPracticeStreak(new Date(2026, 11, 2, 9, 0), { storage: memStore, user: userA }), 2);
  assert.strictEqual(storage.getAccountStreakData({ storage: memStore, user: userB }).count, 0);
});

test('Fail-closed auth module rejects offline, mismatched user, and service_role keys in browser config', () => {
  auth.resetVerifiedAdminState();
  const u1 = { id: 'admin-uuid-1' };
  auth.setActiveCloudUser(u1);
  auth.setVerifiedCloudRole('admin', 'admin-uuid-1');
  assert.strictEqual(auth.isCurrentUserAdmin({ navigator: { onLine: true } }), true);
  assert.strictEqual(auth.isCurrentUserAdmin({ navigator: { onLine: false } }), false);
  // Switching user automatically resets verified role
  auth.setActiveCloudUser({ id: 'regular-uuid-2' });
  assert.strictEqual(auth.isCurrentUserAdmin({ navigator: { onLine: true } }), false);

  // Browser config rejects any injected sb_secret_ key
  const memStore = createMemoryStorage();
  memStore.setItem(config.STORAGE_KEYS.supabaseConfig, JSON.stringify({
    url: 'https://example.supabase.co',
    anonKey: 'sb_secret_should_never_be_accepted'
  }));
  const cfg = auth.getSavedSupabaseConfig(memStore);
  assert(!cfg.anonKey.includes('sb_secret_'), 'Browser config must never return a service_role key');
});

// 7. Content validation & missing-asset / offline fallback handling
test('Contracts reject malformed content and offline/404 syllabus fetch falls back to embedded backup', async () => {
  assert.strictEqual(contracts.validateSyllabus({ drillLibrary: {}, guidedUnits: [] }).valid, false);
  assert.strictEqual(contracts.validateSongRecord({ id: '', title: '' }).valid, false);
  assert.strictEqual(contracts.validateScorecard({ drill_id: 'd1', best_score: 140 }).valid, false);
  assert.strictEqual(contracts.validateAssetReference('/absolute/path.js').valid, false);
  assert.strictEqual(contracts.validateAssetReference('./src/core/config.js').valid, true);

  const pianoSyllabus = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'packs/syllabus_piano.json'), 'utf8'));
  const applied = [];
  const res = await contentLoader.loadInstrumentSyllabus('piano', {
    embeddedSyllabi: { piano: pianoSyllabus },
    fetch: async () => ({ ok: false, status: 404 }),
    protocol: 'https:',
    onApply: (_d, meta) => applied.push(meta.source)
  });
  assert.strictEqual(res.source, 'embedded');
  assert.deepStrictEqual(applied, ['embedded']);
});

// 8. Module loading & application startup in browser-like VM context
test('All index.html <script src="./src/..."> modules exist, use relative paths, and boot cleanly', () => {
  const scriptSrcMatches = Array.from(html.matchAll(/<script\s+src="([^"]+)"/gi)).map((m) => m[1]);
  const localSrcScripts = scriptSrcMatches.filter((s) => s.startsWith('./src/'));
  assert(localSrcScripts.length >= 20, `Expected at least 20 local modules in index.html, found ${localSrcScripts.length}`);

  // Simulate browser loading all 20 modules in exact index.html order
  const browserGlobal = {
    console,
    Date,
    Math,
    JSON,
    Number,
    String,
    Array,
    Object,
    Map,
    Set,
    RegExp,
    Error,
    localStorage: createMemoryStorage(),
    navigator: { onLine: true },
    location: { protocol: 'https:', hostname: 'tortoi-ship-it.github.io' },
    addEventListener: () => {}
  };
  browserGlobal.window = browserGlobal;
  browserGlobal.globalThis = browserGlobal;
  vm.createContext(browserGlobal);

  for (const relSrc of localSrcScripts) {
    assert(contracts.validateAssetReference(relSrc).valid, `Invalid relative asset path: ${relSrc}`);
    const full = path.join(REPO_ROOT, relSrc.replace(/^\.\//, ''));
    assert(fs.existsSync(full), `Referenced module missing on disk: ${relSrc}`);
    vm.runInContext(fs.readFileSync(full, 'utf8'), browserGlobal, { filename: relSrc });
  }

  const health = browserGlobal.QCoach.bootstrap.initShell({
    navigator: browserGlobal.navigator,
    location: browserGlobal.location
  });
  assert.strictEqual(health.ok, true, `Bootstrap health check failed: ${JSON.stringify(health)}`);
  assert.deepStrictEqual(Array.from(health.registeredInstruments), ALL_SIX);
});

// 9. Navigation & screen coordination
test('Navigation coordinator switches all four primary tabs and triggers audio handoff hooks', () => {
  const hiddenState = { viewStage: false, viewSongbook: true, viewLearnPath: true, viewTuner: true };
  const fakeDoc = {
    getElementById: (id) => ({
      classList: {
        toggle: (cls, force) => { if (cls === 'hidden') hiddenState[id] = Boolean(force); }
      }
    }),
    querySelectorAll: () => []
  };
  const appState = { activeTab: 'stage' };
  const handoffs = [];
  let learnRendered = false;

  navigation.switchTab('learn', {
    document: fakeDoc,
    state: appState,
    onLearnTab: () => { learnRendered = true; },
    onAudioHandoff: (t) => handoffs.push(t)
  });
  assert.strictEqual(appState.activeTab, 'learn');
  assert.strictEqual(learnRendered, true);
  assert.strictEqual(hiddenState.viewLearnPath, false);
  assert.strictEqual(hiddenState.viewStage, true);
  assert.deepStrictEqual(handoffs, ['learn']);
});

// 10. PWA & offline module/content precaching verification
test('sw.js bumps cache version and precaches all 20 M1 modules and all 6 instrument syllabi', () => {
  assert(/CACHE_NAME\s*=\s*'qcoach-studio-v7-[1-9]\d*(?:-\d+)+-m[1-9]\d*(?:-\d+)*(?:-r\d+(?:-\d+)*)?'/.test(swSource), 'sw.js CACHE_NAME must be bumped for M1+');
  assert(!swSource.includes('qcoach-studio-v7-0-5-m0'), 'Old M0 cache name should not remain in sw.js');

  const localSrcScripts = Array.from(html.matchAll(/<script\s+src="(\.\/src\/[^"]+)"/gi)).map((m) => m[1]);
  for (const modPath of localSrcScripts) {
    assert(swSource.includes(`'${modPath}'`), `sw.js CORE_ASSETS missing M1 module: ${modPath}`);
  }
  for (const id of ALL_SIX) {
    const sylUrl = registry.get(id).syllabusUrl;
    assert(swSource.includes(`'${sylUrl}'`), `sw.js CORE_ASSETS missing syllabus: ${sylUrl}`);
  }
  assert(!html.includes('data:application/manifest+json'), 'Duplicate data: manifest injection must be removed');
  assert(manifestJson.name.includes('Six-Instrument'), 'manifest.webmanifest should reflect six-instrument support');
  assert.strictEqual(manifestJson.start_url, './index.html');
});

(async () => {
  try {
    for (const t of asyncTests) {
      await t.fn();
      passed++;
      console.log(`  ✓ ${t.name}`);
    }
    console.log(`\nALL ${passed}/${passed} M1 ARCHITECTURE & SIX-INSTRUMENT TESTS PASSED!`);
  } catch (err) {
    console.error('M1 TEST FAILURE:', err);
    process.exit(1);
  }
})();
