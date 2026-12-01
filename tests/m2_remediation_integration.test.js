#!/usr/bin/env node
/**
 * QCoach Studio M2 Remediation — Application Integration Test Suite
 *
 * Proves resolution of all Independent QA Review findings:
 * - Blocker A: Complete 6-instrument guest-to-account migration persistence & strict completion rule
 * - Blocker B: Instrument-scoped song_progress sync matching M2 schema (user_id,instrument,song_norm_key)
 * - Blocker C: Server-authoritative entitlement integration across startup, auth, account switch & sign-out
 * - Sync Status Finding: Truthful dashboard sync status ('Signed in · sync available', 'Synced' + timestamp, 'Sync failed')
 *
 * Test provenance:
 * - Exercises real M2 application modules (src/core/cloud-sync.js, progress-migration.js,
 *   entitlements.js, dashboard.js) and verifies real index.html wiring.
 * - Uses a mocked Supabase client to assert exact table names, payloads, and conflict keys.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');

const storage = require('../src/core/storage.js');
const progressMigration = require('../src/core/progress-migration.js');
const entitlements = require('../src/core/entitlements.js');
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

/**
 * Realistic mocked Supabase client that records every upsert/select/rpc call,
 * stores rows keyed by table + composite conflict key, and can inject errors/rejections.
 */
function createMockSupabase(opts) {
  const options = opts || {};
  const calls = { upserts: [], selects: [], rpcs: [] };
  const tables = {
    profiles: new Map(),
    instrument_learning_states: new Map(),
    drill_scorecards: new Map(),
    song_progress: new Map(),
    guest_progress_migrations: new Map()
  };

  function rowKey(table, row, onConflict) {
    if (!onConflict) return row.id || JSON.stringify(row);
    return onConflict.split(',').map((c) => String(row[c.trim()] ?? '')).join('|');
  }

  return {
    calls,
    tables,
    from(table) {
      return {
        async upsert(payload, upsertOpts) {
          const rows = Array.isArray(payload) ? payload : [payload];
          calls.upserts.push({ table, rows, options: upsertOpts || {} });
          if (options.rejectTable === table) {
            throw new Error(`Simulated network rejection on ${table}`);
          }
          if (options.missingResponseTable === table) {
            return null;
          }
          if (options.errorTable === table) {
            return { data: null, error: { message: `Simulated Supabase error on ${table}` } };
          }
          const tbl = tables[table] || (tables[table] = new Map());
          for (const r of rows) {
            tbl.set(rowKey(table, r, upsertOpts && upsertOpts.onConflict), Object.assign({}, r));
          }
          return { data: rows, error: null };
        },
        select() {
          return {
            eq(col, val) {
              calls.selects.push({ table, col, val });
              const run = async () => {
                if (options.selectErrorTable === table) {
                  return { data: null, error: { message: `Simulated select error on ${table}` } };
                }
                if (options.selectRejectTable === table) {
                  throw new Error(`Simulated select rejection on ${table}`);
                }
                const tbl = tables[table] || new Map();
                const matched = Array.from(tbl.values()).filter((r) => String(r[col]) === String(val));
                return { data: matched, error: null };
              };
              const p = run();
              p.maybeSingle = async () => {
                const res = await p;
                if (res.error) return res;
                return { data: res.data[0] || null, error: null };
              };
              return p;
            }
          };
        }
      };
    },
    async rpc(fnName) {
      calls.rpcs.push({ fnName });
      if (typeof options.rpcHandler === 'function') {
        return options.rpcHandler(fnName);
      }
      return { data: null, error: { message: 'RPC not configured' } };
    }
  };
}

let passed = 0;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

console.log('=== QCoach Studio M2 Remediation Integration Tests ===');

// =========================================================================
// BLOCKER A: COMPLETE 6-INSTRUMENT GUEST-TO-ACCOUNT MIGRATION PERSISTENCE
// =========================================================================

test('Blocker-A1: Migration persists ALL SIX instruments to M2 backend tables and marks completed only after verification', async () => {
  const mem = createMemoryStorage();
  mem.setItem('qcoach_acct_guest_streak_count', '5');
  mem.setItem('qcoach_acct_guest_streak_last_date', '2026-12-01');
  mem.setItem('qcoach_active_instrument_v1', 'harmonium');

  // Seed guest progress across ALL 6 instruments (scorecards + song progress)
  for (const [idx, inst] of ALL_SIX.entries()) {
    const pfx = storage.getActiveUserScopePrefix({ user: null, instrumentId: inst });
    mem.setItem(pfx + 'drill_scorecards_v2', JSON.stringify({
      [`drill_${inst}_01`]: {
        drill_id: `drill_${inst}_01`,
        best_score: 80 + idx,
        passed: true,
        attempt_count: 2,
        verification_status: 'client_reported'
      }
    }));
    mem.setItem(pfx + 'song_progress_v1', JSON.stringify({
      amazing_grace: {
        song_norm_key: 'amazing_grace',
        instrument: inst,
        best_listen_score: 75 + idx,
        stars: 2,
        loops_completed: 2,
        max_clean_bpm: 78 + idx
      }
    }));
  }

  // Existing account has stronger ukulele progress and unique piano progress
  const existingAccountState = {
    account: { streak: { count: 7, lastDate: '2026-12-01' }, activeInstrument: 'guitar', skillLevel: 'intermediate', setlist: null },
    instruments: {
      ukulele: {
        instrument: 'ukulele',
        scorecards: {
          drill_ukulele_01: { drill_id: 'drill_ukulele_01', best_score: 96, passed: true, attempt_count: 3, verification_status: 'client_reported' },
          drill_ukulele_verified: { drill_id: 'drill_ukulele_verified', best_score: 90, passed: true, attempt_count: 1, verification_status: 'server_verified' }
        },
        songProgress: {}, proficiency: {}, chordHistory: {}, todayDate: '', todayLessons: 0, chordRushBest: 0, dailyPlans: {}, lastActivity: null
      },
      piano: {
        instrument: 'piano',
        scorecards: {
          drill_piano_existing: { drill_id: 'drill_piano_existing', best_score: 88, passed: true, attempt_count: 2, verification_status: 'client_reported' }
        },
        songProgress: {}, proficiency: {}, chordHistory: {}, todayDate: '', todayLessons: 0, chordRushBest: 0, dailyPlans: {}, lastActivity: null
      }
    }
  };

  const sb = createMockSupabase();
  const user = { id: 'acct-remed-1', email: 'learner@example.test' };
  const snap = progressMigration.captureGuestSnapshot({ storage: mem });

  const res = await progressMigration.executeGuestMigration({
    targetUserId: user.id,
    guestSnapshot: snap,
    accountState: existingAccountState,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async (mergedPayload, meta) => cloudSync.persistMergedGuestMigration({
      supabaseClient: sb,
      user,
      merged: mergedPayload,
      meta,
      navigator: { onLine: true }
    })
  });

  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.status, 'completed');

  // Verify ALL 6 instruments were written to instrument_learning_states, drill_scorecards, and song_progress
  assert.strictEqual(sb.tables.instrument_learning_states.size, 6, 'All 6 instruments must be persisted in instrument_learning_states');
  assert.strictEqual(sb.tables.song_progress.size, 6, 'All 6 instrument song_progress records must be persisted independently');
  assert.strictEqual(sb.tables.guest_progress_migrations.size, 1, 'Migration ledger record must be persisted');

  // Better existing account progress (96 > 80) is NOT downgraded, and existing piano drill is preserved
  const ukeCard = sb.tables.drill_scorecards.get('acct-remed-1|ukulele|drill_ukulele_01');
  assert.strictEqual(ukeCard.best_score, 96, 'Stronger existing account score must not be downgraded');
  assert(sb.tables.drill_scorecards.has('acct-remed-1|piano|drill_piano_existing'), 'Existing account-only drill must be preserved');
  // server_verified row is NOT sent in client upsert
  assert(!sb.tables.drill_scorecards.has('acct-remed-1|ukulele|drill_ukulele_verified'), 'server_verified scorecard must not be client-upserted');

  // Repeated migration is strictly idempotent (zero duplicate writes or inflated counts)
  const upsertCountBefore = sb.calls.upserts.length;
  const repeat = await progressMigration.executeGuestMigration({
    targetUserId: user.id,
    guestSnapshot: snap,
    accountState: existingAccountState,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async (mergedPayload, meta) => cloudSync.persistMergedGuestMigration({
      supabaseClient: sb,
      user,
      merged: mergedPayload,
      meta,
      navigator: { onLine: true }
    })
  });
  assert.strictEqual(repeat.ok, true);
  assert.strictEqual(repeat.alreadyCompleted, true);
  assert.strictEqual(sb.calls.upserts.length, upsertCountBefore, 'Repeated migration must not duplicate remote writes');
});

test('Blocker-A2: Missing writer, Supabase { error }, rejected promise, missing response, and partial failure NEVER mark completed', async () => {
  const mem = createMemoryStorage();
  mem.setItem('qcoach_u_guest_drill_scorecards_v2', JSON.stringify({
    'u0-1': { drill_id: 'u0-1', best_score: 82, passed: true, attempt_count: 1, verification_status: 'client_reported' }
  }));
  const snap = progressMigration.captureGuestSnapshot({ storage: mem });
  const user = { id: 'acct-fail-check' };

  // 1. Missing remoteWriter MUST NOT mark completed
  const noWriter = await progressMigration.executeGuestMigration({
    targetUserId: user.id,
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge'
  });
  assert.strictEqual(noWriter.ok, false);
  assert.strictEqual(noWriter.status, 'retry_pending');
  assert.strictEqual(progressMigration.getMigrationStatus(user.id, { storage: mem }).status, 'retry_pending');
  assert(progressMigration.getSavedGuestSnapshot({ storage: mem }), 'Guest snapshot retained');

  // 2. Supabase { error } on song_progress (partial failure after profiles + instrument_learning_states succeeded)
  const sbPartialErr = createMockSupabase({ errorTable: 'song_progress' });
  const partialRes = await progressMigration.executeGuestMigration({
    targetUserId: user.id,
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async (mergedPayload, meta) => {
      // Seed a song so song_progress step executes and fails
      mergedPayload.instruments.ukulele.songProgress.amazing_grace = {
        song_norm_key: 'amazing_grace', instrument: 'ukulele', best_listen_score: 80, stars: 2, loops_completed: 1, max_clean_bpm: 76
      };
      return cloudSync.persistMergedGuestMigration({
        supabaseClient: sbPartialErr,
        user,
        merged: mergedPayload,
        meta,
        navigator: { onLine: true }
      });
    }
  });
  assert.strictEqual(partialRes.ok, false);
  assert.strictEqual(partialRes.status, 'retry_pending');
  assert.strictEqual(progressMigration.getMigrationStatus(user.id, { storage: mem }).status, 'retry_pending');

  // 3. Rejected promise on drill_scorecards
  const sbReject = createMockSupabase({ rejectTable: 'drill_scorecards' });
  const rejectRes = await progressMigration.executeGuestMigration({
    targetUserId: user.id,
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async (mergedPayload, meta) => cloudSync.persistMergedGuestMigration({
      supabaseClient: sbReject,
      user,
      merged: mergedPayload,
      meta,
      navigator: { onLine: true }
    })
  });
  assert.strictEqual(rejectRes.ok, false);
  assert.strictEqual(rejectRes.status, 'retry_pending');

  // 4. Missing response from Supabase
  const sbNull = createMockSupabase({ missingResponseTable: 'profiles' });
  const nullRes = await progressMigration.executeGuestMigration({
    targetUserId: user.id,
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async (mergedPayload, meta) => cloudSync.persistMergedGuestMigration({
      supabaseClient: sbNull,
      user,
      merged: mergedPayload,
      meta,
      navigator: { onLine: true }
    })
  });
  assert.strictEqual(nullRes.ok, false);
  assert.strictEqual(nullRes.status, 'retry_pending');

  // 5. Retry with healthy backend now succeeds safely
  const sbOk = createMockSupabase();
  const retryOk = await progressMigration.executeGuestMigration({
    targetUserId: user.id,
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async (mergedPayload, meta) => cloudSync.persistMergedGuestMigration({
      supabaseClient: sbOk,
      user,
      merged: mergedPayload,
      meta,
      navigator: { onLine: true }
    })
  });
  assert.strictEqual(retryOk.ok, true);
  assert.strictEqual(retryOk.status, 'completed');
});

// =========================================================================
// BLOCKER B: INSTRUMENT-SCOPED SONG PROGRESS SYNC (ALL 6 INSTRUMENTS)
// =========================================================================

test('Blocker-B1: Song progress sync writes instrument field & composite conflict key user_id,instrument,song_norm_key across all 6 instruments', async () => {
  const mem = createMemoryStorage();
  const user = { id: 'user-songs-6' };
  const sb = createMockSupabase();

  // Record the EXACT SAME song ("Amazing Grace") with distinct scores across all 6 instruments
  ALL_SIX.forEach((inst, i) => {
    cloudSync.recordLocalSongProgress({
      storage: mem,
      user,
      instrumentId: inst,
      title: 'Amazing Grace',
      bestListenScore: 70 + i * 5,
      loopsCompleted: i + 1,
      maxCleanBpm: 72 + i * 4
    });
  });

  const syncRes = await cloudSync.syncSongProgressForAllInstruments({
    supabaseClient: sb,
    user,
    storage: mem,
    navigator: { onLine: true }
  });

  assert.strictEqual(syncRes.ok, true);
  assert.strictEqual(syncRes.syncedCount, 6);
  assert.deepStrictEqual(syncRes.instrumentsSynced, ALL_SIX);

  // Assert exact conflict key & payload shape sent to mocked Supabase
  const call = sb.calls.upserts.find((c) => c.table === 'song_progress');
  assert(call, 'Expected song_progress upsert call');
  assert.strictEqual(call.options.onConflict, 'user_id,instrument,song_norm_key');
  assert.strictEqual(call.rows.length, 6);
  for (const row of call.rows) {
    assert.strictEqual(row.user_id, user.id);
    assert(ALL_SIX.includes(row.instrument), `Row must carry valid instrument: ${row.instrument}`);
    assert.strictEqual(row.song_norm_key, 'amazing_grace');
  }
  // All 6 rows stored as independent records in mock DB
  assert.strictEqual(sb.tables.song_progress.size, 6);

  // Pull back into a fresh device storage and verify all 6 instruments read back independently
  const freshMem = createMemoryStorage();
  const pullRes = await cloudSync.pullSongProgressForAllInstruments({
    supabaseClient: sb,
    user,
    storage: freshMem,
    navigator: { onLine: true }
  });
  assert.strictEqual(pullRes.ok, true);
  assert.strictEqual(pullRes.rowCount, 6);
  ALL_SIX.forEach((inst, i) => {
    const map = cloudSync.getScopedSongProgressMap({ storage: freshMem, user, instrumentId: inst });
    assert.strictEqual(map.amazing_grace.best_listen_score, 70 + i * 5, `${inst} score must remain isolated`);
    assert.strictEqual(map.amazing_grace.instrument, inst);
  });

  // Retrying sync is idempotent (still 6 rows in DB)
  const retrySync = await cloudSync.syncSongProgressForAllInstruments({
    supabaseClient: sb,
    user,
    storage: freshMem,
    navigator: { onLine: true }
  });
  assert.strictEqual(retrySync.ok, true);
  assert.strictEqual(sb.tables.song_progress.size, 6);
});

test('Blocker-B2: Song progress sync surfaces Supabase errors and preserves local progress when offline', async () => {
  const mem = createMemoryStorage();
  const user = { id: 'user-songs-err' };
  cloudSync.recordLocalSongProgress({
    storage: mem,
    user,
    instrumentId: 'guitar',
    title: 'How Great Thou Art',
    bestListenScore: 88,
    loopsCompleted: 4,
    maxCleanBpm: 84
  });

  // 1. Offline preserves local progress
  const offlineRes = await cloudSync.syncSongProgressForAllInstruments({
    supabaseClient: createMockSupabase(),
    user,
    storage: mem,
    navigator: { onLine: false }
  });
  assert.strictEqual(offlineRes.ok, false);
  assert.strictEqual(offlineRes.code, 'OFFLINE');
  assert.strictEqual(
    cloudSync.getScopedSongProgressMap({ storage: mem, user, instrumentId: 'guitar' }).how_great_thou_art.best_listen_score,
    88
  );

  // 2. Supabase { error } is surfaced, never silently ignored
  const errRes = await cloudSync.syncSongProgressForAllInstruments({
    supabaseClient: createMockSupabase({ errorTable: 'song_progress' }),
    user,
    storage: mem,
    navigator: { onLine: true }
  });
  assert.strictEqual(errRes.ok, false);
  assert.strictEqual(errRes.code, 'SUPABASE_ERROR');
  assert(errRes.error.includes('Simulated Supabase error'));
});

// =========================================================================
// BLOCKER C: SERVER-AUTHORITATIVE ENTITLEMENT LIFECYCLE INTEGRATION
// =========================================================================

test('Blocker-C1: Auth lifecycle calls get_my_entitlements(), passes snapshot to dashboard, resets on sign-out & account switch, and fails closed', async () => {
  entitlements.resetEntitlementState();
  const mem = createMemoryStorage();
  // Tamper with localStorage — must NEVER grant paid capability
  mem.setItem('isPro', 'true');
  mem.setItem('qcoach_subscription_tier', 'pro');

  // 1. Guest receives free experience only
  const guestSnap = await cloudSync.refreshAuthenticatedEntitlements({ user: null, navigator: { onLine: true } });
  assert.strictEqual(guestSnap.planId, 'free');
  assert.strictEqual(entitlements.hasCapability('pro.future_feature', { user: null }), false);

  // 2. Authenticated User A triggers backend RPC & valid Free entitlement is accepted and passed to dashboard
  const userA = { id: 'ent-user-A' };
  const sbFree = createMockSupabase({
    rpcHandler: async (fn) => {
      assert.strictEqual(fn, 'get_my_entitlements');
      return {
        data: {
          source: 'server',
          userId: userA.id,
          planId: 'free',
          status: 'active',
          capabilities: entitlements.FREE_CAPABILITIES,
          evaluatedAt: '2026-12-01T12:00:00Z',
          expiresAt: null
        },
        error: null
      };
    }
  });
  const snapA = await cloudSync.refreshAuthenticatedEntitlements({
    supabaseClient: sbFree,
    user: userA,
    navigator: { onLine: true }
  });
  assert.strictEqual(sbFree.calls.rpcs.length, 1);
  assert.strictEqual(snapA.source, 'server');
  assert.strictEqual(snapA.planId, 'free');
  assert.strictEqual(entitlements.hasCapability('pro.future_feature', { user: userA }), false);

  const vmA = dashboard.buildDashboardViewModel({
    instrumentId: 'ukulele',
    registry,
    syllabus: null,
    storage: mem,
    user: userA,
    entitlementSnapshot: snapA
  });
  assert.strictEqual(vmA.entitlementSummary.planId, 'free');
  assert.strictEqual(vmA.entitlementSummary.source, 'server');

  // 3. Backend error / missing RPC / malformed payload / network rejection ALL fail closed
  const sbErr = createMockSupabase({ rpcHandler: async () => ({ data: null, error: { message: 'function not found' } }) });
  const snapErr = await cloudSync.refreshAuthenticatedEntitlements({ supabaseClient: sbErr, user: userA, navigator: { onLine: true } });
  assert.strictEqual(snapErr.source, 'fail_closed_default');
  assert.strictEqual(entitlements.hasCapability('pro.future_feature', { user: userA }), false);

  const sbMalformed = createMockSupabase({ rpcHandler: async () => ({ data: { planId: 'pro', isPro: true }, error: null }) });
  const snapMalformed = await cloudSync.refreshAuthenticatedEntitlements({ supabaseClient: sbMalformed, user: userA, navigator: { onLine: true } });
  assert.strictEqual(snapMalformed.source, 'fail_closed_default');
  assert.strictEqual(entitlements.hasCapability('pro.future_feature', { user: userA }), false);

  const sbNetwork = createMockSupabase({ rpcHandler: async () => { throw new Error('Network down'); } });
  const snapNet = await cloudSync.refreshAuthenticatedEntitlements({ supabaseClient: sbNetwork, user: userA, navigator: { onLine: true } });
  assert.strictEqual(snapNet.source, 'fail_closed_default');

  // 4. Account switch from User A (server-granted capability) -> User B clears A's state and queries fresh for B
  const sbGrantA = createMockSupabase({
    rpcHandler: async () => ({
      data: {
        source: 'server',
        userId: userA.id,
        planId: 'pro',
        status: 'active',
        capabilities: [...entitlements.FREE_CAPABILITIES, 'pro.future_feature'],
        evaluatedAt: '2026-12-01T12:00:00Z',
        expiresAt: '2027-01-01T00:00:00Z'
      },
      error: null
    })
  });
  await cloudSync.refreshAuthenticatedEntitlements({
    supabaseClient: sbGrantA,
    user: userA,
    navigator: { onLine: true },
    nowMs: Date.parse('2026-12-01T12:00:00Z')
  });
  assert.strictEqual(entitlements.hasCapability('pro.future_feature', { user: userA, nowMs: Date.parse('2026-12-01T12:00:00Z') }), true);

  const userB = { id: 'ent-user-B' };
  const sbFreeB = createMockSupabase({
    rpcHandler: async () => ({
      data: {
        source: 'server',
        userId: userB.id,
        planId: 'free',
        status: 'active',
        capabilities: entitlements.FREE_CAPABILITIES,
        evaluatedAt: '2026-12-01T12:05:00Z',
        expiresAt: null
      },
      error: null
    })
  });
  await cloudSync.refreshAuthenticatedEntitlements({ supabaseClient: sbFreeB, user: userB, navigator: { onLine: true } });
  assert.strictEqual(entitlements.hasCapability('pro.future_feature', { user: userB }), false, 'User B must not inherit User A entitlements');
  assert.strictEqual(entitlements.hasCapability('pro.future_feature', { user: userA }), false, 'Stale User A entitlement must be cleared on account switch');

  // 5. Sign-out clears entitlement state
  await cloudSync.refreshAuthenticatedEntitlements({ user: null, navigator: { onLine: true } });
  assert.strictEqual(entitlements.hasCapability('pro.future_feature', { user: userA }), false);
});

// =========================================================================
// ADDITIONAL QUALITY FINDING: TRUTHFUL DASHBOARD SYNC STATUS
// =========================================================================

test('SyncStatus: Dashboard never claims "Synced" before confirmed sync; surfaces timestamp and failures truthfully', () => {
  const user = { id: 'sync-status-user' };
  const mem = createMemoryStorage();

  // 1. Freshly signed in & online (no sync confirmed yet) -> "Signed in · sync available" (NOT "Synced")
  cloudSync.resetSyncStatus(user, { navigator: { onLine: true } });
  const vmAvail = dashboard.buildDashboardViewModel({
    instrumentId: 'ukulele',
    registry,
    syllabus: null,
    storage: mem,
    user,
    navigator: { onLine: true }
  });
  assert.strictEqual(vmAvail.syncState, 'sync_available');
  assert.strictEqual(vmAvail.syncBadgeLabel, 'Signed in · sync available');
  assert.notStrictEqual(vmAvail.syncBadgeLabel, 'Synced');

  // 2. After confirmed sync -> "Synced" with timestamp
  cloudSync.markSyncSucceeded(user, '2026-12-01T12:30:00Z');
  const vmSynced = dashboard.buildDashboardViewModel({
    instrumentId: 'ukulele',
    registry,
    syllabus: null,
    storage: mem,
    user,
    navigator: { onLine: true }
  });
  assert.strictEqual(vmSynced.syncState, 'synced');
  assert.strictEqual(vmSynced.syncBadgeLabel, 'Synced');
  assert.strictEqual(vmSynced.lastSyncedAt, '2026-12-01T12:30:00Z');
  assert(vmSynced.syncMessage.includes('2026-12-01T12:30:00Z'));

  // 3. Subsequent failed sync MUST NOT be masked by previous success
  cloudSync.markSyncFailed(user, '503 Service Unavailable', '2026-12-01T12:35:00Z');
  const vmFailed = dashboard.buildDashboardViewModel({
    instrumentId: 'ukulele',
    registry,
    syllabus: null,
    storage: mem,
    user,
    navigator: { onLine: true }
  });
  assert.strictEqual(vmFailed.syncState, 'sync_failed');
  assert.strictEqual(vmFailed.syncBadgeLabel, 'Sync failed');
  assert(vmFailed.syncMessage.includes('503 Service Unavailable'));
  assert(vmFailed.syncMessage.includes('2026-12-01T12:30:00Z'), 'Last successful sync time preserved without masking failure');
});

// =========================================================================
// REAL INDEX.HTML APPLICATION WIRING VERIFICATION
// =========================================================================

test('AppWiring: index.html wires cloud-sync.js for migration, song_progress, entitlements, and truthful sync status', () => {
  assert(html.includes('<script src="./src/core/cloud-sync.js"></script>'), 'index.html must load cloud-sync.js');
  assert(html.includes('QCoach.cloudSync.persistMergedGuestMigration('), 'Merge button must call persistMergedGuestMigration');
  assert(!html.includes("onConflict: 'user_id,song_norm_key'"), 'Legacy 2-column song_progress conflict key must be removed from index.html');
  assert(html.includes('QCoach.cloudSync.syncSongProgressForAllInstruments('), 'index.html must delegate song sync to cloudSync');
  assert(html.includes('QCoach.cloudSync.pullSongProgressForAllInstruments('), 'index.html must delegate song pull to cloudSync');
  assert(html.includes('QCoach.cloudSync.refreshAuthenticatedEntitlements('), 'index.html auth lifecycle must invoke refreshAuthenticatedEntitlements');
  assert(html.includes('vm.syncBadgeLabel'), 'Home dashboard must render truthful vm.syncBadgeLabel');
});

(async () => {
  try {
    for (const t of tests) {
      await t.fn();
      passed++;
      console.log(`  ✓ ${t.name}`);
    }
    console.log(`\nALL ${passed}/${passed} M2 REMEDIATION INTEGRATION TESTS PASSED!`);
  } catch (err) {
    console.error('M2 REMEDIATION TEST FAILURE:', err);
    process.exit(1);
  }
})();
