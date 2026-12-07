/**
 * QCoach Studio — Explicit Guest-to-Account Progress Migration Module (M2 Work Package C)
 *
 * Guarantees:
 * - Explicit allowlisted key inventory (never blindly copies all localStorage keys).
 * - Captures a versioned, content-hashed guest snapshot BEFORE identity scope changes.
 * - Covers ALL SIX instruments: ukulele, guitar, piano, bass, harmonica, harmonium.
 * - Deterministic, idempotent conflict rules (set union / max / freshest date — zero double-counting).
 * - Strict provenance preservation: never upgrades 'client_reported' to 'server_verified' and
 *   never allows 'client_reported' guest data to overwrite 'server_verified' destination scorecards.
 * - Explicit user decision required to merge; declining preserves the guest snapshot for recovery
 *   without blocking sign-in.
 * - Safe retry across refresh, network interruption, and repeated auth callbacks.
 * - Strict guest / account A / account B isolation on sign-out and account switch.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const MIGRATION_SCHEMA_VERSION = 1;
  const ALL_INSTRUMENTS = Object.freeze([
    'ukulele',
    'guitar',
    'piano',
    'bass',
    'harmonica',
    'harmonium'
  ]);

  /**
   * Explicit allowlist of transferable progress keys.
   * Keys NOT listed here (tokens, cached user/role, Supabase config, YouTube API keys,
   * onboarding flags, other users' scoped keys) are NEVER copied.
   */
  const TRANSFERABLE_ALLOWLIST = Object.freeze({
    accountKeys: Object.freeze([
      'qcoach_acct_guest_streak_count',
      'qcoach_acct_guest_streak_last_date',
      'qcoach_active_instrument_v1',
      'qcoach_skill_level',
      'qcoach_group_setlist_v1'
    ]),
    perInstrumentSuffixes: Object.freeze([
      'drill_scorecards_v2',
      'drill_scores_v4',
      'proficiency_v6',
      'chord_history_v1',
      'today_date_v1',
      'today_lessons_v1',
      'chord_rush_best_v1',
      'last_activity_v1',
      'song_progress_v1'
    ]),
    perInstrumentDynamicPrefixes: Object.freeze([
      'daily_plan_'
    ]),
    explicitlyExcludedPatterns: Object.freeze([
      'qcoach_cached_cloud_user_v1',
      'qcoach_cached_cloud_role_v1',
      'qcoach_supabase_config_v1',
      'qcoach_sb_url',
      'qcoach_sb_anon',
      'qcoach_yt_api_key',
      'qcoach_yt_caption_worker_url_v1',
      'qcoach_onboarding_state_v2',
      'qcoach_guest_snapshot_v1',
      'qcoach_guest_migration_v1_'
    ])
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

  function getDateUtils() {
    if (QCoach.dateUtils) return QCoach.dateUtils;
    if (typeof require === 'function') return require('./date-utils.js');
    return null;
  }

  function getStore(storageOverride) {
    if (storageOverride !== undefined) return storageOverride;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (e) {}
    return null;
  }

  function getSnapshotKey() {
    const cfg = getConfig();
    return (cfg.STORAGE_KEYS && cfg.STORAGE_KEYS.guestSnapshot) || 'qcoach_guest_snapshot_v1';
  }

  function getMigrationStatusKey(userId) {
    const cfg = getConfig();
    const prefix = (cfg.STORAGE_KEYS && cfg.STORAGE_KEYS.guestMigrationStatusPrefix) || 'qcoach_guest_migration_v1_';
    return `${prefix}${String(userId || 'unknown')}`;
  }

  function getScopePrefixFor(scopeId, instrumentId) {
    const instSuffix = instrumentId === 'ukulele' ? '' : `${instrumentId}_`;
    return `qcoach_u_${scopeId}_${instSuffix}`;
  }

  function safeParseJson(raw, fallback, warnings, label) {
    if (raw === null || raw === undefined || raw === '') return fallback;
    try {
      const parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (e) {
      if (Array.isArray(warnings)) {
        warnings.push(`Ignored malformed JSON in ${label || 'record'}`);
      }
      return fallback;
    }
  }

  /**
   * Deterministic FNV-1a 64-bit-like hex digest for idempotency IDs (zero crypto dependencies).
   */
  function deterministicHash(str) {
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (c + i);
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return `mig_v1_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
  }

  function canonicalStringify(value) {
    if (value === null || typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return '[' + value.map(canonicalStringify).join(',') + ']';
    const keys = Object.keys(value).sort();
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalStringify(value[k])).join(',') + '}';
  }

  function listStoreKeys(store) {
    if (!store) return [];
    if (typeof store.keys === 'function') {
      return Array.from(store.keys());
    }
    const keys = [];
    if (typeof store.length === 'number' && typeof store.key === 'function') {
      for (let i = 0; i < store.length; i++) {
        const k = store.key(i);
        if (k !== null && k !== undefined) keys.push(k);
      }
      return keys;
    }
    return Object.keys(store);
  }

  function sanitizeScorecard(raw, drillId, warnings) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      if (warnings) warnings.push(`Skipped malformed scorecard for ${drillId}`);
      return null;
    }
    const verification = raw.verification_status === 'server_verified' ? 'server_verified' : 'client_reported';
    return {
      drill_id: String(raw.drill_id || drillId),
      unit_num: Math.max(0, parseInt(raw.unit_num, 10) || 0),
      drill_type: ['drill', 'milestone', 'sight_reading', 'jump_exam'].includes(raw.drill_type) ? raw.drill_type : 'drill',
      best_score: Math.max(0, Math.min(100, Number(raw.best_score) || 0)),
      precision_pct: Math.max(0, Math.min(100, Number(raw.precision_pct) || 0)),
      timing_pct: Math.max(0, Math.min(100, Number(raw.timing_pct) || 0)),
      fluency_pct: Math.max(0, Math.min(100, Number(raw.fluency_pct) || 0)),
      grade_award: typeof raw.grade_award === 'string' && raw.grade_award.trim() ? raw.grade_award.trim() : 'Practice',
      passed: Boolean(raw.passed),
      attempt_count: Math.max(1, parseInt(raw.attempt_count, 10) || 1),
      verification_status: verification,
      first_attempted_at: typeof raw.first_attempted_at === 'string' ? raw.first_attempted_at : null,
      passed_at: typeof raw.passed_at === 'string' ? raw.passed_at : null,
      updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : null
    };
  }

  function sanitizeSongProgressEntry(raw, songNormKey, instrumentId, warnings) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      if (warnings) warnings.push(`Skipped malformed song progress for ${instrumentId}:${songNormKey}`);
      return null;
    }
    return {
      song_norm_key: String(raw.song_norm_key || songNormKey),
      instrument: ALL_INSTRUMENTS.includes(raw.instrument) ? raw.instrument : instrumentId,
      best_listen_score: Math.max(0, Math.min(100, Number(raw.best_listen_score) || 0)),
      stars: Math.max(0, Math.min(3, parseInt(raw.stars, 10) || 0)),
      loops_completed: Math.max(0, parseInt(raw.loops_completed, 10) || 0),
      max_clean_bpm: Math.max(0, parseInt(raw.max_clean_bpm, 10) || 72),
      updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : null
    };
  }

  function readScopedInstrumentData(scopeId, instrumentId, store, warnings) {
    const pfx = getScopePrefixFor(scopeId, instrumentId);
    const rawCards = safeParseJson(store ? store.getItem(pfx + 'drill_scorecards_v2') : null, {}, warnings, `${pfx}drill_scorecards_v2`);
    const scorecards = {};
    if (rawCards && typeof rawCards === 'object' && !Array.isArray(rawCards)) {
      for (const did of Object.keys(rawCards)) {
        const clean = sanitizeScorecard(rawCards[did], did, warnings);
        if (clean) scorecards[did] = clean;
      }
    }

    const rawSongs = safeParseJson(store ? store.getItem(pfx + 'song_progress_v1') : null, {}, warnings, `${pfx}song_progress_v1`);
    const songProgress = {};
    if (rawSongs && typeof rawSongs === 'object' && !Array.isArray(rawSongs)) {
      for (const sk of Object.keys(rawSongs)) {
        const clean = sanitizeSongProgressEntry(rawSongs[sk], sk, instrumentId, warnings);
        if (clean) songProgress[sk] = clean;
      }
    }

    const proficiency = safeParseJson(store ? store.getItem(pfx + 'proficiency_v6') : null, {}, warnings, `${pfx}proficiency_v6`);
    const chordHistory = safeParseJson(store ? store.getItem(pfx + 'chord_history_v1') : null, {}, warnings, `${pfx}chord_history_v1`);
    const lastActivity = safeParseJson(store ? store.getItem(pfx + 'last_activity_v1') : null, null, warnings, `${pfx}last_activity_v1`);
    const todayDate = (store && store.getItem(pfx + 'today_date_v1')) || '';
    const todayLessons = Math.max(0, parseInt((store && store.getItem(pfx + 'today_lessons_v1')) || '0', 10) || 0);
    const chordRushBest = Math.max(0, parseInt((store && store.getItem(pfx + 'chord_rush_best_v1')) || '0', 10) || 0);

    const dailyPlans = {};
    const allKeys = listStoreKeys(store);
    const planPfx = pfx + 'daily_plan_';
    for (const k of allKeys) {
      if (typeof k === 'string' && k.startsWith(planPfx)) {
        const datePart = k.slice(planPfx.length);
        if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
          const planObj = safeParseJson(store.getItem(k), null, warnings, k);
          if (planObj && typeof planObj === 'object' && !Array.isArray(planObj)) {
            dailyPlans[datePart] = planObj;
          }
        }
      }
    }

    return {
      instrument: instrumentId,
      scorecards,
      songProgress,
      proficiency: (proficiency && typeof proficiency === 'object' && !Array.isArray(proficiency)) ? proficiency : {},
      chordHistory: (chordHistory && typeof chordHistory === 'object' && !Array.isArray(chordHistory)) ? chordHistory : {},
      todayDate: typeof todayDate === 'string' ? todayDate : '',
      todayLessons,
      chordRushBest,
      dailyPlans,
      lastActivity: (lastActivity && typeof lastActivity === 'object' && lastActivity.id) ? lastActivity : null
    };
  }

  function summarizeTransferableState(account, instruments) {
    let scorecardCount = 0;
    let passedCount = 0;
    let songCount = 0;
    const activeInstrumentsWithData = [];
    for (const inst of ALL_INSTRUMENTS) {
      const d = instruments[inst];
      if (!d) continue;
      const scIds = Object.keys(d.scorecards || {});
      const sgIds = Object.keys(d.songProgress || {});
      const planDates = Object.keys(d.dailyPlans || {});
      scorecardCount += scIds.length;
      passedCount += scIds.filter((id) => d.scorecards[id] && d.scorecards[id].passed).length;
      songCount += sgIds.length;
      if (scIds.length > 0 || sgIds.length > 0 || planDates.length > 0 || d.chordRushBest > 0 || d.lastActivity) {
        activeInstrumentsWithData.push(inst);
      }
    }
    const streakCount = Number((account && account.streak && account.streak.count) || 0);
    const hasProgress = scorecardCount > 0 || songCount > 0 || streakCount > 0 || activeInstrumentsWithData.length > 0;
    return {
      hasProgress,
      scorecardCount,
      passedCount,
      songCount,
      streakCount,
      instrumentsWithData: activeInstrumentsWithData
    };
  }

  /**
   * Step 1: Capture stable, versioned guest snapshot BEFORE identity scope changes.
   */
  function captureGuestSnapshot(opts) {
    const options = opts || {};
    const store = getStore(options.storage);
    const st = getStorageModule();
    const warnings = [];

    if (st && typeof st.migrateLegacyGlobalStreakOnce === 'function') {
      st.migrateLegacyGlobalStreakOnce(store);
    }

    const streak = st
      ? st.getAccountStreakData({ storage: store, scopeId: 'guest' })
      : {
          count: parseInt((store && store.getItem('qcoach_acct_guest_streak_count')) || '0', 10) || 0,
          lastDate: (store && store.getItem('qcoach_acct_guest_streak_last_date')) || ''
        };

    const activeInstrumentRaw = store && store.getItem('qcoach_active_instrument_v1');
    const activeInstrument = ALL_INSTRUMENTS.includes(activeInstrumentRaw) ? activeInstrumentRaw : null;
    const skillLevelRaw = store && store.getItem('qcoach_skill_level');
    const skillLevel = ['beginner', 'intermediate', 'expert'].includes(skillLevelRaw) ? skillLevelRaw : null;
    const setlist = safeParseJson(store ? store.getItem('qcoach_group_setlist_v1') : null, null, warnings, 'qcoach_group_setlist_v1');

    const account = {
      streak,
      activeInstrument,
      skillLevel,
      setlist: (setlist && typeof setlist === 'object') ? setlist : null
    };

    const instruments = {};
    for (const inst of ALL_INSTRUMENTS) {
      instruments[inst] = readScopedInstrumentData('guest', inst, store, warnings);
    }

    const summary = summarizeTransferableState(account, instruments);
    const canonicalBody = { schemaVersion: MIGRATION_SCHEMA_VERSION, account, instruments };
    const snapshotId = deterministicHash(canonicalStringify(canonicalBody));

    const snapshot = {
      schemaVersion: MIGRATION_SCHEMA_VERSION,
      snapshotId,
      sourceScope: 'guest',
      capturedAt: (options.now && typeof options.now === 'function' ? options.now() : new Date().toISOString()),
      hasProgress: summary.hasProgress,
      summary,
      account,
      instruments,
      warnings
    };

    if (options.persist !== false && store && typeof store.setItem === 'function') {
      try {
        store.setItem(getSnapshotKey(), JSON.stringify(snapshot));
      } catch (e) {
        snapshot.warnings.push('Could not persist guest snapshot to localStorage');
      }
    }

    return snapshot;
  }

  function getSavedGuestSnapshot(opts) {
    const store = getStore(opts && opts.storage);
    if (!store) return null;
    return safeParseJson(store.getItem(getSnapshotKey()), null);
  }

  function readAccountLocalState(userId, opts) {
    const store = getStore(opts && opts.storage);
    const st = getStorageModule();
    const warnings = [];
    const streak = st
      ? st.getAccountStreakData({ storage: store, scopeId: String(userId) })
      : { count: 0, lastDate: '' };
    const instruments = {};
    for (const inst of ALL_INSTRUMENTS) {
      instruments[inst] = readScopedInstrumentData(String(userId), inst, store, warnings);
    }
    const account = {
      streak,
      activeInstrument: null,
      skillLevel: null,
      setlist: null
    };
    const summary = summarizeTransferableState(account, instruments);
    return { account, instruments, summary, warnings };
  }

  // --- Deterministic, Idempotent Conflict-Resolution Helpers ---

  function pickEarliestIso(a, b) {
    if (!a) return b || null;
    if (!b) return a;
    return String(a) <= String(b) ? a : b;
  }

  function pickLatestIso(a, b) {
    if (!a) return b || null;
    if (!b) return a;
    return String(a) >= String(b) ? a : b;
  }

  /**
   * Merge two scorecards for the same (instrument, drill_id).
   * Security invariant:
   * - If destination is 'server_verified', preserve it untouched (client_reported guest
   *   data can NEVER overwrite or downgrade server_verified state).
   * - Guest data is NEVER promoted from 'client_reported' to 'server_verified'.
   * - Uses Math.max for attempt_count (idempotent on retry; never double-counts).
   */
  function mergeSingleScorecard(guestCard, destCard) {
    if (!guestCard) return destCard ? Object.assign({}, destCard) : null;
    if (!destCard) {
      // Never allow guest import to claim server_verified unless already verified
      const copy = Object.assign({}, guestCard);
      if (copy.verification_status !== 'server_verified') {
        copy.verification_status = 'client_reported';
      }
      return copy;
    }

    // Preserve destination server_verified scorecard strictly
    if (destCard.verification_status === 'server_verified') {
      return Object.assign({}, destCard);
    }

    // Both are client_reported (or guest somehow carried verified — never upgrade client_reported)
    const destScore = Number(destCard.best_score || 0);
    const guestScore = Number(guestCard.best_score || 0);
    const useGuestAward = guestScore > destScore;

    return {
      drill_id: destCard.drill_id || guestCard.drill_id,
      unit_num: Math.max(Number(destCard.unit_num || 0), Number(guestCard.unit_num || 0)),
      drill_type: destCard.drill_type || guestCard.drill_type || 'drill',
      best_score: Math.max(destScore, guestScore),
      precision_pct: Math.max(Number(destCard.precision_pct || 0), Number(guestCard.precision_pct || 0)),
      timing_pct: Math.max(Number(destCard.timing_pct || 0), Number(guestCard.timing_pct || 0)),
      fluency_pct: Math.max(Number(destCard.fluency_pct || 0), Number(guestCard.fluency_pct || 0)),
      grade_award: useGuestAward ? (guestCard.grade_award || destCard.grade_award) : (destCard.grade_award || guestCard.grade_award),
      passed: Boolean(destCard.passed || guestCard.passed),
      attempt_count: Math.max(Number(destCard.attempt_count || 1), Number(guestCard.attempt_count || 1)),
      verification_status: 'client_reported',
      first_attempted_at: pickEarliestIso(destCard.first_attempted_at, guestCard.first_attempted_at),
      passed_at: pickEarliestIso(destCard.passed_at, guestCard.passed_at),
      updated_at: pickLatestIso(destCard.updated_at, guestCard.updated_at)
    };
  }

  function mergeSongProgressEntry(guestEntry, destEntry, instrumentId) {
    if (!guestEntry) return destEntry ? Object.assign({}, destEntry) : null;
    if (!destEntry) return Object.assign({}, guestEntry, { instrument: instrumentId });
    return {
      song_norm_key: destEntry.song_norm_key || guestEntry.song_norm_key,
      instrument: instrumentId,
      best_listen_score: Math.max(Number(destEntry.best_listen_score || 0), Number(guestEntry.best_listen_score || 0)),
      stars: Math.max(Number(destEntry.stars || 0), Number(guestEntry.stars || 0)),
      loops_completed: Math.max(Number(destEntry.loops_completed || 0), Number(guestEntry.loops_completed || 0)),
      max_clean_bpm: Math.max(Number(destEntry.max_clean_bpm || 72), Number(guestEntry.max_clean_bpm || 72)),
      updated_at: pickLatestIso(destEntry.updated_at, guestEntry.updated_at)
    };
  }

  function mergeAccountStreak(guestStreak, destStreak) {
    const g = guestStreak || { count: 0, lastDate: '' };
    const d = destStreak || { count: 0, lastDate: '' };
    const gCount = Math.max(0, parseInt(g.count, 10) || 0);
    const dCount = Math.max(0, parseInt(d.count, 10) || 0);
    const gDate = String(g.lastDate || '');
    const dDate = String(d.lastDate || '');

    if (!gDate && !gCount) return { count: dCount, lastDate: dDate };
    if (!dDate && !dCount) return { count: gCount, lastDate: gDate };
    if (dDate === gDate) {
      return { count: Math.max(dCount, gCount), lastDate: dDate };
    }
    // Conservative rule: preserve the fresher calendar date; if counts diverge, never sum.
    if (dDate > gDate) {
      return { count: dCount, lastDate: dDate };
    }
    return { count: gCount, lastDate: gDate };
  }

  function mergeDailyPlans(guestPlans, destPlans) {
    const merged = {};
    const dates = new Set([
      ...Object.keys(destPlans || {}),
      ...Object.keys(guestPlans || {})
    ]);
    for (const dt of dates) {
      const dp = (destPlans && destPlans[dt]) || {};
      const gp = (guestPlans && guestPlans[dt]) || {};
      const blockIds = new Set([...Object.keys(dp), ...Object.keys(gp)]);
      const out = {};
      for (const bid of blockIds) {
        out[bid] = Boolean(dp[bid] || gp[bid]);
      }
      merged[dt] = out;
    }
    return merged;
  }

  function mergeNumericMapMax(guestMap, destMap) {
    const merged = Object.assign({}, destMap || {});
    for (const k of Object.keys(guestMap || {})) {
      const gv = guestMap[k];
      const dv = merged[k];
      if (typeof gv === 'number' && typeof dv === 'number') {
        merged[k] = Math.max(dv, gv);
      } else if (dv === undefined) {
        merged[k] = gv;
      }
    }
    return merged;
  }

  /**
   * Step 2 & 3: Plan a deterministic merge between guestSnapshot and target account state.
   */
  function planGuestToAccountMerge(params) {
    const p = params || {};
    const guestSnapshot = p.guestSnapshot;
    const targetUserId = p.targetUserId ? String(p.targetUserId) : null;
    if (!guestSnapshot || !targetUserId) {
      return { ok: false, error: 'Missing guestSnapshot or targetUserId' };
    }

    const dest = p.accountState || {
      account: { streak: { count: 0, lastDate: '' }, activeInstrument: null, skillLevel: null, setlist: null },
      instruments: {}
    };
    const destSummary = dest.summary || summarizeTransferableState(dest.account || {}, dest.instruments || {});
    const guestSummary = guestSnapshot.summary || summarizeTransferableState(guestSnapshot.account || {}, guestSnapshot.instruments || {});

    if (!guestSummary.hasProgress) {
      return {
        ok: true,
        mode: 'empty_guest',
        requiresUserConfirmation: false,
        targetUserId,
        migrationId: deterministicHash(`${targetUserId}:${guestSnapshot.snapshotId}`),
        explanation: 'No local guest progress was found to transfer.',
        guestSummary,
        destSummary,
        merged: dest,
        conflictCounts: { scorecardsMerged: 0, serverVerifiedPreserved: 0, songsMerged: 0 }
      };
    }

    const mergedInstruments = {};
    let scorecardsMerged = 0;
    let serverVerifiedPreserved = 0;
    let songsMerged = 0;

    for (const inst of ALL_INSTRUMENTS) {
      const gInst = (guestSnapshot.instruments && guestSnapshot.instruments[inst]) || {
        scorecards: {}, songProgress: {}, proficiency: {}, chordHistory: {},
        todayDate: '', todayLessons: 0, chordRushBest: 0, dailyPlans: {}, lastActivity: null
      };
      const dInst = (dest.instruments && dest.instruments[inst]) || {
        scorecards: {}, songProgress: {}, proficiency: {}, chordHistory: {},
        todayDate: '', todayLessons: 0, chordRushBest: 0, dailyPlans: {}, lastActivity: null
      };

      const mergedScorecards = {};
      const allDrillIds = new Set([...Object.keys(dInst.scorecards || {}), ...Object.keys(gInst.scorecards || {})]);
      for (const did of allDrillIds) {
        const dc = dInst.scorecards && dInst.scorecards[did];
        const gc = gInst.scorecards && gInst.scorecards[did];
        if (dc && gc) scorecardsMerged++;
        if (dc && dc.verification_status === 'server_verified') serverVerifiedPreserved++;
        mergedScorecards[did] = mergeSingleScorecard(gc, dc);
      }

      const mergedSongs = {};
      const allSongKeys = new Set([...Object.keys(dInst.songProgress || {}), ...Object.keys(gInst.songProgress || {})]);
      for (const sk of allSongKeys) {
        const ds = dInst.songProgress && dInst.songProgress[sk];
        const gs = gInst.songProgress && gInst.songProgress[sk];
        if (ds && gs) songsMerged++;
        mergedSongs[sk] = mergeSongProgressEntry(gs, ds, inst);
      }

      const fresherTodayDate = dInst.todayDate >= gInst.todayDate ? dInst.todayDate : gInst.todayDate;
      let mergedTodayLessons = 0;
      if (dInst.todayDate && dInst.todayDate === gInst.todayDate) {
        mergedTodayLessons = Math.max(Number(dInst.todayLessons || 0), Number(gInst.todayLessons || 0));
      } else if (fresherTodayDate === dInst.todayDate) {
        mergedTodayLessons = Number(dInst.todayLessons || 0);
      } else {
        mergedTodayLessons = Number(gInst.todayLessons || 0);
      }

      const dActTime = (dInst.lastActivity && dInst.lastActivity.updatedAt) || '';
      const gActTime = (gInst.lastActivity && gInst.lastActivity.updatedAt) || '';
      const mergedLastActivity = dActTime >= gActTime ? (dInst.lastActivity || gInst.lastActivity) : (gInst.lastActivity || dInst.lastActivity);

      mergedInstruments[inst] = {
        instrument: inst,
        scorecards: mergedScorecards,
        songProgress: mergedSongs,
        proficiency: mergeNumericMapMax(gInst.proficiency, dInst.proficiency),
        chordHistory: mergeNumericMapMax(gInst.chordHistory, dInst.chordHistory),
        todayDate: fresherTodayDate,
        todayLessons: mergedTodayLessons,
        chordRushBest: Math.max(Number(dInst.chordRushBest || 0), Number(gInst.chordRushBest || 0)),
        dailyPlans: mergeDailyPlans(gInst.dailyPlans, dInst.dailyPlans),
        lastActivity: mergedLastActivity || null
      };
    }

    const mergedAccount = {
      streak: mergeAccountStreak(guestSnapshot.account && guestSnapshot.account.streak, dest.account && dest.account.streak),
      // Preserve destination account's instrument/preferences if destination already has progress
      activeInstrument: (destSummary.hasProgress && dest.account && dest.account.activeInstrument)
        ? dest.account.activeInstrument
        : ((guestSnapshot.account && guestSnapshot.account.activeInstrument) || (dest.account && dest.account.activeInstrument) || 'ukulele'),
      skillLevel: (destSummary.hasProgress && dest.account && dest.account.skillLevel)
        ? dest.account.skillLevel
        : ((guestSnapshot.account && guestSnapshot.account.skillLevel) || (dest.account && dest.account.skillLevel) || 'beginner'),
      setlist: (dest.account && dest.account.setlist) || (guestSnapshot.account && guestSnapshot.account.setlist) || null
    };

    const mode = destSummary.hasProgress ? 'merge_both' : 'empty_account';
    const explanation = mode === 'empty_account'
      ? `Your account has no saved progress yet. Merging will copy ${guestSummary.scorecardCount} exercise record(s) and ${guestSummary.songCount} song record(s) across ${guestSummary.instrumentsWithData.length || 1} instrument(s) into your account.`
      : `Both this device (guest) and your signed-in account have progress. Merging will combine all six instruments using your highest scores and preserve server-verified records without overwriting stronger account progress.`;

    return {
      ok: true,
      mode,
      requiresUserConfirmation: true,
      targetUserId,
      migrationId: deterministicHash(`${targetUserId}:${guestSnapshot.snapshotId}`),
      explanation,
      guestSummary,
      destSummary,
      merged: {
        account: mergedAccount,
        instruments: mergedInstruments,
        summary: summarizeTransferableState(mergedAccount, mergedInstruments)
      },
      conflictCounts: {
        scorecardsMerged,
        serverVerifiedPreserved,
        songsMerged
      }
    };
  }

  function getMigrationStatus(userId, opts) {
    const store = getStore(opts && opts.storage);
    if (!store || !userId) return null;
    return safeParseJson(store.getItem(getMigrationStatusKey(userId)), null);
  }

  function saveMigrationStatus(userId, record, opts) {
    const store = getStore(opts && opts.storage);
    if (!store || !userId) return false;
    try {
      store.setItem(getMigrationStatusKey(userId), JSON.stringify(record));
      return true;
    } catch (e) {
      return false;
    }
  }

  function writeMergedStateToLocalAccountScope(targetUserId, merged, store) {
    if (!store || !targetUserId || !merged) return;
    const st = getStorageModule();
    if (merged.account && merged.account.streak) {
      if (st && typeof st.setAccountStreakData === 'function') {
        st.setAccountStreakData(merged.account.streak.count, merged.account.streak.lastDate, {
          storage: store,
          scopeId: String(targetUserId)
        });
      } else {
        store.setItem(`qcoach_acct_${targetUserId}_streak_count`, String(merged.account.streak.count || 0));
        if (merged.account.streak.lastDate) {
          store.setItem(`qcoach_acct_${targetUserId}_streak_last_date`, merged.account.streak.lastDate);
        }
      }
    }

    for (const inst of ALL_INSTRUMENTS) {
      const data = merged.instruments && merged.instruments[inst];
      if (!data) continue;
      const pfx = getScopePrefixFor(targetUserId, inst);
      store.setItem(pfx + 'drill_scorecards_v2', JSON.stringify(data.scorecards || {}));
      const scoreMap = {};
      for (const did of Object.keys(data.scorecards || {})) {
        scoreMap[did] = Math.round(Number(data.scorecards[did].best_score || 0));
      }
      store.setItem(pfx + 'drill_scores_v4', JSON.stringify(scoreMap));
      store.setItem(pfx + 'song_progress_v1', JSON.stringify(data.songProgress || {}));
      store.setItem(pfx + 'proficiency_v6', JSON.stringify(data.proficiency || {}));
      store.setItem(pfx + 'chord_history_v1', JSON.stringify(data.chordHistory || {}));
      if (data.todayDate) store.setItem(pfx + 'today_date_v1', data.todayDate);
      store.setItem(pfx + 'today_lessons_v1', String(data.todayLessons || 0));
      store.setItem(pfx + 'chord_rush_best_v1', String(data.chordRushBest || 0));
      if (data.lastActivity) {
        store.setItem(pfx + 'last_activity_v1', JSON.stringify(data.lastActivity));
      }
      for (const dt of Object.keys(data.dailyPlans || {})) {
        store.setItem(pfx + 'daily_plan_' + dt, JSON.stringify(data.dailyPlans[dt]));
      }
    }
  }

  /**
   * Step 4–10: Execute explicit guest-to-account migration with idempotency,
   * retry persistence, and non-blocking decline semantics.
   */
  async function executeGuestMigration(params) {
    const p = params || {};
    const store = getStore(p.storage);
    const targetUserId = p.targetUserId ? String(p.targetUserId) : null;
    const guestSnapshot = p.guestSnapshot || getSavedGuestSnapshot({ storage: store });
    const nowIso = (p.now && typeof p.now === 'function' ? p.now() : new Date().toISOString());

    if (!targetUserId || !guestSnapshot) {
      return { ok: false, status: 'invalid_input', error: 'Missing targetUserId or guestSnapshot' };
    }

    const plan = planGuestToAccountMerge({
      guestSnapshot,
      accountState: p.accountState,
      targetUserId
    });

    if (!plan.ok) {
      return { ok: false, status: 'plan_error', error: plan.error };
    }

    if (plan.mode === 'empty_guest') {
      return { ok: true, status: 'noop_empty_guest', migrationId: plan.migrationId, plan };
    }

    // Idempotency guard: if this exact (userId, migrationId) already completed, return no-op
    const existingStatus = getMigrationStatus(targetUserId, { storage: store });
    if (existingStatus && existingStatus.migrationId === plan.migrationId && existingStatus.status === 'completed') {
      return {
        ok: true,
        status: 'completed',
        alreadyCompleted: true,
        migrationId: plan.migrationId,
        summary: existingStatus.summary
      };
    }

    // Explicit decline: do NOT block auth; keep guest snapshot intact for later recovery
    if (p.userDecision === 'decline') {
      const declinedRecord = {
        schemaVersion: MIGRATION_SCHEMA_VERSION,
        migrationId: plan.migrationId,
        snapshotId: guestSnapshot.snapshotId,
        status: 'declined',
        declinedAt: nowIso,
        guestSnapshotPreserved: true,
        summary: plan.guestSummary
      };
      saveMigrationStatus(targetUserId, declinedRecord, { storage: store });
      return {
        ok: true,
        status: 'declined',
        migrationId: plan.migrationId,
        guestSnapshotPreserved: true,
        record: declinedRecord
      };
    }

    if (p.userDecision !== 'merge') {
      return {
        ok: false,
        status: 'confirmation_required',
        migrationId: plan.migrationId,
        plan
      };
    }

    // Persist in_progress BEFORE remote write so refresh/network failure can safely retry
    const inProgressRecord = {
      schemaVersion: MIGRATION_SCHEMA_VERSION,
      migrationId: plan.migrationId,
      snapshotId: guestSnapshot.snapshotId,
      status: 'in_progress',
      startedAt: (existingStatus && existingStatus.startedAt) || nowIso,
      attempts: ((existingStatus && existingStatus.attempts) || 0) + 1,
      lastAttemptAt: nowIso
    };
    saveMigrationStatus(targetUserId, inProgressRecord, { storage: store });

    // Strict Migration Completion Rule (Blocker A):
    // A remoteWriter MUST be present, MUST execute, and MUST return explicit verified confirmation.
    // Missing writer, missing response, { error }, { ok: false }, verified !== true, or rejection
    // MUST keep migration incomplete (retry_pending) and preserve the guest snapshot.
    if (typeof p.remoteWriter !== 'function') {
      const missingWriterRecord = Object.assign({}, inProgressRecord, {
        status: 'retry_pending',
        lastError: 'Remote persistence writer is required to confirm cloud migration',
        guestSnapshotPreserved: true
      });
      saveMigrationStatus(targetUserId, missingWriterRecord, { storage: store });
      return {
        ok: false,
        status: 'retry_pending',
        retryable: true,
        migrationId: plan.migrationId,
        error: missingWriterRecord.lastError,
        guestSnapshotPreserved: true
      };
    }

    let remoteWriteConfirmation = null;
    try {
      const writeRes = await p.remoteWriter(plan.merged, {
        targetUserId,
        migrationId: plan.migrationId,
        snapshotId: guestSnapshot.snapshotId
      });
      if (!writeRes || typeof writeRes !== 'object') {
        throw new Error('Remote migration writer returned missing confirmation response');
      }
      if (writeRes.error) {
        const errMsg = typeof writeRes.error === 'string'
          ? writeRes.error
          : (writeRes.error.message || 'Backend returned error during migration');
        throw new Error(errMsg);
      }
      if (writeRes.ok !== true || writeRes.verified !== true) {
        throw new Error(writeRes.error || 'Remote migration persistence was not verified');
      }
      remoteWriteConfirmation = writeRes;
    } catch (err) {
      const retryRecord = Object.assign({}, inProgressRecord, {
        status: 'retry_pending',
        lastError: (err && err.message) ? String(err.message).slice(0, 180) : 'Network or remote write error',
        guestSnapshotPreserved: true
      });
      saveMigrationStatus(targetUserId, retryRecord, { storage: store });
      return {
        ok: false,
        status: 'retry_pending',
        retryable: true,
        migrationId: plan.migrationId,
        error: retryRecord.lastError,
        guestSnapshotPreserved: true
      };
    }

    // Remote write confirmed — persist merged state into target account's local scope
    writeMergedStateToLocalAccountScope(targetUserId, plan.merged, store);

    const completedRecord = {
      schemaVersion: MIGRATION_SCHEMA_VERSION,
      migrationId: plan.migrationId,
      snapshotId: guestSnapshot.snapshotId,
      status: 'completed',
      startedAt: inProgressRecord.startedAt,
      completedAt: nowIso,
      attempts: inProgressRecord.attempts,
      conflictCounts: plan.conflictCounts,
      summary: plan.merged.summary
    };
    saveMigrationStatus(targetUserId, completedRecord, { storage: store });

    return {
      ok: true,
      status: 'completed',
      alreadyCompleted: false,
      migrationId: plan.migrationId,
      conflictCounts: plan.conflictCounts,
      merged: plan.merged,
      record: completedRecord
    };
  }

  /**
   * Verify strict isolation between two account scopes (e.g. Account A vs Account B).
   */
  function listKeysForScope(scopeId, store) {
    const keys = listStoreKeys(store);
    const uPfx = `qcoach_u_${scopeId}_`;
    const aPfx = `qcoach_acct_${scopeId}_`;
    return keys.filter((k) => typeof k === 'string' && (k.startsWith(uPfx) || k.startsWith(aPfx)));
  }


  // QCOACH-CORE-001 (Phase 1): Gated guest-to-account assessment_v1 & transfer_v1 allowlist.
  // Strictly disabled by default until approved policy config + explicit user transfer consent exist.
  const ASSESSMENT_TRANSFER_ALLOWLIST = Object.freeze({
    perInstrumentSuffixes: Object.freeze(['assessment_v1']),
    accountKeys: Object.freeze(['qcoach_acct_guest_transfer_v1'])
  });

  function getPolicyConsent() {
    if (QCoach.policyConsent) return QCoach.policyConsent;
    if (typeof require === 'function') {
      try { return require('./policy-consent.js'); } catch (_) {}
    }
    return null;
  }

  function getAssessmentStore() {
    if (QCoach.assessmentStore) return QCoach.assessmentStore;
    if (typeof require === 'function') {
      try { return require('./assessment-store.js'); } catch (_) {}
    }
    return null;
  }

  function getAccountDeletion() {
    if (QCoach.accountDeletion) return QCoach.accountDeletion;
    if (typeof require === 'function') {
      try { return require('./account-deletion.js'); } catch (_) {}
    }
    return null;
  }

  function migrateGuestAssessmentDataIfPermitted(userId, opts) {
    const o = opts || {};
    const uid = typeof userId === 'string' && userId.trim() ? userId.trim() : null;
    if (!uid || uid === 'guest') {
      return { transferred: false, reason: 'authenticated_user_required', instrumentsMerged: [] };
    }
    const delMod = getAccountDeletion();
    if (delMod && typeof delMod.isAccountDeletedInSession === 'function' && delMod.isAccountDeletedInSession(uid)) {
      return { transferred: false, reason: 'target_account_deleted', instrumentsMerged: [] };
    }
    const pc = o.policyConsent || getPolicyConsent();
    if (!pc || typeof pc.isAssessmentTransferPermitted !== 'function') {
      return { transferred: false, reason: 'policy_consent_module_unavailable', instrumentsMerged: [] };
    }
    const gate = pc.isAssessmentTransferPermitted(uid, o);
    if (!gate.permitted) {
      return { transferred: false, reason: gate.reason, instrumentsMerged: [] };
    }
    const store = getStore(o.storage);
    const aStore = o.assessmentStore || getAssessmentStore();
    if (!aStore) {
      return { transferred: false, reason: 'assessment_store_unavailable', instrumentsMerged: [] };
    }

    const instrumentsMerged = [];
    for (let i = 0; i < ALL_INSTRUMENTS.length; i++) {
      const inst = ALL_INSTRUMENTS[i];
      const guestState = aStore.loadInstrumentAssessmentState({ storage: store, scopeId: 'guest', instrumentId: inst });
      const hasGuestData = Boolean(
        guestState.placement ||
        (guestState.attempts && guestState.attempts.length > 0) ||
        Object.keys(guestState.masteryByBundle || {}).length > 0
      );
      if (!hasGuestData) continue;
      const destState = aStore.loadInstrumentAssessmentState({ storage: store, scopeId: uid, instrumentId: inst });
      const merged = aStore.mergeAssessmentStates(destState, guestState);
      if (guestState.placement && merged.placement && guestState.placement.updatedAt === merged.placement.updatedAt) {
        merged.placement.placementStatus = guestState.placement.placementStatus;
      }
      aStore.saveInstrumentAssessmentState(merged, { storage: store, scopeId: uid, instrumentId: inst });
      instrumentsMerged.push(inst);
    }

    const guestTk = aStore.loadTransferableKnowledge({ storage: store, scopeId: 'guest' });
    if (guestTk && Array.isArray(guestTk.establishedConcepts) && guestTk.establishedConcepts.length > 0) {
      const destTk = aStore.loadTransferableKnowledge({ storage: store, scopeId: uid });
      aStore.saveTransferableKnowledge({
        schemaVersion: 1,
        sourceInstruments: Array.from(new Set([].concat(destTk.sourceInstruments || [], guestTk.sourceInstruments || []))),
        establishedConcepts: Array.from(new Set([].concat(destTk.establishedConcepts || [], guestTk.establishedConcepts || []))),
        updatedAt: (o.nowIso) || new Date().toISOString()
      }, { storage: store, scopeId: uid });
    }

    return {
      transferred: true,
      reason: 'transferred_with_explicit_consent',
      instrumentsMerged,
      policyVersion: gate.consent.policyVersion
    };
  }

  const progressMigrationModule = Object.freeze({
    MIGRATION_SCHEMA_VERSION,
    ALL_INSTRUMENTS,
    TRANSFERABLE_ALLOWLIST,
    ASSESSMENT_TRANSFER_ALLOWLIST,
    migrateGuestAssessmentDataIfPermitted,
    deterministicHash,
    captureGuestSnapshot,
    getSavedGuestSnapshot,
    readAccountLocalState,
    mergeSingleScorecard,
    mergeSongProgressEntry,
    mergeAccountStreak,
    mergeDailyPlans,
    planGuestToAccountMerge,
    getMigrationStatus,
    executeGuestMigration,
    listKeysForScope
  });

  QCoach.progressMigration = progressMigrationModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = progressMigrationModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
