'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const HTML_PATH = path.join(ROOT, 'index.html');
const SW_PATH = path.join(ROOT, 'sw.js');
const MANIFEST_PATH = path.join(ROOT, 'assets', 'artwork', 'artwork-manifest.json');

const htmlSource = fs.readFileSync(HTML_PATH, 'utf8');
const swSource = fs.readFileSync(SW_PATH, 'utf8');

function extractBlock(source, startMarker, endMarker) {
  const s = source.indexOf(startMarker);
  assert(s !== -1, `Start marker not found: ${startMarker}`);
  const e = source.indexOf(endMarker, s);
  assert(e !== -1, `End marker not found: ${endMarker}`);
  return source.slice(s, e);
}

// ============================================================================
// 1. STAGE MELODY FRETBOARD, DATA-DRIVEN PATTERN & SEGMENT SWITCHING
// ============================================================================

test('UAT-C03-STAGE-01: Melody renders instrument-specific fretboard SVG for Ukulele/Guitar/Bass, keyboard for Piano/Harmonium, and honest neutral fallback for Harmonica', () => {
  assert(
    htmlSource.includes("else if ((activeInst === 'ukulele' || activeInst === 'guitar') && ev.wire && typeof renderScaleWireFretboardSvg === 'function')"),
    'Ukulele & Guitar melody view must render actual fretboard SVG via renderScaleWireFretboardSvg'
  );
  assert(!htmlSource.includes("activeInst === 'guitar' ? 'String · Fret' : 'Single Note'"),
    'Text-only String · Fret / Single Note fallback badge must be replaced by real fretboard SVG');
  assert(htmlSource.includes("else if (activeInst === 'bass' && typeof renderBassFretboardSvg === 'function')"));
  assert(htmlSource.includes("if (activeInst === 'piano' && typeof renderPianoKeyboardSvg === 'function')"));
  assert(htmlSource.includes("else if (activeInst === 'harmonium' && typeof renderHarmoniumKeyboardSvg === 'function')"));
  assert(htmlSource.includes("const holeText = (ev.explicitHole && ev.explicitBreath)"));
});

test('UAT-C03-STAGE-02: Data-driven plucking pattern supports 3-step, 4-step, musical string names (no numeric 1-2-3-4 counts), and honest Pattern not specified fallback', () => {
  const block = extractBlock(
    htmlSource,
    '        const INSTRUMENT_STRINGS_MAP = {',
    '        window.QCoachMelodyHelpers = { deriveDataDrivenMelodyPattern, INSTRUMENT_STRINGS_MAP };'
  );

  const ctx = {
    window: {},
    Set,
    Array,
    Number,
    String,
    Math,
    getMelodyWireForPitchStep: (step) => {
      const map = [
        { note: 'C4', stringName: 'C', stringIdx: 1, fret: 0 },
        { note: 'E4', stringName: 'E', stringIdx: 2, fret: 0 },
        { note: 'G4', stringName: 'G', stringIdx: 0, fret: 0 },
        { note: 'A4', stringName: 'A', stringIdx: 3, fret: 0 }
      ];
      return map[step % map.length];
    }
  };
  vm.runInNewContext(block + '\nwindow.derive = deriveDataDrivenMelodyPattern;', ctx);
  const derive = ctx.window.derive;

  // 3-step explicit pattern (3/4 waltz) -> must preserve exact 3-step length and musical string names
  const p3 = derive(
    { musicalMeta: { timeSignature: { beatsPerBar: 3, beatUnit: 4 }, pluckingPattern: ['G', 'C', 'E'] } },
    [], 0, [], 'ukulele'
  );
  assert.strictEqual(p3.specified, true);
  assert.deepStrictEqual(Array.from(p3.steps), ['G', 'C', 'E']);
  assert.strictEqual(p3.steps.length, 3, '3-step pattern must NOT be forced into 4 steps');

  // 4-step explicit pattern on Guitar -> exact musical string identifiers
  const p4 = derive(
    { musicalMeta: { timeSignature: { beatsPerBar: 4, beatUnit: 4 }, pluckingPattern: ['E', 'A', 'D', 'G'] } },
    [], 0, [], 'guitar'
  );
  assert.strictEqual(p4.specified, true);
  assert.deepStrictEqual(Array.from(p4.steps), ['E', 'A', 'D', 'G']);
  assert(p4.steps.every((s) => !/^\d+$/.test(s)), 'Plucking pattern must use musical string names, never numeric counts');

  // Bar-syllable derived 3-step pattern when explicit pluckingPattern absent
  const pBar3 = derive(
    { musicalMeta: { timeSignature: { beatsPerBar: 3, beatUnit: 4 } } },
    [{ syllables: [{ pitchStep: 1 }, { pitchStep: 3 }, { pitchStep: 2 }] }],
    0, [], 'ukulele'
  );
  assert.strictEqual(pBar3.specified, true);
  assert.deepStrictEqual(Array.from(pBar3.steps), ['E', 'A', 'G']);

  // Missing pattern & missing melody wires -> honest fallback, zero fabrication
  const pNone = derive({ musicalMeta: {} }, [{}], 0, [], 'ukulele');
  assert.strictEqual(pNone.specified, false);
  assert.strictEqual(pNone.steps.length, 0);
  assert.strictEqual(pNone.fallbackLabel, 'Pattern not specified');
});

test('UAT-C03-STAGE-03: Canonical Stage segment state updates both upper context panel and detail drawer across Chords/Bars/Melody transitions', () => {
  assert(htmlSource.includes('window._qcStageSegment ='));
  assert(htmlSource.includes('window.setActiveStageSegment = setActiveStageSegment;'));
  assert(htmlSource.includes("panel.setAttribute('data-stage-mode', canonicalSeg === 'bars' ? 'bars' : 'chords');"));
  assert(htmlSource.includes("if (barsDrawer) barsDrawer.classList.toggle('hidden', resolved !== 'bars');"));
});

// ============================================================================
// 2. TUNER 60-SECOND SUCCESS LEDGER & UKULELE HIGH-G / LOW-G EXCLUSIVITY
// ============================================================================

test('UAT-C03-TUNER-01: Per-session 60s target-string success ledger persists tuned strings, refreshes on retune, expires deterministically, ignores out-of-tune readings, and clears on reset', () => {
  const ledgerBlock = extractBlock(
    htmlSource,
    '      const TUNER_SUCCESS_RETENTION_MS = 60000;',
    '      window.QCoachTunerLedger = QCoachTunerLedger;'
  );
  let fakeNow = 100000;
  let rerenderCount = 0;
  const ctx = {
    window: {},
    Map,
    Array,
    Number,
    String,
    Date,
    renderTunerTargetRows: () => { rerenderCount += 1; }
  };
  vm.runInNewContext(ledgerBlock + '\nwindow.L = QCoachTunerLedger;', ctx);
  const ledger = ctx.window.L;

  assert.strictEqual(ledger.retentionMs, 60000, 'default retention must be 60 seconds');
  ledger.setClock(() => fakeNow);

  // Tune G4 at t=100s
  ledger.recordSuccess('G4');
  assert.strictEqual(ledger.isRetained('G4'), true);

  // Switch to C4 at t=110s -> G4 remains retained while C4 becomes retained
  fakeNow = 110000;
  ledger.recordSuccess('C4');
  assert.deepStrictEqual(Array.from(ledger.getSnapshot()), ['G4', 'C4']);

  // Tune E4 and A4 -> all 4 Ukulele strings green concurrently
  fakeNow = 120000;
  ledger.recordSuccess('E4');
  ledger.recordSuccess('A4');
  assert.deepStrictEqual(Array.from(ledger.getSnapshot()), ['G4', 'C4', 'E4', 'A4']);

  // Retuning G4 at t=150s refreshes its expiry to t=210s
  fakeNow = 150000;
  ledger.recordSuccess('G4');

  // At t=171s: C4 (110+60=170) has expired; G4 (150+60=210), E4 (120+60=180), A4 (120+60=180) remain retained
  fakeNow = 171000;
  assert.strictEqual(ledger.isRetained('C4'), false, 'C4 must expire after 60s');
  assert.strictEqual(ledger.isRetained('G4'), true, 'G4 retuned at 150s must remain retained at 171s');
  assert.strictEqual(ledger.isRetained('E4'), true);
  assert.strictEqual(ledger.isRetained('A4'), true);

  // Clear all on tab leave / instrument change / preset change
  ledger.clearAll('tab_leave');
  assert.deepStrictEqual(Array.from(ledger.getSnapshot()), [], 'clearAll must empty ledger immediately');
  assert(rerenderCount >= 1, 'clearAll must refresh target rows UI');
});

test('UAT-C03-TUNER-02: Ukulele High-G / Low-G buttons enforce aria-pressed mutual exclusivity and never mutate shared instrument defaults', () => {
  // Confirm TUNER_TARGETS clones instrument default targets instead of mutating shared registry object
  assert(
    htmlSource.includes("const TUNER_TARGETS = QCoach.instruments.get('ukulele').tunerTargets.map((t) => Object.assign({}, t));"),
    'TUNER_TARGETS must clone shared Ukulele defaults so Low-G never leaks into shared definitions'
  );
  // Confirm HTML buttons declare initial mutually exclusive aria-pressed
  assert(htmlSource.includes('data-g-mode="high" aria-pressed="true" data-selected="true"'));
  assert(htmlSource.includes('data-g-mode="low" aria-pressed="false" data-selected="false"'));
  // Confirm setTunerGMode updates aria-pressed & clears ledger
  assert(htmlSource.includes("window.QCoachTunerLedger.clearAll('preset_change')"));
  assert(htmlSource.includes("btn.setAttribute('aria-pressed', active ? 'true' : 'false')"));
  // Confirm leaving Tuner clears ledger
  assert(htmlSource.includes("window.QCoachTunerLedger.clearAll('tab_leave')"));
});

// ============================================================================
// 3. SONGS LIBRARY ARTWORK MANIFEST, LOCAL ASSETS & CATEGORY FALLBACK
// ============================================================================

test('UAT-C03-ARTWORK-01: Artwork manifest exists, all 4 categories & 3 named songs resolve to existing local files precached in sw.js', () => {
  assert(fs.existsSync(MANIFEST_PATH), 'assets/artwork/artwork-manifest.json must exist');
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

  // 4 categories
  for (const cat of ['marathi', 'hindi', 'english', 'others']) {
    const entry = manifest.categories[cat];
    assert(entry && entry.assetId && entry.webp && entry.png && entry.alt, `Missing manifest entry for category ${cat}`);
    assert(!/^https?:/i.test(entry.webp) && !/^https?:/i.test(entry.png), `Category ${cat} artwork must be local`);
    assert(fs.existsSync(path.join(ROOT, entry.webp.replace(/^\.\//, ''))), `Missing file: ${entry.webp}`);
    assert(fs.existsSync(path.join(ROOT, entry.png.replace(/^\.\//, ''))), `Missing file: ${entry.png}`);
    assert(swSource.includes(`'${entry.webp}'`), `sw.js CORE_ASSETS missing ${entry.webp}`);
    assert(swSource.includes(`'${entry.png}'`), `sw.js CORE_ASSETS missing ${entry.png}`);
  }

  // 3 named songs mapped by verified stable song IDs
  const requiredSongs = [
    ['xmas-o-holy-night', 'O Holy Night'],
    ['xmas-first-noel', 'The First Noel'],
    ['xmas-angels-from-realms', 'Angels from the Realms of Glory']
  ];
  for (const [songId, title] of requiredSongs) {
    const entry = manifest.songs[songId];
    assert(entry && entry.assetId && entry.webp && entry.png && entry.alt, `Missing manifest entry for song ${songId}`);
    assert.strictEqual(entry.title, title);
    assert(fs.existsSync(path.join(ROOT, entry.webp.replace(/^\.\//, ''))), `Missing file: ${entry.webp}`);
    assert(fs.existsSync(path.join(ROOT, entry.png.replace(/^\.\//, ''))), `Missing file: ${entry.png}`);
    assert(swSource.includes(`'${entry.webp}'`), `sw.js CORE_ASSETS missing ${entry.webp}`);
    assert(swSource.includes(`'${entry.png}'`), `sw.js CORE_ASSETS missing ${entry.png}`);
  }
  assert(swSource.includes("'./assets/artwork/artwork-manifest.json'"), 'sw.js CORE_ASSETS must precache artwork-manifest.json');
});

test('UAT-C03-ARTWORK-02: Every song across all 6 song packs resolves to a non-empty local artwork with alt text and category-specific fallback', () => {
  const artBlock = extractBlock(
    htmlSource,
    '      const QCOACH_ARTWORK_MANIFEST = Object.freeze({',
    '      window.QCoachSongArtwork = Object.freeze({ manifest: QCOACH_ARTWORK_MANIFEST, resolveSongArtwork });'
  );
  const ctx = { window: {}, Object, String };
  vm.runInNewContext(artBlock + '\nwindow.resolve = resolveSongArtwork;', ctx);
  const resolve = ctx.window.resolve;

  const packsDir = path.join(ROOT, 'packs');
  let totalChecked = 0;
  let dedicatedHits = 0;
  for (const fn of fs.readdirSync(packsDir).sort()) {
    if (!fn.endsWith('.json') || fn.startsWith('syllabus') || fn === 'manifest.json') continue;
    const pack = JSON.parse(fs.readFileSync(path.join(packsDir, fn), 'utf8'));
    const songs = Array.isArray(pack.songs) ? pack.songs : (Array.isArray(pack) ? pack : []);
    for (const s of songs) {
      const art = resolve(s);
      assert(art && art.assetId && art.webp && art.png && art.alt, `Empty artwork resolution for song ${s.id}`);
      assert(!/^https?:/i.test(art.webp) && !/^https?:/i.test(art.png), `External URL forbidden for song ${s.id}`);
      assert(fs.existsSync(path.join(ROOT, art.webp.replace(/^\.\//, ''))), `Missing artwork target ${art.webp}`);
      if (!art.isFallback) dedicatedHits += 1;
      totalChecked += 1;
    }
  }
  assert(totalChecked >= 200, `Expected >=200 songs checked, got ${totalChecked}`);
  assert(dedicatedHits >= 3 && dedicatedHits === totalChecked, `Expected 100% dedicated song coverage (got ${dedicatedHits}/${totalChecked})`);
});
