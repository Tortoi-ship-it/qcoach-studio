'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const HTML_PATH = path.join(ROOT, 'index.html');
const CONCEPTS_JSON = path.join(ROOT, 'assets', 'artwork', 'art_concepts.json');
const htmlSource = fs.readFileSync(HTML_PATH, 'utf8');

function extractBlock(source, startMarker, endMarker) {
  const s = source.indexOf(startMarker);
  assert(s !== -1, `Start marker not found: ${startMarker}`);
  const e = source.indexOf(endMarker, s);
  assert(e !== -1, `End marker not found: ${endMarker}`);
  return source.slice(s, e);
}

test('R1-ART-SEMANTIC: 221 songs span >= 20 distinct semantic scenes and non-sacred songs never receive sacred-only iconography', () => {
  const concepts = JSON.parse(fs.readFileSync(CONCEPTS_JSON, 'utf8'));
  assert.strictEqual(concepts.length, 221);
  const scenes = new Set(concepts.map((c) => c.sceneId));
  assert(scenes.size >= 20, `Expected >=20 distinct semantic scenes, got ${scenes.size}`);
  const sacredOnlyScenes = new Set(['star_bethlehem', 'calvary_sunrise', 'cathedral_bell', 'royal_diadem', 'temple_courtyard']);
  for (const c of concepts) {
    if (!c.isSacred) {
      assert(!sacredOnlyScenes.has(c.sceneId), `Non-sacred song ${c.songId} (${c.title}) received sacred-only scene ${c.sceneId}`);
    }
  }
});

test('R1-PRIVACY-OFFLINE: Offline localStorage fallback and flushLocalSongRequestsToCloud never store or transmit raw >80-char lyricHint', async () => {
  // Verify source no longer pushes raw lyricHint into localStorage
  assert(!htmlSource.includes('prev.push({ title, artist, language, youtube_url, lyricHint, at:'), 'Offline fallback must not persist raw lyricHint');
  assert(htmlSource.includes('lyricHint: _hintObj.redactedHint'), 'Offline fallback must persist redactedHint only');

  // Execute real flushLocalSongRequestsToCloud with a 240-char raw lyricHint in localStorage
  const engineCode = extractBlock(
    htmlSource,
    '      window.QCoachSongRequestEngine = (function createSongRequestEngine() {',
    '      })();'
  ) + '      })();';
  const flushCode = extractBlock(
    htmlSource,
    '      async function flushLocalSongRequestsToCloud() {',
    '      window.flushLocalSongRequestsToCloud = flushLocalSongRequestsToCloud;'
  ) + '      window.flushLocalSongRequestsToCloud = flushLocalSongRequestsToCloud;';

  const inserted = [];
  const store = {
    qcoach_song_requests_v1: JSON.stringify([{
      title: 'Test Song',
      artist: 'Test Artist',
      lyricHint: 'SECRET_LYRIC_'.repeat(20) // 260 chars
    }])
  };

  const ctx = {
    window: {},
    localStorage: {
      getItem: (k) => store[k] || null,
      setItem: (k, v) => { store[k] = String(v); }
    },
    navigator: { onLine: true },
    qcoachCloudUser: { id: 'user-123' },
    ensureSupabaseClient: async () => ({
      from: () => ({
        insert: async (row) => { inserted.push(row); return { error: null }; }
      })
    }),
    ensureUserProfileForSubmission: async () => {},
    crypto: require('node:crypto').webcrypto,
    TextEncoder,
    Uint8Array,
    Object, Array, Set, Map, Math, Number, String, JSON, Date
  };
  ctx.window = ctx;
  vm.runInNewContext(engineCode + '\n' + flushCode, ctx);

  const count = await ctx.window.flushLocalSongRequestsToCloud();
  assert.strictEqual(count, 1);
  assert.strictEqual(inserted.length, 1);
  assert(inserted[0].payload.lyricHint.length <= 80, `Flushed lyricHint exceeded 80 chars: ${inserted[0].payload.lyricHint.length}`);
  assert(/^[0-9a-f]{64}$/.test(inserted[0].payload.lyricHintSha256), 'Flushed lyricHint must include Web Crypto SHA-256 digest');
});

test('R1-ADMIN-WIRE: Admin queue wires aggregateDemand(), renders capped-window label & interactive rights review form, and removes direct client status=approved bypass', () => {
  assert(htmlSource.includes('id="adminDemandSummaryPanel"'), 'Admin queue must render demand analytics panel');
  assert(htmlSource.includes('50-row capped window'), 'Admin queue must honestly label 50-row capped fetch');
  assert(htmlSource.includes('data-review-form='), 'Admin queue must render per-request interactive rights review form');
  assert(htmlSource.includes('Approval Pending Server RPC'), 'Client-only approval must be disabled pending server RPC deployment');
  assert(!htmlSource.includes(".update({ status: 'approved' })"), 'Direct client-side status=approved update must be removed');
});

test('R1-MICROPHONE-SCORER-INTEGRATION: Real showListenPassSummaryIfReady wires live microphone listenBarResults & listenEngine onsets into QCoachAssessmentScoring', () => {
  const scorerCode = extractBlock(
    htmlSource,
    '    window.QCoachAssessmentScoring = (function createAssessmentScoringEngine() {',
    '    })();'
  ) + '    })();';
  const summaryCode = extractBlock(
    htmlSource,
    '    function showListenPassSummaryIfReady(originSession = null) {',
    '      const song = getCurrentSong();'
  ) + '\n      return { chordPct, rhythmPct, fluencyPct, finalPct, scoreDetail: window._qcLastScoreDetail };\n    }';

  const ctx = {
    window: {},
    state: {
      listenEnabled: true,
      listenBarResults: { 0: 'hit' }, // only 1 hit out of 8 eligible bars!
      activeDrillMeta: { id: 'drill-1' }
    },
    listenEngine: { onsetCount: 1, onBeatCount: 1, avgConfidence: 0.85, lowConfidenceCount: 0 },
    getCurrentSection: () => ({ bars: Array.from({ length: 8 }, (_, i) => ({ barIndex: i, isRest: false })) }),
    showToast: () => {},
    Object, Array, Set, Math, Number, String
  };
  ctx.window = ctx;
  vm.runInNewContext(scorerCode + '\n' + summaryCode, ctx);

  const out = ctx.showListenPassSummaryIfReady();
  assert.strictEqual(out.scoreDetail.precision.display, '—', 'Sparse 1/8 mic evidence must display —, never 100%');
  assert.strictEqual(out.scoreDetail.timing.display, '—');
  assert.strictEqual(out.scoreDetail.fluency.display, '—');
});

test('R1-SONGBOOK-LIFECYCLE: QCoachSongCatalogueLifecycle tracks loading/ready/error, discards stale async generations, and falls back to DEFAULT_SONGS', async () => {
  const lcCode = extractBlock(
    htmlSource,
    '      const QCoachSongCatalogueLifecycle = (() => {',
    '      window.QCoachSongCatalogueLifecycle = QCoachSongCatalogueLifecycle;'
  ) + '      window.QCoachSongCatalogueLifecycle = QCoachSongCatalogueLifecycle;';

  let renders = 0;
  const ctx = {
    window: {},
    state: { songs: [] },
    DEFAULT_SONGS: [{ id: 'song-1', title: 'Starter Song' }],
    renderVisualFidelitySongbook: () => { renders += 1; },
    Promise, JSON, String
  };
  ctx.window = ctx;
  vm.runInNewContext(lcCode, ctx);
  const lc = ctx.window.QCoachSongCatalogueLifecycle;

  assert.strictEqual(lc.status, 'loading');
  const gen1 = lc.beginLoad('idb_slow');
  const gen2 = lc.beginLoad('pack_fast');
  assert.strictEqual(lc.markReady(gen1, 'stale_idb'), false, 'Stale async generation must be discarded');
  assert.strictEqual(lc.markReady(gen2, 'fresh_pack'), true);
  assert.strictEqual(lc.status, 'ready');
  assert.strictEqual(ctx.state.songs.length, 1, 'Must ensure default fallback songs exist when ready');
  await Promise.resolve();
  assert(renders >= 1, 'Scheduler must trigger renderVisualFidelitySongbook');
});
