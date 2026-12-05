'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

function buildRuntimeHarness(songRef) {
  // Extract both the YouTube timing-source core AND the actual syncYouTubeToBar function from index.html
  const coreStart = "const YT_CAPTION_WORKER_STORAGE_KEY = 'qcoach_yt_caption_worker_url';";
  const coreEndAnchor = "    function resolveActiveLyricOverlayAtTime(ytTime, timeline) {";
  const i1 = indexHtml.indexOf(coreStart);
  const i2 = indexHtml.indexOf("      return active;\n    }", indexHtml.indexOf(coreEndAnchor, i1)) + "      return active;\n    }".length;
  assert(i1 !== -1 && i2 > i1, 'Could not locate YouTube sync core block');
  const coreCode = indexHtml.slice(i1, i2);

  const syncStart = "    function syncYouTubeToBar(barIdx, shouldPlay = false) {";
  const syncEnd = "\n    function sendYtIframeCommand(func, args = []) {";
  const s1 = indexHtml.indexOf(syncStart);
  const s2 = indexHtml.indexOf(syncEnd);
  assert(s1 !== -1 && s2 > s1, 'Could not locate syncYouTubeToBar');
  const syncCode = indexHtml.slice(s1, s2);

  const storageMap = new Map();
  const seekCalls = [];
  const playCalls = [];
  let currentSong = songRef;

  const sandbox = {
    localStorage: {
      getItem: (k) => (storageMap.has(String(k)) ? storageMap.get(String(k)) : null),
      setItem: (k, v) => { storageMap.set(String(k), String(v)); },
      removeItem: (k) => { storageMap.delete(String(k)); }
    },
    state: {
      ytSyncEnabled: true,
      ytPlayerReady: true,
      ytLoadedVideoId: 'vidTest1234',
      ytLastTimeSec: 0,
      currentBarIndex: 0,
      ytPlayer: {
        cueVideoById: () => {},
        setPlaybackRate: () => {},
        mute: () => {},
        unMute: () => {},
        seekTo: (t, allow) => { seekCalls.push({ t, allow }); },
        playVideo: () => { playCalls.push(true); }
      }
    },
    document: { getElementById: () => null },
    sendYtIframeCommand: () => {},
    extractYouTubeVideoId: (u) => {
      const m = String(u || '').match(/(?:youtu\.be\/|v=)([a-zA-Z0-9_-]{11})/);
      return m ? m[1] : (/^[a-zA-Z0-9_-]{11}$/.test(String(u || '')) ? String(u) : '');
    },
    getCurrentSong: () => currentSong,
    getCurrentSection: () => currentSong.sections[0],
    setCurrentSong: (s) => { currentSong = s; },
    Date, Math, Number, String, Array, Object, Set, Map, JSON, RegExp, encodeURIComponent, parseInt
  };
  vm.createContext(sandbox);
  vm.runInContext(coreCode + '\n' + syncCode, sandbox);
  return { sandbox, storageMap, seekCalls, playCalls };
}

function makeFixtureSong(opts = {}) {
  return {
    id: opts.id || 'song-clock-test',
    title: 'Clock Test Song',
    artist: 'Test Artist',
    arrangementVersion: '1.0',
    youtubeUrl: `https://youtu.be/${opts.vid || 'vidTest1234'}`,
    musicalMeta: {
      bpm: opts.bpm || 80,
      timeSignature: opts.timeSignature || { beatsPerBar: 4, beatUnit: 4, subdivisionsPerBeat: 2 }
    },
    autoSync: { beatOneOffsetSec: opts.offsetSec != null ? opts.offsetSec : 2.0, playbackRate: 1.0, ytLyricPace: 1.0 },
    sections: [{
      id: 'sec-1',
      name: 'Verse',
      bars: [
        { chordBeginner: 'C', lyricText: 'Walking down the quiet street tonight' },
        { chordBeginner: 'G', lyricText: 'Holding out a lantern in the rain' },
        { chordBeginner: 'Am', lyricText: 'Listening to the rhythm of the tide' },
        { chordBeginner: 'F', lyricText: 'Waiting for the morning light again' }
      ]
    }]
  };
}

test('M5.9-R1.4.2.1-TestA: Changing lyric timestamps changes lyric overlay timing but NEVER moves Stage bar clock or computedBarIdx', () => {
  const song1 = makeFixtureSong({ id: 'song-a', vid: 'vidTest1234', bpm: 80, offsetSec: 2.0 });
  const song2 = makeFixtureSong({ id: 'song-a', vid: 'vidTest1234', bpm: 80, offsetSec: 2.0 });
  const h1 = buildRuntimeHarness(song1);
  const h2 = buildRuntimeHarness(song2);

  // Align materially different lyric timestamps for Fixture 1 vs Fixture 2 (no verified bar anchors)
  const segs1 = [
    { start: 5.1, text: 'Walking down the quiet street tonight' },
    { start: 9.4, text: 'Holding out a lantern in the rain' },
    { start: 13.7, text: 'Listening to the rhythm of the tide' },
    { start: 17.9, text: 'Waiting for the morning light again' }
  ];
  const segs2 = [
    { start: 11.2, text: 'Walking down the quiet street tonight' },
    { start: 19.6, text: 'Holding out a lantern in the rain' },
    { start: 27.3, text: 'Listening to the rhythm of the tide' },
    { start: 35.8, text: 'Waiting for the morning light again' }
  ];

  const a1 = h1.sandbox.alignTranscriptSegmentsToBars(segs1, song1.sections[0].bars, 3.0);
  const a2 = h2.sandbox.alignTranscriptSegmentsToBars(segs2, song2.sections[0].bars, 3.0);
  assert(a1 && a2, 'Both lyric alignments must succeed');
  assert.strictEqual(a1.barStarts, undefined, 'alignTranscriptSegmentsToBars must NOT return barStarts');
  assert.strictEqual(a2.barStarts, undefined, 'alignTranscriptSegmentsToBars must NOT return barStarts');

  h1.sandbox.saveCachedYouTubeBarMap('vidTest1234', a1, song1);
  h2.sandbox.saveCachedYouTubeBarMap('vidTest1234', a2, song2);

  const tl1 = h1.sandbox.getYouTubeBarTimeline(song1, song1.sections[0].bars);
  const tl2 = h2.sandbox.getYouTubeBarTimeline(song2, song2.sections[0].bars);

  // 1. Structural separation: no verified bar anchors, barClockSource is estimated_tempo_meter
  assert.strictEqual(tl1.verifiedBarAnchors, null);
  assert.strictEqual(tl2.verifiedBarAnchors, null);
  assert.strictEqual(tl1.barClockSource, 'estimated_tempo_meter');
  assert.strictEqual(tl2.barClockSource, 'estimated_tempo_meter');

  // 2. Stage bar-transition timeline is 100% identical despite totally different lyric timestamps
  assert.deepStrictEqual(tl1.barClockStarts, tl2.barClockStarts);
  // At 80 BPM, 4/4 -> 3.0s per bar starting at offsetSec 2.0s => [2, 5, 8, 11]
  assert.deepStrictEqual(tl1.barClockStarts, [2, 5, 8, 11]);

  // 3. Lyric overlay timing DOES change between fixtures
  const ov1At10 = h1.sandbox.resolveActiveLyricOverlayAtTime(10.0, tl1);
  const ov2At10 = h2.sandbox.resolveActiveLyricOverlayAtTime(10.0, tl2);
  assert.strictEqual(ov1At10.barIdx, 1); // 9.4s active in fixture 1
  assert.strictEqual(ov2At10, null);     // first lyric is at 11.2s in fixture 2

  // 4. Actual Stage bar clock consumer computes identical barIdx at every sampled YouTube time
  for (const tSample of [1.0, 2.5, 5.2, 8.5, 10.0, 12.0, 20.0]) {
    const b1 = h1.sandbox.computeStageBarFromYouTubeTime(tSample, tl1, 0, true);
    const b2 = h2.sandbox.computeStageBarFromYouTubeTime(tSample, tl2, 0, true);
    assert.strictEqual(b1.computedBarIdx, b2.computedBarIdx, `computedBarIdx must match at t=${tSample}`);
    assert.strictEqual(b1.barIdx, b2.barIdx, `barIdx must match at t=${tSample}`);
    assert.strictEqual(b1.clockSource, 'estimated_tempo_meter');
  }
});

test('M5.9-R1.4.2.1-TestB: Lyric anchors NEVER drive manual Stage bar seeking via syncYouTubeToBar()', () => {
  const song = makeFixtureSong({ id: 'song-b', vid: 'vidTest1234', bpm: 80, offsetSec: 2.0 });
  const h = buildRuntimeHarness(song);
  const aligned = h.sandbox.alignTranscriptSegmentsToBars([
    { start: 6.5, text: 'Walking down the quiet street tonight' },
    { start: 14.2, text: 'Holding out a lantern in the rain' },
    { start: 21.8, text: 'Listening to the rhythm of the tide' },
    { start: 29.4, text: 'Waiting for the morning light again' }
  ], song.sections[0].bars, 3.0);
  h.sandbox.saveCachedYouTubeBarMap('vidTest1234', aligned, song);

  // Simulate manual navigation to bar 2
  h.sandbox.state.currentBarIndex = 2;
  const seekRes = h.sandbox.syncYouTubeToBar(2, false);
  assert.strictEqual(seekRes.sought, false, 'syncYouTubeToBar must NOT seek to lyric-only timestamps');
  assert.strictEqual(seekRes.reason, 'no_verified_bar_anchors');
  assert.strictEqual(h.seekCalls.length, 0, 'ytPlayer.seekTo must not be called when only lyric anchors exist');
  assert.strictEqual(h.sandbox.state.currentBarIndex, 2, 'Stage bar cursor remains at bar 2');

  const tl = h.sandbox.getYouTubeBarTimeline(song, song.sections[0].bars);
  assert(tl.statusLabel.includes('Timing estimated from tempo'), 'Status must honestly disclose estimated timing');
  assert.strictEqual(tl.hasVerifiedBarAnchors, false);
});

test('M5.9-R1.4.2.1-TestC: Independently verified bar-downbeat anchors drive bar transitions & seeks while lyric anchors stay independent', () => {
  const song = makeFixtureSong({ id: 'song-c', vid: 'vidTest1234', bpm: 80, offsetSec: 2.0 });
  const h = buildRuntimeHarness(song);

  // Save independently verified bar downbeats AND distinct lyric anchors
  h.sandbox.saveCachedYouTubeBarMap('vidTest1234', {
    mapType: 'verified_bar_anchors',
    verifiedBarAnchors: [4.0, 7.5, 11.0, 14.5],
    lyricAnchors: [
      { barIdx: 0, startSec: 5.2, text: 'Walking down the quiet street tonight', score: 0.92 },
      { barIdx: 1, startSec: 8.8, text: 'Holding out a lantern in the rain', score: 0.91 },
      { barIdx: 2, startSec: 12.6, text: 'Listening to the rhythm of the tide', score: 0.90 },
      { barIdx: 3, startSec: 16.4, text: 'Waiting for the morning light again', score: 0.93 }
    ],
    confidence: 0.95,
    coverage: 1.0
  }, song);

  const tl = h.sandbox.getYouTubeBarTimeline(song, song.sections[0].bars);
  assert.strictEqual(tl.hasVerifiedBarAnchors, true);
  assert.strictEqual(tl.barClockSource, 'verified_bar_anchors');
  assert.deepStrictEqual(tl.barClockStarts, [4.0, 7.5, 11.0, 14.5]);

  // At t=11.5s: verified bar anchor says bar 2 (>=11.0), while lyric anchor is still on bar 1 (8.8 <= 11.5 < 12.6)
  const barAt11_5 = h.sandbox.computeStageBarFromYouTubeTime(11.5, tl, 0, true);
  const lyricAt11_5 = h.sandbox.resolveActiveLyricOverlayAtTime(11.5, tl);
  assert.strictEqual(barAt11_5.computedBarIdx, 2);
  assert.strictEqual(lyricAt11_5.barIdx, 1);

  // Manual seek to bar 2 seeks to verified downbeat 11.0 (NOT lyric timestamp 12.6!)
  const seekRes = h.sandbox.syncYouTubeToBar(2, false);
  assert.strictEqual(seekRes.sought, true);
  assert.strictEqual(seekRes.targetSec, 11.0);
  assert.strictEqual(h.seekCalls.length, 1);
  assert.strictEqual(h.seekCalls[0].t, 11.0);
});

test('M5.9-R1.4.2.1-TestD: Estimated tempo/meter fallback preserves 4/4, 3/4, and 6/8 semantics with zero lyric influence', () => {
  const cases = [
    { meter: '4/4', ts: { beatsPerBar: 4, beatUnit: 4, subdivisionsPerBeat: 2 }, bpm: 60, offsetSec: 1.5, expectedBarSec: 4.0, expectedStarts: [1.5, 5.5, 9.5, 13.5] },
    { meter: '3/4', ts: { beatsPerBar: 3, beatUnit: 4, subdivisionsPerBeat: 2 }, bpm: 60, offsetSec: 1.0, expectedBarSec: 3.0, expectedStarts: [1.0, 4.0, 7.0, 10.0] },
    { meter: '6/8', ts: { beatsPerBar: 6, beatUnit: 8, subdivisionsPerBeat: 1 }, bpm: 120, offsetSec: 0.5, expectedBarSec: 3.0, expectedStarts: [0.5, 3.5, 6.5, 9.5] }
  ];

  for (const c of cases) {
    const song = makeFixtureSong({ id: `song-${c.meter}`, vid: 'vidTest1234', bpm: c.bpm, offsetSec: c.offsetSec, timeSignature: c.ts });
    const h = buildRuntimeHarness(song);

    // Populate drastically different lyric anchors to prove zero leak into estimated clock
    h.sandbox.saveCachedYouTubeBarMap('vidTest1234', {
      mapType: 'lyric_anchors',
      lyricAnchors: [
        { barIdx: 0, startSec: 25.0, text: 'Line 1', score: 0.9 },
        { barIdx: 1, startSec: 40.0, text: 'Line 2', score: 0.9 }
      ]
    }, song);

    const tl = h.sandbox.getYouTubeBarTimeline(song, song.sections[0].bars);
    assert.strictEqual(tl.barClockSource, 'estimated_tempo_meter', `${c.meter} must use estimated_tempo_meter`);
    assert.strictEqual(tl.avgBarDur, c.expectedBarSec, `${c.meter} bar duration`);
    assert.deepStrictEqual(tl.barClockStarts, c.expectedStarts, `${c.meter} barClockStarts must ignore lyric timestamps`);
  }
});

test('M5.9-R1.4.2.2-TestE: ytLyricPace (0.5, 1.0, 2.0) NEVER changes barClockStarts, avgBarDur, computedBarIdx, active chords, or musical seeks while lyric overlay responds independently', () => {
  const paces = [0.5, 1.0, 2.0];
  const boundarySamples = [1.99, 2.00, 2.01, 4.99, 5.00, 5.01, 7.99, 8.00, 8.01, 10.99, 11.00, 11.01];
  const outputs = {};

  for (const pace of paces) {
    const song = makeFixtureSong({ id: 'song-pace-test', vid: 'vidTest1234', bpm: 80, offsetSec: 2.0 });
    song.autoSync.ytLyricPace = pace;
    const h = buildRuntimeHarness(song);

    // Populate lyric anchors only (no verified bar anchors)
    const aligned = h.sandbox.alignTranscriptSegmentsToBars([
      { start: 6.0, text: 'Walking down the quiet street tonight' },
      { start: 12.0, text: 'Holding out a lantern in the rain' },
      { start: 18.0, text: 'Listening to the rhythm of the tide' },
      { start: 24.0, text: 'Waiting for the morning light again' }
    ], song.sections[0].bars, 3.0);
    h.sandbox.saveCachedYouTubeBarMap('vidTest1234', aligned, song);

    const tl = h.sandbox.getYouTubeBarTimeline(song, song.sections[0].bars);
    const sampledBars = boundarySamples.map((t) => {
      const ev = h.sandbox.computeStageBarFromYouTubeTime(t, tl, 0, true);
      return {
        t,
        computedBarIdx: ev.computedBarIdx,
        chord: song.sections[0].bars[ev.computedBarIdx].chordBeginner
      };
    });

    // Manual seek without verified anchors must remain rejected across all paces
    const seekNoVerified = h.sandbox.syncYouTubeToBar(2, false);
    assert.strictEqual(seekNoVerified.sought, false);
    assert.strictEqual(h.seekCalls.length, 0);

    // Lyric overlay presentation at t=10.0s responds independently to ytLyricPace:
    //   pace 0.5 -> pacedTime 5.0s (null, before 6.0s)
    //   pace 1.0 -> pacedTime 10.0s (barIdx 0, >= 6.0s & < 12.0s)
    //   pace 2.0 -> pacedTime 20.0s (barIdx 2, >= 18.0s & < 24.0s)
    const overlayAt10 = h.sandbox.resolveActiveLyricOverlayAtTime(10.0, tl);

    // Also check verified bar-anchor seek target remains identical across all paces
    h.sandbox.saveCachedYouTubeBarMap('vidTest1234', {
      mapType: 'verified_bar_anchors',
      verifiedBarAnchors: [3.0, 6.0, 9.0, 12.0]
    }, song);
    const seekVerified = h.sandbox.syncYouTubeToBar(2, false);

    outputs[pace] = {
      barClockStarts: tl.barClockStarts,
      avgBarDur: tl.avgBarDur,
      estimatedAvgBarDur: tl.estimatedBarClock.avgBarDur,
      sampledBars,
      overlayAt10BarIdx: overlayAt10 ? overlayAt10.barIdx : null,
      verifiedSeekTarget: seekVerified.targetSec
    };
  }

  // 1. barClockStarts, avgBarDur, computedBarIdx, active chords, and verified seek targets are 100% identical across 0.5, 1.0, and 2.0
  assert.deepStrictEqual(outputs[0.5].barClockStarts, [2, 5, 8, 11]);
  assert.deepStrictEqual(outputs[1.0].barClockStarts, [2, 5, 8, 11]);
  assert.deepStrictEqual(outputs[2.0].barClockStarts, [2, 5, 8, 11]);

  assert.strictEqual(outputs[0.5].avgBarDur, 3);
  assert.strictEqual(outputs[1.0].avgBarDur, 3);
  assert.strictEqual(outputs[2.0].avgBarDur, 3);
  assert.strictEqual(outputs[0.5].estimatedAvgBarDur, 3);
  assert.strictEqual(outputs[1.0].estimatedAvgBarDur, 3);
  assert.strictEqual(outputs[2.0].estimatedAvgBarDur, 3);

  assert.deepStrictEqual(outputs[0.5].sampledBars, outputs[1.0].sampledBars);
  assert.deepStrictEqual(outputs[2.0].sampledBars, outputs[1.0].sampledBars);

  assert.strictEqual(outputs[0.5].verifiedSeekTarget, 9);
  assert.strictEqual(outputs[1.0].verifiedSeekTarget, 9);
  assert.strictEqual(outputs[2.0].verifiedSeekTarget, 9);

  // 2. Lyric presentation responds independently to ytLyricPace without affecting musical clock
  assert.strictEqual(outputs[0.5].overlayAt10BarIdx, null);
  assert.strictEqual(outputs[1.0].overlayAt10BarIdx, 0);
  assert.strictEqual(outputs[2.0].overlayAt10BarIdx, 2);
});
