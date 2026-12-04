/**
 * QCoach Studio — M5.6 Virtual Coach Foundation: Guest/Account Coach Profile Facade
 * Proposed workstream: M5.6 Virtual Coach Foundation (no milestone renumbering).
 *
 * Reuses authoritative M5.5.4 modality persistence keys from src/core/coach-speech.js:
 * - Guest:     qcoach_coach_modality_v1
 * - Signed-in: qcoach_coach_modality_v1:user:<uid>
 *
 * Stores optional local-only voice preferences (voiceId, rate, pitch) under strictly
 * namespaced guest/account-isolated keys:
 * - Guest:     qcoach_coach_voice_prefs_v1
 * - Signed-in: qcoach_coach_voice_prefs_v1:user:<uid>
 *
 * Never syncs to cloud or Supabase, never leaks across guest/Account A/Account B,
 * and stays independent of the active instrument.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});
  QCoach.coach = QCoach.coach || {};

  function getCoachSpeech() {
    if (QCoach.coachSpeech) return QCoach.coachSpeech;
    if (typeof require === 'function') {
      try { return require('../core/coach-speech.js'); } catch (_) {}
    }
    return null;
  }

  const VOICE_PREFS_GUEST_KEY = 'qcoach_coach_voice_prefs_v1';
  const VOICE_PREFS_ACCOUNT_PREFIX = 'qcoach_coach_voice_prefs_v1:user:';

  const RATE_BOUNDS = Object.freeze({ min: 0.7, max: 1.3, defaultVal: 0.96 });
  const PITCH_BOUNDS = Object.freeze({ min: 0.7, max: 1.3, defaultVal: 0.95 });

  function getStorage(opts) {
    if (opts && opts.storage) return opts.storage;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (_) {}
    return null;
  }

  function getVoicePrefsStorageKey(user) {
    const uid = user && typeof user === 'object' && typeof user.id === 'string' && user.id.trim()
      ? user.id.trim()
      : null;
    return uid ? (VOICE_PREFS_ACCOUNT_PREFIX + uid) : VOICE_PREFS_GUEST_KEY;
  }

  function clampNumber(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.round(Math.max(min, Math.min(max, n)) * 100) / 100;
  }

  function getModality(opts) {
    const cs = getCoachSpeech();
    if (cs && typeof cs.getModality === 'function') return cs.getModality(opts);
    return 'voice_text';
  }

  function setModality(mode, opts) {
    const cs = getCoachSpeech();
    if (cs && typeof cs.setModality === 'function') return cs.setModality(mode, opts);
    return 'voice_text';
  }

  function getVoicePreferences(opts) {
    const options = opts || {};
    const store = getStorage(options);
    const key = getVoicePrefsStorageKey(options.user);
    const defaults = Object.freeze({
      voiceId: null,
      rate: RATE_BOUNDS.defaultVal,
      pitch: PITCH_BOUNDS.defaultVal
    });
    if (!store || typeof store.getItem !== 'function') return defaults;
    try {
      const raw = store.getItem(key);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaults;
      const voiceId = (typeof parsed.voiceId === 'string' && parsed.voiceId.trim()) ? parsed.voiceId.trim().slice(0, 120) : null;
      return Object.freeze({
        voiceId,
        rate: clampNumber(parsed.rate, RATE_BOUNDS.min, RATE_BOUNDS.max, RATE_BOUNDS.defaultVal),
        pitch: clampNumber(parsed.pitch, PITCH_BOUNDS.min, PITCH_BOUNDS.max, PITCH_BOUNDS.defaultVal)
      });
    } catch (_) {
      return defaults;
    }
  }

  function saveVoicePreferences(patch, opts) {
    const options = opts || {};
    const store = getStorage(options);
    const key = getVoicePrefsStorageKey(options.user);
    const current = getVoicePreferences(options);
    const next = Object.freeze({
      voiceId: patch && Object.prototype.hasOwnProperty.call(patch, 'voiceId')
        ? ((typeof patch.voiceId === 'string' && patch.voiceId.trim()) ? patch.voiceId.trim().slice(0, 120) : null)
        : current.voiceId,
      rate: patch && Object.prototype.hasOwnProperty.call(patch, 'rate')
        ? clampNumber(patch.rate, RATE_BOUNDS.min, RATE_BOUNDS.max, current.rate)
        : current.rate,
      pitch: patch && Object.prototype.hasOwnProperty.call(patch, 'pitch')
        ? clampNumber(patch.pitch, PITCH_BOUNDS.min, PITCH_BOUNDS.max, current.pitch)
        : current.pitch
    });
    if (store && typeof store.setItem === 'function') {
      try {
        store.setItem(key, JSON.stringify(next));
      } catch (_) {}
    }
    return next;
  }

  function getProfile(opts) {
    const options = opts || {};
    const cs = getCoachSpeech();
    return Object.freeze({
      userScope: cs && typeof cs.getUserScopeId === 'function' ? cs.getUserScopeId(options.user) : 'guest',
      modality: getModality(options),
      voice: getVoicePreferences(options)
    });
  }

  const coachProfile = Object.freeze({
    VOICE_PREFS_GUEST_KEY,
    VOICE_PREFS_ACCOUNT_PREFIX,
    RATE_BOUNDS,
    PITCH_BOUNDS,
    getVoicePrefsStorageKey,
    getModality,
    setModality,
    getVoicePreferences,
    saveVoicePreferences,
    getProfile
  });

  QCoach.coach.profile = coachProfile;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = coachProfile;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
