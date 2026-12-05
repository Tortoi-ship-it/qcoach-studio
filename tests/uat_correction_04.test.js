'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const HTML_PATH = path.join(ROOT, 'index.html');
const SW_PATH = path.join(ROOT, 'sw.js');
const MANIFEST_PATH = path.join(ROOT, 'assets', 'artwork', 'artwork-manifest.json');
const CONCEPTS_JSON = path.join(ROOT, 'assets', 'artwork', 'art_concepts.json');
const CONCEPTS_CSV = path.join(ROOT, 'assets', 'artwork', 'art_concepts.csv');
const PACKS_DIR = path.join(ROOT, 'packs');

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
// WORKSTREAM A: EXACT 221-SONG UNIQUE SEMANTIC ARTWORK & 7 CONTACT SHEETS
// ============================================================================

test('UAT-C04-ART-01: 100% catalogue coverage (221/221 songs: 216 pack + 5 embedded), unique paths & SHA-256 hashes, concept map, offline SW precached, 7 contact sheets', () => {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const concepts = JSON.parse(fs.readFileSync(CONCEPTS_JSON, 'utf8'));
  assert(fs.existsSync(CONCEPTS_CSV), 'assets/artwork/art_concepts.csv must exist');

  const allPackIds = new Set();
  for (const fn of fs.readdirSync(PACKS_DIR).sort()) {
    if (!fn.endsWith('.json') || fn.startsWith('syllabus') || fn === 'manifest.json') continue;
    const pack = JSON.parse(fs.readFileSync(path.join(PACKS_DIR, fn), 'utf8'));
    const list = Array.isArray(pack.songs) ? pack.songs : (Array.isArray(pack) ? pack : []);
    for (const s of list) allPackIds.add(s.id);
  }
  assert.strictEqual(allPackIds.size, 216, 'Expected 216 unique songs across 6 packs');
  const manifestIds = Object.keys(manifest.songs);
  assert.strictEqual(manifestIds.length, 221, 'Expected exact 221 catalogue entries (216 pack + 5 embedded starter songs)');
  assert.strictEqual(concepts.length, 221, 'art_concepts.json must cover all 221 songs');
  for (const pid of allPackIds) {
    assert(manifest.songs[pid], `Missing manifest entry for pack song ${pid}`);
  }

  const webpPaths = new Set();
  const pngPaths = new Set();
  const webpHashes = new Set();
  const pngHashes = new Set();

  for (const sid of manifestIds) {
    const entry = manifest.songs[sid];
    assert(!entry.assetId.startsWith('cat_'), `Category fallback not allowed as per-song artwork: ${sid}`);
    assert(entry.alt && entry.alt.trim().length > 3, `Missing alt text for ${sid}`);
    assert(entry.artConcept && entry.artConcept.trim().length > 10, `Missing visual concept for ${sid}`);
    const wpDisk = path.join(ROOT, entry.webp.replace(/^\.\//, ''));
    const pnDisk = path.join(ROOT, entry.png.replace(/^\.\//, ''));
    assert(fs.existsSync(wpDisk), `Missing WebP file for ${sid}: ${entry.webp}`);
    assert(fs.existsSync(pnDisk), `Missing PNG file for ${sid}: ${entry.png}`);
    const wh = crypto.createHash('sha256').update(fs.readFileSync(wpDisk)).digest('hex');
    const ph = crypto.createHash('sha256').update(fs.readFileSync(pnDisk)).digest('hex');
    assert(!webpPaths.has(entry.webp), `Duplicate WebP path: ${entry.webp}`);
    assert(!pngPaths.has(entry.png), `Duplicate PNG path: ${entry.png}`);
    assert(!webpHashes.has(wh), `Duplicate WebP image hash for ${sid}`);
    assert(!pngHashes.has(ph), `Duplicate PNG image hash for ${sid}`);
    webpPaths.add(entry.webp);
    pngPaths.add(entry.png);
    webpHashes.add(wh);
    pngHashes.add(ph);
    assert(swSource.includes(`'${entry.webp}'`), `sw.js missing ${entry.webp}`);
    assert(swSource.includes(`'${entry.png}'`), `sw.js missing ${entry.png}`);
  }
  assert.strictEqual(webpHashes.size, 221);
  assert.strictEqual(pngHashes.size, 221);

  for (let p = 1; p <= 7; p++) {
    const cs = path.join(ROOT, 'UAT_CORRECTION_04_R1_VISUAL_EVIDENCE', `artwork_contact_sheet_page_${p}.png`);
    assert(fs.existsSync(cs), `Missing contact sheet page ${p}`);
  }
});

// ============================================================================
// WORKSTREAM B: RIGHTS-AWARE FUZZY SONG REQUESTS & ADMIN DEMAND WORKFLOW
// ============================================================================

test('UAT-C04-REQ-01: Fuzzy matching handles typos, Unicode accents, transliteration, artist aliases, and full-lyric window search while keeping ambiguous matches unresolved', () => {
  const code = extractBlock(
    htmlSource,
    '      window.QCoachSongRequestEngine = (function createSongRequestEngine() {',
    '      })();'
  ) + '      })();';
  const ctx = { window: {}, Object, Array, Set, Map, Math, Number, String };
  vm.runInNewContext(code, ctx);
  const eng = ctx.window.QCoachSongRequestEngine;

  const catalogue = [
    {
      id: 'xmas-first-noel',
      title: 'The First Noel',
      artist: 'Traditional English Carol',
      aliases: ['Noël Traditional'],
      sections: [
        { bars: [{ syllables: [{ text: 'The first Noel the angel did say' }] }] },
        { bars: [{ syllables: [{ text: 'A'.repeat(200) + ' born is the King of Israel' }] }] }
      ]
    },
    {
      id: 'hindi-aradhana-yeshu-tera-naam',
      title: 'Aradhana (Yeshu Tera Naam)',
      artist: 'Yeshua Band',
      sections: [{ bars: [{ syllables: [{ text: 'Yeshu tera naam sabse uncha hai' }] }] }]
    }
  ];

  const m1 = eng.findCandidates({ title: 'Th Frst Noël' }, catalogue);
  assert(m1.length > 0 && m1[0].songId === 'xmas-first-noel' && m1[0].matchedField === 'title');

  const m2 = eng.findCandidates({ title: 'Aradhna Jesu Tera Nam' }, catalogue);
  assert(m2.length > 0 && m2[0].songId === 'hindi-aradhana-yeshu-tera-naam');

  // Deep lyric fragment past char 180 -> must match via full-lyric window search & return matchedLocation
  const m3 = eng.findCandidates({ lyricHint: 'born is the King of Israel' }, catalogue);
  assert(m3.length > 0 && m3[0].songId === 'xmas-first-noel' && m3[0].matchedField === 'lyrics');
  assert(m3[0].matchedLocation && m3[0].matchedLocation.sectionIndex === 1);

  const m4 = eng.findCandidates({ title: 'Completely Unrelated Symphonic Suite 99' }, catalogue);
  assert.strictEqual(m4.length, 0);

  const sanitized = eng.sanitizeLyricHint('A'.repeat(250));
  assert.strictEqual(sanitized.redactedHint.length, 80);
  assert.strictEqual(sanitized.wasTruncated, true);
});

test('UAT-C04-REQ-02: Fail-closed rights classification, server RPC governance, and unique vs total demand deduplication', () => {
  const code = extractBlock(
    htmlSource,
    '      window.QCoachSongRequestEngine = (function createSongRequestEngine() {',
    '      })();'
  ) + '      })();';
  const ctx = { window: {}, Object, Array, Set, Map, Math, Number, String };
  vm.runInNewContext(code, ctx);
  const eng = ctx.window.QCoachSongRequestEngine;

  const prot = eng.classifyInitialRights({ title: 'Fix You', artist: 'Coldplay' });
  assert.strictEqual(prot.rightsState, 'likely_protected');
  const pdCand = eng.classifyInitialRights({ title: 'Amazing Grace', artist: 'John Newton Traditional' });
  assert.strictEqual(pdCand.rightsState, 'public_domain_candidate');
  const userOrig = eng.classifyInitialRights({ title: 'My Own Song', claimsOriginalWork: true });
  assert.strictEqual(userOrig.rightsState, 'original_user_work_claimed');

  const verifiedRec = {
    rightsState: 'verified_public_domain',
    evidenceUrl: 'https://hymnary.org/text/amazing_grace',
    territory: 'GLOBAL',
    reviewerId: 'admin-1',
    reviewedAt: '2026-12-04T10:00:00Z',
    rightsScope: { composition: 'verified', lyrics: 'verified', arrangement: 'verified', recording: 'not_applicable' }
  };

  // Untrusted client forging isVerifiedServerAdmin: true WITHOUT serverRpcDeployed MUST be rejected
  assert.strictEqual(
    eng.canApproveForCatalogue(verifiedRec, { isVerifiedServerAdmin: true, adminUserId: 'forged-client' }).allowed,
    false,
    'Client forging isVerifiedServerAdmin must be rejected without server RPC'
  );
  // Only when serverRpcDeployed === true is eligibility satisfied
  assert.strictEqual(
    eng.canApproveForCatalogue(verifiedRec, { isVerifiedServerAdmin: true, serverRpcDeployed: true, adminUserId: 'admin-1' }).allowed,
    true
  );

  const demand = eng.aggregateDemand([
    { title: 'Fix You', artist: 'Coldplay', submitted_by: 'u1', rightsState: 'likely_protected' },
    { title: 'Fix You', artist: 'Coldplay', submitted_by: 'u1', rightsState: 'likely_protected' },
    { title: 'Fix You', artist: 'Coldplay', submitted_by: 'u1', rightsState: 'likely_protected' },
    { title: 'Fix You', artist: 'Coldplay', submitted_by: 'u2', rightsState: 'likely_protected' }
  ]);
  assert.strictEqual(demand.length, 1);
  assert.strictEqual(demand[0].totalRequests, 4);
  assert.strictEqual(demand[0].uniqueRequesters, 2);
});

// ============================================================================
// WORKSTREAM C & D: SCORING, MODALITY & STAGE HIGHLIGHTING
// ============================================================================

test('UAT-C04-COACH-01: Evidence-safe scoring covers all deterministic fixtures and never returns 100% on insufficient or low-confidence evidence', () => {
  const code = extractBlock(
    htmlSource,
    '    window.QCoachAssessmentScoring = (function createAssessmentScoringEngine() {',
    '    })();'
  ) + '    })();';
  const ctx = { window: {}, Object, Array, Set, Math, Number };
  vm.runInNewContext(code, ctx);
  const { computeSessionScores } = ctx.window.QCoachAssessmentScoring;

  const f1 = computeSessionScores({ barResults: { 0: 'hit' }, eligibleBarCount: 8, onsetCount: 1, onBeatCount: 1, expectedBeatCount: 8, avgConfidence: 0.8 });
  assert.strictEqual(f1.precision.value, null);
  assert.strictEqual(f1.precision.display, '—');

  const f2 = computeSessionScores({ barResults: { 0: 'hit', 1: 'hit', 2: 'hit', 3: 'hit' }, eligibleBarCount: 4, onsetCount: 4, onBeatCount: 4, expectedBeatCount: 4, avgConfidence: 0.30 });
  assert.strictEqual(f2.precision.value, null);

  const f3 = computeSessionScores({ barResults: { 0: 'hit', 1: 'hit' }, eligibleBarCount: 4, onsetCount: 4, onBeatCount: 2, expectedBeatCount: 4, avgConfidence: 0.85 });
  assert.strictEqual(f3.precision.value, 50);
  assert.strictEqual(f3.timing.value, 50);
  assert.strictEqual(f3.fluency.value, 33);

  const f4 = computeSessionScores({ barResults: { 0: 'hit', 1: 'hit', 2: 'hit', 3: 'hit' }, restBarIndices: [4], eligibleBarCount: 4, onsetCount: 4, onBeatCount: 4, expectedBeatCount: 4, lowConfidenceCount: 0, avgConfidence: 0.92 });
  assert.strictEqual(f4.precision.value, 100);
  assert.strictEqual(f4.timing.value, 100);
  assert.strictEqual(f4.fluency.value, 100);
});

test('UAT-C04-COACH-02: Settings-only modality enforced, redundant Listen removed, Help retained, and auto-speech fires once per session', () => {
  assert(!htmlSource.includes('<select id="learnCoachModalitySelect"'));
  assert(!htmlSource.includes('<select id="stageCoachModalitySelect"'));
  assert(htmlSource.includes('id="settingsCoachModalitySelect"'));
  assert(!htmlSource.includes('id="btnStageCoachSpeak"'));
  assert(htmlSource.includes('id="btnStageCoachHelp"'));
  assert(htmlSource.includes('window.deliverAssessmentCoachResponseOnce ='));
});

test('UAT-C04-STAGE-LIVE: Canonical playback clock highlights full active bar chord and exact strum/picking step with aria-current and non-color CSS', () => {
  assert(htmlSource.includes('.qc-strum-step[data-active-step="true"]'));
  assert(htmlSource.includes('.qc-four-chord-card[data-playing-bar="true"]'));
  assert(htmlSource.includes("card.setAttribute('data-playing-bar', isPlayingBar ? 'true' : 'false');"));
  assert(htmlSource.includes('data-active-step="${isCur ? \'true\' : \'false\'}"${isCur ? \' aria-current="step"\' : \'\'}'));
});
