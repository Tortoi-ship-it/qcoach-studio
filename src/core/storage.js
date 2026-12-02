/**
 * QCoach Studio — Local & Account-Scoped Storage Module (M1.2 / M1.5 / M2.3-R1)
 * Single source of truth for storage key scoping across guest/authenticated
 * accounts and all six instruments.
 *
 * M2.3-R1 Instrument Preference Isolation:
 * - Signed-in accounts persist their active instrument strictly under
 *   `qcoach_acct_<uid>_active_instrument_v1` (never reading or overwriting guest preference).
 * - Guest mode persists its active instrument strictly under browser-local guest keys
 *   (`qcoach_guest_active_instrument_v1` + legacy `qcoach_active_instrument_v1` compatibility).
 * - Preserves all existing progress key names so existing learner progress is never reset or duplicated.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  function getConfig() {
    if (QCoach.config) return QCoach.config;
    if (typeof require === 'function') return require('./config.js');
    return {};
  }

  function getDateUtils() {
    if (QCoach.dateUtils) return QCoach.dateUtils;
    if (typeof require === 'function') return require('./date-utils.js');
    return null;
  }

  function getStorage(storageOverride) {
    if (storageOverride) return storageOverride;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (e) {}
    return null;
  }

  function getActiveAccountScopeId(userOverride) {
    const user = userOverride !== undefined
      ? userOverride
      : (typeof root.qcoachCloudUser !== 'undefined' ? root.qcoachCloudUser : null);
    return (user && user.id) ? String(user.id) : 'guest';
  }

  function getAccountActiveInstrumentKey(scopeId) {
    const cfg = getConfig();
    const pfx = (cfg.STORAGE_KEYS && cfg.STORAGE_KEYS.accountActiveInstrumentPrefix) || 'qcoach_acct_';
    return `${pfx}${String(scopeId)}_active_instrument_v1`;
  }

  function getGuestActiveInstrumentKey() {
    const cfg = getConfig();
    return (cfg.STORAGE_KEYS && cfg.STORAGE_KEYS.guestActiveInstrument) || 'qcoach_guest_active_instrument_v1';
  }

  function getLegacyGlobalInstrumentKey() {
    const cfg = getConfig();
    return (cfg.STORAGE_KEYS && cfg.STORAGE_KEYS.activeInstrument) || 'qcoach_active_instrument_v1';
  }

  function isInstrumentAllowed(instId, registry) {
    if (typeof instId !== 'string' || !instId.trim()) return false;
    const norm = instId.trim().toLowerCase();
    if (registry && typeof registry.isActive === 'function') {
      return registry.isActive(norm);
    }
    const cfg = getConfig();
    const supported = (cfg.APP_META && cfg.APP_META.supportedInstruments) || [
      'ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'
    ];
    return supported.includes(norm);
  }

  /**
   * Reads the raw persisted instrument preference for the exact persistence context
   * (signed-in account OR guest) without falling back to a default. Returns null if unset.
   * Signed-in accounts NEVER fall back to guest/global browser keys.
   */
  function getSavedInstrumentPreference(opts) {
    const options = opts || {};
    const store = getStorage(options.storage);
    const registry = options.registry || QCoach.instruments;
    if (!store || typeof store.getItem !== 'function') return null;
    const scopeId = getActiveAccountScopeId(options.user);
    try {
      if (scopeId !== 'guest') {
        const acctSaved = store.getItem(getAccountActiveInstrumentKey(scopeId));
        return isInstrumentAllowed(acctSaved, registry) ? acctSaved.trim().toLowerCase() : null;
      }
      // Guest context: prefer dedicated guest key, fall back to legacy browser key for pre-R1 guests
      const guestSaved = store.getItem(getGuestActiveInstrumentKey());
      if (isInstrumentAllowed(guestSaved, registry)) return guestSaved.trim().toLowerCase();
      const legacySaved = store.getItem(getLegacyGlobalInstrumentKey());
      return isInstrumentAllowed(legacySaved, registry) ? legacySaved.trim().toLowerCase() : null;
    } catch (e) {
      return null;
    }
  }

  function getActiveInstrumentId(storageOverride, registryOverride, userOverride) {
    const cfg = getConfig();
    const defaultInst = (cfg.APP_META && cfg.APP_META.defaultInstrument) || 'ukulele';
    const saved = getSavedInstrumentPreference({
      storage: storageOverride,
      registry: registryOverride,
      user: userOverride
    });
    return saved || defaultInst;
  }

  function setActiveInstrumentId(instrumentId, storageOverride, registryOverride, userOverride) {
    const registry = registryOverride || QCoach.instruments;
    if (!isInstrumentAllowed(instrumentId, registry)) {
      return false;
    }
    const norm = instrumentId.trim().toLowerCase();
    const store = getStorage(storageOverride);
    if (!store || typeof store.setItem !== 'function') return false;
    const scopeId = getActiveAccountScopeId(userOverride);
    try {
      if (scopeId !== 'guest') {
        // Signed-in account: write ONLY to this account's scoped key. Never overwrite guest preference.
        store.setItem(getAccountActiveInstrumentKey(scopeId), norm);
      } else {
        // Guest mode: persist to guest key (and legacy key for M0/M1/M2 guest compatibility)
        store.setItem(getGuestActiveInstrumentKey(), norm);
        store.setItem(getLegacyGlobalInstrumentKey(), norm);
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function getActiveUserScopePrefix(opts) {
    const options = opts || {};
    const uid = getActiveAccountScopeId(options.user);
    const inst = options.instrumentId || getActiveInstrumentId(options.storage, options.registry, options.user);
    const instSuffix = inst === 'ukulele' ? '' : `${inst}_`;
    return `qcoach_u_${uid}_${instSuffix}`;
  }

  function getAccountStreakKeys(scopeId) {
    const id = scopeId || getActiveAccountScopeId();
    return {
      count: `qcoach_acct_${id}_streak_count`,
      lastDate: `qcoach_acct_${id}_streak_last_date`
    };
  }

  function migrateLegacyGlobalStreakOnce(storageOverride) {
    const store = getStorage(storageOverride);
    if (!store) return;
    try {
      const cfg = getConfig();
      const keys = cfg.STORAGE_KEYS || {};
      const migratedKey = keys.legacyStreakMigrated || 'qcoach_legacy_streak_migrated_v1';
      if (store.getItem(migratedKey) === '1') return;
      const legacyCountKey = keys.legacyStreakCount || 'qcoach_streak_count';
      const legacyDateKey = keys.legacyStreakLastDate || 'qcoach_streak_last_date';
      const legacyCount = parseInt(store.getItem(legacyCountKey) || '0', 10) || 0;
      const legacyLast = store.getItem(legacyDateKey) || '';
      if (legacyCount > 0 || legacyLast) {
        const guestKeys = getAccountStreakKeys('guest');
        if (!store.getItem(guestKeys.count) && !store.getItem(guestKeys.lastDate)) {
          store.setItem(guestKeys.count, String(legacyCount));
          if (legacyLast) store.setItem(guestKeys.lastDate, legacyLast);
        }
        store.removeItem(legacyCountKey);
        store.removeItem(legacyDateKey);
      }
      store.setItem(migratedKey, '1');
    } catch (e) {}
  }

  function getAccountStreakData(opts) {
    const options = opts || {};
    const store = getStorage(options.storage);
    migrateLegacyGlobalStreakOnce(store);
    const scopeId = options.scopeId || getActiveAccountScopeId(options.user);
    const keys = getAccountStreakKeys(scopeId);
    try {
      return {
        count: parseInt((store && store.getItem(keys.count)) || '0', 10) || 0,
        lastDate: (store && store.getItem(keys.lastDate)) || ''
      };
    } catch (e) {
      return { count: 0, lastDate: '' };
    }
  }

  function setAccountStreakData(count, lastDate, opts) {
    const options = opts || {};
    const store = getStorage(options.storage);
    if (!store) return;
    const scopeId = options.scopeId || getActiveAccountScopeId(options.user);
    const keys = getAccountStreakKeys(scopeId);
    try {
      store.setItem(keys.count, String(Math.max(0, parseInt(count, 10) || 0)));
      if (lastDate) store.setItem(keys.lastDate, String(lastDate));
      else store.removeItem(keys.lastDate);
    } catch (e) {}
  }

  function getDailyPlanStorageKey(dateKey, opts) {
    const options = opts || {};
    const du = getDateUtils();
    const resolvedDate = dateKey || (du ? du.getLocalDateKey() : new Date().toISOString().slice(0, 10));
    return `${getActiveUserScopePrefix(options)}daily_plan_${resolvedDate}`;
  }

  function getDrillScorecardsMap(opts) {
    const options = opts || {};
    const store = getStorage(options.storage);
    const key = `${getActiveUserScopePrefix(options)}drill_scorecards_v2`;
    try {
      const raw = store && store.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (e) {}
    return {};
  }

  function setDrillScorecardsMap(mapObj, opts) {
    const options = opts || {};
    const store = getStorage(options.storage);
    if (!store) return;
    const key = `${getActiveUserScopePrefix(options)}drill_scorecards_v2`;
    try {
      store.setItem(key, JSON.stringify(mapObj || {}));
    } catch (e) {}
  }

  function getDrillScoresMap(opts) {
    const cards = getDrillScorecardsMap(opts);
    const scores = {};
    for (const id of Object.keys(cards)) {
      const card = cards[id];
      scores[id] = Math.round(Number((card && card.best_score) || 0));
    }
    return scores;
  }

  function readJson(key, fallback, storageOverride) {
    const store = getStorage(storageOverride);
    if (!store) return fallback;
    try {
      const raw = store.getItem(key);
      if (raw === null || raw === undefined) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function writeJson(key, value, storageOverride) {
    const store = getStorage(storageOverride);
    if (!store) return false;
    try {
      store.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  const storageModule = Object.freeze({
    getActiveAccountScopeId,
    getAccountActiveInstrumentKey,
    getGuestActiveInstrumentKey,
    getSavedInstrumentPreference,
    getActiveInstrumentId,
    setActiveInstrumentId,
    getActiveUserScopePrefix,
    getAccountStreakKeys,
    migrateLegacyGlobalStreakOnce,
    getAccountStreakData,
    setAccountStreakData,
    getDailyPlanStorageKey,
    getDrillScorecardsMap,
    setDrillScorecardsMap,
    getDrillScoresMap,
    readJson,
    writeJson
  });

  QCoach.storage = storageModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = storageModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
