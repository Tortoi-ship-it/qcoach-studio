'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const analytics = require(path.join(ROOT, 'src/core/analytics-client.js'));
const migrationSql = fs.readFileSync(path.join(ROOT, 'supabase/migrations/20261206120000_m6_1_analytics_foundation.sql'), 'utf8');
const opRollbackSql = fs.readFileSync(path.join(ROOT, 'supabase/migrations/20261206120000_m6_1_operational_rollback.sql'), 'utf8');
const teardownSql = fs.readFileSync(path.join(ROOT, 'supabase/migrations/20261206120000_m6_1_destructive_teardown.sql'), 'utf8');
const pgtapSql = fs.readFileSync(path.join(ROOT, 'supabase/tests/m6_1_analytics_security.pgtap.sql'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const swJs = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(String(k), String(v)); },
    removeItem: (k) => { map.delete(String(k)); },
    _map: map
  };
}

test('M6.1-C01: Guest mode is 100% local_only — zero outbox writes and zero RPC calls', async () => {
  const store = createMemoryStorage();
  let rpcCalls = 0;
  const mockSb = { rpc: async () => { rpcCalls += 1; return { data: { ok: true }, error: null }; } };
  const client = analytics.createAnalyticsClient({ storage: store, supabaseClient: mockSb });

  const r1 = client.recordEvent({
    eventName: 'practice.session_started',
    instrumentId: 'ukulele',
    appSurface: 'stage',
    entityId: 'drill-ch-c'
  }, { user: null });

  assert.strictEqual(r1.queued, false);
  assert.strictEqual(r1.scope, 'local_only');
  assert.strictEqual(store._map.size, 0);

  const flushRes = await client.flushOutbox({ user: null, supabaseClient: mockSb, ignoreOffline: true });
  assert.strictEqual(flushRes.sent, 0);
  assert.strictEqual(rpcCalls, 0);
});

test('M6.1-C02: Signed-in unknown/absent/false/minor_restricted consent fails closed with zero outbox or RPC calls', async () => {
  const store = createMemoryStorage();
  let ingestCalls = 0;
  const mockSb = {
    rpc: async (fn) => {
      if (fn === 'get_my_analytics_preferences') {
        return { data: { authenticated: true, exists: false, analytics_consent: false, age_band_flag: 'unknown' }, error: null };
      }
      if (fn === 'ingest_analytics_events') {
        ingestCalls += 1;
        return { data: { ok: true, accepted: 0 }, error: null };
      }
      return { data: null, error: null };
    }
  };
  const user = { id: 'user-m6-1' };
  const client = analytics.createAnalyticsClient({ storage: store, supabaseClient: mockSb });

  const beforeCheck = client.recordEvent({ eventName: 'practice.session_started', instrumentId: 'guitar', appSurface: 'stage' }, { user });
  assert.strictEqual(beforeCheck.queued, false);
  assert.strictEqual(beforeCheck.reason, 'CONSENT_NOT_GRANTED');

  await client.refreshConsentFromServer(mockSb, user);
  const afterAbsent = client.recordEvent({ eventName: 'practice.session_started', instrumentId: 'guitar', appSurface: 'stage' }, { user });
  assert.strictEqual(afterAbsent.queued, false);
  assert.strictEqual(store._map.size, 0);
  assert.strictEqual(ingestCalls, 0);

  const minorSb = {
    rpc: async () => ({ data: { authenticated: true, exists: true, analytics_consent: true, age_band_flag: 'minor_restricted' }, error: null })
  };
  await client.refreshConsentFromServer(minorSb, user);
  const minorRec = client.recordEvent({ eventName: 'practice.session_started', instrumentId: 'piano', appSurface: 'stage' }, { user });
  assert.strictEqual(minorRec.queued, false);
});

test('M6.1-C03: Opt-in enables bounded FIFO outbox (max 100, 14d TTL), batch <= 25, unconditional withdrawal without bypass, and offline pending status', async () => {
  const store = createMemoryStorage();
  let nowMs = Date.parse('2026-12-06T00:00:00Z');
  const batches = [];
  const consentPayloads = [];

  const mockSb = {
    rpc: async (fn, params) => {
      if (fn === 'set_analytics_consent') {
        consentPayloads.push(params);
        return {
          data: { ok: true, analytics_consent: params.p_analytics_consent, experiment_consent: false, consent_version: '2026-12.v1', deleted_raw_events: params.p_analytics_consent ? 0 : 25 },
          error: null
        };
      }
      if (fn === 'ingest_analytics_events') {
        batches.push(params.p_events);
        return { data: { ok: true, accepted: params.p_events.length, duplicates: 0, rejected: 0 }, error: null };
      }
      return { data: null, error: null };
    }
  };

  const user = { id: 'user-m6-optin' };
  const client = analytics.createAnalyticsClient({ storage: store, supabaseClient: mockSb, now: () => nowMs });

  const optIn = await client.setConsent(true, { user, supabaseClient: mockSb });
  assert.strictEqual(optIn.ok, true);
  assert.strictEqual(optIn.snapshot.analyticsConsent, true);

  // Queue 110 safe events -> FIFO capped at 100
  for (let i = 0; i < 110; i++) {
    client.recordEvent({
      clientEventId: `ev_fifo_${i}`,
      eventName: 'practice.session_started',
      instrumentId: 'bass',
      appSurface: 'stage',
      metadata: { unit_num: i, context: { bpm: 80 } }
    }, { user });
  }
  const queued = client.readOutbox(user.id);
  assert.strictEqual(queued.length, 100, 'Outbox capped at 100 events FIFO');
  assert.strictEqual(queued[0].client_event_id, 'ev_fifo_10', 'Oldest 10 events evicted FIFO');
  assert.deepStrictEqual(queued[0].metadata.context, { bpm: 80 }, 'Safe nested metadata preserved');

  // Flush sends max 25 per batch
  const fl = await client.flushOutbox({ user, supabaseClient: mockSb, ignoreOffline: true });
  assert.strictEqual(fl.ok, true);
  assert.strictEqual(fl.sent, 25);
  assert.strictEqual(batches[0].length, 25);
  assert.strictEqual(client.readOutbox(user.id).length, 75);

  // Advance clock 15 days -> remaining stale events pruned by 14-day TTL
  nowMs += 15 * 24 * 60 * 60 * 1000;
  assert.strictEqual(client.readOutbox(user.id).length, 0, 'Events older than 14 days pruned');

  // M6.1.1 C-01: Caller passing deleteExisting: false MUST NOT send p_delete_existing bypass
  client.recordEvent({ clientEventId: 'ev_fresh_1', eventName: 'practice.session_started', instrumentId: 'harmonica', appSurface: 'stage' }, { user });
  const optOut = await client.setConsent(false, { user, supabaseClient: mockSb, deleteExisting: false });
  assert.strictEqual(optOut.ok, true);
  assert.strictEqual(optOut.localOutboxCleared, true);
  assert.strictEqual(optOut.serverErasurePending, false);
  const lastPayload = consentPayloads[consentPayloads.length - 1];
  assert.strictEqual('p_delete_existing' in lastPayload, false, 'p_delete_existing bypass must not be sent');
  assert.strictEqual(client.readOutbox(user.id).length, 0, 'Outbox cleared unconditionally on withdrawal');

  // M6.1.1 C-01: Offline/network failure on withdrawal still clears local outbox immediately and flags serverErasurePending
  await client.setConsent(true, { user, supabaseClient: mockSb });
  client.recordEvent({ clientEventId: 'ev_offline_w', eventName: 'practice.session_started', instrumentId: 'harmonium', appSurface: 'stage' }, { user });
  const failingSb = { rpc: async () => { throw new Error('offline'); } };
  const offlineW = await client.setConsent(false, { user, supabaseClient: failingSb });
  assert.strictEqual(offlineW.ok, false);
  assert.strictEqual(offlineW.localOutboxCleared, true, 'Local outbox cleared even when network fails');
  assert.strictEqual(offlineW.serverErasurePending, true, 'Server erasure flagged pending until confirmed');
  assert.strictEqual(client.readOutbox(user.id).length, 0);

  // Sign-out purges outbox
  await client.setConsent(true, { user, supabaseClient: mockSb });
  client.recordEvent({ clientEventId: 'ev_signout_1', eventName: 'practice.session_started', instrumentId: 'harmonium', appSurface: 'stage' }, { user });
  client.onAuthScopeChanged(null);
  assert.strictEqual(client.readOutbox(user.id).length, 0, 'Outbox purged on sign-out');
});

test('M6.1.1-C03R: Recursive case-insensitive forbidden metadata validation rejects nested objects & arrays while accepting safe nested payloads', async () => {
  const store = createMemoryStorage();
  const mockSb = { rpc: async () => ({ data: { ok: true, analytics_consent: true }, error: null }) };
  const user = { id: 'user-meta-1' };
  const client = analytics.createAnalyticsClient({ storage: store, supabaseClient: mockSb });
  await client.setConsent(true, { user, supabaseClient: mockSb });

  const rObj = client.recordEvent({
    eventName: 'practice.session_started', instrumentId: 'ukulele', appSurface: 'stage',
    metadata: { context: { email: 'user@example.com' } }
  }, { user });
  assert.strictEqual(rObj.queued, false);
  assert.strictEqual(rObj.reason, 'FORBIDDEN_METADATA_KEY');

  const rArr = client.recordEvent({
    eventName: 'practice.session_started', instrumentId: 'ukulele', appSurface: 'stage',
    metadata: { items: [{ raw_audio: 'base64...' }] }
  }, { user });
  assert.strictEqual(rArr.queued, false);
  assert.strictEqual(rArr.reason, 'FORBIDDEN_METADATA_KEY');

  const rCase = client.recordEvent({
    eventName: 'practice.session_started', instrumentId: 'ukulele', appSurface: 'stage',
    metadata: { nested: { Display_Name: 'Joy' } }
  }, { user });
  assert.strictEqual(rCase.queued, false);
  assert.strictEqual(rCase.reason, 'FORBIDDEN_METADATA_KEY');

  const rSafe = client.recordEvent({
    eventName: 'practice.session_started', instrumentId: 'ukulele', appSurface: 'stage',
    metadata: { context: { bpm: 92, sections: ['intro', 'chorus'] } }
  }, { user });
  assert.strictEqual(rSafe.queued, true);
  assert.deepStrictEqual(rSafe.event.metadata.context, { bpm: 92, sections: ['intro', 'chorus'] });
});

test('M6.1-C04: Guided Stage Practice Time stopwatch counts only visible active play, enforces 5s floor & 60m cap', async () => {
  const store = createMemoryStorage();
  let nowMs = 100000;
  let visible = true;
  const emitted = [];

  const mockSb = { rpc: async () => ({ data: { ok: true, analytics_consent: true }, error: null }) };
  const user = { id: 'user-sw-1' };
  const client = analytics.createAnalyticsClient({ storage: store, supabaseClient: mockSb, now: () => nowMs });
  await client.setConsent(true, { user, supabaseClient: mockSb });

  const sw = client.createStagePracticeStopwatch({
    now: () => nowMs,
    isVisible: () => visible,
    onSegment: (seg) => emitted.push(seg)
  });

  assert.strictEqual(sw.PRACTICE_TIME_LABEL, 'Guided Stage Practice Time');

  sw.start({ instrumentId: 'ukulele', entityId: 'drill-1', activityType: 'drill', user });
  nowMs += 4900;
  assert.strictEqual(sw.pause('user_paused').emitted, false);

  sw.start({ instrumentId: 'ukulele', entityId: 'drill-1', activityType: 'drill', user });
  nowMs += 12000;
  const blurRes = sw.onVisibilityChange(false);
  visible = false;
  assert.strictEqual(blurRes.emitted, true);
  assert.strictEqual(blurRes.activePlayMs, 12000);
  assert.strictEqual(emitted[0].metadata.label, 'Guided Stage Practice Time');

  nowMs += 20 * 60 * 1000;
  visible = true;
  sw.onVisibilityChange(true);
  assert.strictEqual(sw.getState().accumulatedMs, 0);

  sw.start({ instrumentId: 'guitar', entityId: 'song-1', activityType: 'song', user });
  nowMs += 90 * 60 * 1000;
  const capRes = sw.complete();
  assert.strictEqual(capRes.emitted, true);
  assert.strictEqual(capRes.activePlayMs, 3600000);
});

test('M6.1.1-C05: SQL migration, two-tier rollback, pgTAP (34 assertions), Settings UI, and sw.js satisfy M6.1.1 gates', () => {
  const sqlNoComments = migrationSql.replace(/--.*$/gm, '');
  assert(!sqlNoComments.includes('p_delete_existing'), 'C-01: p_delete_existing bypass removed from executable SQL');
  assert(migrationSql.includes('m6_jsonb_contains_forbidden_key'), 'C-03: recursive metadata validator present');
  assert(migrationSql.includes('qcoach_m6_daily_analytics_retention_purge'), 'C-02: idempotent pg_cron job registration present');
  assert(!migrationSql.includes('experiment_definitions'), 'M6.4 excluded from M6.1');
  assert(!migrationSql.includes('create view public.v_m6_'), 'M6.2 excluded from M6.1');

  // C-04 two-tier rollback separation
  assert(!opRollbackSql.toLowerCase().includes('drop table'), 'Operational rollback must NOT drop tables');
  assert(opRollbackSql.includes('revoke execute on function public.ingest_analytics_events'), 'Operational rollback disables ingestion');
  assert(teardownSql.includes('DESTRUCTIVE TEARDOWN') && teardownSql.includes('IRREVERSIBLE DATA LOSS'), 'Destructive teardown carries explicit warning');
  assert(teardownSql.includes('drop function if exists public.set_analytics_consent(boolean, boolean, text);'), 'Destructive teardown matches 3-arg signature');

  assert(pgtapSql.includes('select plan(34);'), 'pgTAP suite defines 34 assertions');
  assert(html.includes('id="settingsAnalyticsSection"') && !html.includes('deleteExisting'), 'Settings consent UI has zero deleteExisting bypass');
  assert(swJs.includes("'./src/core/analytics-client.js'"), 'sw.js precaches analytics-client.js');
});
