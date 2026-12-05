/**
 * QCoach Studio — M5.9 R1.4 Focused Verification Suite
 * Covers:
 * - Learn IA: Guided Practice in hero, distinct Guided Path / Skill Gym / Challenges destinations, 4 primary tabs
 * - Resilient delegated Learn shortcut navigation & rapid double-tap protection
 * - Challenges catalogue & truthful instrument gating across all 6 instruments
 * - Deterministic Challenge attempt lifecycle (ready -> in_progress -> completed | cancelled, 60s monotonic expiry,
 *   duplicate start rejection, stale/cancelled callback rejection, observed-only metrics)
 * - Stage Exit Auto-Pause when opening Challenges from Stage
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const swSource = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

const config = require(path.join(ROOT, 'src/core/config.js'));
const navigation = require(path.join(ROOT, 'src/core/navigation.js'));
const challenges = require(path.join(ROOT, 'src/core/challenges.js'));
const secondaryScreens = require(path.join(ROOT, 'src/core/secondary-screens.js'));

const SYLLABUS_PACKS = [
  ['ukulele', 'packs/syllabus.json'],
  ['guitar', 'packs/syllabus_guitar.json'],
  ['piano', 'packs/syllabus_piano.json'],
  ['bass', 'packs/syllabus_bass.json'],
  ['harmonica', 'packs/syllabus_harmonica.json'],
  ['harmonium', 'packs/syllabus_harmonium.json']
];

test('M5.9-R1.4-01: Learn exposes Guided Path, Skill Gym, and Challenges as distinct secondary destinations with delegated click wiring and 4 primary tabs only', () => {
  assert.deepStrictEqual(Array.from(navigation.VALID_TABS), ['learn', 'stage', 'songbook', 'tuner']);
  assert.strictEqual(secondaryScreens.SECONDARY_SCREEN_IDS.includes('guided-path'), true);
  assert.strictEqual(secondaryScreens.SECONDARY_SCREEN_IDS.includes('skill-gym'), true);
  assert.strictEqual(secondaryScreens.SECONDARY_SCREEN_IDS.includes('challenges'), true);
  assert(html.includes('data-learn-shortcut="guided-path"'));
  assert(html.includes('data-learn-shortcut="skill-gym"'));
  assert(html.includes('data-learn-shortcut="challenges"'));
  assert(html.includes("ev.target.closest('[data-learn-shortcut]')"), 'Learn shortcut handler must use resilient delegated closest() lookup');
  assert.strictEqual(config.APP_META.serviceWorkerCacheName, 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2');
  assert(swSource.includes("const CACHE_NAME = 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2';"));
  assert(swSource.includes("'./src/core/challenges.js'"));
});

test('M5.9-R1.4-02: Challenges catalogue truthfully gates Rhythm Challenge (Ukulele/Guitar/Bass) and Sight Reading Challenge (Piano/Bass) across all 6 instruments', () => {
  for (const [instId, relPath] of SYLLABUS_PACKS) {
    const syl = JSON.parse(fs.readFileSync(path.join(ROOT, relPath), 'utf8'));
    const cat = challenges.getChallengeCatalogue({ instrumentId: instId, syllabus: syl });
    assert.deepStrictEqual(cat.map((c) => c.id), ['chord-play-60s', 'rhythm-challenge', 'skill-challenge', 'sight-reading-challenge']);

    const chord60 = cat.find((c) => c.id === 'chord-play-60s');
    const rhythm = cat.find((c) => c.id === 'rhythm-challenge');
    const skill = cat.find((c) => c.id === 'skill-challenge');
    const sight = cat.find((c) => c.id === 'sight-reading-challenge');

    assert.strictEqual(chord60.supported, true, `${instId} supports 60-Second Chord Play`);
    assert.strictEqual(chord60.durationMs, 60000);
    assert.strictEqual(skill.supported, true, `${instId} supports Skill Challenge from real syllabus`);
    assert(typeof skill.sourceDrillId === 'string' && skill.sourceDrillId.length > 0);

    const expectRhythm = ['ukulele', 'guitar', 'bass'].includes(instId);
    assert.strictEqual(rhythm.supported, expectRhythm, `${instId} rhythm gating mismatch`);
    if (!expectRhythm) assert(typeof rhythm.unavailableReason === 'string' && rhythm.unavailableReason.length > 0);

    const expectSight = ['piano', 'bass'].includes(instId);
    assert.strictEqual(sight.supported, expectSight, `${instId} sight-reading gating mismatch`);
    if (!expectSight) assert(typeof sight.unavailableReason === 'string' && sight.unavailableReason.length > 0);
  }
});

test('M5.9-R1.4-03: Deterministic Challenge attempt lifecycle enforces 60s expiry, duplicate start rejection, cancel/stale callback rejection, and observed-only metrics', () => {
  let clockMs = 10000;
  const ctrl = challenges.createChallengeController({ now: () => clockMs });
  const ukeSyl = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus.json'), 'utf8'));
  const cat = challenges.getChallengeCatalogue({ instrumentId: 'ukulele', syllabus: ukeSyl });
  const chord60 = cat.find((c) => c.id === 'chord-play-60s');
  const sightUke = cat.find((c) => c.id === 'sight-reading-challenge');

  // Unsupported challenge cannot be started
  const badStart = ctrl.startAttempt(sightUke, 'ukulele');
  assert.strictEqual(badStart.ok, false);
  assert.strictEqual(badStart.state, 'unavailable');

  // Start 60-Second Chord Play
  const s1 = ctrl.startAttempt(chord60, 'ukulele');
  assert.strictEqual(s1.ok, true);
  const id1 = s1.attempt.attemptId;

  // Duplicate start while in_progress is rejected
  const dup = ctrl.startAttempt(chord60, 'ukulele');
  assert.strictEqual(dup.ok, false);

  // Record 3 responses (2 correct, 1 error)
  clockMs += 15000;
  assert.strictEqual(ctrl.recordResponse(id1, { correct: true }).ok, true);
  clockMs += 15000;
  assert.strictEqual(ctrl.recordResponse(id1, { correct: true }).ok, true);
  clockMs += 29999; // 59,999ms elapsed -> still active
  assert.strictEqual(ctrl.checkExpiry(id1).expired, false);
  assert.strictEqual(ctrl.recordResponse(id1, { correct: false }).ok, true);

  // At exact 60,000ms -> cleanly expires & computes observed-only metrics
  clockMs += 1;
  const exp = ctrl.checkExpiry(id1);
  assert.strictEqual(exp.expired, true);
  assert.strictEqual(exp.result.promptsAttempted, 3);
  assert.strictEqual(exp.result.correctResponses, 2);
  assert.strictEqual(exp.result.errors, 1);
  assert.strictEqual(exp.result.accuracyPct, 67);
  assert.strictEqual(exp.result.elapsedMs, 60000);
  assert.strictEqual(exp.result.hasObservedMetrics, true);

  // Stale callback after completion is strictly rejected
  assert.strictEqual(ctrl.recordResponse(id1, { correct: true }).ok, false);
  assert.strictEqual(ctrl.completeAttempt(id1).ok, false);

  // Start second attempt, cancel it, verify stale completion rejected & zero fabricated score
  const s2 = ctrl.startAttempt(chord60, 'ukulele');
  assert.strictEqual(s2.ok, true);
  const id2 = s2.attempt.attemptId;
  assert(id2 > id1);
  const canc = ctrl.cancelAttempt(id2);
  assert.strictEqual(canc.ok, true);
  assert.strictEqual(canc.state, 'cancelled');
  assert.strictEqual(ctrl.completeAttempt(id2).ok, false);
  assert.strictEqual(ctrl.recordResponse(id2, { correct: true }).ok, false);
});

test('M5.9-R1.4-04: Opening Challenges from Stage triggers Stage Exit Auto-Pause and rapid double-tap does not duplicate overlays', () => {
  const host = {
    attrs: new Map(),
    classes: new Set(['hidden']),
    classList: {
      add(...cs) { cs.forEach((c) => host.classes.add(c)); },
      remove(...cs) { cs.forEach((c) => host.classes.delete(c)); },
      contains(c) { return host.classes.has(c); }
    },
    innerHTML: '',
    setAttribute(k, v) { this.attrs.set(k, String(v)); },
    getAttribute(k) { return this.attrs.get(k) || null; },
    hasAttribute(k) { return this.attrs.has(k); },
    removeAttribute(k) { this.attrs.delete(k); },
    querySelector() { return null; },
    querySelectorAll() { return []; }
  };
  const fakeDoc = {
    body: { appendChild() {} },
    getElementById(id) { return id === 'qcSecondaryScreenHost' ? host : null; },
    addEventListener() {},
    removeEventListener() {}
  };
  const stageState = { activeTab: 'stage', isPlaying: true, isPaused: false, currentBarIndex: 2, currentSubdivisionIndex: 3 };
  const r1 = secondaryScreens.openSecondaryScreen('challenges', { document: fakeDoc, state: stageState, fromTab: 'stage' });
  assert.strictEqual(r1.ok, true);
  assert.strictEqual(stageState.isPlaying, false, 'Opening Challenges from Stage must auto-pause playback');
  assert.strictEqual(stageState.isPaused, true);
  assert.strictEqual(stageState.currentBarIndex, 2);

  // Rapid double-tap returns alreadyOpen without corrupting state
  const r2 = secondaryScreens.openSecondaryScreen('challenges', { document: fakeDoc, state: stageState, fromTab: 'stage' });
  assert.strictEqual(r2.ok, true);
  assert.strictEqual(r2.alreadyOpen, true);
  secondaryScreens.closeSecondaryScreen({ document: fakeDoc, restoreFocus: false });
});
