/**
 * QCoach Studio — M5 Remediation v1.4 Verification Suite (`7.5.5-m5`)
 * Covers INDEPENDENT_M5_REVIEW_v7.5.4.md & M5_REMEDIATION_OWNER_AUTHORIZATION_v1.4.md:
 *   1. P1-A (Canonical Task-Specific Drill Completion):
 *      - Verifies read-only `public.achievement_drill_thresholds` in M5 SQL migration has RLS,
 *        zero write grants for authenticated/anon, and 100% exact parity with all 6 instrument
 *        syllabi (`packs/syllabus*.json`) + `QCOACH_UNIT_MASTERY_RULES` (362 canonical drills).
 *      - Verifies SQL corroboration joins `achievement_drill_thresholds` and requires
 *        `best_score >= dt.min_pass_score` and `best_score between 1 and 100`.
 *      - Negative tests: `passed=true, passed_at=now(), best_score=0` fails closed;
 *        below-task-threshold score (`best_score=80` on Unit 8 `mile-8`, min 93) with spoofed
 *        `unit_num=1` fails closed; unknown/non-canonical `drill_id` with `best_score=100` fails closed.
 *      - Positive test: canonical Unit 8 `mile-8` with `best_score=93` corroborates.
 *   2. P1-A (Plan-Block Drill Expected-Task Identity — No NULL Wildcard):
 *      - Verifies M5 SQL migration contains NO `v_persisted_expected is null` wildcard anywhere
 *        and strictly requires `v_persisted_expected is not null and v_persisted_expected = v_expected_drill_id`.
 *      - Negative tests: NULL/missing `dailyPlanExpected` fails closed; mismatched expected drill fails closed.
 *      - Positive test: exact non-NULL `dailyPlanExpected` + qualifying canonical scorecard corroborates.
 *   3. P2-A (Client Guest-Import Acknowledgement Ordering & Retry Semantics):
 *      - Exercises real `syncPendingGuestImports()` in `src/core/achievement-store.js`.
 *      - When batch 1 returns `BATCH_PAYLOAD_CONFLICT` (`ok: false, conflict: true`), batch 1 MUST NOT
 *        be added to `acknowledgedBatches` (only `[0]` persisted, `completedBatches === 1`).
 *      - On retry, batch 0 is skipped (already acknowledged) and batch 1 IS retried (NOT skipped),
 *        transitioning to `synced_to_account` ONLY after server confirms `all_batches_completed === true`.
 *      - Non-`ok` / malformed server response (`{}` or `{ ok: false }`) also does NOT acknowledge the batch.
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const aStore = require(path.join(ROOT, 'src/core/achievement-store.js'));
const m5Sql = fs.readFileSync(path.join(ROOT, 'supabase/migrations/20261202120000_m5_achievements_and_motivation.sql'), 'utf8');
const pgTapSql = fs.readFileSync(path.join(ROOT, 'supabase/tests/m5_achievements_security.pgtap.sql'), 'utf8');

const UNIT_PASS_PCT = { 0: 65, 1: 65, 2: 70, 3: 74, 4: 78, 5: 82, 6: 86, 7: 90, 8: 93 };

function loadCanonicalThresholdsFromSyllabi() {
  const packDir = path.join(ROOT, 'packs');
  const files = fs.readdirSync(packDir).filter(f => /^syllabus.*\.json$/.test(f)).sort();
  const map = new Map();
  for (const f of files) {
    const d = JSON.parse(fs.readFileSync(path.join(packDir, f), 'utf8'));
    const inst = d.instrument || 'ukulele';
    const unitMap = new Map();
    for (const u of (d.guidedUnits || [])) {
      const unum = Number(u.unit);
      for (const lid of (u.lessonIds || [])) unitMap.set(lid, unum);
      if (u.testOutId) unitMap.set(u.testOutId, unum);
    }
    const allIds = new Set(unitMap.keys());
    for (const items of Object.values(d.drillLibrary || {})) {
      if (Array.isArray(items)) {
        for (const it of items) {
          if (it && it.id) allIds.add(it.id);
        }
      }
    }
    for (const did of allIds) {
      const unum = unitMap.has(did) ? unitMap.get(did) : 0;
      map.set(`${inst}|${did}`, { instrument: inst, drill_id: did, canonical_unit_num: unum, min_pass_score: UNIT_PASS_PCT[unum] });
    }
  }
  return map;
}

function parseSqlSeededThresholds(sqlText) {
  const map = new Map();
  const re = /\(\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/g;
  const startIdx = sqlText.indexOf('insert into public.achievement_drill_thresholds');
  if (startIdx === -1) return map;
  const endIdx = sqlText.indexOf('on conflict (instrument, drill_id)', startIdx);
  if (endIdx === -1) return map;
  const block = sqlText.slice(startIdx, endIdx);
  let m;
  while ((m = re.exec(block)) !== null) {
    const inst = m[1];
    const did = m[2];
    map.set(`${inst}|${did}`, {
      instrument: inst,
      drill_id: did,
      canonical_unit_num: Number(m[3]),
      min_pass_score: Number(m[4])
    });
  }
  return map;
}

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); }
  };
}

function createSimulatedV14Backend(nowIso, thresholdsMap) {
  const nowMs = Date.parse(nowIso);
  const accountTz = new Map();
  const scorecards = new Map();
  const plans = new Map();
  const planExpected = new Map();

  function makeClientForUser(uid) {
    return {
      async rpc(fnName, args) {
        if (fnName === 'set_account_achievement_timezone') {
          accountTz.set(uid, String(args.p_iana_timezone || '').trim());
          return { data: { ok: true }, error: null };
        }
        if (fnName === 'submit_achievement_event') {
          const p = args.p_payload;
          const tzAuth = accountTz.has(uid);
          let corroborated = false;
          if (tzAuth && p.provenance !== 'guest_import') {
            if (p.event_type === 'drill_complete') {
              const key = `${p.instrument}|${p.source_ref}`;
              const dt = thresholdsMap.get(key);
              const sc = scorecards.get(`${uid}|${key}`);
              if (
                dt && sc &&
                sc.attempt_count >= 1 &&
                sc.passed === true &&
                sc.passed_at &&
                sc.best_score >= dt.min_pass_score &&
                sc.best_score >= 1 && sc.best_score <= 100 &&
                sc.updatedAtMs >= nowMs - 24 * 3600000
              ) {
                corroborated = true;
              }
            } else if (p.event_type === 'plan_block_complete') {
              const bk = (p.metadata && p.metadata.blockKey) || p.source_ref;
              const expId = p.metadata && p.metadata.expectedDrillId;
              const planKey = `${uid}|${p.instrument}|${p.local_date}|${bk}`;
              const hasPlan = plans.get(planKey) === true;
              const persistedExp = planExpected.get(planKey) || null;
              if (hasPlan && expId && persistedExp !== null && persistedExp === expId) {
                const key = `${p.instrument}|${expId}`;
                const dt = thresholdsMap.get(key);
                const sc = scorecards.get(`${uid}|${key}`);
                if (
                  dt && sc &&
                  sc.attempt_count >= 1 &&
                  sc.passed === true &&
                  sc.passed_at &&
                  sc.best_score >= dt.min_pass_score &&
                  sc.best_score >= 1 && sc.best_score <= 100 &&
                  sc.updatedAtMs >= nowMs - 24 * 3600000
                ) {
                  corroborated = true;
                }
              }
            }
          }
          const trust = (corroborated && tzAuth && p.provenance !== 'guest_import') ? 'server_validated_activity' : 'client_reported';
          return {
            data: {
              ok: true,
              corroboration_status: corroborated ? 'corroborated' : 'client_reported_only',
              trust_class: trust
            },
            error: null
          };
        }
        return { data: null, error: { message: `Unknown RPC ${fnName}` } };
      }
    };
  }

  return { accountTz, scorecards, plans, planExpected, makeClientForUser };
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
  console.log('=== QCoach Studio M5 Remediation v1.4 Verification Suite (7.5.5-m5) ===');

  await test('P1-A (v1.4): SQL defines read-only RLS achievement_drill_thresholds with 100% parity to all 6 syllabi (362 canonical drills) and zero NULL plan-block wildcard', async () => {
    // 1. Table + RLS + least-privilege grants
    assert(m5Sql.includes('create table if not exists public.achievement_drill_thresholds'), 'achievement_drill_thresholds table missing in M5 SQL');
    assert(m5Sql.includes('alter table public.achievement_drill_thresholds enable row level security;'), 'RLS missing on achievement_drill_thresholds');
    assert(m5Sql.includes('revoke all on table public.achievement_drill_thresholds from public, anon, authenticated;'), 'REVOKE ALL missing on achievement_drill_thresholds');
    assert(m5Sql.includes('grant select on table public.achievement_drill_thresholds to authenticated;'), 'SELECT grant missing on achievement_drill_thresholds');

    // 2. 100% parity between packs/syllabus*.json and SQL seed rows
    const expectedMap = loadCanonicalThresholdsFromSyllabi();
    const seededMap = parseSqlSeededThresholds(m5Sql);
    assert.strictEqual(expectedMap.size, 362, `Expected 362 canonical drills across 6 syllabi, got ${expectedMap.size}`);
    assert.strictEqual(seededMap.size, expectedMap.size, `SQL seeded ${seededMap.size} drills, expected ${expectedMap.size}`);
    for (const [k, exp] of expectedMap.entries()) {
      const act = seededMap.get(k);
      assert(act, `Missing canonical drill threshold in SQL seed: ${k}`);
      assert.strictEqual(act.canonical_unit_num, exp.canonical_unit_num, `Unit mismatch for ${k}`);
      assert.strictEqual(act.min_pass_score, exp.min_pass_score, `Pass threshold mismatch for ${k}`);
    }

    // 3. Drill corroboration joins achievement_drill_thresholds and enforces best_score >= dt.min_pass_score
    const joinMatches = m5Sql.match(/join public\.achievement_drill_thresholds dt/g) || [];
    assert.strictEqual(joinMatches.length, 2, 'Both plan-block drill and standalone drill_complete must join public.achievement_drill_thresholds');
    assert(m5Sql.includes('coalesce(ds.best_score, 0) >= dt.min_pass_score'), 'best_score >= dt.min_pass_score predicate missing');
    assert(m5Sql.includes('ds.best_score between 1 and 100'), 'best_score 1..100 bounds check missing');

    // 4. Plan-block NULL wildcard completely removed
    assert(!m5Sql.includes('v_persisted_expected is null'), 'NULL wildcard v_persisted_expected is null MUST be removed from M5 SQL');
    assert(pgTapSql.includes('select plan(55);'), 'pgTAP security suite must be updated to 55 assertions');
  });

  await test('P1-A (v1.4): Zero-score passed=true, below-task-threshold with spoofed unit_num, unknown drill_id, and NULL/mismatched dailyPlanExpected ALL fail closed; canonical threshold & exact identity corroborate', async () => {
    const now = '2026-12-02T12:00:00.000Z';
    const thresholds = parseSqlSeededThresholds(m5Sql);
    const backend = createSimulatedV14Backend(now, thresholds);
    const sbA = backend.makeClientForUser('acct-a');
    await sbA.rpc('set_account_achievement_timezone', { p_iana_timezone: 'Asia/Kolkata' });

    // Negative 1: passed=true, passed_at=now(), best_score=0 on canonical drill -> FAILS CLOSED
    backend.scorecards.set('acct-a|ukulele|drill-ch-c', { attempt_count: 1, unit_num: 1, best_score: 0, passed: true, passed_at: now, updatedAtMs: Date.parse(now) });
    const rZero = await sbA.rpc('submit_achievement_event', {
      p_payload: { client_event_id: 'ev_zero', instrument: 'ukulele', event_type: 'drill_complete', source_ref: 'drill-ch-c', local_date: '2026-12-02', client_occurred_at: now }
    });
    assert.strictEqual(rZero.data.corroboration_status, 'client_reported_only');
    assert.strictEqual(rZero.data.trust_class, 'client_reported');

    // Negative 2: Unit 8 mile-8 (canonical threshold 93) with best_score=80, passed=true, spoofed unit_num=1 -> FAILS CLOSED
    backend.scorecards.set('acct-a|ukulele|mile-8', { attempt_count: 1, unit_num: 1, best_score: 80, passed: true, passed_at: now, updatedAtMs: Date.parse(now) });
    const rBelow = await sbA.rpc('submit_achievement_event', {
      p_payload: { client_event_id: 'ev_below_u8', instrument: 'ukulele', event_type: 'drill_complete', source_ref: 'mile-8', local_date: '2026-12-02', client_occurred_at: now }
    });
    assert.strictEqual(rBelow.data.corroboration_status, 'client_reported_only');
    assert.strictEqual(rBelow.data.trust_class, 'client_reported');

    // Positive 1: Unit 8 mile-8 with best_score=93 -> CORROBORATES
    backend.scorecards.set('acct-a|ukulele|mile-8', { attempt_count: 1, unit_num: 8, best_score: 93, passed: true, passed_at: now, updatedAtMs: Date.parse(now) });
    const rAtThresh = await sbA.rpc('submit_achievement_event', {
      p_payload: { client_event_id: 'ev_at_u8', instrument: 'ukulele', event_type: 'drill_complete', source_ref: 'mile-8', local_date: '2026-12-02', client_occurred_at: now }
    });
    assert.strictEqual(rAtThresh.data.corroboration_status, 'corroborated');
    assert.strictEqual(rAtThresh.data.trust_class, 'server_validated_activity');

    // Negative 3: Unknown/non-canonical drill_id with best_score=100, passed=true -> FAILS CLOSED (no universal threshold)
    backend.scorecards.set('acct-a|ukulele|drill-unknown-synthetic', { attempt_count: 1, unit_num: 1, best_score: 100, passed: true, passed_at: now, updatedAtMs: Date.parse(now) });
    const rUnknown = await sbA.rpc('submit_achievement_event', {
      p_payload: { client_event_id: 'ev_unknown', instrument: 'ukulele', event_type: 'drill_complete', source_ref: 'drill-unknown-synthetic', local_date: '2026-12-02', client_occurred_at: now }
    });
    assert.strictEqual(rUnknown.data.corroboration_status, 'client_reported_only');

    // Plan-block drill corroboration tests
    backend.scorecards.set('acct-a|ukulele|drill-ch-c', { attempt_count: 1, unit_num: 1, best_score: 75, passed: true, passed_at: now, updatedAtMs: Date.parse(now) });
    backend.plans.set('acct-a|ukulele|2026-12-02|focus', true);

    // Negative 4: NULL/missing dailyPlanExpected -> FAILS CLOSED (no NULL wildcard)
    const rNullExp = await sbA.rpc('submit_achievement_event', {
      p_payload: {
        client_event_id: 'ev_plan_null', instrument: 'ukulele', event_type: 'plan_block_complete',
        source_ref: 'focus', local_date: '2026-12-02', client_occurred_at: now,
        metadata: { blockKey: 'focus', expectedDrillId: 'drill-ch-c' }
      }
    });
    assert.strictEqual(rNullExp.data.corroboration_status, 'client_reported_only');

    // Negative 5: Mismatched dailyPlanExpected ('drill-ch-f' vs 'drill-ch-c') -> FAILS CLOSED
    backend.planExpected.set('acct-a|ukulele|2026-12-02|focus', 'drill-ch-f');
    const rMismatchExp = await sbA.rpc('submit_achievement_event', {
      p_payload: {
        client_event_id: 'ev_plan_mismatch', instrument: 'ukulele', event_type: 'plan_block_complete',
        source_ref: 'focus', local_date: '2026-12-02', client_occurred_at: now,
        metadata: { blockKey: 'focus', expectedDrillId: 'drill-ch-c' }
      }
    });
    assert.strictEqual(rMismatchExp.data.corroboration_status, 'client_reported_only');

    // Positive 2: Exact non-NULL dailyPlanExpected ('drill-ch-c') + qualifying canonical scorecard -> CORROBORATES
    backend.planExpected.set('acct-a|ukulele|2026-12-02|focus', 'drill-ch-c');
    const rExactExp = await sbA.rpc('submit_achievement_event', {
      p_payload: {
        client_event_id: 'ev_plan_exact', instrument: 'ukulele', event_type: 'plan_block_complete',
        source_ref: 'focus', local_date: '2026-12-02', client_occurred_at: now,
        metadata: { blockKey: 'focus', expectedDrillId: 'drill-ch-c' }
      }
    });
    assert.strictEqual(rExactExp.data.corroboration_status, 'corroborated');
    assert.strictEqual(rExactExp.data.trust_class, 'server_validated_activity');
  });

  await test('P2-A (v1.4): Real client syncPendingGuestImports() NEVER acknowledges a server-rejected or BATCH_PAYLOAD_CONFLICT batch and retries it cleanly', async () => {
    const now = '2026-12-02T12:00:00.000Z';
    const userA = { id: 'acct-a' };
    const storage = createMemoryStorage();

    // Seed 55 guest awards => 2 batches (50 + 5)
    for (let i = 0; i < 55; i++) {
      aStore.recordQualifyingEvent({
        clientEventId: `v14_gev_${i}`,
        eventType: 'plan_block_complete',
        instrumentId: 'ukulele',
        sourceRef: `v14_block_${i}`,
        localDate: '2026-12-02',
        occurredAt: now,
        meta: { exactMatcherConfirmed: true, blockKey: `v14_block_${i}` }
      }, { storage, now });
    }

    const impLocal = aStore.importGuestAchievementsToAccount(userA, { storage, now, explicitUserConsent: true });
    assert.strictEqual(impLocal.ok, true);
    assert.strictEqual(impLocal.importedAwardsCount, 55);

    // Attempt 1: Batch 0 succeeds (all_batches_completed=false); Batch 1 returns BATCH_PAYLOAD_CONFLICT
    const attempt1Calls = [];
    const sbConflict = {
      async rpc(fnName, args) {
        assert.strictEqual(fnName, 'import_guest_achievements');
        attempt1Calls.push(args.p_batch_index);
        if (args.p_batch_index === 0) {
          return { data: { ok: true, conflict: false, imported: args.p_awards.length, skipped_existing: 0, all_batches_completed: false }, error: null };
        }
        return { data: { ok: false, permanent: true, conflict: true, code: 'BATCH_PAYLOAD_CONFLICT', error: 'Changed payload for batch 1' }, error: null };
      }
    };

    const res1 = await aStore.syncPendingGuestImports({ user: userA, supabaseClient: sbConflict, storage, now });
    assert.strictEqual(res1.ok, false, 'Conflict response must fail sync');
    assert.strictEqual(res1.code, 'BATCH_PAYLOAD_CONFLICT');
    assert.strictEqual(res1.syncStatus, 'pending_sync');
    assert.strictEqual(res1.completedBatches, 1, 'Rejected batch 1 MUST NOT be counted as completed');
    assert.deepStrictEqual(attempt1Calls, [0, 1]);

    // Inspect persisted import record directly: acknowledgedBatches MUST be [0] (NOT [0, 1]!)
    const importKey = aStore.getGuestImportKey(userA.id);
    const recAfterConflict = JSON.parse(storage.getItem(importKey));
    assert.deepStrictEqual(recAfterConflict.acknowledgedBatches, [0], 'Rejected batch 1 MUST NOT be persisted in acknowledgedBatches');
    assert.strictEqual(recAfterConflict.serverSynced, false);
    assert.strictEqual(recAfterConflict.syncStatus, 'pending_sync');

    // Attempt 2: Non-ok malformed response ({}) for Batch 1 -> still MUST NOT acknowledge Batch 1
    const sbMalformed = {
      async rpc(fnName, args) {
        return { data: {}, error: null };
      }
    };
    const res2 = await aStore.syncPendingGuestImports({ user: userA, supabaseClient: sbMalformed, storage, now });
    assert.strictEqual(res2.ok, false);
    assert.strictEqual(res2.code, 'BATCH_REJECTED');
    assert.strictEqual(res2.completedBatches, 1);
    const recAfterMalformed = JSON.parse(storage.getItem(importKey));
    assert.deepStrictEqual(recAfterMalformed.acknowledgedBatches, [0], 'Malformed non-ok response MUST NOT acknowledge batch 1');

    // Attempt 3: Retry when server accepts Batch 1 -> Batch 0 is skipped, Batch 1 IS retried, and serverSynced flips true ONLY on all_batches_completed===true
    const attempt3Calls = [];
    const sbRetrySuccess = {
      async rpc(fnName, args) {
        attempt3Calls.push(args.p_batch_index);
        return { data: { ok: true, conflict: false, imported: args.p_awards.length, skipped_existing: 0, all_batches_completed: true }, error: null };
      }
    };
    const res3 = await aStore.syncPendingGuestImports({ user: userA, supabaseClient: sbRetrySuccess, storage, now });
    assert.strictEqual(res3.ok, true);
    assert.strictEqual(res3.syncStatus, 'synced_to_account');
    assert.strictEqual(res3.completedBatches, 2);
    assert.deepStrictEqual(attempt3Calls, [1], 'Retry MUST skip already-acked batch 0 and retry previously rejected batch 1');

    const recAfterSuccess = JSON.parse(storage.getItem(importKey));
    assert.deepStrictEqual(recAfterSuccess.acknowledgedBatches, [0, 1]);
    assert.strictEqual(recAfterSuccess.serverSynced, true);
    assert.strictEqual(recAfterSuccess.syncStatus, 'synced_to_account');
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
  console.log('ALL 3/3 M5 REMEDIATION v1.4 VERIFICATION TESTS PASSED!');
})();
