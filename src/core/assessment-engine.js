/**
 * QCoach Studio — M3.1 Guided vs Independent Assessment & Progressive Mastery/Retention Engine
 *
 * Enforces:
 * 1. Guided vs Independent Attempt Provenance:
 *    - Independent mode permits metronome ONLY.
 *    - Hints, displayed solutions, live correctness feedback during attempt, slowed playback,
 *      backing accompaniment, Wait Mode, and Auto-Slowdown are prohibited in independent mode.
 *    - Records actual assistance used and interruptions; downgrades tainted attempts.
 * 2. Task-Specific Criteria (M3.1 Finding 6):
 *    - Removes blanket universal 75 threshold; resolves explicit instrument/task rubric.
 *    - Uncalibrated tasks still give formative feedback and allow Guided Path progression,
 *      but do NOT qualify for independent mastery.
 * 3. Progressive Mastery & Retention (Chronological & Non-Blocking — M3.1 Finding 8):
 *    - Sorts qualifying independent demos by valid UTC `recordedAt` BEFORE selecting the 2nd
 *      chronological separate-session demo and computing `retentionEligibleAt` (>= 7 days UTC).
 *    - Deterministic `eventKey` on all history entries for idempotent deduplication.
 *    - NEVER blocks Guided Path entry, lesson completion, or ordinary level progression.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  function getContracts() {
    if (QCoach.assessmentContracts) return QCoach.assessmentContracts;
    if (typeof require === 'function') return require('./assessment-contracts.js');
    return null;
  }

  // W1.2 R10-C + R11-A: One-time sealed finalisation authority + private tracker & audio execution registries
  const VALID_TRACKERS = new WeakSet();
  const TRUSTED_AUDIO_EXECUTIONS = new WeakMap();
  const RESULT_TO_EXECUTION = new WeakMap();
  const CONSUMED_AUDIO_RESULTS = new WeakSet();
  let _runtimeExecutionAuthorityBound = false;
  let _sealedFinalizationAuthority = null;
  (function bindFinalizationOnce() {
    const c = getContracts();
    if (c && typeof c.__bindEngineFinalizationOnce === 'function') {
      _sealedFinalizationAuthority = c.__bindEngineFinalizationOnce();
    }
  })();

  const RETENTION_MIN_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000; // Exactly 7 days in UTC milliseconds

  function buildIndependentModeConstraints() {
    return Object.freeze({
      metronome: true, // Permitted in independent mode
      hints: false,
      displayedSolutions: false,
      liveCorrectnessFeedback: false,
      slowedPlayback: false,
      backingAccompaniment: false,
      waitMode: false,
      autoSlowdown: false
    });
  }

  function createAttemptTracker(params) {
    const p = params || {};
    const requestedMode = p.requestedMode === 'independent' ? 'independent' : 'guided';
    const baseAssistance = requestedMode === 'independent'
      ? Object.assign({}, buildIndependentModeConstraints())
      : {
          metronome: p.metronome !== false,
          hints: Boolean(p.hints),
          displayedSolutions: Boolean(p.displayedSolutions),
          liveCorrectnessFeedback: p.liveCorrectnessFeedback !== false,
          slowedPlayback: Boolean(p.slowedPlayback),
          backingAccompaniment: Boolean(p.backingAccompaniment),
          waitMode: Boolean(p.waitMode),
          autoSlowdown: Boolean(p.autoSlowdown)
        };

    const inst = (typeof p.instrumentId === 'string' && p.instrumentId.trim()) ? p.instrumentId.trim().toLowerCase() : null;
    const contracts = getContracts();
    let resolvedRubric = null;
    if (p.taskRubric !== undefined) {
      resolvedRubric = p.taskRubric;
    } else if (contracts && typeof contracts.resolveCanonicalTaskRubricBinding === 'function' && inst && p.taskId && p.uncalibrated !== true && !(p.taskSpec && (p.taskSpec.uncalibrated === true || p.taskSpec.sightReadingMode || p.taskSpec.nonAudioTaskType))) {
      const bound = contracts.resolveCanonicalTaskRubricBinding(inst, p.taskId);
      resolvedRubric = (bound && bound.resolved && bound.rubric) ? bound.rubric : (
        typeof contracts.resolveTaskRubric === 'function'
          ? contracts.resolveTaskRubric(inst, p.taskSpec || { taskId: p.taskId, taskType: p.taskType, uncalibrated: p.uncalibrated })
          : null
      );
    } else if (contracts && typeof contracts.resolveTaskRubric === 'function') {
      resolvedRubric = contracts.resolveTaskRubric(inst, p.taskSpec || { taskId: p.taskId, taskType: p.taskType, uncalibrated: p.uncalibrated });
    }

    const dims = Array.isArray(p.dimensions) && p.dimensions.length
      ? Array.from(new Set(p.dimensions))
      : (resolvedRubric && Array.isArray(resolvedRubric.dimensions) ? resolvedRubric.dimensions.slice() : []);

    const trackerObj = {
      attemptId: p.attemptId || `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      sessionId: p.sessionId || `sess_default`,
      instrumentId: inst,
      taskId: p.taskId || 'unknown-task',
      competencyBundleId: p.competencyBundleId || (resolvedRubric && resolvedRubric.rubricId) || p.taskId || 'general',
      dimensions: dims,
      taskRubric: resolvedRubric,
      requestedMode,
      startedAt: p.nowIso || new Date().toISOString(),
      assistanceUsed: baseAssistance,
      interrupted: false,
      interruptionReasons: [],
      modeSwitchedMidAttempt: false
    };
    VALID_TRACKERS.add(trackerObj);
    return trackerObj;
  }

  function recordAssistanceUsage(tracker, flagName, used) {
    if (!tracker || !tracker.assistanceUsed) return tracker;
    if (flagName && used) {
      tracker.assistanceUsed[flagName] = true;
    }
    return tracker;
  }

  function recordAttemptInterruption(tracker, reason) {
    if (!tracker) return tracker;
    tracker.interrupted = true;
    if (reason && !tracker.interruptionReasons.includes(reason)) {
      tracker.interruptionReasons.push(String(reason));
    }
    return tracker;
  }

  function switchAttemptModeMidRun(tracker, nextMode) {
    if (!tracker) return tracker;
    if (tracker.requestedMode !== nextMode) {
      tracker.modeSwitchedMidAttempt = true;
    }
    return tracker;
  }

  function makeEventKey(event, attemptId, atIso) {
    return `${String(event || 'ev')}|${String(attemptId || 'none')}|${String(atIso || '')}`;
  }

  /**
   * Finalizes an attempt using explicit task-specific rubric criteria (no silent universal 75).
   */
  function finalizeAttemptEvidence(tracker, audioResult, opts) {
    const contracts = getContracts();
    const options = opts || {};
    const nowIso = options.nowIso || new Date().toISOString();
    const res = audioResult || {};
    const assistance = Object.assign({}, tracker.assistanceUsed || {});
    const downgradeReasons = [];

    if (tracker.requestedMode === 'independent') {
      contracts.PROHIBITED_INDEPENDENT_ASSISTANCE.forEach((flag) => {
        if (assistance[flag] === true) {
          downgradeReasons.push(`prohibited_assistance:${flag}`);
        }
      });
      if (tracker.modeSwitchedMidAttempt) {
        downgradeReasons.push('mode_switched_mid_attempt');
      }
      if (tracker.interrupted) {
        downgradeReasons.push('attempt_interrupted');
      }
    }

    const confidence = (contracts && typeof contracts.normalizeConfidence === 'function')
      ? contracts.normalizeConfidence(res.confidence)
      : (res.confidence || contracts.CONFIDENCE_STATES.UNASSESSABLE);
    const rawEvidenceClass = res.evidenceClass || contracts.EVIDENCE_CLASSES.AUDIO_GUIDED;

    let effectiveMode = tracker.requestedMode;
    let evidenceClass = rawEvidenceClass;

    if (rawEvidenceClass === contracts.EVIDENCE_CLASSES.SELF_CHECK || rawEvidenceClass === contracts.EVIDENCE_CLASSES.NON_AUDIO_TASK) {
      effectiveMode = 'non_audio';
      evidenceClass = rawEvidenceClass;
    } else if (confidence === contracts.CONFIDENCE_STATES.UNASSESSABLE) {
      effectiveMode = 'unassessable';
      evidenceClass = contracts.EVIDENCE_CLASSES.UNASSESSABLE;
    } else if (tracker.requestedMode === 'independent' && downgradeReasons.length > 0) {
      effectiveMode = tracker.interrupted ? 'interrupted' : 'guided';
      evidenceClass = contracts.EVIDENCE_CLASSES.AUDIO_GUIDED;
    } else if (tracker.requestedMode === 'independent') {
      effectiveMode = 'independent';
      evidenceClass = contracts.EVIDENCE_CLASSES.AUDIO_INDEPENDENT;
    } else {
      effectiveMode = 'guided';
      evidenceClass = contracts.EVIDENCE_CLASSES.AUDIO_GUIDED;
    }

    // M3.1 Finding 6: Require explicit task rubric or explicit caller criterion; never silently apply 75
    const rubric = options.taskRubric !== undefined ? options.taskRubric : tracker.taskRubric;
    const canonicalPassScore = (rubric && rubric.qualifiesForMastery && typeof rubric.passScore === 'number') ? rubric.passScore : null;
    const explicitPassScore = canonicalPassScore !== null
      ? canonicalPassScore
      : (typeof options.independentPassScore === 'number' ? options.independentPassScore : null);

    const minConfReq = (rubric && rubric.minConfidence) ? rubric.minConfidence : 'medium';
    const meetsConfidence = (contracts && typeof contracts.meetsConfidenceThreshold === 'function')
      ? contracts.meetsConfidenceThreshold(confidence, minConfReq)
      : false;
    const rubricVersion = (rubric && typeof rubric.rubricVersion === 'string' && rubric.rubricVersion.trim())
      ? rubric.rubricVersion.trim()
      : null;

    const score = res.score !== undefined ? res.score : null;
    let nonQualifyingReason = null;
    if (explicitPassScore === null) {
      nonQualifyingReason = 'uncalibrated_task_rubric';
    }

    const hasValidTrackerInstrument = Boolean(
      typeof tracker.instrumentId === 'string' &&
      tracker.instrumentId.trim() &&
      contracts && typeof contracts.isValidInstrumentId === 'function' &&
      contracts.isValidInstrumentId(tracker.instrumentId.trim().toLowerCase())
    );
    const normTrackerInst = typeof tracker.instrumentId === 'string' ? tracker.instrumentId.trim().toLowerCase() : '';
    const isWave1TrackerInst = normTrackerInst === 'ukulele' || normTrackerInst === 'guitar';
    const hasExplicitCompInputs = Boolean(
      (opts && Array.isArray(opts.competencyLinks) && opts.competencyLinks.length > 0) ||
      (opts && opts.mappingStatus) ||
      (opts && opts.mappingInvalid)
    );
    let resolvedCompLinks = (opts && Array.isArray(opts.competencyLinks)) ? opts.competencyLinks : null;
    let resolvedMappingStatus = (opts && opts.mappingStatus) || undefined;
    let resolvedMappingInvalid = Boolean(opts && opts.mappingInvalid);
    if (isWave1TrackerInst && !hasExplicitCompInputs) {
      let rt = QCoach.assessmentRuntime || null;
      if (!rt && typeof require === 'function') {
        try { rt = require('./assessment-runtime.js'); } catch (_) {}
      }
      if (rt && typeof rt.resolveApprovedCompetencyLinks === 'function') {
        const tr = rt.resolveApprovedCompetencyLinks(normTrackerInst, tracker.taskId);
        const trStatus = tr && typeof tr.status === 'string' ? tr.status.trim().toLowerCase() : '';
        const trLinks = tr && Array.isArray(tr.links) ? tr.links : (tr && Array.isArray(tr.competencyLinks) ? tr.competencyLinks : []);
        if (trStatus === 'mapped' && trLinks.length > 0) {
          resolvedCompLinks = trLinks;
          resolvedMappingStatus = 'mapped';
        } else if (trStatus) {
          resolvedCompLinks = [];
          resolvedMappingStatus = trStatus;
          if (trStatus === 'invalid_mapping') resolvedMappingInvalid = true;
        }
      }
    }
    const competencyEvidenceEvaluation = (contracts && typeof contracts.evaluateCompetencyEvidenceModality === 'function' && (isWave1TrackerInst || hasExplicitCompInputs))
      ? contracts.evaluateCompetencyEvidenceModality({
        instrumentId: tracker.instrumentId,
        taskId: tracker.taskId,
        availableModality: (opts && opts.availableModality) || 'audio_mic_only',
        taskCompleted: true,
        mappingStatus: resolvedMappingStatus,
        mappingInvalid: resolvedMappingInvalid,
        competencyLinks: Array.isArray(resolvedCompLinks) ? resolvedCompLinks : []
      })
      : null;
    // W1.2 R9 Finding D: ZERO manifest-not-ready exception in production finalization
    const competencyRejectedInEval = Boolean(
      competencyEvidenceEvaluation && competencyEvidenceEvaluation.competencyAssessmentOk === false
    );
    const attemptPassed = Boolean(
      res.passed !== false &&
      typeof score === 'number' &&
      explicitPassScore !== null &&
      score >= explicitPassScore
    );
    const hasVerifiableRubric = Boolean(rubric && rubric.rubricId && rubricVersion);
    const isCanonicalTracker = VALID_TRACKERS.has(tracker);

    // W1.2 R11-A: Verify assessment-result origin bound to an active, unconsumed, unmutated audio execution
    const execRec = isCanonicalTracker ? TRUSTED_AUDIO_EXECUTIONS.get(tracker) : null;
    const resultOwnerTracker = (audioResult && typeof audioResult === 'object') ? RESULT_TO_EXECUTION.get(audioResult) : null;
    let audioResultOriginVerified = false;
    let audioOriginReason = null;

    if (!isCanonicalTracker) {
      audioOriginReason = 'unverified_attempt_tracker';
    } else if (!execRec) {
      audioOriginReason = 'unverified_audio_result_origin';
    } else if (execRec.consumed || (audioResult && CONSUMED_AUDIO_RESULTS.has(audioResult))) {
      audioOriginReason = 'audio_result_replayed';
    } else if (execRec.status !== 'active') {
      audioOriginReason = 'execution_cancelled_or_closed';
    } else if (resultOwnerTracker && resultOwnerTracker !== tracker) {
      audioOriginReason = 'audio_result_tracker_mismatch';
    } else if (!execRec.boundResult || execRec.boundResult !== audioResult || !execRec.snapshot) {
      audioOriginReason = 'unverified_audio_result_origin';
    } else if (
      execRec.instrumentId !== normTrackerInst ||
      execRec.taskId !== tracker.taskId ||
      execRec.sessionId !== tracker.sessionId ||
      execRec.attemptId !== tracker.attemptId ||
      (execRec.rubricId && rubric && rubric.rubricId && execRec.rubricId !== rubric.rubricId)
    ) {
      audioOriginReason = 'audio_result_context_mismatch';
    } else if (
      audioResult.score !== execRec.snapshot.score ||
      audioResult.confidence !== execRec.snapshot.confidence ||
      audioResult.evidenceClass !== execRec.snapshot.evidenceClass ||
      (audioResult.passed !== false) !== execRec.snapshot.passed
    ) {
      audioOriginReason = 'audio_result_mutated';
    } else {
      audioResultOriginVerified = true;
    }

    // Consume and close active execution so a bound audio result can never be replayed
    if (execRec && execRec.boundResult && audioResult === execRec.boundResult) {
      execRec.consumed = true;
      execRec.status = 'closed';
      CONSUMED_AUDIO_RESULTS.add(audioResult);
    }

    const qualifiesAsIndependentDemo = (
      isCanonicalTracker &&
      audioResultOriginVerified &&
      hasValidTrackerInstrument &&
      !competencyRejectedInEval &&
      hasVerifiableRubric &&
      explicitPassScore !== null &&
      res.passed !== false &&
      evidenceClass === contracts.EVIDENCE_CLASSES.AUDIO_INDEPENDENT &&
      meetsConfidence &&
      typeof score === 'number' &&
      score >= explicitPassScore &&
      downgradeReasons.length === 0 &&
      !tracker.interrupted
    );

    const effectiveNonQualReason = !isCanonicalTracker
      ? 'unverified_attempt_tracker'
      : ((!audioResultOriginVerified && evidenceClass === contracts.EVIDENCE_CLASSES.AUDIO_INDEPENDENT)
        ? audioOriginReason
        : nonQualifyingReason);

    const finalizedAttempt = {
      schemaVersion: contracts.ASSESSMENT_SCHEMA_VERSION,
      engineVersion: contracts.ASSESSMENT_ENGINE_VERSION,
      attemptId: tracker.attemptId,
      sessionId: tracker.sessionId,
      instrumentId: tracker.instrumentId,
      taskId: tracker.taskId,
      competencyBundleId: tracker.competencyBundleId,
      dimensions: Array.from(new Set(tracker.dimensions || [])),
      rubricId: rubric ? rubric.rubricId : null,
      rubricVersion,
      rubricPassScore: explicitPassScore,
      rubricRationale: rubric ? rubric.rationale : null,
      nonQualifyingReason: effectiveNonQualReason,
      originTrustClass: qualifiesAsIndependentDemo ? 'client_local_in_process_finalized' : 'unverified_or_non_qualifying',
      requestedMode: tracker.requestedMode,
      effectiveMode,
      evidenceClass,
      score,
      passed: (isCanonicalTracker && (audioResultOriginVerified || evidenceClass !== contracts.EVIDENCE_CLASSES.AUDIO_INDEPENDENT)) ? attemptPassed : false,
      confidence,
      musicalOutcome: res.musicalOutcome || (confidence === 'low' ? 'inconclusive_signal' : 'practised'),
      assistanceUsed: assistance,
      interrupted: Boolean(tracker.interrupted),
      interruptionReasons: tracker.interruptionReasons.slice(),
      downgradeReasons,
      qualifiesAsIndependentDemo,
      feedback: res.feedback || null,
      metrics: res.metrics || {},
      verification_status: 'client_reported',
      rawAudioRetained: false,
      rawAudioUploaded: false,
      recordedAt: nowIso,
      competencyEvidenceEvaluation
    };

    // W1.2 R10-C: Register canonical finalized attempt in sealed in-process registry & stamp client-local provenance
    if (isCanonicalTracker && _sealedFinalizationAuthority && typeof _sealedFinalizationAuthority.registerFinalizedAttempt === 'function') {
      const digest = _sealedFinalizationAuthority.registerFinalizedAttempt(finalizedAttempt);
      if (digest) {
        finalizedAttempt.finalizationProvenance = Object.freeze({
          pathway: 'assessment_engine_finalize',
          engineVersion: contracts.ASSESSMENT_ENGINE_VERSION,
          canonicalDigest: digest,
          finalizedAt: nowIso,
          verificationBoundary: 'client_local_only'
        });
      }
    }

    return finalizedAttempt;
  }

  // =========================================================================
  // PROGRESSIVE MASTERY & RETENTION STATE MACHINE (CHRONOLOGICAL & NON-BLOCKING)
  // =========================================================================

  function createEmptyMasteryRecord(bundleId, instrumentId) {
    const contracts = getContracts();
    return {
      bundleId,
      instrumentId,
      state: (contracts && contracts.COMPETENCY_STATES && contracts.COMPETENCY_STATES.NOT_STARTED) || 'not_started',
      qualifyingIndependentDemos: [],
      retentionChecks: [],
      retentionEligibleAt: null,
      lastPractisedAt: null,
      history: [],
      blocksGuidedPath: false
    };
  }

  function appendUniqueHistoryEvent(historyArr, eventObj) {
    const key = eventObj.eventKey || makeEventKey(eventObj.event, eventObj.attemptId, eventObj.at);
    const enriched = Object.assign({}, eventObj, { eventKey: key });
    if (!historyArr.some((h) => (h.eventKey || makeEventKey(h.event, h.attemptId, h.at)) === key)) {
      historyArr.push(enriched);
    }
    return historyArr;
  }

  function evaluateMasteryState(record, nowIso) {
    const contracts = getContracts();
    const rec = record || createEmptyMasteryRecord('unknown', 'ukulele');
    const nowMs = Date.parse(nowIso || new Date().toISOString());

    // M3.1 Finding 8: Always sort qualifying demos chronologically by valid UTC recordedAt
    // BEFORE deduplicating sessions and computing the 2nd demo's retention timestamp!
    const validDemos = (Array.isArray(rec.qualifyingIndependentDemos) ? rec.qualifyingIndependentDemos : [])
      .filter((d) => d && d.sessionId && d.recordedAt && !Number.isNaN(Date.parse(d.recordedAt)))
      .slice()
      .sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));

    const distinctSessions = [];
    validDemos.forEach((d) => {
      if (!distinctSessions.some((x) => x.sessionId === d.sessionId)) {
        distinctSessions.push(d);
      }
    });

    // M3.3A (A3 & A6): Task-identity diversity & conservative legacy compatibility
    const policy = (contracts && typeof contracts.getCompetencyDiversityPolicy === 'function')
      ? contracts.getCompetencyDiversityPolicy(rec.bundleId, rec.instrumentId)
      : { isBroadRubricBundle: false, minDistinctTasksForMastery: 1 };
    const distinctTaskIds = new Set();
    let legacyNoTaskIdCount = 0;
    distinctSessions.forEach((d) => {
      if (d && typeof d.taskId === 'string' && d.taskId.trim()) {
        distinctTaskIds.add(d.taskId.trim());
      } else {
        legacyNoTaskIdCount++;
      }
    });
    const requiredDistinctTasks = policy.minDistinctTasksForMastery || 1;
    const taskDiversitySatisfied = distinctTaskIds.size >= requiredDistinctTasks;
    const hasExplicitTaskIds = distinctTaskIds.size > 0;
    const enforceDiversity = Boolean(
      (arguments[2] && arguments[2].enforceStrictTaskDiversity === true) ||
      (policy.isBroadRubricBundle && hasExplicitTaskIds)
    );
    const requiresTaskDiversityUpgrade = legacyNoTaskIdCount > 0 && !taskDiversitySatisfied;

    if (distinctSessions.length === 0) {
      return {
        state: rec.lastPractisedAt ? contracts.COMPETENCY_STATES.PRACTISED : contracts.COMPETENCY_STATES.NOT_STARTED,
        distinctSessionDemoCount: 0,
        retentionDue: false,
        retentionEligibleAt: null,
        shouldPromptRetention: false,
        blocksGuidedPath: false
      };
    }

    if (distinctSessions.length === 1 || (enforceDiversity && !taskDiversitySatisfied)) {
      return {
        state: contracts.COMPETENCY_STATES.INDEPENDENTLY_DEMONSTRATED,
        distinctSessionDemoCount: distinctSessions.length,
        distinctTaskCount: distinctTaskIds.size,
        requiredDistinctTasks,
        taskDiversitySatisfied,
        legacyNoTaskIdCount,
        requiresTaskDiversityUpgrade,
        retentionDue: false,
        retentionEligibleAt: null,
        shouldPromptRetention: false,
        blocksGuidedPath: false
      };
    }

    const secondDemoMs = Date.parse(distinctSessions[1].recordedAt);
    const eligibleMs = secondDemoMs + RETENTION_MIN_INTERVAL_MS;
    const retentionEligibleAt = new Date(eligibleMs).toISOString();
    const isDue = Number.isFinite(nowMs) && nowMs >= eligibleMs;

    const checks = (Array.isArray(rec.retentionChecks) ? rec.retentionChecks : [])
      .filter((c) => c && c.recordedAt && !Number.isNaN(Date.parse(c.recordedAt)))
      .slice()
      .sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));

    const validDelayedChecks = checks.filter((c) => Date.parse(c.recordedAt) >= eligibleMs);
    const latestDelayed = validDelayedChecks.length ? validDelayedChecks[validDelayedChecks.length - 1] : null;

    if (latestDelayed) {
      if (latestDelayed.outcome === 'passed') {
        return {
          state: contracts.COMPETENCY_STATES.RETENTION_CONFIRMED,
          distinctSessionDemoCount: distinctSessions.length,
          retentionDue: false,
          retentionEligibleAt,
          shouldPromptRetention: false,
          blocksGuidedPath: false
        };
      }
      if (latestDelayed.outcome === 'failed') {
        return {
          state: contracts.COMPETENCY_STATES.NEEDS_REVIEW,
          distinctSessionDemoCount: distinctSessions.length,
          retentionDue: true,
          retentionEligibleAt,
          shouldPromptRetention: true,
          blocksGuidedPath: false
        };
      }
      if (latestDelayed.outcome === 'skipped') {
        return {
          state: contracts.COMPETENCY_STATES.RETENTION_PENDING,
          distinctSessionDemoCount: distinctSessions.length,
          retentionDue: true,
          retentionEligibleAt,
          shouldPromptRetention: false,
          blocksGuidedPath: false
        };
      }
    }

    return {
      state: isDue ? contracts.COMPETENCY_STATES.RETENTION_PENDING : contracts.COMPETENCY_STATES.MASTERY_CONFIRMED,
      distinctSessionDemoCount: distinctSessions.length,
      distinctTaskCount: distinctTaskIds.size,
      requiredDistinctTasks,
      taskDiversitySatisfied,
      legacyNoTaskIdCount,
      requiresTaskDiversityUpgrade,
      retentionDue: isDue,
      retentionEligibleAt,
      shouldPromptRetention: isDue,
      blocksGuidedPath: false
    };
  }

  function applyAttemptToMastery(existingRecord, attempt, opts) {
    const contracts = getContracts();
    const options = opts || {};
    const rec = existingRecord
      ? JSON.parse(JSON.stringify(existingRecord))
      : createEmptyMasteryRecord(attempt.competencyBundleId, attempt.instrumentId);

    // M3.3A (A5 / DEC-M3-05): non_audio_task can NEVER enter audio mastery or audio retention
    if (attempt && attempt.evidenceClass === ((contracts && contracts.EVIDENCE_CLASSES && contracts.EVIDENCE_CLASSES.NON_AUDIO_TASK) || 'non_audio_task')) {
      const ts = attempt.recordedAt || new Date().toISOString();
      appendUniqueHistoryEvent(rec.history, {
        event: 'non_audio_task_excluded_from_audio_mastery',
        attemptId: attempt.attemptId,
        taskId: attempt.taskId || null,
        at: ts
      });
      const evalNow = evaluateMasteryState(rec, rec.lastPractisedAt || ts, options);
      rec.state = evalNow.state;
      rec.retentionEligibleAt = evalNow.retentionEligibleAt;
      rec.blocksGuidedPath = false;
      return rec;
    }

    const nowIso = attempt.recordedAt || new Date().toISOString();
    const attemptMs = Date.parse(nowIso);

    // W1.2 R9 Findings A, B & C: Fail closed when qualification or target authority is unavailable;
    // validate EVERY mastery target against authoritative registry (no regex-only default-allow).
    if (!contracts || typeof contracts.deriveTrustedAttemptQualification !== 'function' || typeof contracts.validateMasteryTarget !== 'function') {
      return rec;
    }
    const attemptForAuth = Object.assign({}, attempt, {
      instrumentId: attempt.instrumentId !== undefined ? attempt.instrumentId : rec.instrumentId
    });
    const trustedQual = contracts.deriveTrustedAttemptQualification(attemptForAuth, { expectedInstrumentId: rec.instrumentId });
    const targetCheck = contracts.validateMasteryTarget(rec.bundleId, attemptForAuth, rec.instrumentId);
    const bundleApproved = Boolean(targetCheck && targetCheck.valid === true);
    if (!trustedQual || trustedQual.competencyRejected || !bundleApproved) {
      if (!bundleApproved && targetCheck && (targetCheck.reason === 'rubric_target_mismatch' || targetCheck.reason === 'irrelevant_task_for_competency')) {
        rec.history.push({
          at: nowIso,
          attemptId: attempt.attemptId,
          taskId: attempt.taskId || null,
          event: 'irrelevant_task_for_competency',
          reason: targetCheck.reason
        });
      }
      return rec;
    }
    const attemptQualifiesTrusted = Boolean(trustedQual.qualifies && bundleApproved);

    const prevLastMs = rec.lastPractisedAt ? Date.parse(rec.lastPractisedAt) : 0;
    if (!Number.isNaN(attemptMs) && attemptMs >= prevLastMs) {
      rec.lastPractisedAt = nowIso;
    }

    const beforeEval = evaluateMasteryState(rec, nowIso);
    const eligibleMs = beforeEval.retentionEligibleAt ? Date.parse(beforeEval.retentionEligibleAt) : Infinity;
    const isDelayedWindow = beforeEval.distinctSessionDemoCount >= 2 && Number.isFinite(attemptMs) && attemptMs >= eligibleMs;

    if (options.isRetentionCheck || isDelayedWindow) {
      const checkId = attempt.attemptId || `ret_${attemptMs}`;
      const alreadyLoggedCheck = rec.retentionChecks.some((c) => c.attemptId === checkId);
      if (!alreadyLoggedCheck) {
        if (options.skipped) {
          rec.retentionChecks.push({
            attemptId: checkId,
            sessionId: attempt.sessionId || 'skip',
            outcome: 'skipped',
            score: null,
            recordedAt: nowIso
          });
          appendUniqueHistoryEvent(rec.history, { event: 'retention_skipped', attemptId: checkId, at: nowIso, preservedPriorDemos: rec.qualifyingIndependentDemos.length });
        } else if (trustedQual.competencyRejected || !bundleApproved) {
          appendUniqueHistoryEvent(rec.history, {
            event: 'rejected_unverified_competency_retention_attempt',
            attemptId: checkId,
            reason: trustedQual.reason || 'unapproved_competency_bundle',
            at: nowIso
          });
        } else if (attempt.evidenceClass === contracts.EVIDENCE_CLASSES.AUDIO_INDEPENDENT &&
                   (attempt.confidence === 'high' || attempt.confidence === 'medium')) {
          if (attemptQualifiesTrusted) {
            rec.retentionChecks.push({
              attemptId: checkId,
              sessionId: attempt.sessionId,
              taskId: attempt.taskId || null,
              itemId: attempt.itemId || attempt.taskId || null,
              outcome: 'passed',
              score: attempt.score,
              confidence: attempt.confidence,
              recordedAt: nowIso
            });
            appendUniqueHistoryEvent(rec.history, { event: 'retention_passed', attemptId: checkId, taskId: attempt.taskId || null, at: nowIso });
          } else {
            rec.retentionChecks.push({
              attemptId: checkId,
              sessionId: attempt.sessionId,
              taskId: attempt.taskId || null,
              itemId: attempt.itemId || attempt.taskId || null,
              outcome: 'failed',
              score: attempt.score,
              confidence: attempt.confidence,
              recordedAt: nowIso
            });
            appendUniqueHistoryEvent(rec.history, { event: 'retention_failed_needs_review', attemptId: checkId, taskId: attempt.taskId || null, at: nowIso, preservedPriorDemos: rec.qualifyingIndependentDemos.length });
          }
        } else {
          appendUniqueHistoryEvent(rec.history, { event: 'non_qualifying_retention_attempt', attemptId: checkId, evidenceClass: attempt.evidenceClass, confidence: attempt.confidence, at: nowIso });
        }
      }
    } else if (attemptQualifiesTrusted) {
      const relCheck = (contracts && typeof contracts.isTaskRelevantToCompetencyBundle === 'function')
        ? contracts.isTaskRelevantToCompetencyBundle(rec.bundleId, attempt, rec.instrumentId)
        : { relevant: true, reason: 'ok' };
      const divPolicy = (contracts && typeof contracts.getCompetencyDiversityPolicy === 'function')
        ? contracts.getCompetencyDiversityPolicy(rec.bundleId, rec.instrumentId)
        : { isBroadRubricBundle: false, minDistinctTasksForMastery: 1 };
      const attTaskId = (typeof attempt.taskId === 'string' && attempt.taskId.trim()) ? attempt.taskId.trim() : null;
      const sameSession = rec.qualifyingIndependentDemos.some((d) => d.sessionId === attempt.sessionId);
      const duplicateAttempt = rec.qualifyingIndependentDemos.some((d) => d.attemptId === attempt.attemptId);
      const sameTaskRepeat = Boolean(
        attTaskId &&
        divPolicy.isBroadRubricBundle &&
        divPolicy.minDistinctTasksForMastery >= 2 &&
        rec.qualifyingIndependentDemos.some((d) => d.taskId === attTaskId)
      );

      if (!relCheck.relevant) {
        appendUniqueHistoryEvent(rec.history, {
          event: 'irrelevant_task_for_competency',
          attemptId: attempt.attemptId,
          taskId: attTaskId,
          reason: relCheck.reason,
          at: nowIso
        });
      } else if (sameTaskRepeat && !sameSession && !duplicateAttempt) {
        // M3.3A (A3 / GAP-03): Repeating the exact same taskId cannot satisfy broad bundle diversity
        appendUniqueHistoryEvent(rec.history, {
          event: 'same_task_repeat_insufficient_for_bundle_mastery',
          attemptId: attempt.attemptId,
          sessionId: attempt.sessionId,
          taskId: attTaskId,
          at: nowIso
        });
      } else if (!sameSession && !duplicateAttempt) {
        const demoEntry = {
          attemptId: attempt.attemptId,
          sessionId: attempt.sessionId,
          score: attempt.score,
          confidence: attempt.confidence,
          recordedAt: nowIso
        };
        if (attTaskId) {
          demoEntry.taskId = attTaskId;
          demoEntry.itemId = attempt.itemId || attTaskId;
        }
        if (attempt.rubricId) demoEntry.rubricId = attempt.rubricId;
        rec.qualifyingIndependentDemos.push(demoEntry);
        // Keep demos chronologically sorted at all times
        rec.qualifyingIndependentDemos.sort((a, b) => Date.parse(a.recordedAt || 0) - Date.parse(b.recordedAt || 0));
        appendUniqueHistoryEvent(rec.history, {
          event: 'independent_demo_recorded',
          attemptId: attempt.attemptId,
          sessionId: attempt.sessionId,
          taskId: attTaskId,
          count: rec.qualifyingIndependentDemos.length,
          at: nowIso
        });
      } else if (!duplicateAttempt) {
        appendUniqueHistoryEvent(rec.history, {
          event: 'same_session_demo_not_counted_separately',
          attemptId: attempt.attemptId,
          sessionId: attempt.sessionId,
          taskId: attTaskId,
          at: nowIso
        });
      }
    } else {
      appendUniqueHistoryEvent(rec.history, {
        event: 'practice_evidence_recorded',
        attemptId: attempt.attemptId,
        evidenceClass: attempt.evidenceClass,
        confidence: attempt.confidence,
        at: nowIso
      });
    }

    const evalRefIso = rec.lastPractisedAt || nowIso;
    const afterEval = evaluateMasteryState(rec, evalRefIso);
    rec.state = afterEval.state;
    rec.retentionEligibleAt = afterEval.retentionEligibleAt;
    rec.blocksGuidedPath = false;
    return rec;
  }

  /**
   * M3.3A (A5 / DEC-M3-05): Bounded deterministic non-audio notation/theory evidence finalizer.
   * Strictly separate from audio_independent; NEVER counts toward audio mastery, audio retention,
   * or instrument playing proficiency.
   */
  function finalizeNonAudioTaskEvidence(params) {
    const contracts = getContracts();
    const p = params || {};
    const rawInst = (typeof p.instrumentId === 'string' && p.instrumentId.trim())
      ? p.instrumentId.trim().toLowerCase()
      : null;
    const validInst = Boolean(
      rawInst &&
      (!contracts || typeof contracts.isValidInstrumentId !== 'function' || contracts.isValidInstrumentId(rawInst))
    );
    const inst = validInst ? rawInst : null;
    const nowIso = p.nowIso || new Date().toISOString();
    const rubric = (validInst && contracts && typeof contracts.resolveNonAudioTaskRubric === 'function')
      ? contracts.resolveNonAudioTaskRubric(inst, p.taskSpec || p)
      : null;

    const score = (typeof p.score === 'number' && Number.isFinite(p.score))
      ? Math.max(0, Math.min(100, Math.round(p.score)))
      : null;
    const passed = Boolean(rubric && score !== null && score >= rubric.passScore);

    return {
      schemaVersion: contracts.ASSESSMENT_SCHEMA_VERSION,
      engineVersion: contracts.ASSESSMENT_ENGINE_VERSION,
      attemptId: p.attemptId || `na_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      sessionId: p.sessionId || 'sess_non_audio',
      instrumentId: inst,
      taskId: p.taskId || (p.taskSpec && p.taskSpec.id) || 'non-audio-task',
      taskCategory: rubric ? rubric.taskCategory : 'unallowlisted_non_audio',
      evidenceClass: contracts.EVIDENCE_CLASSES.NON_AUDIO_TASK,
      modality: 'non_audio_notation_theory',
      rubricId: rubric ? rubric.rubricId : null,
      rubricVersion: rubric ? rubric.rubricVersion : null,
      rubricPassScore: rubric ? rubric.passScore : null,
      score,
      confidence: rubric ? contracts.CONFIDENCE_STATES.HIGH : contracts.CONFIDENCE_STATES.UNASSESSABLE,
      outcome: !rubric ? 'rejected_not_allowlisted' : (passed ? 'notation_theory_demonstrated' : 'needs_practice'),
      passed,
      qualifiesAsIndependentDemo: false, // HARD INVARIANT: NEVER qualifies for audio mastery
      countsForAudioMastery: false,
      countsForAudioRetention: false,
      provesInstrumentPerformance: false,
      verification_status: 'client_reported',
      rawAudioRetained: false,
      rawAudioUploaded: false,
      recordedAt: nowIso,
      competencyEvidenceEvaluation: (contracts && typeof contracts.evaluateCompetencyEvidenceModality === 'function')
        ? contracts.evaluateCompetencyEvidenceModality({
          instrumentId: p.instrumentId,
          taskId: p.taskId || (p.taskSpec && p.taskSpec.id) || 'non-audio-task',
          availableModality: p.availableModality || 'non_audio_notation_theory',
          taskCompleted: score !== null,
          mappingStatus: p.mappingStatus || undefined,
          mappingInvalid: Boolean(p.mappingInvalid),
          competencyLinks: Array.isArray(p.competencyLinks) ? p.competencyLinks : []
        })
        : null
    };
  }

  function isGuidedPathBlockedByMastery() {
    return false;
  }

  const assessmentEngine = Object.freeze({
    RETENTION_MIN_INTERVAL_MS,
    buildIndependentModeConstraints,
    createAttemptTracker,
    recordAssistanceUsage,
    recordAttemptInterruption,
    switchAttemptModeMidRun,
    makeEventKey,
    appendUniqueHistoryEvent,
    finalizeAttemptEvidence,
    finalizeNonAudioTaskEvidence,
    createEmptyMasteryRecord,
    evaluateMasteryState,
    applyAttemptToMastery,
    isGuidedPathBlockedByMastery,
    // W1.2 R11-A: One-time sealed binder for assessment-runtime audio execution lifecycle (subsequent calls return null)
    __bindRuntimeExecutionAuthorityOnce: function () {
      if (_runtimeExecutionAuthorityBound) return null;
      _runtimeExecutionAuthorityBound = true;
      return Object.freeze({
        registerActiveExecution: function (tracker, meta) {
          if (!tracker || !VALID_TRACKERS.has(tracker)) return false;
          const m = meta && typeof meta === 'object' ? meta : {};
          TRUSTED_AUDIO_EXECUTIONS.set(tracker, {
            status: 'active',
            consumed: false,
            instrumentId: typeof m.instrumentId === 'string' ? m.instrumentId.trim().toLowerCase() : null,
            taskId: typeof m.taskId === 'string' ? m.taskId : null,
            sessionId: typeof m.sessionId === 'string' ? m.sessionId : null,
            attemptId: typeof m.attemptId === 'string' ? m.attemptId : null,
            rubricId: typeof m.rubricId === 'string' ? m.rubricId : null,
            boundResult: null,
            snapshot: null
          });
          return true;
        },
        markExecutionCancelledOrClosed: function (tracker, reason) {
          if (!tracker) return false;
          const rec = TRUSTED_AUDIO_EXECUTIONS.get(tracker);
          if (!rec) return false;
          rec.status = reason || 'cancelled';
          rec.boundResult = null;
          rec.snapshot = null;
          return true;
        },
        bindExecutionResult: function (tracker, audioResult, snapshot) {
          if (!tracker || !audioResult || typeof audioResult !== 'object') return false;
          const rec = TRUSTED_AUDIO_EXECUTIONS.get(tracker);
          if (!rec || rec.status !== 'active' || rec.consumed) return false;
          if (CONSUMED_AUDIO_RESULTS.has(audioResult)) return false;
          if (RESULT_TO_EXECUTION.has(audioResult) && RESULT_TO_EXECUTION.get(audioResult) !== tracker) return false;
          const snap = snapshot && typeof snapshot === 'object'
            ? Object.freeze({
                score: snapshot.score,
                confidence: snapshot.confidence,
                evidenceClass: snapshot.evidenceClass,
                passed: snapshot.passed !== false,
                instrumentId: snapshot.instrumentId || rec.instrumentId,
                taskId: snapshot.taskId || rec.taskId
              })
            : null;
          if (!snap) return false;
          rec.boundResult = audioResult;
          rec.snapshot = snap;
          RESULT_TO_EXECUTION.set(audioResult, tracker);
          return true;
        }
      });
    }
  });

  if (!Object.getOwnPropertyDescriptor(QCoach, 'assessmentEngine')) {
    Object.defineProperty(QCoach, 'assessmentEngine', {
      value: assessmentEngine,
      writable: false,
      configurable: false,
      enumerable: true
    });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = assessmentEngine;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
