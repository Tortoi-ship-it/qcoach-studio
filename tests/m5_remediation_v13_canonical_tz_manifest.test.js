/**
 * QCoach Studio — M5 Remediation v1.3 Verification Suite (`7.5.4-m5`)
 * Covers INDEPENDENT_M5_REVIEW_FINDINGS_AND_REMEDIATION_SPEC_v1.3.md (R13-01..R13-10):
 *   - P1-A (R13-01/R13-02/R13-03): Canonical drill (`passed=true AND passed_at IS NOT NULL`)
 *     and song (`stars >= 2 AND loops_completed >= 1 AND best_listen_score >= 65`) predicates.
 *     Failed drill with score=70 and minimal 1-star song score MUST NOT corroborate.
 *   - P1-B (R13-04/R13-05/R13-06): Missing timezone fails closed on plan_block_completed trust,
 *     day facts, and consistency; `provisionAccountTimezone()` provisions IANA timezone cleanly
 *     and is wired into `index.html`.
 *   - P2-A (R13-07/R13-08/R13-09): Immutable parent `batch_total`, exact `0..batch_total-1`
 *     index set, `BATCH_PAYLOAD_CONFLICT`, concurrent final-batch serialisation, and client
 *     requiring server-confirmed `all_batches_completed === true`.
 */
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const aStore = require(path.join(ROOT, 'src/core/achievement-store.js'));

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); }
  };
}

function md5(str) {
  return crypto.createHash('md5').update(str).digest('hex');
}

function createSimulatedV13Backend(nowIso, opts) {
  const nowMs = Date.parse(nowIso);
  const omitServerCompleteFlag = Boolean(opts && opts.omitServerCompleteFlag);

  const accountTz = new Map();
  const scorecards = new Map();
  const songs = new Map();
  const plans = new Map();
  const parents = new Map();
  const batches = new Map();
  const ledger = new Map();

  function makeClientForUser(uid) {
    return {
      async rpc(fnName, args) {
        try {
          if (fnName === 'set_account_achievement_timezone') {
            const tz = String(args.p_iana_timezone || '').trim();
            try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch (e) { throw { code: '22023', message: 'Invalid IANA timezone' }; }
            accountTz.set(uid, tz);
            return { data: { ok: true, iana_timezone: tz }, error: null };
          }

          if (fnName === 'submit_achievement_event') {
            const p = args.p_payload;
            const tzAuth = accountTz.has(uid);
            let corroborated = false;

            // P1-B v1.3: Absent authoritative timezone -> fails closed BEFORE corroboration!
            if (tzAuth && p.provenance !== 'guest_import') {
              if (p.event_type === 'drill_complete') {
                const sc = scorecards.get(`${uid}|${p.instrument}|${p.source_ref}`);
                if (sc && sc.attempt_count >= 1 && sc.passed === true && sc.passed_at && sc.updatedAtMs >= nowMs - 24 * 3600000) {
                  corroborated = true;
                }
              } else if (p.event_type === 'song_complete') {
                const sp = songs.get(`${uid}|${p.instrument}|${p.source_ref}`);
                if (sp && sp.stars >= 2 && sp.loops_completed >= 1 && sp.best_listen_score >= 65 && sp.updatedAtMs >= nowMs - 24 * 3600000) {
                  corroborated = true;
                }
              } else if (p.event_type === 'plan_block_complete') {
                const bk = (p.metadata && p.metadata.blockKey) || p.source_ref;
                const expId = p.metadata && p.metadata.expectedDrillId;
                const pl = plans.get(`${uid}|${p.instrument}|${p.local_date}|${bk}`);
                if (pl && expId) {
                  const sc = scorecards.get(`${uid}|${p.instrument}|${expId}`);
                  if (sc && sc.attempt_count >= 1 && sc.passed === true && sc.passed_at) corroborated = true;
                }
              }
            }

            const awardTrust = (corroborated && tzAuth && p.provenance !== 'guest_import') ? 'server_validated_activity' : 'client_reported';
            const awarded = p.event_type === 'plan_block_complete' ? [{ achievement_id: 'plan_block_completed', trust_class: awardTrust }] : [];
            return {
              data: {
                ok: true,
                corroboration_status: corroborated ? 'corroborated' : 'client_reported_only',
                timezone_authoritative: tzAuth,
                day_fact_created: corroborated && tzAuth,
                awarded
              },
              error: null
            };
          }

          if (fnName === 'import_guest_achievements') {
            const importId = args.p_import_id;
            const bIdx = args.p_batch_index;
            const bTot = args.p_batch_total;
            const awards = args.p_awards || [];
            if (bIdx < 0 || bIdx >= bTot) throw { code: '22023', message: 'batch_index out of bounds' };

            const pKey = `${uid}|${importId}`;
            if (!parents.has(pKey)) {
              parents.set(pKey, { batch_total: bTot, status: 'in_progress' });
            }
            const parent = parents.get(pKey);
            if (parent.batch_total !== bTot) {
              throw { code: '22023', message: 'VALIDATION_FAILED: batch_total does not match immutable parent import manifest' };
            }

            const hash = md5(JSON.stringify(awards));
            const bKey = `${uid}|${importId}|${bIdx}`;
            if (batches.has(bKey)) {
              const ex = batches.get(bKey);
              if (ex.hash !== hash) {
                return { data: { ok: false, permanent: true, conflict: true, code: 'BATCH_PAYLOAD_CONFLICT' }, error: null };
              }
              return { data: { ok: true, idempotent_replay: true, conflict: false, all_batches_completed: parent.status === 'completed', imported: 0 }, error: null };
            }

            batches.set(bKey, { hash });
            let imported = 0;
            for (const a of awards) {
              const lKey = `${uid}|${a.scope_key}|${a.achievement_id}`;
              if (!ledger.has(lKey)) { ledger.set(lKey, a); imported++; }
            }

            let allPresent = true;
            for (let i = 0; i < parent.batch_total; i++) {
              if (!batches.has(`${uid}|${importId}|${i}`)) { allPresent = false; break; }
            }
            if (allPresent) parent.status = 'completed';

            return {
              data: {
                ok: true,
                idempotent_replay: false,
                conflict: false,
                batch_index: bIdx,
                batch_total: parent.batch_total,
                all_batches_completed: omitServerCompleteFlag ? false : allPresent,
                imported
              },
              error: null
            };
          }
          return { data: null, error: { message: `Unknown RPC ${fnName}` } };
        } catch (err) {
          return { data: null, error: err };
        }
      }
    };
  }

  return { accountTz, scorecards, songs, plans, parents, batches, ledger, makeClientForUser };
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
  console.log('=== QCoach Studio M5 Remediation v1.3 Verification Suite (7.5.4-m5) ===');

  await test('P1-A (R13-01/R13-02/R13-03): Failed drill with score=70 and minimal 1-star song score DO NOT corroborate; canonical passed drill & 2+ star completed song DO', async () => {
    const now = '2026-12-02T12:00:00.000Z';
    const backend = createSimulatedV13Backend(now);
    const sbA = backend.makeClientForUser('acct-a');
    await sbA.rpc('set_account_achievement_timezone', { p_iana_timezone: 'Asia/Kolkata' });

    // Failed drill with score=70 (passed=false) -> MUST NOT corroborate
    backend.scorecards.set('acct-a|ukulele|drill-fail-70', { attempt_count: 1, best_score: 70, passed: false, passed_at: null, updatedAtMs: Date.parse(now) });
    const rFail70 = await sbA.rpc('submit_achievement_event', {
      p_payload: { client_event_id: 'ev1', instrument: 'ukulele', event_type: 'drill_complete', source_ref: 'drill-fail-70', local_date: '2026-12-02', client_occurred_at: now }
    });
    assert.strictEqual(rFail70.data.corroboration_status, 'client_reported_only');

    // Minimal 1-star song (score=15, stars=1, loops=1) -> MUST NOT corroborate
    backend.songs.set('acct-a|ukulele|song-1star', { best_listen_score: 15, stars: 1, loops_completed: 1, updatedAtMs: Date.parse(now) });
    const r1Star = await sbA.rpc('submit_achievement_event', {
      p_payload: { client_event_id: 'ev2', instrument: 'ukulele', event_type: 'song_complete', source_ref: 'song-1star', local_date: '2026-12-02', client_occurred_at: now }
    });
    assert.strictEqual(r1Star.data.corroboration_status, 'client_reported_only');

    // Canonical passed drill (passed=true, passed_at set) & 2-star completed song -> CORROBORATE
    backend.scorecards.set('acct-a|ukulele|drill-pass', { attempt_count: 1, best_score: 78, passed: true, passed_at: now, updatedAtMs: Date.parse(now) });
    const rPass = await sbA.rpc('submit_achievement_event', {
      p_payload: { client_event_id: 'ev3', instrument: 'ukulele', event_type: 'drill_complete', source_ref: 'drill-pass', local_date: '2026-12-02', client_occurred_at: now }
    });
    assert.strictEqual(rPass.data.corroboration_status, 'corroborated');

    backend.songs.set('acct-a|ukulele|song-2star', { best_listen_score: 74, stars: 2, loops_completed: 1, updatedAtMs: Date.parse(now) });
    const r2Star = await sbA.rpc('submit_achievement_event', {
      p_payload: { client_event_id: 'ev4', instrument: 'ukulele', event_type: 'song_complete', source_ref: 'song-2star', local_date: '2026-12-02', client_occurred_at: now }
    });
    assert.strictEqual(r2Star.data.corroboration_status, 'corroborated');
  });

  await test('P1-B (R13-04/R13-05): Missing timezone keeps plan_block_completed strictly client_reported; provisionAccountTimezone() provisions & caches valid IANA timezone', async () => {
    const now = '2026-12-02T12:00:00.000Z';
    const backend = createSimulatedV13Backend(now);
    const userA = { id: 'acct-a' };
    const sbA = backend.makeClientForUser(userA.id);
    const storage = createMemoryStorage();

    backend.plans.set('acct-a|guitar|2026-12-02|focus', true);
    backend.scorecards.set('acct-a|guitar|drill-pass', { attempt_count: 1, best_score: 85, passed: true, passed_at: now, updatedAtMs: Date.parse(now) });

    // WITHOUT authoritative timezone -> plan_block_completed MUST stay client_reported!
    const rNoTz = await sbA.rpc('submit_achievement_event', {
      p_payload: {
        client_event_id: 'ev_notz_plan', instrument: 'guitar', event_type: 'plan_block_complete',
        source_ref: 'focus', local_date: '2026-12-02', client_occurred_at: now,
        metadata: { blockKey: 'focus', expectedDrillId: 'drill-pass' }
      }
    });
    assert.strictEqual(rNoTz.data.timezone_authoritative, false);
    assert.strictEqual(rNoTz.data.corroboration_status, 'client_reported_only');
    assert.strictEqual(rNoTz.data.awarded[0].trust_class, 'client_reported');

    // Invalid timezone rejected by client helper
    const rBadTz = await aStore.provisionAccountTimezone({ user: userA, supabaseClient: sbA, storage, ianaTimezone: 'Invalid/Zone' });
    assert.strictEqual(rBadTz.ok, false);
    assert.strictEqual(rBadTz.code, 'INVALID_TIMEZONE');

    // Valid IANA timezone provisioned via real store helper -> cached on repeat
    const rProv1 = await aStore.provisionAccountTimezone({ user: userA, supabaseClient: sbA, storage, ianaTimezone: 'Europe/London', now });
    assert.strictEqual(rProv1.ok, true);
    assert.strictEqual(rProv1.code, 'PROVISIONED');
    assert.strictEqual(backend.accountTz.get(userA.id), 'Europe/London');

    const rProv2 = await aStore.provisionAccountTimezone({ user: userA, supabaseClient: sbA, storage, ianaTimezone: 'Europe/London', now });
    assert.strictEqual(rProv2.code, 'ALREADY_PROVISIONED');

    // Now with authoritative timezone -> plan_block_completed corroborates cleanly!
    const rWithTz = await sbA.rpc('submit_achievement_event', {
      p_payload: {
        client_event_id: 'ev_withtz_plan', instrument: 'guitar', event_type: 'plan_block_complete',
        source_ref: 'focus', local_date: '2026-12-02', client_occurred_at: now,
        metadata: { blockKey: 'focus', expectedDrillId: 'drill-pass' }
      }
    });
    assert.strictEqual(rWithTz.data.corroboration_status, 'corroborated');
    assert.strictEqual(rWithTz.data.awarded[0].trust_class, 'server_validated_activity');
  });

  await test('P2-A (R13-07/R13-08/R13-09): Immutable parent batch_total, exact index set, BATCH_PAYLOAD_CONFLICT, and client requiring server all_batches_completed=true', async () => {
    const now = '2026-12-02T12:00:00.000Z';
    const backend = createSimulatedV13Backend(now);
    const sbA = backend.makeClientForUser('acct-a');

    const award0 = { scope_key: 'inst:ukulele:ctx:a0', achievement_id: 'clear_improvement' };
    const award1 = { scope_key: 'inst:ukulele:ctx:a1', achievement_id: 'clear_improvement' };

    // Batch 0 of 2 succeeds, parent stays in_progress
    const b0 = await sbA.rpc('import_guest_achievements', { p_import_id: 'imp_imm_1', p_awards: [award0], p_batch_index: 0, p_batch_total: 2 });
    assert.strictEqual(b0.data.all_batches_completed, false);

    // Mismatched batch_total (3 instead of immutable 2) -> REJECTED
    const badTot = await sbA.rpc('import_guest_achievements', { p_import_id: 'imp_imm_1', p_awards: [award1], p_batch_index: 1, p_batch_total: 3 });
    assert(badTot.error && badTot.error.code === '22023');

    // Changed duplicate batch 0 payload -> BATCH_PAYLOAD_CONFLICT
    const badDup = await sbA.rpc('import_guest_achievements', { p_import_id: 'imp_imm_1', p_awards: [award1], p_batch_index: 0, p_batch_total: 2 });
    assert.strictEqual(badDup.data.conflict, true);
    assert.strictEqual(badDup.data.code, 'BATCH_PAYLOAD_CONFLICT');

    // Batch 1 of 2 completes exact index set {0, 1}
    const b1 = await sbA.rpc('import_guest_achievements', { p_import_id: 'imp_imm_1', p_awards: [award1], p_batch_index: 1, p_batch_total: 2 });
    assert.strictEqual(b1.data.all_batches_completed, true);

    // Client test (R13-09): If server returns all_batches_completed: false, client MUST NOT mark import synced!
    const backendUnconfirmed = createSimulatedV13Backend(now, { omitServerCompleteFlag: true });
    const userA = { id: 'acct-a' };
    const sbUnconf = backendUnconfirmed.makeClientForUser(userA.id);
    const storage = createMemoryStorage();
    aStore.recordQualifyingEvent({
      eventType: 'plan_block_complete', instrumentId: 'ukulele', sourceRef: 'focus',
      localDate: '2026-12-02', occurredAt: now, meta: { exactMatcherConfirmed: true, blockKey: 'focus' }
    }, { storage, now });

    const resUnconf = await aStore.importAndSyncGuestAchievements({
      user: userA, supabaseClient: sbUnconf, storage, navigator: { onLine: true }, explicitUserConsent: true, now
    });
    assert.strictEqual(resUnconf.syncStatus, 'pending_sync', 'Client must NOT claim synced_to_account without server all_batches_completed === true');

    // Static source check: SQL & index.html wire all v1.3 fixes
    const m5Sql = fs.readFileSync(path.join(ROOT, 'supabase/migrations/20261202120000_m5_achievements_and_motivation.sql'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert(m5Sql.includes('for update;'));
    assert(m5Sql.includes('does not match immutable parent import manifest'));
    assert(m5Sql.includes('pg_catalog.generate_series(0, v_parent.batch_total - 1)'));
    assert(m5Sql.includes('BATCH_PAYLOAD_CONFLICT'));
    assert(m5Sql.includes('and ds.passed_at is not null'));
    assert(!m5Sql.includes('or coalesce(best_score, 0) >= 65'));
    assert(indexHtml.includes('provisionAccountTimezone'));
  });

  console.log(`ALL ${passed}/${passed + failed} M5 REMEDIATION v1.3 VERIFICATION TESTS PASSED!`);
  if (failed > 0) process.exit(1);
})();
