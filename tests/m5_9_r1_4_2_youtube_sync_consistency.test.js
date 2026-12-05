'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

function extractYouTubeSyncSandbox() {
  // Extract the pure YouTube sync core block from index.html and evaluate in an isolated VM
  const startMarker = "const YT_CAPTION_WORKER_STORAGE_KEY = 'qcoach_yt_caption_worker_url';";
  const endMarker = "    function resolveActiveLyricOverlayAtTime(ytTime, timeline) {";
  const i1 = indexHtml.indexOf(startMarker);
  const i2 = indexHtml.indexOf("      return active;\n    }", indexHtml.indexOf(endMarker, i1)) + "      return active;\n    }".length;
  assert(i1 !== -1 && i2 > i1, 'Could not locate YouTube sync core block in index.html');
  const coreBlock = indexHtml.slice(i1, i2);

  const storageMap = new Map();
  const sandbox = {
    localStorage: {
      getItem: (k) => (storageMap.has(String(k)) ? storageMap.get(String(k)) : null),
      setItem: (k, v) => { storageMap.set(String(k), String(v)); },
      removeItem: (k) => { storageMap.delete(String(k)); }
    },
    state: { ytSyncEnabled: true, ytPlayer: null },
    document: { getElementById: () => null },
    extractYouTubeVideoId: (u) => {
      const m = String(u || '').match(/(?:youtu\.be\/|v=)([a-zA-Z0-9_-]{11})/);
      return m ? m[1] : (/^[a-zA-Z0-9_-]{11}$/.test(String(u || '')) ? String(u) : '');
    },
    getCurrentSong: () => null,
    Date, Math, Number, String, Array, Object, Set, Map, JSON, RegExp, encodeURIComponent, parseInt
  };
  vm.createContext(sandbox);
  vm.runInContext(coreBlock, sandbox);
  return { sandbox, storageMap };
}

test('M5.9-R1.4.2-B1: Synthetic YouTube section substitution and modulo chord assignment are completely removed', () => {
  assert.strictEqual(indexHtml.includes('function buildYouTubeSyncSection'), false, 'buildYouTubeSyncSection must be removed');
  assert.strictEqual(indexHtml.includes('origBars[idx % origBars.length]'), false, 'Modulo chord assignment must be removed');
  assert.strictEqual(indexHtml.includes('sec-yt-full-sync'), false, 'Synthetic section id must be removed');
  assert.strictEqual(indexHtml.includes('isYtFullTrackBar'), false, 'Synthetic bar flag must be removed');
  assert.strictEqual(indexHtml.includes('ratio >= 0.7 && ratio <= 1.45'), false, 'Duration-only timestamp scaling must be removed');
  assert.strictEqual(indexHtml.includes('✓ Video-Locked'), false, 'Misleading Video-Locked pill must be removed');
  assert.strictEqual(indexHtml.includes('✓ Caption-Synced'), false, 'Misleading Caption-Synced pill must be removed');
});

test('M5.9-R1.4.2-B2: Candidate validation rejects live/cover/alternate versions and ambiguous ties', () => {
  const { sandbox } = extractYouTubeSyncSandbox();
  const song = {
    id: 'song-wonderwall',
    title: 'Wonderwall',
    artist: 'Oasis',
    language: 'en'
  };

  // Reject live/cover/karaoke/remix even when title/artist match
  const liveCand = sandbox.scoreYouTubeVideoCandidate(song, { videoId: 'aaaaaaaaaaa', title: 'Oasis - Wonderwall (Live at Wembley)', artist: 'Oasis' });
  assert.strictEqual(liveCand.accepted, false);
  assert(liveCand.reasons[0].startsWith('version_mismatch:'));

  const coverCand = sandbox.scoreYouTubeVideoCandidate(song, { videoId: 'bbbbbbbbbbb', title: 'Wonderwall - Oasis Acoustic Cover', artist: 'Someone' });
  assert.strictEqual(coverCand.accepted, false);

  // Reject title-only match with wrong artist
  const wrongArtist = sandbox.scoreYouTubeVideoCandidate(song, { videoId: 'ccccccccccc', title: 'Wonderwall', artist: 'Random Band' });
  assert.strictEqual(wrongArtist.accepted, false);

  // Reject ambiguous close-scoring candidates
  const ambig = sandbox.selectBestYouTubeCandidate(song, [
    { videoId: 'ddddddddddd', title: 'Oasis - Wonderwall (Official Video)', artist: 'Oasis' },
    { videoId: 'eeeeeeeeeee', title: 'Oasis - Wonderwall (Official Audio)', artist: 'Oasis' }
  ]);
  assert.strictEqual(ambig.accepted, false);
  assert.strictEqual(ambig.status, 'needs_confirmation');
  assert.strictEqual(ambig.reason, 'ambiguous_candidates');

  // Accept unambiguous strong match
  const clear = sandbox.selectBestYouTubeCandidate(song, [
    { videoId: 'fffffffffff', title: 'Oasis - Wonderwall (Official Video)', artist: 'Oasis' },
    { videoId: 'ggggggggggg', title: 'Wonderwall Tutorial Lesson', artist: 'GuitarTeacher' }
  ]);
  assert.strictEqual(clear.accepted, true);
  assert.strictEqual(clear.candidate.videoId, 'fffffffffff');
});

test('M5.9-R1.4.2-B3: Sequence-aware lyric alignment maps repeated refrains to distinct occurrences and rejects weak matches', () => {
  const { sandbox } = extractYouTubeSyncSandbox();

  // Repeated refrain song: Chorus appears at bar 1 AND bar 4
  const bars = [
    { chordBeginner: 'C', lyricText: 'Walking down the quiet road tonight' },
    { chordBeginner: 'G', lyricText: 'Shine your light across the sea' },
    { chordBeginner: 'Am', lyricText: 'Stars are waking in the silver sky' },
    { chordBeginner: 'F', lyricText: 'Holding on until the morning comes' },
    { chordBeginner: 'G', lyricText: 'Shine your light across the sea' }
  ];
  const segments = [
    { start: 10.0, text: 'Walking down the quiet road tonight' },
    { start: 14.0, text: 'Shine your light across the sea' },
    { start: 18.0, text: 'Stars are waking in the silver sky' },
    { start: 22.0, text: 'Holding on until the morning comes' },
    { start: 26.0, text: 'Shine your light across the sea' }
  ];

  const aligned = sandbox.alignTranscriptSegmentsToBars(segments, bars, 4.0);
  assert(aligned, 'Valid repeated-refrain transcript must align');
  assert.strictEqual(aligned.mapType, 'lyric_anchors');
  assert.strictEqual(aligned.isVerifiedBarDownbeat, false, 'Lyric timestamps must never masquerade as verified bar downbeats');
  assert.strictEqual(aligned.barStarts, undefined, 'Lyric alignment must NOT emit barStarts');
  assert.strictEqual(aligned.lyricAnchorTimesByBar[1], 14.0, 'First refrain must map to 14.0s');
  assert.strictEqual(aligned.lyricAnchorTimesByBar[4], 26.0, 'Second refrain must map to 26.0s (not collapsed to first occurrence!)');
  assert(aligned.coverage >= 0.9 && aligned.confidence >= 0.8);

  // Weak/unrelated transcript must be rejected (null -> retain offline lyrics)
  const unrelated = [
    { start: 5.0, text: 'Completely different lyrics from another track' },
    { start: 12.0, text: 'Nothing here matches the offline bars' }
  ];
  const rejected = sandbox.alignTranscriptSegmentsToBars(unrelated, bars, 4.0);
  assert.strictEqual(rejected, null, 'Weak/unrelated transcript must be rejected');
});

test('M5.9-R1.4.2-B5: Versioned v2 cache ignores old v1 entries and invalidates when arrangement or lyrics change', () => {
  const { sandbox, storageMap } = extractYouTubeSyncSandbox();
  const vid = 'dQw4w9WgXcQ';
  const song = {
    id: 'song-demo-1',
    arrangementVersion: '1.0',
    youtubeUrl: `https://youtu.be/${vid}`,
    musicalMeta: { bpm: 80, timeSignature: { beatsPerBar: 4 } },
    autoSync: { beatOneOffsetSec: 0 },
    sections: [{
      id: 'sec-1',
      name: 'Verse 1',
      bars: [
        { chordBeginner: 'C', lyricText: 'First offline line here' },
        { chordBeginner: 'G', lyricText: 'Second offline line here' }
      ]
    }]
  };

  // Seed legacy v1 video-only cache entry -> MUST be ignored
  storageMap.set(`qcoach_yt_bar_map_v1_${vid}`, JSON.stringify({ offsetSec: 2, barStarts: [2, 5] }));
  assert.strictEqual(sandbox.getCachedYouTubeBarMap(vid, song), null, 'Old v1 cache must never override corrected v2 mapping');

  // Save v2 entry and verify hit
  const saved = sandbox.saveCachedYouTubeBarMap(vid, {
    mapType: 'lyric_anchors',
    confidence: 0.88,
    coverage: 1.0,
    lyricAnchors: [
      { barIdx: 0, startSec: 10.0, text: 'First offline line here', score: 0.9 },
      { barIdx: 1, startSec: 14.0, text: 'Second offline line here', score: 0.9 }
    ]
  }, song);
  assert(saved && saved.version === 2);
  const hit = sandbox.getCachedYouTubeBarMap(vid, song);
  assert(hit && hit.mapType === 'lyric_anchors' && hit.verifiedBarAnchors === null && hit.lyricAnchors[0].startSec === 10.0);

  // Mutate offline chord or lyric -> fingerprint changes -> cache automatically invalidated
  song.sections[0].bars[0].chordBeginner = 'D';
  assert.strictEqual(sandbox.getCachedYouTubeBarMap(vid, song), null, 'Changing chord arrangement must invalidate v2 cache');

  // Tempo fallback must be labelled estimated
  const tl = sandbox.getYouTubeBarTimeline(song, song.sections[0].bars);
  assert.strictEqual(tl.mode, 'tempo_fallback');
  assert.strictEqual(tl.isEstimated, true);
  assert.strictEqual(tl.statusLabel, 'Timing estimated from tempo');
});
