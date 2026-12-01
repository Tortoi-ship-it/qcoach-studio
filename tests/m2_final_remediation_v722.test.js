#!/usr/bin/env node
/**
 * QCoach Studio M2 Final Remediation (v7.2.2) — Read-Back Verification,
 * Column-Level Privilege & Manual Sync Feedback Test Suite
 *
 * Test provenance:
 * - Exercises real M2 modules (src/core/cloud-sync.js, src/core/progress-migration.js,
 *   src/core/dashboard.js) against a realistic stateful mock Supabase client that stores
 *   actual written rows and supports deliberate fault injection (missing records, SELECT errors,
 *   rejected promises, incomplete ledger) — never auto-fabricating expected records.
 * - SQL privilege assertions inspect the proposed migration and pgTAP source statically;
 *   live PostgreSQL/pgTAP execution is NOT claimed here.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
const m2Sql = fs.readFileSync(path.join(REPO_ROOT, 'supabase/migrations/20261201180000_m2_progress_and_entitlements.sql'), 'utf8');
const m2Pgtap = fs.readFileSync(path.join(REPO_ROOT, 'supabase/tests/m2_progress_and_entitlements.pgtap.sql'), 'utf8');

const storage = require('../src/core/storage.js');
const progressMigration = require('../src/core/progress-migration.js');
const cloudSync = require('../src/core/cloud-sync.js');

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

function seedSixInstrumentGuest(mem) {
  mem.setItem('qcoach_acct_guest_streak_count', '4');
  mem.setItem('qcoach_acct_guest_streak_last_date', '2026-12-01');
  mem.setItem('qcoach_active_instrument_v1', 'harmonium');
  ALL_SIX.forEach((inst, i) => {
    const pfx = storage.getActiveUserScopePrefix({ user: null, instrumentId: inst });
    mem.setItem(pfx + 'drill_scorecards_v2', JSON.stringify({
      [`drill_${inst}_1`]: {
        drill_id: `drill_${inst}_1`,
        best_score: 80 + i,
        passed: true,
        attempt_count: 2,
        verification_status: 'client_reported'
      }
    }));
    mem.setItem(pfx + 'song_progress_v1', JSON.stringify({
      amazing_grace: {
        song_norm_key: 'amazing_grace',
        instrument: inst,
        best_listen_score: 75 + i,
        stars: 2,
        loops_completed: 2,
        max_clean_bpm: 78 + i
      }
    }));
    mem.setItem(pfx + 'proficiency_v6', JSON.stringify({ precision: 82 + i, timing: 79 + i }));
    mem.setItem(pfx + 'daily_plan_2026-12-01', JSON.stringify({ warmup: true, drill: i % 2 === 0 }));
  });
}

/**
 * Realistic stateful mock Supabase client with call-order event log and deliberate
 * fault injection for read-after-write verification testing.
 */
function createStatefulMockSupabase(faults) {
  const f = faults || {};
  const eventLog = [];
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
    eventLog,
    tables,
    from(table) {
      return {
        async upsert(payload, upsertOpts) {
          const rows = Array.isArray(payload) ? payload : [payload];
          eventLog.push({ op: 'upsert', table, count: rows.length });
          const tbl = tables[table] || (tables[table] = new Map());
          for (const r of rows) {
            // Fault: drop a specific instrument state, scorecard, or song row during write
            if (table === 'instrument_learning_states' && f.dropInstrument === r.instrument) continue;
            if (table === 'drill_scorecards' && f.dropDrillId === r.drill_id) continue;
            if (table === 'song_progress' && f.dropSongInstrument === r.instrument) continue;
            if (table === 'guest_progress_migrations' && f.incompleteLedger) {
              tbl.set(rowKey(table, r, upsertOpts && upsertOpts.onConflict), Object.assign({}, r, { status: 'in_progress' }));
              continue;
            }
            tbl.set(rowKey(table, r, upsertOpts && upsertOpts.onConflict), Object.assign({}, r));
          }
          return { data: rows, error: null };
        },
        select() {
          return {
            eq(col, val) {
              eventLog.push({ op: 'select', table, col, val });
              const run = async () => {
                if (f.selectErrorTable === table) {
                  return { data: null, error: { message: `Simulated SELECT error on ${table}` } };
                }
                if (f.selectRejectTable === table) {
                  throw new Error(`Simulated SELECT network rejection on ${table}`);
                }
                const tbl = tables[table] || new Map();
                const matched = Array.from(tbl.values())
                  .filter((r) => String(r[col]) === String(val))
                  .map((r) => {
                    const cloned = JSON.parse(JSON.stringify(r));
                    return (typeof f.corruptOnRead === 'function') ? f.corruptOnRead(table, cloned) : cloned;
                  });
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
    }
  };
}

let passed = 0;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

console.log('=== QCoach Studio M2 Final Remediation (v7.2.2) Tests ===');

// --- BLOCKER A: GENUINE POST-WRITE READ-BACK VERIFICATION (ALL 12 CASES) ---

test('V722-A1: Successful read-back verification across all 6 instruments & ledger written ONLY AFTER progress verification', async () => {
  const mem = createMemoryStorage();
  seedSixInstrumentGuest(mem);
  const snap = progressMigration.captureGuestSnapshot({ storage: mem });
  const sb = createStatefulMockSupabase();
  const user = { id: 'u-verify-ok', email: 'ok@example.test' };

  let writerResult = null;
  const res = await progressMigration.executeGuestMigration({
    targetUserId: user.id,
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async (merged, meta) => {
      writerResult = await cloudSync.persistMergedGuestMigration({
        supabaseClient: sb,
        user,
        merged,
        meta,
        navigator: { onLine: true }
      });
      return writerResult;
    }
  });

  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.status, 'completed');
  assert.strictEqual(writerResult.ok, true);
  assert.strictEqual(writerResult.verified, true);
  assert.strictEqual(writerResult.verifiedCounts.instrumentStates, 6);
  assert.strictEqual(writerResult.verifiedCounts.scorecards, 6);
  assert.strictEqual(writerResult.verifiedCounts.songs, 6);
  assert.strictEqual(writerResult.verifiedCounts.ledger, 1);

  // Verify strict ordering: all 4 progress SELECT verifications happen BEFORE guest_progress_migrations upsert,
  // and guest_progress_migrations SELECT happens AFTER guest_progress_migrations upsert.
  const idxLedgerUpsert = sb.eventLog.findIndex((e) => e.op === 'upsert' && e.table === 'guest_progress_migrations');
  const idxLedgerSelect = sb.eventLog.findIndex((e) => e.op === 'select' && e.table === 'guest_progress_migrations');
  const idxProfSelect = sb.eventLog.findIndex((e) => e.op === 'select' && e.table === 'profiles');
  const idxInstSelect = sb.eventLog.findIndex((e) => e.op === 'select' && e.table === 'instrument_learning_states');
  const idxScSelect = sb.eventLog.findIndex((e) => e.op === 'select' && e.table === 'drill_scorecards');
  const idxSongSelect = sb.eventLog.findIndex((e) => e.op === 'select' && e.table === 'song_progress');

  assert(idxProfSelect > -1 && idxProfSelect < idxLedgerUpsert, 'Profile must be read-back verified before ledger completion');
  assert(idxInstSelect > -1 && idxInstSelect < idxLedgerUpsert, 'All 6 instrument states must be verified before ledger completion');
  assert(idxScSelect > -1 && idxScSelect < idxLedgerUpsert, 'Scorecards must be verified before ledger completion');
  assert(idxSongSelect > -1 && idxSongSelect < idxLedgerUpsert, 'Song progress must be verified before ledger completion');
  assert(idxLedgerSelect > idxLedgerUpsert, 'Completed migration ledger must be read-back verified after write');
});

test('V722-A2: Missing instrument_learning_states record fails verification and never writes completed ledger', async () => {
  const mem = createMemoryStorage();
  seedSixInstrumentGuest(mem);
  const snap = progressMigration.captureGuestSnapshot({ storage: mem });
  const sb = createStatefulMockSupabase({ dropInstrument: 'harmonica' });
  const user = { id: 'u-drop-inst' };

  const res = await progressMigration.executeGuestMigration({
    targetUserId: user.id,
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async (merged, meta) => cloudSync.persistMergedGuestMigration({ supabaseClient: sb, user, merged, meta })
  });

  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.status, 'retry_pending');
  assert(res.error.includes('harmonica'));
  assert.strictEqual(sb.tables.guest_progress_migrations.size, 0, 'Ledger MUST NOT be written when instrument verification fails');
  assert(progressMigration.getSavedGuestSnapshot({ storage: mem }), 'Guest snapshot must be preserved');
});

test('V722-A3: Missing drill_scorecards record fails verification and never writes completed ledger', async () => {
  const mem = createMemoryStorage();
  seedSixInstrumentGuest(mem);
  const snap = progressMigration.captureGuestSnapshot({ storage: mem });
  const sb = createStatefulMockSupabase({ dropDrillId: 'drill_bass_1' });
  const user = { id: 'u-drop-sc' };

  const res = await progressMigration.executeGuestMigration({
    targetUserId: user.id,
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async (merged, meta) => cloudSync.persistMergedGuestMigration({ supabaseClient: sb, user, merged, meta })
  });

  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.status, 'retry_pending');
  assert(res.error.includes('drill_bass_1'));
  assert.strictEqual(sb.tables.guest_progress_migrations.size, 0);
});

test('V722-A4: Missing song_progress record fails verification and never writes completed ledger', async () => {
  const mem = createMemoryStorage();
  seedSixInstrumentGuest(mem);
  const snap = progressMigration.captureGuestSnapshot({ storage: mem });
  const sb = createStatefulMockSupabase({ dropSongInstrument: 'piano' });
  const user = { id: 'u-drop-song' };

  const res = await progressMigration.executeGuestMigration({
    targetUserId: user.id,
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async (merged, meta) => cloudSync.persistMergedGuestMigration({ supabaseClient: sb, user, merged, meta })
  });

  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.status, 'retry_pending');
  assert(res.error.includes('piano|amazing_grace'));
  assert.strictEqual(sb.tables.guest_progress_migrations.size, 0);
});

test('V722-A5: Supabase SELECT { error }, rejected SELECT promise, and incomplete ledger all fail verification', async () => {
  const mem = createMemoryStorage();
  seedSixInstrumentGuest(mem);
  const snap = progressMigration.captureGuestSnapshot({ storage: mem });
  const user = { id: 'u-select-faults' };

  // 1. SELECT { error }
  const resErr = await progressMigration.executeGuestMigration({
    targetUserId: user.id,
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async (merged, meta) => cloudSync.persistMergedGuestMigration({
      supabaseClient: createStatefulMockSupabase({ selectErrorTable: 'drill_scorecards' }),
      user,
      merged,
      meta
    })
  });
  assert.strictEqual(resErr.ok, false);
  assert.strictEqual(resErr.status, 'retry_pending');

  // 2. Rejected SELECT promise
  const resRej = await progressMigration.executeGuestMigration({
    targetUserId: user.id,
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async (merged, meta) => cloudSync.persistMergedGuestMigration({
      supabaseClient: createStatefulMockSupabase({ selectRejectTable: 'song_progress' }),
      user,
      merged,
      meta
    })
  });
  assert.strictEqual(resRej.ok, false);
  assert.strictEqual(resRej.status, 'retry_pending');

  // 3. Incomplete ledger (status remained in_progress instead of completed)
  const resInc = await progressMigration.executeGuestMigration({
    targetUserId: user.id,
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async (merged, meta) => cloudSync.persistMergedGuestMigration({
      supabaseClient: createStatefulMockSupabase({ incompleteLedger: true }),
      user,
      merged,
      meta
    })
  });
  assert.strictEqual(resInc.ok, false);
  assert.strictEqual(resInc.status, 'retry_pending');
  assert(resInc.error.includes('guest_progress_migrations') && resInc.error.includes('status'));
});

test('V722-A6: Partial write + failed verification can be safely retried without duplicating records', async () => {
  const mem = createMemoryStorage();
  seedSixInstrumentGuest(mem);
  const snap = progressMigration.captureGuestSnapshot({ storage: mem });
  const user = { id: 'u-retry-idempotent' };

  // First attempt: writes 5 instruments + drops harmonium -> fails verification
  const sbShared = createStatefulMockSupabase({ dropInstrument: 'harmonium' });
  const fail1 = await progressMigration.executeGuestMigration({
    targetUserId: user.id,
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async (merged, meta) => cloudSync.persistMergedGuestMigration({ supabaseClient: sbShared, user, merged, meta })
  });
  assert.strictEqual(fail1.ok, false);
  assert.strictEqual(fail1.status, 'retry_pending');
  assert.strictEqual(sbShared.tables.instrument_learning_states.size, 5);
  assert.strictEqual(sbShared.tables.guest_progress_migrations.size, 0);

  // Retry against healthy client sharing same DB state -> completes with exact 6 rows (zero duplicates)
  const sbHealed = createStatefulMockSupabase();
  // Copy partial state from first attempt into healed DB to simulate real DB persistence across retries
  for (const tblName of Object.keys(sbShared.tables)) {
    for (const [k, v] of sbShared.tables[tblName].entries()) {
      sbHealed.tables[tblName].set(k, v);
    }
  }
  const okRetry = await progressMigration.executeGuestMigration({
    targetUserId: user.id,
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async (merged, meta) => cloudSync.persistMergedGuestMigration({ supabaseClient: sbHealed, user, merged, meta })
  });
  assert.strictEqual(okRetry.ok, true);
  assert.strictEqual(okRetry.status, 'completed');
  assert.strictEqual(sbHealed.tables.instrument_learning_states.size, 6, 'No duplicate instrument rows on retry');
  assert.strictEqual(sbHealed.tables.drill_scorecards.size, 6, 'No duplicate scorecards on retry');
  assert.strictEqual(sbHealed.tables.song_progress.size, 6, 'No duplicate song_progress rows on retry');
  assert.strictEqual(sbHealed.tables.guest_progress_migrations.size, 1, 'Exactly one ledger row on retry');
});

// --- BLOCKER B: STATIC SQL PRIVILEGE & PGTAP COVERAGE CHECKS ---

test('V722-B1: M2 SQL grants least-privilege INSERT & UPDATE on public.song_progress.instrument and pgTAP tests it under authenticated role', () => {
  assert(m2Sql.includes('grant insert (instrument) on table public.song_progress to authenticated;'), 'Missing INSERT (instrument) grant');
  assert(m2Sql.includes('grant update (instrument) on table public.song_progress to authenticated;'), 'Missing UPDATE (instrument) grant');
  assert(!m2Sql.includes('grant all on table public.song_progress to authenticated'), 'Must NOT broaden song_progress table grants');
  assert(m2Pgtap.includes("has_column_privilege('authenticated', 'public.song_progress', 'instrument', 'INSERT')"), 'pgTAP missing INSERT privilege assertion');
  assert(m2Pgtap.includes("has_column_privilege('authenticated', 'public.song_progress', 'instrument', 'UPDATE')"), 'pgTAP missing UPDATE privilege assertion');
  assert(m2Pgtap.includes('on conflict (user_id, instrument, song_norm_key)'), 'pgTAP missing authenticated composite-key upsert test');
});

// --- ADDITIONAL CORRECTION: MANUAL SYNC FEEDBACK ---

test('V722-C1: Manual sync feedback displays success ONLY on confirmed { ok: true } and surfaces failures truthfully', async () => {
  const user = { id: 'u-manual-sync' };
  const toasts = [];
  let renders = 0;

  // 1. Both pull and push succeed -> success toast
  const resOk = await cloudSync.runManualSyncAction({
    user,
    pullFn: async () => ({ ok: true }),
    pushFn: async () => ({ ok: true }),
    onRender: () => { renders++; },
    onToast: (msg, type) => toasts.push({ msg, type }),
    successMessage: '☁️ Progress synced!'
  });
  assert.strictEqual(resOk.ok, true);
  assert.strictEqual(toasts.length, 1);
  assert.strictEqual(toasts[0].type, 'success');

  // 2. Push returns { ok: false } -> failure toast, NO success toast
  toasts.length = 0;
  const resPushFail = await cloudSync.runManualSyncAction({
    user,
    pullFn: async () => ({ ok: true }),
    pushFn: async () => ({ ok: false, error: 'Supabase 500 error' }),
    onRender: () => { renders++; },
    onToast: (msg, type) => toasts.push({ msg, type }),
    successMessage: '☁️ Progress synced!'
  });
  assert.strictEqual(resPushFail.ok, false);
  assert.strictEqual(resPushFail.stage, 'push');
  assert.strictEqual(toasts.length, 1);
  assert.notStrictEqual(toasts[0].type, 'success');
  assert(toasts[0].msg.includes('Supabase 500 error'));

  // 3. Pull returns { ok: false } -> failure toast, push skipped, NO success toast
  toasts.length = 0;
  let pushCalled = false;
  const resPullFail = await cloudSync.runManualSyncAction({
    user,
    pullFn: async () => ({ ok: false, error: 'Offline' }),
    pushFn: async () => { pushCalled = true; return { ok: true }; },
    onRender: () => { renders++; },
    onToast: (msg, type) => toasts.push({ msg, type })
  });
  assert.strictEqual(resPullFail.ok, false);
  assert.strictEqual(resPullFail.stage, 'pull');
  assert.strictEqual(pushCalled, false);
  assert.strictEqual(toasts[0].type, 'warn');

  // 4. Verify index.html wires BOTH manual sync buttons to runManualSyncAction (no unconditional success toast)
  assert(html.includes('QCoach.cloudSync.runManualSyncAction('), 'index.html must wire manual sync to runManualSyncAction');
  const matches = html.match(/QCoach\.cloudSync\.runManualSyncAction\(/g) || [];
  assert(matches.length >= 2, `Both btnCloudSyncNow and btnSettingsSyncNow must use runManualSyncAction (found ${matches.length})`);
});

// --- V7.2.3 DEEP VALUE-LEVEL READ-BACK CORRUPTION TESTS (ALL 11 MISMATCH CASES + NORMALIZATION) ---

async function runCorruptMigrationCase(userId, corruptOnRead) {
  const mem = createMemoryStorage();
  seedSixInstrumentGuest(mem);
  const snap = progressMigration.captureGuestSnapshot({ storage: mem });
  const sb = createStatefulMockSupabase({ corruptOnRead });
  const user = { id: userId, email: `${userId}@example.test` };
  const res = await progressMigration.executeGuestMigration({
    targetUserId: user.id,
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async (merged, meta) => cloudSync.persistMergedGuestMigration({
      supabaseClient: sb,
      user,
      merged,
      meta,
      navigator: { onLine: true }
    })
  });
  return { res, sb, mem };
}

test('V723-1: Profile exists but has incorrect daily_streak -> fails verification, ledger NOT written', async () => {
  const { res, sb, mem } = await runCorruptMigrationCase('u-v723-1', (table, row) => {
    if (table === 'profiles') row.daily_streak = 999;
    return row;
  });
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.status, 'retry_pending');
  assert(res.error.includes('profiles') && res.error.includes('daily_streak'));
  assert.strictEqual(sb.tables.guest_progress_migrations.size, 0);
  assert(progressMigration.getSavedGuestSnapshot({ storage: mem }));
});

test('V723-2: Instrument state exists but has incorrect proficiency JSON -> fails verification', async () => {
  const { res, sb } = await runCorruptMigrationCase('u-v723-2', (table, row) => {
    if (table === 'instrument_learning_states' && row.instrument === 'guitar') {
      row.learning_state.proficiency = { precision: 1, timing: 1 };
    }
    return row;
  });
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.status, 'retry_pending');
  assert(res.error.includes('instrument_learning_states') && res.error.includes('guitar') && res.error.includes('proficiency'));
  assert.strictEqual(sb.tables.guest_progress_migrations.size, 0);
});

test('V723-3: Instrument state exists but has incorrect dailyPlans -> fails verification', async () => {
  const { res, sb } = await runCorruptMigrationCase('u-v723-3', (table, row) => {
    if (table === 'instrument_learning_states' && row.instrument === 'piano') {
      row.learning_state.dailyPlans = { '2026-12-01': { warmup: false, drill: false } };
    }
    return row;
  });
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.status, 'retry_pending');
  assert(res.error.includes('instrument_learning_states') && res.error.includes('piano') && res.error.includes('dailyPlans'));
  assert.strictEqual(sb.tables.guest_progress_migrations.size, 0);
});

test('V723-4: Scorecard exists but has incorrect best_score -> fails verification', async () => {
  const { res, sb } = await runCorruptMigrationCase('u-v723-4', (table, row) => {
    if (table === 'drill_scorecards' && row.instrument === 'bass') {
      row.best_score = 12;
    }
    return row;
  });
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.status, 'retry_pending');
  assert(res.error.includes('drill_scorecards') && res.error.includes('bass') && res.error.includes('best_score'));
  assert.strictEqual(sb.tables.guest_progress_migrations.size, 0);
});

test('V723-5: Scorecard exists but has incorrect attempt_count -> fails verification', async () => {
  const { res, sb } = await runCorruptMigrationCase('u-v723-5', (table, row) => {
    if (table === 'drill_scorecards' && row.instrument === 'harmonica') {
      row.attempt_count = 99;
    }
    return row;
  });
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.status, 'retry_pending');
  assert(res.error.includes('drill_scorecards') && res.error.includes('harmonica') && res.error.includes('attempt_count'));
  assert.strictEqual(sb.tables.guest_progress_migrations.size, 0);
});

test('V723-6: Song record exists but has incorrect best_listen_score -> fails verification', async () => {
  const { res, sb } = await runCorruptMigrationCase('u-v723-6', (table, row) => {
    if (table === 'song_progress' && row.instrument === 'ukulele') {
      row.best_listen_score = 10;
    }
    return row;
  });
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.status, 'retry_pending');
  assert(res.error.includes('song_progress') && res.error.includes('ukulele') && res.error.includes('best_listen_score'));
  assert.strictEqual(sb.tables.guest_progress_migrations.size, 0);
});

test('V723-7: Song record exists but has incorrect stars -> fails verification', async () => {
  const { res, sb } = await runCorruptMigrationCase('u-v723-7', (table, row) => {
    if (table === 'song_progress' && row.instrument === 'guitar') {
      row.stars = 0;
    }
    return row;
  });
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.status, 'retry_pending');
  assert(res.error.includes('song_progress') && res.error.includes('guitar') && res.error.includes('stars'));
  assert.strictEqual(sb.tables.guest_progress_migrations.size, 0);
});

test('V723-8: Song record exists but has incorrect max_clean_bpm -> fails verification', async () => {
  const { res, sb } = await runCorruptMigrationCase('u-v723-8', (table, row) => {
    if (table === 'song_progress' && row.instrument === 'harmonium') {
      row.max_clean_bpm = 40;
    }
    return row;
  });
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.status, 'retry_pending');
  assert(res.error.includes('song_progress') && res.error.includes('harmonium') && res.error.includes('max_clean_bpm'));
  assert.strictEqual(sb.tables.guest_progress_migrations.size, 0);
});

test('V723-9: Song record exists but has incorrect instrument identifier -> fails verification', async () => {
  // Case A: corrupted piano row collides with ukulele -> caught on song_progress
  const c1 = await runCorruptMigrationCase('u-v723-9a', (table, row) => {
    if (table === 'song_progress' && row.instrument === 'piano') {
      row.instrument = 'ukulele';
    }
    return row;
  });
  assert.strictEqual(c1.res.ok, false);
  assert.strictEqual(c1.res.status, 'retry_pending');
  assert(c1.res.error.includes('song_progress'));
  assert.strictEqual(c1.sb.tables.guest_progress_migrations.size, 0);

  // Case B: corrupted piano row carries wrong instrument identifier -> caught specifically on piano
  const c2 = await runCorruptMigrationCase('u-v723-9b', (table, row) => {
    if (table === 'song_progress' && row.instrument === 'piano') {
      row.instrument = 'corrupted_instrument';
    }
    return row;
  });
  assert.strictEqual(c2.res.ok, false);
  assert.strictEqual(c2.res.status, 'retry_pending');
  assert(c2.res.error.includes('song_progress') && c2.res.error.includes('piano'));
  assert.strictEqual(c2.sb.tables.guest_progress_migrations.size, 0);
});

test('V723-10: Migration ledger exists but has incorrect snapshot_version -> fails verification', async () => {
  const { res } = await runCorruptMigrationCase('u-v723-10', (table, row) => {
    if (table === 'guest_progress_migrations') {
      row.snapshot_version = 99;
    }
    return row;
  });
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.status, 'retry_pending');
  assert(res.error.includes('guest_progress_migrations') && res.error.includes('snapshot_version'));
});

test('V723-11: Migration ledger exists but has incorrect completed_at timestamp or status -> fails verification', async () => {
  const r1 = await runCorruptMigrationCase('u-v723-11a', (table, row) => {
    if (table === 'guest_progress_migrations') {
      row.completed_at = '2020-01-01T00:00:00Z';
    }
    return row;
  });
  assert.strictEqual(r1.res.ok, false);
  assert.strictEqual(r1.res.status, 'retry_pending');
  assert(r1.res.error.includes('completed_at'));

  const r2 = await runCorruptMigrationCase('u-v723-11b', (table, row) => {
    if (table === 'guest_progress_migrations') {
      row.status = 'declined';
    }
    return row;
  });
  assert.strictEqual(r2.res.ok, false);
  assert.strictEqual(r2.res.status, 'retry_pending');
  assert(r2.res.error.includes('status'));
});

test('V723-12: Reordered JSON keys and normalized PostgreSQL +00:00 timestamps pass deep verification cleanly', async () => {
  const { res } = await runCorruptMigrationCase('u-v723-norm', (table, row) => {
    // Reorder JSON keys in proficiency and normalize ISO Z -> +00:00 (as PostgreSQL timestamptz returns)
    if (table === 'instrument_learning_states' && row.learning_state && row.learning_state.proficiency) {
      const p = row.learning_state.proficiency;
      row.learning_state.proficiency = { timing: p.timing, precision: p.precision };
    }
    for (const tsField of ['first_attempted_at', 'passed_at', 'updated_at', 'completed_at']) {
      if (typeof row[tsField] === 'string' && row[tsField].endsWith('Z')) {
        row[tsField] = row[tsField].replace(/Z$/, '+00:00');
      }
    }
    return row;
  });
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.status, 'completed');
});

(async () => {
  try {
    for (const t of tests) {
      await t.fn();
      passed++;
      console.log(`  ✓ ${t.name}`);
    }
    console.log(`\nALL ${passed}/${passed} M2 FINAL REMEDIATION (v7.2.2) TESTS PASSED!`);
  } catch (err) {
    console.error('V7.2.2 REMEDIATION TEST FAILURE:', err);
    process.exit(1);
  }
})();
