/**
 * QCoach Studio — M5 Deterministic Achievement Evaluation Engine
 *
 * Pure, deterministic, offline-first, dual-environment (browser + Node) module.
 * Evaluates all five approved M5 Charter outcome families without mutating M3
 * assessment state or M4 personalised-practice state:
 *   1. Improvement-based rewards (comparable reliable evidence, configurable 5pp, 2+2 obs)
 *   2. Context-specific personal bests (instrument + task + rubric + metric partitioning)
 *   3. Musical milestones (M3 read-only demos/mastery/retention, M4 exact completion, curriculum units)
 *   4. Practice consistency (local-calendar 3/7/14 consecutive-day and total-day milestones)
 *   5. Abuse-resistant validation, deterministic IDs, and idempotent reconciliation
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  function getCatalogue() {
    if (QCoach.achievementCatalogue) return QCoach.achievementCatalogue;
    if (typeof require === 'function') return require('./achievement-catalogue.js');
    return null;
  }

  function getDateUtils() {
    if (QCoach.dateUtils) return QCoach.dateUtils;
    if (typeof require === 'function') return require('./date-utils.js');
    return null;
  }

  function getPersonalisedPractice() {
    if (QCoach.personalisedPractice) return QCoach.personalisedPractice;
    if (typeof require === 'function') return require('./personalised-practice.js');
    return null;
  }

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

  // =========================================================================
  // PURE HELPERS: DETERMINISTIC HASHING, MATH & LOCAL DATES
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

  function computeRobustMetric(values) {
    if (!Array.isArray(values) || values.length === 0) return null;
    const m4 = getPersonalisedPractice();
    if (m4 && typeof m4.computeRobustRecentScore === 'function') {
      const newestFirst = values.slice().reverse();
      const res = m4.computeRobustRecentScore(newestFirst);
      if (res && typeof res.robustScore === 'number') return res.robustScore;
    }
    return round1(computeMedian(values));
  }

  /**
   * Deterministic FNV-1a 64-bit-like hex hash (two 32-bit lanes) for stable event & award IDs.
   */
  function stableHashHex(input) {
    const str = String(input || '');
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= (c + i);
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
    const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
    return `${p1}${p2}`;
  }

  function generateDeterministicEventId(parts) {
    const p = parts || {};
    const canonical = JSON.stringify({
      scope: String(p.accountScope || 'guest'),
      inst: String(p.instrumentId || '').trim().toLowerCase(),
      type: String(p.eventType || '').trim().toLowerCase(),
      sourceRef: String(p.sourceRef || ''),
      localDate: String(p.localDate || ''),
      occurredAt: String(p.occurredAt || '')
    });
    return `ev_m5_${stableHashHex(canonical)}`;
  }

  function parseDateSafe(input) {
    if (input instanceof Date && !Number.isNaN(input.getTime())) {
      return new Date(input.getTime());
    }
    if (typeof input === 'string' || typeof input === 'number') {
      const d = new Date(input);
      if (!Number.isNaN(d.getTime())) return d;
    }
    return null;
  }

  function toLocalDateKey(dateInput) {
    const du = getDateUtils();
    const d = parseDateSafe(dateInput) || new Date();
    if (du && typeof du.getLocalDateKey === 'function') {
      return du.getLocalDateKey(d);
    }
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getPreviousLocalDateKey(dateKey) {
    const du = getDateUtils();
    if (du && typeof du.getPreviousLocalDateKey === 'function') {
      return du.getPreviousLocalDateKey(dateKey);
    }
    if (typeof dateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
    const parts = dateKey.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1, parts[2] - 1);
    return toLocalDateKey(d);
  }

  function isValidLocalDateKey(dateKey) {
    if (typeof dateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
    const parts = dateKey.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.getFullYear() === parts[0] && (d.getMonth() + 1) === parts[1] && d.getDate() === parts[2];
  }

  function diffLocalDays(fromDateKey, toDateKey) {
    if (!isValidLocalDateKey(fromDateKey) || !isValidLocalDateKey(toDateKey)) return NaN;
    const a = fromDateKey.split('-').map(Number);
    const b = toDateKey.split('-').map(Number);
    const utcA = Date.UTC(a[0], a[1] - 1, a[2]);
    const utcB = Date.UTC(b[0], b[1] - 1, b[2]);
    return Math.round((utcB - utcA) / 86400000);
  }

  // =========================================================================
  // EVENT VALIDATION & ANTI-ABUSE GUARDRAILS (§8)
  // =========================================================================

  function validateAchievementEvent(event, opts) {
    const cat = getCatalogue();
    const cfg = Object.assign({}, cat ? cat.M5_CONFIG : {}, (opts && opts.config) || {});
    const errors = [];

    if (!event || typeof event !== 'object') {
      return { valid: false, code: 'MALFORMED_EVENT', errors: ['Event must be an object'] };
    }

    // Payload size bound
    let payloadSize = 0;
    try {
      payloadSize = JSON.stringify(event).length;
    } catch (e) {
      return { valid: false, code: 'UNSERIALIZABLE_EVENT', errors: ['Event is not JSON-serializable'] };
    }
    if (payloadSize > (cfg.maxEventPayloadBytes || 4096)) {
      errors.push(`Event payload exceeds max size (${cfg.maxEventPayloadBytes || 4096} bytes)`);
    }

    // Event type allowlist vs explicit non-qualifying rejection
    const eventType = typeof event.eventType === 'string' ? event.eventType.trim().toLowerCase() : '';
    if (!eventType) {
      errors.push('Missing eventType');
    } else if (cat && cat.REJECTED_NON_QUALIFYING_EVENT_TYPES.includes(eventType)) {
      errors.push(`Non-qualifying eventType rejected: ${eventType}`);
    } else if (cat && !cat.ALLOWED_QUALIFYING_EVENT_TYPES.includes(eventType)) {
      errors.push(`Unsupported eventType: ${eventType}`);
    }

    // Instrument validation
    const inst = typeof event.instrumentId === 'string' ? event.instrumentId.trim().toLowerCase() : '';
    if (!inst || (cat && !cat.isValidInstrumentId(inst))) {
      errors.push(`Unsupported instrumentId: ${event.instrumentId}`);
    }

    // Context scoping check
    if (opts && opts.expectedAccountScope !== undefined) {
      const evScope = String(event.accountScope || 'guest');
      if (evScope !== String(opts.expectedAccountScope)) {
        errors.push(`Account scope mismatch: expected ${opts.expectedAccountScope}, got ${evScope}`);
      }
    }
    if (opts && opts.expectedInstrumentId !== undefined) {
      if (inst !== String(opts.expectedInstrumentId).trim().toLowerCase()) {
        errors.push(`Instrument scope mismatch: expected ${opts.expectedInstrumentId}, got ${inst}`);
      }
    }

    // Reject any client attempt to claim server_verified or forged server validation status
    if (
      event.trustClass === 'server_verified' ||
      event.verification_status === 'server_verified' ||
      event.verificationStatus === 'server_verified' ||
      (event.meta && (event.meta.trustClass === 'server_verified' || event.meta.verification_status === 'server_verified'))
    ) {
      errors.push('Client events cannot claim server_verified');
    }

    // Reject raw audio fields
    if (event.rawAudio || event.audioBuffer || event.pcmData || (event.meta && (event.meta.rawAudio || event.meta.pcmData))) {
      errors.push('Raw audio payloads are strictly prohibited');
    }

    // Source reference required
    if (typeof event.sourceRef !== 'string' || !event.sourceRef.trim() || event.sourceRef.length > 180) {
      errors.push('Missing or invalid sourceRef');
    }

    // Timestamp & future clock-skew bounds
    const nowDate = parseDateSafe(opts && opts.now) || new Date();
    const occurredDate = parseDateSafe(event.occurredAt);
    if (!occurredDate) {
      errors.push('Invalid occurredAt timestamp');
    } else {
      const skewMs = occurredDate.getTime() - nowDate.getTime();
      if (skewMs > (cfg.maxClockSkewFutureMs || 15 * 60 * 1000)) {
        errors.push('Future occurredAt timestamp exceeds allowed clock skew');
      }
      const maxAgeMs = (cfg.maxEventAgeDays || 365 * 5) * 86400000;
      if (nowDate.getTime() - occurredDate.getTime() > maxAgeMs) {
        errors.push('occurredAt timestamp exceeds maximum historical age');
      }
    }

    // Local date check
    if (event.localDate !== undefined && !isValidLocalDateKey(event.localDate)) {
      errors.push('Invalid localDate format (expected YYYY-MM-DD)');
    }

    // Numeric metrics bounds
    if (event.score !== undefined && event.score !== null) {
      if (typeof event.score !== 'number' || !Number.isFinite(event.score) || event.score < 0 || event.score > 100) {
        errors.push('Invalid score metric (must be finite 0..100)');
      }
    }
    if (event.bpm !== undefined && event.bpm !== null) {
      if (typeof event.bpm !== 'number' || !Number.isFinite(event.bpm) || event.bpm < 30 || event.bpm > 300) {
        errors.push('Invalid bpm metric (must be finite 30..300)');
      }
    }

    // M4 plan block completion requires exact completion matcher flag
    if (eventType === 'plan_block_complete') {
      if (!event.meta || event.meta.exactMatcherConfirmed !== true) {
        errors.push('plan_block_complete requires exactMatcherConfirmed === true');
      }
    }

    return {
      valid: errors.length === 0,
      code: errors.length === 0 ? 'OK' : 'VALIDATION_FAILED',
      errors
    };
  }

  // =========================================================================
  // M3 EVIDENCE ELIGIBILITY FILTER (READ-ONLY)
  // =========================================================================

  function isReliableM3Attempt(attempt, expectedInstrumentId, nowDate, maxClockSkewMs) {
    if (!attempt || typeof attempt !== 'object') return false;
    if (typeof attempt.attemptId !== 'string' || !attempt.attemptId.trim()) return false;
    if (attempt.verification_status && attempt.verification_status !== 'client_reported' && attempt.verification_status !== 'server_verified') {
      return false;
    }
    const inst = typeof attempt.instrumentId === 'string' ? attempt.instrumentId.trim().toLowerCase() : '';
    if (!inst) return false;
    if (expectedInstrumentId && inst !== String(expectedInstrumentId).trim().toLowerCase()) return false;

    const conf = typeof attempt.confidence === 'string' ? attempt.confidence.trim().toLowerCase() : '';
    if (conf !== 'high' && conf !== 'medium') return false;

    const evClass = typeof attempt.evidenceClass === 'string' ? attempt.evidenceClass.trim().toLowerCase() : '';
    if (evClass === 'self_check' || evClass === 'unassessable') return false;

    if (attempt.interrupted === true) return false;

    const outcome = typeof attempt.musicalOutcome === 'string' ? attempt.musicalOutcome.trim().toLowerCase() : '';
    if (outcome && DISQUALIFYING_OUTCOMES.includes(outcome)) return false;

    const metrics = (attempt.metrics && typeof attempt.metrics === 'object') ? attempt.metrics : null;
    if (metrics) {
      if (metrics.ambiguous === true || metrics.isAmbiguous === true || metrics.chromaAmbiguous === true) return false;
      if (metrics.micDenied === true || metrics.permissionDenied === true) return false;
      if (metrics.clipped === true || metrics.silence === true) return false;
      const sq = typeof metrics.signalQuality === 'string' ? metrics.signalQuality.trim().toLowerCase() : '';
      if (sq === 'silence' || sq === 'clipping' || sq === 'noise' || sq === 'unassessable' || sq === 'mic_denied') {
        return false;
      }
    }

    if (typeof attempt.score !== 'number' || !Number.isFinite(attempt.score) || attempt.score < 0 || attempt.score > 100) {
      return false;
    }

    const recDate = parseDateSafe(attempt.recordedAt);
    if (!recDate) return false;
    if (nowDate) {
      const skew = recDate.getTime() - nowDate.getTime();
      if (skew > (maxClockSkewMs || 15 * 60 * 1000)) return false;
    }

    return true;
  }

  function deduplicateReliableAttempts(attempts, instrumentId, opts) {
    const cat = getCatalogue();
    const cfg = Object.assign({}, cat ? cat.M5_CONFIG : {}, (opts && opts.config) || {});
    const nowDate = parseDateSafe(opts && opts.now) || new Date();
    const seen = new Set();
    const result = [];

    const list = Array.isArray(attempts) ? attempts : [];
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!isReliableM3Attempt(a, instrumentId, nowDate, cfg.maxClockSkewFutureMs)) continue;
      const id = a.attemptId.trim();
      if (seen.has(id)) continue;
      seen.add(id);
      result.push(a);
    }

    result.sort((a, b) => {
      const ta = Date.parse(a.recordedAt || 0);
      const tb = Date.parse(b.recordedAt || 0);
      if (ta !== tb) return ta - tb;
      return String(a.attemptId).localeCompare(String(b.attemptId));
    });

    return result;
  }

  function getPrimaryDimension(attempt) {
    if (Array.isArray(attempt.dimensions) && attempt.dimensions.length > 0 && typeof attempt.dimensions[0] === 'string') {
      return attempt.dimensions[0].trim();
    }
    return 'overall';
  }

  function getRubricKey(attempt) {
    const rid = (typeof attempt.rubricId === 'string' && attempt.rubricId.trim()) ? attempt.rubricId.trim() : 'uncalibrated';
    const rver = (typeof attempt.rubricVersion === 'string' && attempt.rubricVersion.trim()) ? attempt.rubricVersion.trim() : 'unversioned';
    return `${rid}@${rver}`;
  }

  // =========================================================================
  // 1. IMPROVEMENT-BASED REWARDS (§4.1, §16.3)
  // =========================================================================

  function evaluateImprovementRewards(attempts, opts) {
    const cat = getCatalogue();
    const cfg = Object.assign({}, cat ? cat.M5_CONFIG : {}, (opts && opts.config) || {});
    const instrumentId = String((opts && opts.instrumentId) || '').trim().toLowerCase();
    const trustClass = (opts && opts.trustClass) || (cat ? cat.TRUST_CLASSES.GUEST_LOCAL : 'guest_local');
    const origin = (opts && opts.origin) || (trustClass === 'guest_local' ? 'guest_local' : 'account');
    const instProfile = cat ? cat.getInstrumentAchievementProfile(instrumentId) : null;
    const instLabel = (instProfile && instProfile.displayName) || instrumentId;

    const minBase = Math.max(2, Number(cfg.improvementMinBaselineObs) || 2);
    const minSub = Math.max(2, Number(cfg.improvementMinSubsequentObs) || 2);
    const threshold = Number.isFinite(Number(cfg.improvementThresholdPct)) ? Number(cfg.improvementThresholdPct) : 5;
    const maxRegression = Math.max(0, Number(cfg.improvementMaxPrimaryRegressionPct) || 0);

    const reliable = deduplicateReliableAttempts(attempts, instrumentId, opts);

    // Partition strictly by comparable context: instrument + taskId + rubricKey + primaryDimension
    const groups = new Map();
    for (const a of reliable) {
      const taskId = typeof a.taskId === 'string' && a.taskId.trim() ? a.taskId.trim() : null;
      const rubricKey = getRubricKey(a);
      if (!taskId || rubricKey.startsWith('uncalibrated@')) continue; // Never compare incomparable/uncalibrated tasks
      const dim = getPrimaryDimension(a);
      const contextKey = `${instrumentId}|${taskId}|${rubricKey}|${dim}`;
      if (!groups.has(contextKey)) groups.set(contextKey, []);
      groups.get(contextKey).push(a);
    }

    const awards = [];
    const progress = [];
    const def = cat ? cat.getDefinition('clear_improvement') : null;
    const defVersion = (def && def.definitionVersion) || '1.0.0';

    const sortedKeys = Array.from(groups.keys()).sort();
    for (const contextKey of sortedKeys) {
      const group = groups.get(contextKey);
      const sample = group[0];
      const taskId = sample.taskId.trim();
      const dim = getPrimaryDimension(sample);
      const rubricKey = getRubricKey(sample);
      const totalNeeded = minBase + minSub;

      if (group.length < totalNeeded) {
        progress.push({
          achievementId: 'clear_improvement',
          definitionVersion: defVersion,
          family: 'improvement',
          instrumentId,
          scopeKey: `inst:${instrumentId}:ctx:${contextKey}`,
          currentCount: group.length,
          requiredCount: totalNeeded,
          remainingText: `Complete ${totalNeeded - group.length} more reliable run(s) on ${taskId} (${dim}) to compare improvement.`
        });
        continue;
      }

      // First minBase observations form baseline; remaining form subsequent window (at least minSub)
      const baselineObs = group.slice(0, minBase);
      const subsequentObs = group.slice(minBase);
      if (subsequentObs.length < minSub) continue;

      const baselineScores = baselineObs.map((a) => a.score);
      const subsequentScores = subsequentObs.map((a) => a.score);

      const baselineRobust = computeRobustMetric(baselineScores);
      const subsequentRobust = computeRobustMetric(subsequentScores);
      const delta = round1(subsequentRobust - baselineRobust);

      // Check no material regression in primary dimension (latest subsequent vs baseline median)
      const baselineMedian = round1(computeMedian(baselineScores));
      const latestSubsequent = subsequentObs[subsequentObs.length - 1].score;
      const primaryRegressed = (latestSubsequent + maxRegression) < baselineMedian;

      if (delta >= threshold && !primaryRegressed) {
        const firstDate = toLocalDateKey(baselineObs[0].recordedAt);
        const lastDate = toLocalDateKey(subsequentObs[subsequentObs.length - 1].recordedAt);
        const scopeKey = `inst:${instrumentId}:ctx:${contextKey}`;
        awards.push({
          awardKey: `${scopeKey}|clear_improvement|${defVersion}`,
          achievementId: 'clear_improvement',
          definitionVersion: defVersion,
          family: 'improvement',
          title: (def && def.title) || 'Clear Improvement',
          scopeKey,
          instrumentId,
          trustClass: trustClass === 'server_verified' ? 'client_reported' : trustClass,
          origin,
          awardedAt: subsequentObs[subsequentObs.length - 1].recordedAt,
          localDate: lastDate,
          rationale: `Improved robust score by +${delta} percentage points (${baselineRobust}% to ${subsequentRobust}%) across ${group.length} comparable reliable runs on ${instLabel} (${taskId}, ${dim}, ${firstDate} to ${lastDate}).`,
          evidenceBasis: `${group.length} reliable M3 runs (${baselineObs.length} baseline, ${subsequentObs.length} subsequent; rubric ${rubricKey})`,
          evidenceRefs: group.map((a) => a.attemptId),
          details: {
            taskId,
            rubricKey,
            dimension: dim,
            baselineScore: baselineRobust,
            subsequentScore: subsequentRobust,
            deltaPct: delta,
            thresholdPct: threshold,
            baselineCount: baselineObs.length,
            subsequentCount: subsequentObs.length,
            dateRange: { from: firstDate, to: lastDate }
          }
        });
      } else {
        const gap = round1(Math.max(0, threshold - delta));
        progress.push({
          achievementId: 'clear_improvement',
          definitionVersion: defVersion,
          family: 'improvement',
          instrumentId,
          scopeKey: `inst:${instrumentId}:ctx:${contextKey}`,
          currentDeltaPct: delta,
          requiredDeltaPct: threshold,
          remainingText: primaryRegressed
            ? `Stabilise ${dim} on ${taskId} above your baseline (${baselineMedian}%) to unlock Clear Improvement.`
            : `Need +${gap} more percentage points on ${taskId} (${dim}) to reach the +${threshold}pp improvement threshold.`
        });
      }
    }

    return { awards, progress };
  }

  // =========================================================================
  // 2. CONTEXT-SPECIFIC PERSONAL BESTS (§4.2)
  // =========================================================================

  function evaluatePersonalBests(attempts, songEvents, opts) {
    const cat = getCatalogue();
    const instrumentId = String((opts && opts.instrumentId) || '').trim().toLowerCase();
    const trustClass = (opts && opts.trustClass) || (cat ? cat.TRUST_CLASSES.GUEST_LOCAL : 'guest_local');
    const safeTrust = trustClass === 'server_verified' ? 'client_reported' : trustClass;
    const origin = (opts && opts.origin) || (safeTrust === 'guest_local' ? 'guest_local' : 'account');
    const instProfile = cat ? cat.getInstrumentAchievementProfile(instrumentId) : null;
    const instLabel = (instProfile && instProfile.displayName) || instrumentId;

    const reliable = deduplicateReliableAttempts(attempts, instrumentId, opts);
    const scoreBests = new Map();
    const tempoBests = new Map();
    const songBests = new Map();

    for (const a of reliable) {
      const taskId = typeof a.taskId === 'string' && a.taskId.trim() ? a.taskId.trim() : null;
      const rubricKey = getRubricKey(a);
      if (!taskId || rubricKey.startsWith('uncalibrated@')) continue;
      const dim = getPrimaryDimension(a);

      // Score PB partitioned strictly by instrument + task + rubric + dimension
      const scoreCtx = `${instrumentId}|${taskId}|${rubricKey}|${dim}|score`;
      const prevScore = scoreBests.get(scoreCtx);
      if (!prevScore || a.score > prevScore.value) {
        scoreBests.set(scoreCtx, {
          contextKey: scoreCtx,
          achievementId: 'personal_best_score',
          definitionVersion: '1.0.0',
          family: 'personal_best',
          instrumentId,
          taskId,
          rubricId: a.rubricId || 'unknown',
          rubricVersion: (typeof a.rubricVersion === 'string' && a.rubricVersion.trim()) ? a.rubricVersion.trim() : null,
          dimension: dim,
          metric: 'score_pct',
          value: a.score,
          unit: '%',
          evidenceClass: a.evidenceClass,
          confidence: a.confidence,
          achievedAt: a.recordedAt,
          localDate: toLocalDateKey(a.recordedAt),
          trustClass: safeTrust,
          origin,
          evidenceRefs: [a.attemptId],
          rationale: `Best reliable score of ${a.score}% on ${instLabel} (${taskId}, ${dim}, rubric ${rubricKey}).`
        });
      }

      // Tempo PB ONLY when authoritative timing metadata is supported & clean BPM is present
      const hasTiming = Boolean(
        a.timingMetadataAvailable === true ||
        (a.metrics && a.metrics.timingMetadataAvailable === true)
      );
      const cleanBpm = (a.metrics && typeof a.metrics.cleanBpm === 'number')
        ? a.metrics.cleanBpm
        : (typeof a.bpm === 'number' ? a.bpm : null);

      if (hasTiming && typeof cleanBpm === 'number' && Number.isFinite(cleanBpm) && cleanBpm >= 30 && cleanBpm <= 300) {
        const tempoCtx = `${instrumentId}|${taskId}|${rubricKey}|tempo`;
        const prevTempo = tempoBests.get(tempoCtx);
        if (!prevTempo || cleanBpm > prevTempo.value) {
          tempoBests.set(tempoCtx, {
            contextKey: tempoCtx,
            achievementId: 'personal_best_tempo',
            definitionVersion: '1.0.0',
            family: 'personal_best',
            instrumentId,
            taskId,
            rubricId: a.rubricId || 'unknown',
            rubricVersion: (typeof a.rubricVersion === 'string' && a.rubricVersion.trim()) ? a.rubricVersion.trim() : null,
            dimension: 'tempo',
            metric: 'clean_bpm',
            value: Math.round(cleanBpm),
            unit: 'BPM',
            evidenceClass: a.evidenceClass,
            confidence: a.confidence,
            achievedAt: a.recordedAt,
            localDate: toLocalDateKey(a.recordedAt),
            trustClass: safeTrust,
            origin,
            evidenceRefs: [a.attemptId],
            rationale: `Best reliable tempo of ${Math.round(cleanBpm)} BPM on ${instLabel} (${taskId}, rubric ${rubricKey}).`
          });
        }
      }
    }

    // Song PBs: only where song/task metadata makes attempts comparable.
    // Guardrail (§7): Never infer Bass bassline performance or Harmonica hole-selection from chord-only songs.
    const validSongEvents = Array.isArray(songEvents) ? songEvents : [];
    for (const ev of validSongEvents) {
      if (!ev || ev.eventType !== 'song_complete') continue;
      if (String(ev.instrumentId || '').trim().toLowerCase() !== instrumentId) continue;
      if (typeof ev.score !== 'number' || !Number.isFinite(ev.score) || ev.score <= 0 || ev.score > 100) continue;

      const meta = (ev.meta && typeof ev.meta === 'object') ? ev.meta : {};
      const chartType = String(meta.chartType || 'chord_chart').toLowerCase();
      if (chartType === 'chord_chart' && instProfile && !instProfile.supportsChordChartSongComparison) {
        // Bass & Harmonica: do not infer unsupported song performance from chord-only charts
        continue;
      }
      if (meta.comparableMetadata !== true && chartType === 'unstructured') {
        continue;
      }

      const songKey = String(ev.sourceRef || meta.songNormKey || '').trim();
      if (!songKey) continue;
      const contentVer = String(meta.contentVersion || 'v1');
      const songCtx = `${instrumentId}|${songKey}|${chartType}@${contentVer}|score`;
      const prevSong = songBests.get(songCtx);
      if (!prevSong || ev.score > prevSong.value) {
        songBests.set(songCtx, {
          contextKey: songCtx,
          achievementId: 'personal_best_song',
          definitionVersion: '1.0.0',
          family: 'personal_best',
          instrumentId,
          taskId: songKey,
          rubricId: `${chartType}@${contentVer}`,
          rubricVersion: contentVer,
          dimension: 'song_performance',
          metric: 'song_score_pct',
          value: Math.round(ev.score),
          unit: '%',
          evidenceClass: 'audio_guided',
          confidence: meta.confidence || 'medium',
          achievedAt: ev.occurredAt,
          localDate: ev.localDate || toLocalDateKey(ev.occurredAt),
          trustClass: safeTrust,
          origin,
          evidenceRefs: [ev.clientEventId || songKey],
          rationale: `Best song score of ${Math.round(ev.score)}% on ${instLabel} (${meta.songTitle || songKey}, ${chartType}).`
        });
      }
    }

    const personalBests = []
      .concat(Array.from(scoreBests.values()), Array.from(tempoBests.values()), Array.from(songBests.values()))
      .sort((a, b) => a.contextKey.localeCompare(b.contextKey));

    const awards = personalBests.map((pb) => ({
      awardKey: `inst:${pb.instrumentId}:pb:${pb.contextKey}|${pb.achievementId}|${pb.definitionVersion}`,
      achievementId: pb.achievementId,
      definitionVersion: pb.definitionVersion,
      family: 'personal_best',
      title: pb.metric === 'clean_bpm'
        ? 'New Personal Best (Tempo)'
        : (pb.metric === 'song_score_pct' ? 'New Personal Best (Song)' : 'New Personal Best (Score)'),
      scopeKey: `inst:${pb.instrumentId}:pb:${pb.contextKey}`,
      instrumentId: pb.instrumentId,
      trustClass: pb.trustClass,
      origin: pb.origin,
      awardedAt: pb.achievedAt,
      localDate: pb.localDate,
      rationale: pb.rationale,
      evidenceBasis: `${pb.evidenceClass} (${pb.confidence} confidence; ${pb.rubricId})`,
      evidenceRefs: pb.evidenceRefs,
      details: pb
    }));

    return { personalBests, awards };
  }

  // =========================================================================
  // 3. MUSICAL MILESTONES (§4.3 — READ-ONLY M3 + EXACT M4 COMPLETION + UNITS)
  // =========================================================================

  function evaluateMusicalMilestones(params) {
    const p = params || {};
    const cat = getCatalogue();
    const instrumentId = String(p.instrumentId || '').trim().toLowerCase();
    const trustClass = p.trustClass || (cat ? cat.TRUST_CLASSES.GUEST_LOCAL : 'guest_local');
    const safeTrust = trustClass === 'server_verified' ? 'client_reported' : trustClass;
    const origin = p.origin || (safeTrust === 'guest_local' ? 'guest_local' : 'account');
    const instProfile = cat ? cat.getInstrumentAchievementProfile(instrumentId) : null;
    const instLabel = (instProfile && instProfile.displayName) || instrumentId;

    const awards = [];
    const progress = [];

    // Read-only inspection of M3 assessmentState (NEVER mutates assessmentState!)
    const m3State = p.assessmentState || {};
    const masteryByBundle = (m3State && m3State.masteryByBundle && typeof m3State.masteryByBundle === 'object')
      ? m3State.masteryByBundle
      : {};
    const reliableAttempts = deduplicateReliableAttempts(m3State.attempts || [], instrumentId, { now: p.now });

    // 3a. First qualifying independent demonstration (per task/bundle)
    // W1.2 R9: Must verify through centralized qualification authority (fail closed if unavailable)
    const _r9Contracts = (typeof QCoach !== 'undefined' && QCoach && QCoach.assessmentContracts)
      ? QCoach.assessmentContracts
      : (typeof require === 'function' ? (() => { try { return require('./assessment-contracts.js'); } catch (_) { return null; } })() : null);
    const firstDemoByTask = new Map();
    for (const a of reliableAttempts) {
      const qual = (_r9Contracts && typeof _r9Contracts.deriveTrustedAttemptQualification === 'function')
        ? _r9Contracts.deriveTrustedAttemptQualification(a, { expectedInstrumentId: instrumentId })
        : { qualifies: false, competencyRejected: true, reason: 'qualification_authority_unavailable' };
      if (!qual || qual.qualifies !== true) continue;
      const key = a.competencyBundleId || a.taskId;
      if (!key || firstDemoByTask.has(key)) continue;
      firstDemoByTask.set(key, a);
    }

    for (const key of Array.from(firstDemoByTask.keys()).sort()) {
      const a = firstDemoByTask.get(key);
      const scopeKey = `inst:${instrumentId}:bundle:${key}`;
      awards.push({
        awardKey: `${scopeKey}|first_independent_demo|1.0.0`,
        achievementId: 'first_independent_demo',
        definitionVersion: '1.0.0',
        family: 'musical_milestone',
        title: 'Independent Demonstration',
        scopeKey,
        instrumentId,
        trustClass: safeTrust,
        origin,
        awardedAt: a.recordedAt,
        localDate: toLocalDateKey(a.recordedAt),
        rationale: `Completed a qualifying independent demonstration for ${key} on ${instLabel} with assistance off.`,
        evidenceBasis: `M3 independent audio attempt (${a.confidence} confidence, score ${a.score}%)`,
        evidenceRefs: [a.attemptId],
        details: { bundleId: key, taskId: a.taskId, score: a.score, sessionId: a.sessionId || null }
      });
    }

    // 3b. Repeated independent demos, Mastery Confirmed, and Skill Retained (strictly M3 read-only)
    const bundleKeys = Object.keys(masteryByBundle).sort();
    for (const bundleId of bundleKeys) {
      const m = masteryByBundle[bundleId];
      if (!m || typeof m !== 'object') continue;
      const demos = Array.isArray(m.qualifyingIndependentDemos) ? m.qualifyingIndependentDemos : [];
      const distinctSessions = new Set(demos.map((d) => d && d.sessionId).filter(Boolean));
      const scopeKey = `inst:${instrumentId}:bundle:${bundleId}`;

      if (distinctSessions.size >= 2) {
        const secondDemo = demos[demos.length - 1];
        const ts = (secondDemo && secondDemo.recordedAt) || m.masteryConfirmedAt || new Date().toISOString();
        awards.push({
          awardKey: `${scopeKey}|repeated_independent_demo|1.0.0`,
          achievementId: 'repeated_independent_demo',
          definitionVersion: '1.0.0',
          family: 'musical_milestone',
          title: 'Consistent Independent Skill',
          scopeKey,
          instrumentId,
          trustClass: safeTrust,
          origin,
          awardedAt: ts,
          localDate: toLocalDateKey(ts),
          rationale: `Demonstrated ${bundleId} independently across ${distinctSessions.size} separate practice sessions on ${instLabel}.`,
          evidenceBasis: `M3 read-only qualifying independent demos (${distinctSessions.size} distinct sessions)`,
          evidenceRefs: demos.map((d) => d.attemptId).filter(Boolean),
          details: { bundleId, sessionCount: distinctSessions.size }
        });
      } else if (distinctSessions.size === 1) {
        progress.push({
          achievementId: 'repeated_independent_demo',
          definitionVersion: '1.0.0',
          family: 'musical_milestone',
          instrumentId,
          scopeKey,
          currentCount: 1,
          requiredCount: 2,
          remainingText: `Complete 1 more independent demonstration of ${bundleId} in a new practice session.`
        });
      }

      if (m.state === 'mastery_confirmed' || m.state === 'retention_confirmed') {
        const ts = m.masteryConfirmedAt || (demos[demos.length - 1] && demos[demos.length - 1].recordedAt) || new Date().toISOString();
        awards.push({
          awardKey: `${scopeKey}|mastery_confirmed|1.0.0`,
          achievementId: 'mastery_confirmed',
          definitionVersion: '1.0.0',
          family: 'musical_milestone',
          title: 'Mastery Confirmed',
          scopeKey,
          instrumentId,
          trustClass: safeTrust,
          origin,
          awardedAt: ts,
          localDate: toLocalDateKey(ts),
          rationale: `M3 competency evaluation confirmed mastery for ${bundleId} on ${instLabel}.`,
          evidenceBasis: `M3 authoritative mastery state (${m.state})`,
          evidenceRefs: demos.map((d) => d.attemptId).filter(Boolean),
          details: { bundleId, m3State: m.state }
        });
      }

      if (m.state === 'retention_confirmed') {
        const checks = Array.isArray(m.retentionChecks) ? m.retentionChecks : [];
        const latestCheck = checks[checks.length - 1];
        const ts = m.retentionConfirmedAt || (latestCheck && latestCheck.recordedAt) || new Date().toISOString();
        awards.push({
          awardKey: `${scopeKey}|skill_retained|1.0.0`,
          achievementId: 'skill_retained',
          definitionVersion: '1.0.0',
          family: 'musical_milestone',
          title: 'Skill Retained',
          scopeKey,
          instrumentId,
          trustClass: safeTrust,
          origin,
          awardedAt: ts,
          localDate: toLocalDateKey(ts),
          rationale: `M3 retention check confirmed long-term recall for ${bundleId} on ${instLabel}.`,
          evidenceBasis: `M3 authoritative retention_confirmed state`,
          evidenceRefs: checks.map((c) => c.attemptId).filter(Boolean),
          details: { bundleId, m3State: m.state }
        });
      }
    }

    // 3c. M4 Personalised Practice Plan Block Completion (ONLY when exact completion matcher confirmed)
    const planEvents = Array.isArray(p.planCompletionEvents) ? p.planCompletionEvents : [];
    const seenPlanKeys = new Set();
    for (const ev of planEvents) {
      if (!ev || ev.eventType !== 'plan_block_complete') continue;
      if (String(ev.instrumentId || '').trim().toLowerCase() !== instrumentId) continue;
      if (!ev.meta || ev.meta.exactMatcherConfirmed !== true) continue;
      const localDate = ev.localDate || toLocalDateKey(ev.occurredAt);
      const blockKey = String(ev.meta.blockKey || ev.sourceRef || '').trim();
      if (!blockKey || !isValidLocalDateKey(localDate)) continue;
      const dedupKey = `${instrumentId}|${localDate}|${blockKey}`;
      if (seenPlanKeys.has(dedupKey)) continue;
      seenPlanKeys.add(dedupKey);

      const scopeKey = `inst:${instrumentId}:plan:${localDate}:${blockKey}`;
      awards.push({
        awardKey: `${scopeKey}|plan_block_completed|1.0.0`,
        achievementId: 'plan_block_completed',
        definitionVersion: '1.0.0',
        family: 'musical_milestone',
        title: 'Plan Block Completed',
        scopeKey,
        instrumentId,
        trustClass: safeTrust,
        origin,
        awardedAt: ev.occurredAt,
        localDate,
        rationale: `Completed personalised practice block "${ev.meta.blockLabel || blockKey}" on ${instLabel} (${localDate}).`,
        evidenceBasis: `M4 exact completion matcher (expected ${ev.meta.expectedDrillId || blockKey})`,
        evidenceRefs: [ev.clientEventId || dedupKey],
        details: { blockKey, localDate, expectedDrillId: ev.meta.expectedDrillId || null }
      });
    }

    // 3d. Curriculum Unit Completion (grounded strictly in syllabus guidedUnits + passed scorecards)
    const syllabus = p.syllabus;
    const scorecards = (p.scorecards && typeof p.scorecards === 'object') ? p.scorecards : {};
    if (syllabus && Array.isArray(syllabus.guidedUnits)) {
      const units = syllabus.guidedUnits.slice().sort((a, b) => (Number(a.unit) || 0) - (Number(b.unit) || 0));
      for (const u of units) {
        const unitNum = Number(u.unit);
        const lessonIds = Array.isArray(u.lessonIds) ? u.lessonIds.filter(Boolean) : [];
        if (!Number.isFinite(unitNum) || lessonIds.length === 0) continue;
        const passedLessons = lessonIds.filter((lid) => scorecards[lid] && scorecards[lid].passed === true);
        const scopeKey = `inst:${instrumentId}:unit:${unitNum}`;
        if (passedLessons.length === lessonIds.length) {
          const latestTs = passedLessons
            .map((lid) => (scorecards[lid] && (scorecards[lid].passed_at || scorecards[lid].updated_at)) || null)
            .filter(Boolean)
            .sort()
            .pop() || (p.now ? new Date(p.now).toISOString() : new Date().toISOString());
          awards.push({
            awardKey: `${scopeKey}|unit_completed|1.0.0`,
            achievementId: 'unit_completed',
            definitionVersion: '1.0.0',
            family: 'musical_milestone',
            title: 'Unit Completed',
            scopeKey,
            instrumentId,
            trustClass: safeTrust,
            origin,
            awardedAt: latestTs,
            localDate: toLocalDateKey(latestTs),
            rationale: `Passed all ${lessonIds.length} guided lessons in Unit ${unitNum} (${u.title || 'Curriculum Unit'}) on ${instLabel}.`,
            evidenceBasis: `Curriculum authority (${lessonIds.length}/${lessonIds.length} lessons passed)`,
            evidenceRefs: lessonIds.slice(),
            details: { unitNumber: unitNum, unitTitle: u.title || `Unit ${unitNum}`, lessonCount: lessonIds.length }
          });
        } else if (passedLessons.length > 0) {
          progress.push({
            achievementId: 'unit_completed',
            definitionVersion: '1.0.0',
            family: 'musical_milestone',
            instrumentId,
            scopeKey,
            currentCount: passedLessons.length,
            requiredCount: lessonIds.length,
            remainingText: `Pass ${lessonIds.length - passedLessons.length} more lesson(s) to complete Unit ${unitNum}.`
          });
        }
      }
    }

    awards.sort((a, b) => a.awardKey.localeCompare(b.awardKey));
    return { awards, progress };
  }

  // =========================================================================
  // 4. PRACTICE CONSISTENCY (LOCAL-CALENDAR 3 / 7 / 14 DAYS — §4.4, §16.4)
  // =========================================================================

  function evaluatePracticeConsistency(qualifyingEvents, opts) {
    const cat = getCatalogue();
    const cfg = Object.assign({}, cat ? cat.M5_CONFIG : {}, (opts && opts.config) || {});
    const nowDate = parseDateSafe(opts && opts.now) || new Date();
    const todayKey = (opts && opts.todayLocalDate && isValidLocalDateKey(opts.todayLocalDate))
      ? opts.todayLocalDate
      : toLocalDateKey(nowDate);
    const yesterdayKey = getPreviousLocalDateKey(todayKey);
    const trustClass = (opts && opts.trustClass) || (cat ? cat.TRUST_CLASSES.GUEST_LOCAL : 'guest_local');
    const safeTrust = trustClass === 'server_verified' ? 'client_reported' : trustClass;
    const origin = (opts && opts.origin) || (safeTrust === 'guest_local' ? 'guest_local' : 'account');

    // Collect distinct qualifying local calendar days (multiple events on same day count ONCE)
    const dayMap = new Map();
    const events = Array.isArray(qualifyingEvents) ? qualifyingEvents : [];
    for (const ev of events) {
      if (!ev || typeof ev !== 'object') continue;
      const check = validateAchievementEvent(ev, { now: nowDate, config: cfg });
      if (!check.valid) continue;
      const localDate = ev.localDate || toLocalDateKey(ev.occurredAt);
      if (!isValidLocalDateKey(localDate)) continue;
      // Do not count future local dates beyond today
      if (diffLocalDays(todayKey, localDate) > 0) continue;
      if (!dayMap.has(localDate)) {
        dayMap.set(localDate, {
          localDate,
          firstEventId: ev.clientEventId || ev.sourceRef || localDate,
          firstOccurredAt: ev.occurredAt,
          instruments: new Set([String(ev.instrumentId).toLowerCase()])
        });
      } else {
        dayMap.get(localDate).instruments.add(String(ev.instrumentId).toLowerCase());
      }
    }

    const sortedDays = Array.from(dayMap.keys()).sort(); // YYYY-MM-DD lexical sort == chronological sort
    const totalQualifyingDays = sortedDays.length;

    // Calculate current consecutive-day streak ending today or yesterday (missed day ends streak cleanly)
    let currentStreakDays = 0;
    if (dayMap.has(todayKey) || dayMap.has(yesterdayKey)) {
      let cursor = dayMap.has(todayKey) ? todayKey : yesterdayKey;
      while (dayMap.has(cursor)) {
        currentStreakDays++;
        cursor = getPreviousLocalDateKey(cursor);
      }
    }

    // Calculate best historical streak from available qualifying-day history
    let bestStreakDays = null;
    let bestStreakEndDay = null;
    if (sortedDays.length > 0) {
      let run = 1;
      let maxRun = 1;
      let maxEnd = sortedDays[0];
      for (let i = 1; i < sortedDays.length; i++) {
        if (diffLocalDays(sortedDays[i - 1], sortedDays[i]) === 1) {
          run++;
        } else {
          run = 1;
        }
        if (run > maxRun) {
          maxRun = run;
          maxEnd = sortedDays[i];
        }
      }
      bestStreakDays = maxRun;
      bestStreakEndDay = maxEnd;
    }

    // Qualifying days in last 7 and last 30 local calendar days (inclusive of today)
    let qualifyingDaysLast7 = 0;
    let qualifyingDaysLast30 = 0;
    for (const dk of sortedDays) {
      const ageDays = diffLocalDays(dk, todayKey);
      if (ageDays >= 0 && ageDays < 7) qualifyingDaysLast7++;
      if (ageDays >= 0 && ageDays < 30) qualifyingDaysLast30++;
    }

    const milestones = Array.isArray(cfg.consistencyMilestonesDays) ? cfg.consistencyMilestonesDays : [3, 7, 14];
    const awards = [];
    const progress = [];

    // Consecutive-day streak milestones (streak_3_days, streak_7_days, streak_14_days)
    for (const target of milestones) {
      const id = `streak_${target}_days`;
      const def = cat ? cat.getDefinition(id) : null;
      const defVersion = (def && def.definitionVersion) || '1.0.0';
      if ((bestStreakDays || 0) >= target) {
        const refDay = bestStreakEndDay || sortedDays[sortedDays.length - 1];
        const info = dayMap.get(refDay);
        awards.push({
          awardKey: `account|${id}|${defVersion}`,
          achievementId: id,
          definitionVersion: defVersion,
          family: 'practice_consistency',
          measureType: 'consecutive_days',
          title: (def && def.title) || `${target}-Day Practice Streak`,
          scopeKey: 'account',
          instrumentId: null,
          trustClass: safeTrust,
          origin,
          awardedAt: (info && info.firstOccurredAt) || nowDate.toISOString(),
          localDate: refDay,
          rationale: `Completed qualifying practice on ${target} consecutive local calendar days.`,
          evidenceBasis: `${bestStreakDays} consecutive qualifying local calendar days`,
          evidenceRefs: sortedDays.slice(-target),
          details: { measureType: 'consecutive_days', thresholdDays: target, achievedStreak: bestStreakDays }
        });
      } else {
        progress.push({
          achievementId: id,
          definitionVersion: defVersion,
          family: 'practice_consistency',
          measureType: 'consecutive_days',
          scopeKey: 'account',
          currentCount: currentStreakDays,
          requiredCount: target,
          remainingText: `${target - currentStreakDays} more consecutive qualifying day(s) for ${target}-Day Practice Streak.`
        });
        break; // Show next consecutive-day milestone cleanly
      }
    }

    // Total qualifying-day milestones (total_days_3, total_days_7, total_days_14)
    for (const target of milestones) {
      const id = `total_days_${target}`;
      const def = cat ? cat.getDefinition(id) : null;
      const defVersion = (def && def.definitionVersion) || '1.0.0';
      if (totalQualifyingDays >= target) {
        const nthDay = sortedDays[target - 1];
        const info = dayMap.get(nthDay);
        awards.push({
          awardKey: `account|${id}|${defVersion}`,
          achievementId: id,
          definitionVersion: defVersion,
          family: 'practice_consistency',
          measureType: 'total_qualifying_days',
          title: (def && def.title) || `Practised ${target} Days`,
          scopeKey: 'account',
          instrumentId: null,
          trustClass: safeTrust,
          origin,
          awardedAt: (info && info.firstOccurredAt) || nowDate.toISOString(),
          localDate: nthDay,
          rationale: `Completed qualifying practice on ${target} distinct local calendar days.`,
          evidenceBasis: `${totalQualifyingDays} total qualifying local calendar days`,
          evidenceRefs: sortedDays.slice(0, target),
          details: { measureType: 'total_qualifying_days', thresholdDays: target, totalDays: totalQualifyingDays }
        });
      } else {
        progress.push({
          achievementId: id,
          definitionVersion: defVersion,
          family: 'practice_consistency',
          measureType: 'total_qualifying_days',
          scopeKey: 'account',
          currentCount: totalQualifyingDays,
          requiredCount: target,
          remainingText: `${target - totalQualifyingDays} more qualifying practice day(s) for Practised ${target} Days.`
        });
        break; // Show next total-day milestone cleanly
      }
    }

    return {
      summary: {
        todayLocalDate: todayKey,
        currentStreakDays,
        bestStreakDays,
        qualifyingDaysLast7,
        qualifyingDaysLast30,
        totalQualifyingDays,
        qualifyingDates: sortedDays
      },
      awards,
      progress
    };
  }

  // =========================================================================
  // UNIFIED DETERMINISTIC EVALUATOR & SERVER-LEDGER RECONCILIATION (§10)
  // =========================================================================

  function evaluateAllAchievements(params) {
    const p = params || {};
    const cat = getCatalogue();
    const instrumentId = String(p.instrumentId || 'ukulele').trim().toLowerCase();
    const trustClass = p.trustClass || (cat ? cat.TRUST_CLASSES.GUEST_LOCAL : 'guest_local');
    const origin = p.origin || (trustClass === 'guest_local' ? 'guest_local' : 'account');

    const m3Attempts = (p.assessmentState && Array.isArray(p.assessmentState.attempts))
      ? p.assessmentState.attempts
      : [];

    const impRes = evaluateImprovementRewards(m3Attempts, {
      instrumentId,
      trustClass,
      origin,
      now: p.now,
      config: p.config
    });

    const pbRes = evaluatePersonalBests(m3Attempts, p.songEvents || [], {
      instrumentId,
      trustClass,
      origin,
      now: p.now,
      config: p.config
    });

    const mileRes = evaluateMusicalMilestones({
      instrumentId,
      assessmentState: p.assessmentState,
      planCompletionEvents: p.planCompletionEvents || [],
      syllabus: p.syllabus,
      scorecards: p.scorecards,
      trustClass,
      origin,
      now: p.now
    });

    const consRes = evaluatePracticeConsistency(p.accountQualifyingEvents || [], {
      trustClass,
      origin,
      now: p.now,
      todayLocalDate: p.todayLocalDate,
      config: p.config
    });

    const allAwards = []
      .concat(impRes.awards, pbRes.awards, mileRes.awards, consRes.awards)
      .sort((a, b) => a.awardKey.localeCompare(b.awardKey));

    const allProgress = []
      .concat(impRes.progress, mileRes.progress, consRes.progress);

    return {
      engineVersion: cat ? cat.M5_CONFIG.engineVersion : 'm5.0.0',
      catalogueVersion: cat ? cat.M5_CONFIG.catalogueVersion : '2026-12-02.v1',
      instrumentId,
      awards: allAwards,
      personalBests: pbRes.personalBests,
      consistency: consRes.summary,
      progress: allProgress
    };
  }

  /**
   * Reconciles local provisional awards with authoritative server ledger rows.
   * Merge order never changes the outcome:
   * - Deduplicates by canonical awardKey (`scopeKey|achievementId|definitionVersion`).
   * - Stronger trust class always wins (server_verified > server_validated_activity > client_reported > guest_local).
   * - Never double-counts a local provisional award and its server acknowledgement.
   */
  function reconcileAwards(localAwards, serverLedgerRows) {
    const cat = getCatalogue();
    const map = new Map();

    const insertOrUpgrade = (item, isServerRow) => {
      if (!item || typeof item !== 'object') return;
      const scopeKey = item.scopeKey || item.scope_key || 'account';
      const achId = item.achievementId || item.achievement_id;
      const defVer = item.definitionVersion || item.definition_version || '1.0.0';
      if (!achId) return;
      const key = item.awardKey || `${scopeKey}|${achId}|${defVer}`;

      const normalized = {
        awardKey: key,
        achievementId: achId,
        definitionVersion: defVer,
        family: item.family || (cat && cat.getDefinition(achId) ? cat.getDefinition(achId).family : 'musical_milestone'),
        title: item.title || (item.display_payload && item.display_payload.title) || (cat && cat.getDefinition(achId) ? cat.getDefinition(achId).title : achId),
        scopeKey,
        instrumentId: item.instrumentId !== undefined ? item.instrumentId : (item.instrument || null),
        trustClass: item.trustClass || item.trust_class || 'client_reported',
        origin: item.origin || 'account',
        awardedAt: item.awardedAt || item.awarded_at || null,
        localDate: item.localDate || (item.display_payload && item.display_payload.localDate) || null,
        rationale: item.rationale || (item.display_payload && item.display_payload.rationale) || '',
        evidenceBasis: item.evidenceBasis || (item.display_payload && item.display_payload.evidenceBasis) || '',
        evidenceRefs: Array.isArray(item.evidenceRefs) ? item.evidenceRefs : (Array.isArray(item.evidence_refs) ? item.evidence_refs : []),
        details: item.details || (item.display_payload && item.display_payload.details) || {},
        reconciledWithServer: Boolean(isServerRow)
      };

      const existing = map.get(key);
      if (!existing) {
        map.set(key, normalized);
        return;
      }

      const existingRank = cat ? cat.getTrustRank(existing.trustClass) : 1;
      const incomingRank = cat ? cat.getTrustRank(normalized.trustClass) : 1;

      if (incomingRank > existingRank || (incomingRank === existingRank && isServerRow && !existing.reconciledWithServer)) {
        map.set(key, Object.assign({}, existing, normalized, {
          rationale: normalized.rationale || existing.rationale,
          evidenceBasis: normalized.evidenceBasis || existing.evidenceBasis,
          reconciledWithServer: Boolean(existing.reconciledWithServer || isServerRow)
        }));
      }
    };

    (Array.isArray(localAwards) ? localAwards : []).forEach((a) => insertOrUpgrade(a, false));
    (Array.isArray(serverLedgerRows) ? serverLedgerRows : []).forEach((r) => insertOrUpgrade(r, true));

    return Array.from(map.values()).sort((a, b) => a.awardKey.localeCompare(b.awardKey));
  }

  const engineModule = Object.freeze({
    stableHashHex,
    generateDeterministicEventId,
    toLocalDateKey,
    getPreviousLocalDateKey,
    isValidLocalDateKey,
    diffLocalDays,
    validateAchievementEvent,
    isReliableM3Attempt,
    evaluateImprovementRewards,
    evaluatePersonalBests,
    evaluateMusicalMilestones,
    evaluatePracticeConsistency,
    evaluateAllAchievements,
    reconcileAwards
  });

  QCoach.achievementEngine = engineModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = engineModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
