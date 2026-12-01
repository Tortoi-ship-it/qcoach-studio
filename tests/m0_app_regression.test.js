#!/usr/bin/env node
/**
 * QCoach Studio M0 — Automated Application Regression Test Suite
 * Extracts and tests the actual inline JavaScript logic from index.html
 * against all M0 acceptance criteria (Practice Plan, Streaks, Local Dates,
 * Account Scoping, Admin Auth Fail-Closed, Moderation Error Handling, and
 * 6-Instrument Preservation).
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const REPO_ROOT = path.resolve(__dirname, '..');
const HTML_PATH = path.join(REPO_ROOT, 'index.html');
const html = fs.readFileSync(HTML_PATH, 'utf8');

// Extract inline <script> blocks (skipping external src scripts)
const scriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
const scripts = [];
let m;
while ((m = scriptRegex.exec(html)) !== null) {
  if (m[1].trim()) scripts.push(m[1]);
}
assert(scripts.length >= 1, 'Expected at least one inline <script> block in index.html');
const mainScript = scripts.reduce((a, b) => (b.length > a.length ? b : a), '');

function extractFunction(source, fnName) {
  const re = new RegExp(`(?:async\\s+)?function\\s+${fnName}\\s*\\(`);
  const match = re.exec(source);
  assert(match, `Could not find function ${fnName} in index.html`);
  const start = match.index;
  let i = source.indexOf('{', start);
  assert(i >= 0, `Could not find opening brace for ${fnName}`);
  let depth = 0;
  let inSingle = false, inDouble = false, inTemplate = false, inLineComment = false, inBlockComment = false;
  for (; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];
    if (inLineComment) { if (ch === '\n') inLineComment = false; continue; }
    if (inBlockComment) { if (ch === '*' && next === '/') { inBlockComment = false; i++; } continue; }
    if (inSingle) { if (ch === '\\') { i++; continue; } if (ch === "'") inSingle = false; continue; }
    if (inDouble) { if (ch === '\\') { i++; continue; } if (ch === '"') inDouble = false; continue; }
    if (inTemplate) { if (ch === '\\') { i++; continue; } if (ch === '`') inTemplate = false; continue; }
    if (ch === '/' && next === '/') { inLineComment = true; i++; continue; }
    if (ch === '/' && next === '*') { inBlockComment = true; i++; continue; }
    if (ch === "'") { inSingle = true; continue; }
    if (ch === '"') { inDouble = true; continue; }
    if (ch === '`') { inTemplate = true; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error(`Unbalanced braces while extracting ${fnName}`);
}

function createStorage() {
  const store = new Map();
  return {
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(String(k), String(v)); },
    removeItem(k) { store.delete(k); },
    clear() { store.clear(); },
    keys() { return Array.from(store.keys()); }
  };
}

function createTestHarness() {
  const localStorage = createStorage();
  const state = { activeDrillMeta: null, pendingPlanContext: null, smartDrillActive: false, songs: [] };
  const toasts = [];
  const launchedDrills = [];
  let weakSpotLaunched = false;
  let planBadgeText = '';
  let planClickHandlers = {};
  let upsertCalls = [];
  let syncCalls = 0;

  const sandbox = {
    console,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    JSON,
    RegExp,
    localStorage,
    navigator: { onLine: true },
    state,
    qcoachCloudUser: null,
    qcoachVerifiedRole: null,
    qcoachVerifiedRoleUserId: null,
    QCOACH_INSTRUMENT_PROFILES: {
      ukulele: { id: 'ukulele', status: 'active' },
      guitar: { id: 'guitar', status: 'active' },
      piano: { id: 'piano', status: 'active' },
      bass: { id: 'bass', status: 'active' },
      harmonica: { id: 'harmonica', status: 'active' },
      harmonium: { id: 'harmonium', status: 'active' }
    },
    QCOACH_GUIDED_UNITS: [
      { unit: 1, lessonIds: ['drill-ch-c', 'drill-ch-am', 'mile-1'], testOutId: 'mile-1' }
    ],
    QCOACH_DRILL_LIBRARY: {
      warmup: [{ id: 'drill-wu-spider', title: '1-2-3-4 Finger Warm-Up' }],
      chords: [{ id: 'drill-ch-c', title: 'C Major Mastery' }],
      songs: [{ id: 'mile-1', title: 'Milestone 1: This Little Light of Mine' }]
    },
    weakChordsMock: [],
    getWeakestChordsList: () => sandbox.weakChordsMock,
    getNextRecommendedGuidedStep: () => ({ unit: 1, item: { id: 'drill-ch-c', title: 'C Major Mastery' } }),
    findDrillById: (id) => {
      const all = [
        { id: 'drill-wu-spider', title: '1-2-3-4 Finger Warm-Up' },
        { id: 'drill-ch-c', title: 'C Major Mastery' },
        { id: 'mile-1', title: 'Milestone 1: This Little Light of Mine' }
      ];
      return all.find(x => x.id === id) || null;
    },
    getPassThresholdForItem: () => 65,
    launchInteractiveDrill: (drill) => {
      sandbox.clearPendingPracticePlanContext();
      launchedDrills.push(drill.id);
    },
    launchWeakSpotAutoDrill: () => {
      weakSpotLaunched = true;
      sandbox.clearPendingPracticePlanContext();
      launchedDrills.push('drill-auto-weakspot');
    },
    upsertDrillScorecardToServer: (card) => { upsertCalls.push(card); },
    syncCloudProgressQuietly: () => { syncCalls++; },
    showToast: (msg, kind) => { toasts.push({ msg, kind }); },
    document: {
      getElementById: (id) => {
        if (id === 'weeklyPlanProgressBadge') {
          return {
            set textContent(v) { planBadgeText = v; },
            get textContent() { return planBadgeText; }
          };
        }
        if (id === 'weeklyPlanBlocks') {
          return {
            innerHTML: '',
            querySelector: (sel) => {
              const km = /data-plan-block="([^"]+)"/.exec(sel);
              if (!km) return null;
              return {
                addEventListener: (ev, fn) => {
                  if (ev === 'click') planClickHandlers[km[1]] = fn;
                }
              };
            }
          };
        }
        return null;
      }
    }
  };

  vm.createContext(sandbox);
  const fnsToLoad = [
    'getActiveInstrument',
    'getLocalDateKey',
    'getPreviousLocalDateKey',
    'getActiveAccountScopeId',
    'getAccountStreakKeys',
    'migrateLegacyGlobalStreakOnce',
    'getAccountStreakData',
    'setAccountStreakData',
    'getDailyPlanStorageKey',
    'setPendingPracticePlanContext',
    'clearPendingPracticePlanContext',
    'completePendingPracticePlanIfMatched',
    'getActiveUserScopePrefix',
    'getDrillScorecardsMap',
    'setDrillScorecardsMap',
    'getDrillScoresMap',
    'saveDrillScore',
    'recordDailyPracticeStreak',
    'renderWeeklyPracticePlan',
    'resetVerifiedAdminState',
    'setVerifiedCloudRole',
    'isCurrentUserAdmin'
  ];

  const bundle = fnsToLoad.map(fn => extractFunction(mainScript, fn)).join('\n\n');
  vm.runInContext(bundle, sandbox);

  return {
    sandbox,
    localStorage,
    state,
    getBadge: () => planBadgeText,
    getPlanClicks: () => planClickHandlers,
    getLaunched: () => launchedDrills,
    getUpsertCalls: () => upsertCalls,
    getSyncCalls: () => syncCalls,
    wasWeakSpotLaunched: () => weakSpotLaunched
  };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

console.log('=== QCoach Studio M0 Application Regression Tests ===');

// 1. Practice Plan Completion Tests
test('Clicking a daily practice plan block does NOT mark it complete', () => {
  const h = createTestHarness();
  h.sandbox.renderWeeklyPracticePlan();
  assert.strictEqual(h.getBadge(), '0 / 3 Blocks Today');
  h.getPlanClicks().warmup();
  h.sandbox.renderWeeklyPracticePlan();
  assert.strictEqual(h.getBadge(), '0 / 3 Blocks Today');
  assert.strictEqual(h.state.pendingPlanContext.blockKey, 'warmup');
  assert.strictEqual(h.state.pendingPlanContext.expectedDrillId, 'drill-wu-spider');
});

test('Abandoning or switching to an unrelated drill does NOT mark the plan block complete', () => {
  const h = createTestHarness();
  h.sandbox.renderWeeklyPracticePlan();
  h.getPlanClicks().warmup();
  // User switches to an unrelated drill
  h.sandbox.launchInteractiveDrill({ id: 'drill-ch-c' });
  assert.strictEqual(h.state.pendingPlanContext, null);
  h.sandbox.saveDrillScore('drill-ch-c', 90, { passed: true });
  h.sandbox.renderWeeklyPracticePlan();
  assert.strictEqual(h.getBadge(), '0 / 3 Blocks Today');
});

test('Completing launched exercise marks ONLY its associated block complete (even if learner does not pass)', () => {
  const h = createTestHarness();
  h.sandbox.renderWeeklyPracticePlan();
  h.getPlanClicks().warmup();
  h.sandbox.saveDrillScore('drill-wu-spider', 45, { passed: false });
  assert.strictEqual(h.getBadge(), '1 / 3 Blocks Today');
  const doneMap = JSON.parse(h.localStorage.getItem(h.sandbox.getDailyPlanStorageKey()));
  assert.deepStrictEqual(doneMap, { warmup: true });
  // Repeating warmup does not inflate badge beyond 1 / 3
  h.getPlanClicks().warmup();
  h.sandbox.saveDrillScore('drill-wu-spider', 80, { passed: true });
  assert.strictEqual(h.getBadge(), '1 / 3 Blocks Today');
});

test('Weak-spot focus block (drill-auto-weakspot) and song milestone complete independently', () => {
  const h = createTestHarness();
  h.sandbox.weakChordsMock = [{ chord: 'F' }, { chord: 'G' }];
  h.sandbox.renderWeeklyPracticePlan();
  h.getPlanClicks().focus();
  assert.strictEqual(h.wasWeakSpotLaunched(), true);
  assert.strictEqual(h.state.pendingPlanContext.expectedDrillId, 'drill-auto-weakspot');
  h.sandbox.saveDrillScore('drill-auto-weakspot', 72, { passed: true });
  assert.strictEqual(h.getBadge(), '1 / 3 Blocks Today');

  h.getPlanClicks().song();
  h.sandbox.saveDrillScore('mile-1', 88, { passed: true });
  assert.strictEqual(h.getBadge(), '2 / 3 Blocks Today');
});

test('Completion on a different instrument or account does NOT complete another plan', () => {
  const h = createTestHarness();
  h.sandbox.qcoachCloudUser = { id: 'user-a', email: 'a@example.com' };
  h.sandbox.renderWeeklyPracticePlan();
  h.getPlanClicks().warmup();
  // Switch instrument to guitar before completion
  h.localStorage.setItem('qcoach_active_instrument_v1', 'guitar');
  h.sandbox.saveDrillScore('drill-wu-spider', 95, { passed: true });
  // Switch back to ukulele and verify warmup is still incomplete
  h.localStorage.setItem('qcoach_active_instrument_v1', 'ukulele');
  h.sandbox.renderWeeklyPracticePlan();
  assert.strictEqual(h.getBadge(), '0 / 3 Blocks Today');
});

// 2. Streak & Local Date Tests
test('Launching a drill without completing does NOT call recordDailyPracticeStreak in index.html', () => {
  const launchSrc = extractFunction(mainScript, 'launchInteractiveDrill');
  assert(!launchSrc.includes('recordDailyPracticeStreak'), 'launchInteractiveDrill must not call recordDailyPracticeStreak()');
});

test('Qualifying completions increment streak once per local day, continue on consecutive days, and reset after a gap', () => {
  const h = createTestHarness();
  h.sandbox.qcoachCloudUser = { id: 'user-a', email: 'a@example.com' };
  assert.strictEqual(h.sandbox.recordDailyPracticeStreak(new Date(2026, 2, 10, 9, 0)), 1);
  // Same day again -> stays 1
  assert.strictEqual(h.sandbox.recordDailyPracticeStreak(new Date(2026, 2, 10, 22, 30)), 1);
  // Next calendar day -> 2
  assert.strictEqual(h.sandbox.recordDailyPracticeStreak(new Date(2026, 2, 11, 8, 0)), 2);
  // Gap of 1 day (skip March 12) -> resets to 1 on March 13
  assert.strictEqual(h.sandbox.recordDailyPracticeStreak(new Date(2026, 2, 13, 8, 0)), 1);
});

test('Separate accounts and guests have isolated streaks; switching all 6 instruments shares the account streak', () => {
  const h = createTestHarness();
  // User A practices on ukulele, then guitar, then piano across 3 consecutive days
  h.sandbox.qcoachCloudUser = { id: 'user-a' };
  h.localStorage.setItem('qcoach_active_instrument_v1', 'ukulele');
  assert.strictEqual(h.sandbox.recordDailyPracticeStreak(new Date(2026, 4, 1, 10, 0)), 1);
  h.localStorage.setItem('qcoach_active_instrument_v1', 'guitar');
  assert.strictEqual(h.sandbox.recordDailyPracticeStreak(new Date(2026, 4, 2, 10, 0)), 2);
  h.localStorage.setItem('qcoach_active_instrument_v1', 'harmonium');
  assert.strictEqual(h.sandbox.recordDailyPracticeStreak(new Date(2026, 4, 3, 10, 0)), 3);

  // User B has a completely separate streak
  h.sandbox.qcoachCloudUser = { id: 'user-b' };
  assert.strictEqual(h.sandbox.getAccountStreakData().count, 0);
  assert.strictEqual(h.sandbox.recordDailyPracticeStreak(new Date(2026, 4, 3, 10, 0)), 1);

  // Guest also has a separate streak
  h.sandbox.qcoachCloudUser = null;
  assert.strictEqual(h.sandbox.getAccountStreakData().count, 0);

  // User A's streak is preserved
  h.sandbox.qcoachCloudUser = { id: 'user-a' };
  assert.strictEqual(h.sandbox.getAccountStreakData().count, 3);
});

test('Legacy global streak migrates once to guest and never leaks into signed-in accounts', () => {
  const h = createTestHarness();
  h.localStorage.setItem('qcoach_streak_count', '9');
  h.localStorage.setItem('qcoach_streak_last_date', '2026-11-30');

  h.sandbox.qcoachCloudUser = { id: 'user-a' };
  assert.strictEqual(h.sandbox.getAccountStreakData().count, 0);
  assert.strictEqual(h.localStorage.getItem('qcoach_streak_count'), null);

  h.sandbox.qcoachCloudUser = null;
  assert.strictEqual(h.sandbox.getAccountStreakData().count, 9);
});

test('Local calendar date helper respects local timezones (America/Los_Angeles vs Asia/Kolkata)', () => {
  const fnCode = extractFunction(mainScript, 'getLocalDateKey') + '\n' + extractFunction(mainScript, 'getPreviousLocalDateKey');
  const script = `${fnCode}\nconst d = new Date('2026-12-01T01:30:00Z'); console.log(getLocalDateKey(d) + '|' + getPreviousLocalDateKey(getLocalDateKey(d)));`;
  const laOut = execFileSync(process.execPath, ['-e', script], { env: { ...process.env, TZ: 'America/Los_Angeles' } }).toString().trim();
  const istOut = execFileSync(process.execPath, ['-e', script], { env: { ...process.env, TZ: 'Asia/Kolkata' } }).toString().trim();
  assert.strictEqual(laOut, '2026-11-30|2026-11-29');
  assert.strictEqual(istOut, '2026-12-01|2026-11-30');
});

// 3. Administrator Hardening Tests
test('Forged localStorage role and former bootstrap email do NOT grant admin access', () => {
  const h = createTestHarness();
  h.localStorage.setItem('qcoach_cached_cloud_role_v1', 'admin');
  h.sandbox.qcoachCloudUser = { id: 'user-a', email: 'joy.tuscano@gmail.com' };
  assert.strictEqual(h.sandbox.isCurrentUserAdmin(), false);
  assert(!mainScript.includes('QCOACH_ADMIN_BOOTSTRAP_EMAILS'), 'Hard-coded admin email list must be removed');
  assert(!mainScript.includes('getCachedCloudRole'), 'getCachedCloudRole must be removed');
});

test('Admin access requires backend-confirmed role + matching user ID + online state; sign-out/switch resets it', () => {
  const h = createTestHarness();
  h.sandbox.qcoachCloudUser = { id: 'admin-1', email: 'admin@example.com' };
  h.sandbox.setVerifiedCloudRole('admin', 'admin-1');
  assert.strictEqual(h.sandbox.isCurrentUserAdmin(), true);

  // Offline fails closed
  h.sandbox.navigator.onLine = false;
  assert.strictEqual(h.sandbox.isCurrentUserAdmin(), false);
  h.sandbox.navigator.onLine = true;
  assert.strictEqual(h.sandbox.isCurrentUserAdmin(), true);

  // Account switch fails closed even before reset
  h.sandbox.qcoachCloudUser = { id: 'user-2', email: 'user2@example.com' };
  assert.strictEqual(h.sandbox.isCurrentUserAdmin(), false);

  // Explicit reset clears volatile role
  h.sandbox.resetVerifiedAdminState();
  h.sandbox.qcoachCloudUser = { id: 'admin-1', email: 'admin@example.com' };
  assert.strictEqual(h.sandbox.isCurrentUserAdmin(), false);
});

test('Server-verified local scorecard is not overwritten by client upsert', () => {
  const h = createTestHarness();
  h.sandbox.qcoachCloudUser = { id: 'user-a' };
  h.sandbox.setDrillScorecardsMap({
    'mile-1': { drill_id: 'mile-1', best_score: 85, verification_status: 'server_verified', passed: true }
  });
  h.sandbox.saveDrillScore('mile-1', 99, { passed: true });
  assert.strictEqual(h.getUpsertCalls().length, 0);
});

test('Admin song approval/rejection checks both Supabase error and affected row count', () => {
  const modSrc = extractFunction(mainScript, 'loadAdminSongRequests');
  assert(modSrc.includes(".select('id, status')"), 'Moderation update must inspect returned rows');
  assert(modSrc.includes('updatedRows.length === 0'), 'Moderation update must fail when 0 rows affected');
  assert(modSrc.includes('Could not approve song'), 'Approval failure toast must be present');
  assert(modSrc.includes('Could not reject song'), 'Rejection failure toast must be present');
});

test('Outdated embedded QCOACH_SUPABASE_SCHEMA_SQL is removed from index.html', () => {
  assert(!mainScript.includes('QCOACH_SUPABASE_SCHEMA_SQL'), 'Outdated embedded SQL constant must be removed');
  assert(!html.includes("lower(display_name) = 'joy.tuscano@gmail.com'"), 'Unsafe auto-admin promotion SQL must not exist in index.html');
});

test('All six instruments remain active in QCOACH_INSTRUMENT_PROFILES and EMBEDDED_ALL_SYLLABI_BACKUP', () => {
  for (const inst of ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium']) {
    assert(mainScript.includes(`id: '${inst}'`), `Missing instrument profile: ${inst}`);
    assert(mainScript.includes(`"${inst}":{"drillLibrary"`), `Missing embedded syllabus for: ${inst}`);
  }
});

console.log(`\nALL ${passed}/${passed} M0 APPLICATION REGRESSION TESTS PASSED!`);
