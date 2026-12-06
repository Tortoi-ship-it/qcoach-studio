/**
 * QCoach Studio — M6.3 Onboarding Event Emission Wiring Tests
 * Covers M63-W01 through M63-W11:
 * 1. All 4 approved onboarding events emitted at real lifecycle transitions for eligible accounts
 * 2. Zero emissions for guest users
 * 3. Zero emissions when consent is absent, unknown, false, withdrawn, or not loaded
 * 4. Zero emissions for minor_restricted users
 * 5. Zero emissions on passive hydration, default selection, rerender, route re-entry, or resume
 * 6. Idempotency: repeated callbacks/listeners/calls do not create duplicate emissions;
 *    legitimate new journey after reopenOnboarding CAN emit cleanly
 * 7. First-practice activation strictly requires authoritative qualifying practice (not unqualified events)
 * 8. Zero guest event queueing or post-sign-in backfill (including guest_import)
 * 9. Payloads contain only approved event names and allowed non-PII fields; zero subscription tracking
 * 10. End-to-end compatibility with M6.3 funnel-insights engine
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');
const analytics = require(path.join(repoRoot, 'src/core/analytics-client.js'));
const onboarding = require(path.join(repoRoot, 'src/core/onboarding.js'));
const achievementStore = require(path.join(repoRoot, 'src/core/achievement-store.js'));
const funnel = require(path.join(repoRoot, 'src/core/funnel-insights.js'));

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
  const client = analytics.createAnalyticsClient({
    storage,
    now: () => {
      clock += 1000;
      return clock;
    }
  });
  const o = overrides || {};
  if (o.loadConsent !== false) {
    const fakeSb = {
      rpc: async (fn) => {
        if (fn === 'get_my_analytics_preferences') {
          return {
            error: null,
            data: {
              exists: o.exists !== undefined ? o.exists : true,
              analytics_consent: o.analyticsConsent !== undefined ? o.analyticsConsent : true,
              experiment_consent: false,
              age_band_flag: o.ageBandFlag || 'adult',
              consent_version: analytics.CONSENT_VERSION,
              updated_at: '2026-12-06T05:55:00.000Z'
            }
          };
        }
        if (fn === 'set_analytics_consent') {
          return {
            error: null,
            data: {
              analytics_consent: false,
              experiment_consent: false,
              consent_version: analytics.CONSENT_VERSION,
              deleted_raw_events: 0,
              updated_at: '2026-12-06T06:05:00.000Z'
            }
          };
        }
        return { error: null, data: {} };
      }
    };
    await client.refreshConsentFromServer(fakeSb, { id: userId }, { storage });
  } else {
    client.onAuthScopeChanged({ id: userId }, { storage });
  }
  return client;
}

function makeEmptyHydrationSupabase() {
  return {
    from: (table) => ({
      select: () => {
        if (table === 'achievement_ledger') {
          return { eq: () => ({ eq: async () => ({ data: [], error: null }) }) };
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

function makeQualifyingDrillEvent(instrumentId, suffix) {
  return {
    eventType: 'drill_complete',
    instrumentId: instrumentId || 'guitar',
    sourceRef: `drill_g1_${suffix || '01'}`,
    score: 88,
    bpm: 80,
    occurredAt: '2026-12-06T06:02:00.000Z',
    localDate: '2026-12-06',
    clientEventId: `m5_ev_${suffix || '01'}`
  };
}

test('M63-W01 & M63-W04 & M63-W05: Full 4-stage onboarding lifecycle emits exact approved events and feeds M6.3 funnel cleanly', async () => {
  onboarding.resetVolatileStateForTests();
  achievementStore.resetFirstPracticeEmissionGuardForTests();

  const storage = createMemoryStorage();
  const user = { id: 'acct_eligible_1' };
  const client = await createConsentedClient(user.id, storage);

  // Stage 0: Explicit journey start
  const s0 = onboarding.markOnboardingJourneyStarted({ user, storage, analytics: client, appSurface: 'secondary' });
  assert.strictEqual(s0.emitted, true);

  // Stages 1 & 2: Explicit instrument confirmation + authoritative onboarding completion
  const done = onboarding.completeOnboarding({
    instrumentId: 'guitar',
    optionalGoal: 'basics',
    user,
    storage,
    analytics: client,
    appSurface: 'secondary'
  });
  assert.strictEqual(done.ok, true);

  // Hydrate account ledger (empty = genuinely zero prior history) before Stage 3
  const hyd1 = await achievementStore.pullAccountAchievementLedger({
    user,
    supabaseClient: makeEmptyHydrationSupabase(),
    storage,
    hasPriorCloudPracticeHistory: false
  });
  assert.strictEqual(hyd1.ok, true);

  // Stage 3: Authoritative first qualifying practice event
  const p1 = achievementStore.recordQualifyingEvent(makeQualifyingDrillEvent('guitar', 'first'), {
    scopeId: user.id,
    storage,
    analytics: client,
    appSurface: 'stage'
  });
  assert.strictEqual(p1.ok, true);

  const outbox = client.readOutbox(user.id, storage);
  assert.deepStrictEqual(
    outbox.map((e) => e.event_name),
    [
      'onboarding.started',
      'onboarding.instrument_confirmed',
      'onboarding.completed',
      'onboarding.first_practice_activated'
    ]
  );

  // Verify payload constraints (M63-W09, M63-W11): no PII, no new metadata keys, valid instruments
  assert.strictEqual(outbox[0].instrument_id, null);
  assert.strictEqual(outbox[1].instrument_id, 'guitar');
  assert.strictEqual(outbox[2].instrument_id, 'guitar');
  assert.strictEqual(outbox[3].instrument_id, 'guitar');
  for (const ev of outbox) {
    assert.strictEqual(analytics.ALLOWED_EVENT_NAMES.includes(ev.event_name), true);
    assert.deepStrictEqual(ev.metadata, {});
    assert.strictEqual(analytics.containsForbiddenMetadataKey(ev.metadata, 0), false);
  }

  // Verify emitted events flow cleanly through M6.3 funnel engine as a 100% strict 4-stage journey
  const serverShaped = outbox.map((e) => Object.assign({ user_id: user.id }, e));
  const report = funnel.computeFunnelInsights(serverShaped, { authorizedUserId: user.id });
  assert.strictEqual(report.onboardingFunnel.status, 'available');
  assert.deepStrictEqual(report.onboardingFunnel.stages.map((s) => s.strictConvertedUsers), [1, 1, 1, 1]);
  assert.strictEqual(report.onboardingFunnel.summary.overallActivationRate, 1);
});

test('M63-W06: Consent matrix — zero emissions for absent, unknown, false, withdrawn, not-loaded, or minor_restricted', async () => {
  const cases = [
    { name: 'not_loaded', opts: { loadConsent: false } },
    { name: 'absent_server_row', opts: { exists: false, analyticsConsent: false } },
    { name: 'false_consent', opts: { exists: true, analyticsConsent: false } },
    { name: 'minor_restricted', opts: { exists: true, analyticsConsent: true, ageBandFlag: 'minor_restricted' } }
  ];

  for (const tc of cases) {
    onboarding.resetVolatileStateForTests();
    achievementStore.resetFirstPracticeEmissionGuardForTests();
    const storage = createMemoryStorage();
    const user = { id: `acct_${tc.name}` };
    const client = await createConsentedClient(user.id, storage, tc.opts);

    const s0 = onboarding.markOnboardingJourneyStarted({ user, storage, analytics: client });
    assert.strictEqual(s0.emitted, false, `${tc.name}: onboarding.started must not emit`);

    const done = onboarding.completeOnboarding({ instrumentId: 'piano', user, storage, analytics: client });
    assert.strictEqual(done.ok, true);

    const p1 = achievementStore.recordQualifyingEvent(makeQualifyingDrillEvent('piano', tc.name), {
      scopeId: user.id,
      storage,
      analytics: client
    });
    assert.strictEqual(p1.ok, true);

    assert.strictEqual(client.readOutbox(user.id, storage).length, 0, `${tc.name}: outbox must remain empty`);
  }

  // Consent withdrawal clears outbox and blocks subsequent emissions
  onboarding.resetVolatileStateForTests();
  achievementStore.resetFirstPracticeEmissionGuardForTests();
  const storageW = createMemoryStorage();
  const userW = { id: 'acct_withdrawn' };
  const clientW = await createConsentedClient(userW.id, storageW);
  onboarding.markOnboardingJourneyStarted({ user: userW, storage: storageW, analytics: clientW });
  assert.strictEqual(clientW.readOutbox(userW.id, storageW).length, 1);

  await clientW.setConsent(false, { user: userW, storage: storageW });
  assert.strictEqual(clientW.readOutbox(userW.id, storageW).length, 0);
  onboarding.completeOnboarding({ instrumentId: 'bass', user: userW, storage: storageW, analytics: clientW });
  assert.strictEqual(clientW.readOutbox(userW.id, storageW).length, 0, 'Withdrawn consent must block subsequent emissions');
});

test('M63-W07: Guest activity remains local-only with zero outbox writes and zero post-sign-in backfill', async () => {
  onboarding.resetVolatileStateForTests();
  achievementStore.resetFirstPracticeEmissionGuardForTests();
  const storage = createMemoryStorage();
  const client = analytics.createAnalyticsClient({ storage });

  // Guest runs full onboarding + qualifying practice
  const gStart = onboarding.markOnboardingJourneyStarted({ user: null, storage, analytics: client });
  assert.strictEqual(gStart.emitted, false);
  const gDone = onboarding.completeOnboarding({ instrumentId: 'ukulele', user: null, storage, analytics: client });
  assert.strictEqual(gDone.ok, true);
  const gPrac = achievementStore.recordQualifyingEvent(makeQualifyingDrillEvent('ukulele', 'guest1'), {
    scopeId: 'guest',
    storage,
    analytics: client
  });
  assert.strictEqual(gPrac.ok, true);

  // Zero analytics outbox keys created for guest
  assert.strictEqual(storage.keys().some((k) => k.includes('qcoach_m6_acct_')), false);

  // User later signs in with consent AND imports guest qualifying event (provenance: 'guest_import')
  const signedInUser = { id: 'acct_post_guest' };
  const consentedClient = await createConsentedClient(signedInUser.id, storage);
  const imp = achievementStore.recordQualifyingEvent(
    Object.assign(makeQualifyingDrillEvent('ukulele', 'guest_imp'), { provenance: 'guest_import' }),
    { scopeId: signedInUser.id, storage, analytics: consentedClient }
  );
  assert.strictEqual(imp.ok, true);
  assert.strictEqual(consentedClient.readOutbox(signedInUser.id, storage).length, 0, 'guest_import must never backfill onboarding.first_practice_activated');
});

test('M63-W02, M63-W03 & M63-W08: Zero emissions on hydration/default/resume and strict idempotency on repeated callbacks', async () => {
  onboarding.resetVolatileStateForTests();
  achievementStore.resetFirstPracticeEmissionGuardForTests();
  const storage = createMemoryStorage();
  const user = { id: 'acct_idem' };
  const client = await createConsentedClient(user.id, storage);

  // 1. Passive cloud hydration & shouldShowOnboarding evaluation must NOT emit anything
  onboarding.shouldShowOnboarding({ user, storage });
  onboarding.applyHydratedCloudPreference({
    user,
    storage,
    cloudLearningState: {
      activeInstrument: 'harmonica',
      instrumentPreferenceConfirmed: true,
      instrumentPreferenceUpdatedAt: '2026-12-01T00:00:00.000Z'
    }
  });
  assert.strictEqual(client.readOutbox(user.id, storage).length, 0, 'Passive hydration must never emit onboarding events');

  // Reopen for a fresh legitimate onboarding journey
  onboarding.reopenOnboarding({ user, storage });

  // 2. Repeated start clicks do not duplicate onboarding.started
  assert.strictEqual(onboarding.markOnboardingJourneyStarted({ user, storage, analytics: client }).emitted, true);
  assert.strictEqual(onboarding.markOnboardingJourneyStarted({ user, storage, analytics: client }).emitted, false);

  // 3. Repeated completeOnboarding calls do not duplicate instrument_confirmed or completed
  onboarding.completeOnboarding({ instrumentId: 'harmonium', user, storage, analytics: client });
  onboarding.completeOnboarding({ instrumentId: 'harmonium', user, storage, analytics: client });

  // Resume / start after completion must NOT emit onboarding.started
  assert.strictEqual(onboarding.markOnboardingJourneyStarted({ user, storage, analytics: client }).emitted, false);

  // 4. Unqualified practice event fails validation and emits nothing
  const bad = achievementStore.recordQualifyingEvent({
    eventType: 'page_view',
    instrumentId: 'harmonium',
    sourceRef: 'learn_home'
  }, { scopeId: user.id, storage, analytics: client });
  assert.strictEqual(bad.ok, false);

  // 5. Hydrate empty ledger, then first qualifying practice emits ONCE; second does NOT re-emit
  const hydIdem = await achievementStore.pullAccountAchievementLedger({
    user,
    supabaseClient: makeEmptyHydrationSupabase(),
    storage,
    hasPriorCloudPracticeHistory: false
  });
  assert.strictEqual(hydIdem.ok, true);
  assert.strictEqual(achievementStore.recordQualifyingEvent(makeQualifyingDrillEvent('harmonium', 'p1'), {
    scopeId: user.id,
    storage,
    analytics: client
  }).ok, true);
  assert.strictEqual(achievementStore.recordQualifyingEvent(makeQualifyingDrillEvent('harmonium', 'p2'), {
    scopeId: user.id,
    storage,
    analytics: client
  }).ok, true);

  const outbox = client.readOutbox(user.id, storage);
  assert.deepStrictEqual(
    outbox.map((e) => e.event_name),
    [
      'onboarding.started',
      'onboarding.instrument_confirmed',
      'onboarding.completed',
      'onboarding.first_practice_activated'
    ]
  );

  // 6. Legitimate new onboarding journey via reopenOnboarding CAN emit a new journey cleanly
  onboarding.reopenOnboarding({ user, storage });
  assert.strictEqual(onboarding.markOnboardingJourneyStarted({ user, storage, analytics: client }).emitted, true);
});
