/**
 * QCoach Studio — M5 Achievement Store, Account-Scoped Outbox, Durable Cloud Sync & Guest Import
 *
 * Remediation (`7.5.1-m5`) P1-A / P1-B / P2-A:
 * - Guest-local scoped persistence (`guest_local`, offline-capable, zero network required).
 * - Signed-in account-scoped persistence + account-bound offline outbox + durable server ledger.
 * - Complete cross-device persistence across ALL FIVE M5 outcome families:
 *     * Corroborated activity/consistency events -> `submit_achievement_event` RPC
 *     * Browser-derived awards (improvement, personal bests, musical milestones, consistency,
 *       guest-imported awards) -> `sync_client_reported_achievements` RPC strictly as `client_reported`
 *     * Clean browser B pulls `achievement_ledger` and reconstructs all awards + personal bests
 *       with exact trust class, origin, definition version, instrument, and evidence context.
 * - Truthful sync state: local-only signed-in awards not yet in the server ledger are tagged
 *   `syncState: 'local_pending'` (never represented as already synced).
 * - Explicit, opt-in guest-achievement import retains `origin: 'guest_local'` and caps trust at
 *   `client_reported` (never `server_validated_activity` or `server_verified`).
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  function getCatalogue() {
    if (QCoach.achievementCatalogue) return QCoach.achievementCatalogue;
    if (typeof require === 'function') return require('./achievement-catalogue.js');
    return null;
  }

  function getEngine() {
    if (QCoach.achievementEngine) return QCoach.achievementEngine;
    if (typeof require === 'function') return require('./achievement-engine.js');
    return null;
  }

  function getStorageModule() {
    if (QCoach.storage) return QCoach.storage;
    if (typeof require === 'function') return require('./storage.js');
    return null;
  }

  function getAssessmentStore() {
    if (QCoach.assessmentStore) return QCoach.assessmentStore;
    if (typeof require === 'function') return require('./assessment-store.js');
    return null;
  }

  // M6.3 / M6.3.1 in-memory session guards (zero new persistent localStorage keys)
  const firstPracticeActivatedScopes = new Set();
  // Authoritative per-account ledger hydration state:
  // status: 'unknown' | 'pending' | 'hydrated' | 'failed' | 'partial'
  let ledgerHydrationStateByScope = Object.create(null);

  function getAccountLedgerHydrationState(scopeId) {
    const sid = scopeId ? String(scopeId) : 'guest';
    if (sid === 'guest') {
      return Object.freeze({ status: 'guest_local', hasPriorHistory: null, serverLedgerRowCount: null });
    }
    const entry = ledgerHydrationStateByScope[sid];
    if (!entry) {
      return Object.freeze({ status: 'unknown', hasPriorHistory: null, serverLedgerRowCount: null });
    }
    return Object.freeze(Object.assign({}, entry));
  }

  function getAnalyticsModule(override) {
    if (override) return override;
    if (QCoach && QCoach.analytics) return QCoach.analytics;
    if (typeof require === 'function') {
      try { return require('./analytics-client.js'); } catch (e) {}
    }
    return null;
  }

  function getStore(storageOverride) {
    if (storageOverride !== undefined) return storageOverride;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (e) {}
    return null;
  }

  function getScopeId(opts) {
    const o = opts || {};
    if (o.scopeId) return String(o.scopeId);
    if (o.user && o.user.id) return String(o.user.id);
    const sm = getStorageModule();
    if (sm && typeof sm.getActiveAccountScopeId === 'function') {
      return sm.getActiveAccountScopeId(o.user);
    }
    return 'guest';
  }

  function getInstrumentId(opts) {
    const o = opts || {};
    if (o.instrumentId) return String(o.instrumentId).trim().toLowerCase();
    const sm = getStorageModule();
    if (sm && typeof sm.getActiveInstrumentId === 'function') {
      return sm.getActiveInstrumentId(o.storage, o.registry, o.user);
    }
    return 'ukulele';
  }

  // =========================================================================
  // STRICTLY SCOPED STORAGE KEYS (GUEST vs ACCOUNT, INSTRUMENT vs ACCOUNT)
  // =========================================================================

  function getInstrumentStateKey(scopeId, instrumentId) {
    const inst = String(instrumentId || 'ukulele').trim().toLowerCase();
    return scopeId === 'guest'
      ? `qcoach_m5_guest_${inst}_state_v1`
      : `qcoach_m5_acct_${scopeId}_${inst}_state_v1`;
  }

  function getAccountEventsKey(scopeId) {
    return scopeId === 'guest'
      ? 'qcoach_m5_guest_account_events_v1'
      : `qcoach_m5_acct_${scopeId}_account_events_v1`;
  }

  function getOutboxKey(scopeId) {
    if (!scopeId || scopeId === 'guest') return null;
    return `qcoach_m5_acct_${scopeId}_outbox_v1`;
  }

  function getLedgerCacheKey(scopeId) {
    if (!scopeId || scopeId === 'guest') return null;
    return `qcoach_m5_acct_${scopeId}_ledger_cache_v1`;
  }

  function getGuestImportKey(scopeId) {
    if (!scopeId || scopeId === 'guest') return null;
    return `qcoach_m5_acct_${scopeId}_guest_import_v1`;
  }

  function getSyncDiagnosticsKey(scopeId) {
    if (!scopeId || scopeId === 'guest') return null;
    return `qcoach_m5_acct_${scopeId}_sync_diag_v1`;
  }

  function safeReadJson(store, key, fallback) {
    if (!store || !key || typeof store.getItem !== 'function') return fallback;
    try {
      const raw = store.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function safeWriteJson(store, key, value) {
    if (!store || !key || typeof store.setItem !== 'function') return false;
    try {
      store.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  // =========================================================================
  // LOCAL STATE LOAD / SAVE
  // =========================================================================

  function createEmptyInstrumentState(scopeId, instrumentId) {
    return {
      schemaVersion: 1,
      scopeId,
      instrumentId,
      songEvents: [],
      planCompletionEvents: [],
      importedAwards: [],
      updatedAt: null
    };
  }

  function loadInstrumentState(opts) {
    const scopeId = getScopeId(opts);
    const inst = getInstrumentId(opts);
    const store = getStore(opts && opts.storage);
    const key = getInstrumentStateKey(scopeId, inst);
    const fallback = createEmptyInstrumentState(scopeId, inst);
    const data = safeReadJson(store, key, null);
    if (!data || typeof data !== 'object' || data.schemaVersion !== 1) return fallback;
    return Object.assign(fallback, data, {
      scopeId,
      instrumentId: inst,
      songEvents: Array.isArray(data.songEvents) ? data.songEvents : [],
      planCompletionEvents: Array.isArray(data.planCompletionEvents) ? data.planCompletionEvents : [],
      importedAwards: Array.isArray(data.importedAwards) ? data.importedAwards : []
    });
  }

  function saveInstrumentState(stateObj, opts) {
    const scopeId = getScopeId(opts);
    const inst = getInstrumentId(opts);
    const store = getStore(opts && opts.storage);
    const key = getInstrumentStateKey(scopeId, inst);
    return safeWriteJson(store, key, stateObj);
  }

  function loadAccountQualifyingEvents(opts) {
    const scopeId = getScopeId(opts);
    const store = getStore(opts && opts.storage);
    const key = getAccountEventsKey(scopeId);
    const list = safeReadJson(store, key, []);
    return Array.isArray(list) ? list : [];
  }

  function saveAccountQualifyingEvents(events, opts) {
    const scopeId = getScopeId(opts);
    const store = getStore(opts && opts.storage);
    const key = getAccountEventsKey(scopeId);
    const cat = getCatalogue();
    const maxLen = (cat && cat.M5_CONFIG.maxStoredEventsPerInstrument) ? cat.M5_CONFIG.maxStoredEventsPerInstrument * 2 : 600;
    const bounded = Array.isArray(events) ? events.slice(-maxLen) : [];
    return safeWriteJson(store, key, bounded);
  }

  function loadOutbox(opts) {
    const scopeId = getScopeId(opts);
    if (scopeId === 'guest') return [];
    const store = getStore(opts && opts.storage);
    const key = getOutboxKey(scopeId);
    const list = safeReadJson(store, key, []);
    return Array.isArray(list) ? list.filter((item) => item && item.accountId === scopeId) : [];
  }

  function saveOutbox(queue, opts) {
    const scopeId = getScopeId(opts);
    if (scopeId === 'guest') return false;
    const store = getStore(opts && opts.storage);
    const key = getOutboxKey(scopeId);
    const cat = getCatalogue();
    const maxSize = (cat && cat.M5_CONFIG.maxOutboxSize) || 200;
    const filtered = (Array.isArray(queue) ? queue : [])
      .filter((item) => item && item.accountId === scopeId)
      .slice(-maxSize);
    return safeWriteJson(store, key, filtered);
  }

  function loadServerLedgerCache(opts) {
    const scopeId = getScopeId(opts);
    if (scopeId === 'guest') return [];
    const store = getStore(opts && opts.storage);
    const key = getLedgerCacheKey(scopeId);
    const list = safeReadJson(store, key, []);
    return Array.isArray(list) ? list : [];
  }

  function saveServerLedgerCache(rows, opts) {
    const scopeId = getScopeId(opts);
    if (scopeId === 'guest') return false;
    const store = getStore(opts && opts.storage);
    const key = getLedgerCacheKey(scopeId);
    return safeWriteJson(store, key, Array.isArray(rows) ? rows : []);
  }

  function loadSyncDiagnostics(opts) {
    const scopeId = getScopeId(opts);
    if (scopeId === 'guest') {
      return { state: 'guest_local', lastSyncedAt: null, lastError: null, permanentRejections: [] };
    }
    const store = getStore(opts && opts.storage);
    const key = getSyncDiagnosticsKey(scopeId);
    const fallback = { state: 'sync_available', lastSyncedAt: null, lastError: null, permanentRejections: [] };
    const data = safeReadJson(store, key, null);
    if (!data || typeof data !== 'object') return fallback;
    return Object.assign(fallback, data, {
      permanentRejections: Array.isArray(data.permanentRejections) ? data.permanentRejections : []
    });
  }

  function saveSyncDiagnostics(diag, opts) {
    const scopeId = getScopeId(opts);
    if (scopeId === 'guest') return false;
    const store = getStore(opts && opts.storage);
    const key = getSyncDiagnosticsKey(scopeId);
    const bounded = Object.assign({}, diag, {
      permanentRejections: Array.isArray(diag && diag.permanentRejections)
        ? diag.permanentRejections.slice(-50)
        : []
    });
    return safeWriteJson(store, key, bounded);
  }

  // =========================================================================
  // EVENT RECORDING & IDEMPOTENT OUTBOX ENQUEUE
  // =========================================================================

  function recordQualifyingEvent(rawEvent, opts) {
    const engine = getEngine();
    const cat = getCatalogue();
    if (!engine || !cat) return { ok: false, code: 'MISSING_MODULES', errors: ['M5 modules unavailable'] };

    const scopeId = getScopeId(opts);
    const inst = (rawEvent && rawEvent.instrumentId)
      ? String(rawEvent.instrumentId).trim().toLowerCase()
      : getInstrumentId(opts);
    const nowDate = (opts && opts.now) ? new Date(opts.now) : new Date();
    const occurredAt = (rawEvent && rawEvent.occurredAt) || nowDate.toISOString();
    const localDate = (rawEvent && rawEvent.localDate) || engine.toLocalDateKey(occurredAt);

    const normalized = Object.assign({}, rawEvent, {
      accountScope: scopeId,
      instrumentId: inst,
      occurredAt,
      localDate,
      schemaVersion: 1,
      provenance: scopeId === 'guest' ? 'guest_local' : (rawEvent && rawEvent.provenance === 'guest_import' ? 'guest_import' : 'client_reported')
    });

    const validation = engine.validateAchievementEvent(normalized, {
      now: nowDate,
      expectedAccountScope: scopeId,
      expectedInstrumentId: inst
    });

    if (!validation.valid) {
      return { ok: false, code: validation.code, errors: validation.errors };
    }

    const clientEventId = (rawEvent && typeof rawEvent.clientEventId === 'string' && rawEvent.clientEventId.trim())
      ? rawEvent.clientEventId.trim()
      : engine.generateDeterministicEventId(normalized);

    const finalEvent = Object.assign({}, normalized, { clientEventId });

    const acctEvents = loadAccountQualifyingEvents({ scopeId, storage: opts && opts.storage });
    if (acctEvents.some((e) => e && e.clientEventId === clientEventId)) {
      return { ok: true, idempotentDuplicate: true, clientEventId, event: finalEvent };
    }

    const isFirstAccountQualifyingEvent = acctEvents.length === 0;
    acctEvents.push(finalEvent);
    saveAccountQualifyingEvents(acctEvents, { scopeId, storage: opts && opts.storage });

    // M6.3.1 Fail-Closed Guard: Emit onboarding.first_practice_activated ONLY when
    // the signed-in account's server ledger is explicitly hydrated & complete AND proves
    // zero prior qualifying practice history (never infer first-ever activation from an
    // empty, pending, failed, partial, or unknown local store; never emit for guest/guest_import).
    const hydrationState = scopeId !== 'guest' ? ledgerHydrationStateByScope[scopeId] : null;
    const isLedgerExplicitlyHydratedEmpty = Boolean(
      hydrationState &&
      hydrationState.status === 'hydrated' &&
      hydrationState.accountWideSixInstrumentChecked === true &&
      hydrationState.hasPriorHistory === false &&
      hydrationState.serverLedgerRowCount === 0 &&
      loadServerLedgerCache({ scopeId, storage: opts && opts.storage }).length === 0
    );

    if (
      scopeId !== 'guest' &&
      isFirstAccountQualifyingEvent &&
      isLedgerExplicitlyHydratedEmpty &&
      finalEvent.provenance !== 'guest_import' &&
      !firstPracticeActivatedScopes.has(scopeId)
    ) {
      const an = getAnalyticsModule(opts && opts.analytics);
      if (an && typeof an.recordEvent === 'function') {
        try {
          const actRes = an.recordEvent({
            eventName: 'onboarding.first_practice_activated',
            appSurface: (opts && opts.appSurface) || 'stage',
            instrumentId: finalEvent.instrumentId || null,
            metadata: {}
          }, {
            user: { id: scopeId },
            storage: opts && opts.storage
          });
          if (actRes && actRes.queued === true) {
            firstPracticeActivatedScopes.add(scopeId);
          }
        } catch (_) {}
      }
    }

    const instState = loadInstrumentState({ scopeId, instrumentId: inst, storage: opts && opts.storage });
    if (finalEvent.eventType === 'song_complete') {
      instState.songEvents.push(finalEvent);
      instState.songEvents = instState.songEvents.slice(-cat.M5_CONFIG.maxStoredEventsPerInstrument);
    } else if (finalEvent.eventType === 'plan_block_complete') {
      instState.planCompletionEvents.push(finalEvent);
      instState.planCompletionEvents = instState.planCompletionEvents.slice(-cat.M5_CONFIG.maxStoredEventsPerInstrument);
    }
    instState.updatedAt = occurredAt;
    saveInstrumentState(instState, { scopeId, instrumentId: inst, storage: opts && opts.storage });

    if (scopeId !== 'guest') {
      const outbox = loadOutbox({ scopeId, storage: opts && opts.storage });
      if (!outbox.some((item) => item && item.clientEventId === clientEventId)) {
        // Note: backend independently corroborates persisted records; browser booleans are never authority.
        const cleanMeta = Object.assign({}, finalEvent.meta || {}, {
          score: finalEvent.score !== undefined ? finalEvent.score : null,
          bpm: finalEvent.bpm !== undefined ? finalEvent.bpm : null
        });
        outbox.push({
          clientEventId,
          accountId: scopeId,
          payload: {
            client_event_id: clientEventId,
            instrument: finalEvent.instrumentId,
            event_type: finalEvent.eventType,
            schema_version: 1,
            source_ref: finalEvent.sourceRef,
            local_date: finalEvent.localDate,
            client_occurred_at: finalEvent.occurredAt,
            provenance: finalEvent.provenance === 'guest_import' ? 'guest_import' : 'client_reported',
            metadata: cleanMeta
          },
          attempts: 0,
          nextRetryAt: null,
          queuedAt: nowDate.toISOString()
        });
        saveOutbox(outbox, { scopeId, storage: opts && opts.storage });
      }
    }

    return { ok: true, idempotentDuplicate: false, clientEventId, event: finalEvent };
  }

  // =========================================================================
  // SNAPSHOT EVALUATION (COMBINES LOCAL + DURABLE SERVER LEDGER + SYNC STATE)
  // =========================================================================

  function buildAchievementSnapshot(opts) {
    const o = opts || {};
    const engine = getEngine();
    const cat = getCatalogue();
    const sm = getStorageModule();
    const aStore = getAssessmentStore();

    const scopeId = getScopeId(o);
    const inst = getInstrumentId(o);
    const isGuest = scopeId === 'guest';
    const trustClass = isGuest ? cat.TRUST_CLASSES.GUEST_LOCAL : cat.TRUST_CLASSES.CLIENT_REPORTED;

    let assessmentState = o.assessmentState;
    if (!assessmentState && aStore && typeof aStore.loadInstrumentAssessmentState === 'function') {
      assessmentState = aStore.loadInstrumentAssessmentState({
        scopeId,
        instrumentId: inst,
        storage: o.storage,
        user: o.user
      });
    }

    const instState = loadInstrumentState({ scopeId, instrumentId: inst, storage: o.storage });
    const acctEvents = loadAccountQualifyingEvents({ scopeId, storage: o.storage });
    const scorecards = o.scorecards || (sm && typeof sm.getDrillScorecardsMap === 'function'
      ? sm.getDrillScorecardsMap({ user: o.user, instrumentId: inst, storage: o.storage })
      : {});

    const evalRes = engine.evaluateAllAchievements({
      instrumentId: inst,
      assessmentState,
      songEvents: instState.songEvents,
      planCompletionEvents: instState.planCompletionEvents,
      accountQualifyingEvents: acctEvents,
      syllabus: o.syllabus,
      scorecards,
      trustClass,
      origin: isGuest ? 'guest_local' : 'account',
      now: o.now,
      todayLocalDate: o.todayLocalDate,
      config: o.config
    });

    const combinedLocal = [].concat(evalRes.awards || [], instState.importedAwards || []);
    const serverLedger = isGuest ? [] : loadServerLedgerCache({ scopeId, storage: o.storage });
    const relevantServer = serverLedger.filter((r) => !r.instrument || r.instrument === inst);
    const reconciledRaw = engine.reconcileAwards(combinedLocal, relevantServer);

    // Truthful syncState tagging (P1-B): local-only signed-in awards MUST NOT be shown as "Synced"
    const reconciledAwards = reconciledRaw.map((a) => {
      const syncState = isGuest
        ? 'guest_local'
        : (a.reconciledWithServer ? 'synced' : 'local_pending');
      return Object.assign({}, a, { syncState });
    });

    // Reconstruct personalBests from reconciled awards so clean browser B rehydrates PBs from server ledger
    const pbMap = new Map();
    (evalRes.personalBests || []).forEach((pb) => {
      if (pb && pb.contextKey) pbMap.set(pb.contextKey, pb);
    });
    reconciledAwards
      .filter((a) => a.family === 'personal_best')
      .forEach((a) => {
        const ctxKey = (a.details && a.details.contextKey) || a.scopeKey;
        if (!pbMap.has(ctxKey)) {
          pbMap.set(ctxKey, Object.assign({
            contextKey: ctxKey,
            achievementId: a.achievementId,
            definitionVersion: a.definitionVersion,
            family: 'personal_best',
            instrumentId: a.instrumentId,
            trustClass: a.trustClass,
            origin: a.origin,
            achievedAt: a.awardedAt,
            rationale: a.rationale
          }, a.details || {}));
        }
      });

    const legacyStreak = (sm && typeof sm.getAccountStreakData === 'function')
      ? sm.getAccountStreakData({ scopeId, user: o.user, storage: o.storage })
      : { count: 0, lastDate: '' };

    const outbox = isGuest ? [] : loadOutbox({ scopeId, storage: o.storage });
    const syncDiag = loadSyncDiagnostics({ scopeId, storage: o.storage });

    return {
      scopeId,
      isGuest,
      instrumentId: inst,
      engineVersion: evalRes.engineVersion,
      catalogueVersion: evalRes.catalogueVersion,
      awards: reconciledAwards,
      personalBests: Array.from(pbMap.values()),
      consistency: evalRes.consistency,
      legacyStreak: (legacyStreak && legacyStreak.count > 0 && evalRes.consistency.totalQualifyingDays === 0)
        ? { count: legacyStreak.count, lastDate: legacyStreak.lastDate, provenance: isGuest ? 'guest_local' : 'client_reported' }
        : null,
      progress: evalRes.progress,
      pendingOutboxCount: outbox.length,
      pendingAwardSyncCount: reconciledAwards.filter((a) => a.syncState === 'local_pending').length,
      syncDiagnostics: syncDiag
    };
  }

  // =========================================================================
  // OPTIONAL EXPLICIT GUEST-ACHIEVEMENT IMPORT ON SIGN-IN (§5.2, §16.2)
  // =========================================================================

  function getImportableGuestSummary(opts) {
    const o = opts || {};
    const cat = getCatalogue();
    const scopeId = getScopeId(o);
    if (scopeId === 'guest') {
      return { available: false, reason: 'not_signed_in', awardCount: 0, eventCount: 0, instruments: [] };
    }

    const store = getStore(o.storage);
    const importRecord = safeReadJson(store, getGuestImportKey(scopeId), null);
    const guestEvents = loadAccountQualifyingEvents({ scopeId: 'guest', storage: store });

    const instrumentsWithData = [];
    let totalGuestAwards = 0;

    for (const inst of cat.SUPPORTED_INSTRUMENTS) {
      const snap = buildAchievementSnapshot({
        scopeId: 'guest',
        instrumentId: inst,
        storage: store,
        now: o.now
      });
      const instAwards = snap.awards.filter((a) => a.instrumentId === inst);
      if (instAwards.length > 0) {
        instrumentsWithData.push(inst);
        totalGuestAwards += instAwards.length;
      }
    }

    const acctConsistencyAwards = buildAchievementSnapshot({
      scopeId: 'guest',
      instrumentId: 'ukulele',
      storage: store,
      now: o.now
    }).awards.filter((a) => a.instrumentId === null);

    totalGuestAwards += acctConsistencyAwards.length;

    const alreadyImported = Boolean(importRecord && importRecord.status === 'completed');
    return {
      available: !alreadyImported && (totalGuestAwards > 0 || guestEvents.length > 0),
      alreadyImported,
      importedAt: (importRecord && importRecord.importedAt) || null,
      awardCount: totalGuestAwards,
      eventCount: guestEvents.length,
      instruments: instrumentsWithData
    };
  }

  function importGuestAchievementsToAccount(targetUser, opts) {
    const o = opts || {};
    const cat = getCatalogue();
    const engine = getEngine();
    if (!targetUser || !targetUser.id) {
      return { ok: false, code: 'UNAUTHENTICATED', error: 'Authenticated target user required for guest import' };
    }
    if (o.explicitUserConsent !== true) {
      return { ok: false, code: 'CONSENT_REQUIRED', error: 'Guest achievement import requires explicit user opt-in' };
    }

    const uid = String(targetUser.id);
    const store = getStore(o.storage);
    const importKey = getGuestImportKey(uid);
    const existingImport = safeReadJson(store, importKey, null);
    if (existingImport && existingImport.status === 'completed') {
      return {
        ok: true,
        idempotentReplay: true,
        importedAwardsCount: existingImport.importedAwardsCount || 0,
        importedEventsCount: existingImport.importedEventsCount || 0,
        importedAt: existingImport.importedAt
      };
    }

    const nowIso = o.now ? new Date(o.now).toISOString() : new Date().toISOString();
    let importedEventsCount = 0;
    let importedAwardsCount = 0;

    const guestEvents = loadAccountQualifyingEvents({ scopeId: 'guest', storage: store });
    const acctEvents = loadAccountQualifyingEvents({ scopeId: uid, storage: store });
    const existingEventIds = new Set(acctEvents.map((e) => e && e.clientEventId).filter(Boolean));

    for (const gev of guestEvents) {
      if (!gev || !gev.clientEventId) continue;
      const importedId = `gimp_${gev.clientEventId}`;
      if (existingEventIds.has(importedId) || existingEventIds.has(gev.clientEventId)) continue;
      const copy = Object.assign({}, gev, {
        clientEventId: importedId,
        accountScope: uid,
        provenance: 'guest_import',
        origin: 'guest_local'
      });
      const check = engine.validateAchievementEvent(copy, { now: nowIso, expectedAccountScope: uid });
      if (!check.valid) continue;
      acctEvents.push(copy);
      existingEventIds.add(importedId);
      importedEventsCount++;
    }
    saveAccountQualifyingEvents(acctEvents, { scopeId: uid, storage: store });

    const serverLedger = loadServerLedgerCache({ scopeId: uid, storage: store });
    const serverAwardKeys = new Set(
      serverLedger.map((r) => `${r.scope_key || r.scopeKey}|${r.achievement_id || r.achievementId}|${r.definition_version || r.definitionVersion || '1.0.0'}`)
    );

    for (const inst of cat.SUPPORTED_INSTRUMENTS) {
      const guestSnap = buildAchievementSnapshot({
        scopeId: 'guest',
        instrumentId: inst,
        storage: store,
        now: nowIso
      });
      const acctSnap = buildAchievementSnapshot({
        scopeId: uid,
        instrumentId: inst,
        storage: store,
        now: nowIso
      });
      const acctExistingKeys = new Set(acctSnap.awards.map((a) => a.awardKey));
      const acctInstState = loadInstrumentState({ scopeId: uid, instrumentId: inst, storage: store });
      const existingImportedKeys = new Set(acctInstState.importedAwards.map((a) => a.awardKey));

      for (const ga of guestSnap.awards) {
        if (ga.instrumentId !== inst) continue;
        if (acctExistingKeys.has(ga.awardKey) || serverAwardKeys.has(ga.awardKey) || existingImportedKeys.has(ga.awardKey)) {
          continue;
        }
        if (!cat.isAllowedTrustTransition(ga.trustClass, cat.TRUST_CLASSES.CLIENT_REPORTED, 'guest_import')) {
          continue;
        }
        acctInstState.importedAwards.push(Object.assign({}, ga, {
          trustClass: cat.TRUST_CLASSES.CLIENT_REPORTED,
          origin: 'guest_local',
          importedAt: nowIso
        }));
        existingImportedKeys.add(ga.awardKey);
        importedAwardsCount++;
      }
      acctInstState.updatedAt = nowIso;
      saveInstrumentState(acctInstState, { scopeId: uid, instrumentId: inst, storage: store });
    }

    safeWriteJson(store, importKey, {
      status: 'completed',
      importedAt: nowIso,
      importedAwardsCount,
      importedEventsCount,
      origin: 'guest_local',
      maxTrustClass: cat.TRUST_CLASSES.CLIENT_REPORTED
    });

    return {
      ok: true,
      idempotentReplay: false,
      importedAwardsCount,
      importedEventsCount,
      importedAt: nowIso
    };
  }

  // =========================================================================
  // SIGNED-IN OFFLINE OUTBOX FLUSH, CLIENT-REPORTED AWARD SYNC & LEDGER PULL
  // =========================================================================

  function getAccountTimezoneKey(scopeId) {
    if (!scopeId || scopeId === 'guest') return null;
    return `qcoach_m5_acct_${scopeId}_tz_v1`;
  }

  function detectBrowserIanaTimezone() {
    try {
      if (typeof Intl !== 'undefined' && Intl.DateTimeFormat) {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (typeof tz === 'string' && tz.trim()) {
          new Intl.DateTimeFormat('en-US', { timeZone: tz });
          return tz.trim();
        }
      }
    } catch (e) {}
    return null;
  }

  async function provisionAccountTimezone(params) {
    const p = params || {};
    const user = p.user;
    const sb = p.supabaseClient;
    const store = getStore(p.storage);
    const nav = p.navigator || (typeof navigator !== 'undefined' ? navigator : { onLine: true });

    if (!user || !user.id) return { ok: false, code: 'UNAUTHENTICATED' };
    const uid = String(user.id);
    const tz = (typeof p.ianaTimezone === 'string' && p.ianaTimezone.trim())
      ? p.ianaTimezone.trim()
      : detectBrowserIanaTimezone();

    if (!tz) return { ok: false, code: 'TIMEZONE_UNAVAILABLE' };
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz });
    } catch (e) {
      return { ok: false, code: 'INVALID_TIMEZONE' };
    }

    const tzKey = getAccountTimezoneKey(uid);
    const cached = safeReadJson(store, tzKey, null);
    if (cached && cached.ianaTimezone === tz && p.force !== true) {
      return { ok: true, code: 'ALREADY_PROVISIONED', ianaTimezone: tz };
    }

    if (nav && nav.onLine === false) return { ok: false, code: 'OFFLINE', ianaTimezone: tz };
    if (!sb || typeof sb.rpc !== 'function') return { ok: false, code: 'NO_CLIENT', ianaTimezone: tz };
    if (typeof p.getActiveUserId === 'function' && String(p.getActiveUserId() || '') !== uid) {
      return { ok: false, code: 'ACCOUNT_SWITCHED' };
    }

    try {
      const res = await sb.rpc('set_account_achievement_timezone', { p_iana_timezone: tz });
      if (!res || res.error) {
        const msg = (res && res.error && res.error.message) ? String(res.error.message) : 'Timezone provisioning failed';
        return { ok: false, code: 'SUPABASE_ERROR', error: msg, ianaTimezone: tz };
      }
      safeWriteJson(store, tzKey, {
        ianaTimezone: tz,
        provisionedAt: (p.now ? new Date(p.now).toISOString() : new Date().toISOString())
      });
      return { ok: true, code: 'PROVISIONED', ianaTimezone: tz };
    } catch (err) {
      return { ok: false, code: 'NETWORK_ERROR', error: (err && err.message) ? String(err.message) : 'Network failure', ianaTimezone: tz };
    }
  }

  async function flushAchievementOutbox(params) {
    const p = params || {};
    const cat = getCatalogue();
    const user = p.user;
    const sb = p.supabaseClient;
    const store = getStore(p.storage);
    const nav = p.navigator || (typeof navigator !== 'undefined' ? navigator : { onLine: true });
    const nowMs = p.now ? Date.parse(p.now) : Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (!user || !user.id) {
      return { ok: false, code: 'UNAUTHENTICATED', processed: 0, remaining: 0 };
    }
    const uid = String(user.id);
    const outbox = loadOutbox({ scopeId: uid, storage: store });
    const diag = loadSyncDiagnostics({ scopeId: uid, storage: store });

    if (nav && nav.onLine === false) {
      diag.state = 'offline_pending';
      saveSyncDiagnostics(diag, { scopeId: uid, storage: store });
      return { ok: false, code: 'OFFLINE', processed: 0, remaining: outbox.length };
    }

    if (!sb || typeof sb.rpc !== 'function') {
      diag.state = 'sync_failed';
      diag.lastError = 'Supabase RPC client unavailable';
      saveSyncDiagnostics(diag, { scopeId: uid, storage: store });
      return { ok: false, code: 'NO_CLIENT', processed: 0, remaining: outbox.length };
    }

    if (outbox.length === 0) {
      diag.state = 'synced';
      diag.lastSyncedAt = nowIso;
      diag.lastError = null;
      saveSyncDiagnostics(diag, { scopeId: uid, storage: store });
      return { ok: true, code: 'EMPTY', processed: 0, remaining: 0, awardedCount: 0 };
    }

    const remaining = [];
    let processed = 0;
    let awardedCount = 0;
    let hadTransientError = false;
    let lastError = null;

    for (let i = 0; i < outbox.length; i++) {
      const item = outbox[i];

      if (typeof p.getActiveUserId === 'function' && String(p.getActiveUserId() || '') !== uid) {
        const untouched = remaining.concat(outbox.slice(i));
        saveOutbox(untouched, { scopeId: uid, storage: store });
        return { ok: false, code: 'ACCOUNT_SWITCHED', processed, remaining: untouched.length };
      }

      if (item.accountId !== uid) continue;

      if (item.nextRetryAt && Date.parse(item.nextRetryAt) > nowMs && p.ignoreBackoff !== true) {
        remaining.push(item);
        continue;
      }

      try {
        const res = await sb.rpc('submit_achievement_event', { p_payload: item.payload });
        if (!res || res.error) {
          const msg = (res && res.error && res.error.message) ? String(res.error.message) : 'RPC error';
          const isPermanent = res && res.error && (res.error.code === '22023' || res.error.code === '42501' || msg.includes('VALIDATION_FAILED'));
          if (isPermanent) {
            diag.permanentRejections.push({
              clientEventId: item.clientEventId,
              reason: msg.slice(0, 180),
              rejectedAt: nowIso
            });
          } else {
            hadTransientError = true;
            lastError = msg;
            const nextAttempts = (Number(item.attempts) || 0) + 1;
            const backoffMs = Math.min(
              cat.M5_CONFIG.maxRetryBackoffMs,
              cat.M5_CONFIG.baseRetryBackoffMs * Math.pow(2, Math.min(nextAttempts, 6))
            );
            remaining.push(Object.assign({}, item, {
              attempts: nextAttempts,
              nextRetryAt: new Date(nowMs + backoffMs).toISOString(),
              lastError: msg.slice(0, 160)
            }));
          }
          continue;
        }

        const data = res.data;
        if (data && data.ok === false && (data.permanent === true || data.conflict === true)) {
          diag.permanentRejections.push({
            clientEventId: item.clientEventId,
            code: data.code || 'REJECTED',
            reason: String(data.error || data.code || 'Rejected by server').slice(0, 180),
            rejectedAt: nowIso
          });
          continue;
        }

        processed++;
        if (data && Array.isArray(data.awarded)) {
          awardedCount += data.awarded.length;
        }
      } catch (err) {
        hadTransientError = true;
        lastError = (err && err.message) ? String(err.message) : 'Network failure';
        const nextAttempts = (Number(item.attempts) || 0) + 1;
        const backoffMs = Math.min(
          cat.M5_CONFIG.maxRetryBackoffMs,
          cat.M5_CONFIG.baseRetryBackoffMs * Math.pow(2, Math.min(nextAttempts, 6))
        );
        remaining.push(Object.assign({}, item, {
          attempts: nextAttempts,
          nextRetryAt: new Date(nowMs + backoffMs).toISOString(),
          lastError: lastError.slice(0, 160)
        }));
      }
    }

    saveOutbox(remaining, { scopeId: uid, storage: store });
    diag.state = hadTransientError ? 'sync_failed' : (remaining.length > 0 ? 'offline_pending' : 'synced');
    if (!hadTransientError) {
      diag.lastSyncedAt = nowIso;
      diag.lastError = null;
    } else {
      diag.lastError = lastError;
    }
    saveSyncDiagnostics(diag, { scopeId: uid, storage: store });

    return {
      ok: !hadTransientError,
      code: hadTransientError ? 'PARTIAL_OR_FAILED' : 'OK',
      processed,
      awardedCount,
      remaining: remaining.length,
      error: lastError
    };
  }

  /**
   * P1-B / R-05: Durably persists all eligible browser-derived signed-in awards across
   * all five M5 outcome families (improvement, personal bests, musical milestones,
   * practice consistency, and explicitly imported guest awards) strictly as `client_reported`
   * via `sync_client_reported_achievements(p_awards)`.
   * Never elevates trust to `server_validated_activity` or `server_verified`.
   */

  function buildTypedEvidenceRefs(award) {
    const raw = Array.isArray(award && award.evidenceRefs) ? award.evidenceRefs : [];
    const family = award && award.family;
    const achId = award && award.achievementId;
    const inst = (award && award.instrumentId) ? String(award.instrumentId).trim().toLowerCase() : null;
    let defaultType = 'attempt';
    if (award && award.origin === 'guest_local') defaultType = 'guest_import';
    else if (family === 'practice_consistency') defaultType = 'local_date';
    else if (achId === 'plan_block_completed') defaultType = 'plan_block';
    else if (achId === 'unit_completed') defaultType = 'unit_lesson';
    else if (achId === 'personal_best_song') defaultType = 'song';

    const out = [];
    for (const r of raw.slice(0, 20)) {
      if (r && typeof r === 'object' && typeof r.ref_type === 'string' && typeof r.ref_id === 'string') {
        const cleanId = r.ref_id.replace(/[^A-Za-z0-9_:\-\.]/g, '_').slice(0, 128);
        if (!cleanId) continue;
        const obj = { ref_type: r.ref_type, ref_id: cleanId };
        if (inst) obj.instrument = inst;
        out.push(obj);
      } else if (typeof r === 'string' && r.trim()) {
        const cleanId = r.trim().replace(/[^A-Za-z0-9_:\-\.]/g, '_').slice(0, 128);
        if (!cleanId) continue;
        const obj = { ref_type: defaultType, ref_id: cleanId };
        if (inst) obj.instrument = inst;
        out.push(obj);
      }
    }
    if (out.length === 0) {
      const fallbackId = String((award && award.awardKey) || 'ref_1').replace(/[^A-Za-z0-9_:\-\.]/g, '_').slice(0, 128);
      const obj = { ref_type: defaultType, ref_id: fallbackId || 'ref_1' };
      if (inst) obj.instrument = inst;
      out.push(obj);
    }
    return out;
  }

  function toServerAwardPayload(a, omitOrigin) {
    const payload = {
      scope_key: a.scopeKey,
      instrument: a.instrumentId || null,
      achievement_id: a.achievementId,
      definition_version: a.definitionVersion || '1.0.0',
      family: a.family,
      awarded_at: a.awardedAt || new Date().toISOString(),
      evidence_refs: buildTypedEvidenceRefs(a),
      display_payload: {
        title: a.title,
        localDate: a.localDate || null,
        rationale: a.rationale || '',
        evidenceBasis: a.evidenceBasis || '',
        details: a.details || {}
      }
    };
    if (!omitOrigin) {
      payload.origin = 'account';
    }
    return payload;
  }

  /**
   * P1-C & P2-D: Syncs any pending explicitly imported guest awards via the
   * server-controlled `import_guest_achievements(p_import_id, p_awards)` RPC.
   */
  async function syncPendingGuestImports(params) {
    const p = params || {};
    const cat = getCatalogue();
    const user = p.user;
    const sb = p.supabaseClient;
    const store = getStore(p.storage);
    const nav = p.navigator || (typeof navigator !== 'undefined' ? navigator : { onLine: true });
    const BATCH_SIZE = 50;

    if (!user || !user.id) return { ok: false, code: 'UNAUTHENTICATED', syncStatus: 'pending_sync', syncedCount: 0 };
    const uid = String(user.id);
    const importKey = getGuestImportKey(uid);
    const importRec = safeReadJson(store, importKey, null);
    if (!importRec || importRec.status !== 'completed') {
      return { ok: true, code: 'NO_IMPORT', syncStatus: 'none', syncedCount: 0 };
    }
    if (importRec.serverSynced === true) {
      return { ok: true, code: 'ALREADY_SYNCED', syncStatus: 'synced_to_account', syncedCount: 0 };
    }
    if (nav && nav.onLine === false) {
      return { ok: false, code: 'OFFLINE', syncStatus: 'pending_sync', syncedCount: 0 };
    }
    if (!sb || typeof sb.rpc !== 'function') {
      return { ok: false, code: 'NO_CLIENT', syncStatus: 'pending_sync', syncedCount: 0 };
    }

    const guestAwards = [];
    for (const inst of cat.SUPPORTED_INSTRUMENTS) {
      const st = loadInstrumentState({ scopeId: uid, instrumentId: inst, storage: store });
      for (const ga of (st.importedAwards || [])) {
        guestAwards.push(toServerAwardPayload(ga, true));
      }
    }
    // Deterministic ordering across all six instruments so batch slicing is stable across retries
    guestAwards.sort((a, b) => `${a.scope_key}|${a.achievement_id}|${a.definition_version}`.localeCompare(`${b.scope_key}|${b.achievement_id}|${b.definition_version}`));

    const eng = getEngine();
    const batchSig = eng ? eng.stableHashHex(JSON.stringify(guestAwards.map((g) => `${g.scope_key}|${g.achievement_id}`).sort())) : 'v1';
    const importId = importRec.importId || `gimp_${uid.slice(0, 12)}_${batchSig}`;
    const batchTotal = Math.max(1, Math.ceil(guestAwards.length / BATCH_SIZE));
    const acked = new Set(Array.isArray(importRec.acknowledgedBatches) ? importRec.acknowledgedBatches : []);

    let totalSyncedCount = 0;
    let totalSkippedCount = 0;

    for (let batchIndex = 0; batchIndex < batchTotal; batchIndex++) {
      if (acked.has(batchIndex)) continue;

      // Guard against mid-flight account switch before every batch
      if (typeof p.getActiveUserId === 'function' && String(p.getActiveUserId() || '') !== uid) {
        safeWriteJson(store, importKey, Object.assign({}, importRec, {
          importId,
          batchTotal,
          acknowledgedBatches: Array.from(acked).sort((a, b) => a - b),
          serverSynced: false,
          syncStatus: 'pending_sync'
        }));
        return {
          ok: false,
          code: 'ACCOUNT_SWITCHED',
          syncStatus: 'pending_sync',
          syncedCount: totalSyncedCount,
          completedBatches: acked.size,
          batchTotal
        };
      }

      const slice = guestAwards.slice(batchIndex * BATCH_SIZE, (batchIndex + 1) * BATCH_SIZE);
      try {
        const res = await sb.rpc('import_guest_achievements', {
          p_import_id: importId,
          p_awards: slice,
          p_batch_index: batchIndex,
          p_batch_total: batchTotal
        });
        if (!res || res.error) {
          const msg = (res && res.error && res.error.message) ? String(res.error.message) : 'Guest import batch sync failed';
          safeWriteJson(store, importKey, Object.assign({}, importRec, {
            importId,
            batchTotal,
            acknowledgedBatches: Array.from(acked).sort((a, b) => a - b),
            serverSynced: false,
            syncStatus: 'pending_sync',
            lastSyncError: msg.slice(0, 160)
          }));
          return {
            ok: false,
            code: 'SUPABASE_ERROR',
            syncStatus: 'pending_sync',
            error: msg,
            syncedCount: totalSyncedCount,
            completedBatches: acked.size,
            batchTotal
          };
        }
        const d = (res && res.data && typeof res.data === 'object') ? res.data : {};

        // P2-A (v1.4): Inspect server rejection/conflict BEFORE mutating acknowledgedBatches!
        // Only acknowledge a batch after explicit valid server acceptance (d.ok === true && d.conflict !== true).
        if (d.ok !== true || d.conflict === true) {
          const conflictMsg = String(d.error || d.code || 'Batch rejected by server');
          safeWriteJson(store, importKey, Object.assign({}, importRec, {
            importId,
            batchTotal,
            acknowledgedBatches: Array.from(acked).sort((a, b) => a - b),
            serverSynced: false,
            syncStatus: 'pending_sync',
            lastSyncError: conflictMsg.slice(0, 160)
          }));
          return {
            ok: false,
            code: d.code || (d.conflict === true ? 'BATCH_CONFLICT' : 'BATCH_REJECTED'),
            syncStatus: 'pending_sync',
            error: conflictMsg,
            syncedCount: totalSyncedCount,
            completedBatches: acked.size,
            batchTotal
          };
        }

        acked.add(batchIndex);
        totalSyncedCount += Number(d.imported) || 0;
        totalSkippedCount += Number(d.skipped_existing) || 0;

        // P2-A / R13-09: Require explicit server-confirmed all_batches_completed === true
        const serverConfirmedAllDone = d.all_batches_completed === true;
        safeWriteJson(store, importKey, Object.assign({}, importRec, {
          importId,
          batchTotal,
          acknowledgedBatches: Array.from(acked).sort((a, b) => a - b),
          serverSynced: serverConfirmedAllDone,
          syncStatus: serverConfirmedAllDone ? 'synced_to_account' : 'pending_sync',
          serverSyncedAt: serverConfirmedAllDone ? (p.now ? new Date(p.now).toISOString() : new Date().toISOString()) : null,
          lastSyncError: null
        }));
      } catch (err) {
        const msg = (err && err.message) ? String(err.message) : 'Network failure';
        safeWriteJson(store, importKey, Object.assign({}, importRec, {
          importId,
          batchTotal,
          acknowledgedBatches: Array.from(acked).sort((a, b) => a - b),
          serverSynced: false,
          syncStatus: 'pending_sync',
          lastSyncError: msg.slice(0, 160)
        }));
        return {
          ok: false,
          code: 'NETWORK_ERROR',
          syncStatus: 'pending_sync',
          error: msg,
          syncedCount: totalSyncedCount,
          completedBatches: acked.size,
          batchTotal
        };
      }
    }

    const finalRec = safeReadJson(store, importKey, null);
    const confirmedSynced = Boolean(finalRec && finalRec.serverSynced === true);
    return {
      ok: confirmedSynced,
      code: confirmedSynced ? 'OK' : 'AWAITING_SERVER_COMPLETION',
      syncStatus: confirmedSynced ? 'synced_to_account' : 'pending_sync',
      syncedCount: totalSyncedCount,
      skippedExisting: totalSkippedCount,
      completedBatches: acked.size,
      batchTotal
    };
  }

  /**
   * P2-D / R-13: Performs explicit opt-in guest import locally AND immediately attempts
   * authenticated account-ledger sync when online. Returns truthful status:
   * 'synced_to_account' | 'pending_sync' | 'imported_locally'.
   */
  async function importAndSyncGuestAchievements(params) {
    const p = params || {};
    const user = p.user;
    const localRes = importGuestAchievementsToAccount(user, {
      storage: p.storage,
      now: p.now,
      explicitUserConsent: p.explicitUserConsent
    });
    if (!localRes.ok) return localRes;

    const nav = p.navigator || (typeof navigator !== 'undefined' ? navigator : { onLine: true });
    if (!p.supabaseClient || (nav && nav.onLine === false)) {
      return Object.assign({}, localRes, {
        syncStatus: 'pending_sync',
        syncMessage: 'Imported locally — pending sync to your account when online.'
      });
    }

    const syncRes = await syncPendingGuestImports({
      user,
      supabaseClient: p.supabaseClient,
      storage: p.storage,
      navigator: nav,
      now: p.now,
      getActiveUserId: p.getActiveUserId
    });

    if (syncRes.ok) {
      await pullAccountAchievementLedger({
        user,
        supabaseClient: p.supabaseClient,
        storage: p.storage,
        navigator: nav,
        getActiveUserId: p.getActiveUserId
      });
      return Object.assign({}, localRes, {
        syncStatus: 'synced_to_account',
        serverSyncedCount: syncRes.syncedCount,
        syncMessage: 'Guest achievements imported and synchronised to your account (kept marked as guest-origin, self-reported).'
      });
    }

    return Object.assign({}, localRes, {
      syncStatus: 'pending_sync',
      syncError: syncRes.error || syncRes.code,
      syncMessage: 'Imported locally — account sync is pending and will retry automatically.'
    });
  }

  async function syncClientReportedAwards(params) {
    const p = params || {};
    const cat = getCatalogue();
    const user = p.user;
    const sb = p.supabaseClient;
    const store = getStore(p.storage);
    const nav = p.navigator || (typeof navigator !== 'undefined' ? navigator : { onLine: true });

    if (!user || !user.id) return { ok: false, code: 'UNAUTHENTICATED', syncedCount: 0 };
    if (nav && nav.onLine === false) return { ok: false, code: 'OFFLINE', syncedCount: 0 };
    if (!sb || typeof sb.rpc !== 'function') return { ok: false, code: 'NO_CLIENT', syncedCount: 0 };

    const uid = String(user.id);
    const instruments = Array.isArray(p.instruments) && p.instruments.length
      ? p.instruments
      : cat.SUPPORTED_INSTRUMENTS;

    const pendingMap = new Map();
    for (const inst of instruments) {
      const snap = buildAchievementSnapshot({
        user,
        instrumentId: inst,
        storage: store,
        syllabus: (p.syllabiByInstrument && p.syllabiByInstrument[inst]) || p.syllabus,
        scorecards: (p.scorecardsByInstrument && p.scorecardsByInstrument[inst]) || p.scorecards,
        assessmentState: (p.assessmentStatesByInstrument && p.assessmentStatesByInstrument[inst]) || undefined,
        now: p.now,
        todayLocalDate: p.todayLocalDate
      });
      for (const a of snap.awards) {
        // Guest-imported awards use server-controlled `import_guest_achievements` RPC, never `sync_client_reported_achievements`
        if (a.origin === 'guest_local') continue;
        if (a.syncState === 'synced' && a.family !== 'personal_best') continue;
        if (pendingMap.has(a.awardKey)) continue;
        pendingMap.set(a.awardKey, toServerAwardPayload(a, false));
      }
    }

    const batch = Array.from(pendingMap.values()).slice(0, 50);
    if (batch.length === 0) {
      return { ok: true, code: 'UP_TO_DATE', syncedCount: 0 };
    }

    if (typeof p.getActiveUserId === 'function' && String(p.getActiveUserId() || '') !== uid) {
      return { ok: false, code: 'ACCOUNT_SWITCHED', syncedCount: 0 };
    }

    try {
      const res = await sb.rpc('sync_client_reported_achievements', { p_awards: batch });
      if (!res || res.error) {
        const msg = (res && res.error && res.error.message) ? String(res.error.message) : 'Failed to sync client-reported awards';
        return { ok: false, code: 'SUPABASE_ERROR', error: msg, syncedCount: 0 };
      }
      const d = res.data || {};
      return {
        ok: true,
        code: 'OK',
        syncedCount: (Number(d.inserted) || 0) + (Number(d.updated_personal_bests) || 0),
        skippedExisting: Number(d.skipped_existing) || 0
      };
    } catch (err) {
      return { ok: false, code: 'NETWORK_ERROR', error: (err && err.message) ? String(err.message) : 'Network failure', syncedCount: 0 };
    }
  }

  async function probeTableCrossInstrumentHistory(sb, tableName, uid, instruments, extraEq) {
    try {
      let q = sb.from(tableName);
      if (!q || typeof q.select !== 'function') return { ok: false, code: 'UNSUPPORTED_QUERY' };
      q = q.select('instrument');
      if (!q || typeof q.eq !== 'function') return { ok: false, code: 'UNSUPPORTED_QUERY' };
      q = q.eq('user_id', uid);
      if (extraEq && extraEq.col) {
        if (!q || typeof q.eq !== 'function') return { ok: false, code: 'UNSUPPORTED_QUERY' };
        q = q.eq(extraEq.col, extraEq.val);
      }
      if (!q || typeof q.in !== 'function') return { ok: false, code: 'UNSUPPORTED_QUERY' };
      q = q.in('instrument', instruments);
      if (!q || typeof q.limit !== 'function') return { ok: false, code: 'UNSUPPORTED_QUERY' };
      const res = await q.limit(1);
      if (!res || res.error || !Array.isArray(res.data)) {
        return { ok: false, code: 'QUERY_ERROR', error: (res && res.error && res.error.message) || 'Invalid query response' };
      }
      if (res.partial === true || res.truncated === true) {
        return { ok: false, code: 'PARTIAL_OR_TRUNCATED' };
      }
      return { ok: true, hasRows: res.data.length > 0, matchedInstruments: res.data.map((r) => r && r.instrument).filter(Boolean) };
    } catch (err) {
      return { ok: false, code: 'NETWORK_ERROR', error: (err && err.message) ? String(err.message) : 'Query exception' };
    }
  }

  async function pullAccountAchievementLedger(params) {
    const p = params || {};
    const user = p.user;
    const sb = p.supabaseClient;
    const store = getStore(p.storage);
    const nav = p.navigator || (typeof navigator !== 'undefined' ? navigator : { onLine: true });
    const cat = getCatalogue();
    const supportedInstruments = (cat && Array.isArray(cat.SUPPORTED_INSTRUMENTS) && cat.SUPPORTED_INSTRUMENTS.length === 6)
      ? cat.SUPPORTED_INSTRUMENTS.slice()
      : ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];

    if (!user || !user.id) return { ok: false, code: 'UNAUTHENTICATED', rows: [] };
    const uid = String(user.id);

    if (nav && nav.onLine === false) {
      ledgerHydrationStateByScope[uid] = { status: 'failed', accountWideSixInstrumentChecked: false, hasPriorHistory: null, serverLedgerRowCount: null };
      return { ok: false, code: 'OFFLINE', rows: loadServerLedgerCache({ scopeId: uid, storage: store }) };
    }
    if (!sb || typeof sb.from !== 'function') {
      ledgerHydrationStateByScope[uid] = { status: 'failed', accountWideSixInstrumentChecked: false, hasPriorHistory: null, serverLedgerRowCount: null };
      return { ok: false, code: 'NO_CLIENT', rows: [] };
    }

    ledgerHydrationStateByScope[uid] = { status: 'pending', accountWideSixInstrumentChecked: false, hasPriorHistory: null, serverLedgerRowCount: null };

    try {
      const res = await sb.from('achievement_ledger').select('*').eq('user_id', uid).eq('status', 'active');
      if (!res || res.error) {
        ledgerHydrationStateByScope[uid] = { status: 'failed', accountWideSixInstrumentChecked: false, hasPriorHistory: null, serverLedgerRowCount: null };
        const msg = (res && res.error && res.error.message) ? String(res.error.message) : 'Failed to read achievement_ledger';
        return { ok: false, code: 'SUPABASE_ERROR', error: msg, rows: [] };
      }
      if (typeof p.getActiveUserId === 'function' && String(p.getActiveUserId() || '') !== uid) {
        delete ledgerHydrationStateByScope[uid];
        return { ok: false, code: 'ACCOUNT_SWITCHED', rows: [] };
      }
      const rows = Array.isArray(res.data) ? res.data : [];
      if (p.partial === true || res.partial === true || res.truncated === true) {
        ledgerHydrationStateByScope[uid] = {
          status: 'partial',
          accountWideSixInstrumentChecked: false,
          hasPriorHistory: rows.length > 0 ? true : null,
          serverLedgerRowCount: rows.length
        };
        saveServerLedgerCache(rows, { scopeId: uid, storage: store });
        return { ok: false, code: 'PARTIAL_LEDGER', rows };
      }
      saveServerLedgerCache(rows, { scopeId: uid, storage: store });

      // M6.3.1.1: Account-wide six-instrument cloud practice-history completeness probes
      // using existing authenticated RLS SELECT grants (no schema/RLS/RPC changes).
      const [drillProbe, songProbe, inboxProbe] = await Promise.all([
        probeTableCrossInstrumentHistory(sb, 'drill_scorecards', uid, supportedInstruments, null),
        probeTableCrossInstrumentHistory(sb, 'song_progress', uid, supportedInstruments, null),
        probeTableCrossInstrumentHistory(sb, 'achievement_event_inbox', uid, supportedInstruments, { col: 'validation_status', val: 'accepted' })
      ]);

      if (typeof p.getActiveUserId === 'function' && String(p.getActiveUserId() || '') !== uid) {
        delete ledgerHydrationStateByScope[uid];
        return { ok: false, code: 'ACCOUNT_SWITCHED', rows: [] };
      }

      const allProbesSucceeded = Boolean(drillProbe.ok && songProbe.ok && inboxProbe.ok);
      const anyPriorHistory = Boolean(
        rows.length > 0 ||
        (drillProbe.ok && drillProbe.hasRows) ||
        (songProbe.ok && songProbe.hasRows) ||
        (inboxProbe.ok && inboxProbe.hasRows) ||
        p.hasPriorCloudPracticeHistory
      );

      if (!allProbesSucceeded) {
        // Fail closed for first-practice activation when any cross-instrument source could not be verified,
        // while preserving M5 achievement_ledger pull result for existing ledger consumers.
        ledgerHydrationStateByScope[uid] = {
          status: 'partial',
          accountWideSixInstrumentChecked: false,
          checkedInstruments: supportedInstruments,
          hasPriorHistory: anyPriorHistory ? true : null,
          serverLedgerRowCount: rows.length
        };
        return { ok: true, code: 'OK', rows, accountWideHistoryComplete: false };
      }

      ledgerHydrationStateByScope[uid] = {
        status: 'hydrated',
        accountWideSixInstrumentChecked: true,
        checkedInstruments: supportedInstruments,
        hasPriorHistory: anyPriorHistory,
        serverLedgerRowCount: rows.length
      };
      return { ok: true, code: 'OK', rows, accountWideHistoryComplete: true };
    } catch (err) {
      ledgerHydrationStateByScope[uid] = { status: 'failed', accountWideSixInstrumentChecked: false, hasPriorHistory: null, serverLedgerRowCount: null };
      return { ok: false, code: 'NETWORK_ERROR', error: (err && err.message) ? String(err.message) : 'Network failure', rows: [] };
    }
  }

  const storeModule = Object.freeze({
    getInstrumentStateKey,
    getAccountEventsKey,
    getOutboxKey,
    getLedgerCacheKey,
    getGuestImportKey,
    loadInstrumentState,
    saveInstrumentState,
    loadAccountQualifyingEvents,
    loadOutbox,
    loadServerLedgerCache,
    saveServerLedgerCache,
    loadSyncDiagnostics,
    recordQualifyingEvent,
    getAccountLedgerHydrationState,
    resetFirstPracticeEmissionGuardForTests: () => {
      firstPracticeActivatedScopes.clear();
      ledgerHydrationStateByScope = Object.create(null);
    },
    buildAchievementSnapshot,
    getImportableGuestSummary,
    importGuestAchievementsToAccount,
    provisionAccountTimezone,
    flushAchievementOutbox,
    syncPendingGuestImports,
    importAndSyncGuestAchievements,
    syncClientReportedAwards,
    pullAccountAchievementLedger
  });

  QCoach.achievementStore = storeModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = storeModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
