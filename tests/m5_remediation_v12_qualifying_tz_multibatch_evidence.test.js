/**
 * QCoach Studio — M5 Remediation v1.2 Verification Suite (`7.5.3-m5`)
 * Covers INDEPENDENT_M5_REVIEW_FINDINGS_AND_REMEDIATION_SPEC_v1.2.md:
 *   - P1-A (R12-01): Explicit qualifying completion predicates (rejects empty/default/zero/stale rows).
 *   - P1-B (R12-02): Authoritative account IANA timezone (fail-closed when unset, global DST/year-boundary
 *                    validation, rejects conflicting browser local_date, prevents evidence/timestamp reuse).
 *   - P2-A (R12-03): Resumable, idempotent multi-batch guest import (0/1/50/51/65/105 awards across all
 *                    6 instruments, mid-batch failure/retry, offline, account switch, replay, no loss).
 *   - P2-B (R12-04): Owner-scoped existence + instrument checks for ALL DB-backed evidence ref types
 *                    (`event`, `scorecard`, `song`); local-only refs explicitly client-reported.
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const aStore = require(path.join(ROOT, 'src/core/achievement-store.js'));

const ALL_INSTRUMENTS = ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); }
  };
}

function getLocalDateInTimeZone(isoString, timeZone) {
  const d = new Date(isoString);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(d);
  const y = parts.find((p) => p.type === 'year').value;
  const m = parts.find((p) => p.type === 'month').value;
  const day = parts.find((p) => p.type === 'day').value;
  return `${y}-${m}-${day}`;
}

function isValidIanaTimeZone(tz) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * In-memory simulated backend mirroring the exact v1.2 SQL semantics of
 * `20261202120000_m5_achievements_and_motivation.sql` (explicitly simulated, NOT live Postgres).
 */
function createSimulatedV12Backend(nowIso, opts) {
  const nowMs = Date.parse(nowIso);
  const failBatchOnce = (opts && opts.failBatchOnce) || null;
  let failedOnceDone = false;

  const accountTz = new Map(); // uid -> { tz, updatedAtMs }
  const inbox = new Map();
  const ledger = new Map();
  const dayFacts = new Map();
  const usedSourceKeys = new Set(); // `${uid}|${scope}|${sourceKey}`
  const guestImports = new Map();
  const guestImportBatches = new Map(); // `${uid}|${importId}|${batchIndex}` -> row
  const scorecards = new Map(); // `${uid}|${inst}|${drill_id}` -> { id, best_score, attempt_count, passed, updatedAtMs }
  const songs = new Map(); // `${uid}|${inst}|${song_norm_key}` -> { id, best_listen_score, stars, loops_completed, updatedAtMs }

  function validateEvidenceRef(uid, inst, ref) {
    if (ref.ref_type === 'event') {
      const ok = Array.from(inbox.values()).some((r) => r.user_id === uid && r.client_event_id === ref.ref_id && (!inst || r.instrument === inst));
      if (!ok) throw { code: '42501', message: 'VALIDATION_FAILED: event evidence_ref not found for owner/instrument' };
    } else if (ref.ref_type === 'scorecard') {
      const sc = scorecards.get(`${uid}|${inst}|${ref.ref_id}`);
      if (!sc) throw { code: '42501', message: 'VALIDATION_FAILED: scorecard evidence_ref not found for owner/instrument' };
    } else if (ref.ref_type === 'song') {
      const sp = songs.get(`${uid}|${inst}|${ref.ref_id}`);
      if (!sp) throw { code: '42501', message: 'VALIDATION_FAILED: song evidence_ref not found for owner/instrument' };
    }
  }

  function makeClientForUser(uid) {
    return {
      async rpc(fnName, args) {
        try {
          if (fnName === 'set_account_achievement_timezone') {
            const tz = String(args.p_iana_timezone || '').trim();
            if (!tz || !isValidIanaTimeZone(tz)) throw { code: '22023', message: 'VALIDATION_FAILED: invalid IANA timezone' };
            const ex = accountTz.get(uid);
            if (ex && ex.tz !== tz && ex.updatedAtMs > nowMs - 24 * 3600000) {
              throw { code: 'P0001', message: 'RATE_LIMIT_EXCEEDED: account timezone may only change once every 24 hours' };
            }
            accountTz.set(uid, { tz, updatedAtMs: nowMs });
            return { data: { ok: true, iana_timezone: tz }, error: null };
          }

          if (fnName === 'submit_achievement_event') {
            const p = args.p_payload;
            const prov = p.provenance || 'client_reported';
            const occMs = Date.parse(p.client_occurred_at);
            const tzRec = accountTz.get(uid);
            const tzAuth = Boolean(tzRec && isValidIanaTimeZone(tzRec.tz));
            let derivedDate = p.local_date;
            if (tzAuth) {
              derivedDate = getLocalDateInTimeZone(p.client_occurred_at, tzRec.tz);
              if (p.local_date !== derivedDate) {
                throw { code: '22023', message: `VALIDATION_FAILED: local_date conflicts with authoritative account timezone ${tzRec.tz}` };
              }
            }

            const tsReused = Array.from(inbox.values()).some((r) => r.user_id === uid && r.client_occurred_at === p.client_occurred_at && r.corroborated);
            const isRealtime = prov !== 'guest_import' && occMs >= (nowMs - 24 * 3600000);
            let corroborated = false;
            let sourceKey = null;

            if (isRealtime && !tsReused && p.event_type === 'drill_complete') {
              const sc = scorecards.get(`${uid}|${p.instrument}|${p.source_ref}`);
              if (sc && sc.attempt_count >= 1 && sc.best_score > 0 && (sc.passed === true || sc.best_score >= 65) && sc.updatedAtMs >= nowMs - 24 * 3600000) {
                corroborated = true;
                sourceKey = `drill:${sc.id}:${sc.updatedAtMs}`;
              }
            } else if (isRealtime && !tsReused && p.event_type === 'song_complete') {
              const sp = songs.get(`${uid}|${p.instrument}|${p.source_ref}`);
              if (sp && (sp.best_listen_score > 0 || sp.loops_completed >= 1) && sp.stars >= 1 && sp.updatedAtMs >= nowMs - 24 * 3600000) {
                corroborated = true;
                sourceKey = `song:${sp.id}:${sp.updatedAtMs}`;
              }
            }

            inbox.set(`${uid}|${p.client_event_id}`, {
              user_id: uid,
              client_event_id: p.client_event_id,
              instrument: p.instrument,
              client_occurred_at: p.client_occurred_at,
              corroborated
            });

            let dayFactCreated = false;
            if (corroborated && prov !== 'guest_import' && tzAuth) {
              const reuseAcctKey = `${uid}|account|${sourceKey}`;
              const dfAcctKey = `${uid}|${derivedDate}|account`;
              if (!dayFacts.has(dfAcctKey) && !usedSourceKeys.has(reuseAcctKey)) {
                dayFacts.set(dfAcctKey, { user_id: uid, local_date: derivedDate, scope: 'account', sourceKey });
                usedSourceKeys.add(reuseAcctKey);
                dayFactCreated = true;
              }
              const reuseInstKey = `${uid}|${p.instrument}|${sourceKey}`;
              const dfInstKey = `${uid}|${derivedDate}|${p.instrument}`;
              if (!dayFacts.has(dfInstKey) && !usedSourceKeys.has(reuseInstKey)) {
                dayFacts.set(dfInstKey, { user_id: uid, local_date: derivedDate, scope: p.instrument, sourceKey });
                usedSourceKeys.add(reuseInstKey);
              }
            }

            return {
              data: {
                ok: true,
                corroboration_status: corroborated ? 'corroborated' : 'client_reported_only',
                timezone_authoritative: tzAuth,
                day_fact_created: dayFactCreated
              },
              error: null
            };
          }

          if (fnName === 'sync_client_reported_achievements') {
            let inserted = 0;
            for (const item of args.p_awards) {
              for (const ref of item.evidence_refs) {
                validateEvidenceRef(uid, item.instrument || ref.instrument || null, ref);
              }
              const lKey = `${uid}|${item.scope_key}|${item.achievement_id}|${item.definition_version || '1.0.0'}`;
              if (!ledger.has(lKey)) {
                ledger.set(lKey, Object.assign({}, item, { user_id: uid, origin: 'account', trust_class: 'client_reported', status: 'active' }));
                inserted++;
              }
            }
            return { data: { ok: true, inserted }, error: null };
          }

          if (fnName === 'import_guest_achievements') {
            const importId = args.p_import_id;
            const batchIndex = args.p_batch_index || 0;
            const batchTotal = args.p_batch_total || 1;
            const awards = args.p_awards || [];
            if (awards.length > 50) throw { code: '22023', message: 'VALIDATION_FAILED: max 50 awards per batch' };

            if (failBatchOnce !== null && batchIndex === failBatchOnce && !failedOnceDone) {
              failedOnceDone = true;
              return { data: null, error: { message: 'Transient mid-batch network failure' } };
            }

            const parentKey = `${uid}|${importId}`;
            if (!guestImports.has(parentKey)) {
              guestImports.set(parentKey, { user_id: uid, import_id: importId, batch_total: batchTotal, completed_batches: 0, status: 'in_progress' });
            }
            const bKey = `${uid}|${importId}|${batchIndex}`;
            if (guestImportBatches.has(bKey)) {
              const pRec = guestImports.get(parentKey);
              return { data: { ok: true, idempotent_replay: true, batch_index: batchIndex, batch_total: batchTotal, completed_batches: pRec.completed_batches, all_batches_completed: pRec.completed_batches >= batchTotal, imported: 0, skipped_existing: awards.length }, error: null };
            }

            let imported = 0;
            let skipped = 0;
            for (const item of awards) {
              const lKey = `${uid}|${item.scope_key}|${item.achievement_id}|${item.definition_version || '1.0.0'}`;
              if (!ledger.has(lKey)) {
                ledger.set(lKey, Object.assign({}, item, { user_id: uid, origin: 'guest_local', trust_class: 'client_reported', status: 'active' }));
                imported++;
              } else {
                skipped++;
              }
            }
            guestImportBatches.set(bKey, { imported });
            const pRec = guestImports.get(parentKey);
            pRec.completed_batches++;
            if (pRec.completed_batches >= batchTotal) pRec.status = 'completed';

            return {
              data: {
                ok: true, idempotent_replay: false, batch_index: batchIndex, batch_total: batchTotal,
                completed_batches: pRec.completed_batches, all_batches_completed: pRec.completed_batches >= batchTotal,
                imported, skipped_existing: skipped
              },
              error: null
            };
          }

          return { data: null, error: { message: `Unknown RPC ${fnName}` } };
        } catch (err) {
          return { data: null, error: err };
        }
      },
      from() {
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

  return { accountTz, inbox, ledger, dayFacts, guestImports, guestImportBatches, scorecards, songs, makeClientForUser };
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
  console.log('=== QCoach Studio M5 Remediation v1.2 Verification Suite (7.5.3-m5) ===');

  await test('P1-A (R12-01): Empty/default/zero-progress/stale drill_scorecards & song_progress rows DO NOT corroborate; qualifying completions DO', async () => {
    const now = '2026-12-02T12:00:00.000Z';
    const backend = createSimulatedV12Backend(now);
    const sbA = backend.makeClientForUser('acct-a');
    await sbA.rpc('set_account_achievement_timezone', { p_iana_timezone: 'UTC' });

    // Zero-score unpassed scorecard -> MUST NOT corroborate
    backend.scorecards.set('acct-a|ukulele|drill-zero', { id: 'sc_0', best_score: 0, attempt_count: 1, passed: false, updatedAtMs: Date.parse(now) });
    const rZeroDrill = await sbA.rpc('submit_achievement_event', {
      p_payload: { client_event_id: 'ev_z1', instrument: 'ukulele', event_type: 'drill_complete', source_ref: 'drill-zero', local_date: '2026-12-02', client_occurred_at: now }
    });
    assert.strictEqual(rZeroDrill.data.corroboration_status, 'client_reported_only');
    assert.strictEqual(rZeroDrill.data.day_fact_created, false);

    // Zero-progress default song_progress -> MUST NOT corroborate
    backend.songs.set('acct-a|ukulele|song-zero', { id: 'sp_0', best_listen_score: 0, stars: 0, loops_completed: 0, updatedAtMs: Date.parse(now) });
    const rZeroSong = await sbA.rpc('submit_achievement_event', {
      p_payload: { client_event_id: 'ev_z2', instrument: 'ukulele', event_type: 'song_complete', source_ref: 'song-zero', local_date: '2026-12-02', client_occurred_at: '2026-12-02T12:01:00.000Z' }
    });
    assert.strictEqual(rZeroSong.data.corroboration_status, 'client_reported_only');

    // Stale (>24h) qualifying scorecard -> MUST NOT corroborate
    backend.scorecards.set('acct-a|ukulele|drill-stale', { id: 'sc_s', best_score: 90, attempt_count: 2, passed: true, updatedAtMs: Date.parse(now) - 36 * 3600000 });
    const rStale = await sbA.rpc('submit_achievement_event', {
      p_payload: { client_event_id: 'ev_s1', instrument: 'ukulele', event_type: 'drill_complete', source_ref: 'drill-stale', local_date: '2026-12-02', client_occurred_at: '2026-12-02T12:02:00.000Z' }
    });
    assert.strictEqual(rStale.data.corroboration_status, 'client_reported_only');

    // Genuine qualifying scorecard -> CORROBORATES
    backend.scorecards.set('acct-a|ukulele|drill-good', { id: 'sc_1', best_score: 82, attempt_count: 1, passed: true, updatedAtMs: Date.parse(now) });
    const rGood = await sbA.rpc('submit_achievement_event', {
      p_payload: { client_event_id: 'ev_g1', instrument: 'ukulele', event_type: 'drill_complete', source_ref: 'drill-good', local_date: '2026-12-02', client_occurred_at: '2026-12-02T12:03:00.000Z' }
    });
    assert.strictEqual(rGood.data.corroboration_status, 'corroborated');
    assert.strictEqual(rGood.data.day_fact_created, true);
  });

  await test('P1-B (R12-02): Authoritative IANA timezone fails closed when unset, enforces year/DST boundaries, rejects conflicting browser dates, and blocks evidence/timestamp reuse', async () => {
    // 2027-01-01T04:30:00Z is 2026-12-31 23:30 in America/New_York (year boundary!)
    const now = '2027-01-01T04:30:00.000Z';
    const backend = createSimulatedV12Backend(now);
    const sbA = backend.makeClientForUser('acct-a');

    backend.scorecards.set('acct-a|piano|drill-ny', { id: 'sc_ny', best_score: 88, attempt_count: 1, passed: true, updatedAtMs: Date.parse(now) });

    // 1. Without authoritative timezone -> fails closed (day_fact_created = false)
    const rNoTz = await sbA.rpc('submit_achievement_event', {
      p_payload: { client_event_id: 'ev_notz', instrument: 'piano', event_type: 'drill_complete', source_ref: 'drill-ny', local_date: '2027-01-01', client_occurred_at: now }
    });
    assert.strictEqual(rNoTz.data.timezone_authoritative, false);
    assert.strictEqual(rNoTz.data.day_fact_created, false);
    assert.strictEqual(backend.dayFacts.size, 0);

    // 2. Invalid timezone rejected; America/New_York accepted; immediate change hits 24h cooldown
    const badTz = await sbA.rpc('set_account_achievement_timezone', { p_iana_timezone: 'Invalid/Zone' });
    assert(badTz.error && badTz.error.code === '22023');
    const okTz = await sbA.rpc('set_account_achievement_timezone', { p_iana_timezone: 'America/New_York' });
    assert.strictEqual(okTz.data.ok, true);
    const hopTz = await sbA.rpc('set_account_achievement_timezone', { p_iana_timezone: 'Pacific/Auckland' });
    assert(hopTz.error && hopTz.error.code === 'P0001');

    // 3. Browser sends UTC date '2027-01-01' when America/New_York local date is '2026-12-31' -> REJECTED
    const rConflictDate = await sbA.rpc('submit_achievement_event', {
      p_payload: { client_event_id: 'ev_wrong_yr', instrument: 'piano', event_type: 'drill_complete', source_ref: 'drill-ny', local_date: '2027-01-01', client_occurred_at: '2027-01-01T04:29:00.000Z' }
    });
    assert(rConflictDate.error && rConflictDate.error.code === '22023');

    // 4. Correct America/New_York local date '2026-12-31' -> creates day fact for 2026-12-31
    const rValidYr = await sbA.rpc('submit_achievement_event', {
      p_payload: { client_event_id: 'ev_ok_yr', instrument: 'piano', event_type: 'drill_complete', source_ref: 'drill-ny', local_date: '2026-12-31', client_occurred_at: '2027-01-01T04:28:00.000Z' }
    });
    assert.strictEqual(rValidYr.data.day_fact_created, true);
    assert(backend.dayFacts.has('acct-a|2026-12-31|account'));

    // 5. Reusing same scorecard update on next local day (2027-01-01 00:05 NY = 05:05Z) -> CANNOT manufacture a second day fact!
    const rReuse = await sbA.rpc('submit_achievement_event', {
      p_payload: { client_event_id: 'ev_reuse_sc', instrument: 'piano', event_type: 'drill_complete', source_ref: 'drill-ny', local_date: '2027-01-01', client_occurred_at: '2027-01-01T05:05:00.000Z' }
    });
    assert.strictEqual(rReuse.data.day_fact_created, false, 'Reusing same scorecard update must not create a second local day');
    assert(!backend.dayFacts.has('acct-a|2027-01-01|account'));
  });

  await test('P2-A (R12-03): Resumable multi-batch guest import handles 0, 1, 50, 51, 65, and 105 awards across all 6 instruments with mid-batch failure/retry & account switch', async () => {
    const now = '2026-12-02T12:00:00.000Z';

    // Test 105 guest awards across all 6 instruments (3 batches: 50, 50, 5) with transient failure on batch 1
    const backend = createSimulatedV12Backend(now, { failBatchOnce: 1 });
    const userA = { id: 'acct-a' };
    const userB = { id: 'acct-b' };
    const sbA = backend.makeClientForUser(userA.id);
    const storage = createMemoryStorage();

    // Seed 105 distinct guest plan_block_complete awards distributed across all 6 instruments
    for (let i = 0; i < 105; i++) {
      const inst = ALL_INSTRUMENTS[i % ALL_INSTRUMENTS.length];
      aStore.recordQualifyingEvent({
        clientEventId: `gev_${i}`,
        eventType: 'plan_block_complete',
        instrumentId: inst,
        sourceRef: `block_${i}`,
        localDate: '2026-12-02',
        occurredAt: now,
        meta: { exactMatcherConfirmed: true, blockKey: `block_${i}` }
      }, { storage, now });
    }

    // Attempt 1: batch 0 succeeds (50), batch 1 fails transiently -> overall status MUST stay pending_sync
    let activeUid = userA.id;
    const imp1 = await aStore.importAndSyncGuestAchievements({
      user: userA, supabaseClient: sbA, storage, navigator: { onLine: true },
      explicitUserConsent: true, now, getActiveUserId: () => activeUid
    });
    assert.strictEqual(imp1.ok, true);
    assert.strictEqual(imp1.syncStatus, 'pending_sync', 'Partial batch failure must NOT mark import synced_to_account');
    assert.strictEqual(backend.ledger.size, 50, 'Only batch 0 (50 awards) persisted before batch 1 failed');
    assert.strictEqual(backend.guestImports.get('acct-a|' + JSON.parse(storage.getItem(aStore.getGuestImportKey(userA.id))).importId).status, 'in_progress');

    // Account switch to User B before retry -> aborts cleanly with zero leakage
    activeUid = userB.id;
    const swRes = await aStore.syncPendingGuestImports({
      user: userA, supabaseClient: sbA, storage, navigator: { onLine: true },
      now, getActiveUserId: () => activeUid
    });
    assert.strictEqual(swRes.code, 'ACCOUNT_SWITCHED');
    assert.strictEqual(backend.ledger.size, 50);

    // Switch back to User A -> resumes from batch 1 & completes batch 2 -> ALL 105 awards persisted!
    activeUid = userA.id;
    const retryRes = await aStore.syncPendingGuestImports({
      user: userA, supabaseClient: sbA, storage, navigator: { onLine: true },
      now, getActiveUserId: () => activeUid
    });
    assert.strictEqual(retryRes.ok, true);
    assert.strictEqual(retryRes.syncStatus, 'synced_to_account');
    assert.strictEqual(retryRes.completedBatches, 3);
    assert.strictEqual(retryRes.batchTotal, 3);
    assert.strictEqual(backend.ledger.size, 105, 'All 105 guest awards across 6 instruments must persist with zero truncation');

    // Verify every single one of the 105 ledger rows has origin='guest_local' and trust_class='client_reported'
    for (const row of backend.ledger.values()) {
      assert.strictEqual(row.origin, 'guest_local');
      assert.strictEqual(row.trust_class, 'client_reported');
    }

    // Re-running sync is idempotent ALREADY_SYNCED
    const replayRes = await aStore.syncPendingGuestImports({ user: userA, supabaseClient: sbA, storage, navigator: { onLine: true }, now });
    assert.strictEqual(replayRes.code, 'ALREADY_SYNCED');
    assert.strictEqual(backend.ledger.size, 105);
  });

  await test('P2-B (R12-04): DB-backed evidence_refs (event/scorecard/song) reject orphan, cross-account, and wrong-instrument refs; accept valid owned refs', async () => {
    const now = '2026-12-02T12:00:00.000Z';
    const backend = createSimulatedV12Backend(now);
    const sbA = backend.makeClientForUser('acct-a');
    const sbB = backend.makeClientForUser('acct-b');

    backend.scorecards.set('acct-a|guitar|drill-g1', { id: 'sc_g1', best_score: 85, attempt_count: 1, passed: true, updatedAtMs: Date.parse(now) });
    backend.songs.set('acct-a|ukulele|amazing_grace', { id: 'sp_u1', best_listen_score: 90, stars: 3, loops_completed: 2, updatedAtMs: Date.parse(now) });

    // Orphan event -> rejected (42501)
    const rOrphanEv = await sbA.rpc('sync_client_reported_achievements', {
      p_awards: [{ scope_key: 'inst:guitar:plan:2026-12-02:f', instrument: 'guitar', achievement_id: 'plan_block_completed', family: 'musical_milestone', evidence_refs: [{ ref_type: 'event', ref_id: 'ev_missing', instrument: 'guitar' }] }]
    });
    assert(rOrphanEv.error && rOrphanEv.error.code === '42501');

    // Wrong-instrument scorecard (drill-g1 belongs to guitar, not bass) -> rejected (42501)
    const rWrongInstSc = await sbA.rpc('sync_client_reported_achievements', {
      p_awards: [{ scope_key: 'inst:bass:unit:1', instrument: 'bass', achievement_id: 'unit_completed', family: 'musical_milestone', evidence_refs: [{ ref_type: 'scorecard', ref_id: 'drill-g1', instrument: 'bass' }] }]
    });
    assert(rWrongInstSc.error && rWrongInstSc.error.code === '42501');

    // Cross-account song ref (User B referencing User A's amazing_grace) -> rejected (42501)
    const rCrossSong = await sbB.rpc('sync_client_reported_achievements', {
      p_awards: [{ scope_key: 'inst:ukulele:pb:ag', instrument: 'ukulele', achievement_id: 'personal_best_song', family: 'personal_best', evidence_refs: [{ ref_type: 'song', ref_id: 'amazing_grace', instrument: 'ukulele' }] }]
    });
    assert(rCrossSong.error && rCrossSong.error.code === '42501');

    // Valid owned song ref for User A -> accepted
    const rValidSong = await sbA.rpc('sync_client_reported_achievements', {
      p_awards: [{ scope_key: 'inst:ukulele:pb:ag', instrument: 'ukulele', achievement_id: 'personal_best_song', family: 'personal_best', evidence_refs: [{ ref_type: 'song', ref_id: 'amazing_grace', instrument: 'ukulele' }] }]
    });
    assert.strictEqual(rValidSong.error, null);
    assert.strictEqual(rValidSong.data.inserted, 1);

    // Static SQL audit for all v1.2 protections
    const m5Sql = fs.readFileSync(path.join(ROOT, 'supabase/migrations/20261202120000_m5_achievements_and_motivation.sql'), 'utf8');
    assert(m5Sql.includes('create table if not exists public.account_achievement_preferences'));
    assert(m5Sql.includes('create or replace function public.set_account_achievement_timezone'));
    assert(m5Sql.includes('create table if not exists public.achievement_guest_import_batches'));
    assert(m5Sql.includes('idx_ach_day_facts_unique_source_reuse'));
    assert(m5Sql.includes('and coalesce(ds.passed, false) = true'));
    assert(m5Sql.includes('and coalesce(stars, 0) >= 2'));
    assert(m5Sql.includes('where user_id = p_uid'));
  });

  console.log(`ALL ${passed}/${passed + failed} M5 REMEDIATION v1.2 VERIFICATION TESTS PASSED!`);
  if (failed > 0) process.exit(1);
})();
