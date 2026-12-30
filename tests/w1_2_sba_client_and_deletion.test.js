'use strict';
/**
 * QCoach Studio — W1.2-SBA Client Adapter & Account Deletion Regression Tests (R2)
 *
 * Verifies:
 * 1. C-01: startAssessmentSession defaults requestedMode to 'independent', permits 'independent' & 'guided',
 *    and rejects invalid modes (including legacy 'assessment'/'practice') before network fetch.
 * 2. Signed-in, online-only direct submission via QCoach.sbaClient (no offline queue).
 * 3. Guest evidence stays strictly local (no server call, no backfill).
 * 4. Wave 1 Ukulele & Guitar only (Piano/Bass/Harmonica/Harmonium skipped locally).
 * 5. Raw audio fields strictly rejected before network transport.
 * 6. Truthful failure message: "Not saved — will not count toward mastery."
 * 7. Owner mastery read via `sba_get_my_mastery_state` only for authenticated owner.
 * 8. DEC-SBA-10 fix + DEC-SBA-11 Option A (APPROVED — 29 Dec 2026):
 *    - `account-deletion.js` resolves `QCoach.auth` (NOT `QCoach.supabaseAuth`)
 *    - `SBA_PURGE_DELETION_CONTRACT` reflects Option A (`APPROVED_OPERATOR_MEDIATED_ASYNC`, `optionBWorkerSelected: false`)
 *    - `formatDeletionStatusForUi(status)` returns "Deletion processing" for ALL 9 non-completed states
 *      and "Account deletion complete" ONLY for `'completed'`.
 */
const test = require('node:test');
const assert = require('node:assert/strict');

const sbaClient = require('../src/core/sba-client.js');
const accountDeletion = require('../src/core/account-deletion.js');

const VALID_ATTEMPT = {
  evidenceClass: 'qualifying_assessment',
  effectiveMode: 'assessment',
  claimedScore: 91,
  claimedConfidence: 0.94,
  claimedMusicalOutcome: 'passed',
  assistanceUsed: { tempoReduction: false, backingAccompaniment: false, waitMode: false, autoSlowdown: false },
  interrupted: false,
  interruptionReasons: [],
  metricsSummary: { pitchAccuracyPct: 92 },
  clientDurationMs: 5200
};

test('C-01 sbaClient.startAssessmentSession: defaults to independent, allows guided, rejects invalid modes before fetch', async () => {
  const seenPayloads = [];
  const authModule = { getSession: async () => ({ data: { session: { access_token: 'jwt-valid', user: { id: 'u1' } } } }) };
  const fetchFn = async (url, init) => {
    seenPayloads.push(JSON.parse(init.body));
    return { ok: true, status: 201, json: async () => ({ sessionId: '00000000-0000-4000-8000-000000000001' }) };
  };

  assert.deepEqual(sbaClient.ALLOWED_REQUESTED_MODES, ['independent', 'guided']);

  // Default requestedMode -> 'independent'
  const rDefault = await sbaClient.startAssessmentSession({
    instrumentId: 'ukulele',
    taskId: 'uke.chord.c',
    rubricVersion: 'v1',
    nonceHash: 'a'.repeat(64),
    authModule,
    functionsBaseUrl: 'https://example.supabase.co/functions/v1',
    fetchFn,
    navigator: { onLine: true }
  });
  assert.equal(rDefault.ok, true);
  assert.equal(seenPayloads[0].requestedMode, 'independent');

  // Explicit 'guided' passes
  const rGuided = await sbaClient.startAssessmentSession({
    instrumentId: 'guitar',
    taskId: 'gtr.chord.g',
    rubricVersion: 'v1',
    requestedMode: 'guided',
    nonceHash: 'b'.repeat(64),
    authModule,
    functionsBaseUrl: 'https://example.supabase.co/functions/v1',
    fetchFn,
    navigator: { onLine: true }
  });
  assert.equal(rGuided.ok, true);
  assert.equal(seenPayloads[1].requestedMode, 'guided');

  // Invalid modes (including legacy 'assessment' & 'practice') fail before fetch
  const beforeCount = seenPayloads.length;
  for (const badMode of ['assessment', 'practice', 'freeplay', '']) {
    const rBad = await sbaClient.startAssessmentSession({
      instrumentId: 'ukulele',
      taskId: 'uke.chord.c',
      rubricVersion: 'v1',
      requestedMode: badMode,
      nonceHash: 'c'.repeat(64),
      authModule,
      functionsBaseUrl: 'https://example.supabase.co/functions/v1',
      fetchFn,
      navigator: { onLine: true }
    });
    assert.equal(rBad.ok, false);
    assert.equal(rBad.errorCode, 'INVALID_REQUESTED_MODE');
  }
  assert.equal(seenPayloads.length, beforeCount, 'Invalid requestedMode must never reach fetch');
});

test('WP3 sbaClient: Wave 1 Ukulele & Guitar only; non-Wave-1 instruments make zero network calls', async () => {
  let fetchCalled = 0;
  const fetchFn = async () => { fetchCalled++; return { ok: true, status: 201, json: async () => ({}) }; };
  const authModule = { getSession: async () => ({ data: { session: { access_token: 'jwt-1', user: { id: 'u1' } } } }) };

  for (const inst of ['piano', 'bass', 'harmonica', 'harmonium']) {
    const r = await sbaClient.submitAssessmentAttempt({
      instrumentId: inst,
      sessionId: '00000000-0000-4000-8000-000000000001',
      nonceHash: 'a'.repeat(64),
      idempotencyKey: '11111111-2222-4333-8444-555555555551',
      attempt: VALID_ATTEMPT,
      authModule,
      functionsBaseUrl: 'https://example.supabase.co/functions/v1',
      fetchFn,
      navigator: { onLine: true }
    });
    assert.equal(r.ok, false);
    assert.equal(r.skipped, true);
    assert.equal(r.reason, 'NON_WAVE1_INSTRUMENT');
    assert.equal(r.queuedOffline, false);
  }
  assert.equal(fetchCalled, 0);
});

test('WP3 sbaClient: Guest remains local-only (zero server calls, zero backfill)', async () => {
  let fetchCalled = 0;
  const res = await sbaClient.submitAssessmentAttempt({
    instrumentId: 'ukulele',
    sessionId: '00000000-0000-4000-8000-000000000001',
    nonceHash: 'a'.repeat(64),
    idempotencyKey: '11111111-2222-4333-8444-555555555552',
    attempt: VALID_ATTEMPT,
    authModule: { getSession: async () => ({ data: { session: null } }) },
    functionsBaseUrl: 'https://example.supabase.co/functions/v1',
    fetchFn: async () => { fetchCalled++; return { ok: true, json: async () => ({}) }; },
    navigator: { onLine: true }
  });
  assert.equal(res.ok, false);
  assert.equal(res.guestLocalOnly, true);
  assert.equal(res.countsTowardMastery, false);
  assert.equal(res.queuedOffline, false);
  assert.equal(fetchCalled, 0);
  assert.equal(sbaClient.GUEST_BACKFILL_SUPPORTED, false);
  assert.equal(sbaClient.OFFLINE_QUEUE_SUPPORTED, false);
  assert.equal(sbaClient.PROGRESSION_GATES_ACTIVE, false);
});

test('WP3 sbaClient: Offline refusal returns truthful message and NEVER queues offline', async () => {
  let fetchCalled = 0;
  const res = await sbaClient.submitAssessmentAttempt({
    instrumentId: 'guitar',
    sessionId: '00000000-0000-4000-8000-000000000001',
    nonceHash: 'a'.repeat(64),
    idempotencyKey: '11111111-2222-4333-8444-555555555553',
    attempt: VALID_ATTEMPT,
    authModule: { getSession: async () => ({ data: { session: { access_token: 'jwt-1', user: { id: 'u1' } } } }) },
    functionsBaseUrl: 'https://example.supabase.co/functions/v1',
    fetchFn: async () => { fetchCalled++; return { ok: true, json: async () => ({}) }; },
    navigator: { onLine: false }
  });
  assert.equal(res.ok, false);
  assert.equal(res.saved, false);
  assert.equal(res.countsTowardMastery, false);
  assert.equal(res.queuedOffline, false);
  assert.equal(res.userMessage, 'Not saved — will not count toward mastery.');
  assert.equal(fetchCalled, 0);
});

test('WP3 sbaClient: Raw audio fields strictly blocked before transport', async () => {
  let fetchCalled = 0;
  const res = await sbaClient.submitAssessmentAttempt({
    instrumentId: 'ukulele',
    sessionId: '00000000-0000-4000-8000-000000000001',
    nonceHash: 'a'.repeat(64),
    idempotencyKey: '11111111-2222-4333-8444-555555555554',
    attempt: Object.assign({}, VALID_ATTEMPT, { rawAudio: 'base64-pcm' }),
    authModule: { getSession: async () => ({ data: { session: { access_token: 'jwt-1', user: { id: 'u1' } } } }) },
    functionsBaseUrl: 'https://example.supabase.co/functions/v1',
    fetchFn: async () => { fetchCalled++; return { ok: true, json: async () => ({}) }; },
    navigator: { onLine: true }
  });
  assert.equal(res.ok, false);
  assert.equal(res.errorCode, 'RAW_AUDIO_UPLOAD_PROHIBITED');
  assert.equal(res.userMessage, 'Not saved — will not count toward mastery.');
  assert.equal(fetchCalled, 0);
});

test('WP3 sbaClient: Signed-in online submit succeeds (server_attested/client_calculated) and server error yields truthful message', async () => {
  const authModule = { getSession: async () => ({ data: { session: { access_token: 'jwt-valid', user: { id: 'u1' } } } }) };

  const okRes = await sbaClient.submitAssessmentAttempt({
    instrumentId: 'ukulele',
    sessionId: '00000000-0000-4000-8000-000000000001',
    nonceHash: 'a'.repeat(64),
    idempotencyKey: '11111111-2222-4333-8444-555555555555',
    attempt: VALID_ATTEMPT,
    authModule,
    functionsBaseUrl: 'https://example.supabase.co/functions/v1',
    fetchFn: async (url, init) => {
      assert.ok(url.endsWith('/assessment-attempt-submit'));
      assert.equal(init.headers.Authorization, 'Bearer jwt-valid');
      return {
        ok: true,
        status: 201,
        json: async () => ({ qualifiesForMastery: true, trustLevel: 'server_attested', scoreOrigin: 'client_calculated' })
      };
    },
    navigator: { onLine: true }
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.saved, true);
  assert.equal(okRes.countsTowardMastery, true);
  assert.equal(okRes.trustLevel, 'server_attested');
  assert.equal(okRes.scoreOrigin, 'client_calculated');
  assert.equal(okRes.blocksGuidedPath, false);

  const errRes = await sbaClient.submitAssessmentAttempt({
    instrumentId: 'ukulele',
    sessionId: '00000000-0000-4000-8000-000000000001',
    nonceHash: 'a'.repeat(64),
    idempotencyKey: '11111111-2222-4333-8444-555555555556',
    attempt: VALID_ATTEMPT,
    authModule,
    functionsBaseUrl: 'https://example.supabase.co/functions/v1',
    fetchFn: async () => ({ ok: false, status: 503, json: async () => ({ errorCode: 'SERVICE_SCHEMA_CACHE_STALE' }) }),
    navigator: { onLine: true }
  });
  assert.equal(errRes.ok, false);
  assert.equal(errRes.saved, false);
  assert.equal(errRes.countsTowardMastery, false);
  assert.equal(errRes.userMessage, 'Not saved — will not count toward mastery.');
});

test('WP3 sbaClient: Owner mastery read calls public.sba_get_my_mastery_state only when signed in', async () => {
  const calls = [];
  const authModule = {
    getSession: async () => ({ data: { session: { access_token: 'jwt-valid', user: { id: 'u1' } } } }),
    getClient: () => ({
      rpc: async (fn, args) => {
        calls.push({ fn, args });
        return { data: [{ competencyBundleId: 'uke.bundle.c', masteryStatus: 'mastery_confirmed' }], error: null };
      }
    })
  };
  const res = await sbaClient.readMyMasteryState({ instrumentId: 'ukulele', authModule });
  assert.equal(res.ok, true);
  assert.equal(res.blocksGuidedPath, false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].fn, 'sba_get_my_mastery_state');
  assert.deepEqual(calls[0].args, { p_instrument_id: 'ukulele' });
});

test('WP4 DEC-SBA-10 & DEC-SBA-11 Option A: QCoach.auth resolution, approved Option A contract, and truthful UI status', () => {
  const prevAuth = globalThis.QCoach && globalThis.QCoach.auth;
  const prevLegacy = globalThis.QCoach && globalThis.QCoach.supabaseAuth;
  try {
    globalThis.QCoach = globalThis.QCoach || {};
    const mockAuth = { signOut: async () => ({ error: null }), __marker: 'QCoach.auth' };
    globalThis.QCoach.auth = mockAuth;
    delete globalThis.QCoach.supabaseAuth;

    const resolved = accountDeletion.getAuthModule();
    assert.equal(resolved, mockAuth, 'getAuthModule() must resolve QCoach.auth');

    const c = accountDeletion.SBA_PURGE_DELETION_CONTRACT;
    assert.equal(c.decisionId, 'DEC-SBA-11');
    assert.equal(c.selectedOption, 'Option A');
    assert.equal(c.orchestrationStatus, 'APPROVED_OPERATOR_MEDIATED_ASYNC');
    assert.equal(c.optionBWorkerSelected, false);
    assert.equal(c.browserCanInvokePurge, false);
    assert.equal(c.serviceRoleCanInvokePurge, false);
    assert.equal(c.publicPurgeWrapperAllowed, false);

    // C-08: UI MUST NEVER say complete until status === 'completed'
    const nonCompletedStates = [
      'pending',
      'access_blocked',
      'awaiting_approvals',
      'approved_for_operator',
      'purge_in_progress',
      'purge_verified',
      'identity_deletion_pending',
      'failed_retryable',
      'reconciliation_required'
    ];
    assert.equal(Object.keys(accountDeletion.DEC_SBA_11A_STATES).length, 10);
    for (const st of nonCompletedStates) {
      const ui = accountDeletion.formatDeletionStatusForUi(st);
      assert.equal(ui.completed, false, `State ${st} must NOT be complete`);
      assert.equal(ui.label, 'Deletion processing', `State ${st} must show Deletion processing`);
    }
    const doneUi = accountDeletion.formatDeletionStatusForUi('completed');
    assert.equal(doneUi.completed, true);
    assert.equal(doneUi.label, 'Account deletion complete');
  } finally {
    if (prevAuth === undefined) delete globalThis.QCoach.auth;
    else globalThis.QCoach.auth = prevAuth;
    if (prevLegacy !== undefined) globalThis.QCoach.supabaseAuth = prevLegacy;
  }
});

test('R4-05 / R4-14: account-deletion adapter enforces server reauth proof and signed-out receipt status recovery', async () => {
  const mem = new Map();
  const storage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k)
  };
  const calls = [];
  let signedOut = false;

  // Fail-closed when server rejects reauth proof (even if client claims fresh timestamp)
  const staleAuthMod = {
    getClient: () => ({
      rpc: async (fn, args) => {
        calls.push({ fn, args });
        if (fn === 'sba_issue_reauth_proof') {
          return { data: null, error: { message: 'REAUTH_EXPIRED' } };
        }
        return { data: null, error: { message: 'should not reach create' } };
      }
    }),
    signOut: async () => { signedOut = true; }
  };
  const staleAdapter = accountDeletion.createSbaDeletionRequestAdapter({ authModule: staleAuthMod, storage });
  const staleRes = await staleAdapter({ userId: 'u-1', sessionId: 'sess-1', reauthenticatedAtMs: Date.now() });
  assert.equal(staleRes.ok, false);
  assert.equal(staleRes.code, 'REAUTH_REQUIRED');
  assert.equal(calls.filter((c) => c.fn === 'sba_create_deletion_request').length, 0);
  assert.equal(signedOut, false);

  // Happy path with server-issued proof + signed-out receipt status check
  const receiptHex = 'c'.repeat(64);
  const proofHex = 'd'.repeat(64);
  const liveAuthMod = {
    getClient: () => ({
      rpc: async (fn, args) => {
        if (fn === 'sba_issue_reauth_proof') {
          return { data: { proofId: 'p-1', proofToken: proofHex, sessionId: 'sess-1', authTime: '2026-12-30T10:00:00Z', expiresAt: '2026-12-30T10:05:00Z' }, error: null };
        }
        if (fn === 'sba_create_deletion_request') {
          assert.equal(args.p_reauth_proof_token, proofHex);
          return { data: { requestId: '11111111-1111-4111-8111-111111111111', idempotencyKey: args.p_idempotency_key, status: 'awaiting_approvals', completed: false, receiptToken: receiptHex, accessBlockedAt: '2026-12-30T10:00:05Z', submittedAt: '2026-12-30T10:00:05Z' }, error: null };
        }
        if (fn === 'sba_check_deletion_receipt_status') {
          if (args.p_receipt_token === receiptHex) {
            return { data: { found: true, status: 'completed', submittedAt: '2026-12-30T10:00:05Z', completedAt: '2026-12-30T10:15:00Z', notificationStatus: 'sent' }, error: null };
          }
          return { data: { found: false }, error: null };
        }
        return { data: null, error: { message: 'unknown' } };
      }
    }),
    signOut: async (opts) => { if (opts && opts.scope === 'global') signedOut = true; }
  };

  const liveAdapter = accountDeletion.createSbaDeletionRequestAdapter({ authModule: liveAuthMod, storage });
  const liveRes = await liveAdapter({ userId: 'u-1', sessionId: 'sess-1' });
  assert.equal(liveRes.status, 'pending_async');
  assert.equal(liveRes.receiptToken, receiptHex);
  assert.equal(signedOut, true);

  const statusRes = await accountDeletion.checkSignedOutDeletionStatus({ authModule: liveAuthMod, storage });
  assert.equal(statusRes.found, true);
  assert.equal(statusRes.status, 'completed');
  assert.equal(statusRes.notificationStatus, 'sent');
  assert.equal(statusRes.ui.label, 'Account deletion complete');

  const probeRes = await accountDeletion.checkSignedOutDeletionStatus({ authModule: liveAuthMod, receiptToken: 'e'.repeat(64) });
  assert.equal(probeRes.found, false);
});
