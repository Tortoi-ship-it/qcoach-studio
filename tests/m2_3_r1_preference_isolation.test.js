#!/usr/bin/env node
/**
 * QCoach Studio M2.3-R1 — Instrument Preference Persistence & Account Isolation Test Suite
 *
 * Mandatory Test Groups (per M2.3-R1 Remediation Developer Specification):
 * - Group A: Account isolation (Account A Guitar, Account B Piano, Account A restores Guitar, B retains Piano)
 * - Group B: Guest isolation (Guest Ukulele -> Account A Guitar -> Account A Piano -> Sign Out -> Guest Ukulele restored)
 * - Group C: First-run behaviour (New account with no confirmed preference + historical progress on 1 instrument + different global browser preference -> never silently confirms browser instrument; triggers first-run onboarding)
 * - Group D: Persistence across simulated refresh & logout/login (Account A Guitar persists; other account unchanged)
 * - Group E: Asynchronous synchronization (Delayed profile hydration beats guest preference; stale async responses discarded; account switch invalidates previous state)
 * - Group F: Progress integrity (Multi-instrument progress across multiple accounts & guest remains intact after instrument and account switches)
 * - Full Section 2.C Transition Sequence: Guest Guitar -> A signs in -> A Piano -> B signs in -> B Ukulele -> A signs in (Piano) -> Sign out (Guest Guitar)
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');

const config = require('../src/core/config.js');
const storage = require('../src/core/storage.js');
const onboarding = require('../src/core/onboarding.js');
const dashboard = require('../src/core/dashboard.js');
const cloudSync = require('../src/core/cloud-sync.js');
const { registry } = require('../src/instruments/index.js');

const ALL_SIX = ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];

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

console.log('=== QCoach Studio M2.3-R1 Instrument Preference Isolation Tests ===');

// =========================================================================
// TEST GROUP A — ACCOUNT ISOLATION
// =========================================================================
test('Group A — Account isolation: Account A selects Guitar, Account B selects Piano, Account A restores Guitar & B retains Piano', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const userA = { id: 'acct-A' };
  const userB = { id: 'acct-B' };

  // 1. Account A selects Guitar
  const selA = registry.selectInstrument('guitar', { storage: mem, state: {}, user: userA });
  assert.strictEqual(selA.ok, true);
  onboarding.recordExplicitInstrumentPreference('guitar', { storage: mem, user: userA, source: 'settings' });
  assert.strictEqual(registry.getActiveId(mem, userA), 'guitar');

  // 2. Account B selects Piano
  const selB = registry.selectInstrument('piano', { storage: mem, state: {}, user: userB });
  assert.strictEqual(selB.ok, true);
  onboarding.recordExplicitInstrumentPreference('piano', { storage: mem, user: userB, source: 'settings' });
  assert.strictEqual(registry.getActiveId(mem, userB), 'piano');

  // 3 & 4. Account A logs in again -> Guitar is restored
  assert.strictEqual(registry.getActiveId(mem, userA), 'guitar');
  const statusA = onboarding.resolveInstrumentPreferenceStatus({ storage: mem, user: userA });
  assert.strictEqual(statusA.status, 'confirmed');
  assert.strictEqual(statusA.instrumentId, 'guitar');

  // 5. Account B still retains Piano
  assert.strictEqual(registry.getActiveId(mem, userB), 'piano');
  const statusB = onboarding.resolveInstrumentPreferenceStatus({ storage: mem, user: userB });
  assert.strictEqual(statusB.status, 'confirmed');
  assert.strictEqual(statusB.instrumentId, 'piano');
});

// =========================================================================
// TEST GROUP B — GUEST ISOLATION
// =========================================================================
test('Group B — Guest isolation: Guest Ukulele preserved across Account A Guitar/Piano sign-in and sign-out', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const userA = { id: 'acct-A-guest-iso' };

  // 1. Guest selects Ukulele
  const guestSel = onboarding.completeOnboarding({
    instrumentId: 'ukulele',
    optionalGoal: 'basics',
    storage: mem,
    registry,
    state: {},
    user: null
  });
  assert.strictEqual(guestSel.ok, true);
  assert.strictEqual(registry.getActiveId(mem, null), 'ukulele');

  // 2 & 3. Account A signs in with Guitar already saved in cloud -> Guitar restored for A
  const tokenA = onboarding.beginAccountHydration(userA);
  const hydA = onboarding.applyHydratedCloudPreference({
    token: tokenA,
    user: userA,
    currentUser: userA,
    storage: mem,
    registry,
    cloudLearningState: { activeInstrument: 'guitar', instrumentPreferenceConfirmed: true, instrumentPreferenceSource: 'onboarding' }
  });
  assert.strictEqual(hydA.applied, true);
  assert.strictEqual(registry.getActiveId(mem, userA), 'guitar');

  // 4. Account A selects Piano
  registry.selectInstrument('piano', { storage: mem, state: {}, user: userA });
  onboarding.recordExplicitInstrumentPreference('piano', { storage: mem, user: userA, source: 'settings' });
  assert.strictEqual(registry.getActiveId(mem, userA), 'piano');

  // 5 & 6. Account A signs out -> Guest Ukulele is restored untouched
  onboarding.invalidateAccountHydration(null);
  assert.strictEqual(registry.getActiveId(mem, null), 'ukulele');
  assert.strictEqual(storage.getSavedInstrumentPreference({ storage: mem, registry, user: null }), 'ukulele');
  // And Account A still retains Piano for its next sign-in
  assert.strictEqual(registry.getActiveId(mem, userA), 'piano');
});

// =========================================================================
// TEST GROUP C — FIRST-RUN BEHAVIOUR (DEFECT REGRESSION)
// =========================================================================
test('Group C — First-run behaviour: New account with historical progress on 1 instrument + different global browser instrument does NOT silently confirm browser instrument', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const newAcct = { id: 'acct-new-with-history' };

  // 3. Global browser preference contains a different instrument (e.g., Guest picked Guitar)
  mem.setItem('qcoach_active_instrument_v1', 'guitar');
  mem.setItem('qcoach_guest_active_instrument_v1', 'guitar');

  // 2. Historical progress exists for one instrument under this account (e.g., Ukulele scorecards)
  storage.setDrillScorecardsMap({
    'drill-ch-c': { drill_id: 'drill-ch-c', best_score: 88, passed: true, attempt_count: 1 }
  }, { storage: mem, user: newAcct, instrumentId: 'ukulele' });

  // 1 & 4. New account has no confirmed preference -> MUST NOT confirm global 'guitar' as account preference
  const status = onboarding.resolveInstrumentPreferenceStatus({
    storage: mem,
    user: newAcct,
    cloudLearningState: {}
  });
  assert.strictEqual(status.status, onboarding.PREFERENCE_STATES.UNCONFIRMED);
  assert.strictEqual(status.confirmed, false);
  assert.strictEqual(status.instrumentId, null);

  // 5. Established first-run onboarding prompt triggers
  assert.strictEqual(onboarding.shouldShowOnboarding({ storage: mem, user: newAcct, cloudLearningState: {} }), true);

  // Also verify buildProfileLearningStatePatch does NOT leak guest's 'guitar' into the new account's cloud profile
  const patch = onboarding.buildProfileLearningStatePatch({}, { activeInstrument: 'guitar', rating: 400 }, { storage: mem, user: newAcct });
  assert.strictEqual(patch.activeInstrument, undefined, 'Unconfirmed account must not push guest/fallback activeInstrument to cloud');
  assert.strictEqual(patch.instrumentPreferenceConfirmed, undefined);

  // Historical progress remains completely intact
  const preservedCards = storage.getDrillScorecardsMap({ storage: mem, user: newAcct, instrumentId: 'ukulele' });
  assert.strictEqual(preservedCards['drill-ch-c'].best_score, 88);
});

// =========================================================================
// TEST GROUP D — PERSISTENCE ACROSS REFRESH & LOGOUT/LOGIN
// =========================================================================
test('Group D — Persistence: Account A Guitar persists across simulated refresh and logout/login while Account B remains unchanged', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const userA = { id: 'acct-A-persist' };
  const userB = { id: 'acct-B-persist' };

  // Pre-seed Account B with Harmonium
  registry.selectInstrument('harmonium', { storage: mem, state: {}, user: userB });
  onboarding.recordExplicitInstrumentPreference('harmonium', { storage: mem, user: userB, source: 'settings' });

  // 1. Account A selects Guitar (and simulates cloud profile persistence)
  registry.selectInstrument('guitar', { storage: mem, state: {}, user: userA });
  onboarding.recordExplicitInstrumentPreference('guitar', { storage: mem, user: userA, source: 'settings' });
  const cloudProfileA = onboarding.buildProfileLearningStatePatch({}, { activeInstrument: 'guitar' }, { storage: mem, user: userA });
  assert.strictEqual(cloudProfileA.activeInstrument, 'guitar');
  assert.strictEqual(cloudProfileA.instrumentPreferenceConfirmed, true);

  // 2 & 3. Simulate application refresh (clear volatile memory; reload from persistent storage)
  onboarding.resetVolatileStateForTests();
  assert.strictEqual(registry.getActiveId(mem, userA), 'guitar');
  assert.strictEqual(onboarding.shouldShowOnboarding({ storage: mem, user: userA, cloudLearningState: cloudProfileA }), false);

  // 4 & 5. Simulate logout (to Guest) and re-login on a fresh device (empty localStorage, hydrated from cloudProfileA)
  onboarding.invalidateAccountHydration(null);
  const freshDeviceMem = createMemoryStorage();
  freshDeviceMem.setItem('qcoach_guest_active_instrument_v1', 'bass');
  freshDeviceMem.setItem('qcoach_active_instrument_v1', 'bass');
  const tok = onboarding.beginAccountHydration(userA);
  const hyd = onboarding.applyHydratedCloudPreference({
    token: tok,
    user: userA,
    currentUser: userA,
    storage: freshDeviceMem,
    registry,
    cloudLearningState: cloudProfileA
  });
  assert.strictEqual(hyd.applied, true);
  assert.strictEqual(registry.getActiveId(freshDeviceMem, userA), 'guitar');
  // Fresh device's guest preference ('bass') was NOT clobbered by Account A login
  assert.strictEqual(registry.getActiveId(freshDeviceMem, null), 'bass');

  // 6. Account B's preference remains unchanged ('harmonium')
  assert.strictEqual(registry.getActiveId(mem, userB), 'harmonium');
});

// =========================================================================
// TEST GROUP E — ASYNCHRONOUS SYNCHRONIZATION & HYDRATION RACE SAFETY
// =========================================================================
test('Group E — Async synchronization: Delayed profile hydration beats guest preference, stale async responses are discarded, account switch invalidates prior state', async () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const userA = { id: 'acct-A-async' };
  const userB = { id: 'acct-B-async' };

  // 2. Set a different guest browser preference ('harmonica')
  registry.selectInstrument('harmonica', { storage: mem, state: {}, user: null });
  assert.strictEqual(registry.getActiveId(mem, null), 'harmonica');

  // 1 & 3. Simulate delayed Account A profile hydration ('piano')
  const tokA = onboarding.beginAccountHydration(userA);
  await new Promise((r) => setTimeout(r, 15));
  const resA = onboarding.applyHydratedCloudPreference({
    token: tokA,
    user: userA,
    currentUser: userA,
    storage: mem,
    registry,
    cloudLearningState: { activeInstrument: 'piano', instrumentPreferenceConfirmed: true, instrumentPreferenceSource: 'cloud_profile' }
  });
  assert.strictEqual(resA.applied, true);
  assert.strictEqual(resA.stale, false);
  assert.strictEqual(registry.getActiveId(mem, userA), 'piano', 'Account preference must win after hydration');
  assert.strictEqual(registry.getActiveId(mem, null), 'harmonica', 'Guest preference must remain untouched');

  // 4 & 5. Start slow hydration for Account A ('guitar'), then switch to Account B ('bass') before A resolves
  const slowTokA = onboarding.beginAccountHydration(userA);
  // Switch to Account B -> invalidates Account A's in-flight hydration
  const tokB = onboarding.beginAccountHydration(userB);
  const resB = onboarding.applyHydratedCloudPreference({
    token: tokB,
    user: userB,
    currentUser: userB,
    storage: mem,
    registry,
    cloudLearningState: { activeInstrument: 'bass', instrumentPreferenceConfirmed: true, instrumentPreferenceSource: 'cloud_profile' }
  });
  assert.strictEqual(resB.applied, true);
  assert.strictEqual(registry.getActiveId(mem, userB), 'bass');

  // Now Account A's stale delayed response arrives -> MUST be discarded!
  const staleResA = onboarding.applyHydratedCloudPreference({
    token: slowTokA,
    user: userA,
    currentUser: userB,
    storage: mem,
    registry,
    cloudLearningState: { activeInstrument: 'guitar', instrumentPreferenceConfirmed: true }
  });
  assert.strictEqual(staleResA.applied, false);
  assert.strictEqual(staleResA.stale, true);
  assert.strictEqual(registry.getActiveId(mem, userB), 'bass', 'Stale Account A response must not overwrite active Account B');
  assert.strictEqual(registry.getActiveId(mem, userA), 'piano', 'Stale response must not mutate Account A stored preference either');
});

// =========================================================================
// TEST GROUP F — PROGRESS INTEGRITY
// =========================================================================
test('Group F — Progress integrity: Multi-instrument & multi-account progress preserved across instrument and account switches', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const userA = { id: 'acct-A-prog' };
  const userB = { id: 'acct-B-prog' };
  const scopes = [null, userA, userB];

  // 1. Create distinct drill scorecards and song progress for multiple instruments across Guest, A, B
  scopes.forEach((u, sIdx) => {
    ALL_SIX.forEach((inst, iIdx) => {
      storage.setDrillScorecardsMap({
        [`drill_${sIdx}_${inst}`]: { drill_id: `drill_${sIdx}_${inst}`, best_score: 70 + sIdx * 5 + iIdx, passed: true, attempt_count: 1 }
      }, { storage: mem, user: u, instrumentId: inst });
      cloudSync.recordLocalSongProgress({
        storage: mem,
        user: u,
        instrumentId: inst,
        title: 'Amazing Grace',
        bestListenScore: 60 + sIdx * 8 + iIdx,
        loopsCompleted: sIdx + 1,
        maxCleanBpm: 72 + iIdx * 2
      });
    });
  });

  // 2 & 3. Switch rapidly between instruments and accounts
  registry.selectInstrument('guitar', { storage: mem, state: {}, user: null });
  registry.selectInstrument('piano', { storage: mem, state: {}, user: userA });
  registry.selectInstrument('harmonium', { storage: mem, state: {}, user: userB });
  registry.selectInstrument('bass', { storage: mem, state: {}, user: userA });
  registry.selectInstrument('ukulele', { storage: mem, state: {}, user: null });

  // 4. Verify all progress remains intact and associated with its original account and instrument
  scopes.forEach((u, sIdx) => {
    ALL_SIX.forEach((inst, iIdx) => {
      const cards = storage.getDrillScorecardsMap({ storage: mem, user: u, instrumentId: inst });
      assert.deepStrictEqual(Object.keys(cards), [`drill_${sIdx}_${inst}`]);
      assert.strictEqual(cards[`drill_${sIdx}_${inst}`].best_score, 70 + sIdx * 5 + iIdx);

      const songs = cloudSync.getScopedSongProgressMap({ storage: mem, user: u, instrumentId: inst });
      assert.strictEqual(songs.amazing_grace.best_listen_score, 60 + sIdx * 8 + iIdx);
      assert.strictEqual(songs.amazing_grace.instrument, inst);
    });
  });
});

// =========================================================================
// SECTION 2.C EXACT TRANSITION SEQUENCE + INDEX.HTML WIRING CHECK
// =========================================================================
test('Section 2.C Full Sequence & Wiring: Guest Guitar -> A signs in -> A Piano -> B signs in -> B Ukulele -> A signs in (Piano) -> Sign out (Guest Guitar)', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const userA = { id: 'seq-A' };
  const userB = { id: 'seq-B' };

  // Pre-existing cloud preferences for A (Harmonica) and B (Bass)
  const cloudA = { activeInstrument: 'harmonica', instrumentPreferenceConfirmed: true };
  const cloudB = { activeInstrument: 'bass', instrumentPreferenceConfirmed: true };

  // 1. Guest selects Guitar -> Browser remembers Guitar
  registry.selectInstrument('guitar', { storage: mem, state: {}, user: null });
  onboarding.recordExplicitInstrumentPreference('guitar', { storage: mem, user: null, source: 'onboarding' });
  assert.strictEqual(registry.getActiveId(mem, null), 'guitar');

  // 2. Account A signs in -> Restore A's saved preference (Harmonica)
  let tok = onboarding.beginAccountHydration(userA);
  onboarding.applyHydratedCloudPreference({ token: tok, user: userA, currentUser: userA, storage: mem, registry, cloudLearningState: cloudA });
  assert.strictEqual(registry.getActiveId(mem, userA), 'harmonica');

  // 3. Account A selects Piano -> Save Piano to A
  registry.selectInstrument('piano', { storage: mem, state: {}, user: userA });
  onboarding.recordExplicitInstrumentPreference('piano', { storage: mem, user: userA, source: 'settings' });
  const updatedCloudA = onboarding.buildProfileLearningStatePatch(cloudA, { activeInstrument: 'piano' }, { storage: mem, user: userA });
  assert.strictEqual(updatedCloudA.activeInstrument, 'piano');
  assert.strictEqual(registry.getActiveId(mem, userA), 'piano');

  // 4. Account B signs in -> Restore B's saved preference (Bass)
  tok = onboarding.beginAccountHydration(userB);
  onboarding.applyHydratedCloudPreference({ token: tok, user: userB, currentUser: userB, storage: mem, registry, cloudLearningState: cloudB });
  assert.strictEqual(registry.getActiveId(mem, userB), 'bass');

  // 5. Account B selects Ukulele -> Save Ukulele to B
  registry.selectInstrument('ukulele', { storage: mem, state: {}, user: userB });
  onboarding.recordExplicitInstrumentPreference('ukulele', { storage: mem, user: userB, source: 'settings' });
  assert.strictEqual(registry.getActiveId(mem, userB), 'ukulele');

  // 6. Account A signs in again -> Restore Piano
  tok = onboarding.beginAccountHydration(userA);
  onboarding.applyHydratedCloudPreference({ token: tok, user: userA, currentUser: userA, storage: mem, registry, cloudLearningState: updatedCloudA });
  assert.strictEqual(registry.getActiveId(mem, userA), 'piano');

  // 7. User signs out -> Restore guest browser preference, Guitar
  onboarding.invalidateAccountHydration(null);
  assert.strictEqual(registry.getActiveId(mem, null), 'guitar');

  // Verify M2.3-R1 metadata & index.html wiring
  assert.strictEqual(config.APP_META.releaseId, '7.3.2.2-m3.2.1.2');
  assert(html.includes('QCoach.onboarding.applyHydratedCloudPreference('), 'index.html must apply cloud preference via applyHydratedCloudPreference');
  assert(html.includes('QCoach.onboarding.invalidateAccountHydration('), 'index.html must invalidate hydration epoch on auth change/sign-out');
  assert(html.includes('QCoach.storage.getActiveInstrumentId(localStorage, QCoach.instruments, activeUser)'), 'index.html getActiveInstrument must delegate to context-isolated storage');
  assert(html.includes('QCoach.instruments.selectInstrument(instId, { state, user: qcoachCloudUser })'), 'Settings selector must pass active user context');
});

(async () => {
  try {
    for (const t of tests) {
      await t.fn();
      passed++;
      console.log(`  ✓ ${t.name}`);
    }
    console.log(`\nALL ${passed}/${passed} M2.3-R1 INSTRUMENT PREFERENCE ISOLATION TESTS PASSED!`);
  } catch (err) {
    console.error('M2.3-R1 TEST FAILURE:', err);
    process.exit(1);
  }
})();
