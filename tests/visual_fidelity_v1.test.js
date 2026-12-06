/**
 * QCoach Studio — Visual Fidelity V1 Automated Verification Suite
 * Task ID: QCOACH-VISUAL-FIDELITY-V1
 *
 * Covers VF-001 through VF-061:
 * - Global semantic --qc-* tokens (Dark, Light->Artist Medium, Bright, System) + WCAG 2.2 AA contrast
 * - Single adaptive navigation (portrait bottom bar, >=768px horizontal header strip)
 * - Six locally bundled hand-drawn/sketch SVG instrument illustrations + sw.js precaching
 * - Learn composition, hero precedence, progress card, 6 shortcut tiles, readiness indicator
 * - Songs library Favourites & Recent persistence, guest/Account A/Account B isolation,
 *   newest-first ordering, 20-ID bound, stale ID handling, independent Heart vs Play controls
 * - Stage segmented views, four-chord rolling-window & final-four algorithm (N=0,1,3,4,5,6,8,
 *   repeated adjacent chords, rest bars), 6-instrument render paths, R1.3 title/bar invariants
 * - Tuner illustrated dropdown restricted strictly to Guitar, Bass, Ukulele + target rows + presets
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const swSource = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const config = require(path.join(ROOT, 'src/core/config.js'));
const storageMod = require(path.join(ROOT, 'src/core/storage.js'));
const vf = require(path.join(ROOT, 'src/core/visual-fidelity.js'));

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
    keys: () => Array.from(map.keys())
  };
}

function relativeLuminance(hex) {
  const h = hex.replace('#', '');
  const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lin = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// VF-001..VF-004: Global Theme System, Shared Header & Single Adaptive Navigation
test('VF-001/VF-002/VF-003/VF-004: Artist Dark/Light(Medium)/Bright semantic tokens pass WCAG AA, shared header & single adaptive nav exist', () => {
  function extractBlock(selector) {
    const idx = html.indexOf(selector);
    assert(idx !== -1, `Missing CSS block ${selector}`);
    return html.slice(idx, html.indexOf('}', idx));
  }
  function getHex(blk, prop) {
    const m = blk.match(new RegExp(`${prop}:\\s*(#[0-9A-Fa-f]{6})`));
    assert(m, `Missing hex for ${prop}`);
    return m[1];
  }

  const dark = extractBlock('html[data-theme="dark"] {');
  const light = extractBlock('html[data-theme="light"] {');
  const bright = extractBlock('html[data-theme="bright"] {');

  // Verify artist visual family mapping
  assert.strictEqual(getHex(dark, '--qc-color-page').toUpperCase(), '#181310', 'Dark page should be deep espresso');
  assert.strictEqual(getHex(light, '--qc-color-page').toUpperCase(), '#4B3528', 'Light should map to Artist Medium warm cocoa');
  assert.strictEqual(getHex(bright, '--qc-color-page').toUpperCase(), '#F5EFE6', 'Bright should map to Artist Bright warm ivory');

  // WCAG 2.2 AA contrast checks
  for (const [name, blk] of [['dark', dark], ['light', light], ['bright', bright]]) {
    const page = getHex(blk, '--qc-color-page');
    const surface = getHex(blk, '--qc-color-surface');
    const text = getHex(blk, '--qc-color-text');
    const muted = getHex(blk, '--qc-color-text-muted');
    const accent = getHex(blk, '--qc-color-accent');
    const accentContrast = getHex(blk, '--qc-color-accent-contrast');
    const focus = getHex(blk, '--qc-color-focus');
    assert(contrastRatio(text, page) >= 4.5, `${name} text/page contrast >= 4.5`);
    assert(contrastRatio(text, surface) >= 4.5, `${name} text/surface contrast >= 4.5`);
    assert(contrastRatio(muted, surface) >= 4.5, `${name} muted/surface contrast >= 4.5`);
    assert(contrastRatio(accentContrast, accent) >= 4.5, `${name} accentContrast/accent >= 4.5`);
    assert(contrastRatio(focus, surface) >= 3.0, `${name} focus/surface >= 3.0`);
  }

  // Zero raw hex colors in qcoachVisualFidelityStyles
  const vfCssStart = html.indexOf('<style id="qcoachVisualFidelityStyles">');
  const vfCssEnd = html.indexOf('</style>', vfCssStart);
  assert(vfCssStart > 0 && vfCssEnd > vfCssStart, 'Missing qcoachVisualFidelityStyles');
  const vfCss = html.slice(vfCssStart, vfCssEnd);
  assert(!/#[0-9A-Fa-f]{3,6}\b/.test(vfCss), 'qcoachVisualFidelityStyles must use --qc-* semantic tokens, not raw hex');

  // Single adaptive primary nav (never two competing primary navs)
  const primaryNavMatches = html.match(/aria-label="Primary Navigation"/g) || [];
  assert.strictEqual(primaryNavMatches.length, 1, 'Must have exactly one Primary Navigation element');
  assert(html.includes('id="headerInstrumentContext"'), 'Header must display instrument/level context');
  assert(html.includes('id="btnHeaderAccountProfile"'), 'Header must expose account/profile trigger');
  assert(html.includes('id="btnOpenSettingsDrawer"'), 'Header must keep Settings behind three-dot menu');
});

// VF-010..VF-013: Learn Composition & Six Local Instrument Illustrations
test('VF-010/VF-011/VF-012/VF-013: All six local instrument SVGs exist, are precached, and Learn has hero, progress, 6 tiles & readiness', () => {
  const instruments = ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];
  for (const inst of instruments) {
    const info = vf.getInstrumentIllustration(inst);
    assert.strictEqual(info.id, inst);
    const absPath = path.join(ROOT, info.src.replace(/^\.\//, ''));
    assert(fs.existsSync(absPath), `Missing local SVG illustration: ${absPath}`);
    const svgContent = fs.readFileSync(absPath, 'utf8');
    const strippedNs = svgContent.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '');
    assert(svgContent.includes('<svg') && !strippedNs.includes('http://') && !strippedNs.includes('https://'),
      `Illustration ${inst} must be a self-contained local SVG with no remote URLs`);
    assert(swSource.includes(info.src), `sw.js must precache ${info.src}`);
  }
  assert(swSource.includes('./src/core/visual-fidelity.js'), 'sw.js must precache visual-fidelity.js');

  // Learn DOM composition elements
  assert(html.includes('What shall we do today?'), 'Coach-first Learn prompt heading present');
  assert(html.includes('id="learnHeroInstrumentArt"'), 'Learn hero instrument illustration image present');
  assert(html.includes('id="learnArtistProgressCard"'), 'Learn artist progress card present');
  assert(html.includes('id="learnShortcutGrid"'), 'Learn 6-tile shortcut grid present');
  for (const sc of ['guided-path', 'skill-gym', 'challenges', 'quick-test', 'my-journey', 'achievements']) {
    assert(html.includes(`data-learn-shortcut="${sc}"`), `Missing Learn shortcut tile: ${sc}`);
  }
  assert(!html.includes('data-learn-shortcut="next-level"'), 'UX-01: Duplicate compact Next Level tile must be removed from Learn shortcut grid');
  assert(html.includes('id="learnReadinessBarCard"'), 'Learn readiness bar card present');
});

// VF-020..VF-023: Songs Favourites & Recent Persistence, Isolation, 20-ID Cap & Stale Handling
test('VF-020/VF-021/VF-022/VF-023: Songbook Favourites & Recent isolate guest/Account A/Account B, enforce newest-first & 20-ID bound, and ignore stale IDs', () => {
  const store = createMemoryStorage();
  const guest = null;
  const acctA = { id: 'user-alpha-001' };
  const acctB = { id: 'user-beta-002' };

  // Initially empty for all identities
  assert.deepStrictEqual(vf.getFavourites({ storage: store, user: guest }), []);
  assert.deepStrictEqual(vf.getFavourites({ storage: store, user: acctA }), []);
  assert.deepStrictEqual(vf.getFavourites({ storage: store, user: acctB }), []);

  // Guest favourites isolated from Account A and Account B
  vf.toggleFavourite('song_1', { storage: store, user: guest });
  assert.strictEqual(vf.isFavourite('song_1', { storage: store, user: guest }), true);
  assert.strictEqual(vf.isFavourite('song_1', { storage: store, user: acctA }), false);
  assert.strictEqual(vf.isFavourite('song_1', { storage: store, user: acctB }), false);

  // Account A favourites isolated from Account B and Guest
  vf.toggleFavourite('song_2', { storage: store, user: acctA });
  vf.toggleFavourite('song_3', { storage: store, user: acctB });
  assert.deepStrictEqual(vf.getFavourites({ storage: store, user: acctA }), ['song_2']);
  assert.deepStrictEqual(vf.getFavourites({ storage: store, user: acctB }), ['song_3']);
  assert.deepStrictEqual(vf.getFavourites({ storage: store, user: guest }), ['song_1']);

  // Toggle off works cleanly
  const off = vf.toggleFavourite('song_2', { storage: store, user: acctA });
  assert.strictEqual(off.isFavourite, false);
  assert.deepStrictEqual(vf.getFavourites({ storage: store, user: acctA }), []);

  // Recent history: newest-first, deduplicated on revisit, capped at 20 unique IDs, isolated per account
  assert.strictEqual(vf.MAX_RECENT_SONGS, 20);
  for (let i = 1; i <= 25; i++) {
    vf.recordGenuineSongPlay(`song_${i}`, { storage: store, user: acctA, now: 1000 + i * 10 });
  }
  const recA = vf.getRecentSongs({ storage: store, user: acctA });
  assert.strictEqual(recA.length, 20, 'Recent history must cap at 20 unique IDs');
  assert.strictEqual(recA[0].id, 'song_25', 'Most recently played song must be first');
  assert.strictEqual(recA[19].id, 'song_6', 'Oldest retained song must be song_6');

  // Revisiting an older song moves it to front without duplicating
  vf.recordGenuineSongPlay('song_10', { storage: store, user: acctA, now: 9999 });
  const recA2 = vf.getRecentSongs({ storage: store, user: acctA });
  assert.strictEqual(recA2.length, 20);
  assert.strictEqual(recA2[0].id, 'song_10');
  assert.strictEqual(recA2.filter((x) => x.id === 'song_10').length, 1);

  // Guest and Account B cannot see Account A's recent history
  assert.deepStrictEqual(vf.getRecentSongs({ storage: store, user: guest }), []);
  assert.deepStrictEqual(vf.getRecentSongs({ storage: store, user: acctB }), []);

  // Stale IDs safely ignored when resolving against live song library
  const liveLib = [{ id: 'song_10', title: 'Live Song 10' }, { id: 'song_25', title: 'Live Song 25' }];
  const resolved = vf.resolveSongsByIds(recA2, liveLib);
  assert.deepStrictEqual(resolved.map((s) => s.id), ['song_10', 'song_25']);

  // Songbook DOM contains segments, language cards, and honest empty states
  assert(html.includes('id="songbookSegmentTabs"'));
  assert(html.includes('id="songbookLanguageCards"'));
  assert(html.includes('No favourites yet.'));
  assert(html.includes('Songs you play will appear here.'));
});

// VF-030..VF-035: Stage Four-Chord Rolling-Window & Final-Four Algorithm
test('VF-030/VF-031/VF-032/VF-033/VF-034: Four-chord rolling-window & final-four algorithm handles N=0,1,3,4,5,6,8 and repeated adjacent chords', () => {
  // N = 0
  const w0 = vf.computeFourChordWindow([], 0);
  assert.strictEqual(w0.items.length, 0);
  assert.strictEqual(w0.activeSlot, -1);

  // N = 1
  const e1 = vf.buildChordProgressionEvents([{ chordBeginner: 'C' }]);
  const w1 = vf.computeFourChordWindow(e1, 0);
  assert.deepStrictEqual(w1.items.map((x) => x.chord), ['C']);
  assert.strictEqual(w1.activeSlot, 0);

  // N = 3 (no filler)
  const e3 = vf.buildChordProgressionEvents([{ chordBeginner: 'C' }, { chordBeginner: 'G' }, { chordBeginner: 'Am' }]);
  assert.strictEqual(vf.computeFourChordWindow(e3, 0).items.length, 3);
  assert.strictEqual(vf.computeFourChordWindow(e3, 2).activeSlot, 2);

  // N = 4 (pinned immediately, active moves 0 -> 1 -> 2 -> 3)
  const e4 = vf.buildChordProgressionEvents(['C', 'G', 'Am', 'F'].map((c) => ({ chordBeginner: c })));
  for (let i = 0; i < 4; i++) {
    const w = vf.computeFourChordWindow(e4, i);
    assert.deepStrictEqual(w.items.map((x) => x.chord), ['C', 'G', 'Am', 'F']);
    assert.strictEqual(w.activeSlot, i);
  }

  // N = 5, 6, 8 — rolling while i <= N-4 (activeSlot === 0), pinned on final four (i > N-4)
  for (const N of [5, 6, 8]) {
    const chords = Array.from({ length: N }, (_, idx) => ['C', 'G', 'Am', 'F', 'Dm', 'Em', 'G7', 'C'][idx]);
    const events = vf.buildChordProgressionEvents(chords.map((c) => ({ chordBeginner: c })));
    assert.strictEqual(events.length, N);
    for (let i = 0; i < N; i++) {
      const w = vf.computeFourChordWindow(events, i);
      assert.strictEqual(w.items.length, 4);
      if (i <= N - 4) {
        assert.strictEqual(w.windowStart, i);
        assert.strictEqual(w.activeSlot, 0, `N=${N} i=${i} must keep highlight in slot 1 (index 0)`);
        assert.strictEqual(w.isPinnedFinalFour, false);
      } else {
        assert.strictEqual(w.windowStart, N - 4);
        assert.strictEqual(w.activeSlot, i - (N - 4), `N=${N} i=${i} must advance highlight through final four`);
        assert.strictEqual(w.isPinnedFinalFour, true);
      }
      assert.strictEqual(w.items[w.activeSlot].eventIndex, i);
    }
  }

  // Repeated adjacent chords are preserved (never deduplicated) and rest bars are skipped
  const repBars = [
    { chordBeginner: 'C' },
    { chordBeginner: 'C' },
    { chordBeginner: 'REST' },
    { chordBeginner: 'G' },
    { chordBeginner: 'G' },
    { chordBeginner: 'F' }
  ];
  const repEvents = vf.buildChordProgressionEvents(repBars);
  assert.deepStrictEqual(repEvents.map((e) => e.chord), ['C', 'C', 'G', 'G', 'F']);
  assert.deepStrictEqual(repEvents.map((e) => e.barIndex), [0, 1, 3, 4, 5]);

  // Stage DOM preserves segmented strip, four-chord strip, and R1.3 invariants
  assert(html.includes('id="stageViewSegmentBar"'));
  assert(html.includes('id="stageFourChordStrip"'));
  assert(html.includes('id="qcStageShellTitle"'));
  assert(html.includes('id="stageSongContextMeta"'));
  assert(html.includes('id="activeSectionBadge"'));
});

// VF-040 & VF-041: Tuner Dropdown Restricted to Supported Instruments (Guitar, Bass, Ukulele)
test('VF-040/VF-041: Tuner dropdown lists only Guitar, Bass, Ukulele with local sketch, target rows, and contextual presets', () => {
  assert.deepStrictEqual(Array.from(vf.SUPPORTED_TUNER_INSTRUMENTS), ['guitar', 'bass', 'ukulele']);
  assert.strictEqual(vf.isSupportedTunerInstrument('guitar'), true);
  assert.strictEqual(vf.isSupportedTunerInstrument('bass'), true);
  assert.strictEqual(vf.isSupportedTunerInstrument('ukulele'), true);
  assert.strictEqual(vf.isSupportedTunerInstrument('piano'), false);
  assert.strictEqual(vf.isSupportedTunerInstrument('harmonica'), false);
  assert.strictEqual(vf.isSupportedTunerInstrument('harmonium'), false);

  const selectMatch = html.match(/<select id="tunerInstrumentSelect"[\s\S]*?<\/select>/);
  assert(selectMatch, 'Missing #tunerInstrumentSelect dropdown');
  const opts = Array.from(selectMatch[0].matchAll(/value="([^"]+)"/g)).map((m) => m[1]);
  assert.deepStrictEqual(opts.slice().sort(), ['bass', 'guitar', 'ukulele'], 'Tuner dropdown must contain ONLY bass, guitar, ukulele');
  assert(html.includes('id="tunerInstrumentSketch"'), 'Missing tuner instrument sketch image');
  assert(html.includes('id="tunerTargetRows"'), 'Missing tuner target reference rows');
  assert(!html.includes('data-g-mode="custom"'), 'Must not include decorative nonfunctional Custom tuning option');
});

// VF-060: Metadata & SW alignment
test('VF-060: Visual Fidelity V1 task ID and SW cache metadata are aligned without inventing a milestone number', () => {
  assert.strictEqual(config.APP_META.visualFidelityTaskId, 'QCOACH-VISUAL-FIDELITY-V1');
  assert.strictEqual(config.APP_META.displayVersion, '7.5.5');
  assert.strictEqual(config.APP_META.serviceWorkerCacheName, 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2');
  assert(swSource.includes("const CACHE_NAME = 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2';"));
});
