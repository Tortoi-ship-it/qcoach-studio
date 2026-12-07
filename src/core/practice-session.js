/**
 * QCoach Studio — Practice-Session Lifecycle Module (M1.2)
 * Encapsulates shared practice-session progression rules:
 * - Pending daily plan context tracking (no premature completion on click).
 * - Completion-only streak increments (local calendar-day arithmetic).
 * - Drill scorecard persistence respecting M0 verification_status ('client_reported'
 *   vs protected 'server_verified').
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  function getDateUtils() {
    if (QCoach.dateUtils) return QCoach.dateUtils;
    if (typeof require === 'function') return require('./date-utils.js');
    return null;
  }

  function getStorageModule() {
    if (QCoach.storage) return QCoach.storage;
    if (typeof require === 'function') return require('./storage.js');
    return null;
  }

  function getContracts() {
    if (QCoach.contracts) return QCoach.contracts;
    if (typeof require === 'function') return require('./contracts.js');
    return null;
  }

  function setPendingPlanContext(targetState, blockKey, expectedDrillId, opts) {
    if (!targetState) return null;
    const options = opts || {};
    const du = getDateUtils();
    const sm = getStorageModule();
    targetState.pendingPlanContext = {
      blockKey: String(blockKey || ''),
      date: options.date || (du ? du.getLocalDateKey() : new Date().toISOString().slice(0, 10)),
      accountScope: options.accountScope || (sm ? sm.getActiveAccountScopeId(options.user) : 'guest'),
      instrument: options.instrument || (sm ? sm.getActiveInstrumentId(options.storage, options.registry, options.user) : 'ukulele'),
      expectedDrillId: expectedDrillId || null
    };
    return targetState.pendingPlanContext;
  }

  function clearPendingPlanContext(targetState) {
    if (targetState) targetState.pendingPlanContext = null;
  }

  function completePendingPlanIfMatched(targetState, completedDrillId, opts) {
    if (!targetState || !targetState.pendingPlanContext || !completedDrillId) return false;
    const options = opts || {};
    const du = getDateUtils();
    const sm = getStorageModule();
    const ctx = targetState.pendingPlanContext;
    const today = options.date || (du ? du.getLocalDateKey() : new Date().toISOString().slice(0, 10));
    const currentAccount = options.accountScope || (sm ? sm.getActiveAccountScopeId(options.user) : 'guest');
    const currentInst = options.instrument || (sm ? sm.getActiveInstrumentId(options.storage, options.registry, options.user) : 'ukulele');

    if (
      ctx.date !== today ||
      ctx.accountScope !== currentAccount ||
      ctx.instrument !== currentInst ||
      ctx.expectedDrillId !== completedDrillId
    ) {
      return false;
    }

    const planKey = sm
      ? sm.getDailyPlanStorageKey(today, { user: options.user, instrumentId: currentInst, storage: options.storage })
      : `qcoach_u_${currentAccount}_${currentInst === 'ukulele' ? '' : currentInst + '_'}daily_plan_${today}`;

    const doneMap = sm ? sm.readJson(planKey, {}, options.storage) : {};
    doneMap[ctx.blockKey] = true;
    if (sm) sm.writeJson(planKey, doneMap, options.storage);
    targetState.pendingPlanContext = null;
    return true;
  }

  function recordDailyPracticeStreak(nowDate, opts) {
    const options = opts || {};
    const du = getDateUtils();
    const sm = getStorageModule();
    if (!du || !sm) return 0;

    const today = du.getLocalDateKey(nowDate);
    const yesterday = du.getPreviousLocalDateKey(today);
    const cur = sm.getAccountStreakData(options);
    let streak = cur.count;
    const last = cur.lastDate;

    if (last === today) {
      return streak;
    }
    if (last === yesterday) {
      streak = Math.max(1, streak + 1);
    } else {
      streak = 1;
    }
    sm.setAccountStreakData(streak, today, options);
    return streak;
  }

  function saveDrillScorecard(drillId, scorePct, meta, opts) {
    if (!drillId) return null;
    const options = opts || {};
    const sm = getStorageModule();
    const contracts = getContracts();
    if (!sm) return null;

    const pct = Math.max(0, Math.min(100, Math.round(Number(scorePct) || 0)));
    const cards = sm.getDrillScorecardsMap(options);
    const prev = cards[drillId] || {};
    const isServerVerified = prev.verification_status === 'server_verified';
    const passThreshold = typeof options.getPassThreshold === 'function'
      ? options.getPassThreshold(drillId)
      : 65;

    const m = meta || {};
    const isAssisted = Boolean(m.assisted === true || m.waitMode === true || m.autoSlowdown === true || m.slowedPlayback === true);
    const passedNow = isAssisted ? false : Boolean(m.passed !== undefined ? m.passed : pct >= passThreshold);

    const updated = {
      drill_id: drillId,
      best_score: Math.max(Number(prev.best_score) || 0, pct),
      last_score: pct,
      attempts: (Number(prev.attempts) || 0) + 1,
      passed: Boolean(prev.passed || passedNow),
      precision_pct: m.precision !== undefined ? Math.round(Number(m.precision) || 0) : (prev.precision_pct || pct),
      timing_pct: m.timing !== undefined ? Math.round(Number(m.timing) || 0) : (prev.timing_pct || pct),
      fluency_pct: m.fluency !== undefined ? Math.round(Number(m.fluency) || 0) : (prev.fluency_pct || pct),
      verification_status: isServerVerified ? 'server_verified' : 'client_reported',
      updated_at: new Date().toISOString()
    };

    if (contracts) {
      const check = contracts.validateScorecard(updated);
      if (!check.valid && QCoach.diagnostics) {
        QCoach.diagnostics.warn('practice-session', 'Scorecard validation warning', check.errors);
      }
    }

    cards[drillId] = updated;
    sm.setDrillScorecardsMap(cards, options);

    // M0 security invariant: client code never upserts over a server_verified scorecard
    if (!isServerVerified && typeof options.onUpsertScorecard === 'function') {
      options.onUpsertScorecard(updated);
    }

    if (options.state) {
      completePendingPlanIfMatched(options.state, drillId, options);
    }

    return updated;
  }

  const practiceSessionModule = Object.freeze({
    setPendingPlanContext,
    clearPendingPlanContext,
    completePendingPlanIfMatched,
    recordDailyPracticeStreak,
    saveDrillScorecard
  });

  QCoach.practiceSession = practiceSessionModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = practiceSessionModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
