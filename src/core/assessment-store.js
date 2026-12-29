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

  // W1.2 R11-B: Persisted localStorage records MUST NOT self-authenticate via unkeyed digest.
  // Historical attempts are preserved for display without silently upgrading or certifying origin.
  function markPersistedAttemptHistory(attemptsArr) {
    if (!Array.isArray(attemptsArr)) return;
    for (const a of attemptsArr) {
      if (a && typeof a === 'object') {
        a.originTrustClass = 'unverified_persisted_client_record';
      }
    }
  }

  function getEngine() {
    if (QCoach.assessmentEngine) return QCoach.assessmentEngine;
    if (typeof require === 'function') return require('./assessment-engine.js');
    return null;
  }

  function getRuntimeAuthority() {
    if (QCoach.assessmentRuntime && typeof QCoach.assessmentRuntime.isApprovedCompetencyId === 'function') {
      return QCoach.assessmentRuntime;
    }
    if (typeof require === 'function') {
      try {
        const mod = require('./assessment-runtime.js');
        if (mod && typeof mod.isApprovedCompetencyId === 'function') return mod;
      } catch (_) {}
    }
    return null;
  }

  /**
   * W1.2 R6 Trust Boundary: Sanitizes any attempt payload before persistence so direct calls
   * to assessmentStore.recordAttempt() or saveInstrumentAssessmentState() cannot smuggle
   * accepted competency evidence or demonstrations for unapproved/unvalidated competency IDs.
   */
  function sanitizeAttemptCompetencyEvidence(attempt, expectedInstrumentId) {
    if (!attempt || typeof attempt !== 'object') return attempt;
    const callerForgedVerificationStatus = (
      attempt.verification_status !== undefined &&
      attempt.verification_status !== null &&
      attempt.verification_status !== 'client_reported'
    );
    const safe = Object.assign({}, attempt, {
      verification_status: 'client_reported',
      rawAudioRetained: false,
      rawAudioUploaded: false
    });
    if (callerForgedVerificationStatus) {
      safe._forgedVerificationStatus = true;
    }
    // Never persist caller-supplied trust overrides or instrument aliases
    delete safe.approvedCompetencyIds;
    delete safe.approvedIds;
    delete safe.approvedSet;
    delete safe.approvedMap;
    delete safe.trustedCompetencyIds;
    delete safe.bypassApprovedCheck;
    delete safe.traceabilityManifestOverride;
    delete safe.manifestOverride;
    delete safe.instrument;
    delete safe.instrument_id;

    const rawAttemptInst = (typeof safe.instrumentId === 'string' && safe.instrumentId.trim())
      ? safe.instrumentId.trim().toLowerCase()
      : null;
    const expectedInst = (typeof expectedInstrumentId === 'string' && expectedInstrumentId.trim())
      ? expectedInstrumentId.trim().toLowerCase()
      : null;
    const instConflict = Boolean(expectedInst && rawAttemptInst && rawAttemptInst !== expectedInst);
    const rt = getRuntimeAuthority();
    const rejectedCompetencyIds = [];
    let sanitizedUnsupported = false;

    function verifyId(cid) {
      if (instConflict) return { ok: false, reason: 'conflicting_instrument_id' };
      if (!rawAttemptInst) return { ok: false, reason: 'unsupported_or_missing_instrument_id' };
      if (!rt) return { ok: false, reason: 'approved_competency_register_unavailable' };
      const check = rt.isApprovedCompetencyId(cid, safe.instrumentId);
      if (!check || !check.registerReady || !check.approved || !check.applicable) {
        return { ok: false, reason: (check && check.reason) || 'approved_competency_register_unavailable' };
      }
      return { ok: true, reason: null };
    }

    // 1. Sanitize competencyEvidenceEvaluation if present
    if (safe.competencyEvidenceEvaluation && typeof safe.competencyEvidenceEvaluation === 'object') {
      const ev = Object.assign({}, safe.competencyEvidenceEvaluation);
      const entries = Array.isArray(ev.competencyEvidence) ? ev.competencyEvidence : [];
      let anyRejected = false;
      const cleanEntries = entries.map((entry) => {
        if (!entry || typeof entry !== 'object') {
          anyRejected = true;
          sanitizedUnsupported = true;
          return {
            competencyId: null,
            mappingStatus: 'INVALID_MAPPING',
            evidenceSufficient: false,
            permittedCompetencyOutcome: 'rejected_invalid_mapping',
            competencyDemonstrated: false,
            promoted: false,
            limitation: 'malformed_competency_evidence_entry'
          };
        }
        const e = Object.assign({}, entry);
        // W1.2 governance invariant: no competency demonstration or Ready promotion may be persisted
        if (e.competencyDemonstrated === true || e.promoted === true) {
          sanitizedUnsupported = true;
        }
        e.competencyDemonstrated = false;
        e.promoted = false;

        const cid = typeof e.competencyId === 'string' ? e.competencyId.trim() : '';
        const isExplicitUnmappedOrUnavailable = !cid && (
          e.mappingStatus === 'UNMAPPED' ||
          e.mappingStatus === 'MANIFEST_NOT_READY' ||
          e.mappingStatus === 'INVALID_MAPPING'
        );

        if (isExplicitUnmappedOrUnavailable) {
          e.evidenceSufficient = false;
          if (e.mappingStatus !== 'UNMAPPED') anyRejected = true;
          return e;
        }

        const v = verifyId(cid);
        if (!v.ok) {
          anyRejected = true;
          sanitizedUnsupported = true;
          if (cid) rejectedCompetencyIds.push(cid);
          e.competencyId = cid || null;
          e.mappingStatus = 'INVALID_MAPPING';
          e.evidenceSufficient = false;
          e.permittedCompetencyOutcome = 'rejected_invalid_mapping';
          e.competencyDemonstrated = false;
          e.promoted = false;
          e.limitation = v.reason;
        }
        return e;
      });

      ev.competencyEvidence = cleanEntries;
      ev.anyCompetencyDemonstrated = false;
      ev.anyCompetencyPromoted = false;
      if (anyRejected) {
        ev.competencyAssessmentOk = false;
        ev.hasInsufficientModality = true;
      }
      if (sanitizedUnsupported) {
        ev.sanitizedUnsupportedCompetencyEvidence = true;
        ev.rejectedCompetencyIds = Array.from(new Set(rejectedCompetencyIds));
      }
      safe.competencyEvidenceEvaluation = ev;
    }

    // 2. Sanitize top-level competencyLinks if a caller attempted to attach them directly
    if (Array.isArray(safe.competencyLinks) && safe.competencyLinks.length > 0) {
      const validLinks = [];
      for (const l of safe.competencyLinks) {
        const cid = l && typeof l.competencyId === 'string' ? l.competencyId.trim() : '';
        const v = verifyId(cid);
        if (v.ok) {
          validLinks.push(l);
        } else {
          sanitizedUnsupported = true;
          if (cid) rejectedCompetencyIds.push(cid);
        }
      }
      safe.competencyLinks = validLinks;
    }

    // 3. Block unapproved FW-07-shaped competencyId / competencyIds fields
    if (typeof safe.competencyId === 'string' && safe.competencyId.trim()) {
      const v = verifyId(safe.competencyId.trim());
      if (!v.ok) {
        sanitizedUnsupported = true;
        rejectedCompetencyIds.push(safe.competencyId.trim());
        delete safe.competencyId;
      }
    }
    if (Array.isArray(safe.competencyIds)) {
      const kept = [];
      for (const rawId of safe.competencyIds) {
        const cid = typeof rawId === 'string' ? rawId.trim() : '';
        const v = verifyId(cid);
        if (v.ok) kept.push(cid);
        else {
          sanitizedUnsupported = true;
          if (cid) rejectedCompetencyIds.push(cid);
        }
      }
      safe.competencyIds = kept;
    }

    if (sanitizedUnsupported || callerForgedVerificationStatus) {
      safe._sanitizedUnsupportedCompetencyEvidence = true;
      safe._rejectedCompetencyIds = Array.from(new Set(rejectedCompetencyIds));
    }

    // W1.2 R8: Independently derive/verify top-level qualifiesAsIndependentDemo via centralized authority
    const contracts = getContracts();
    // W1.2 R9 Findings A, C & D: Always derive qualification fail-closed with ZERO manifest-not-ready exception
    if (!contracts || typeof contracts.deriveTrustedAttemptQualification !== 'function') {
      safe.qualifiesAsIndependentDemo = false;
      safe._sanitizedUnsupportedCompetencyEvidence = true;
      safe.nonQualifyingReason = 'qualification_authority_unavailable';
    } else {
      const derived = contracts.deriveTrustedAttemptQualification(safe, { expectedInstrumentId: expectedInst });
      if (!derived || !derived.qualifies) {
        safe.qualifiesAsIndependentDemo = false;
        if (!derived || derived.competencyRejected) {
          safe._sanitizedUnsupportedCompetencyEvidence = true;
          safe.nonQualifyingReason = (derived && derived.reason) || 'rejected_competency_evidence';
          if (safe.competencyEvidenceEvaluation && typeof safe.competencyEvidenceEvaluation === 'object') {
            safe.competencyEvidenceEvaluation = Object.assign({}, safe.competencyEvidenceEvaluation, {
              competencyAssessmentOk: false,
              anyCompetencyDemonstrated: false,
              anyCompetencyPromoted: false,
              sanitizedUnsupportedCompetencyEvidence: true
            });
          } else if (derived && derived.authoritativeEvaluation) {
            safe.competencyEvidenceEvaluation = derived.authoritativeEvaluation;
          }
        } else if (derived && derived.reason && !safe.nonQualifyingReason) {
          safe.nonQualifyingReason = derived.reason;
        }
        if (derived && derived.authoritativePassScore !== null) {
          safe.rubricPassScore = derived.authoritativePassScore;
        }
      } else {
        safe.qualifiesAsIndependentDemo = true;
        if (derived.authoritativeRubricId) safe.rubricId = derived.authoritativeRubricId;
        if (derived.authoritativeRubricVersion) safe.rubricVersion = derived.authoritativeRubricVersion;
        if (typeof derived.authoritativePassScore === 'number') safe.rubricPassScore = derived.authoritativePassScore;
        if (derived.authoritativeEvaluation) {
          safe.competencyEvidenceEvaluation = derived.authoritativeEvaluation;
        }
      }
    }

    return safe;
  }

  function sanitizeStateCompetencyEvidence(stateObj, expectedInstrumentId) {
    if (!stateObj || typeof stateObj !== 'object') return stateObj;
    const clone = Object.assign({}, stateObj);
    const stateInst = (typeof clone.instrumentId === 'string' && clone.instrumentId.trim())
      ? clone.instrumentId.trim().toLowerCase()
      : ((typeof expectedInstrumentId === 'string' && expectedInstrumentId.trim()) ? expectedInstrumentId.trim().toLowerCase() : null);
    if (stateInst) clone.instrumentId = stateInst;

    const isolatedConflicts = Array.isArray(clone.conflicts) ? clone.conflicts.slice() : [];
    const rejectedAttemptIds = new Set();
    let anyAttemptSanitizedOrIsolated = false;

    if (Array.isArray(clone.attempts)) {
      const keptAttempts = [];
      for (const a of clone.attempts) {
        if (!a || typeof a !== 'object') {
          anyAttemptSanitizedOrIsolated = true;
          continue;
        }
        const childInst = (typeof a.instrumentId === 'string' && a.instrumentId.trim())
          ? a.instrumentId.trim().toLowerCase()
          : null;
        // Matrix B7: Isolate cross-instrument or missing-instrument child attempts so they NEVER contaminate this instrument container
        if (stateInst && (!childInst || childInst !== stateInst)) {
          anyAttemptSanitizedOrIsolated = true;
          if (a.attemptId) rejectedAttemptIds.add(a.attemptId);
          isolatedConflicts.push({
            attemptId: a.attemptId || null,
            reason: !childInst ? 'missing_child_instrument_isolated' : 'cross_instrument_attempt_isolated',
            detectedAt: new Date().toISOString()
          });
          continue;
        }
        const safeA = sanitizeAttemptCompetencyEvidence(a, stateInst);
        if (safeA._sanitizedUnsupportedCompetencyEvidence || safeA.qualifiesAsIndependentDemo !== true) {
          if (safeA._sanitizedUnsupportedCompetencyEvidence) anyAttemptSanitizedOrIsolated = true;
          if (safeA.attemptId) rejectedAttemptIds.add(safeA.attemptId);
        }
        keptAttempts.push(safeA);
      }
      clone.attempts = keptAttempts;
      if (isolatedConflicts.length > (Array.isArray(stateObj.conflicts) ? stateObj.conflicts.length : 0)) {
        clone.conflicts = isolatedConflicts.slice(-MAX_CONFLICTS);
      }
    }

    if (clone.masteryByBundle && typeof clone.masteryByBundle === 'object' && !Array.isArray(clone.masteryByBundle)) {
      const cleanMastery = {};
      const rt = getRuntimeAuthority();
      const engine = getEngine();
      const contracts = getContracts();
      Object.keys(clone.masteryByBundle).forEach((k) => {
        const keyTrim = String(k || '').trim();
        if (!keyTrim) return;
        // W1.2 R9 Finding B: Validate every persisted masteryByBundle key against canonical targets for stateInst
        let keyAllowed = false;
        if (contracts && stateInst) {
          const canonRubric = typeof contracts.findCanonicalRubricById === 'function'
            ? contracts.findCanonicalRubricById(keyTrim, stateInst)
            : null;
          if (canonRubric && canonRubric.qualifiesForMastery) {
            keyAllowed = true;
          } else if (rt && typeof rt.isApprovedCompetencyId === 'function') {
            const chk = rt.isApprovedCompetencyId(keyTrim, stateInst);
            if (chk && chk.registerReady && chk.approved && chk.applicable) {
              keyAllowed = true;
            }
          }
          if (!keyAllowed && rt && typeof rt.resolveApprovedCompetencyLinks === 'function') {
            const resolved = rt.resolveApprovedCompetencyLinks(stateInst, keyTrim);
            if (resolved && resolved.status === 'mapped' && Array.isArray(resolved.links) && resolved.links.length > 0) {
              keyAllowed = true;
            }
          }
          if (!keyAllowed && typeof contracts.getOriginalMilestoneTask === 'function') {
            const ms = contracts.getOriginalMilestoneTask(stateInst, keyTrim);
            if (ms) keyAllowed = true;
          }
        }
        if (!keyAllowed) {
          return; // Strip fabricated, generic, unapproved, or cross-instrument masteryByBundle key
        }
        const rec = clone.masteryByBundle[k];
        if (rec && typeof rec === 'object' && rejectedAttemptIds.size > 0) {
          const filteredDemos = Array.isArray(rec.qualifyingIndependentDemos)
            ? rec.qualifyingIndependentDemos.filter((d) => d && !rejectedAttemptIds.has(d.attemptId))
            : [];
          const filteredRet = Array.isArray(rec.retentionChecks)
            ? rec.retentionChecks.filter((c) => c && !rejectedAttemptIds.has(c.attemptId))
            : [];
          const rebuilt = Object.assign({}, rec, {
            qualifyingIndependentDemos: filteredDemos,
            retentionChecks: filteredRet
          });
          if (engine && typeof engine.evaluateMasteryState === 'function') {
            const ev = engine.evaluateMasteryState(rebuilt, rebuilt.lastPractisedAt || new Date().toISOString());
            rebuilt.state = ev.state;
            rebuilt.retentionEligibleAt = ev.retentionEligibleAt;
            rebuilt.blocksGuidedPath = false;
          }
          cleanMastery[k] = rebuilt;
        } else {
          cleanMastery[k] = rec;
        }
      });
      clone.masteryByBundle = cleanMastery;
    }

    // Recompute competencyProfile from clean kept attempts if any attempt was rejected/isolated
    if (anyAttemptSanitizedOrIsolated && stateInst && Array.isArray(clone.attempts)) {
      const contracts = getContracts();
      let rebuiltProfile = contracts ? contracts.createEmptyCompetencyProfile(stateInst) : null;
      for (const att of clone.attempts) {
        rebuiltProfile = updateCompetencyProfileFromAttempt(rebuiltProfile, att);
      }
      clone.competencyProfile = rebuiltProfile;
    }

    return clone;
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
        const hydrated = Object.assign(createEmptyInstrumentAssessmentState(inst), parsed, {
          instrumentId: inst,
          conflicts: Array.isArray(parsed.conflicts) ? parsed.conflicts : []
        });
        markPersistedAttemptHistory(hydrated.attempts);
        return sanitizeStateCompetencyEvidence(hydrated, inst);
      }
    } catch (e) {}
    return createEmptyInstrumentAssessmentState(inst);
  }

  function saveInstrumentAssessmentState(stateObj, opts) {
    const store = getStore(opts && opts.storage);
    if (!store || typeof store.setItem !== 'function') return false;
    if (!stateObj || typeof stateObj !== 'object' || Array.isArray(stateObj)) return false;
    const contracts = getContracts();
    const o = opts || {};
    const rawOptsInst = o.instrumentId !== undefined ? o.instrumentId : undefined;
    const rawStateInst = stateObj.instrumentId !== undefined ? stateObj.instrumentId : undefined;

    // W1.2 R8 Finding B: At least one explicit valid canonical instrumentId MUST be supplied (never infer from child attempts or default to ukulele)
    if (rawOptsInst === undefined && rawStateInst === undefined) {
      return false;
    }
    if (rawOptsInst !== undefined) {
      if (typeof rawOptsInst !== 'string' || !rawOptsInst.trim() || (contracts && !contracts.isValidInstrumentId(rawOptsInst.trim().toLowerCase()))) {
        return false;
      }
    }
    if (rawStateInst !== undefined) {
      if (typeof rawStateInst !== 'string' || !rawStateInst.trim() || (contracts && !contracts.isValidInstrumentId(rawStateInst.trim().toLowerCase()))) {
        return false;
      }
    }
    const normOptsInst = typeof rawOptsInst === 'string' ? rawOptsInst.trim().toLowerCase() : null;
    const normStateInst = typeof rawStateInst === 'string' ? rawStateInst.trim().toLowerCase() : null;
    if (normOptsInst && normStateInst && normOptsInst !== normStateInst) {
      return false;
    }
    const resolvedInst = normOptsInst || normStateInst;
    if (!resolvedInst || (contracts && !contracts.isValidInstrumentId(resolvedInst))) {
      return false;
    }
    const key = getAssessmentStorageKey(Object.assign({}, o, { instrumentId: resolvedInst }));
    try {
      const safeState = sanitizeStateCompetencyEvidence(Object.assign({}, stateObj, { instrumentId: resolvedInst }), resolvedInst);
      store.setItem(key, JSON.stringify(safeState));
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
    const rawAttemptInst = attempt && typeof attempt === 'object' && typeof attempt.instrumentId === 'string'
      ? attempt.instrumentId.trim().toLowerCase()
      : null;
    const attemptInstValid = Boolean(
      rawAttemptInst &&
      (!contracts || typeof contracts.isValidInstrumentId !== 'function' || contracts.isValidInstrumentId(rawAttemptInst))
    );
    const prof = profile ? JSON.parse(JSON.stringify(profile)) : (attemptInstValid ? contracts.createEmptyCompetencyProfile(rawAttemptInst) : null);
    if (!prof || !prof.dimensions) return prof;
    if (!attempt || typeof attempt !== 'object' || !attemptInstValid) return prof;
    const profInst = typeof prof.instrumentId === 'string' && prof.instrumentId.trim()
      ? prof.instrumentId.trim().toLowerCase()
      : null;
    if (profInst && profInst !== rawAttemptInst) return prof;

    // W1.2 R9 Findings A & C: Fail closed when qualification authority is unavailable;
    // never fall back to caller-supplied attempt.qualifiesAsIndependentDemo
    if (!contracts || typeof contracts.deriveTrustedAttemptQualification !== 'function') {
      return prof;
    }
    const qualCheck = contracts.deriveTrustedAttemptQualification(attempt, { expectedInstrumentId: profInst || rawAttemptInst });
    if (!qualCheck || qualCheck.competencyRejected || attempt._sanitizedUnsupportedCompetencyEvidence === true || attempt._forgedVerificationStatus === true) {
      return prof;
    }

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
        if (qualCheck.qualifies) {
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
    const store = getStore(opts && opts.storage);
    const contracts = getContracts();

    // W1.2 R2/R7: Validate attempt payload & canonical instrument identity BEFORE loading or mutating any state
    if (!attempt || typeof attempt !== 'object' || typeof attempt.attemptId !== 'string' || !attempt.attemptId.trim() || typeof attempt.instrumentId !== 'string' || !attempt.instrumentId.trim() || typeof attempt.evidenceClass !== 'string' || !attempt.evidenceClass.trim()) {
      const rejectedState = createEmptyInstrumentAssessmentState(opts);
      rejectedState._lastRecordStatus = 'invalid_payload';
      rejectedState._lastPersistenceResult = {
        ok: false,
        status: 'invalid_payload',
        persisted: false,
        duplicate: false,
        attemptId: attempt && attempt.attemptId ? attempt.attemptId : null,
        reason: (!attempt || typeof attempt !== 'object' || typeof attempt.instrumentId !== 'string' || !attempt.instrumentId.trim())
          ? 'unsupported_or_missing_instrument_id'
          : 'missing_required_attempt_fields'
      };
      return rejectedState;
    }
    const normAttemptInst = attempt.instrumentId.trim().toLowerCase();
    if (contracts && typeof contracts.isValidInstrumentId === 'function' && !contracts.isValidInstrumentId(normAttemptInst)) {
      const rejectedState = createEmptyInstrumentAssessmentState(opts);
      rejectedState._lastRecordStatus = 'invalid_payload';
      rejectedState._lastPersistenceResult = {
        ok: false,
        status: 'invalid_payload',
        persisted: false,
        duplicate: false,
        attemptId: attempt.attemptId,
        reason: 'unsupported_or_missing_instrument_id'
      };
      return rejectedState;
    }
    if (opts && opts.instrumentId !== undefined) {
      const normOptsInst = (typeof opts.instrumentId === 'string' && opts.instrumentId.trim()) ? opts.instrumentId.trim().toLowerCase() : null;
      if (!normOptsInst || normOptsInst !== normAttemptInst) {
        const rejectedState = createEmptyInstrumentAssessmentState(opts);
        rejectedState._lastRecordStatus = 'invalid_payload';
        rejectedState._lastPersistenceResult = {
          ok: false,
          status: 'invalid_payload',
          persisted: false,
          duplicate: false,
          attemptId: attempt.attemptId,
          reason: !normOptsInst ? 'unsupported_or_missing_instrument_id' : 'conflicting_instrument_id'
        };
        return rejectedState;
      }
    }
    const effectiveOpts = Object.assign({}, opts, { instrumentId: normAttemptInst });
    const state = loadInstrumentAssessmentState(effectiveOpts);
    if (attempt.evidenceClass === 'non_audio_task' && (!attempt.rubricId || typeof attempt.score !== 'number' || !Number.isFinite(attempt.score))) {
      state._lastRecordStatus = 'invalid_payload';
      state._lastPersistenceResult = {
        ok: false,
        status: 'invalid_payload',
        persisted: false,
        duplicate: false,
        attemptId: attempt.attemptId,
        reason: 'invalid_non_audio_evidence_payload'
      };
      return state;
    }

    const safeAttempt = sanitizeAttemptCompetencyEvidence(attempt, normAttemptInst);

    const existing = state.attempts.find((a) => a.attemptId === safeAttempt.attemptId);
    if (existing) {
      if (attemptFingerprint(existing) === attemptFingerprint(safeAttempt)) {
        // Exact duplicate replay -> TRUE NO-OP across attempts, profile, mastery, history, and queue!
        state._lastRecordStatus = 'duplicate_noop';
        state._lastPersistenceResult = {
          ok: true,
          status: 'persisted',
          persisted: true,
          duplicate: true,
          attemptId: safeAttempt.attemptId,
          reason: null
        };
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
      saveInstrumentAssessmentState(state, effectiveOpts);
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
      const targetCheck = (contracts && typeof contracts.validateMasteryTarget === 'function' && bundleId)
        ? contracts.validateMasteryTarget(bundleId, safeAttempt, safeAttempt.instrumentId)
        : { valid: false, reason: 'mastery_target_authority_unavailable' };
      const allowBundleMastery = Boolean(engine && bundleId && targetCheck && targetCheck.valid === true);
      if (allowBundleMastery) {
        state.masteryByBundle[bundleId] = engine.applyAttemptToMastery(
          state.masteryByBundle[bundleId],
          safeAttempt,
          opts
        );
      }
    }

    state.attempts = boundAttemptsPreservingMastery(state.attempts, state.masteryByBundle);
    state.updatedAt = safeAttempt.recordedAt || new Date().toISOString();
    if (!store || typeof store.setItem !== 'function') {
      state._lastRecordStatus = 'store_unavailable';
      state._lastPersistenceResult = {
        ok: false,
        status: 'unavailable',
        persisted: false,
        duplicate: false,
        attemptId: safeAttempt.attemptId,
        reason: 'storage_unavailable'
      };
      return state;
    }
    const savedOk = saveInstrumentAssessmentState(state, effectiveOpts);
    if (!savedOk) {
      state._lastRecordStatus = 'persistence_failed';
      state._lastPersistenceResult = {
        ok: false,
        status: 'failed',
        persisted: false,
        duplicate: false,
        attemptId: safeAttempt.attemptId,
        reason: 'storage_write_failed'
      };
      return state;
    }
    state._lastRecordStatus = 'recorded';
    state._lastPersistenceResult = {
      ok: true,
      status: 'persisted',
      persisted: true,
      duplicate: false,
      attemptId: safeAttempt.attemptId,
      reason: null
    };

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
    const explicitInst = (opts && typeof opts.instrumentId === 'string' && opts.instrumentId.trim())
      ? opts.instrumentId.trim().toLowerCase()
      : ((placement && typeof placement.instrumentId === 'string' && placement.instrumentId.trim())
        ? placement.instrumentId.trim().toLowerCase()
        : getInstId(opts));
    const effectiveOpts = Object.assign({}, opts, { instrumentId: explicitInst });
    const state = loadInstrumentAssessmentState(effectiveOpts);
    state.instrumentId = explicitInst;
    state.placement = placement;
    if (Array.isArray(placementHistory)) {
      state.placementHistory = placementHistory.slice(-MAX_PLACEMENT_HISTORY);
    }
    state.updatedAt = (placement && placement.updatedAt) || new Date().toISOString();
    saveInstrumentAssessmentState(state, effectiveOpts);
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
    markPersistedAttemptHistory(local.attempts);
    markPersistedAttemptHistory(remote.attempts);
    [].concat(local.attempts || [], remote.attempts || []).forEach((a) => {
      if (!a || !a.attemptId) return;
      const safe = sanitizeAttemptCompetencyEvidence(a, inst);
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

    return sanitizeStateCompetencyEvidence({
      schemaVersion: 1,
      instrumentId: inst,
      placement: mergedPlacement,
      placementHistory: mergedHistory,
      competencyProfile: mergedProfile,
      attempts: mergedAttempts,
      masteryByBundle: mergedMastery,
      conflicts: conflicts.slice(-MAX_CONFLICTS),
      updatedAt: latestUpdatedMs > 0 ? new Date(latestUpdatedMs).toISOString() : null
    }, inst);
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
      }).slice(-MAX_STORED_ATTEMPTS).map((a) => sanitizeAttemptCompetencyEvidence(a, instKey));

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

  if (!Object.getOwnPropertyDescriptor(QCoach, 'assessmentStore')) {
    Object.defineProperty(QCoach, 'assessmentStore', {
      value: assessmentStore,
      writable: false,
      configurable: false,
      enumerable: true
    });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = assessmentStore;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
