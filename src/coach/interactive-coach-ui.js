/**
 * QCoach Studio — M5.7 Interactive Coach UI Controller (R1 Corrected)
 *
 * Integrates Ask QCoach (grounded Q&A) and Guided Practice controls into the
 * EXISTING Coach surfaces (`#stageCoachStrip` on Stage and `#coachWeakSpotCard` on Learn).
 * - Adds ZERO new primary navigation destinations (Learn, Songs, Stage, Tuner remain exact).
 * - Never hijacks Stage transport (`#zoneStickyBeatBar` / `#zoneBottomDock`) or writes progress.
 * - Respects user/account modality (`voice_text`, `voice_only`, `text_only`) on BOTH Stage and Learn Q&A.
 * - Provides explicit, accessible transcript recovery (`Show transcript`) in `voice_only` mode on BOTH Stage and Learn.
 * - Falls back to readable text on speech unavailability/failure even in `voice_only` mode.
 * - Enforces speech idempotency across repeat submissions, rerenders, panel reopen, and navigation.
 * - Retires active guided practice cleanly on navigation away, refresh, account switch, or instrument switch.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});
  QCoach.coach = QCoach.coach || {};

  function resolveDep(nsKey, relPath) {
    if (QCoach.coach && QCoach.coach[nsKey]) return QCoach.coach[nsKey];
    if (typeof require === 'function') {
      try { return require(relPath); } catch (_) {}
    }
    return null;
  }

  function createInteractiveCoachController(opts) {
    const options = opts || {};
    const doc = options.document || (typeof document !== 'undefined' ? document : null);
    const qaEngine = options.qaEngine || resolveDep('qaEngine', './qa-engine.js');
    const gpMod = options.guidedPractice || resolveDep('guidedPractice', './guided-practice.js');
    const speechMod = resolveDep('speechEngine', './speech-engine.js');
    const speechEngine = options.speechEngine || (speechMod && speechMod.defaultSpeechEngine);
    const profile = options.profile || resolveDep('profile', './coach-profile.js');

    const getContext = typeof options.getContext === 'function' ? options.getContext : () => ({});
    const getUser = typeof options.getUser === 'function' ? options.getUser : () => null;
    const getStorage = typeof options.getStorage === 'function' ? options.getStorage : () => undefined;

    const guidedSession = gpMod
      ? gpMod.createGuidedPracticeSession({
          demoAdapter: options.demoAdapter || null,
          countInAdapter: options.countInAdapter || null,
          tempoAdapter: options.tempoAdapter || null,
          stageAdapter: options.stageAdapter || null,
          speechEngine
        })
      : null;

    let panelOpen = false;
    let transcriptExpandedInVoiceOnly = false;
    let learnTranscriptExpandedInVoiceOnly = false;
    let lastQaResponse = null;
    let lastLearnQaResponse = null;
    let lastLearnSpeechPresentation = null;
    let lastSpokenSignature = null;
    let lastSpeechPresentation = null;

    function getCurrentModality() {
      if (profile && typeof profile.getModality === 'function') {
        return profile.getModality({ user: getUser(), storage: getStorage() });
      }
      return 'voice_text';
    }

    function speakIdempotent(text, cueId, dedupeSignature, userInitiated) {
      if (!speechEngine || !text) return null;
      const sig = String(dedupeSignature || `${cueId}:${text}`);
      const mode = getCurrentModality();

      // Suppress duplicate speech on repeat submission, rerender, or reopen for the same cue + modality
      if (sig === lastSpokenSignature && lastSpeechPresentation && lastSpeechPresentation.modality === mode) {
        return Object.freeze({
          ok: true,
          cueId,
          modality: mode,
          captionText: text,
          spokenText: null,
          spoken: false,
          showText: mode !== 'voice_only' || transcriptExpandedInVoiceOnly,
          fallbackToText: Boolean(lastSpeechPresentation.fallbackToText),
          reason: 'duplicate_cue_suppressed'
        });
      }

      const pres = speechEngine.speak({
        text,
        cueId,
        dedupeKey: sig,
        userInitiated: Boolean(userInitiated),
        user: getUser(),
        storage: getStorage(),
        modality: mode
      });
      if (pres && (pres.spoken || pres.reason === 'text_only_modality' || pres.fallbackToText)) {
        lastSpokenSignature = sig;
      }
      lastSpeechPresentation = pres;
      return pres;
    }

    function askQuestion(questionText, optsAsk) {
      if (!qaEngine) return null;
      const o = optsAsk || {};
      const surface = o.surface === 'learn' ? 'learn' : 'stage';
      const liveCtx = getContext() || {};
      const res = qaEngine.answer(Object.assign({}, liveCtx, {
        question: questionText
      }));

      // Deterministic signature prevents duplicate speech on repeat submission of the same question/context
      const normQ = String(res.question || '').trim().toLowerCase();
      const askSig = o.nonce !== undefined
        ? `qa:${surface}:${res.instrumentId}:${res.intent}:${normQ}:${o.nonce}`
        : `qa:${surface}:${res.instrumentId}:${res.intent}:${normQ}`;

      const pres = speakIdempotent(res.text, `qa_${surface}_${res.intent}`, askSig, o.userInitiated !== false);

      if (surface === 'learn') {
        lastLearnQaResponse = res;
        lastLearnSpeechPresentation = pres;
        // Reset explicit recovery only when a genuinely new answer arrives
        if (pres && pres.reason !== 'duplicate_cue_suppressed') {
          learnTranscriptExpandedInVoiceOnly = false;
        }
      } else {
        lastQaResponse = res;
      }

      render();
      return Object.freeze({ response: res, presentation: pres });
    }

    function askLearnQuestion(questionText, optsAsk) {
      return askQuestion(questionText, Object.assign({}, optsAsk || {}, { surface: 'learn' }));
    }

    function startGuided(modeChoice) {
      if (!guidedSession) return null;
      const liveCtx = getContext() || {};
      const user = getUser();
      const scope = user && user.id ? `user:${user.id}` : 'guest';
      const res = guidedSession.start(Object.assign({}, liveCtx, {
        mode: modeChoice === 'call_and_response' ? 'call_and_response' : 'guided',
        accountScope: scope
      }));
      if (res.ok) {
        const label = modeChoice === 'call_and_response' ? 'Call and Response' : 'Guided Practice';
        const msg = `${label} ready for ${liveCtx.activityTitle || liveCtx.instrumentId || 'this activity'}. Tap Count-In, Play Demo, or My Turn when ready.`;
        speakIdempotent(msg, 'gp_ready', `gp_ready:${res.snapshot.generationId}`, true);
      }
      render();
      return res;
    }

    function runCountIn(nextPhase) {
      if (!guidedSession) return null;
      const res = guidedSession.startCountIn({ nextPhase: nextPhase || 'learner_attempt' });
      render();
      return res;
    }

    function runDemonstration() {
      if (!guidedSession) return null;
      const snap = guidedSession.getSnapshot();
      if (!snap.active) startGuided('guided');
      const res = guidedSession.startDemonstration();
      if (!res.ok && res.reason === 'demonstration_unavailable') {
        speakIdempotent(res.message, 'gp_demo_unavailable', `gp_demo_unavail:${guidedSession.getSnapshot().generationId}`, true);
      }
      render();
      return res;
    }

    function runLearnerTurn() {
      if (!guidedSession) return null;
      const snap = guidedSession.getSnapshot();
      if (!snap.active) startGuided('guided');
      const res = guidedSession.startLearnerAttempt({ reason: 'learner_started_turn' });
      render();
      return res;
    }

    function requestHint() {
      if (!guidedSession) return null;
      const snap = guidedSession.getSnapshot();
      if (!snap.active) startGuided('guided');
      const liveCtx = getContext() || {};
      const hintText = liveCtx.currentTip
        ? `Hint: ${liveCtx.currentTip}`
        : `Hint for ${liveCtx.instrumentId || 'your instrument'}: keep a steady beat and use Wait for Me if you want extra time on ${liveCtx.currentTarget || 'this target'}.`;
      const res = guidedSession.showHint(hintText);
      if (res.ok) {
        speakIdempotent(res.hintText, 'gp_hint', `gp_hint:${res.snapshot.generationId}`, true);
      }
      render();
      return res;
    }

    function requestRepeat(targetBpm) {
      if (!guidedSession) return null;
      const res = guidedSession.requestRepeat(Number.isFinite(Number(targetBpm)) ? { targetBpm: Number(targetBpm) } : {});
      if (res.ok && res.tempoResult) {
        const msg = res.tempoResult.ok
          ? `Repeat cycle ${res.cycleCount} set to ${res.tempoResult.actualBpm} BPM.`
          : 'Tempo adjustment is not available for this activity; repeating at the current pace.';
        speakIdempotent(msg, 'gp_repeat', `gp_repeat:${res.snapshot.generationId}`, true);
      }
      render();
      return res;
    }

    function stepTempoDown() {
      if (!guidedSession) return null;
      const liveCtx = getContext() || {};
      const curBpm = Number(liveCtx.bpm);
      const target = Number.isFinite(curBpm) && curBpm > 40 ? Math.max(40, Math.round(curBpm * 0.9)) : 60;
      const res = guidedSession.adjustTempo(target);
      const msg = res.ok
        ? `Tempo eased to ${res.actualBpm} BPM.`
        : 'Tempo control is not available for this activity.';
      speakIdempotent(msg, 'gp_tempo', `gp_tempo:${target}:${res.ok}`, true);
      render();
      return res;
    }

    function cancelGuided(reason) {
      if (!guidedSession) return null;
      const res = guidedSession.cancel(reason || 'learner_cancelled');
      render();
      return res;
    }

    function handleLifecycleRetire(reason) {
      if (guidedSession) {
        guidedSession.interrupt(reason || 'lifecycle_retired');
      }
      if (speechEngine && typeof speechEngine.stop === 'function') {
        speechEngine.stop();
      }
      lastSpokenSignature = null;
      render();
    }

    function setPanelOpen(open) {
      panelOpen = Boolean(open);
      // Opening or reopening the panel MUST NOT replay prior speech
      render();
    }

    function toggleTranscriptRecovery() {
      transcriptExpandedInVoiceOnly = !transcriptExpandedInVoiceOnly;
      render();
    }

    function toggleLearnTranscriptRecovery() {
      learnTranscriptExpandedInVoiceOnly = !learnTranscriptExpandedInVoiceOnly;
      render();
    }

    function render() {
      if (!doc) return;
      const panel = doc.getElementById('stageInteractiveCoachPanel');
      if (panel) {
        panel.classList.toggle('hidden', !panelOpen);
      }

      const mode = getCurrentModality();
      const snap = guidedSession ? guidedSession.getSnapshot() : null;
      const liveCtx = getContext() || {};

      // Status / Turn badge
      const statusBadge = doc.getElementById('qcM57GuidedStateBadge');
      if (statusBadge && snap) {
        const roleLabel = snap.turnRole === 'teacher'
          ? 'Teacher Turn'
          : (snap.turnRole === 'learner' ? 'Your Turn' : 'Idle');
        const stateText = snap.state === 'idle'
          ? 'Guided Practice: Idle'
          : `Guided Practice: ${snap.state.replace(/_/g, ' ')} · ${roleLabel}${snap.cycleCount > 0 ? ` · Cycle ${snap.cycleCount}` : ''}`;
        statusBadge.textContent = stateText;
      }

      // Live accessible status region
      const liveStatus = doc.getElementById('qcM57CoachLiveStatus');
      if (liveStatus && snap) {
        liveStatus.textContent = snap.active
          ? `Guided practice ${snap.state.replace(/_/g, ' ')}, ${snap.turnRole === 'teacher' ? 'teacher turn' : (snap.turnRole === 'learner' ? 'learner turn' : 'ready')}`
          : (snap.lastReason ? `Guided practice ${snap.state}` : '');
      }

      // Stage Q&A response output with modality parity & accessible recovery in voice_only
      const qaOut = doc.getElementById('qcM57QaResponseText');
      const qaSrc = doc.getElementById('qcM57QaSourceMeta');
      const recoverBtn = doc.getElementById('btnQcM57RecoverTranscript');
      const fallbackBanner = doc.getElementById('qcM57SpeechFallbackNotice');

      const stageFallbackActive = Boolean(lastSpeechPresentation && lastSpeechPresentation.fallbackToText);
      const hideProseForVoiceOnly = (mode === 'voice_only') && !transcriptExpandedInVoiceOnly && !stageFallbackActive;

      if (qaOut) {
        if (lastQaResponse) {
          qaOut.textContent = lastQaResponse.text;
          qaOut.classList.toggle('sr-only', hideProseForVoiceOnly);
        } else {
          qaOut.textContent = 'Ask QCoach about your current lesson, chords, tempo, Wait for Me, or a demonstration.';
          qaOut.classList.toggle('sr-only', hideProseForVoiceOnly);
        }
      }
      if (qaSrc) {
        if (lastQaResponse && Array.isArray(lastQaResponse.knowledgeSources)) {
          qaSrc.textContent = `Source: ${lastQaResponse.knowledgeSources.join(', ')} · Mode: ${mode.replace('_', ' ')}`;
          qaSrc.classList.toggle('hidden', false);
        } else {
          qaSrc.textContent = `Mode: ${mode.replace('_', ' ')}`;
        }
      }
      if (recoverBtn) {
        recoverBtn.classList.toggle('hidden', mode !== 'voice_only');
        recoverBtn.textContent = transcriptExpandedInVoiceOnly ? 'Hide transcript' : 'Show transcript';
        recoverBtn.setAttribute('aria-expanded', String(transcriptExpandedInVoiceOnly));
      }
      if (fallbackBanner) {
        fallbackBanner.classList.toggle('hidden', !stageFallbackActive);
        if (stageFallbackActive) {
          fallbackBanner.textContent = `Voice unavailable (${lastSpeechPresentation.reason}) — showing text transcript.`;
        }
      }

      // Learn Q&A response output with identical modality parity, voice_only suppression, recovery & fallback
      const learnQaOut = doc.getElementById('learnM57QaOutput');
      const learnRecoverBtn = doc.getElementById('btnLearnM57RecoverTranscript');
      const learnFallbackEl = doc.getElementById('learnM57SpeechFallbackNotice');
      const learnFallbackActive = Boolean(lastLearnSpeechPresentation && lastLearnSpeechPresentation.fallbackToText);
      const hideLearnProseForVoiceOnly = (mode === 'voice_only') && !learnTranscriptExpandedInVoiceOnly && !learnFallbackActive;

      if (learnQaOut) {
        if (lastLearnQaResponse) {
          learnQaOut.textContent = lastLearnQaResponse.text;
          learnQaOut.classList.remove('hidden');
          learnQaOut.classList.toggle('sr-only', hideLearnProseForVoiceOnly);
        } else {
          learnQaOut.classList.add('hidden');
          learnQaOut.classList.remove('sr-only');
        }
      }
      if (learnRecoverBtn) {
        const showLearnRecover = Boolean(lastLearnQaResponse && mode === 'voice_only' && !learnFallbackActive);
        learnRecoverBtn.classList.toggle('hidden', !showLearnRecover);
        learnRecoverBtn.textContent = learnTranscriptExpandedInVoiceOnly ? 'Hide transcript' : 'Show transcript';
        learnRecoverBtn.setAttribute('aria-expanded', String(learnTranscriptExpandedInVoiceOnly));
      }
      if (learnFallbackEl) {
        const showLearnFallback = Boolean(lastLearnQaResponse && learnFallbackActive);
        learnFallbackEl.classList.toggle('hidden', !showLearnFallback);
        if (showLearnFallback) {
          learnFallbackEl.textContent = `Voice unavailable (${lastLearnSpeechPresentation.reason}) — showing text transcript.`;
        }
      }

      // Tempo button truthful availability
      const tempoBtn = doc.getElementById('btnQcM57TempoDown');
      if (tempoBtn) {
        const tempoOk = liveCtx.tempoSupported !== false;
        tempoBtn.disabled = !tempoOk;
        tempoBtn.title = tempoOk
          ? 'Ease tempo by 10% for this repeat cycle'
          : 'Tempo adjustment is unavailable for this activity';
      }
    }

    function bindDomEvents() {
      if (!doc) return;
      const toggleBtn = doc.getElementById('btnStageCoachInteractiveToggle');
      if (toggleBtn && !toggleBtn.dataset.m57Bound) {
        toggleBtn.dataset.m57Bound = '1';
        toggleBtn.addEventListener('click', () => setPanelOpen(!panelOpen));
      }
      const closeBtn = doc.getElementById('btnQcM57ClosePanel');
      if (closeBtn && !closeBtn.dataset.m57Bound) {
        closeBtn.dataset.m57Bound = '1';
        closeBtn.addEventListener('click', () => setPanelOpen(false));
      }
      const qaForm = doc.getElementById('qcM57QaForm');
      const qaInput = doc.getElementById('qcM57QaInput');
      if (qaForm && !qaForm.dataset.m57Bound) {
        qaForm.dataset.m57Bound = '1';
        qaForm.addEventListener('submit', (e) => {
          e.preventDefault();
          if (!qaInput) return;
          askQuestion(qaInput.value, { userInitiated: true, surface: 'stage' });
        });
      }
      const learnToggleBtn = doc.getElementById('btnLearnAskCoachToggle');
      const learnQaBox = doc.getElementById('learnM57QaBox');
      const learnQaForm = doc.getElementById('learnM57QaForm');
      const learnQaInput = doc.getElementById('learnM57QaInput');
      if (learnToggleBtn && learnQaBox && !learnToggleBtn.dataset.m57Bound) {
        learnToggleBtn.dataset.m57Bound = '1';
        learnToggleBtn.addEventListener('click', () => {
          const willOpen = learnQaBox.classList.contains('hidden');
          learnQaBox.classList.toggle('hidden', !willOpen);
          learnToggleBtn.setAttribute('aria-expanded', String(willOpen));
        });
      }
      if (learnQaForm && !learnQaForm.dataset.m57Bound) {
        learnQaForm.dataset.m57Bound = '1';
        learnQaForm.addEventListener('submit', (e) => {
          e.preventDefault();
          if (!learnQaInput) return;
          askLearnQuestion(learnQaInput.value, { userInitiated: true });
        });
      }

      const bindClick = (id, fn) => {
        const el = doc.getElementById(id);
        if (el && !el.dataset.m57Bound) {
          el.dataset.m57Bound = '1';
          el.addEventListener('click', fn);
        }
      };
      bindClick('btnQcM57StartGuided', () => startGuided('guided'));
      bindClick('btnQcM57StartCallResp', () => startGuided('call_and_response'));
      bindClick('btnQcM57CountIn', () => runCountIn('learner_attempt'));
      bindClick('btnQcM57PlayDemo', () => runDemonstration());
      bindClick('btnQcM57MyTurn', () => runLearnerTurn());
      bindClick('btnQcM57Hint', () => requestHint());
      bindClick('btnQcM57Repeat', () => requestRepeat());
      bindClick('btnQcM57TempoDown', () => stepTempoDown());
      bindClick('btnQcM57CancelGuided', () => cancelGuided('learner_cancelled'));
      bindClick('btnQcM57RecoverTranscript', () => toggleTranscriptRecovery());
      bindClick('btnLearnM57RecoverTranscript', () => toggleLearnTranscriptRecovery());

      if (doc.querySelectorAll) {
        doc.querySelectorAll('[data-m57-quick-q]').forEach((chip) => {
          if (chip.dataset.m57Bound) return;
          chip.dataset.m57Bound = '1';
          chip.addEventListener('click', () => {
            const q = chip.getAttribute('data-m57-quick-q') || '';
            if (qaInput) qaInput.value = q;
            askQuestion(q, { userInitiated: true, surface: 'stage' });
          });
        });
      }
    }

    if (guidedSession) {
      guidedSession.subscribe(() => render());
    }

    return Object.freeze({
      guidedSession,
      askQuestion,
      askLearnQuestion,
      startGuided,
      runCountIn,
      runDemonstration,
      runLearnerTurn,
      requestHint,
      requestRepeat,
      stepTempoDown,
      cancelGuided,
      handleLifecycleRetire,
      setPanelOpen,
      isPanelOpen: () => panelOpen,
      toggleTranscriptRecovery,
      toggleLearnTranscriptRecovery,
      getLastQaResponse: () => lastQaResponse,
      getLastLearnQaResponse: () => lastLearnQaResponse,
      getLastSpeechPresentation: () => lastSpeechPresentation,
      getLastLearnSpeechPresentation: () => lastLearnSpeechPresentation,
      bindDomEvents,
      render
    });
  }

  const interactiveUiModule = Object.freeze({
    createInteractiveCoachController
  });

  QCoach.coach.interactiveUi = interactiveUiModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = interactiveUiModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
