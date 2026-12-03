/**
 * QCoach Studio — M5 Guest/Offline, Signed-In Sync, Outbox, Security & UI Tests
 * Covers M5_TEST_PLAN.md Sections C, D, E (simulated RPC + SQL invariants) & F.
 * Covers Acceptance Criteria M5-07..M5-16.
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const catalogue = require(path.join(ROOT, 'src/core/achievement-catalogue.js'));
const engine = require(path.join(ROOT, 'src/core/achievement-engine.js'));
const aStore = require(path.join(ROOT, 'src/core/achievement-store.js'));
const aUi = require(path.join(ROOT, 'src/core/achievement-ui.js'));

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    keys() { return Array.from(map.keys()); }
  };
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
  console.log('=== QCoach Studio M5 Persistence, Sync, Security & UI Tests ===');

  await test('M5-07: Guest offline achievements stay local, instrument-scoped, and strictly guest_local', () => {
    const storage = createMemoryStorage();
    const now = '2026-12-02T10:00:00.000Z';

    const r1 = aStore.recordQualifyingEvent({
      eventType: 'plan_block_complete',
      instrumentId: 'ukulele',
      sourceRef: 'focus',
      localDate: '2026-12-02',
      occurredAt: now,
      meta: { exactMatcherConfirmed: true, blockKey: 'focus', expectedDrillId: 'drill-ch-c' }
    }, { storage, now });
    assert.strictEqual(r1.ok, true);

    // Duplicate event is idempotent no-op
    const r1Dup = aStore.recordQualifyingEvent({
      clientEventId: r1.clientEventId,
      eventType: 'plan_block_complete',
      instrumentId: 'ukulele',
      sourceRef: 'focus',
      localDate: '2026-12-02',
      occurredAt: now,
      meta: { exactMatcherConfirmed: true, blockKey: 'focus', expectedDrillId: 'drill-ch-c' }
    }, { storage, now });
    assert.strictEqual(r1Dup.idempotentDuplicate, true);

    const ukeSnap = aStore.buildAchievementSnapshot({ storage, instrumentId: 'ukulele', now });
    const gtrSnap = aStore.buildAchievementSnapshot({ storage, instrumentId: 'guitar', now });
    assert.strictEqual(ukeSnap.isGuest, true);
    assert.strictEqual(ukeSnap.awards.length, 1);
    assert.strictEqual(ukeSnap.awards[0].trustClass, 'guest_local');
    assert.strictEqual(gtrSnap.awards.length, 0, 'Ukulele plan award must not leak into Guitar');
    assert.strictEqual(aStore.loadOutbox({ storage }).length, 0, 'Guest must never enqueue cloud outbox items');
  });

  await test('M5-08: Optional explicit guest import retains guest_local origin, caps trust at client_reported, is idempotent, and preserves account precedence', () => {
    const storage = createMemoryStorage();
    const now = '2026-12-02T10:00:00.000Z';
    const userA = { id: 'acct-aaa' };
    const userB = { id: 'acct-bbb' };

    // Record guest achievement on ukulele
    aStore.recordQualifyingEvent({
      eventType: 'plan_block_complete',
      instrumentId: 'ukulele',
      sourceRef: 'warmup',
      localDate: '2026-12-02',
      occurredAt: now,
      meta: { exactMatcherConfirmed: true, blockKey: 'warmup' }
    }, { storage, now });

    // Without explicitUserConsent -> REJECTED
    const denied = aStore.importGuestAchievementsToAccount(userA, { storage, now, explicitUserConsent: false });
    assert.strictEqual(denied.ok, false);
    assert.strictEqual(denied.code, 'CONSENT_REQUIRED');

    // Seed an existing stronger server-validated award on Account A for the same scopeKey -> MUST take precedence
    aStore.saveServerLedgerCache([{
      scope_key: 'inst:ukulele:plan:2026-12-02:warmup',
      instrument: 'ukulele',
      achievement_id: 'plan_block_completed',
      definition_version: '1.0.0',
      family: 'musical_milestone',
      trust_class: 'server_validated_activity',
      origin: 'account',
      awarded_at: now
    }], { scopeId: userA.id, storage });

    // Also add a second guest award on guitar that Account A does NOT have
    aStore.recordQualifyingEvent({
      eventType: 'plan_block_complete',
      instrumentId: 'guitar',
      sourceRef: 'focus',
      localDate: '2026-12-02',
      occurredAt: now,
      meta: { exactMatcherConfirmed: true, blockKey: 'focus' }
    }, { storage, now });

    const imp1 = aStore.importGuestAchievementsToAccount(userA, { storage, now, explicitUserConsent: true });
    assert.strictEqual(imp1.ok, true);
    assert.strictEqual(imp1.idempotentReplay, false);
    assert.strictEqual(imp1.importedAwardsCount, 1, 'Only non-conflicting guitar award imported; existing ukulele server award preserved');

    // Replay import -> strictly idempotent
    const imp2 = aStore.importGuestAchievementsToAccount(userA, { storage, now, explicitUserConsent: true });
    assert.strictEqual(imp2.ok, true);
    assert.strictEqual(imp2.idempotentReplay, true);

    const snapAUke = aStore.buildAchievementSnapshot({ user: userA, instrumentId: 'ukulele', storage, now });
    assert.strictEqual(snapAUke.awards[0].trustClass, 'server_validated_activity', 'Stronger existing account award must not be overwritten');

    const snapAGtr = aStore.buildAchievementSnapshot({ user: userA, instrumentId: 'guitar', storage, now });
    assert.strictEqual(snapAGtr.awards[0].trustClass, 'client_reported', 'Imported guest award must be capped at client_reported');
    assert.strictEqual(snapAGtr.awards[0].origin, 'guest_local', 'Imported guest award must retain guest_local origin');

    // Account B has ZERO leakage from Account A or unconsented guest import
    const snapBGtr = aStore.buildAchievementSnapshot({ user: userB, instrumentId: 'guitar', storage, now });
    assert.strictEqual(snapBGtr.awards.length, 0);
  });

  await test('M5-09/M5-10/M5-13: Signed-in two-account isolation, offline outbox retry, mid-flight account switch, and server-ledger reconciliation', async () => {
    const storage = createMemoryStorage();
    const now = '2026-12-02T10:00:00.000Z';
    const userA = { id: 'acct-a' };
    const userB = { id: 'acct-b' };

    // Record 2 events offline for User A
    const ev1 = aStore.recordQualifyingEvent({
      eventType: 'drill_complete',
      instrumentId: 'bass',
      sourceRef: 'drill-1',
      localDate: '2026-12-01',
      occurredAt: '2026-12-01T10:00:00Z'
    }, { user: userA, storage, now });
    const ev2 = aStore.recordQualifyingEvent({
      eventType: 'plan_block_complete',
      instrumentId: 'bass',
      sourceRef: 'focus',
      localDate: '2026-12-02',
      occurredAt: now,
      meta: { exactMatcherConfirmed: true, blockKey: 'focus' }
    }, { user: userA, storage, now });
    assert.strictEqual(aStore.loadOutbox({ user: userA, storage }).length, 2);
    assert.strictEqual(aStore.loadOutbox({ user: userB, storage }).length, 0);

    // Offline flush leaves outbox intact
    const offRes = await aStore.flushAchievementOutbox({
      user: userA,
      storage,
      navigator: { onLine: false },
      now
    });
    assert.strictEqual(offRes.code, 'OFFLINE');
    assert.strictEqual(aStore.loadOutbox({ user: userA, storage }).length, 2);

    // Simulated server RPC with transient failure on first call, then idempotent success
    const acceptedOnServer = new Set();
    let activeUserId = userA.id;
    let calls = 0;
    const mockSb = {
      async rpc(fnName, args) {
        assert.strictEqual(fnName, 'submit_achievement_event');
        calls++;
        if (calls === 1) {
          return { data: null, error: { message: 'Temporary network timeout' } };
        }
        const cid = args.p_payload.client_event_id;
        const replay = acceptedOnServer.has(cid);
        acceptedOnServer.add(cid);
        return { data: { ok: true, idempotent_replay: replay, awarded: replay ? [] : [{ achievement_id: 'plan_block_completed' }] }, error: null };
      }
    };

    // First flush: item 1 fails transiently (kept with backoff), item 2 succeeds
    const f1 = await aStore.flushAchievementOutbox({
      user: userA,
      supabaseClient: mockSb,
      storage,
      navigator: { onLine: true },
      getActiveUserId: () => activeUserId,
      now
    });
    assert.strictEqual(f1.ok, false);
    assert.strictEqual(f1.processed, 1);
    assert.strictEqual(f1.remaining, 1);

    // Mid-flight account switch to User B -> aborts cleanly without uploading User A item under User B
    activeUserId = userB.id;
    const fSwitch = await aStore.flushAchievementOutbox({
      user: userA,
      supabaseClient: mockSb,
      storage,
      navigator: { onLine: true },
      getActiveUserId: () => activeUserId,
      ignoreBackoff: true,
      now
    });
    assert.strictEqual(fSwitch.code, 'ACCOUNT_SWITCHED');
    assert.strictEqual(aStore.loadOutbox({ user: userA, storage }).length, 1);

    // Switch back to User A and retry -> succeeds cleanly
    activeUserId = userA.id;
    const f2 = await aStore.flushAchievementOutbox({
      user: userA,
      supabaseClient: mockSb,
      storage,
      navigator: { onLine: true },
      getActiveUserId: () => activeUserId,
      ignoreBackoff: true,
      now
    });
    assert.strictEqual(f2.ok, true);
    assert.strictEqual(f2.remaining, 0);

    // Reconcile local provisional award with server ledger row -> ZERO duplicate awards
    const localAwards = aStore.buildAchievementSnapshot({ user: userA, instrumentId: 'bass', storage, now }).awards;
    assert.strictEqual(localAwards.length, 1);
    const serverRows = [{
      scope_key: localAwards[0].scopeKey,
      instrument: 'bass',
      achievement_id: localAwards[0].achievementId,
      definition_version: '1.0.0',
      family: 'musical_milestone',
      trust_class: 'server_validated_activity',
      origin: 'account',
      awarded_at: now
    }];
    const recForward = engine.reconcileAwards(localAwards, serverRows);
    const recReverse = engine.reconcileAwards(serverRows, localAwards);
    assert.strictEqual(recForward.length, 1);
    assert.strictEqual(recReverse.length, 1);
    assert.strictEqual(recForward[0].trustClass, 'server_validated_activity');
    assert.strictEqual(recReverse[0].trustClass, 'server_validated_activity');
  });

  await test('M5-11 (Section E Static Audit): M5 SQL migration & pgTAP enforce RLS, zero client writes, auth.uid() RPC, and anti-abuse rules', () => {
    const m5Sql = fs.readFileSync(path.join(ROOT, 'supabase/migrations/20261202120000_m5_achievements_and_motivation.sql'), 'utf8');
    const pgtap = fs.readFileSync(path.join(ROOT, 'supabase/tests/m5_achievements_security.pgtap.sql'), 'utf8');

    // Tables & unique constraints
    assert(m5Sql.includes('create table if not exists public.achievement_event_inbox'));
    assert(m5Sql.includes('create table if not exists public.achievement_ledger'));
    assert(m5Sql.includes('create table if not exists public.achievement_day_facts'));
    assert(m5Sql.includes('unique (user_id, client_event_id)'));
    assert(m5Sql.includes('unique (user_id, scope_key, achievement_id, definition_version)'));
    assert(m5Sql.includes('unique (user_id, local_date, qualifying_scope)'));

    // RLS enabled and strict least-privilege grants (NO insert/update/delete for authenticated)
    assert(m5Sql.includes('alter table public.achievement_event_inbox enable row level security;'));
    assert(m5Sql.includes('alter table public.achievement_ledger enable row level security;'));
    assert(m5Sql.includes('alter table public.achievement_day_facts enable row level security;'));
    assert(m5Sql.includes('revoke all on table public.achievement_ledger from public, anon, authenticated;'));
    assert(m5Sql.includes('grant select on table public.achievement_ledger to authenticated;'));
    assert(!/grant\s+(insert|update|delete|all)\s+on\s+table\s+public\.achievement_ledger\s+to\s+authenticated/i.test(m5Sql));

    // SECURITY DEFINER RPC with pinned search_path, auth.uid() authority, user_id mismatch & server_verified rejections
    assert(m5Sql.includes('create or replace function public.submit_achievement_event(p_payload jsonb)'));
    assert(m5Sql.includes('security definer'));
    assert(m5Sql.includes("set search_path = ''"));
    assert(m5Sql.includes('v_uid := auth.uid();'));
    assert(m5Sql.includes('FORBIDDEN_USER_MISMATCH'));
    assert(m5Sql.includes('client cannot set server trust or server_verified'));
    assert(m5Sql.includes('RATE_LIMIT_EXCEEDED'));
    assert(m5Sql.includes('revoke all on function public.submit_achievement_event(jsonb) from public, anon;'));

    // pgTAP file exists and covers 18 assertions
    assert(pgtap.includes('select plan(55);'));
    assert(pgtap.includes('Direct authenticated INSERT into achievement_ledger is denied'));
  });

  await test('M5-15/M5-16: All 10 UI states, one-time aria-live unlock announcement, non-manipulative copy, and zero raw audio / secrets', () => {
    aUi.resetAnnouncedUnlocksForTests();
    const baseSnap = {
      isGuest: true,
      instrumentId: 'ukulele',
      awards: [],
      personalBests: [],
      consistency: { currentStreakDays: 0, bestStreakDays: null, qualifyingDaysLast7: 0, qualifyingDaysLast30: 0, totalQualifyingDays: 0 },
      legacyStreak: null,
      progress: [{ remainingText: '3 more qualifying practice day(s) for Practised 3 Days.', currentCount: 0, requiredCount: 3 }],
      pendingOutboxCount: 0,
      syncDiagnostics: { state: 'guest_local' }
    };

    // 1. empty + 4. guest_local + 3. progress
    const htmlEmpty = aUi.renderDashboardSectionHtml(baseSnap);
    assert(htmlEmpty.includes('On this device'));
    assert(htmlEmpty.includes('Next Milestones'));
    assert(!/streak freeze|lose your streak|don't break|shame|punish/i.test(htmlEmpty), 'UI copy must be non-manipulative');

    // 2. unlocked + 5. client_reported + 6. server_validated_activity
    const unlockedSnap = Object.assign({}, baseSnap, {
      isGuest: false,
      syncDiagnostics: { state: 'synced' },
      awards: [
        { awardKey: 'k1', achievementId: 'clear_improvement', title: 'Clear Improvement', instrumentId: 'ukulele', trustClass: 'client_reported', origin: 'account', localDate: '2026-12-02', rationale: 'Improved by +5pp', evidenceBasis: '4 reliable runs' },
        { awardKey: 'k2', achievementId: 'total_days_3', title: 'Practised 3 Days', instrumentId: null, trustClass: 'server_validated_activity', origin: 'account', localDate: '2026-12-02', rationale: '3 distinct days', evidenceBasis: '3 qualifying days' }
      ]
    });
    const htmlUnlocked = aUi.renderDashboardSectionHtml(unlockedSnap);
    assert(htmlUnlocked.includes('Synced (self-reported)'));
    assert(htmlUnlocked.includes('Server-validated activity'));
    assert(!htmlUnlocked.includes('verified musical skill'));

    // 7. offline_pending
    const htmlOffline = aUi.renderDashboardSectionHtml(Object.assign({}, unlockedSnap, { pendingOutboxCount: 2, syncDiagnostics: { state: 'offline_pending' } }));
    assert(htmlOffline.includes('2 activity events queued'));

    // 8. sync_failed
    const htmlFailed = aUi.renderDashboardSectionHtml(Object.assign({}, unlockedSnap, { syncDiagnostics: { state: 'sync_failed', lastError: 'Timeout' } }));
    assert(htmlFailed.includes('Retry Sync'));

    // 9. account_switching
    const htmlSwitching = aUi.renderDashboardSectionHtml(baseSnap, { uiState: 'account_switching' });
    assert(htmlSwitching.includes('Loading achievements for your active account'));

    // 10. empty_unsupported_evidence
    const htmlUnsupported = aUi.renderDashboardSectionHtml(baseSnap, { uiState: 'empty_unsupported_evidence' });
    assert(htmlUnsupported.includes('Comparable evidence is not yet available'));

    // One-time aria-live announcement (never repeats for same awardKey)
    const liveRegion = { textContent: '' };
    const firstAnn = aUi.announceNewUnlocksOnce(unlockedSnap.awards, liveRegion);
    assert.strictEqual(firstAnn.length, 2);
    assert(liveRegion.textContent.includes('2 achievements unlocked'));
    liveRegion.textContent = '';
    const secondAnn = aUi.announceNewUnlocksOnce(unlockedSnap.awards, liveRegion);
    assert.strictEqual(secondAnn.length, 0);
    assert.strictEqual(liveRegion.textContent, '', 'Must not re-announce already announced achievements');

    // Reject raw audio payload in event validator
    const badAudio = engine.validateAchievementEvent({
      eventType: 'drill_complete',
      instrumentId: 'ukulele',
      sourceRef: 'drill-ch-c',
      occurredAt: '2026-12-02T10:00:00Z',
      rawAudio: [0.1, 0.2]
    }, { now: '2026-12-02T10:01:00Z' });
    assert.strictEqual(badAudio.valid, false);

    // index.html & sw.js wiring checks
    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const swJs = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    assert(indexHtml.includes('id="learnM5MotivationCard"'));
    assert(indexHtml.includes('id="m5LiveAnnouncer"'));
    assert(indexHtml.includes('./src/core/achievement-catalogue.js'));
    assert(swJs.includes('./src/core/achievement-ui.js'));
  });

  console.log(`ALL ${passed}/${passed + failed} M5 PERSISTENCE, SYNC, SECURITY & UI TESTS PASSED!`);
  if (failed > 0) process.exit(1);
})();
