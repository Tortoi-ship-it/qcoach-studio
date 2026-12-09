/**
 * QCoach Studio — M3.1 Versioned Assessment Persistence, Idempotent Store & Offline Queue
 *
 * M3.1 Integrity Corrections:
 * - Blocker 4: `updateCompetencyProfileFromAttempt()` deduplicates dimensions and increments
 *   `evidenceCount` exactly ONCE per unique attempt.
 * - Blocker 5: `recordAttempt()` is 100% idempotent on duplicate `attemptId` (true no-op across
 *   attempts, profile, mastery, history, and queue) and explicitly detects/rejects conflicting
 *   immutable content under an existing `attemptId` without overwriting.
 * - Finding 7: `buildCloudAssessmentSnapshotWithQueue()` tracks exact included attempt IDs, and
 *   `acknowledgeSyncedAttemptIds()` removes ONLY those acknowledged IDs after confirmed sync.
 * - Finding 8: `validateCloudAssessmentPayload()` validates schema version, 6-instrument whitelist,
 *   field types, valid ISO timestamps, and bounded array sizes; `mergeAssessmentStates()`
 *   deduplicates history by deterministic `eventKey` and preserves qualifying mastery attempts
 *   when bounding storage.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  function getStorageModule() {
    if (QCoach.storage) return QCoach.storage;
    if (typeof require === 'function') return require('./storage.js');
    return null;
  }

  function getContracts() {
    if (QCoach.assessmentContracts) return QCoach.assessmentContracts;
    if (typeof require === 'function') return require('./assessment-contracts.js');
    return null;
  }

  function getEngine() {
    if (QCoach.assessmentEngine) return QCoach.assessmentEngine;
    if (typeof require === 'function') return require('./assessment-engine.js');
    return null;
  }

  const ASSESSMENT_KEY_SUFFIX = 'assessment_v1';
  const QUEUE_KEY_SUFFIX = 'assessment_queue_v1';
  const FORMAL_EXAM_DRAWS_KEY_SUFFIX = 'formal_exam_draws_v1';
  const MAX_STORED_ATTEMPTS = 250;
  const MAX_QUEUE_SIZE = 250;
  const MAX_PLACEMENT_HISTORY = 50;
  const MAX_MASTERY_HISTORY = 150;
  const MAX_CONFLICTS = 50;

  function getStore(storageOverride) {
    if (storageOverride !== undefined) return storageOverride;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (e) {}
    return null;
  }

  function getScopeId(opts) {
    const o = opts || {};
    if (o.scopeId) return String(o.scopeId);
    const sm = getStorageModule();
    if (sm && typeof sm.getActiveAccountScopeId === 'function') {
      return sm.getActiveAccountScopeId(o.user);
    }
    return (o.user && o.user.id) ? String(o.user.id) : 'guest';
  }

  function getInstId(opts) {
    const o = opts || {};
    if (o.instrumentId) return String(o.instrumentId).trim().toLowerCase();
    const sm = getStorageModule();
    if (sm && typeof sm.getActiveInstrumentId === 'function') {
      return sm.getActiveInstrumentId(o.storage, o.registry, o.user);
    }
    return 'ukulele';
  }

  function getAssessmentStorageKey(opts) {
    const scopeId = getScopeId(opts);
    const inst = getInstId(opts);
    const instSuffix = inst === 'ukulele' ? '' : `${inst}_`;
    return `qcoach_u_${scopeId}_${instSuffix}${ASSESSMENT_KEY_SUFFIX}`;
  }

  function getQueueStorageKey(opts) {
    const scopeId = getScopeId(opts);
    const inst = getInstId(opts);
    const instSuffix = inst === 'ukulele' ? '' : `${inst}_`;
    return `qcoach_u_${scopeId}_${instSuffix}${QUEUE_KEY_SUFFIX}`;
  }

  function getTransferStorageKey(opts) {
    const scopeId = getScopeId(opts);
    return `qcoach_acct_${scopeId}_transfer_v1`;
  }

  function getFormalExamDrawsStorageKey(opts) {
    const scopeId = getScopeId(opts);
    const inst = getInstId(opts);
    const instSuffix = inst === 'ukulele' ? '' : `${inst}_`;
    return `qcoach_u_${scopeId}_${instSuffix}${FORMAL_EXAM_DRAWS_KEY_SUFFIX}`;
  }

  /**
   * M3.3A (A4 / GAP-08): Persisted, scoped formal assessment draw rotation.
   * Applies ONLY to formal assessment draws (never Guided Path, Skill Gym, or free practice).
   * Scoped per (guest/account, instrument, assessmentId); no-repeat-until-exhausted; fail-safe on corrupt storage.
   */
  function loadFormalExamDrawState(opts) {
    const store = getStore(opts && opts.storage);
    const key = getFormalExamDrawsStorageKey(opts);
    if (!store || typeof store.getItem !== 'function') return { schemaVersion: 1, byAssessment: {} };
    try {
      const raw = store.getItem(key);
      if (!raw) return { schemaVersion: 1, byAssessment: {} };
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.byAssessment && typeof parsed.byAssessment === 'object' && !Array.isArray(parsed.byAssessment)) {
        return { schemaVersion: 1, byAssessment: parsed.byAssessment };
      }
    } catch (e) {}
    return { schemaVersion: 1, byAssessment: {} };
  }

  function saveFormalExamDrawState(drawState, opts) {
    const store = getStore(opts && opts.storage);
    if (!store || typeof store.setItem !== 'function') return false;
    const key = getFormalExamDrawsStorageKey(opts);
    try {
      store.setItem(key, JSON.stringify(drawState));
      return true;
    } catch (e) {
      return false;
    }
  }

  function selectFormalAssessmentDraw(poolItems, opts) {
    const list = Array.isArray(poolItems) ? poolItems.filter(Boolean) : [];
    if (list.length === 0) return { chosen: null, cycleReset: false, remainingInCycle: 0 };
    const o = opts || {};
    const assessmentId = String(o.assessmentId || 'formal_default');
    const getId = typeof o.getItemId === 'function'
      ? o.getItemId
      : (item) => (typeof item === 'string' ? item : String(item.id || item.title || item));
    const rand = typeof o.randomFn === 'function' ? o.randomFn : Math.random;

    const state = loadFormalExamDrawState(o);
    const prev = state.byAssessment[assessmentId] && typeof state.byAssessment[assessmentId] === 'object'
      ? state.byAssessment[assessmentId]
      : { drawnInCycle: [], lastDrawnId: null, totalDraws: 0 };

    const validIds = new Set(list.map(getId));
    let drawnInCycle = Array.isArray(prev.drawnInCycle)
      ? prev.drawnInCycle.filter((id) => validIds.has(id))
      : [];
    const lastDrawnId = validIds.has(prev.lastDrawnId) ? prev.lastDrawnId : null;

    let eligible = list.filter((item) => !drawnInCycle.includes(getId(item)));
    let cycleReset = false;
    if (eligible.length === 0) {
      // Exhausted full pool -> transparent cycle reset; avoid immediate back-to-back repeat when pool > 1
      cycleReset = true;
      drawnInCycle = [];
      eligible = list.length > 1 && lastDrawnId
        ? list.filter((item) => getId(item) !== lastDrawnId)
        : list.slice();
    }

    const rVal = Math.max(0, Math.min(0.999999, Number(rand()) || 0));
    const chosen = eligible[Math.floor(rVal * eligible.length)] || list[0];
    const chosenId = getId(chosen);
    drawnInCycle.push(chosenId);

    state.byAssessment[assessmentId] = {
      drawnInCycle: drawnInCycle.slice(-Math.max(list.length, 20)),
      lastDrawnId: chosenId,
      totalDraws: (Number(prev.totalDraws) || 0) + 1,
      updatedAt: o.nowIso || new Date().toISOString()
    };
    saveFormalExamDrawState(state, o);

    return {
      chosen,
      chosenId,
      cycleReset,
      remainingInCycle: Math.max(0, list.length - drawnInCycle.length)
    };
  }

  function attemptFingerprint(a) {
    if (!a || typeof a !== 'object') return '';
    return JSON.stringify({
      instrumentId: a.instrumentId || '',
      taskId: a.taskId || '',
      competencyBundleId: a.competencyBundleId || '',
      sessionId: a.sessionId || '',
      evidenceClass: a.evidenceClass || '',
      score: a.score === undefined ? null : a.score,
      confidence: a.confidence || '',
      qualifiesAsIndependentDemo: Boolean(a.qualifiesAsIndependentDemo),
      recordedAt: a.recordedAt || ''
    });
  }

  function createEmptyInstrumentAssessmentState(instrumentId) {
    const contracts = getContracts();
    return {
      schemaVersion: contracts ? contracts.ASSESSMENT_SCHEMA_VERSION : 1,
      instrumentId: String(instrumentId || 'ukulele').toLowerCase(),
      placement: null,
      placementHistory: [],
      competencyProfile: contracts ? contracts.createEmptyCompetencyProfile(instrumentId) : null,
      attempts: [],
      masteryByBundle: {},
      nonAudioOutcomesByTask: {},
      conflicts: [],
      updatedAt: null
    };
  }

  function loadInstrumentAssessmentState(opts) {
    const store = getStore(opts && opts.storage);
    const inst = getInstId(opts);
    const key = getAssessmentStorageKey(opts);
    if (!store || typeof store.getItem !== 'function') {
      return createEmptyInstrumentAssessmentState(inst);
    }
    try {
      const raw = store.getItem(key);
      if (!raw) return createEmptyInstrumentAssessmentState(inst);
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.schemaVersion === 1) {
        return Object.assign(createEmptyInstrumentAssessmentState(inst), parsed, {
          instrumentId: inst,
          conflicts: Array.isArray(parsed.conflicts) ? parsed.conflicts : []
        });
      }
    } catch (e) {}
    return createEmptyInstrumentAssessmentState(inst);
  }

  function saveInstrumentAssessmentState(stateObj, opts) {
    const store = getStore(opts && opts.storage);
    if (!store || typeof store.setItem !== 'function') return false;
    const key = getAssessmentStorageKey(opts);
    try {
      store.setItem(key, JSON.stringify(stateObj));
      return true;
    } catch (e) {
      return false;
    }
  }

  function loadOfflineQueue(opts) {
    const store = getStore(opts && opts.storage);
    const key = getQueueStorageKey(opts);
    if (!store || typeof store.getItem !== 'function') return [];
    try {
      const raw = store.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveOfflineQueue(queue, opts) {
    const store = getStore(opts && opts.storage);
    if (!store || typeof store.setItem !== 'function') return false;
    const key = getQueueStorageKey(opts);
    const bounded = Array.isArray(queue) ? queue.slice(-MAX_QUEUE_SIZE) : [];
    try {
      store.setItem(key, JSON.stringify(bounded));
      return true;
    } catch (e) {
      return false;
    }
  }

  function loadTransferableKnowledge(opts) {
    const store = getStore(opts && opts.storage);
    const key = getTransferStorageKey(opts);
    const fallback = { schemaVersion: 1, sourceInstruments: [], establishedConcepts: [], updatedAt: null };
    if (!store || typeof store.getItem !== 'function') return fallback;
    try {
      const raw = store.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return Object.assign(fallback, parsed);
    } catch (e) {}
    return fallback;
  }

  function saveTransferableKnowledge(data, opts) {
    const store = getStore(opts && opts.storage);
    if (!store || typeof store.setItem !== 'function') return false;
    const key = getTransferStorageKey(opts);
    try {
      store.setItem(key, JSON.stringify(data));
      return true;
    } catch (e) {
      return false;
    }
  }

  function recordTransferableConcept(conceptId, sourceInstrument, opts) {
    const contracts = getContracts();
    if (contracts && !contracts.TRANSFERABLE_CONCEPTS.includes(conceptId)) return null;
    const cur = loadTransferableKnowledge(opts);
    if (!cur.establishedConcepts.includes(conceptId)) cur.establishedConcepts.push(conceptId);
    const inst = String(sourceInstrument || getInstId(opts)).toLowerCase();
    if (!cur.sourceInstruments.includes(inst)) cur.sourceInstruments.push(inst);
    cur.updatedAt = (opts && opts.nowIso) || new Date().toISOString();
    saveTransferableKnowledge(cur, opts);
    return cur;
  }

  /**
   * M3.1 Blocker 4 fix: Deduplicates dimensions and increments `evidenceCount` exactly ONCE.
   */
  function updateCompetencyProfileFromAttempt(profile, attempt) {
    const contracts = getContracts();
    const prof = profile ? JSON.parse(JSON.stringify(profile)) : contracts.createEmptyCompetencyProfile(attempt.instrumentId);
    if (!prof || !prof.dimensions) return prof;

    const rawDims = Array.isArray(attempt.dimensions) && attempt.dimensions.length
      ? attempt.dimensions
      : Object.keys(prof.dimensions).slice(0, 1);
    const dims = Array.from(new Set(rawDims));

    dims.forEach((dimId) => {
      const d = prof.dimensions[dimId];
      if (!d) return;
      d.evidenceCount = (Number(d.evidenceCount) || 0) + 1;
      d.latestConfidence = attempt.confidence;
      d.evidenceClass = attempt.evidenceClass;
      d.updatedAt = attempt.recordedAt;
      if (attempt.rubricId) d.latestRubricId = attempt.rubricId;
      if (typeof attempt.rubricPassScore === 'number') d.latestPassScore = attempt.rubricPassScore;
      // M3.3A (A5): non_audio_task never increments audio independentCount or audio mastery_confirmed
      if (attempt.evidenceClass === 'non_audio_task') {
        if (typeof attempt.score === 'number') d.latestNonAudioScore = attempt.score;
        if (d.state === 'not_started' || d.state === 'provisional_placement') d.state = 'practised';
        return;
      }
      if (attempt.confidence !== 'unassessable' && attempt.confidence !== 'low' && typeof attempt.score === 'number') {
        d.latestScore = attempt.score;
        if (attempt.qualifiesAsIndependentDemo) {
          d.independentCount = (Number(d.independentCount) || 0) + 1;
          d.state = d.independentCount >= 2 ? 'mastery_confirmed' : 'independently_demonstrated';
        } else if (d.state === 'not_started' || d.state === 'provisional_placement') {
          d.state = 'practised';
        }
      } else if (d.state === 'not_started') {
        d.state = attempt.confidence === 'unassessable' ? 'unassessable' : 'practised';
      }
    });

    // M3.3A (A6 / GAP-12): Align strength/gap reporting with task-specific rubric passScore (thresholds unchanged)
    const strengths = [];
    const gaps = [];
    Object.values(prof.dimensions).forEach((d) => {
      if (typeof d.latestScore === 'number' && (d.latestConfidence === 'high' || d.latestConfidence === 'medium')) {
        const thresh = (contracts && typeof contracts.resolveDimensionReportingThresholds === 'function')
          ? contracts.resolveDimensionReportingThresholds(prof.instrumentId, d.id, {
              latestRubricId: d.latestRubricId,
              latestPassScore: d.latestPassScore
            })
          : { strengthThreshold: 75, gapThreshold: 65 };
        if (typeof thresh.strengthThreshold === 'number' && typeof thresh.gapThreshold === 'number') {
          if (d.latestScore >= thresh.strengthThreshold) strengths.push(d.id);
          else if (d.latestScore < thresh.gapThreshold) gaps.push(d.id);
        }
      }
    });
    prof.strengths = strengths;
    prof.gaps = gaps;
    prof.updatedAt = attempt.recordedAt;
    return prof;
  }

  /**
   * Bounds `attempts` while preserving all attempts referenced by mastery demos or retention checks.
   */
  function boundAttemptsPreservingMastery(attempts, masteryByBundle) {
    if (!Array.isArray(attempts) || attempts.length <= MAX_STORED_ATTEMPTS) return attempts;
    const protectedIds = new Set();
    Object.values(masteryByBundle || {}).forEach((m) => {
      if (!m) return;
      (m.qualifyingIndependentDemos || []).forEach((d) => { if (d && d.attemptId) protectedIds.add(d.attemptId); });
      (m.retentionChecks || []).forEach((c) => { if (c && c.attemptId) protectedIds.add(c.attemptId); });
    });
    const protectedAttempts = attempts.filter((a) => a && protectedIds.has(a.attemptId));
    const regularAttempts = attempts.filter((a) => a && !protectedIds.has(a.attemptId));
    const budget = Math.max(0, MAX_STORED_ATTEMPTS - protectedAttempts.length);
    const keptRegular = regularAttempts.slice(regularAttempts.length - budget);
    return protectedAttempts.concat(keptRegular)
      .sort((a, b) => Date.parse(a.recordedAt || 0) - Date.parse(b.recordedAt || 0));
  }

  /**
   * M3.1 Blocker 5 fix: Strictly idempotent on duplicate attemptId; detects & surfaces conflicts.
   */
  function recordAttempt(attempt, opts) {
    const engine = getEngine();
    const state = loadInstrumentAssessmentState(opts);
    const safeAttempt = Object.assign({}, attempt, {
      verification_status: 'client_reported',
      rawAudioRetained: false,
      rawAudioUploaded: false
    });

    const existing = state.attempts.find((a) => a.attemptId === safeAttempt.attemptId);
    if (existing) {
      if (attemptFingerprint(existing) === attemptFingerprint(safeAttempt)) {
        // Exact duplicate replay -> TRUE NO-OP across attempts, profile, mastery, history, and queue!
        state._lastRecordStatus = 'duplicate_noop';
        return state;
      }
      // Conflicting immutable content under same attemptId -> DO NOT overwrite; record conflict
      const conflict = {
        attemptId: safeAttempt.attemptId,
        reason: 'conflicting_immutable_attempt',
        detectedAt: (opts && opts.nowIso) || new Date().toISOString()
      };
      state.conflicts = (state.conflicts || []).concat([conflict]).slice(-MAX_CONFLICTS);
      state._lastRecordStatus = 'conflict_rejected';
      state._lastConflict = conflict;
      saveInstrumentAssessmentState(state, opts);
      return state;
    }

    state.attempts.push(safeAttempt);
    state.attempts.sort((a, b) => Date.parse(a.recordedAt || 0) - Date.parse(b.recordedAt || 0));
    state.competencyProfile = updateCompetencyProfileFromAttempt(state.competencyProfile, safeAttempt);

    // M3.3A (A5): Separate non_audio_task storage from audio masteryByBundle
    if (safeAttempt.evidenceClass === 'non_audio_task') {
      state.nonAudioOutcomesByTask = state.nonAudioOutcomesByTask && typeof state.nonAudioOutcomesByTask === 'object'
        ? state.nonAudioOutcomesByTask
        : {};
      const naKey = safeAttempt.taskId || 'non-audio-task';
      const prevNa = state.nonAudioOutcomesByTask[naKey] || {
        taskId: naKey,
        taskCategory: safeAttempt.taskCategory || 'notation_theory',
        instrumentId: safeAttempt.instrumentId,
        evidenceClass: 'non_audio_task',
        countsForAudioMastery: false,
        provesInstrumentPerformance: false,
        demonstrated: false,
        bestScore: null,
        attempts: []
      };
      if (typeof safeAttempt.score === 'number') {
        prevNa.bestScore = prevNa.bestScore === null ? safeAttempt.score : Math.max(prevNa.bestScore, safeAttempt.score);
      }
      if (safeAttempt.passed === true) prevNa.demonstrated = true;
      prevNa.latestOutcome = safeAttempt.outcome || (safeAttempt.passed ? 'notation_theory_demonstrated' : 'needs_practice');
      prevNa.updatedAt = safeAttempt.recordedAt || new Date().toISOString();
      prevNa.attempts = prevNa.attempts.concat([{
        attemptId: safeAttempt.attemptId,
        score: safeAttempt.score,
        passed: Boolean(safeAttempt.passed),
        rubricId: safeAttempt.rubricId || null,
        recordedAt: prevNa.updatedAt
      }]).slice(-25);
      state.nonAudioOutcomesByTask[naKey] = prevNa;
    } else {
      const bundleId = safeAttempt.competencyBundleId || safeAttempt.taskId;
      if (engine && bundleId) {
        state.masteryByBundle[bundleId] = engine.applyAttemptToMastery(
          state.masteryByBundle[bundleId],
          safeAttempt,
          opts
        );
      }
    }

    state.attempts = boundAttemptsPreservingMastery(state.attempts, state.masteryByBundle);
    state.updatedAt = safeAttempt.recordedAt || new Date().toISOString();
    state._lastRecordStatus = 'recorded';
    saveInstrumentAssessmentState(state, opts);

    // Enqueue for signed-in cloud sync only (guest remains strictly local)
    const scopeId = getScopeId(opts);
    if (scopeId !== 'guest') {
      const queue = loadOfflineQueue(opts);
      if (!queue.some((q) => q.attemptId === safeAttempt.attemptId)) {
        queue.push({
          attemptId: safeAttempt.attemptId,
          instrumentId: safeAttempt.instrumentId,
          queuedAt: state.updatedAt
        });
        saveOfflineQueue(queue, opts);
      }
    }

    return state;
  }

  function savePlacement(placement, placementHistory, opts) {
    const state = loadInstrumentAssessmentState(opts);
    state.placement = placement;
    if (Array.isArray(placementHistory)) {
      state.placementHistory = placementHistory.slice(-MAX_PLACEMENT_HISTORY);
    }
    state.updatedAt = (placement && placement.updatedAt) || new Date().toISOString();
    saveInstrumentAssessmentState(state, opts);
    return state;
  }

  // =========================================================================
  // DETERMINISTIC, IDEMPOTENT MERGE & CLOUD PAYLOAD VALIDATION (M3.1 FINDING 8)
  // =========================================================================

  function deduplicateHistory(listA, listB) {
    const engine = getEngine();
    const map = new Map();
    [].concat(listA || [], listB || []).forEach((h) => {
      if (!h || typeof h !== 'object') return;
      const key = h.eventKey || (engine ? engine.makeEventKey(h.event, h.attemptId, h.at) : `${h.event}|${h.attemptId || ''}|${h.at || ''}`);
      if (!map.has(key)) map.set(key, Object.assign({}, h, { eventKey: key }));
    });
    return Array.from(map.values())
      .sort((a, b) => Date.parse(a.at || 0) - Date.parse(b.at || 0))
      .slice(-MAX_MASTERY_HISTORY);
  }

  function mergeAssessmentStates(localState, remoteState) {
    const inst = (localState && localState.instrumentId) || (remoteState && remoteState.instrumentId) || 'ukulele';
    const local = localState || createEmptyInstrumentAssessmentState(inst);
    const remote = remoteState || createEmptyInstrumentAssessmentState(inst);
    const engine = getEngine();
    const conflicts = [].concat(local.conflicts || [], remote.conflicts || []);

    // 1. Deduplicate and time-order attempts by stable attemptId (detecting conflicts)
    const attemptMap = new Map();
    [].concat(local.attempts || [], remote.attempts || []).forEach((a) => {
      if (!a || !a.attemptId) return;
      const safe = Object.assign({}, a, {
        verification_status: 'client_reported',
        rawAudioRetained: false,
        rawAudioUploaded: false
      });
      if (!attemptMap.has(a.attemptId)) {
        attemptMap.set(a.attemptId, safe);
      } else if (attemptFingerprint(attemptMap.get(a.attemptId)) !== attemptFingerprint(safe)) {
        conflicts.push({ attemptId: a.attemptId, reason: 'merge_conflict_preserved_first', detectedAt: new Date().toISOString() });
      }
    });
    let mergedAttempts = Array.from(attemptMap.values())
      .sort((a, b) => Date.parse(a.recordedAt || 0) - Date.parse(b.recordedAt || 0));

    // 2. Placement: latest valid UTC updatedAt wins; history is unioned & bounded
    const lTs = local.placement && local.placement.updatedAt ? Date.parse(local.placement.updatedAt) : -1;
    const rTs = remote.placement && remote.placement.updatedAt ? Date.parse(remote.placement.updatedAt) : -1;
    const mergedPlacement = lTs >= rTs ? (local.placement || remote.placement) : remote.placement;

    const histMap = new Map();
    [].concat(remote.placementHistory || [], local.placementHistory || []).forEach((h) => {
      if (h && h.updatedAt) histMap.set(`${h.updatedAt}_${h.startingLevel}`, h);
    });
    const mergedHistory = Array.from(histMap.values())
      .sort((a, b) => Date.parse(a.updatedAt || 0) - Date.parse(b.updatedAt || 0))
      .slice(-MAX_PLACEMENT_HISTORY);

    // 3. Recompute competency profile & mastery deterministically
    let mergedProfile = getContracts() ? getContracts().createEmptyCompetencyProfile(inst) : null;
    const mergedMastery = {};
    const bundleIds = new Set([
      ...Object.keys(remote.masteryByBundle || {}),
      ...Object.keys(local.masteryByBundle || {})
    ]);
    mergedAttempts.forEach((att) => {
      mergedProfile = updateCompetencyProfileFromAttempt(mergedProfile, att);
      if (att.competencyBundleId) bundleIds.add(att.competencyBundleId);
    });

    bundleIds.forEach((bid) => {
      const lm = (local.masteryByBundle && local.masteryByBundle[bid]) || null;
      const rm = (remote.masteryByBundle && remote.masteryByBundle[bid]) || null;
      const base = engine ? engine.createEmptyMasteryRecord(bid, inst) : { bundleId: bid, instrumentId: inst, qualifyingIndependentDemos: [], retentionChecks: [], history: [] };
      const demoMap = new Map();
      [].concat((rm && rm.qualifyingIndependentDemos) || [], (lm && lm.qualifyingIndependentDemos) || []).forEach((d) => {
        if (d && d.attemptId && d.recordedAt && !Number.isNaN(Date.parse(d.recordedAt))) {
          demoMap.set(d.attemptId, d);
        }
      });
      base.qualifyingIndependentDemos = Array.from(demoMap.values())
        .sort((a, b) => Date.parse(a.recordedAt || 0) - Date.parse(b.recordedAt || 0));

      const checkMap = new Map();
      [].concat((rm && rm.retentionChecks) || [], (lm && lm.retentionChecks) || []).forEach((c) => {
        if (c && c.attemptId && c.recordedAt && !Number.isNaN(Date.parse(c.recordedAt))) {
          checkMap.set(c.attemptId, c);
        }
      });
      base.retentionChecks = Array.from(checkMap.values())
        .sort((a, b) => Date.parse(a.recordedAt || 0) - Date.parse(b.recordedAt || 0));

      const lLast = lm && lm.lastPractisedAt ? Date.parse(lm.lastPractisedAt) : 0;
      const rLast = rm && rm.lastPractisedAt ? Date.parse(rm.lastPractisedAt) : 0;
      base.lastPractisedAt = lLast >= rLast ? (lm && lm.lastPractisedAt) : (rm && rm.lastPractisedAt);
      base.history = deduplicateHistory(rm && rm.history, lm && lm.history);

      if (engine) {
        const evalNow = base.lastPractisedAt || new Date().toISOString();
        const ev = engine.evaluateMasteryState(base, evalNow);
        base.state = ev.state;
        base.retentionEligibleAt = ev.retentionEligibleAt;
        base.blocksGuidedPath = false;
      }
      mergedMastery[bid] = base;
    });

    mergedAttempts = boundAttemptsPreservingMastery(mergedAttempts, mergedMastery);

    const latestUpdatedMs = Math.max(
      local.updatedAt ? Date.parse(local.updatedAt) : 0,
      remote.updatedAt ? Date.parse(remote.updatedAt) : 0
    );

    return {
      schemaVersion: 1,
      instrumentId: inst,
      placement: mergedPlacement,
      placementHistory: mergedHistory,
      competencyProfile: mergedProfile,
      attempts: mergedAttempts,
      masteryByBundle: mergedMastery,
      conflicts: conflicts.slice(-MAX_CONFLICTS),
      updatedAt: latestUpdatedMs > 0 ? new Date(latestUpdatedMs).toISOString() : null
    };
  }

  /**
   * Validates remote cloud `m3Assessment` payload before hydration (schema, 6-instrument whitelist,
   * valid types/timestamps, bounded arrays). Rejects malformed entries safely without breaking valid ones.
   */
  function validateCloudAssessmentPayload(remotePayload) {
    const contracts = getContracts();
    const warnings = [];
    if (!remotePayload || typeof remotePayload !== 'object' || Array.isArray(remotePayload)) {
      return { valid: false, sanitizedByInstrument: {}, warnings: ['Payload is not an object'] };
    }
    if (remotePayload.schemaVersion !== 1) {
      return { valid: false, sanitizedByInstrument: {}, warnings: [`Unsupported schemaVersion: ${remotePayload.schemaVersion}`] };
    }
    const byInst = remotePayload.byInstrument;
    if (!byInst || typeof byInst !== 'object' || Array.isArray(byInst)) {
      return { valid: false, sanitizedByInstrument: {}, warnings: ['Missing or invalid byInstrument map'] };
    }

    const allowed = contracts ? contracts.SUPPORTED_INSTRUMENTS : ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];
    const sanitizedByInstrument = {};

    Object.keys(byInst).forEach((instKey) => {
      if (!allowed.includes(instKey)) {
        warnings.push(`Ignored unknown instrument key: ${instKey}`);
        return;
      }
      const raw = byInst[instKey];
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        warnings.push(`Malformed state object for ${instKey}`);
        return;
      }
      if (raw.schemaVersion !== 1) {
        warnings.push(`Unsupported instrument schemaVersion for ${instKey}`);
        return;
      }
      const attemptsRaw = Array.isArray(raw.attempts) ? raw.attempts : [];
      if (attemptsRaw.length > MAX_STORED_ATTEMPTS * 2) {
        warnings.push(`Oversized attempts array rejected for ${instKey} (${attemptsRaw.length})`);
        return;
      }
      const validAttempts = attemptsRaw.filter((a) => {
        if (!a || typeof a !== 'object' || typeof a.attemptId !== 'string') return false;
        if (!a.recordedAt || Number.isNaN(Date.parse(a.recordedAt))) return false;
        return true;
      }).slice(-MAX_STORED_ATTEMPTS);

      let validPlacement = null;
      if (raw.placement && typeof raw.placement === 'object') {
        const pCheck = contracts ? contracts.validatePlacementRecord(raw.placement) : { valid: true };
        if (pCheck.valid) validPlacement = raw.placement;
        else warnings.push(`Ignored invalid placement for ${instKey}: ${pCheck.errors.join('; ')}`);
      }

      sanitizedByInstrument[instKey] = {
        schemaVersion: 1,
        instrumentId: instKey,
        placement: validPlacement,
        placementHistory: Array.isArray(raw.placementHistory) ? raw.placementHistory.slice(-MAX_PLACEMENT_HISTORY) : [],
        competencyProfile: raw.competencyProfile && typeof raw.competencyProfile === 'object' ? raw.competencyProfile : null,
        attempts: validAttempts,
        masteryByBundle: raw.masteryByBundle && typeof raw.masteryByBundle === 'object' && !Array.isArray(raw.masteryByBundle) ? raw.masteryByBundle : {},
        updatedAt: (raw.updatedAt && !Number.isNaN(Date.parse(raw.updatedAt))) ? raw.updatedAt : null
      };
    });

    return {
      valid: Object.keys(sanitizedByInstrument).length > 0 || warnings.length === 0,
      sanitizedByInstrument,
      warnings
    };
  }

  /**
   * Builds the cloud snapshot AND returns the exact queued attempt IDs included in this snapshot,
   * so `acknowledgeSyncedAttemptIds()` clears ONLY demonstrably synced IDs after confirmed persistence.
   */
  function buildCloudAssessmentSnapshotWithQueue(opts) {
    const scopeId = getScopeId(opts);
    if (scopeId === 'guest') return null;
    const contracts = getContracts();
    const byInstrument = {};
    const includedAttemptIdsByInstrument = {};
    const instList = contracts ? contracts.SUPPORTED_INSTRUMENTS : ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];

    instList.forEach((inst) => {
      const instOpts = Object.assign({}, opts, { instrumentId: inst });
      const st = loadInstrumentAssessmentState(instOpts);
      const queue = loadOfflineQueue(instOpts);
      if (st.placement || (st.attempts && st.attempts.length > 0) || Object.keys(st.masteryByBundle || {}).length > 0) {
        byInstrument[inst] = st;
        const storedIds = new Set((st.attempts || []).map((a) => a.attemptId));
        includedAttemptIdsByInstrument[inst] = queue
          .map((q) => q.attemptId)
          .filter((id) => storedIds.has(id));
      }
    });

    return {
      payload: {
        schemaVersion: 1,
        byInstrument,
        transferableKnowledge: loadTransferableKnowledge(opts),
        syncedAt: (opts && opts.nowIso) || new Date().toISOString()
      },
      includedAttemptIdsByInstrument
    };
  }

  function buildCloudAssessmentPayload(opts) {
    const snap = buildCloudAssessmentSnapshotWithQueue(opts);
    return snap ? snap.payload : null;
  }

  function acknowledgeSyncedAttemptIds(includedByInst, opts) {
    const scopeId = getScopeId(opts);
    if (scopeId === 'guest' || !includedByInst || typeof includedByInst !== 'object') return 0;
    let totalCleared = 0;
    Object.keys(includedByInst).forEach((inst) => {
      const ackSet = new Set(Array.isArray(includedByInst[inst]) ? includedByInst[inst] : []);
      if (ackSet.size === 0) return;
      const instOpts = Object.assign({}, opts, { instrumentId: inst });
      const curQueue = loadOfflineQueue(instOpts);
      const remaining = curQueue.filter((q) => !ackSet.has(q.attemptId));
      totalCleared += (curQueue.length - remaining.length);
      saveOfflineQueue(remaining, instOpts);
    });
    return totalCleared;
  }

  function hydrateCloudAssessmentPayload(remotePayload, opts) {
    const scopeId = getScopeId(opts);
    if (scopeId === 'guest' || !remotePayload || typeof remotePayload !== 'object') {
      return { hydrated: false, reason: 'guest_or_empty', warnings: [] };
    }
    const validation = validateCloudAssessmentPayload(remotePayload);
    const mergedInstruments = [];
    Object.keys(validation.sanitizedByInstrument).forEach((inst) => {
      const local = loadInstrumentAssessmentState(Object.assign({}, opts, { instrumentId: inst }));
      const merged = mergeAssessmentStates(local, validation.sanitizedByInstrument[inst]);
      saveInstrumentAssessmentState(merged, Object.assign({}, opts, { instrumentId: inst }));
      mergedInstruments.push(inst);
    });

    if (remotePayload.transferableKnowledge && Array.isArray(remotePayload.transferableKnowledge.establishedConcepts)) {
      const contracts = getContracts();
      const validConcepts = remotePayload.transferableKnowledge.establishedConcepts
        .filter((c) => !contracts || contracts.TRANSFERABLE_CONCEPTS.includes(c));
      const validSources = (remotePayload.transferableKnowledge.sourceInstruments || [])
        .filter((i) => !contracts || contracts.SUPPORTED_INSTRUMENTS.includes(i));
      const localTk = loadTransferableKnowledge(opts);
      saveTransferableKnowledge({
        schemaVersion: 1,
        sourceInstruments: Array.from(new Set([].concat(localTk.sourceInstruments, validSources))),
        establishedConcepts: Array.from(new Set([].concat(localTk.establishedConcepts, validConcepts))),
        updatedAt: remotePayload.transferableKnowledge.updatedAt || localTk.updatedAt
      }, opts);
    }

    return { hydrated: mergedInstruments.length > 0, mergedInstruments, warnings: validation.warnings };
  }

  function flushOfflineQueueOnSyncSuccess(opts) {
    const scopeId = getScopeId(opts);
    if (scopeId === 'guest') return 0;
    const queue = loadOfflineQueue(opts);
    const count = queue.length;
    if (count > 0) saveOfflineQueue([], opts);
    return count;
  }

  const assessmentStore = Object.freeze({
    ASSESSMENT_KEY_SUFFIX,
    QUEUE_KEY_SUFFIX,
    MAX_STORED_ATTEMPTS,
    MAX_QUEUE_SIZE,
    getAssessmentStorageKey,
    getQueueStorageKey,
    FORMAL_EXAM_DRAWS_KEY_SUFFIX,
    getTransferStorageKey,
    getFormalExamDrawsStorageKey,
    loadFormalExamDrawState,
    saveFormalExamDrawState,
    selectFormalAssessmentDraw,
    attemptFingerprint,
    createEmptyInstrumentAssessmentState,
    loadInstrumentAssessmentState,
    saveInstrumentAssessmentState,
    loadOfflineQueue,
    saveOfflineQueue,
    loadTransferableKnowledge,
    saveTransferableKnowledge,
    recordTransferableConcept,
    updateCompetencyProfileFromAttempt,
    recordAttempt,
    savePlacement,
    mergeAssessmentStates,
    validateCloudAssessmentPayload,
    buildCloudAssessmentSnapshotWithQueue,
    buildCloudAssessmentPayload,
    acknowledgeSyncedAttemptIds,
    hydrateCloudAssessmentPayload,
    flushOfflineQueueOnSyncSuccess
  });

  QCoach.assessmentStore = assessmentStore;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = assessmentStore;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
