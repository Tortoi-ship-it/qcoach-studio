/**
 * QCoach Studio — Shared Application State & Session Lifecycle (M1.2)
 * Coordinates shared transient session state, lightweight pub/sub events,
 * and clean state resets during instrument switching or account changes
 * so no state leaks across instruments or accounts.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const listeners = new Map();
  let boundAppState = null;

  function on(eventName, handler) {
    if (typeof handler !== 'function') return () => {};
    if (!listeners.has(eventName)) listeners.set(eventName, new Set());
    listeners.get(eventName).add(handler);
    return () => off(eventName, handler);
  }

  function off(eventName, handler) {
    const set = listeners.get(eventName);
    if (set) set.delete(handler);
  }

  function emit(eventName, payload) {
    const set = listeners.get(eventName);
    if (!set) return;
    for (const handler of Array.from(set)) {
      try {
        handler(payload);
      } catch (err) {
        if (QCoach.diagnostics) {
          QCoach.diagnostics.error('state', `Event listener failed for "${eventName}"`, err);
        }
      }
    }
  }

  function bindAppState(appStateObj) {
    boundAppState = appStateObj;
    return boundAppState;
  }

  function getAppState() {
    return boundAppState || (typeof root.state === 'object' ? root.state : null);
  }

  /**
   * Clears transient practice/drill/plan state when switching instruments
   * or accounts so state from one instrument never leaks into another.
   */
  function resetTransientInstrumentSession(reason, targetState) {
    const s = targetState || getAppState();
    if (s && typeof s === 'object') {
      s.pendingPlanContext = null;
      s.activeDrillMeta = null;
      s.smartDrillActive = false;
      s.smartDrillStageIdx = 0;
    }
    if (typeof root.tunerInstrumentOverride !== 'undefined') {
      root.tunerInstrumentOverride = null;
    }
    if (typeof root.qcoachLastExamSongByDrill === 'object' && root.qcoachLastExamSongByDrill) {
      for (const k of Object.keys(root.qcoachLastExamSongByDrill)) {
        delete root.qcoachLastExamSongByDrill[k];
      }
    }
    emit('session:reset', { reason: reason || 'switch' });
  }

  const stateModule = Object.freeze({
    on,
    off,
    emit,
    bindAppState,
    getAppState,
    resetTransientInstrumentSession
  });

  QCoach.stateStore = stateModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = stateModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
