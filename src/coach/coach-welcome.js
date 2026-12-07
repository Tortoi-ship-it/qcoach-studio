/**
 * QCoach Studio — Workstream B: Learn-Page Coach Welcome & Daily Re-engagement
 *
 * Musician-centric contextual greeting built strictly on existing read-only learner
 * state, Coach Context Adapter, and Coach Preferences.
 * - Three scenarios + neutral fallback:
 *   1. First-time learner: warm fuller introduction (expandable), voice/text settings note
 *      ONLY if enabled, Guided Path & Skills Gym intro, optional placement invitation.
 *   2. Returning learner: concise evidence-backed greeting grounded ONLY in verified
 *      persisted instrument/account history (last activity, real open gap, genuine persisted plan).
 *      Neutral fallback when history is absent, stale, partial, offline, or cloud-errored.
 *   3. Experienced learner / optional placement invitation: brief optional invite;
 *      NEVER infers skill from account age/time/instrument/access state; NEVER auto-starts.
 * - Read-only application context adapter (buildWelcomeContextFromAppState) connects
 *   existing persisted stores, Coach Evidence Adapter, and Coach Preferences without
 *   creating any new tables, events, or duplicate learner-state stores.
 * - Respects existing voice/text modality preferences (text_only, voice_only, voice_text);
 *   suppresses/defers speech during active audio; cancels speech on navigation, dismiss,
 *   account/instrument switch, or teardown.
 * - Renders accessible next-action CTA and optional placement invitation button wired to
 *   existing canonical routing.
 * - Deduplicates per (scopeId, instrumentId, localDateKey) so Learn rerenders/resumes
 *   do not repeat the full welcome or auto-speak. Supports explicit Dismiss and Replay.
 * - Zero numeric stats/scores in spoken/written welcome; zero new analytics events;
 *   zero duplicate coaching/proficiency engines.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});
  QCoach.coach = QCoach.coach || {};

  const DEFAULT_FRESHNESS_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
  const WELCOME_SEEN_SUFFIX = 'coach_welcome_seen_v1';

  const INSTRUMENT_DISPLAY = Object.freeze({
    ukulele: 'Ukulele',
    guitar: 'Guitar',
    piano: 'Piano',
    bass: 'Bass',
    harmonica: 'Harmonica',
    harmonium: 'Harmonium'
  });

  const EXPERIENCED_DECLARATIONS = Object.freeze([
    'experienced',
    'returning',
    'intermediate',
    'advanced'
  ]);

  function getStore(override) {
    if (override !== undefined) return override;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (_) {}
    return null;
  }

  function getEvidenceAdapter() {
    if (QCoach.coach && QCoach.coach.evidenceAdapter) return QCoach.coach.evidenceAdapter;
    if (typeof require === 'function') {
      try { return require('./evidence-adapter.js'); } catch (_) {}
    }
    return null;
  }

  function getScopeId(user) {
    return (user && user.id && String(user.id).trim()) ? String(user.id).trim() : 'guest';
  }

  function normalizeInst(id) {
    const norm = typeof id === 'string' ? id.trim().toLowerCase() : 'ukulele';
    return INSTRUMENT_DISPLAY[norm] ? norm : 'ukulele';
  }

  function getLocalDateKey(nowMs) {
    const d = new Date(typeof nowMs === 'number' ? nowMs : Date.now());
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getSeenKey(scopeId, instrumentId) {
    const instSuffix = instrumentId === 'ukulele' ? '' : `${instrumentId}_`;
    return `qcoach_u_${scopeId}_${instSuffix}${WELCOME_SEEN_SUFFIX}`;
  }

  function readSeenState(scopeId, instrumentId, storage) {
    const store = getStore(storage);
    if (!store || typeof store.getItem !== 'function') return null;
    try {
      const raw = store.getItem(getSeenKey(scopeId, instrumentId));
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function writeSeenState(scopeId, instrumentId, record, storage) {
    const store = getStore(storage);
    if (!store || typeof store.setItem !== 'function') return false;
    try {
      store.setItem(getSeenKey(scopeId, instrumentId), JSON.stringify(record));
      return true;
    } catch (_) {
      return false;
    }
  }

  function sanitizeLabel(raw) {
    if (typeof raw !== 'string') return '';
    // Strip any numeric percentages or score digits to prevent score recitation in welcome
    return raw.replace(/\b\d+\s*%/g, '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
  }

  function parseTimestampMs(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw === 'string' && raw.trim()) {
      const parsed = Date.parse(raw);
      if (Number.isFinite(parsed)) return parsed;
    }
    return null;
  }

  /**
   * C-01: Deterministic, read-only, scope-validated application context adapter for Coach Welcome.
   * Connects ONLY existing authoritative persisted stores, Coach Evidence Adapter, and Coach Preferences.
   * Never mutates storage, never writes to Supabase, never invents history or experience.
   */
  function buildWelcomeContextFromAppState(sources) {
    const s = sources || {};
    const user = (s.user && typeof s.user === 'object' && s.user.id) ? s.user : null;
    const scopeId = getScopeId(user);
    const instrumentId = normalizeInst(s.instrumentId);
    const storage = getStore(s.storage);
    const nowMs = typeof s.nowMs === 'number' ? s.nowMs : Date.now();
    const freshnessMs = typeof s.freshnessMs === 'number' ? s.freshnessMs : DEFAULT_FRESHNESS_MS;
    const todayKey = getLocalDateKey(nowMs);
    const nav = s.navigator || (typeof navigator !== 'undefined' ? navigator : { onLine: true });
    const isOnline = nav.onLine !== false;

    const dashboardMod = s.dashboard || QCoach.dashboard || null;
    const assessmentStoreMod = s.assessmentStore || QCoach.assessmentStore || null;
    const evidenceAdapterMod = s.evidenceAdapter || getEvidenceAdapter();
    const onboardingMod = s.onboarding || QCoach.onboarding || null;
    const cloudSyncMod = s.cloudSync || QCoach.cloudSync || null;
    const coachProfileMod = s.coachProfile || (QCoach.coach && QCoach.coach.profile) || null;
    const coachSpeechMod = s.coachSpeech || QCoach.coachSpeech || null;

    // 1. Existing Coach modality preferences (text_only | voice_only | voice_text)
    let modality = 'voice_text';
    let voicePrefs = null;
    if (coachProfileMod && typeof coachProfileMod.getProfile === 'function') {
      try {
        const prof = coachProfileMod.getProfile({ user, storage });
        if (prof && typeof prof.modality === 'string') modality = prof.modality;
        if (prof && prof.voice) voicePrefs = prof.voice;
      } catch (_) {}
    } else if (coachSpeechMod && typeof coachSpeechMod.getModality === 'function') {
      try {
        modality = coachSpeechMod.getModality({ user, storage });
      } catch (_) {}
    } else if (s.preferences && typeof s.preferences.modality === 'string') {
      modality = s.preferences.modality;
    } else if (s.preferences && typeof s.preferences.ttsEnabled === 'boolean') {
      modality = s.preferences.ttsEnabled ? 'voice_text' : 'text_only';
    }
    const normalizedModality = (coachSpeechMod && typeof coachSpeechMod.normalizeModality === 'function')
      ? coachSpeechMod.normalizeModality(modality)
      : (['text_only', 'voice_only', 'voice_text'].includes(modality) ? modality : 'voice_text');

    const preferences = Object.freeze({
      modality: normalizedModality,
      voiceEnabled: normalizedModality === 'voice_text' || normalizedModality === 'voice_only',
      textEnabled: normalizedModality !== 'voice_only',
      voice: voicePrefs
    });

    // 2. Persisted last activity strictly scoped to (scopeId, instrumentId)
    let lastActivity = null;
    if (dashboardMod && typeof dashboardMod.getLastActivity === 'function') {
      try {
        const rawAct = dashboardMod.getLastActivity({ user, instrumentId, storage });
        if (rawAct && typeof rawAct === 'object' && rawAct.title && rawAct.updatedAt) {
          const actInst = rawAct.instrumentId ? normalizeInst(rawAct.instrumentId) : null;
          if (actInst === instrumentId) {
            lastActivity = Object.freeze({
              id: String(rawAct.id || ''),
              type: String(rawAct.type || 'drill'),
              title: String(rawAct.title),
              instrumentId: actInst,
              scopeId,
              completed: Boolean(rawAct.completed),
              updatedAt: String(rawAct.updatedAt)
            });
          }
        }
      } catch (_) {}
    }

    // 3. Persisted assessment state (attempts, placement, competency gaps) scoped to (scopeId, instrumentId)
    let assessmentState = null;
    if (assessmentStoreMod && typeof assessmentStoreMod.loadInstrumentAssessmentState === 'function') {
      try {
        assessmentState = assessmentStoreMod.loadInstrumentAssessmentState({ user, instrumentId, storage });
      } catch (_) {
        assessmentState = null;
      }
    }

    const attempts = (assessmentState && Array.isArray(assessmentState.attempts))
      ? assessmentState.attempts.filter((a) => a && typeof a === 'object' && normalizeInst(a.instrumentId || instrumentId) === instrumentId)
      : [];
    const completedPracticeCount = attempts.length;

    // Validate placement record strictly for active instrument (never upgrades provisional/needs_recalibration)
    let placement = null;
    if (assessmentState && assessmentState.placement && typeof assessmentState.placement === 'object') {
      const pl = assessmentState.placement;
      if (!pl.instrumentId || normalizeInst(pl.instrumentId) === instrumentId) {
        placement = Object.freeze({
          placementStatus: String(pl.placementStatus || 'not_started'),
          startingGrade: Number(pl.startingGrade) || 1,
          startingLevel: String(pl.startingLevel || 'Novice'),
          instrumentId
        });
      }
    }

    // Extract open competency gaps ONLY when confirmed by persisted attempts + Coach Evidence Adapter
    const candidateGaps = [];
    if (assessmentState && assessmentState.competencyProfile && attempts.length > 0) {
      const profile = assessmentState.competencyProfile;
      const latestAttempt = attempts[attempts.length - 1];
      const latestTs = parseTimestampMs(latestAttempt && (latestAttempt.recordedAt || latestAttempt.completedAt || latestAttempt.timestamp));
      const latestFresh = latestTs !== null && (nowMs - latestTs) >= 0 && (nowMs - latestTs) <= freshnessMs;
      if (latestFresh && profile.dimensions && typeof profile.dimensions === 'object') {
        Object.keys(profile.dimensions).forEach((dimKey) => {
          const dim = profile.dimensions[dimKey];
          if (!dim || typeof dim !== 'object') return;
          const st = String(dim.status || dim.band || '').toLowerCase();
          if (st === 'needs_work' || st === 'developing' || st === 'emerging' || st === 'gap') {
            const label = typeof dim.label === 'string' && dim.label.trim()
              ? dim.label.trim()
              : dimKey.replace(/_/g, ' ');
            candidateGaps.push({ id: dimKey, label, instrumentId });
          }
        });
      }
      if (latestFresh && Array.isArray(profile.openCompetencyGaps)) {
        profile.openCompetencyGaps.forEach((g) => {
          if (g && typeof g.label === 'string' && g.label.trim() && (!g.instrumentId || normalizeInst(g.instrumentId) === instrumentId)) {
            candidateGaps.push({ id: g.id || g.label, label: g.label.trim(), instrumentId });
          }
        });
      }
    }

    let openCompetencyGaps = [];
    if (candidateGaps.length > 0 && evidenceAdapterMod && typeof evidenceAdapterMod.buildCoachContext === 'function') {
      const latestAttempt = attempts.length > 0 ? attempts[attempts.length - 1] : null;
      const coachCtx = evidenceAdapterMod.buildCoachContext({
        instrumentId,
        attempt: latestAttempt,
        placement,
        openCompetencyGaps: candidateGaps
      });
      if (coachCtx && Array.isArray(coachCtx.openCompetencyGaps) && coachCtx.evidenceVersionStatus !== 'retired_rubric') {
        openCompetencyGaps = coachCtx.openCompetencyGaps.filter((g) => g && typeof g.label === 'string' && g.label.trim());
      }
    } else if (candidateGaps.length > 0) {
      openCompetencyGaps = candidateGaps.slice(0, 3);
    }

    // If no dashboard lastActivity, check whether latest attempt has a fresh persisted record
    if (!lastActivity && attempts.length > 0) {
      const latest = attempts[attempts.length - 1];
      const ts = latest && (latest.recordedAt || latest.completedAt || latest.timestamp);
      const title = latest && (latest.taskTitle || latest.title || latest.activityTitle || '');
      if (ts && title && normalizeInst(latest.instrumentId || instrumentId) === instrumentId) {
        lastActivity = Object.freeze({
          id: String(latest.taskId || latest.id || ''),
          type: 'assessment',
          title: String(title),
          instrumentId,
          scopeId,
          completed: true,
          updatedAt: String(ts)
        });
      }
    }

    // 4. Real persisted daily plan ONLY when explicitly persisted for active (scopeId, instrumentId, todayKey)
    let persistedDailyPlan = null;
    if (s.persistedDailyPlan && typeof s.persistedDailyPlan === 'object') {
      const pp = s.persistedDailyPlan;
      const ppInst = pp.instrumentId ? normalizeInst(pp.instrumentId) : null;
      const ppScope = pp.scopeId ? String(pp.scopeId) : scopeId;
      const ppDate = pp.dateKey || (pp.updatedAt ? getLocalDateKey(parseTimestampMs(pp.updatedAt) || 0) : null);
      if (pp.title && ppInst === instrumentId && ppScope === scopeId && ppDate === todayKey) {
        persistedDailyPlan = Object.freeze({
          id: String(pp.id || 'daily_plan'),
          title: String(pp.title),
          targetId: pp.targetId ? String(pp.targetId) : null,
          blockKey: pp.blockKey ? String(pp.blockKey) : null,
          instrumentId: ppInst,
          scopeId: ppScope,
          dateKey: ppDate
        });
      }
    } else if (storage && typeof storage.getItem === 'function') {
      try {
        const instSuffix = instrumentId === 'ukulele' ? '' : `${instrumentId}_`;
        const doneKey = `qcoach_u_${scopeId}_${instSuffix}plan_done_${todayKey}`;
        const rawDone = storage.getItem(doneKey);
        const livePlan = s.latestPersonalisedPlan && typeof s.latestPersonalisedPlan === 'object' ? s.latestPersonalisedPlan : null;
        if (rawDone && livePlan && Array.isArray(livePlan.blocks) && livePlan.blocks.length > 0 &&
            (!livePlan.instrumentId || normalizeInst(livePlan.instrumentId) === instrumentId)) {
          const doneMap = JSON.parse(rawDone);
          const nextBlock = livePlan.blocks.find((b) => b && b.blockKey && !doneMap[b.blockKey]) || livePlan.blocks[0];
          if (nextBlock && nextBlock.title) {
            persistedDailyPlan = Object.freeze({
              id: String(nextBlock.blockKey || 'daily_plan'),
              title: String(nextBlock.title),
              targetId: nextBlock.activityId ? String(nextBlock.activityId) : null,
              blockKey: String(nextBlock.blockKey || ''),
              instrumentId,
              scopeId,
              dateKey: todayKey
            });
          }
        }
      } catch (_) {}
    }

    // 5. Optional self-declared experience from existing onboarding store (never inferred from account age/access)
    let experiencedSelfDeclared = false;
    let declaration = null;
    if (onboardingMod && typeof onboardingMod.readOnboardingState === 'function') {
      try {
        const ob = onboardingMod.readOnboardingState({ user, storage });
        const rawExp = ob && (typeof ob.optionalExperience === 'string' ? ob.optionalExperience : ob.selfReportedExperience);
        const exp = typeof rawExp === 'string' ? rawExp.trim().toLowerCase() : '';
        if (exp) {
          declaration = Object.freeze({ experience: exp });
          experiencedSelfDeclared = EXPERIENCED_DECLARATIONS.includes(exp);
        }
      } catch (_) {}
    }

    // 6. Cloud / offline / partial-data safety status (fail closed -> neutral fallback)
    let syncSnap = null;
    if (cloudSyncMod && typeof cloudSyncMod.getSyncStatusSnapshot === 'function') {
      try {
        syncSnap = cloudSyncMod.getSyncStatusSnapshot(user, { navigator: nav });
      } catch (_) {}
    }
    const cloudError = Boolean(s.cloudError || (syncSnap && (syncSnap.state === 'sync_failed' || syncSnap.lastError)));
    const partialCloudData = Boolean(s.partialCloudData);
    const hasLocalTrustedHistory = Boolean(lastActivity || completedPracticeCount > 0 || openCompetencyGaps.length > 0 || persistedDailyPlan);
    const isSignedInScope = scopeId !== 'guest';
    const offlineWithoutLocalHistory = Boolean(
      s.offlineWithoutLocalHistory ||
      (isSignedInScope && !isOnline && !hasLocalTrustedHistory) ||
      (isSignedInScope && syncSnap && syncSnap.state === 'offline_pending' && !hasLocalTrustedHistory)
    );

    // 7. Canonical Learn next-action from existing unified Learn view model
    let canonicalNextAction = null;
    if (s.unifiedLearnViewModel && s.unifiedLearnViewModel.nextAction && typeof s.unifiedLearnViewModel.nextAction === 'object') {
      const na = s.unifiedLearnViewModel.nextAction;
      canonicalNextAction = Object.freeze({
        actionType: String(na.actionType || 'tab'),
        targetId: na.targetId ? String(na.targetId) : null,
        targetTab: String(na.targetTab || 'learn'),
        title: String(na.title || ''),
        ctaLabel: String(na.ctaLabel || '')
      });
    }

    // 8. Active audio detection (Stage playback, countdown, lesson audio, or active Coach narration)
    const isAudioActive = Boolean(
      s.isAudioActive ||
      (s.appState && (s.appState.isPlaying || s.appState.isCountingDown)) ||
      (s.guidedSessionActive === true) ||
      (typeof root.speechSynthesis !== 'undefined' && root.speechSynthesis && (root.speechSynthesis.speaking || root.speechSynthesis.pending))
    );

    return Object.freeze({
      user,
      instrumentId,
      storage,
      nowMs,
      freshnessMs,
      preferences,
      isAudioActive,
      lastActivity,
      openCompetencyGaps: Object.freeze(openCompetencyGaps),
      persistedDailyPlan,
      completedPracticeCount,
      placement,
      declaration,
      experiencedSelfDeclared,
      cloudError,
      partialCloudData,
      offlineWithoutLocalHistory,
      canonicalNextAction
    });
  }

  /**
   * Builds a strictly evidence-backed, qualitative Coach Welcome payload for the Learn workspace.
   */
  function buildWelcomePayload(params) {
    const p = params || {};
    const scopeId = getScopeId(p.user);
    const instrumentId = normalizeInst(p.instrumentId);
    const instName = INSTRUMENT_DISPLAY[instrumentId];
    const nowMs = typeof p.nowMs === 'number' ? p.nowMs : Date.now();
    const freshnessMs = typeof p.freshnessMs === 'number' ? p.freshnessMs : DEFAULT_FRESHNESS_MS;
    const todayKey = getLocalDateKey(nowMs);

    // Preferences (reuses existing Coach Preferences; never overrides silently)
    const prefs = p.preferences || {};
    const modality = typeof prefs.modality === 'string' ? prefs.modality : (prefs.ttsEnabled ? 'voice_text' : 'text_only');
    const voiceEnabled = Boolean(prefs.voiceEnabled !== undefined ? prefs.voiceEnabled : (modality === 'voice_text' || modality === 'voice_only' || prefs.ttsEnabled === true));
    const textEnabled = Boolean(prefs.textEnabled !== undefined ? prefs.textEnabled : (modality !== 'voice_only'));
    const isAudioActive = Boolean(p.isAudioActive);
    const isReplay = Boolean(p.isReplay);

    // Check deduplication / dismissal state scoped strictly to (scopeId, instrumentId)
    const seen = readSeenState(scopeId, instrumentId, p.storage);
    const dismissedToday = Boolean(seen && seen.dismissed === true && seen.dateKey === todayKey && seen.scopeId === scopeId);
    const alreadyShownToday = Boolean(seen && seen.shown === true && seen.dateKey === todayKey && seen.scopeId === scopeId);

    // Cloud/offline safety: if cloud fetch failed or data is partial/stale -> neutral fallback
    const cloudUnavailable = Boolean(p.cloudError || p.partialCloudData || p.offlineWithoutLocalHistory);

    // Validate persisted instrument-specific & account-matched history
    const lastActivity = (!cloudUnavailable && p.lastActivity && typeof p.lastActivity === 'object' &&
      (!p.lastActivity.instrumentId || normalizeInst(p.lastActivity.instrumentId) === instrumentId) &&
      (!p.lastActivity.scopeId || String(p.lastActivity.scopeId) === scopeId))
      ? p.lastActivity
      : null;

    let lastActivityFresh = false;
    if (lastActivity && lastActivity.updatedAt) {
      const ts = Date.parse(lastActivity.updatedAt);
      if (Number.isFinite(ts) && (nowMs - ts) >= 0 && (nowMs - ts) <= freshnessMs) {
        lastActivityFresh = true;
      }
    }

    const openGaps = (!cloudUnavailable && Array.isArray(p.openCompetencyGaps))
      ? p.openCompetencyGaps.filter((g) => g && typeof g.label === 'string' && g.label.trim() && (!g.instrumentId || normalizeInst(g.instrumentId) === instrumentId))
      : [];

    const persistedPlan = (!cloudUnavailable && p.persistedDailyPlan && typeof p.persistedDailyPlan === 'object' &&
      typeof p.persistedDailyPlan.title === 'string' && p.persistedDailyPlan.title.trim() &&
      (!p.persistedDailyPlan.instrumentId || normalizeInst(p.persistedDailyPlan.instrumentId) === instrumentId) &&
      (!p.persistedDailyPlan.scopeId || String(p.persistedDailyPlan.scopeId) === scopeId))
      ? p.persistedDailyPlan
      : null;

    const hasAnyPersistedHistory = Boolean(
      !cloudUnavailable && (
        lastActivityFresh ||
        (Number(p.completedPracticeCount) > 0 && lastActivityFresh) ||
        openGaps.length > 0 ||
        persistedPlan
      )
    );

    const hasReliablePlacement = Boolean(p.placement && p.placement.placementStatus === 'supported');
    const experiencedSelfDeclared = Boolean(
      p.experiencedSelfDeclared === true ||
      (p.declaration && typeof p.declaration.experience === 'string' && EXPERIENCED_DECLARATIONS.includes(p.declaration.experience.toLowerCase()))
    );
    const showOptionalPlacementInvite = !hasReliablePlacement && (experiencedSelfDeclared || !hasAnyPersistedHistory);

    let scenario = 'first_time';
    let headline = '';
    let body = '';
    let expandedDetails = null;
    let nextActionLabel = null;
    let nextAction = null;
    let placementInviteText = null;

    if (cloudUnavailable || (Number(p.completedPracticeCount) > 0 && !hasAnyPersistedHistory)) {
      // Neutral fallback when returning learner has stale/unavailable/partial history
      scenario = 'returning_neutral_fallback';
      headline = `Welcome back to ${instName}.`;
      body = 'Pick up with any lesson on your Guided Path or explore the Skills Gym whenever you are ready.';
      nextActionLabel = 'Continue practising';
      nextAction = Object.freeze({
        type: 'continue_practising',
        label: nextActionLabel,
        targetTab: 'learn',
        learnMode: 'path',
        targetId: null
      });
    } else if (!hasAnyPersistedHistory) {
      // Scenario 1: First-time learner
      scenario = 'first_time';
      headline = `Welcome to QCoach for ${instName}.`;
      const parts = [
        'I am your QCoach — here to guide your practice, listen as you play, and accompany you along your musical journey.',
        'Explore the Guided Path for step-by-step lessons or jump into the Skills Gym to sharpen specific techniques.'
      ];
      if (voiceEnabled && textEnabled) {
        parts.push('Both voice and text coaching are currently on, and you can adjust them anytime in Settings.');
      }
      body = parts[0];
      expandedDetails = parts.slice(1).join(' ');
      if (showOptionalPlacementInvite) {
        placementInviteText = 'Already have some experience? You can try an optional quick placement check anytime to find a comfortable starting point — never required.';
      }
      nextActionLabel = 'Start exploring';
      nextAction = Object.freeze({
        type: 'explore_guided_path',
        label: nextActionLabel,
        targetTab: 'learn',
        learnMode: 'path',
        targetId: null
      });
    } else {
      // Scenario 2: Returning learner with real persisted, fresh history
      scenario = 'returning_evidence_backed';
      headline = `Welcome back to ${instName}.`;
      const sentences = [];
      if (lastActivityFresh && lastActivity && lastActivity.title) {
        const cleanTitle = sanitizeLabel(lastActivity.title);
        if (cleanTitle) sentences.push(`Last time you were working on ${cleanTitle}.`);
      }
      if (openGaps.length > 0) {
        const gapLabel = sanitizeLabel(openGaps[0].label);
        if (gapLabel) sentences.push(`Today is a great chance to keep building your ${gapLabel.toLowerCase()}.`);
      } else if (persistedPlan) {
        const planTitle = sanitizeLabel(persistedPlan.title);
        if (planTitle) sentences.push(`Your saved practice plan has ${planTitle} ready next.`);
      } else {
        sentences.push('Whenever you are ready, pick up your next suggested practice step.');
      }
      body = sentences.join(' ');
      if (persistedPlan) {
        nextActionLabel = `Open ${sanitizeLabel(persistedPlan.title)}`;
        nextAction = Object.freeze({
          type: 'open_persisted_plan',
          label: nextActionLabel,
          planId: persistedPlan.id || null,
          blockKey: persistedPlan.blockKey || null,
          targetId: persistedPlan.targetId || null,
          targetTab: 'learn'
        });
      } else if (p.canonicalNextAction && p.canonicalNextAction.actionType) {
        nextActionLabel = 'Continue next step';
        nextAction = Object.freeze({
          type: 'canonical_next_action',
          label: nextActionLabel,
          actionType: p.canonicalNextAction.actionType,
          targetId: p.canonicalNextAction.targetId || null,
          targetTab: p.canonicalNextAction.targetTab || 'learn'
        });
      } else {
        nextActionLabel = 'Continue practising';
        nextAction = Object.freeze({
          type: 'continue_practising',
          label: nextActionLabel,
          targetTab: 'learn',
          learnMode: 'path',
          targetId: null
        });
      }
      if (experiencedSelfDeclared && !hasReliablePlacement) {
        placementInviteText = 'If you would like a suggested starting point that reflects your experience, you can take an optional placement check anytime.';
      }
    }

    // Speech & visibility gating
    const visible = isReplay ? true : !dismissedToday;
    const shouldAutoSpeak = Boolean(
      voiceEnabled &&
      !isAudioActive &&
      (isReplay || (!alreadyShownToday && !dismissedToday))
    );
    const speechDeferred = Boolean(voiceEnabled && isAudioActive && (isReplay || (!alreadyShownToday && !dismissedToday)));
    const fullSpokenText = expandedDetails ? `${headline} ${body} ${expandedDetails}` : `${headline} ${body}`;
    const spokenText = (scenario === 'first_time' && alreadyShownToday && !isReplay) ? null : (shouldAutoSpeak ? fullSpokenText : null);

    // Record seen marker when displayed (not dismissed)
    if (visible && !alreadyShownToday) {
      writeSeenState(scopeId, instrumentId, {
        scopeId,
        instrumentId,
        dateKey: todayKey,
        shown: true,
        dismissed: false,
        updatedAt: new Date(nowMs).toISOString()
      }, p.storage);
    }

    return Object.freeze({
      schemaVersion: 1,
      scenario,
      scopeId,
      instrumentId,
      dateKey: todayKey,
      modality,
      visible,
      showText: textEnabled,
      voiceEnabled,
      shouldSpeak: shouldAutoSpeak,
      speechDeferred,
      alreadyShownToday,
      dismissedToday,
      headline,
      body,
      expandedDetails,
      nextActionLabel,
      nextAction,
      showOptionalPlacementInvite: Boolean(placementInviteText),
      placementInviteText,
      autoStartPlacement: false, // Hard invariant: NEVER auto-start placement
      spokenText,
      canDismiss: true,
      canReplay: true
    });
  }

  function dismissWelcome(params) {
    const p = params || {};
    const scopeId = getScopeId(p.user);
    const instrumentId = normalizeInst(p.instrumentId);
    const nowMs = typeof p.nowMs === 'number' ? p.nowMs : Date.now();
    const todayKey = getLocalDateKey(nowMs);
    writeSeenState(scopeId, instrumentId, {
      scopeId,
      instrumentId,
      dateKey: todayKey,
      shown: true,
      dismissed: true,
      updatedAt: new Date(nowMs).toISOString()
    }, p.storage);
    return { ok: true, dismissed: true, scopeId, instrumentId, dateKey: todayKey };
  }

  function replayWelcome(params) {
    return buildWelcomePayload(Object.assign({}, params || {}, { isReplay: true }));
  }

  /**
   * B-05 / B-06 / C-02 / C-03: Mounts the calm, contextual Coach Welcome presence
   * inside the Learn workspace with real narration, cancellation, and canonical next-action routing.
   */
  function mountLearnCoachWelcomeUi(doc, opts) {
    if (!doc || typeof doc.getElementById !== 'function') return null;
    const o = opts || {};
    const panel = doc.getElementById('learnCoachWelcomePanel');
    const headlineEl = doc.getElementById('learnCoachWelcomeHeadline');
    const bodyEl = doc.getElementById('learnCoachWelcomeBody');
    const detailsWrap = doc.getElementById('learnCoachWelcomeDetailsWrap');
    const detailsEl = doc.getElementById('learnCoachWelcomeDetails');
    const placementEl = doc.getElementById('learnCoachWelcomePlacementInvite');
    const btnNextAction = doc.getElementById('btnCoachWelcomeNextAction');
    const btnPlacementAction = doc.getElementById('btnCoachWelcomePlacementAction');
    const statusEl = doc.getElementById('learnCoachWelcomeStatus');
    const btnDismiss = doc.getElementById('btnCoachWelcomeDismiss');
    const btnReplay = doc.getElementById('btnCoachWelcomeReplay');
    if (!panel || !headlineEl || !bodyEl) return null;

    const getContext = typeof o.getContext === 'function' ? o.getContext : () => ({});
    const onSpeak = typeof o.onSpeak === 'function' ? o.onSpeak : null;
    const onCancelSpeech = typeof o.onCancelSpeech === 'function' ? o.onCancelSpeech : null;
    const onNextAction = typeof o.onNextAction === 'function' ? o.onNextAction : null;
    const onOpenPlacement = typeof o.onOpenPlacement === 'function' ? o.onOpenPlacement : null;

    let lastPayload = null;
    let lastScopeSignature = null;
    let lastSpeechResult = null;
    let tornDown = false;

    function announceStatus(msg) {
      if (statusEl) statusEl.textContent = msg || '';
    }

    function cancelSpeech(reason) {
      if (onCancelSpeech) {
        try { onCancelSpeech(reason || 'cancelled'); } catch (_) {}
      }
      if (panel && panel.dataset) {
        panel.dataset.speechState = 'idle';
      }
    }

    function render(isReplay, meta) {
      if (tornDown) return null;
      const m = meta || {};
      const ctx = Object.assign({}, getContext(), { isReplay: Boolean(isReplay) });
      const scopeSig = `${getScopeId(ctx.user)}:${normalizeInst(ctx.instrumentId)}`;
      if (lastScopeSignature && lastScopeSignature !== scopeSig) {
        cancelSpeech('scope_changed');
        lastPayload = null;
      }
      lastScopeSignature = scopeSig;

      const payload = buildWelcomePayload(ctx);
      lastPayload = payload;
      lastSpeechResult = null;

      panel.dataset.scenario = payload.scenario;
      panel.dataset.scopeId = payload.scopeId;
      panel.dataset.instrumentId = payload.instrumentId;
      panel.dataset.modality = payload.modality;
      panel.dataset.speechState = payload.speechDeferred ? 'deferred_audio_active' : 'idle';

      headlineEl.textContent = payload.headline;
      bodyEl.textContent = payload.body;

      if (detailsWrap && detailsEl) {
        if (payload.expandedDetails) {
          detailsEl.textContent = payload.expandedDetails;
          detailsWrap.classList.remove('hidden');
        } else {
          detailsEl.textContent = '';
          detailsWrap.classList.add('hidden');
        }
      }

      if (placementEl) {
        if (payload.showOptionalPlacementInvite && payload.placementInviteText) {
          placementEl.textContent = payload.placementInviteText;
          placementEl.classList.remove('hidden');
        } else {
          placementEl.textContent = '';
          placementEl.classList.add('hidden');
        }
      }

      if (btnNextAction) {
        if (payload.nextAction && payload.nextActionLabel) {
          btnNextAction.textContent = payload.nextActionLabel;
          btnNextAction.dataset.actionType = payload.nextAction.type || '';
          btnNextAction.classList.remove('hidden');
          const routeAvailable = Boolean(onNextAction);
          btnNextAction.disabled = !routeAvailable;
          if (typeof btnNextAction.setAttribute === 'function') {
            btnNextAction.setAttribute('aria-disabled', routeAvailable ? 'false' : 'true');
            btnNextAction.setAttribute('aria-label', `${payload.nextActionLabel} for ${INSTRUMENT_DISPLAY[payload.instrumentId]}`);
          }
        } else {
          btnNextAction.textContent = '';
          btnNextAction.classList.add('hidden');
        }
      }

      if (btnPlacementAction) {
        if (payload.showOptionalPlacementInvite) {
          btnPlacementAction.classList.remove('hidden');
          const canOpen = Boolean(onOpenPlacement);
          btnPlacementAction.disabled = !canOpen;
          if (typeof btnPlacementAction.setAttribute === 'function') {
            btnPlacementAction.setAttribute('aria-disabled', canOpen ? 'false' : 'true');
          }
        } else {
          btnPlacementAction.classList.add('hidden');
        }
      }

      // Invoke existing Coach speech service when appropriate; retain text fallback if voice fails/unavailable
      let forceVisibleForTextFallback = false;
      if (payload.shouldSpeak && payload.spokenText && onSpeak) {
        try {
          const speechRes = onSpeak(payload.spokenText, payload, {
            isReplay: Boolean(isReplay),
            userInitiated: Boolean(isReplay || m.userInitiated)
          });
          lastSpeechResult = speechRes || null;
          if (speechRes && speechRes.spoken === true) {
            panel.dataset.speechState = 'spoken';
          } else if (speechRes && (speechRes.fallbackToText || speechRes.reason === 'tts_unavailable' || speechRes.spoken === false)) {
            panel.dataset.speechState = String(speechRes.reason || 'text_fallback');
            forceVisibleForTextFallback = true;
          }
        } catch (_) {
          panel.dataset.speechState = 'text_fallback';
          forceVisibleForTextFallback = true;
        }
      } else if (payload.voiceEnabled && !payload.showText && (!onSpeak || payload.speechDeferred)) {
        // Voice-only with deferred audio or unavailable speech service: retain visible text safely
        forceVisibleForTextFallback = true;
      }

      const shouldShowPanel = Boolean(payload.visible && (payload.showText || forceVisibleForTextFallback));
      panel.classList.toggle('hidden', !shouldShowPanel);

      return payload;
    }

    function onDismissClick() {
      cancelSpeech('dismissed');
      const ctx = getContext();
      dismissWelcome(ctx);
      panel.classList.add('hidden');
      announceStatus('Coach welcome dismissed for today.');
    }

    function onReplayClick() {
      cancelSpeech('replay');
      render(true, { userInitiated: true });
      announceStatus('Coach welcome replayed.');
    }

    function onNextActionClick() {
      cancelSpeech('next_action_clicked');
      if (!lastPayload || !lastPayload.nextAction) return;
      if (!onNextAction) {
        announceStatus('This action is currently unavailable.');
        return;
      }
      const res = onNextAction(lastPayload.nextAction, lastPayload);
      if (res && res.ok === false) {
        announceStatus(res.message || 'This destination is currently unavailable.');
      }
    }

    function onPlacementClick() {
      cancelSpeech('placement_invite_clicked');
      if (!onOpenPlacement) {
        announceStatus('Placement check is currently unavailable.');
        return;
      }
      // Hard invariant: opens optional placement entry point only; never auto-starts
      onOpenPlacement(lastPayload);
    }

    if (btnDismiss) btnDismiss.addEventListener('click', onDismissClick);
    if (btnReplay) btnReplay.addEventListener('click', onReplayClick);
    if (btnNextAction) btnNextAction.addEventListener('click', onNextActionClick);
    if (btnPlacementAction) btnPlacementAction.addEventListener('click', onPlacementClick);

    function refresh() {
      return render(false, { userInitiated: false });
    }

    function teardown() {
      tornDown = true;
      cancelSpeech('teardown');
      if (btnDismiss && typeof btnDismiss.removeEventListener === 'function') btnDismiss.removeEventListener('click', onDismissClick);
      if (btnReplay && typeof btnReplay.removeEventListener === 'function') btnReplay.removeEventListener('click', onReplayClick);
      if (btnNextAction && typeof btnNextAction.removeEventListener === 'function') btnNextAction.removeEventListener('click', onNextActionClick);
      if (btnPlacementAction && typeof btnPlacementAction.removeEventListener === 'function') btnPlacementAction.removeEventListener('click', onPlacementClick);
    }

    render(false, { userInitiated: false });
    return Object.freeze({
      render,
      refresh,
      cancelSpeech,
      teardown,
      getLastPayload: () => lastPayload,
      getLastSpeechResult: () => lastSpeechResult
    });
  }

  const coachWelcomeModule = Object.freeze({
    DEFAULT_FRESHNESS_MS,
    WELCOME_SEEN_SUFFIX,
    getSeenKey,
    buildWelcomeContextFromAppState,
    buildWelcomePayload,
    dismissWelcome,
    replayWelcome,
    mountLearnCoachWelcomeUi
  });

  QCoach.coach.welcome = coachWelcomeModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = coachWelcomeModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
