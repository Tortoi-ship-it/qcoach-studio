/**
 * QCoach Studio — Local & Account-Scoped Storage Module (M1.2 / M1.5)
 * Single source of truth for storage key scoping across guest/authenticated
 * accounts and all six instruments. Preserves all existing M0 key names so
 * existing learner progress is never reset or duplicated.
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

  function getActiveInstrumentId(storageOverride, registryOverride) {
    const cfg = getConfig();
    const keys = cfg.STORAGE_KEYS || { activeInstrument: 'qcoach_active_instrument_v1' };
    const defaultInst = (cfg.APP_META && cfg.APP_META.defaultInstrument) || 'ukulele';
    const store = getStorage(storageOverride);
    const registry = registryOverride || QCoach.instruments;
    try {
      const saved = (store && store.getItem(keys.activeInstrument)) || defaultInst;
      if (registry && typeof registry.isActive === 'function') {
        return registry.isActive(saved) ? saved : defaultInst;
      }
      const supported = (cfg.APP_META && cfg.APP_META.supportedInstruments) || [
        'ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'
      ];
      return supported.includes(saved) ? saved : defaultInst;
    } catch (e) {
      return defaultInst;
    }
  }

  function setActiveInstrumentId(instrumentId, storageOverride, registryOverride) {
    const cfg = getConfig();
    const keys = cfg.STORAGE_KEYS || { activeInstrument: 'qcoach_active_instrument_v1' };
    const registry = registryOverride || QCoach.instruments;
    if (registry && typeof registry.isActive === 'function' && !registry.isActive(instrumentId)) {
      return false;
    }
    const store = getStorage(storageOverride);
    try {
      if (store) store.setItem(keys.activeInstrument, instrumentId);
      return true;
    } catch (e) {
      return false;
    }
  }

  function getActiveUserScopePrefix(opts) {
    const options = opts || {};
    const uid = getActiveAccountScopeId(options.user);
    const inst = options.instrumentId || getActiveInstrumentId(options.storage, options.registry);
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
