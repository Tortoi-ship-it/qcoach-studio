/**
 * QCoach Studio — Integrated Voice + Text Primary Teacher & Speech Adapter (M5.5.4 / M5.5.4 R1.1)
 *
 * Provides:
 * - Safe learner display-name resolution (never exposes email addresses).
 * - Practice-level display mapping ('expert' -> 'Advanced', preserving internal enum).
 * - Guest-local vs. signed-in account-scoped coach modality persistence
 *   ('voice_text' default, 'voice_only', 'text_only').
 * - QCoach-owned speechEngine adapter wrapping browser speechSynthesis with
 *   no page-load autoplay, active-playing suppression, stale-cue discarding,
 *   exact caption/speech parity, and graceful text fallback when speech APIs
 *   or voices are unavailable.
 * - Deterministic Teacher Lifecycle Controller (F-03) wired to real activity
 *   events: activity_ready, help_requested, step_changed, activity_completed.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const MODALITY_MODES = Object.freeze({
    VOICE_TEXT: 'voice_text',
    VOICE_ONLY: 'voice_only',
    TEXT_ONLY: 'text_only'
  });

  const VALID_MODALITIES = Object.freeze([
    MODALITY_MODES.VOICE_TEXT,
    MODALITY_MODES.VOICE_ONLY,
    MODALITY_MODES.TEXT_ONLY
  ]);

  const DEFAULT_MODALITY = MODALITY_MODES.VOICE_TEXT;

  const MODALITY_LABELS = Object.freeze({
    voice_text: 'Voice + Text',
    voice_only: 'Voice Only',
    text_only: 'Text Only'
  });

  const CUE_KINDS = Object.freeze({
    ACTIVITY_READY: 'activity_ready',
    HELP_REQUESTED: 'help_requested',
    STEP_CHANGED: 'step_changed',
    ACTIVITY_COMPLETED: 'activity_completed'
  });

  const GUEST_KEY = 'qcoach_coach_modality_v1';
  const ACCOUNT_KEY_PREFIX = 'qcoach_coach_modality_v1:user:';

  const INSTRUMENT_ACTION_HINTS = Object.freeze({
    ukulele: {
      name: 'Ukulele',
      verb: 'strum',
      tip: 'Keep your fretting fingers curved just behind the fret wire and strum smoothly across all four strings.'
    },
    guitar: {
      name: 'Guitar',
      verb: 'strum',
      tip: 'Keep your thumb centered behind the neck and aim for clean ring on each string of the chord.'
    },
    piano: {
      name: 'Piano',
      verb: 'play',
      tip: 'Keep your wrists relaxed and level as you land the bass root with your left hand and chord shape with your right.'
    },
    bass: {
      name: 'Bass',
      verb: 'pluck',
      tip: 'Alternate your index and middle fingers smoothly and lock your root note onto beat one.'
    },
    harmonica: {
      name: 'Harmonica',
      verb: 'play',
      tip: 'Use relaxed diaphragm breath—gentle exhale for blow notes and steady inhale for draw notes.'
    },
    harmonium: {
      name: 'Harmonium',
      verb: 'play',
      tip: 'Keep steady bellows pressure while holding each swar or chord shape smoothly across the bar.'
    }
  });

  function isEmailLike(value) {
    if (typeof value !== 'string') return false;
    const trimmed = value.trim();
    if (!trimmed) return false;
    return trimmed.includes('@') || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
  }

  /**
   * Resolves a safe learner display name for shared chrome.
   * Never returns an email address.
   * Fallback: 'Learner' for signed-in users, 'Guest' for guest mode.
   */
  function resolveSafeDisplayName(user, profile) {
    const isSignedIn = Boolean(user && typeof user === 'object' && (user.id || user.email || user.aud));
    if (!isSignedIn) return 'Guest';

    const meta = (user && user.user_metadata && typeof user.user_metadata === 'object')
      ? user.user_metadata
      : {};
    const prof = (profile && typeof profile === 'object') ? profile : {};

    const candidates = [
      prof.display_name,
      prof.preferred_name,
      meta.preferred_name,
      meta.full_name,
      meta.name,
      meta.display_name,
      user.display_name,
      user.name
    ];

    for (const raw of candidates) {
      if (typeof raw !== 'string') continue;
      const cleaned = raw.trim().replace(/\s+/g, ' ');
      if (!cleaned) continue;
      if (isEmailLike(cleaned)) continue;
      return cleaned.slice(0, 32);
    }

    return 'Learner';
  }

  /**
   * Presentation-only mapping for selected practice level.
   * Internal 'expert' identifier and storage value remain unchanged.
   */
  function formatPracticeLevelLabel(rawLevel) {
    const norm = typeof rawLevel === 'string' ? rawLevel.trim().toLowerCase() : '';
    if (norm === 'expert' || norm === 'advanced') return 'Advanced';
    if (norm === 'intermediate') return 'Intermediate';
    return 'Beginner';
  }

  function normalizeModality(raw) {
    const norm = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
    return VALID_MODALITIES.includes(norm) ? norm : DEFAULT_MODALITY;
  }

  function getUserScopeId(user) {
    const uid = user && typeof user === 'object' && typeof user.id === 'string' && user.id.trim()
      ? user.id.trim()
      : null;
    return uid ? ('user:' + uid) : 'guest';
  }

  function getModalityStorageKey(user) {
    const uid = user && typeof user === 'object' && typeof user.id === 'string' && user.id.trim()
      ? user.id.trim()
      : null;
    if (uid) return ACCOUNT_KEY_PREFIX + uid;
    return GUEST_KEY;
  }

  function getStorage(opts) {
    if (opts && opts.storage) return opts.storage;
    if (typeof localStorage !== 'undefined') return localStorage;
    return null;
  }

  function getModality(opts) {
    const options = opts || {};
    const store = getStorage(options);
    const key = getModalityStorageKey(options.user);
    if (!store || typeof store.getItem !== 'function') return DEFAULT_MODALITY;
    try {
      const saved = store.getItem(key);
      return normalizeModality(saved);
    } catch (_) {
      return DEFAULT_MODALITY;
    }
  }

  function setModality(mode, opts) {
    const options = opts || {};
    const normalized = normalizeModality(mode);
    const store = getStorage(options);
    const key = getModalityStorageKey(options.user);
    if (store && typeof store.setItem === 'function') {
      try {
        store.setItem(key, normalized);
      } catch (_) {}
    }
    return normalized;
  }

  function pickPreferredVoice(voices) {
    if (!Array.isArray(voices) || voices.length === 0) return null;
    const enVoices = voices.filter((v) => v && typeof v.lang === 'string' && v.lang.toLowerCase().startsWith('en'));
    const pool = enVoices.length ? enVoices : voices;
    // Prefer a warm, calm male voice when available on device
    const preferredPatterns = [
      /daniel|arthur|oliver|george|james|matthew|david|mark|alex|guy|christopher|ryan|male/i,
      /natural|enhanced|premium|google us english/i
    ];
    for (const re of preferredPatterns) {
      const match = pool.find((v) => v && typeof v.name === 'string' && re.test(v.name));
      if (match) return match;
    }
    return pool[0] || null;
  }

  const LEARNER_DISPLAY_TITLE_MAP = Object.freeze({
    'All-Down Metronome Lock': 'Steady Down-Strumming'
  });

  function formatLearnerDisplayTitle(rawTitle) {
    const raw = typeof rawTitle === 'string' ? rawTitle.trim() : '';
    if (!raw) return '';
    let mapped = raw;
    Object.keys(LEARNER_DISPLAY_TITLE_MAP).forEach((k) => {
      if (mapped.includes(k)) {
        mapped = mapped.split(k).join(LEARNER_DISPLAY_TITLE_MAP[k]);
      }
    });
    return mapped
      .replace(/^Unit\s*0\s*[·:\-–—]\s*/i, 'Basics · ')
      .trim() || raw;
  }

  function cleanActivityTitle(rawTitle) {
    const raw = formatLearnerDisplayTitle(rawTitle);
    if (!raw) return '';
    return raw
      .replace(/^(?:Weak\s*Spot\s*Fix|Guided\s*Lesson|Skill\s*Gym|Warm[-\s]*Up|Free\s*Practice|Coach)\s*[:\-–—]\s*/i, '')
      .replace(/^🎯\s*/, '')
      .trim() || raw;
  }

  const INTERNAL_SECTION_CLASSIFICATION_RE = /^(?:full\s*song|coach\s*drill|split[-\s]*bar\s*drill|weak\s*spot\s*fix|guided\s*lesson|skill\s*gym|warm[-\s]*up|free\s*practice|coach|drill|lesson)$/i;

  function normalizeHeadingComparable(str) {
    return cleanActivityTitle(str || '')
      .toLowerCase()
      .replace(/\([^)]*\)/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  /**
   * Resolves an optional, genuinely distinct section-only label for #activeSectionBadge (M5.5.4 R1.3).
   * - Never repeats the canonical Stage task/song title.
   * - Never exposes internal activity classifications (Weak Spot Fix, Coach Drill, Split-Bar Drill, Full Song).
   * - Never appends Bar n/total (owned solely by the Stage shell).
   * - Returns '' when no distinct learner-valuable section label exists so the chip is hidden cleanly.
   */
  function resolveDistinctStageSectionLabel(ctx) {
    const c = ctx || {};
    const normTitle = normalizeHeadingComparable(c.canonicalTitle || '');

    const checkCandidate = (raw) => {
      if (typeof raw !== 'string') return '';
      const trimmed = raw.replace(/^🎯\s*/, '').trim();
      if (!trimmed) return '';
      if (INTERNAL_SECTION_CLASSIFICATION_RE.test(trimmed)) return '';
      if (/\b(?:weak\s*spot\s*fix|coach\s*drill|split[-\s]*bar\s*drill)\b/i.test(trimmed)) return '';
      const normCand = normalizeHeadingComparable(trimmed);
      if (!normCand) return '';
      if (normTitle && (normCand === normTitle || normCand.includes(normTitle) || normTitle.includes(normCand))) {
        return '';
      }
      return trimmed;
    };

    const partLabel = checkCandidate(c.sectionPartName);
    if (partLabel) return partLabel;

    if (c.isDrillSession) return '';

    const secLabel = checkCandidate(c.sectionName);
    if (secLabel) return secLabel;

    return '';
  }

  function getInstrumentHint(instrumentId) {
    const key = typeof instrumentId === 'string' ? instrumentId.trim().toLowerCase() : 'ukulele';
    return INSTRUMENT_ACTION_HINTS[key] || INSTRUMENT_ACTION_HINTS.ukulele;
  }

  function buildActivityReadyCue(ctx) {
    const c = ctx || {};
    const inst = getInstrumentHint(c.instrumentId);
    const title = cleanActivityTitle(c.activityTitle || c.title || '');
    const firstTarget = typeof c.firstTarget === 'string' ? c.firstTarget.trim() : '';
    const nextTarget = typeof c.nextTarget === 'string' ? c.nextTarget.trim() : '';

    if (c.activityType === 'song-practice') {
      const targetPart = firstTarget
        ? (nextTarget && nextTarget !== firstTarget
          ? `Start on ${firstTarget}, then get ready to move to ${nextTarget}.`
          : `Start cleanly on ${firstTarget}.`)
        : 'Press Play when you are ready to follow along bar by bar.';
      return title
        ? `${title} on ${inst.name}. ${targetPart}`
        : `${inst.name} song practice ready. ${targetPart}`;
    }

    const focusPart = firstTarget
      ? (nextTarget && nextTarget !== firstTarget
        ? `Begin with ${firstTarget} and prepare your hand early for ${nextTarget}.`
        : `Focus on landing ${firstTarget} cleanly before pressing Play.`)
      : `Press Play when you are ready to ${inst.verb} one bar at a time.`;

    return title
      ? `${title}. ${focusPart}`
      : `${inst.name} lesson ready. ${focusPart}`;
  }

  function buildHelpCue(ctx) {
    const c = ctx || {};
    const inst = getInstrumentHint(c.instrumentId);
    const title = cleanActivityTitle(c.activityTitle || c.title || '');
    const currentTarget = typeof c.currentTarget === 'string' ? c.currentTarget.trim() : '';
    const nextTarget = typeof c.nextTarget === 'string' ? c.nextTarget.trim() : '';
    const detail = typeof c.targetDetail === 'string' ? c.targetDetail.trim() : '';

    if (currentTarget) {
      const shapePart = detail ? ` (${detail})` : '';
      const nextPart = (nextTarget && nextTarget !== currentTarget)
        ? ` Then look ahead to ${nextTarget}.`
        : '';
      return `For ${currentTarget}${shapePart}: ${inst.tip}${nextPart}`;
    }

    if (title) {
      return `In ${title}: ${inst.tip}`;
    }

    return inst.tip;
  }

  function buildStepChangedCue(ctx) {
    const c = ctx || {};
    const sectionName = typeof c.sectionName === 'string' ? c.sectionName.trim() : '';
    const currentTarget = typeof c.currentTarget === 'string' ? c.currentTarget.trim() : '';
    const nextTarget = typeof c.nextTarget === 'string' ? c.nextTarget.trim() : '';

    if (sectionName && currentTarget) {
      const nextPart = (nextTarget && nextTarget !== currentTarget) ? `, moving to ${nextTarget} next` : '';
      return `Now in ${sectionName}: focus on ${currentTarget}${nextPart}.`;
    }
    if (sectionName) {
      return `Moving into ${sectionName}. Stay relaxed and keep a steady pulse.`;
    }
    if (currentTarget && nextTarget && nextTarget !== currentTarget) {
      return `Next focus: transition cleanly from ${currentTarget} to ${nextTarget}.`;
    }
    if (currentTarget) {
      return `Focus on ${currentTarget} cleanly in this section.`;
    }
    return '';
  }

  function buildCompletionDebriefCue(ctx) {
    const c = ctx || {};
    if (!c.verified) return '';
    const title = cleanActivityTitle(c.activityTitle || c.title || 'this activity');
    const score = Number.isFinite(Number(c.scorePct)) ? Math.round(Number(c.scorePct)) : null;
    const passed = c.passed === true;

    if (passed && score !== null) {
      return `Well done on ${title} — verified score ${score}%. Choose Done to save your progress or Next for your next step.`;
    }
    if (passed) {
      return `Well done completing ${title}. Choose Done to save your progress or Next to keep going.`;
    }
    if (score !== null) {
      return `Run finished on ${title} at ${score}%. Try another steady pass or switch on Wait for Me to lock in each change.`;
    }
    return `Run finished on ${title}. Take another steady pass whenever you are ready.`;
  }

  function createSpeechEngine(opts) {
    const options = opts || {};
    let isPlayingActive = false;
    let isMuted = false;
    let isSpeaking = false;
    let lastCueText = '';
    let lastFallbackReason = null;
    let queuedCue = null;
    let activeSessionToken = null;
    let activeUserScope = 'guest';
    let activeInstrumentId = null;
    let staleDiscardedCount = 0;
    const listeners = new Set();

    function getSynth() {
      if (Object.prototype.hasOwnProperty.call(options, 'speechSynthesis')) {
        return options.speechSynthesis;
      }
      if (typeof root !== 'undefined' && root.speechSynthesis) {
        return root.speechSynthesis;
      }
      return null;
    }

    function getUtteranceCtor() {
      if (Object.prototype.hasOwnProperty.call(options, 'SpeechSynthesisUtterance')) {
        return options.SpeechSynthesisUtterance;
      }
      if (typeof root !== 'undefined' && typeof root.SpeechSynthesisUtterance === 'function') {
        return root.SpeechSynthesisUtterance;
      }
      return null;
    }

    function emit(eventName, payload) {
      listeners.forEach((fn) => {
        try { fn(eventName, payload); } catch (_) {}
      });
    }

    function subscribe(fn) {
      if (typeof fn !== 'function') return () => {};
      listeners.add(fn);
      return () => listeners.delete(fn);
    }

    function stop() {
      const synth = getSynth();
      if (synth && typeof synth.cancel === 'function') {
        try { synth.cancel(); } catch (_) {}
      }
      isSpeaking = false;
      queuedCue = null;
      emit('stopped', { lastCueText });
    }

    /**
     * Updates active session/user/instrument context.
     * Clears any queued cue and cancels active speech when session, user, or
     * instrument changes so stale cues never leak across contexts.
     */
    function setSessionContext(ctx) {
      const c = ctx || {};
      const nextSession = c.sessionToken !== undefined ? (c.sessionToken || null) : activeSessionToken;
      const nextUserScope = c.user !== undefined
        ? getUserScopeId(c.user)
        : (c.userScope !== undefined ? String(c.userScope || 'guest') : activeUserScope);
      const nextInst = c.instrumentId !== undefined ? (c.instrumentId || null) : activeInstrumentId;

      const changed = (
        nextSession !== activeSessionToken ||
        nextUserScope !== activeUserScope ||
        nextInst !== activeInstrumentId
      );

      activeSessionToken = nextSession;
      activeUserScope = nextUserScope;
      activeInstrumentId = nextInst;

      if (changed) {
        if (queuedCue) {
          staleDiscardedCount += 1;
          emit('stale_discarded', { reason: 'context_changed', cue: queuedCue });
          queuedCue = null;
        }
        if (isSpeaking) {
          const synth = getSynth();
          if (synth && typeof synth.cancel === 'function') {
            try { synth.cancel(); } catch (_) {}
          }
          isSpeaking = false;
        }
      }
      return { sessionToken: activeSessionToken, userScope: activeUserScope, instrumentId: activeInstrumentId };
    }

    function setMuted(muted) {
      isMuted = Boolean(muted);
      if (isMuted) stop();
      emit('muteChanged', { isMuted });
      return isMuted;
    }

    function isQueuedCueStillCurrent(pending) {
      if (!pending) return false;
      if (pending.sessionToken && activeSessionToken && pending.sessionToken !== activeSessionToken) {
        return false;
      }
      if (pending.sessionToken && !activeSessionToken) {
        return false;
      }
      if (pending.userScope && pending.userScope !== activeUserScope) {
        return false;
      }
      if (pending.instrumentId && activeInstrumentId && pending.instrumentId !== activeInstrumentId) {
        return false;
      }
      if (typeof pending.isCueCurrent === 'function') {
        try {
          if (!pending.isCueCurrent(pending)) return false;
        } catch (_) {
          return false;
        }
      }
      return true;
    }

    function setActivePlaying(active) {
      const next = Boolean(active);
      const wasActive = isPlayingActive;
      isPlayingActive = next;
      if (isPlayingActive) {
        // Never talk over active continuous performance
        const synth = getSynth();
        if (synth && typeof synth.cancel === 'function' && isSpeaking) {
          try { synth.cancel(); } catch (_) {}
          isSpeaking = false;
        }
      } else if (wasActive && !isPlayingActive && queuedCue) {
        const pending = queuedCue;
        queuedCue = null;
        if (isQueuedCueStillCurrent(pending)) {
          deliverCue(Object.assign({}, pending, { fromQueue: true }));
        } else {
          staleDiscardedCount += 1;
          emit('stale_discarded', { reason: 'stale_after_pause', cue: pending });
        }
      }
      return isPlayingActive;
    }

    /**
     * Delivers a deterministic coach cue with exact caption/speech parity.
     * - Never speaks on passive page load (requires explicit speak: true from a valid gesture).
     * - Suppresses/queues noncritical speech during active playing and discards stale cues on pause.
     * - Gracefully falls back to visible text when speech API or voices fail/are absent.
     * - Never silently overwrites saved modality preference on fallback.
     */
    function deliverCue(cueOpts) {
      const c = cueOpts || {};
      const text = typeof c.text === 'string' ? c.text.trim() : '';
      const mode = normalizeModality(c.modality || getModality({ user: c.user, storage: c.storage }));
      const shouldSpeak = Boolean(c.speak) && (mode === MODALITY_MODES.VOICE_TEXT || mode === MODALITY_MODES.VOICE_ONLY);
      const showText = mode !== MODALITY_MODES.VOICE_ONLY || Boolean(c.forceCaptionOnFallback);
      const cueUserScope = c.user !== undefined ? getUserScopeId(c.user) : (c.userScope || activeUserScope);
      const cueSessionToken = c.sessionToken !== undefined ? c.sessionToken : activeSessionToken;
      const cueInstrumentId = c.instrumentId !== undefined ? c.instrumentId : activeInstrumentId;

      lastCueText = text;
      lastFallbackReason = null;

      if (!text) {
        return {
          ok: true,
          captionText: '',
          spokenText: null,
          spoken: false,
          showText,
          modality: mode,
          fallbackToText: false,
          reason: 'empty_text'
        };
      }

      // Page-load / passive update: update visible caption only, never autoplay speech
      if (!shouldSpeak) {
        const res = {
          ok: true,
          captionText: text,
          spokenText: null,
          spoken: false,
          showText: mode === MODALITY_MODES.TEXT_ONLY || mode === MODALITY_MODES.VOICE_TEXT,
          modality: mode,
          fallbackToText: false,
          reason: mode === MODALITY_MODES.TEXT_ONLY ? 'text_only_mode' : 'caption_only_update'
        };
        emit('cue', res);
        return res;
      }

      if (isMuted) {
        const res = {
          ok: true,
          captionText: text,
          spokenText: null,
          spoken: false,
          showText: true,
          modality: mode,
          fallbackToText: true,
          reason: 'muted'
        };
        lastFallbackReason = 'muted';
        emit('cue', res);
        return res;
      }

      if (isPlayingActive && !c.allowDuringPlayback) {
        queuedCue = Object.assign({}, c, {
          text,
          modality: mode,
          sessionToken: cueSessionToken,
          userScope: cueUserScope,
          instrumentId: cueInstrumentId
        });
        const res = {
          ok: true,
          captionText: text,
          spokenText: null,
          spoken: false,
          queued: true,
          showText: true,
          modality: mode,
          fallbackToText: true,
          reason: 'suppressed_during_active_playing'
        };
        lastFallbackReason = res.reason;
        emit('cue', res);
        return res;
      }

      const synth = getSynth();
      const UtteranceCtor = getUtteranceCtor();
      if (!synth || typeof synth.speak !== 'function' || !UtteranceCtor) {
        const res = {
          ok: true,
          captionText: text,
          spokenText: null,
          spoken: false,
          showText: true,
          modality: mode,
          fallbackToText: true,
          reason: 'speech_api_unavailable'
        };
        lastFallbackReason = res.reason;
        emit('fallback', res);
        return res;
      }

      let voices = [];
      try {
        voices = typeof synth.getVoices === 'function' ? (synth.getVoices() || []) : [];
      } catch (_) {
        voices = [];
      }

      if (options.requireVoiceList && (!Array.isArray(voices) || voices.length === 0)) {
        const res = {
          ok: true,
          captionText: text,
          spokenText: null,
          spoken: false,
          showText: true,
          modality: mode,
          fallbackToText: true,
          reason: 'no_voices_available'
        };
        lastFallbackReason = res.reason;
        emit('fallback', res);
        return res;
      }

      try {
        if (typeof synth.cancel === 'function') synth.cancel();
        const utter = new UtteranceCtor(text);
        utter.lang = 'en-US';
        utter.rate = 0.94;
        utter.pitch = 0.92;
        const preferred = pickPreferredVoice(voices);
        if (preferred) utter.voice = preferred;
        utter.onstart = () => {
          isSpeaking = true;
          emit('speaking', { captionText: text, modality: mode });
        };
        utter.onend = () => {
          isSpeaking = false;
          emit('ended', { captionText: text, modality: mode });
        };
        utter.onerror = (err) => {
          isSpeaking = false;
          const errCode = (err && err.error) ? String(err.error) : 'synthesis_error';
          lastFallbackReason = errCode;
          emit('fallback', {
            ok: true,
            captionText: text,
            spokenText: null,
            spoken: false,
            showText: true,
            modality: mode,
            fallbackToText: true,
            reason: errCode
          });
        };
        synth.speak(utter);
        isSpeaking = true;
        const res = {
          ok: true,
          captionText: text,
          spokenText: text,
          spoken: true,
          showText: mode === MODALITY_MODES.VOICE_TEXT,
          modality: mode,
          fallbackToText: false,
          reason: null
        };
        emit('cue', res);
        return res;
      } catch (err) {
        isSpeaking = false;
        const reason = (err && err.name === 'NotAllowedError') ? 'autoplay_blocked' : 'synthesis_exception';
        lastFallbackReason = reason;
        const res = {
          ok: true,
          captionText: text,
          spokenText: null,
          spoken: false,
          showText: true,
          modality: mode,
          fallbackToText: true,
          reason
        };
        emit('fallback', res);
        return res;
      }
    }

    function getStatus() {
      const synth = getSynth();
      return {
        apiAvailable: Boolean(synth && typeof synth.speak === 'function' && getUtteranceCtor()),
        isPlayingActive,
        isMuted,
        isSpeaking,
        lastCueText,
        lastFallbackReason,
        hasQueuedCue: Boolean(queuedCue),
        activeSessionToken,
        activeUserScope,
        activeInstrumentId,
        staleDiscardedCount
      };
    }

    return Object.freeze({
      deliverCue,
      stop,
      setMuted,
      setActivePlaying,
      setSessionContext,
      subscribe,
      getStatus
    });
  }

  /**
   * Deterministic QCoach Teacher Lifecycle Controller (F-03).
   * Single consistent QCoach teacher identity across Learn and Stage.
   * Connects real activity lifecycle events (activity_ready, help_requested,
   * step_changed, activity_completed) to the QCoach speech adapter with
   * deduplication, stale-session protection, and strict evidence honesty.
   */
  function createTeacherController(opts) {
    const options = opts || {};
    const engine = options.speechEngine || defaultEngine;
    const getUser = typeof options.getUser === 'function' ? options.getUser : () => null;
    const getStorageFn = typeof options.getStorage === 'function' ? options.getStorage : () => undefined;

    let cueSeq = 0;
    let currentSessionToken = null;
    let currentActivityId = null;
    let currentInstrumentId = null;
    let currentUserScope = 'guest';
    let lastTransitionKey = null;
    let lastCue = null;
    const history = [];
    const listeners = new Set();

    function emit(cueRecord) {
      listeners.forEach((fn) => {
        try { fn(cueRecord); } catch (_) {}
      });
    }

    function subscribe(fn) {
      if (typeof fn !== 'function') return () => {};
      listeners.add(fn);
      return () => listeners.delete(fn);
    }

    function resetContext(ctx) {
      const c = ctx || {};
      const user = c.user !== undefined ? c.user : getUser();
      currentSessionToken = c.sessionToken || null;
      currentActivityId = c.activityId || null;
      currentInstrumentId = c.instrumentId || null;
      currentUserScope = getUserScopeId(user);
      lastTransitionKey = null;
      engine.setSessionContext({
        sessionToken: currentSessionToken,
        userScope: currentUserScope,
        instrumentId: currentInstrumentId
      });
      if (c.stopSpeech !== false) {
        engine.stop();
      }
      if (c.clearHistory) {
        history.length = 0;
        lastCue = null;
      }
      return getState();
    }

    function dispatchEventCue(kind, ctx, text, extra) {
      const c = ctx || {};
      const user = c.user !== undefined ? c.user : getUser();
      const userScope = getUserScopeId(user);
      const sessionToken = c.sessionToken || currentSessionToken || null;
      const instrumentId = c.instrumentId || currentInstrumentId || 'ukulele';
      const activityId = c.activityId || currentActivityId || null;
      const stepKey = c.stepKey || null;
      const speechPermitted = Boolean(c.userInitiated);

      if (!text) {
        return { ok: false, skipped: true, reason: 'empty_cue_text', kind };
      }

      cueSeq += 1;
      const cueId = `${kind}:${sessionToken || 'none'}:${cueSeq}`;
      const delivery = engine.deliverCue({
        text,
        speak: speechPermitted,
        user,
        storage: c.storage !== undefined ? c.storage : getStorageFn(),
        modality: c.modality,
        sessionToken,
        userScope,
        instrumentId,
        stepKey,
        isCueCurrent: () => {
          if (sessionToken && currentSessionToken !== sessionToken) return false;
          if (userScope !== currentUserScope) return false;
          if (stepKey && extra && extra.transitionKey && lastTransitionKey !== extra.transitionKey) return false;
          return true;
        }
      });

      const record = Object.freeze({
        ok: true,
        cueId,
        kind,
        sessionToken,
        activityId,
        instrumentId,
        activityTitle: cleanActivityTitle(c.activityTitle || c.title || ''),
        stepKey,
        text: delivery.captionText,
        speechPermitted,
        delivery,
        createdAt: Date.now()
      });

      lastCue = record;
      history.push(record);
      if (history.length > 12) history.shift();
      emit(record);
      return record;
    }

    function onActivityReady(ctx) {
      const c = ctx || {};
      const user = c.user !== undefined ? c.user : getUser();
      currentSessionToken = c.sessionToken || null;
      currentActivityId = c.activityId || null;
      currentInstrumentId = c.instrumentId || 'ukulele';
      currentUserScope = getUserScopeId(user);
      lastTransitionKey = null;

      engine.setSessionContext({
        sessionToken: currentSessionToken,
        userScope: currentUserScope,
        instrumentId: currentInstrumentId
      });

      const text = buildActivityReadyCue(c);
      return dispatchEventCue(CUE_KINDS.ACTIVITY_READY, Object.assign({}, c, {
        user,
        sessionToken: currentSessionToken,
        activityId: currentActivityId,
        instrumentId: currentInstrumentId,
        stepKey: 'intro'
      }), text);
    }

    function onHelpRequested(ctx) {
      const c = ctx || {};
      const text = buildHelpCue(c);
      return dispatchEventCue(CUE_KINDS.HELP_REQUESTED, Object.assign({}, c, {
        userInitiated: c.userInitiated !== false,
        stepKey: c.stepKey || 'help'
      }), text);
    }

    function onStepChanged(ctx) {
      const c = ctx || {};
      // Never speak/spam on ordinary bar ticks or unkeyed renders
      if (c.isOrdinaryBarTick) {
        return { ok: false, skipped: true, reason: 'ordinary_bar_tick', kind: CUE_KINDS.STEP_CHANGED };
      }
      const sessionToken = c.sessionToken || currentSessionToken || 'none';
      const rawKey = typeof c.transitionKey === 'string' && c.transitionKey.trim()
        ? c.transitionKey.trim()
        : (c.sectionName ? `section:${c.sectionName}` : '');
      if (!rawKey) {
        return { ok: false, skipped: true, reason: 'missing_transition_key', kind: CUE_KINDS.STEP_CHANGED };
      }
      const dedupeKey = `${sessionToken}::${rawKey}`;
      if (dedupeKey === lastTransitionKey) {
        return { ok: false, skipped: true, reason: 'duplicate_transition', kind: CUE_KINDS.STEP_CHANGED };
      }
      lastTransitionKey = dedupeKey;
      const text = buildStepChangedCue(c);
      return dispatchEventCue(CUE_KINDS.STEP_CHANGED, Object.assign({}, c, {
        stepKey: rawKey
      }), text, { transitionKey: dedupeKey });
    }

    function onActivityCompleted(ctx) {
      const c = ctx || {};
      if (!c.verified) {
        return { ok: false, skipped: true, reason: 'unverified_completion', kind: CUE_KINDS.ACTIVITY_COMPLETED };
      }
      if (c.sessionToken && currentSessionToken && c.sessionToken !== currentSessionToken) {
        return { ok: false, skipped: true, reason: 'stale_session_completion', kind: CUE_KINDS.ACTIVITY_COMPLETED };
      }
      const text = buildCompletionDebriefCue(c);
      return dispatchEventCue(CUE_KINDS.ACTIVITY_COMPLETED, Object.assign({}, c, {
        stepKey: 'debrief'
      }), text);
    }

    function getState() {
      return {
        currentSessionToken,
        currentActivityId,
        currentInstrumentId,
        currentUserScope,
        lastTransitionKey,
        lastCue,
        historyCount: history.length,
        history: history.slice()
      };
    }

    return Object.freeze({
      CUE_KINDS,
      onActivityReady,
      onHelpRequested,
      onStepChanged,
      onActivityCompleted,
      resetContext,
      subscribe,
      getState
    });
  }

  const defaultEngine = createSpeechEngine();
  const defaultTeacher = createTeacherController({ speechEngine: defaultEngine });

  const coachSpeechModule = Object.freeze({
    MODALITY_MODES,
    VALID_MODALITIES,
    DEFAULT_MODALITY,
    MODALITY_LABELS,
    CUE_KINDS,
    GUEST_KEY,
    ACCOUNT_KEY_PREFIX,
    isEmailLike,
    resolveSafeDisplayName,
    formatPracticeLevelLabel,
    normalizeModality,
    getUserScopeId,
    getModalityStorageKey,
    getModality,
    setModality,
    pickPreferredVoice,
    LEARNER_DISPLAY_TITLE_MAP,
    formatLearnerDisplayTitle,
    cleanActivityTitle,
    resolveDistinctStageSectionLabel,
    buildActivityReadyCue,
    buildHelpCue,
    buildStepChangedCue,
    buildCompletionDebriefCue,
    createSpeechEngine,
    createTeacherController,
    speechEngine: defaultEngine,
    teacher: defaultTeacher
  });

  QCoach.coachSpeech = coachSpeechModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = coachSpeechModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
