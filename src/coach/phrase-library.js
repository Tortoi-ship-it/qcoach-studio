/**
 * QCoach Studio — M5.6 Virtual Coach Foundation: Versioned Local Phrase Library
 * Proposed workstream: M5.6 Virtual Coach Foundation (no milestone renumbering).
 *
 * Single warm, plain, patient, quietly confident QCoach teacher voice across
 * all six instruments. Templates never add unverified facts, exaggerated praise,
 * physical-technique claims, or longitudinal mastery/retention/plateau claims.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});
  QCoach.coach = QCoach.coach || {};

  const PHRASE_LIBRARY_VERSION = '1.0.0';
  const TEACHER_IDENTITY = 'QCoach';

  const TEMPLATES = Object.freeze({
    welcome: Object.freeze({
      id: 'welcome.default.v1',
      text: 'Welcome back. Ready when you are for your {instrument} practice.'
    }),
    activity_introduction: Object.freeze({
      with_objective: Object.freeze({
        id: 'intro.with_objective.v1',
        text: 'Up next for {instrument}: {activityTitle}. {objective} Press Play when you are ready.'
      }),
      basic: Object.freeze({
        id: 'intro.basic.v1',
        text: 'Up next for {instrument}: {activityTitle}. Take it at a steady pace and press Play when you are ready.'
      })
    }),
    count_in: Object.freeze({
      id: 'count_in.default.v1',
      text: 'Count in steadily: one, two, three, four.'
    }),
    encouragement: Object.freeze({
      evidence_backed: Object.freeze({
        id: 'encouragement.evidence.v1',
        text: 'Steady work on {activityTitle}. {strengthFact}'
      }),
      contextual: Object.freeze({
        id: 'encouragement.contextual.v1',
        text: 'You are building consistency on {activityTitle}. Take it one bar at a time.'
      })
    }),
    corrective_instruction: Object.freeze({
      id: 'corrective.single.v1',
      text: '{improvementFact} Keep the tempo comfortable on your next run.'
    }),
    transition: Object.freeze({
      with_next: Object.freeze({
        id: 'transition.with_next.v1',
        text: 'Next recommended step: {nextActivityTitle}.'
      }),
      none: Object.freeze({
        id: 'transition.none.v1',
        text: 'You can repeat this activity or pick another piece from Learn or Songs.'
      })
    }),
    break_prompt: Object.freeze({
      id: 'break.default.v1',
      text: 'Take a short pause whenever you need one, then continue when ready.'
    }),
    completion: Object.freeze({
      id: 'completion.default.v1',
      text: 'You finished {activityTitle}.'
    }),
    debrief: Object.freeze({
      strength_and_improvement: Object.freeze({
        id: 'debrief.strength_and_improvement.v1',
        text: 'You finished {activityTitle}. {strengthFact} {improvementFact}'
      }),
      strength_only: Object.freeze({
        id: 'debrief.strength_only.v1',
        text: 'You finished {activityTitle}. {strengthFact}'
      }),
      improvement_only: Object.freeze({
        id: 'debrief.improvement_only.v1',
        text: 'You finished {activityTitle}. {improvementFact}'
      }),
      steady_practice: Object.freeze({
        id: 'debrief.steady_practice.v1',
        text: 'You finished {activityTitle}. Keep practising at a comfortable pace to build consistency.'
      }),
      insufficient_evidence: Object.freeze({
        id: 'debrief.insufficient_evidence.v1',
        text: 'You finished {activityTitle}. There was not enough reliable assessment evidence from this run to give a specific musical measurement yet.'
      })
    }),
    help_unavailable: Object.freeze({
      id: 'help.unavailable.v1',
      text: 'Specific assessment feedback is not available right now. Use Wait for Me or slow the tempo in Settings to practise one bar at a time.'
    })
  });

  const phraseLibrary = Object.freeze({
    PHRASE_LIBRARY_VERSION,
    TEACHER_IDENTITY,
    TEMPLATES
  });

  QCoach.coach.phraseLibrary = phraseLibrary;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = phraseLibrary;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
