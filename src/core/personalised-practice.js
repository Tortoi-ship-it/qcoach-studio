/**
 * QCoach Studio — M4 Personalised Practice & Adaptive Learning Engine
 *
 * Pure, deterministic, offline-first, dual-environment (browser + Node) module.
 * Consumes M3 assessment evidence read-only for the active account and active instrument
 * and produces:
 *   1. Validated, bounded, deduplicated M3 evidence ingestion (M4-01)
 *   2. Instrument-specific weak-spot & under-practised dimension diagnosis (M4-02)
 *   3. Explainable, deterministic daily practice recommendations (M4-03)
 *   4. Conservative, hysteresis-guarded, one-step adaptive difficulty (M4-04)
 *   5. Local-calendar-safe, read-only revision scheduling (M4-05)
 *   6. Metadata-grounded song-to-skill links with explicit non-claims (M4-06)
 *   7. Six-instrument parity across Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium (M4-08)
 *
 * Non-negotiable invariants:
 * - Strictly read-only over M3 assessment state (never mutates attempts, profiles,
 *   masteryByBundle, qualifyingIndependentDemos, retentionChecks, or verifiedGrade).
 * - Never bypasses Guided Path unlock/prerequisite rules (`dashboard.isLessonUnlocked`).
 * - Never treats low-confidence, unassessable, self-check, ambiguous, silence, clipping,
 *   mic-denied, or interrupted observations as learner weakness or failure.
 * - Never routes Bass or monophonic Harmonica into generic polyphonic chord pathways.
 * - Never invents BPM/timing targets when task/instrument lacks authoritative timing metadata.
 * - Zero network dependency, zero paid dependencies, zero raw audio persistence.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  function getContracts() {
    if (QCoach.assessmentContracts) return QCoach.assessmentContracts;
    if (typeof require === 'function') return require('./assessment-contracts.js');
    return null;
  }

  function getAssessmentStore() {
    if (QCoach.assessmentStore) return QCoach.assessmentStore;
    if (typeof require === 'function') return require('./assessment-store.js');
    return null;
  }

  function getAssessmentEngine() {
    if (QCoach.assessmentEngine) return QCoach.assessmentEngine;
    if (typeof require === 'function') return require('./assessment-engine.js');
    return null;
  }

  function getDashboard() {
    if (QCoach.dashboard) return QCoach.dashboard;
    if (typeof require === 'function') return require('./dashboard.js');
    return null;
  }

  function getDateUtils() {
    if (QCoach.dateUtils) return QCoach.dateUtils;
    if (typeof require === 'function') return require('./date-utils.js');
    return null;
  }

  function getStorageModule() {
    if (QCoach.storage) return QCoach.storage;
    if (typeof require === 'function') return require('./storage.js');
    return null;
  }

  // =========================================================================
  // EXPLICIT, VERSIONED M4 CONFIGURATION & HEURISTIC GUARDRAILS
  // =========================================================================

  const M4_CONFIG = Object.freeze({
    engineVersion: 'm4.0.1',
    calibrationStatus: 'provisional_heuristic',
    calibrationNote: 'M4 aggregation weights, hysteresis margins, and revision intervals are explicit provisional heuristics, not empirically calibrated thresholds.',
    maxAttemptsScanned: 250,
    recentWindowSize: 5,
    minReliableAttemptsForWeakSpot: 2,
    recencyWeights: Object.freeze([0.34, 0.26, 0.18, 0.12, 0.10]),
    robustMeanWeight: 0.6,
    robustMedianWeight: 0.4,
    provisionalFormativeThreshold: 72,
    maxClockSkewMs: 15 * 60 * 1000, // 15 minutes tolerance for minor clock skew
    adaptive: Object.freeze({
      minReliableAttempts: 2,
      consecutiveStreakRequired: 2,
      stepUpMarginAboveRubric: 10,
      stepDownMarginBelowRubric: 10,
      maxStepUpCeiling: 95,
      minStepDownFloor: 40,
      maxChallengeStepDelta: 1,
      bpmStepRatio: 0.08,
      bpmMinMultiplier: 0.85,
      bpmMaxMultiplier: 1.10,
      bpmAbsoluteMin: 40,
      bpmAbsoluteMax: 240
    }),
    revisionIntervalsDays: Object.freeze({
      needsReview: 1,
      practised: 3,
      masteryConfirmed: 7,
      retentionConfirmed: 14
    }),
    planAllocationMinutes: Object.freeze({
      warmup: 2,
      focus: 3,
      revision: 2,
      song: 3
    })
  });

  const DISQUALIFYING_OUTCOMES = Object.freeze([
    'inconclusive_signal',
    'unassessable',
    'ambiguous',
    'ambiguous_chord',
    'silence',
    'clipping',
    'noise',
    'mic_denied',
    'permission_denied',
    'interrupted',
    'no_mic'
  ]);

  const TIER_ORDER = Object.freeze(['beginner', 'intermediate', 'advanced', 'pro', 'expert']);

  // =========================================================================
  // LOCAL CALENDAR DATE UTILITIES (DST-SAFE, NO 86400000ms DRIFT)
  // =========================================================================

  function parseNowDate(nowInput) {
    if (nowInput instanceof Date && !Number.isNaN(nowInput.getTime())) {
      return new Date(nowInput.getTime());
    }
    if (typeof nowInput === 'string' || typeof nowInput === 'number') {
      const parsed = new Date(nowInput);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
    return new Date();
  }

  function toLocalDateKey(dateObj) {
    const du = getDateUtils();
    if (du && typeof du.getLocalDateKey === 'function') {
      return du.getLocalDateKey(dateObj);
    }
    const d = parseNowDate(dateObj);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function parseLocalDateKey(dateKey) {
    if (typeof dateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
    const parts = dateKey.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    if (Number.isNaN(d.getTime())) return null;
    return d;
  }

  function addLocalCalendarDays(dateKey, deltaDays) {
    const base = parseLocalDateKey(dateKey);
    if (!base) return null;
    const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + Math.trunc(Number(deltaDays) || 0));
    return toLocalDateKey(next);
  }

  function diffLocalCalendarDays(fromDateKey, toDateKey) {
    const a = parseLocalDateKey(fromDateKey);
    const b = parseLocalDateKey(toDateKey);
    if (!a || !b) return 0;
    // Compare UTC midnights constructed from local Y/M/D components so DST transitions never skew day counts
    const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((utcB - utcA) / 86400000);
  }

  // =========================================================================
  // PURE DETERMINISTIC MATH HELPERS
  // =========================================================================

  function round1(val) {
    return Math.round((Number(val) || 0) * 10) / 10;
  }

  function computeMedian(values) {
    if (!Array.isArray(values) || values.length === 0) return null;
    const sorted = values.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  /**
   * Computes deterministic robust recency-weighted score from newest-first scores.
   * Algorithm:
   * - Take up to `recentWindowSize` (5) most recent scores (index 0 = newest).
   * - Normalize `recencyWeights` over the active slice length.
   * - `weightedMean = sum(score[i] * normWeight[i])`.
   * - `median = median(scores)`.
   * - `robustScore = round1(0.6 * weightedMean + 0.4 * median)`.
   */
  function computeRobustRecentScore(scoresNewestFirst) {
    if (!Array.isArray(scoresNewestFirst) || scoresNewestFirst.length === 0) {
      return { robustScore: null, weightedMean: null, median: null, sampleCount: 0 };
    }
    const slice = scoresNewestFirst.slice(0, M4_CONFIG.recentWindowSize);
    const rawWeights = M4_CONFIG.recencyWeights.slice(0, slice.length);
    const weightSum = rawWeights.reduce((acc, w) => acc + w, 0) || 1;
    let weightedMean = 0;
    for (let i = 0; i < slice.length; i++) {
      weightedMean += slice[i] * (rawWeights[i] / weightSum);
    }
    const median = computeMedian(slice);
    const robustScore = round1(
      (M4_CONFIG.robustMeanWeight * weightedMean) +
      (M4_CONFIG.robustMedianWeight * median)
    );
    return {
      robustScore,
      weightedMean: round1(weightedMean),
      median: round1(median),
      sampleCount: slice.length
    };
  }

  // =========================================================================
  // SYLLABUS INDEXING HELPERS (READ-ONLY)
  // =========================================================================

  function indexSyllabus(syllabus) {
    const byId = new Map();
    const allDrills = [];
    const unitByDrillId = new Map();
    const orderByDrillId = new Map();

    if (!syllabus || typeof syllabus !== 'object') {
      return { byId, allDrills, unitByDrillId, orderByDrillId, warmups: [], guidedUnits: [] };
    }

    const dl = (syllabus.drillLibrary && typeof syllabus.drillLibrary === 'object') ? syllabus.drillLibrary : {};
    const paneKeys = Object.keys(dl).sort();
    paneKeys.forEach((paneKey) => {
      const list = Array.isArray(dl[paneKey]) ? dl[paneKey] : [];
      list.forEach((drill) => {
        if (drill && typeof drill === 'object' && drill.id && !byId.has(drill.id)) {
          const entry = Object.assign({ paneKey }, drill);
          byId.set(drill.id, entry);
          allDrills.push(entry);
        }
      });
    });

    const guidedUnits = Array.isArray(syllabus.guidedUnits)
      ? syllabus.guidedUnits.slice().sort((a, b) => (Number(a.unit) || 0) - (Number(b.unit) || 0))
      : [];

    let seqIdx = 0;
    guidedUnits.forEach((u) => {
      const lids = Array.isArray(u.lessonIds) ? u.lessonIds : [];
      lids.forEach((lid) => {
        if (!orderByDrillId.has(lid)) {
          orderByDrillId.set(lid, seqIdx++);
          unitByDrillId.set(lid, Number(u.unit) || 1);
        }
      });
    });

    const warmups = Array.isArray(dl.warmup) ? dl.warmup.filter((w) => w && w.id) : [];
    return { byId, allDrills, unitByDrillId, orderByDrillId, warmups, guidedUnits };
  }

  function isDrillUnlockedSafe(drillId, syllabus, scorecards, verifiedGrade) {
    if (!drillId || !syllabus) return false;
    const dash = getDashboard();
    if (dash && typeof dash.isLessonUnlocked === 'function') {
      return Boolean(dash.isLessonUnlocked(drillId, syllabus, scorecards || {}, Number(verifiedGrade) || 1));
    }
    return false;
  }

  function getDrillDimensions(instrumentId, drill) {
    const contracts = getContracts();
    if (!contracts || !drill) return [];
    const rubric = contracts.resolveTaskRubric(instrumentId, drill);
    if (rubric && Array.isArray(rubric.dimensions) && rubric.dimensions.length) {
      return rubric.dimensions.slice();
    }
    const bp = contracts.getInstrumentBlueprint(instrumentId);
    if (!bp || !Array.isArray(bp.dimensions)) return [];
    if (drill.sightReadingMode || drill.paneKey === 'earkeys') {
      const theoryDim = bp.dimensions.find((d) => d.id === 'musical_understanding' || d.id === 'notation_sargam_western');
      return theoryDim ? [theoryDim.id] : [];
    }
    const firstAudio = bp.dimensions.find((d) => d.observableViaAudio);
    return firstAudio ? [firstAudio.id] : [];
  }

  // =========================================================================
  // M4-01 — EVIDENCE INGESTION, VALIDATION & STRICT ISOLATION
  // =========================================================================

  function isAttemptDisqualifiedBySignalOrAmbiguity(attempt) {
    if (!attempt || typeof attempt !== 'object') return true;
    if (attempt.interrupted === true) return true;
    const outcome = typeof attempt.musicalOutcome === 'string' ? attempt.musicalOutcome.trim().toLowerCase() : '';
    if (outcome && DISQUALIFYING_OUTCOMES.includes(outcome)) return true;
    const metrics = (attempt.metrics && typeof attempt.metrics === 'object') ? attempt.metrics : null;
    if (metrics) {
      if (metrics.ambiguous === true || metrics.isAmbiguous === true || metrics.chromaAmbiguous === true) return true;
      if (metrics.micDenied === true || metrics.permissionDenied === true) return true;
      if (metrics.clipped === true || metrics.silence === true) return true;
      const sq = typeof metrics.signalQuality === 'string' ? metrics.signalQuality.trim().toLowerCase() : '';
      if (sq === 'silence' || sq === 'clipping' || sq === 'noise' || sq === 'unassessable' || sq === 'mic_denied') {
        return true;
      }
    }
    const nonQual = typeof attempt.nonQualifyingReason === 'string' ? attempt.nonQualifyingReason.trim().toLowerCase() : '';
    if (nonQual && (nonQual.includes('ambiguous') || nonQual.includes('silence') || nonQual.includes('clipping') || nonQual.includes('mic_denied'))) {
      return true;
    }
    return false;
  }

  /**
   * Read-only ingestion of M3 assessment state for the active account + active instrument.
   * Deduplicates by `attemptId`, enforces instrument isolation, bounds scan size,
   * validates timestamps/clock skew, and separates reliable assessable attempts from
   * excluded/non-diagnostic observations.
   */
  function ingestAssessmentEvidence(params) {
    const p = params || {};
    const contracts = getContracts();
    const storeMod = getAssessmentStore();
    const sm = getStorageModule();

    const nowDate = parseNowDate(p.now);
    const nowMs = nowDate.getTime();
    const todayKey = toLocalDateKey(nowDate);

    const rawInst = p.instrumentId ||
      (sm && typeof sm.getActiveInstrumentId === 'function' ? sm.getActiveInstrumentId(p.storage, p.registry, p.user) : 'ukulele');
    const instrumentId = String(rawInst || 'ukulele').trim().toLowerCase();
    const validInst = contracts ? contracts.isValidInstrumentId(instrumentId) : true;
    const scopeId = p.scopeId ||
      (sm && typeof sm.getActiveAccountScopeId === 'function' ? sm.getActiveAccountScopeId(p.user) : ((p.user && p.user.id) ? String(p.user.id) : 'guest'));

    let rawState = p.assessmentState;
    if (!rawState && storeMod && typeof storeMod.loadInstrumentAssessmentState === 'function') {
      try {
        rawState = storeMod.loadInstrumentAssessmentState({
          user: p.user,
          scopeId,
          instrumentId,
          storage: p.storage,
          registry: p.registry
        });
      } catch (e) {
        rawState = null;
      }
    }

    const blueprint = contracts ? contracts.getInstrumentBlueprint(instrumentId) : null;
    const validDimIds = new Set(
      blueprint && Array.isArray(blueprint.dimensions) ? blueprint.dimensions.map((d) => d.id) : []
    );

    const excludedCounts = {
      malformed: 0,
      wrongInstrument: 0,
      duplicate: 0,
      invalidTimestamp: 0,
      futureTimestamp: 0,
      lowConfidence: 0,
      unassessable: 0,
      selfCheck: 0,
      signalOrAmbiguous: 0,
      invalidScore: 0
    };

    const rawAttempts = (rawState && Array.isArray(rawState.attempts)) ? rawState.attempts : [];
    const boundedRaw = rawAttempts.length > M4_CONFIG.maxAttemptsScanned
      ? rawAttempts.slice(rawAttempts.length - M4_CONFIG.maxAttemptsScanned)
      : rawAttempts.slice();

    const seenAttemptIds = new Set();
    const validAttempts = [];
    const reliableAttempts = [];
    const clockSkewWarnings = [];

    for (let i = 0; i < boundedRaw.length; i++) {
      const a = boundedRaw[i];
      if (!a || typeof a !== 'object' || typeof a.attemptId !== 'string' || !a.attemptId.trim()) {
        excludedCounts.malformed++;
        continue;
      }
      const attId = a.attemptId.trim();
      if (seenAttemptIds.has(attId)) {
        excludedCounts.duplicate++;
        continue;
      }

      const attInst = typeof a.instrumentId === 'string' ? a.instrumentId.trim().toLowerCase() : '';
      if (!validInst || attInst !== instrumentId) {
        excludedCounts.wrongInstrument++;
        continue;
      }

      const parsedMs = (typeof a.recordedAt === 'string' || typeof a.recordedAt === 'number')
        ? Date.parse(a.recordedAt)
        : Number.NaN;
      if (!Number.isFinite(parsedMs)) {
        excludedCounts.invalidTimestamp++;
        continue;
      }
      if (parsedMs > nowMs + M4_CONFIG.maxClockSkewMs) {
        excludedCounts.futureTimestamp++;
        clockSkewWarnings.push({ attemptId: attId, recordedAt: a.recordedAt, reason: 'future_timestamp_excluded' });
        continue;
      }
      const clampedMs = parsedMs > nowMs ? nowMs : parsedMs;
      if (parsedMs > nowMs) {
        clockSkewWarnings.push({ attemptId: attId, recordedAt: a.recordedAt, reason: 'minor_clock_skew_clamped' });
      }

      seenAttemptIds.add(attId);

      // Filter dimensions strictly against this instrument's canonical blueprint
      const rawDims = Array.isArray(a.dimensions) ? a.dimensions : [];
      const canonicalDims = Array.from(new Set(
        rawDims.filter((d) => typeof d === 'string' && validDimIds.has(d))
      ));

      const normalized = {
        attemptId: attId,
        sessionId: typeof a.sessionId === 'string' ? a.sessionId : null,
        instrumentId,
        taskId: typeof a.taskId === 'string' ? a.taskId : null,
        competencyBundleId: typeof a.competencyBundleId === 'string' ? a.competencyBundleId : (typeof a.taskId === 'string' ? a.taskId : null),
        dimensions: canonicalDims,
        rubricId: typeof a.rubricId === 'string' ? a.rubricId : null,
        rubricPassScore: (typeof a.rubricPassScore === 'number' && Number.isFinite(a.rubricPassScore)) ? a.rubricPassScore : null,
        evidenceClass: typeof a.evidenceClass === 'string' ? a.evidenceClass : 'unassessable',
        confidence: typeof a.confidence === 'string' ? a.confidence : 'unassessable',
        score: (typeof a.score === 'number' && Number.isFinite(a.score)) ? a.score : null,
        qualifiesAsIndependentDemo: Boolean(
          contracts &&
          typeof contracts.deriveTrustedAttemptQualification === 'function' &&
          contracts.deriveTrustedAttemptQualification(a, { expectedInstrumentId: instrumentId }).qualifies === true
        ),
        musicalOutcome: typeof a.musicalOutcome === 'string' ? a.musicalOutcome : null,
        metrics: (a.metrics && typeof a.metrics === 'object') ? Object.assign({}, a.metrics) : {},
        recordedAt: a.recordedAt,
        recordedMs: clampedMs,
        localDateKey: toLocalDateKey(new Date(clampedMs))
      };

      validAttempts.push(normalized);

      // Evaluate reliability for weakness / adaptation scoring
      if (normalized.evidenceClass === 'self_check') {
        excludedCounts.selfCheck++;
        continue;
      }
      if (normalized.evidenceClass === 'unassessable' || normalized.confidence === 'unassessable') {
        excludedCounts.unassessable++;
        continue;
      }
      if (normalized.confidence !== 'medium' && normalized.confidence !== 'high') {
        excludedCounts.lowConfidence++;
        continue;
      }
      if (isAttemptDisqualifiedBySignalOrAmbiguity(a)) {
        excludedCounts.signalOrAmbiguous++;
        continue;
      }
      if (normalized.score === null || normalized.score < 0 || normalized.score > 100) {
        excludedCounts.invalidScore++;
        continue;
      }
      if (!['audio_independent', 'audio_guided', 'non_audio_task'].includes(normalized.evidenceClass)) {
        excludedCounts.unassessable++;
        continue;
      }

      reliableAttempts.push(normalized);
    }

    // Deterministic chronological sort: recordedMs asc, then attemptId asc
    const byChrono = (a, b) => (a.recordedMs - b.recordedMs) || a.attemptId.localeCompare(b.attemptId);
    validAttempts.sort(byChrono);
    reliableAttempts.sort(byChrono);

    // Defensive read-only snapshot of masteryByBundle (only entries for this instrument)
    const masteryByBundle = {};
    if (rawState && rawState.masteryByBundle && typeof rawState.masteryByBundle === 'object') {
      Object.keys(rawState.masteryByBundle).sort().forEach((bId) => {
        const rec = rawState.masteryByBundle[bId];
        if (!rec || typeof rec !== 'object') return;
        const recInst = typeof rec.instrumentId === 'string' ? rec.instrumentId.trim().toLowerCase() : instrumentId;
        if (recInst === instrumentId) {
          masteryByBundle[bId] = rec;
        }
      });
    }

    const totalExcluded = Object.values(excludedCounts).reduce((acc, n) => acc + n, 0);

    return {
      scopeId,
      instrumentId,
      validInstrument: validInst,
      blueprint,
      todayKey,
      nowMs,
      placement: (rawState && rawState.placement && typeof rawState.placement === 'object') ? rawState.placement : null,
      validAttempts,
      reliableAttempts,
      masteryByBundle,
      excludedCounts,
      totalExcluded,
      clockSkewWarnings
    };
  }

  // =========================================================================
  // M4-02 — WEAK-SPOT & UNDER-PRACTISED DIMENSION IDENTIFICATION
  // =========================================================================

  function resolveDimensionThreshold(dimensionAttempts, instrumentId, syllabusIdx) {
    const contracts = getContracts();
    // Prefer explicit rubricPassScore on the most recent reliable attempts
    for (let i = 0; i < dimensionAttempts.length; i++) {
      const a = dimensionAttempts[i];
      if (typeof a.rubricPassScore === 'number' && Number.isFinite(a.rubricPassScore)) {
        return {
          threshold: a.rubricPassScore,
          rubricId: a.rubricId || null,
          isFormativeOnly: false,
          calibrationStatus: 'provisional_heuristic'
        };
      }
      if (contracts && a.taskId && syllabusIdx && syllabusIdx.byId.has(a.taskId)) {
        const rubric = contracts.resolveTaskRubric(instrumentId, syllabusIdx.byId.get(a.taskId));
        if (rubric && typeof rubric.passScore === 'number') {
          return {
            threshold: rubric.passScore,
            rubricId: rubric.rubricId,
            isFormativeOnly: false,
            calibrationStatus: rubric.calibrationStatus || 'provisional_heuristic'
          };
        }
      }
    }
    return {
      threshold: M4_CONFIG.provisionalFormativeThreshold,
      rubricId: null,
      isFormativeOnly: true,
      calibrationStatus: 'provisional_heuristic_formative'
    };
  }

  function identifyWeakSpots(evidence, syllabus) {
    const ev = evidence || {};
    const instrumentId = ev.instrumentId || 'ukulele';
    const bp = ev.blueprint;
    const syllabusIdx = indexSyllabus(syllabus);

    if (!bp || !Array.isArray(bp.dimensions)) {
      return {
        instrumentId,
        hasSufficientEvidence: false,
        weakSpots: [],
        underPractisedDimensions: [],
        healthyDimensions: [],
        dimensionDiagnostics: {}
      };
    }

    const attemptsByDim = {};
    bp.dimensions.forEach((d) => { attemptsByDim[d.id] = []; });

    const reliable = Array.isArray(ev.reliableAttempts) ? ev.reliableAttempts : [];
    for (let i = 0; i < reliable.length; i++) {
      const a = reliable[i];
      let dims = a.dimensions;
      if ((!dims || dims.length === 0) && a.taskId && syllabusIdx.byId.has(a.taskId)) {
        dims = getDrillDimensions(instrumentId, syllabusIdx.byId.get(a.taskId));
      }
      (dims || []).forEach((dimId) => {
        if (attemptsByDim[dimId]) {
          attemptsByDim[dimId].push(a);
        }
      });
    }

    const weakSpots = [];
    const underPractisedDimensions = [];
    const healthyDimensions = [];
    const dimensionDiagnostics = {};
    let anySufficient = false;

    bp.dimensions.forEach((dimMeta) => {
      const listAsc = attemptsByDim[dimMeta.id] || [];
      const listNewestFirst = listAsc.slice().reverse();
      const recentWindow = listNewestFirst.slice(0, M4_CONFIG.recentWindowSize);
      const scoresNewestFirst = recentWindow.map((a) => a.score);
      const agg = computeRobustRecentScore(scoresNewestFirst);
      const threshInfo = resolveDimensionThreshold(recentWindow, instrumentId, syllabusIdx);

      const hasEnough = recentWindow.length >= M4_CONFIG.minReliableAttemptsForWeakSpot;
      if (hasEnough) anySufficient = true;

      const deficit = (hasEnough && agg.robustScore !== null)
        ? round1(threshInfo.threshold - agg.robustScore)
        : 0;

      const confidence = recentWindow.length >= 3
        ? (recentWindow.every((a) => a.confidence === 'high') ? 'high' : 'medium')
        : (recentWindow.length >= 2 ? 'medium' : 'insufficient');

      // Find most frequent / most recent taskId associated with this dimension
      const recentTaskIds = recentWindow.map((a) => a.taskId).filter(Boolean);
      const diag = {
        dimensionId: dimMeta.id,
        label: dimMeta.label,
        observableViaAudio: Boolean(dimMeta.observableViaAudio),
        weight: Number(dimMeta.weight) || 0,
        reliableAttemptCount: recentWindow.length,
        totalReliableCount: listAsc.length,
        robustScore: agg.robustScore,
        weightedMean: agg.weightedMean,
        medianScore: agg.median,
        targetThreshold: threshInfo.threshold,
        rubricId: threshInfo.rubricId,
        isFormativeOnly: threshInfo.isFormativeOnly,
        calibrationStatus: threshInfo.calibrationStatus,
        deficit,
        confidence,
        recentTaskIds: Array.from(new Set(recentTaskIds)),
        latestRecordedAt: recentWindow.length ? recentWindow[0].recordedAt : null
      };

      dimensionDiagnostics[dimMeta.id] = diag;

      if (hasEnough && agg.robustScore !== null && agg.robustScore < threshInfo.threshold) {
        weakSpots.push(diag);
      } else if (hasEnough && agg.robustScore !== null && agg.robustScore >= threshInfo.threshold) {
        healthyDimensions.push(diag);
      } else if (dimMeta.observableViaAudio && listAsc.length === 0) {
        underPractisedDimensions.push(diag);
      }
    });

    // Deterministic sort & tie-breaker:
    // 1. Higher deficit desc
    // 2. More reliable attempts desc
    // 3. Higher blueprint weight desc
    // 4. Lexicographical dimensionId asc
    weakSpots.sort((a, b) =>
      (b.deficit - a.deficit) ||
      (b.reliableAttemptCount - a.reliableAttemptCount) ||
      (b.weight - a.weight) ||
      a.dimensionId.localeCompare(b.dimensionId)
    );

    underPractisedDimensions.sort((a, b) =>
      (b.weight - a.weight) || a.dimensionId.localeCompare(b.dimensionId)
    );

    return {
      instrumentId,
      hasSufficientEvidence: anySufficient,
      weakSpots,
      underPractisedDimensions,
      healthyDimensions,
      dimensionDiagnostics
    };
  }

  // =========================================================================
  // M4-04 — CONSERVATIVE, ONE-STEP ADAPTIVE DIFFICULTY
  // =========================================================================

  function getTierIndex(tier) {
    const idx = TIER_ORDER.indexOf(String(tier || 'beginner').trim().toLowerCase());
    return idx >= 0 ? idx : 0;
  }

  function hasSupportedTimingEvidence(instrumentId, drill, recentAttempts) {
    const contracts = getContracts();
    if (!contracts || !drill) return { supported: false, sourceBpm: null };
    const spec = contracts.normalizeDrillToTaskSpec(instrumentId, drill);
    if (!spec || typeof spec.bpm !== 'number' || !Number.isFinite(spec.bpm)) {
      return { supported: false, sourceBpm: null };
    }
    if (!spec.durationMetadataAvailable || !Array.isArray(spec.expectedBeatsMs) || spec.expectedBeatsMs.length === 0) {
      return { supported: false, sourceBpm: null };
    }
    const timingDimIds = ['strum_rhythm', 'strum_pick_rhythm', 'onset_timing', 'pluck_onset_timing', 'rhythm_timing', 'rhythm_sustain'];
    const rubricHasTiming = Boolean(spec.rubric && Array.isArray(spec.rubric.dimensions) &&
      spec.rubric.dimensions.some((d) => timingDimIds.includes(d)));
    const attemptsHaveTiming = Array.isArray(recentAttempts) && recentAttempts.some((a) =>
      (a.metrics && (typeof a.metrics.timingScore === 'number' || typeof a.metrics.rhythmScore === 'number')) ||
      (Array.isArray(a.dimensions) && a.dimensions.some((d) => timingDimIds.includes(d)))
    );
    if (!rubricHasTiming && !attemptsHaveTiming) {
      return { supported: false, sourceBpm: null };
    }
    return { supported: true, sourceBpm: spec.bpm };
  }

  /**
   * Computes a conservative, reversible, one-step adaptive difficulty decision.
   * Never mutates verifiedGrade, unlock state, mastery, or retention.
   */
  function computeAdaptiveDifficulty(params) {
    const p = params || {};
    const instrumentId = String(p.instrumentId || 'ukulele').trim().toLowerCase();
    const drill = p.drill || null;
    const contracts = getContracts();
    const syllabus = p.syllabus || null;
    const scorecards = p.scorecards || {};
    const verifiedGrade = Number(p.verifiedGrade) || 1;
    const reliableAttempts = Array.isArray(p.reliableAttempts) ? p.reliableAttempts : [];

    // Filter reliable attempts relevant to this drill or its rubric dimensions
    const targetDims = drill ? getDrillDimensions(instrumentId, drill) : [];
    const relevantAsc = reliableAttempts.filter((a) => {
      if (!a || a.instrumentId !== instrumentId) return false;
      if (drill && a.taskId === drill.id) return true;
      if (targetDims.length && Array.isArray(a.dimensions)) {
        return a.dimensions.some((d) => targetDims.includes(d));
      }
      return false;
    });

    const relevantNewest = relevantAsc.slice().reverse();
    const recentWindow = relevantNewest.slice(0, M4_CONFIG.recentWindowSize);

    const rubric = (contracts && drill) ? contracts.resolveTaskRubric(instrumentId, drill) : null;
    const timingSupport = hasSupportedTimingEvidence(instrumentId, drill, recentWindow);

    const baseDecision = {
      decision: 'hold',
      stepDelta: 0,
      originalDrillId: drill ? drill.id : null,
      finalDrillId: drill ? drill.id : null,
      drillSubstituted: false,
      suggestedDrillId: drill ? drill.id : null,
      suggestedBpm: null,
      sourceBpm: timingSupport.sourceBpm,
      bpmAdjustmentSupported: timingSupport.supported,
      bpmDelta: 0,
      bpmSuppressionReason: null,
      reasonCode: 'insufficient_reliable_evidence',
      reasonText: 'Keeping steady challenge until at least two reliable attempts are recorded.',
      reliableAttemptCount: recentWindow.length,
      robustScore: null,
      rubricId: rubric ? rubric.rubricId : null,
      rubricPassScore: rubric ? rubric.passScore : null,
      isFormativeOnly: !rubric,
      mutatesGradeOrMastery: false
    };

    if (!drill || recentWindow.length < M4_CONFIG.adaptive.minReliableAttempts) {
      return baseDecision;
    }

    if (!rubric || typeof rubric.passScore !== 'number') {
      return Object.assign({}, baseDecision, {
        reasonCode: 'formative_no_rubric_hold',
        reasonText: 'This activity uses formative feedback without a calibrated pass rubric; keeping challenge steady.',
        isFormativeOnly: true
      });
    }

    const agg = computeRobustRecentScore(recentWindow.map((a) => a.score));
    const lastTwo = recentWindow.slice(0, M4_CONFIG.adaptive.consecutiveStreakRequired);
    const stepUpCutoff = Math.min(M4_CONFIG.adaptive.maxStepUpCeiling, rubric.passScore + M4_CONFIG.adaptive.stepUpMarginAboveRubric);
    const stepDownCutoff = Math.max(M4_CONFIG.adaptive.minStepDownFloor, rubric.passScore - M4_CONFIG.adaptive.stepDownMarginBelowRubric);

    const allHigh = lastTwo.every((a) => a.score >= stepUpCutoff) && agg.robustScore >= stepUpCutoff;
    const allLow = lastTwo.every((a) => a.score < stepDownCutoff) && agg.robustScore < stepDownCutoff;

    let decision = 'hold';
    let stepDelta = 0;
    let reasonCode = 'steady_within_target_band';
    let reasonText = `Recent reliable score (${agg.robustScore}%) is in the productive practice band around ${rubric.passScore}%; keeping challenge steady.`;

    if (allHigh) {
      decision = 'step_up';
      stepDelta = 1;
      reasonCode = 'repeated_high_reliable_performance';
      reasonText = `Your last ${lastTwo.length} reliable runs averaged ${agg.robustScore}% (well above ${rubric.passScore}%), so we suggest one gentle step up.`;
    } else if (allLow) {
      decision = 'step_down';
      stepDelta = -1;
      reasonCode = 'repeated_low_reliable_performance';
      reasonText = `Your last ${lastTwo.length} reliable runs averaged ${agg.robustScore}% (below ${rubric.passScore}%), so we suggest easing challenge by one step.`;
    }

    // Resolve optional unlocked sibling drill one tier up/down BEFORE BPM calculation (C-01)
    let suggestedDrillId = drill.id;
    let finalDrill = drill;
    let drillSubstituted = false;
    if (syllabus && stepDelta !== 0) {
      const idx = indexSyllabus(syllabus);
      const currentTierIdx = getTierIndex(drill.tier);
      const targetTierIdx = Math.max(0, Math.min(TIER_ORDER.length - 1, currentTierIdx + stepDelta));
      if (targetTierIdx !== currentTierIdx) {
        const currentPane = drill.paneKey || (idx.byId.get(drill.id) && idx.byId.get(drill.id).paneKey) || null;
        const candidates = idx.allDrills.filter((d) =>
          d.id !== drill.id &&
          (!currentPane || d.paneKey === currentPane) &&
          getTierIndex(d.tier) === targetTierIdx &&
          isDrillUnlockedSafe(d.id, syllabus, scorecards, verifiedGrade)
        ).sort((a, b) => (idx.orderByDrillId.get(a.id) ?? 9999) - (idx.orderByDrillId.get(b.id) ?? 9999) || a.id.localeCompare(b.id));
        if (candidates.length > 0) {
          suggestedDrillId = candidates[0].id;
          finalDrill = candidates[0];
          drillSubstituted = true;
        }
      }
    }

    // C-01 guardrail: Never carry the original drill's BPM adjustment onto a substituted sibling drill.
    // When substituting an unlocked sibling tier, suppress BPM override so the sibling uses its own authoritative BPM.
    const finalTimingSupport = drillSubstituted
      ? hasSupportedTimingEvidence(instrumentId, finalDrill, recentWindow)
      : timingSupport;

    let suggestedBpm = null;
    let bpmDelta = 0;
    let bpmAdjustmentSupported = false;
    let bpmSuppressionReason = null;

    if (drillSubstituted) {
      suggestedBpm = null;
      bpmDelta = 0;
      bpmAdjustmentSupported = false;
      bpmSuppressionReason = 'sibling_tier_substitution_uses_target_bpm';
    } else if (finalTimingSupport.supported && finalTimingSupport.sourceBpm !== null && stepDelta !== 0) {
      const rawNext = Math.round(finalTimingSupport.sourceBpm * (1 + stepDelta * M4_CONFIG.adaptive.bpmStepRatio));
      const minBpm = Math.max(M4_CONFIG.adaptive.bpmAbsoluteMin, Math.round(finalTimingSupport.sourceBpm * M4_CONFIG.adaptive.bpmMinMultiplier));
      const maxBpm = Math.min(M4_CONFIG.adaptive.bpmAbsoluteMax, Math.round(finalTimingSupport.sourceBpm * M4_CONFIG.adaptive.bpmMaxMultiplier));
      suggestedBpm = Math.max(minBpm, Math.min(maxBpm, rawNext));
      bpmDelta = suggestedBpm - finalTimingSupport.sourceBpm;
      bpmAdjustmentSupported = true;
    }

    return {
      decision,
      stepDelta,
      originalDrillId: drill.id,
      finalDrillId: suggestedDrillId,
      drillSubstituted,
      suggestedDrillId,
      suggestedBpm,
      sourceBpm: finalTimingSupport.sourceBpm,
      bpmAdjustmentSupported,
      bpmDelta,
      bpmSuppressionReason,
      reasonCode,
      reasonText,
      reliableAttemptCount: recentWindow.length,
      robustScore: agg.robustScore,
      rubricId: rubric.rubricId,
      rubricPassScore: rubric.passScore,
      isFormativeOnly: false,
      mutatesGradeOrMastery: false
    };
  }

  // =========================================================================
  // M4-05 — DETERMINISTIC, LOCAL-DATE-SAFE, READ-ONLY REVISION SCHEDULING
  // =========================================================================

  /**
   * Computes deterministic revision due dates purely from M3 evidence + masteryByBundle.
   * NEVER mutates M3 masteryByBundle, qualifyingIndependentDemos, or retentionChecks.
   */
  function computeRevisionSchedule(evidence, syllabus, opts) {
    const ev = evidence || {};
    const options = opts || {};
    const nowDate = parseNowDate(options.now || ev.nowMs);
    const todayKey = toLocalDateKey(nowDate);
    const engine = getAssessmentEngine();
    const syllabusIdx = indexSyllabus(syllabus);
    const scorecards = options.scorecards || {};
    const verifiedGrade = Number(options.verifiedGrade) || 1;
    const instrumentId = ev.instrumentId || 'ukulele';

    // Group reliable attempts by competencyBundleId / taskId
    const attemptsByBundle = new Map();
    const reliable = Array.isArray(ev.reliableAttempts) ? ev.reliableAttempts : [];
    reliable.forEach((a) => {
      const key = a.competencyBundleId || a.taskId;
      if (!key) return;
      if (!attemptsByBundle.has(key)) attemptsByBundle.set(key, []);
      attemptsByBundle.get(key).push(a);
    });

    // Collect union of all known bundle keys from masteryByBundle and reliable attempts
    const bundleKeys = new Set([
      ...Object.keys(ev.masteryByBundle || {}),
      ...Array.from(attemptsByBundle.keys())
    ]);

    const items = [];
    const skippedInvalid = [];

    Array.from(bundleKeys).sort().forEach((bundleId) => {
      const masteryRec = (ev.masteryByBundle && ev.masteryByBundle[bundleId]) || null;
      const bundleAttemptsAsc = attemptsByBundle.get(bundleId) || [];
      const bundleAttemptsNewest = bundleAttemptsAsc.slice().reverse();

      // Determine authoritative last valid activity timestamp
      let lastMs = null;
      let lastIso = null;
      let representativeTaskId = bundleAttemptsNewest.length ? bundleAttemptsNewest[0].taskId : null;

      if (bundleAttemptsNewest.length > 0) {
        lastMs = bundleAttemptsNewest[0].recordedMs;
        lastIso = bundleAttemptsNewest[0].recordedAt;
      } else if (masteryRec && masteryRec.lastPractisedAt) {
        const parsed = Date.parse(masteryRec.lastPractisedAt);
        if (!Number.isFinite(parsed)) {
          skippedInvalid.push({ bundleId, reason: 'invalid_mastery_timestamp' });
          return;
        }
        if (parsed > nowDate.getTime() + M4_CONFIG.maxClockSkewMs) {
          skippedInvalid.push({ bundleId, reason: 'future_mastery_timestamp' });
          return;
        }
        lastMs = Math.min(parsed, nowDate.getTime());
        lastIso = masteryRec.lastPractisedAt;
      }

      if (lastMs === null) return;

      // Evaluate current M3 mastery state read-only (NEVER mutating masteryRec)
      let masteryEval = null;
      if (masteryRec && engine && typeof engine.evaluateMasteryState === 'function') {
        masteryEval = engine.evaluateMasteryState(masteryRec, nowDate.toISOString());
      }
      const m3State = (masteryEval && masteryEval.state) || (masteryRec && masteryRec.state) || 'practised';

      // Determine recent robust score if reliable attempts exist
      const agg = computeRobustRecentScore(bundleAttemptsNewest.map((a) => a.score));
      const threshInfo = resolveDimensionThreshold(bundleAttemptsNewest, instrumentId, syllabusIdx);

      // Select deterministic revision interval (1 / 3 / 7 / 14 days)
      let intervalDays = M4_CONFIG.revisionIntervalsDays.practised;
      let intervalReason = 'practised_reinforcement_3d';
      if (m3State === 'needs_review' || (agg.robustScore !== null && agg.robustScore < threshInfo.threshold)) {
        intervalDays = M4_CONFIG.revisionIntervalsDays.needsReview;
        intervalReason = 'needs_review_short_interval_1d';
      } else if (m3State === 'retention_confirmed') {
        intervalDays = M4_CONFIG.revisionIntervalsDays.retentionConfirmed;
        intervalReason = 'retention_confirmed_maintenance_14d';
      } else if (m3State === 'mastery_confirmed' || m3State === 'retention_pending') {
        intervalDays = M4_CONFIG.revisionIntervalsDays.masteryConfirmed;
        intervalReason = 'mastery_confirmed_spacing_7d';
      }

      const lastLocalDateKey = toLocalDateKey(new Date(lastMs));
      const dueDateKey = addLocalCalendarDays(lastLocalDateKey, intervalDays);
      if (!dueDateKey) return;

      const overdueDays = diffLocalCalendarDays(dueDateKey, todayKey);
      const isDue = overdueDays >= 0;

      // Resolve a compatible unlocked drill from syllabus for launching revision
      let launchDrill = (representativeTaskId && syllabusIdx.byId.has(representativeTaskId))
        ? syllabusIdx.byId.get(representativeTaskId)
        : (syllabusIdx.byId.has(bundleId) ? syllabusIdx.byId.get(bundleId) : null);

      if (launchDrill && syllabus && !isDrillUnlockedSafe(launchDrill.id, syllabus, scorecards, verifiedGrade)) {
        launchDrill = null;
      }

      // If no direct unlocked drill, try matching by rubricId or dimensions
      if (!launchDrill && syllabus && syllabusIdx.allDrills.length) {
        const targetDims = bundleAttemptsNewest.length ? bundleAttemptsNewest[0].dimensions : [];
        const fallbackDrill = syllabusIdx.allDrills.find((d) =>
          isDrillUnlockedSafe(d.id, syllabus, scorecards, verifiedGrade) &&
          (d.id === representativeTaskId || (targetDims.length && getDrillDimensions(instrumentId, d).some((dim) => targetDims.includes(dim))))
        );
        launchDrill = fallbackDrill || null;
      }

      const curriculumOrder = launchDrill && syllabusIdx.orderByDrillId.has(launchDrill.id)
        ? syllabusIdx.orderByDrillId.get(launchDrill.id)
        : 9999;

      items.push({
        bundleId,
        instrumentId,
        taskId: launchDrill ? launchDrill.id : representativeTaskId,
        drill: launchDrill || null,
        m3MasteryState: m3State,
        intervalDays,
        intervalReason,
        lastPractisedAt: lastIso,
        lastLocalDateKey,
        dueDateKey,
        todayKey,
        isDue,
        overdueDays,
        robustScore: agg.robustScore,
        reliableAttemptCount: bundleAttemptsNewest.length,
        curriculumOrder,
        awardsMasteryOrRetention: false
      });
    });

    // Deterministic sort: due first, higher overdueDays desc, lower robustScore asc, curriculumOrder asc, bundleId asc
    items.sort((a, b) =>
      (Number(b.isDue) - Number(a.isDue)) ||
      (b.overdueDays - a.overdueDays) ||
      ((a.robustScore ?? 101) - (b.robustScore ?? 101)) ||
      (a.curriculumOrder - b.curriculumOrder) ||
      a.bundleId.localeCompare(b.bundleId)
    );

    return {
      instrumentId,
      todayKey,
      dueItems: items.filter((it) => it.isDue),
      upcomingItems: items.filter((it) => !it.isDue),
      allItems: items,
      skippedInvalid,
      clockSkewWarnings: ev.clockSkewWarnings || []
    };
  }

  // =========================================================================
  // M4-06 — METADATA-GROUNDED SONG-TO-SKILL LINKS
  // =========================================================================

  /**
   * Matches songs to a target drill/skill ONLY when actual song metadata and active
   * instrument task metadata support a defensible link.
   * Never infers melody, bassline, fingering, breath technique, or articulation from chord metadata.
   */
  function matchSongsToSkills(params) {
    const p = params || {};
    const instrumentId = String(p.instrumentId || 'ukulele').trim().toLowerCase();
    const drill = p.drill || null;
    const songs = Array.isArray(p.songs) ? p.songs : [];
    const contracts = getContracts();

    if (!contracts || !drill || songs.length === 0) {
      return {
        supported: false,
        instrumentId,
        reasonCode: songs.length === 0 ? 'no_songs_available' : 'no_target_drill',
        reasonText: songs.length === 0
          ? 'No song metadata is loaded right now for a song-to-skill link.'
          : 'No target drill is selected for song-to-skill matching.',
        matches: [],
        nonClaim: 'Song links require explicit song metadata matching the active instrument task.'
      };
    }

    const spec = contracts.normalizeDrillToTaskSpec(instrumentId, drill);
    const taskType = spec ? spec.taskType : null;

    // 1. Bass: songs in QCoach packs only carry chord charts, NOT bassline note/tab sequences.
    // Never invent a bassline or fingering link from chord metadata alone!
    if (instrumentId === 'bass') {
      return {
        supported: false,
        instrumentId,
        reasonCode: 'unsupported_instrument_song_metadata',
        reasonText: 'Song packs currently store chord charts rather than bassline notation, so no instrument-specific bassline skill link is claimed.',
        matches: [],
        nonClaim: 'Chord metadata alone cannot verify bassline patterns, plucking technique, or low-string fingering.'
      };
    }

    // 2. Monophonic / melody / scale tasks on ANY instrument (including Harmonica single-note):
    // Chord-only song metadata does NOT contain melody note sequences.
    if (taskType === 'melody_sequence' || taskType === 'monophonic_note' || taskType === 'melody') {
      return {
        supported: false,
        instrumentId,
        reasonCode: 'no_melody_metadata_in_song',
        reasonText: 'Song packs store chord progressions rather than note-by-note melodies, so no melody or scale skill link is claimed.',
        matches: [],
        nonClaim: instrumentId === 'harmonica'
          ? 'Chord metadata alone cannot imply harmonica melody notes, hole selection, or blow/draw phrasing.'
          : 'Chord metadata alone cannot imply single-note melody lines or fingering.'
      };
    }

    // 3. Polyphonic chord tasks (Ukulele, Guitar, Piano, Harmonium, and native Harmonica chord drills)
    const instVocab = (contracts.INSTRUMENT_CHORD_VOCABULARIES && contracts.INSTRUMENT_CHORD_VOCABULARIES[instrumentId]) || [];
    if (!instVocab.length) {
      return {
        supported: false,
        instrumentId,
        reasonCode: 'unsupported_instrument_song_metadata',
        reasonText: `No supported chord vocabulary link is available for ${instrumentId}.`,
        matches: [],
        nonClaim: 'Skill links are only created when instrument chord metadata is explicitly supported.'
      };
    }

    const rawDrillChords = Array.isArray(spec.expectedChords) && spec.expectedChords.length
      ? spec.expectedChords
      : (Array.isArray(drill.chords) ? drill.chords : []);

    const drillCanonChords = Array.from(new Set(
      rawDrillChords
        .map((c) => contracts.canonicalizeChordSymbol(c))
        .filter((c) => c && instVocab.includes(c))
    ));

    if (drillCanonChords.length === 0) {
      return {
        supported: false,
        instrumentId,
        reasonCode: 'no_supported_drill_chords',
        reasonText: 'This drill has no supported chord vocabulary metadata to match against songs.',
        matches: [],
        nonClaim: 'No song link is invented when chord metadata is absent.'
      };
    }

    const drillMeter = spec.meter || null;
    const drillBpm = spec.bpm || null;
    const minSharedRequired = drillCanonChords.length === 1 ? 1 : 2;
    const matches = [];

    for (let i = 0; i < songs.length; i++) {
      const song = songs[i];
      if (!song || typeof song !== 'object' || !song.id) continue;
      const meta = (song.musicalMeta && typeof song.musicalMeta === 'object') ? song.musicalMeta : {};
      const songRawChords = Array.isArray(meta.chords) ? meta.chords : [];
      if (songRawChords.length === 0) continue;

      const songCanonChords = Array.from(new Set(
        songRawChords
          .map((c) => contracts.canonicalizeChordSymbol(c))
          .filter((c) => c && instVocab.includes(c))
      ));
      if (songCanonChords.length === 0) continue;

      const sharedChords = drillCanonChords.filter((c) => songCanonChords.includes(c));
      if (sharedChords.length < minSharedRequired) continue;

      const overlapRatio = round1((sharedChords.length / drillCanonChords.length) * 100) / 100;
      if (overlapRatio < 0.5) continue;

      const songMeter = typeof meta.meter === 'string' ? meta.meter.trim() : null;
      const meterMatch = Boolean(drillMeter && songMeter && drillMeter === songMeter);
      const songBpm = (typeof meta.bpm === 'number' && Number.isFinite(meta.bpm)) ? meta.bpm : null;
      const bpmDiff = (drillBpm !== null && songBpm !== null) ? Math.abs(drillBpm - songBpm) : 999;

      const chordListText = sharedChords.join(', ');
      const meterText = meterMatch ? ` and ${songMeter} meter` : '';
      const nonClaim = instrumentId === 'harmonica'
        ? 'Matched on native harmonica chord vocabulary only; does not verify melody, hole selection, or breath embouchure.'
        : 'Matched on shared chord vocabulary only; does not verify fingering, melody, or physical technique.';

      matches.push({
        songId: song.id,
        title: song.title || song.id,
        category: song.category || null,
        key: meta.key || null,
        meter: songMeter,
        bpm: songBpm,
        matchedChords: sharedChords,
        overlapRatio,
        meterMatch,
        bpmDiff,
        reasonCode: 'shared_chord_vocabulary',
        reasonText: `Shares ${sharedChords.length} target chord${sharedChords.length > 1 ? 's' : ''} (${chordListText})${meterText} with "${drill.title || drill.id}".`,
        nonClaim
      });
    }

    if (matches.length === 0) {
      return {
        supported: false,
        instrumentId,
        reasonCode: 'no_defensible_song_overlap',
        reasonText: `No loaded song shares enough verified chord vocabulary with "${drill.title || drill.id}".`,
        matches: [],
        nonClaim: 'Returning no skill link rather than guessing from unrelated song metadata.'
      };
    }

    // Deterministic ranking: higher overlapRatio, more matchedChords, meterMatch, closer BPM, songId asc
    matches.sort((a, b) =>
      (b.overlapRatio - a.overlapRatio) ||
      (b.matchedChords.length - a.matchedChords.length) ||
      (Number(b.meterMatch) - Number(a.meterMatch)) ||
      (a.bpmDiff - b.bpmDiff) ||
      a.songId.localeCompare(b.songId)
    );

    return {
      supported: true,
      instrumentId,
      reasonCode: 'shared_chord_vocabulary',
      reasonText: matches[0].reasonText,
      matches: matches.slice(0, 3),
      bestMatch: matches[0],
      nonClaim: matches[0].nonClaim
    };
  }

  // =========================================================================
  // M4-03 / M4-07 / M4-08 — EXPLAINABLE PERSONALISED PRACTICE PLAN BUILDER
  // =========================================================================

  function selectUnlockedDrillForDimension(instrumentId, dimensionId, syllabus, scorecards, verifiedGrade, preferredTaskIds) {
    const idx = indexSyllabus(syllabus);
    if (!idx.allDrills.length) return null;

    const unlocked = idx.allDrills.filter((d) => isDrillUnlockedSafe(d.id, syllabus, scorecards, verifiedGrade));
    if (!unlocked.length) return null;

    // 1. Prefer an unlocked drill that was recently attempted on this dimension
    const prefList = Array.isArray(preferredTaskIds) ? preferredTaskIds : [];
    for (let i = 0; i < prefList.length; i++) {
      const hit = unlocked.find((d) => d.id === prefList[i]);
      if (hit) return hit;
    }

    // 2. Otherwise find unlocked drills targeting this dimension, sorted by curriculum order then ID
    const dimMatches = unlocked.filter((d) => getDrillDimensions(instrumentId, d).includes(dimensionId));
    if (dimMatches.length) {
      dimMatches.sort((a, b) =>
        (idx.orderByDrillId.get(a.id) ?? 9999) - (idx.orderByDrillId.get(b.id) ?? 9999) ||
        a.id.localeCompare(b.id)
      );
      return dimMatches[0];
    }

    return null;
  }

  function buildPersonalisedPracticePlan(params) {
    const p = params || {};
    const nowDate = parseNowDate(p.now);
    const todayKey = toLocalDateKey(nowDate);
    const syllabus = p.syllabus || null;
    const scorecards = (p.scorecards && typeof p.scorecards === 'object') ? p.scorecards : {};
    const verifiedGrade = Number(p.verifiedGrade) || 1;
    const songs = Array.isArray(p.songs) ? p.songs : [];

    // 1. Ingest M3 evidence read-only
    const evidence = ingestAssessmentEvidence({
      instrumentId: p.instrumentId,
      user: p.user,
      scopeId: p.scopeId,
      storage: p.storage,
      registry: p.registry,
      assessmentState: p.assessmentState,
      now: nowDate
    });

    const instrumentId = evidence.instrumentId;
    const syllabusIdx = indexSyllabus(syllabus);
    const dash = getDashboard();

    // 2. Weak-spot diagnosis
    const diagnosis = identifyWeakSpots(evidence, syllabus);

    // 3. Revision schedule (read-only)
    const revisionSchedule = computeRevisionSchedule(evidence, syllabus, {
      now: nowDate,
      scorecards,
      verifiedGrade
    });

    // 4. Next eligible Guided Path step (preserves M2/M3 deterministic curriculum navigation)
    const nextGuided = (dash && typeof dash.findNextEligibleGuidedStep === 'function' && syllabus)
      ? dash.findNextEligibleGuidedStep(syllabus, scorecards, verifiedGrade)
      : null;
    const nextGuidedDrill = (nextGuided && nextGuided.step && nextGuided.step.drill)
      ? nextGuided.step.drill
      : (syllabusIdx.allDrills.find((d) => isDrillUnlockedSafe(d.id, syllabus, scorecards, verifiedGrade)) || null);

    // ----- BLOCK 1: WARM-UP (2 min) -----
    const warmDrill = syllabusIdx.warmups.find((w) => w.id === 'drill-wu-spider') || syllabusIdx.warmups[0] || nextGuidedDrill;
    const warmDims = warmDrill ? getDrillDimensions(instrumentId, warmDrill) : [];
    const warmupBlock = {
      blockKey: 'warmup',
      tag: '2 MIN · WARM-UP',
      durationMin: M4_CONFIG.planAllocationMinutes.warmup,
      activityType: 'drill',
      activityId: warmDrill ? warmDrill.id : null,
      completionTargetId: warmDrill ? warmDrill.id : null,
      title: warmDrill ? warmDrill.title : 'Instrument Warm-Up',
      instrumentId,
      targetDimensions: warmDims,
      reasonCode: 'instrument_warmup_prep',
      reasonText: warmDrill
        ? `Quick ${evidence.blueprint ? evidence.blueprint.displayName : instrumentId} warm-up to settle posture, tone, and pulse before focused practice.`
        : 'Warm-up drill unavailable while syllabus is loading.',
      evidenceSummary: {
        reliableAttemptCount: evidence.reliableAttempts.length,
        robustScore: null,
        targetThreshold: null,
        calibrationStatus: 'formative_warmup',
        excludedCount: evidence.totalExcluded
      },
      confidence: 'high',
      difficultyDecision: null,
      revisionDueAt: null,
      songId: null,
      songSkillLink: null,
      drill: warmDrill || null,
      isLocked: false,
      isFallback: !warmDrill
    };

    // ----- BLOCK 2: TARGETED FOCUS (3 min) -----
    let focusDrill = null;
    let focusDims = [];
    let focusReasonCode = 'sparse_evidence_curriculum_next';
    let focusReasonText = 'Building your practice profile — starting with your next eligible Guided Path step until at least 2 reliable runs are recorded.';
    let focusConfidence = 'insufficient';
    let focusEvidenceSummary = {
      reliableAttemptCount: evidence.reliableAttempts.length,
      robustScore: null,
      targetThreshold: null,
      calibrationStatus: 'provisional_heuristic',
      excludedCount: evidence.totalExcluded
    };
    let focusIsFallback = true;

    if (diagnosis.weakSpots.length > 0) {
      const topWeak = diagnosis.weakSpots[0];
      const candidate = selectUnlockedDrillForDimension(
        instrumentId,
        topWeak.dimensionId,
        syllabus,
        scorecards,
        verifiedGrade,
        topWeak.recentTaskIds
      );
      if (candidate) {
        focusDrill = candidate;
        focusDims = [topWeak.dimensionId];
        focusReasonCode = 'weak_spot_dimension_focus';
        focusReasonText = `${topWeak.label} averaged ${topWeak.robustScore}% across ${topWeak.reliableAttemptCount} recent reliable runs (target ${topWeak.targetThreshold}%).`;
        focusConfidence = topWeak.confidence;
        focusEvidenceSummary = {
          reliableAttemptCount: topWeak.reliableAttemptCount,
          robustScore: topWeak.robustScore,
          targetThreshold: topWeak.targetThreshold,
          calibrationStatus: topWeak.calibrationStatus,
          excludedCount: evidence.totalExcluded
        };
        focusIsFallback = false;
      }
    }

    if (!focusDrill) {
      focusDrill = nextGuidedDrill;
      focusDims = focusDrill ? getDrillDimensions(instrumentId, focusDrill) : [];
      if (diagnosis.hasSufficientEvidence && diagnosis.weakSpots.length === 0) {
        focusReasonCode = 'healthy_progress_curriculum_next';
        focusReasonText = 'Your recent reliable dimensions are on track — advancing to your next eligible Guided Path step.';
        focusConfidence = 'medium';
        focusIsFallback = false;
      } else {
        focusReasonCode = 'sparse_evidence_curriculum_next';
        focusReasonText = evidence.totalExcluded > 0 && evidence.reliableAttempts.length < 2
          ? 'Building your practice profile — earlier checks were low-confidence or self-checks, so we continue with your next Guided Path lesson.'
          : 'Building your practice profile — complete 2 reliable runs to unlock tailored weak-spot focus; starting with your next Guided Path lesson.';
        focusConfidence = 'insufficient';
        focusIsFallback = true;
      }
    }

    // Adaptive difficulty check for Focus block
    const focusAdaptive = focusDrill
      ? computeAdaptiveDifficulty({
          instrumentId,
          drill: focusDrill,
          syllabus,
          scorecards,
          verifiedGrade,
          reliableAttempts: evidence.reliableAttempts
        })
      : null;

    let finalFocusAdaptive = focusAdaptive;
    if (focusAdaptive && focusAdaptive.suggestedDrillId && focusAdaptive.suggestedDrillId !== (focusDrill && focusDrill.id)) {
      const adaptedDrill = syllabusIdx.byId.get(focusAdaptive.suggestedDrillId);
      if (adaptedDrill && isDrillUnlockedSafe(adaptedDrill.id, syllabus, scorecards, verifiedGrade)) {
        focusDrill = adaptedDrill;
        if (focusAdaptive.suggestedBpm !== null || focusAdaptive.bpmAdjustmentSupported) {
          finalFocusAdaptive = Object.assign({}, focusAdaptive, {
            finalDrillId: adaptedDrill.id,
            drillSubstituted: true,
            suggestedBpm: null,
            bpmDelta: 0,
            bpmAdjustmentSupported: false,
            sourceBpm: typeof adaptedDrill.bpm === 'number' ? adaptedDrill.bpm : null,
            bpmSuppressionReason: 'sibling_tier_substitution_uses_target_bpm'
          });
        }
      }
    }

    const focusBlock = {
      blockKey: 'focus',
      tag: focusReasonCode === 'weak_spot_dimension_focus' ? '3 MIN · WEAK-SPOT FOCUS' : '3 MIN · GUIDED FOCUS',
      durationMin: M4_CONFIG.planAllocationMinutes.focus,
      activityType: 'drill',
      activityId: focusDrill ? focusDrill.id : null,
      completionTargetId: focusDrill ? focusDrill.id : null,
      title: focusDrill ? focusDrill.title : 'Next Guided Step',
      instrumentId,
      targetDimensions: focusDims,
      reasonCode: focusReasonCode,
      reasonText: focusReasonText,
      evidenceSummary: focusEvidenceSummary,
      confidence: focusConfidence,
      difficultyDecision: finalFocusAdaptive,
      revisionDueAt: null,
      songId: null,
      songSkillLink: null,
      drill: focusDrill || null,
      isLocked: false,
      isFallback: focusIsFallback
    };

    // ----- BLOCK 3: REVISION SCHEDULING (2 min) -----
    const dueItem = revisionSchedule.dueItems.find((it) => it.drill) || null;
    let revDrill = dueItem ? dueItem.drill : null;
    let revReasonCode = 'no_revision_due_reinforcement';
    let revReasonText = 'No revision is due today — quick reinforcement on an unlocked foundation drill.';
    let revDueAt = null;
    let revConfidence = 'insufficient';
    let revEvidenceSummary = {
      reliableAttemptCount: 0,
      robustScore: null,
      targetThreshold: null,
      calibrationStatus: 'provisional_heuristic',
      excludedCount: evidence.totalExcluded
    };
    let revIsFallback = true;

    if (dueItem && revDrill) {
      revReasonCode = 'revision_due';
      revDueAt = dueItem.dueDateKey;
      const overdueLabel = dueItem.overdueDays === 0
        ? 'due today'
        : `overdue by ${dueItem.overdueDays} day${dueItem.overdueDays > 1 ? 's' : ''}`;
      revReasonText = `Scheduled ${dueItem.intervalDays}-day review (${overdueLabel}; last practised ${dueItem.lastLocalDateKey}). Practice prompt only — does not alter M3 mastery.`;
      revConfidence = dueItem.reliableAttemptCount >= 2 ? 'medium' : 'low';
      revEvidenceSummary = {
        reliableAttemptCount: dueItem.reliableAttemptCount,
        robustScore: dueItem.robustScore,
        targetThreshold: null,
        calibrationStatus: 'provisional_heuristic',
        excludedCount: evidence.totalExcluded
      };
      revIsFallback = false;
    } else {
      // Choose a distinct unlocked reinforcement drill (never locked)
      const unlockedAlt = syllabusIdx.allDrills.find((d) =>
        d.id !== (focusDrill && focusDrill.id) &&
        d.id !== (warmDrill && warmDrill.id) &&
        isDrillUnlockedSafe(d.id, syllabus, scorecards, verifiedGrade)
      );
      revDrill = unlockedAlt || focusDrill || warmDrill;
      if (revisionSchedule.upcomingItems.length > 0) {
        const nextUp = revisionSchedule.upcomingItems[0];
        revDueAt = nextUp.dueDateKey;
        revReasonText = `No revision is due today (next scheduled review: ${nextUp.dueDateKey}). Light unlocked reinforcement instead.`;
      }
    }

    const revDims = revDrill ? getDrillDimensions(instrumentId, revDrill) : [];
    const revisionBlock = {
      blockKey: 'revision',
      tag: revReasonCode === 'revision_due' ? '2 MIN · DUE REVISION' : '2 MIN · REINFORCEMENT',
      durationMin: M4_CONFIG.planAllocationMinutes.revision,
      activityType: 'drill',
      activityId: revDrill ? revDrill.id : null,
      completionTargetId: revDrill ? revDrill.id : null,
      title: revDrill ? revDrill.title : 'Foundation Review',
      instrumentId,
      targetDimensions: revDims,
      reasonCode: revReasonCode,
      reasonText: revReasonText,
      evidenceSummary: revEvidenceSummary,
      confidence: revConfidence,
      difficultyDecision: null,
      revisionDueAt: revDueAt,
      songId: null,
      songSkillLink: null,
      drill: revDrill || null,
      isLocked: false,
      isFallback: revIsFallback
    };

    // ----- BLOCK 4: SONG-TO-SKILL APPLICATION (3 min) -----
    const songLinkResult = matchSongsToSkills({
      instrumentId,
      drill: focusDrill || nextGuidedDrill,
      songs
    });

    let songBlock;
    if (songLinkResult.supported && songLinkResult.bestMatch) {
      const bm = songLinkResult.bestMatch;
      songBlock = {
        blockKey: 'song',
        tag: '3 MIN · SONG-SKILL LINK',
        durationMin: M4_CONFIG.planAllocationMinutes.song,
        activityType: 'song',
        activityId: bm.songId,
        completionTargetId: `song:${bm.songId}`,
        title: bm.title,
        instrumentId,
        targetDimensions: focusDims,
        reasonCode: bm.reasonCode,
        reasonText: `${bm.reasonText} (${bm.nonClaim})`,
        evidenceSummary: {
          reliableAttemptCount: evidence.reliableAttempts.length,
          robustScore: null,
          targetThreshold: null,
          calibrationStatus: 'metadata_matched',
          excludedCount: evidence.totalExcluded,
          matchedChords: bm.matchedChords,
          overlapRatio: bm.overlapRatio,
          meterMatch: bm.meterMatch
        },
        confidence: 'medium',
        difficultyDecision: null,
        revisionDueAt: null,
        songId: bm.songId,
        songSkillLink: songLinkResult,
        drill: null,
        isLocked: false,
        isFallback: false
      };
    } else {
      // Honest general-application fallback: never invent a false skill link!
      const generalSong = songs.length > 0 ? songs[0] : null;
      const fallbackMile = syllabusIdx.allDrills.find((d) =>
        d.paneKey === 'songs' && isDrillUnlockedSafe(d.id, syllabus, scorecards, verifiedGrade)
      ) || nextGuidedDrill || warmDrill;

      if (generalSong && !fallbackMile) {
        songBlock = {
          blockKey: 'song',
          tag: '3 MIN · GENERAL SONG PLAY',
          durationMin: M4_CONFIG.planAllocationMinutes.song,
          activityType: 'song',
          activityId: generalSong.id,
          completionTargetId: `song:${generalSong.id}`,
          title: generalSong.title || 'Songbook Play-Along',
          instrumentId,
          targetDimensions: [],
          reasonCode: songLinkResult.reasonCode || 'general_musical_application',
          reasonText: `${songLinkResult.reasonText} Offered for general musical enjoyment — no specific skill link claimed.`,
          evidenceSummary: {
            reliableAttemptCount: evidence.reliableAttempts.length,
            robustScore: null,
            targetThreshold: null,
            calibrationStatus: 'general_application_unlinked',
            excludedCount: evidence.totalExcluded
          },
          confidence: 'insufficient',
          difficultyDecision: null,
          revisionDueAt: null,
          songId: generalSong.id,
          songSkillLink: songLinkResult,
          drill: null,
          isLocked: false,
          isFallback: true
        };
      } else {
        songBlock = {
          blockKey: 'song',
          tag: '3 MIN · GENERAL APPLICATION',
          durationMin: M4_CONFIG.planAllocationMinutes.song,
          activityType: 'drill',
          activityId: fallbackMile ? fallbackMile.id : null,
          completionTargetId: fallbackMile ? fallbackMile.id : null,
          title: fallbackMile ? fallbackMile.title : 'Musical Application',
          instrumentId,
          targetDimensions: fallbackMile ? getDrillDimensions(instrumentId, fallbackMile) : [],
          reasonCode: songLinkResult.reasonCode || 'general_musical_application',
          reasonText: `${songLinkResult.reasonText} Using an unlocked curriculum exercise for general musical application.`,
          evidenceSummary: {
            reliableAttemptCount: evidence.reliableAttempts.length,
            robustScore: null,
            targetThreshold: null,
            calibrationStatus: 'general_application_unlinked',
            excludedCount: evidence.totalExcluded
          },
          confidence: 'insufficient',
          difficultyDecision: null,
          revisionDueAt: null,
          songId: null,
          songSkillLink: songLinkResult,
          drill: fallbackMile || null,
          isLocked: false,
          isFallback: true
        };
      }
    }

    const blocks = [warmupBlock, focusBlock, revisionBlock, songBlock];
    const totalMinutes = blocks.reduce((acc, b) => acc + b.durationMin, 0);

    let summaryText = 'Building your practice profile — complete 2 reliable runs to unlock tailored weak-spot focus and adaptive pacing.';
    if (diagnosis.weakSpots.length > 0) {
      summaryText = `Personalised for ${evidence.blueprint ? evidence.blueprint.displayName : instrumentId}: focusing on ${diagnosis.weakSpots[0].label}${dueItem ? ' with 1 due revision' : ''}.`;
    } else if (dueItem) {
      summaryText = `Personalised for ${evidence.blueprint ? evidence.blueprint.displayName : instrumentId}: ${revisionSchedule.dueItems.length} revision item${revisionSchedule.dueItems.length > 1 ? 's' : ''} due today.`;
    } else if (diagnosis.hasSufficientEvidence) {
      summaryText = `Personalised for ${evidence.blueprint ? evidence.blueprint.displayName : instrumentId}: recent reliable dimensions look steady — continuing your Guided Path.`;
    }

    return {
      engineVersion: M4_CONFIG.engineVersion,
      instrumentId,
      scopeId: evidence.scopeId,
      todayKey,
      totalMinutes,
      summaryText,
      hasSufficientEvidence: diagnosis.hasSufficientEvidence,
      reliableAttemptCount: evidence.reliableAttempts.length,
      excludedEvidenceCount: evidence.totalExcluded,
      diagnosis,
      revisionSchedule,
      songSkillLink: songLinkResult,
      adaptiveDecision: finalFocusAdaptive,
      blocks
    };
  }

  const personalisedPracticeModule = Object.freeze({
    M4_CONFIG,
    toLocalDateKey,
    addLocalCalendarDays,
    diffLocalCalendarDays,
    computeRobustRecentScore,
    ingestAssessmentEvidence,
    identifyWeakSpots,
    computeAdaptiveDifficulty,
    computeRevisionSchedule,
    matchSongsToSkills,
    buildPersonalisedPracticePlan
  });

  QCoach.personalisedPractice = personalisedPracticeModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = personalisedPracticeModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
