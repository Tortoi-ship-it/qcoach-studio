/**
 * QCoach Studio — M5.7 Interactive Coach: Deterministic Guided Practice State Machine
 *
 * Implements a deterministic, cancellable guided-practice orchestrator with:
 * - Explicit legal state transition table (rejects every illegal transition without mutation)
 * - Generation token (`generationId`) to invalidate stale async timers/callbacks
 * - Clear turn ownership (`teacher` vs `learner`) for call-and-response and demonstrations
 * - Musical count-in that never overlaps active learner playing
 * - Tempo-adjusted repetition ONLY when the real tempo adapter confirms an actual BPM change
 * - Optional, non-blocking hints that never hijack Stage controls or award progress
 * - Completion gating: `completed` is reachable ONLY from `learner_attempt` when the existing
 *   Stage/activity contract supplies `verified: true` and `genuineCompletion: true`
 * - Zero progress/achievement writes on demo, count-in, prompt, hint, cancel, exit, or interrupt
 * - Safe idempotent teardown on cancel, exit, navigation away, refresh, account switch, or instrument switch
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});
  QCoach.coach = QCoach.coach || {};

  const STATE_MACHINE_VERSION = '1.0.0';

  const STATES = Object.freeze({
    IDLE: 'idle',
    READY: 'ready',
    COUNT_IN: 'count_in',
    DEMONSTRATION: 'demonstration',
    LEARNER_ATTEMPT: 'learner_attempt',
    HINT: 'hint',
    REPEAT: 'repeat',
    COMPLETED: 'completed',
    CANCELLED: 'cancelled',
    EXITED: 'exited',
    INTERRUPTED: 'interrupted',
    ERROR: 'error'
  });

  const ACTIVE_STATES = Object.freeze([
    STATES.READY,
    STATES.COUNT_IN,
    STATES.DEMONSTRATION,
    STATES.LEARNER_ATTEMPT,
    STATES.HINT,
    STATES.REPEAT
  ]);

  const TERMINAL_STATES = Object.freeze([
    STATES.COMPLETED,
    STATES.CANCELLED,
    STATES.EXITED,
    STATES.INTERRUPTED,
    STATES.ERROR
  ]);

  const LEGAL_TRANSITIONS = Object.freeze({
    [STATES.IDLE]: Object.freeze([STATES.READY]),
    [STATES.READY]: Object.freeze([
      STATES.COUNT_IN,
      STATES.DEMONSTRATION,
      STATES.LEARNER_ATTEMPT,
      STATES.HINT,
      STATES.CANCELLED,
      STATES.EXITED,
      STATES.INTERRUPTED,
      STATES.ERROR
    ]),
    [STATES.COUNT_IN]: Object.freeze([
      STATES.DEMONSTRATION,
      STATES.LEARNER_ATTEMPT,
      STATES.CANCELLED,
      STATES.EXITED,
      STATES.INTERRUPTED,
      STATES.ERROR
    ]),
    [STATES.DEMONSTRATION]: Object.freeze([
      STATES.READY,
      STATES.COUNT_IN,
      STATES.LEARNER_ATTEMPT,
      STATES.HINT,
      STATES.REPEAT,
      STATES.CANCELLED,
      STATES.EXITED,
      STATES.INTERRUPTED,
      STATES.ERROR
    ]),
    [STATES.LEARNER_ATTEMPT]: Object.freeze([
      STATES.HINT,
      STATES.REPEAT,
      STATES.DEMONSTRATION,
      STATES.COMPLETED,
      STATES.CANCELLED,
      STATES.EXITED,
      STATES.INTERRUPTED,
      STATES.ERROR
    ]),
    [STATES.HINT]: Object.freeze([
      STATES.READY,
      STATES.COUNT_IN,
      STATES.DEMONSTRATION,
      STATES.LEARNER_ATTEMPT,
      STATES.REPEAT,
      STATES.CANCELLED,
      STATES.EXITED,
      STATES.INTERRUPTED,
      STATES.ERROR
    ]),
    [STATES.REPEAT]: Object.freeze([
      STATES.READY,
      STATES.COUNT_IN,
      STATES.DEMONSTRATION,
      STATES.LEARNER_ATTEMPT,
      STATES.CANCELLED,
      STATES.EXITED,
      STATES.INTERRUPTED,
      STATES.ERROR
    ]),
    [STATES.COMPLETED]: Object.freeze([STATES.IDLE, STATES.READY]),
    [STATES.CANCELLED]: Object.freeze([STATES.IDLE, STATES.READY]),
    [STATES.EXITED]: Object.freeze([STATES.IDLE, STATES.READY]),
    [STATES.INTERRUPTED]: Object.freeze([STATES.IDLE, STATES.READY]),
    [STATES.ERROR]: Object.freeze([STATES.IDLE, STATES.READY])
  });

  function canTransition(fromState, toState) {
    const allowed = LEGAL_TRANSITIONS[fromState];
    return Boolean(allowed && allowed.includes(toState));
  }

  function isActiveState(st) {
    return ACTIVE_STATES.includes(st);
  }

  function createGuidedPracticeSession(options) {
    const opts = options || {};
    const timerApi = opts.timers || {
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      clearTimeout: (id) => clearTimeout(id)
    };
    const demoAdapter = opts.demoAdapter || null;
    const countInAdapter = opts.countInAdapter || null;
    const tempoAdapter = opts.tempoAdapter || null;
    const stageAdapter = opts.stageAdapter || null;
    const speechEngine = opts.speechEngine || null;

    let state = STATES.IDLE;
    let generationId = 0;
    let cycleCount = 0;
    let mode = 'guided'; // 'guided' | 'call_and_response'
    let turnRole = 'none'; // 'teacher' | 'learner' | 'none'
    let promptCompleted = false;
    let learnerResponseStarted = false;
    let lastReason = null;
    let lastError = null;
    let lastHintText = null;
    let sessionContext = null;
    let lastTempoAdjustment = null;
    let completionCommitted = false;

    const activeTimers = new Set();
    const listeners = new Set();
    const history = [];

    function clearAllTimers() {
      activeTimers.forEach((id) => {
        try { timerApi.clearTimeout(id); } catch (_) {}
      });
      activeTimers.clear();
    }

    function scheduleTimer(fn, delayMs) {
      const myGen = generationId;
      let tid = null;
      tid = timerApi.setTimeout(() => {
        activeTimers.delete(tid);
        if (myGen !== generationId) return; // Stale async generation guard
        fn();
      }, Math.max(0, Number(delayMs) || 0));
      activeTimers.add(tid);
      return tid;
    }

    function stopExternalPlaybackAndSpeech() {
      if (demoAdapter && typeof demoAdapter.stopDemo === 'function') {
        try { demoAdapter.stopDemo(); } catch (_) {}
      }
      if (countInAdapter && typeof countInAdapter.stopCountIn === 'function') {
        try { countInAdapter.stopCountIn(); } catch (_) {}
      }
      if (speechEngine && typeof speechEngine.stop === 'function') {
        try { speechEngine.stop(); } catch (_) {}
      }
    }

    function getSnapshot() {
      return Object.freeze({
        version: STATE_MACHINE_VERSION,
        state,
        active: isActiveState(state),
        generationId,
        cycleCount,
        mode,
        turnRole,
        promptCompleted,
        learnerResponseStarted,
        completionCommitted,
        lastReason,
        lastError,
        lastHintText,
        lastTempoAdjustment,
        context: sessionContext ? Object.freeze(Object.assign({}, sessionContext)) : null,
        activeTimerCount: activeTimers.size,
        historyLength: history.length
      });
    }

    function emit(eventType, detail) {
      const snap = getSnapshot();
      listeners.forEach((fn) => {
        try { fn(eventType, snap, detail || null); } catch (_) {}
      });
    }

    function subscribe(fn) {
      if (typeof fn !== 'function') return () => {};
      listeners.add(fn);
      return () => listeners.delete(fn);
    }

    function transition(toState, meta) {
      const info = meta || {};
      if (!canTransition(state, toState)) {
        return Object.freeze({
          ok: false,
          rejected: true,
          reason: 'illegal_transition',
          from: state,
          to: toState,
          snapshot: getSnapshot()
        });
      }
      const fromState = state;
      // Clear pending timers & bump generation on every state change to prevent stale callbacks
      clearAllTimers();
      generationId += 1;
      state = toState;
      lastReason = info.reason || null;
      if (toState !== STATES.ERROR) lastError = null;

      if (toState === STATES.DEMONSTRATION) {
        turnRole = 'teacher';
      } else if (toState === STATES.LEARNER_ATTEMPT) {
        turnRole = 'learner';
        learnerResponseStarted = true;
      } else if (toState === STATES.COUNT_IN) {
        turnRole = info.nextRole || 'teacher';
      } else if (TERMINAL_STATES.includes(toState) || toState === STATES.IDLE) {
        turnRole = 'none';
      }

      history.push(Object.freeze({ from: fromState, to: toState, reason: lastReason, gen: generationId }));
      emit('transition', { from: fromState, to: toState, reason: lastReason });

      return Object.freeze({
        ok: true,
        rejected: false,
        from: fromState,
        to: toState,
        snapshot: getSnapshot()
      });
    }

    /**
     * Starts a guided practice session (moves idle/terminal -> ready).
     * Rejects double-start when already active.
     */
    function start(ctx) {
      if (isActiveState(state)) {
        return Object.freeze({
          ok: false,
          rejected: true,
          reason: 'already_active',
          snapshot: getSnapshot()
        });
      }
      const c = (ctx && typeof ctx === 'object') ? ctx : {};
      sessionContext = {
        instrumentId: c.instrumentId || 'ukulele',
        activityId: c.activityId || '',
        activityTitle: c.activityTitle || '',
        sessionToken: c.sessionToken || null,
        accountScope: c.accountScope || 'guest',
        target: c.target || '',
        bpm: Number.isFinite(Number(c.bpm)) ? Math.round(Number(c.bpm)) : null,
        meter: c.meter || '4/4'
      };
      mode = c.mode === 'call_and_response' ? 'call_and_response' : 'guided';
      cycleCount = 1;
      promptCompleted = false;
      learnerResponseStarted = false;
      completionCommitted = false;
      lastHintText = null;
      lastTempoAdjustment = null;

      return transition(STATES.READY, { reason: 'session_started' });
    }

    /**
     * Runs a musical count-in (e.g., 4 beats in 4/4, 3 beats in 3/4, 6 beats in 6/8)
     * before transitioning cleanly into `nextPhase` ('learner_attempt' or 'demonstration').
     * Never overlaps active learner playing.
     */
    function startCountIn(optsIn) {
      const o = optsIn || {};
      const nextPhase = o.nextPhase === STATES.DEMONSTRATION ? STATES.DEMONSTRATION : STATES.LEARNER_ATTEMPT;
      if (stageAdapter && typeof stageAdapter.isLearnerPlaying === 'function' && stageAdapter.isLearnerPlaying()) {
        return Object.freeze({
          ok: false,
          rejected: true,
          reason: 'cannot_overlap_active_learner_play',
          snapshot: getSnapshot()
        });
      }
      if (countInAdapter && typeof countInAdapter.isSupported === 'function' && !countInAdapter.isSupported(sessionContext)) {
        return Object.freeze({
          ok: false,
          rejected: false,
          supported: false,
          reason: 'count_in_unavailable',
          snapshot: getSnapshot()
        });
      }

      const tr = transition(STATES.COUNT_IN, {
        reason: 'count_in_started',
        nextRole: nextPhase === STATES.DEMONSTRATION ? 'teacher' : 'learner'
      });
      if (!tr.ok) return tr;

      const myGen = generationId;
      const meterStr = String((sessionContext && sessionContext.meter) || '4/4');
      const beats = meterStr.startsWith('3/') ? 3 : (meterStr.startsWith('6/') ? 6 : 4);
      const bpm = (sessionContext && sessionContext.bpm) ? Math.max(40, Math.min(180, sessionContext.bpm)) : 72;
      const beatMs = Number.isFinite(Number(o.beatMsOverride)) ? Math.max(0, Number(o.beatMsOverride)) : Math.round((60 / bpm) * 1000);

      let beatIndex = 0;
      function tickBeat() {
        if (myGen !== generationId || state !== STATES.COUNT_IN) return;
        beatIndex += 1;
        if (countInAdapter && typeof countInAdapter.onBeat === 'function') {
          try { countInAdapter.onBeat(beatIndex, beats, sessionContext); } catch (_) {}
        }
        emit('count_in_beat', { beat: beatIndex, totalBeats: beats });
        if (beatIndex < beats) {
          scheduleTimer(tickBeat, beatMs);
        } else {
          scheduleTimer(() => {
            if (myGen !== generationId || state !== STATES.COUNT_IN) return;
            if (nextPhase === STATES.DEMONSTRATION) {
              startDemonstration();
            } else {
              startLearnerAttempt({ reason: 'count_in_finished' });
            }
          }, beatMs);
        }
      }

      if (o.syncImmediate === true) {
        for (let b = 1; b <= beats; b++) {
          if (countInAdapter && typeof countInAdapter.onBeat === 'function') {
            try { countInAdapter.onBeat(b, beats, sessionContext); } catch (_) {}
          }
          emit('count_in_beat', { beat: b, totalBeats: beats });
        }
        return nextPhase === STATES.DEMONSTRATION
          ? startDemonstration()
          : startLearnerAttempt({ reason: 'count_in_finished' });
      }

      tickBeat();
      return Object.freeze({ ok: true, state, beats, beatMs, snapshot: getSnapshot() });
    }

    /**
     * Plays a repeatable, cancellable teacher demonstration using the real instrument adapter.
     * NEVER grants completion or writes progress.
     */
    function startDemonstration(demoOpts) {
      const o = demoOpts || {};
      if (!demoAdapter || (typeof demoAdapter.isSupported === 'function' && !demoAdapter.isSupported(sessionContext && sessionContext.instrumentId, sessionContext))) {
        return Object.freeze({
          ok: false,
          rejected: false,
          supported: false,
          reason: 'demonstration_unavailable',
          message: `Demonstration audio is not available for ${(sessionContext && sessionContext.instrumentId) || 'this instrument'} in this context.`,
          snapshot: getSnapshot()
        });
      }

      const tr = transition(STATES.DEMONSTRATION, { reason: 'teacher_demonstration' });
      if (!tr.ok) return tr;

      const myGen = generationId;
      promptCompleted = false;

      const onDemoDone = () => {
        if (myGen !== generationId || state !== STATES.DEMONSTRATION) return;
        promptCompleted = true;
        emit('demonstration_completed', {
          instrumentId: sessionContext && sessionContext.instrumentId,
          cycleCount,
          awardsProgress: false
        });
      };

      try {
        const res = demoAdapter.startDemo(sessionContext, onDemoDone, o);
        if (res && res.ok === false) {
          lastError = res.reason || 'demonstration_failed';
          transition(STATES.ERROR, { reason: lastError });
          return Object.freeze({ ok: false, reason: lastError, snapshot: getSnapshot() });
        }
      } catch (err) {
        lastError = (err && err.message) ? err.message : 'demonstration_exception';
        transition(STATES.ERROR, { reason: 'demonstration_exception' });
        return Object.freeze({ ok: false, reason: 'demonstration_exception', snapshot: getSnapshot() });
      }

      return Object.freeze({
        ok: true,
        state,
        turnRole: 'teacher',
        awardsProgress: false,
        snapshot: getSnapshot()
      });
    }

    /**
     * Transitions to active learner attempt (`learner_attempt`).
     * In call-and-response mode, clearly marks learner response turn.
     */
    function startLearnerAttempt(optsAttempt) {
      const o = optsAttempt || {};
      if (demoAdapter && typeof demoAdapter.stopDemo === 'function') {
        try { demoAdapter.stopDemo(); } catch (_) {}
      }
      const tr = transition(STATES.LEARNER_ATTEMPT, { reason: o.reason || 'learner_attempt_started' });
      if (!tr.ok) return tr;

      if (stageAdapter && typeof stageAdapter.onLearnerAttemptStart === 'function') {
        try { stageAdapter.onLearnerAttemptStart(sessionContext); } catch (_) {}
      }
      return Object.freeze({
        ok: true,
        state,
        turnRole: 'learner',
        snapshot: getSnapshot()
      });
    }

    /**
     * Offers an optional, non-blocking hint. Never hijacks Stage controls or writes progress.
     */
    function showHint(hintText) {
      const text = typeof hintText === 'string' && hintText.trim()
        ? hintText.trim().slice(0, 220)
        : 'Keep a steady beat and use Wait for Me if you want extra time on this target.';
      const tr = transition(STATES.HINT, { reason: 'optional_hint' });
      if (!tr.ok) return tr;
      lastHintText = text;
      emit('hint_shown', { text, nonBlocking: true, awardsProgress: false });
      return Object.freeze({
        ok: true,
        state,
        hintText: text,
        nonBlocking: true,
        awardsProgress: false,
        snapshot: getSnapshot()
      });
    }

    /**
     * Enters an explicit learner-controlled repeat cycle, optionally applying a verified
     * tempo adjustment ONLY when `tempoAdapter` genuinely supports and confirms it.
     */
    function requestRepeat(repeatOpts) {
      const o = repeatOpts || {};
      const tr = transition(STATES.REPEAT, { reason: 'learner_repeat_requested' });
      if (!tr.ok) return tr;
      cycleCount += 1;
      promptCompleted = false;
      learnerResponseStarted = false;

      let tempoResult = null;
      if (Number.isFinite(Number(o.targetBpm))) {
        tempoResult = adjustTempo(Number(o.targetBpm));
      }

      emit('repeat_ready', { cycleCount, tempoResult });
      return Object.freeze({
        ok: true,
        state,
        cycleCount,
        tempoResult,
        snapshot: getSnapshot()
      });
    }

    /**
     * Adjusts tempo ONLY when the real tempo adapter supports it and confirms the new BPM.
     * Never claims a tempo change that did not actually occur.
     */
    function adjustTempo(targetBpm) {
      const requestedBpm = Math.round(Number(targetBpm));
      if (!Number.isFinite(requestedBpm) || requestedBpm <= 0) {
        return Object.freeze({ ok: false, supported: false, reason: 'invalid_target_bpm' });
      }
      if (!tempoAdapter || typeof tempoAdapter.isSupported !== 'function' || !tempoAdapter.isSupported(sessionContext)) {
        lastTempoAdjustment = Object.freeze({
          ok: false,
          supported: false,
          reason: 'tempo_control_unavailable',
          requestedBpm,
          previousBpm: null,
          actualBpm: null
        });
        emit('tempo_unavailable', lastTempoAdjustment);
        return lastTempoAdjustment;
      }

      const previousBpm = typeof tempoAdapter.getCurrentBpm === 'function'
        ? tempoAdapter.getCurrentBpm(sessionContext)
        : (sessionContext ? sessionContext.bpm : null);

      const applyRes = tempoAdapter.setBpm(requestedBpm, sessionContext);
      const actualBpm = (applyRes && Number.isFinite(Number(applyRes.actualBpm)))
        ? Math.round(Number(applyRes.actualBpm))
        : (typeof tempoAdapter.getCurrentBpm === 'function' ? tempoAdapter.getCurrentBpm(sessionContext) : null);

      const changed = Boolean(
        applyRes && applyRes.ok === true &&
        Number.isFinite(actualBpm) &&
        actualBpm === requestedBpm &&
        (previousBpm === null || actualBpm !== previousBpm)
      );

      if (!changed) {
        lastTempoAdjustment = Object.freeze({
          ok: false,
          supported: true,
          reason: (applyRes && applyRes.reason) || 'tempo_not_verified',
          requestedBpm,
          previousBpm,
          actualBpm
        });
        emit('tempo_rejected', lastTempoAdjustment);
        return lastTempoAdjustment;
      }

      if (sessionContext) sessionContext.bpm = actualBpm;
      lastTempoAdjustment = Object.freeze({
        ok: true,
        supported: true,
        reason: 'tempo_verified',
        requestedBpm,
        previousBpm,
        actualBpm
      });
      emit('tempo_adjusted', lastTempoAdjustment);
      return lastTempoAdjustment;
    }

    /**
     * Completes the guided practice session ONLY when:
     * - Current state is `learner_attempt`
     * - Existing Stage/activity contract explicitly confirms `verified === true && genuineCompletion === true`
     * - Session token matches (when a sessionToken was bound)
     * - Never double-commits completion (idempotent rejection on duplicate calls)
     */
    function completeFromActivityContract(payload) {
      const p = (payload && typeof payload === 'object') ? payload : {};
      if (completionCommitted || state === STATES.COMPLETED) {
        return Object.freeze({
          ok: false,
          rejected: true,
          reason: 'already_completed',
          snapshot: getSnapshot()
        });
      }
      if (state !== STATES.LEARNER_ATTEMPT) {
        return Object.freeze({
          ok: false,
          rejected: true,
          reason: 'completion_requires_learner_attempt',
          from: state,
          snapshot: getSnapshot()
        });
      }
      if (p.verified !== true || p.genuineCompletion !== true) {
        return Object.freeze({
          ok: false,
          rejected: true,
          reason: 'unverified_completion_rejected',
          snapshot: getSnapshot()
        });
      }
      if (sessionContext && sessionContext.sessionToken && p.sessionToken && p.sessionToken !== sessionContext.sessionToken) {
        return Object.freeze({
          ok: false,
          rejected: true,
          reason: 'session_token_mismatch',
          snapshot: getSnapshot()
        });
      }

      completionCommitted = true;
      const tr = transition(STATES.COMPLETED, { reason: 'verified_activity_completion' });
      emit('completed', {
        activityId: sessionContext && sessionContext.activityId,
        instrumentId: sessionContext && sessionContext.instrumentId,
        cycleCount,
        verified: true
      });
      return tr;
    }

    function cancel(reason) {
      stopExternalPlaybackAndSpeech();
      clearAllTimers();
      if (!isActiveState(state)) {
        return Object.freeze({ ok: true, idempotent: true, state, snapshot: getSnapshot() });
      }
      return transition(STATES.CANCELLED, { reason: reason || 'learner_cancelled' });
    }

    function exit(reason) {
      stopExternalPlaybackAndSpeech();
      clearAllTimers();
      if (!isActiveState(state)) {
        return Object.freeze({ ok: true, idempotent: true, state, snapshot: getSnapshot() });
      }
      return transition(STATES.EXITED, { reason: reason || 'learner_exited' });
    }

    function interrupt(reason) {
      stopExternalPlaybackAndSpeech();
      clearAllTimers();
      if (!isActiveState(state)) {
        return Object.freeze({ ok: true, idempotent: true, state, snapshot: getSnapshot() });
      }
      return transition(STATES.INTERRUPTED, { reason: reason || 'lifecycle_interrupted' });
    }

    function reset() {
      stopExternalPlaybackAndSpeech();
      clearAllTimers();
      if (state === STATES.IDLE) {
        return Object.freeze({ ok: true, idempotent: true, state, snapshot: getSnapshot() });
      }
      if (isActiveState(state)) {
        transition(STATES.CANCELLED, { reason: 'reset_from_active' });
      }
      return transition(STATES.IDLE, { reason: 'reset_to_idle' });
    }

    function dispose() {
      stopExternalPlaybackAndSpeech();
      clearAllTimers();
      if (isActiveState(state)) {
        transition(STATES.INTERRUPTED, { reason: 'disposed' });
      }
      listeners.clear();
    }

    return Object.freeze({
      STATES,
      LEGAL_TRANSITIONS,
      canTransition,
      getSnapshot,
      getHistory: () => Object.freeze(history.slice()),
      subscribe,
      start,
      startCountIn,
      startDemonstration,
      startLearnerAttempt,
      showHint,
      requestRepeat,
      adjustTempo,
      completeFromActivityContract,
      cancel,
      exit,
      interrupt,
      reset,
      dispose
    });
  }

  const guidedPracticeModule = Object.freeze({
    STATE_MACHINE_VERSION,
    STATES,
    ACTIVE_STATES,
    TERMINAL_STATES,
    LEGAL_TRANSITIONS,
    canTransition,
    isActiveState,
    createGuidedPracticeSession
  });

  QCoach.coach.guidedPractice = guidedPracticeModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = guidedPracticeModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
