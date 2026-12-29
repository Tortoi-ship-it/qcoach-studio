/**
 * QCoach Studio — Stage Shell DOM & Minimal Learn/Songs Adapter (M5.5.2 R1)
 * Connects the Universal Stage Shell (QCoach.stageShell) to the real Stage,
 * Learn, Songs, Daily Plan, and Placement Assessment entrypoints in index.html.
 *
 * R1 Rectifications implemented here:
 * - R1-01: Binds real placement assessment completion (applyPlacementResult) and
 *          cancellation (closePlacementCheckModal) to the originating Stage session.
 * - R1-03: Preserves exact daily-plan planId, blockKey, and authoritative plan/doneMap
 *          through the real launch adapter into descriptors and Next resolution.
 * - R1-04: Captures immutable originating { activityId, sourceRef, sessionToken } at
 *          activity launch/start and propagates it through every completion callback
 *          (drill, song, diagnosis, placement) with requireOriginBinding enabled.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  function resolvePlanId(plan) {
    if (!plan || typeof plan !== 'object') return null;
    if (typeof plan.planId === 'string' && plan.planId.trim()) return plan.planId.trim();
    const inst = plan.instrumentId || 'ukulele';
    const dk = plan.dateKey || 'today';
    return `${inst}:${dk}`;
  }

  function initStageDomAdapter(customRoot, customDoc, customShell) {
    const host = customRoot || root;
    const doc = customDoc || (typeof document !== 'undefined' ? document : null);
    const shell = customShell || (host.QCoach && host.QCoach.stageShell) || QCoach.stageShell;
    if (!shell || !doc) return null;

    let stageShellDispatching = false;
    let activeRunOriginSession = null;
    let placementOriginSession = null;
    let placementCompleting = false;
    let pendingLaunchPlanContext = null;

    function getActiveInst() {
      return typeof host.getActiveInstrument === 'function' ? host.getActiveInstrument() : 'ukulele';
    }

    function getCurrentSyllabusForStage() {
      if (typeof host.QCOACH_GUIDED_UNITS !== 'undefined' && typeof host.QCOACH_DRILL_LIBRARY !== 'undefined') {
        return {
          instrument: getActiveInst(),
          guidedUnits: host.QCOACH_GUIDED_UNITS,
          drillLibrary: host.QCOACH_DRILL_LIBRARY
        };
      }
      return null;
    }

    function readDailyPlanDoneMap() {
      if (typeof host.getDailyPlanStorageKey === 'function') {
        const key = host.getDailyPlanStorageKey();
        const store = host.localStorage || (typeof localStorage !== 'undefined' ? localStorage : null);
        if (store && key) {
          try {
            return JSON.parse(store.getItem(key) || '{}') || {};
          } catch (e) {
            return {};
          }
        }
      }
      return {};
    }

    function getStageSources() {
      const latestPlan = (host.state && host.state.latestPersonalisedPlan) || null;
      return {
        activeInstrumentId: getActiveInst(),
        syllabus: getCurrentSyllabusForStage(),
        songs: (host.state && Array.isArray(host.state.songs)) ? host.state.songs : [],
        dailyPlan: latestPlan,
        dailyPlanDoneMap: readDailyPlanDoneMap(),
        isLessonUnlocked: typeof host.isLessonUnlocked === 'function' ? host.isLessonUnlocked : null
      };
    }

    function getStageUser() {
      return (typeof host.qcoachCloudUser !== 'undefined' && host.qcoachCloudUser) ? host.qcoachCloudUser : null;
    }

    function refreshLearnResumeStrip() {
      const strip = doc.getElementById('qcLearnResumeStrip');
      const titleEl = doc.getElementById('qcLearnResumeTitle');
      if (!strip || !shell) return;
      const inst = getActiveInst();
      const rec = shell.getResumableActivity({ user: getStageUser(), instrumentId: inst });
      if (!rec || !rec.descriptor) {
        strip.classList.add('hidden');
        return;
      }
      if (titleEl) {
        const label = (rec.descriptor.launchContext && rec.descriptor.launchContext.title) || rec.descriptor.sourceRef;
        titleEl.textContent = label;
      }
      strip.classList.remove('hidden');
    }

    function bindActiveRunOrigin(origin) {
      activeRunOriginSession = origin || null;
      if (host.state && typeof host.state === 'object') {
        host.state._qcActiveOriginSession = activeRunOriginSession;
      }
      return activeRunOriginSession;
    }

    function buildDailyPlanContextFields(planCtx) {
      if (!planCtx || typeof planCtx !== 'object' || !planCtx.blockKey) {
        return { launchExtra: {}, sequenceExtra: {} };
      }
      const planId = planCtx.planId || resolvePlanId(planCtx.plan);
      const launchExtra = {
        planId,
        planBlockKey: String(planCtx.blockKey),
        expectedCompletionTargetId: planCtx.expectedCompletionTargetId || null
      };
      const sequenceExtra = {
        source: 'daily_plan',
        planId,
        planBlockKey: String(planCtx.blockKey),
        currentIndex: Number.isFinite(Number(planCtx.currentIndex)) ? Number(planCtx.currentIndex) : null
      };
      return { launchExtra, sequenceExtra };
    }

    shell.configure({
      document: doc,
      requireOriginBinding: true,
      getUser: getStageUser,
      getSources: getStageSources,
      getProgressSnapshot: () => ({
        barIndex: (host.state && Number.isFinite(host.state.currentBarIndex)) ? host.state.currentBarIndex : 0,
        sectionIndex: (host.state && Number.isFinite(host.state.activeSectionIndex)) ? host.state.activeSectionIndex : 0,
        bpm: (typeof host.getCurrentSong === 'function' && host.getCurrentSong() && host.getCurrentSong().musicalMeta)
          ? host.getCurrentSong().musicalMeta.bpm
          : null
      }),
      switchTab: (tab) => {
        if (typeof host.switchTab === 'function') host.switchTab(tab);
      },
      launchEngine: (descriptor, entity, ctx) => {
        const capturedOrigin = shell.captureOriginSession();
        stageShellDispatching = true;
        try {
          // Propagate daily-plan pending context whenever Stage Shell launches a daily-plan block (including via Next)
          if (descriptor.sequenceContext && descriptor.sequenceContext.source === 'daily_plan' && descriptor.launchContext && descriptor.launchContext.planBlockKey) {
            if (typeof host.setPendingPracticePlanContext === 'function') {
              const targetId = descriptor.launchContext.expectedCompletionTargetId ||
                (descriptor.activityType === 'song-practice' ? (`song:${descriptor.sourceRef}`) : descriptor.sourceRef);
              host.setPendingPracticePlanContext(descriptor.launchContext.planBlockKey, targetId);
            }
          }

          if (descriptor.activityType === 'song-practice') {
            bindActiveRunOrigin(capturedOrigin);
            if (typeof host.selectSongById === 'function') {
              Promise.resolve(host.selectSongById(descriptor.sourceRef)).then(() => {
                if (ctx && ctx.isResume && ctx.progressSnapshot && host.state) {
                  if (Number.isFinite(ctx.progressSnapshot.barIndex)) host.state.currentBarIndex = ctx.progressSnapshot.barIndex;
                  if (Number.isFinite(ctx.progressSnapshot.sectionIndex)) host.state.activeSectionIndex = ctx.progressSnapshot.sectionIndex;
                }
              });
            }
          } else if (descriptor.activityType === 'assessment' && descriptor.sourceKind === 'assessment_placement') {
            placementOriginSession = capturedOrigin;
            if (typeof host.openPlacementCheckModal === 'function') {
              host.openPlacementCheckModal();
            }
          } else if (entity && typeof host.launchInteractiveDrill === 'function') {
            bindActiveRunOrigin(capturedOrigin);
            host.launchInteractiveDrill(entity, Boolean(descriptor.launchContext && descriptor.launchContext.autoRamp));
            if (ctx && ctx.isResume && ctx.progressSnapshot && host.state) {
              if (Number.isFinite(ctx.progressSnapshot.barIndex)) host.state.currentBarIndex = ctx.progressSnapshot.barIndex;
            }
          }
        } finally {
          stageShellDispatching = false;
        }
      }
    });

    // R1.1-01: Register deterministic Stage-owned microphone/audio cleanup hook so
    // replacement, interruption, completion, or returnToLearn always tears down listenEngine cleanly.
    if (typeof shell.registerMicCleanup === 'function') {
      shell.registerMicCleanup(() => {
        if (typeof host.stopSightReadingMic === 'function') {
          try { host.stopSightReadingMic(); } catch (e) {}
        }
        if (typeof host.stopChordListener === 'function') {
          host.stopChordListener(true, { fromShellRelease: true });
        } else if (host.listenEngine) {
          if (host.listenEngine.rafId && typeof host.cancelAnimationFrame === 'function') {
            try { host.cancelAnimationFrame(host.listenEngine.rafId); } catch (e) {}
            host.listenEngine.rafId = null;
          }
          if (host.listenEngine.source && typeof host.listenEngine.source.disconnect === 'function') {
            try { host.listenEngine.source.disconnect(); } catch (e) {}
          }
          if (host.listenEngine.ctx && typeof host.listenEngine.ctx.close === 'function') {
            try { host.listenEngine.ctx.close(); } catch (e) {}
          }
          host.listenEngine.ctx = null;
          host.listenEngine.source = null;
          host.listenEngine.analyser = null;
          host.listenEngine.stream = null;
          if (host.state) host.state.listenEnabled = false;
        }
      });
    }

    /**
     * Explicit daily-plan block launch adapter (R1-03): preserves authoritative planId,
     * blockKey, expectedCompletionTargetId, and block index end-to-end without title/position inference.
     */
    async function launchDailyPlanBlock(plan, block, blockIndex) {
      if (!plan || !block || !block.blockKey) {
        return { ok: false, code: 'INVALID_DAILY_PLAN_BLOCK' };
      }
      const inst = plan.instrumentId || getActiveInst();
      const planId = resolvePlanId(plan);
      if (host.state && typeof host.state === 'object') {
        host.state.latestPersonalisedPlan = plan;
      }

      const planCtx = {
        plan,
        planId,
        blockKey: block.blockKey,
        currentIndex: Number.isFinite(Number(blockIndex)) ? Number(blockIndex) : null,
        expectedCompletionTargetId: block.completionTargetId ||
          (block.activityType === 'song' && block.songId ? (`song:${block.songId}`) : (block.drill && block.drill.id) || null)
      };

      const { launchExtra, sequenceExtra } = buildDailyPlanContextFields(planCtx);

      if (block.activityType === 'song' && block.songId) {
        return shell.play({
          activityType: 'song-practice',
          instrumentId: inst,
          sourceRef: String(block.songId),
          launchContext: Object.assign({ songId: String(block.songId), title: block.title || '' }, launchExtra),
          sequenceContext: sequenceExtra
        });
      }

      if (block.drill && block.drill.id) {
        const diff = block.difficultyDecision;
        const canApplyBpm = Boolean(
          diff &&
          !diff.drillSubstituted &&
          (!diff.finalDrillId || diff.finalDrillId === block.drill.id) &&
          diff.bpmAdjustmentSupported &&
          typeof diff.suggestedBpm === 'number'
        );
        const launchMeta = canApplyBpm
          ? Object.assign({}, block.drill, { bpm: diff.suggestedBpm })
          : block.drill;
        const actType = launchMeta.isSkillGym || launchMeta.isDailyChallenge
          ? 'skill-gym'
          : (launchMeta.isJumpExam || String(launchMeta.id).startsWith('mile-') ? 'assessment' : 'guided-lesson');
        return shell.play({
          activityType: actType,
          instrumentId: inst,
          sourceRef: String(launchMeta.id),
          drill: launchMeta,
          launchContext: Object.assign({
            drillId: String(launchMeta.id),
            suggestedBpm: canApplyBpm ? diff.suggestedBpm : (launchMeta.bpm || null),
            title: block.title || launchMeta.title || launchMeta.id
          }, launchExtra),
          sequenceContext: sequenceExtra
        });
      }

      return { ok: false, code: 'UNSUPPORTED_DAILY_PLAN_BLOCK' };
    }

    const btnBack = doc.getElementById('btnStageShellBack');
    if (btnBack && typeof btnBack.addEventListener === 'function') {
      btnBack.addEventListener('click', () => {
        if (host.state && host.state.isPlaying && typeof host.stopPlayback === 'function') host.stopPlayback();
        shell.interrupt('user_back_to_learn', { returnToLearn: true });
        refreshLearnResumeStrip();
      });
    }
    const btnDone = doc.getElementById('btnStageShellDone');
    if (btnDone && typeof btnDone.addEventListener === 'function') {
      btnDone.addEventListener('click', () => {
        const res = shell.complete();
        if (res && res.ok) {
          bindActiveRunOrigin(null);
          refreshLearnResumeStrip();
        }
      });
    }
    const btnNext = doc.getElementById('btnStageShellNext');
    if (btnNext && typeof btnNext.addEventListener === 'function') {
      btnNext.addEventListener('click', () => {
        shell.next();
      });
    }
    const btnFallback = doc.getElementById('btnStageShellFallbackLearn');
    if (btnFallback && typeof btnFallback.addEventListener === 'function') {
      btnFallback.addEventListener('click', () => {
        shell.returnToLearn();
        refreshLearnResumeStrip();
      });
    }
    const btnResume = doc.getElementById('btnLearnResumeActivity');
    if (btnResume && typeof btnResume.addEventListener === 'function') {
      btnResume.addEventListener('click', () => {
        const inst = getActiveInst();
        shell.resume({ user: getStageUser(), instrumentId: inst });
      });
    }

    if (typeof host.addEventListener === 'function') {
      host.addEventListener('pagehide', () => {
        const snap = shell.getState();
        if (snap && snap.status === shell.SHELL_STATES.ACTIVE) {
          shell.interrupt('page_hide');
        }
      });
      host.addEventListener('qcoach:instrument-changed', refreshLearnResumeStrip);
    }

    if (typeof doc.addEventListener === 'function') {
      doc.addEventListener('visibilitychange', () => {
        if (doc.visibilityState === 'hidden') {
          const snap = shell.getState();
          if (snap && snap.status === shell.SHELL_STATES.ACTIVE) {
            shell.interrupt('visibility_hidden');
          }
        }
      });
    }

    // Wrap launchInteractiveDrill (establishes Stage session & releases prior mic BEFORE engine starts, R1.1-01/R1.1-02)
    if (typeof host.launchInteractiveDrill === 'function' && !host.launchInteractiveDrill.__qcStageWrapped) {
      const origLaunch = host.launchInteractiveDrill;
      host.launchInteractiveDrill = function (drill, isAutoRamp, dailyPlanContext) {
        if (!stageShellDispatching && drill && drill.id) {
          const inst = getActiveInst();
          const actType = drill.isSkillGym || drill.isDailyChallenge
            ? 'skill-gym'
            : (drill.isJumpExam || String(drill.id).startsWith('mile-') ? 'assessment' : 'guided-lesson');
          const planCtx = dailyPlanContext || pendingLaunchPlanContext || null;
          pendingLaunchPlanContext = null;
          const { launchExtra, sequenceExtra } = buildDailyPlanContextFields(planCtx);
          shell.play({
            activityType: actType,
            instrumentId: inst,
            sourceRef: String(drill.id),
            drill,
            launchContext: Object.assign({
              drillId: String(drill.id),
              autoRamp: Boolean(isAutoRamp),
              title: drill.title || drill.id
            }, launchExtra),
            sequenceContext: sequenceExtra
          }, { skipTabSwitch: true, launchEngine: null });
          bindActiveRunOrigin(shell.captureOriginSession());
        }
        return origLaunch.apply(this, arguments);
      };
      host.launchInteractiveDrill.__qcStageWrapped = true;
    }

    // Wrap selectSongById (establishes Stage session & releases prior mic BEFORE song engine starts, R1.1-01/R1.1-02)
    if (typeof host.selectSongById === 'function' && !host.selectSongById.__qcStageWrapped) {
      const origSelect = host.selectSongById;
      host.selectSongById = async function (songId, dailyPlanContext) {
        const dispatchedByShell = stageShellDispatching;
        const planCtx = dailyPlanContext || pendingLaunchPlanContext || null;
        if (!dispatchedByShell) pendingLaunchPlanContext = null;
        if (!dispatchedByShell && songId) {
          const inst = getActiveInst();
          const { launchExtra, sequenceExtra } = buildDailyPlanContextFields(planCtx);
          shell.play({
            activityType: 'song-practice',
            instrumentId: inst,
            sourceRef: String(songId),
            launchContext: Object.assign({ songId: String(songId) }, launchExtra),
            sequenceContext: sequenceExtra
          }, { skipTabSwitch: true, launchEngine: null });
          bindActiveRunOrigin(shell.captureOriginSession());
        }
        return origSelect.apply(this, arguments);
      };
      host.selectSongById.__qcStageWrapped = true;
    }

    // R1-01: Wrap openPlacementCheckModal, closePlacementCheckModal, and applyPlacementResult
    if (typeof host.openPlacementCheckModal === 'function' && !host.openPlacementCheckModal.__qcStageWrapped) {
      const origOpenPlacement = host.openPlacementCheckModal;
      host.openPlacementCheckModal = function () {
        if (!stageShellDispatching) {
          const inst = getActiveInst();
          shell.play({
            activityType: 'assessment',
            instrumentId: inst,
            sourceRef: `placement:${inst}`,
            launchContext: { assessmentKind: 'placement' }
          }, { skipTabSwitch: true, launchEngine: null });
          placementOriginSession = shell.captureOriginSession();
        } else if (!placementOriginSession) {
          placementOriginSession = shell.captureOriginSession();
        }
        placementCompleting = false;
        return origOpenPlacement.apply(this, arguments);
      };
      host.openPlacementCheckModal.__qcStageWrapped = true;
    }

    if (typeof host.closePlacementCheckModal === 'function' && !host.closePlacementCheckModal.__qcStageWrapped) {
      const origClosePlacement = host.closePlacementCheckModal;
      host.closePlacementCheckModal = function () {
        const ret = origClosePlacement.apply(this, arguments);
        // If modal closed without applyPlacementResult completing, it was cancelled/dismissed:
        // clear captured placement origin and NEVER notify Stage completion.
        if (!placementCompleting) {
          placementOriginSession = null;
        }
        return ret;
      };
      host.closePlacementCheckModal.__qcStageWrapped = true;
    }

    if (typeof host.applyPlacementResult === 'function' && !host.applyPlacementResult.__qcStageWrapped) {
      const origApplyPlacement = host.applyPlacementResult;
      host.applyPlacementResult = function (completedStageCount, explicitOriginSession) {
        const origin = arguments.length >= 2 ? explicitOriginSession : placementOriginSession;
        placementCompleting = true;
        try {
          const ret = origApplyPlacement.apply(this, arguments);
          // Notify Stage ONLY after the real placement completion path succeeded,
          // strictly bound to the placement session that initiated the modal!
          if (origin && origin.activityId && origin.sourceRef && origin.sessionToken) {
            shell.notifyEngineCompleted({
              activityId: origin.activityId,
              sourceRef: origin.sourceRef,
              sessionToken: origin.sessionToken,
              completedStageCount: Number(completedStageCount) || 0,
              passed: true
            }, { requireOriginBinding: true });
          }
          return ret;
        } finally {
          placementCompleting = false;
          if (!explicitOriginSession) {
            placementOriginSession = null;
          }
        }
      };
      host.applyPlacementResult.__qcStageWrapped = true;
    }

    // R1.1-02: Wrap openCoachDiagnosisCard to validate ONLY the immutable originating session identity
    // propagated from engine start. NEVER fall back to mutable activeRunOriginSession or current Stage state.
    if (typeof host.openCoachDiagnosisCard === 'function' && !host.openCoachDiagnosisCard.__qcStageWrapped) {
      const origDiag = host.openCoachDiagnosisCard;
      host.openCoachDiagnosisCard = function (finalPct, chordPct, rhythmPct, stars, drillMeta, fluencyPct, evalOutcome, explicitOriginSession) {
        const origin = (explicitOriginSession && typeof explicitOriginSession === 'object') ? explicitOriginSession : null;
        if (origin && origin.activityId && origin.sourceRef && origin.sessionToken) {
          try {
            shell.notifyEngineCompleted({
              activityId: origin.activityId,
              sourceRef: origin.sourceRef,
              sessionToken: origin.sessionToken,
              scorePct: finalPct,
              passed: Boolean(evalOutcome && evalOutcome.passedAllSubjects)
            }, { requireOriginBinding: true });
          } catch (e) {}
        }
        return origDiag.apply(this, arguments);
      };
      host.openCoachDiagnosisCard.__qcStageWrapped = true;
    }

    if (typeof host.renderLearnPathView === 'function' && !host.renderLearnPathView.__qcStageWrapped) {
      const origRenderLearn = host.renderLearnPathView;
      host.renderLearnPathView = function () {
        const ret = origRenderLearn.apply(this, arguments);
        refreshLearnResumeStrip();
        return ret;
      };
      host.renderLearnPathView.__qcStageWrapped = true;
    }

    refreshLearnResumeStrip();

    return Object.freeze({
      launchDailyPlanBlock,
      refreshLearnResumeStrip,
      getStageSources,
      getCapturedActiveRunOrigin: () => activeRunOriginSession,
      getCapturedPlacementOrigin: () => placementOriginSession,
      setPendingLaunchPlanContext: (ctx) => { pendingLaunchPlanContext = ctx || null; }
    });
  }

  let activeAdapterInstance = null;

  QCoach.stageDomAdapter = Object.freeze({
    init(customRoot, customDoc, customShell) {
      activeAdapterInstance = initStageDomAdapter(customRoot, customDoc, customShell);
      return activeAdapterInstance;
    },
    launchDailyPlanBlock(plan, block, blockIndex) {
      if (activeAdapterInstance && typeof activeAdapterInstance.launchDailyPlanBlock === 'function') {
        return activeAdapterInstance.launchDailyPlanBlock(plan, block, blockIndex);
      }
      return { ok: false, code: 'ADAPTER_NOT_INITIALIZED' };
    },
    getInstance() {
      return activeAdapterInstance;
    }
  });

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => QCoach.stageDomAdapter.init());
    } else {
      QCoach.stageDomAdapter.init();
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      init: initStageDomAdapter,
      resolvePlanId
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
