#!/usr/bin/env node
/**
 * QCoach Studio M2 — UX, Onboarding, Dashboard, Progress Migration,
 * Plan Catalogue, Entitlements & Billing Boundary Verification Suite
 *
 * Test provenance note:
 * - Exercises real M2 JS modules directly in Node.js (deterministic unit/integration tests).
 * - Uses in-memory storage and mocked remote writers/fetchers where network/Supabase/browser
 *   runtime would otherwise be required; those simulations are labeled explicitly.
 * - Static SQL and Edge Function source checks verify migration structure and security invariants
 *   without touching the live production Supabase database.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');
const HTML_PATH = path.join(REPO_ROOT, 'index.html');
const SW_PATH = path.join(REPO_ROOT, 'sw.js');
const M2_SQL_PATH = path.join(REPO_ROOT, 'supabase', 'migrations', '20261201180000_m2_progress_and_entitlements.sql');
const M2_PGTAP_PATH = path.join(REPO_ROOT, 'supabase', 'tests', 'm2_progress_and_entitlements.pgtap.sql');
const M2_EDGE_FN_PATH = path.join(REPO_ROOT, 'supabase', 'functions', 'entitlements', 'index.ts');

const html = fs.readFileSync(HTML_PATH, 'utf8');
const swSource = fs.readFileSync(SW_PATH, 'utf8');
const m2Sql = fs.readFileSync(M2_SQL_PATH, 'utf8');
const m2Pgtap = fs.readFileSync(M2_PGTAP_PATH, 'utf8');
const m2EdgeFn = fs.readFileSync(M2_EDGE_FN_PATH, 'utf8');

const config = require('../src/core/config.js');
const contracts = require('../src/core/contracts.js');
const storage = require('../src/core/storage.js');
const navigation = require('../src/core/navigation.js');
const onboarding = require('../src/core/onboarding.js');
const dashboard = require('../src/core/dashboard.js');
const progressMigration = require('../src/core/progress-migration.js');
const planCatalogue = require('../src/core/plan-catalogue.js');
const entitlements = require('../src/core/entitlements.js');
const billingBoundary = require('../src/core/billing-boundary.js');
const { registry } = require('../src/instruments/index.js');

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

function createThrowingStorage() {
  return {
    getItem() { throw new Error('SecurityError: storage blocked'); },
    setItem() { throw new Error('QuotaExceededError: storage blocked'); },
    removeItem() { throw new Error('SecurityError: storage blocked'); }
  };
}

let passed = 0;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

console.log('=== QCoach Studio M2 UX, Migration & Entitlements Tests ===');

// --- WORK PACKAGE A: GUEST-FIRST ONBOARDING ---

test('WP-A1: New guest can start without registration across all 6 instruments equally', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  assert.strictEqual(onboarding.shouldShowOnboarding({ storage: mem, user: null }), true);

  const opts = onboarding.listSixInstrumentOptions(registry);
  assert.deepStrictEqual(opts.map((o) => o.id), ALL_SIX);
  for (const o of opts) {
    assert.strictEqual(o.status, 'active');
    assert(o.label.length > 0);
  }

  for (const instId of ALL_SIX) {
    const m = createMemoryStorage();
    const res = onboarding.completeOnboarding({
      instrumentId: instId,
      optionalGoal: 'basics',
      optionalExperience: 'new',
      storage: m,
      registry,
      state: {}
    });
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.instrumentId, instId);
    assert.strictEqual(registry.getActiveId(m), instId);
    assert.strictEqual(res.state.competencyClaim, 'self_reported_preference_only');
    assert.strictEqual(contracts.validateOnboardingState(res.state).valid, true);
    assert.strictEqual(onboarding.shouldShowOnboarding({ storage: m, user: null }), false);
  }
});

test('WP-A2: Onboarding dismissal, returning guest, reopen, and unavailable storage degrade safely', () => {
  onboarding.resetVolatileStateForTests();
  const mem = createMemoryStorage();
  const dis = onboarding.dismissOnboarding({ storage: mem });
  assert.strictEqual(dis.ok, true);
  assert.strictEqual(onboarding.shouldShowOnboarding({ storage: mem, user: null }), false);

  onboarding.reopenOnboarding({ storage: mem });
  assert.strictEqual(onboarding.shouldShowOnboarding({ storage: mem, user: null }), true);

  // Returning M0/M1 guest who already picked an instrument is not forced through onboarding
  const legacyMem = createMemoryStorage();
  legacyMem.setItem('qcoach_active_instrument_v1', 'harmonium');
  onboarding.resetVolatileStateForTests();
  assert.strictEqual(onboarding.shouldShowOnboarding({ storage: legacyMem, user: null }), false);

  // Unavailable/throwing storage never throws or blocks app use
  onboarding.resetVolatileStateForTests();
  const broken = createThrowingStorage();
  const res = onboarding.completeOnboarding({ instrumentId: 'piano', storage: broken, registry, state: {} });
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.persisted, false);
  assert.strictEqual(onboarding.shouldShowOnboarding({ storage: broken, user: null }), false);
});

// --- WORK PACKAGE B: HOME DASHBOARD & DETERMINISTIC NEXT ACTION ---

test('WP-B1: All 6 real instrument syllabi produce valid deterministic new-learner starting actions', () => {
  for (const instId of ALL_SIX) {
    const mod = registry.get(instId);
    const sylPath = path.join(REPO_ROOT, mod.syllabusUrl.replace(/^\.\//, ''));
    const syllabus = JSON.parse(fs.readFileSync(sylPath, 'utf8'));
    const mem = createMemoryStorage();
    const vm = dashboard.buildDashboardViewModel({
      instrumentId: instId,
      registry,
      syllabus,
      storage: mem,
      user: null,
      navigator: { onLine: true }
    });
    assert.strictEqual(vm.instrument.id, instId);
    assert.strictEqual(vm.learnerState, 'new_learner');
    assert.strictEqual(vm.nextAction.reasonCode, 'new_learner_start');
    assert.strictEqual(vm.nextAction.actionType, 'drill');
    assert.strictEqual(vm.nextAction.instrumentId, instId);
    assert.strictEqual(vm.progressSnapshot.totalGuidedDrills, 48, `${instId} should report exact 48 guided drills`);
    assert.strictEqual(contracts.validateNextActionRecommendation(vm.nextAction).valid, true);
  }
});

test('WP-B2: Returning learner resumes interrupted activity or advances to next unpassed drill; offline degrades safely', () => {
  const ukeSyl = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'packs/syllabus.json'), 'utf8'));
  const ordered = dashboard.orderedGuidedDrills(ukeSyl);
  const firstId = ordered[0].drill.id;
  const secondId = ordered[1].drill.id;

  const mem = createMemoryStorage();
  // Mark first drill passed
  storage.setDrillScorecardsMap({
    [firstId]: { drill_id: firstId, best_score: 92, passed: true, attempt_count: 1, verification_status: 'client_reported' }
  }, { storage: mem, user: null, instrumentId: 'ukulele' });

  // Without interrupted activity -> recommends second drill
  const vmNext = dashboard.buildDashboardViewModel({
    instrumentId: 'ukulele',
    registry,
    syllabus: ukeSyl,
    storage: mem,
    user: null,
    navigator: { onLine: true }
  });
  assert.strictEqual(vmNext.learnerState, 'returning_learner');
  assert.strictEqual(vmNext.nextAction.reasonCode, 'next_syllabus_activity');
  assert.strictEqual(vmNext.nextAction.targetId, secondId);
  assert.strictEqual(vmNext.progressSnapshot.completedGuidedDrills, 1);

  // Record interrupted activity on 3rd drill while 2nd drill is still unpassed -> M2.3 unlock rules refuse locked item
  const thirdId = ordered[2].drill.id;
  dashboard.recordLastActivity({
    type: 'drill',
    id: thirdId,
    title: ordered[2].drill.title,
    unitNum: ordered[2].unitNum,
    instrumentId: 'ukulele',
    completed: false
  }, { storage: mem, user: null });

  const vmLockedRefused = dashboard.buildDashboardViewModel({
    instrumentId: 'ukulele',
    registry,
    syllabus: ukeSyl,
    storage: mem,
    user: null,
    navigator: { onLine: true }
  });
  assert.strictEqual(vmLockedRefused.nextAction.reasonCode, 'next_syllabus_activity');
  assert.strictEqual(vmLockedRefused.nextAction.targetId, secondId, 'Locked 3rd drill must not be recommended before 2nd is passed');

  // Pass 2nd drill so 3rd drill is legitimately unlocked -> now recommends resuming interrupted 3rd drill
  storage.setDrillScorecardsMap({
    [firstId]: { drill_id: firstId, best_score: 92, passed: true, attempt_count: 1, verification_status: 'client_reported' },
    [secondId]: { drill_id: secondId, best_score: 88, passed: true, attempt_count: 1, verification_status: 'client_reported' }
  }, { storage: mem, user: null, instrumentId: 'ukulele' });

  const vmResume = dashboard.buildDashboardViewModel({
    instrumentId: 'ukulele',
    registry,
    syllabus: ukeSyl,
    storage: mem,
    user: { id: 'user-123' },
    navigator: { onLine: false }
  });
  assert.strictEqual(vmResume.syncState, 'offline_pending');
  assert(vmResume.syncMessage.toLowerCase().includes('offline'));
  // Signed-in user has no scorecards yet -> new_learner_start (isolated from guest)
  assert.strictEqual(vmResume.nextAction.reasonCode, 'new_learner_start');

  // Guest offline resume check (3rd drill is unlocked and interrupted)
  const vmGuestResume = dashboard.buildDashboardViewModel({
    instrumentId: 'ukulele',
    registry,
    syllabus: ukeSyl,
    storage: mem,
    user: null,
    navigator: { onLine: false }
  });
  assert.strictEqual(vmGuestResume.nextAction.reasonCode, 'resume_interrupted');
  assert.strictEqual(vmGuestResume.nextAction.targetId, thirdId);
  assert.strictEqual(vmGuestResume.syncState, 'guest_offline');

  // Syllabus unavailable fallback
  const vmFallback = dashboard.buildDashboardViewModel({
    instrumentId: 'ukulele',
    registry,
    syllabus: null,
    storage: mem,
    user: null,
    navigator: { onLine: false }
  });
  assert.strictEqual(vmFallback.syllabusStatus, 'unavailable');
  assert.strictEqual(vmFallback.nextAction.reasonCode, 'syllabus_unavailable_fallback');
});

test('WP-B3: Navigation supports 4 visible tabs (learn, stage, songbook, tuner), aliases legacy home->learn, and preserves accessibility attributes', () => {
  assert.deepStrictEqual(navigation.VALID_TABS, ['learn', 'stage', 'songbook', 'tuner']);
  const hidden = {};
  const fakeDoc = {
    getElementById: (id) => ({ classList: { toggle: (c, f) => { if (c === 'hidden') hidden[id] = Boolean(f); } } }),
    querySelectorAll: () => []
  };
  let learnCalled = false;
  const resolved = navigation.switchTab('home', { document: fakeDoc, state: {}, onLearnTab: () => { learnCalled = true; } });
  assert.strictEqual(resolved, 'learn');
  assert.strictEqual(learnCalled, true);
  assert.strictEqual(hidden.viewLearnPath, false);
  assert.strictEqual(hidden.viewStage, true);

  // Accessibility & unified Learn checks in index.html (M2.3 removes duplicate #viewHome)
  assert(!html.includes('id="viewHome"'), 'Duplicate #viewHome must be removed in M2.3');
  assert(html.includes('id="viewLearnPath"'), 'index.html missing unified #viewLearnPath');
  assert(html.includes('id="learnHeroCard"'), 'index.html missing unified #learnHeroCard');
  assert(html.includes('id="guestMigrationModalBackdrop" role="dialog" aria-modal="true"'), 'Migration modal missing ARIA dialog attributes');
  assert(html.includes('id="instrumentOnboardingModalBackdrop" role="dialog" aria-modal="true"'), 'Onboarding modal missing ARIA dialog attributes');
  assert(html.includes('min-h-[44px]'), 'Mobile 44px touch targets expected on primary controls');
});

// --- WORK PACKAGE C: EXPLICIT GUEST-TO-ACCOUNT PROGRESS TRANSFER ---

test('WP-C1: Allowlisted snapshot covers all 6 instruments and excludes secrets/tokens/config keys', () => {
  const mem = createMemoryStorage();
  mem.setItem('qcoach_sb_anon', 'should-never-copy');
  mem.setItem('qcoach_yt_api_key', 'secret-yt-key');
  mem.setItem('qcoach_cached_cloud_role_v1', 'admin');
  mem.setItem('qcoach_acct_guest_streak_count', '4');
  mem.setItem('qcoach_acct_guest_streak_last_date', '2026-12-01');
  mem.setItem('qcoach_active_instrument_v1', 'harmonium');

  for (const inst of ALL_SIX) {
    const pfx = storage.getActiveUserScopePrefix({ user: null, instrumentId: inst });
    mem.setItem(pfx + 'drill_scorecards_v2', JSON.stringify({
      [`drill_${inst}_1`]: { drill_id: `drill_${inst}_1`, best_score: 82, passed: true, attempt_count: 2, verification_status: 'client_reported' }
    }));
    mem.setItem(pfx + 'song_progress_v1', JSON.stringify({
      amazing_grace: { song_norm_key: 'amazing_grace', instrument: inst, best_listen_score: 79, stars: 2, loops_completed: 3, max_clean_bpm: 80 }
    }));
  }

  const snap = progressMigration.captureGuestSnapshot({ storage: mem });
  assert.strictEqual(contracts.validateGuestSnapshot(snap).valid, true);
  assert.strictEqual(snap.hasProgress, true);
  assert.strictEqual(snap.summary.scorecardCount, 6);
  assert.strictEqual(snap.summary.songCount, 6);
  assert.deepStrictEqual(snap.summary.instrumentsWithData, ALL_SIX);
  const serialized = JSON.stringify(snap);
  assert(!serialized.includes('should-never-copy'), 'Excluded Supabase key leaked into snapshot');
  assert(!serialized.includes('secret-yt-key'), 'Excluded YouTube key leaked into snapshot');
});

test('WP-C2: Empty account + non-empty guest, idempotent retry, and network failure recovery (simulated remote)', async () => {
  const mem = createMemoryStorage();
  mem.setItem('qcoach_acct_guest_streak_count', '3');
  mem.setItem('qcoach_acct_guest_streak_last_date', '2026-12-01');
  mem.setItem('qcoach_u_guest_drill_scorecards_v2', JSON.stringify({
    'u0-1': { drill_id: 'u0-1', best_score: 85, passed: true, attempt_count: 2, verification_status: 'client_reported' }
  }));

  const snap = progressMigration.captureGuestSnapshot({ storage: mem });
  assert.strictEqual(snap.hasProgress, true);

  // 1. Without confirmation -> returns confirmation_required
  const unconfirmed = await progressMigration.executeGuestMigration({
    targetUserId: 'user-A',
    guestSnapshot: snap,
    storage: mem
  });
  assert.strictEqual(unconfirmed.status, 'confirmation_required');

  // 2. Simulate network failure during remote write -> retry_pending, guest snapshot preserved
  const failed = await progressMigration.executeGuestMigration({
    targetUserId: 'user-A',
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async () => { throw new Error('Simulated network timeout'); }
  });
  assert.strictEqual(failed.ok, false);
  assert.strictEqual(failed.status, 'retry_pending');
  assert.strictEqual(failed.guestSnapshotPreserved, true);
  assert(progressMigration.getSavedGuestSnapshot({ storage: mem }), 'Guest snapshot must remain intact after failed write');

  // 3. Retry succeeds
  let remoteWrites = 0;
  const okRes = await progressMigration.executeGuestMigration({
    targetUserId: 'user-A',
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async () => { remoteWrites++; return { ok: true, verified: true }; }
  });
  assert.strictEqual(okRes.ok, true);
  assert.strictEqual(okRes.status, 'completed');
  assert.strictEqual(remoteWrites, 1);

  // 4. Repeat same migration (e.g. refresh or duplicate auth callback) -> idempotent no-op, zero double-counting
  const repeatRes = await progressMigration.executeGuestMigration({
    targetUserId: 'user-A',
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async () => { remoteWrites++; return { ok: true, verified: true }; }
  });
  assert.strictEqual(repeatRes.ok, true);
  assert.strictEqual(repeatRes.alreadyCompleted, true);
  assert.strictEqual(remoteWrites, 1, 'Idempotent replay must not re-run remote write');
  const aCards = storage.getDrillScorecardsMap({ storage: mem, user: { id: 'user-A' }, instrumentId: 'ukulele' });
  assert.strictEqual(aCards['u0-1'].attempt_count, 2, 'Attempt count must not inflate on retry');
});

test('WP-C3: Conflict rules preserve stronger account state, server_verified provenance, and malformed legacy safety', async () => {
  const mem = createMemoryStorage();
  // Malformed legacy JSON in guitar scorecards should not crash capture
  mem.setItem('qcoach_u_guest_guitar_drill_scorecards_v2', '{broken-json');
  mem.setItem('qcoach_u_guest_drill_scorecards_v2', JSON.stringify({
    'd-verified': { drill_id: 'd-verified', best_score: 100, passed: true, attempt_count: 9, verification_status: 'client_reported' },
    'd-overlap': { drill_id: 'd-overlap', best_score: 91, passed: true, attempt_count: 3, verification_status: 'client_reported' },
    'd-guest-only': { drill_id: 'd-guest-only', best_score: 77, passed: false, attempt_count: 1, verification_status: 'client_reported' }
  }));

  const snap = progressMigration.captureGuestSnapshot({ storage: mem });
  assert(snap.warnings.length >= 1, 'Malformed JSON should be recorded in warnings');

  const destAccountState = {
    account: { streak: { count: 10, lastDate: '2026-12-01' }, activeInstrument: 'piano', skillLevel: 'intermediate', setlist: null },
    instruments: {
      ukulele: {
        instrument: 'ukulele',
        scorecards: {
          'd-verified': { drill_id: 'd-verified', best_score: 88, passed: true, attempt_count: 1, verification_status: 'server_verified' },
          'd-overlap': { drill_id: 'd-overlap', best_score: 80, passed: false, attempt_count: 4, verification_status: 'client_reported' }
        },
        songProgress: {}, proficiency: {}, chordHistory: {}, todayDate: '2026-12-01', todayLessons: 5, chordRushBest: 22, dailyPlans: {}, lastActivity: null
      }
    }
  };

  const plan = progressMigration.planGuestToAccountMerge({
    guestSnapshot: snap,
    accountState: destAccountState,
    targetUserId: 'user-strong'
  });

  assert.strictEqual(plan.mode, 'merge_both');
  const ukeCards = plan.merged.instruments.ukulele.scorecards;
  // server_verified MUST remain untouched (88, server_verified) — NOT overwritten by guest 100
  assert.strictEqual(ukeCards['d-verified'].verification_status, 'server_verified');
  assert.strictEqual(ukeCards['d-verified'].best_score, 88);
  // client_reported overlap takes max score (91), passed union (true), max attempts (4, not 4+3=7), and stays client_reported
  assert.strictEqual(ukeCards['d-overlap'].best_score, 91);
  assert.strictEqual(ukeCards['d-overlap'].passed, true);
  assert.strictEqual(ukeCards['d-overlap'].attempt_count, 4);
  assert.strictEqual(ukeCards['d-overlap'].verification_status, 'client_reported');
  // guest-only preserved and stays client_reported
  assert.strictEqual(ukeCards['d-guest-only'].best_score, 77);
  assert.strictEqual(ukeCards['d-guest-only'].verification_status, 'client_reported');
  // Destination stronger account instrument & streak preserved
  assert.strictEqual(plan.merged.account.activeInstrument, 'piano');
  assert.strictEqual(plan.merged.account.streak.count, 10);
});

test('WP-C4: Declining merge preserves guest snapshot; Account A -> Sign Out -> Account B has zero leakage', async () => {
  const mem = createMemoryStorage();
  mem.setItem('qcoach_u_guest_piano_drill_scorecards_v2', JSON.stringify({
    'p-1': { drill_id: 'p-1', best_score: 84, passed: true, attempt_count: 1, verification_status: 'client_reported' }
  }));

  const snap = progressMigration.captureGuestSnapshot({ storage: mem });
  const dec = await progressMigration.executeGuestMigration({
    targetUserId: 'account-A',
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'decline'
  });
  assert.strictEqual(dec.ok, true);
  assert.strictEqual(dec.status, 'declined');
  assert.strictEqual(dec.guestSnapshotPreserved, true);
  assert(progressMigration.getSavedGuestSnapshot({ storage: mem }), 'Declining must preserve guest snapshot');

  // Now merge into Account A
  const mergeA = await progressMigration.executeGuestMigration({
    targetUserId: 'account-A',
    guestSnapshot: snap,
    storage: mem,
    userDecision: 'merge',
    remoteWriter: async () => ({ ok: true, verified: true })
  });
  assert.strictEqual(mergeA.ok, true);

  // Verify Account B has zero keys or progress from Account A
  const bCards = storage.getDrillScorecardsMap({ storage: mem, user: { id: 'account-B' }, instrumentId: 'piano' });
  assert.deepStrictEqual(bCards, {});
  const aKeys = progressMigration.listKeysForScope('account-A', mem);
  const bKeys = progressMigration.listKeysForScope('account-B', mem);
  assert(aKeys.length > 0);
  assert.strictEqual(bKeys.length, 0);
});

// --- WORK PACKAGE D: PLAN CATALOGUE ---

test('WP-D1: Plan catalogue exposes only Free active/visible with integer minor units; pro is disabled placeholder', () => {
  const cat = planCatalogue.getCatalogue();
  assert.strictEqual(contracts.validatePlanCatalogue(cat).valid, true);
  assert.strictEqual(planCatalogue.isPaidCheckoutConfigured(), false);

  const visible = planCatalogue.getVisiblePlans();
  assert.strictEqual(visible.length, 1);
  assert.strictEqual(visible[0].id, 'free');
  assert.strictEqual(visible[0].priceMinorUnits, 0);
  assert.strictEqual(Number.isInteger(visible[0].priceMinorUnits), true);

  const pro = planCatalogue.getPlanById('pro');
  assert(pro, 'pro placeholder should exist in configurable catalogue');
  assert.strictEqual(pro.active, false);
  assert.strictEqual(pro.visible, false);
  assert.strictEqual(pro.checkoutEnabled, false);
  assert.strictEqual(pro.priceMinorUnits, null);
});

// --- WORK PACKAGE E: SECURE SERVER-AUTHORITATIVE ENTITLEMENTS ---

test('WP-E1: Entitlements fail closed on tampering, offline, expired, canceled, mismatched userId, and unauthenticated', async () => {
  entitlements.resetEntitlementState();
  // Guest gets free core capabilities only; paid capability is default-deny
  assert.strictEqual(entitlements.hasCapability('core.six_instruments', { user: null }), true);
  assert.strictEqual(entitlements.hasCapability('pro.future_feature', { user: null }), false);

  const userA = { id: 'user-A' };
  const userB = { id: 'user-B' };

  // Forged client source rejected
  const forged = await entitlements.resolveEntitlementsFromServer({
    user: userA,
    fetchRemote: async () => ({ source: 'client', userId: 'user-A', planId: 'pro', status: 'active', capabilities: ['pro.future_feature'] })
  });
  assert.strictEqual(forged.source, 'fail_closed_default');
  assert.strictEqual(entitlements.hasCapability('pro.future_feature', { user: userA }), false);

  // Mismatched userId rejected
  const mismatch = await entitlements.resolveEntitlementsFromServer({
    user: userA,
    fetchRemote: async () => ({ source: 'server', userId: 'user-B', planId: 'pro', status: 'active', capabilities: ['pro.future_feature'] })
  });
  assert.strictEqual(mismatch.failClosedReason, 'user_id_mismatch');
  assert.strictEqual(entitlements.hasCapability('pro.future_feature', { user: userA }), false);

  // Expired server subscription fails closed
  const expired = await entitlements.resolveEntitlementsFromServer({
    user: userA,
    nowMs: Date.parse('2026-12-01T12:00:00Z'),
    fetchRemote: async () => ({
      source: 'server',
      userId: 'user-A',
      planId: 'pro',
      status: 'active',
      capabilities: ['pro.future_feature'],
      expiresAt: '2026-11-30T23:59:59Z'
    })
  });
  assert.strictEqual(expired.failClosedReason, 'subscription_expired');
  assert.strictEqual(entitlements.hasCapability('pro.future_feature', { user: userA }), false);

  // Canceled subscription fails closed
  const canceled = await entitlements.resolveEntitlementsFromServer({
    user: userA,
    fetchRemote: async () => ({ source: 'server', userId: 'user-A', planId: 'pro', status: 'canceled', capabilities: ['pro.future_feature'] })
  });
  assert.strictEqual(canceled.failClosedReason, 'status_canceled');

  // Valid server response grants capability ONLY for userA while online; userB and offline still denied
  const valid = await entitlements.resolveEntitlementsFromServer({
    user: userA,
    nowMs: Date.parse('2026-12-01T12:00:00Z'),
    fetchRemote: async () => ({
      source: 'server',
      userId: 'user-A',
      planId: 'pro',
      status: 'active',
      capabilities: ['pro.future_feature'],
      expiresAt: '2027-01-01T00:00:00Z'
    })
  });
  assert.strictEqual(valid.source, 'server');
  assert.strictEqual(contracts.validateEntitlementSnapshot(valid).valid, true);
  assert.strictEqual(entitlements.hasCapability('pro.future_feature', { user: userA, nowMs: Date.parse('2026-12-01T12:00:00Z') }), true);
  assert.strictEqual(entitlements.hasCapability('pro.future_feature', { user: userB, nowMs: Date.parse('2026-12-01T12:00:00Z') }), false);
  assert.strictEqual(entitlements.hasCapability('pro.future_feature', { user: userA, navigator: { onLine: false } }), false);

  // Sign-out reset clears volatile state
  entitlements.resetEntitlementState();
  assert.strictEqual(entitlements.hasCapability('pro.future_feature', { user: userA }), false);
});

// --- WORK PACKAGE F: BILLING BOUNDARY (DISABLED) ---

test('WP-F1: Disabled mock billing adapter cannot charge, verify live webhooks, or grant entitlements', async () => {
  const adapter = billingBoundary.getBillingProvider({ liveBillingRequested: true });
  assert.strictEqual(billingBoundary.validateBillingAdapter(adapter).valid, true);
  assert.strictEqual(adapter.mode, 'disabled_mock');
  assert.strictEqual(adapter.liveChargesAllowed, false);
  assert.strictEqual(adapter.checkoutEnabled, false);

  const checkout = await adapter.createCheckoutSession({ planId: 'pro' });
  assert.strictEqual(checkout.ok, false);
  assert.strictEqual(checkout.code, 'BILLING_DISABLED');
  assert.strictEqual(checkout.chargeable, false);
  assert.strictEqual(checkout.grantsEntitlement, false);

  const wh = await adapter.verifyWebhookSignature('{}', 'sig', '123');
  assert.strictEqual(wh.verified, false);
  assert.strictEqual(wh.code, 'WEBHOOK_DISABLED');

  const sub = await adapter.getSubscriptionStatus('sub_123');
  assert.strictEqual(sub.ok, false);
  assert.strictEqual(sub.status, 'none');

  const cancel = await adapter.cancelSubscription('sub_123');
  assert.strictEqual(cancel.ok, false);
  assert.strictEqual(cancel.canceled, false);
});

// --- PWA, VERSIONING & STATIC SQL / EDGE FUNCTION VERIFICATION ---

test('M2-INFRA: Version 7.2.4-m2.3 (M2.3), sw.js precaches all 27 modules, and SQL/Edge Function source invariants hold', () => {
  assert.strictEqual(config.APP_META.version, '7.3.2.2-m3.2.1.2');
  assert.strictEqual(config.APP_META.milestone, 'M3.2.1.2');
  assert(swSource.includes("CACHE_NAME = 'qcoach-studio-v7-3-2-2-m3-2-1-2'"), 'sw.js CACHE_NAME must be bumped to v7-3-2-m3-2-1');

  const localScripts = Array.from(html.matchAll(/<script\s+src="(\.\/src\/[^"]+)"/gi)).map((m) => m[1]);
  assert.strictEqual(localScripts.length, 33, `Expected 33 local modules in index.html, found ${localScripts.length}`);
  for (const s of localScripts) {
    assert(swSource.includes(`'${s}'`), `sw.js CORE_ASSETS missing ${s}`);
  }

  // Static SQL checks (source-only; not executed against production)
  assert(m2Sql.includes('song_progress_instrument_check'), 'M2 SQL missing 6-instrument song_progress check');
  assert(m2Sql.includes('unique (user_id, instrument, song_norm_key)'), 'M2 SQL missing composite song_progress unique key');
  assert(m2Sql.includes('create table if not exists public.instrument_learning_states'), 'M2 SQL missing instrument_learning_states');
  assert(m2Sql.includes('create table if not exists public.subscription_plans'), 'M2 SQL missing subscription_plans');
  assert(m2Sql.includes('create table if not exists public.user_subscriptions'), 'M2 SQL missing user_subscriptions');
  assert(m2Sql.includes('create or replace function public.get_my_entitlements()'), 'M2 SQL missing get_my_entitlements()');
  assert(m2Sql.includes("set search_path = ''"), 'get_my_entitlements() must pin search_path');
  assert(m2Sql.includes('revoke all on public.user_subscriptions from public, anon, authenticated;'), 'user_subscriptions must revoke client writes');
  assert(m2Sql.includes('grant select on public.user_subscriptions to authenticated;'), 'user_subscriptions must allow select only to authenticated');
  assert(m2Pgtap.includes('select plan(27);'), 'M2 pgTAP suite should declare 22 assertions');

  // Edge Function checks (source-only; zero secrets)
  assert(m2EdgeFn.includes("Deno.env.get('SUPABASE_URL')"), 'Edge function must read SUPABASE_URL from env');
  assert(m2EdgeFn.includes("supabase.rpc('get_my_entitlements')"), 'Edge function must delegate to get_my_entitlements()');
  assert(!/sb_secret_|sk_live_|rzp_live_secret/i.test(m2EdgeFn), 'Edge function must contain zero secrets');
});

(async () => {
  try {
    for (const t of tests) {
      await t.fn();
      passed++;
      console.log(`  ✓ ${t.name}`);
    }
    console.log(`\nALL ${passed}/${passed} M2 UX, MIGRATION & ENTITLEMENTS TESTS PASSED!`);
  } catch (err) {
    console.error('M2 TEST FAILURE:', err);
    process.exit(1);
  }
})();
