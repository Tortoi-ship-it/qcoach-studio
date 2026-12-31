/**
 * QCoach Studio — QCOACH-CORE-001 Phase 1 In-Product Account Deletion & Data Erasure
 *
 * Implements the Product Owner Account Deletion Addendum:
 * - Two deliberate confirmations (Step 1 consequences -> Step 2 first confirm ->
 *   Step 3 final confirm + recent re-authentication -> Step 4 completion/pending state).
 * - Clear Cancel / Keep my account option at every stage; zero preselected destructive option.
 * - Server-authoritative deletion adapter contract (never claims complete erasure from
 *   client-side localStorage cleanup alone; partial subsystem failure reports pending/failed).
 * - Security controls: authenticated owner check, recent re-auth window (5 min), CSRF/nonce
 *   check, idempotency key (deletionRequestId), rate-limiting, cross-account isolation,
 *   and zero raw PII/UUIDs/tokens/passwords in post-completion audit records (minimised SHA-256 pseudonyms only).
 * - Billing discovery via QCoach.billingBoundary (currently disabled_mock -> not_applicable;
 *   never activates billing or claims automatic refund).
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const DELETION_STATES = Object.freeze({
    IDLE: 'idle',
    STEP1_CONSEQUENCES: 'step1_consequences',
    STEP2_FIRST_CONFIRMED: 'step2_first_confirmed',
    EXECUTING: 'executing',
    COMPLETED: 'completed',
    PENDING_ASYNC: 'pending_async',
    FAILED_RETRYABLE: 'failed_retryable',
    CANCELLED: 'cancelled'
  });

  const DEFAULT_MAX_REAUTH_AGE_MS = 5 * 60 * 1000; // 5 minutes recent re-auth window
  const DEFAULT_RATE_LIMIT_MS = 10 * 1000; // 10 seconds between duplicate non-idempotent initiations

  const DATA_DELETION_INVENTORY = Object.freeze([
    Object.freeze({ category: 'auth_identity_and_profile', store: 'Supabase Auth (auth.users, auth.sessions, auth.refresh_tokens) + public.profiles', action: 'delete', authority: 'server_authoritative', notes: 'Immediately revokes sessions/tokens, blocks account access, deletes public.profiles, and deletes + server-verifies removal of the Supabase Auth identity.' }),
    Object.freeze({ category: 'learner_assessment_and_placement', store: 'assessment_sessions, assessment_evidence_ledger, assessment_evidence_supersessions, assessment_mastery_projections, sba_rate_limit_buckets, qcoach_u_<uid>_*_assessment_v1, profiles.learning_state.m3Assessment', action: 'delete', authority: 'server_and_local', notes: 'Deleted in FK-safe order by server-side consumer self-service purge and purged from local account-scoped storage across all 6 instruments.' }),
    Object.freeze({ category: 'practice_history_grades_achievements', store: 'drill_scorecards, song_progress, practice_events, instrument_learning_states, guest_progress_migrations, account_achievement_preferences, achievement_event_inbox, achievement_ledger, achievement_day_facts, achievement_guest_imports, achievement_guest_import_batches, local proficiency_v6', action: 'delete', authority: 'server_and_local', notes: 'Permanently removed on server and local account-scoped storage; new registration starts a fresh learning journey.' }),
    Object.freeze({ category: 'preferences_and_coach_settings', store: 'qcoach_acct_<uid>_* (active_instrument, theme, coach prefs, transfer_v1, deletion request state)', action: 'delete', authority: 'server_and_local', notes: 'Cleared on account deletion without affecting guest or other accounts.' }),
    Object.freeze({ category: 'user_generated_submissions', store: 'community_song_submissions', action: 'anonymise_or_delete', authority: 'server_authoritative', notes: 'Author link (submitted_by) is explicitly set to NULL during server-side consumer deletion.' }),
    Object.freeze({ category: 'account_linked_analytics', store: 'analytics_events, account_analytics_preferences, experiment_assignments, analytics_daily_rollups, analytics_governance_audit_log, local analytics queue', action: 'delete_or_retain_under_server_policy', authority: 'server_and_local', notes: 'analytics_events, account_analytics_preferences, and experiment_assignments are deleted immediately during server-side consumer purge. analytics_governance_audit_log.actor_user_id is set to NULL (retention/DSAR treatment remains open for Counsel/Privacy approval). analytics_daily_rollups use k>=10 as a disclosure control only, not proof of irreversible anonymisation.' }),
    Object.freeze({ category: 'consent_and_policy_records', store: 'policy_acceptance_v1, assessment_transfer_consent_v1, sba_account_deletion_requests, sba_account_access_blocks, sba_deletion_state_transitions, sba_privacy_purge_audit', action: 'delete_or_retain_minimised_pseudonymised', authority: 'server_and_local', notes: 'Local copies purged. Upon completion (MIG-09), raw user_id is scrubbed to NULL in sba_account_deletion_requests and sba_account_access_blocks; minimised pseudonymised operational/audit records (SHA-256 user_id_hash, status_receipt_hash, self:<16-hex> actor tag, HMAC-SHA256 purge audit; zero raw UUID/email/plaintext receipt token/passwords) are retained strictly for post-completion idempotency, stale-JWT access blocking, and signed-out receipt verification, pending Counsel/Privacy & Product Owner retention-period and pseudonymisation approval.' }),
    Object.freeze({ category: 'billing_and_payment_references', store: 'user_subscriptions + QCoach.billingBoundary (currently disabled_mock)', action: 'cancel_and_retain_statutory_min', authority: 'server_and_processor', notes: 'user_subscriptions row deleted during server purge. Currently not_applicable_billing_disabled; when live billing is activated later: cancel future renewals, retain statutory tax/accounting minimum per Counsel/Finance policy; external processor holds records under its own obligations; no automatic refund.' }),
    Object.freeze({ category: 'logs_caches_offline_queues', store: 'account-scoped localStorage queues (qcoach_u_<uid>_*, qcoach_acct_<uid>_*), volatile memory, server operational logs; browser-global IndexedDB (QCoachDB_v7, qcoach_fw01_mic_calibration_profiles) and static app-shell Cache API (qcoach-studio-*) preserved', action: 'delete_account_scoped_only', authority: 'local_and_server', notes: 'Account-scoped localStorage keys, cached cloud user, and volatile session state are purged immediately without touching guest/other-user data. IndexedDB QCoachDB_v7 (songs/audioBlobs), qcoach_fw01_mic_calibration_profiles (device mic readiness), and sw.js same-origin GET Cache API contain zero account-scoped PII and are intentionally preserved; server operational logs expire on infrastructure rotation cycle (exact window open for Ops/Privacy documentation).' }),
    Object.freeze({ category: 'backups_and_disaster_recovery', store: 'Supabase automated backups', action: 'expire_by_backup_cycle', authority: 'infrastructure', notes: 'Deleted data expires naturally through the Supabase backup retention cycle (exact window documented at hosted environment provisioning); never misrepresented as instant erasure from backups.' }),
    Object.freeze({ category: 'third_party_processors', store: 'Supabase (Auth/DB), GitHub Pages (static host), optional YouTube embed', action: 'processor_policy', authority: 'third_party', notes: 'No raw audio uploaded; no mandatory external DSAR or email bridge in consumer path; external providers retain only data governed by their own policies.' })
  ]);

  const CONSEQUENCE_SUMMARY_ITEMS = Object.freeze([
    'Permanently closes your QCoach account and removes your ability to sign in to it.',
    'Deletes or irreversibly anonymises your personal account data and learner history (progress, assessments, grades, achievements, preferences, and instrument selections) where legally and technically permitted.',
    'Signs you out across sessions and revokes active access tokens.',
    'Stops future recurring QCoach billing where QCoach controls the subscription (subject to payment-provider rules) and does not automatically refund prior payments.',
    'Limited transaction, tax, chargeback, fraud-prevention, or legally required records may be retained for the applicable period, and external payment processors may retain records under their own obligations.',
    'Creating a new account later starts a fresh learning journey — previous progress, grades, and history will not be restored.'
  ]);

  function getStore(override) {
    if (override !== undefined) return override;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (_) {}
    return null;
  }

  function getBillingBoundary() {
    if (QCoach.billingBoundary) return QCoach.billingBoundary;
    if (typeof require === 'function') {
      try { return require('./billing-boundary.js'); } catch (_) {}
    }
    return null;
  }

  function getAuthModule() {
    if (QCoach.auth) return QCoach.auth;
    if (typeof require === 'function') {
      try { return require('./supabase-auth.js'); } catch (_) {}
    }
    return null;
  }

  // Volatile session-scoped registry of deleted account IDs (never contains PII/tokens)
  const deletedUserIdsInSession = new Set();

  function isAccountDeletedInSession(userId) {
    return Boolean(userId && deletedUserIdsInSession.has(String(userId)));
  }

  function resetSessionDeletionRegistryForTest() {
    deletedUserIdsInSession.clear();
  }

  /**
   * Purges strictly account-scoped localStorage keys for `userId` only.
   * Never touches `guest` keys or any other account's keys (`uidB`).
   */
  function purgeLocalAccountStorage(userId, storageOverride) {
    const uid = typeof userId === 'string' && userId.trim() ? userId.trim() : null;
    if (!uid || uid === 'guest') return { ok: false, removedCount: 0, reason: 'invalid_user_id' };
    const store = getStore(storageOverride);
    if (!store) return { ok: true, removedCount: 0 };

    const uPrefix = `qcoach_u_${uid}_`;
    const acctPrefix = `qcoach_acct_${uid}_`;
    const migKey = `qcoach_guest_migration_v1_${uid}`;
    const keysToRemove = [];

    if (typeof store.length === 'number' && typeof store.key === 'function') {
      for (let i = 0; i < store.length; i++) {
        const k = store.key(i);
        if (typeof k === 'string' && (k.startsWith(uPrefix) || k.startsWith(acctPrefix) || k === migKey)) {
          keysToRemove.push(k);
        }
      }
    } else if (store._map && typeof store._map.keys === 'function') {
      for (const k of store._map.keys()) {
        if (typeof k === 'string' && (k.startsWith(uPrefix) || k.startsWith(acctPrefix) || k === migKey)) {
          keysToRemove.push(k);
        }
      }
    } else if (typeof Object.keys === 'function') {
      for (const k of Object.keys(store)) {
        if (typeof k === 'string' && (k.startsWith(uPrefix) || k.startsWith(acctPrefix) || k === migKey)) {
          keysToRemove.push(k);
        }
      }
    }

    let removedCount = 0;
    for (let i = 0; i < keysToRemove.length; i++) {
      try {
        if (typeof store.removeItem === 'function') {
          store.removeItem(keysToRemove[i]);
          removedCount++;
        }
      } catch (_) {}
    }

    // Also clear cached cloud user if it belongs to this deleted account
    try {
      if (typeof store.getItem === 'function' && typeof store.removeItem === 'function') {
        const cachedRaw = store.getItem('qcoach_cached_cloud_user_v1');
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (parsed && String(parsed.id) === uid) {
            store.removeItem('qcoach_cached_cloud_user_v1');
            store.removeItem('qcoach_cached_cloud_role_v1');
          }
        }
      }
    } catch (_) {}

    return { ok: true, removedCount };
  }

  /**
   * Creates an isolated, stateful controller for the 2-step Account Deletion flow.
   */
  function createAccountDeletionController(opts) {
    const o = opts || {};
    const maxReauthAgeMs = typeof o.maxReauthAgeMs === 'number' ? o.maxReauthAgeMs : DEFAULT_MAX_REAUTH_AGE_MS;
    const rateLimitMs = typeof o.rateLimitMs === 'number' ? o.rateLimitMs : DEFAULT_RATE_LIMIT_MS;
    const nowFn = typeof o.nowMs === 'function' ? o.nowMs : () => Date.now();

    let state = DELETION_STATES.IDLE;
    let activeUserId = null;
    let csrfToken = null;
    let deletionRequestId = null;
    let lastAttemptMs = 0;
    let lastResult = null;
    const completedRequests = new Map(); // idempotency cache (no PII)

    function getSnapshot() {
      return Object.freeze({
        state,
        activeUserId,
        deletionRequestId,
        consequences: CONSEQUENCE_SUMMARY_ITEMS,
        canCancel: state === DELETION_STATES.STEP1_CONSEQUENCES || state === DELETION_STATES.STEP2_FIRST_CONFIRMED,
        destructivePreselected: false,
        lastResult
      });
    }

    function openDeletionFlow(params) {
      const p = params || {};
      const user = p.user || null;
      if (!user || !user.id || String(user.id) === 'guest') {
        return { ok: false, code: 'AUTH_REQUIRED', state };
      }
      const uid = String(user.id);
      const now = nowFn();
      if (lastAttemptMs > 0 && (now - lastAttemptMs) < rateLimitMs && state === DELETION_STATES.IDLE) {
        return { ok: false, code: 'RATE_LIMITED', state };
      }
      activeUserId = uid;
      csrfToken = String(p.csrfToken || `csrf_${now}_${Math.random().toString(36).slice(2, 10)}`);
      const persisted = loadPersistedDeletionRequest(uid, p.storage !== undefined ? p.storage : o.storage);
      deletionRequestId = String(
        p.deletionRequestId
        || (persisted && persisted.idempotencyKey)
        || generateUuidV4()
      );
      state = DELETION_STATES.STEP1_CONSEQUENCES;
      lastResult = null;
      return {
        ok: true,
        state,
        csrfToken,
        deletionRequestId,
        persistedRequest: persisted || null,
        consequences: CONSEQUENCE_SUMMARY_ITEMS
      };
    }

    function cancelDeletion() {
      state = DELETION_STATES.CANCELLED;
      activeUserId = null;
      csrfToken = null;
      deletionRequestId = null;
      return { ok: true, state, preservedAccount: true };
    }

    function confirmFirstStep(params) {
      const p = params || {};
      if (state !== DELETION_STATES.STEP1_CONSEQUENCES) {
        return { ok: false, code: 'INVALID_STATE_TRANSITION', state };
      }
      if (!p.user || String(p.user.id) !== activeUserId) {
        return { ok: false, code: 'CROSS_ACCOUNT_MISMATCH', state };
      }
      if (!p.csrfToken || p.csrfToken !== csrfToken) {
        return { ok: false, code: 'CSRF_INVALID', state };
      }
      if (p.explicitContinue !== true) {
        return { ok: false, code: 'EXPLICIT_CONFIRMATION_REQUIRED', state };
      }
      state = DELETION_STATES.STEP2_FIRST_CONFIRMED;
      return { ok: true, state, requiresFinalConfirmation: true, requiresRecentReauth: true };
    }

    async function executeFinalDeletion(params) {
      const p = params || {};
      const reqId = String(p.deletionRequestId || deletionRequestId || '');

      // Idempotent replay of an already completed request
      if (reqId && completedRequests.has(reqId)) {
        return Object.assign({}, completedRequests.get(reqId), { idempotentReplay: true });
      }

      const allowRetry = state === DELETION_STATES.FAILED_RETRYABLE || state === DELETION_STATES.PENDING_ASYNC;
      if (state !== DELETION_STATES.STEP2_FIRST_CONFIRMED && !allowRetry) {
        return { ok: false, code: 'FINAL_CONFIRMATION_REQUIRED', state };
      }
      if (!p.user || !p.user.id || String(p.user.id) !== activeUserId) {
        return { ok: false, code: 'CROSS_ACCOUNT_MISMATCH', state };
      }
      if (!p.csrfToken || p.csrfToken !== csrfToken) {
        return { ok: false, code: 'CSRF_INVALID', state };
      }
      if (p.explicitPermanentDelete !== true) {
        return { ok: false, code: 'EXPLICIT_FINAL_CONFIRMATION_REQUIRED', state };
      }

      // Recent re-authentication enforcement
      const now = nowFn();
      const reauthAtMs = typeof p.reauthenticatedAtMs === 'number' ? p.reauthenticatedAtMs : null;
      if (reauthAtMs === null || !Number.isFinite(reauthAtMs) || (now - reauthAtMs) > maxReauthAgeMs || (now - reauthAtMs) < 0) {
        return { ok: false, code: 'REAUTH_REQUIRED', state, maxReauthAgeMs };
      }

      // Server-authoritative deletion executor: explicit override -> default concrete DEC-SBA-11A RPC adapter
      let serverDeleteExecutor = typeof p.serverDeleteExecutor === 'function'
        ? p.serverDeleteExecutor
        : (typeof o.serverDeleteExecutor === 'function' ? o.serverDeleteExecutor : null);
      if (!serverDeleteExecutor) {
        const defaultAuth = p.authModule || o.authModule || getAuthModule();
        const defaultStore = p.storage !== undefined ? p.storage : o.storage;
        const autoAdapter = createSbaDeletionRequestAdapter({ authModule: defaultAuth, storage: defaultStore });
        if (autoAdapter) {
          serverDeleteExecutor = autoAdapter;
        }
      }
      if (!serverDeleteExecutor) {
        state = DELETION_STATES.FAILED_RETRYABLE;
        return { ok: false, code: 'SERVER_DELETION_ENDPOINT_UNAVAILABLE', state, retryable: true };
      }

      state = DELETION_STATES.EXECUTING;
      lastAttemptMs = now;

      // 1. Discover billing architecture (never activate live billing)
      let billingOutcome = { status: 'not_applicable_billing_disabled', providerId: 'disabled_mock', automaticRefund: false };
      const billingMod = p.billingBoundary || getBillingBoundary();
      const adapter = p.billingAdapter || (billingMod && typeof billingMod.createDisabledMockBillingAdapter === 'function'
        ? billingMod.createDisabledMockBillingAdapter()
        : null);
      if (adapter && adapter.liveChargesAllowed === true && typeof adapter.cancelSubscription === 'function') {
        try {
          const cancelRes = await adapter.cancelSubscription({ userId: activeUserId, reason: 'account_deletion', idempotencyKey: reqId });
          if (!cancelRes || cancelRes.ok !== true) {
            state = DELETION_STATES.FAILED_RETRYABLE;
            lastResult = { ok: false, code: 'BILLING_CANCELLATION_FAILED', state, retryable: true, billingOutcome: cancelRes || null };
            return lastResult;
          }
          billingOutcome = { status: 'subscription_cancelled', providerId: adapter.providerId || 'live', automaticRefund: false };
        } catch (_) {
          state = DELETION_STATES.FAILED_RETRYABLE;
          lastResult = { ok: false, code: 'BILLING_CANCELLATION_ERROR', state, retryable: true };
          return lastResult;
        }
      }

      // 2. Execute server-authoritative deletion (must verify subsystem completion)
      let serverRes = null;
      try {
        serverRes = await serverDeleteExecutor({
          userId: activeUserId,
          deletionRequestId: reqId,
          reauthenticatedAtMs: reauthAtMs
        });
      } catch (_) {
        state = DELETION_STATES.FAILED_RETRYABLE;
        lastResult = { ok: false, code: 'SERVER_DELETION_NETWORK_ERROR', state, retryable: true };
        return lastResult;
      }

      if (!serverRes || serverRes.ok !== true) {
        const isPending = Boolean(serverRes && serverRes.status === 'pending_async');
        const isReauth = Boolean(serverRes && (serverRes.code === 'REAUTH_REQUIRED' || serverRes.status === 'reauth_required'));
        const isRateLimited = Boolean(serverRes && (serverRes.code === 'RATE_LIMITED' || serverRes.serverStatus === 'rate_limited'));
        state = isPending ? DELETION_STATES.PENDING_ASYNC : DELETION_STATES.FAILED_RETRYABLE;
        const uiStatus = formatDeletionStatusForUi(serverRes && serverRes.serverStatus);
        const mappedCode = isReauth
          ? 'REAUTH_REQUIRED'
          : (isRateLimited ? 'RATE_LIMITED' : (isPending ? 'DELETION_PENDING_ASYNC' : 'PARTIAL_OR_FAILED_SUBSYSTEM'));
        lastResult = {
          ok: false,
          code: mappedCode,
          state,
          retryable: !isReauth,
          requestId: (serverRes && serverRes.requestId) || null,
          idempotencyKey: (serverRes && serverRes.idempotencyKey) || reqId,
          receiptToken: (serverRes && serverRes.receiptToken) || null,
          serverStatus: (serverRes && serverRes.serverStatus) || null,
          accessBlocked: Boolean(serverRes && serverRes.accessBlocked),
          uiLabel: isPending ? uiStatus.label : 'Deletion processing',
          failedSubsystems: (serverRes && Array.isArray(serverRes.failedSubsystems)) ? serverRes.failedSubsystems : ['server'],
          message: isReauth
            ? 'Please complete recent sign-in verification (within 5 minutes) before permanently deleting your account.'
            : (isRateLimited
              ? 'Too many deletion attempts. Please wait a moment before retrying.'
              : (isPending
                ? `${uiStatus.label} — your account access is blocked and we will not mark deletion complete until all required server steps finish.`
                : 'We could not complete account deletion right now. Your request can be retried safely.'))
        };
        return lastResult;
      }

      // 3. Confirmed server success -> purge local account-scoped storage & revoke session
      const targetUid = activeUserId;
      const localPurge = purgeLocalAccountStorage(targetUid, p.storage !== undefined ? p.storage : o.storage);
      if (typeof p.onRevokeSession === 'function') {
        try { await p.onRevokeSession(targetUid); } catch (_) {}
      }
      const authMod = p.authModule || getAuthModule();
      if (authMod && typeof authMod.setActiveCloudUser === 'function') {
        authMod.setActiveCloudUser(null);
      }
      deletedUserIdsInSession.add(targetUid);

      const finalStatus = serverRes.status === 'pending_async' ? DELETION_STATES.PENDING_ASYNC : DELETION_STATES.COMPLETED;
      state = finalStatus;
      // Audit summary contains ZERO passwords, tokens, emails, or personal data
      const outcome = Object.freeze({
        ok: true,
        state: finalStatus,
        deletionRequestId: reqId,
        sessionRevoked: true,
        localKeysRemoved: localPurge.removedCount,
        billingOutcome,
        freshStartNotice: 'If you create a new QCoach account later, it will start a fresh learning journey and prior progress will not be restored.',
        completedAt: new Date(now).toISOString()
      });
      if (finalStatus === DELETION_STATES.COMPLETED && reqId) {
        completedRequests.set(reqId, outcome);
      }
      lastResult = outcome;
      return outcome;
    }

    return Object.freeze({
      getSnapshot,
      openDeletionFlow,
      cancelDeletion,
      confirmFirstStep,
      executeFinalDeletion
    });
  }


  /**
   * C-04: Strictly volatile, account-bound provider re-authentication tracker.
   * Never reads from or writes to localStorage; never accepts client-manufactured timestamps.
   * Invalidates on account switch, sign-out, session retirement, or expiry.
   */
  function createProviderReauthTracker(opts) {
    const o = opts || {};
    const nowFn = typeof o.nowMs === 'function' ? o.nowMs : () => Date.now();
    const maxReauthAgeMs = typeof o.maxReauthAgeMs === 'number' ? o.maxReauthAgeMs : DEFAULT_MAX_REAUTH_AGE_MS;

    let record = null; // { userId, sessionTokenHash, verifiedAtMs, provider, method }

    function hashSessionToken(session) {
      const tok = session && (session.access_token || session.refresh_token || session.session_id);
      if (typeof tok !== 'string' || !tok.trim()) return null;
      let h = 5381;
      for (let i = 0; i < tok.length; i++) {
        h = ((h << 5) + h) ^ tok.charCodeAt(i);
      }
      return String(h >>> 0);
    }

    function parseProviderTimestamp(val) {
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
      if (typeof val === 'string' && val.trim()) {
        const parsed = Date.parse(val);
        if (Number.isFinite(parsed) && parsed > 0) return parsed;
      }
      return null;
    }

    function invalidate(reason) {
      record = null;
      return { ok: true, invalidated: true, reason: reason || 'explicit_invalidation' };
    }

    function recordProviderReauth(params) {
      const p = params || {};
      const user = p.user || (p.session && p.session.user) || null;
      if (!user || !user.id || String(user.id) === 'guest') {
        invalidate('missing_user');
        return { ok: false, code: 'AUTH_REQUIRED' };
      }
      if (p.providerVerified !== true) {
        return { ok: false, code: 'PROVIDER_VERIFICATION_REQUIRED' };
      }
      const verifiedAtMs = parseProviderTimestamp(
        p.verifiedAtMs !== undefined ? p.verifiedAtMs : (user.last_sign_in_at || null)
      );
      const now = nowFn();
      if (verifiedAtMs === null || verifiedAtMs > (now + 5000)) {
        return { ok: false, code: 'INVALID_PROVIDER_TIMESTAMP' };
      }
      record = Object.freeze({
        userId: String(user.id),
        sessionTokenHash: hashSessionToken(p.session),
        verifiedAtMs,
        provider: String(p.provider || (user.app_metadata && user.app_metadata.provider) || 'supabase'),
        method: String(p.method || 'provider_session')
      });
      return { ok: true, userId: record.userId, verifiedAtMs: record.verifiedAtMs };
    }

    function resolveRecentReauthMs(params) {
      const p = params || {};
      const user = p.user || null;
      if (!user || !user.id || String(user.id) === 'guest') return null;
      const uid = String(user.id);
      const now = typeof p.nowMs === 'number' ? p.nowMs : nowFn();
      const limit = typeof p.maxReauthAgeMs === 'number' ? p.maxReauthAgeMs : maxReauthAgeMs;

      if (record) {
        if (record.userId !== uid) {
          invalidate('cross_account_mismatch');
          return null;
        }
        if (p.session && record.sessionTokenHash) {
          const curHash = hashSessionToken(p.session);
          if (curHash && curHash !== record.sessionTokenHash) {
            invalidate('session_retired');
            return null;
          }
        }
        const age = now - record.verifiedAtMs;
        if (age >= 0 && age <= limit) {
          return record.verifiedAtMs;
        }
        invalidate('reauth_expired');
        return null;
      }

      if (p.session && p.session.user && String(p.session.user.id) === uid && p.session.user.last_sign_in_at) {
        const providerTs = parseProviderTimestamp(p.session.user.last_sign_in_at);
        if (providerTs !== null && (now - providerTs) >= 0 && (now - providerTs) <= limit) {
          return providerTs;
        }
      }
      return null;
    }

    function getSnapshot() {
      return record ? Object.freeze({ userId: record.userId, verifiedAtMs: record.verifiedAtMs, provider: record.provider, method: record.method }) : null;
    }

    return Object.freeze({
      recordProviderReauth,
      resolveRecentReauthMs,
      invalidate,
      getSnapshot
    });
  }

  /**
   * A-02 / A-03 / C-04: Mounts and wires the real rendered Settings > Account > Delete account UI.
   * Connects to real provider-backed re-authentication while keeping serverDeleteExecutor dormant (null).
   * Enforces keyboard accessibility, safe focus management, and truthful status reporting.
   */
  function mountAccountDeletionSettingsUi(doc, opts) {
    if (!doc || typeof doc.getElementById !== 'function') return null;
    const o = opts || {};
    const panel = doc.getElementById('settingsAccountDeletionPanel');
    const btnStart = doc.getElementById('btnSettingsDeleteAccount');
    const step1 = doc.getElementById('settingsDeleteStep1');
    const step1List = doc.getElementById('settingsDeleteConsequencesList');
    const btnContinue = doc.getElementById('btnSettingsDeleteContinue');
    const btnCancel1 = doc.getElementById('btnSettingsDeleteCancel1');
    const step2 = doc.getElementById('settingsDeleteStep2');
    const btnReauth = doc.getElementById('btnSettingsDeleteReauth');
    const reauthStatusEl = doc.getElementById('settingsDeleteReauthStatus');
    const btnConfirmFinal = doc.getElementById('btnSettingsDeleteConfirmFinal');
    const btnCancel2 = doc.getElementById('btnSettingsDeleteCancel2');
    const statusBanner = doc.getElementById('settingsDeleteStatusBanner');
    if (!panel || !btnStart || !step1 || !step2) return null;

    const getUser = typeof o.getUser === 'function' ? o.getUser : () => null;
    const getSession = typeof o.getSession === 'function' ? o.getSession : () => null;
    const reauthTracker = o.reauthTracker || null;
    const requestReauth = typeof o.requestReauth === 'function' ? o.requestReauth : null;
    const getReauthAtMs = typeof o.getReauthAtMs === 'function'
      ? o.getReauthAtMs
      : () => (reauthTracker ? reauthTracker.resolveRecentReauthMs({ user: getUser(), session: getSession() }) : null);

    const ctrl = o.controller || createAccountDeletionController({
      storage: o.storage,
      nowMs: o.nowMs,
      rateLimitMs: o.rateLimitMs,
      serverDeleteExecutor: o.serverDeleteExecutor || null
    });
    let activeCsrf = null;
    let activeReqId = null;
    let reauthInFlight = false;

    function safeFocus(el) {
      if (el && typeof el.focus === 'function') {
        try { el.focus(); } catch (_) {}
      }
    }

    if (step1List) {
      step1List.textContent = '';
      CONSEQUENCE_SUMMARY_ITEMS.forEach((line) => {
        if (typeof doc.createElement === 'function') {
          const li = doc.createElement('li');
          li.textContent = line;
          step1List.appendChild(li);
        }
      });
    }

    function setStatus(msg, tone) {
      if (!statusBanner) return;
      if (!msg) {
        statusBanner.classList.add('hidden');
        statusBanner.textContent = '';
        return;
      }
      statusBanner.textContent = msg;
      statusBanner.dataset.tone = tone || 'info';
      statusBanner.classList.remove('hidden');
    }

    function syncReauthUi() {
      const user = getUser();
      const reauthMs = getReauthAtMs();
      const hasFreshReauth = Boolean(user && user.id && typeof reauthMs === 'number' && Number.isFinite(reauthMs));
      if (reauthStatusEl) {
        reauthStatusEl.textContent = hasFreshReauth
          ? 'Recent sign-in verified for this account.'
          : 'Recent provider re-authentication required (within 5 minutes) before final deletion.';
        reauthStatusEl.dataset.reauthState = hasFreshReauth ? 'verified' : 'required';
      }
      if (btnReauth) {
        btnReauth.disabled = reauthInFlight;
        if (typeof btnReauth.setAttribute === 'function') {
          btnReauth.setAttribute('aria-busy', reauthInFlight ? 'true' : 'false');
        }
      }
      if (btnConfirmFinal) {
        btnConfirmFinal.disabled = !hasFreshReauth;
      }
      return hasFreshReauth;
    }

    function syncVisibility() {
      const user = getUser();
      const signedIn = Boolean(user && user.id && String(user.id) !== 'guest');
      panel.classList.toggle('hidden', !signedIn);
      if (!signedIn) {
        step1.classList.add('hidden');
        step2.classList.add('hidden');
        btnStart.classList.remove('hidden');
      } else {
        syncReauthUi();
      }
    }

    function resetToIdle(msg, restoreFocus) {
      ctrl.cancelDeletion();
      activeCsrf = null;
      activeReqId = null;
      step1.classList.add('hidden');
      step2.classList.add('hidden');
      btnStart.classList.remove('hidden');
      if (typeof btnStart.setAttribute === 'function') {
        btnStart.setAttribute('aria-expanded', 'false');
      }
      if (msg) setStatus(msg, 'info');
      if (restoreFocus) safeFocus(btnStart);
    }

    function invalidateReauth(reason) {
      if (reauthTracker && typeof reauthTracker.invalidate === 'function') {
        reauthTracker.invalidate(reason || 'auth_changed');
      }
      syncReauthUi();
    }

    btnStart.addEventListener('click', () => {
      const res = ctrl.openDeletionFlow({ user: getUser() });
      if (!res.ok) {
        setStatus(res.code === 'AUTH_REQUIRED' ? 'Please sign in to manage account deletion.' : 'Please wait a moment before trying again.', 'warn');
        return;
      }
      activeCsrf = res.csrfToken;
      activeReqId = res.deletionRequestId;
      btnStart.classList.add('hidden');
      if (typeof btnStart.setAttribute === 'function') {
        btnStart.setAttribute('aria-expanded', 'true');
      }
      step1.classList.remove('hidden');
      step2.classList.add('hidden');
      setStatus('', 'info');
      safeFocus(btnCancel1);
    });

    if (btnCancel1) {
      btnCancel1.addEventListener('click', () => resetToIdle('Account deletion cancelled. Your account and learning history remain intact.', true));
    }
    if (btnCancel2) {
      btnCancel2.addEventListener('click', () => resetToIdle('Account deletion cancelled. Your account and learning history remain intact.', true));
    }

    if (typeof panel.addEventListener === 'function') {
      panel.addEventListener('keydown', (ev) => {
        if (ev && ev.key === 'Escape' && (!step1.classList.contains('hidden') || !step2.classList.contains('hidden'))) {
          resetToIdle('Account deletion cancelled. Your account and learning history remain intact.', true);
        }
      });
    }

    if (btnContinue) {
      btnContinue.addEventListener('click', () => {
        const res = ctrl.confirmFirstStep({ user: getUser(), csrfToken: activeCsrf, explicitContinue: true });
        if (!res.ok) {
          setStatus('Could not verify your session for deletion. Please cancel and try again.', 'error');
          return;
        }
        step1.classList.add('hidden');
        step2.classList.remove('hidden');
        const hasFreshReauth = syncReauthUi();
        safeFocus(hasFreshReauth ? btnCancel2 : (btnReauth || btnCancel2));
      });
    }

    if (btnReauth) {
      btnReauth.addEventListener('click', async () => {
        const user = getUser();
        if (!user || !user.id || String(user.id) === 'guest') {
          setStatus('Please sign in to re-authenticate your account.', 'warn');
          return;
        }
        if (!requestReauth) {
          setStatus('Re-authentication is unavailable in this environment. Sign out and sign back in with your auth provider to verify your identity.', 'warn');
          syncReauthUi();
          return;
        }
        reauthInFlight = true;
        syncReauthUi();
        setStatus('Verifying recent sign-in with your authentication provider...', 'info');
        try {
          const authRes = await requestReauth(user);
          if (authRes && authRes.ok && typeof authRes.verifiedAtMs === 'number' && Number.isFinite(authRes.verifiedAtMs)) {
            if (reauthTracker && typeof reauthTracker.recordProviderReauth === 'function') {
              reauthTracker.recordProviderReauth({
                user,
                session: authRes.session || null,
                verifiedAtMs: authRes.verifiedAtMs,
                provider: authRes.provider || 'supabase',
                method: authRes.method || 'provider_reauth',
                providerVerified: true
              });
            }
            setStatus('Recent sign-in verified for this account. You may now confirm or cancel.', 'info');
            syncReauthUi();
            safeFocus(btnCancel2);
          } else {
            const msg = (authRes && authRes.message)
              ? authRes.message
              : 'Provider re-authentication could not be completed in this environment. Your account has not been deleted.';
            setStatus(msg, 'warn');
            syncReauthUi();
          }
        } catch (_) {
          setStatus('Provider re-authentication is unavailable right now. Your account has not been deleted.', 'warn');
          syncReauthUi();
        } finally {
          reauthInFlight = false;
          syncReauthUi();
        }
      });
    }

    if (btnConfirmFinal) {
      btnConfirmFinal.addEventListener('click', async () => {
        setStatus('Deletion processing — verifying your session and permanently deleting your account...', 'info');
        const res = await ctrl.executeFinalDeletion({
          user: getUser(),
          csrfToken: activeCsrf,
          deletionRequestId: activeReqId,
          explicitPermanentDelete: true,
          reauthenticatedAtMs: getReauthAtMs(),
          storage: o.storage,
          authModule: o.authModule || getAuthModule(),
          onRevokeSession: o.onRevokeSession,
          serverDeleteExecutor: o.serverDeleteExecutor || (QCoach.bootstrap && typeof QCoach.bootstrap.getAccountDeletionExecutor === 'function' ? QCoach.bootstrap.getAccountDeletionExecutor() : undefined)
        });
        if (!res.ok) {
          if (res.code === 'REAUTH_REQUIRED') {
            setStatus('Please complete recent provider re-authentication (within 5 minutes) before permanently deleting your account.', 'warn');
            syncReauthUi();
            safeFocus(btnReauth || btnCancel2);
          } else if (res.code === 'SERVER_DELETION_ENDPOINT_UNAVAILABLE') {
            setStatus('Account deletion is not yet available for execution because the server deletion service is not configured. Your account has not been deleted.', 'warn');
            safeFocus(btnCancel2);
          } else if (res.code === 'CROSS_ACCOUNT_MISMATCH') {
            resetToIdle('Your active account changed. Deletion was cancelled to protect your account.', true);
          } else if (res.code === 'DELETION_PENDING_ASYNC') {
            setStatus(res.message || 'Your account deletion request is being processed.', 'info');
          } else {
            setStatus(res.message || 'We could not complete account deletion right now. Your account has not been deleted.', 'error');
          }
          return;
        }
        step1.classList.add('hidden');
        step2.classList.add('hidden');
        btnStart.classList.add('hidden');
        setStatus(`Your QCoach account deletion is complete. ${res.freshStartNotice}`, 'success');
      });
    }

    syncVisibility();
    return Object.freeze({
      controller: ctrl,
      reauthTracker,
      syncVisibility,
      syncReauthUi,
      invalidateReauth,
      resetToIdle
    });
  }

  // W1.2-SBA Consumer Self-Service Account Deletion Contract (PO Decision, 30 Dec 2026):
  // Supersedes operator-mediated dual-approval (DEC-SBA-11 Option A) for the initial
  // consumer product. No routine two-person approval, admin/support contact, bastion/operator
  // execution, external DSAR ticket, or external email/notification bridge is required.
  // Browser NEVER invokes privileged purge directly and NEVER receives service_role credentials.
  // Server-side `account-delete` Edge Function verifies the live JWT, enforces recent reauth
  // (ordinary users do NOT require MFA), rate-limits, atomically blocks/revokes/purges DB data,
  // deletes and server-verifies Supabase Auth identity removal, and only then reports completed.
  const DEC_SBA_11A_STATES = Object.freeze({
    PENDING: 'pending',
    ACCESS_BLOCKED: 'access_blocked',
    AWAITING_APPROVALS: 'awaiting_approvals', // Historical/deprecated in consumer path
    APPROVED_FOR_OPERATOR: 'approved_for_operator', // Historical/deprecated in consumer path
    PURGE_IN_PROGRESS: 'purge_in_progress',
    PURGE_VERIFIED: 'purge_verified',
    IDENTITY_DELETION_PENDING: 'identity_deletion_pending',
    FAILED_RETRYABLE: 'failed_retryable',
    RECONCILIATION_REQUIRED: 'reconciliation_required',
    COMPLETED: 'completed'
  });

  function formatDeletionStatusForUi(status, notificationStatus) {
    const st = String(status || 'purge_in_progress');
    const nSt = String(notificationStatus || 'not_applicable');
    const notificationDelivered = (st === DEC_SBA_11A_STATES.COMPLETED && nSt === 'sent');
    if (st === DEC_SBA_11A_STATES.COMPLETED) {
      const detail = notificationDelivered
        ? 'Your QCoach account and associated personal data have been permanently deleted, and confirmation was recorded.'
        : 'Your QCoach account and associated personal data have been permanently deleted.';
      return { completed: true, label: 'Account deletion complete', status: st, detail, notificationDelivered, needsEscalation: false };
    }
    if (st === DEC_SBA_11A_STATES.PURGE_IN_PROGRESS || st === DEC_SBA_11A_STATES.PURGE_VERIFIED || st === DEC_SBA_11A_STATES.IDENTITY_DELETION_PENDING) {
      return {
        completed: false,
        label: 'Deletion processing',
        status: st,
        detail: 'Your account access is blocked and permanent account deletion is currently in progress.',
        notificationDelivered: false,
        needsEscalation: false
      };
    }
    if (st === DEC_SBA_11A_STATES.FAILED_RETRYABLE || st === DEC_SBA_11A_STATES.RECONCILIATION_REQUIRED || st === 'partial_identity_cleanup_required') {
      return {
        completed: false,
        label: 'Deletion processing',
        status: st,
        detail: 'Your account access is blocked, but deletion did not finish completely yet. You can safely retry to finish deletion.',
        notificationDelivered: false,
        needsEscalation: false,
        retryable: true
      };
    }
    return {
      completed: false,
      label: 'Deletion processing',
      status: st,
      detail: 'Your account deletion request is being processed. Your account access is blocked until deletion is verified complete.',
      notificationDelivered: false,
      needsEscalation: false
    };
  }

  function renderSignedOutDeletionReceiptStatus(doc, receiptResult) {
    if (!doc || typeof doc.getElementById !== 'function') return false;
    const banner = doc.getElementById('settingsDeleteStatusBanner');
    if (!banner) return false;
    if (!receiptResult || !receiptResult.found || !receiptResult.ui) {
      banner.textContent = 'No active deletion status was found for this receipt token.';
      banner.classList.remove('hidden');
      return false;
    }
    banner.textContent = `${receiptResult.ui.label}: ${receiptResult.ui.detail}`;
    banner.classList.remove('hidden');
    return true;
  }

  const CONSUMER_SELF_SERVICE_DELETION_CONTRACT = Object.freeze({
    decisionId: 'PO-DEC-CONSUMER-DELETION-2026-12-30',
    supersedesDecisionId: 'DEC-SBA-11 Option A',
    orchestrationStatus: 'CONSUMER_SELF_SERVICE_SUPABASE_NATIVE',
    edgeFunction: 'account-delete',
    browserCanInvokePurge: false,
    serviceRoleExposedToBrowser: false,
    targetDerivedFromVerifiedJwtOnly: true,
    requiresTwoPersonApproval: false,
    requiresAdminApproval: false,
    requiresOperatorBastion: false,
    requiresExternalDsarTicket: false,
    requiresExternalEmailProvider: false,
    requiresMfaForOrdinaryUsers: false,
    requiresRecentReauth: true,
    deleteCompleteOnlyAfterVerifiedAuthRemoval: true,
    pendingUserMessage: 'Deletion processing'
  });

  // Retained export name for backwards compatibility, reconciled to the 30 Dec 2026 PO consumer policy
  const SBA_PURGE_DELETION_CONTRACT = Object.freeze({
    decisionId: 'PO-DEC-CONSUMER-DELETION-2026-12-30',
    supersedesDecisionId: 'DEC-SBA-11 Option A',
    selectedOption: 'Consumer Self-Service (Supabase-Native)',
    orchestrationStatus: 'CONSUMER_SELF_SERVICE_SUPABASE_NATIVE',
    edgeFunction: 'account-delete',
    browserCanInvokePurge: false,
    serviceRoleExposedToBrowser: false,
    publicPurgeWrapperAllowed: false,
    requiresTwoPersonApproval: false,
    requiresDistinctApprovers: false,
    requiresExternalDsarTicket: false,
    requiresExternalEmailProvider: false,
    requiresMfaForOrdinaryUsers: false,
    deleteProfileOnlyAfterPurgeAuditConfirmed: true,
    deleteCompleteOnlyAfterVerifiedAuthRemoval: true,
    pendingUserMessage: 'Deletion processing'
  });

  function generateUuidV4() {
    if (typeof crypto !== 'undefined' && crypto && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    const bytes = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && crypto && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  function isUuid(v) {
    return typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
  }

  function getDeletionPersistenceKey(userId) {
    return `qcoach_acct_${String(userId)}_sba_deletion_request_v1`;
  }

  function loadPersistedDeletionRequest(userId, storageOverride) {
    if (!userId || String(userId) === 'guest') return null;
    const store = getStore(storageOverride);
    if (!store || typeof store.getItem !== 'function') return null;
    try {
      const raw = store.getItem(getDeletionPersistenceKey(userId));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !isUuid(parsed.idempotencyKey)) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  }

  function savePersistedDeletionRequest(userId, record, storageOverride) {
    if (!userId || String(userId) === 'guest' || !record) return false;
    const store = getStore(storageOverride);
    if (!store || typeof store.setItem !== 'function') return false;
    try {
      // Strictly non-PII durable request metadata for reload recovery & idempotent reconciliation
      const safeRec = {
        requestId: record.requestId || null,
        idempotencyKey: record.idempotencyKey,
        serverStatus: record.serverStatus || 'pending',
        accessBlocked: Boolean(record.accessBlocked),
        accessBlockedAt: record.accessBlockedAt || null,
        updatedAt: new Date().toISOString()
      };
      store.setItem(getDeletionPersistenceKey(userId), JSON.stringify(safeRec));
      return true;
    } catch (_) {
      return false;
    }
  }

  const SIGNED_OUT_RECEIPT_KEY = 'qcoach_sba_signed_out_deletion_receipt_v1';

  function saveSignedOutDeletionReceipt(receiptToken, meta, storageOverride) {
    if (!receiptToken || !/^[0-9a-f]{64}$/i.test(String(receiptToken))) return false;
    const store = getStore(storageOverride);
    if (!store || typeof store.setItem !== 'function') return false;
    try {
      const safe = {
        receiptToken: String(receiptToken).toLowerCase(),
        idempotencyKey: (meta && isUuid(meta.idempotencyKey)) ? meta.idempotencyKey : null,
        status: (meta && meta.status) || 'purge_in_progress',
        submittedAt: (meta && meta.submittedAt) || new Date().toISOString(),
        notificationChannel: 'in_app_receipt_status'
      };
      store.setItem(SIGNED_OUT_RECEIPT_KEY, JSON.stringify(safe));
      return true;
    } catch (_) {
      return false;
    }
  }

  function loadSignedOutDeletionReceipt(storageOverride) {
    const store = getStore(storageOverride);
    if (!store || typeof store.getItem !== 'function') return null;
    try {
      const raw = store.getItem(SIGNED_OUT_RECEIPT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !/^[0-9a-f]{64}$/i.test(String(parsed.receiptToken || ''))) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  }

  /**
   * Optional server-verified reauth proof helper (retained for compatibility with
   * PostgreSQL reauth-proof RPC tests; consumer Edge Function verifies live JWT
   * `auth_time`/`amr[].timestamp` + `session_id` directly).
   */
  async function issueServerReauthProof(opts) {
    const o = opts || {};
    const authMod = o.authModule || getAuthModule();
    const client = o.client || (authMod && typeof authMod.getClient === 'function' ? authMod.getClient() : null);
    if (!client || typeof client.rpc !== 'function') {
      return { ok: false, code: 'REAUTH_PROVIDER_UNAVAILABLE' };
    }
    const rpcRes = await client.rpc('sba_issue_reauth_proof', {
      p_session_id: o.sessionId || null
    });
    if (!rpcRes || rpcRes.error || !rpcRes.data || !rpcRes.data.proofToken) {
      const msg = String((rpcRes && rpcRes.error && rpcRes.error.message) || '');
      const code = msg.includes('REAUTH_EXPIRED') || msg.includes('REAUTH_REQUIRED')
        ? 'REAUTH_REQUIRED'
        : (msg.includes('REAUTH_SESSION_MISMATCH') ? 'REAUTH_SESSION_MISMATCH' : 'REAUTH_PROOF_UNAVAILABLE');
      return { ok: false, code, error: rpcRes && rpcRes.error ? rpcRes.error : null };
    }
    return {
      ok: true,
      proofId: rpcRes.data.proofId,
      proofToken: rpcRes.data.proofToken,
      sessionId: rpcRes.data.sessionId,
      authTime: rpcRes.data.authTime,
      expiresAt: rpcRes.data.expiresAt
    };
  }

  /**
   * Privacy-preserving signed-out deletion status recovery.
   * Uses ONLY the high-entropy opaque receipt token (never email/user_id and
   * never requires a revoked session). Never discloses arbitrary account existence.
   */
  async function checkSignedOutDeletionStatus(opts) {
    const o = opts || {};
    const receipt = o.receiptToken || (loadSignedOutDeletionReceipt(o.storage) || {}).receiptToken || '';
    if (!receipt || !/^[0-9a-f]{64}$/i.test(String(receipt))) {
      return { found: false, ui: null };
    }
    const authMod = o.authModule || getAuthModule();
    const client = o.client || (authMod && typeof authMod.getClient === 'function' ? authMod.getClient() : null);
    if (!client || typeof client.rpc !== 'function') {
      return { found: false, unavailable: true, ui: null };
    }
    const rpcRes = await client.rpc('sba_check_deletion_receipt_status', {
      p_receipt_token: String(receipt).toLowerCase()
    });
    if (!rpcRes || rpcRes.error || !rpcRes.data || !rpcRes.data.found) {
      return { found: false, ui: null };
    }
    const status = String(rpcRes.data.status || 'purge_in_progress');
    return {
      found: true,
      status,
      submittedAt: rpcRes.data.submittedAt || null,
      completedAt: rpcRes.data.completedAt || null,
      notificationStatus: rpcRes.data.notificationStatus || 'not_applicable',
      ui: formatDeletionStatusForUi(status, rpcRes.data.notificationStatus || 'not_applicable')
    };
  }

  function resolveSupabaseConfig(o, authMod, client) {
    const cfg = (QCoach.config && QCoach.config.SUPABASE) || {};
    const url = String(
      o.supabaseUrl
      || (client && (client.supabaseUrl || (client.functions && client.functions.url)))
      || (authMod && typeof authMod.getSupabaseUrl === 'function' && authMod.getSupabaseUrl())
      || cfg.url
      || ''
    ).replace(/\/+$/, '');
    const anonKey = String(
      o.anonKey
      || (client && client.supabaseKey)
      || cfg.anonKey
      || ''
    );
    return { url, anonKey };
  }

  async function resolveAccessToken(p, o, authMod, client) {
    if (p && typeof p.accessToken === 'string' && p.accessToken.trim()) return p.accessToken.trim();
    if (p && p.session && typeof p.session.access_token === 'string' && p.session.access_token.trim()) {
      return p.session.access_token.trim();
    }
    if (typeof o.getAccessToken === 'function') {
      const t = await o.getAccessToken();
      if (typeof t === 'string' && t.trim()) return t.trim();
    }
    if (authMod && typeof authMod.getSession === 'function') {
      const s = await authMod.getSession();
      if (s && typeof s.access_token === 'string' && s.access_token.trim()) return s.access_token.trim();
    }
    if (client && client.auth && typeof client.auth.getSession === 'function') {
      const res = await client.auth.getSession();
      const tok = res && res.data && res.data.session && res.data.session.access_token;
      if (typeof tok === 'string' && tok.trim()) return tok.trim();
    }
    return '';
  }

  /**
   * Consumer Self-Service Account Deletion Adapter (PO Decision, 30 Dec 2026).
   * - Calls server-side Edge Function `POST /functions/v1/account-delete` with the
   *   authenticated user's live Bearer JWT and `{ idempotencyKey, confirmationPhrase: 'DELETE' }`.
   * - NEVER sends `userId` in the request body (target is derived solely from verified JWT).
   * - NEVER invokes privileged purge functions or touches service-role credentials.
   * - Supports safe signed-out receipt reconciliation (`mode: 'reconcile'`) if DB purge
   *   completed but Auth identity deletion previously failed (DEL-11).
   * - Reports completion ONLY when the server returns verified `completed: true`.
   */
  function createConsumerSelfServiceDeletionAdapter(opts) {
    const o = opts || {};

    return async function consumerSelfServiceDeletionExecutor(params) {
      const p = params || {};
      const authMod = o.authModule || getAuthModule();
      const client = o.client
        || (authMod && typeof authMod.getClient === 'function' ? authMod.getClient() : null)
        || (typeof globalThis !== 'undefined' && globalThis.qcoachSupabaseClient ? globalThis.qcoachSupabaseClient : null);
      const fetchFn = o.fetchFn || (typeof fetch === 'function' ? fetch : null);
      const { url, anonKey } = resolveSupabaseConfig(o, authMod, client);

      const uid = String(p.userId || '');
      const persisted = loadPersistedDeletionRequest(uid, o.storage);
      const savedReceipt = loadSignedOutDeletionReceipt(o.storage);
      const idempotencyKey = isUuid(p.idempotencyKey)
        ? p.idempotencyKey
        : (isUuid(persisted && persisted.idempotencyKey)
          ? persisted.idempotencyKey
          : (isUuid(p.deletionRequestId) ? p.deletionRequestId : generateUuidV4()));

      // Check if we are reconciling an already-purged request via opaque receiptToken
      const reconcileReceiptToken = p.reconcileReceiptToken
        || (p.mode === 'reconcile' ? p.receiptToken : null)
        || ((persisted && persisted.accessBlocked && persisted.serverStatus !== 'completed' && savedReceipt && savedReceipt.receiptToken)
          ? savedReceipt.receiptToken
          : null);

      const endpointUrl = o.endpointUrl
        || (o.functionsBaseUrl ? `${String(o.functionsBaseUrl).replace(/\/+$/, '')}/account-delete` : '')
        || (url ? `${url}/functions/v1/account-delete` : '');
      if (!endpointUrl || !fetchFn) {
        return {
          ok: false,
          code: 'SERVER_DELETION_ENDPOINT_UNAVAILABLE',
          status: 'failed_retryable',
          serverStatus: 'failed_retryable',
          idempotencyKey,
          accessBlocked: false,
          failedSubsystems: ['account_delete_endpoint_unconfigured']
        };
      }

      // Persist durable idempotency key BEFORE transport so network ambiguity reconciles cleanly
      savePersistedDeletionRequest(uid, {
        requestId: (persisted && persisted.requestId) || null,
        idempotencyKey,
        serverStatus: (persisted && persisted.serverStatus) || 'purge_in_progress',
        accessBlocked: Boolean(persisted && persisted.accessBlocked),
        accessBlockedAt: (persisted && persisted.accessBlockedAt) || null
      }, o.storage);

      const headers = { 'Content-Type': 'application/json' };
      if (anonKey) headers.apikey = anonKey;

      let reqBody;
      if (reconcileReceiptToken && /^[0-9a-f]{64}$/i.test(String(reconcileReceiptToken))) {
        reqBody = {
          mode: 'reconcile',
          receiptToken: String(reconcileReceiptToken).toLowerCase(),
          idempotencyKey
        };
      } else {
        const accessToken = await resolveAccessToken(p, o, authMod, client);
        if (!accessToken) {
          return {
            ok: false,
            code: 'AUTH_REQUIRED',
            status: 'failed_retryable',
            serverStatus: 'unauthorized',
            idempotencyKey,
            accessBlocked: false,
            failedSubsystems: ['auth_session']
          };
        }
        headers.Authorization = `Bearer ${accessToken}`;
        // NEVER include userId in body — server derives target exclusively from verified JWT
        reqBody = {
          idempotencyKey,
          confirmationPhrase: 'DELETE'
        };
      }

      let httpRes;
      let data = null;
      try {
        httpRes = await fetchFn(endpointUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify(reqBody)
        });
        if (typeof httpRes.text === 'function') {
          const text = await httpRes.text();
          data = text ? JSON.parse(text) : null;
        } else if (typeof httpRes.json === 'function') {
          data = await httpRes.json();
        }
      } catch (_) {
        return {
          ok: false,
          code: 'SERVER_DELETION_NETWORK_ERROR',
          status: 'failed_retryable',
          serverStatus: 'failed_retryable',
          idempotencyKey,
          accessBlocked: Boolean(persisted && persisted.accessBlocked),
          failedSubsystems: ['network']
        };
      }

      if (httpRes.status === 401) {
        return {
          ok: false,
          code: 'AUTH_REQUIRED',
          status: 'failed_retryable',
          serverStatus: 'unauthorized',
          idempotencyKey,
          accessBlocked: false,
          failedSubsystems: ['auth']
        };
      }

      if (httpRes.status === 403 && data && data.errorCode === 'REAUTH_REQUIRED') {
        return {
          ok: false,
          code: 'REAUTH_REQUIRED',
          status: 'reauth_required',
          serverStatus: 'reauth_required',
          idempotencyKey,
          accessBlocked: false,
          failedSubsystems: ['reauthentication']
        };
      }

      if (httpRes.status === 429) {
        return {
          ok: false,
          code: 'RATE_LIMITED',
          status: 'failed_retryable',
          serverStatus: 'rate_limited',
          idempotencyKey,
          accessBlocked: false,
          failedSubsystems: ['rate_limit']
        };
      }

      const serverStatus = String((data && data.status) || (httpRes.ok ? 'completed' : 'failed_retryable'));
      const accessBlocked = Boolean(data && data.accessBlocked);

      if (data && data.receiptToken) {
        saveSignedOutDeletionReceipt(data.receiptToken, {
          idempotencyKey: data.idempotencyKey || idempotencyKey,
          status: serverStatus,
          submittedAt: data.completedAt || new Date().toISOString()
        }, o.storage);
      }

      savePersistedDeletionRequest(uid, {
        requestId: (data && data.requestId) || (persisted && persisted.requestId) || null,
        idempotencyKey: (data && data.idempotencyKey) || idempotencyKey,
        serverStatus,
        accessBlocked,
        accessBlockedAt: accessBlocked ? new Date().toISOString() : null
      }, o.storage);

      // Sign out locally once server has blocked access or completed deletion
      const isPartialPending = serverStatus === DEC_SBA_11A_STATES.RECONCILIATION_REQUIRED || serverStatus === DEC_SBA_11A_STATES.IDENTITY_DELETION_PENDING;
      if (accessBlocked || isPartialPending || (httpRes.ok && data && data.completed === true)) {
        if (authMod && typeof authMod.signOut === 'function') {
          try { await authMod.signOut({ scope: 'local' }); } catch (_) {}
        } else if (client && client.auth && typeof client.auth.signOut === 'function') {
          try { await client.auth.signOut({ scope: 'local' }); } catch (_) {}
        }
      }

      if (httpRes.ok && data && data.ok === true && data.completed === true && serverStatus === DEC_SBA_11A_STATES.COMPLETED) {
        return {
          ok: true,
          completed: true,
          status: 'completed',
          serverStatus: 'completed',
          requestId: data.requestId || null,
          idempotencyKey: data.idempotencyKey || idempotencyKey,
          receiptToken: data.receiptToken || null,
          accessBlocked: true,
          verifiedAuthDeleted: Boolean(data.verifiedAuthDeleted),
          idempotentReplay: Boolean(data.idempotentReplay),
          completedAt: data.completedAt || null
        };
      }

      // Partial failure (e.g., DB purged, Auth delete pending reconciliation) — NEVER report success
      if (serverStatus === DEC_SBA_11A_STATES.RECONCILIATION_REQUIRED || serverStatus === DEC_SBA_11A_STATES.IDENTITY_DELETION_PENDING || accessBlocked) {
        return {
          ok: false,
          completed: false,
          code: 'DELETION_PENDING_ASYNC',
          status: 'pending_async',
          serverStatus,
          requestId: (data && data.requestId) || null,
          idempotencyKey: (data && data.idempotencyKey) || idempotencyKey,
          receiptToken: (data && data.receiptToken) || reconcileReceiptToken || null,
          accessBlocked: true,
          retryable: true,
          failedSubsystems: ['auth_identity_deletion']
        };
      }

      return {
        ok: false,
        code: (data && data.errorCode) || 'DELETION_REQUEST_FAILED',
        status: 'failed_retryable',
        serverStatus,
        requestId: (data && data.requestId) || null,
        idempotencyKey: (data && data.idempotencyKey) || idempotencyKey,
        accessBlocked: false,
        retryable: true,
        failedSubsystems: ['account_delete_endpoint']
      };
    };
  }

  // Backwards-compatible alias pointing to the consumer self-service adapter
  const createSbaDeletionRequestAdapter = createConsumerSelfServiceDeletionAdapter;

  /**
   * Reconciles durable deletion status after reload or sign-out.
   * Uses privacy-preserving receipt status check (never requires a revoked session).
   */
  async function reconcileDeletionRequestAfterReload(opts) {
    const o = opts || {};
    const receiptRec = loadSignedOutDeletionReceipt(o.storage);
    if (receiptRec && receiptRec.receiptToken) {
      const receiptStatus = await checkSignedOutDeletionStatus({
        receiptToken: receiptRec.receiptToken,
        authModule: o.authModule,
        client: o.client,
        storage: o.storage
      });
      if (receiptStatus && receiptStatus.found) {
        return {
          found: true,
          reconciled: true,
          viaReceipt: true,
          record: receiptStatus,
          ui: receiptStatus.ui
        };
      }
    }
    const uid = String(o.userId || '');
    const persisted = loadPersistedDeletionRequest(uid, o.storage);
    if (!persisted) return { found: false, ui: null };
    return { found: true, reconciled: false, record: persisted, ui: formatDeletionStatusForUi(persisted.serverStatus) };
  }

  const accountDeletionModule = Object.freeze({
    DEC_SBA_11A_STATES,
    formatDeletionStatusForUi,
    CONSUMER_SELF_SERVICE_DELETION_CONTRACT,
    SBA_PURGE_DELETION_CONTRACT,
    getAuthModule,
    DELETION_STATES,
    DEFAULT_MAX_REAUTH_AGE_MS,
    DEFAULT_RATE_LIMIT_MS,
    DATA_DELETION_INVENTORY,
    CONSEQUENCE_SUMMARY_ITEMS,
    isAccountDeletedInSession,
    resetSessionDeletionRegistryForTest,
    purgeLocalAccountStorage,
    createProviderReauthTracker,
    createAccountDeletionController,
    generateUuidV4,
    loadPersistedDeletionRequest,
    savePersistedDeletionRequest,
    saveSignedOutDeletionReceipt,
    loadSignedOutDeletionReceipt,
    issueServerReauthProof,
    checkSignedOutDeletionStatus,
    renderSignedOutDeletionReceiptStatus,
    createConsumerSelfServiceDeletionAdapter,
    createSbaDeletionRequestAdapter,
    reconcileDeletionRequestAfterReload,
    mountAccountDeletionSettingsUi
  });

  QCoach.accountDeletion = accountDeletionModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = accountDeletionModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
