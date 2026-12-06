/**
 * QCoach Studio — First-Run Instrument Setup & Onboarding Module (M2 / M2.3 / M2.3-R1 / M2.3-R1.1)
 * Manages versioned, resumable, dismissible onboarding across all six instruments
 * for BOTH guests and newly signed-in users without a confirmed instrument choice.
 *
 * M2.3-R1 & M2.3-R1.1 Strict Context Isolation, Async Hydration Guard & Latest-Selection Precedence:
 * - Signed-in account preference is strictly scoped to the authenticated account and
 *   NEVER reads, inherits, or confirms guest/global browser preference (`qcoach_active_instrument_v1`).
 * - Latest confirmed selection always wins during cloud hydration based on normalized UTC
 *   selection timestamps (`updatedAt` / `instrumentPreferenceUpdatedAt`, never refreshed merely by sync).
 * - Older cloud preferences never overwrite newer local selections for the same account; when local
 *   wins, `needsCloudSync: true` signals upload back to cloud without causing sync loops.
 * - Equal preference + timestamp is a clean no-op (`winner: 'equal'`, `needsCloudSync: false`).
 * - Missing or invalid timestamps are handled conservatively without clobbering newer valid selections.
 * - Async hydration epoch guard prevents stale delayed cloud responses from overwriting active state.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const ONBOARDING_SCHEMA_VERSION = 1;
  const VALID_GOALS = Object.freeze(['basics', 'songs', 'placement']);
  const VALID_SELF_REPORTED_EXPERIENCE = Object.freeze(['new', 'returning', 'experienced']);
  const PREFERENCE_STATES = Object.freeze({
    UNCONFIRMED: 'unconfirmed',
    CONFIRMED: 'confirmed',
    LEGACY_CONFIRMED: 'legacy_confirmed',
    DISMISSED: 'dismissed'
  });

  // Volatile per-scope fallback when localStorage is unavailable/blocked
  let volatileFallbackByScope = Object.create(null);
  let volatilePrefMetaByScope = Object.create(null);

  // Async hydration epoch guard (prevents stale delayed cloud responses from overwriting active context)
  let hydrationEpoch = 0;
  let activeHydrationScopeId = 'guest';

  // M6.3 in-memory lifecycle emission guard (scoped to active journey instance; zero new persistent storage keys)
  let activeJourneyByScope = Object.create(null);

  function getAnalyticsModule(override) {
    if (override) return override;
    if (QCoach && QCoach.analytics) return QCoach.analytics;
    if (typeof require === 'function') {
      try { return require('./analytics-client.js'); } catch (e) {}
    }
    return null;
  }

  function getOrCreateJourneyGuard(scopeId) {
    if (!activeJourneyByScope[scopeId]) {
      activeJourneyByScope[scopeId] = {
        startedEmitted: false,
        instrumentConfirmedEmitted: false,
        completedEmitted: false
      };
    }
    return activeJourneyByScope[scopeId];
  }

  function emitOnboardingAnalyticsEvent(eventName, payload, opts) {
    const o = opts || {};
    const user = o.user !== undefined
      ? o.user
      : (typeof root.qcoachCloudUser !== 'undefined' ? root.qcoachCloudUser : null);
    if (!user || !user.id) {
      return { queued: false, scope: 'local_only', reason: 'GUEST_LOCAL_ONLY' };
    }
    const an = getAnalyticsModule(o.analytics);
    if (!an || typeof an.recordEvent !== 'function') {
      return { queued: false, reason: 'ANALYTICS_UNAVAILABLE' };
    }
    try {
      return an.recordEvent(Object.assign({
        eventName,
        appSurface: o.appSurface || 'secondary',
        instrumentId: null,
        metadata: {}
      }, payload || {}), {
        user,
        storage: o.storage
      });
    } catch (_) {
      return { queued: false, reason: 'ERROR_ISOLATED' };
    }
  }

  /**
   * Authoritative lifecycle hook called ONLY when a user actively starts a genuine
   * onboarding journey (e.g. clicking Get Started on Welcome). Never call on render,
   * reload, hydration, or resume of an already-completed onboarding state.
   */
  function markOnboardingJourneyStarted(opts) {
    const o = opts || {};
    const scopeId = resolveScopeId(o);
    if (scopeId === 'guest') {
      return { emitted: false, reason: 'GUEST_LOCAL_ONLY' };
    }
    const existing = readOnboardingState(o);
    if (existing.completed === true) {
      return { emitted: false, reason: 'ALREADY_COMPLETED' };
    }
    const guard = getOrCreateJourneyGuard(scopeId);
    if (guard.startedEmitted) {
      return { emitted: false, reason: 'DUPLICATE_JOURNEY_START' };
    }
    const res = emitOnboardingAnalyticsEvent('onboarding.started', {
      appSurface: o.appSurface || 'secondary',
      instrumentId: null,
      metadata: {}
    }, o);
    if (res && res.queued === true) {
      guard.startedEmitted = true;
      return { emitted: true, recordResult: res };
    }
    return { emitted: false, reason: (res && res.reason) || 'NOT_QUEUED', recordResult: res };
  }

  function getConfig() {
    if (QCoach.config) return QCoach.config;
    if (typeof require === 'function') return require('./config.js');
    return {};
  }

  function getStorageModule() {
    if (QCoach.storage) return QCoach.storage;
    if (typeof require === 'function') {
      try { return require('./storage.js'); } catch (e) {}
    }
    return null;
  }

  function getRegistry(registryOverride) {
    if (registryOverride) return registryOverride;
    if (QCoach.instruments) return QCoach.instruments;
    if (typeof require === 'function') {
      try { return require('../instruments/index.js').registry; } catch (e) {}
    }
    return null;
  }

  function getStorage(storageOverride) {
    if (storageOverride !== undefined) return storageOverride;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (e) {}
    return null;
  }

  function getSupportedInstruments() {
    const cfg = getConfig();
    return (cfg.APP_META && cfg.APP_META.supportedInstruments) || [
      'ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'
    ];
  }

  function getDefaultInstrument() {
    const cfg = getConfig();
    return (cfg.APP_META && cfg.APP_META.defaultInstrument) || 'ukulele';
  }

  function isValidInstrumentId(id) {
    if (typeof id !== 'string') return false;
    const norm = id.trim().toLowerCase();
    return getSupportedInstruments().includes(norm);
  }

  /**
   * Normalizes a timestamp value into a comparable UTC ISO-8601 string and epoch ms.
   * Returns { valid: false, ms: null, iso: null } for missing, empty, or invalid inputs.
   */
  function normalizeUtcTimestamp(val) {
    if (val === null || val === undefined || val === '' || typeof val === 'boolean') {
      return { valid: false, ms: null, iso: null };
    }
    let ms = NaN;
    if (typeof val === 'number') {
      ms = Number.isFinite(val) ? val : NaN;
    } else if (val instanceof Date) {
      ms = val.getTime();
    } else if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) return { valid: false, ms: null, iso: null };
      ms = Date.parse(trimmed);
    }
    if (!Number.isFinite(ms)) {
      return { valid: false, ms: null, iso: null };
    }
    return { valid: true, ms, iso: new Date(ms).toISOString() };
  }

  function resolveScopeId(opts) {
    const options = opts || {};
    const user = options.user !== undefined
      ? options.user
      : (typeof root.qcoachCloudUser !== 'undefined' ? root.qcoachCloudUser : null);
    return (user && user.id) ? String(user.id) : 'guest';
  }

  function getOnboardingKey(opts) {
    const cfg = getConfig();
    const baseKey = (cfg.STORAGE_KEYS && cfg.STORAGE_KEYS.onboardingState) || 'qcoach_onboarding_state_v2';
    const scopeId = resolveScopeId(opts);
    return scopeId === 'guest' ? baseKey : `qcoach_u_${scopeId}_${baseKey}`;
  }

  function getPreferenceMetaKey(opts) {
    const cfg = getConfig();
    const baseKey = (cfg.STORAGE_KEYS && cfg.STORAGE_KEYS.instrumentPreferenceMeta) || 'qcoach_instrument_pref_meta_v1';
    const scopeId = resolveScopeId(opts);
    return scopeId === 'guest' ? baseKey : `qcoach_u_${scopeId}_${baseKey}`;
  }

  function getGuestInstrumentKeys() {
    const cfg = getConfig();
    return {
      guestKey: (cfg.STORAGE_KEYS && cfg.STORAGE_KEYS.guestActiveInstrument) || 'qcoach_guest_active_instrument_v1',
      legacyKey: (cfg.STORAGE_KEYS && cfg.STORAGE_KEYS.activeInstrument) || 'qcoach_active_instrument_v1'
    };
  }

  // =========================================================================
  // ASYNC PROFILE HYDRATION GUARD & DETERMINISTIC LATEST-SELECTION RESOLUTION
  // =========================================================================

  function beginAccountHydration(user) {
    hydrationEpoch += 1;
    const scopeId = (user && user.id) ? String(user.id) : 'guest';
    activeHydrationScopeId = scopeId;
    return Object.freeze({
      epoch: hydrationEpoch,
      scopeId
    });
  }

  function invalidateAccountHydration(nextUser) {
    return beginAccountHydration(nextUser || null);
  }

  function isHydrationCurrent(token, currentUser) {
    if (!token || typeof token.epoch !== 'number') return false;
    const currentScope = (currentUser && currentUser.id) ? String(currentUser.id) : 'guest';
    return token.epoch === hydrationEpoch &&
      token.scopeId === activeHydrationScopeId &&
      token.scopeId === currentScope;
  }

  function extractLocalConfirmedPreference(opts) {
    const meta = readInstrumentPreferenceMeta(opts);
    if (meta && meta.confirmed === true && isValidInstrumentId(meta.instrumentId)) {
      const ts = normalizeUtcTimestamp(meta.updatedAt || meta.confirmedAt);
      return {
        exists: true,
        instrumentId: meta.instrumentId,
        source: meta.source || 'local_explicit',
        timestamp: ts
      };
    }
    const onboard = readOnboardingState(opts);
    if (onboard.completed === true && isValidInstrumentId(onboard.selectedInstrument)) {
      const ts = normalizeUtcTimestamp(onboard.updatedAt);
      return {
        exists: true,
        instrumentId: onboard.selectedInstrument.trim().toLowerCase(),
        source: 'onboarding_record',
        timestamp: ts
      };
    }
    return {
      exists: false,
      instrumentId: null,
      source: null,
      timestamp: { valid: false, ms: null, iso: null }
    };
  }

  function extractCloudConfirmedPreference(cloudLs, cloudHasScorecards) {
    if (!cloudLs || typeof cloudLs !== 'object' || !isValidInstrumentId(cloudLs.activeInstrument)) {
      return {
        exists: false,
        instrumentId: null,
        source: null,
        explicit: false,
        timestamp: { valid: false, ms: null, iso: null }
      };
    }
    const defaultInst = getDefaultInstrument();
    const cloudInst = cloudLs.activeInstrument.trim().toLowerCase();
    const isExplicit = cloudLs.instrumentPreferenceConfirmed === true;
    const isLegacyConfirmed = (cloudInst !== defaultInst) || hasCloudLearningHistory(cloudLs, cloudHasScorecards);
    if (!isExplicit && !isLegacyConfirmed) {
      return {
        exists: false,
        instrumentId: null,
        source: null,
        explicit: false,
        timestamp: { valid: false, ms: null, iso: null }
      };
    }
    const ts = normalizeUtcTimestamp(cloudLs.instrumentPreferenceUpdatedAt || cloudLs.instrumentPreferenceConfirmedAt);
    return {
      exists: true,
      instrumentId: cloudInst,
      source: typeof cloudLs.instrumentPreferenceSource === 'string'
        ? cloudLs.instrumentPreferenceSource
        : (isExplicit ? 'cloud_profile' : 'cloud_legacy'),
      explicit: isExplicit,
      timestamp: ts
    };
  }

  /**
   * Pure deterministic comparison between an account's local confirmed preference and
   * its hydrated cloud confirmed preference.
   * Returns { winner: 'local'|'cloud'|'equal'|'none', instrumentId, selectionTimestamp, needsCloudSync, reason }.
   */
  function resolveLatestAccountPreference(params) {
    const p = params || {};
    const localPref = p.localPref || extractLocalConfirmedPreference(p);
    const cloudPref = p.cloudPref || extractCloudConfirmedPreference(p.cloudLearningState, p.cloudHasScorecards);

    // Scenario E: Neither confirmed preference exists
    if (!localPref.exists && !cloudPref.exists) {
      return {
        winner: 'none',
        instrumentId: null,
        selectionTimestamp: null,
        needsCloudSync: false,
        reason: 'no_confirmed_preference'
      };
    }

    // Scenario C: Only cloud confirmed preference exists
    if (!localPref.exists && cloudPref.exists) {
      return {
        winner: 'cloud',
        instrumentId: cloudPref.instrumentId,
        selectionTimestamp: cloudPref.timestamp.iso,
        needsCloudSync: false,
        reason: 'cloud_only'
      };
    }

    // Scenario D: Only local confirmed preference exists
    if (localPref.exists && !cloudPref.exists) {
      return {
        winner: 'local',
        instrumentId: localPref.instrumentId,
        selectionTimestamp: localPref.timestamp.iso,
        needsCloudSync: true,
        reason: 'local_only'
      };
    }

    // Both local and cloud confirmed preferences exist -> compare normalized UTC selection timestamps
    const lTs = localPref.timestamp;
    const cTs = cloudPref.timestamp;

    if (lTs.valid && cTs.valid) {
      if (lTs.ms > cTs.ms) {
        // Scenario A: Local newer than cloud -> local wins & must sync back to cloud
        return {
          winner: 'local',
          instrumentId: localPref.instrumentId,
          selectionTimestamp: lTs.iso,
          needsCloudSync: true,
          reason: 'local_newer_than_cloud'
        };
      }
      if (cTs.ms > lTs.ms) {
        // Scenario B: Cloud newer than local -> cloud wins & updates local (no upload loop)
        return {
          winner: 'cloud',
          instrumentId: cloudPref.instrumentId,
          selectionTimestamp: cTs.iso,
          needsCloudSync: false,
          reason: 'cloud_newer_than_local'
        };
      }
      // Equal timestamps
      if (localPref.instrumentId === cloudPref.instrumentId) {
        return {
          winner: 'equal',
          instrumentId: localPref.instrumentId,
          selectionTimestamp: lTs.iso,
          needsCloudSync: false,
          reason: 'equal_preference_and_timestamp'
        };
      }
      // Exact millisecond tie with differing instruments: preserve active local selection conservatively
      return {
        winner: 'local',
        instrumentId: localPref.instrumentId,
        selectionTimestamp: lTs.iso,
        needsCloudSync: false,
        reason: 'equal_timestamp_preserve_local'
      };
    }

    // Conservative handling of missing or invalid timestamps
    if (lTs.valid && !cTs.valid) {
      return {
        winner: 'local',
        instrumentId: localPref.instrumentId,
        selectionTimestamp: lTs.iso,
        needsCloudSync: true,
        reason: 'local_valid_timestamp_beats_missing_cloud_timestamp'
      };
    }
    if (!lTs.valid && cTs.valid) {
      return {
        winner: 'cloud',
        instrumentId: cloudPref.instrumentId,
        selectionTimestamp: cTs.iso,
        needsCloudSync: false,
        reason: 'cloud_valid_timestamp_beats_missing_local_timestamp'
      };
    }

    // Neither has a valid timestamp
    if (localPref.instrumentId === cloudPref.instrumentId) {
      return {
        winner: 'equal',
        instrumentId: localPref.instrumentId,
        selectionTimestamp: null,
        needsCloudSync: false,
        reason: 'equal_instrument_without_timestamps'
      };
    }
    return {
      winner: 'local',
      instrumentId: localPref.instrumentId,
      selectionTimestamp: null,
      needsCloudSync: false,
      reason: 'both_timestamps_missing_preserve_local'
    };
  }

  /**
   * Safely resolves and applies a hydrated cloud profile's instrument preference for the authenticated account.
   * - Rejects stale async responses via hydration epoch token.
   * - Never runs for guest sessions (Scenario F).
   * - Compares UTC selection timestamps so an older cloud preference NEVER overwrites a newer local selection.
   * - When cloud wins (Scenario B/C), updates local account-scoped storage and preserves cloud's exact UTC timestamp.
   * - When local wins (Scenario A/D), keeps local active and returns `needsCloudSync: true`.
   * - When equal, returns `applied: false, needsCloudSync: false` (loop-safe no-op).
   */
  function applyHydratedCloudPreference(params) {
    const p = params || {};
    if (p.token && !isHydrationCurrent(p.token, p.currentUser !== undefined ? p.currentUser : p.user)) {
      return { winner: 'none', applied: false, needsCloudSync: false, stale: true, reason: 'stale_hydration_token' };
    }
    const user = p.user;
    if (!user || !user.id) {
      return { winner: 'guest_local', applied: false, needsCloudSync: false, stale: false, reason: 'unauthenticated' };
    }

    const localPref = extractLocalConfirmedPreference({ user, storage: p.storage });
    const cloudPref = extractCloudConfirmedPreference(p.cloudLearningState, p.cloudHasScorecards);
    const resolution = resolveLatestAccountPreference({ localPref, cloudPref });

    const st = getStorageModule();
    const reg = getRegistry(p.registry);
    const prevAcctInst = st ? st.getSavedInstrumentPreference({ storage: p.storage, registry: reg, user }) : null;

    if (resolution.winner === 'cloud' && resolution.instrumentId) {
      if (st && typeof st.setActiveInstrumentId === 'function') {
        st.setActiveInstrumentId(resolution.instrumentId, p.storage, reg, user);
      }
      // Preserve cloud's exact selection timestamp (NEVER refresh to now() during sync/hydration!)
      recordExplicitInstrumentPreference(resolution.instrumentId, {
        user,
        storage: p.storage,
        source: cloudPref.source || 'cloud_profile',
        timestamp: resolution.selectionTimestamp,
        preserveMissingTimestamp: !resolution.selectionTimestamp
      });
      return {
        winner: 'cloud',
        applied: true,
        needsCloudSync: false,
        stale: false,
        instrumentId: resolution.instrumentId,
        selectionTimestamp: resolution.selectionTimestamp,
        changed: prevAcctInst !== resolution.instrumentId,
        reason: resolution.reason
      };
    }

    if (resolution.winner === 'local' && resolution.instrumentId) {
      // Ensure account-scoped active instrument matches the winning local preference
      if (st && typeof st.setActiveInstrumentId === 'function' && prevAcctInst !== resolution.instrumentId) {
        st.setActiveInstrumentId(resolution.instrumentId, p.storage, reg, user);
      }
      return {
        winner: 'local',
        applied: false,
        needsCloudSync: Boolean(resolution.needsCloudSync),
        stale: false,
        instrumentId: resolution.instrumentId,
        selectionTimestamp: resolution.selectionTimestamp,
        changed: false,
        reason: resolution.reason
      };
    }

    if (resolution.winner === 'equal') {
      if (st && typeof st.setActiveInstrumentId === 'function' && resolution.instrumentId && prevAcctInst !== resolution.instrumentId) {
        st.setActiveInstrumentId(resolution.instrumentId, p.storage, reg, user);
      }
      return {
        winner: 'equal',
        applied: false,
        needsCloudSync: false,
        stale: false,
        instrumentId: resolution.instrumentId,
        selectionTimestamp: resolution.selectionTimestamp,
        changed: false,
        reason: resolution.reason
      };
    }

    return {
      winner: 'none',
      applied: false,
      needsCloudSync: false,
      stale: false,
      instrumentId: null,
      selectionTimestamp: null,
      changed: false,
      reason: resolution.reason
    };
  }

  // =========================================================================
  // ONBOARDING & EXPLICIT PREFERENCE STATE
  // =========================================================================

  function createDefaultState() {
    return {
      schemaVersion: ONBOARDING_SCHEMA_VERSION,
      completed: false,
      dismissed: false,
      selectedInstrument: null,
      optionalGoal: null,
      optionalExperience: null,
      competencyClaim: 'self_reported_preference_only',
      updatedAt: null
    };
  }

  function readOnboardingState(opts) {
    const options = opts || {};
    const store = getStorage(options.storage);
    const key = getOnboardingKey(options);
    const scopeId = resolveScopeId(options);
    try {
      if (store && typeof store.getItem === 'function') {
        const raw = store.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            return Object.assign(createDefaultState(), {
              schemaVersion: Number(parsed.schemaVersion) || ONBOARDING_SCHEMA_VERSION,
              completed: Boolean(parsed.completed),
              dismissed: Boolean(parsed.dismissed),
              selectedInstrument: typeof parsed.selectedInstrument === 'string' ? parsed.selectedInstrument : null,
              optionalGoal: VALID_GOALS.includes(parsed.optionalGoal) ? parsed.optionalGoal : null,
              optionalExperience: VALID_SELF_REPORTED_EXPERIENCE.includes(parsed.optionalExperience) ? parsed.optionalExperience : null,
              competencyClaim: 'self_reported_preference_only',
              updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null
            });
          }
        }
      }
    } catch (e) {
      // Storage blocked or corrupted JSON — degrade safely
    }
    if (volatileFallbackByScope[scopeId]) {
      return Object.assign(createDefaultState(), volatileFallbackByScope[scopeId]);
    }
    return createDefaultState();
  }

  function writeOnboardingState(nextState, opts) {
    const options = opts || {};
    const store = getStorage(options.storage);
    const key = getOnboardingKey(options);
    const scopeId = resolveScopeId(options);
    const rawNow = (options.now && typeof options.now === 'function' ? options.now() : new Date().toISOString());
    const normNow = normalizeUtcTimestamp(rawNow);
    const normalized = Object.assign(createDefaultState(), nextState || {}, {
      schemaVersion: ONBOARDING_SCHEMA_VERSION,
      competencyClaim: 'self_reported_preference_only',
      updatedAt: normNow.valid ? normNow.iso : new Date().toISOString()
    });
    volatileFallbackByScope[scopeId] = normalized;
    let persisted = false;
    try {
      if (store && typeof store.setItem === 'function') {
        store.setItem(key, JSON.stringify(normalized));
        persisted = true;
      }
    } catch (e) {
      persisted = false;
    }
    return { state: normalized, persisted };
  }

  function readInstrumentPreferenceMeta(opts) {
    const options = opts || {};
    const store = getStorage(options.storage);
    const key = getPreferenceMetaKey(options);
    const scopeId = resolveScopeId(options);
    try {
      if (store && typeof store.getItem === 'function') {
        const raw = store.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && parsed.confirmed === true && isValidInstrumentId(parsed.instrumentId)) {
            const rawTs = parsed.updatedAt !== undefined ? parsed.updatedAt : parsed.confirmedAt;
            const ts = normalizeUtcTimestamp(rawTs);
            return {
              confirmed: true,
              instrumentId: parsed.instrumentId.trim().toLowerCase(),
              source: typeof parsed.source === 'string' ? parsed.source : 'explicit',
              updatedAt: ts.valid ? ts.iso : null,
              confirmedAt: ts.valid ? ts.iso : null
            };
          }
        }
      }
    } catch (e) {}
    if (volatilePrefMetaByScope[scopeId] && volatilePrefMetaByScope[scopeId].confirmed === true) {
      return Object.assign({}, volatilePrefMetaByScope[scopeId]);
    }
    return null;
  }

  /**
   * Records an explicit user instrument choice (from onboarding, Settings, or winning cloud hydration)
   * strictly within the active persistence context (Account or Guest).
   * - Updates UTC selection timestamp whenever the user explicitly selects an instrument.
   * - When hydrating a winning cloud preference, pass `timestamp` (and `preserveMissingTimestamp: true`
   *   if cloud lacked one) so sync/hydration never fabricates a newer selection timestamp.
   * - Never call this for fallback/default initialization.
   */
  function recordExplicitInstrumentPreference(instrumentId, opts) {
    const options = opts || {};
    const norm = typeof instrumentId === 'string' ? instrumentId.trim().toLowerCase() : '';
    if (!isValidInstrumentId(norm)) {
      return { ok: false, error: `Unsupported instrument: ${instrumentId}` };
    }
    const store = getStorage(options.storage);
    const key = getPreferenceMetaKey(options);
    const scopeId = resolveScopeId(options);

    let resolvedIso = null;
    if (options.timestamp !== undefined) {
      const parsedExplicit = normalizeUtcTimestamp(options.timestamp);
      resolvedIso = parsedExplicit.valid ? parsedExplicit.iso : null;
    } else if (!options.preserveMissingTimestamp) {
      const rawNow = (options.now && typeof options.now === 'function' ? options.now() : new Date().toISOString());
      const parsedNow = normalizeUtcTimestamp(rawNow);
      resolvedIso = parsedNow.valid ? parsedNow.iso : new Date().toISOString();
    }

    const meta = {
      confirmed: true,
      instrumentId: norm,
      source: typeof options.source === 'string' && options.source.trim() ? options.source.trim() : 'settings',
      updatedAt: resolvedIso,
      confirmedAt: resolvedIso
    };
    volatilePrefMetaByScope[scopeId] = meta;
    let persisted = false;
    try {
      if (store && typeof store.setItem === 'function') {
        store.setItem(key, JSON.stringify(meta));
        persisted = true;
      }
    } catch (e) {
      persisted = false;
    }
    return { ok: true, persisted, meta };
  }

  function clearExplicitInstrumentPreference(opts) {
    const options = opts || {};
    const store = getStorage(options.storage);
    const key = getPreferenceMetaKey(options);
    const scopeId = resolveScopeId(options);
    delete volatilePrefMetaByScope[scopeId];
    try {
      if (store && typeof store.removeItem === 'function') {
        store.removeItem(key);
      }
    } catch (e) {}
  }

  function resetVolatileStateForTests() {
    volatileFallbackByScope = Object.create(null);
    volatilePrefMetaByScope = Object.create(null);
    hydrationEpoch = 0;
    activeHydrationScopeId = 'guest';
    activeJourneyByScope = Object.create(null);
  }

  function hasNonEmptyObjectKey(store, key) {
    if (!store || typeof store.getItem !== 'function') return false;
    try {
      const raw = store.getItem(key);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      return Boolean(parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0);
    } catch (e) {
      return false;
    }
  }

  function hasGuestLearningHistory(store) {
    if (!store || typeof store.getItem !== 'function') return false;
    const supported = getSupportedInstruments();
    for (const inst of supported) {
      const suffix = inst === 'ukulele' ? '' : `${inst}_`;
      const pfx = `qcoach_u_guest_${suffix}`;
      if (
        hasNonEmptyObjectKey(store, pfx + 'drill_scorecards_v2') ||
        hasNonEmptyObjectKey(store, pfx + 'song_progress_v1') ||
        hasNonEmptyObjectKey(store, pfx + 'drill_scores_v4')
      ) {
        return true;
      }
    }
    return false;
  }

  function hasCloudLearningHistory(cloudLearningState, cloudHasScorecards) {
    if (cloudHasScorecards === true) return true;
    if (!cloudLearningState || typeof cloudLearningState !== 'object') return false;
    if (cloudLearningState.drillScores && typeof cloudLearningState.drillScores === 'object' && Object.keys(cloudLearningState.drillScores).length > 0) {
      return true;
    }
    if (cloudLearningState.chordHistory && typeof cloudLearningState.chordHistory === 'object' && Object.keys(cloudLearningState.chordHistory).length > 0) {
      return true;
    }
    if (cloudLearningState.proficiency && typeof cloudLearningState.proficiency === 'object') {
      const prof = cloudLearningState.proficiency;
      if (Number(prof.verifiedGrade || 1) > 1 || Number(prof.cleanRuns || 0) > 0 || Number(prof.effortPoints || 0) > 0) {
        return true;
      }
    }
    return false;
  }

  /**
   * Resolves the learner's instrument preference status with strict Account vs Guest isolation
   * and latest-selection timestamp precedence when both local and cloud confirmed preferences exist.
   */
  function resolveInstrumentPreferenceStatus(opts) {
    const options = opts || {};
    const scopeId = resolveScopeId(options);
    const isSignedIn = scopeId !== 'guest';
    const store = getStorage(options.storage);
    const defaultInst = getDefaultInstrument();
    const cloudLs = (options.cloudLearningState && typeof options.cloudLearningState === 'object')
      ? options.cloudLearningState
      : null;

    if (isSignedIn) {
      const localPref = extractLocalConfirmedPreference(options);
      const cloudPref = extractCloudConfirmedPreference(cloudLs, options.cloudHasScorecards);

      if (localPref.exists || cloudPref.exists) {
        const resolved = resolveLatestAccountPreference({ localPref, cloudPref });
        const winningSource = resolved.winner === 'cloud'
          ? (cloudPref.source || 'cloud_profile')
          : (localPref.source || 'local_explicit');
        const statusLabel = (resolved.winner === 'cloud' && !cloudPref.explicit)
          ? PREFERENCE_STATES.LEGACY_CONFIRMED
          : PREFERENCE_STATES.CONFIRMED;
        return {
          status: statusLabel,
          instrumentId: resolved.instrumentId,
          source: winningSource,
          selectionTimestamp: resolved.selectionTimestamp,
          confirmed: true,
          shouldPrompt: false
        };
      }

      const current = readOnboardingState(options);
      if (current.dismissed === true) {
        return {
          status: PREFERENCE_STATES.DISMISSED,
          instrumentId: null,
          source: 'onboarding_dismissed',
          selectionTimestamp: null,
          confirmed: false,
          shouldPrompt: false
        };
      }

      return {
        status: PREFERENCE_STATES.UNCONFIRMED,
        instrumentId: null,
        source: 'account_unconfirmed',
        selectionTimestamp: null,
        confirmed: false,
        shouldPrompt: true
      };
    }

    // Guest context (browser-local only; never reads any account keys)
    const guestLocal = extractLocalConfirmedPreference(options);
    if (guestLocal.exists) {
      return {
        status: PREFERENCE_STATES.CONFIRMED,
        instrumentId: guestLocal.instrumentId,
        source: guestLocal.source || 'local_explicit',
        selectionTimestamp: guestLocal.timestamp.iso,
        confirmed: true,
        shouldPrompt: false
      };
    }

    const current = readOnboardingState(options);
    if (current.dismissed === true) {
      return {
        status: PREFERENCE_STATES.DISMISSED,
        instrumentId: null,
        source: 'onboarding_dismissed',
        selectionTimestamp: null,
        confirmed: false,
        shouldPrompt: false
      };
    }

    let savedGuestInst = '';
    const { guestKey, legacyKey } = getGuestInstrumentKeys();
    try {
      if (store && typeof store.getItem === 'function') {
        savedGuestInst = String(store.getItem(guestKey) || store.getItem(legacyKey) || '').trim().toLowerCase();
      }
    } catch (e) {}

    if (isValidInstrumentId(savedGuestInst) && savedGuestInst !== defaultInst) {
      return {
        status: PREFERENCE_STATES.LEGACY_CONFIRMED,
        instrumentId: savedGuestInst,
        source: 'legacy_non_default_instrument',
        selectionTimestamp: null,
        confirmed: true,
        shouldPrompt: false
      };
    }
    if (hasGuestLearningHistory(store)) {
      return {
        status: PREFERENCE_STATES.LEGACY_CONFIRMED,
        instrumentId: isValidInstrumentId(savedGuestInst) ? savedGuestInst : defaultInst,
        source: 'legacy_guest_learning_history',
        selectionTimestamp: null,
        confirmed: true,
        shouldPrompt: false
      };
    }

    return {
      status: PREFERENCE_STATES.UNCONFIRMED,
      instrumentId: null,
      source: savedGuestInst === defaultInst ? 'default_fallback_only' : 'unconfirmed',
      selectionTimestamp: null,
      confirmed: false,
      shouldPrompt: true
    };
  }

  /**
   * Builds a non-destructive profile `learning_state` JSON payload, preserving all
   * unrelated cloud JSON keys and writing the winning selection's exact UTC timestamp
   * (`instrumentPreferenceUpdatedAt` + `instrumentPreferenceConfirmedAt`) ONLY when
   * the signed-in account has a confirmed preference.
   * Never refreshes the selection timestamp merely because sync ran.
   */
  function buildProfileLearningStatePatch(existingCloudLearningState, nextPatch, opts) {
    const base = (existingCloudLearningState && typeof existingCloudLearningState === 'object')
      ? Object.assign({}, existingCloudLearningState)
      : {};
    const patch = Object.assign({}, nextPatch || {});
    const statusInfo = resolveInstrumentPreferenceStatus(Object.assign({}, opts || {}, {
      cloudLearningState: existingCloudLearningState || (opts && opts.cloudLearningState) || null
    }));

    if (!statusInfo.confirmed) {
      if (base.activeInstrument !== undefined) {
        patch.activeInstrument = base.activeInstrument;
      } else {
        delete patch.activeInstrument;
      }
      return Object.assign(base, patch);
    }

    const merged = Object.assign(base, patch);
    if (statusInfo.instrumentId) {
      merged.activeInstrument = statusInfo.instrumentId;
    }
    merged.instrumentPreferenceConfirmed = true;
    merged.instrumentPreferenceSource = statusInfo.source || 'explicit';

    // Preserve exact winning selection timestamp without bumping it on routine syncs
    if (statusInfo.selectionTimestamp) {
      merged.instrumentPreferenceUpdatedAt = statusInfo.selectionTimestamp;
      merged.instrumentPreferenceConfirmedAt = statusInfo.selectionTimestamp;
    } else if (base.instrumentPreferenceUpdatedAt || base.instrumentPreferenceConfirmedAt) {
      const existingTs = normalizeUtcTimestamp(base.instrumentPreferenceUpdatedAt || base.instrumentPreferenceConfirmedAt);
      if (existingTs.valid) {
        merged.instrumentPreferenceUpdatedAt = existingTs.iso;
        merged.instrumentPreferenceConfirmedAt = existingTs.iso;
      }
    }
    return merged;
  }

  function listSixInstrumentOptions(registryOverride) {
    const reg = getRegistry(registryOverride);
    const canonicalIds = getSupportedInstruments();
    return canonicalIds.map((id) => {
      const mod = reg && typeof reg.get === 'function' ? reg.get(id) : null;
      return {
        id,
        label: (mod && mod.label) || id,
        shortLabel: (mod && mod.shortLabel) || id,
        subtitle: (mod && mod.subtitle) || '',
        family: (mod && mod.family) || 'unknown',
        status: (mod && mod.status) || 'active',
        icon: (mod && mod.icon) || '🎵'
      };
    });
  }

  function shouldShowOnboarding(opts) {
    return resolveInstrumentPreferenceStatus(opts).shouldPrompt;
  }

  function completeOnboarding(params) {
    const p = params || {};
    const reg = getRegistry(p.registry);
    const supported = getSupportedInstruments();
    const requestedInst = typeof p.instrumentId === 'string' ? p.instrumentId.trim().toLowerCase() : '';
    if (!supported.includes(requestedInst)) {
      return { ok: false, error: `Unsupported instrument: ${p.instrumentId}` };
    }

    if (reg && typeof reg.selectInstrument === 'function') {
      const sel = reg.selectInstrument(requestedInst, { storage: p.storage, state: p.state, user: p.user });
      if (!sel || !sel.ok) {
        return { ok: false, error: (sel && sel.error) || 'Instrument selection failed' };
      }
    } else {
      const st = getStorageModule();
      if (st && typeof st.setActiveInstrumentId === 'function') {
        st.setActiveInstrumentId(requestedInst, p.storage, reg, p.user);
      } else {
        const store = getStorage(p.storage);
        const { guestKey, legacyKey } = getGuestInstrumentKeys();
        try { if (store) { store.setItem(guestKey, requestedInst); store.setItem(legacyKey, requestedInst); } } catch (e) {}
      }
    }

    const priorState = readOnboardingState(p);
    const wasAlreadyCompleted = priorState.completed === true;

    const goal = VALID_GOALS.includes(p.optionalGoal) ? p.optionalGoal : null;
    const exp = VALID_SELF_REPORTED_EXPERIENCE.includes(p.optionalExperience) ? p.optionalExperience : null;

    const written = writeOnboardingState({
      completed: true,
      dismissed: false,
      selectedInstrument: requestedInst,
      optionalGoal: goal,
      optionalExperience: exp
    }, p);

    const prefWritten = recordExplicitInstrumentPreference(requestedInst, Object.assign({}, p, {
      source: 'onboarding',
      timestamp: written.state.updatedAt
    }));

    const scopeId = resolveScopeId(p);
    if (scopeId !== 'guest' && !wasAlreadyCompleted && written.state.completed === true && prefWritten.ok === true) {
      const guard = getOrCreateJourneyGuard(scopeId);
      if (!guard.instrumentConfirmedEmitted) {
        const instRes = emitOnboardingAnalyticsEvent('onboarding.instrument_confirmed', {
          appSurface: p.appSurface || 'secondary',
          instrumentId: requestedInst,
          metadata: {}
        }, p);
        if (instRes && instRes.queued === true) {
          guard.instrumentConfirmedEmitted = true;
        }
      }
      if (!guard.completedEmitted) {
        const compRes = emitOnboardingAnalyticsEvent('onboarding.completed', {
          appSurface: p.appSurface || 'secondary',
          instrumentId: requestedInst,
          metadata: {}
        }, p);
        if (compRes && compRes.queued === true) {
          guard.completedEmitted = true;
        }
      }
    }

    const recommendedTab = goal === 'songs' ? 'songbook' : 'learn';
    return {
      ok: true,
      instrumentId: requestedInst,
      recommendedTab,
      persisted: written.persisted && prefWritten.persisted,
      state: written.state,
      preferenceMeta: prefWritten.meta
    };
  }

  function dismissOnboarding(opts) {
    const options = opts || {};
    const existing = readOnboardingState(options);
    const written = writeOnboardingState(Object.assign({}, existing, {
      dismissed: true
    }), options);
    return {
      ok: true,
      persisted: written.persisted,
      state: written.state
    };
  }

  function reopenOnboarding(opts) {
    const options = opts || {};
    const scopeId = resolveScopeId(options);
    delete activeJourneyByScope[scopeId];
    const existing = readOnboardingState(options);
    clearExplicitInstrumentPreference(options);
    const written = writeOnboardingState(Object.assign({}, existing, {
      dismissed: false,
      completed: false
    }), options);
    return {
      ok: true,
      persisted: written.persisted,
      state: written.state
    };
  }

  const onboardingModule = Object.freeze({
    ONBOARDING_SCHEMA_VERSION,
    VALID_GOALS,
    VALID_SELF_REPORTED_EXPERIENCE,
    PREFERENCE_STATES,
    normalizeUtcTimestamp,
    beginAccountHydration,
    invalidateAccountHydration,
    isHydrationCurrent,
    resolveLatestAccountPreference,
    applyHydratedCloudPreference,
    readOnboardingState,
    writeOnboardingState,
    readInstrumentPreferenceMeta,
    recordExplicitInstrumentPreference,
    clearExplicitInstrumentPreference,
    resolveInstrumentPreferenceStatus,
    buildProfileLearningStatePatch,
    listSixInstrumentOptions,
    shouldShowOnboarding,
    markOnboardingJourneyStarted,
    completeOnboarding,
    dismissOnboarding,
    reopenOnboarding,
    resetVolatileStateForTests
  });

  QCoach.onboarding = onboardingModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = onboardingModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
