/**
 * QCoach Studio — M6.3 Onboarding & Subscription Funnel Insights Tests
 * Covers M63-01 through M63-10:
 * - Approved M6.1 taxonomy only (zero new events, tracking calls, or migrations)
 * - Reproducible conversion, drop-off, time-to-transition, and cohort formulas
 * - Unsupported subscription-intent funnel explicitly reported as taxonomy gap
 *   and never misrepresented as paid subscription completion
 * - Deterministic handling of duplicates, missing prior stages, and out-of-order events
 * - Negative tests: guest/local-only exclusion, prohibited metadata rejection,
 *   cross-account authorization isolation, zero network/storage side effects
 * - Restrained internal HTML renderer never mounted in learner navigation
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');
const analytics = require(path.join(repoRoot, 'src/core/analytics-client.js'));
const funnel = require(path.join(repoRoot, 'src/core/funnel-insights.js'));

function mkEv(overrides) {
  return Object.assign({
    user_id: 'acct_u1',
    client_event_id: 'm6ev_0001',
    event_name: 'onboarding.started',
    schema_version: 1,
    session_id: 'm6sess_a',
    client_seq_num: 1,
    instrument_id: 'ukulele',
    app_surface: 'auth',
    app_version: '7.5.5',
    trust_class: 'client_reported',
    client_occurred_at: '2026-12-01T10:00:00.000Z',
    server_received_at: '2026-12-01T10:00:01.000Z',
    metadata: {}
  }, overrides || {});
}

test('M63-01 & M63-09: Onboarding stages use ONLY approved M6.1 events and add zero new tracking calls', () => {
  const allowedSet = new Set(analytics.ALLOWED_EVENT_NAMES);
  assert.strictEqual(funnel.ONBOARDING_FUNNEL_STAGES.length, 4);
  for (const stage of funnel.ONBOARDING_FUNNEL_STAGES) {
    assert.strictEqual(allowedSet.has(stage.eventName), true, `Unapproved event in funnel: ${stage.eventName}`);
  }
  const rawSrc = fs.readFileSync(path.join(repoRoot, 'src/core/funnel-insights.js'), 'utf8');
  const src = rawSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.strictEqual(/\brecordEvent\s*\(/.test(src), false, 'M6.3 must not call recordEvent()');
  assert.strictEqual(/\bflushOutbox\s*\(/.test(src), false, 'M6.3 must not call flushOutbox()');
  assert.strictEqual(/\bfetch\s*\(/.test(src), false, 'M6.3 must not make network fetch calls');
  assert.strictEqual(/\blocalStorage\b/.test(src), false, 'M6.3 must not read/write localStorage');
});

test('M63-02: Reproducible onboarding conversion, drop-off, time-to-transition, and cohorts', () => {
  const events = [
    // acct_u1: full journey (0 -> 1 -> 2 -> 3) in 10s, 20s, 30s (total 60s)
    mkEv({ user_id: 'acct_u1', client_event_id: 'ev_u1_0', event_name: 'onboarding.started', client_seq_num: 1, client_occurred_at: '2026-12-01T10:00:00.000Z', instrument_id: 'ukulele' }),
    mkEv({ user_id: 'acct_u1', client_event_id: 'ev_u1_1', event_name: 'onboarding.instrument_confirmed', client_seq_num: 2, client_occurred_at: '2026-12-01T10:00:10.000Z', instrument_id: 'ukulele' }),
    mkEv({ user_id: 'acct_u1', client_event_id: 'ev_u1_2', event_name: 'onboarding.completed', client_seq_num: 3, client_occurred_at: '2026-12-01T10:00:30.000Z', instrument_id: 'ukulele' }),
    mkEv({ user_id: 'acct_u1', client_event_id: 'ev_u1_3', event_name: 'onboarding.first_practice_activated', client_seq_num: 4, client_occurred_at: '2026-12-01T10:01:00.000Z', instrument_id: 'ukulele' }),

    // acct_u2: drops off after Stage 2 (0 -> 1 -> 2) in 20s, 40s
    mkEv({ user_id: 'acct_u2', client_event_id: 'ev_u2_0', event_name: 'onboarding.started', client_seq_num: 1, client_occurred_at: '2026-12-01T11:00:00.000Z', instrument_id: 'guitar' }),
    mkEv({ user_id: 'acct_u2', client_event_id: 'ev_u2_1', event_name: 'onboarding.instrument_confirmed', client_seq_num: 2, client_occurred_at: '2026-12-01T11:00:20.000Z', instrument_id: 'guitar' }),
    mkEv({ user_id: 'acct_u2', client_event_id: 'ev_u2_2', event_name: 'onboarding.completed', client_seq_num: 3, client_occurred_at: '2026-12-01T11:01:00.000Z', instrument_id: 'guitar' }),

    // acct_u3: drops off after Stage 0 (only onboarding.started)
    mkEv({ user_id: 'acct_u3', client_event_id: 'ev_u3_0', event_name: 'onboarding.started', client_seq_num: 1, client_occurred_at: '2026-12-02T09:00:00.000Z', instrument_id: 'piano' }),

    // Non-onboarding approved M6.1 event should be cleanly excluded from onboarding funnel
    mkEv({ user_id: 'acct_u1', client_event_id: 'ev_u1_p', event_name: 'practice.active_segment_completed', client_seq_num: 5, client_occurred_at: '2026-12-01T10:02:00.000Z' })
  ];

  const report = funnel.computeFunnelInsights(events);
  const ob = report.onboardingFunnel;
  assert.strictEqual(ob.status, 'available');
  assert.strictEqual(report.inputSummary.excludedCounts.nonOnboardingApprovedEvent, 1);

  assert.deepStrictEqual(ob.stages.map((s) => s.strictConvertedUsers), [3, 2, 2, 1]);
  assert.deepStrictEqual(ob.stages.map((s) => s.stepDropOffCount), [0, 1, 0, 1]);
  assert.strictEqual(ob.stages[1].stepConversionRate, 0.6667);
  assert.strictEqual(ob.stages[2].stepConversionRate, 1);
  assert.strictEqual(ob.stages[3].stepConversionRate, 0.5);
  assert.strictEqual(ob.summary.onboardingCompletionRate, 0.6667);
  assert.strictEqual(ob.summary.overallActivationRate, 0.3333);

  // Median time 0->1 across [10000, 20000] = 15000ms
  assert.strictEqual(ob.stages[1].timeFromPreviousStage.status, 'available');
  assert.strictEqual(ob.stages[1].timeFromPreviousStage.sampleCount, 2);
  assert.strictEqual(ob.stages[1].timeFromPreviousStage.medianMs, 15000);
  assert.strictEqual(ob.summary.endToEndTimeToActivation.medianMs, 60000);

  // Cohorts by instrument and entry date
  assert.strictEqual(ob.cohorts.byInstrument.length, 3);
  assert.strictEqual(ob.cohorts.byEntryDateUtc.length, 2);

  // Cohort suppression threshold works cleanly
  const suppressed = funnel.computeFunnelInsights(events, { minCohortSize: 2 });
  assert.strictEqual(suppressed.onboardingFunnel.cohorts.byInstrument.every((c) => c.suppressed === true && c.startedUsers === null), true);
});

test('M63-03 & M63-08: Empty state & Subscription-intent funnel explicitly reported as unsupported taxonomy gap (never paid completion)', () => {
  const emptyReport = funnel.computeFunnelInsights([]);
  assert.strictEqual(emptyReport.onboardingFunnel.status, 'empty_no_events');
  assert.strictEqual(emptyReport.onboardingFunnel.summary.overallActivationRate, null);
  assert.strictEqual(emptyReport.onboardingFunnel.stages[1].timeFromPreviousStage.status, 'insufficient_data');

  // Even if synthetic/unapproved subscription events are injected, they are rejected and never claim paid conversion
  const injected = [
    mkEv({ user_id: 'acct_sub', client_event_id: 'sub_0001', event_name: 'subscription.intent_viewed' }),
    mkEv({ user_id: 'acct_sub', client_event_id: 'sub_0002', event_name: 'checkout.started' }),
    mkEv({ user_id: 'acct_sub', client_event_id: 'sub_0003', event_name: 'subscription.paid_completed' })
  ];
  const report = funnel.computeFunnelInsights(injected);
  assert.strictEqual(report.inputSummary.excludedCounts.unapprovedEventName, 3);
  assert.strictEqual(report.inputSummary.admittedOnboardingEvents, 0);
  assert.strictEqual(report.subscriptionFunnel.supported, false);
  assert.strictEqual(report.subscriptionFunnel.status, 'unsupported_taxonomy_gap');
  assert.strictEqual(report.subscriptionFunnel.paidCompletionClaimable, false);
  assert.strictEqual(report.subscriptionFunnel.stages.every((s) => s.supported === false && s.eventName === null), true);
});

test('M63-04: Deterministic handling of duplicate, missing prior stage, and out-of-order events', () => {
  const events = [
    // Exact duplicate client_event_id (in reverse order) + repeated stage event
    mkEv({ user_id: 'acct_dup', client_event_id: 'dup_0001', event_name: 'onboarding.started', client_occurred_at: '2026-12-01T10:00:00.000Z' }),
    mkEv({ user_id: 'acct_dup', client_event_id: 'dup_0001', event_name: 'onboarding.started', client_occurred_at: '2026-12-01T10:00:00.000Z' }),
    mkEv({ user_id: 'acct_dup', client_event_id: 'dup_0002', event_name: 'onboarding.started', client_occurred_at: '2026-12-01T10:05:00.000Z' }),
    mkEv({ user_id: 'acct_dup', client_event_id: 'dup_0003', event_name: 'onboarding.instrument_confirmed', client_occurred_at: '2026-12-01T10:00:30.000Z' }),

    // Missing prior stage: emits onboarding.completed without onboarding.started or instrument_confirmed
    mkEv({ user_id: 'acct_miss', client_event_id: 'miss_0001', event_name: 'onboarding.completed', client_occurred_at: '2026-12-01T12:00:00.000Z' }),

    // Out-of-order: instrument_confirmed timestamp is EARLIER than onboarding.started
    mkEv({ user_id: 'acct_ooo', client_event_id: 'ooo_0001', event_name: 'onboarding.started', client_occurred_at: '2026-12-01T14:00:00.000Z' }),
    mkEv({ user_id: 'acct_ooo', client_event_id: 'ooo_0002', event_name: 'onboarding.instrument_confirmed', client_occurred_at: '2026-12-01T13:59:00.000Z' })
  ];

  // Reverse input order must yield byte-identical JSON output
  const rForward = funnel.computeFunnelInsights(events);
  const rReverse = funnel.computeFunnelInsights(events.slice().reverse());
  assert.deepStrictEqual(rForward, rReverse, 'Funnel computation must be order-independent and deterministic');

  assert.strictEqual(rForward.inputSummary.excludedCounts.duplicateClientEventId, 1);
  assert.strictEqual(rForward.onboardingFunnel.incompleteJourneys.repeatedStageEvents, 1);
  assert.strictEqual(rForward.onboardingFunnel.incompleteJourneys.missingPriorStageUsers, 1);
  assert.strictEqual(rForward.onboardingFunnel.incompleteJourneys.outOfOrderUsers, 1);

  // acct_miss observed at Stage 2, NEVER backfilled into Stage 0 or Stage 1
  assert.strictEqual(rForward.onboardingFunnel.stages[0].observedUsers, 2); // acct_dup, acct_ooo
  assert.strictEqual(rForward.onboardingFunnel.stages[2].observedUsers, 1); // acct_miss
  assert.strictEqual(rForward.onboardingFunnel.stages[2].strictConvertedUsers, 0);

  // acct_ooo observed at Stage 1, but excluded from strict transition 0->1 and transition durations (no negative duration)
  assert.strictEqual(rForward.onboardingFunnel.stages[1].observedUsers, 2); // acct_dup, acct_ooo
  assert.strictEqual(rForward.onboardingFunnel.stages[1].strictConvertedUsers, 1); // acct_dup only
  assert.strictEqual(rForward.onboardingFunnel.stages[1].timeFromPreviousStage.sampleCount, 1);
  assert.strictEqual(rForward.onboardingFunnel.stages[1].timeFromPreviousStage.medianMs, 30000);
});

test('M63-05, M63-06 & M63-07: Negative tests for guest telemetry, prohibited metadata, and account-scope authorization', () => {
  const events = [
    // Guest / local-only / missing user_id records MUST be excluded
    mkEv({ user_id: null, client_event_id: 'g_0001' }),
    mkEv({ user_id: 'guest_local', client_event_id: 'g_0002' }),
    mkEv({ user_id: 'acct_a', scope: 'local_only', client_event_id: 'g_0003' }),
    mkEv({ user_id: 'acct_a', is_guest: true, client_event_id: 'g_0004' }),

    // Prohibited metadata (top-level and nested) MUST be rejected
    mkEv({ user_id: 'acct_a', client_event_id: 'pii_0001', metadata: { email: 'user@example.com' } }),
    mkEv({ user_id: 'acct_a', client_event_id: 'pii_0002', metadata: { nested: { raw_audio: 'base64...' } } }),
    mkEv({ user_id: 'acct_a', client_event_id: 'pii_0003', metadata: { free_text: 'my notes' } }),

    // Valid events for two distinct accounts
    mkEv({ user_id: 'acct_a', client_event_id: 'ok_a_0001', event_name: 'onboarding.started' }),
    mkEv({ user_id: 'acct_b', client_event_id: 'ok_b_0001', event_name: 'onboarding.started' })
  ];

  const scopedToA = funnel.computeFunnelInsights(events, { authorizedUserId: 'acct_a' });
  assert.strictEqual(scopedToA.scope.guestTelemetryIncluded, false);
  assert.strictEqual(scopedToA.scope.networkCallsMade, 0);
  assert.strictEqual(scopedToA.scope.storageWritesMade, 0);
  assert.strictEqual(scopedToA.inputSummary.excludedCounts.guestOrUnscoped, 4);
  assert.strictEqual(scopedToA.inputSummary.excludedCounts.forbiddenMetadata, 3);
  assert.strictEqual(scopedToA.inputSummary.excludedCounts.unauthorizedAccountScope, 1);
  assert.strictEqual(scopedToA.onboardingFunnel.summary.enteredUsers, 1);

  // Confirm internal summary HTML renderer works and is NOT exposed in learner-facing index.html navigation
  const htmlOut = funnel.renderInternalFunnelSummaryHtml(scopedToA);
  assert(htmlOut.includes('data-m6-3-internal-funnel="true"'));
  assert(htmlOut.includes('Unsupported Taxonomy Gap'));
  const indexHtml = fs.readFileSync(path.join(repoRoot, 'index.html'), 'utf8');
  assert.strictEqual(indexHtml.includes('renderInternalFunnelSummaryHtml'), false, 'Internal funnel summary must not be mounted in learner UI');
});
