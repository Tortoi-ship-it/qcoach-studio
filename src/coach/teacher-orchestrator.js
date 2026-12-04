/**
 * QCoach Studio — M5.6 Virtual Coach Foundation: Primary Teacher Orchestrator
 * Proposed workstream: M5.6 Virtual Coach Foundation (no milestone renumbering).
 *
 * Single learner-facing teacher orchestrator ('QCoach') across all six instruments.
 * Coordinates specialist lookup -> read-only evidence normalization -> deterministic
 * decision engine -> controlled language composer -> speech/presentation payload.
 * Never mutates assessment stores, scorecards, progress, or Stage transport.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});
  QCoach.coach = QCoach.coach || {};

  function resolveDep(nsKey, relPath) {
    if (QCoach.coach && QCoach.coach[nsKey]) return QCoach.coach[nsKey];
    if (typeof require === 'function') {
      try { return require(relPath); } catch (_) {}
    }
    return null;
  }

  const TEACHER_IDENTITY = 'QCoach';
  const INTENTS = Object.freeze({
    ACTIVITY_INTRODUCTION: 'activity_introduction',
    ACTIVITY_DEBRIEF: 'activity_debrief',
    NEXT_ACTIVITY_RECOMMENDATION: 'next_activity_recommendation',
    ENCOURAGEMENT: 'encouragement',
    HELP_UNAVAILABLE: 'help_unavailable'
  });

  function createTeacherOrchestrator(opts) {
    const options = opts || {};
    const registry = options.specialistRegistry || resolveDep('specialistRegistry', './specialist-registry.js');
    const evidenceAdapter = options.evidenceAdapter || resolveDep('evidenceAdapter', './evidence-adapter.js');
    const decisionEngine = options.decisionEngine || resolveDep('decisionEngine', './decision-engine.js');
    const composer = options.languageComposer || resolveDep('languageComposer', './language-composer.js');
    const speechMod = resolveDep('speechEngine', './speech-engine.js');
    const speech = options.speechEngine || (speechMod && speechMod.defaultSpeechEngine);

    function handle(context) {
      const ctx = (context && typeof context === 'object') ? context : {};
      const intent = typeof ctx.intent === 'string' ? ctx.intent.trim() : INTENTS.HELP_UNAVAILABLE;
      const instId = registry ? registry.normalizeInstrumentId(ctx.instrumentId) : null;
      const specialist = instId && registry ? registry.getSpecialist(instId) : null;
      const activityId = typeof ctx.activityId === 'string' ? ctx.activityId.trim() : '';
      const activityTitle = typeof ctx.activityTitle === 'string' ? ctx.activityTitle.trim() : '';

      // Normalize any supplied raw records/envelopes (strictly read-only)
      const normalizedEvidence = (evidenceAdapter && Array.isArray(ctx.evidence))
        ? evidenceAdapter.normalizeEvidenceList(ctx.evidence, {
            expectedInstrumentId: instId,
            activityId,
            nowMs: ctx.nowMs,
            maxAgeMs: ctx.maxAgeMs
          })
        : Object.freeze([]);

      let decision = null;
      let composed = null;

      if (intent === INTENTS.ACTIVITY_INTRODUCTION) {
        composed = composer.composeIntroduction({
          instrumentId: instId,
          activityId,
          activityTitle,
          objective: ctx.objective || ''
        });
      } else if (intent === INTENTS.ACTIVITY_DEBRIEF) {
        decision = decisionEngine.evaluate({
          instrumentId: instId,
          activityId,
          evidence: normalizedEvidence,
          catalogue: Array.isArray(ctx.catalogue) ? ctx.catalogue : []
        });
        composed = composer.composeDebrief(decision, { activityTitle });
      } else if (intent === INTENTS.NEXT_ACTIVITY_RECOMMENDATION) {
        decision = decisionEngine.evaluate({
          instrumentId: instId,
          activityId,
          evidence: normalizedEvidence,
          catalogue: Array.isArray(ctx.catalogue) ? ctx.catalogue : []
        });
        composed = composer.composeNextRecommendation(decision);
      } else if (intent === INTENTS.ENCOURAGEMENT) {
        decision = decisionEngine.evaluate({
          instrumentId: instId,
          activityId,
          evidence: normalizedEvidence,
          catalogue: []
        });
        composed = composer.composeEncouragement(decision, { activityTitle });
      } else {
        composed = composer.composeHelpUnavailable();
      }

      const presentation = speech
        ? speech.speak({
            text: composed.text,
            cueId: `${intent}:${activityId || 'none'}`,
            sessionToken: ctx.sessionToken || null,
            userInitiated: Boolean(ctx.userInitiated),
            allowDuringPlay: Boolean(ctx.allowDuringPlay),
            user: ctx.user,
            storage: ctx.storage,
            modality: ctx.modality
          })
        : Object.freeze({
            ok: true,
            captionText: composed.text,
            spokenText: null,
            spoken: false,
            showText: true,
            fallbackToText: false,
            reason: 'no_speech_adapter'
          });

      return Object.freeze({
        schemaVersion: 1,
        teacherIdentity: TEACHER_IDENTITY,
        intent,
        instrumentId: instId || 'unknown',
        specialistVersion: specialist ? specialist.version : null,
        activityId,
        evidence: normalizedEvidence,
        decision,
        message: composed,
        presentation
      });
    }

    return Object.freeze({
      TEACHER_IDENTITY,
      INTENTS,
      handle
    });
  }

  const defaultOrchestrator = createTeacherOrchestrator();

  const orchestratorModule = Object.freeze({
    TEACHER_IDENTITY,
    INTENTS,
    createTeacherOrchestrator,
    defaultOrchestrator
  });

  QCoach.coach.orchestrator = orchestratorModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = orchestratorModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
