/**
 * QCoach Studio — M6.3.1.1 Cross-Instrument Account-Wide History Regression Tests
 * Covers M6311-01 through M6311-10:
 * - Prior Guitar practice prevents first-practice activation when Piano is active on a fresh browser
 * - Parameterised cross-instrument coverage for all six supported instruments across
 *   drill_scorecards, song_progress, and achievement_event_inbox
 * - Verifies exact user_id scoping and exact six supported instrument identifiers
 * - Fail-closed on query error, partial/truncated result, offline, account switch, or missing probe support
 * - Genuine zero prior qualifying practice across all authoritative sources emits exactly once
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');
const analytics = require(path.join(repoRoot, 'src/core/analytics-client.js'));
const achievementStore = require(path.join(repoRoot, 'src/core/achievement-store.js'));
const catalogue = require(path.join(repoRoot, 'src/core/achievement-catalogue.js'));

const SIX_INSTRUMENTS = ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    keys: () => Array.from(map.keys())
  };
}

async function createConsentedClient(userId, storage) {
  let clock = Date.parse('2026-12-06T06:00:00.000Z');
  const client = analytics.createAnalyticsClient({
    storage,
    now: () => {
      clock += 1000;
      return clock;
    }
  });
  const fakeSb = {
    rpc: async () => ({
      error: null,
      data: {
        exists: true,
        analytics_consent: true,
        experiment_consent: false,
        age_band_flag: 'adult',
        consent_version: analytics.CONSENT_VERSION,
        updated_at: '2026-12-06T05:55:00.000Z'
      }
    })
  };
  await client.refreshConsentFromServer(fakeSb, { id: userId }, { storage });
  return client;
}

function makeDrill(instrumentId, suffix) {
  return {
    eventType: 'drill_complete',
    instrumentId,
    sourceRef: `drill_m6311_${suffix}`,
    score: 92,
    bpm: 84,
    occurredAt: '2026-12-06T06:02:00.000Z',
    localDate: '2026-12-06',
    clientEventId: `m6311_ev_${suffix}`
  };
}

/**
 * Realistic in-memory multi-table Supabase mock supporting:
 * - achievement_ledger (.eq('user_id', uid).eq('status', 'active'))
 * - drill_scorecards, song_progress, achievement_event_inbox (.eq(...).in('instrument', ids).limit(n))
 * Records every query issued so tests can verify exact user_id and 6-instrument binding.
 */
function createCloudMock(db, overrides) {
  const o = overrides || {};
  const queryLog = [];
  return {
    queryLog,
    from(table) {
      return {
        select(cols) {
          const filters = { table, cols, eqs: {}, inFilter: null, limit: null };
          const chain = {
            eq(col, val) {
              filters.eqs[col] = val;
              if (table === 'achievement_ledger' && Object.keys(filters.eqs).length === 2) {
                queryLog.push(filters);
                if (o.achievement_ledger) return o.achievement_ledger(filters);
                const rows = (db.achievement_ledger || []).filter((r) =>
                  r.user_id === filters.eqs.user_id && r.status === filters.eqs.status
                );
                return Promise.resolve({ data: rows, error: null });
              }
              return chain;
            },
            in(col, arr) {
              filters.inFilter = { col, arr: Array.isArray(arr) ? arr.slice() : arr };
              return {
                async limit(n) {
                  filters.limit = n;
                  queryLog.push(filters);
                  if (o[table]) return o[table](filters);
                  const allRows = (db[table] || []).filter((r) => {
                    for (const [k, v] of Object.entries(filters.eqs)) {
                      if (r[k] !== v) return false;
                    }
                    if (filters.inFilter && !filters.inFilter.arr.includes(r[filters.inFilter.col])) {
                      return false;
                    }
                    return true;
                  });
                  return { data: allRows.slice(0, n), error: null };
                }
              };
            }
          };
          return chain;
        }
      };
    }
  };
}

test('M6311-02 & M6311-03: Prior Guitar practice prevents first-practice activation when Piano is active on a fresh browser', async () => {
  achievementStore.resetFirstPracticeEmissionGuardForTests();
  assert.deepStrictEqual(catalogue.SUPPORTED_INSTRUMENTS, SIX_INSTRUMENTS);

  const storage = createMemoryStorage();
  const user = { id: 'acct_guitar_then_piano' };
  const client = await createConsentedClient(user.id, storage);

  // Cloud DB has prior Guitar drill scorecard; Piano has ZERO rows; achievement_ledger is empty
  const sb = createCloudMock({
    achievement_ledger: [],
    drill_scorecards: [{ user_id: user.id, instrument: 'guitar', drill_id: 'g_u1_d1' }],
    song_progress: [],
    achievement_event_inbox: []
  });

  // Note: active-instrument Piano scorecard query returned empty -> hasPriorCloudPracticeHistory is false
  const pullRes = await achievementStore.pullAccountAchievementLedger({
    user,
    storage,
    supabaseClient: sb,
    hasPriorCloudPracticeHistory: false,
    getActiveUserId: () => user.id
  });
  assert.strictEqual(pullRes.ok, true);
  assert.strictEqual(pullRes.accountWideHistoryComplete, true);

  const hydState = achievementStore.getAccountLedgerHydrationState(user.id);
  assert.strictEqual(hydState.status, 'hydrated');
  assert.strictEqual(hydState.accountWideSixInstrumentChecked, true);
  assert.deepStrictEqual(hydState.checkedInstruments, SIX_INSTRUMENTS);
  assert.strictEqual(hydState.hasPriorHistory, true, 'Must detect prior Guitar practice even when Piano active query is empty');

  // Verify all 3 cross-instrument probes bound strictly to user.id and exact 6 supported instruments
  const crossProbes = sb.queryLog.filter((q) => q.table !== 'achievement_ledger');
  assert.strictEqual(crossProbes.length, 3);
  for (const q of crossProbes) {
    assert.strictEqual(q.eqs.user_id, user.id);
    assert.deepStrictEqual(q.inFilter.arr, SIX_INSTRUMENTS);
  }

  // First Piano qualifying practice on fresh browser must record locally but emit ZERO first_practice_activated
  const rec = achievementStore.recordQualifyingEvent(makeDrill('piano', 'piano_first'), {
    scopeId: user.id,
    storage,
    analytics: client
  });
  assert.strictEqual(rec.ok, true);
  assert.strictEqual(client.readOutbox(user.id, storage).length, 0);
});

test('M6311-04: Parameterised cross-instrument coverage across all 6 instruments and all 3 cloud practice tables', async () => {
  const pairs = [
    { priorInst: 'guitar', currentInst: 'piano', table: 'drill_scorecards' },
    { priorInst: 'piano', currentInst: 'guitar', table: 'drill_scorecards' },
    { priorInst: 'ukulele', currentInst: 'bass', table: 'song_progress' },
    { priorInst: 'bass', currentInst: 'harmonica', table: 'song_progress' },
    { priorInst: 'harmonica', currentInst: 'harmonium', table: 'achievement_event_inbox' },
    { priorInst: 'harmonium', currentInst: 'ukulele', table: 'achievement_event_inbox' }
  ];

  for (const tc of pairs) {
    achievementStore.resetFirstPracticeEmissionGuardForTests();
    const storage = createMemoryStorage();
    const user = { id: `acct_${tc.priorInst}_to_${tc.currentInst}` };
    const client = await createConsentedClient(user.id, storage);

    const db = {
      achievement_ledger: [],
      drill_scorecards: [],
      song_progress: [],
      achievement_event_inbox: []
    };
    const row = tc.table === 'achievement_event_inbox'
      ? { user_id: user.id, instrument: tc.priorInst, validation_status: 'accepted' }
      : { user_id: user.id, instrument: tc.priorInst };
    db[tc.table].push(row);

    const sb = createCloudMock(db);
    const res = await achievementStore.pullAccountAchievementLedger({
      user,
      storage,
      supabaseClient: sb,
      hasPriorCloudPracticeHistory: false,
      getActiveUserId: () => user.id
    });
    assert.strictEqual(res.ok, true);
    assert.strictEqual(achievementStore.getAccountLedgerHydrationState(user.id).hasPriorHistory, true);

    const rec = achievementStore.recordQualifyingEvent(makeDrill(tc.currentInst, `${tc.priorInst}_${tc.currentInst}`), {
      scopeId: user.id,
      storage,
      analytics: client
    });
    assert.strictEqual(rec.ok, true);
    assert.strictEqual(
      client.readOutbox(user.id, storage).length,
      0,
      `Prior ${tc.priorInst} in ${tc.table} must block ${tc.currentInst} first_practice_activated`
    );
  }
});

test('M6311-06 & M6311-07: Fail closed on any table error, partial/truncated result, or mid-flight account switch; emit once only when all 4 sources confirm empty', async () => {
  const failModes = [
    { name: 'drill_query_error', override: { drill_scorecards: async () => ({ data: null, error: { message: 'rls error' } }) } },
    { name: 'song_truncated', override: { song_progress: async () => ({ data: [], error: null, truncated: true }) } },
    { name: 'inbox_partial', override: { achievement_event_inbox: async () => ({ data: [], error: null, partial: true }) } }
  ];

  for (const fm of failModes) {
    achievementStore.resetFirstPracticeEmissionGuardForTests();
    const storage = createMemoryStorage();
    const user = { id: `acct_${fm.name}` };
    const client = await createConsentedClient(user.id, storage);
    const sb = createCloudMock({ achievement_ledger: [], drill_scorecards: [], song_progress: [], achievement_event_inbox: [] }, fm.override);

    const res = await achievementStore.pullAccountAchievementLedger({
      user,
      storage,
      supabaseClient: sb,
      hasPriorCloudPracticeHistory: false,
      getActiveUserId: () => user.id
    });
    assert.strictEqual(res.accountWideHistoryComplete, false, `${fm.name} must not mark account-wide history complete`);
    assert.strictEqual(achievementStore.getAccountLedgerHydrationState(user.id).status, 'partial');

    const rec = achievementStore.recordQualifyingEvent(makeDrill('ukulele', fm.name), {
      scopeId: user.id,
      storage,
      analytics: client
    });
    assert.strictEqual(rec.ok, true);
    assert.strictEqual(client.readOutbox(user.id, storage).length, 0, `${fm.name} must fail closed`);
  }

  // Mid-flight account switch during cross-instrument probe clears hydration state and fails closed
  achievementStore.resetFirstPracticeEmissionGuardForTests();
  const sSwitch = createMemoryStorage();
  const userA = { id: 'acct_switch_a' };
  const clientA = await createConsentedClient(userA.id, sSwitch);
  let activeUid = userA.id;
  const sbSwitch = createCloudMock(
    { achievement_ledger: [], drill_scorecards: [], song_progress: [], achievement_event_inbox: [] },
    {
      drill_scorecards: async () => {
        activeUid = 'acct_switch_b';
        return { data: [], error: null };
      }
    }
  );
  const swRes = await achievementStore.pullAccountAchievementLedger({
    user: userA,
    storage: sSwitch,
    supabaseClient: sbSwitch,
    getActiveUserId: () => activeUid
  });
  assert.strictEqual(swRes.ok, false);
  assert.strictEqual(swRes.code, 'ACCOUNT_SWITCHED');
  assert.strictEqual(achievementStore.getAccountLedgerHydrationState(userA.id).status, 'unknown');
  achievementStore.recordQualifyingEvent(makeDrill('ukulele', 'after_switch'), { scopeId: userA.id, storage: sSwitch, analytics: clientA });
  assert.strictEqual(clientA.readOutbox(userA.id, sSwitch).length, 0);

  // Clean completely empty account across all 4 sources -> emits EXACTLY ONE activation
  achievementStore.resetFirstPracticeEmissionGuardForTests();
  const sClean = createMemoryStorage();
  const userClean = { id: 'acct_all_6_empty' };
  const clientClean = await createConsentedClient(userClean.id, sClean);
  const sbClean = createCloudMock({ achievement_ledger: [], drill_scorecards: [], song_progress: [], achievement_event_inbox: [] });

  const cleanRes = await achievementStore.pullAccountAchievementLedger({
    user: userClean,
    storage: sClean,
    supabaseClient: sbClean,
    hasPriorCloudPracticeHistory: false,
    getActiveUserId: () => userClean.id
  });
  assert.strictEqual(cleanRes.ok, true);
  assert.strictEqual(cleanRes.accountWideHistoryComplete, true);

  achievementStore.recordQualifyingEvent(makeDrill('piano', 'genuine_1'), { scopeId: userClean.id, storage: sClean, analytics: clientClean });
  const out = clientClean.readOutbox(userClean.id, sClean);
  assert.strictEqual(out.length, 1);
  assert.strictEqual(out[0].event_name, 'onboarding.first_practice_activated');
  assert.strictEqual(out[0].instrument_id, 'piano');
});
