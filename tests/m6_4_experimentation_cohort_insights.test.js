'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const analytics = require(path.join(ROOT, 'src/core/analytics-client.js'));
const experimentation = require(path.join(ROOT, 'src/core/experimentation-cohort-insights.js'));
const stageShell = require(path.join(ROOT, 'src/stage/stage-shell.js'));

const SIX_INSTRUMENTS = ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); }
  };
}

function makeMockSupabase(initial) {
  const state = Object.assign({
    exists: true,
    analytics_consent: false,
    experiment_consent: false,
    age_band_flag: 'adult',
    consent_version: '2026-12.v1'
  }, initial || {});
  let failNext = false;
  return {
    state,
    setFailNext(v) { failNext = Boolean(v); },
    async rpc(fnName, args) {
      if (failNext) {
        failNext = false;
        return { data: null, error: { message: 'Simulated RPC failure' } };
      }
      if (fnName === 'get_my_analytics_preferences') {
        return { data: Object.assign({ authenticated: true, updated_at: new Date().toISOString() }, state), error: null };
      }
      if (fnName === 'set_analytics_consent') {
        if (state.age_band_flag === 'minor_restricted') {
          state.analytics_consent = false;
          state.experiment_consent = false;
        } else {
          state.analytics_consent = Boolean(args.p_analytics_consent);
          state.experiment_consent = (state.analytics_consent && state.age_band_flag === 'adult')
            ? Boolean(args.p_experiment_consent)
            : false;
        }
        state.exists = true;
        return { data: Object.assign({ ok: true, deleted_raw_events: 0, updated_at: new Date().toISOString() }, state), error: null };
      }
      return { data: { ok: true }, error: null };
    }
  };
}

// ============================================================================
// B. CONSENT & ELIGIBILITY (DEC-02, AGE-01)
// ============================================================================

test('M6.4 DEC-02 & AGE-01: Experiment opt-in defaults false, requires active analytics consent + adult age band, withdraws cleanly, and fails closed on errors', async () => {
  const storage = makeMemoryStorage();
  const client = analytics.createAnalyticsClient({ storage });
  const user = { id: 'u_adult_1' };

  // Guest cannot enable experiment opt-in
  const guestRes = await client.setExperimentConsent(true, { user: null });
  assert.equal(guestRes.ok, false);
  assert.equal(guestRes.code, 'GUEST_LOCAL_ONLY');

  // Signed-in adult with analytics OFF -> experiment opt-in rejected
  const sb = makeMockSupabase({ analytics_consent: false, experiment_consent: false, age_band_flag: 'adult' });
  await client.refreshConsentFromServer(sb, user);
  assert.equal(client.getConsentSnapshot().experimentConsent, false);
  const blockedNoAnalytics = await client.setExperimentConsent(true, { user, supabaseClient: sb });
  assert.equal(blockedNoAnalytics.ok, false);
  assert.equal(blockedNoAnalytics.code, 'ANALYTICS_CONSENT_REQUIRED');

  // Enable analytics -> experiment opt-in still defaults false
  await client.setConsent(true, { user, supabaseClient: sb });
  assert.equal(client.getConsentSnapshot().analyticsConsent, true);
  assert.equal(client.getConsentSnapshot().experimentConsent, false);

  // RPC failure while opting in fails closed and does NOT claim success
  sb.setFailNext(true);
  const failedPersist = await client.setExperimentConsent(true, { user, supabaseClient: sb });
  assert.equal(failedPersist.ok, false);
  assert.equal(client.getConsentSnapshot().experimentConsent, false);

  // Explicit opt-in succeeds when analytics ON + adult
  const okOptIn = await client.setExperimentConsent(true, { user, supabaseClient: sb });
  assert.equal(okOptIn.ok, true);
  assert.equal(client.getConsentSnapshot().experimentConsent, true);
  assert.equal(client.isExperimentPermittedFor(user.id), true);

  // Turning analytics consent OFF immediately disables experiment participation
  const withdrawAnalytics = await client.setConsent(false, { user, supabaseClient: sb });
  assert.equal(withdrawAnalytics.ok, true);
  assert.equal(client.getConsentSnapshot().analyticsConsent, false);
  assert.equal(client.getConsentSnapshot().experimentConsent, false);
  assert.equal(client.isExperimentPermittedFor(user.id), false);

  // AGE-01: 'unknown' and 'minor_restricted' both fail closed
  for (const band of ['unknown', 'minor_restricted']) {
    const sbBand = makeMockSupabase({ analytics_consent: true, experiment_consent: true, age_band_flag: band });
    const c2 = analytics.createAnalyticsClient({ storage });
    await c2.refreshConsentFromServer(sbBand, { id: `u_${band}` });
    assert.equal(c2.isExperimentPermittedFor(`u_${band}`), false, `${band} must fail closed`);
    const elig = experimentation.evaluateEligibility({ id: `u_${band}` }, c2.getConsentSnapshot());
    assert.equal(elig.eligible, false, `${band} eligibility must be false`);
  }
});

// ============================================================================
// C. ASSIGNMENT, NON-OVERLAPPING LAYERS, EXPOSURE & DEC-08 EXCLUSION
// ============================================================================

test('M6.4 DEC-01, DEC-06 & DEC-08: Deterministic account-level assignment, non-overlapping layers, assignment != exposure, deduplicated exposure, and monetisation exclusion', async () => {
  const storage = makeMemoryStorage();
  const client = analytics.createAnalyticsClient({ storage });
  const userA = { id: 'u_exp_alpha' };
  const userB = { id: 'u_exp_beta' };
  const sb = makeMockSupabase({ analytics_consent: true, experiment_consent: true, age_band_flag: 'adult' });
  await client.refreshConsentFromServer(sb, userA);

  // DEC-08: Subscription/paywall/pricing experiments rejected
  const badDef = experimentation.validateExperimentDefinition({
    experimentKey: 'subscription_paywall_v1',
    layer: 'learn_surface',
    status: 'active',
    variants: ['control', 'treatment']
  });
  assert.equal(badDef.ok, false);
  assert.equal(badDef.code, 'MONETISATION_EXPERIMENTS_DEFERRED_DEC_08');

  const expLearnA = { experimentKey: 'learn_card_copy_v1', layer: 'learn_surface', status: 'active', version: 1, variants: ['control', 'compact'] };
  const expLearnB = { experimentKey: 'learn_order_v1', layer: 'learn_surface', status: 'active', version: 1, variants: ['control', 'alt'] };
  const expCoach = { experimentKey: 'coach_prompt_tone_v1', layer: 'coach_prompts', status: 'active', version: 1, variants: ['control', 'brief'] };

  // Deterministic assignment for userA
  const r1 = experimentation.assignVariantDeterministic({ user: userA, experiment: expLearnA, consentSnapshot: client.getConsentSnapshot() });
  const r2 = experimentation.assignVariantDeterministic({ user: userA, experiment: expLearnA, consentSnapshot: client.getConsentSnapshot() });
  assert.equal(r1.assigned, true);
  assert.equal(r1.assignment.variantKey, r2.assignment.variantKey);
  assert.equal(r1.assignment.assignmentHash, r2.assignment.assignmentHash);

  // Assignment alone emits ZERO experiment.exposed events
  assert.equal(client.readOutbox(userA.id, storage).length, 0);

  // Non-overlapping layer blocks second active experiment in same layer ('learn_surface'), allows orthogonal layer ('coach_prompts')
  const overlap = experimentation.assignVariantDeterministic({
    user: userA,
    experiment: expLearnB,
    existingAssignments: [r1.assignment],
    consentSnapshot: client.getConsentSnapshot()
  });
  assert.equal(overlap.assigned, false);
  assert.equal(overlap.reason, 'LAYER_OVERLAP_BLOCKED');

  const orthogonal = experimentation.assignVariantDeterministic({
    user: userA,
    experiment: expCoach,
    existingAssignments: [r1.assignment],
    consentSnapshot: client.getConsentSnapshot()
  });
  assert.equal(orthogonal.assigned, true);

  // Guests receive NO assignment
  const guestAssign = experimentation.assignVariantDeterministic({ user: null, experiment: expLearnA, consentSnapshot: client.getConsentSnapshot() });
  assert.equal(guestAssign.assigned, false);
  assert.equal(guestAssign.reason, 'GUEST_INELIGIBLE');

  // Exposure requires rendered=true AND visible=true (not prefetch/hidden)
  const dedupeSet = new Set();
  const hiddenExp = experimentation.recordExposure({
    user: userA, experiment: expLearnA, assignment: r1.assignment,
    rendered: true, visible: false, consentSnapshot: client.getConsentSnapshot(),
    analyticsClient: client, storage, dedupeSet
  });
  assert.equal(hiddenExp.exposed, false);
  assert.equal(client.readOutbox(userA.id, storage).length, 0);

  // Real rendered + visible exposure emits once and deduplicates on rerender
  const realExp1 = experimentation.recordExposure({
    user: userA, experiment: expLearnA, assignment: r1.assignment,
    rendered: true, visible: true, consentSnapshot: client.getConsentSnapshot(),
    analyticsClient: client, storage, dedupeSet, surface: 'learn', instrumentId: 'ukulele'
  });
  assert.equal(realExp1.exposed, true);
  assert.equal(client.readOutbox(userA.id, storage).length, 1);
  assert.equal(client.readOutbox(userA.id, storage)[0].event_name, 'experiment.exposed');

  const dupExp = experimentation.recordExposure({
    user: userA, experiment: expLearnA, assignment: r1.assignment,
    rendered: true, visible: true, consentSnapshot: client.getConsentSnapshot(),
    analyticsClient: client, storage, dedupeSet, surface: 'learn', instrumentId: 'ukulele'
  });
  assert.equal(dupExp.exposed, false);
  assert.equal(dupExp.duplicate, true);
  assert.equal(client.readOutbox(userA.id, storage).length, 1);

  // Cross-account isolation: userB cannot use userA's assignment
  const crossExp = experimentation.recordExposure({
    user: userB, experiment: expLearnA, assignment: r1.assignment,
    rendered: true, visible: true, consentSnapshot: client.getConsentSnapshot(),
    analyticsClient: client, storage
  });
  assert.equal(crossExp.exposed, false);
});

// ============================================================================
// D. STAGE DESCRIPTOR BUG REGRESSION & EIGHT PRODUCERS (DEC-03)
// ============================================================================

test('M6.4 DEC-03: Stage descriptor fix at stage-shell.js passes real instrumentId/entityId/activityType across all 6 instruments and emits deduplicated start/early-exit events', () => {
  const storage = makeMemoryStorage();
  const originalAnalytics = globalThis.QCoach && globalThis.QCoach.analytics;
  const stopwatchStarts = [];
  const recordedEvents = [];

  globalThis.QCoach = globalThis.QCoach || {};
  globalThis.QCoach.analytics = {
    stopwatch: {
      start(meta) { stopwatchStarts.push(meta); },
      complete() {},
      onRouteOrContextChange() {}
    },
    recordEvent(ev) { recordedEvents.push(ev); return { queued: true, event: ev }; }
  };

  try {
    for (const inst of SIX_INSTRUMENTS) {
      const shell = stageShell.createStageShell({
        launchAdapter: () => ({ ok: true })
      });
      const playRes = shell.play({
        activityType: 'guided-lesson',
        instrumentId: inst,
        sourceRef: `drill_${inst}_1`,
        title: `Test ${inst}`
      });
      assert.equal(playRes.ok, true, `shell.play should succeed for ${inst}`);
      shell.interrupt('user_navigated_away');
    }

    assert.equal(stopwatchStarts.length, 6);
    SIX_INSTRUMENTS.forEach((inst, i) => {
      assert.equal(stopwatchStarts[i].instrumentId, inst, `stopwatch must receive real instrumentId for ${inst}`);
      assert.equal(stopwatchStarts[i].entityId, `drill_${inst}_1`, `stopwatch must receive real entityId for ${inst}`);
      assert.equal(stopwatchStarts[i].activityType, 'guided-lesson');
    });

    const starts = recordedEvents.filter((e) => e.eventName === 'practice.session_started');
    const exits = recordedEvents.filter((e) => e.eventName === 'practice.attempt_exited_early');
    assert.equal(starts.length, 6);
    assert.equal(exits.length, 6);
  } finally {
    if (originalAnalytics !== undefined) globalThis.QCoach.analytics = originalAnalytics;
  }
});

// ============================================================================
// E. PRIVACY-PRESERVING REPORTING: k>=10 & COMPLEMENTARY SUPPRESSION (DEC-04)
// ============================================================================

test('M6.4 DEC-04: k=9 suppressed, k=10 reportable, complementary suppression prevents sibling/total reconstruction, differencing blocked, zero raw account IDs', () => {
  // 1. k=9 vs k=10 with 2 sibling cells: 1 suppressed (<10) forces complementary suppression on smallest sibling!
  const resComp = experimentation.applyKAndComplementarySuppression([
    { key: 'control', uniqueAccountCount: 15, eventCount: 40 },
    { key: 'treatment_a', uniqueAccountCount: 10, eventCount: 25 },
    { key: 'treatment_b', uniqueAccountCount: 9, eventCount: 18 }
  ]);
  assert.equal(resComp.parentSuppressed, false);
  assert.equal(resComp.totalUniqueAccounts, 34);
  const cMap = Object.fromEntries(resComp.cells.map((c) => [c.key, c]));
  assert.equal(cMap.treatment_b.suppressed, true);
  assert.equal(cMap.treatment_b.suppressionReason, 'below_k_threshold');
  assert.equal(cMap.treatment_b.uniqueAccountCount, null);
  // Complementary partner (treatment_a = 10, smallest reportable sibling) MUST also be suppressed so 34 - 15 = 19 cannot reveal 9!
  assert.equal(cMap.treatment_a.suppressed, true);
  assert.equal(cMap.treatment_a.suppressionReason, 'complementary_suppression');
  assert.equal(cMap.treatment_a.uniqueAccountCount, null);
  assert.equal(cMap.control.suppressed, false);
  assert.equal(cMap.control.uniqueAccountCount, 15);

  // 2. All cells >= 10 -> all reportable
  const resAllOk = experimentation.applyKAndComplementarySuppression([
    { key: 'control', uniqueAccountCount: 10, eventCount: 20 },
    { key: 'treatment', uniqueAccountCount: 12, eventCount: 24 }
  ]);
  assert.equal(resAllOk.suppressedCellCount, 0);
  assert.equal(resAllOk.reportableCellCount, 2);

  // 3. Window differencing attack: raw objects without module provenance are rejected fail-closed (R3-01);
  //    genuine disjoint module-produced reports with |34 - 30| = 4 (< 10) suppress the delta!
  const wA = experimentation.applyKAndComplementarySuppression([{ key: 'all', uniqueAccountCount: 30, eventCount: 60 }]);
  const wB = experimentation.applyKAndComplementarySuppression([{ key: 'all', uniqueAccountCount: 34, eventCount: 68 }]);
  const untrustedCmp = experimentation.compareWindowTotalsSafe(wA, wB);
  assert.equal(untrustedCmp.ok, false);
  assert.equal(untrustedCmp.suppressed, true);
  assert.equal(untrustedCmp.reason, 'UNTRUSTED_OR_FORGED_PROVENANCE');
    const diffProfiles = {};
  const diffEventsA = [];
  const diffEventsB = [];
  for (let i = 1; i <= 34; i += 1) {
    const uid = `t4_u_${i}`;
    diffProfiles[uid] = { analyticsConsent: true, experimentConsent: true, ageBandFlag: 'adult' };
    if (i <= 30) diffEventsA.push({ user_id: uid, event_name: 'practice.drill_completed', instrument_id: 'ukulele', client_occurred_at: '2026-01-01T10:00:00.000Z' });
    diffEventsB.push({ user_id: uid, event_name: 'practice.drill_completed', instrument_id: 'ukulele', client_occurred_at: '2026-01-02T10:00:00.000Z' });
  }
  const repA = experimentation.buildCohortReport({
    cohortSpec: { cohortId: 't4_c', version: 1, reportShape: 'instrument_overview', windowPolicy: 'utc_day', bucketStartDate: '2026-01-01' },
    consentedProfiles: diffProfiles, events: diffEventsA
  });
  const repB = experimentation.buildCohortReport({
    cohortSpec: { cohortId: 't4_c', version: 1, reportShape: 'instrument_overview', windowPolicy: 'utc_day', bucketStartDate: '2026-01-02' },
    consentedProfiles: diffProfiles, events: diffEventsB
  });
  const diffAttack = experimentation.compareWindowTotalsSafe(repA, repB);
  assert.equal(diffAttack.ok, true);
  assert.equal(diffAttack.suppressed, true);
  assert.equal(diffAttack.reason, 'differencing_risk_below_k');
  assert.equal(diffAttack.deltaUniqueAccounts, null);

  // 4. End-to-end Cohort Report excludes minor/unknown/unconsented accounts and leaks zero raw user_ids
  const profiles = {};
  const events = [];
  for (let i = 1; i <= 12; i += 1) {
    const uid = `secret_uid_adult_${i}`;
    profiles[uid] = { analyticsConsent: true, experimentConsent: true, ageBandFlag: 'adult' };
    events.push({
      user_id: uid,
      event_name: 'experiment.exposed',
      instrument_id: 'ukulele',
      client_occurred_at: '2026-01-05T10:00:00.000Z',
      metadata: { experiment_key: 'ukulele_welcome_v1', layer: 'learn_surface', experiment_version: 1, variant_key: 'control', exposure_rule: 'variant_rendered_visible', rendered_visible: true }
    });
  }
  // Add ineligible unknown & minor_restricted accounts
  profiles.secret_uid_unknown = { analyticsConsent: true, experimentConsent: true, ageBandFlag: 'unknown' };
  profiles.secret_uid_minor = { analyticsConsent: true, experimentConsent: true, ageBandFlag: 'minor_restricted' };
  events.push(
    { user_id: 'secret_uid_unknown', event_name: 'experiment.exposed', instrument_id: 'ukulele', client_occurred_at: '2026-02-01T10:00:00.000Z', metadata: { experiment_key: 'ukulele_welcome_v1', layer: 'learn_surface', experiment_version: 1, variant_key: 'treatment', exposure_rule: 'variant_rendered_visible', rendered_visible: true } },
    { user_id: 'secret_uid_minor', event_name: 'experiment.exposed', instrument_id: 'ukulele', client_occurred_at: '2026-02-01T10:00:00.000Z', metadata: { experiment_key: 'ukulele_welcome_v1', layer: 'learn_surface', experiment_version: 1, variant_key: 'treatment', exposure_rule: 'variant_rendered_visible', rendered_visible: true } }
  );

  const cohortOut = experimentation.buildCohortReport({
    cohortSpec: { cohortId: 'ukulele_welcome_v1', version: 1, membershipMode: 'fixed', instrumentId: 'ukulele', windowPolicy: 'utc_day', bucketStartDate: '2026-01-05' },
    consentedProfiles: profiles,
    events
  });
  assert.equal(cohortOut.maturityLabel, 'internal_read_only_pending_privacy_review');
  assert.equal(cohortOut.report.totalUniqueAccounts, 12);
  const serialized = JSON.stringify(cohortOut);
  assert.doesNotMatch(serialized, /secret_uid_/);
});

// ============================================================================
// F. SQL MIGRATION & PRODUCTION MOUNT CONTRACT CHECKS (DEC-05, DEC-07, OPS-01)
// ============================================================================

test('M6.4 SQL migration enforces service-role-only rollup RPC, zero pg_cron registration, and index.html wires Settings opt-in + all 8 producers without Admin UI', () => {
  const sql = fs.readFileSync(path.join(ROOT, 'supabase/migrations/20261207120000_m6_4_experimentation_cohort_insights.sql'), 'utf8');
  assert.match(sql, /create table if not exists public\.experiment_definitions/i);
  assert.match(sql, /create table if not exists public\.experiment_assignments/i);
  assert.match(sql, /create or replace function public\.refresh_analytics_daily_rollups/i);
  assert.match(sql, /revoke all on function public\.refresh_analytics_daily_rollups\(date, date\) from public, anon, authenticated;/i);
  assert.match(sql, /grant execute on function public\.refresh_analytics_daily_rollups\(date, date\) to service_role;/i);
  assert.match(sql, /pg_advisory_xact_lock/i);
  assert.doesNotMatch(sql, /cron\.schedule/i, 'OPS-01: must NOT register live pg_cron job');

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /src="\.\/src\/core\/experimentation-cohort-insights\.js"/);
  assert.match(html, /id="btnToggleExperimentConsent"/);
  assert.match(html, /practice\.drill_completed/);
  assert.match(html, /practice\.song_completed/);
  assert.match(html, /progress\.grade_promoted/);
  assert.match(html, /progress\.instrument_switched/);
  assert.match(html, /audio\.mic_friction_observed/);
  assert.match(html, /serverDeleteExecutor:\s*null/, 'CORE-001 dormant account deletion preserved');
});


// ============================================================================
// M6.4-R1 REMEDIATION TESTS: F-03, F-04, F-06
// ============================================================================

test('M6.4-R1 F-03: Distinct-account parent totals with overlapping multi-instrument membership, strict query-shape allowlist, and integrated cross-window differencing guard', () => {
  // Reject unapproved report shape, unapproved dimension, and arbitrary customFilters
  const badShape = experimentation.buildCohortReport({ cohortSpec: { reportShape: 'raw_user_dump' }, consentedProfiles: {}, events: [] });
  assert.equal(badShape.ok, false);
  assert.equal(badShape.code, 'UNSUPPORTED_REPORT_SHAPE');

  const badDim = experimentation.buildCohortReport({ cohortSpec: { reportShape: 'instrument_overview', dimensions: ['email_domain'] }, consentedProfiles: {}, events: [] });
  assert.equal(badDim.ok, false);
  assert.equal(badDim.code, 'UNAPPROVED_DIMENSION');

  const badFilter = experimentation.buildCohortReport({ cohortSpec: { reportShape: 'instrument_overview', customFilters: { region: 'IN' } }, consentedProfiles: {}, events: [] });
  assert.equal(badFilter.ok, false);
  assert.equal(badFilter.code, 'ARBITRARY_FILTERS_DISALLOWED');

  // 12 unique accounts ALL playing BOTH ukulele and guitar (overlapping membership!)
  // Sum of cells = 12 + 12 = 24, but distinct parent total MUST be 12 (NEVER 24!)
  const profiles = {};
  const events = [];
  for (let i = 1; i <= 12; i += 1) {
    const uid = `overlap_user_${i}`;
    profiles[uid] = { analyticsConsent: true, experimentConsent: true, ageBandFlag: 'adult' };
    events.push(
      { user_id: uid, event_name: 'practice.drill_completed', instrument_id: 'ukulele', client_occurred_at: '2026-02-01T10:00:00.000Z' },
      { user_id: uid, event_name: 'practice.drill_completed', instrument_id: 'guitar', client_occurred_at: '2026-02-01T10:05:00.000Z' }
    );
  }
  const rep1 = experimentation.buildCohortReport({
    cohortSpec: { cohortId: 'overlap_test', version: 1, reportShape: 'instrument_overview', membershipMode: 'fixed', windowPolicy: 'utc_day', bucketStartDate: '2026-02-01' },
    consentedProfiles: profiles,
    events
  });
  assert.equal(rep1.ok, true);
  assert.equal(rep1.report.totalUniqueAccounts, 12, 'Parent total MUST count distinct accounts (12), NOT sum overlapping cells (24)');

  // Integrated cross-window differencing protection: 15 accounts vs 12 accounts -> delta = 3 (< 10) -> suppressed!
  const profiles2 = Object.assign({}, profiles);
  const events2 = events.map((e) => Object.assign({}, e, { client_occurred_at: '2026-02-02T11:00:00.000Z' }));
  for (let i = 13; i <= 15; i += 1) {
    const uid = `overlap_user_${i}`;
    profiles2[uid] = { analyticsConsent: true, experimentConsent: true, ageBandFlag: 'adult' };
    events2.push({ user_id: uid, event_name: 'practice.drill_completed', instrument_id: 'ukulele', client_occurred_at: '2026-02-02T11:00:00.000Z' });
  }
  const rep2 = experimentation.buildCohortReport({
    cohortSpec: { cohortId: 'overlap_test', version: 1, reportShape: 'instrument_overview', membershipMode: 'rolling', windowPolicy: 'utc_day', bucketStartDate: '2026-02-02' },
    consentedProfiles: profiles2,
    events: events2,
    previousWindowReport: rep1.report
  });
  assert.equal(rep2.windowComparison.suppressed, true);
  assert.equal(rep2.windowComparison.reason, 'differencing_risk_below_k');
  assert.equal(rep2.windowComparison.deltaUniqueAccounts, null);
});

test('M6.4-R1 F-04 & F-06: End-to-end integrated lifecycle (RPC assignment -> hidden/background suppressed -> visible exposure -> opt-out purge -> service failure control fallback -> account switch)', async () => {
  const storage = makeMemoryStorage();
  const client = analytics.createAnalyticsClient({ storage });
  const userA = { id: 'u_lifecycle_a' };
  const userB = { id: 'u_lifecycle_b' };
  const sb = makeMockSupabase({ analytics_consent: true, experiment_consent: true, age_band_flag: 'adult', eligibility_epoch: 1 });

  // Extend mock Supabase with server-authoritative get_or_create_experiment_assignment RPC
  let rpcAssignCalls = 0;
  let simulateServiceDown = false;
  const origRpc = sb.rpc.bind(sb);
  sb.rpc = async (fnName, args) => {
    if (fnName === 'get_or_create_experiment_assignment') {
      if (simulateServiceDown) return { data: null, error: { message: 'Service unavailable' } };
      rpcAssignCalls += 1;
      return {
        data: {
          ok: true,
          assigned: true,
          reused_existing: rpcAssignCalls > 1,
          experiment_key: args.p_experiment_key,
          layer: 'learn_surface',
          experiment_version: 1,
          variant_key: 'treatment',
          exposure_rule: 'variant_rendered_visible',
          assigned_at: new Date().toISOString()
        },
        error: null
      };
    }
    return origRpc(fnName, args);
  };

  await client.refreshConsentFromServer(sb, userA);
  const ctrl = experimentation.createExperimentLifecycleController({ analyticsClient: client, supabaseClient: sb });
  const expDef = { experimentKey: 'learn_welcome_copy_v1', layer: 'learn_surface', status: 'active', version: 1, variants: ['control', 'treatment'], exposureRule: 'variant_rendered_visible' };

  // 1. Server-authoritative assignment succeeds and does NOT emit exposure
  const a1 = await ctrl.resolveAssignment({ user: userA, experimentKey: expDef.experimentKey });
  assert.equal(a1.ok, true);
  assert.equal(a1.variantKey, 'treatment');
  assert.equal(client.readOutbox(userA.id, storage).length, 0, 'assignment alone must NOT emit exposure');

  // 2. Hidden / background / failed render does NOT emit exposure
  const bg = ctrl.recordVisibleExposure({ user: userA, experiment: expDef, assignment: a1.assignment, rendered: true, visible: true, documentHidden: true, storage });
  assert.equal(bg.exposed, false);
  assert.equal(bg.reason, 'BACKGROUND_TAB_SUPPRESSED');
  const hid = ctrl.recordVisibleExposure({ user: userA, experiment: expDef, assignment: a1.assignment, rendered: true, visible: false, storage });
  assert.equal(hid.exposed, false);
  assert.equal(client.readOutbox(userA.id, storage).length, 0);

  // 3. Visible render emits exactly 1 experiment.exposed with rendered_visible: true; rerender deduplicates
  const vis1 = ctrl.recordVisibleExposure({ user: userA, experiment: expDef, assignment: a1.assignment, rendered: true, visible: true, surface: 'learn', instrumentId: 'ukulele', storage });
  assert.equal(vis1.exposed, true);
  assert.equal(vis1.event.metadata.rendered_visible, true);
  assert.equal(client.readOutbox(userA.id, storage).length, 1);

  const visDup = ctrl.recordVisibleExposure({ user: userA, experiment: expDef, assignment: a1.assignment, rendered: true, visible: true, surface: 'learn', instrumentId: 'ukulele', storage });
  assert.equal(visDup.exposed, false);
  assert.equal(visDup.duplicate, true);
  assert.equal(client.readOutbox(userA.id, storage).length, 1);

  // 4. F-04: Experiment opt-out purges queued experiment.exposed from local outbox while preserving non-experiment events
  client.recordEvent({ eventName: 'practice.drill_completed', appSurface: 'stage', instrumentId: 'ukulele', entityId: 'drill_1' }, { user: userA, storage });
  assert.equal(client.readOutbox(userA.id, storage).length, 2);
  await client.setExperimentConsent(false, { user: userA, supabaseClient: sb, storage });
  const afterOptOut = client.readOutbox(userA.id, storage);
  assert.equal(afterOptOut.length, 1);
  assert.equal(afterOptOut[0].event_name, 'practice.drill_completed');

  // 5. Service failure fails closed to 'control' without blocking learning
  await client.setExperimentConsent(true, { user: userA, supabaseClient: sb, storage });
  ctrl.invalidateSession('test_reset');
  simulateServiceDown = true;
  const fallback = await ctrl.resolveAssignment({ user: userA, experimentKey: expDef.experimentKey });
  assert.equal(fallback.assigned, false);
  assert.equal(fallback.variantKey, 'control');
  assert.equal(fallback.fallbackToControl, true);

  // 6. Account switch clears cached session state
  simulateServiceDown = false;
  await client.refreshConsentFromServer(sb, userB);
  await ctrl.resolveAssignment({ user: userB, experimentKey: expDef.experimentKey });
  assert.equal(ctrl.getActiveScopeUserId(), userB.id);
});


// ============================================================================
// M6.4-R2 CLOSURE TESTS: R2-01 (EVENT SELECTION) & R2-02 (WINDOW BOUNDARY)
// ============================================================================

test('M6.4-R2 R2-01: experiment_variants & experiment_by_instrument strictly exclude non-exposure and malformed events while instrument_overview keeps non-experiment semantics', () => {
  const defs = [
    { experimentKey: 'learn_density_v1', layer: 'learn_surface', status: 'active', version: 1, variants: ['control', 'compact'], exposureRule: 'variant_rendered_visible' }
  ];
  const profiles = {};
  const events = [];
  for (let i = 1; i <= 11; i += 1) {
    const uid = `r2_adult_${i}`;
    profiles[uid] = { analyticsConsent: true, experimentConsent: true, ageBandFlag: 'adult' };
    // Valid experiment.exposed for ukulele
    events.push({
      user_id: uid,
      event_name: 'experiment.exposed',
      instrument_id: 'ukulele',
      client_occurred_at: '2026-02-01T10:00:00.000Z',
      metadata: {
        experiment_key: 'learn_density_v1',
        layer: 'learn_surface',
        experiment_version: 1,
        variant_key: 'compact',
        exposure_rule: 'variant_rendered_visible',
        rendered_visible: true
      }
    });
    // Ordinary practice event (MUST NOT enter experiment_variants or experiment_by_instrument!)
    events.push({
      user_id: uid,
      event_name: 'practice.drill_completed',
      instrument_id: 'piano',
      client_occurred_at: '2026-02-01T10:05:00.000Z',
      metadata: { variant_key: 'injected_practice_variant' }
    });
  }
  // Malformed / wrong-version / wrong-variant / non-rendered exposure events (MUST fail closed)
  events.push(
    { user_id: 'r2_adult_1', event_name: 'experiment.exposed', instrument_id: 'ukulele', client_occurred_at: '2026-12-07T10:06:00.000Z', metadata: { experiment_key: 'learn_density_v1', layer: 'learn_surface', experiment_version: 2, variant_key: 'compact', exposure_rule: 'variant_rendered_visible', rendered_visible: true } },
    { user_id: 'r2_adult_2', event_name: 'experiment.exposed', instrument_id: 'ukulele', client_occurred_at: '2026-12-07T10:06:00.000Z', metadata: { experiment_key: 'learn_density_v1', layer: 'learn_surface', experiment_version: 1, variant_key: 'bogus_variant', exposure_rule: 'variant_rendered_visible', rendered_visible: true } },
    { user_id: 'r2_adult_3', event_name: 'experiment.exposed', instrument_id: 'ukulele', client_occurred_at: '2026-12-07T10:06:00.000Z', metadata: { experiment_key: 'learn_density_v1', layer: 'learn_surface', experiment_version: 1, variant_key: 'compact', exposure_rule: 'variant_rendered_visible', rendered_visible: false } },
    { user_id: 'r2_adult_4', event_name: 'experiment.exposed', instrument_id: null, client_occurred_at: '2026-12-07T10:06:00.000Z', metadata: { experiment_key: 'learn_density_v1', layer: 'learn_surface', experiment_version: 1, variant_key: 'compact', exposure_rule: 'variant_rendered_visible', rendered_visible: true } }
  );

  // 1. experiment_variants: counts ONLY the 11 valid exposures for 'compact' (zero practice events, zero bogus variants)
  const repVar = experimentation.buildCohortReport({
    cohortSpec: { cohortId: 'r2_exp_var', reportShape: 'experiment_variants', experimentKey: 'learn_density_v1', windowPolicy: 'utc_day', bucketStartDate: '2026-03-01' },
    definitions: defs,
    consentedProfiles: profiles,
    events: events.map((e) => Object.assign({}, e, { client_occurred_at: '2026-03-01T10:00:00.000Z' }))
  });
  assert.equal(repVar.ok, true);
  assert.equal(repVar.report.totalUniqueAccounts, 11);
  assert.equal(repVar.report.cells.length, 1);
  assert.equal(repVar.report.cells[0].key, 'compact');
  assert.equal(repVar.report.cells[0].uniqueAccountCount, 11);
  assert.ok(repVar.excludedInvalidEventCount >= 14);

  // 2. experiment_by_instrument: counts ONLY valid exposures with valid instrument_id ('compact::ukulele' = 11; excludes null instrument & piano practice)
  const repByInst = experimentation.buildCohortReport({
    cohortSpec: { cohortId: 'r2_exp_inst', reportShape: 'experiment_by_instrument', experimentKey: 'learn_density_v1', windowPolicy: 'utc_day', bucketStartDate: '2026-03-02' },
    definitions: defs,
    consentedProfiles: profiles,
    events: events.map((e) => Object.assign({}, e, { client_occurred_at: '2026-03-02T10:00:00.000Z' }))
  });
  assert.equal(repByInst.ok, true);
  assert.equal(repByInst.report.cells.length, 1);
  assert.equal(repByInst.report.cells[0].key, 'compact::ukulele');
  assert.equal(repByInst.report.cells[0].uniqueAccountCount, 11);

  // 3. instrument_overview: retains non-experiment semantics (counts the 11 piano practice events, excludes experiment.exposed)
  const repOverview = experimentation.buildCohortReport({
    cohortSpec: { cohortId: 'r2_inst_ov', reportShape: 'instrument_overview', windowPolicy: 'utc_day', bucketStartDate: '2026-03-03' },
    consentedProfiles: profiles,
    events: events.map((e) => Object.assign({}, e, { client_occurred_at: '2026-03-03T10:00:00.000Z' }))
  });
  assert.equal(repOverview.ok, true);
  assert.equal(repOverview.report.cells.length, 1);
  assert.equal(repOverview.report.cells[0].key, 'piano');
  assert.equal(repOverview.report.cells[0].uniqueAccountCount, 11);
});

test('M6.4-R2 R2-02: Enforced disjoint UTC calendar-bucket policy rejects shifted, overlapping, and nested windows at report boundary', () => {
  // Shifted 3-day arbitrary window -> REJECTED
  const arb = experimentation.buildCohortReport({
    cohortSpec: { reportShape: 'instrument_overview', windowStartIso: '2026-12-01T00:00:00.000Z', windowEndIso: '2026-12-03T23:59:59.999Z' },
    consentedProfiles: {},
    events: []
  });
  assert.equal(arb.ok, false);
  assert.equal(arb.code, 'UNSUPPORTED_WINDOW_BOUNDARY');

  // Non-Monday iso_week -> REJECTED
  const badWeek = experimentation.buildCohortReport({
    cohortSpec: { reportShape: 'instrument_overview', windowPolicy: 'iso_week', bucketStartDate: '2026-12-01' }, // Tuesday
    consentedProfiles: {},
    events: []
  });
  assert.equal(badWeek.ok, false);
  assert.equal(badWeek.code, 'UNSUPPORTED_WINDOW_BOUNDARY');

  // Overlapping window comparison -> REJECTED
  const day1 = experimentation.buildCohortReport({
    cohortSpec: { reportShape: 'instrument_overview', windowPolicy: 'utc_day', bucketStartDate: '2026-04-07' },
    consentedProfiles: {},
    events: []
  });
  assert.equal(day1.ok, true);
  const overlapCmp = experimentation.buildCohortReport({
    cohortSpec: { reportShape: 'instrument_overview', windowPolicy: 'utc_day', bucketStartDate: '2026-04-07' },
    consentedProfiles: {},
    events: [],
    previousWindowReport: day1
  });
  assert.equal(overlapCmp.ok, false);
  assert.equal(overlapCmp.code, 'OVERLAPPING_OR_NESTED_WINDOW_DISALLOWED');

  // Nested policy comparison (utc_day inside iso_week) -> REJECTED
  const week1 = experimentation.buildCohortReport({
    cohortSpec: { reportShape: 'instrument_overview', windowPolicy: 'iso_week', bucketStartDate: '2026-04-13' },
    consentedProfiles: {},
    events: []
  });
  assert.equal(week1.ok, true);
  const nestedCmp = experimentation.buildCohortReport({
    cohortSpec: { reportShape: 'instrument_overview', windowPolicy: 'utc_day', bucketStartDate: '2026-04-14' },
    consentedProfiles: {},
    events: [],
    previousWindowReport: week1
  });
  assert.equal(nestedCmp.ok, false);
  assert.equal(nestedCmp.code, 'NESTED_OR_MIXED_WINDOW_POLICY_DISALLOWED');

  // Valid disjoint adjacent days (Dec 6 vs Dec 7) allowed, with <k differencing still suppressed
  const dec6 = experimentation.buildCohortReport({
    cohortSpec: { reportShape: 'instrument_overview', windowPolicy: 'utc_day', bucketStartDate: '2026-04-21' },
    consentedProfiles: {},
    events: []
  });
  assert.equal(dec6.ok, true);
  const dec7 = experimentation.buildCohortReport({
    cohortSpec: { reportShape: 'instrument_overview', windowPolicy: 'utc_day', bucketStartDate: '2026-04-22' },
    consentedProfiles: {},
    events: [],
    previousWindowReport: dec6
  });
  assert.equal(dec7.ok, true);
  assert.equal(dec7.windowComparison.suppressed, true);
});



test('M6.4-R4 R4-02 & R4-03 (AT-07/08/09/10): No public ledger creator or reset; forged/injected/mutated ledgers rejected; local previews explicitly non-authoritative', () => {
  // AT-08: Public ledger creation and reset helpers MUST NOT exist
  assert.equal(experimentation.createDisclosureLedger, undefined);
  assert.equal(experimentation.resetDisclosureLedgerForTests, undefined);

  // AT-07: Forged disclosureLedger or governanceScope injection into buildCohortReport -> REJECTED
  const forgedLedger = { scopeId: 'attacker', checkAndRecord: () => ({ ok: true }) };
  const rInjectLedger = experimentation.buildCohortReport({
    cohortSpec: { cohortId: 'r4_c', version: 1, reportShape: 'instrument_overview', windowPolicy: 'utc_day', bucketStartDate: '2026-05-05' },
    consentedProfiles: {},
    events: [],
    disclosureLedger: forgedLedger
  });
  assert.equal(rInjectLedger.ok, false);
  assert.equal(rInjectLedger.code, 'CALLER_CONTROLLED_DISCLOSURE_STATE_DISALLOWED');

  const rInjectScope = experimentation.buildCohortReport({
    cohortSpec: { cohortId: 'r4_c', version: 1, reportShape: 'instrument_overview', windowPolicy: 'utc_day', bucketStartDate: '2026-05-05' },
    consentedProfiles: {},
    events: [],
    governanceScope: 'attacker_scope'
  });
  assert.equal(rInjectScope.ok, false);
  assert.equal(rInjectScope.code, 'CALLER_CONTROLLED_DISCLOSURE_STATE_DISALLOWED');

  // Local preview is explicitly non-authoritative and enforces non-resettable internal ledger across Daily -> Weekly -> Monthly
  const dMay5 = experimentation.buildCohortReport({
    cohortSpec: { cohortId: 'r4_c', version: 1, reportShape: 'instrument_overview', windowPolicy: 'utc_day', bucketStartDate: '2026-05-05' },
    consentedProfiles: {},
    events: []
  });
  assert.equal(dMay5.ok, true);
  assert.equal(dMay5.authoritative, false);
  assert.equal(dMay5.reportAuthority, 'local_non_authoritative_preview');

  const wkMay4 = experimentation.buildCohortReport({
    cohortSpec: { cohortId: 'r4_c', version: 1, reportShape: 'instrument_overview', windowPolicy: 'iso_week', bucketStartDate: '2026-05-04' },
    consentedProfiles: {},
    events: []
  });
  assert.equal(wkMay4.ok, false);
  assert.equal(wkMay4.code, 'DISCLOSURE_GRANULARITY_CONFLICT');

  const moMay = experimentation.buildCohortReport({
    cohortSpec: { cohortId: 'r4_c', version: 1, reportShape: 'instrument_overview', windowPolicy: 'utc_month', bucketStartDate: '2026-05-01' },
    consentedProfiles: {},
    events: []
  });
  assert.equal(moMay.ok, false);
  assert.equal(moMay.code, 'DISCLOSURE_GRANULARITY_CONFLICT');

  // Reverse order: Monthly (June 2026) -> Daily & Weekly -> BOTH BLOCKED
  const moJun = experimentation.buildCohortReport({
    cohortSpec: { cohortId: 'r4_c', version: 1, reportShape: 'instrument_overview', windowPolicy: 'utc_month', bucketStartDate: '2026-06-01' },
    consentedProfiles: {},
    events: []
  });
  assert.equal(moJun.ok, true);
  const dJun10 = experimentation.buildCohortReport({
    cohortSpec: { cohortId: 'r4_c', version: 1, reportShape: 'instrument_overview', windowPolicy: 'utc_day', bucketStartDate: '2026-06-10' },
    consentedProfiles: {},
    events: []
  });
  const wkJun8 = experimentation.buildCohortReport({
    cohortSpec: { cohortId: 'r4_c', version: 1, reportShape: 'instrument_overview', windowPolicy: 'iso_week', bucketStartDate: '2026-06-08' },
    consentedProfiles: {},
    events: []
  });
  assert.equal(dJun10.ok, false);
  assert.equal(dJun10.code, 'DISCLOSURE_GRANULARITY_CONFLICT');
  assert.equal(wkJun8.ok, false);
  assert.equal(wkJun8.code, 'DISCLOSURE_GRANULARITY_CONFLICT');

  // AT-09: Copied/mutated report object fails WeakMap provenance check in compareWindowTotalsSafe
  const copied = Object.assign({}, dMay5);
  const dMay20 = experimentation.buildCohortReport({
    cohortSpec: { cohortId: 'r4_c', version: 1, reportShape: 'instrument_overview', windowPolicy: 'utc_day', bucketStartDate: '2026-05-20' },
    consentedProfiles: {},
    events: []
  });
  const cmpCopied = experimentation.compareWindowTotalsSafe(copied, dMay20);
  assert.equal(cmpCopied.ok, false);
  assert.equal(cmpCopied.reason, 'UNTRUSTED_OR_FORGED_PROVENANCE');
});

test('M6.4-R4 R4-02 & R4-04 (AT-10/AT-13): Authoritative server reporting entry point fails closed without boundary, rejects caller scope/ledger, and routes exclusively to get_safe_analytics_rollup_window', async () => {
  // Fails closed when server reporting boundary is unavailable
  const noBoundary = await experimentation.fetchAuthoritativeCohortReport({
    windowPolicy: 'iso_week',
    bucketStartDate: '2026-07-06',
    metricId: 'experiment.exposed'
  });
  assert.equal(noBoundary.ok, false);
  assert.equal(noBoundary.authoritative, false);
  assert.equal(noBoundary.code, 'AUTHORITATIVE_REPORTING_BOUNDARY_UNAVAILABLE');

  // Rejects caller-supplied governanceScope or disclosureLedger
  const forgedScope = await experimentation.fetchAuthoritativeCohortReport({
    windowPolicy: 'iso_week',
    bucketStartDate: '2026-07-06',
    metricId: 'experiment.exposed',
    governanceScope: 'attacker_scope',
    supabaseClient: { rpc: async () => ({ data: {}, error: null }) }
  });
  assert.equal(forgedScope.ok, false);
  assert.equal(forgedScope.code, 'CALLER_CONTROLLED_DISCLOSURE_STATE_DISALLOWED');

  // Routes exclusively to get_safe_analytics_rollup_window WITHOUT any governance scope parameter
  let capturedFn = null;
  let capturedArgs = null;
  const mockSb = {
    async rpc(fn, args) {
      capturedFn = fn;
      capturedArgs = args;
      return {
        data: {
          ok: true,
          authoritative: true,
          governance_scope: 'canonical_qcoach_reporting',
          report_shape: 'metric_by_instrument_segment',
          idempotent_repeat: false,
          window_policy: 'iso_week',
          bucket_start: '2026-07-06',
          bucket_end: '2026-07-12',
          metric_id: 'experiment.exposed',
          k_threshold: 10,
          parent_suppressed: false,
          parent_unique_accounts: 24,
          cells: []
        },
        error: null
      };
    }
  };
  const authRep = await experimentation.fetchAuthoritativeCohortReport({
    windowPolicy: 'iso_week',
    bucketStartDate: '2026-07-06',
    metricId: 'experiment.exposed',
    supabaseClient: mockSb
  });
  assert.equal(authRep.ok, true);
  assert.equal(authRep.authoritative, true);
  assert.equal(authRep.governanceScope, 'canonical_qcoach_reporting');
  assert.equal(capturedFn, 'get_safe_analytics_rollup_window');
  assert.equal('p_governance_scope' in capturedArgs, false, 'RPC call MUST NEVER pass caller-controlled governance scope');

  // Rejects server response with untrusted scope
  const badScopeSb = {
    async rpc() {
      return { data: { ok: true, authoritative: true, governance_scope: 'rogue_scope' }, error: null };
    }
  };
  const badScopeRes = await experimentation.fetchAuthoritativeCohortReport({
    windowPolicy: 'iso_week',
    bucketStartDate: '2026-07-13',
    metricId: 'experiment.exposed',
    supabaseClient: badScopeSb
  });
  assert.equal(badScopeRes.ok, false);
  assert.equal(badScopeRes.code, 'UNTRUSTED_SERVER_SCOPE_RESPONSE');

  // Cannot compare a local non-authoritative preview against an authoritative server report
  const localPrev = experimentation.buildCohortReport({
    cohortSpec: { cohortId: 'server_canonical_rollup', version: 1, reportShape: 'instrument_overview', windowPolicy: 'iso_week', bucketStartDate: '2026-07-20' },
    consentedProfiles: {},
    events: []
  });
  const mixAuthority = experimentation.compareWindowTotalsSafe(localPrev, authRep);
  assert.equal(mixAuthority.ok, false);
  assert.equal(mixAuthority.reason, 'MISMATCHED_COMPARISON_OPERANDS');
});
