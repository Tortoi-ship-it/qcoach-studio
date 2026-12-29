/**
 * QCoach Studio — Unified Learn View Model & Single Authoritative Recommendation Engine (M2 / M2.3)
 * Computes a single deterministic, rule-based next musical activity from the selected
 * instrument's canonical Guided Path syllabus, unlock/passing rules, saved scorecards,
 * and last-activity marker.
 *
 * Non-goals explicitly respected:
 * - No adaptive/AI scheduling (M4).
 * - No invented mastery scores, achievements, or server-verified competency claims (M3).
 * - No analytics/funnel dashboards (M6).
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const BONUS_PREREQS = Object.freeze({
    'mile-hindi-bonus': 'mile-4'
  });

  function getConfig() {
    if (QCoach.config) return QCoach.config;
    if (typeof require === 'function') return require('./config.js');
    return {};
  }

  function getStorageModule() {
    if (QCoach.storage) return QCoach.storage;
    if (typeof require === 'function') return require('./storage.js');
    return null;
  }

  function getRegistry(registryOverride) {
    if (registryOverride) return registryOverride;
    if (QCoach.instruments) return QCoach.instruments;
    if (typeof require === 'function') {
      try { return require('../instruments/index.js').registry; } catch (e) {}
    }
    return null;
  }

  function getLastActivityKey(opts) {
    const st = getStorageModule();
    if (!st) return 'qcoach_u_guest_last_activity_v1';
    return `${st.getActiveUserScopePrefix(opts)}last_activity_v1`;
  }

  function recordLastActivity(activity, opts) {
    const options = opts || {};
    const st = getStorageModule();
    if (!st || !activity || typeof activity !== 'object') return null;
    const instrumentId = activity.instrumentId || st.getActiveInstrumentId(options.storage, options.registry, options.user);
    const payload = {
      type: ['drill', 'song', 'unit', 'placement'].includes(activity.type) ? activity.type : 'drill',
      id: String(activity.id || '').trim(),
      title: String(activity.title || '').trim(),
      unitNum: typeof activity.unitNum === 'number' ? activity.unitNum : null,
      instrumentId,
      completed: Boolean(activity.completed),
      updatedAt: (options.now && typeof options.now === 'function' ? options.now() : new Date().toISOString())
    };
    if (!payload.id) return null;
    const key = getLastActivityKey(Object.assign({}, options, { instrumentId }));
    st.writeJson(key, payload, options.storage);
    return payload;
  }

  function getLastActivity(opts) {
    const options = opts || {};
    const st = getStorageModule();
    if (!st) return null;
    const key = getLastActivityKey(options);
    const raw = st.readJson(key, null, options.storage);
    if (!raw || typeof raw !== 'object' || !raw.id) return null;
    return raw;
  }

  function indexSyllabusDrills(syllabus) {
    const byId = new Map();
    if (!syllabus || !syllabus.drillLibrary || typeof syllabus.drillLibrary !== 'object') return byId;
    for (const paneKey of Object.keys(syllabus.drillLibrary)) {
      const list = syllabus.drillLibrary[paneKey];
      if (!Array.isArray(list)) continue;
      for (const drill of list) {
        if (drill && drill.id) {
          byId.set(drill.id, Object.assign({ paneKey }, drill));
        }
      }
    }
    return byId;
  }

  function orderedGuidedDrills(syllabus) {
    const result = [];
    const byId = indexSyllabusDrills(syllabus);
    if (!syllabus || !Array.isArray(syllabus.guidedUnits)) return result;
    const sortedUnits = [...syllabus.guidedUnits].sort((a, b) => (a.unit || 0) - (b.unit || 0));
    for (const u of sortedUnits) {
      if (!Array.isArray(u.lessonIds)) continue;
      u.lessonIds.forEach((lid, idx) => {
        const drill = byId.get(lid);
        if (drill) {
          result.push({
            unitNum: u.unit,
            unitTitle: u.title || `Unit ${u.unit}`,
            unitBadge: u.badge || `Unit ${u.unit}`,
            stepIndex: idx + 1,
            stepLabel: `Unit ${u.unit} · Lesson ${u.unit}.${idx + 1}`,
            drill
          });
        }
      });
    }
    return result;
  }

  // =========================================================================
  // CANONICAL GUIDED PATH PASSING & UNLOCK RULES (SINGLE SOURCE OF TRUTH)
  // =========================================================================

  function isDrillPassed(drillId, scorecards) {
    if (!drillId || !scorecards || typeof scorecards !== 'object') return false;
    const sc = scorecards[drillId];
    return Boolean(sc && sc.passed === true);
  }

  function isUnitDirectlyCompleted(unit, scorecards) {
    if (!unit) return false;
    if (unit.testOutId && isDrillPassed(unit.testOutId, scorecards)) return true;
    return Array.isArray(unit.lessonIds) && unit.lessonIds.length > 0 &&
      unit.lessonIds.every((id) => isDrillPassed(id, scorecards));
  }

  function getHighestCompletedUnitNum(syllabus, scorecards, verifiedGrade) {
    let highest = 0;
    const vg = Number(verifiedGrade) || 1;
    if (vg > 1) highest = Math.max(highest, vg - 1);
    if (syllabus && Array.isArray(syllabus.guidedUnits)) {
      for (const u of syllabus.guidedUnits) {
        if (isUnitDirectlyCompleted(u, scorecards) && Number(u.unit) > highest) {
          highest = Number(u.unit);
        }
      }
    }
    return highest;
  }

  function isUnitCompleted(unit, syllabus, scorecards, verifiedGrade) {
    if (!unit) return false;
    if (isUnitDirectlyCompleted(unit, scorecards)) return true;
    return Number(unit.unit) <= getHighestCompletedUnitNum(syllabus, scorecards, verifiedGrade);
  }

  function isLessonUnlocked(drillId, syllabus, scorecards, verifiedGrade) {
    if (!drillId) return false;
    if (BONUS_PREREQS[drillId]) {
      return isDrillPassed(BONUS_PREREQS[drillId], scorecards);
    }
    const seq = orderedGuidedDrills(syllabus);
    const idx = seq.findIndex((s) => s.drill.id === drillId);
    if (idx < 0) {
      // Only Warm-Up drills are always unlocked outside the linear Guided Path
      const warmups = (syllabus && syllabus.drillLibrary && Array.isArray(syllabus.drillLibrary.warmup))
        ? syllabus.drillLibrary.warmup
        : [];
      return warmups.some((w) => w && w.id === drillId);
    }
    if (idx === 0) return true;
    if (isDrillPassed(seq[idx].drill.id, scorecards)) return true;
    const units = (syllabus && Array.isArray(syllabus.guidedUnits)) ? syllabus.guidedUnits : [];
    const myUnit = units.find((u) => u.unit === seq[idx].unitNum);
    if (myUnit && isUnitCompleted(myUnit, syllabus, scorecards, verifiedGrade)) return true;
    const prevUnit = units.find((u) => u.unit === seq[idx].unitNum - 1);
    if (myUnit && Array.isArray(myUnit.lessonIds) && myUnit.lessonIds[0] === drillId && prevUnit && isUnitCompleted(prevUnit, syllabus, scorecards, verifiedGrade)) {
      return true;
    }
    return isDrillPassed(seq[idx - 1].drill.id, scorecards);
  }

  function findNextEligibleGuidedStep(syllabus, scorecards, verifiedGrade) {
    const seq = orderedGuidedDrills(syllabus);
    if (seq.length === 0) return null;
    const units = (syllabus && Array.isArray(syllabus.guidedUnits))
      ? [...syllabus.guidedUnits].sort((a, b) => (a.unit || 0) - (b.unit || 0))
      : [];
    const firstActiveUnit = units.find((u) => !isUnitCompleted(u, syllabus, scorecards, verifiedGrade));
    if (!firstActiveUnit) {
      return { allCompleted: true, step: null };
    }
    const unitSteps = seq.filter((s) => s.unitNum === firstActiveUnit.unit);
    const nextUnlockedUnpassed = unitSteps.find((s) => (
      !isDrillPassed(s.drill.id, scorecards) &&
      isLessonUnlocked(s.drill.id, syllabus, scorecards, verifiedGrade)
    ));
    if (nextUnlockedUnpassed) {
      return { allCompleted: false, step: nextUnlockedUnpassed };
    }
    // Fallback within active unit: first unlocked step (never return a locked step)
    const firstUnlocked = unitSteps.find((s) => isLessonUnlocked(s.drill.id, syllabus, scorecards, verifiedGrade));
    return { allCompleted: false, step: firstUnlocked || null };
  }

  /**
   * Single authoritative deterministic next recommended musical activity.
   * Priority rules (strictly rule-based, canonical unlock-enforced):
   * 1. Resume a valid, still-eligible (unlocked & unpassed) interrupted activity for this instrument.
   * 2. For a new learner with zero attempted drills:
   *    - If optional onboarding goal is 'songs' and a song exists -> starter song.
   *    - If optional onboarding goal is 'placement' -> Learn path placement option.
   *    - Otherwise -> first unlocked guided drill in earliest uncompleted unit.
   * 3. For a returning learner: next eligible (unlocked, unpassed) drill in canonical Guided Path order.
   * 4. If all guided syllabus units/drills are passed -> song practice in Songbook.
   * 5. Honest fallback if syllabus is unavailable -> safe Stage entry.
   */
  function computeNextRecommendedAction(params) {
    const p = params || {};
    const instrumentId = p.instrumentId || 'ukulele';
    const syllabus = p.syllabus || null;
    const scorecards = (p.scorecards && typeof p.scorecards === 'object') ? p.scorecards : {};
    const lastActivity = p.lastActivity || null;
    const onboardingState = p.onboardingState || null;
    const songs = Array.isArray(p.songs) ? p.songs : [];
    const verifiedGrade = Number(p.verifiedGrade) || 1;

    const drills = orderedGuidedDrills(syllabus);
    const drillById = indexSyllabusDrills(syllabus);

    // Rule 1: Resume valid, still-eligible (unlocked & not yet passed) interrupted activity
    if (lastActivity && lastActivity.instrumentId === instrumentId && !lastActivity.completed && lastActivity.id) {
      if (lastActivity.type === 'drill' && drillById.has(lastActivity.id)) {
        const isEligible = isLessonUnlocked(lastActivity.id, syllabus, scorecards, verifiedGrade) &&
          !isDrillPassed(lastActivity.id, scorecards);
        if (isEligible) {
          const d = drillById.get(lastActivity.id);
          const seqEntry = drills.find((s) => s.drill.id === d.id) || null;
          const resolvedUnitNum = seqEntry ? seqEntry.unitNum : (typeof lastActivity.unitNum === 'number' ? lastActivity.unitNum : null);
          return {
            ruleEngine: 'deterministic_v1',
            reasonCode: 'resume_interrupted',
            reasonText: 'You started this exercise earlier — pick up right where you left off.',
            ctaLabel: 'Continue Learning',
            actionType: 'drill',
            targetTab: 'stage',
            targetId: d.id,
            title: d.title,
            subtitle: resolvedUnitNum !== null && resolvedUnitNum !== undefined
              ? `Unit ${resolvedUnitNum} · Resume exercise`
              : 'Resume exercise',
            instrumentId,
            unitNum: resolvedUnitNum,
            stepLabel: seqEntry ? seqEntry.stepLabel : 'Resume Exercise',
            drill: d,
            allGuidedCompleted: false
          };
        }
      }
      if (lastActivity.type === 'song') {
        const matchedSong = songs.find((s) => s && (s.id === lastActivity.id || s.title === lastActivity.title));
        if (matchedSong) {
          return {
            ruleEngine: 'deterministic_v1',
            reasonCode: 'resume_interrupted',
            reasonText: 'Resume the song you were practicing.',
            ctaLabel: 'Continue Song',
            actionType: 'song',
            targetTab: 'stage',
            targetId: matchedSong.id || lastActivity.id,
            title: matchedSong.title,
            subtitle: 'Resume song practice',
            instrumentId,
            unitNum: null,
            stepLabel: 'Song Practice',
            drill: null,
            allGuidedCompleted: false
          };
        }
      }
    }

    const attemptedIds = Object.keys(scorecards).filter((k) => {
      const c = scorecards[k];
      return c && (Number(c.attempt_count || 0) > 0 || Number(c.best_score || 0) > 0 || c.passed === true);
    });
    const isNewLearner = attemptedIds.length === 0;
    const nextGuided = findNextEligibleGuidedStep(syllabus, scorecards, verifiedGrade);

    // Rule 2: New learner (honours optional self-reported goal without treating it as verified skill)
    if (isNewLearner) {
      if (onboardingState && onboardingState.optionalGoal === 'songs' && songs.length > 0) {
        const starterSong = songs[0];
        return {
          ruleEngine: 'deterministic_v1',
          reasonCode: 'new_learner_song_start',
          reasonText: 'Start playing a song right away on Stage.',
          ctaLabel: 'Start Learning',
          actionType: 'song',
          targetTab: 'stage',
          targetId: starterSong.id || starterSong.title,
          title: starterSong.title,
          subtitle: 'First song practice',
          instrumentId,
          unitNum: nextGuided && nextGuided.step ? nextGuided.step.unitNum : 1,
          stepLabel: 'Song Practice',
          drill: nextGuided && nextGuided.step ? nextGuided.step.drill : null,
          allGuidedCompleted: false
        };
      }
      if (onboardingState && onboardingState.optionalGoal === 'placement') {
        return {
          ruleEngine: 'deterministic_v1',
          reasonCode: 'new_learner_placement',
          reasonText: 'Try the optional 2-minute check or jump-ahead exam to find your starting unit.',
          ctaLabel: 'Start 2-Min Check',
          actionType: 'tab',
          targetTab: 'learn',
          targetId: 'learn-placement',
          title: 'Find Your Starting Unit',
          subtitle: 'Guided Path & optional jump-ahead checks',
          instrumentId,
          unitNum: nextGuided && nextGuided.step ? nextGuided.step.unitNum : 1,
          stepLabel: 'Optional Placement',
          drill: nextGuided && nextGuided.step ? nextGuided.step.drill : null,
          allGuidedCompleted: false
        };
      }
      if (nextGuided && nextGuided.step) {
        const first = nextGuided.step;
        return {
          ruleEngine: 'deterministic_v1',
          reasonCode: 'new_learner_start',
          reasonText: 'Begin with the first guided exercise in your instrument syllabus.',
          ctaLabel: 'Start Learning',
          actionType: 'drill',
          targetTab: 'stage',
          targetId: first.drill.id,
          title: first.drill.title,
          subtitle: `${first.unitTitle} · First exercise`,
          instrumentId,
          unitNum: first.unitNum,
          stepLabel: first.stepLabel,
          drill: first.drill,
          allGuidedCompleted: false
        };
      }
    }

    // Rule 3: Next eligible (unlocked, unpassed) guided syllabus drill
    if (drills.length > 0) {
      if (nextGuided && !nextGuided.allCompleted && nextGuided.step) {
        const nextItem = nextGuided.step;
        return {
          ruleEngine: 'deterministic_v1',
          reasonCode: 'next_syllabus_activity',
          reasonText: `Next eligible step in ${nextItem.unitTitle}.`,
          ctaLabel: 'Continue Learning',
          actionType: 'drill',
          targetTab: 'stage',
          targetId: nextItem.drill.id,
          title: nextItem.drill.title,
          subtitle: `${nextItem.unitTitle}`,
          instrumentId,
          unitNum: nextItem.unitNum,
          stepLabel: nextItem.stepLabel,
          drill: nextItem.drill,
          allGuidedCompleted: false
        };
      }

      // Rule 4: All guided units/drills passed
      return {
        ruleEngine: 'deterministic_v1',
        reasonCode: 'syllabus_complete_song_practice',
        reasonText: 'You have completed the guided exercises for this instrument. Practice a song in the Songbook.',
        ctaLabel: 'Open Songbook',
        actionType: 'tab',
        targetTab: 'songbook',
        targetId: 'songbook',
        title: 'Practice a Song',
        subtitle: 'Apply your skills across the songbook',
        instrumentId,
        unitNum: null,
        stepLabel: 'Guided Path Complete',
        drill: null,
        allGuidedCompleted: true
      };
    }

    // Rule 5: Syllabus unavailable fallback
    return {
      ruleEngine: 'deterministic_v1',
      reasonCode: 'syllabus_unavailable_fallback',
      reasonText: 'Syllabus data is loading or unavailable. You can still practice on Stage or tune your instrument.',
      ctaLabel: 'Open Stage',
      actionType: 'tab',
      targetTab: 'stage',
      targetId: 'stage',
      title: 'Open Practice Stage',
      subtitle: 'Local chords, tempo, and tuner remain available',
      instrumentId,
      unitNum: null,
      stepLabel: 'Practice Stage',
      drill: null,
      allGuidedCompleted: false
    };
  }

  function buildDashboardViewModel(params) {
    const p = params || {};
    const cfg = getConfig();
    const st = getStorageModule();
    const reg = getRegistry(p.registry);
    const nav = p.navigator || (typeof navigator !== 'undefined' ? navigator : { onLine: true });
    const isOnline = nav.onLine !== false;

    const instrumentId = p.instrumentId || (st ? st.getActiveInstrumentId(p.storage, reg, p.user) : 'ukulele');
    const instMod = reg && typeof reg.get === 'function' ? reg.get(instrumentId) : null;
    const scorecards = p.scorecards || (st ? st.getDrillScorecardsMap({ storage: p.storage, user: p.user, instrumentId }) : {});
    const streak = st ? st.getAccountStreakData({ storage: p.storage, user: p.user }) : { count: 0, lastDate: '' };
    const lastActivity = p.lastActivity !== undefined
      ? p.lastActivity
      : getLastActivity({ storage: p.storage, user: p.user, instrumentId });

    const drills = orderedGuidedDrills(p.syllabus);
    const totalGuidedDrills = drills.length;
    const completedGuidedDrills = drills.filter((item) => scorecards[item.drill.id] && scorecards[item.drill.id].passed === true).length;
    const attemptedCount = Object.keys(scorecards).length;

    const nextAction = computeNextRecommendedAction({
      instrumentId,
      syllabus: p.syllabus,
      scorecards,
      lastActivity,
      onboardingState: p.onboardingState,
      songs: p.songs,
      verifiedGrade: p.verifiedGrade
    });

    const isSignedIn = Boolean(p.user && p.user.id);
    const cloudSyncMod = QCoach.cloudSync || (typeof require === 'function' ? (() => { try { return require('./cloud-sync.js'); } catch (e) { return null; } })() : null);
    const rawSyncStatus = p.syncStatus || (cloudSyncMod ? cloudSyncMod.getSyncStatusSnapshot(p.user, { navigator: nav }) : null);

    let syncState = 'guest_local';
    let syncBadgeLabel = 'Guest (Local)';
    let syncMessage = 'Guest mode — progress is saved locally on this device.';
    let lastSyncedAt = (rawSyncStatus && rawSyncStatus.lastSyncedAt) || null;
    let syncError = (rawSyncStatus && rawSyncStatus.lastError) || null;

    if (!isSignedIn) {
      if (!isOnline) {
        syncState = 'guest_offline';
        syncBadgeLabel = 'Guest (Offline)';
        syncMessage = 'Offline guest mode — locally cached exercises and tuner remain available.';
      }
    } else if (rawSyncStatus && rawSyncStatus.state === 'sync_failed') {
      syncState = 'sync_failed';
      syncBadgeLabel = 'Sync failed';
      syncMessage = `Sync failed${syncError ? `: ${syncError}` : ''}.${lastSyncedAt ? ` Last successful sync: ${lastSyncedAt}.` : ' Local progress is preserved.'}`;
    } else if (!isOnline || (rawSyncStatus && rawSyncStatus.state === 'offline_pending')) {
      syncState = 'offline_pending';
      syncBadgeLabel = 'Offline · pending sync';
      syncMessage = 'Offline — changes saved locally; account sync will resume when online.';
    } else if (rawSyncStatus && rawSyncStatus.state === 'syncing') {
      syncState = 'syncing';
      syncBadgeLabel = 'Syncing...';
      syncMessage = 'Syncing your progress with your account...';
    } else if (rawSyncStatus && rawSyncStatus.state === 'synced' && lastSyncedAt) {
      syncState = 'synced';
      syncBadgeLabel = 'Synced';
      syncMessage = `Synced — last confirmed at ${lastSyncedAt}.`;
    } else {
      syncState = 'sync_available';
      syncBadgeLabel = 'Signed in · sync available';
      syncMessage = 'Signed in · sync available — progress has not been confirmed as synced yet.';
    }

    const supportedIds = (cfg.APP_META && cfg.APP_META.supportedInstruments) || [
      'ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'
    ];
    const instrumentLabel = (instMod && instMod.label) || instrumentId;
    const instrumentOptions = supportedIds.map((id) => {
      const m = reg && typeof reg.get === 'function' ? reg.get(id) : null;
      return {
        id,
        label: (m && m.label) || id,
        shortLabel: (m && m.shortLabel) || id,
        active: id === instrumentId
      };
    });

    return {
      instrument: {
        id: instrumentId,
        label: instrumentLabel,
        contextLabel: `Learning ${instrumentLabel}`,
        subtitle: (instMod && instMod.subtitle) || '',
        icon: (instMod && instMod.icon) || '🎵'
      },
      instrumentOptions,
      learnerState: attemptedCount === 0 && !lastActivity ? 'new_learner' : 'returning_learner',
      isSignedIn,
      isOnline,
      syncState,
      syncBadgeLabel,
      syncMessage,
      lastSyncedAt,
      syncError,
      syllabusStatus: p.syllabus ? 'ready' : 'unavailable',
      progressSnapshot: {
        completedGuidedDrills,
        totalGuidedDrills,
        attemptedDrills: attemptedCount,
        accountStreakDays: streak.count,
        lastPracticeDate: streak.lastDate || null,
        lastActivity: lastActivity || null
      },
      nextAction,
      entitlementSummary: p.entitlementSnapshot || null,
      migrationBanner: p.migrationStatus || null
    };
  }


  function getAssessmentContracts() {
    if (QCoach.assessmentContracts) return QCoach.assessmentContracts;
    if (typeof require === 'function') {
      try { return require('./assessment-contracts.js'); } catch (_) {}
    }
    return null;
  }

  /**
   * QCOACH-CORE-001 (CORE-P0-04A..04D): Disjoint 3-source access model resolver.
   * - currentVerifiedGrade (0..8): attained verified grade established ONLY from
   *   verifiable Phase 1+ current_versioned capstone attempts (/^mile-[1-8]$/).
   * - currentProgressionUnit (1..8): next progression frontier Math.min(8, currentVerifiedGrade + 1).
   * - legacyAccessUnitFloor (0 or 1..8): grandfathered pre-Phase-1 proficiency_v6.verifiedGrade
   *   and directly completed legacy units (isUnitDirectlyCompleted).
   * - placementStartingGrade (1..8 | null): strictly null when placement is null/'not_started'/invalid.
   */
  function resolveAccessModel(params) {
    const p = params || {};
    const contracts = getAssessmentContracts();
    const syllabus = p.syllabus || null;
    const scorecards = (p.scorecards && typeof p.scorecards === 'object') ? p.scorecards : {};
    const attempts = Array.isArray(p.attempts) ? p.attempts : [];
    const proficiency = (p.proficiency && typeof p.proficiency === 'object') ? p.proficiency : {};
    const placement = (p.placement && typeof p.placement === 'object') ? p.placement : null;
    const retiredRubricVersions = p.retiredRubricVersions || null;

    // 1. Positively established Phase 1+ current_versioned capstone grade (0..8)
    let currentVerifiedGrade = 0;
    const verifiedCapstoneGrades = new Set();
    for (let i = 0; i < attempts.length; i++) {
      const a = attempts[i];
      if (!a || typeof a !== 'object') continue;
      const taskId = typeof a.taskId === 'string' ? a.taskId.trim() : '';
      const m = taskId.match(/^mile-([1-8])$/);
      if (!m) continue;
      const g = Number(m[1]);
      if (a.evidenceClass !== 'audio_independent') continue;
      if (!contracts || typeof contracts.deriveTrustedAttemptQualification !== 'function') continue;
      const _r9Qual = contracts.deriveTrustedAttemptQualification(a, { expectedInstrumentId: p.instrumentId || a.instrumentId });
      if (!_r9Qual || _r9Qual.qualifies !== true) continue;
      if (contracts.classifyEvidenceVersion(a, { retiredRubricVersions }) !== contracts.EVIDENCE_VERSION_STATUSES.CURRENT_VERSIONED) continue;
      if (!contracts.meetsConfidenceThreshold(a.confidence, contracts.CONFIDENCE_STATES.MEDIUM)) continue;
      verifiedCapstoneGrades.add(g);
      if (g > currentVerifiedGrade) currentVerifiedGrade = g;
    }

    // Also validate optional verifiedGradeByCapstone index strictly against attempts[] (never trust dangling proofs)
    const currentProgressionUnit = Math.min(8, currentVerifiedGrade + 1);

    // 2. Grandfathered pre-Phase-1 proficiency_v6.verifiedGrade -> strictly legacyAccessUnitFloor
    const rawLegacyVg = Number(proficiency.verifiedGrade !== undefined ? proficiency.verifiedGrade : p.legacyVerifiedGrade);
    const validRawVg = (Number.isFinite(rawLegacyVg) && rawLegacyVg >= 2 && rawLegacyVg <= 8) ? Math.floor(rawLegacyVg) : 0;
    // Exclude any portion already positively verified in Phase 1+
    const grandfatheredGradeFloor = validRawVg > currentProgressionUnit ? validRawVg : (validRawVg >= 2 && currentVerifiedGrade === 0 ? validRawVg : 0);

    // 3. Direct legacy scorecard unit completion (isUnitDirectlyCompleted -> Math.min(8, U + 1))
    let legacyScorecardUnitFloor = 0;
    if (syllabus && Array.isArray(syllabus.guidedUnits)) {
      for (let i = 0; i < syllabus.guidedUnits.length; i++) {
        const u = syllabus.guidedUnits[i];
        const uNum = Number(u && u.unit);
        if (u && Number.isFinite(uNum) && uNum >= 1 && uNum <= 8 && isUnitDirectlyCompleted(u, scorecards)) {
          const nextFloor = Math.min(8, uNum + 1);
          if (nextFloor > legacyScorecardUnitFloor) legacyScorecardUnitFloor = nextFloor;
        }
      }
    }
    const legacyAccessUnitFloor = Math.max(0, grandfatheredGradeFloor, legacyScorecardUnitFloor);

    // 4. Valid placement credit (strictly null when placement is null/'not_started'/invalid)
    let placementStartingGrade = null;
    if (placement) {
      const validStatuses = ['provisional', 'supported', 'needs_recalibration'];
      const pCheck = contracts && typeof contracts.validatePlacementRecord === 'function'
        ? contracts.validatePlacementRecord(placement)
        : { valid: true };
      const sg = Number(placement.startingGrade);
      if (pCheck.valid && validStatuses.includes(placement.placementStatus) && Number.isFinite(sg) && sg >= 1 && sg <= 8) {
        placementStartingGrade = Math.floor(sg);
      }
    }

    const effectiveAccessUnitFloor = Math.max(
      1,
      currentProgressionUnit,
      legacyAccessUnitFloor,
      placementStartingGrade !== null ? placementStartingGrade : 0
    );

    return Object.freeze({
      maxVerifiedCapstoneGrade: currentVerifiedGrade,
      currentVerifiedGrade,
      currentProgressionUnit,
      grandfatheredGradeFloor,
      legacyScorecardUnitFloor,
      legacyAccessUnitFloor,
      placementStartingGrade,
      effectiveAccessUnitFloor
    });
  }

  function findContainingUnitNum(drillId, syllabus) {
    if (!drillId || !syllabus || !Array.isArray(syllabus.guidedUnits)) return null;
    for (let i = 0; i < syllabus.guidedUnits.length; i++) {
      const u = syllabus.guidedUnits[i];
      if (u && Array.isArray(u.lessonIds) && u.lessonIds.includes(drillId)) {
        return Number(u.unit);
      }
    }
    return null;
  }

  /**
   * QCOACH-CORE-001 (CORE-P0-04C & 04D): Single canonical drill-access resolver.
   * Handles unit_floor, legacy_drill_continuity, linear_prereq, bonus_prereq
   * (same_unit / external_unit / standalone_bonus), and locked.
   */
  function resolveDrillAccess(drillId, params) {
    const p = params || {};
    const syllabus = p.syllabus || null;
    const scorecards = (p.scorecards && typeof p.scorecards === 'object') ? p.scorecards : {};
    const bonusMap = (p.bonusPrereqs && typeof p.bonusPrereqs === 'object') ? p.bonusPrereqs : BONUS_PREREQS;
    const model = p.accessModel || resolveAccessModel(p);

    if (!drillId || typeof drillId !== 'string') {
      return Object.freeze({
        drillId: drillId || '',
        containingUnit: null,
        drillAccessEligible: false,
        drillAccessSource: 'locked',
        bonusPrereqScope: null
      });
    }

    const containingUnit = findContainingUnitNum(drillId, syllabus);

    // 1. Bonus prerequisite check (standalone, same_unit, or external_unit)
    if (Object.prototype.hasOwnProperty.call(bonusMap, drillId)) {
      const prereqId = bonusMap[drillId];
      const prereqUnit = findContainingUnitNum(prereqId, syllabus);
      let scope = 'standalone_bonus';
      if (containingUnit !== null) {
        scope = (prereqUnit !== null && prereqUnit === containingUnit) ? 'same_unit' : 'external_unit';
      }
      if (containingUnit !== null && containingUnit <= model.effectiveAccessUnitFloor) {
        return Object.freeze({
          drillId,
          containingUnit,
          drillAccessEligible: true,
          drillAccessSource: 'unit_floor',
          bonusPrereqScope: null
        });
      }
      if (isDrillPassed(prereqId, scorecards)) {
        return Object.freeze({
          drillId,
          containingUnit,
          drillAccessEligible: true,
          drillAccessSource: 'bonus_prereq',
          bonusPrereqScope: scope
        });
      }
      if (isDrillPassed(drillId, scorecards)) {
        return Object.freeze({
          drillId,
          containingUnit,
          drillAccessEligible: true,
          drillAccessSource: 'legacy_drill_continuity',
          bonusPrereqScope: scope
        });
      }
      return Object.freeze({
        drillId,
        containingUnit,
        drillAccessEligible: false,
        drillAccessSource: 'locked',
        bonusPrereqScope: scope
      });
    }

    // 2. Non-guided warm-up drills
    const seq = orderedGuidedDrills(syllabus);
    const idx = seq.findIndex((s) => s.drill.id === drillId);
    if (idx < 0) {
      const warmups = (syllabus && syllabus.drillLibrary && Array.isArray(syllabus.drillLibrary.warmup))
        ? syllabus.drillLibrary.warmup
        : [];
      const isWarmup = warmups.some((w) => w && w.id === drillId);
      return Object.freeze({
        drillId,
        containingUnit: null,
        drillAccessEligible: isWarmup,
        drillAccessSource: isWarmup ? 'unit_floor' : 'locked',
        bonusPrereqScope: null
      });
    }

    const uNum = seq[idx].unitNum;
    if (uNum <= model.effectiveAccessUnitFloor) {
      return Object.freeze({
        drillId,
        containingUnit: uNum,
        drillAccessEligible: true,
        drillAccessSource: 'unit_floor',
        bonusPrereqScope: null
      });
    }
    if (isDrillPassed(drillId, scorecards)) {
      return Object.freeze({
        drillId,
        containingUnit: uNum,
        drillAccessEligible: true,
        drillAccessSource: 'legacy_drill_continuity',
        bonusPrereqScope: null
      });
    }
    if (idx > 0 && isDrillPassed(seq[idx - 1].drill.id, scorecards)) {
      return Object.freeze({
        drillId,
        containingUnit: uNum,
        drillAccessEligible: true,
        drillAccessSource: 'linear_prereq',
        bonusPrereqScope: null
      });
    }
    return Object.freeze({
      drillId,
      containingUnit: uNum,
      drillAccessEligible: false,
      drillAccessSource: 'locked',
      bonusPrereqScope: null
    });
  }

  /**
   * QCOACH-CORE-001 (CORE-P0-04A..04D): Orthogonal 3-axis + partial-access unit state.
   * Canonical K aggregates every launchable child drill in unit.lessonIds from resolveDrillAccess(D).
   */
  function resolveUnitAccessState(unitNum, params) {
    const p = params || {};
    const uNum = Math.max(1, Math.min(8, Math.floor(Number(unitNum) || 1)));
    const syllabus = p.syllabus || null;
    const model = p.accessModel || resolveAccessModel(p);
    const units = (syllabus && Array.isArray(syllabus.guidedUnits)) ? syllabus.guidedUnits : [];
    const unitObj = units.find((u) => Number(u.unit) === uNum) || null;
    const lessonIds = (unitObj && Array.isArray(unitObj.lessonIds)) ? unitObj.lessonIds : [];

    const childStates = lessonIds.map((lid) => resolveDrillAccess(lid, Object.assign({}, p, { accessModel: model })));
    const accessibleDrills = childStates.filter((c) => c.drillAccessEligible === true);
    const K = accessibleDrills.length;
    const N = lessonIds.length;

    const unitAccessEligible = uNum <= model.effectiveAccessUnitFloor;
    const unitPartialAccess = !unitAccessEligible && K > 0;

    let unitAccessSource = 'none';
    if (unitAccessEligible) {
      if (model.currentVerifiedGrade >= 1 && uNum <= model.currentProgressionUnit) {
        unitAccessSource = 'verified_progression';
      } else if (model.legacyAccessUnitFloor > 0 && uNum <= model.legacyAccessUnitFloor) {
        unitAccessSource = 'legacy_access';
      } else if (model.placementStartingGrade !== null && uNum <= model.placementStartingGrade) {
        unitAccessSource = 'placement_access';
      } else if (uNum === 1) {
        unitAccessSource = 'default_onboarding';
      }
    } else if (unitPartialAccess) {
      unitAccessSource = 'child_drill_exception';
    }

    let unitProgressionStatus = 'locked';
    if (uNum <= model.currentVerifiedGrade) {
      unitProgressionStatus = 'verified';
    } else if (unitAccessEligible) {
      unitProgressionStatus = (uNum === model.effectiveAccessUnitFloor) ? 'current' : 'accessible_unverified';
    } else if (unitPartialAccess) {
      unitProgressionStatus = 'partially_accessible';
    }

    return Object.freeze({
      unit: uNum,
      unitAccessEligible,
      unitPartialAccess,
      unitAccessSource,
      unitProgressionStatus,
      accessibleDrillCount: K,
      totalDrillCount: N,
      accessibleDrillIds: Object.freeze(accessibleDrills.map((d) => d.drillId)),
      childDrillStates: Object.freeze(childStates)
    });
  }

  function resolveAllUnitsAccessState(params) {
    const p = params || {};
    const model = p.accessModel || resolveAccessModel(p);
    const out = [];
    for (let u = 1; u <= 8; u++) {
      out.push(resolveUnitAccessState(u, Object.assign({}, p, { accessModel: model })));
    }
    return Object.freeze(out);
  }

  const dashboardModule = Object.freeze({
    BONUS_PREREQS,
    recordLastActivity,
    getLastActivity,
    indexSyllabusDrills,
    orderedGuidedDrills,
    isDrillPassed,
    isUnitDirectlyCompleted,
    getHighestCompletedUnitNum,
    isUnitCompleted,
    isLessonUnlocked,
    resolveAccessModel,
    resolveDrillAccess,
    resolveUnitAccessState,
    resolveAllUnitsAccessState,
    findNextEligibleGuidedStep,
    computeNextRecommendedAction,
    buildDashboardViewModel
  });

  QCoach.dashboard = dashboardModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = dashboardModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
