/**
 * QCoach Studio — M5.6 Virtual Coach Foundation: Speech Engine Abstraction
 * Proposed workstream: M5.6 Virtual Coach Foundation (no milestone renumbering).
 *
 * Extends QCoach's existing speech adapter (src/core/coach-speech.js) with the
 * complete M5.6 capability and control contract:
 * - getCapabilities() with honest offline: 'unknown' (never overclaims offline TTS)
 * - listVoices(), selectVoice(voiceId), previewVoice(voiceId, sampleText)
 * - speak({ text, cueId, priority, context }), stop(), pause(), resume(), repeatLast()
 * - setRate(value), setPitch(value) with bounds
 * - Exact caption/speech parity, no page-load autoplay, active-playing suppression,
 *   text_only never invokes TTS, deterministic readable text fallback on error.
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

  function getProfile() {
    if (QCoach.coach && QCoach.coach.profile) return QCoach.coach.profile;
    if (typeof require === 'function') {
      try { return require('./coach-profile.js'); } catch (_) {}
    }
    return null;
  }

  function createSpeechEngineAdapter(opts) {
    const options = opts || {};
    const cs = getCoachSpeech();
    const prof = getProfile();
    const getSynth = typeof options.getSynth === 'function'
      ? options.getSynth
      : () => (typeof root.speechSynthesis !== 'undefined' ? root.speechSynthesis : null);
    const getUtteranceCtor = typeof options.getUtteranceCtor === 'function'
      ? options.getUtteranceCtor
      : () => (typeof root.SpeechSynthesisUtterance !== 'undefined' ? root.SpeechSynthesisUtterance : null);

    let lastSpeakRequest = null;
    let lastError = null;
    let isPlayingActive = false;
    let isPaused = false;
    let activeSessionToken = null;
    let lastSpokenDedupeKey = null;
    const listeners = new Set();

    function emit(eventType, payload) {
      listeners.forEach((fn) => {
        try { fn(eventType, payload); } catch (_) {}
      });
    }

    function subscribe(fn) {
      if (typeof fn !== 'function') return () => {};
      listeners.add(fn);
      return () => listeners.delete(fn);
    }

    function listVoices() {
      const synth = getSynth();
      if (!synth || typeof synth.getVoices !== 'function') return [];
      try {
        const raw = synth.getVoices() || [];
        return raw.map((v, idx) => Object.freeze({
          voiceId: String(v.voiceURI || v.name || `voice_${idx}`),
          name: String(v.name || `Voice ${idx + 1}`),
          lang: String(v.lang || ''),
          localService: typeof v.localService === 'boolean' ? v.localService : null,
          default: Boolean(v.default)
        }));
      } catch (_) {
        return [];
      }
    }

    function getCapabilities() {
      const synth = getSynth();
      const Utterance = getUtteranceCtor();
      const available = Boolean(synth && typeof synth.speak === 'function' && Utterance);
      const voices = available ? listVoices() : [];
      const pauseResume = Boolean(available && typeof synth.pause === 'function' && typeof synth.resume === 'function');
      // Honest offline reporting: browser speechSynthesis does not guarantee offline availability
      const offline = available ? 'unknown' : 'no';
      return Object.freeze({
        available,
        voicesLoaded: voices.length > 0,
        voiceCount: voices.length,
        pauseResume,
        offline,
        rateControl: available,
        pitchControl: available,
        lastError
      });
    }

    function selectVoice(voiceId, prefOpts) {
      const cleanId = (typeof voiceId === 'string' && voiceId.trim()) ? voiceId.trim() : null;
      return prof ? prof.saveVoicePreferences({ voiceId: cleanId }, prefOpts) : { voiceId: cleanId };
    }

    function setRate(value, prefOpts) {
      return prof ? prof.saveVoicePreferences({ rate: value }, prefOpts) : { rate: value };
    }

    function setPitch(value, prefOpts) {
      return prof ? prof.saveVoicePreferences({ pitch: value }, prefOpts) : { pitch: value };
    }

    function setActivePlaying(playing) {
      isPlayingActive = Boolean(playing);
      if (isPlayingActive) {
        stop();
      }
    }

    function setSessionToken(token) {
      if (token !== activeSessionToken) {
        activeSessionToken = token || null;
        stop();
      }
    }

    function stop() {
      isPaused = false;
      lastSpokenDedupeKey = null;
      const synth = getSynth();
      try {
        if (synth && typeof synth.cancel === 'function') synth.cancel();
      } catch (_) {}
      emit('stopped', { activeSessionToken });
    }

    function pause() {
      const synth = getSynth();
      if (!synth || typeof synth.pause !== 'function') return { ok: false, reason: 'pause_unsupported' };
      try {
        synth.pause();
        isPaused = true;
        emit('paused', {});
        return { ok: true };
      } catch (_) {
        return { ok: false, reason: 'pause_failed' };
      }
    }

    function resume() {
      const synth = getSynth();
      if (!synth || typeof synth.resume !== 'function') return { ok: false, reason: 'resume_unsupported' };
      try {
        synth.resume();
        isPaused = false;
        emit('resumed', {});
        return { ok: true };
      } catch (_) {
        return { ok: false, reason: 'resume_failed' };
      }
    }

    function speak(request) {
      const req = (request && typeof request === 'object') ? request : {};
      const text = typeof req.text === 'string' ? req.text.trim() : '';
      const cueId = req.cueId || `cue_${Date.now()}`;
      const context = req.context || {};
      const user = req.user !== undefined ? req.user : context.user;
      const storage = req.storage !== undefined ? req.storage : context.storage;
      const modality = req.modality
        ? (cs ? cs.normalizeModality(req.modality) : req.modality)
        : (prof ? prof.getModality({ user, storage }) : 'voice_text');
      const userInitiated = Boolean(req.userInitiated || context.userInitiated);
      const allowDuringPlay = Boolean(req.allowDuringPlay);

      if (!text) {
        return Object.freeze({
          ok: false,
          cueId,
          modality,
          captionText: '',
          spokenText: null,
          spoken: false,
          showText: false,
          fallbackToText: false,
          reason: 'empty_text'
        });
      }

      lastSpeakRequest = Object.assign({}, req, { text, cueId, modality });

      // Idempotent duplicate-speech guard (prevents replay on rerender/reopen/navigation)
      const dedupeKey = (typeof req.dedupeKey === 'string' && req.dedupeKey.trim()) ? req.dedupeKey.trim() : null;
      if (dedupeKey && dedupeKey === lastSpokenDedupeKey) {
        const res = Object.freeze({
          ok: true,
          cueId,
          modality,
          captionText: text,
          spokenText: null,
          spoken: false,
          showText: modality !== 'voice_only',
          fallbackToText: false,
          reason: 'duplicate_cue_suppressed'
        });
        emit('suppressed', res);
        return res;
      }

      // Stale session guard
      if (req.sessionToken && activeSessionToken && req.sessionToken !== activeSessionToken) {
        return Object.freeze({
          ok: true,
          cueId,
          modality,
          captionText: text,
          spokenText: null,
          spoken: false,
          showText: modality !== 'voice_only',
          fallbackToText: false,
          reason: 'stale_session_discarded'
        });
      }

      // Text-only NEVER invokes TTS
      if (modality === 'text_only') {
        const res = Object.freeze({
          ok: true,
          cueId,
          modality,
          captionText: text,
          spokenText: null,
          spoken: false,
          showText: true,
          fallbackToText: false,
          reason: 'text_only_modality'
        });
        emit('cue', res);
        return res;
      }

      // No page-load autoplay: never speak unless explicitly user-initiated
      if (!userInitiated) {
        const res = Object.freeze({
          ok: true,
          cueId,
          modality,
          captionText: text,
          spokenText: null,
          spoken: false,
          showText: true,
          fallbackToText: false,
          reason: 'autoplay_suppressed'
        });
        emit('cue', res);
        return res;
      }

      // Active-playing suppression unless learner explicitly requested permitted help
      if (isPlayingActive && !allowDuringPlay) {
        const res = Object.freeze({
          ok: true,
          cueId,
          modality,
          captionText: text,
          spokenText: null,
          spoken: false,
          showText: true,
          fallbackToText: false,
          reason: 'suppressed_during_active_play'
        });
        emit('suppressed', res);
        return res;
      }

      const synth = getSynth();
      const Utterance = getUtteranceCtor();
      if (!synth || typeof synth.speak !== 'function' || !Utterance) {
        lastError = 'tts_unavailable';
        const res = Object.freeze({
          ok: true,
          cueId,
          modality,
          captionText: text,
          spokenText: null,
          spoken: false,
          showText: true,
          fallbackToText: true,
          reason: 'tts_unavailable'
        });
        emit('fallback', res);
        return res;
      }

      try {
        if (typeof synth.cancel === 'function') synth.cancel();
        const voicePrefs = prof ? prof.getVoicePreferences({ user, storage }) : { voiceId: null, rate: 0.96, pitch: 0.95 };
        const utt = new Utterance(text);
        utt.rate = voicePrefs.rate;
        utt.pitch = voicePrefs.pitch;

        if (typeof synth.getVoices === 'function') {
          const rawVoices = synth.getVoices() || [];
          let chosen = null;
          if (voicePrefs.voiceId) {
            chosen = rawVoices.find((v) => v && (v.voiceURI === voicePrefs.voiceId || v.name === voicePrefs.voiceId)) || null;
          }
          if (!chosen && cs && typeof cs.pickPreferredVoice === 'function') {
            chosen = cs.pickPreferredVoice(rawVoices);
          }
          if (chosen) utt.voice = chosen;
        }

        utt.onerror = () => {
          lastError = 'tts_runtime_error';
          emit('fallback', {
            ok: true,
            cueId,
            modality,
            captionText: text,
            spokenText: null,
            spoken: false,
            showText: true,
            fallbackToText: true,
            reason: 'tts_runtime_error'
          });
        };

        synth.speak(utt);
        lastError = null;
        if (dedupeKey) lastSpokenDedupeKey = dedupeKey;
        const res = Object.freeze({
          ok: true,
          cueId,
          modality,
          captionText: text,
          spokenText: text, // Exact caption/speech parity
          spoken: true,
          showText: modality === 'voice_text',
          fallbackToText: false,
          reason: 'spoken'
        });
        emit('spoken', res);
        return res;
      } catch (err) {
        lastError = (err && err.name === 'NotAllowedError') ? 'autoplay_blocked' : 'synthesis_exception';
        const res = Object.freeze({
          ok: true,
          cueId,
          modality,
          captionText: text,
          spokenText: null,
          spoken: false,
          showText: true,
          fallbackToText: true,
          reason: lastError
        });
        emit('fallback', res);
        return res;
      }
    }

    function previewVoice(voiceId, sampleText, prefOpts) {
      const sample = (typeof sampleText === 'string' && sampleText.trim())
        ? sampleText.trim()
        : 'Welcome to QCoach. Ready when you are.';
      if (voiceId !== undefined) selectVoice(voiceId, prefOpts);
      return speak({
        text: sample,
        cueId: 'voice_preview',
        userInitiated: true,
        user: prefOpts && prefOpts.user,
        storage: prefOpts && prefOpts.storage,
        modality: 'voice_text'
      });
    }

    function repeatLast(overrideOpts) {
      if (!lastSpeakRequest) {
        return Object.freeze({ ok: false, reason: 'no_previous_cue', spoken: false, captionText: '' });
      }
      return speak(Object.assign({}, lastSpeakRequest, overrideOpts || {}, { userInitiated: true }));
    }

    return Object.freeze({
      getCapabilities,
      listVoices,
      selectVoice,
      previewVoice,
      speak,
      stop,
      pause,
      resume,
      repeatLast,
      setRate,
      setPitch,
      setActivePlaying,
      setSessionToken,
      subscribe,
      isPaused: () => isPaused
    });
  }

  const defaultSpeechEngine = createSpeechEngineAdapter();

  const speechEngineModule = Object.freeze({
    createSpeechEngineAdapter,
    defaultSpeechEngine
  });

  QCoach.coach.speechEngine = speechEngineModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = speechEngineModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
