/**
 * QCoach Studio — Home Dashboard & Deterministic Next-Action Engine (M2 Work Package B)
 * Computes a clear, transparent, rule-based next musical activity from the selected
 * instrument's syllabus, saved scorecards, and last-activity marker.
 *
 * Non-goals explicitly respected:
 * - No adaptive/AI scheduling (M4).
 * - No invented mastery scores, achievements, or server-verified competency claims (M3).
 * - No analytics/funnel dashboards (M6).
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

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
    const instrumentId = activity.instrumentId || st.getActiveInstrumentId(options.storage, options.registry);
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
      for (const lid of u.lessonIds) {
        const drill = byId.get(lid);
        if (drill) {
          result.push({
            unitNum: u.unit,
            unitTitle: u.title || `Unit ${u.unit}`,
            drill
          });
        }
      }
    }
    return result;
  }

  /**
   * Deterministic next recommended musical activity.
   * Priority rules (strictly rule-based):
   * 1. Resume an interrupted (incomplete) activity for this instrument if still valid.
   * 2. For a new learner with zero attempted drills:
   *    - If optional onboarding goal is 'songs' and a song exists -> starter song.
   *    - If optional onboarding goal is 'placement' -> Learn path placement option.
   *    - Otherwise -> first guided drill in Unit 0 / earliest unit.
   * 3. For a returning learner: first unpassed drill in canonical guided unit order.
   * 4. If all guided syllabus drills are passed -> song practice on Stage/Songbook.
   * 5. Fallback if syllabus is unavailable -> safe Stage or Songbook entry.
   */
  function computeNextRecommendedAction(params) {
    const p = params || {};
    const instrumentId = p.instrumentId || 'ukulele';
    const syllabus = p.syllabus || null;
    const scorecards = (p.scorecards && typeof p.scorecards === 'object') ? p.scorecards : {};
    const lastActivity = p.lastActivity || null;
    const onboardingState = p.onboardingState || null;
    const songs = Array.isArray(p.songs) ? p.songs : [];

    const drills = orderedGuidedDrills(syllabus);
    const drillById = indexSyllabusDrills(syllabus);

    // Rule 1: Resume interrupted activity for this instrument
    if (lastActivity && lastActivity.instrumentId === instrumentId && !lastActivity.completed && lastActivity.id) {
      if (lastActivity.type === 'drill' && drillById.has(lastActivity.id)) {
        const d = drillById.get(lastActivity.id);
        return {
          ruleEngine: 'deterministic_v1',
          reasonCode: 'resume_interrupted',
          reasonText: 'You started this exercise earlier — pick up right where you left off.',
          ctaLabel: 'Continue Learning',
          actionType: 'drill',
          targetTab: 'stage',
          targetId: d.id,
          title: d.title,
          subtitle: lastActivity.unitNum !== null && lastActivity.unitNum !== undefined
            ? `Unit ${lastActivity.unitNum} · Resume exercise`
            : 'Resume exercise',
          instrumentId
        };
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
            instrumentId
          };
        }
      }
    }

    const attemptedIds = Object.keys(scorecards).filter((k) => {
      const c = scorecards[k];
      return c && (Number(c.attempt_count || 0) > 0 || Number(c.best_score || 0) > 0 || c.passed === true);
    });
    const isNewLearner = attemptedIds.length === 0;

    // Rule 2: New learner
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
          instrumentId
        };
      }
      if (onboardingState && onboardingState.optionalGoal === 'placement') {
        return {
          ruleEngine: 'deterministic_v1',
          reasonCode: 'new_learner_placement',
          reasonText: 'Explore the Learn path or try a unit jump-ahead check to find your starting spot.',
          ctaLabel: 'Open Learn Path',
          actionType: 'tab',
          targetTab: 'learn',
          targetId: 'learn-placement',
          title: 'Find Your Starting Unit',
          subtitle: 'Guided Path & optional jump-ahead checks',
          instrumentId
        };
      }
      if (drills.length > 0) {
        const first = drills[0];
        return {
          ruleEngine: 'deterministic_v1',
          reasonCode: 'new_learner_start',
          reasonText: 'Begin with the first warm-up exercise in your instrument syllabus.',
          ctaLabel: 'Start Learning',
          actionType: 'drill',
          targetTab: 'stage',
          targetId: first.drill.id,
          title: first.drill.title,
          subtitle: `${first.unitTitle} · First exercise`,
          instrumentId
        };
      }
    }

    // Rule 3: Next unpassed guided syllabus drill
    if (drills.length > 0) {
      const nextUnpassed = drills.find((item) => {
        const sc = scorecards[item.drill.id];
        return !(sc && sc.passed === true);
      });
      if (nextUnpassed) {
        return {
          ruleEngine: 'deterministic_v1',
          reasonCode: 'next_syllabus_activity',
          reasonText: `Next step in ${nextUnpassed.unitTitle}.`,
          ctaLabel: 'Continue Learning',
          actionType: 'drill',
          targetTab: 'stage',
          targetId: nextUnpassed.drill.id,
          title: nextUnpassed.drill.title,
          subtitle: `${nextUnpassed.unitTitle}`,
          instrumentId
        };
      }

      // Rule 4: All guided drills passed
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
        instrumentId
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
      instrumentId
    };
  }

  function buildDashboardViewModel(params) {
    const p = params || {};
    const cfg = getConfig();
    const st = getStorageModule();
    const reg = getRegistry(p.registry);
    const nav = p.navigator || (typeof navigator !== 'undefined' ? navigator : { onLine: true });
    const isOnline = nav.onLine !== false;

    const instrumentId = p.instrumentId || (st ? st.getActiveInstrumentId(p.storage, reg) : 'ukulele');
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
      songs: p.songs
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
      syncBadgeLabel = 'Offline';
      syncMessage = 'Offline — locally cached content is available; account sync will resume when online.';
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
        label: (instMod && instMod.label) || instrumentId,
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
      quickLinks: [
        { tab: 'learn', label: 'Full Learn Path', description: 'All 8 units, drills & Skill Gym' },
        { tab: 'songbook', label: 'Songbook', description: 'Browse & practice songs' },
        { tab: 'stage', label: 'Practice Stage', description: 'Chords, beat LED & playback' },
        { tab: 'tuner', label: 'Instrument Tuner', description: 'Tune before you play' }
      ],
      entitlementSummary: p.entitlementSnapshot || null,
      migrationBanner: p.migrationStatus || null
    };
  }

  const dashboardModule = Object.freeze({
    recordLastActivity,
    getLastActivity,
    indexSyllabusDrills,
    orderedGuidedDrills,
    computeNextRecommendedAction,
    buildDashboardViewModel
  });

  QCoach.dashboard = dashboardModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = dashboardModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
