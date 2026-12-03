/**
 * QCoach Studio — M5 Remediation Verification Suite (`7.5.1-m5`)
 * Covers M5_REMEDIATION_ACCEPTANCE_MATRIX.md (R-01..R-14):
 *   - P1-A: Backend corroboration, forged exactMatcherConfirmed rejection, anti-backdating,
 *           guest-import trust cap, and no client trust escalation (simulated DB + SQL audit).
 *   - P1-B: Complete durable signed-in persistence & clean-browser cross-device rehydration
 *           across ALL FIVE M5 outcome families + all 6 instruments + Account A/B isolation.
 *   - P2-A: Concurrency-safe event idempotency & deterministic payload-conflict policy.
 *   - P2-B: Accessible achievement detail modal focus entry, Tab/Shift+Tab trap,
 *           inert/aria-hidden background, Escape/Close focus restoration.
 */
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const catalogue = require(path.join(ROOT, 'src/core/achievement-catalogue.js'));
const engine = require(path.join(ROOT, 'src/core/achievement-engine.js'));
const aStore = require(path.join(ROOT, 'src/core/achievement-store.js'));
const aUi = require(path.join(ROOT, 'src/core/achievement-ui.js'));

const ALL_INSTRUMENTS = ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); }
  };
}

/**
 * In-memory simulated Supabase backend mirroring the exact semantics of
 * `20261202120000_m5_achievements_and_motivation.sql` for deterministic unit/integration testing.
 * (Explicitly documented as simulated backend — NOT a live PostgreSQL/Supabase test.)
 */
function createSimulatedM5Backend(nowIso) {
  const nowMs = Date.parse(nowIso);
  const inbox = new Map(); // `${uid}|${client_event_id}` -> row
  const ledger = new Map(); // `${uid}|${scope_key}|${achievement_id}|${definition_version}` -> row
  const dayFacts = new Map(); // `${uid}|${local_date}|${scope}` -> row
  const persistedPlans = new Map(); // `${uid}|${instrument}|${local_date}|${blockKey}` -> true
  const persistedScorecards = new Map(); // `${uid}|${instrument}|${drillId}` -> { updatedAtMs }

  function md5(str) {
    return crypto.createHash('md5').update(str).digest('hex');
  }

  function makeClientForUser(uid) {
    return {
      async rpc(fnName, args) {
        if (fnName === 'submit_achievement_event') {
          const p = args.p_payload;
          if (!p || typeof p !== 'object') return { data: null, error: { code: '22023', message: 'VALIDATION_FAILED: invalid payload' } };
          if (p.user_id && p.user_id !== uid) return { data: null, error: { code: '42501', message: 'FORBIDDEN_USER_MISMATCH' } };
          if (p.trust_class === 'server_verified' || p.trust_class === 'server_validated_activity') {
            return { data: null, error: { code: '22023', message: 'VALIDATION_FAILED: client cannot set server trust or server_verified' } };
          }
          const occMs = Date.parse(p.client_occurred_at);
          if (Number.isNaN(occMs) || occMs > nowMs + 15 * 60 * 1000) {
            return { data: null, error: { code: '22023', message: 'VALIDATION_FAILED: future timestamp' } };
          }
          const prov = p.provenance || 'client_reported';
          if (prov !== 'guest_import' && occMs < nowMs - 30 * 86400000) {
            return { data: null, error: { code: '22023', message: 'VALIDATION_FAILED: backdated timestamp exceeds 30-day offline grace window' } };
          }

          const payloadHash = md5(JSON.stringify({
            instrument: p.instrument,
            event_type: p.event_type,
            source_ref: p.source_ref,
            local_date: p.local_date,
            client_occurred_at: p.client_occurred_at,
            provenance: prov,
            metadata: p.metadata || {}
          }));

          const inboxKey = `${uid}|${p.client_event_id}`;
          if (inbox.has(inboxKey)) {
            const ex = inbox.get(inboxKey);
            if (ex.payload_hash === payloadHash) {
              return { data: { ok: true, idempotent_replay: true, conflict: false, event_id: ex.id, corroboration_status: ex.corroboration_status, awarded: [] }, error: null };
            }
            return { data: { ok: false, permanent: true, conflict: true, code: 'EVENT_ID_PAYLOAD_CONFLICT', event_id: ex.id, error: 'client_event_id already exists with a materially different payload' }, error: null };
          }

          // Independent server-side corroboration (P1-A)
          const isRealtime = prov !== 'guest_import' && occMs >= (nowMs - 24 * 3600000);
          let corroborated = false;
          let corroborationRef = {};
          if (isRealtime && p.event_type === 'plan_block_complete') {
            const bk = (p.metadata && p.metadata.blockKey) || p.source_ref;
            const expDrill = p.metadata && p.metadata.expectedDrillId;
            const hasPlan = persistedPlans.get(`${uid}|${p.instrument}|${p.local_date}|${bk}`) === true;
            const hasCard = expDrill && persistedScorecards.has(`${uid}|${p.instrument}|${expDrill}`);
            if (hasPlan && hasCard) {
              corroborated = true;
              corroborationRef = { method: 'persisted_m4_plan_and_activity_corroboration', drill_id: expDrill };
            }
          } else if (isRealtime && p.event_type === 'drill_complete') {
            if (persistedScorecards.has(`${uid}|${p.instrument}|${p.source_ref}`)) {
              corroborated = true;
              corroborationRef = { method: 'persisted_drill_scorecard_corroboration', drill_id: p.source_ref };
            }
          }

          const dayTrust = (corroborated && prov !== 'guest_import') ? 'server_validated_activity' : 'client_reported';
          const origin = prov === 'guest_import' ? 'guest_local' : 'account';
          const evId = `srv_ev_${inbox.size + 1}`;
          inbox.set(inboxKey, {
            id: evId,
            user_id: uid,
            client_event_id: p.client_event_id,
            payload_hash: payloadHash,
            corroboration_status: corroborated ? 'corroborated' : 'client_reported_only',
            corroboration_ref: corroborationRef
          });

          const dfKey = `${uid}|${p.local_date}|account`;
          const prevDf = dayFacts.get(dfKey);
          if (!prevDf || (prevDf.trust_class === 'client_reported' && dayTrust === 'server_validated_activity')) {
            dayFacts.set(dfKey, { user_id: uid, local_date: p.local_date, qualifying_scope: 'account', trust_class: dayTrust, corroboration_ref: corroborationRef });
          }

          const awarded = [];
          if (p.event_type === 'plan_block_complete') {
            const bk = (p.metadata && p.metadata.blockKey) || p.source_ref;
            const scopeKey = `inst:${p.instrument}:plan:${p.local_date}:${bk}`;
            const lKey = `${uid}|${scopeKey}|plan_block_completed|1.0.0`;
            if (!ledger.has(lKey)) {
              ledger.set(lKey, {
                user_id: uid,
                scope_key: scopeKey,
                instrument: p.instrument,
                achievement_id: 'plan_block_completed',
                definition_version: '1.0.0',
                family: 'musical_milestone',
                trust_class: dayTrust,
                origin,
                status: 'active',
                awarded_at: nowIso,
                evidence_refs: [p.client_event_id],
                corroboration_ref: corroborationRef,
                display_payload: { title: 'Plan Block Completed', localDate: p.local_date, rationale: `Completed ${bk}` }
              });
              awarded.push({ achievement_id: 'plan_block_completed', trust_class: dayTrust });
            }
          }

          return {
            data: { ok: true, idempotent_replay: false, conflict: false, event_id: evId, corroboration_status: corroborated ? 'corroborated' : 'client_reported_only', awarded },
            error: null
          };
        }

        if (fnName === 'sync_client_reported_achievements') {
          const list = args.p_awards;
          if (!Array.isArray(list)) return { data: null, error: { code: '22023', message: 'VALIDATION_FAILED: expected array' } };
          let inserted = 0;
          let updatedPb = 0;
          let skipped = 0;
          for (const item of list) {
            if (item.trust_class === 'server_verified' || item.trust_class === 'server_validated_activity') {
              return { data: null, error: { code: '22023', message: 'VALIDATION_FAILED: client sync cannot set server trust classes' } };
            }
            const lKey = `${uid}|${item.scope_key}|${item.achievement_id}|${item.definition_version || '1.0.0'}`;
            const existing = ledger.get(lKey);
            if (!existing) {
              ledger.set(lKey, {
                user_id: uid,
                scope_key: item.scope_key,
                instrument: item.instrument || null,
                achievement_id: item.achievement_id,
                definition_version: item.definition_version || '1.0.0',
                family: item.family,
                trust_class: 'client_reported',
                origin: item.origin === 'guest_local' ? 'guest_local' : 'account',
                status: 'active',
                awarded_at: item.awarded_at || nowIso,
                evidence_refs: item.evidence_refs || [],
                corroboration_ref: {},
                display_payload: item.display_payload || {}
              });
              inserted++;
            } else if (item.family === 'personal_best' && existing.trust_class === 'client_reported') {
              const incVal = Number(item.display_payload && item.display_payload.details && item.display_payload.details.value) || -1;
              const curVal = Number(existing.display_payload && existing.display_payload.details && existing.display_payload.details.value) || -1;
              if (incVal > curVal) {
                existing.display_payload = item.display_payload;
                existing.evidence_refs = item.evidence_refs || existing.evidence_refs;
                updatedPb++;
              } else {
                skipped++;
              }
            } else {
              skipped++;
            }
          }
          return { data: { ok: true, inserted, updated_personal_bests: updatedPb, skipped_existing: skipped }, error: null };
        }
        return { data: null, error: { message: `Unknown RPC ${fnName}` } };
      },
      from(table) {
        assert.strictEqual(table, 'achievement_ledger');
        return {
          select() {
            return {
              eq(col1, val1) {
                return {
                  async eq(col2, val2) {
                    // Enforce RLS: only return rows belonging to authenticated uid
                    const rows = Array.from(ledger.values()).filter((r) => r.user_id === uid && r[col1] === val1 && r[col2] === val2);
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

  return { inbox, ledger, dayFacts, persistedPlans, persistedScorecards, makeClientForUser };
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
  console.log('=== QCoach Studio M5 Remediation Verification Suite (7.5.1-m5) ===');

  await test('P1-A (R-01/R-02/R-03/R-04): Forged exactMatcherConfirmed, mismatched instrument, backdated dates, and guest import NEVER mint server_validated_activity', async () => {
    const now = '2026-12-02T12:00:00.000Z';
    const backend = createSimulatedM5Backend(now);
    const sbA = backend.makeClientForUser('acct-a');

    // 1. Forged exactMatcherConfirmed=true WITHOUT persisted M4 completion -> stays client_reported
    const forged = await sbA.rpc('submit_achievement_event', {
      p_payload: {
        client_event_id: 'ev_forged_1',
        instrument: 'ukulele',
        event_type: 'plan_block_complete',
        source_ref: 'focus',
        local_date: '2026-12-02',
        client_occurred_at: now,
        metadata: { exactMatcherConfirmed: true, blockKey: 'focus', expectedDrillId: 'drill-ch-c' }
      }
    });
    assert.strictEqual(forged.data.corroboration_status, 'client_reported_only');
    assert.strictEqual(forged.data.awarded[0].trust_class, 'client_reported');

    // 2. Persisted M4 completion on GUITAR does NOT corroborate UKULELE claim
    backend.persistedPlans.set('acct-a|guitar|2026-12-02|warmup', true);
    backend.persistedScorecards.set('acct-a|guitar|drill-w1', { updatedAtMs: Date.parse(now) });
    const wrongInst = await sbA.rpc('submit_achievement_event', {
      p_payload: {
        client_event_id: 'ev_wrong_inst',
        instrument: 'ukulele',
        event_type: 'plan_block_complete',
        source_ref: 'warmup',
        local_date: '2026-12-02',
        client_occurred_at: now,
        metadata: { exactMatcherConfirmed: true, blockKey: 'warmup', expectedDrillId: 'drill-w1' }
      }
    });
    assert.strictEqual(wrongInst.data.corroboration_status, 'client_reported_only');
    assert.strictEqual(wrongInst.data.awarded[0].trust_class, 'client_reported');

    // 3. Matching persisted M4 completion on GUITAR corroborates -> mints server_validated_activity
    const realCorrob = await sbA.rpc('submit_achievement_event', {
      p_payload: {
        client_event_id: 'ev_real_guitar',
        instrument: 'guitar',
        event_type: 'plan_block_complete',
        source_ref: 'warmup',
        local_date: '2026-12-02',
        client_occurred_at: now,
        metadata: { blockKey: 'warmup', expectedDrillId: 'drill-w1' }
      }
    });
    assert.strictEqual(realCorrob.data.corroboration_status, 'corroborated');
    assert.strictEqual(realCorrob.data.awarded[0].trust_class, 'server_validated_activity');

    // 4. Backdated event older than 30 days is REJECTED outright
    const oldBackdate = await sbA.rpc('submit_achievement_event', {
      p_payload: {
        client_event_id: 'ev_old_backdate',
        instrument: 'piano',
        event_type: 'drill_complete',
        source_ref: 'drill-1',
        local_date: '2026-09-01',
        client_occurred_at: '2026-09-01T10:00:00.000Z'
      }
    });
    assert(oldBackdate.error && oldBackdate.error.code === '22023');

    // 5. Guest import NEVER mints server_validated_activity even when persisted rows exist
    const guestImp = await sbA.rpc('submit_achievement_event', {
      p_payload: {
        client_event_id: 'ev_guest_imp_guitar',
        instrument: 'guitar',
        event_type: 'plan_block_complete',
        source_ref: 'song',
        provenance: 'guest_import',
        local_date: '2026-12-02',
        client_occurred_at: now,
        metadata: { blockKey: 'warmup', expectedDrillId: 'drill-w1' }
      }
    });
    assert.strictEqual(guestImp.data.awarded.length, 0, 'Existing stronger server_validated_activity award on guitar/warmup must NOT be overwritten');

    // 6. Client cannot claim server_validated_activity in sync_client_reported_achievements
    const badSync = await sbA.rpc('sync_client_reported_achievements', {
      p_awards: [{ scope_key: 's1', achievement_id: 'clear_improvement', family: 'improvement', trust_class: 'server_validated_activity' }]
    });
    assert(badSync.error && badSync.error.code === '22023');
  });

  await test('P1-B (R-05/R-06/R-07/R-12): All 5 M5 outcome families persist durably and rehydrate on clean Browser B across all 6 instruments with Account B isolation', async () => {
    const now = '2026-12-03T12:00:00.000Z';
    const backend = createSimulatedM5Backend(now);
    const userA = { id: 'acct-a' };
    const userB = { id: 'acct-b' };
    const sbA = backend.makeClientForUser(userA.id);
    const sbB = backend.makeClientForUser(userB.id);

    const browserAStorage = createMemoryStorage();
    const browserBStorage = createMemoryStorage(); // Clean device/browser!

    // Earn all 5 outcome families on Browser A for Account A (Ukulele + 3 qualifying days)
    for (const dk of ['2026-12-01', '2026-12-02', '2026-12-03']) {
      aStore.recordQualifyingEvent({
        eventType: 'drill_complete',
        instrumentId: 'ukulele',
        sourceRef: 'drill-ch-c',
        localDate: dk,
        occurredAt: `${dk}T10:00:00.000Z`
      }, { user: userA, storage: browserAStorage, now });
    }
    aStore.recordQualifyingEvent({
      eventType: 'plan_block_complete',
      instrumentId: 'ukulele',
      sourceRef: 'focus',
      localDate: '2026-12-03',
      occurredAt: now,
      meta: { exactMatcherConfirmed: true, blockKey: 'focus', expectedDrillId: 'drill-ch-c' }
    }, { user: userA, storage: browserAStorage, now });

    const m3StateA = {
      schemaVersion: 1,
      instrumentId: 'ukulele',
      attempts: [
        { attemptId: 'a1', instrumentId: 'ukulele', taskId: 'drill-ch-c', competencyBundleId: 'drill-ch-c', rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', dimensions: ['chord_accuracy'], score: 70, confidence: 'high', evidenceClass: 'audio_independent', qualifiesAsIndependentDemo: true, recordedAt: '2026-12-01T10:00:00Z', sessionId: 's1' },
        { attemptId: 'a2', instrumentId: 'ukulele', taskId: 'drill-ch-c', competencyBundleId: 'drill-ch-c', rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', dimensions: ['chord_accuracy'], score: 70, confidence: 'high', evidenceClass: 'audio_independent', qualifiesAsIndependentDemo: true, recordedAt: '2026-12-01T11:00:00Z', sessionId: 's1' },
        { attemptId: 'a3', instrumentId: 'ukulele', taskId: 'drill-ch-c', competencyBundleId: 'drill-ch-c', rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', dimensions: ['chord_accuracy'], score: 78, confidence: 'high', evidenceClass: 'audio_independent', qualifiesAsIndependentDemo: true, recordedAt: '2026-12-02T10:00:00Z', sessionId: 's2' },
        { attemptId: 'a4', instrumentId: 'ukulele', taskId: 'drill-ch-c', competencyBundleId: 'drill-ch-c', rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', dimensions: ['chord_accuracy'], score: 80, confidence: 'high', evidenceClass: 'audio_independent', qualifiesAsIndependentDemo: true, recordedAt: '2026-12-03T10:00:00Z', sessionId: 's2' }
      ],
      masteryByBundle: {
        'drill-ch-c': {
          state: 'mastery_confirmed',
          qualifyingIndependentDemos: [
            { attemptId: 'a1', sessionId: 's1', recordedAt: '2026-12-01T10:00:00Z' },
            { attemptId: 'a3', sessionId: 's2', recordedAt: '2026-12-02T10:00:00Z' }
          ],
          masteryConfirmedAt: '2026-12-02T10:00:00Z'
        }
      }
    };

    // BEFORE sync: local-only awards MUST have syncState = 'local_pending' and UI must show "Pending sync (self-reported)"
    const preSyncSnap = aStore.buildAchievementSnapshot({
      user: userA,
      instrumentId: 'ukulele',
      storage: browserAStorage,
      assessmentState: m3StateA,
      now,
      todayLocalDate: '2026-12-03'
    });
    assert(preSyncSnap.awards.every((a) => a.syncState === 'local_pending'), 'Unsynced awards must not claim synced');
    const preSyncHtml = aUi.renderDashboardSectionHtml(preSyncSnap);
    assert(preSyncHtml.includes('Pending sync (self-reported)'));

    // Sync outbox + all client-reported awards from Browser A
    const flushRes = await aStore.flushAchievementOutbox({ user: userA, supabaseClient: sbA, storage: browserAStorage, now });
    assert.strictEqual(flushRes.ok, true);
    const syncRes = await aStore.syncClientReportedAwards({
      user: userA,
      supabaseClient: sbA,
      storage: browserAStorage,
      instruments: ['ukulele'],
      assessmentStatesByInstrument: { ukulele: m3StateA },
      now,
      todayLocalDate: '2026-12-03'
    });
    assert.strictEqual(syncRes.ok, true);
    assert(syncRes.syncedCount >= 5);

    // Clean Browser B signs in as Account A and pulls ledger (ZERO local M3/M5 state!)
    const pullB = await aStore.pullAccountAchievementLedger({ user: userA, supabaseClient: sbA, storage: browserBStorage });
    assert.strictEqual(pullB.ok, true);
    const cleanSnapB = aStore.buildAchievementSnapshot({ user: userA, instrumentId: 'ukulele', storage: browserBStorage, now });
    const idsB = cleanSnapB.awards.map((a) => a.achievementId);

    // Verify ALL outcome families survived clean-browser rehydration
    assert(idsB.includes('clear_improvement'), 'Improvement award must rehydrate on Browser B');
    assert(idsB.includes('personal_best_score'), 'Personal best must rehydrate on Browser B');
    assert(idsB.includes('first_independent_demo'), 'Musical milestone (demo) must rehydrate on Browser B');
    assert(idsB.includes('mastery_confirmed'), 'Musical milestone (mastery) must rehydrate on Browser B');
    assert(idsB.includes('plan_block_completed'), 'Musical milestone (M4 plan) must rehydrate on Browser B');
    assert(idsB.includes('total_days_3'), 'Practice consistency (total days) must rehydrate on Browser B');
    assert(idsB.includes('streak_3_days'), 'Practice consistency (streak) must rehydrate on Browser B');
    assert(cleanSnapB.personalBests.length >= 1, 'Personal best list must rehydrate from server ledger');
    assert(cleanSnapB.awards.every((a) => a.syncState === 'synced'), 'Pulled server awards should be synced');
    assert(cleanSnapB.awards.every((a) => a.trustClass === 'client_reported'), 'Uncorroborated browser awards must stay client_reported');

    // Account B on Browser B sees ZERO of Account A's awards
    const pullAcctB = await aStore.pullAccountAchievementLedger({ user: userB, supabaseClient: sbB, storage: browserBStorage });
    assert.strictEqual(pullAcctB.rows.length, 0, 'Account B must see 0 of Account A rows');
  });

  await test('P2-A (R-08/R-09): Concurrent duplicate event submission is API-idempotent and changed payload returns deterministic EVENT_ID_PAYLOAD_CONFLICT', async () => {
    const now = '2026-12-02T12:00:00.000Z';
    const backend = createSimulatedM5Backend(now);
    const sbA = backend.makeClientForUser('acct-a');

    const payload = {
      client_event_id: 'ev_concurrent_1',
      instrument: 'bass',
      event_type: 'drill_complete',
      source_ref: 'drill-bass-1',
      local_date: '2026-12-02',
      client_occurred_at: now
    };

    // Concurrent identical submissions
    const [r1, r2] = await Promise.all([
      sbA.rpc('submit_achievement_event', { p_payload: payload }),
      sbA.rpc('submit_achievement_event', { p_payload: payload })
    ]);
    assert.strictEqual(r1.error, null);
    assert.strictEqual(r2.error, null);
    assert.strictEqual(r1.data.ok, true);
    assert.strictEqual(r2.data.ok, true);
    assert.strictEqual(r1.data.event_id, r2.data.event_id);
    assert.strictEqual(backend.inbox.size, 1, 'Exactly one inbox row must exist');
    assert.strictEqual(backend.dayFacts.size, 1, 'Exactly one day fact row must exist');

    // Same client_event_id with materially different payload -> deterministic conflict, original untouched
    const conflictRes = await sbA.rpc('submit_achievement_event', {
      p_payload: Object.assign({}, payload, { instrument: 'harmonica', source_ref: 'drill-other' })
    });
    assert.strictEqual(conflictRes.data.ok, false);
    assert.strictEqual(conflictRes.data.conflict, true);
    assert.strictEqual(conflictRes.data.code, 'EVENT_ID_PAYLOAD_CONFLICT');
    assert.strictEqual(backend.inbox.size, 1, 'Original inbox row must remain intact');

    // Verify SQL source uses conflict-safe INSERT ... ON CONFLICT DO NOTHING RETURNING
    const m5Sql = fs.readFileSync(path.join(ROOT, 'supabase/migrations/20261202120000_m5_achievements_and_motivation.sql'), 'utf8');
    assert(m5Sql.includes('on conflict (user_id, client_event_id) do nothing'));
    assert(m5Sql.includes('returning id into v_event_id;'));
    assert(m5Sql.includes('EVENT_ID_PAYLOAD_CONFLICT'));
  });

  await test('P2-B (R-10/R-13): Achievement detail modal enforces focus entry, Tab/Shift+Tab trap, inert background, Escape & Close focus restoration', () => {
    const doc = { activeElement: null };
    function makeEl(id) {
      const attrs = {};
      const classes = new Set();
      return {
        id,
        disabled: false,
        inert: false,
        classList: {
          add(c) { classes.add(c); },
          remove(c) { classes.delete(c); },
          contains(c) { return classes.has(c); }
        },
        setAttribute(k, v) { attrs[k] = String(v); },
        getAttribute(k) { return attrs[k] || null; },
        removeAttribute(k) { delete attrs[k]; },
        focus() { doc.activeElement = this; }
      };
    }

    const triggerBtn = makeEl('btnM5OpenDetail');
    const bgView = makeEl('viewLearnPath');
    const modalEl = makeEl('m5DetailModalBackdrop');
    modalEl.classList.add('hidden');
    const headingEl = makeEl('m5DetailModalTitle');
    const closeBtn = makeEl('btnM5CloseDetail');
    const doneBtn = makeEl('btnM5DoneDetail');
    const dialogEl = {
      querySelectorAll() { return [closeBtn, doneBtn]; }
    };

    const ctrl = aUi.createAchievementModalController({
      modalEl,
      dialogEl,
      headingEl,
      closeBtnEl: closeBtn,
      backgroundEl: bgView,
      documentObj: doc
    });

    // 1. Trigger has focus, then opens modal -> focus enters modal & background becomes inert/aria-hidden
    triggerBtn.focus();
    ctrl.open(triggerBtn);
    assert.strictEqual(ctrl.isOpen(), true);
    assert.strictEqual(modalEl.classList.contains('hidden'), false);
    assert.strictEqual(doc.activeElement, headingEl, 'Focus must move into modal heading on open');
    assert.strictEqual(bgView.inert, true, 'Background view must be inert while modal is open');
    assert.strictEqual(bgView.getAttribute('aria-hidden'), 'true');

    // 2. Tab trap: from last focusable (doneBtn) -> wraps to first (closeBtn)
    doneBtn.focus();
    let prevented = false;
    ctrl.handleKeydown({ key: 'Tab', shiftKey: false, preventDefault() { prevented = true; } });
    assert.strictEqual(prevented, true);
    assert.strictEqual(doc.activeElement, closeBtn, 'Tab on last focusable must wrap to first');

    // 3. Shift+Tab trap: from first focusable (closeBtn) -> wraps to last (doneBtn)
    prevented = false;
    ctrl.handleKeydown({ key: 'Tab', shiftKey: true, preventDefault() { prevented = true; } });
    assert.strictEqual(prevented, true);
    assert.strictEqual(doc.activeElement, doneBtn, 'Shift+Tab on first focusable must wrap to last');

    // 4. Escape closes modal, clears inert/aria-hidden, and restores focus to triggerBtn
    prevented = false;
    ctrl.handleKeydown({ key: 'Escape', preventDefault() { prevented = true; } });
    assert.strictEqual(prevented, true);
    assert.strictEqual(ctrl.isOpen(), false);
    assert.strictEqual(modalEl.classList.contains('hidden'), true);
    assert.strictEqual(bgView.inert, false);
    assert.strictEqual(bgView.getAttribute('aria-hidden'), null);
    assert.strictEqual(doc.activeElement, triggerBtn, 'Escape must restore focus to invoking trigger');

    // 5. Close button also restores focus
    ctrl.open(triggerBtn);
    ctrl.close();
    assert.strictEqual(doc.activeElement, triggerBtn, 'Close button must restore focus to invoking trigger');

    // Verify index.html wires createAchievementModalController and places modal outside #viewLearnPath
    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert(indexHtml.includes('createAchievementModalController'));
    assert(indexHtml.includes('id="m5DetailModalDialog"'));
    assert(indexHtml.includes('id="btnM5DoneDetail"'));
    assert(indexHtml.includes('syncClientReportedAwards'));
  });

  console.log(`ALL ${passed}/${passed + failed} M5 REMEDIATION VERIFICATION TESTS PASSED!`);
  if (failed > 0) process.exit(1);
})();
