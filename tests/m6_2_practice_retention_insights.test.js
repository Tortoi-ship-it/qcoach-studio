'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const pi = require(path.join(ROOT, 'src/core/practice-insights.js'));
const secondary = require(path.join(ROOT, 'src/core/secondary-screens.js'));
const achievementStore = require(path.join(ROOT, 'src/core/achievement-store.js'));

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(String(k), String(v)); },
    removeItem: (k) => { map.delete(String(k)); },
    _map: map
  };
}

test('M62-01/M62-02: Empty or non-authoritative events never fabricate streaks, durations, history, or trends', () => {
  const out = pi.computePracticeRetentionInsights({
    instrumentId: 'ukulele',
    user: null,
    todayKey: '2026-12-06',
    qualifyingEvents: [
      { eventType: 'page_view', instrumentId: 'ukulele', localDate: '2026-12-06' },
      { eventType: 'app_open', instrumentId: 'ukulele', localDate: '2026-12-05' },
      { eventType: 'drill_complete', instrumentId: 'guitar', localDate: '2026-12-06' } // wrong instrument
    ]
  });

  assert.strictEqual(out.practiceSummary.currentStreakDays, 0);
  assert.strictEqual(out.practiceSummary.bestStreakDays, null);
  assert.strictEqual(out.practiceSummary.qualifyingDaysLast7, 0);
  assert.strictEqual(out.practiceSummary.qualifyingDaysLast30, 0);
  assert.strictEqual(out.practiceSummary.totalQualifyingDays, 0);
  assert.strictEqual(out.practiceSummary.lastPracticedDate, null);
  assert.strictEqual(out.retentionInsights.weeklyConsistencyRatePct, null);
  assert.strictEqual(out.retentionInsights.rolling30DayCadencePct, null);
  assert.strictEqual(out.retentionInsights.weeklyHabitCode, 'no_history');
  assert.strictEqual(out.retentionInsights.hasRecurrenceHistory, false);
  assert.strictEqual(out.practiceHistory.hasHistory, false);
  assert.strictEqual(out.trendState.hasComparableCadenceTrend, false);
  assert.strictEqual(out.trendState.cadenceTrendStatus, 'insufficient_history');
});

test('M62-03: Overview and Practice tabs in My Progress consume one identical canonical calculation path', () => {
  const events = [
    { clientEventId: 'e1', eventType: 'drill_complete', instrumentId: 'piano', localDate: '2026-11-20', score: 78 },
    { clientEventId: 'e2', eventType: 'song_complete', instrumentId: 'piano', localDate: '2026-11-27', score: 85, meta: { songTitle: 'Amazing Grace' } },
    { clientEventId: 'e3', eventType: 'drill_complete', instrumentId: 'piano', localDate: '2026-12-04', score: 88 },
    { clientEventId: 'e4', eventType: 'assessment_attempt', instrumentId: 'piano', localDate: '2026-12-05', score: 91 },
    { clientEventId: 'e5', eventType: 'drill_complete', instrumentId: 'piano', localDate: '2026-12-06', score: 94 }
  ];
  const vm = secondary.buildMyProgressViewModel({
    instrumentId: 'piano',
    instrumentLabel: 'Piano',
    user: { id: 'acct-1' },
    todayKey: '2026-12-06',
    qualifyingEvents: events
  });

  // Shared numbers in view model
  assert.strictEqual(vm.metrics.streakDays, vm.practice.currentStreakDays);
  assert.strictEqual(vm.practice.currentStreakDays, 3);
  assert.strictEqual(vm.practice.qualifyingDaysLast7, 3);
  assert.strictEqual(vm.practice.qualifyingDaysLast30, 5);
  assert.strictEqual(vm.insights.trendState.hasComparableCadenceTrend, true);
  assert.strictEqual(vm.insights.trendState.cadenceTrendStatus, 'up');

  // Rendered Overview and Practice HTML both display identical canonical 7d/30d, habit, recurrence, and cadence values
  const overviewHtml = secondary.renderMyProgressHtml(vm, 'overview');
  const practiceHtml = secondary.renderMyProgressHtml(vm, 'practice');

  assert(overviewHtml.includes('data-insights-days-7-30="3/5"'), 'Overview displays canonical 3/5 days');
  assert(practiceHtml.includes('data-insights-days-7-30="3/5"'), 'Practice displays identical canonical 3/5 days');
  assert(overviewHtml.includes('data-insights-habit="consistent"'), 'Overview displays canonical habit code');
  assert(practiceHtml.includes('data-insights-habit="consistent"'), 'Practice displays identical habit code');
  assert(overviewHtml.includes('data-insights-cadence-status="up"'), 'Overview displays canonical cadence trend');
  assert(practiceHtml.includes('data-insights-cadence-status="up"'), 'Practice displays identical cadence trend');
});

test('M62-04: Cadence trend stays honestly gated as insufficient_history until 14-day comparable span exists', () => {
  // Only 3 days spanning 4 days (< 14 days) -> trend MUST NOT be claimed
  const shortSpan = pi.computePracticeRetentionInsights({
    instrumentId: 'guitar',
    todayKey: '2026-12-06',
    qualifyingEvents: [
      { clientEventId: 's1', eventType: 'drill_complete', instrumentId: 'guitar', localDate: '2026-12-03', score: 80 },
      { clientEventId: 's2', eventType: 'drill_complete', instrumentId: 'guitar', localDate: '2026-12-05', score: 84 },
      { clientEventId: 's3', eventType: 'drill_complete', instrumentId: 'guitar', localDate: '2026-12-06', score: 86 }
    ]
  });
  assert.strictEqual(shortSpan.practiceSummary.qualifyingDaysLast7, 3);
  assert.strictEqual(shortSpan.trendState.hasComparableCadenceTrend, false);
  assert.strictEqual(shortSpan.trendState.cadenceTrendStatus, 'insufficient_history');
  assert.strictEqual(shortSpan.trendState.cadenceDeltaDays, null);
});

test('M62-05/M62-06: Strict guest-local and signed-in account + instrument isolation using real achievementStore storage', () => {
  const store = createMemoryStorage();
  const userA = { id: 'acct-alpha' };
  const userB = { id: 'acct-beta' };

  // Record Guest Ukulele practice
  achievementStore.recordQualifyingEvent({
    eventType: 'drill_complete', instrumentId: 'ukulele', sourceRef: 'drill-1', score: 82,
    localDate: '2026-12-06', occurredAt: '2026-12-06T08:00:00Z', meta: { passed: true }
  }, { user: null, storage: store, now: new Date('2026-12-06T08:00:00Z') });

  // Record Account A Guitar practice
  achievementStore.recordQualifyingEvent({
    eventType: 'drill_complete', instrumentId: 'guitar', sourceRef: 'drill-g1', score: 90,
    localDate: '2026-12-06', occurredAt: '2026-12-06T09:00:00Z', meta: { passed: true }
  }, { user: userA, storage: store, now: new Date('2026-12-06T09:00:00Z') });

  // Guest Ukulele sees 1 event; Guest Guitar sees 0; Account A Ukulele sees 0; Account A Guitar sees 1; Account B Guitar sees 0
  const guestUke = pi.computePracticeRetentionInsights({
    instrumentId: 'ukulele', user: null, todayKey: '2026-12-06',
    qualifyingEvents: achievementStore.loadAccountQualifyingEvents({ user: null, storage: store })
  });
  const guestGtr = pi.computePracticeRetentionInsights({
    instrumentId: 'guitar', user: null, todayKey: '2026-12-06',
    qualifyingEvents: achievementStore.loadAccountQualifyingEvents({ user: null, storage: store })
  });
  const acctAUke = pi.computePracticeRetentionInsights({
    instrumentId: 'ukulele', user: userA, todayKey: '2026-12-06',
    qualifyingEvents: achievementStore.loadAccountQualifyingEvents({ user: userA, storage: store })
  });
  const acctAGtr = pi.computePracticeRetentionInsights({
    instrumentId: 'guitar', user: userA, todayKey: '2026-12-06',
    qualifyingEvents: achievementStore.loadAccountQualifyingEvents({ user: userA, storage: store })
  });
  const acctBGtr = pi.computePracticeRetentionInsights({
    instrumentId: 'guitar', user: userB, todayKey: '2026-12-06',
    qualifyingEvents: achievementStore.loadAccountQualifyingEvents({ user: userB, storage: store })
  });

  assert.strictEqual(guestUke.scope, 'guest_local');
  assert.strictEqual(guestUke.practiceSummary.totalCompletedActivities, 1);
  assert.strictEqual(guestGtr.practiceSummary.totalCompletedActivities, 0);
  assert.strictEqual(acctAUke.scope, 'account');
  assert.strictEqual(acctAUke.practiceSummary.totalCompletedActivities, 0);
  assert.strictEqual(acctAGtr.practiceSummary.totalCompletedActivities, 1);
  assert.strictEqual(acctBGtr.practiceSummary.totalCompletedActivities, 0);
});

test('M62-07: Equal support verified across all six instruments (Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium)', () => {
  const instruments = ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];
  for (const inst of instruments) {
    const res = pi.computePracticeRetentionInsights({
      instrumentId: inst,
      todayKey: '2026-12-06',
      qualifyingEvents: [
        { clientEventId: `ev_${inst}_1`, eventType: 'drill_complete', instrumentId: inst, localDate: '2026-12-05', score: 81 },
        { clientEventId: `ev_${inst}_2`, eventType: 'song_complete', instrumentId: inst, localDate: '2026-12-06', score: 87 }
      ]
    });
    assert.strictEqual(res.instrumentId, inst);
    assert.strictEqual(res.practiceSummary.currentStreakDays, 2, `${inst} currentStreakDays`);
    assert.strictEqual(res.practiceSummary.qualifyingDaysLast7, 2, `${inst} qualifyingDaysLast7`);
    assert.strictEqual(res.practiceHistory.hasHistory, true, `${inst} hasHistory`);
    assert.strictEqual(res.practiceHistory.last14Days.length, 14, `${inst} 14-day strip`);
  }
});
