/**
 * QCoach Studio — M5.6 Virtual Coach Foundation: Controlled Language Composer
 * Proposed workstream: M5.6 Virtual Coach Foundation (no milestone renumbering).
 *
 * Composes learner-facing teacher messages strictly from validated decision payloads
 * and approved local phrase templates.
 * - Escapes/sanitizes all dynamic values before rendering.
 * - Never injects facts absent from the decision payload.
 * - Enforces single QCoach identity and guards against physical-technique or
 *   longitudinal mastery/retention/plateau claims.
 * - Produces identical text for caption and speech payloads (exact parity).
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});
  QCoach.coach = QCoach.coach || {};

  function getLib() {
    if (QCoach.coach && QCoach.coach.phraseLibrary) return QCoach.coach.phraseLibrary;
    if (typeof require === 'function') {
      try { return require('./phrase-library.js'); } catch (_) {}
    }
    return null;
  }

  function getRegistry() {
    if (QCoach.coach && QCoach.coach.specialistRegistry) return QCoach.coach.specialistRegistry;
    if (typeof require === 'function') {
      try { return require('./specialist-registry.js'); } catch (_) {}
    }
    return null;
  }

  function sanitizePlainText(raw) {
    if (typeof raw !== 'string') return '';
    return raw
      .replace(/[<>]/g, '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 180);
  }

  function escapeHtml(raw) {
    return String(raw == null ? '' : raw)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function interpolate(template, values) {
    return String(template || '').replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key) => {
      return Object.prototype.hasOwnProperty.call(values, key) ? sanitizePlainText(String(values[key] || '')) : '';
    }).replace(/\s+/g, ' ').trim();
  }

  function enforceSafetyGuards(text) {
    const reg = getRegistry();
    if (!reg) return text;
    if (reg.containsProhibitedPhysicalClaim(text) || reg.containsProhibitedLongitudinalClaim(text)) {
      return 'Keep practising at a steady, comfortable pace.';
    }
    return text;
  }

  function composeIntroduction(ctx) {
    const lib = getLib();
    const reg = getRegistry();
    const c = ctx || {};
    const spec = reg ? reg.getSpecialist(c.instrumentId) : null;
    const instrument = spec ? spec.displayName : 'your instrument';
    const activityTitle = sanitizePlainText(c.activityTitle || 'this activity') || 'this activity';
    const objective = sanitizePlainText(c.objective || '');
    const tpl = objective
      ? lib.TEMPLATES.activity_introduction.with_objective
      : lib.TEMPLATES.activity_introduction.basic;
    const raw = interpolate(tpl.text, { instrument, activityTitle, objective });
    const safeText = enforceSafetyGuards(raw);
    return Object.freeze({
      templateId: tpl.id,
      teacherIdentity: lib.TEACHER_IDENTITY,
      isAssessmentFinding: false,
      text: safeText,
      safeHtml: escapeHtml(safeText),
      evidenceIds: Object.freeze([])
    });
  }

  function composeDebrief(decision, ctx) {
    const lib = getLib();
    const c = ctx || {};
    const d = decision || {};
    const activityTitle = sanitizePlainText(c.activityTitle || d.activityId || 'this activity') || 'this activity';
    const outcome = d.outcome || 'insufficient_evidence';
    const tplMap = lib.TEMPLATES.debrief;
    const tpl = tplMap[outcome] || tplMap.insufficient_evidence;

    const strengthFact = (d.strength && typeof d.strength.fact === 'string') ? d.strength.fact : '';
    const improvementFact = (d.improvement && typeof d.improvement.fact === 'string') ? d.improvement.fact : '';

    let text = interpolate(tpl.text, { activityTitle, strengthFact, improvementFact });

    if (d.nextActivity && d.nextActivity.title) {
      const nextLine = interpolate(lib.TEMPLATES.transition.with_next.text, {
        nextActivityTitle: d.nextActivity.title
      });
      text = `${text} ${nextLine}`.trim();
    }

    const safeText = enforceSafetyGuards(text);
    const hasFinding = Array.isArray(d.evidenceIds) && d.evidenceIds.length > 0 && outcome !== 'insufficient_evidence';
    return Object.freeze({
      templateId: tpl.id,
      teacherIdentity: lib.TEACHER_IDENTITY,
      isAssessmentFinding: hasFinding,
      text: safeText,
      safeHtml: escapeHtml(safeText),
      evidenceIds: Object.freeze(Array.isArray(d.evidenceIds) ? d.evidenceIds.slice() : [])
    });
  }

  function composeNextRecommendation(decision) {
    const lib = getLib();
    const d = decision || {};
    const hasNext = Boolean(d.nextActivity && d.nextActivity.title);
    const tpl = hasNext ? lib.TEMPLATES.transition.with_next : lib.TEMPLATES.transition.none;
    const text = enforceSafetyGuards(interpolate(tpl.text, {
      nextActivityTitle: hasNext ? d.nextActivity.title : ''
    }));
    return Object.freeze({
      templateId: tpl.id,
      teacherIdentity: lib.TEACHER_IDENTITY,
      isAssessmentFinding: false,
      text,
      safeHtml: escapeHtml(text),
      evidenceIds: Object.freeze([])
    });
  }

  function composeEncouragement(decision, ctx) {
    const lib = getLib();
    const c = ctx || {};
    const d = decision || {};
    const activityTitle = sanitizePlainText(c.activityTitle || d.activityId || 'this activity') || 'this activity';
    const hasStrength = Boolean(d.strength && d.strength.fact);
    const tpl = hasStrength ? lib.TEMPLATES.encouragement.evidence_backed : lib.TEMPLATES.encouragement.contextual;
    const text = enforceSafetyGuards(interpolate(tpl.text, {
      activityTitle,
      strengthFact: hasStrength ? d.strength.fact : ''
    }));
    return Object.freeze({
      templateId: tpl.id,
      teacherIdentity: lib.TEACHER_IDENTITY,
      isAssessmentFinding: hasStrength,
      text,
      safeHtml: escapeHtml(text),
      evidenceIds: Object.freeze(hasStrength && Array.isArray(d.strength.evidenceIds) ? d.strength.evidenceIds.slice() : [])
    });
  }

  function composeHelpUnavailable() {
    const lib = getLib();
    const tpl = lib.TEMPLATES.help_unavailable;
    const text = enforceSafetyGuards(tpl.text);
    return Object.freeze({
      templateId: tpl.id,
      teacherIdentity: lib.TEACHER_IDENTITY,
      isAssessmentFinding: false,
      text,
      safeHtml: escapeHtml(text),
      evidenceIds: Object.freeze([])
    });
  }

  const languageComposer = Object.freeze({
    sanitizePlainText,
    escapeHtml,
    composeIntroduction,
    composeDebrief,
    composeNextRecommendation,
    composeEncouragement,
    composeHelpUnavailable
  });

  QCoach.coach.languageComposer = languageComposer;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = languageComposer;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
