/**
 * QCoach Studio — Guest-First Onboarding Module (M2 Work Package A)
 * Manages versioned, resumable, dismissible onboarding across all six instruments
 * with zero mandatory registration and zero unnecessary personal data collection.
 *
 * Security & privacy invariants:
 * - Guest-first: learners reach a real musical activity without creating an account.
 * - Optional goal/experience choices are strictly self-reported UI preferences,
 *   never claims of server-verified competency.
 * - Storage-safe: degrades cleanly to volatile memory if localStorage is unavailable.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const ONBOARDING_SCHEMA_VERSION = 1;
  const VALID_GOALS = Object.freeze(['basics', 'songs', 'placement']);
  const VALID_SELF_REPORTED_EXPERIENCE = Object.freeze(['new', 'returning', 'experienced']);

  let volatileFallbackState = null;

  function getConfig() {
    if (QCoach.config) return QCoach.config;
    if (typeof require === 'function') return require('./config.js');
    return {};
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

  function getOnboardingKey() {
    const cfg = getConfig();
    return (cfg.STORAGE_KEYS && cfg.STORAGE_KEYS.onboardingState) || 'qcoach_onboarding_state_v2';
  }

  function getInstrumentKey() {
    const cfg = getConfig();
    return (cfg.STORAGE_KEYS && cfg.STORAGE_KEYS.activeInstrument) || 'qcoach_active_instrument_v1';
  }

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
    const key = getOnboardingKey();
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
    if (volatileFallbackState) {
      return Object.assign(createDefaultState(), volatileFallbackState);
    }
    return createDefaultState();
  }

  function writeOnboardingState(nextState, opts) {
    const options = opts || {};
    const store = getStorage(options.storage);
    const key = getOnboardingKey();
    const normalized = Object.assign(createDefaultState(), nextState || {}, {
      schemaVersion: ONBOARDING_SCHEMA_VERSION,
      competencyClaim: 'self_reported_preference_only',
      updatedAt: (options.now && typeof options.now === 'function' ? options.now() : new Date().toISOString())
    });
    volatileFallbackState = normalized;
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

  function resetVolatileStateForTests() {
    volatileFallbackState = null;
  }

  function listSixInstrumentOptions(registryOverride) {
    const reg = getRegistry(registryOverride);
    const cfg = getConfig();
    const canonicalIds = (cfg.APP_META && cfg.APP_META.supportedInstruments) || [
      'ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'
    ];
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
    const options = opts || {};
    const user = options.user !== undefined
      ? options.user
      : (typeof root.qcoachCloudUser !== 'undefined' ? root.qcoachCloudUser : null);
    if (user && user.id) return false;

    const current = readOnboardingState(options);
    if (current.completed || current.dismissed) return false;

    // Returning guests who already selected an instrument in M0/M1 should not be re-prompted
    const store = getStorage(options.storage);
    try {
      if (store && typeof store.getItem === 'function') {
        const savedInst = store.getItem(getInstrumentKey());
        if (savedInst) return false;
      }
    } catch (e) {}

    return true;
  }

  function completeOnboarding(params) {
    const p = params || {};
    const reg = getRegistry(p.registry);
    const cfg = getConfig();
    const supported = (cfg.APP_META && cfg.APP_META.supportedInstruments) || [
      'ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'
    ];
    const requestedInst = typeof p.instrumentId === 'string' ? p.instrumentId.trim().toLowerCase() : '';
    if (!supported.includes(requestedInst)) {
      return { ok: false, error: `Unsupported instrument: ${p.instrumentId}` };
    }

    if (reg && typeof reg.selectInstrument === 'function') {
      const sel = reg.selectInstrument(requestedInst, { storage: p.storage, state: p.state });
      if (!sel || !sel.ok) {
        return { ok: false, error: (sel && sel.error) || 'Instrument selection failed' };
      }
    } else {
      const store = getStorage(p.storage);
      try { if (store) store.setItem(getInstrumentKey(), requestedInst); } catch (e) {}
    }

    const goal = VALID_GOALS.includes(p.optionalGoal) ? p.optionalGoal : null;
    const exp = VALID_SELF_REPORTED_EXPERIENCE.includes(p.optionalExperience) ? p.optionalExperience : null;

    const written = writeOnboardingState({
      completed: true,
      dismissed: false,
      selectedInstrument: requestedInst,
      optionalGoal: goal,
      optionalExperience: exp
    }, p);

    const recommendedTab = goal === 'songs' ? 'songbook' : (goal === 'placement' ? 'learn' : 'home');
    return {
      ok: true,
      instrumentId: requestedInst,
      recommendedTab,
      persisted: written.persisted,
      state: written.state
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
    const existing = readOnboardingState(options);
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
    readOnboardingState,
    writeOnboardingState,
    listSixInstrumentOptions,
    shouldShowOnboarding,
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
