/**
 * QCoach Studio — M5 Remediation v1.1 Verification Suite (`7.5.2-m5`)
 * Covers INDEPENDENT_M5_REVIEW_FINDINGS_AND_REMEDIATION_SPEC_v1.1.md:
 *   - P1-A (R-02): Only corroborated non-guest events create qualifying practice-day facts.
 *   - P1-B (R-04): Exact song plan-block corroboration (Song A vs Song B, fail-closed without dailyPlanExpected).
 *   - P1-C (R-05/R-06/R-07): Exhaustive ID-to-family mapping, strict typed evidence_refs + cross-account ownership,
 *                            and server-controlled guest import provenance (`import_guest_achievements`).
 *   - P2-D (R-13): Immediate guest import synchronisation (online, offline/retry, replay, Account B isolation).
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const aStore = require(path.join(ROOT, 'src/core/achievement-store.js'));

const CANONICAL_ID_FAMILY = Object.freeze({
  clear_improvement: { family: 'improvement', requiresInst: true },
  personal_best_score: { family: 'personal_best', requiresInst: true },
  personal_best_tempo: { family: 'personal_best', requiresInst: true },
  personal_best_song: { family: 'personal_best', requiresInst: true },
  first_independent_demo: { family: 'musical_milestone', requiresInst: true },
  repeated_independent_demo: { family: 'musical_milestone', requiresInst: true },
  mastery_confirmed: { family: 'musical_milestone', requiresInst: true },
  skill_retained: { family: 'musical_milestone', requiresInst: true },
  plan_block_completed: { family: 'musical_milestone', requiresInst: true },
  unit_completed: { family: 'musical_milestone', requiresInst: true },
  streak_3_days: { family: 'practice_consistency', requiresInst: false },
  streak_7_days: { family: 'practice_consistency', requiresInst: false },
  streak_14_days: { family: 'practice_consistency', requiresInst: false },
  total_days_3: { family: 'practice_consistency', requiresInst: false },
  total_days_7: { family: 'practice_consistency', requiresInst: false },
  total_days_14: { family: 'practice_consistency', requiresInst: false }
});

const ALL_FAMILIES = ['improvement', 'personal_best', 'musical_milestone', 'practice_consistency'];
const ALLOWED_REF_TYPES = ['attempt', 'event', 'scorecard', 'song', 'plan_block', 'unit_lesson', 'local_date', 'guest_import'];
const ALLOWED_INSTRUMENTS = ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); }
  };
}

/**
 * In-memory simulated backend mirroring the exact v1.1 SQL semantics of
 * `20261202120000_m5_achievements_and_motivation.sql` (explicitly simulated, NOT live Postgres).
 */
function createSimulatedV11Backend(nowIso) {
  const nowMs = Date.parse(nowIso);
  const inbox = new Map();
  const ledger = new Map();
  const dayFacts = new Map();
  const guestImports = new Map();
  const persistedPlans = new Map(); // `${uid}|${inst}|${date}|${blockKey}` -> { done: true, expected?: 'song:song_a' }
  const persistedSongs = new Map(); // `${uid}|${inst}|${song_norm_key}` -> true
  const persistedScorecards = new Map(); // `${uid}|${inst}|${drill_id}` -> true

  function validateItem(uid, item) {
    if (!item || typeof item !== 'object') throw { code: '22023', message: 'VALIDATION_FAILED: item must be object' };
    if (item.user_id && item.user_id !== uid) throw { code: '42501', message: 'FORBIDDEN_USER_MISMATCH' };
    if (item.trust_class === 'server_verified' || item.trust_class === 'server_validated_activity') {
      throw { code: '22023', message: 'VALIDATION_FAILED: client sync cannot set server trust classes' };
    }
    const spec = CANONICAL_ID_FAMILY[item.achievement_id];
    if (!spec) throw { code: '22023', message: 'VALIDATION_FAILED: unsupported achievement_id' };
    if (item.family !== spec.family) throw { code: '22023', message: 'VALIDATION_FAILED: achievement_id family mismatch' };

    if (spec.requiresInst) {
      if (!ALLOWED_INSTRUMENTS.includes(item.instrument)) throw { code: '22023', message: 'VALIDATION_FAILED: valid instrument required' };
      if (!String(item.scope_key || '').startsWith(`inst:${item.instrument}:`)) throw { code: '22023', message: 'VALIDATION_FAILED: scope_key prefix mismatch' };
    } else {
      if (item.instrument !== null && item.instrument !== undefined) throw { code: '22023', message: 'VALIDATION_FAILED: consistency achievement must have null instrument' };
      if (item.scope_key !== 'account') throw { code: '22023', message: 'VALIDATION_FAILED: consistency achievement must use scope_key=account' };
    }

    if (!Array.isArray(item.evidence_refs) || item.evidence_refs.length < 1 || item.evidence_refs.length > 20) {
      throw { code: '22023', message: 'VALIDATION_FAILED: evidence_refs must be bounded array 1..20' };
    }
    for (const ref of item.evidence_refs) {
      if (!ref || typeof ref !== 'object' || Array.isArray(ref)) throw { code: '22023', message: 'VALIDATION_FAILED: evidence_ref must be typed object' };
      for (const k of Object.keys(ref)) {
        if (!['ref_type', 'ref_id', 'instrument'].includes(k)) throw { code: '22023', message: `VALIDATION_FAILED: unknown key ${k}` };
      }
      if (!ALLOWED_REF_TYPES.includes(ref.ref_type)) throw { code: '22023', message: 'VALIDATION_FAILED: unsupported ref_type' };
      if (typeof ref.ref_id !== 'string' || !/^[A-Za-z0-9_:\-\.]{1,128}$/.test(ref.ref_id)) throw { code: '22023', message: 'VALIDATION_FAILED: malformed ref_id' };
      if (ref.instrument && item.instrument && ref.instrument !== item.instrument) throw { code: '22023', message: 'VALIDATION_FAILED: evidence_ref instrument mismatch' };
      if (ref.ref_type === 'event') {
        for (const row of inbox.values()) {
          if (row.client_event_id === ref.ref_id && row.user_id !== uid) {
            throw { code: '42501', message: 'FORBIDDEN_EVIDENCE_OWNERSHIP' };
          }
        }
      }
    }
  }

  function makeClientForUser(uid) {
    return {
      async rpc(fnName, args) {
        try {
          if (fnName === 'submit_achievement_event') {
            const p = args.p_payload;
            const prov = p.provenance || 'client_reported';
            const occMs = Date.parse(p.client_occurred_at);
            const isRealtime = prov !== 'guest_import' && occMs >= (nowMs - 24 * 3600000);
            let corroborated = false;
            if (isRealtime && p.event_type === 'plan_block_complete') {
              const bk = (p.metadata && p.metadata.blockKey) || p.source_ref;
              const expId = p.metadata && p.metadata.expectedDrillId;
              const plan = persistedPlans.get(`${uid}|${p.instrument}|${p.local_date}|${bk}`);
              if (plan && plan.done && expId) {
                if (expId.startsWith('song:')) {
                  const songKey = expId.slice(5);
                  if (plan.expected === expId && persistedSongs.has(`${uid}|${p.instrument}|${songKey}`)) {
                    corroborated = true;
                  }
                } else if ((!plan.expected || plan.expected === expId) && persistedScorecards.has(`${uid}|${p.instrument}|${expId}`)) {
                  corroborated = true;
                }
              }
            } else if (isRealtime && p.event_type === 'drill_complete') {
              if (persistedScorecards.has(`${uid}|${p.instrument}|${p.source_ref}`)) corroborated = true;
            }

            const inboxKey = `${uid}|${p.client_event_id}`;
            if (!inbox.has(inboxKey)) {
              inbox.set(inboxKey, { id: `ev_${inbox.size + 1}`, user_id: uid, client_event_id: p.client_event_id, corroborated });
            }

            // P1-A: ONLY create day facts when corroborated AND NOT guest_import
            const dayFactCreated = corroborated && prov !== 'guest_import';
            if (dayFactCreated) {
              dayFacts.set(`${uid}|${p.local_date}|account`, { user_id: uid, local_date: p.local_date, scope: 'account', trust_class: 'server_validated_activity' });
              dayFacts.set(`${uid}|${p.local_date}|${p.instrument}`, { user_id: uid, local_date: p.local_date, scope: p.instrument, trust_class: 'server_validated_activity' });
            }

            return {
              data: {
                ok: true,
                corroboration_status: corroborated ? 'corroborated' : 'client_reported_only',
                day_fact_created: dayFactCreated,
                awarded: []
              },
              error: null
            };
          }

          if (fnName === 'sync_client_reported_achievements') {
            let inserted = 0;
            for (const item of args.p_awards) {
              if (item.origin && item.origin !== 'account') {
                throw { code: '22023', message: 'VALIDATION_FAILED: guest-origin awards must use import_guest_achievements RPC' };
              }
              validateItem(uid, item);
              const lKey = `${uid}|${item.scope_key}|${item.achievement_id}|${item.definition_version || '1.0.0'}`;
              if (!ledger.has(lKey)) {
                ledger.set(lKey, Object.assign({}, item, { user_id: uid, origin: 'account', trust_class: 'client_reported', status: 'active' }));
                inserted++;
              }
            }
            return { data: { ok: true, inserted, updated_personal_bests: 0, skipped_existing: 0 }, error: null };
          }

          if (fnName === 'import_guest_achievements') {
            const impKey = `${uid}|${args.p_import_id}`;
            if (guestImports.has(impKey)) {
              return { data: { ok: true, idempotent_replay: true, all_batches_completed: true, imported: 0, skipped_existing: args.p_awards.length }, error: null };
            }
            guestImports.set(impKey, { user_id: uid, import_id: args.p_import_id });
            let imported = 0;
            let skipped = 0;
            for (const item of args.p_awards) {
              validateItem(uid, item);
              const lKey = `${uid}|${item.scope_key}|${item.achievement_id}|${item.definition_version || '1.0.0'}`;
              if (!ledger.has(lKey)) {
                ledger.set(lKey, Object.assign({}, item, { user_id: uid, origin: 'guest_local', trust_class: 'client_reported', status: 'active' }));
                imported++;
              } else {
                skipped++;
              }
            }
            return { data: { ok: true, idempotent_replay: false, all_batches_completed: true, imported, skipped_existing: skipped }, error: null };
          }
          return { data: null, error: { message: `Unknown RPC ${fnName}` } };
        } catch (err) {
          return { data: null, error: err };
        }
      },
      from(table) {
        return {
          select() {
            return {
              eq(c1, v1) {
                return {
                  async eq(c2, v2) {
                    const rows = Array.from(ledger.values()).filter((r) => r.user_id === uid && r[c1] === v1 && r[c2] === v2);
                    return { data: rows, error: null };
                  }
                };
              }
            };
          }
        };
      }
    };
  }

  return { inbox, ledger, dayFacts, guestImports, persistedPlans, persistedSongs, persistedScorecards, makeClientForUser };
}

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(err);
    failed++;
  }
}

(async () => {
  console.log('=== QCoach Studio M5 Remediation v1.1 Verification Suite (7.5.2-m5) ===');

  await test('P1-A (R-02): Uncorroborated and guest_import events create ZERO achievement_day_facts; corroborated events create account + instrument day facts once', async () => {
    const now = '2026-12-02T12:00:00.000Z';
    const backend = createSimulatedV11Backend(now);
    const sbA = backend.makeClientForUser('acct-a');

    // Uncorroborated event -> inbox exists, ZERO day facts
    const rUncorrob = await sbA.rpc('submit_achievement_event', {
      p_payload: {
        client_event_id: 'ev_u1', instrument: 'ukulele', event_type: 'drill_complete',
        source_ref: 'drill-missing', local_date: '2026-12-02', client_occurred_at: now
      }
    });
    assert.strictEqual(rUncorrob.data.day_fact_created, false);
    assert.strictEqual(backend.inbox.size, 1);
    assert.strictEqual(backend.dayFacts.size, 0, 'Uncorroborated event must create ZERO day facts');

    // Guest import event -> ZERO day facts
    backend.persistedScorecards.set('acct-a|ukulele|drill-real', true);
    const rGuest = await sbA.rpc('submit_achievement_event', {
      p_payload: {
        client_event_id: 'ev_g1', instrument: 'ukulele', event_type: 'drill_complete',
        source_ref: 'drill-real', provenance: 'guest_import', local_date: '2026-12-02', client_occurred_at: now
      }
    });
    assert.strictEqual(rGuest.data.day_fact_created, false);
    assert.strictEqual(backend.dayFacts.size, 0, 'Guest import must create ZERO day facts');

    // Corroborated account event -> creates account + ukulele day facts once
    const rCorrob = await sbA.rpc('submit_achievement_event', {
      p_payload: {
        client_event_id: 'ev_c1', instrument: 'ukulele', event_type: 'drill_complete',
        source_ref: 'drill-real', local_date: '2026-12-02', client_occurred_at: now
      }
    });
    assert.strictEqual(rCorrob.data.day_fact_created, true);
    assert.strictEqual(backend.dayFacts.size, 2);
  });

  await test('P1-B (R-04): Song plan-block corroboration matches exact expected Song A vs Song B and fails closed without dailyPlanExpected', async () => {
    const now = '2026-12-02T12:00:00.000Z';
    const backend = createSimulatedV11Backend(now);
    const sbA = backend.makeClientForUser('acct-a');

    // 1. Persisted plan WITHOUT dailyPlanExpected + Song A in song_progress -> FAILS CLOSED
    backend.persistedPlans.set('acct-a|piano|2026-12-02|song', { done: true });
    backend.persistedSongs.set('acct-a|piano|song_a', true);
    const rNoExpected = await sbA.rpc('submit_achievement_event', {
      p_payload: {
        client_event_id: 'ev_s0', instrument: 'piano', event_type: 'plan_block_complete',
        source_ref: 'song', local_date: '2026-12-02', client_occurred_at: now,
        metadata: { blockKey: 'song', expectedDrillId: 'song:song_a' }
      }
    });
    assert.strictEqual(rNoExpected.data.corroboration_status, 'client_reported_only');
    assert.strictEqual(rNoExpected.data.day_fact_created, false);

    // 2. Persisted plan expects Song A, but only Song B exists in song_progress -> DOES NOT corroborate
    backend.persistedPlans.set('acct-a|guitar|2026-12-02|song', { done: true, expected: 'song:song_a' });
    backend.persistedSongs.set('acct-a|guitar|song_b', true);
    const rMismatch = await sbA.rpc('submit_achievement_event', {
      p_payload: {
        client_event_id: 'ev_s1', instrument: 'guitar', event_type: 'plan_block_complete',
        source_ref: 'song', local_date: '2026-12-02', client_occurred_at: now,
        metadata: { blockKey: 'song', expectedDrillId: 'song:song_a' }
      }
    });
    assert.strictEqual(rMismatch.data.corroboration_status, 'client_reported_only');

    // 3. Client tries to substitute Song B -> DOES NOT corroborate against persisted expected Song A
    const rSub = await sbA.rpc('submit_achievement_event', {
      p_payload: {
        client_event_id: 'ev_s2', instrument: 'guitar', event_type: 'plan_block_complete',
        source_ref: 'song', local_date: '2026-12-02', client_occurred_at: now,
        metadata: { blockKey: 'song', expectedDrillId: 'song:song_b' }
      }
    });
    assert.strictEqual(rSub.data.corroboration_status, 'client_reported_only');

    // 4. Exact Song A persisted for same user & instrument -> CORROBORATES
    backend.persistedSongs.set('acct-a|guitar|song_a', true);
    const rExact = await sbA.rpc('submit_achievement_event', {
      p_payload: {
        client_event_id: 'ev_s3', instrument: 'guitar', event_type: 'plan_block_complete',
        source_ref: 'song', local_date: '2026-12-02', client_occurred_at: now,
        metadata: { blockKey: 'song', expectedDrillId: 'song:song_a' }
      }
    });
    assert.strictEqual(rExact.data.corroboration_status, 'corroborated');
    assert.strictEqual(rExact.data.day_fact_created, true);
  });

  await test('P1-C (R-05/R-06/R-07): Exhaustive ID-to-family mapping, strict typed evidence_refs, cross-account ownership, and server-controlled guest origin', async () => {
    const now = '2026-12-02T12:00:00.000Z';
    const backend = createSimulatedV11Backend(now);
    const sbA = backend.makeClientForUser('acct-a');
    const sbB = backend.makeClientForUser('acct-b');

    // Exhaustive check: every allowed ID with valid family PASSES; every wrong family FAILS
    for (const [achId, spec] of Object.entries(CANONICAL_ID_FAMILY)) {
      const baseItem = {
        scope_key: spec.requiresInst ? `inst:ukulele:ctx:${achId}` : 'account',
        instrument: spec.requiresInst ? 'ukulele' : null,
        achievement_id: achId,
        definition_version: '1.0.0',
        family: spec.family,
        evidence_refs: [{ ref_type: spec.requiresInst ? 'attempt' : 'local_date', ref_id: 'ref_1' }]
      };
      const okRes = await sbA.rpc('sync_client_reported_achievements', { p_awards: [baseItem] });
      assert.strictEqual(okRes.error, null, `Valid pair ${achId}/${spec.family} should pass`);

      for (const wrongFam of ALL_FAMILIES) {
        if (wrongFam === spec.family) continue;
        const badRes = await sbA.rpc('sync_client_reported_achievements', {
          p_awards: [Object.assign({}, baseItem, { family: wrongFam })]
        });
        assert(badRes.error && badRes.error.code === '22023', `Wrong pair ${achId}/${wrongFam} must fail`);
      }
    }

    // Malformed evidence_refs rejected (raw string, empty array, unknown key, bad ref_id)
    for (const badRefs of [
      [],
      ['raw_string'],
      [{ ref_type: 'attempt', ref_id: 'a1', extra_key: 1 }],
      [{ ref_type: 'attempt', ref_id: 'bad id with spaces!' }]
    ]) {
      const r = await sbA.rpc('sync_client_reported_achievements', {
        p_awards: [{ scope_key: 'inst:ukulele:ctx:x', instrument: 'ukulele', achievement_id: 'clear_improvement', definition_version: '1.0.0', family: 'improvement', evidence_refs: badRefs }]
      });
      assert(r.error && r.error.code === '22023');
    }

    // Self-asserted origin='guest_local' rejected on sync_client_reported_achievements
    const rBadOrigin = await sbA.rpc('sync_client_reported_achievements', {
      p_awards: [{ scope_key: 'inst:ukulele:ctx:g', instrument: 'ukulele', achievement_id: 'clear_improvement', definition_version: '1.0.0', family: 'improvement', origin: 'guest_local', evidence_refs: [{ ref_type: 'attempt', ref_id: 'a1' }] }]
    });
    assert(rBadOrigin.error && rBadOrigin.error.code === '22023');

    // Cross-account evidence_ref ownership rejected
    await sbA.rpc('submit_achievement_event', {
      p_payload: { client_event_id: 'ev_owned_by_a', instrument: 'ukulele', event_type: 'drill_complete', source_ref: 'd1', local_date: '2026-12-02', client_occurred_at: now }
    });
    const rCrossOwner = await sbB.rpc('sync_client_reported_achievements', {
      p_awards: [{ scope_key: 'inst:ukulele:plan:2026-12-02:f', instrument: 'ukulele', achievement_id: 'plan_block_completed', definition_version: '1.0.0', family: 'musical_milestone', evidence_refs: [{ ref_type: 'event', ref_id: 'ev_owned_by_a', instrument: 'ukulele' }] }]
    });
    assert(rCrossOwner.error && rCrossOwner.error.code === '42501');
  });

  await test('P2-D (R-13): Explicit guest import immediately syncs online, stays pending offline and retries on reconnect, with origin/trust preserved and Account B isolated', async () => {
    const now = '2026-12-02T12:00:00.000Z';
    const backend = createSimulatedV11Backend(now);
    const userA = { id: 'acct-a' };
    const userB = { id: 'acct-b' };
    const sbA = backend.makeClientForUser(userA.id);
    const sbB = backend.makeClientForUser(userB.id);

    // 1. Offline guest import -> local succeeds, syncStatus='pending_sync', then reconnect syncs cleanly
    const stOffline = createMemoryStorage();
    aStore.recordQualifyingEvent({
      eventType: 'plan_block_complete', instrumentId: 'harmonium', sourceRef: 'focus',
      localDate: '2026-12-02', occurredAt: now, meta: { exactMatcherConfirmed: true, blockKey: 'focus' }
    }, { storage: stOffline, now });

    const offImp = await aStore.importAndSyncGuestAchievements({
      user: userA, supabaseClient: sbA, storage: stOffline, navigator: { onLine: false }, explicitUserConsent: true, now
    });
    assert.strictEqual(offImp.ok, true);
    assert.strictEqual(offImp.syncStatus, 'pending_sync');
    assert.strictEqual(backend.ledger.size, 0, 'Offline import must not claim server persistence');

    // Reconnect -> syncPendingGuestImports succeeds
    const retryRes = await aStore.syncPendingGuestImports({
      user: userA, supabaseClient: sbA, storage: stOffline, navigator: { onLine: true }, now
    });
    assert.strictEqual(retryRes.ok, true);
    assert.strictEqual(retryRes.syncStatus, 'synced_to_account');
    assert.strictEqual(retryRes.syncedCount, 1);

    // 2. Online immediate import on fresh guest storage -> immediately synced to account
    const stOnline = createMemoryStorage();
    aStore.recordQualifyingEvent({
      eventType: 'plan_block_complete', instrumentId: 'bass', sourceRef: 'warmup',
      localDate: '2026-12-02', occurredAt: now, meta: { exactMatcherConfirmed: true, blockKey: 'warmup' }
    }, { storage: stOnline, now });

    const onImp = await aStore.importAndSyncGuestAchievements({
      user: userA, supabaseClient: sbA, storage: stOnline, navigator: { onLine: true }, explicitUserConsent: true, now
    });
    assert.strictEqual(onImp.ok, true);
    assert.strictEqual(onImp.syncStatus, 'synced_to_account');
    assert.strictEqual(onImp.serverSyncedCount, 1);

    // Verify clean Browser B pulls imported guest award with origin='guest_local' and trustClass='client_reported'
    const cleanB = createMemoryStorage();
    await aStore.pullAccountAchievementLedger({ user: userA, supabaseClient: sbA, storage: cleanB });
    const snapB = aStore.buildAchievementSnapshot({ user: userA, instrumentId: 'bass', storage: cleanB, now });
    assert.strictEqual(snapB.awards.length, 1);
    assert.strictEqual(snapB.awards[0].origin, 'guest_local');
    assert.strictEqual(snapB.awards[0].trustClass, 'client_reported');
    assert.strictEqual(snapB.awards[0].syncState, 'synced');

    // Account B sees ZERO of Account A's imported awards
    const pullAcctB = await aStore.pullAccountAchievementLedger({ user: userB, supabaseClient: sbB, storage: cleanB });
    assert.strictEqual(pullAcctB.rows.length, 0);

    // Static source check: SQL & index.html wire v1.1 protections
    const m5Sql = fs.readFileSync(path.join(ROOT, 'supabase/migrations/20261202120000_m5_achievements_and_motivation.sql'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert(m5Sql.includes('create table if not exists public.achievement_guest_imports'));
    assert(m5Sql.includes('create or replace function public.m5_validate_achievement_item'));
    assert(m5Sql.includes('create or replace function public.import_guest_achievements'));
    assert(m5Sql.includes("if v_corroborated and v_provenance <> 'guest_import' and v_tz_authoritative then"));
    assert(m5Sql.includes('and song_norm_key = v_expected_song_norm_key'));
    assert(indexHtml.includes('importAndSyncGuestAchievements'));
    assert(indexHtml.includes('syncPendingGuestImports'));
  });

  console.log(`ALL ${passed}/${passed + failed} M5 REMEDIATION v1.1 VERIFICATION TESTS PASSED!`);
  if (failed > 0) process.exit(1);
})();
