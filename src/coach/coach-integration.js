/**
 * QCoach Studio — M5.6 Virtual Coach Foundation: Lifecycle & Stage Integration Bridge
 * Proposed workstream: M5.6 Virtual Coach Foundation (no milestone renumbering).
 *
 * Exposes stable lifecycle methods/events for:
 * - prepareIntroduction(ctx): before activity launch (never autoplays on page load)
 * - handleActivityCompleted(ctx): genuine completion -> evidence normalization -> debrief
 * - recommendNextActivity(ctx): catalogue-verified next activity -> existing Stage launch contract
 * - requestHelp(ctx): truthful help/limitation respecting active-playing suppression
 *
 * Never bypasses src/stage/activity-descriptor.js, activity-registry.js, origin binding,
 * interrupt/resume, or Stage transport ownership.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});
  QCoach.coach = QCoach.coach || {};

  function resolveCoachDep(nsKey, relPath) {
    if (QCoach.coach && QCoach.coach[nsKey]) return QCoach.coach[nsKey];
    if (typeof require === 'function') {
      try { return require(relPath); } catch (_) {}
    }
    return null;
  }

  function createCoachIntegration(opts) {
    const options = opts || {};
    const orchMod = resolveCoachDep('orchestrator', './teacher-orchestrator.js');
    const orchestrator = options.orchestrator || (orchMod && orchMod.defaultOrchestrator);
    const speechMod = resolveCoachDep('speechEngine', './speech-engine.js');
    const speech = options.speechEngine || (speechMod && speechMod.defaultSpeechEngine);
    const listeners = new Set();

    function emit(eventName, payload) {
      listeners.forEach((fn) => {
        try { fn(eventName, payload); } catch (_) {}
      });
      if (QCoach.stateStore && typeof QCoach.stateStore.emit === 'function') {
        try { QCoach.stateStore.emit(`coach:${eventName}`, payload); } catch (_) {}
      }
    }

    function subscribe(fn) {
      if (typeof fn !== 'function') return () => {};
      listeners.add(fn);
      return () => listeners.delete(fn);
    }

    /**
     * Resolves a real catalogue array from live app syllabi/songs if caller did not pass one.
     */
    function resolveLiveCatalogue(instrumentId) {
      const items = [];
      try {
        const allSyl = (typeof EMBEDDED_ALL_SYLLABI_BACKUP !== 'undefined' ? EMBEDDED_ALL_SYLLABI_BACKUP : root.EMBEDDED_ALL_SYLLABI_BACKUP);
        if (typeof allSyl === 'object' && allSyl) {
          const syl = allSyl[instrumentId];
          if (syl && syl.drillLibrary && typeof syl.drillLibrary === 'object') {
            Object.keys(syl.drillLibrary).forEach((paneKey) => {
              const list = syl.drillLibrary[paneKey];
              if (Array.isArray(list)) {
                list.forEach((d) => {
                  if (d && d.id) {
                    items.push({
                      id: d.id,
                      title: d.title || d.name || d.id,
                      instrumentId,
                      family: 'guided_lesson',
                      eligible: true
                    });
                  }
                });
              }
            });
          }
        }
      } catch (_) {}
      return items;
    }

    function prepareIntroduction(ctx) {
      const c = ctx || {};
      if (!c.activityId) {
        return Object.freeze({ ok: false, skipped: true, reason: 'missing_activity_id' });
      }
      if (speech && typeof speech.setSessionToken === 'function' && c.sessionToken) {
        speech.setSessionToken(c.sessionToken);
      }
      const result = orchestrator.handle({
        intent: orchestrator.INTENTS.ACTIVITY_INTRODUCTION,
        instrumentId: c.instrumentId,
        activityId: c.activityId,
        activityTitle: c.activityTitle || c.title || '',
        objective: c.objective || '',
        sessionToken: c.sessionToken || null,
        userInitiated: Boolean(c.userInitiated),
        user: c.user,
        storage: c.storage,
        modality: c.modality
      });
      emit('introduction_ready', result);
      return result;
    }

    function handleActivityCompleted(ctx) {
      const c = ctx || {};
      // Debrief ONLY after genuine completion, never on arbitrary navigation/interrupt/refresh
      if (c.genuineCompletion !== true) {
        return Object.freeze({ ok: false, skipped: true, reason: 'not_genuine_completion' });
      }
      const catalogue = Array.isArray(c.catalogue) ? c.catalogue : resolveLiveCatalogue(c.instrumentId);
      const result = orchestrator.handle({
        intent: orchestrator.INTENTS.ACTIVITY_DEBRIEF,
        instrumentId: c.instrumentId,
        activityId: c.activityId,
        activityTitle: c.activityTitle || c.title || '',
        evidence: Array.isArray(c.evidence) ? c.evidence : [],
        catalogue,
        sessionToken: c.sessionToken || null,
        userInitiated: Boolean(c.userInitiated),
        user: c.user,
        storage: c.storage,
        modality: c.modality,
        nowMs: c.nowMs,
        maxAgeMs: c.maxAgeMs
      });
      emit('debrief_ready', result);
      return result;
    }

    function recommendNextActivity(ctx) {
      const c = ctx || {};
      const catalogue = Array.isArray(c.catalogue) ? c.catalogue : resolveLiveCatalogue(c.instrumentId);
      const result = orchestrator.handle({
        intent: orchestrator.INTENTS.NEXT_ACTIVITY_RECOMMENDATION,
        instrumentId: c.instrumentId,
        activityId: c.activityId,
        activityTitle: c.activityTitle || c.title || '',
        evidence: Array.isArray(c.evidence) ? c.evidence : [],
        catalogue,
        sessionToken: c.sessionToken || null,
        userInitiated: Boolean(c.userInitiated),
        user: c.user,
        storage: c.storage,
        modality: c.modality
      });
      // Build Stage-compatible launch contract descriptor when a real nextActivity exists
      const nextAct = result.decision ? result.decision.nextActivity : null;
      const launchPayload = nextAct
        ? Object.freeze({
            activityId: nextAct.activityId,
            instrumentId: nextAct.instrumentId,
            family: nextAct.family,
            title: nextAct.title,
            origin: c.origin || 'learn',
            usesExistingStageLaunchContract: true
          })
        : null;
      const out = Object.freeze({
        result,
        recommendation: nextAct,
        launchPayload
      });
      emit('recommendation_ready', out);
      return out;
    }

    function requestHelp(ctx) {
      const c = ctx || {};
      const result = orchestrator.handle({
        intent: orchestrator.INTENTS.HELP_UNAVAILABLE,
        instrumentId: c.instrumentId,
        activityId: c.activityId,
        activityTitle: c.activityTitle || c.title || '',
        sessionToken: c.sessionToken || null,
        userInitiated: c.userInitiated !== false,
        allowDuringPlay: Boolean(c.allowDuringPlay),
        user: c.user,
        storage: c.storage,
        modality: c.modality
      });
      emit('help_ready', result);
      return result;
    }

    function onPlaybackStateChange(isPlaying) {
      if (speech && typeof speech.setActivePlaying === 'function') {
        speech.setActivePlaying(Boolean(isPlaying));
      }
    }

    function askQuestion(ctx) {
      const qaMod = resolveCoachDep('qaEngine', './qa-engine.js');
      if (!qaMod || typeof qaMod.answer !== 'function') {
        return Object.freeze({ ok: false, reason: 'qa_engine_unavailable' });
      }
      const res = qaMod.answer(ctx || {});
      emit('qa_answered', res);
      return res;
    }

    function createGuidedSession(sessionOpts) {
      const gpMod = resolveCoachDep('guidedPractice', './guided-practice.js');
      if (!gpMod || typeof gpMod.createGuidedPracticeSession !== 'function') {
        return null;
      }
      return gpMod.createGuidedPracticeSession(Object.assign({ speechEngine: speech }, sessionOpts || {}));
    }

    function getSixInstrumentCapabilities() {
      const qaMod = resolveCoachDep('qaEngine', './qa-engine.js');
      return qaMod && typeof qaMod.getSixInstrumentCapabilities === 'function'
        ? qaMod.getSixInstrumentCapabilities()
        : null;
    }

    return Object.freeze({
      prepareIntroduction,
      handleActivityCompleted,
      recommendNextActivity,
      requestHelp,
      onPlaybackStateChange,
      resolveLiveCatalogue,
      askQuestion,
      createGuidedSession,
      getSixInstrumentCapabilities,
      subscribe
    });
  }

  const defaultIntegration = createCoachIntegration();

  const integrationModule = Object.freeze({
    createCoachIntegration,
    defaultIntegration
  });

  QCoach.coach.integration = integrationModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = integrationModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
