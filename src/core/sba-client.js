/**
 * QCoach Studio — W1.2 Server-Backed Assessment (SBA) Client Adapter (WP3)
 *
 * Frozen Policy & Security Invariants:
 * - Signed-in at assessment completion ONLY (verified via QCoach.auth); guest
 *   evidence stays strictly local and is NEVER retroactively backfilled.
 * - Online-only direct submission; ZERO offline queue or deferred retry cache.
 * - Wave 1 instruments ONLY: `ukulele` and `guitar`. Other instruments never
 *   create SBA sessions or server evidence.
 * - Zero raw audio upload or retention; local DSP stays on-device.
 * - Phase 1 trust is `server_attested`; score origin `client_calculated`.
 * - No progression gates or capstones activated (`blocksGuidedPath === false`).
 * - On any submission failure, returns truthful status:
 *   "Not saved — will not count toward mastery."
 * - Owner mastery read uses `public.sba_get_my_mastery_state(text)` only for
 *   the authenticated owner.
 * - Never holds or transmits `service_role` keys.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const WAVE1_SBA_INSTRUMENTS = Object.freeze(['ukulele', 'guitar']);
  const ALLOWED_REQUESTED_MODES = Object.freeze(['independent', 'guided']);
  const FAILURE_USER_MESSAGE = 'Not saved — will not count toward mastery.';
  const PROHIBITED_AUDIO_FIELDS = Object.freeze([
    'rawAudio',
    'audioBlob',
    'audioBuffer',
    'pcmFrames',
    'wavBase64'
  ]);

  function isWave1SbaInstrument(instrumentId) {
    const norm = typeof instrumentId === 'string' ? instrumentId.trim().toLowerCase() : '';
    return WAVE1_SBA_INSTRUMENTS.includes(norm);
  }

  function isOnline(navigatorOverride) {
    const nav = navigatorOverride !== undefined
      ? navigatorOverride
      : (typeof navigator !== 'undefined' ? navigator : null);
    if (!nav || typeof nav.onLine !== 'boolean') return true;
    return nav.onLine === true;
  }

  function getAuthModule(authOverride) {
    if (authOverride) return authOverride;
    if (QCoach.auth) return QCoach.auth;
    if (typeof require === 'function') {
      try { return require('./supabase-auth.js'); } catch (_) {}
    }
    return null;
  }

  async function resolveAccessToken(authMod) {
    if (!authMod) return { signedIn: false, userId: null, accessToken: null };
    if (typeof authMod.getSession === 'function') {
      const res = await authMod.getSession();
      const sess = res && res.data ? res.data.session : res;
      if (sess && sess.access_token && sess.user && sess.user.id) {
        return {
          signedIn: true,
          userId: String(sess.user.id),
          accessToken: String(sess.access_token)
        };
      }
    }
    if (typeof authMod.getCurrentUser === 'function' && typeof authMod.getAccessToken === 'function') {
      const user = await authMod.getCurrentUser();
      const token = await authMod.getAccessToken();
      if (user && user.id && token) {
        return { signedIn: true, userId: String(user.id), accessToken: String(token) };
      }
    }
    return { signedIn: false, userId: null, accessToken: null };
  }

  function stripAndValidateNoRawAudio(attempt) {
    if (!attempt || typeof attempt !== 'object' || Array.isArray(attempt)) {
      return { ok: false, reason: 'INVALID_ATTEMPT_PAYLOAD' };
    }
    for (const key of PROHIBITED_AUDIO_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(attempt, key)) {
        return { ok: false, reason: 'RAW_AUDIO_UPLOAD_PROHIBITED' };
      }
    }
    return { ok: true };
  }

  function buildFailureResult(code, extra) {
    return Object.freeze(Object.assign({
      ok: false,
      saved: false,
      countsTowardMastery: false,
      queuedOffline: false,
      errorCode: code || 'SBA_SUBMISSION_FAILED',
      userMessage: FAILURE_USER_MESSAGE
    }, extra || {}));
  }

  async function startAssessmentSession(params) {
    const p = params || {};
    const instrumentId = typeof p.instrumentId === 'string' ? p.instrumentId.trim().toLowerCase() : '';
    if (!isWave1SbaInstrument(instrumentId)) {
      return {
        ok: false,
        skipped: true,
        reason: 'NON_WAVE1_INSTRUMENT',
        countsTowardMastery: false,
        queuedOffline: false
      };
    }

    if (!isOnline(p.navigator)) {
      return buildFailureResult('OFFLINE_ONLINE_ONLY');
    }

    const authInfo = await resolveAccessToken(getAuthModule(p.authModule));
    if (!authInfo.signedIn || !authInfo.accessToken) {
      return {
        ok: false,
        skipped: true,
        guestLocalOnly: true,
        reason: 'GUEST_LOCAL_ONLY',
        countsTowardMastery: false,
        queuedOffline: false
      };
    }

    const requestedMode = p.requestedMode === undefined || p.requestedMode === null
      ? 'independent'
      : String(p.requestedMode).trim();
    if (!ALLOWED_REQUESTED_MODES.includes(requestedMode)) {
      return buildFailureResult('INVALID_REQUESTED_MODE');
    }

    const baseUrl = String(p.functionsBaseUrl || (QCoach.config && QCoach.config.SUPABASE_URL ? `${QCoach.config.SUPABASE_URL}/functions/v1` : '')).replace(/\/+$/, '');
    const fetchFn = typeof p.fetchFn === 'function' ? p.fetchFn : (typeof fetch === 'function' ? fetch : null);
    if (!baseUrl || !fetchFn) {
      return buildFailureResult('SBA_TRANSPORT_UNAVAILABLE');
    }

    try {
      const resp = await fetchFn(`${baseUrl}/assessment-session-start`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authInfo.accessToken}`
        },
        body: JSON.stringify({
          instrumentId,
          taskId: p.taskId,
          requestedMode,
          nonceHash: p.nonceHash,
          clientAppVersion: p.clientAppVersion || null
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return buildFailureResult(data.errorCode || `HTTP_${resp.status}`, { httpStatus: resp.status });
      }
      return { ok: true, session: data };
    } catch (_) {
      return buildFailureResult('NETWORK_ERROR');
    }
  }

  async function submitAssessmentAttempt(params) {
    const p = params || {};
    const instrumentId = typeof p.instrumentId === 'string' ? p.instrumentId.trim().toLowerCase() : '';
    if (!isWave1SbaInstrument(instrumentId)) {
      return {
        ok: false,
        skipped: true,
        reason: 'NON_WAVE1_INSTRUMENT',
        countsTowardMastery: false,
        queuedOffline: false
      };
    }

    const audioCheck = stripAndValidateNoRawAudio(p.attempt);
    if (!audioCheck.ok) {
      return buildFailureResult(audioCheck.reason);
    }

    // Online-only direct submission — NEVER enqueue offline
    if (!isOnline(p.navigator)) {
      return buildFailureResult('OFFLINE_ONLINE_ONLY');
    }

    // Signed-in at completion ONLY — guest evidence stays local, never backfilled
    const authInfo = await resolveAccessToken(getAuthModule(p.authModule));
    if (!authInfo.signedIn || !authInfo.accessToken) {
      return {
        ok: false,
        skipped: true,
        guestLocalOnly: true,
        reason: 'GUEST_LOCAL_ONLY',
        countsTowardMastery: false,
        queuedOffline: false
      };
    }

    const baseUrl = String(p.functionsBaseUrl || (QCoach.config && QCoach.config.SUPABASE_URL ? `${QCoach.config.SUPABASE_URL}/functions/v1` : '')).replace(/\/+$/, '');
    const fetchFn = typeof p.fetchFn === 'function' ? p.fetchFn : (typeof fetch === 'function' ? fetch : null);
    if (!baseUrl || !fetchFn) {
      return buildFailureResult('SBA_TRANSPORT_UNAVAILABLE');
    }

    try {
      const resp = await fetchFn(`${baseUrl}/assessment-attempt-submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authInfo.accessToken}`
        },
        body: JSON.stringify({
          sessionId: p.sessionId,
          nonceHash: p.nonceHash,
          idempotencyKey: p.idempotencyKey,
          attempt: p.attempt
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return buildFailureResult(data.errorCode || `HTTP_${resp.status}`, { httpStatus: resp.status });
      }
      return {
        ok: true,
        saved: true,
        countsTowardMastery: Boolean(data.qualifiesForMastery),
        queuedOffline: false,
        trustLevel: data.trustLevel || 'server_attested',
        scoreOrigin: data.scoreOrigin || 'client_calculated',
        blocksGuidedPath: false,
        result: data
      };
    } catch (_) {
      return buildFailureResult('NETWORK_ERROR');
    }
  }

  async function readMyMasteryState(params) {
    const p = params || {};
    const instrumentId = typeof p.instrumentId === 'string' ? p.instrumentId.trim().toLowerCase() : '';
    if (!isWave1SbaInstrument(instrumentId)) {
      return { ok: false, skipped: true, reason: 'NON_WAVE1_INSTRUMENT', records: [] };
    }
    const authMod = getAuthModule(p.authModule);
    const authInfo = await resolveAccessToken(authMod);
    if (!authInfo.signedIn) {
      return { ok: false, skipped: true, reason: 'AUTH_REQUIRED', records: [] };
    }
    const rpcClient = p.supabaseClient || (authMod && typeof authMod.getClient === 'function' ? authMod.getClient() : null);
    if (!rpcClient || typeof rpcClient.rpc !== 'function') {
      return { ok: false, errorCode: 'SBA_CLIENT_UNAVAILABLE', records: [] };
    }
    try {
      const { data, error } = await rpcClient.rpc('sba_get_my_mastery_state', {
        p_instrument_id: instrumentId
      });
      if (error) {
        return { ok: false, errorCode: error.code || 'MASTERY_READ_FAILED', records: [] };
      }
      return {
        ok: true,
        blocksGuidedPath: false,
        records: Array.isArray(data) ? data : (data && Array.isArray(data.records) ? data.records : [])
      };
    } catch (_) {
      return { ok: false, errorCode: 'NETWORK_ERROR', records: [] };
    }
  }

  const sbaClient = Object.freeze({
    WAVE1_SBA_INSTRUMENTS,
    ALLOWED_REQUESTED_MODES,
    FAILURE_USER_MESSAGE,
    OFFLINE_QUEUE_SUPPORTED: false,
    GUEST_BACKFILL_SUPPORTED: false,
    PROGRESSION_GATES_ACTIVE: false,
    isWave1SbaInstrument,
    startAssessmentSession,
    submitAssessmentAttempt,
    readMyMasteryState
  });

  QCoach.sbaClient = sbaClient;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = sbaClient;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
