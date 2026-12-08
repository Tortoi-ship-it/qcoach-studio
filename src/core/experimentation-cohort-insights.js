/**
 * QCoach Studio — M6.4-R1 Internal Read-Only Experimentation & Cohort Insights Module
 *
 * Approved Product Owner Decisions (7 Dec 2026): DEC-01 through DEC-08, AGE-01.
 * Remediations implemented: F-01, F-02, F-03, F-04, F-06.
 * - Strictly internal read-only contract/reporting module (NO Admin UI, NO service-role keys).
 * - Assignment unit: authenticated user_id only (guests excluded).
 * - Server-authoritative assignment lifecycle via get_or_create_experiment_assignment RPC.
 * - Non-overlapping experiment layers: onboarding_flow, learn_surface, stage_hud, coach_prompts.
 * - Age-band gate (AGE-01): 'unknown' and 'minor_restricted' FAIL CLOSED.
 * - Subscription/billing/monetisation experiments strictly excluded (DEC-08).
 * - Assignment is NOT exposure: experiment.exposed is recorded ONLY when rendered & visible.
 * - Privacy-preserving cohort reporting (F-03 / DEC-04): formal report-shape allowlist,
 *   distinct-account parent totals (never summing overlapping cells), primary k>=10 +
 *   complementary suppression, integrated cross-window differencing guard, zero raw account IDs.
 *   Note: k=10 is a disclosure-control threshold, not absolute anonymisation.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const EXPERIMENT_LAYERS = Object.freeze([
    'onboarding_flow',
    'learn_surface',
    'stage_hud',
    'coach_prompts'
  ]);

  const EXPERIMENT_STATUSES = Object.freeze([
    'draft',
    'active',
    'paused',
    'completed',
    'terminated'
  ]);

  const ALLOWED_INSTRUMENTS = Object.freeze([
    'ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'
  ]);

  const ALLOWED_REPORT_SHAPES = Object.freeze([
    'experiment_variants',
    'instrument_overview',
    'experiment_by_instrument'
  ]);

  const ALLOWED_DIMENSIONS = Object.freeze([
    'variant',
    'instrument'
  ]);

  const SUPPORTED_WINDOW_POLICIES = Object.freeze([
    'utc_day',
    'iso_week',
    'utc_month'
  ]);

  const COHORT_MIN_K = 10;
  const MAX_COHORT_WINDOW_DAYS = 90;
  const MONETISATION_DENY_RE = /(billing|subscription|paywall|pricing|price|monetis|monetiz|checkout|purchase)/i;
  const KEY_FORMAT_RE = /^[a-z0-9][a-z0-9._-]{2,63}$/;
  const MATURITY_LABEL = 'internal_read_only_pending_privacy_review';

  function fnv1a32(str) {
    const s = String(str || '');
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }

  function computeAssignmentHash(userId, experimentKey, layer, version) {
    const h1 = fnv1a32(`${userId}|${experimentKey}|${layer}|v${version}`);
    const h2 = fnv1a32(`qcoach_m64|${layer}|${userId}|${experimentKey}|${version}`);
    return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
  }

  function validateExperimentDefinition(def) {
    if (!def || typeof def !== 'object') {
      return { ok: false, code: 'INVALID_DEFINITION' };
    }
    const experimentKey = String(def.experimentKey || def.experiment_key || '').trim();
    const layer = String(def.layer || '').trim();
    const status = String(def.status || 'draft').trim();
    const version = Number(def.version || 1);
    const variants = Array.isArray(def.variants) ? def.variants.map((v) => String(v || '').trim()).filter(Boolean) : [];
    const trafficBps = def.trafficAllocationBps !== undefined ? Number(def.trafficAllocationBps) : 10000;
    const exposureRule = String(def.exposureRule || def.exposure_rule || 'variant_rendered_visible').trim();

    if (!KEY_FORMAT_RE.test(experimentKey)) {
      return { ok: false, code: 'INVALID_EXPERIMENT_KEY' };
    }
    if (MONETISATION_DENY_RE.test(experimentKey) || MONETISATION_DENY_RE.test(exposureRule)) {
      return { ok: false, code: 'MONETISATION_EXPERIMENTS_DEFERRED_DEC_08' };
    }
    if (!EXPERIMENT_LAYERS.includes(layer)) {
      return { ok: false, code: 'INVALID_LAYER' };
    }
    if (!EXPERIMENT_STATUSES.includes(status)) {
      return { ok: false, code: 'INVALID_STATUS' };
    }
    if (!Number.isInteger(version) || version < 1) {
      return { ok: false, code: 'INVALID_VERSION' };
    }
    const uniqueVariants = Array.from(new Set(variants));
    if (uniqueVariants.length < 2 || uniqueVariants.length > 8) {
      return { ok: false, code: 'INVALID_VARIANTS' };
    }
    if (!Number.isFinite(trafficBps) || trafficBps < 0 || trafficBps > 10000) {
      return { ok: false, code: 'INVALID_TRAFFIC_ALLOCATION' };
    }
    if (exposureRule !== 'variant_rendered_visible') {
      return { ok: false, code: 'UNSUPPORTED_EXPOSURE_RULE' };
    }
    return {
      ok: true,
      definition: Object.freeze({
        experimentKey,
        layer,
        status,
        version,
        variants: Object.freeze(uniqueVariants),
        trafficAllocationBps: Math.round(trafficBps),
        exposureRule
      })
    };
  }

  function evaluateEligibility(user, consentSnapshot) {
    const uid = (user && typeof user === 'object' && user.id && String(user.id).trim() && String(user.id) !== 'guest')
      ? String(user.id).trim()
      : null;
    if (!uid) {
      return Object.freeze({ eligible: false, reason: 'GUEST_INELIGIBLE' });
    }
    const c = consentSnapshot && typeof consentSnapshot === 'object' ? consentSnapshot : null;
    if (!c || c.loaded !== true || c.exists !== true) {
      return Object.freeze({ eligible: false, reason: 'CONSENT_NOT_CONFIRMED' });
    }
    if (c.userId && String(c.userId) !== uid) {
      return Object.freeze({ eligible: false, reason: 'CROSS_ACCOUNT_MISMATCH' });
    }
    if (c.ageBandFlag === 'minor_restricted') {
      return Object.freeze({ eligible: false, reason: 'AGE_BAND_MINOR_RESTRICTED' });
    }
    if (c.ageBandFlag !== 'adult') {
      return Object.freeze({ eligible: false, reason: 'AGE_BAND_UNKNOWN_FAIL_CLOSED' });
    }
    if (c.analyticsConsent !== true) {
      return Object.freeze({ eligible: false, reason: 'ANALYTICS_CONSENT_REQUIRED' });
    }
    if (c.experimentConsent !== true) {
      return Object.freeze({ eligible: false, reason: 'EXPERIMENT_OPT_IN_REQUIRED' });
    }
    return Object.freeze({
      eligible: true,
      reason: 'ELIGIBLE',
      userId: uid,
      eligibilityEpoch: Number(c.eligibilityEpoch) || 1
    });
  }

  function assignVariantDeterministic(params) {
    const p = params || {};
    const elig = evaluateEligibility(p.user, p.consentSnapshot);
    if (!elig.eligible) {
      return Object.freeze({ assigned: false, reason: elig.reason, assignment: null });
    }
    const val = validateExperimentDefinition(p.experiment);
    if (!val.ok) {
      return Object.freeze({ assigned: false, reason: val.code, assignment: null });
    }
    const exp = val.definition;
    if (exp.status !== 'active') {
      return Object.freeze({ assigned: false, reason: `EXPERIMENT_${exp.status.toUpperCase()}`, assignment: null });
    }

    const uid = elig.userId;
    const existingList = Array.isArray(p.existingAssignments) ? p.existingAssignments : [];

    const priorSame = existingList.find((a) =>
      a && String(a.userId || a.user_id) === uid &&
      String(a.experimentKey || a.experiment_key) === exp.experimentKey
    );
    if (priorSame) {
      return Object.freeze({
        assigned: true,
        reusedExisting: true,
        reason: 'EXISTING_IMMUTABLE_ASSIGNMENT',
        assignment: Object.freeze({
          userId: uid,
          experimentKey: exp.experimentKey,
          layer: exp.layer,
          experimentVersion: Number(priorSame.experimentVersion || priorSame.experiment_version || exp.version),
          eligibilityEpoch: Number(priorSame.eligibilityEpoch || priorSame.eligibility_epoch || elig.eligibilityEpoch),
          variantKey: String(priorSame.variantKey || priorSame.variant_key),
          assignmentHash: String(priorSame.assignmentHash || priorSame.assignment_hash || ''),
          assignedAt: String(priorSame.assignedAt || priorSame.assigned_at || '')
        })
      });
    }

    const activeSet = p.activeExperimentKeys instanceof Set ? p.activeExperimentKeys : null;
    const layerConflict = existingList.find((a) => {
      if (!a || String(a.userId || a.user_id) !== uid) return false;
      if (String(a.layer) !== exp.layer) return false;
      const key = String(a.experimentKey || a.experiment_key);
      if (key === exp.experimentKey) return false;
      return activeSet ? activeSet.has(key) : true;
    });
    if (layerConflict) {
      return Object.freeze({ assigned: false, reason: 'LAYER_OVERLAP_BLOCKED', assignment: null });
    }

    const hashHex = computeAssignmentHash(uid, exp.experimentKey, exp.layer, exp.version);
    const bucketBps = fnv1a32(`bps|${hashHex}`) % 10000;
    if (bucketBps >= exp.trafficAllocationBps) {
      return Object.freeze({ assigned: false, reason: 'OUTSIDE_TRAFFIC_ALLOCATION', assignment: null });
    }
    const variantIdx = fnv1a32(`var|${hashHex}`) % exp.variants.length;
    const variantKey = exp.variants[variantIdx];
    const nowIso = typeof p.nowIso === 'string' ? p.nowIso : new Date().toISOString();

    return Object.freeze({
      assigned: true,
      reusedExisting: false,
      reason: 'ASSIGNED_DETERMINISTIC',
      assignment: Object.freeze({
        userId: uid,
        experimentKey: exp.experimentKey,
        layer: exp.layer,
        experimentVersion: exp.version,
        eligibilityEpoch: elig.eligibilityEpoch,
        variantKey,
        assignmentHash: hashHex,
        assignedAt: nowIso
      })
    });
  }

  /**
   * F-02: Records experiment.exposed ONLY when rendered === true && visible === true,
   * consent & adult eligibility pass at emission time, and metadata includes rendered_visible: true
   * for server-authoritative ingestion validation.
   */
  function recordExposure(params) {
    const p = params || {};
    if (p.rendered !== true || p.visible !== true) {
      return Object.freeze({ exposed: false, reason: 'NOT_RENDERED_OR_NOT_VISIBLE' });
    }
    const elig = evaluateEligibility(p.user, p.consentSnapshot);
    if (!elig.eligible) {
      return Object.freeze({ exposed: false, reason: elig.reason });
    }
    const val = validateExperimentDefinition(p.experiment);
    if (!val.ok || val.definition.status !== 'active') {
      return Object.freeze({ exposed: false, reason: val.ok ? 'EXPERIMENT_NOT_ACTIVE' : val.code });
    }
    const exp = val.definition;
    const assign = p.assignment;
    if (!assign || String(assign.userId) !== elig.userId || String(assign.experimentKey) !== exp.experimentKey) {
      return Object.freeze({ exposed: false, reason: 'ASSIGNMENT_MISMATCH' });
    }
    if (assign.layer && String(assign.layer) !== exp.layer) {
      return Object.freeze({ exposed: false, reason: 'LAYER_MISMATCH' });
    }
    if (assign.experimentVersion && Number(assign.experimentVersion) !== exp.version) {
      return Object.freeze({ exposed: false, reason: 'VERSION_MISMATCH' });
    }

    const epoch = Number(assign.eligibilityEpoch || elig.eligibilityEpoch || 1);
    const dedupeKey = `exp_exposed:${elig.userId}:${exp.experimentKey}:v${exp.version}:e${epoch}:${assign.variantKey}`;
    const dedupeSet = p.dedupeSet instanceof Set ? p.dedupeSet : null;
    if (dedupeSet && dedupeSet.has(dedupeKey)) {
      return Object.freeze({ exposed: false, duplicate: true, reason: 'DUPLICATE_EXPOSURE_SUPPRESSED', dedupeKey });
    }

    const analyticsClient = p.analyticsClient || QCoach.analytics || null;
    if (!analyticsClient || typeof analyticsClient.recordEvent !== 'function') {
      return Object.freeze({ exposed: false, reason: 'ANALYTICS_CLIENT_UNAVAILABLE' });
    }

    const res = analyticsClient.recordEvent({
      clientEventId: `exp_${fnv1a32(dedupeKey).toString(16)}_${exp.experimentKey.slice(0, 24)}`,
      eventName: 'experiment.exposed',
      appSurface: p.surface || 'learn',
      instrumentId: p.instrumentId || null,
      entityId: exp.experimentKey,
      metadata: {
        experiment_key: exp.experimentKey,
        layer: exp.layer,
        variant_key: assign.variantKey,
        experiment_version: exp.version,
        exposure_rule: exp.exposureRule,
        rendered_visible: true
      }
    }, { user: p.user, storage: p.storage });

    if (res && res.queued) {
      if (dedupeSet) dedupeSet.add(dedupeKey);
      return Object.freeze({ exposed: true, reason: 'EXPOSED_QUEUED', dedupeKey, event: res.event });
    }
    return Object.freeze({ exposed: false, reason: (res && res.reason) || 'RECORD_REJECTED' });
  }

  /**
   * F-03 / DEC-04: Primary k>=10 + complementary suppression across parent/child hierarchy.
   * Uses explicit distinct parentUniqueAccounts when provided (never sums overlapping cells).
   * Suppresses parent total if subtraction could reveal a suppressed count < minK.
   */
  function applyKAndComplementarySuppression(rawCells, opts) {
    const o = opts || {};
    const minK = typeof o.minK === 'number' && o.minK >= COHORT_MIN_K ? o.minK : COHORT_MIN_K;
    const list = Array.isArray(rawCells) ? rawCells : [];

    const working = list.map((cell, idx) => {
      const uniqueCount = Math.max(0, Math.floor(Number(cell && cell.uniqueAccountCount) || 0));
      const eventCount = Math.max(0, Math.floor(Number(cell && cell.eventCount) || 0));
      const numericValue = (cell && typeof cell.valueNumeric === 'number' && Number.isFinite(cell.valueNumeric))
        ? cell.valueNumeric
        : null;
      const primarySuppressed = uniqueCount < minK;
      return {
        idx,
        key: String((cell && cell.key) || `cell_${idx}`),
        label: String((cell && cell.label) || (cell && cell.key) || `cell_${idx}`),
        uniqueCount,
        eventCount,
        numericValue,
        suppressed: primarySuppressed,
        suppressionReason: primarySuppressed ? 'below_k_threshold' : null
      };
    });

    const sumChildren = working.reduce((acc, c) => acc + c.uniqueCount, 0);
    const distinctParentTotal = (typeof o.parentUniqueAccounts === 'number' && Number.isFinite(o.parentUniqueAccounts))
      ? Math.max(0, Math.floor(o.parentUniqueAccounts))
      : sumChildren;

    const primarySuppressedCells = working.filter((c) => c.suppressed);
    const reportableCells = working.filter((c) => !c.suppressed);

    let parentSuppressed = false;
    if (distinctParentTotal < minK) {
      parentSuppressed = true;
      working.forEach((c) => {
        c.suppressed = true;
        if (!c.suppressionReason) c.suppressionReason = 'parent_below_k_threshold';
      });
    } else if (primarySuppressedCells.length === 1) {
      if (reportableCells.length >= 1) {
        const sortedReportable = reportableCells.slice().sort((a, b) => a.uniqueCount - b.uniqueCount || a.key.localeCompare(b.key));
        const partner = sortedReportable[0];
        partner.suppressed = true;
        partner.suppressionReason = 'complementary_suppression';
      } else {
        parentSuppressed = true;
      }
    }

    const remainingReportable = working.filter((c) => !c.suppressed);
    const suppressedAfterComp = working.filter((c) => c.suppressed);
    const visibleSum = remainingReportable.reduce((acc, c) => acc + c.uniqueCount, 0);

    // If any child is suppressed and subtracting visible children from parent total would yield < minK
    // (or if zero reportable children remain), suppress the parent total too!
    if (working.length > 0 && remainingReportable.length === 0) {
      parentSuppressed = true;
    } else if (suppressedAfterComp.length > 0 && (distinctParentTotal - visibleSum) < minK) {
      parentSuppressed = true;
    }

    const cells = working.map((c) => Object.freeze({
      key: c.key,
      label: c.label,
      suppressed: c.suppressed,
      suppressionReason: c.suppressionReason,
      uniqueAccountCount: c.suppressed ? null : c.uniqueCount,
      eventCount: c.suppressed ? null : c.eventCount,
      valueNumeric: c.suppressed ? null : c.numericValue
    }));

    return Object.freeze({
      minK,
      parentSuppressed,
      totalUniqueAccounts: parentSuppressed ? null : distinctParentTotal,
      reportableCellCount: remainingReportable.length,
      suppressedCellCount: working.length - remainingReportable.length,
      cells: Object.freeze(cells)
    });
  }

  // R3-01: Unforgeable module-private provenance registry (WeakMap).
  // Arbitrary caller-supplied objects or forged windowMeta are never trusted.
  const REPORT_PROVENANCE = new WeakMap();
  let reportSequenceCounter = 0;

  /**
   * R3-01: Stateful cross-report disclosure ledger enforcing a single consistent
   * non-overlapping partition policy across all reports released in a scope.
   */
  function createDisclosureLedger(opts) {
    const o = opts || {};
    const scopeId = String(o.scopeId || 'default_reporting_scope').trim() || 'default_reporting_scope';
    const entries = [];

    function checkAndRecord(candidate) {
      const c = candidate || {};
      const isUnbounded = c.startMs === null || c.endMs === null;

      // Exact idempotent repeat check (releases zero new information)
      for (const e of entries) {
        if (
          e.windowPolicy === c.windowPolicy &&
          e.bucketKey === c.bucketKey &&
          e.startMs === c.startMs &&
          e.endMs === c.endMs &&
          e.reportShape === c.reportShape &&
          e.metricId === c.metricId &&
          e.cohortId === c.cohortId &&
          e.cohortVersion === c.cohortVersion &&
          e.instrumentBoundary === c.instrumentBoundary &&
          e.experimentKey === c.experimentKey &&
          e.experimentVersion === c.experimentVersion
        ) {
          return Object.freeze({ ok: true, idempotentRepeat: true, code: null });
        }
      }

      for (const e of entries) {
        const eUnbounded = e.startMs === null || e.endMs === null;
        if (isUnbounded || eUnbounded) {
          return Object.freeze({ ok: false, code: 'DISCLOSURE_UNBOUNDED_MIXING_BLOCKED' });
        }
        const overlaps = !(c.endMs < e.startMs || e.endMs < c.startMs);
        if (overlaps) {
          if (e.windowPolicy !== c.windowPolicy) {
            return Object.freeze({ ok: false, code: 'DISCLOSURE_GRANULARITY_CONFLICT' });
          }
          if (
            e.reportShape !== c.reportShape ||
            e.metricId !== c.metricId ||
            e.cohortId !== c.cohortId ||
            e.cohortVersion !== c.cohortVersion ||
            e.instrumentBoundary !== c.instrumentBoundary ||
            e.experimentKey !== c.experimentKey ||
            e.experimentVersion !== c.experimentVersion
          ) {
            return Object.freeze({ ok: false, code: 'DISCLOSURE_ALTERNATE_SHAPE_OR_METRIC_BLOCKED' });
          }
          return Object.freeze({ ok: false, code: 'OVERLAPPING_OR_NESTED_WINDOW_DISALLOWED' });
        }
      }

      entries.push(Object.freeze({
        windowPolicy: c.windowPolicy,
        bucketKey: c.bucketKey,
        startMs: c.startMs,
        endMs: c.endMs,
        reportShape: c.reportShape,
        metricId: c.metricId,
        cohortId: c.cohortId,
        cohortVersion: c.cohortVersion,
        instrumentBoundary: c.instrumentBoundary,
        experimentKey: c.experimentKey,
        experimentVersion: c.experimentVersion
      }));
      return Object.freeze({ ok: true, idempotentRepeat: false, code: null });
    }

    return Object.freeze({
      scopeId,
      checkAndRecord,
      getReleaseCount: () => entries.length
    });
  }

  // R4-02: Private, non-exported, non-resettable internal ledger for local non-authoritative previews.
  // Callers cannot create, inject, replace, mutate, or reset disclosure history.
  const internalLocalPreviewLedger = createDisclosureLedger({ scopeId: 'local_non_authoritative_preview_scope' });

  function validateProvenancePair(provA, provB) {
    if (!provA || !provB) {
      return Object.freeze({ ok: false, code: 'UNTRUSTED_OR_FORGED_PROVENANCE' });
    }
    if (
      !provA.windowPolicy || !provB.windowPolicy ||
      provA.startMs === null || provA.endMs === null ||
      provB.startMs === null || provB.endMs === null ||
      !Number.isFinite(provA.startMs) || !Number.isFinite(provA.endMs) ||
      !Number.isFinite(provB.startMs) || !Number.isFinite(provB.endMs)
    ) {
      return Object.freeze({ ok: false, code: 'MISSING_WINDOW_PROVENANCE' });
    }
    if (provA.windowPolicy !== provB.windowPolicy) {
      return Object.freeze({ ok: false, code: 'NESTED_OR_MIXED_WINDOW_POLICY_DISALLOWED' });
    }
    if (
      provA.reportShape !== provB.reportShape ||
      provA.metricId !== provB.metricId ||
      provA.cohortId !== provB.cohortId ||
      provA.cohortVersion !== provB.cohortVersion ||
      provA.instrumentBoundary !== provB.instrumentBoundary ||
      provA.experimentKey !== provB.experimentKey ||
      provA.experimentVersion !== provB.experimentVersion ||
      provA.disclosureScopeId !== provB.disclosureScopeId ||
      Boolean(provA.authoritative) !== Boolean(provB.authoritative)
    ) {
      return Object.freeze({ ok: false, code: 'MISMATCHED_COMPARISON_OPERANDS' });
    }
    const overlaps = !(provB.endMs < provA.startMs || provA.endMs < provB.startMs);
    if (overlaps) {
      return Object.freeze({ ok: false, code: 'OVERLAPPING_OR_NESTED_WINDOW_DISALLOWED' });
    }
    return Object.freeze({ ok: true, code: null });
  }

  /**
   * R3-01: Fail-closed window comparison.
   * Requires both operands to carry module-bound immutable provenance from buildCohortReport().
   * Rejects forged objects, missing metadata, mismatched shapes/metrics/cohorts/versions,
   * mixed policies, and overlapping/nested windows.
   */
  function compareWindowTotalsSafe(windowAResult, windowBResult, minK) {
    const k = typeof minK === 'number' && minK >= COHORT_MIN_K ? minK : COHORT_MIN_K;
    const provA = (windowAResult && typeof windowAResult === 'object') ? REPORT_PROVENANCE.get(windowAResult) : null;
    const provB = (windowBResult && typeof windowBResult === 'object') ? REPORT_PROVENANCE.get(windowBResult) : null;
    const pairCheck = validateProvenancePair(provA, provB);
    if (!pairCheck.ok) {
      return Object.freeze({ ok: false, suppressed: true, deltaUniqueAccounts: null, reason: pairCheck.code });
    }

    const repA = (windowAResult && windowAResult.report && typeof windowAResult.report === 'object')
      ? windowAResult.report
      : windowAResult;
    const repB = (windowBResult && windowBResult.report && typeof windowBResult.report === 'object')
      ? windowBResult.report
      : windowBResult;

    const a = repA && !repA.parentSuppressed ? repA.totalUniqueAccounts : null;
    const b = repB && !repB.parentSuppressed ? repB.totalUniqueAccounts : null;
    if (a === null || b === null) {
      return Object.freeze({ ok: true, suppressed: true, deltaUniqueAccounts: null, reason: 'operand_suppressed' });
    }
    const delta = Math.abs(a - b);
    if (delta > 0 && delta < k) {
      return Object.freeze({ ok: true, suppressed: true, deltaUniqueAccounts: null, reason: 'differencing_risk_below_k' });
    }
    return Object.freeze({ ok: true, suppressed: false, deltaUniqueAccounts: b - a, reason: null });
  }

  /**
   * R2-02: Validates and resolves a disjoint, non-overlapping UTC calendar bucket.
   * Rejects arbitrary, shifted, overlapping, or nested windows fail-closed.
   */
  function resolveSupportedWindowBucket(spec) {
    const policy = String((spec && spec.windowPolicy) || '').trim();
    const hasExplicitBounds = Boolean(spec && (spec.windowStartIso || spec.windowEndIso));

    // If neither policy nor explicit bounds provided, default to unbounded single-snapshot report (no cross-window slicing)
    if (!policy && !hasExplicitBounds) {
      return Object.freeze({ ok: true, windowPolicy: null, bucketKey: null, startMs: null, endMs: null });
    }

    if (policy && !SUPPORTED_WINDOW_POLICIES.includes(policy)) {
      return Object.freeze({ ok: false, code: 'UNSUPPORTED_WINDOW_POLICY' });
    }

    // Parse start date from bucketStartDate (YYYY-MM-DD) or windowStartIso
    const rawStart = (spec && (spec.bucketStartDate || spec.windowStartIso)) || '';
    const startMs = Date.parse(rawStart.length === 10 ? `${rawStart}T00:00:00.000Z` : rawStart);
    if (!Number.isFinite(startMs)) {
      return Object.freeze({ ok: false, code: 'INVALID_TIME_WINDOW' });
    }
    const dStart = new Date(startMs);
    if (dStart.getUTCHours() !== 0 || dStart.getUTCMinutes() !== 0 || dStart.getUTCSeconds() !== 0 || dStart.getUTCMilliseconds() !== 0) {
      return Object.freeze({ ok: false, code: 'UNSUPPORTED_WINDOW_BOUNDARY' });
    }

    let resolvedPolicy = policy;
    if (!resolvedPolicy && hasExplicitBounds) {
      // Infer policy strictly only if bounds match an exact canonical disjoint UTC calendar bucket
      const rawEnd = spec.windowEndIso || '';
      const endMs = Date.parse(rawEnd);
      if (!Number.isFinite(endMs) || endMs < startMs) {
        return Object.freeze({ ok: false, code: 'INVALID_TIME_WINDOW' });
      }
      const dEnd = new Date(endMs);
      const isEndOfUtcDay = dEnd.getUTCHours() === 23 && dEnd.getUTCMinutes() === 59 && dEnd.getUTCSeconds() === 59;
      if (!isEndOfUtcDay) {
        return Object.freeze({ ok: false, code: 'UNSUPPORTED_WINDOW_BOUNDARY' });
      }
      const daySpan = Math.round((Date.UTC(dEnd.getUTCFullYear(), dEnd.getUTCMonth(), dEnd.getUTCDate()) -
        Date.UTC(dStart.getUTCFullYear(), dStart.getUTCMonth(), dStart.getUTCDate())) / 86400000) + 1;
      if (daySpan === 1) {
        resolvedPolicy = 'utc_day';
      } else if (daySpan === 7 && dStart.getUTCDay() === 1) {
        resolvedPolicy = 'iso_week';
      } else {
        const lastDayOfMonth = new Date(Date.UTC(dStart.getUTCFullYear(), dStart.getUTCMonth() + 1, 0)).getUTCDate();
        if (dStart.getUTCDate() === 1 && dEnd.getUTCFullYear() === dStart.getUTCFullYear() &&
            dEnd.getUTCMonth() === dStart.getUTCMonth() && dEnd.getUTCDate() === lastDayOfMonth) {
          resolvedPolicy = 'utc_month';
        } else {
          return Object.freeze({ ok: false, code: 'UNSUPPORTED_WINDOW_BOUNDARY' });
        }
      }
    }

    let canonicalEndMs;
    if (resolvedPolicy === 'utc_day') {
      canonicalEndMs = Date.UTC(dStart.getUTCFullYear(), dStart.getUTCMonth(), dStart.getUTCDate(), 23, 59, 59, 999);
    } else if (resolvedPolicy === 'iso_week') {
      if (dStart.getUTCDay() !== 1) { // Monday = 1
        return Object.freeze({ ok: false, code: 'UNSUPPORTED_WINDOW_BOUNDARY' });
      }
      canonicalEndMs = Date.UTC(dStart.getUTCFullYear(), dStart.getUTCMonth(), dStart.getUTCDate() + 6, 23, 59, 59, 999);
    } else if (resolvedPolicy === 'utc_month') {
      if (dStart.getUTCDate() !== 1) {
        return Object.freeze({ ok: false, code: 'UNSUPPORTED_WINDOW_BOUNDARY' });
      }
      const lastDay = new Date(Date.UTC(dStart.getUTCFullYear(), dStart.getUTCMonth() + 1, 0)).getUTCDate();
      canonicalEndMs = Date.UTC(dStart.getUTCFullYear(), dStart.getUTCMonth(), lastDay, 23, 59, 59, 999);
    } else {
      return Object.freeze({ ok: false, code: 'UNSUPPORTED_WINDOW_POLICY' });
    }

    if (spec && spec.windowEndIso) {
      const suppliedEnd = Date.parse(spec.windowEndIso);
      if (!Number.isFinite(suppliedEnd) || Math.abs(suppliedEnd - canonicalEndMs) > 1000) {
        return Object.freeze({ ok: false, code: 'UNSUPPORTED_WINDOW_BOUNDARY' });
      }
    }

    const yyyy = dStart.getUTCFullYear();
    const mm = String(dStart.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dStart.getUTCDate()).padStart(2, '0');
    return Object.freeze({
      ok: true,
      windowPolicy: resolvedPolicy,
      bucketKey: `${resolvedPolicy}:${yyyy}-${mm}-${dd}`,
      startMs,
      endMs: canonicalEndMs
    });
  }

  /**
   * F-03 / R2-01 / R2-02: Formal Cohort Report builder enforcing:
   * - Strict query-shape & dimension allowlists (no arbitrary filters).
   * - R2-01: Experiment report shapes ('experiment_variants', 'experiment_by_instrument')
   *   consume ONLY valid, metadata-verified 'experiment.exposed' events (never ordinary practice events).
   * - R2-02: Supported disjoint UTC calendar window policy enforced at report-generation boundary;
   *   overlapping/nested/shifted window comparisons are rejected fail-closed.
   * - Distinct-account parent totals + primary k>=10 + complementary suppression.
   */
  function buildCohortReport(params) {
    const p = params || {};
    const spec = p.cohortSpec && typeof p.cohortSpec === 'object' ? p.cohortSpec : {};
    const reportShape = String(spec.reportShape || 'experiment_variants').trim();
    if (!ALLOWED_REPORT_SHAPES.includes(reportShape)) {
      return Object.freeze({ ok: false, code: 'UNSUPPORTED_REPORT_SHAPE', report: null });
    }
    if (Array.isArray(spec.dimensions)) {
      for (const dim of spec.dimensions) {
        if (!ALLOWED_DIMENSIONS.includes(String(dim))) {
          return Object.freeze({ ok: false, code: 'UNAPPROVED_DIMENSION', dimension: String(dim), report: null });
        }
      }
    }
    if (spec.customFilters && typeof spec.customFilters === 'object' && Object.keys(spec.customFilters).length > 0) {
      return Object.freeze({ ok: false, code: 'ARBITRARY_FILTERS_DISALLOWED', report: null });
    }

    // R2-02: Enforce supported disjoint UTC calendar window policy at report boundary
    const win = resolveSupportedWindowBucket(spec);
    if (!win.ok) {
      return Object.freeze({ ok: false, code: win.code, report: null });
    }

    const cohortId = String(spec.cohortId || 'default_cohort_v1');
    const cohortVersion = Number(spec.version || 1);
    const membershipMode = spec.membershipMode === 'rolling' ? 'rolling' : 'fixed';
    const instrumentFilter = spec.instrumentId && ALLOWED_INSTRUMENTS.includes(spec.instrumentId)
      ? spec.instrumentId
      : 'all';
    const isExperimentReport = reportShape === 'experiment_variants' || reportShape === 'experiment_by_instrument';
    const metricId = isExperimentReport ? 'experiment.exposed' : String(spec.metricId || 'analytics_overview');
    const expKeySpec = spec.experimentKey ? String(spec.experimentKey) : null;
    const expVerSpec = spec.experimentVersion ? Number(spec.experimentVersion) : null;
    // R4-02: Reject any caller-supplied ledger or governance scope fail-closed.
    if (p.disclosureLedger !== undefined || p.governanceScope !== undefined || p.p_governance_scope !== undefined) {
      return Object.freeze({ ok: false, code: 'CALLER_CONTROLLED_DISCLOSURE_STATE_DISALLOWED', report: null });
    }
    const ledger = internalLocalPreviewLedger;
    const disclosureScopeId = ledger.scopeId;

    // R3-01: Mandatory unforgeable provenance validation for any comparison operand.
    // Never skip validation if metadata is absent; never trust caller-supplied previousWindowMeta.
    if (p.previousWindowReport !== undefined && p.previousWindowReport !== null) {
      const prevProv = (typeof p.previousWindowReport === 'object')
        ? REPORT_PROVENANCE.get(p.previousWindowReport)
        : null;
      const currentCandidateProv = {
        windowPolicy: win.windowPolicy,
        bucketKey: win.bucketKey,
        startMs: win.startMs,
        endMs: win.endMs,
        reportShape,
        metricId,
        cohortId,
        cohortVersion,
        instrumentBoundary: instrumentFilter,
        experimentKey: expKeySpec,
        experimentVersion: expVerSpec,
        disclosureScopeId,
        authoritative: false
      };
      const pairCheck = validateProvenancePair(prevProv, currentCandidateProv);
      if (!pairCheck.ok) {
        return Object.freeze({ ok: false, code: pairCheck.code, report: null });
      }
    }

    // R3-01: Cross-report disclosure-control ledger check before releasing any cohort output
    const ledgerCheck = ledger.checkAndRecord({
      windowPolicy: win.windowPolicy,
      bucketKey: win.bucketKey,
      startMs: win.startMs,
      endMs: win.endMs,
      reportShape,
      metricId,
      cohortId,
      cohortVersion,
      instrumentBoundary: instrumentFilter,
      experimentKey: expKeySpec,
      experimentVersion: expVerSpec
    });
    if (!ledgerCheck.ok) {
      return Object.freeze({ ok: false, code: ledgerCheck.code, report: null });
    }

    // Index allowed experiment definitions if supplied (R2-01)
    const defMap = new Map();
    if (Array.isArray(p.definitions)) {
      for (const rawDef of p.definitions) {
        const v = validateExperimentDefinition(rawDef);
        if (v.ok) defMap.set(v.definition.experimentKey, v.definition);
      }
    }

    const profiles = p.consentedProfiles && typeof p.consentedProfiles === 'object' ? p.consentedProfiles : {};
    const events = Array.isArray(p.events) ? p.events : [];

    const parentAccountSet = new Set();
    const buckets = new Map();
    let excludedInvalidEventCount = 0;

    for (const ev of events) {
      if (!ev || typeof ev !== 'object') continue;
      const uid = ev.user_id || ev.userId;
      if (!uid || String(uid) === 'guest') continue;
      const pref = profiles[String(uid)];
      const evName = String(ev.event_name || ev.eventName || '').trim();
      const isExpEvent = evName === 'experiment.exposed';

      // R2-01: Experiment report shapes consume ONLY valid 'experiment.exposed' events
      if (isExperimentReport) {
        if (!isExpEvent) {
          excludedInvalidEventCount += 1;
          continue;
        }
        if (!pref || pref.analyticsConsent !== true || pref.experimentConsent !== true || pref.ageBandFlag !== 'adult') {
          excludedInvalidEventCount += 1;
          continue;
        }
        const md = (ev.metadata && typeof ev.metadata === 'object') ? ev.metadata : null;
        if (!md) {
          excludedInvalidEventCount += 1;
          continue;
        }
        const expKey = String(md.experiment_key || '').trim();
        const expLayer = String(md.layer || '').trim();
        const expVariant = String(md.variant_key || '').trim();
        const expVersion = Number(md.experiment_version);
        const expRule = String(md.exposure_rule || '').trim();
        const renderedVisible = md.rendered_visible === true;

        if (!KEY_FORMAT_RE.test(expKey) ||
            MONETISATION_DENY_RE.test(expKey) ||
            !EXPERIMENT_LAYERS.includes(expLayer) ||
            !expVariant ||
            !Number.isInteger(expVersion) || expVersion < 1 ||
            expRule !== 'variant_rendered_visible' ||
            !renderedVisible) {
          excludedInvalidEventCount += 1;
          continue;
        }
        if (spec.experimentKey && expKey !== String(spec.experimentKey)) {
          excludedInvalidEventCount += 1;
          continue;
        }
        if (spec.experimentVersion && expVersion !== Number(spec.experimentVersion)) {
          excludedInvalidEventCount += 1;
          continue;
        }
        if (defMap.size > 0) {
          const def = defMap.get(expKey);
          if (!def || def.layer !== expLayer || def.version !== expVersion || !def.variants.includes(expVariant)) {
            excludedInvalidEventCount += 1;
            continue;
          }
        }
      } else {
        // instrument_overview: retains non-experiment practice/analytics overview semantics
        if (isExpEvent) continue;
        if (!pref || pref.analyticsConsent !== true || pref.ageBandFlag === 'minor_restricted') continue;
      }

      const ts = Date.parse(ev.client_occurred_at || ev.clientOccurredAt || '');
      if (win.startMs !== null && (!Number.isFinite(ts) || ts < win.startMs)) continue;
      if (win.endMs !== null && (!Number.isFinite(ts) || ts > win.endMs)) continue;

      const evInstRaw = ev.instrument_id || ev.instrumentId || null;
      const evInst = evInstRaw ? String(evInstRaw).trim().toLowerCase() : null;
      if (reportShape === 'experiment_by_instrument' && (!evInst || !ALLOWED_INSTRUMENTS.includes(evInst))) {
        excludedInvalidEventCount += 1;
        continue;
      }
      if (instrumentFilter !== 'all' && evInst !== instrumentFilter) continue;

      parentAccountSet.add(String(uid));

      let segKey;
      if (reportShape === 'instrument_overview') {
        segKey = String(evInst || 'all');
      } else if (reportShape === 'experiment_by_instrument') {
        segKey = `${String(ev.metadata.variant_key).trim()}::${evInst}`;
      } else {
        segKey = String(ev.metadata.variant_key).trim();
      }

      if (!buckets.has(segKey)) {
        buckets.set(segKey, { key: segKey, label: segKey, accounts: new Set(), eventCount: 0, activeMs: 0 });
      }
      const b = buckets.get(segKey);
      b.accounts.add(String(uid));
      b.eventCount += 1;
      if (typeof ev.active_play_ms === 'number' && Number.isFinite(ev.active_play_ms)) {
        b.activeMs += ev.active_play_ms;
      }
    }

    const rawCells = Array.from(buckets.values()).map((b) => ({
      key: b.key,
      label: b.label,
      uniqueAccountCount: b.accounts.size,
      eventCount: b.eventCount,
      valueNumeric: b.activeMs > 0 ? b.activeMs : null
    }));

    const suppressedResult = applyKAndComplementarySuppression(rawCells, {
      minK: COHORT_MIN_K,
      parentUniqueAccounts: parentAccountSet.size
    });

    reportSequenceCounter += 1;
    const provenance = Object.freeze({
      reportId: `rpt_${reportSequenceCounter}`,
      windowPolicy: win.windowPolicy,
      bucketKey: win.bucketKey,
      startMs: win.startMs,
      endMs: win.endMs,
      reportShape,
      metricId,
      cohortId,
      cohortVersion,
      membershipMode,
      instrumentBoundary: instrumentFilter,
      experimentKey: expKeySpec,
      experimentVersion: expVerSpec,
      disclosureScopeId,
      authoritative: false
    });
    REPORT_PROVENANCE.set(suppressedResult, provenance);

    const windowComparison = (p.previousWindowReport !== undefined && p.previousWindowReport !== null)
      ? compareWindowTotalsSafe(p.previousWindowReport, suppressedResult, COHORT_MIN_K)
      : null;

    const envelope = Object.freeze({
      ok: true,
      authoritative: false,
      reportAuthority: 'local_non_authoritative_preview',
      privacyEnforcementBoundary: 'server_rpc_required_for_authoritative_release',
      schemaVersion: 5,
      reportId: provenance.reportId,
      reportShape,
      metricId,
      cohortId,
      cohortVersion,
      membershipMode,
      instrumentBoundary: instrumentFilter,
      disclosureScopeId,
      windowMeta: Object.freeze({
        windowPolicy: win.windowPolicy,
        bucketKey: win.bucketKey,
        startMs: win.startMs,
        endMs: win.endMs
      }),
      excludedInvalidEventCount,
      maturityLabel: MATURITY_LABEL,
      privacyReviewPending: true,
      windowComparison,
      limitations: Object.freeze([
        'Experiment report shapes consume only metadata-validated experiment.exposed events; exposure visibility is client-reported with server-side assignment/definition validation.',
        'Supported window queries are restricted to disjoint UTC calendar buckets (utc_day, iso_week, utc_month) governed by a cross-report disclosure ledger; overlapping, mixed-granularity, or alternate-shape combinations are rejected fail-closed.',
        'Cross-window comparisons require module-bound unforgeable provenance with matching policy, metric, report shape, cohort identity, and version.',
        'Parent totals count distinct deduplicated accounts at the parent level and never sum overlapping child segments.',
        'Cells below k=10 unique accounts and complementary siblings are suppressed; k=10 is a disclosure-control threshold and not absolute anonymisation.',
        'Internal read-only report only; not authorised for production activation before Privacy and Counsel sign-off.'
      ]),
      report: suppressedResult
    });
    REPORT_PROVENANCE.set(envelope, provenance);
    return envelope;
  }

  /**
   * R4-02 / R4-04: Single authoritative JS reporting entry point.
   * Routes exclusively through the server-side SQL disclosure gateway RPC
   * (public.get_safe_analytics_rollup_window) without accepting any caller-supplied
   * governance scope or client-side disclosure ledger. Fails closed when unavailable.
   */
  async function fetchAuthoritativeCohortReport(params) {
    const p = params || {};
    if (
      p.disclosureLedger !== undefined ||
      p.governanceScope !== undefined ||
      p.p_governance_scope !== undefined ||
      p.previousWindowMeta !== undefined
    ) {
      return Object.freeze({ ok: false, authoritative: false, code: 'CALLER_CONTROLLED_DISCLOSURE_STATE_DISALLOWED', report: null });
    }

    const sb = p.supabaseClient || null;
    if (!sb || typeof sb.rpc !== 'function') {
      return Object.freeze({ ok: false, authoritative: false, code: 'AUTHORITATIVE_REPORTING_BOUNDARY_UNAVAILABLE', report: null });
    }

    const win = resolveSupportedWindowBucket({
      windowPolicy: p.windowPolicy,
      bucketStartDate: p.bucketStartDate,
      windowStartIso: p.windowStartIso,
      windowEndIso: p.windowEndIso
    });
    if (!win.ok || win.startMs === null || win.endMs === null) {
      return Object.freeze({ ok: false, authoritative: false, code: win.ok ? 'MISSING_WINDOW_PROVENANCE' : win.code, report: null });
    }

    const metricId = String(p.metricId || '').trim();
    if (!metricId) {
      return Object.freeze({ ok: false, authoritative: false, code: 'MISSING_METRIC_ID', report: null });
    }
    const reportShape = String(p.reportShape || 'metric_by_instrument_segment').trim();
    const consumerId = String(p.consumerId || 'service_role').trim() || 'service_role';

    try {
      const rpcRes = await sb.rpc('get_safe_analytics_rollup_window', {
        p_window_policy: win.windowPolicy,
        p_bucket_start: String(p.bucketStartDate || new Date(win.startMs).toISOString().slice(0, 10)),
        p_metric_id: metricId,
        p_report_shape: reportShape,
        p_consumer_id: consumerId
      });
      if (!rpcRes || rpcRes.error || !rpcRes.data || rpcRes.data.ok !== true) {
        return Object.freeze({
          ok: false,
          authoritative: false,
          code: (rpcRes && rpcRes.error && rpcRes.error.message) || 'AUTHORITATIVE_DISCLOSURE_REJECTED',
          report: null
        });
      }
      const data = rpcRes.data;
      if (data.authoritative !== true || data.governance_scope !== 'canonical_qcoach_reporting') {
        return Object.freeze({ ok: false, authoritative: false, code: 'UNTRUSTED_SERVER_SCOPE_RESPONSE', report: null });
      }

      reportSequenceCounter += 1;
      const reportBody = Object.freeze({
        parentSuppressed: Boolean(data.parent_suppressed),
        totalUniqueAccounts: data.parent_suppressed ? null : data.parent_unique_accounts,
        cells: Object.freeze(Array.isArray(data.cells) ? data.cells : [])
      });
      const provenance = Object.freeze({
        reportId: `auth_rpt_${reportSequenceCounter}`,
        windowPolicy: win.windowPolicy,
        bucketKey: win.bucketKey,
        startMs: win.startMs,
        endMs: win.endMs,
        reportShape: String(data.report_shape || reportShape),
        metricId: String(data.metric_id || metricId),
        cohortId: 'server_canonical_rollup',
        cohortVersion: 1,
        instrumentBoundary: 'all',
        experimentKey: null,
        experimentVersion: null,
        disclosureScopeId: String(data.governance_scope),
        authoritative: true
      });
      REPORT_PROVENANCE.set(reportBody, provenance);

      const envelope = Object.freeze({
        ok: true,
        authoritative: true,
        reportAuthority: 'server_authoritative_disclosure_gateway',
        governanceScope: String(data.governance_scope),
        idempotentRepeat: Boolean(data.idempotent_repeat),
        reportId: provenance.reportId,
        reportShape: provenance.reportShape,
        metricId: provenance.metricId,
        windowMeta: Object.freeze({
          windowPolicy: win.windowPolicy,
          bucketKey: win.bucketKey,
          startMs: win.startMs,
          endMs: win.endMs
        }),
        report: reportBody
      });
      REPORT_PROVENANCE.set(envelope, provenance);
      return envelope;
    } catch (err) {
      return Object.freeze({
        ok: false,
        authoritative: false,
        code: (err && err.message) || 'AUTHORITATIVE_REPORTING_RPC_ERROR',
        report: null
      });
    }
  }

  /**
   * F-06: Integrated Experiment Lifecycle Controller.
   * Connects server-authoritative assignment RPC -> layer-isolated variant resolution ->
   * visibility-gated exposure recording -> fail-closed control fallback on error/withdrawal.
   * Never activates production experiments or blocks ordinary learning UX.
   */
  function createExperimentLifecycleController(deps) {
    const d = deps || {};
    const assignmentsByKey = new Map(); // volatile in-memory cache per active user session
    const exposureDedupeSet = new Set();
    let activeScopeUserId = null;

    function invalidateSession(reason) {
      assignmentsByKey.clear();
      exposureDedupeSet.clear();
      activeScopeUserId = null;
      return Object.freeze({ ok: true, invalidated: true, reason: reason || 'session_invalidated' });
    }

    async function resolveAssignment(params) {
      const p = params || {};
      const user = p.user || null;
      const consentSnapshot = p.consentSnapshot || (d.analyticsClient && d.analyticsClient.getConsentSnapshot ? d.analyticsClient.getConsentSnapshot() : null);
      const elig = evaluateEligibility(user, consentSnapshot);
      if (!elig.eligible) {
        return Object.freeze({ ok: false, assigned: false, variantKey: 'control', fallbackToControl: true, reason: elig.reason, assignment: null });
      }

      if (activeScopeUserId && activeScopeUserId !== elig.userId) {
        invalidateSession('account_switched');
      }
      activeScopeUserId = elig.userId;

      const expKey = String(p.experimentKey || '').trim();
      const cacheKey = `${elig.userId}:${expKey}:e${elig.eligibilityEpoch}`;
      if (assignmentsByKey.has(cacheKey)) {
        const cached = assignmentsByKey.get(cacheKey);
        return Object.freeze({ ok: true, assigned: true, reusedCache: true, variantKey: cached.variantKey, fallbackToControl: false, assignment: cached });
      }

      const sb = p.supabaseClient || d.supabaseClient || null;
      if (!sb || typeof sb.rpc !== 'function') {
        return Object.freeze({ ok: false, assigned: false, variantKey: 'control', fallbackToControl: true, reason: 'EXPERIMENT_SERVICE_UNAVAILABLE', assignment: null });
      }

      try {
        const res = await sb.rpc('get_or_create_experiment_assignment', { p_experiment_key: expKey });
        if (!res || res.error || !res.data || res.data.ok !== true || res.data.assigned !== true) {
          return Object.freeze({
            ok: false,
            assigned: false,
            variantKey: 'control',
            fallbackToControl: true,
            reason: (res && res.data && res.data.reason) || (res && res.error && res.error.message) || 'ASSIGNMENT_NOT_GRANTED',
            assignment: null
          });
        }
        const row = res.data;
        const assignment = Object.freeze({
          userId: elig.userId,
          experimentKey: String(row.experiment_key),
          layer: String(row.layer),
          experimentVersion: Number(row.experiment_version) || 1,
          eligibilityEpoch: elig.eligibilityEpoch,
          variantKey: String(row.variant_key),
          exposureRule: String(row.exposure_rule || 'variant_rendered_visible'),
          assignedAt: String(row.assigned_at || '')
        });
        assignmentsByKey.set(cacheKey, assignment);
        // Assignment alone NEVER emits experiment.exposed
        return Object.freeze({ ok: true, assigned: true, reusedCache: false, variantKey: assignment.variantKey, fallbackToControl: false, assignment });
      } catch (_) {
        return Object.freeze({ ok: false, assigned: false, variantKey: 'control', fallbackToControl: true, reason: 'EXPERIMENT_RPC_ERROR', assignment: null });
      }
    }

    function recordVisibleExposure(params) {
      const p = params || {};
      const user = p.user || null;
      const consentSnapshot = p.consentSnapshot || (d.analyticsClient && d.analyticsClient.getConsentSnapshot ? d.analyticsClient.getConsentSnapshot() : null);
      if (p.documentHidden === true) {
        return Object.freeze({ exposed: false, reason: 'BACKGROUND_TAB_SUPPRESSED' });
      }
      return recordExposure({
        user,
        experiment: p.experiment,
        assignment: p.assignment,
        rendered: p.rendered === true,
        visible: p.visible === true,
        consentSnapshot,
        analyticsClient: p.analyticsClient || d.analyticsClient || QCoach.analytics || null,
        surface: p.surface || 'learn',
        instrumentId: p.instrumentId || null,
        storage: p.storage,
        dedupeSet: exposureDedupeSet
      });
    }

    return Object.freeze({
      resolveAssignment,
      recordVisibleExposure,
      invalidateSession,
      getActiveScopeUserId: () => activeScopeUserId,
      getCachedAssignmentCount: () => assignmentsByKey.size
    });
  }

  const experimentationModule = Object.freeze({
    EXPERIMENT_LAYERS,
    EXPERIMENT_STATUSES,
    ALLOWED_REPORT_SHAPES,
    ALLOWED_DIMENSIONS,
    SUPPORTED_WINDOW_POLICIES,
    COHORT_MIN_K,
    MAX_COHORT_WINDOW_DAYS,
    MATURITY_LABEL,
    fnv1a32,
    computeAssignmentHash,
    validateExperimentDefinition,
    evaluateEligibility,
    assignVariantDeterministic,
    recordExposure,
    applyKAndComplementarySuppression,
    compareWindowTotalsSafe,
    resolveSupportedWindowBucket,
    buildCohortReport,
    fetchAuthoritativeCohortReport,
    createExperimentLifecycleController
  });

  QCoach.experimentation = experimentationModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = experimentationModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
