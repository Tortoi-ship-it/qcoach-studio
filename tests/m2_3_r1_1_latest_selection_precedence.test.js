#!/usr/bin/env node
/**
 * QCoach Studio M2.3-R1.1 — Latest-Selection Precedence & Loop-Safe Cloud Hydration Test Suite
 *
 * Mandatory Test Coverage (per M2.3-R1.1 Final Remediation Specification Section 7):
 *  1. Local newer than cloud (Scenario A)
 *  2. Cloud newer than local (Scenario B)
 *  3. Local preference exists, cloud preference absent (Scenario D)
 *  4. Cloud preference exists, local preference absent (Scenario C)
 *  5. Neither preference exists (Scenario E)
 *  6. Guest preference is unaffected by cloud hydration (Scenario F)
 *  7. Account A preference cannot affect Account B
 *  8. Older asynchronous cloud response cannot overwrite a newer local selection
 *  9. Local preference winning triggers the correct cloud synchronization payload (without timestamp refresh on sync)
 * 10. Cloud preference winning updates local persistence (with exact cloud UTC timestamp & no upload loop)
 * 11. Equal timestamps do not cause synchronization loops
 * 12. Missing or invalid timestamps are handled safely & conservatively
 * 13. Complete sequence: Guest Guitar -> A signs in -> A Piano -> B signs in -> B Ukulele -> A signs in again (A=Piano, B=Ukulele, Guest=Guitar) + index.html R1.1 wiring
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');

const config = require('../src/core/config.js');
const storage = require('../src/core/storage.js');
const onboarding = require('../src/core/onboarding.js');
const { registry } = require('../src/instruments/index.js');

const TS_DEC_1 = '2026-12-01T10:00:00.000Z';
const TS_DEC_2 = '2026-12-02T10:00:00.000Z';
const TS_DEC_3 = '2026-12-03T10:00:00.000Z';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
    keys() { return Array.from(map.keys()); },
    get length() { return map.size; },
    key(i) { return Array.from(map.keys())[i] || null; }
  };
}

let passed = 0;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

console.log('=== QCoach Studio M2.3-R1.1 Latest-Selection Precedence Tests ===');

test('R1.1-01: Local newer than cloud (Piano Dec 2 vs Guitar Dec 1) -> Piano remains active and signals cloud sync', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const userA = { id: 'r11-user-a-1' };

  registry.selectInstrument('piano', { storage: mem, state: {}, user: userA });
  onboarding.recordExplicitInstrumentPreference('piano', { storage: mem, user: userA, source: 'settings', timestamp: TS_DEC_2 });

  const tok = onboarding.beginAccountHydration(userA);
  const res = onboarding.applyHydratedCloudPreference({
    token: tok,
    user: userA,
    currentUser: userA,
    storage: mem,
    registry,
    cloudLearningState: {
      activeInstrument: 'guitar',
      instrumentPreferenceConfirmed: true,
      instrumentPreferenceUpdatedAt: TS_DEC_1,
      instrumentPreferenceConfirmedAt: TS_DEC_1
    }
  });

  assert.strictEqual(res.winner, 'local');
  assert.strictEqual(res.applied, false);
  assert.strictEqual(res.needsCloudSync, true);
  assert.strictEqual(res.instrumentId, 'piano');
  assert.strictEqual(res.selectionTimestamp, TS_DEC_2);
  assert.strictEqual(registry.getActiveId(mem, userA), 'piano', 'Older cloud Guitar must NOT overwrite newer local Piano');
});

test('R1.1-02: Cloud newer than local (Guitar Dec 1 vs Piano Dec 2) -> Cloud Piano updates local state with exact Dec 2 timestamp', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const userA = { id: 'r11-user-a-2' };

  registry.selectInstrument('guitar', { storage: mem, state: {}, user: userA });
  onboarding.recordExplicitInstrumentPreference('guitar', { storage: mem, user: userA, source: 'settings', timestamp: TS_DEC_1 });

  const tok = onboarding.beginAccountHydration(userA);
  const res = onboarding.applyHydratedCloudPreference({
    token: tok,
    user: userA,
    currentUser: userA,
    storage: mem,
    registry,
    cloudLearningState: {
      activeInstrument: 'piano',
      instrumentPreferenceConfirmed: true,
      instrumentPreferenceUpdatedAt: TS_DEC_2,
      instrumentPreferenceConfirmedAt: TS_DEC_2
    }
  });

  assert.strictEqual(res.winner, 'cloud');
  assert.strictEqual(res.applied, true);
  assert.strictEqual(res.needsCloudSync, false);
  assert.strictEqual(res.instrumentId, 'piano');
  assert.strictEqual(registry.getActiveId(mem, userA), 'piano');
  const meta = onboarding.readInstrumentPreferenceMeta({ storage: mem, user: userA });
  assert.strictEqual(meta.instrumentId, 'piano');
  assert.strictEqual(meta.updatedAt, TS_DEC_2, 'Hydration must preserve cloud UTC timestamp rather than refreshing to now');
});

test('R1.1-03: Local preference exists, cloud preference absent -> local remains active and triggers cloud upload', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const userA = { id: 'r11-user-a-3' };

  registry.selectInstrument('bass', { storage: mem, state: {}, user: userA });
  onboarding.recordExplicitInstrumentPreference('bass', { storage: mem, user: userA, source: 'onboarding', timestamp: TS_DEC_2 });

  const tok = onboarding.beginAccountHydration(userA);
  const res = onboarding.applyHydratedCloudPreference({
    token: tok,
    user: userA,
    currentUser: userA,
    storage: mem,
    registry,
    cloudLearningState: {}
  });

  assert.strictEqual(res.winner, 'local');
  assert.strictEqual(res.applied, false);
  assert.strictEqual(res.needsCloudSync, true);
  assert.strictEqual(res.instrumentId, 'bass');
  assert.strictEqual(registry.getActiveId(mem, userA), 'bass');
});

test('R1.1-04: Cloud preference exists, local preference absent -> cloud applied and persisted locally without upload loop', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const userA = { id: 'r11-user-a-4' };

  const tok = onboarding.beginAccountHydration(userA);
  const res = onboarding.applyHydratedCloudPreference({
    token: tok,
    user: userA,
    currentUser: userA,
    storage: mem,
    registry,
    cloudLearningState: {
      activeInstrument: 'harmonium',
      instrumentPreferenceConfirmed: true,
      instrumentPreferenceUpdatedAt: TS_DEC_1
    }
  });

  assert.strictEqual(res.winner, 'cloud');
  assert.strictEqual(res.applied, true);
  assert.strictEqual(res.needsCloudSync, false);
  assert.strictEqual(registry.getActiveId(mem, userA), 'harmonium');
  assert.strictEqual(onboarding.readInstrumentPreferenceMeta({ storage: mem, user: userA }).updatedAt, TS_DEC_1);
});

test('R1.1-05: Neither local nor cloud preference exists -> preserves first-run onboarding flow', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const newUser = { id: 'r11-user-new-5' };

  const tok = onboarding.beginAccountHydration(newUser);
  const res = onboarding.applyHydratedCloudPreference({
    token: tok,
    user: newUser,
    currentUser: newUser,
    storage: mem,
    registry,
    cloudLearningState: {}
  });

  assert.strictEqual(res.winner, 'none');
  assert.strictEqual(res.applied, false);
  assert.strictEqual(res.needsCloudSync, false);
  assert.strictEqual(onboarding.shouldShowOnboarding({ storage: mem, user: newUser, cloudLearningState: {} }), true);
});

test('R1.1-06: Guest preference is unaffected by cloud hydration', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();

  registry.selectInstrument('harmonica', { storage: mem, state: {}, user: null });
  onboarding.recordExplicitInstrumentPreference('harmonica', { storage: mem, user: null, source: 'onboarding', timestamp: TS_DEC_1 });

  const res = onboarding.applyHydratedCloudPreference({
    user: null,
    currentUser: null,
    storage: mem,
    registry,
    cloudLearningState: {
      activeInstrument: 'piano',
      instrumentPreferenceConfirmed: true,
      instrumentPreferenceUpdatedAt: TS_DEC_3
    }
  });

  assert.strictEqual(res.winner, 'guest_local');
  assert.strictEqual(res.applied, false);
  assert.strictEqual(res.needsCloudSync, false);
  assert.strictEqual(registry.getActiveId(mem, null), 'harmonica');
});

test('R1.1-07: Account A preference cannot affect Account B', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const userA = { id: 'r11-iso-a' };
  const userB = { id: 'r11-iso-b' };

  registry.selectInstrument('piano', { storage: mem, state: {}, user: userA });
  onboarding.recordExplicitInstrumentPreference('piano', { storage: mem, user: userA, source: 'settings', timestamp: TS_DEC_3 });

  registry.selectInstrument('guitar', { storage: mem, state: {}, user: userB });
  onboarding.recordExplicitInstrumentPreference('guitar', { storage: mem, user: userB, source: 'settings', timestamp: TS_DEC_1 });

  // Hydrate Account B with older cloud ukulele -> B's Dec 1 guitar wins (never sees A's Dec 3 piano!)
  const tokB = onboarding.beginAccountHydration(userB);
  const resB = onboarding.applyHydratedCloudPreference({
    token: tokB,
    user: userB,
    currentUser: userB,
    storage: mem,
    registry,
    cloudLearningState: {
      activeInstrument: 'ukulele',
      instrumentPreferenceConfirmed: true,
      instrumentPreferenceUpdatedAt: '2026-11-30T10:00:00.000Z'
    }
  });
  assert.strictEqual(resB.winner, 'local');
  assert.strictEqual(resB.instrumentId, 'guitar');
  assert.strictEqual(registry.getActiveId(mem, userB), 'guitar');
  assert.strictEqual(registry.getActiveId(mem, userA), 'piano');
});

test('R1.1-08: Older asynchronous cloud response cannot overwrite a newer local selection made during in-flight request', async () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const userA = { id: 'r11-async-a' };

  // Start cloud pull while account previously had Guitar (Dec 1)
  const inFlightTok = onboarding.beginAccountHydration(userA);
  // While request is in flight, user selects Piano (Dec 2) and invalidates older hydration
  onboarding.invalidateAccountHydration(userA);
  registry.selectInstrument('piano', { storage: mem, state: {}, user: userA });
  onboarding.recordExplicitInstrumentPreference('piano', { storage: mem, user: userA, source: 'settings', timestamp: TS_DEC_2 });

  await new Promise((r) => setTimeout(r, 10));

  // 1. Stale token rejects delayed cloud response immediately
  const staleRes = onboarding.applyHydratedCloudPreference({
    token: inFlightTok,
    user: userA,
    currentUser: userA,
    storage: mem,
    registry,
    cloudLearningState: { activeInstrument: 'guitar', instrumentPreferenceConfirmed: true, instrumentPreferenceUpdatedAt: TS_DEC_1 }
  });
  assert.strictEqual(staleRes.stale, true);
  assert.strictEqual(staleRes.applied, false);
  assert.strictEqual(registry.getActiveId(mem, userA), 'piano');

  // 2. Even with a fresh token, older cloud timestamp Dec 1 STILL cannot overwrite newer local Piano Dec 2
  const freshTok = onboarding.beginAccountHydration(userA);
  const olderRes = onboarding.applyHydratedCloudPreference({
    token: freshTok,
    user: userA,
    currentUser: userA,
    storage: mem,
    registry,
    cloudLearningState: { activeInstrument: 'guitar', instrumentPreferenceConfirmed: true, instrumentPreferenceUpdatedAt: TS_DEC_1 }
  });
  assert.strictEqual(olderRes.winner, 'local');
  assert.strictEqual(olderRes.needsCloudSync, true);
  assert.strictEqual(registry.getActiveId(mem, userA), 'piano');
});

test('R1.1-09: Local preference winning builds cloud sync patch with newer instrument & exact UTC selection timestamp (no refresh on routine sync)', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const userA = { id: 'r11-sync-patch-a' };

  const olderCloud = {
    customKey: 'preserved',
    activeInstrument: 'guitar',
    instrumentPreferenceConfirmed: true,
    instrumentPreferenceUpdatedAt: TS_DEC_1,
    instrumentPreferenceConfirmedAt: TS_DEC_1
  };

  registry.selectInstrument('piano', { storage: mem, state: {}, user: userA });
  onboarding.recordExplicitInstrumentPreference('piano', { storage: mem, user: userA, source: 'settings', timestamp: TS_DEC_2 });

  // Build sync patch -> must carry Piano + exact Dec 2 UTC timestamp + preserve customKey
  const patch1 = onboarding.buildProfileLearningStatePatch(olderCloud, { activeInstrument: 'piano', rating: 500 }, { storage: mem, user: userA });
  assert.strictEqual(patch1.customKey, 'preserved');
  assert.strictEqual(patch1.activeInstrument, 'piano');
  assert.strictEqual(patch1.instrumentPreferenceConfirmed, true);
  assert.strictEqual(patch1.instrumentPreferenceUpdatedAt, TS_DEC_2);
  assert.strictEqual(patch1.instrumentPreferenceConfirmedAt, TS_DEC_2);

  // Routine second sync later must NOT mutate/refresh the selection timestamp
  const patch2 = onboarding.buildProfileLearningStatePatch(patch1, { activeInstrument: 'piano', rating: 520 }, { storage: mem, user: userA });
  assert.strictEqual(patch2.instrumentPreferenceUpdatedAt, TS_DEC_2, 'Routine sync must never bump selection timestamp');
});

test('R1.1-10: Cloud preference winning updates local persistence and subsequent hydration is a loop-safe no-op', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const userA = { id: 'r11-cloud-win-a' };

  registry.selectInstrument('guitar', { storage: mem, state: {}, user: userA });
  onboarding.recordExplicitInstrumentPreference('guitar', { storage: mem, user: userA, source: 'settings', timestamp: TS_DEC_1 });

  const cloudState = {
    activeInstrument: 'piano',
    instrumentPreferenceConfirmed: true,
    instrumentPreferenceUpdatedAt: TS_DEC_2
  };

  // First hydration: cloud wins, updates local, no upload needed
  const tok1 = onboarding.beginAccountHydration(userA);
  const res1 = onboarding.applyHydratedCloudPreference({
    token: tok1, user: userA, currentUser: userA, storage: mem, registry, cloudLearningState: cloudState
  });
  assert.strictEqual(res1.winner, 'cloud');
  assert.strictEqual(res1.applied, true);
  assert.strictEqual(res1.needsCloudSync, false);
  assert.strictEqual(registry.getActiveId(mem, userA), 'piano');

  // Second hydration with same cloud state: equal -> no-op, zero writes, zero loop
  const tok2 = onboarding.beginAccountHydration(userA);
  const res2 = onboarding.applyHydratedCloudPreference({
    token: tok2, user: userA, currentUser: userA, storage: mem, registry, cloudLearningState: cloudState
  });
  assert.strictEqual(res2.winner, 'equal');
  assert.strictEqual(res2.applied, false);
  assert.strictEqual(res2.needsCloudSync, false);
});

test('R1.1-11: Equal timestamps (including timezone offset equivalents) do not cause synchronization loops', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const userA = { id: 'r11-equal-ts' };

  // Local stored in UTC, cloud returns same instant with +05:30 offset
  registry.selectInstrument('piano', { storage: mem, state: {}, user: userA });
  onboarding.recordExplicitInstrumentPreference('piano', { storage: mem, user: userA, source: 'settings', timestamp: '2026-12-02T10:00:00.000Z' });

  const tok = onboarding.beginAccountHydration(userA);
  const res = onboarding.applyHydratedCloudPreference({
    token: tok,
    user: userA,
    currentUser: userA,
    storage: mem,
    registry,
    cloudLearningState: {
      activeInstrument: 'piano',
      instrumentPreferenceConfirmed: true,
      instrumentPreferenceUpdatedAt: '2026-12-02T15:30:00+05:30'
    }
  });
  assert.strictEqual(res.winner, 'equal');
  assert.strictEqual(res.applied, false);
  assert.strictEqual(res.needsCloudSync, false);
});

test('R1.1-12: Missing or invalid timestamps are handled safely and conservatively', () => {
  onboarding.resetVolatileStateForTests();

  assert.strictEqual(onboarding.normalizeUtcTimestamp('not-a-timestamp').valid, false);
  assert.strictEqual(onboarding.normalizeUtcTimestamp(null).valid, false);
  assert.strictEqual(onboarding.normalizeUtcTimestamp('').valid, false);
  assert.strictEqual(onboarding.normalizeUtcTimestamp(NaN).valid, false);

  // Case 1: Valid local timestamp beats missing/invalid cloud timestamp
  const mem1 = createMemoryStorage();
  const u1 = { id: 'r11-ts-1' };
  registry.selectInstrument('piano', { storage: mem1, state: {}, user: u1 });
  onboarding.recordExplicitInstrumentPreference('piano', { storage: mem1, user: u1, source: 'settings', timestamp: TS_DEC_2 });
  const r1 = onboarding.applyHydratedCloudPreference({
    user: u1, currentUser: u1, storage: mem1, registry,
    cloudLearningState: { activeInstrument: 'guitar', instrumentPreferenceConfirmed: true, instrumentPreferenceUpdatedAt: 'invalid-date' }
  });
  assert.strictEqual(r1.winner, 'local');
  assert.strictEqual(r1.needsCloudSync, true);
  assert.strictEqual(registry.getActiveId(mem1, u1), 'piano');

  // Case 2: Valid cloud timestamp beats missing local timestamp
  const mem2 = createMemoryStorage();
  const u2 = { id: 'r11-ts-2' };
  registry.selectInstrument('guitar', { storage: mem2, state: {}, user: u2 });
  onboarding.recordExplicitInstrumentPreference('guitar', { storage: mem2, user: u2, source: 'settings', timestamp: null, preserveMissingTimestamp: true });
  const r2 = onboarding.applyHydratedCloudPreference({
    user: u2, currentUser: u2, storage: mem2, registry,
    cloudLearningState: { activeInstrument: 'piano', instrumentPreferenceConfirmed: true, instrumentPreferenceUpdatedAt: TS_DEC_2 }
  });
  assert.strictEqual(r2.winner, 'cloud');
  assert.strictEqual(r2.applied, true);
  assert.strictEqual(registry.getActiveId(mem2, u2), 'piano');

  // Case 3: Both timestamps missing & different instruments -> conservatively preserve local without clobbering
  const mem3 = createMemoryStorage();
  const u3 = { id: 'r11-ts-3' };
  registry.selectInstrument('bass', { storage: mem3, state: {}, user: u3 });
  onboarding.recordExplicitInstrumentPreference('bass', { storage: mem3, user: u3, source: 'settings', timestamp: null, preserveMissingTimestamp: true });
  const r3 = onboarding.applyHydratedCloudPreference({
    user: u3, currentUser: u3, storage: mem3, registry,
    cloudLearningState: { activeInstrument: 'guitar', instrumentPreferenceConfirmed: true }
  });
  assert.strictEqual(r3.winner, 'local');
  assert.strictEqual(r3.applied, false);
  assert.strictEqual(r3.needsCloudSync, false);
  assert.strictEqual(registry.getActiveId(mem3, u3), 'bass');
});

test('R1.1-13: Full sequence (Guest Guitar -> A signs in -> A Piano -> B signs in -> B Ukulele -> A signs in again) + R1.1 wiring', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const userA = { id: 'r11-seq-a' };
  const userB = { id: 'r11-seq-b' };

  // 1. Guest selects Guitar
  registry.selectInstrument('guitar', { storage: mem, state: {}, user: null });
  onboarding.recordExplicitInstrumentPreference('guitar', { storage: mem, user: null, source: 'onboarding', timestamp: TS_DEC_1 });

  // 2. Account A signs in (older cloud Guitar Dec 1)
  let tok = onboarding.beginAccountHydration(userA);
  onboarding.applyHydratedCloudPreference({
    token: tok, user: userA, currentUser: userA, storage: mem, registry,
    cloudLearningState: { activeInstrument: 'guitar', instrumentPreferenceConfirmed: true, instrumentPreferenceUpdatedAt: TS_DEC_1 }
  });
  assert.strictEqual(registry.getActiveId(mem, userA), 'guitar');

  // 3. Account A selects Piano (Dec 2)
  registry.selectInstrument('piano', { storage: mem, state: {}, user: userA });
  onboarding.recordExplicitInstrumentPreference('piano', { storage: mem, user: userA, source: 'settings', timestamp: TS_DEC_2 });
  const cloudAUpdated = onboarding.buildProfileLearningStatePatch(
    { activeInstrument: 'guitar', instrumentPreferenceConfirmed: true, instrumentPreferenceUpdatedAt: TS_DEC_1 },
    { activeInstrument: 'piano' },
    { storage: mem, user: userA }
  );
  assert.strictEqual(cloudAUpdated.activeInstrument, 'piano');
  assert.strictEqual(cloudAUpdated.instrumentPreferenceUpdatedAt, TS_DEC_2);

  // 4. Account B signs in -> selects Ukulele (Dec 2)
  tok = onboarding.beginAccountHydration(userB);
  registry.selectInstrument('ukulele', { storage: mem, state: {}, user: userB });
  onboarding.recordExplicitInstrumentPreference('ukulele', { storage: mem, user: userB, source: 'onboarding', timestamp: TS_DEC_2 });
  assert.strictEqual(registry.getActiveId(mem, userB), 'ukulele');

  // 5. Account A signs in again (even if an older cloud snapshot Dec 1 arrived first, A's Dec 2 Piano wins!)
  tok = onboarding.beginAccountHydration(userA);
  const reSignRes = onboarding.applyHydratedCloudPreference({
    token: tok, user: userA, currentUser: userA, storage: mem, registry,
    cloudLearningState: { activeInstrument: 'guitar', instrumentPreferenceConfirmed: true, instrumentPreferenceUpdatedAt: TS_DEC_1 }
  });
  assert.strictEqual(reSignRes.winner, 'local');
  assert.strictEqual(reSignRes.needsCloudSync, true);
  assert.strictEqual(registry.getActiveId(mem, userA), 'piano');
  assert.strictEqual(registry.getActiveId(mem, userB), 'ukulele');

  // 6. Sign out -> Guest retains Guitar
  onboarding.invalidateAccountHydration(null);
  assert.strictEqual(registry.getActiveId(mem, null), 'guitar');

  // Verify R1.1 metadata and loop-safe wiring in index.html
  assert.strictEqual(config.APP_META.baselineReleaseId, '7.2.4-m2.3-R1.1');
  assert(html.includes('prefRes && prefRes.needsCloudSync'), 'index.html must use loop-safe needsCloudSync check after pull');
  assert(html.includes('return { ok: true, preferenceResolution };'), 'pullAndMergeCloudProgress must return preferenceResolution');
});

(async () => {
  try {
    for (const t of tests) {
      await t.fn();
      passed++;
      console.log(`  ✓ ${t.name}`);
    }
    console.log(`\nALL ${passed}/${passed} M2.3-R1.1 LATEST-SELECTION PRECEDENCE TESTS PASSED!`);
  } catch (err) {
    console.error('M2.3-R1.1 TEST FAILURE:', err);
    process.exit(1);
  }
})();
