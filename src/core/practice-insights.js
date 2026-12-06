/**
 * QCoach Studio — M6.2 Canonical Practice & Retention Insights Engine
 *
 * Pure, read-only, deterministic computation shared by My Progress Overview
 * and Practice views. Derives all metrics strictly from existing authoritative
 * records (M5 qualifying practice events & consistency, M3 assessment attempts,
 * and read-only M5.8 longitudinal status).
 *
 * Hard invariants:
 * - Zero writes to localStorage, zero network calls, zero telemetry emission.
 * - Zero fabricated events, durations, streaks, or trends.
 * - Strict guest-local and signed-in (account, instrument) scope isolation.
 * - Equal support for all six instruments: ukulele, guitar, piano, bass,
 *   harmonica, harmonium.
 * - Does not duplicate M3 mastery, M4 adaptive scheduling, M5 awards, or
 *   M5.8 longitudinal trend classification.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const SUPPORTED_INSTRUMENTS = Object.freeze([
    'ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'
  ]);

  const AUTHORITATIVE_QUALIFYING_EVENT_TYPES = Object.freeze([
    'drill_complete',
    'song_complete',
    'assessment_attempt',
    'plan_block_complete',
    'unit_complete',
    'm3_independent_demo',
    'm3_mastery_confirmed',
    'm3_retention_confirmed'
  ]);

  const EVENT_TYPE_LABELS = Object.freeze({
    drill_complete: 'Lesson / Drill',
    song_complete: 'Song Practice',
    assessment_attempt: 'Assessment',
    plan_block_complete: 'Practice Plan Block',
    unit_complete: 'Unit Completed',
    m3_independent_demo: 'Independent Demo',
    m3_mastery_confirmed: 'Mastery Check',
    m3_retention_confirmed: 'Retention Check'
  });

  const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

  function normalizeInstrumentId(raw) {
    const id = String(raw || '').trim().toLowerCase();
    return SUPPORTED_INSTRUMENTS.includes(id) ? id : 'ukulele';
  }

  function toLocalDateKey(dateInput) {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput || Date.now());
    if (Number.isNaN(d.getTime())) return null;
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function parseDateKeyUtcMs(dateKey) {
    if (typeof dateKey !== 'string' || !DATE_KEY_RE.test(dateKey)) return NaN;
    const parts = dateKey.split('-').map(Number);
    return Date.UTC(parts[0], parts[1] - 1, parts[2]);
  }

  function shiftDateKey(dateKey, deltaDays) {
    const ms = parseDateKeyUtcMs(dateKey);
    if (!Number.isFinite(ms)) return null;
    const shifted = new Date(ms + deltaDays * 86400000);
    const y = shifted.getUTCFullYear();
    const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
    const d = String(shifted.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function diffDateKeys(fromKey, toKey) {
    const a = parseDateKeyUtcMs(fromKey);
    const b = parseDateKeyUtcMs(toKey);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
    return Math.round((b - a) / 86400000);
  }

  function resolveEventLocalDate(ev) {
    if (!ev || typeof ev !== 'object') return null;
    if (typeof ev.localDate === 'string' && DATE_KEY_RE.test(ev.localDate.trim())) {
      return ev.localDate.trim();
    }
    const rawTs = ev.occurredAt || ev.completedAt || ev.timestamp || ev.createdAt;
    if (!rawTs) return null;
    const ms = Date.parse(rawTs);
    if (!Number.isFinite(ms)) return null;
    return toLocalDateKey(new Date(ms));
  }

  function filterAuthoritativeInstrumentEvents(rawEvents, instrumentId, todayKey) {
    const inst = normalizeInstrumentId(instrumentId);
    if (!Array.isArray(rawEvents)) return [];
    const seen = new Set();
    const valid = [];
    for (const ev of rawEvents) {
      if (!ev || typeof ev !== 'object') continue;
      const evType = String(ev.eventType || ev.event_type || '').trim();
      if (!AUTHORITATIVE_QUALIFYING_EVENT_TYPES.includes(evType)) continue;
      const evInst = String(ev.instrumentId || ev.instrument || '').trim().toLowerCase();
      if (evInst !== inst) continue;
      const localDate = resolveEventLocalDate(ev);
      if (!localDate) continue;
      // Ignore future-dated dates beyond today (+1d tolerance for TZ boundary)
      const ageDays = diffDateKeys(localDate, todayKey);
      if (!Number.isFinite(ageDays) || ageDays < -1) continue;

      const dedupKey = ev.clientEventId || `${evType}|${localDate}|${ev.sourceRef || ''}|${ev.occurredAt || ''}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);

      const scoreNum = (ev.score !== undefined && ev.score !== null && Number.isFinite(Number(ev.score)))
        ? Math.max(0, Math.min(100, Math.round(Number(ev.score))))
        : null;

      valid.push({
        eventType: evType,
        label: (ev.meta && ev.meta.songTitle) ? String(ev.meta.songTitle) : (EVENT_TYPE_LABELS[evType] || 'Practice'),
        sourceRef: ev.sourceRef ? String(ev.sourceRef) : '',
        localDate,
        occurredAt: ev.occurredAt || `${localDate}T00:00:00.000Z`,
        score: scoreNum,
        instrumentId: inst
      });
    }
    valid.sort((a, b) => {
      if (a.localDate !== b.localDate) return a.localDate.localeCompare(b.localDate);
      return String(a.occurredAt).localeCompare(String(b.occurredAt));
    });
    return valid;
  }

  function computeStreaksFromSortedDays(sortedDays, todayKey) {
    if (!sortedDays.length) {
      return { currentStreakDays: 0, bestStreakDays: null };
    }
    const daySet = new Set(sortedDays);
    const yesterdayKey = shiftDateKey(todayKey, -1);
    let currentStreakDays = 0;
    if (daySet.has(todayKey) || (yesterdayKey && daySet.has(yesterdayKey))) {
      let cursor = daySet.has(todayKey) ? todayKey : yesterdayKey;
      while (cursor && daySet.has(cursor)) {
        currentStreakDays += 1;
        cursor = shiftDateKey(cursor, -1);
      }
    }
    let run = 1;
    let maxRun = 1;
    for (let i = 1; i < sortedDays.length; i += 1) {
      if (diffDateKeys(sortedDays[i - 1], sortedDays[i]) === 1) {
        run += 1;
      } else {
        run = 1;
      }
      if (run > maxRun) maxRun = run;
    }
    return { currentStreakDays, bestStreakDays: maxRun };
  }

  /**
   * Single canonical computation shared by My Progress Overview and Practice tabs.
   */
  function computePracticeRetentionInsights(params) {
    const p = params || {};
    const instrumentId = normalizeInstrumentId(p.instrumentId);
    const nowDate = p.now instanceof Date ? p.now : (p.now ? new Date(p.now) : new Date());
    const todayKey = (typeof p.todayKey === 'string' && DATE_KEY_RE.test(p.todayKey))
      ? p.todayKey
      : (toLocalDateKey(nowDate) || '2026-12-06');

    const events = filterAuthoritativeInstrumentEvents(p.qualifyingEvents, instrumentId, todayKey);
    const dayCounts = new Map();
    for (const ev of events) {
      dayCounts.set(ev.localDate, (dayCounts.get(ev.localDate) || 0) + 1);
    }
    const sortedDays = Array.from(dayCounts.keys()).sort();
    const totalActiveDays = sortedDays.length;
    const earliestDay = totalActiveDays > 0 ? sortedDays[0] : null;
    const lastPracticedDate = totalActiveDays > 0 ? sortedDays[totalActiveDays - 1] : null;

    let activeDaysLast7 = 0;
    let activeDaysPrev7 = 0;
    let activeDaysLast30 = 0;
    let completedLast7 = 0;
    let completedLast30 = 0;
    const activeWeekBuckets = new Set();

    for (const dk of sortedDays) {
      const age = diffDateKeys(dk, todayKey);
      if (age >= 0 && age < 7) activeDaysLast7 += 1;
      if (age >= 7 && age < 14) activeDaysPrev7 += 1;
      if (age >= 0 && age < 30) activeDaysLast30 += 1;
      if (age >= 0 && age < 28) activeWeekBuckets.add(Math.floor(age / 7));
    }
    for (const ev of events) {
      const age = diffDateKeys(ev.localDate, todayKey);
      if (age >= 0 && age < 7) completedLast7 += 1;
      if (age >= 0 && age < 30) completedLast30 += 1;
    }

    // Reuse authoritative M5 consistency when supplied; otherwise compute identically from sortedDays
    const m5Cons = (p.achievementConsistency && typeof p.achievementConsistency === 'object')
      ? p.achievementConsistency
      : null;
    const derivedStreaks = computeStreaksFromSortedDays(sortedDays, todayKey);
    const hasM5Cons = Boolean(
      m5Cons && (
        Number.isFinite(Number(m5Cons.totalQualifyingDays))
        || Number.isFinite(Number(m5Cons.currentStreakDays))
      )
    );
    const fallbackLearnStreak = Number.isFinite(Number(p.fallbackStreakDays))
      ? Math.max(0, Math.round(Number(p.fallbackStreakDays)))
      : 0;

    const currentStreakDays = hasM5Cons && Number.isFinite(Number(m5Cons.currentStreakDays))
      ? Math.max(0, Math.round(Number(m5Cons.currentStreakDays)))
      : (totalActiveDays > 0 ? derivedStreaks.currentStreakDays : fallbackLearnStreak);

    const bestStreakDays = (hasM5Cons && m5Cons.bestStreakDays !== null && m5Cons.bestStreakDays !== undefined && Number.isFinite(Number(m5Cons.bestStreakDays)))
      ? Math.max(0, Math.round(Number(m5Cons.bestStreakDays)))
      : derivedStreaks.bestStreakDays;

    const qualifyingDaysLast7 = (hasM5Cons && Number.isFinite(Number(m5Cons.qualifyingDaysLast7)) && totalActiveDays === 0)
      ? Math.max(0, Math.round(Number(m5Cons.qualifyingDaysLast7)))
      : activeDaysLast7;
    const qualifyingDaysLast30 = (hasM5Cons && Number.isFinite(Number(m5Cons.qualifyingDaysLast30)) && totalActiveDays === 0)
      ? Math.max(0, Math.round(Number(m5Cons.qualifyingDaysLast30)))
      : activeDaysLast30;
    const totalQualifyingDays = (hasM5Cons && Number.isFinite(Number(m5Cons.totalQualifyingDays)) && totalActiveDays === 0)
      ? Math.max(0, Math.round(Number(m5Cons.totalQualifyingDays)))
      : totalActiveDays;

    // 14-day practice history strip (oldest -> today)
    const last14Days = [];
    for (let offset = 13; offset >= 0; offset -= 1) {
      const dk = shiftDateKey(todayKey, -offset);
      const count = dk ? (dayCounts.get(dk) || 0) : 0;
      last14Days.push({
        localDate: dk,
        shortLabel: dk ? dk.slice(5) : '',
        eventCount: count,
        hasPractice: count > 0
      });
    }

    // Honest retention & recurrence calculations
    const spanDays = earliestDay ? Math.max(0, diffDateKeys(earliestDay, todayKey)) : 0;
    const activeWeeksLast4 = activeWeekBuckets.size;

    const weeklyConsistencyRatePct = totalQualifyingDays > 0
      ? Math.min(100, Math.round((qualifyingDaysLast7 / 7) * 100))
      : null;

    const rolling30DayCadencePct = (totalQualifyingDays >= 3 && spanDays >= 6)
      ? Math.min(100, Math.round((qualifyingDaysLast30 / 30) * 100))
      : null;

    let weeklyHabitCode = 'no_history';
    let weeklyHabitLabel = 'No qualifying practice recorded yet';
    if (totalQualifyingDays > 0) {
      if (qualifyingDaysLast7 >= 3) {
        weeklyHabitCode = 'consistent';
        weeklyHabitLabel = `Steady rhythm (${qualifyingDaysLast7} of 7 days)`;
      } else if (qualifyingDaysLast7 >= 1) {
        weeklyHabitCode = 'active';
        weeklyHabitLabel = `Active this week (${qualifyingDaysLast7} of 7 days)`;
      } else {
        weeklyHabitCode = 'returning';
        weeklyHabitLabel = 'Ready to resume practice';
      }
    }

    const hasRecurrenceHistory = totalActiveDays >= 2 && spanDays >= 7;
    const recurrenceLabel = hasRecurrenceHistory
      ? `${activeWeeksLast4} of 4 recent weeks active`
      : 'Insufficient history (needs 2+ practice days across 7+ days)';

    // Weekly cadence trend gate: requires >= 14 days observable span AND >= 2 active days across the 2 weeks
    const hasComparableCadenceTrend = Boolean(
      earliestDay && spanDays >= 13 && (activeDaysLast7 + activeDaysPrev7) >= 2
    );
    let cadenceTrendStatus = 'insufficient_history';
    let cadenceDeltaDays = null;
    let cadenceTrendLabel = 'Not enough history yet (needs 14+ days of practice history)';
    if (hasComparableCadenceTrend) {
      cadenceDeltaDays = activeDaysLast7 - activeDaysPrev7;
      if (cadenceDeltaDays > 0) {
        cadenceTrendStatus = 'up';
        cadenceTrendLabel = `+${cadenceDeltaDays} more practice day${cadenceDeltaDays === 1 ? '' : 's'} vs prior 7 days`;
      } else if (cadenceDeltaDays < 0) {
        cadenceTrendStatus = 'down';
        cadenceTrendLabel = `${cadenceDeltaDays} fewer practice day${Math.abs(cadenceDeltaDays) === 1 ? '' : 's'} vs prior 7 days`;
      } else {
        cadenceTrendStatus = 'steady';
        cadenceTrendLabel = `Steady cadence (${activeDaysLast7} days/week)`;
      }
    }

    // Read-only M5.8 longitudinal status passthrough (zero duplication)
    const m58Status = (p.longitudinalSnapshot && typeof p.longitudinalSnapshot === 'object')
      ? (p.longitudinalSnapshot.overallStatus || p.longitudinalSnapshot.status || null)
      : null;

    return Object.freeze({
      instrumentId,
      todayKey,
      scope: (p.user && p.user.id) ? 'account' : 'guest_local',
      practiceSummary: Object.freeze({
        currentStreakDays,
        bestStreakDays,
        qualifyingDaysLast7,
        qualifyingDaysLast30,
        totalQualifyingDays,
        completedActivitiesLast7: completedLast7,
        completedActivitiesLast30: completedLast30,
        totalCompletedActivities: events.length,
        lastPracticedDate
      }),
      retentionInsights: Object.freeze({
        weeklyConsistencyRatePct,
        rolling30DayCadencePct,
        weeklyHabitCode,
        weeklyHabitLabel,
        activeWeeksLast4,
        hasRecurrenceHistory,
        recurrenceLabel
      }),
      practiceHistory: Object.freeze({
        hasHistory: events.length > 0,
        last14Days: Object.freeze(last14Days),
        recentItems: Object.freeze(events.slice().reverse().slice(0, 8))
      }),
      trendState: Object.freeze({
        hasComparableCadenceTrend,
        cadenceTrendStatus,
        cadenceDeltaDays,
        cadenceTrendLabel,
        activeDaysLast7,
        activeDaysPrev7,
        m58LongitudinalStatus: m58Status
      })
    });
  }

  const practiceInsightsModule = Object.freeze({
    SUPPORTED_INSTRUMENTS,
    AUTHORITATIVE_QUALIFYING_EVENT_TYPES,
    computePracticeRetentionInsights,
    filterAuthoritativeInstrumentEvents
  });

  QCoach.practiceInsights = practiceInsightsModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = practiceInsightsModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
