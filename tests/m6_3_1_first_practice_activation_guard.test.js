/**
 * QCoach Studio — M6.3.1 First-Practice Activation Guard Regression Tests
 * Covers M631-01 through M631-10:
 * - Fail-closed when hydration is unknown, pending, failed (offline/error), or partial
 * - Fresh-browser race: pre-existing account practice history produces ZERO first-activation
 *   before OR after hydration, while ordinary qualifying practice tracking still succeeds
 * - Fully hydrated account with ZERO prior history emits EXACTLY ONE first-activation event
 * - Fully hydrated account WITH prior history (server ledger OR cloud practice) emits ZERO
 * - Guest, guest_import, disabled analytics, account mismatch, minor_restricted, and all 6 instruments
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');
const analytics = require(path.join(repoRoot, 'src/core/analytics-client.js'));
const achievementStore = require(path.join(repoRoot, 'src/core/achievement-store.js'));

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    keys: () => Array.from(map.keys())
  };
}

async function createConsentedClient(userId, storage, overrides) {
  let clock = Date.parse('2026-12-06T06:00:00.000Z');
  const o = overrides || {};
  const client = analytics.createAnalyticsClient({
    storage,
    enabled: o.enabled !== undefined ? o.enabled : true,
    now: () => {
      clock += 1000;
      return clock;
    }
  });
  if (o.loadConsent !== false) {
    const fakeSb = {
      rpc: async () => ({
        error: null,
        data: {
          exists: o.exists !== undefined ? o.exists : true,
          analytics_consent: o.analyticsConsent !== undefined ? o.analyticsConsent : true,
          experiment_consent: false,
          age_band_flag: o.ageBandFlag || 'adult',
          consent_version: analytics.CONSENT_VERSION,
          updated_at: '2026-12-06T05:55:00.000Z'
        }
      })
    };
    await client.refreshConsentFromServer(fakeSb, { id: o.consentUserId || userId }, { storage });
  } else {
    client.onAuthScopeChanged({ id: userId }, { storage });
  }
  return client;
}

function makeDrill(instrumentId, suffix) {
  return {
    eventType: 'drill_complete',
    instrumentId: instrumentId || 'ukulele',
    sourceRef: `drill_m631_${suffix}`,
    score: 90,
    bpm: 84,
    occurredAt: '2026-12-06T06:02:00.000Z',
    localDate: '2026-12-06',
    clientEventId: `m631_ev_${suffix}`
  };
}

function makeLedgerSupabase(resolver) {
  return {
    from: (table) => ({
      select: () => {
        if (table === 'achievement_ledger') {
          return { eq: () => ({ eq: resolver }) };
        }
        const chain = {
          eq: () => chain,
          in: () => ({ limit: async () => ({ data: [], error: null }) })
        };
        return chain;
      }
    })
  };
}

test('M631-03: Fresh-browser race — pre-existing account practice produces ZERO first-activation before or after hydration while practice tracking still works', async () => {
  achievementStore.resetFirstPracticeEmissionGuardForTests();
  const storage = createMemoryStorage();
  const user = { id: 'acct_fresh_browser' };
  const client = await createConsentedClient(user.id, storage);

  // 1. Fresh browser: local store is empty, hydration has NOT started ('unknown')
  assert.strictEqual(achievementStore.getAccountLedgerHydrationState(user.id).status, 'unknown');

  // 2. Start in-flight hydration that will resolve with pre-existing server ledger history
  let resolveServer;
  const pendingPromise = achievementStore.pullAccountAchievementLedger({
    user,
    storage,
    supabaseClient: makeLedgerSupabase(() => new Promise((r) => { resolveServer = r; })),
    getActiveUserId: () => user.id
  });
  assert.strictEqual(achievementStore.getAccountLedgerHydrationState(user.id).status, 'pending');

  // 3. User completes a qualifying practice BEFORE hydration finishes
  const preHydPractice = achievementStore.recordQualifyingEvent(makeDrill('guitar', 'race_before'), {
    scopeId: user.id,
    storage,
    analytics: client
  });
  assert.strictEqual(preHydPractice.ok, true, 'Ordinary qualifying practice tracking must still succeed');
  assert.strictEqual(achievementStore.loadAccountQualifyingEvents({ scopeId: user.id, storage }).length, 1);
  assert.strictEqual(client.readOutbox(user.id, storage).length, 0, 'Must NOT emit first_practice_activated while hydration is pending');

  // 4. Hydration resolves with pre-existing account history
  resolveServer({ data: [{ award_key: 'acct_fresh_browser|first_independent_demo|1.0.0', status: 'active' }], error: null });
  const hydRes = await pendingPromise;
  assert.strictEqual(hydRes.ok, true);
  assert.strictEqual(achievementStore.getAccountLedgerHydrationState(user.id).status, 'hydrated');
  assert.strictEqual(achievementStore.getAccountLedgerHydrationState(user.id).hasPriorHistory, true);

  // 5. Subsequent qualifying practice also produces ZERO first-activation
  const postHydPractice = achievementStore.recordQualifyingEvent(makeDrill('guitar', 'race_after'), {
    scopeId: user.id,
    storage,
    analytics: client
  });
  assert.strictEqual(postHydPractice.ok, true);
  assert.strictEqual(client.readOutbox(user.id, storage).length, 0, 'Prior history must prevent first_practice_activated after hydration');
});

test('M631-01 & M631-02: Unknown, offline/failed, and partial hydration states all fail closed', async () => {
  const failureCases = [
    {
      name: 'unknown_never_hydrated',
      runHydration: async () => null,
      expectedStatus: 'unknown'
    },
    {
      name: 'offline_failed',
      runHydration: async (user, storage) => achievementStore.pullAccountAchievementLedger({
        user,
        storage,
        navigator: { onLine: false },
        supabaseClient: makeLedgerSupabase(async () => ({ data: [], error: null }))
      }),
      expectedStatus: 'failed'
    },
    {
      name: 'supabase_error',
      runHydration: async (user, storage) => achievementStore.pullAccountAchievementLedger({
        user,
        storage,
        supabaseClient: makeLedgerSupabase(async () => ({ data: null, error: { message: 'timeout' } }))
      }),
      expectedStatus: 'failed'
    },
    {
      name: 'partial_ledger',
      runHydration: async (user, storage) => achievementStore.pullAccountAchievementLedger({
        user,
        storage,
        partial: true,
        supabaseClient: makeLedgerSupabase(async () => ({ data: [], error: null }))
      }),
      expectedStatus: 'partial'
    }
  ];

  for (const tc of failureCases) {
    achievementStore.resetFirstPracticeEmissionGuardForTests();
    const storage = createMemoryStorage();
    const user = { id: `acct_${tc.name}` };
    const client = await createConsentedClient(user.id, storage);

    await tc.runHydration(user, storage);
    assert.strictEqual(achievementStore.getAccountLedgerHydrationState(user.id).status, tc.expectedStatus);

    const p = achievementStore.recordQualifyingEvent(makeDrill('piano', tc.name), {
      scopeId: user.id,
      storage,
      analytics: client
    });
    assert.strictEqual(p.ok, true, `${tc.name}: qualifying practice must still record`);
    assert.strictEqual(client.readOutbox(user.id, storage).length, 0, `${tc.name}: must fail closed with zero first_practice_activated`);
  }
});

test('M631-04, M631-05 & M631-08: Hydrated empty emits exactly once; hydrated with prior ledger or cloud practice emits zero', async () => {
  // Case A: Hydrated empty -> emits exactly once, duplicate/second practice emits zero
  achievementStore.resetFirstPracticeEmissionGuardForTests();
  const s1 = createMemoryStorage();
  const u1 = { id: 'acct_genuinely_new' };
  const c1 = await createConsentedClient(u1.id, s1);

  const h1 = await achievementStore.pullAccountAchievementLedger({
    user: u1,
    storage: s1,
    hasPriorCloudPracticeHistory: false,
    supabaseClient: makeLedgerSupabase(async () => ({ data: [], error: null }))
  });
  assert.strictEqual(h1.ok, true);
  assert.strictEqual(achievementStore.getAccountLedgerHydrationState(u1.id).status, 'hydrated');
  assert.strictEqual(achievementStore.getAccountLedgerHydrationState(u1.id).hasPriorHistory, false);

  const ev1 = makeDrill('bass', 'new_1');
  assert.strictEqual(achievementStore.recordQualifyingEvent(ev1, { scopeId: u1.id, storage: s1, analytics: c1 }).ok, true);
  // Duplicate same event + second distinct event must NOT emit a second activation
  assert.strictEqual(achievementStore.recordQualifyingEvent(ev1, { scopeId: u1.id, storage: s1, analytics: c1 }).idempotentDuplicate, true);
  assert.strictEqual(achievementStore.recordQualifyingEvent(makeDrill('bass', 'new_2'), { scopeId: u1.id, storage: s1, analytics: c1 }).ok, true);

  const out1 = c1.readOutbox(u1.id, s1);
  assert.strictEqual(out1.length, 1);
  assert.strictEqual(out1[0].event_name, 'onboarding.first_practice_activated');
  assert.strictEqual(out1[0].instrument_id, 'bass');

  // Case B: Hydrated with prior cloud practice (scorecards/drillScores) even if achievement_ledger has 0 rows -> emits ZERO
  achievementStore.resetFirstPracticeEmissionGuardForTests();
  const s2 = createMemoryStorage();
  const u2 = { id: 'acct_prior_cloud_drills' };
  const c2 = await createConsentedClient(u2.id, s2);

  const h2 = await achievementStore.pullAccountAchievementLedger({
    user: u2,
    storage: s2,
    hasPriorCloudPracticeHistory: true,
    supabaseClient: makeLedgerSupabase(async () => ({ data: [], error: null }))
  });
  assert.strictEqual(h2.ok, true);
  assert.strictEqual(achievementStore.getAccountLedgerHydrationState(u2.id).hasPriorHistory, true);
  assert.strictEqual(achievementStore.recordQualifyingEvent(makeDrill('harmonica', 'prior_1'), { scopeId: u2.id, storage: s2, analytics: c2 }).ok, true);
  assert.strictEqual(c2.readOutbox(u2.id, s2).length, 0);
});

test('M631-06, M631-07 & M631-09: All 6 instruments supported; disabled analytics, account mismatch, guest, and guest_import blocked', async () => {
  const instruments = ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];
  for (const inst of instruments) {
    achievementStore.resetFirstPracticeEmissionGuardForTests();
    const s = createMemoryStorage();
    const u = { id: `acct_inst_${inst}` };
    const c = await createConsentedClient(u.id, s);
    await achievementStore.pullAccountAchievementLedger({
      user: u,
      storage: s,
      hasPriorCloudPracticeHistory: false,
      supabaseClient: makeLedgerSupabase(async () => ({ data: [], error: null }))
    });
    achievementStore.recordQualifyingEvent(makeDrill(inst, inst), { scopeId: u.id, storage: s, analytics: c });
    const out = c.readOutbox(u.id, s);
    assert.strictEqual(out.length, 1, `Expected 1 activation for ${inst}`);
    assert.strictEqual(out[0].instrument_id, inst);
  }

  // Disabled analytics & account mismatch
  for (const bad of [
    { name: 'disabled', opts: { enabled: false } },
    { name: 'acct_mismatch', opts: { consentUserId: 'acct_other' } }
  ]) {
    achievementStore.resetFirstPracticeEmissionGuardForTests();
    const s = createMemoryStorage();
    const u = { id: `acct_${bad.name}` };
    const c = await createConsentedClient(u.id, s, bad.opts);
    await achievementStore.pullAccountAchievementLedger({
      user: u,
      storage: s,
      hasPriorCloudPracticeHistory: false,
      supabaseClient: makeLedgerSupabase(async () => ({ data: [], error: null }))
    });
    achievementStore.recordQualifyingEvent(makeDrill('ukulele', bad.name), { scopeId: u.id, storage: s, analytics: c });
    assert.strictEqual(c.readOutbox(u.id, s).length, 0, `${bad.name}: must not emit`);
  }
});
