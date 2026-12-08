/**
 * QCoach Studio — Universal Stage Shell & Lifecycle Coordinator (M5.5.2)
 * Owns shared Stage framing, activity/instrument identity, Play / Done / Next /
 * Interrupt / Resume lifecycle, single-stream microphone coordination, and safe
 * error/end-of-sequence recovery states.
 *
 * Strict boundaries:
 * - Does NOT reimplement lesson progression, drill scoring, M3 assessment trust,
 *   M4 adaptive scheduling, M5 achievement awarding, or M5.5.1 R1.1 theme/auth sync.
 * - Done is enabled ONLY when the existing activity engine reports legitimate completion
 *   and executes the existing completion callback at most once (idempotent).
 * - Play, pause, exit, reload, or abandon NEVER mark an activity complete.
 * - Resume storage is strictly account- and instrument-scoped.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const SHELL_STATES = Object.freeze({
    IDLE: 'idle',
    ACTIVE: 'active',
    COMPLETION_READY: 'completion_ready',
    COMPLETED: 'completed',
    INTERRUPTED: 'interrupted',
    END_OF_SEQUENCE: 'end_of_sequence',
    ERROR: 'error'
  });

  function getDescriptorModule() {
    if (QCoach.activityDescriptor) return QCoach.activityDescriptor;
    if (typeof require === 'function') return require('./activity-descriptor.js');
    return null;
  }

  function getRegistryModule() {
    if (QCoach.activityRegistry) return QCoach.activityRegistry;
    if (typeof require === 'function') return require('./activity-registry.js');
    return null;
  }

  function getRenderersModule() {
    if (QCoach.stageRenderers) return QCoach.stageRenderers;
    if (typeof require === 'function') return require('./instrument-renderers.js');
    return null;
  }

  function getStorageModule() {
    if (QCoach.storage) return QCoach.storage;
    if (typeof require === 'function') {
      try { return require('../core/storage.js'); } catch (e) {}
    }
    return null;
  }

  function getNavigationModule() {
    if (QCoach.navigation) return QCoach.navigation;
    if (typeof require === 'function') {
      try { return require('../core/navigation.js'); } catch (e) {}
    }
    return null;
  }

  function getDashboardModule() {
    if (QCoach.dashboard) return QCoach.dashboard;
    if (typeof require === 'function') {
      try { return require('../core/dashboard.js'); } catch (e) {}
    }
    return null;
  }

  function getResumeStorageKey(opts) {
    const options = opts || {};
    const sm = getStorageModule();
    if (sm && typeof sm.getActiveUserScopePrefix === 'function') {
      return `${sm.getActiveUserScopePrefix(options)}stage_resume_v1`;
    }
    const uid = options.user && options.user.id ? options.user.id : 'guest';
    const inst = options.instrumentId || 'ukulele';
    const instPrefix = inst === 'ukulele' ? '' : `${inst}_`;
    return `qcoach_u_${uid}_${instPrefix}stage_resume_v1`;
  }

  function createStageShell(defaultDeps) {
    const deps = Object.assign({}, defaultDeps || {});

    let sessionSeq = 0;
    const completedSessionTokens = new Set();

    let shellState = {
      status: SHELL_STATES.IDLE,
      descriptor: null,
      renderer: null,
      resolvedEntity: null,
      sessionToken: null,
      completionEligible: false,
      completionCommitted: false,
      completionPayload: null,
      lastError: null,
      endOfSequenceReason: null,
      isResumedSession: false,
      progressSnapshot: null,
      micOwner: null,
      micOwnerSessionToken: null,
      activeMicStream: null,
      micRequestSeq: 0,
      activeMicPromise: null
    };

    const listeners = new Set();
    const micCleanupHooks = new Set();
    let releasingMic = false;

    function subscribe(fn) {
      if (typeof fn !== 'function') return () => {};
      listeners.add(fn);
      return () => listeners.delete(fn);
    }

    function emitStateChange(eventType) {
      const snap = getState();
      try {
        const an = QCoach && QCoach.analytics;
        const desc = snap.descriptor || snap.activeDescriptor || {};
        if (an && an.stopwatch) {
          if (eventType === 'played' || eventType === 'resumed') {
            an.stopwatch.start({
              instrumentId: desc.instrumentId || null,
              entityId: desc.sourceRef || desc.id || null,
              activityType: desc.activityType || 'drill'
            });
          } else if (eventType === 'completion_ready' || eventType === 'completed') {
            an.stopwatch.complete();
          } else if (eventType === 'interrupted' || eventType === 'returned_to_learn' || eventType === 'error') {
            an.stopwatch.onRouteOrContextChange(eventType);
          }
        }
        if (an && typeof an.recordEvent === 'function' && snap.sessionToken) {
          if (eventType === 'played') {
            an.recordEvent({
              clientEventId: 'm64_start_' + String(snap.sessionToken).slice(0, 96),
              eventName: 'practice.session_started',
              appSurface: 'stage',
              instrumentId: desc.instrumentId || null,
              entityId: desc.sourceRef || desc.id || null,
              metadata: {
                activity_type: String(desc.activityType || 'drill'),
                family: String(desc.family || 'unknown')
              }
            });
          } else if ((eventType === 'interrupted' || eventType === 'returned_to_learn') && !snap.completionCommitted) {
            an.recordEvent({
              clientEventId: 'm64_exit_' + String(snap.sessionToken).slice(0, 96),
              eventName: 'practice.attempt_exited_early',
              appSurface: 'stage',
              instrumentId: desc.instrumentId || null,
              entityId: desc.sourceRef || desc.id || null,
              metadata: {
                exit_reason: String(eventType),
                activity_type: String(desc.activityType || 'drill')
              }
            });
          }
        }
      } catch (_) {}
      listeners.forEach((fn) => {
        try { fn(snap, eventType); } catch (e) {}
      });
      if (QCoach.stateStore && typeof QCoach.stateStore.emit === 'function') {
        QCoach.stateStore.emit('stage:stateChanged', { eventType, state: snap });
      }
      renderShellDom(snap);
    }

    function getState() {
      return Object.freeze({
        status: shellState.status,
        descriptor: shellState.descriptor,
        rendererKey: shellState.renderer ? shellState.renderer.rendererKey : null,
        sessionToken: shellState.sessionToken,
        completionEligible: shellState.completionEligible,
        completionCommitted: shellState.completionCommitted,
        lastError: shellState.lastError,
        endOfSequenceReason: shellState.endOfSequenceReason,
        isResumedSession: shellState.isResumedSession,
        progressSnapshot: shellState.progressSnapshot ? Object.assign({}, shellState.progressSnapshot) : null,
        micActive: Boolean(shellState.activeMicStream),
        micOwner: shellState.micOwner,
        micOwnerSessionToken: shellState.micOwnerSessionToken,
        micRequestSeq: shellState.micRequestSeq
      });
    }

    function getDocument(opts) {
      const o = opts || {};
      return o.document || deps.document || (typeof document !== 'undefined' ? document : null);
    }

    function announceStatus(message, opts) {
      const doc = getDocument(opts);
      if (!doc || typeof doc.getElementById !== 'function') return;
      const liveEl = doc.getElementById('qcStageShellLiveRegion');
      if (liveEl) {
        liveEl.textContent = String(message || '');
      }
    }

    function renderShellDom(snap, opts) {
      const doc = getDocument(opts);
      if (!doc || typeof doc.getElementById !== 'function') return;

      const bar = doc.getElementById('qcStageShellBar');
      const fallbackEl = doc.getElementById('qcStageShellFallback');
      const badgeEl = doc.getElementById('qcStageShellActivityBadge');
      const instEl = doc.getElementById('qcStageShellInstrumentBadge');
      const titleEl = doc.getElementById('qcStageShellTitle');
      const statusEl = doc.getElementById('qcStageShellStatusPill');
      const btnDone = doc.getElementById('btnStageShellDone');
      const btnNext = doc.getElementById('btnStageShellNext');
      const surfaceMetaEl = doc.getElementById('qcStageShellSurfaceMeta');

      if (!bar) return;

      const hasDesc = Boolean(snap.descriptor);
      if (snap.status === SHELL_STATES.IDLE && !hasDesc) {
        bar.classList.add('hidden');
        if (fallbackEl) fallbackEl.classList.add('hidden');
        return;
      }

      bar.classList.remove('hidden');
      const dm = getDescriptorModule();
      const rm = getRenderersModule();

      if (hasDesc) {
        const desc = snap.descriptor;
        const typeLabel = (dm && dm.ACTIVITY_TYPE_LABELS[desc.activityType]) || desc.activityType;
        const instProf = rm ? rm.getInstrumentProfile(desc.instrumentId) : null;
        if (badgeEl) badgeEl.textContent = typeLabel;
        if (instEl) instEl.textContent = (instProf && instProf.shortName) || desc.instrumentId;
        if (titleEl) {
          const rawTitle = String((desc.launchContext && desc.launchContext.title) || desc.sourceRef || '').trim();
          const cleanTitle = rawTitle.replace(/^(?:Weak\s*Spot\s*Fix|Guided\s*Lesson|Skill\s*Gym|Warm[-\s]*Up|Free\s*Practice|Coach)\s*[:\-–—]\s*/i, '').trim() || rawTitle;
          titleEl.textContent = cleanTitle;
        }
        if (surfaceMetaEl && instProf) {
          surfaceMetaEl.textContent = `${instProf.tuningSummary} · ${instProf.actionVerb}`;
        }
      }

      const actionsWrap = doc.getElementById('qcStageShellActions');
      if (actionsWrap && actionsWrap.classList) {
        const showCompletionActions = (
          snap.status === SHELL_STATES.COMPLETION_READY ||
          snap.status === SHELL_STATES.COMPLETED
        );
        actionsWrap.classList.toggle('hidden', !showCompletionActions);
      }

      if (statusEl) {
        if (snap.status === SHELL_STATES.COMPLETION_READY) {
          statusEl.textContent = '✓ Ready to Finish';
          statusEl.setAttribute('data-qc-status', 'ready');
        } else if (snap.status === SHELL_STATES.COMPLETED) {
          statusEl.textContent = '✓ Completed';
          statusEl.setAttribute('data-qc-status', 'completed');
        } else if (snap.status === SHELL_STATES.END_OF_SEQUENCE) {
          statusEl.textContent = '🏁 Sequence Complete';
          statusEl.setAttribute('data-qc-status', 'end');
        } else if (snap.status === SHELL_STATES.ERROR) {
          statusEl.textContent = '⚠ Unavailable';
          statusEl.setAttribute('data-qc-status', 'error');
        } else if (snap.isResumedSession) {
          statusEl.textContent = '↻ Resumed';
          statusEl.setAttribute('data-qc-status', 'active');
        } else {
          statusEl.textContent = '● In Progress';
          statusEl.setAttribute('data-qc-status', 'active');
        }
      }

      if (btnDone) {
        const canDone = Boolean(snap.completionEligible && !snap.completionCommitted);
        btnDone.disabled = !canDone;
        btnDone.setAttribute('aria-disabled', canDone ? 'false' : 'true');
      }

      if (btnNext) {
        const hideNext = snap.status === SHELL_STATES.ERROR || snap.status === SHELL_STATES.END_OF_SEQUENCE;
        btnNext.disabled = hideNext;
        btnNext.setAttribute('aria-disabled', hideNext ? 'true' : 'false');
      }

      if (fallbackEl) {
        if (snap.status === SHELL_STATES.ERROR || snap.status === SHELL_STATES.END_OF_SEQUENCE) {
          fallbackEl.classList.remove('hidden');
          const fTitle = doc.getElementById('qcStageShellFallbackTitle');
          const fMsg = doc.getElementById('qcStageShellFallbackMsg');
          if (snap.status === SHELL_STATES.ERROR && snap.lastError) {
            if (fTitle) fTitle.textContent = snap.lastError.title || 'Activity unavailable';
            if (fMsg) fMsg.textContent = snap.lastError.message || 'Return to Learn to pick a valid activity.';
          } else {
            if (fTitle) fTitle.textContent = 'End of sequence';
            if (fMsg) {
              fMsg.textContent = snap.endOfSequenceReason === 'prerequisite_locked'
                ? 'Complete the current prerequisite before unlocking the next lesson. Return to Learn to see your path.'
                : 'You have reached the end of this sequence. Return to Learn for your next step.';
            }
          }
        } else {
          fallbackEl.classList.add('hidden');
        }
      }
    }

    function persistResumeRecord(descriptor, progressSnapshot, opts) {
      const dm = getDescriptorModule();
      const sm = getStorageModule();
      const options = opts || {};
      const compact = dm ? dm.toCompactReference(descriptor) : null;
      if (!compact) return null;

      const key = getResumeStorageKey({
        user: options.user !== undefined ? options.user : deps.getUser && deps.getUser(),
        instrumentId: descriptor.instrumentId,
        storage: options.storage || deps.storage
      });
      const payload = {
        schemaVersion: 1,
        descriptor: compact,
        progressSnapshot: progressSnapshot ? Object.assign({}, progressSnapshot) : { barIndex: 0, sectionIndex: 0, bpm: null },
        sessionToken: shellState.sessionToken,
        status: 'in_progress',
        updatedAt: (options.now && typeof options.now === 'function' ? options.now() : new Date().toISOString())
      };

      if (sm && typeof sm.writeJson === 'function') {
        sm.writeJson(key, payload, options.storage || deps.storage);
      } else {
        const store = options.storage || deps.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
        if (store) {
          try { store.setItem(key, JSON.stringify(payload)); } catch (e) {}
        }
      }
      return payload;
    }

    function clearResumeRecord(opts) {
      const options = opts || {};
      const key = getResumeStorageKey({
        user: options.user !== undefined ? options.user : deps.getUser && deps.getUser(),
        instrumentId: options.instrumentId || (shellState.descriptor && shellState.descriptor.instrumentId) || 'ukulele',
        storage: options.storage || deps.storage
      });
      const store = options.storage || deps.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (store && typeof store.removeItem === 'function') {
        try { store.removeItem(key); } catch (e) {}
      }
    }

    function getResumableActivity(opts) {
      const options = opts || {};
      const sm = getStorageModule();
      const dm = getDescriptorModule();
      const key = getResumeStorageKey({
        user: options.user !== undefined ? options.user : deps.getUser && deps.getUser(),
        instrumentId: options.instrumentId,
        storage: options.storage || deps.storage
      });

      let raw = null;
      if (sm && typeof sm.readJson === 'function') {
        raw = sm.readJson(key, null, options.storage || deps.storage);
      } else {
        const store = options.storage || deps.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
        if (store) {
          try { raw = JSON.parse(store.getItem(key) || 'null'); } catch (e) { raw = null; }
        }
      }

      if (!raw || typeof raw !== 'object' || raw.status !== 'in_progress' || !raw.descriptor) {
        return null;
      }

      if (dm) {
        const check = dm.validateActivityDescriptor(raw.descriptor, {
          expectedInstrumentId: options.instrumentId || undefined
        });
        if (!check.ok) return null;
      }

      return raw;
    }

    function stopStreamTracksOnce(stream) {
      if (!stream || typeof stream.getTracks !== 'function') return 0;
      let stoppedCount = 0;
      try {
        stream.getTracks().forEach((t) => {
          if (!t || t._qcTrackStopped || t.readyState === 'ended') return;
          try {
            t.stop();
            t._qcTrackStopped = true;
            stoppedCount += 1;
          } catch (e) {}
        });
      } catch (e) {}
      return stoppedCount;
    }

    function registerMicCleanup(fn) {
      if (typeof fn !== 'function') return () => {};
      micCleanupHooks.add(fn);
      return () => micCleanupHooks.delete(fn);
    }

    function isSessionInvalidatedForMic(sessionToken) {
      if (!sessionToken) return false;
      if (shellState.sessionToken !== sessionToken) return true;
      return (
        shellState.status === SHELL_STATES.INTERRUPTED ||
        shellState.status === SHELL_STATES.COMPLETED ||
        shellState.status === SHELL_STATES.ERROR
      );
    }

    /**
     * Deterministic synchronous Stage-owned microphone release (R1.1-01).
     * Stops all owned tracks at most once, invalidates any in-flight acquisition,
     * and notifies registered audio-resource cleanup hooks without re-entrancy loops.
     */
    function releaseActiveMicStream(reason, opts) {
      const options = opts || {};
      if (releasingMic) {
        return { ok: true, released: false, reentrant: true, stoppedTracks: 0 };
      }
      releasingMic = true;
      try {
        const hadActive = Boolean(
          shellState.activeMicStream ||
          shellState.activeMicPromise ||
          shellState.micOwner ||
          shellState.micOwnerSessionToken
        );
        // Advance generation immediately so any in-flight getUserMedia becomes stale and self-releases
        shellState.micRequestSeq += 1;
        shellState.activeMicPromise = null;
        const prevStream = shellState.activeMicStream;
        const prevOwner = shellState.micOwner;
        const prevSessionToken = shellState.micOwnerSessionToken;
        shellState.activeMicStream = null;
        shellState.micOwner = null;
        shellState.micOwnerSessionToken = null;

        const stoppedTracks = stopStreamTracksOnce(prevStream);
        const releaseFn = options.releaseStream || deps.releaseMicStream;
        if (typeof releaseFn === 'function') {
          try { releaseFn({ reason: String(reason || 'release'), owner: prevOwner, sessionToken: prevSessionToken, stoppedTracks }); } catch (e) {}
        }
        if (!options.skipCleanupHooks && (hadActive || options.forceCleanup)) {
          micCleanupHooks.forEach((fn) => {
            try {
              fn({ reason: String(reason || 'release'), owner: prevOwner, sessionToken: prevSessionToken, stoppedTracks });
            } catch (e) {}
          });
        }
        return {
          ok: true,
          released: true,
          hadActive,
          stoppedTracks,
          previousOwner: prevOwner,
          previousSessionToken: prevSessionToken
        };
      } finally {
        releasingMic = false;
      }
    }

    /**
     * Single-owner, session-bound microphone lifecycle coordinator across Stage remounts,
     * lifecycle transitions, setup failures, permission denials, and late-resolving acquisitions (R1-02 / R1.1-01).
     */
    async function coordinateMicStream(action, opts) {
      const options = opts || {};
      const owner = options.owner || 'stage';

      if (action === 'acquire') {
        const hasExplicitSession = options.sessionToken !== undefined && options.sessionToken !== null;
        const targetSessionToken = hasExplicitSession ? String(options.sessionToken) : (shellState.sessionToken || null);

        // 0. Reject stale owner requests after replacement, interruption, completion, or error
        if (hasExplicitSession && isSessionInvalidatedForMic(targetSessionToken)) {
          return { ok: false, reused: false, stale: true, stream: null, code: 'STALE_MIC_OWNER' };
        }
        if (options.bindToSession && shellState.descriptor && targetSessionToken && isSessionInvalidatedForMic(targetSessionToken)) {
          return { ok: false, reused: false, stale: true, stream: null, code: 'STALE_MIC_OWNER' };
        }

        // 1. Reuse existing live stream ONLY for the same still-valid owner & session (zero duplicate getUserMedia calls)
        if (
          shellState.activeMicStream &&
          shellState.micOwner === owner &&
          shellState.micOwnerSessionToken === targetSessionToken
        ) {
          const tracks = typeof shellState.activeMicStream.getTracks === 'function'
            ? shellState.activeMicStream.getTracks()
            : [];
          const hasLive = tracks.some((t) => !t._qcTrackStopped && (!t.readyState || t.readyState === 'live'));
          if (hasLive) {
            return {
              ok: true,
              reused: true,
              stale: false,
              stream: shellState.activeMicStream,
              owner,
              sessionToken: targetSessionToken,
              requestSeq: shellState.micRequestSeq
            };
          }
          // All tracks ended externally; clean reference before re-acquiring
          shellState.activeMicStream = null;
          shellState.micOwner = null;
          shellState.micOwnerSessionToken = null;
        } else if (shellState.activeMicStream) {
          // Different owner or session currently holds a stream: release prior owner deterministically first
          releaseActiveMicStream('owner_changed', options);
        }

        // 2. Coalesce concurrent in-flight acquisition for the same generation, owner & session
        if (
          shellState.activeMicPromise &&
          shellState.micOwner === owner &&
          shellState.micOwnerSessionToken === targetSessionToken
        ) {
          const pendingRes = await shellState.activeMicPromise;
          if (pendingRes && pendingRes.ok && pendingRes.stream) {
            return {
              ok: true,
              reused: true,
              stale: false,
              stream: pendingRes.stream,
              owner: pendingRes.owner || owner,
              sessionToken: pendingRes.sessionToken !== undefined ? pendingRes.sessionToken : targetSessionToken,
              requestSeq: pendingRes.requestSeq
            };
          }
          return pendingRes;
        }

        const acquireFn = options.acquireStream || deps.acquireMicStream;
        if (typeof acquireFn !== 'function') {
          return { ok: true, reused: false, stale: false, stream: null, owner, sessionToken: targetSessionToken, requestSeq: shellState.micRequestSeq };
        }

        shellState.micRequestSeq += 1;
        const mySeq = shellState.micRequestSeq;
        shellState.micOwner = owner;
        shellState.micOwnerSessionToken = targetSessionToken;

        const reqPromise = (async () => {
          try {
            const stream = await acquireFn();
            // Stale async check: if release/stop, interrupt, completion, or replacement occurred
            // while awaiting getUserMedia, immediately stop all returned tracks and refuse to attach!
            const sessionInvalidated = Boolean(
              (options.bindToSession || hasExplicitSession) &&
              targetSessionToken &&
              isSessionInvalidatedForMic(targetSessionToken)
            );
            if (mySeq !== shellState.micRequestSeq || sessionInvalidated) {
              stopStreamTracksOnce(stream);
              return { ok: false, reused: false, stale: true, stream: null, code: 'STALE_MIC_ACQUISITION' };
            }
            shellState.activeMicStream = stream || null;
            shellState.micOwner = stream ? owner : null;
            shellState.micOwnerSessionToken = stream ? targetSessionToken : null;
            return {
              ok: true,
              reused: false,
              stale: false,
              stream: shellState.activeMicStream,
              owner: shellState.micOwner,
              sessionToken: shellState.micOwnerSessionToken,
              requestSeq: mySeq
            };
          } catch (err) {
            if (mySeq === shellState.micRequestSeq) {
              shellState.activeMicStream = null;
              shellState.micOwner = null;
              shellState.micOwnerSessionToken = null;
            }
            return { ok: false, reused: false, stale: false, stream: null, error: err, code: 'MIC_ACQUISITION_FAILED' };
          } finally {
            if (mySeq === shellState.micRequestSeq) {
              shellState.activeMicPromise = null;
            }
          }
        })();

        shellState.activeMicPromise = reqPromise;
        return reqPromise;
      }

      if (action === 'release') {
        return releaseActiveMicStream(options.reason || 'explicit_release', options);
      }

      return { ok: false, reason: 'unknown_mic_action' };
    }

    function unmountCurrentRenderer(opts) {
      if (!shellState.renderer) return;
      const doc = getDocument(opts);
      const container = doc && typeof doc.getElementById === 'function' ? doc.getElementById('viewStage') : null;
      try {
        shellState.renderer.unmount(container, {
          onSurfaceUnmounted: (opts && opts.onSurfaceUnmounted) || deps.onSurfaceUnmounted
        });
      } catch (e) {}
      shellState.renderer = null;
    }

    /**
     * PLAY: Validates descriptor, mounts instrument-appropriate renderer, persists
     * non-completed in-progress resume identity, and delegates execution to existing engine.
     */
    function play(request, opts) {
      const options = opts || {};
      const reg = getRegistryModule();
      const sources = options.sources || (typeof deps.getSources === 'function' ? deps.getSources() : {});

      const resolved = reg ? reg.resolveActivity(request, sources) : {
        ok: false,
        code: 'REGISTRY_UNAVAILABLE',
        errors: ['Activity registry unavailable']
      };

      if (!resolved.ok) {
        releaseActiveMicStream('play_error', options);
        unmountCurrentRenderer(options);
        shellState.status = SHELL_STATES.ERROR;
        shellState.descriptor = null;
        shellState.resolvedEntity = null;
        shellState.completionEligible = false;
        shellState.completionCommitted = false;
        shellState.lastError = resolved.fallback || {
          title: 'Activity unavailable',
          message: (resolved.errors && resolved.errors.join('; ')) || 'This activity cannot be opened in Stage.',
          code: resolved.code,
          recoveryTab: 'learn'
        };
        emitStateChange('error');
        announceStatus(shellState.lastError.message, options);
        return {
          ok: false,
          code: resolved.code,
          errors: resolved.errors,
          fallback: shellState.lastError
        };
      }

      // Release previous activity's microphone ownership and unmount its renderer cleanly (R1.1-01)
      releaseActiveMicStream('activity_replaced', options);
      unmountCurrentRenderer(options);

      sessionSeq += 1;
      const sessionToken = `${resolved.descriptor.activityId}#${sessionSeq}`;

      shellState.status = SHELL_STATES.ACTIVE;
      shellState.descriptor = resolved.descriptor;
      shellState.renderer = resolved.renderer;
      shellState.resolvedEntity = resolved.resolvedEntity;
      shellState.sessionToken = sessionToken;
      shellState.completionEligible = false;
      shellState.completionCommitted = false;
      shellState.completionPayload = null;
      shellState.lastError = null;
      shellState.endOfSequenceReason = null;
      shellState.isResumedSession = Boolean(options.isResume);
      shellState.progressSnapshot = options.progressSnapshot
        ? Object.assign({}, options.progressSnapshot)
        : { barIndex: 0, sectionIndex: 0, bpm: resolved.descriptor.launchContext.suggestedBpm || null };

      const doc = getDocument(options);
      const container = doc && typeof doc.getElementById === 'function' ? doc.getElementById('viewStage') : null;
      const mountResult = resolved.renderer.mount(container, resolved.descriptor, {
        onSurfaceMounted: options.onSurfaceMounted || deps.onSurfaceMounted
      });

      // Persist compact in-progress resume state (NEVER completed, NEVER awards progress)
      if (!options.skipResumePersist) {
        persistResumeRecord(resolved.descriptor, shellState.progressSnapshot, options);
      }

      // Record non-completed last activity marker if dashboard store is available
      const dash = getDashboardModule();
      if (dash && typeof dash.recordLastActivity === 'function' && !options.skipLastActivity) {
        const legacyType = resolved.descriptor.activityType === 'song-practice'
          ? 'song'
          : (resolved.descriptor.activityType === 'assessment' && resolved.descriptor.sourceKind === 'assessment_placement'
            ? 'placement'
            : 'drill');
        dash.recordLastActivity({
          type: legacyType,
          id: resolved.descriptor.sourceRef,
          title: resolved.descriptor.launchContext.title || resolved.descriptor.sourceRef,
          unitNum: resolved.descriptor.launchContext.unitNum,
          instrumentId: resolved.descriptor.instrumentId,
          completed: false
        }, {
          user: options.user !== undefined ? options.user : deps.getUser && deps.getUser(),
          storage: options.storage || deps.storage
        });
      }

      // Delegate actual execution to existing engine adapter
      const launcher = options.launchEngine || deps.launchEngine;
      if (typeof launcher === 'function') {
        launcher(resolved.descriptor, resolved.resolvedEntity, {
          isResume: Boolean(options.isResume),
          progressSnapshot: shellState.progressSnapshot,
          surface: mountResult.surface
        });
      }

      // Route directly to Stage tab
      if (!options.skipTabSwitch) {
        const nav = options.switchTab || deps.switchTab;
        if (typeof nav === 'function') {
          nav('stage');
        } else {
          const navMod = getNavigationModule();
          if (navMod && typeof navMod.switchTab === 'function') {
            navMod.switchTab('stage', { document: doc, state: options.appState || deps.appState });
          }
        }
      }

      emitStateChange(options.isResume ? 'resumed' : 'played');
      announceStatus(`Opened ${resolved.descriptor.launchContext.title || resolved.descriptor.sourceRef} in Stage`, options);

      return {
        ok: true,
        sessionToken,
        descriptor: resolved.descriptor,
        rendererKey: resolved.renderer.rendererKey,
        surface: mountResult.surface
      };
    }

    /**
     * Captures an immutable snapshot of the currently active originating activity/session identity.
     * Callers must invoke this at activity start — never at callback time.
     */
    function captureOriginSession() {
      if (!shellState.descriptor || !shellState.sessionToken) return null;
      return Object.freeze({
        activityId: shellState.descriptor.activityId,
        sourceRef: shellState.descriptor.sourceRef,
        instrumentId: shellState.descriptor.instrumentId,
        activityType: shellState.descriptor.activityType,
        sessionToken: shellState.sessionToken
      });
    }

    /**
     * Returns an immutable, origin-bound completion notifier captured at activity start.
     */
    function createOriginBoundCompletionCallback(originSnapshot) {
      const captured = originSnapshot && typeof originSnapshot === 'object'
        ? Object.freeze({
          activityId: originSnapshot.activityId || null,
          sourceRef: originSnapshot.sourceRef || null,
          sessionToken: originSnapshot.sessionToken || null
        })
        : captureOriginSession();
      return function notifyBoundCompletion(resultPayload, opts) {
        if (!captured || !captured.activityId || !captured.sourceRef || !captured.sessionToken) {
          return { ok: false, code: 'MISSING_ORIGIN_IDENTITY' };
        }
        const merged = Object.assign({}, resultPayload || {}, {
          activityId: captured.activityId,
          sourceRef: captured.sourceRef,
          sessionToken: captured.sessionToken
        });
        return notifyEngineCompleted(merged, Object.assign({}, opts || {}, { requireOriginBinding: true }));
      };
    }

    /**
     * Called ONLY when the existing activity engine reports its legitimate completion condition.
     * Validates captured originating activityId, sourceRef, and sessionToken against the active
     * Stage session before mutating state (R1-04).
     */
    function notifyEngineCompleted(completionPayload, opts) {
      const options = opts || {};
      if (!shellState.descriptor || !shellState.sessionToken) {
        return { ok: false, code: 'NO_ACTIVE_ACTIVITY' };
      }

      const payload = completionPayload && typeof completionPayload === 'object' ? completionPayload : {};
      const requireOrigin = Boolean(options.requireOriginBinding !== undefined ? options.requireOriginBinding : deps.requireOriginBinding);

      if (requireOrigin && (!payload.activityId || !payload.sourceRef || !payload.sessionToken)) {
        return { ok: false, code: 'MISSING_ORIGIN_IDENTITY' };
      }

      // Strictly validate originating identity BEFORE checking completionEligible/alreadyCompleted
      // so a stale callback from replaced Activity A is rejected even if Activity B is active or completed.
      if (payload.sessionToken && payload.sessionToken !== shellState.sessionToken) {
        return { ok: false, code: 'SESSION_TOKEN_MISMATCH', stale: true };
      }
      if (payload.activityId && payload.activityId !== shellState.descriptor.activityId) {
        return { ok: false, code: 'ACTIVITY_ID_MISMATCH', stale: true };
      }
      if (payload.sourceRef && payload.sourceRef !== shellState.descriptor.sourceRef) {
        return { ok: false, code: 'SOURCE_REF_MISMATCH', stale: true };
      }

      if (completedSessionTokens.has(shellState.sessionToken) || shellState.completionCommitted) {
        return { ok: false, code: 'ALREADY_COMPLETED', duplicate: true };
      }
      if (shellState.completionEligible) {
        return { ok: true, alreadyEligible: true, duplicate: true, sessionToken: shellState.sessionToken };
      }

      shellState.completionEligible = true;
      shellState.completionPayload = Object.assign({}, payload);
      shellState.status = SHELL_STATES.COMPLETION_READY;

      emitStateChange('completion_ready');
      announceStatus('Activity complete. Select Done to return to Learn or Next to continue.', options);

      return {
        ok: true,
        completionEligible: true,
        sessionToken: shellState.sessionToken
      };
    }

    /**
     * DONE: Allowed ONLY after notifyEngineCompleted(). Calls existing completion
     * handoff at most once, clears in-progress resume marker, and returns to Learn.
     */
    function complete(opts) {
      const options = opts || {};
      if (!shellState.descriptor || !shellState.sessionToken) {
        return { ok: false, code: 'NO_ACTIVE_ACTIVITY' };
      }
      if (!shellState.completionEligible) {
        return {
          ok: false,
          code: 'COMPLETION_NOT_ELIGIBLE',
          reason: 'Activity has not reported a legitimate completion condition'
        };
      }
      if (shellState.completionCommitted || completedSessionTokens.has(shellState.sessionToken)) {
        return { ok: false, code: 'ALREADY_COMPLETED', duplicate: true };
      }

      const completedDesc = shellState.descriptor;
      const payload = shellState.completionPayload;
      const token = shellState.sessionToken;

      shellState.completionCommitted = true;
      completedSessionTokens.add(token);
      shellState.status = SHELL_STATES.COMPLETED;

      // Clear in-progress resume record so reopening does not resurrect a finished run
      clearResumeRecord({
        user: options.user !== undefined ? options.user : deps.getUser && deps.getUser(),
        instrumentId: completedDesc.instrumentId,
        storage: options.storage || deps.storage
      });

      // Mark completed last activity in dashboard store
      const dash = getDashboardModule();
      if (dash && typeof dash.recordLastActivity === 'function') {
        const legacyType = completedDesc.activityType === 'song-practice'
          ? 'song'
          : (completedDesc.activityType === 'assessment' && completedDesc.sourceKind === 'assessment_placement'
            ? 'placement'
            : 'drill');
        dash.recordLastActivity({
          type: legacyType,
          id: completedDesc.sourceRef,
          title: completedDesc.launchContext.title || completedDesc.sourceRef,
          unitNum: completedDesc.launchContext.unitNum,
          instrumentId: completedDesc.instrumentId,
          completed: true
        }, {
          user: options.user !== undefined ? options.user : deps.getUser && deps.getUser(),
          storage: options.storage || deps.storage
        });
      }

      // Invoke existing completion callback exactly once
      const commitFn = options.onCommitCompletion || deps.onCommitCompletion;
      if (typeof commitFn === 'function') {
        commitFn(completedDesc, payload, { sessionToken: token });
      }

      releaseActiveMicStream('activity_completed', options);
      unmountCurrentRenderer(options);

      if (!options.skipTabSwitch) {
        const nav = options.switchTab || deps.switchTab;
        if (typeof nav === 'function') {
          nav('learn');
        } else {
          const navMod = getNavigationModule();
          if (navMod && typeof navMod.switchTab === 'function') {
            navMod.switchTab('learn', { document: getDocument(options), state: options.appState || deps.appState });
          }
        }
      }

      emitStateChange('completed');
      announceStatus('Activity completed. Returned to Learn.', options);

      return {
        ok: true,
        activityId: completedDesc.activityId,
        sessionToken: token,
        returnedTo: 'learn'
      };
    }

    /**
     * NEXT: Resolves the next valid activity from authoritative sequencing and opens
     * it directly in Stage. NEVER marks the current activity complete.
     */
    function next(opts) {
      const options = opts || {};
      const reg = getRegistryModule();
      if (!shellState.descriptor || !reg) {
        return { ok: false, hasNext: false, reason: 'no_active_activity', returnTo: 'learn' };
      }

      const sources = options.sources || (typeof deps.getSources === 'function' ? deps.getSources() : {});
      const resolution = reg.resolveNextActivity(shellState.descriptor, sources);

      if (!resolution.ok || !resolution.hasNext || !resolution.nextDescriptor) {
        shellState.status = SHELL_STATES.END_OF_SEQUENCE;
        shellState.endOfSequenceReason = resolution.reason || 'end_of_sequence';
        emitStateChange('end_of_sequence');
        announceStatus('End of sequence reached. Return to Learn.', options);
        return {
          ok: true,
          hasNext: false,
          reason: shellState.endOfSequenceReason,
          returnTo: 'learn'
        };
      }

      const playRes = play(resolution.nextDescriptor, Object.assign({}, options, {
        sources,
        isResume: false
      }));

      return {
        ok: playRes.ok,
        hasNext: playRes.ok,
        reason: resolution.reason,
        nextDescriptor: resolution.nextDescriptor,
        playResult: playRes
      };
    }

    /**
     * INTERRUPT / LEAVE: Preserves in-progress activity without completing or awarding it.
     */
    function interrupt(reason, opts) {
      const options = opts || {};
      const why = String(reason || 'user_exit');

      if (!shellState.descriptor) {
        return { ok: true, hadActiveActivity: false, preserved: false };
      }

      // If already completed, do not overwrite with an interrupted resume marker
      if (shellState.completionCommitted || shellState.status === SHELL_STATES.COMPLETED) {
        return { ok: true, hadActiveActivity: false, preserved: false };
      }

      const snapProvider = options.getProgressSnapshot || deps.getProgressSnapshot;
      const latestSnap = typeof snapProvider === 'function'
        ? snapProvider(shellState.descriptor)
        : shellState.progressSnapshot;

      shellState.progressSnapshot = latestSnap
        ? Object.assign({}, latestSnap)
        : { barIndex: 0, sectionIndex: 0, bpm: null };

      const record = persistResumeRecord(shellState.descriptor, shellState.progressSnapshot, options);

      // Preserve M3 assessment interruption semantics if active
      if (QCoach.assessmentRuntime && typeof QCoach.assessmentRuntime.getActiveAttempt === 'function' && QCoach.assessmentRuntime.getActiveAttempt()) {
        if (typeof QCoach.assessmentRuntime.cancelOrInterruptAttempt === 'function') {
          QCoach.assessmentRuntime.cancelOrInterruptAttempt(why);
        }
      }

      shellState.status = SHELL_STATES.INTERRUPTED;
      releaseActiveMicStream(`activity_interrupted:${why}`, options);
      unmountCurrentRenderer(options);

      if (options.returnToLearn) {
        const nav = options.switchTab || deps.switchTab;
        if (typeof nav === 'function') {
          nav('learn');
        } else {
          const navMod = getNavigationModule();
          if (navMod && typeof navMod.switchTab === 'function') {
            navMod.switchTab('learn', { document: getDocument(options), state: options.appState || deps.appState });
          }
        }
      }

      emitStateChange('interrupted');
      return {
        ok: true,
        hadActiveActivity: true,
        preserved: Boolean(record),
        reason: why,
        resumeRecord: record
      };
    }

    /**
     * RESUME: Restores the account+instrument-scoped interrupted activity into Stage
     * without duplicating scorecards, attempts, practice events, or achievements.
     */
    function resume(opts) {
      const options = opts || {};
      const record = getResumableActivity(options);
      if (!record) {
        return { ok: false, code: 'NO_RESUMABLE_ACTIVITY', reason: 'No interrupted activity found for this account and instrument' };
      }

      return play(record.descriptor, Object.assign({}, options, {
        isResume: true,
        progressSnapshot: record.progressSnapshot
      }));
    }

    function returnToLearn(opts) {
      const options = opts || {};
      if (shellState.descriptor && !shellState.completionCommitted && shellState.status === SHELL_STATES.ACTIVE) {
        return interrupt('return_to_learn', Object.assign({}, options, { returnToLearn: true }));
      }
      releaseActiveMicStream('return_to_learn', options);
      unmountCurrentRenderer(options);
      shellState.status = SHELL_STATES.IDLE;
      shellState.lastError = null;
      shellState.endOfSequenceReason = null;
      const nav = options.switchTab || deps.switchTab;
      if (typeof nav === 'function') {
        nav('learn');
      } else {
        const navMod = getNavigationModule();
        if (navMod && typeof navMod.switchTab === 'function') {
          navMod.switchTab('learn', { document: getDocument(options), state: options.appState || deps.appState });
        }
      }
      emitStateChange('returned_to_learn');
      return { ok: true, returnedTo: 'learn' };
    }

    function configure(newDeps) {
      Object.assign(deps, newDeps || {});
    }

    return Object.freeze({
      SHELL_STATES,
      configure,
      subscribe,
      getState,
      play,
      captureOriginSession,
      createOriginBoundCompletionCallback,
      notifyEngineCompleted,
      complete,
      next,
      interrupt,
      resume,
      getResumableActivity,
      clearResumeRecord,
      returnToLearn,
      coordinateMicStream,
      registerMicCleanup,
      getResumeStorageKey
    });
  }

  const defaultShell = createStageShell();
  QCoach.createStageShell = createStageShell;
  QCoach.stageShell = defaultShell;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      SHELL_STATES,
      createStageShell,
      stageShell: defaultShell,
      getResumeStorageKey
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
