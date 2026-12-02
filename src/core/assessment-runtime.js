/**
 * QCoach Studio — M3.2 Live Runtime Integration Coordinator
 *
 * M3.2 Hardening:
 * - WP1 (M32-01..05): Placement self-report buttons submit honest `self_check` provenance
 *   (never fabricated scores, high confidence, or `audio_guided`), keeping status provisional.
 * - WP2 (M32-06..09): Bounded multi-window incremental PCM capture & aggregation (evaluates
 *   non-overlapping representative windows across the attempt, NOT just the final 93ms frame!).
 * - WP3 (M32-10..12): Captures genuine onset timestamps + note durations from the live onset
 *   detector and pairs them with real drill `expectedBeatsMs` (reporting timing unmeasured when absent).
 * - WP4 (M32-13..15): Uses `normalizeDrillToTaskSpec()` on real syllabus drills across all 6 instruments.
 * - WP5 (M32-16..20): Enforces Independent Mode on REAL `index.html` `state` properties
 *   (`waitModeEnabled`, `autoSlowdownEnabled`, `ytSyncEnabled`, `mp3UkeOverlayEnabled`,
 *   `chordChangeCueEnabled`, `showNextFretboardDiagram`, `ttsEnabled`, `ttsSingLyricsEnabled`,
 *   `musicMuted`, `vocalMuted`, `m3IndependentAttemptActive`), keeping `beatMuted` (metronome)
 *   permitted and restoring exact pre-attempt settings on finish, cancel, error, nav, or mic failure.
 * - WP6 (M32-21..25): Real practice-session identity with 30-minute idle boundary, explicit new
 *   session rotation, and reload persistence scoped per `(accountId, instrumentId)`.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  function getMod(name, relPath) {
    if (QCoach[name]) return QCoach[name];
    if (typeof require === 'function') return require(relPath);
    return null;
  }

  const SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes inactivity starts a new session
  const MAX_INCREMENTAL_WINDOWS = 64;             // Bounded transient per-attempt window stats
  const MAX_PROGRESSION_WINDOWS = 256;            // Bounded lightweight scalar chord-window summaries (no raw PCM)
  const MAX_OBSERVED_ONSETS = 256;

  // Real index.html `state` properties enforced during an Independent attempt
  const REAL_APP_INDEPENDENT_CONTROL_KEYS = Object.freeze([
    'waitModeEnabled',
    'autoSlowdownEnabled',
    'ytSyncEnabled',
    'mp3UkeOverlayEnabled',
    'chordChangeCueEnabled',
    'showNextFretboardDiagram',
    'ttsEnabled',
    'ttsSingLyricsEnabled',
    'musicMuted',
    'vocalMuted',
    'm3IndependentAttemptActive'
  ]);

  // In-memory session cache (backed by scoped storage when available)
  const activeSessions = new Map();

  function getSessionStorageKey(scopeId, instrumentId) {
    const inst = String(instrumentId || 'ukulele').toLowerCase();
    const instSuffix = inst === 'ukulele' ? '' : `${inst}_`;
    return `qcoach_u_${String(scopeId || 'guest')}_${instSuffix}practice_session_v1`;
  }

  function getStore(storageOverride) {
    if (storageOverride !== undefined) return storageOverride;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (e) {}
    return null;
  }

  /**
   * WP6 (M32-21..23): Returns current practice sessionId for `(scopeId, instrumentId)`.
   * Reuses the same sessionId across multiple attempts within an active session, and
   * automatically rotates to a new sessionId when idle time >= SESSION_IDLE_TIMEOUT_MS
   * or when explicitly rotated via `startNewPracticeSession()`.
   */
  function getOrCreatePracticeSessionId(scopeId, instrumentId, nowMsOrOpts) {
    const opts = (nowMsOrOpts && typeof nowMsOrOpts === 'object') ? nowMsOrOpts : { nowMs: nowMsOrOpts };
    const nowMs = typeof opts.nowMs === 'number' && Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
    const scope = String(scopeId || 'guest');
    const inst = String(instrumentId || 'ukulele').toLowerCase();
    const cacheKey = `${scope}:${inst}`;
    const store = getStore(opts.storage);
    const storageKey = getSessionStorageKey(scope, inst);

    let rec = activeSessions.get(cacheKey) || null;
    if (!rec && store && typeof store.getItem === 'function') {
      try {
        const raw = store.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.sessionId && typeof parsed.lastActivityMs === 'number') {
            rec = parsed;
          }
        }
      } catch (e) {}
    }

    const expired = !rec || (nowMs - rec.lastActivityMs) >= SESSION_IDLE_TIMEOUT_MS || opts.forceNew === true;
    if (expired) {
      rec = {
        sessionId: opts.explicitId || `psess_${scope}_${inst}_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
        scopeId: scope,
        instrumentId: inst,
        startedAtMs: nowMs,
        lastActivityMs: nowMs
      };
    } else {
      rec.lastActivityMs = nowMs;
    }

    activeSessions.set(cacheKey, rec);
    if (store && typeof store.setItem === 'function') {
      try { store.setItem(storageKey, JSON.stringify(rec)); } catch (e) {}
    }
    return rec.sessionId;
  }

  function startNewPracticeSession(scopeId, instrumentId, explicitIdOrOpts) {
    const opts = (explicitIdOrOpts && typeof explicitIdOrOpts === 'object')
      ? Object.assign({}, explicitIdOrOpts, { forceNew: true })
      : { explicitId: explicitIdOrOpts, forceNew: true };
    return getOrCreatePracticeSessionId(scopeId, instrumentId, opts);
  }

  function clearInMemorySessionCache() {
    activeSessions.clear();
  }

  const runtimeState = {
    independentModeRequested: false,
    activePlacementSession: null,
    activeAttempt: null,
    lastFeedback: null
  };

  // =========================================================================
  // 1. TRUTHFUL LEARN STRIP VIEW MODEL
  // =========================================================================

  function getLearnStripViewModel(opts) {
    const store = getMod('assessmentStore', './assessment-store.js');
    const st = store ? store.loadInstrumentAssessmentState(opts) : null;
    const hasPlacement = Boolean(st && st.placement && st.placement.startingLevel);

    if (!hasPlacement) {
      return {
        hasPlacement: false,
        badgeText: 'Choose a starting point',
        statusTone: 'neutral',
        modeText: runtimeState.independentModeRequested
          ? 'Next attempt: Independent (Metronome Only)'
          : 'Mode: Guided',
        summaryText: 'No placement recorded yet. Start Novice immediately, or run a 2–4 min Quick Placement check — nothing blocks your Guided Path.',
        ctaLabel: '🧭 Choose Starting Point',
        strengths: [],
        gaps: [],
        lastFeedback: runtimeState.lastFeedback
      };
    }

    const levelLabel = st.placement.startingLevel;
    const statusLabel = st.placement.placementStatus === 'supported' ? 'Supported' : 'Provisional';
    const provTag = st.placement.provenanceClass === 'self_check' ? 'Self-Report Recommendation' : statusLabel;
    const strengths = (st.competencyProfile && Array.isArray(st.competencyProfile.strengths))
      ? st.competencyProfile.strengths
      : ((st.placement.evidenceSummary && st.placement.evidenceSummary.strengths) || []);
    const gaps = (st.competencyProfile && Array.isArray(st.competencyProfile.gaps))
      ? st.competencyProfile.gaps
      : ((st.placement.evidenceSummary && st.placement.evidenceSummary.gaps) || []);
    const masteryCount = Object.values(st.masteryByBundle || {})
      .filter((m) => m && (m.state === 'mastery_confirmed' || m.state === 'retention_confirmed')).length;

    const detailParts = [`Recommended starting level: ${levelLabel} (${provTag})`];
    if (strengths.length) detailParts.push(`${strengths.length} strength(s)`);
    if (gaps.length) detailParts.push(`${gaps.length} focus area(s)`);
    if (masteryCount) detailParts.push(`${masteryCount} independent mastery recognition(s)`);

    return {
      hasPlacement: true,
      badgeText: `${levelLabel} · ${statusLabel}`,
      statusTone: st.placement.placementStatus === 'supported' ? 'supported' : 'provisional',
      modeText: runtimeState.independentModeRequested
        ? 'Next attempt: Independent (Metronome Only)'
        : 'Mode: Guided',
      summaryText: `${detailParts.join(' · ')}. Placement is a starting recommendation, not independent mastery, and never blocks your Guided Path.`,
      ctaLabel: '🧭 Recalibrate Level',
      strengths,
      gaps,
      lastFeedback: runtimeState.lastFeedback
    };
  }

  // =========================================================================
  // 2. LIVE FAST-START PLACEMENT CONTROLLER (WP1)
  // =========================================================================

  function beginUiPlacement(params) {
    const placementMod = getMod('assessmentPlacement', './assessment-placement.js');
    const store = getMod('assessmentStore', './assessment-store.js');
    const p = params || {};
    const inst = (p.instrumentId || 'ukulele').toLowerCase();
    const tk = store ? store.loadTransferableKnowledge(p) : null;

    const sess = placementMod.startPlacementSession({
      instrumentId: inst,
      route: p.route,
      declaration: p.declaration || {},
      transferableKnowledge: tk,
      syllabus: p.syllabus,
      nowIso: p.nowIso
    });

    runtimeState.activePlacementSession = sess;
    if (sess.completed && sess.placement) {
      persistAndRoutePlacement(sess.placement, p);
    }
    return sess;
  }

  function submitUiPlacementProbe(response, opts) {
    const placementMod = getMod('assessmentPlacement', './assessment-placement.js');
    const sess = runtimeState.activePlacementSession;
    if (!sess || sess.completed) return sess;

    const updated = placementMod.submitPlacementResponse(sess, response, opts);
    runtimeState.activePlacementSession = updated;

    if (updated.completed && updated.placement) {
      persistAndRoutePlacement(updated.placement, opts);
    }
    return updated;
  }

  function recalibrateUiPlacement(targetLabelOrGrade, opts) {
    const placementMod = getMod('assessmentPlacement', './assessment-placement.js');
    const store = getMod('assessmentStore', './assessment-store.js');
    const o = opts || {};
    const existing = store ? store.loadInstrumentAssessmentState(o) : null;
    const isNum = typeof targetLabelOrGrade === 'number';
    const res = placementMod.recalibratePlacement(existing, {
      instrumentId: o.instrumentId || 'ukulele',
      targetGrade: isNum ? targetLabelOrGrade : undefined,
      targetLabel: isNum ? undefined : String(targetLabelOrGrade || 'Novice'),
      fromLearningEvidence: Boolean(o.fromLearningEvidence),
      syllabus: o.syllabus,
      nowIso: o.nowIso
    });
    if (store) store.savePlacement(res.placement, res.placementHistory, o);
    if (typeof o.onRouteToActivity === 'function') {
      o.onRouteToActivity(res.placement.nextRecommendedActivity, res.placement);
    }
    return res;
  }

  function persistAndRoutePlacement(placementRecord, opts) {
    const store = getMod('assessmentStore', './assessment-store.js');
    const o = opts || {};
    if (store) {
      const existing = store.loadInstrumentAssessmentState(o);
      const history = Array.isArray(existing.placementHistory) ? existing.placementHistory.slice() : [];
      if (existing.placement) {
        history.push(Object.assign({}, existing.placement, { supersededAt: placementRecord.updatedAt }));
      }
      store.savePlacement(placementRecord, history, o);
    }
    if (typeof o.onRouteToActivity === 'function' && placementRecord.nextRecommendedActivity) {
      o.onRouteToActivity(placementRecord.nextRecommendedActivity, placementRecord);
    }
    return placementRecord;
  }

  // =========================================================================
  // 3. ATTEMPT-SCOPED REAL INDEPENDENT CONTROLS, MULTI-WINDOW PCM & ONSETS
  // =========================================================================

  function setIndependentModeRequested(enabled) {
    runtimeState.independentModeRequested = Boolean(enabled);
    return runtimeState.independentModeRequested;
  }

  function enforceRealIndependentControls(controls) {
    if (!controls || typeof controls !== 'object') {
      return { enforced: false, saved: null, reason: 'missing_controls_object' };
    }
    // Snapshot exact pre-attempt values of ALL real app aid controls (without touching localStorage)
    const saved = {};
    REAL_APP_INDEPENDENT_CONTROL_KEYS.forEach((k) => {
      if (k in controls) saved[k] = controls[k];
    });
    // Also support legacy/custom keys if present for backward compatibility with M3.1 tests
    ['hintsEnabled', 'displayedSolutions', 'liveCorrectnessFeedback', 'slowedPlayback', 'backingAccompaniment'].forEach((k) => {
      if (k in controls) saved[k] = controls[k];
    });

    // Enforce prohibited aids OFF on real app `state`
    if ('waitModeEnabled' in controls) controls.waitModeEnabled = false;
    if ('autoSlowdownEnabled' in controls) controls.autoSlowdownEnabled = false;
    if ('ytSyncEnabled' in controls) controls.ytSyncEnabled = false;
    if ('mp3UkeOverlayEnabled' in controls) controls.mp3UkeOverlayEnabled = false;
    if ('chordChangeCueEnabled' in controls) controls.chordChangeCueEnabled = false;
    if ('showNextFretboardDiagram' in controls) controls.showNextFretboardDiagram = false;
    if ('ttsEnabled' in controls) controls.ttsEnabled = false;
    if ('ttsSingLyricsEnabled' in controls) controls.ttsSingLyricsEnabled = false;
    if ('musicMuted' in controls) controls.musicMuted = true;
    if ('vocalMuted' in controls) controls.vocalMuted = true;
    controls.m3IndependentAttemptActive = true;

    // Legacy compatibility fields if present
    if ('hintsEnabled' in controls) controls.hintsEnabled = false;
    if ('displayedSolutions' in controls) controls.displayedSolutions = false;
    if ('liveCorrectnessFeedback' in controls) controls.liveCorrectnessFeedback = false;
    if ('slowedPlayback' in controls) controls.slowedPlayback = false;
    if ('backingAccompaniment' in controls) controls.backingAccompaniment = false;

    // Metronome (`beatMuted` / `metronomeEnabled`) remains PERMITTED — never forced off!
    return { enforced: true, saved, reason: null };
  }

  /**
   * WP A (A10, A12): Audits actual `state` control flags before finalizing an Independent
   * attempt so any programmatic bypass or unverifiable aid activation taints/downgrades it.
   */
  function auditIndependentControlIntegrity(active) {
    if (!active || !active.tracker || active.tracker.requestedMode !== 'independent') return [];
    const c = active.controls;
    if (!c || typeof c !== 'object') return [];
    const violations = [];
    if (c.waitModeEnabled === true) violations.push('waitMode');
    if (c.autoSlowdownEnabled === true) violations.push('autoSlowdown');
    if (c.ytSyncEnabled === true) violations.push('backingAccompaniment');
    if (c.mp3UkeOverlayEnabled === true) violations.push('backingAccompaniment');
    if (c.chordChangeCueEnabled === true) violations.push('hints');
    if (c.showNextFretboardDiagram === true) violations.push('displayedSolutions');
    if (c.ttsEnabled === true || c.ttsSingLyricsEnabled === true) violations.push('hints');
    if ('musicMuted' in c && c.musicMuted === false) violations.push('backingAccompaniment');
    if ('vocalMuted' in c && c.vocalMuted === false) violations.push('backingAccompaniment');
    const engine = getMod('assessmentEngine', './assessment-engine.js');
    if (engine && violations.length) {
      violations.forEach((flag) => engine.recordAssistanceUsage(active.tracker, flag, true));
    }
    return violations;
  }

  function restoreGuidedSettings(active) {
    if (!active || !active.controls) return;
    if (active.savedGuidedSettings) {
      Object.assign(active.controls, active.savedGuidedSettings);
    }
    active.controls.m3IndependentAttemptActive = false;
  }

  /**
   * Starts a live practice attempt with normalized six-instrument task specification,
   * real control enforcement, genuine session identity, and bounded multi-window capture.
   */
  function beginPracticeAttempt(params) {
    const engine = getMod('assessmentEngine', './assessment-engine.js');
    const contracts = getMod('assessmentContracts', './assessment-contracts.js');
    const p = params || {};
    const inst = (p.instrumentId || 'ukulele').toLowerCase();
    const scopeId = (p.user && p.user.id) ? String(p.user.id) : 'guest';
    const nowMs = typeof p.nowMs === 'number' ? p.nowMs : (p.nowIso ? Date.parse(p.nowIso) : Date.now());
    const sessionId = p.sessionId || getOrCreatePracticeSessionId(scopeId, inst, { nowMs, storage: p.storage });
    const requestedMode = p.requestedMode || (runtimeState.independentModeRequested ? 'independent' : 'guided');

    // WP4: Normalize real drill metadata into explicit six-instrument task specification
    const normalizedTask = contracts && typeof contracts.normalizeDrillToTaskSpec === 'function'
      ? contracts.normalizeDrillToTaskSpec(inst, p.drillMeta || p.taskSpec || {}, {
          capoFret: p.capoFret,
          tuning: p.tuning,
          notationMode: p.notationMode
        })
      : (p.taskSpec || {});

    const mergedTaskSpec = Object.assign({}, normalizedTask, p.taskSpec || {});
    const rubric = p.taskRubric !== undefined ? p.taskRubric : mergedTaskSpec.rubric;

    const controls = p.controls || null;
    let savedGuidedSettings = null;
    let effectiveRequestedMode = requestedMode;
    let enforcementDowngradeReason = null;

    if (requestedMode === 'independent') {
      if (p.cannotEnforceIndependent) {
        effectiveRequestedMode = 'guided';
        enforcementDowngradeReason = 'independent_controls_unenforceable';
      } else if (controls) {
        const enf = enforceRealIndependentControls(controls);
        if (!enf.enforced) {
          effectiveRequestedMode = 'guided';
          enforcementDowngradeReason = enf.reason;
        } else {
          savedGuidedSettings = enf.saved;
        }
      }
    }

    const tracker = engine.createAttemptTracker({
      attemptId: p.attemptId,
      sessionId,
      instrumentId: inst,
      taskId: mergedTaskSpec.taskId || (p.drillMeta && p.drillMeta.id) || 'practice-task',
      competencyBundleId: (rubric && rubric.rubricId) || mergedTaskSpec.taskId || 'general',
      taskSpec: mergedTaskSpec,
      taskRubric: rubric,
      requestedMode: effectiveRequestedMode,
      nowIso: p.nowIso
    });
    if (enforcementDowngradeReason) {
      tracker.enforcementDowngradeReason = enforcementDowngradeReason;
    }

    const micOwnership = p.sharedStream
      ? { owner: 'shared_stage', stream: p.sharedStream }
      : (p.exclusiveStream ? { owner: 'm3_exclusive', stream: p.exclusiveStream } : { owner: 'none', stream: null });

    runtimeState.activeAttempt = {
      tracker,
      drillMeta: p.drillMeta || null,
      taskSpec: mergedTaskSpec,
      controls,
      savedGuidedSettings,
      micOwnership,
      sampleRate: Number(p.sampleRate) || 44100,
      lastWindowCapturedMs: -Infinity,
      windowSeq: 0,
      seenWindowIds: new Set(),
      windowSummaries: [], // Bounded incremental feature evaluations (max 64)
      progressionWindowSummaries: [], // Bounded scalar chord-window summaries (max 256, zero raw PCM)
      retainedWindows: [], // Max 4 bounded transient non-overlapping windows (discarded on finish)
      observedOnsetsMs: [],
      observedDurationsMs: [],
      storage: p.storage,
      user: p.user || null
    };

    return runtimeState.activeAttempt;
  }

  /**
   * WP2 & WP3 (M32-06..12): Bounded incremental non-overlapping window analyzer + onset/duration capture.
   * Evaluates representative windows across the whole attempt without retaining unbounded PCM.
   */
  function feedLivePcmFrame(pcmFloat32, sampleRate, onsetMs, opts) {
    const active = runtimeState.activeAttempt;
    const audioMod = getMod('assessmentAudio', './assessment-audio.js');
    if (!active) return false;

    const o = opts || {};
    const sr = Number(sampleRate) || active.sampleRate || 44100;
    active.sampleRate = sr;

    // Record genuine onset & duration observations when supplied by the app's onset detector
    if (typeof onsetMs === 'number' && Number.isFinite(onsetMs)) {
      if (active.observedOnsetsMs.length < MAX_OBSERVED_ONSETS) {
        active.observedOnsetsMs.push(onsetMs);
      }
    }
    if (typeof o.durationMs === 'number' && Number.isFinite(o.durationMs) && o.durationMs > 0) {
      if (active.observedDurationsMs.length < MAX_OBSERVED_ONSETS) {
        active.observedDurationsMs.push(Math.round(o.durationMs));
      }
    }

    if (!pcmFloat32 || !pcmFloat32.length || !audioMod) return true;

    // C10: Window identity deduplication — never double-count repeated analyser frames
    if (o.windowId !== undefined && o.windowId !== null && o.windowId !== '') {
      const widKey = String(o.windowId);
      if (active.seenWindowIds && active.seenWindowIds.has(widKey)) {
        return false;
      }
      if (active.seenWindowIds) active.seenWindowIds.add(widKey);
    }

    // Non-overlapping window throttle: skip overlapping frames unless timestamp advanced >= 80% of window length
    const windowDurMs = (pcmFloat32.length / sr) * 1000;
    const frameTimeMs = typeof o.frameTimeMs === 'number'
      ? o.frameTimeMs
      : (typeof onsetMs === 'number' ? onsetMs : (active.lastWindowCapturedMs === -Infinity ? 0 : active.lastWindowCapturedMs + windowDurMs));

    if (active.lastWindowCapturedMs !== -Infinity && (frameTimeMs - active.lastWindowCapturedMs) < windowDurMs * 0.80) {
      return true;
    }
    active.lastWindowCapturedMs = frameTimeMs;

    // Lightweight scalar RMS (raw PCM is never persisted)
    let sumSq = 0;
    for (let i = 0; i < pcmFloat32.length; i++) sumSq += pcmFloat32[i] * pcmFloat32[i];
    const rms = Math.round(Math.sqrt(sumSq / pcmFloat32.length) * 10000) / 10000;

    // Run incremental feature extraction immediately & discard raw PCM (transient memory only!)
    const windowTask = Object.assign({}, active.taskSpec, {
      expectedBeatsMs: [],
      taskType: active.taskSpec.taskType === 'melody_sequence' ? 'monophonic_note' : (active.taskSpec.taskType === 'chord_progression' ? 'chord' : active.taskSpec.taskType)
    });
    const evalRes = audioMod.assessInstrumentAttempt(
      active.tracker.instrumentId,
      windowTask,
      { pcm: pcmFloat32, sampleRate: sr },
      { isIndependent: active.tracker.requestedMode === 'independent' }
    );

    const isNewOnset = typeof onsetMs === 'number' && Number.isFinite(onsetMs);
    const windowId = (o.windowId !== undefined && o.windowId !== null && o.windowId !== '')
      ? String(o.windowId)
      : `win_${++active.windowSeq}`;
    const startMs = frameTimeMs;
    const roundedWinDurMs = Math.max(1, Math.round(windowDurMs));
    const endMs = typeof o.endMs === 'number' && Number.isFinite(o.endMs)
      ? o.endMs
      : (typeof o.durationMs === 'number' && Number.isFinite(o.durationMs) && o.durationMs > 0
        ? startMs + Math.round(o.durationMs)
        : startMs + roundedWinDurMs);
    const durationMs = Math.max(0, Math.round(endMs - startMs));
    const rearticulationDetected = o.rearticulationDetected !== undefined
      ? Boolean(o.rearticulationDetected)
      : Boolean(isNewOnset && o.isSegmentBoundary !== false);
    const signalReasons = evalRes.signalReasons || [];

    const summaryRecord = {
      windowId,
      taskId: active.taskSpec ? active.taskSpec.taskId : null,
      instrumentId: active.tracker ? active.tracker.instrumentId : null,
      candidateCount: active.taskSpec && Array.isArray(active.taskSpec.candidateChords) ? active.taskSpec.candidateChords.length : 0,
      frameTimeMs,
      startMs,
      endMs,
      windowDurMs: roundedWinDurMs,
      durationMs,
      rms,
      isNewOnset,
      rearticulationDetected,
      explicitBarBoundary: Boolean(o.explicitBarBoundary),
      boundaryType: o.boundaryType || (rearticulationDetected ? (o.rearticulationDetected ? 'explicit_rearticulation' : 'onset_detected') : 'continuation'),
      ambiguous: signalReasons.includes('ambiguous_polyphony'),
      clipping: signalReasons.includes('clipping'),
      silence: signalReasons.includes('silence') || signalReasons.includes('low_signal'),
      windowLen: pcmFloat32.length,
      score: evalRes.score,
      confidence: evalRes.confidence,
      musicalOutcome: evalRes.musicalOutcome,
      metrics: evalRes.metrics,
      signalReasons,
      feedback: evalRes.feedback
    };

    if (active.retainedWindows.length >= 4) active.retainedWindows.shift();
    active.retainedWindows.push({ pcm: new Float32Array(pcmFloat32), sampleRate: sr, frameTimeMs });
    if (active.windowSummaries.length >= MAX_INCREMENTAL_WINDOWS) {
      active.windowSummaries.shift();
    }
    active.windowSummaries.push(summaryRecord);

    if (active.taskSpec && active.taskSpec.taskType === 'chord_progression') {
      if (active.progressionWindowSummaries.length >= MAX_PROGRESSION_WINDOWS) {
        active.progressionWindowSummaries.shift();
      }
      active.progressionWindowSummaries.push(summaryRecord);
    }
    return true;
  }

  function recordLiveControlAid(flagName) {
    const active = runtimeState.activeAttempt;
    const engine = getMod('assessmentEngine', './assessment-engine.js');
    if (!active || !engine) return false;
    engine.recordAssistanceUsage(active.tracker, flagName, true);
    return true;
  }

  function interruptActiveAttempt(reason) {
    const active = runtimeState.activeAttempt;
    const engine = getMod('assessmentEngine', './assessment-engine.js');
    if (!active || !engine) return false;
    engine.recordAttemptInterruption(active.tracker, reason || 'interrupted');
    return true;
  }

  /**
   * Cancels/aborts an active attempt (navigation away, stopPlayback, error, or mic failure):
   * records interruption, safely releases ONLY M3-exclusive mic tracks, and restores Guided settings.
   */
  function cancelOrInterruptAttempt(reason) {
    const active = runtimeState.activeAttempt;
    if (!active) return null;
    interruptActiveAttempt(reason || 'cancelled');
    const micRelease = releaseAttemptMicSafely(active.micOwnership);
    restoreGuidedSettings(active);
    if (active && active.retainedWindows) active.retainedWindows.length = 0;
    runtimeState.activeAttempt = null;
    return { interrupted: true, reason: reason || 'cancelled', micRelease };
  }

  function releaseAttemptMicSafely(micOwnership) {
    if (!micOwnership || !micOwnership.stream) return { released: 0, preservedShared: false };
    if (micOwnership.owner === 'shared_stage') {
      return { released: 0, preservedShared: true };
    }
    if (micOwnership.owner === 'm3_exclusive') {
      const audioMod = getMod('assessmentAudio', './assessment-audio.js');
      const count = audioMod ? audioMod.releaseMediaStreamTracks(micOwnership.stream) : 0;
      return { released: count, preservedShared: false };
    }
    return { released: 0, preservedShared: false };
  }

  /**
   * Aggregates bounded multi-window incremental evaluations + full-attempt onset/beat-grid rhythm.
   */
  function aggregateWindowSummaries(active, taskSpec) {
    const audioMod = getMod('assessmentAudio', './assessment-audio.js');
    const contracts = getMod('assessmentContracts', './assessment-contracts.js');
    auditIndependentControlIntegrity(active);
        const inst = active.tracker.instrumentId;
    const bp = contracts ? contracts.getInstrumentBlueprint(inst) : null;
    const summaries = active.windowSummaries;

    // WP B (A15-A20): Ordered multi-note scale/melody sequence evaluation
    if (taskSpec.taskType === 'melody_sequence' && audioMod && typeof audioMod.assessNoteSequence === 'function') {
      const obsEvents = summaries.map((w) => ({
        detectedHz: w.metrics ? w.metrics.detectedHz : null,
        confidence: w.confidence,
        isNewOnset: Boolean(w.isNewOnset)
      }));
      const seqRes = audioMod.assessNoteSequence(inst, taskSpec.expectedSequence, obsEvents, {
        passScore: (taskSpec.rubric && taskSpec.rubric.passScore) || 75,
        pitchCentsTolerance: (taskSpec.rubric && taskSpec.rubric.pitchCentsTolerance) || 30
      });
      return Object.assign({}, seqRes, {
        taskId: taskSpec.taskId,
        evidenceClass: seqRes.confidence === 'unassessable' ? 'unassessable' : (active.tracker.requestedMode === 'independent' ? 'audio_independent' : 'audio_guided'),
        signalReasons: seqRes.reason ? [seqRes.reason] : [],
        rawAudioRetained: false,
        rawAudioUploaded: false
      });
    }

    // M3.2.1.1 (WP C + Repetition/Duration Integrity): Ordered multi-chord progression evaluation
    if (taskSpec.taskType === 'chord_progression' && Array.isArray(taskSpec.expectedProgression) && audioMod && typeof audioMod.assessChordProgression === 'function') {
      // M3.2.1.2 (A06/A17/A25): Unsupported task chords or incomplete candidate coverage -> formative/unassessable
      if ((Array.isArray(taskSpec.unsupportedChords) && taskSpec.unsupportedChords.length > 0) || taskSpec.candidateCoverageComplete === false) {
        return {
          instrumentId: inst,
          taskId: taskSpec.taskId,
          score: null,
          confidence: 'unassessable',
          evidenceClass: 'unassessable',
          musicalOutcome: 'unassessable',
          passed: false,
          reason: 'unsupported_chord_symbol',
          metrics: {
            matchedCount: 0,
            totalExpected: taskSpec.expectedProgression.length,
            chordScore: null,
            unsupportedChords: taskSpec.unsupportedChords || [],
            candidateCount: Array.isArray(taskSpec.candidateChords) ? taskSpec.candidateChords.length : 0
          },
          signalReasons: ['unsupported_chord_symbol'],
          feedback: {
            headline: 'Unsupported chord symbol for this instrument — formative practice only',
            measuredSummary: `Chord(s) ${(taskSpec.unsupportedChords || []).join(', ')} are outside supported polyphonic classification for ${inst}.`,
            notMeasured: ['Unsupported chord symbols were not simplified or evaluated for Independent mastery.'].concat(bp ? bp.nonClaims : []),
            nextStep: 'Continue practicing freely on your Guided Path.'
          },
          rawAudioRetained: false,
          rawAudioUploaded: false
        };
      }
      const rawProgSummaries = (Array.isArray(active.progressionWindowSummaries) && active.progressionWindowSummaries.length)
        ? active.progressionWindowSummaries
        : summaries;
      // A25/A26: Filter to windows bound to the active attempt's taskId and instrumentId
      const progSummaries = rawProgSummaries.filter((w) =>
        (!w.taskId || w.taskId === taskSpec.taskId) &&
        (!w.instrumentId || w.instrumentId === inst)
      );
      const obsChords = progSummaries.map((w) => ({
        windowId: w.windowId,
        detectedChord: w.metrics ? w.metrics.detectedChord : null,
        chordScore: w.metrics ? w.metrics.chordScore : null,
        confidence: w.confidence,
        startMs: typeof w.startMs === 'number' ? w.startMs : w.frameTimeMs,
        endMs: typeof w.endMs === 'number' ? w.endMs : null,
        durationMs: typeof w.durationMs === 'number' ? w.durationMs : null,
        windowDurMs: typeof w.windowDurMs === 'number' ? w.windowDurMs : null,
        rms: w.rms,
        ambiguous: Boolean(w.ambiguous || (w.signalReasons || []).includes('ambiguous_polyphony')),
        clipping: Boolean(w.clipping || (w.signalReasons || []).includes('clipping')),
        silence: Boolean(w.silence || (w.signalReasons || []).includes('silence') || (w.signalReasons || []).includes('low_signal')),
        signalReasons: w.signalReasons || [],
        isNewOnset: Boolean(w.isNewOnset),
        isNewSegment: Boolean(w.isNewOnset || w.rearticulationDetected),
        rearticulationDetected: w.rearticulationDetected,
        explicitBarBoundary: Boolean(w.explicitBarBoundary),
        boundaryType: w.boundaryType || null
      }));
      const targetArg = taskSpec.expectedProgressionTarget || taskSpec.expectedProgression;
      const progRes = audioMod.assessChordProgression(inst, targetArg, obsChords, {
        passScore: (taskSpec.rubric && taskSpec.rubric.passScore) || 72,
        expectedProgressionTarget: taskSpec.expectedProgressionTarget || null
      });
      const resolvedEvidenceClass = progRes.evidenceClass || (progRes.confidence === 'unassessable'
        ? 'unassessable'
        : (active.tracker.requestedMode === 'independent' ? 'audio_independent' : 'audio_guided'));
      return Object.assign({}, progRes, {
        taskId: taskSpec.taskId,
        evidenceClass: resolvedEvidenceClass,
        signalReasons: progRes.reason ? [progRes.reason] : [],
        rawAudioRetained: false,
        rawAudioUploaded: false
      });
    }

    const validWindows = summaries.filter((w) => (w.confidence === 'high' || w.confidence === 'medium') && typeof w.score === 'number');
    const lowConfWindows = summaries.filter((w) => w.confidence === 'low');
    const unassessableWindows = summaries.filter((w) => w.confidence === 'unassessable');

    // Evaluate genuine rhythm ONLY when BOTH observed onsets AND expected beat grid exist
    let rhythmEval = null;
    const hasExpectedGrid = Array.isArray(taskSpec.expectedBeatsMs) && taskSpec.expectedBeatsMs.length > 0;
    const hasObservedOnsets = active.observedOnsetsMs.length >= 2;
    if (hasExpectedGrid && hasObservedOnsets && audioMod) {
      const t0 = active.observedOnsetsMs[0];
      const relOnsets = active.observedOnsetsMs.map((t) => Math.max(0, t - t0));
      const maxRelMs = relOnsets[relOnsets.length - 1];
      const beatMs = 60000 / Math.max(30, Number(taskSpec.bpm) || 80);
      const spanGrid = taskSpec.expectedBeatsMs.filter((bt) => bt <= maxRelMs + beatMs * 0.5);
      const effectiveGrid = spanGrid.length >= 2 ? spanGrid : taskSpec.expectedBeatsMs.slice(0, relOnsets.length);
      rhythmEval = audioMod.analyzeRhythmAndDuration(relOnsets, effectiveGrid, taskSpec.bpm || 80, {
        observedDurationsMs: active.observedDurationsMs.length ? active.observedDurationsMs : undefined,
        expectedDurationsMs: taskSpec.expectedDurationsMs
      });
    }

    // If zero valid audio windows were captured -> honest unassessable/low-confidence (NOT fabricated pass/fail!)
    if (validWindows.length === 0) {
      const hasClipping = lowConfWindows.some((w) => w.signalReasons.includes('clipping'));
      const hasNoise = lowConfWindows.some((w) => w.signalReasons.includes('high_noise'));
      const conf = lowConfWindows.length > 0 ? 'low' : 'unassessable';
      const reasons = hasClipping ? ['clipping'] : (hasNoise ? ['high_noise'] : ['insufficient_valid_windows']);
      return {
        instrumentId: inst,
        taskId: taskSpec.taskId,
        score: null,
        confidence: conf,
        musicalOutcome: conf === 'low' ? 'inconclusive_signal' : 'unassessable',
        evidenceClass: conf === 'unassessable' ? 'unassessable' : (active.tracker.requestedMode === 'independent' ? 'audio_independent' : 'audio_guided'),
        metrics: {
          pitchScore: null,
          chordScore: null,
          rhythmScore: rhythmEval ? rhythmEval.score : null,
          durationScore: rhythmEval ? rhythmEval.durationScore : null,
          windowsAnalyzed: summaries.length,
          validWindows: 0,
          silentOrUnassessableWindows: unassessableWindows.length
        },
        signalReasons: reasons,
        feedback: {
          headline: conf === 'low'
            ? 'Low-confidence audio reading — not treated as musical failure'
            : 'Insufficient usable audio — not counted as a musical miss',
          measuredSummary: `Analyzed ${summaries.length} window(s); 0 met signal quality thresholds.`,
          notMeasured: ['Rhythm/timing not measured without valid onset & beat-grid data.'].concat(bp ? bp.nonClaims : []),
          nextStep: 'Play steadily closer to the microphone in a quiet spot, or continue with a non-microphone self-check.'
        },
        rawAudioRetained: false,
        rawAudioUploaded: false
      };
    }

    // Compute median score across representative valid windows so one trailing silent/glitch frame cannot ruin a solid take
    const sortedScores = validWindows.map((w) => w.score).sort((a, b) => a - b);
    const medianAudioScore = sortedScores[Math.floor(sortedScores.length / 2)];
    const highCount = validWindows.filter((w) => w.confidence === 'high').length;
    const confidence = highCount >= Math.ceil(validWindows.length * 0.5) ? 'high' : 'medium';

    const pitchScores = validWindows.map((w) => w.metrics && w.metrics.pitchScore).filter((v) => typeof v === 'number');
    const chordScores = validWindows.map((w) => w.metrics && w.metrics.chordScore).filter((v) => typeof v === 'number');
    const avg = (arr) => arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null;

    const pitchScore = avg(pitchScores);
    const chordScore = avg(chordScores);
    const rhythmScore = (rhythmEval && typeof rhythmEval.score === 'number') ? rhythmEval.score : null;
    const durationScore = (rhythmEval && typeof rhythmEval.durationScore === 'number') ? rhythmEval.durationScore : null;

    const parts = [medianAudioScore];
    if (rhythmScore !== null) parts.push(rhythmScore);
    if (durationScore !== null) parts.push(durationScore);
    const finalScore = Math.round(parts.reduce((a, b) => a + b, 0) / parts.length);

    const measuredParts = [`Multi-window audio (${validWindows.length}/${summaries.length} valid windows): ${medianAudioScore}%`];
    if (pitchScore !== null) measuredParts.push(`Pitch: ${pitchScore}%`);
    if (chordScore !== null) measuredParts.push(`Chord: ${chordScore}%`);
    if (rhythmScore !== null) measuredParts.push(`Rhythm (${active.observedOnsetsMs.length} onsets): ${rhythmScore}%`);
    if (durationScore !== null) measuredParts.push(`Duration: ${durationScore}%`);

    const notMeasured = (bp ? bp.nonClaims.slice() : []);
    if (rhythmScore === null) {
      notMeasured.unshift('Rhythm/timing was not measured (no matched onset + expected beat-grid evidence).');
    }
    if (taskSpec.pitchMetadataAvailable === false) {
      notMeasured.unshift('Target pitch metadata was not unambiguous for this drill (formative feedback only).');
    }

    const passCut = (taskSpec.rubric && typeof taskSpec.rubric.passScore === 'number') ? taskSpec.rubric.passScore : null;
    const musicalOutcome = passCut !== null ? (finalScore >= passCut ? 'passed' : 'needs_practice') : 'practised';

    return {
      instrumentId: inst,
      taskId: taskSpec.taskId,
      score: finalScore,
      confidence,
      musicalOutcome,
      evidenceClass: active.tracker.requestedMode === 'independent' ? 'audio_independent' : 'audio_guided',
      metrics: {
        pitchScore,
        chordScore,
        rhythmScore,
        durationScore,
        windowsAnalyzed: summaries.length,
        validWindows: validWindows.length,
        observedOnsetCount: active.observedOnsetsMs.length
      },
      signalReasons: [],
      feedback: {
        headline: musicalOutcome === 'passed' ? 'Solid musical evidence recorded' : 'Useful practice take — clear focus area identified',
        measuredSummary: measuredParts.join(' · '),
        notMeasured,
        nextStep: musicalOutcome === 'passed'
          ? 'Great momentum — move to your next Guided Path activity.'
          : 'Focus on steady pulse and clean tone, then try another take when ready.'
      },
      rawAudioRetained: false,
      rawAudioUploaded: false
    };
  }

  function finishPracticeAttempt(params) {
    const active = runtimeState.activeAttempt;
    if (!active) return null;
    auditIndependentControlIntegrity(active);

    const p = params || {};
    const audioMod = getMod('assessmentAudio', './assessment-audio.js');
    const engine = getMod('assessmentEngine', './assessment-engine.js');
    const store = getMod('assessmentStore', './assessment-store.js');

    const inst = active.tracker.instrumentId;
    const taskSpec = Object.assign({}, active.taskSpec, p.taskSpec || {});
    // If task lacks unambiguous pitch metadata, it cannot qualify for independent mastery
    const hasExplicitTarget = Boolean(taskSpec.expectedNote || taskSpec.expectedHz || taskSpec.expectedChord || (Array.isArray(taskSpec.expectedProgression) && taskSpec.expectedProgression.length >= 2));
    const effectiveRubric = (taskSpec.pitchMetadataAvailable === false && !hasExplicitTarget) ? null : active.tracker.taskRubric;

    let audioResult = null;
    if (p.signalBundle) {
      audioResult = audioMod.assessInstrumentAttempt(inst, taskSpec, p.signalBundle, {
        isIndependent: active.tracker.requestedMode === 'independent'
      });
    } else if (active.windowSummaries.length > 0) {
      // If finishPracticeAttempt received explicit taskSpec overrides (e.g. capoFret/expectedNote),
      // re-evaluate the bounded transient retained windows against the final taskSpec cleanly.
      if (p.taskSpec && Object.keys(p.taskSpec).length > 0 && active.retainedWindows.length > 0) {
        const winTask = Object.assign({}, taskSpec, { expectedBeatsMs: [] });
        active.windowSummaries = active.retainedWindows.map((rw) => {
          const ev = audioMod.assessInstrumentAttempt(inst, winTask, { pcm: rw.pcm, sampleRate: rw.sampleRate }, {
            isIndependent: active.tracker.requestedMode === 'independent'
          });
          return {
            frameTimeMs: rw.frameTimeMs,
            windowLen: rw.pcm.length,
            score: ev.score,
            confidence: ev.confidence,
            musicalOutcome: ev.musicalOutcome,
            metrics: ev.metrics,
            signalReasons: ev.signalReasons || [],
            feedback: ev.feedback
          };
        });
      }
      audioResult = aggregateWindowSummaries(active, taskSpec);
    } else {
      audioResult = audioMod.assessInstrumentAttempt(inst, taskSpec, {
        nonAudioSelfCheck: true,
        selfCheckPassed: Boolean(p.selfCheckPassed || (typeof p.legacyScorePct === 'number' && p.legacyScorePct >= 65)),
        taskScore: typeof p.legacyScorePct === 'number' ? p.legacyScorePct : undefined,
        permissionDenied: Boolean(p.permissionDenied)
      }, { isIndependent: false });
    }

    const finalized = engine.finalizeAttemptEvidence(active.tracker, audioResult, {
      nowIso: p.nowIso,
      taskRubric: effectiveRubric
    });
    if (active.tracker.enforcementDowngradeReason && !finalized.downgradeReasons.includes(active.tracker.enforcementDowngradeReason)) {
      finalized.downgradeReasons.push(active.tracker.enforcementDowngradeReason);
      finalized.qualifiesAsIndependentDemo = false;
    }

    const updatedState = store.recordAttempt(finalized, {
      storage: p.storage !== undefined ? p.storage : active.storage,
      user: p.user !== undefined ? p.user : active.user,
      instrumentId: inst,
      nowIso: p.nowIso
    });

    const micRelease = releaseAttemptMicSafely(active.micOwnership);
    restoreGuidedSettings(active);

    const feedbackView = {
      attemptId: finalized.attemptId,
      instrumentId: inst,
      score: finalized.score,
      confidence: finalized.confidence,
      effectiveMode: finalized.effectiveMode,
      evidenceClass: finalized.evidenceClass,
      qualifiesAsIndependentDemo: finalized.qualifiesAsIndependentDemo,
      downgradeReasons: finalized.downgradeReasons,
      rubricId: finalized.rubricId,
      rubricPassScore: finalized.rubricPassScore,
      rubricCalibrationStatus: (effectiveRubric && effectiveRubric.calibrationStatus) || 'uncalibrated',
      measuredSummary: (finalized.feedback && finalized.feedback.measuredSummary) || '',
      notMeasured: (finalized.feedback && finalized.feedback.notMeasured) || [],
      nextStep: (finalized.feedback && finalized.feedback.nextStep) || '',
      headline: (finalized.feedback && finalized.feedback.headline) || ''
    };

    runtimeState.lastFeedback = feedbackView;
    if (active && active.retainedWindows) active.retainedWindows.length = 0;
    runtimeState.activeAttempt = null;

    if (typeof p.onSyncNeeded === 'function' && (p.user || active.user)) {
      p.onSyncNeeded(updatedState);
    }

    return {
      attempt: finalized,
      state: updatedState,
      feedback: feedbackView,
      micRelease
    };
  }

  function getActiveAttempt() {
    return runtimeState.activeAttempt;
  }

  function getActivePlacementSession() {
    return runtimeState.activePlacementSession;
  }

  const assessmentRuntime = Object.freeze({
    SESSION_IDLE_TIMEOUT_MS,
    MAX_INCREMENTAL_WINDOWS,
    REAL_APP_INDEPENDENT_CONTROL_KEYS,
    getOrCreatePracticeSessionId,
    startNewPracticeSession,
    clearInMemorySessionCache,
    getLearnStripViewModel,
    beginUiPlacement,
    submitUiPlacementProbe,
    recalibrateUiPlacement,
    setIndependentModeRequested,
    enforceRealIndependentControls,
    auditIndependentControlIntegrity,
    beginPracticeAttempt,
    feedLivePcmFrame,
    recordLiveControlAid,
    interruptActiveAttempt,
    cancelOrInterruptAttempt,
    releaseAttemptMicSafely,
    finishPracticeAttempt,
    getActiveAttempt,
    getActivePlacementSession
  });

  QCoach.assessmentRuntime = assessmentRuntime;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = assessmentRuntime;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
