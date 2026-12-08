/**
 * QCoach Studio — M6.1 Privacy-First Client Analytics & Guided Stage Stopwatch
 *
 * Approved Product Owner Decisions:
 * - DEC-M6-01 (Option A): Strict opt-in; absent server preference == false;
 *   never queues or transmits events unless server-confirmed consent is true
 *   and age_band_flag !== 'minor_restricted'.
 * - DEC-M6-02 (Option A): Guest mode is 100% local_only — zero network calls,
 *   zero server outbox, zero silent guest-history backfill on sign-in.
 * - DEC-M6-03 (Option A): Class R7 local account outbox capped at 100 events /
 *   14 days FIFO; purged immediately on consent withdrawal or sign-out.
 * - QA-04: Guided Stage Practice Time counts strictly while transport is
 *   playing AND tab is visible; 5,000 ms segment floor, 3,600,000 ms cap.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const CONSENT_VERSION = '2026-12.v1';
  const PRACTICE_TIME_LABEL = 'Guided Stage Practice Time';
  const MAX_OUTBOX_EVENTS = 100;
  const MAX_OUTBOX_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
  const MAX_BATCH_SIZE = 25;
  const MIN_SEGMENT_MS = 5000;
  const MAX_SEGMENT_MS = 3600000; // 60 minutes
  const MAX_METADATA_BYTES = 2048;
  const SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000;

  const ALLOWED_INSTRUMENTS = Object.freeze([
    'ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'
  ]);

  const ALLOWED_SURFACES = Object.freeze([
    'learn', 'songs', 'stage', 'tuner', 'secondary', 'auth'
  ]);

  const ALLOWED_EVENT_NAMES = Object.freeze([
    'practice.session_started',
    'practice.active_segment_completed',
    'practice.drill_completed',
    'practice.song_completed',
    'practice.challenge_completed',
    'progress.grade_promoted',
    'progress.instrument_switched',
    'onboarding.started',
    'onboarding.instrument_confirmed',
    'onboarding.completed',
    'onboarding.first_practice_activated',
    'practice.attempt_exited_early',
    'audio.mic_friction_observed',
    'experiment.exposed'
  ]);

  const FORBIDDEN_METADATA_KEYS = Object.freeze([
    'email', 'display_name', 'phone', 'ip', 'ip_address',
    'lyric', 'lyrics', 'lyric_hint', 'raw_audio', 'audio_buffer',
    'title', 'entity_title', 'free_text', 'notes'
  ]);

  function getConfig() {
    if (QCoach.config) return QCoach.config;
    if (typeof require === 'function') {
      try { return require('./config.js'); } catch (_) {}
    }
    return {};
  }

  function getDiagnostics() {
    return (QCoach && QCoach.diagnostics) ? QCoach.diagnostics : null;
  }

  function getStorage(storageOverride) {
    if (storageOverride !== undefined) return storageOverride;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (_) {}
    return null;
  }

  function generateId(prefix) {
    try {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `${prefix}_${crypto.randomUUID()}`;
      }
    } catch (_) {}
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }

  function getOutboxKey(userId) {
    const cfg = getConfig();
    const pfx = (cfg.STORAGE_KEYS && cfg.STORAGE_KEYS.m6OutboxPrefix) || 'qcoach_m6_acct_';
    return `${pfx}${String(userId)}_outbox_v1`;
  }

  function containsForbiddenMetadataKey(val, depth) {
    const d = typeof depth === 'number' ? depth : 0;
    if (d > 32) return true;
    if (!val || typeof val !== 'object') return false;
    if (Array.isArray(val)) {
      for (let i = 0; i < val.length; i += 1) {
        if (containsForbiddenMetadataKey(val[i], d + 1)) return true;
      }
      return false;
    }
    for (const key of Object.keys(val)) {
      if (FORBIDDEN_METADATA_KEYS.includes(String(key).trim().toLowerCase())) {
        return true;
      }
      if (containsForbiddenMetadataKey(val[key], d + 1)) return true;
    }
    return false;
  }

  function sanitizeMetadata(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    function cloneSafe(node, depth) {
      if (depth > 32) return undefined;
      if (node === null || typeof node === 'boolean') return node;
      if (typeof node === 'number') return Number.isFinite(node) ? node : undefined;
      if (typeof node === 'string') return node.slice(0, 120);
      if (Array.isArray(node)) {
        return node.slice(0, 32).map((item) => cloneSafe(item, depth + 1)).filter((v) => v !== undefined);
      }
      if (typeof node === 'object') {
        const out = {};
        for (const key of Object.keys(node)) {
          const k = String(key).trim();
          if (!k || FORBIDDEN_METADATA_KEYS.includes(k.toLowerCase())) continue;
          const cv = cloneSafe(node[key], depth + 1);
          if (cv !== undefined) out[k] = cv;
        }
        return out;
      }
      return undefined;
    }
    const clean = cloneSafe(raw, 0) || {};
    try {
      const serialized = JSON.stringify(clean);
      if (serialized.length > MAX_METADATA_BYTES) return {};
    } catch (_) {
      return {};
    }
    return clean;
  }

  function createAnalyticsClient(deps) {
    const d = deps || {};
    const nowFn = typeof d.now === 'function' ? d.now : () => Date.now();

    let currentUserId = null;
    let sessionId = generateId('m6sess');
    let sessionLastActivityMs = nowFn();
    let seqNum = 0;
    let flushing = false;

    // Server-confirmed consent state (strict fail-closed default)
    let consentState = {
      userId: null,
      loaded: false,
      exists: false,
      analyticsConsent: false,
      experimentConsent: false,
      ageBandFlag: 'unknown',
      eligibilityEpoch: 1,
      consentVersion: CONSENT_VERSION,
      updatedAt: null
    };

    function isEnabled(opts) {
      const o = opts || {};
      if (typeof o.enabledOverride === 'boolean') return o.enabledOverride;
      if (typeof d.enabled === 'boolean') return d.enabled;
      const cfg = getConfig();
      if (cfg.APP_META && typeof cfg.APP_META.analyticsEnabled === 'boolean') {
        return cfg.APP_META.analyticsEnabled;
      }
      if (typeof cfg.ANALYTICS_ENABLED === 'boolean') {
        return cfg.ANALYTICS_ENABLED;
      }
      return true;
    }

    function getOrRotateSessionId() {
      const nowMs = nowFn();
      if ((nowMs - sessionLastActivityMs) >= SESSION_IDLE_TIMEOUT_MS) {
        sessionId = generateId('m6sess');
        seqNum = 0;
      }
      sessionLastActivityMs = nowMs;
      return sessionId;
    }

    function getConsentSnapshot() {
      return Object.freeze(Object.assign({}, consentState));
    }

    function isCollectionPermittedFor(userId) {
      if (!userId) return false; // Guest: 100% local_only
      if (!isEnabled()) return false;
      if (!consentState.loaded || !consentState.exists) return false;
      if (consentState.userId !== String(userId)) return false;
      if (consentState.analyticsConsent !== true) return false;
      if (consentState.ageBandFlag === 'minor_restricted') return false;
      return true;
    }

    function isExperimentPermittedFor(userId) {
      if (!isCollectionPermittedFor(userId)) return false;
      if (consentState.experimentConsent !== true) return false;
      // AGE-01: 'unknown' and 'minor_restricted' both fail closed pending Counsel decision
      if (consentState.ageBandFlag !== 'adult') return false;
      return true;
    }

    function readOutbox(userId, storageOverride) {
      if (!userId) return [];
      const store = getStorage(storageOverride !== undefined ? storageOverride : d.storage);
      if (!store) return [];
      try {
        const raw = store.getItem(getOutboxKey(userId));
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        const cutoff = nowFn() - MAX_OUTBOX_TTL_MS;
        return parsed.filter((ev) => {
          if (!ev || typeof ev !== 'object' || !ev.client_event_id) return false;
          const ts = Date.parse(ev.client_occurred_at);
          return Number.isFinite(ts) && ts >= cutoff;
        }).slice(-MAX_OUTBOX_EVENTS);
      } catch (_) {
        return [];
      }
    }

    function writeOutbox(userId, list, storageOverride) {
      if (!userId) return;
      const store = getStorage(storageOverride !== undefined ? storageOverride : d.storage);
      if (!store) return;
      try {
        const cutoff = nowFn() - MAX_OUTBOX_TTL_MS;
        const bounded = (Array.isArray(list) ? list : [])
          .filter((ev) => {
            if (!ev || typeof ev !== 'object' || !ev.client_event_id) return false;
            const ts = Date.parse(ev.client_occurred_at);
            return Number.isFinite(ts) && ts >= cutoff;
          })
          .slice(-MAX_OUTBOX_EVENTS);
        if (bounded.length === 0) {
          store.removeItem(getOutboxKey(userId));
        } else {
          store.setItem(getOutboxKey(userId), JSON.stringify(bounded));
        }
      } catch (err) {
        const diag = getDiagnostics();
        if (diag) diag.warn('analytics', 'Failed to persist analytics outbox', err);
      }
    }

    function clearOutbox(userId, storageOverride) {
      if (!userId) return;
      const store = getStorage(storageOverride !== undefined ? storageOverride : d.storage);
      if (!store) return;
      try {
        store.removeItem(getOutboxKey(userId));
      } catch (_) {}
    }

    function onAuthScopeChanged(nextUser, opts) {
      const o = opts || {};
      const nextUid = (nextUser && nextUser.id) ? String(nextUser.id) : null;
      if (currentUserId && currentUserId !== nextUid) {
        clearOutbox(currentUserId, o.storage);
      }
      currentUserId = nextUid;
      sessionId = generateId('m6sess');
      sessionLastActivityMs = nowFn();
      seqNum = 0;
      consentState = {
        userId: nextUid,
        loaded: false,
        exists: false,
        analyticsConsent: false,
        experimentConsent: false,
        ageBandFlag: 'unknown',
        eligibilityEpoch: 1,
        consentVersion: CONSENT_VERSION,
        updatedAt: null
      };
      return getConsentSnapshot();
    }

    async function refreshConsentFromServer(supabaseClient, user, opts) {
      const o = opts || {};
      const uid = (user && user.id) ? String(user.id) : null;
      if (!uid) {
        return onAuthScopeChanged(null, o);
      }
      if (currentUserId !== uid) {
        onAuthScopeChanged(user, o);
      }
      if (!supabaseClient || typeof supabaseClient.rpc !== 'function') {
        return getConsentSnapshot();
      }
      try {
        const res = await supabaseClient.rpc('get_my_analytics_preferences');
        if (res && !res.error && res.data && typeof res.data === 'object') {
          const data = res.data;
          consentState = {
            userId: uid,
            loaded: true,
            exists: Boolean(data.exists),
            analyticsConsent: data.analytics_consent === true && data.age_band_flag !== 'minor_restricted',
            experimentConsent: data.analytics_consent === true && data.experiment_consent === true && data.age_band_flag === 'adult',
            ageBandFlag: typeof data.age_band_flag === 'string' ? data.age_band_flag : 'unknown',
            eligibilityEpoch: Number(data.eligibility_epoch) || 1,
            consentVersion: typeof data.consent_version === 'string' ? data.consent_version : CONSENT_VERSION,
            updatedAt: data.updated_at || null
          };
          if (!consentState.analyticsConsent) {
            clearOutbox(uid, o.storage);
          }
        }
      } catch (err) {
        const diag = getDiagnostics();
        if (diag) diag.warn('analytics', 'Failed to refresh analytics consent from server', err);
      }
      return getConsentSnapshot();
    }

    async function setConsent(analyticsConsent, opts) {
      const o = opts || {};
      const user = o.user || (currentUserId ? { id: currentUserId } : null);
      const uid = (user && user.id) ? String(user.id) : null;
      const sb = o.supabaseClient || d.supabaseClient || null;
      const desired = analyticsConsent === true;

      if (!uid) {
        return { ok: false, code: 'GUEST_LOCAL_ONLY', snapshot: getConsentSnapshot() };
      }
      currentUserId = uid;

      // C-01: Immediately purge local outbox on withdrawal before network call (unconditional, no bypass)
      let localOutboxCleared = false;
      if (!desired) {
        clearOutbox(uid, o.storage);
        localOutboxCleared = true;
        consentState.analyticsConsent = false;
        consentState.experimentConsent = false;
      }

      if (!sb || typeof sb.rpc !== 'function') {
        return {
          ok: false,
          code: 'NO_SUPABASE_CLIENT',
          localOutboxCleared,
          serverErasurePending: !desired,
          snapshot: getConsentSnapshot()
        };
      }

      try {
        const res = await sb.rpc('set_analytics_consent', {
          p_analytics_consent: desired,
          p_experiment_consent: false,
          p_consent_version: CONSENT_VERSION
        });
        if (res && res.error) {
          return {
            ok: false,
            code: 'RPC_ERROR',
            error: res.error.message || 'RPC error',
            localOutboxCleared,
            serverErasurePending: !desired,
            snapshot: getConsentSnapshot()
          };
        }
        const payload = (res && res.data) || {};
        consentState = {
          userId: uid,
          loaded: true,
          exists: true,
          analyticsConsent: payload.analytics_consent === true,
          experimentConsent: payload.experiment_consent === true,
          ageBandFlag: consentState.ageBandFlag,
          consentVersion: payload.consent_version || CONSENT_VERSION,
          updatedAt: payload.updated_at || new Date(nowFn()).toISOString()
        };
        if (!consentState.analyticsConsent) {
          clearOutbox(uid, o.storage);
          localOutboxCleared = true;
        }
        return {
          ok: true,
          localOutboxCleared,
          serverErasurePending: false,
          deletedRawEvents: Number(payload.deleted_raw_events) || 0,
          snapshot: getConsentSnapshot()
        };
      } catch (err) {
        const diag = getDiagnostics();
        if (diag) diag.warn('analytics', 'set_analytics_consent failed', err);
        return {
          ok: false,
          code: 'NETWORK_ERROR',
          error: String(err && err.message || err),
          localOutboxCleared,
          serverErasurePending: !desired,
          snapshot: getConsentSnapshot()
        };
      }
    }

    async function setExperimentConsent(experimentConsent, opts) {
      const o = opts || {};
      const user = o.user || (currentUserId ? { id: currentUserId } : null);
      const uid = (user && user.id) ? String(user.id) : null;
      const sb = o.supabaseClient || d.supabaseClient || null;
      const desired = experimentConsent === true;

      if (!uid) {
        return { ok: false, code: 'GUEST_LOCAL_ONLY', snapshot: getConsentSnapshot() };
      }
      currentUserId = uid;

      // DEC-02: Cannot enable experiment opt-in unless analytics consent is active
      if (desired && (!consentState.loaded || consentState.analyticsConsent !== true)) {
        return { ok: false, code: 'ANALYTICS_CONSENT_REQUIRED', snapshot: getConsentSnapshot() };
      }
      // AGE-01: 'unknown' and 'minor_restricted' fail closed
      if (desired && consentState.ageBandFlag !== 'adult') {
        return { ok: false, code: 'AGE_BAND_INELIGIBLE', snapshot: getConsentSnapshot() };
      }
      if (!desired) {
        consentState.experimentConsent = false;
        // F-04: Purge any queued experiment.exposed events from local outbox immediately on opt-out
        const existingQueue = readOutbox(uid, o.storage);
        const filteredQueue = existingQueue.filter((ev) => ev && ev.event_name !== 'experiment.exposed');
        if (filteredQueue.length !== existingQueue.length) {
          writeOutbox(uid, filteredQueue, o.storage);
        }
      }

      if (!sb || typeof sb.rpc !== 'function') {
        return { ok: false, code: 'NO_SUPABASE_CLIENT', snapshot: getConsentSnapshot() };
      }

      try {
        const res = await sb.rpc('set_analytics_consent', {
          p_analytics_consent: consentState.analyticsConsent === true,
          p_experiment_consent: desired,
          p_consent_version: CONSENT_VERSION
        });
        if (res && res.error) {
          return { ok: false, code: 'RPC_ERROR', error: res.error.message || 'RPC error', snapshot: getConsentSnapshot() };
        }
        const payload = (res && res.data) || {};
        consentState = {
          userId: uid,
          loaded: true,
          exists: true,
          analyticsConsent: payload.analytics_consent === true,
          experimentConsent: payload.analytics_consent === true && payload.experiment_consent === true && (payload.age_band_flag || consentState.ageBandFlag) === 'adult',
          ageBandFlag: payload.age_band_flag || consentState.ageBandFlag,
          eligibilityEpoch: Number(payload.eligibility_epoch) || consentState.eligibilityEpoch || 1,
          consentVersion: payload.consent_version || CONSENT_VERSION,
          updatedAt: payload.updated_at || new Date(nowFn()).toISOString()
        };
        return { ok: true, snapshot: getConsentSnapshot() };
      } catch (err) {
        const diag = getDiagnostics();
        if (diag) diag.warn('analytics', 'setExperimentConsent failed', err);
        return { ok: false, code: 'NETWORK_ERROR', error: String(err && err.message || err), snapshot: getConsentSnapshot() };
      }
    }

    function recordEvent(input, opts) {
      try {
        const o = opts || {};
        if (!isEnabled(o)) return { queued: false, reason: 'DISABLED' };
        const user = o.user !== undefined ? o.user : (currentUserId ? { id: currentUserId } : null);
        const uid = (user && user.id) ? String(user.id) : null;

        // DEC-M6-02 Option A: Guests are strictly local_only — zero outbox, zero network
        if (!uid) {
          return { queued: false, scope: 'local_only', reason: 'GUEST_LOCAL_ONLY' };
        }

        // DEC-M6-01 Option A: Never queue if consent is unknown, absent, false, or minor_restricted
        if (!isCollectionPermittedFor(uid)) {
          return { queued: false, scope: 'account', reason: 'CONSENT_NOT_GRANTED' };
        }

        const ev = input || {};
        const eventName = String(ev.eventName || ev.event_name || '').trim();
        if (!ALLOWED_EVENT_NAMES.includes(eventName)) {
          return { queued: false, reason: 'DISALLOWED_EVENT_NAME' };
        }
        if (eventName === 'experiment.exposed') {
          if (!isExperimentPermittedFor(uid)) {
            return { queued: false, scope: 'account', reason: 'EXPERIMENT_CONSENT_OR_AGE_NOT_PERMITTED' };
          }
          const md = ev.metadata && typeof ev.metadata === 'object' ? ev.metadata : {};
          if (!md.experiment_key || !md.variant_key || !['onboarding_flow', 'learn_surface', 'stage_hud', 'coach_prompts'].includes(md.layer) ||
              md.rendered_visible !== true || md.exposure_rule !== 'variant_rendered_visible') {
            return { queued: false, scope: 'account', reason: 'INVALID_EXPERIMENT_EXPOSURE_METADATA' };
          }
        }

        const surface = String(ev.appSurface || ev.app_surface || 'stage').trim();
        if (!ALLOWED_SURFACES.includes(surface)) {
          return { queued: false, reason: 'INVALID_SURFACE' };
        }

        const instRaw = ev.instrumentId !== undefined ? ev.instrumentId : ev.instrument_id;
        const instrumentId = instRaw ? String(instRaw).trim().toLowerCase() : null;
        if (instrumentId !== null && !ALLOWED_INSTRUMENTS.includes(instrumentId)) {
          return { queued: false, reason: 'INVALID_INSTRUMENT' };
        }

        let activePlayMs = ev.activePlayMs !== undefined ? ev.activePlayMs : ev.active_play_ms;
        if (activePlayMs !== undefined && activePlayMs !== null) {
          activePlayMs = Math.round(Number(activePlayMs));
          if (!Number.isFinite(activePlayMs) || activePlayMs < 0) {
            return { queued: false, reason: 'INVALID_ACTIVE_PLAY_MS' };
          }
          if (activePlayMs > MAX_SEGMENT_MS) activePlayMs = MAX_SEGMENT_MS;
        } else {
          activePlayMs = null;
        }

        if (eventName === 'practice.active_segment_completed') {
          if (activePlayMs === null || activePlayMs < MIN_SEGMENT_MS) {
            return { queued: false, reason: 'BELOW_MIN_SEGMENT_MS' };
          }
        }

        if (ev.metadata && containsForbiddenMetadataKey(ev.metadata, 0)) {
          return { queued: false, reason: 'FORBIDDEN_METADATA_KEY' };
        }

        const cfg = getConfig();
        const appVersion = String((cfg.APP_META && cfg.APP_META.version) || '7.5.5').slice(0, 32);
        const clientEventId = String(ev.clientEventId || ev.client_event_id || generateId('m6ev')).slice(0, 128);
        const sessId = getOrRotateSessionId();
        seqNum += 1;

        const record = {
          client_event_id: clientEventId,
          event_name: eventName,
          schema_version: 1,
          session_id: sessId,
          client_seq_num: seqNum,
          instrument_id: instrumentId,
          app_surface: surface,
          app_version: appVersion,
          trust_class: 'client_reported',
          entity_id: ev.entityId ? String(ev.entityId).trim().slice(0, 180) : null,
          active_play_ms: activePlayMs,
          client_occurred_at: new Date(nowFn()).toISOString(),
          metadata: sanitizeMetadata(ev.metadata)
        };

        const queue = readOutbox(uid, o.storage);
        if (!queue.some((q) => q.client_event_id === record.client_event_id)) {
          queue.push(record);
          writeOutbox(uid, queue, o.storage);
        }
        return { queued: true, scope: 'account', event: record, outboxSize: Math.min(queue.length, MAX_OUTBOX_EVENTS) };
      } catch (err) {
        const diag = getDiagnostics();
        if (diag) diag.warn('analytics', 'recordEvent error isolated', err);
        return { queued: false, reason: 'ERROR_ISOLATED' };
      }
    }

    async function flushOutbox(opts) {
      const o = opts || {};
      if (flushing) return { ok: false, reason: 'ALREADY_FLUSHING', sent: 0 };
      if (!isEnabled(o)) return { ok: false, reason: 'DISABLED', sent: 0 };

      const user = o.user !== undefined ? o.user : (currentUserId ? { id: currentUserId } : null);
      const uid = (user && user.id) ? String(user.id) : null;
      if (!uid) return { ok: true, reason: 'GUEST_LOCAL_ONLY', sent: 0 };
      if (!isCollectionPermittedFor(uid)) {
        clearOutbox(uid, o.storage);
        return { ok: false, reason: 'CONSENT_NOT_GRANTED', sent: 0 };
      }

      const sb = o.supabaseClient || d.supabaseClient || null;
      if (!sb || typeof sb.rpc !== 'function') {
        return { ok: false, reason: 'NO_SUPABASE_CLIENT', sent: 0 };
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false && o.ignoreOffline !== true) {
        return { ok: false, reason: 'OFFLINE', sent: 0 };
      }

      const queue = readOutbox(uid, o.storage);
      if (queue.length === 0) return { ok: true, reason: 'EMPTY', sent: 0 };

      flushing = true;
      try {
        const batch = queue.slice(0, MAX_BATCH_SIZE);
        const res = await sb.rpc('ingest_analytics_events', { p_events: batch });
        if (res && res.error) {
          return { ok: false, reason: 'RPC_ERROR', error: res.error.message, sent: 0 };
        }
        const data = (res && res.data) || {};
        if (data.reason === 'CONSENT_NOT_GRANTED' || data.reason === 'MINOR_RESTRICTED') {
          consentState.analyticsConsent = false;
          clearOutbox(uid, o.storage);
          return { ok: false, reason: data.reason, sent: 0 };
        }
        if (data.ok === true) {
          const remaining = queue.slice(batch.length);
          writeOutbox(uid, remaining, o.storage);
          return {
            ok: true,
            sent: batch.length,
            accepted: Number(data.accepted) || 0,
            duplicates: Number(data.duplicates) || 0,
            rejected: Number(data.rejected) || 0,
            remaining: remaining.length
          };
        }
        return { ok: false, reason: data.reason || 'UNKNOWN_SERVER_RESPONSE', sent: 0 };
      } catch (err) {
        const diag = getDiagnostics();
        if (diag) diag.warn('analytics', 'flushOutbox error isolated', err);
        return { ok: false, reason: 'NETWORK_ERROR', sent: 0 };
      } finally {
        flushing = false;
      }
    }

    function createStagePracticeStopwatch(swOpts) {
      const so = swOpts || {};
      const swNow = typeof so.now === 'function' ? so.now : nowFn;
      const isVisibleFn = typeof so.isVisible === 'function'
        ? so.isVisible
        : () => (typeof document === 'undefined' ? true : document.visibilityState !== 'hidden');
      const onSegment = typeof so.onSegment === 'function' ? so.onSegment : null;

      let playing = false;
      let visible = isVisibleFn();
      let startedAtMs = null;
      let accumulatedMs = 0;
      let context = null;
      let intervalId = null;

      function settleElapsed() {
        if (playing && visible && startedAtMs !== null) {
          const delta = Math.max(0, swNow() - startedAtMs);
          accumulatedMs = Math.min(MAX_SEGMENT_MS, accumulatedMs + delta);
          startedAtMs = swNow();
        }
      }

      function emitAndReset(endReason) {
        settleElapsed();
        const totalMs = Math.min(MAX_SEGMENT_MS, Math.round(accumulatedMs));
        const ctx = context;
        const id = intervalId || generateId('m6seg');

        playing = false;
        startedAtMs = null;
        accumulatedMs = 0;
        intervalId = null;

        if (!ctx || totalMs < MIN_SEGMENT_MS) {
          return { emitted: false, activePlayMs: totalMs, reason: totalMs < MIN_SEGMENT_MS ? 'BELOW_MIN_SEGMENT_MS' : 'NO_CONTEXT' };
        }

        const segPayload = {
          clientEventId: id,
          eventName: 'practice.active_segment_completed',
          appSurface: 'stage',
          instrumentId: ctx.instrumentId || null,
          entityId: ctx.entityId || null,
          activePlayMs: totalMs,
          metadata: {
            activity_type: ctx.activityType || 'drill',
            end_reason: String(endReason || 'user_paused'),
            mic_active: Boolean(ctx.micActive),
            label: PRACTICE_TIME_LABEL
          }
        };

        if (onSegment) {
          try { onSegment(segPayload); } catch (_) {}
        }
        const rec = recordEvent(segPayload, { user: ctx.user });
        return { emitted: true, activePlayMs: totalMs, payload: segPayload, recordResult: rec };
      }

      return Object.freeze({
        PRACTICE_TIME_LABEL,
        MIN_SEGMENT_MS,
        MAX_SEGMENT_MS,

        start(ctx) {
          // If already playing a different activity/instrument, finalize prior segment cleanly
          if (playing && context && ctx && (context.entityId !== ctx.entityId || context.instrumentId !== ctx.instrumentId)) {
            emitAndReset('context_changed');
          }
          context = Object.assign({}, ctx || {});
          visible = isVisibleFn();
          if (!intervalId) intervalId = generateId('m6seg');
          playing = true;
          startedAtMs = visible ? swNow() : null;
          return { playing: true, visible };
        },

        pause(reason) {
          return emitAndReset(reason || 'user_paused');
        },

        stop(reason) {
          return emitAndReset(reason || 'user_exited');
        },

        complete() {
          return emitAndReset('completed');
        },

        onVisibilityChange(nextVisible) {
          const isVis = typeof nextVisible === 'boolean' ? nextVisible : isVisibleFn();
          if (!isVis) {
            if (playing) {
              const out = emitAndReset('auto_paused_blur');
              visible = false;
              return out;
            }
            visible = false;
            return { emitted: false, activePlayMs: 0, reason: 'NOT_PLAYING' };
          }
          visible = true;
          if (playing && startedAtMs === null) {
            startedAtMs = swNow();
          }
          return { emitted: false, activePlayMs: accumulatedMs, reason: 'RESUMED_VISIBLE' };
        },

        onRouteOrContextChange(reason) {
          if (playing || accumulatedMs > 0) {
            return emitAndReset(reason || 'auto_paused_nav');
          }
          context = null;
          return { emitted: false, activePlayMs: 0, reason: 'IDLE' };
        },

        getState() {
          settleElapsed();
          return Object.freeze({
            playing,
            visible,
            accumulatedMs: Math.round(accumulatedMs),
            context: context ? Object.assign({}, context) : null
          });
        }
      });
    }

    const stopwatch = createStagePracticeStopwatch();

    return Object.freeze({
      CONSENT_VERSION,
      PRACTICE_TIME_LABEL,
      MAX_OUTBOX_EVENTS,
      MAX_OUTBOX_TTL_MS,
      MAX_BATCH_SIZE,
      MIN_SEGMENT_MS,
      MAX_SEGMENT_MS,
      ALLOWED_INSTRUMENTS,
      ALLOWED_EVENT_NAMES,
      isEnabled,
      getConsentSnapshot,
      isCollectionPermittedFor,
      readOutbox,
      clearOutbox,
      isExperimentPermittedFor,
      onAuthScopeChanged,
      refreshConsentFromServer,
      setConsent,
      setExperimentConsent,
      recordEvent,
      flushOutbox,
      createStagePracticeStopwatch,
      stopwatch
    });
  }

  const defaultClient = createAnalyticsClient();

  const analyticsModule = Object.freeze({
    CONSENT_VERSION,
    PRACTICE_TIME_LABEL,
    MAX_OUTBOX_EVENTS,
    MAX_OUTBOX_TTL_MS,
    MAX_BATCH_SIZE,
    MIN_SEGMENT_MS,
    MAX_SEGMENT_MS,
    ALLOWED_INSTRUMENTS,
    ALLOWED_EVENT_NAMES,
    FORBIDDEN_METADATA_KEYS,
    getOutboxKey,
    containsForbiddenMetadataKey,
    sanitizeMetadata,
    createAnalyticsClient,
    defaultClient,
    // Convenience delegates to defaultClient
    isEnabled: defaultClient.isEnabled,
    getConsentSnapshot: defaultClient.getConsentSnapshot,
    isCollectionPermittedFor: defaultClient.isCollectionPermittedFor,
    isExperimentPermittedFor: defaultClient.isExperimentPermittedFor,
    readOutbox: defaultClient.readOutbox,
    clearOutbox: defaultClient.clearOutbox,
    onAuthScopeChanged: defaultClient.onAuthScopeChanged,
    refreshConsentFromServer: defaultClient.refreshConsentFromServer,
    setConsent: defaultClient.setConsent,
    setExperimentConsent: defaultClient.setExperimentConsent,
    recordEvent: defaultClient.recordEvent,
    flushOutbox: defaultClient.flushOutbox,
    createStagePracticeStopwatch: defaultClient.createStagePracticeStopwatch,
    stopwatch: defaultClient.stopwatch
  });

  QCoach.analytics = analyticsModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = analyticsModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
