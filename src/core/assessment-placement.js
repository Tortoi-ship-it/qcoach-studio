/**
 * QCoach Studio — M3.2 Fast-Start Adaptive Placement Engine
 *
 * Updates in M3.2 (WP1 — M32-01..M32-05):
 * - Self-report placement buttons (`evidenceClass: 'self_check'`) can still drive fast
 *   adaptive branching and recommend an appropriate higher starting level, but NEVER
 *   fabricate audio provenance, high confidence, or independent mastery (`placementStatus`
 *   remains `'provisional'`, `placementConfidence: 'low'`, `isIndependentMastery: false`).
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  function getContracts() {
    if (QCoach.assessmentContracts) return QCoach.assessmentContracts;
    if (typeof require === 'function') return require('./assessment-contracts.js');
    return null;
  }

  const MAX_ADAPTIVE_TASKS = 4;
  const TARGET_DURATION_RANGE_SEC = Object.freeze({ min: 120, max: 240, hardCeilingSec: 300 });

  const INSTRUMENT_PLACEMENT_PROBES = Object.freeze({
    ukulele: Object.freeze([
      { taskId: 'pl-uke-1', targetGrade: 1, estimatedSec: 35, dimension: 'chord_accuracy', taskType: 'chord', prompt: 'Strum C and Am cleanly on beat', expectedChord: 'C', bpm: 72 },
      { taskId: 'pl-uke-2', targetGrade: 2, estimatedSec: 40, dimension: 'strum_rhythm', taskType: 'chord_and_rhythm', prompt: 'Play G → C with steady 8th-note strumming', expectedChord: 'G', bpm: 84 },
      { taskId: 'pl-uke-3', targetGrade: 3, estimatedSec: 45, dimension: 'chord_accuracy', taskType: 'chord', prompt: 'Switch smoothly between Dm, Em, and G7', expectedChord: 'Dm', bpm: 92 },
      { taskId: 'pl-uke-4', targetGrade: 4, estimatedSec: 50, dimension: 'strum_rhythm', taskType: 'chord_and_rhythm', prompt: 'Hold an island groove across F → G → C', expectedChord: 'F', bpm: 98 },
      { taskId: 'pl-uke-5', targetGrade: 5, estimatedSec: 55, dimension: 'single_note_pitch', taskType: 'melody', prompt: 'Play a clean movable chord or C-major melody phrase', expectedNote: 'A4', bpm: 104 }
    ]),
    guitar: Object.freeze([
      { taskId: 'pl-gtr-1', targetGrade: 1, estimatedSec: 35, dimension: 'chord_voicing_accuracy', taskType: 'chord', prompt: 'Strum open Em and G cleanly', expectedChord: 'Em', bpm: 72 },
      { taskId: 'pl-gtr-2', targetGrade: 2, estimatedSec: 40, dimension: 'strum_pick_rhythm', taskType: 'chord_and_rhythm', prompt: 'Switch C ↔ G with steady 8th-note strumming', expectedChord: 'C', bpm: 84 },
      { taskId: 'pl-gtr-3', targetGrade: 3, estimatedSec: 45, dimension: 'chord_voicing_accuracy', taskType: 'chord', prompt: 'Play D, A, and G7 cleanly (capo optional)', expectedChord: 'D', bpm: 92 },
      { taskId: 'pl-gtr-4', targetGrade: 4, estimatedSec: 50, dimension: 'strum_pick_rhythm', taskType: 'chord_and_rhythm', prompt: 'Keep an island groove through G → D → Em → C', expectedChord: 'G', bpm: 98 },
      { taskId: 'pl-gtr-5', targetGrade: 5, estimatedSec: 55, dimension: 'melody_single_note', taskType: 'melody', prompt: 'Play a barre chord or pentatonic melody phrase in time', expectedNote: 'E4', bpm: 104 }
    ]),
    piano: Object.freeze([
      { taskId: 'pl-pno-1', targetGrade: 1, estimatedSec: 35, dimension: 'chord_voicing_accuracy', taskType: 'chord', prompt: 'Play C major and A minor white-key triads', expectedChord: 'C', bpm: 72 },
      { taskId: 'pl-pno-2', targetGrade: 2, estimatedSec: 40, dimension: 'onset_timing', taskType: 'chord_and_rhythm', prompt: 'Play F → G → C chord inversions in steady 4/4 time', expectedChord: 'F', bpm: 82 },
      { taskId: 'pl-pno-3', targetGrade: 3, estimatedSec: 45, dimension: 'note_melody_accuracy', taskType: 'melody', prompt: 'Play a G-major melody line with crisp onset timing', expectedNote: 'G4', bpm: 90 },
      { taskId: 'pl-pno-4', targetGrade: 4, estimatedSec: 50, dimension: 'chord_voicing_accuracy', taskType: 'chord_and_rhythm', prompt: 'Comp a two-hand worship progression in G or D', expectedChord: 'G', bpm: 96 },
      { taskId: 'pl-pno-5', targetGrade: 5, estimatedSec: 55, dimension: 'note_melody_accuracy', taskType: 'melody', prompt: 'Play syncopated chords with independent right-hand melody', expectedNote: 'D5', bpm: 102 }
    ]),
    bass: Object.freeze([
      { taskId: 'pl-bss-1', targetGrade: 1, estimatedSec: 35, dimension: 'low_freq_pitch_accuracy', taskType: 'monophonic_note', prompt: 'Pluck steady quarter-note open E1 / A1 roots', expectedNote: 'E1', bpm: 72 },
      { taskId: 'pl-bss-2', targetGrade: 2, estimatedSec: 40, dimension: 'root_fifth_octave_pattern', taskType: 'monophonic_note', prompt: 'Play a root–fifth pattern on C2 → G2 in time', expectedNote: 'C2', bpm: 84 },
      { taskId: 'pl-bss-3', targetGrade: 3, estimatedSec: 45, dimension: 'pluck_onset_timing', taskType: 'monophonic_note', prompt: 'Hold an 8th-note pocket groove across G1 → D2', expectedNote: 'G1', bpm: 92 },
      { taskId: 'pl-bss-4', targetGrade: 4, estimatedSec: 50, dimension: 'note_duration_control', taskType: 'monophonic_note', prompt: 'Play controlled syncopated roots with clean rests', expectedNote: 'A1', bpm: 98 },
      { taskId: 'pl-bss-5', targetGrade: 5, estimatedSec: 55, dimension: 'root_fifth_octave_pattern', taskType: 'monophonic_note', prompt: 'Play a walk-up transition across octave roots in time', expectedNote: 'D2', bpm: 104 }
    ]),
    harmonica: Object.freeze([
      { taskId: 'pl-hca-1', targetGrade: 1, estimatedSec: 35, dimension: 'single_note_pitch', taskType: 'monophonic_note', prompt: 'Play a clean isolated single note on C5 (hole 4 blow)', expectedNote: 'C5', bpm: 72 },
      { taskId: 'pl-hca-2', targetGrade: 2, estimatedSec: 40, dimension: 'melodic_sequence', taskType: 'monophonic_note', prompt: 'Play a smooth C-major step pattern (C5 → D5 → E5)', expectedNote: 'E5', bpm: 82 },
      { taskId: 'pl-hca-3', targetGrade: 3, estimatedSec: 45, dimension: 'rhythm_timing', taskType: 'monophonic_note', prompt: 'Play a pentatonic worship melody in steady 4/4 time', expectedNote: 'G5', bpm: 90 },
      { taskId: 'pl-hca-4', targetGrade: 4, estimatedSec: 50, dimension: 'breath_sustain', taskType: 'monophonic_note', prompt: 'Hold a steady sustained phrase on A5 without pitch drift', expectedNote: 'A5', bpm: 96 },
      { taskId: 'pl-hca-5', targetGrade: 5, estimatedSec: 55, dimension: 'melodic_sequence', taskType: 'monophonic_note', prompt: 'Play an expressive melodic fill across the middle register', expectedNote: 'C6', bpm: 102 }
    ]),
    harmonium: Object.freeze([
      { taskId: 'pl-hrm-1', targetGrade: 1, estimatedSec: 35, dimension: 'note_melody_accuracy', taskType: 'monophonic_note', prompt: 'Play steady Sa–Re–Ga (C4–D4–E4) with even reed tone', expectedNote: 'C4', bpm: 72 },
      { taskId: 'pl-hrm-2', targetGrade: 2, estimatedSec: 40, dimension: 'chord_harmony_accuracy', taskType: 'chord', prompt: 'Play C major and F major worship chords with steady sustain', expectedChord: 'C', bpm: 82 },
      { taskId: 'pl-hrm-3', targetGrade: 3, estimatedSec: 45, dimension: 'rhythm_sustain', taskType: 'chord_and_rhythm', prompt: 'Accompany a 3/4 hymn progression (G → C → D) smoothly', expectedChord: 'G', bpm: 88 },
      { taskId: 'pl-hrm-4', targetGrade: 4, estimatedSec: 50, dimension: 'note_melody_accuracy', taskType: 'melody', prompt: 'Play a bhajan/worship melody phrase in movable-Sa or Western', expectedNote: 'G4', bpm: 96 },
      { taskId: 'pl-hrm-5', targetGrade: 5, estimatedSec: 55, dimension: 'chord_harmony_accuracy', taskType: 'chord_and_rhythm', prompt: 'Lead full chord transitions with melodic ornamentations', expectedChord: 'D', bpm: 102 }
    ])
  });

  function getProbesForInstrument(instrumentId) {
    const id = typeof instrumentId === 'string' ? instrumentId.trim().toLowerCase() : '';
    return INSTRUMENT_PLACEMENT_PROBES[id] || INSTRUMENT_PLACEMENT_PROBES.ukulele;
  }

  function estimateInitialProbeGrade(declaration, transferableHypothesis) {
    const d = declaration || {};
    if (d.experience === 'beginner' || d.route === 'beginner_direct') return 1;
    let grade = 2;
    if (d.experience === 'experienced' || d.playsInBand || d.performsLive) {
      grade = 3;
      if (d.playsInBand && d.performsLive) grade = 4;
      if (d.leadsWorship || d.arrangesMusic) grade = Math.min(5, grade + 1);
    } else if (d.experience === 'returning' || d.selfTaught) {
      grade = 2;
    }
    if (d.experience === 'beginner' && transferableHypothesis && transferableHypothesis.establishedConcepts && transferableHypothesis.establishedConcepts.length > 0) {
      return 1;
    }
    return Math.max(1, Math.min(5, grade));
  }

  function startPlacementSession(params) {
    const p = params || {};
    const contracts = getContracts();
    const instrumentId = (p.instrumentId || 'ukulele').toLowerCase();
    const nowIso = p.nowIso || new Date().toISOString();
    const declaration = p.declaration || {};
    const route = p.route || (
      declaration.experience === 'beginner'
        ? contracts.PLACEMENT_ROUTES.BEGINNER_DIRECT
        : (declaration.experience === 'experienced' || declaration.playsInBand || declaration.performsLive
          ? contracts.PLACEMENT_ROUTES.EXPERIENCED_ACCELERATED
          : contracts.PLACEMENT_ROUTES.UNSURE_ADAPTIVE)
    );

    const transferableHypothesis = p.transferableKnowledge && p.transferableKnowledge.establishedConcepts
      ? {
          sourceInstruments: (p.transferableKnowledge.sourceInstruments || []).filter((i) => i !== instrumentId),
          establishedConcepts: p.transferableKnowledge.establishedConcepts.slice(),
          status: 'hypothesis_not_instrument_technique'
        }
      : null;

    if (route === contracts.PLACEMENT_ROUTES.BEGINNER_DIRECT && !p.forceDiagnostic) {
      const placement = finalizePlacement({
        instrumentId,
        route,
        declaration,
        transferableHypothesis,
        responses: [],
        directGrade: 1,
        placementStatus: contracts.PLACEMENT_STATUSES.PROVISIONAL,
        placementConfidence: contracts.CONFIDENCE_STATES.LOW,
        provenanceClass: contracts.EVIDENCE_CLASSES.SELF_CHECK,
        nowIso,
        syllabus: p.syllabus
      });
      return {
        completed: true,
        skippedDiagnostic: true,
        estimatedSecondsTotal: 0,
        nextTask: null,
        placement
      };
    }

    const probes = getProbesForInstrument(instrumentId);
    const startGrade = estimateInitialProbeGrade(declaration, transferableHypothesis);
    const firstProbe = probes.find((pr) => pr.targetGrade === startGrade) || probes[0];

    return {
      sessionId: `pl_${instrumentId}_${Date.parse(nowIso) || Date.now()}`,
      instrumentId,
      route,
      declaration,
      transferableHypothesis,
      startedAt: nowIso,
      maxTasks: MAX_ADAPTIVE_TASKS,
      completed: false,
      currentGrade: firstProbe.targetGrade,
      lowBoundPassed: 0,
      highBoundFailed: 9,
      askedTaskIds: [firstProbe.taskId],
      responses: [],
      nextTask: firstProbe,
      estimatedSecondsRemaining: firstProbe.estimatedSec * 2
    };
  }

  function submitPlacementResponse(session, response, opts) {
    const contracts = getContracts();
    const options = opts || {};
    const nowIso = options.nowIso || new Date().toISOString();
    if (!session || session.completed) return session;

    const r = response || {};
    const probe = session.nextTask;
    // WP1: Default to honest 'self_check' when no explicit audio capture class was provided
    const evClass = r.evidenceClass || contracts.EVIDENCE_CLASSES.SELF_CHECK;
    const isSelfCheck = evClass === contracts.EVIDENCE_CLASSES.SELF_CHECK || evClass === contracts.EVIDENCE_CLASSES.NON_AUDIO_TASK;

    const entry = {
      taskId: r.taskId || (probe && probe.taskId) || 'pl-task',
      targetGrade: Number(r.targetGrade || (probe && probe.targetGrade) || session.currentGrade || 1),
      dimension: r.dimension || (probe && probe.dimension) || 'chord_accuracy',
      score: isSelfCheck ? null : (r.score !== undefined ? r.score : null),
      confidence: isSelfCheck ? contracts.CONFIDENCE_STATES.LOW : (r.confidence || contracts.CONFIDENCE_STATES.MEDIUM),
      evidenceClass: evClass,
      passed: Boolean(r.passed),
      skipped: Boolean(r.skipped),
      micUnavailable: Boolean(r.micUnavailable),
      elapsedSec: Number(r.elapsedSec) || (probe ? probe.estimatedSec : 40)
    };

    const responses = session.responses.concat([entry]);
    let lowBoundPassed = session.lowBoundPassed;
    let highBoundFailed = session.highBoundFailed;

    // Self-check CAN drive fast-start adaptive routing, while low-confidence/unassessable AUDIO is not musical failure
    const usableForRouting = isSelfCheck
      ? (!entry.skipped && !entry.micUnavailable)
      : (entry.confidence !== 'unassessable' && entry.confidence !== 'low' && !entry.skipped && !entry.micUnavailable);

    if (usableForRouting) {
      if (entry.passed) lowBoundPassed = Math.max(lowBoundPassed, entry.targetGrade);
      else highBoundFailed = Math.min(highBoundFailed, entry.targetGrade);
    }

    if (entry.skipped || entry.micUnavailable) {
      const placement = finalizePlacement({
        instrumentId: session.instrumentId,
        route: session.route,
        declaration: session.declaration,
        transferableHypothesis: session.transferableHypothesis,
        responses,
        placementStatus: contracts.PLACEMENT_STATUSES.PROVISIONAL,
        placementConfidence: contracts.CONFIDENCE_STATES.LOW,
        nowIso,
        syllabus: options.syllabus
      });
      return Object.assign({}, session, {
        responses,
        lowBoundPassed,
        highBoundFailed,
        completed: true,
        nextTask: null,
        placement
      });
    }

    const totalElapsedSec = responses.reduce((acc, x) => acc + (x.elapsedSec || 0), 0);
    const bracketed = (highBoundFailed - lowBoundPassed) <= 1;
    const hitTopProbe = lowBoundPassed >= 5;
    const hitBottomProbe = highBoundFailed <= 1;
    const reachedLimit = responses.length >= session.maxTasks || totalElapsedSec >= 240;

    if (bracketed || hitTopProbe || hitBottomProbe || reachedLimit) {
      const placement = finalizePlacement({
        instrumentId: session.instrumentId,
        route: session.route,
        declaration: session.declaration,
        transferableHypothesis: session.transferableHypothesis,
        responses,
        nowIso,
        syllabus: options.syllabus
      });
      return Object.assign({}, session, {
        responses,
        lowBoundPassed,
        highBoundFailed,
        completed: true,
        nextTask: null,
        totalElapsedSec,
        placement
      });
    }

    const probes = getProbesForInstrument(session.instrumentId);
    let nextGrade = entry.passed
      ? Math.min(5, entry.targetGrade + 1)
      : Math.max(1, entry.targetGrade - 1);

    const lowConfAudioCount = responses.filter((x) =>
      (x.evidenceClass === 'audio_guided' || x.evidenceClass === 'audio_independent') &&
      (x.confidence === 'low' || x.confidence === 'unassessable')
    ).length;

    if (lowConfAudioCount >= 2) {
      const placement = finalizePlacement({
        instrumentId: session.instrumentId,
        route: session.route,
        declaration: session.declaration,
        transferableHypothesis: session.transferableHypothesis,
        responses,
        placementStatus: contracts.PLACEMENT_STATUSES.PROVISIONAL,
        placementConfidence: contracts.CONFIDENCE_STATES.LOW,
        nowIso,
        syllabus: options.syllabus
      });
      return Object.assign({}, session, {
        responses,
        lowBoundPassed,
        highBoundFailed,
        completed: true,
        nextTask: null,
        totalElapsedSec,
        placement
      });
    }

    let nextProbe = probes.find((pr) => pr.targetGrade === nextGrade && !session.askedTaskIds.includes(pr.taskId));
    if (!nextProbe) {
      nextProbe = probes.find((pr) => !session.askedTaskIds.includes(pr.taskId));
    }

    if (!nextProbe) {
      const placement = finalizePlacement({
        instrumentId: session.instrumentId,
        route: session.route,
        declaration: session.declaration,
        transferableHypothesis: session.transferableHypothesis,
        responses,
        nowIso,
        syllabus: options.syllabus
      });
      return Object.assign({}, session, {
        responses,
        lowBoundPassed,
        highBoundFailed,
        completed: true,
        nextTask: null,
        totalElapsedSec,
        placement
      });
    }

    return Object.assign({}, session, {
      responses,
      lowBoundPassed,
      highBoundFailed,
      currentGrade: nextProbe.targetGrade,
      askedTaskIds: session.askedTaskIds.concat([nextProbe.taskId]),
      nextTask: nextProbe,
      totalElapsedSec,
      completed: false
    });
  }

  function derivePlacementLevel(params) {
    const p = params || {};
    const contracts = getContracts();
    const responses = Array.isArray(p.responses) ? p.responses : [];
    const declaration = p.declaration || {};

    if (p.directGrade) {
      const lv = contracts.getLevelByGrade(p.directGrade);
      return {
        grade: lv.grade,
        startingLevel: lv.label,
        strengths: [],
        gaps: [],
        derivationRule: 'direct_route'
      };
    }

    const usable = responses.filter((r) => {
      if (r.skipped || r.micUnavailable) return false;
      if (r.evidenceClass === 'self_check' || r.evidenceClass === 'non_audio_task') return true;
      return r.confidence !== 'unassessable' && r.confidence !== 'low';
    });

    const strengths = [];
    const gaps = [];
    usable.forEach((r) => {
      // Only record objective strengths/gaps when audio-measured (self-check stays provisional)
      if (r.evidenceClass !== 'self_check' && r.evidenceClass !== 'non_audio_task') {
        if (r.passed && !strengths.includes(r.dimension)) strengths.push(r.dimension);
        if (!r.passed && !gaps.includes(r.dimension)) gaps.push(r.dimension);
      }
    });

    if (usable.length === 0) {
      const declaredGrade = estimateInitialProbeGrade(declaration, p.transferableHypothesis);
      const capped = declaration.experience === 'beginner' ? 1 : Math.min(5, declaredGrade);
      const lv = contracts.getLevelByGrade(capped);
      return {
        grade: lv.grade,
        startingLevel: lv.label,
        strengths: [],
        gaps: ['audio_evidence_pending'],
        derivationRule: 'provisional_from_declaration_no_audio'
      };
    }

    const passedGrades = usable.filter((r) => r.passed).map((r) => r.targetGrade);
    const failedGrades = usable.filter((r) => !r.passed).map((r) => r.targetGrade);
    const highestPassed = passedGrades.length ? Math.max(...passedGrades) : 0;
    const lowestFailed = failedGrades.length ? Math.min(...failedGrades) : 9;

    let targetGrade = 1;
    let derivationRule = 'curriculum_bracket';

    if (highestPassed === 0) {
      targetGrade = 1;
      derivationRule = 'foundation_entry';
    } else if (failedGrades.length === 0) {
      const cap = (declaration.leadsWorship || declaration.arrangesMusic) ? 6 : 5;
      targetGrade = Math.min(cap, highestPassed + (highestPassed < 5 ? 1 : 0));
      derivationRule = 'accelerated_clean_pass';
    } else if (lowestFailed > highestPassed) {
      const failEntry = usable.find((r) => r.targetGrade === lowestFailed);
      targetGrade = (failEntry && typeof failEntry.score === 'number' && failEntry.score >= 45)
        ? Math.min(5, highestPassed + 1)
        : highestPassed;
      derivationRule = 'frontier_bracket';
    } else {
      targetGrade = Math.max(2, highestPassed - 1);
      derivationRule = 'uneven_profile_with_flagged_gap';
    }

    const lv = contracts.getLevelByGrade(targetGrade);
    return {
      grade: lv.grade,
      startingLevel: lv.label,
      strengths,
      gaps,
      derivationRule
    };
  }

  function pickNextRecommendedActivity(syllabus, grade) {
    const unitNum = Math.max(1, Math.min(8, Number(grade) || 1));
    if (syllabus && Array.isArray(syllabus.guidedUnits)) {
      const unit = syllabus.guidedUnits.find((u) => Number(u.unit) === unitNum) || syllabus.guidedUnits[0];
      if (unit && Array.isArray(unit.lessonIds) && unit.lessonIds.length > 0) {
        return {
          type: 'drill',
          unit: Number(unit.unit),
          drillId: unit.lessonIds[0],
          title: unit.title || `Unit ${unit.unit}`
        };
      }
    }
    return {
      type: 'unit_entry',
      unit: unitNum,
      drillId: null,
      title: `Grade ${unitNum} Guided Path`
    };
  }

  function deriveAggregatePlacementConfidence(usableAudioList) {
    const contracts = getContracts();
    const list = Array.isArray(usableAudioList) ? usableAudioList : [];
    if (list.length === 0) return contracts.CONFIDENCE_STATES.LOW;
    if (list.length === 1) return contracts.CONFIDENCE_STATES.MEDIUM;
    const highCount = list.filter((r) =>
      contracts.CONF_RANK[contracts.normalizeConfidence(r && r.confidence)] === contracts.CONF_RANK.high
    ).length;
    return (highCount >= Math.ceil(list.length * 0.5) && highCount >= 1)
      ? contracts.CONFIDENCE_STATES.HIGH
      : contracts.CONFIDENCE_STATES.MEDIUM;
  }

  function evaluatePlacementRecalibrationTrigger(existingPlacement, attempts) {
    const contracts = getContracts();
    if (!existingPlacement || typeof existingPlacement !== 'object') {
      return { shouldRecalibrate: false, reason: null, failingDistinctSessions: 0 };
    }
    const targetGrade = Number(existingPlacement.startingGrade) || 1;
    const list = Array.isArray(attempts) ? attempts : [];
    const failingSessions = new Set();
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a || typeof a !== 'object') continue;
      if (contracts.classifyEvidenceVersion(a) !== contracts.EVIDENCE_VERSION_STATUSES.CURRENT_VERSIONED) continue;
      if (a.evidenceClass !== contracts.EVIDENCE_CLASSES.AUDIO_INDEPENDENT) continue;
      if (!contracts.meetsConfidenceThreshold(a.confidence, contracts.CONFIDENCE_STATES.MEDIUM)) continue;
      const attemptUnit = Number(a.unitNum || a.targetGrade || 0);
      if (attemptUnit > 0 && attemptUnit !== targetGrade) continue;
      if (typeof a.score === 'number' && typeof a.rubricPassScore === 'number' && a.score < a.rubricPassScore) {
        if (a.sessionId) failingSessions.add(String(a.sessionId));
      }
    }
    if (failingSessions.size >= 2) {
      return { shouldRecalibrate: true, reason: 'repeated_observed_mismatch_at_placed_unit', failingDistinctSessions: failingSessions.size };
    }
    return { shouldRecalibrate: false, reason: null, failingDistinctSessions: failingSessions.size };
  }

  function finalizePlacement(params) {
    const p = params || {};
    const contracts = getContracts();
    const nowIso = p.nowIso || new Date().toISOString();
    const derived = derivePlacementLevel(p);
    const responses = Array.isArray(p.responses) ? p.responses : [];
    const usableAudio = responses.filter((r) =>
      !r.skipped &&
      !r.micUnavailable &&
      (r.evidenceClass === 'audio_independent' || r.evidenceClass === 'audio_guided') &&
      contracts.meetsConfidenceThreshold(r.confidence, contracts.CONFIDENCE_STATES.MEDIUM)
    );

    const provenanceClass = p.provenanceClass || (
      usableAudio.length > 0
        ? (usableAudio.every((r) => r.evidenceClass === 'audio_independent') ? contracts.EVIDENCE_CLASSES.AUDIO_INDEPENDENT : contracts.EVIDENCE_CLASSES.AUDIO_GUIDED)
        : contracts.EVIDENCE_CLASSES.SELF_CHECK
    );

    // QCOACH-CORE-001 (CORE-P0-03): Conjunction — >=2 usable audio probes AND aggregate high confidence
    // (highProbeCount >= ceil(N * 0.5) && highProbeCount >= 1). Two medium-only probes remain 'provisional'.
    const derivedAggregateConfidence = deriveAggregatePlacementConfidence(usableAudio);
    // A-07: Count distinct qualifying probes (distinct taskId or attemptId) and enforce
    // aggregate high confidence via CONF_RANK. No caller-supplied override may bypass this conjunction.
    const distinctKeys = new Set();
    usableAudio.forEach((r, i) => distinctKeys.add(String(r.attemptId || r.taskId || `p_${i}`)));
    const hasDistinctProbes = distinctKeys.size >= 2;
    const placementConfidence = derivedAggregateConfidence;
    const meetsSupportedConjunction = (
      hasDistinctProbes &&
      contracts.CONF_RANK[placementConfidence] === contracts.CONF_RANK.high
    );

    const requestedStatus = p.placementStatus || null;
    let placementStatus = meetsSupportedConjunction
      ? contracts.PLACEMENT_STATUSES.SUPPORTED
      : contracts.PLACEMENT_STATUSES.PROVISIONAL;
    if (requestedStatus === contracts.PLACEMENT_STATUSES.PROVISIONAL ||
        requestedStatus === contracts.PLACEMENT_STATUSES.NEEDS_RECALIBRATION ||
        requestedStatus === contracts.PLACEMENT_STATUSES.NOT_STARTED) {
      placementStatus = requestedStatus;
    }

    const totalElapsedSec = responses.reduce((acc, r) => acc + (Number(r.elapsedSec) || 0), 0);

    return {
      schemaVersion: contracts.ASSESSMENT_SCHEMA_VERSION,
      placementVersion: contracts.ASSESSMENT_ENGINE_VERSION,
      instrumentId: p.instrumentId,
      route: p.route || contracts.PLACEMENT_ROUTES.UNSURE_ADAPTIVE,
      startingGrade: derived.grade,
      startingLevel: derived.startingLevel,
      placementStatus,
      placementConfidence,
      provenanceClass,
      isIndependentMastery: false, // Placement recommendation is ALWAYS distinct from independent mastery
      evidenceSummary: {
        tasksCompleted: responses.length,
        estimatedSeconds: totalElapsedSec,
        strengths: derived.strengths,
        gaps: derived.gaps,
        derivationRule: derived.derivationRule,
        provenanceClass,
        transferableHypothesis: p.transferableHypothesis || null
      },
      nextRecommendedActivity: pickNextRecommendedActivity(p.syllabus, derived.grade),
      noLowerLevelGate: true,
      blocksGuidedPath: false,
      verification_status: 'client_reported',
      updatedAt: nowIso
    };
  }

  function recalibratePlacement(existingState, updateParams) {
    const contracts = getContracts();
    const u = updateParams || {};
    const nowIso = u.nowIso || new Date().toISOString();
    const prevPlacement = existingState && existingState.placement ? existingState.placement : null;
    const prevHistory = (existingState && Array.isArray(existingState.placementHistory))
      ? existingState.placementHistory.slice()
      : [];

    if (prevPlacement) {
      prevHistory.push(Object.assign({}, prevPlacement, { supersededAt: nowIso }));
    }

    const targetLevel = u.targetLabel
      ? contracts.getLevelByLabel(u.targetLabel)
      : contracts.getLevelByGrade(u.targetGrade || (prevPlacement ? prevPlacement.startingGrade : 1));

    const nextPlacement = {
      schemaVersion: contracts.ASSESSMENT_SCHEMA_VERSION,
      placementVersion: contracts.ASSESSMENT_ENGINE_VERSION,
      instrumentId: (prevPlacement && prevPlacement.instrumentId) || u.instrumentId || 'ukulele',
      route: contracts.PLACEMENT_ROUTES.RECALIBRATION,
      startingGrade: targetLevel.grade,
      startingLevel: targetLevel.label,
      placementStatus: (() => {
        // A-07: NO bypass permitted via fromLearningEvidence, placementStatus, or placementConfidence.
        // Requires >=2 distinct usable audio attempts/probes with verifiable current_versioned rubric
        // AND aggregate high confidence via CONF_RANK.
        const rawList = Array.isArray(u.supportingAttempts)
          ? u.supportingAttempts
          : (Array.isArray(u.responses) ? u.responses : []);
        const distinctIds = new Set();
        const qualifying = [];
        for (let i = 0; i < rawList.length; i++) {
          const a = rawList[i];
          if (!a || typeof a !== 'object' || a.skipped || a.micUnavailable) continue;
          if (a.evidenceClass !== 'audio_independent' && a.evidenceClass !== 'audio_guided') continue;
          if (!contracts.meetsConfidenceThreshold(a.confidence, contracts.CONFIDENCE_STATES.MEDIUM)) continue;
          if (contracts.classifyEvidenceVersion(a) !== contracts.EVIDENCE_VERSION_STATUSES.CURRENT_VERSIONED) continue;
          const dk = String(a.attemptId || a.taskId || `ev_${i}`);
          if (!distinctIds.has(dk)) {
            distinctIds.add(dk);
            qualifying.push(a);
          }
        }
        const aggConf = deriveAggregatePlacementConfidence(qualifying);
        const canBeSupported = qualifying.length >= 2 && contracts.CONF_RANK[aggConf] === contracts.CONF_RANK.high;
        if (u.placementStatus === contracts.PLACEMENT_STATUSES.NEEDS_RECALIBRATION) {
          return contracts.PLACEMENT_STATUSES.NEEDS_RECALIBRATION;
        }
        if (u.placementStatus === contracts.PLACEMENT_STATUSES.PROVISIONAL) {
          return contracts.PLACEMENT_STATUSES.PROVISIONAL;
        }
        return canBeSupported ? contracts.PLACEMENT_STATUSES.SUPPORTED : contracts.PLACEMENT_STATUSES.PROVISIONAL;
      })(),
      placementConfidence: (() => {
        const rawList = Array.isArray(u.supportingAttempts)
          ? u.supportingAttempts
          : (Array.isArray(u.responses) ? u.responses : []);
        const distinctIds = new Set();
        const qualifying = [];
        for (let i = 0; i < rawList.length; i++) {
          const a = rawList[i];
          if (!a || typeof a !== 'object' || a.skipped || a.micUnavailable) continue;
          if (a.evidenceClass !== 'audio_independent' && a.evidenceClass !== 'audio_guided') continue;
          if (!contracts.meetsConfidenceThreshold(a.confidence, contracts.CONFIDENCE_STATES.MEDIUM)) continue;
          if (contracts.classifyEvidenceVersion(a) !== contracts.EVIDENCE_VERSION_STATUSES.CURRENT_VERSIONED) continue;
          const dk = String(a.attemptId || a.taskId || `ev_${i}`);
          if (!distinctIds.has(dk)) {
            distinctIds.add(dk);
            qualifying.push(a);
          }
        }
        return deriveAggregatePlacementConfidence(qualifying);
      })(),
      provenanceClass: u.fromLearningEvidence ? contracts.EVIDENCE_CLASSES.AUDIO_GUIDED : contracts.EVIDENCE_CLASSES.SELF_CHECK,
      isIndependentMastery: false,
      evidenceSummary: {
        tasksCompleted: u.tasksCompleted || 0,
        estimatedSeconds: 0,
        strengths: u.strengths || (prevPlacement && prevPlacement.evidenceSummary ? prevPlacement.evidenceSummary.strengths : []),
        gaps: u.gaps || (prevPlacement && prevPlacement.evidenceSummary ? prevPlacement.evidenceSummary.gaps : []),
        derivationRule: u.reason || (u.fromLearningEvidence ? 'refined_from_learning_evidence' : 'learner_recalibration'),
        transferableHypothesis: prevPlacement && prevPlacement.evidenceSummary ? prevPlacement.evidenceSummary.transferableHypothesis : null
      },
      nextRecommendedActivity: pickNextRecommendedActivity(u.syllabus, targetLevel.grade),
      noLowerLevelGate: true,
      blocksGuidedPath: false,
      verification_status: 'client_reported',
      updatedAt: nowIso
    };

    return {
      placement: nextPlacement,
      placementHistory: prevHistory
    };
  }

  const assessmentPlacement = Object.freeze({
    MAX_ADAPTIVE_TASKS,
    TARGET_DURATION_RANGE_SEC,
    INSTRUMENT_PLACEMENT_PROBES,
    getProbesForInstrument,
    estimateInitialProbeGrade,
    startPlacementSession,
    submitPlacementResponse,
    derivePlacementLevel,
    deriveAggregatePlacementConfidence,
    evaluatePlacementRecalibrationTrigger,
    finalizePlacement,
    recalibratePlacement
  });

  QCoach.assessmentPlacement = assessmentPlacement;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = assessmentPlacement;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
