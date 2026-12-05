/**
 * QCoach Studio — M5.5.1 R1 Deterministic Corrective Regression Suite
 *
 * Covers R1-T01 through R1-T11 from 04_TEST_AND_ACCEPTANCE_PLAN.md using
 * deferred promises and explicit barriers (zero arbitrary timing sleeps).
 *
 * Evidence classification: Automated unit/mock + VM runtime test.
 * Does NOT constitute live hosted Supabase or physical browser/device verification.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const REPO_ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
const swSource = fs.readFileSync(path.join(REPO_ROOT, 'sw.js'), 'utf8');
const { appearance } = require('../src/core/ui-components.js');

function createDeferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function flushMicrotasks(turns = 6) {
  let p = Promise.resolve();
  for (let i = 0; i < turns; i++) p = p.then(() => {});
  return p;
}

function createMemoryStorage(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    dump() { return Object.fromEntries(map.entries()); }
  };
}

function createFakeDocument() {
  const attrs = {};
  const classes = new Set();
  return {
    attrs,
    classes,
    documentElement: {
      setAttribute(k, v) { attrs[k] = String(v); },
      getAttribute(k) { return attrs[k] || null; },
      classList: {
        toggle(cls, force) {
          if (force === undefined) {
            if (classes.has(cls)) classes.delete(cls);
            else classes.add(cls);
          } else if (force) {
            classes.add(cls);
          } else {
            classes.delete(cls);
          }
        },
        contains(cls) { return classes.has(cls); }
      }
    }
  };
}

function createMatchMedia(initialDark) {
  let prefersDark = !!initialDark;
  const listeners = new Set();
  return {
    matchMedia: (q) => ({
      media: q,
      get matches() { return q.includes('dark') ? prefersDark : !prefersDark; },
      addEventListener(type, fn) { if (type === 'change') listeners.add(fn); },
      removeEventListener(type, fn) { if (type === 'change') listeners.delete(fn); }
    }),
    setPrefersDark(v) {
      prefersDark = !!v;
      listeners.forEach((fn) => fn({ matches: prefersDark }));
    }
  };
}

/**
 * Deterministic barrier-controlled Supabase Auth mock.
 * Every getUser() and updateUser() call can be explicitly held on a deferred barrier.
 */
function createBarrierSupabaseAuth(initialUsers) {
  const usersById = new Map();
  for (const u of (initialUsers || [])) {
    usersById.set(u.id, JSON.parse(JSON.stringify(u)));
  }
  let sessionUid = initialUsers && initialUsers[0] ? initialUsers[0].id : null;
  const updateCalls = [];
  const getUserBarriers = [];
  const updateBarriers = [];
  let inFlightUpdateCount = 0;
  let maxConcurrentUpdates = 0;

  return {
    setSessionUid(uid) { sessionUid = uid; },
    getUserRecord(uid) { return usersById.get(uid) || null; },
    getUpdateCalls() { return updateCalls.slice(); },
    getMaxConcurrentUpdates() { return maxConcurrentUpdates; },
    holdNextGetUser() {
      const d = createDeferred();
      getUserBarriers.push(d);
      return d;
    },
    holdNextUpdate() {
      const d = createDeferred();
      updateBarriers.push(d);
      return d;
    },
    client: {
      auth: {
        async getUser() {
          const capturedUid = sessionUid;
          if (getUserBarriers.length > 0) {
            const b = getUserBarriers.shift();
            await b.promise;
          }
          const u = capturedUid ? usersById.get(capturedUid) : null;
          return { data: { user: u ? JSON.parse(JSON.stringify(u)) : null }, error: null };
        },
        async updateUser(payload) {
          const capturedUid = sessionUid;
          inFlightUpdateCount += 1;
          if (inFlightUpdateCount > maxConcurrentUpdates) {
            maxConcurrentUpdates = inFlightUpdateCount;
          }
          try {
            if (updateBarriers.length > 0) {
              const b = updateBarriers.shift();
              await b.promise;
            }
            const u = capturedUid ? usersById.get(capturedUid) : null;
            if (!u) return { data: { user: null }, error: { message: 'No active session' } };
            const updated = JSON.parse(JSON.stringify(u));
            updated.user_metadata = Object.assign({}, updated.user_metadata || {}, payload.data || {});
            usersById.set(capturedUid, updated);
            updateCalls.push({
              uid: capturedUid,
              themePreference: payload.data && payload.data.qcoach_preferences && payload.data.qcoach_preferences.appearance
                ? payload.data.qcoach_preferences.appearance.themePreference
                : null
            });
            return { data: { user: JSON.parse(JSON.stringify(updated)) }, error: null };
          } finally {
            inFlightUpdateCount -= 1;
          }
        }
      }
    }
  };
}

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

// R1-T01: Same-identity rapid selection (dark -> bright) with held first getUser
test('R1-T01: Same-identity rapid selection (dark -> bright) converges to bright locally and remotely', async () => {
  const storage = createMemoryStorage();
  const doc = createFakeDocument();
  const mm = createMatchMedia(false);
  const sb = createBarrierSupabaseAuth([{ id: 'acct-A', user_metadata: {} }]);

  const ctrl = appearance.createAppearanceController({
    storage, document: doc, matchMedia: mm.matchMedia, supabaseClient: sb.client, attachWindowOnline: false
  });
  ctrl.init();
  await ctrl.handleAuthIdentityChange(sb.getUserRecord('acct-A'), { supabaseClient: sb.client, fetchFreshUser: false });

  // Hold dark's getUser() barrier
  const darkGetUserBarrier = sb.holdNextGetUser();
  const pDark = ctrl.setPreference('dark');
  await flushMicrotasks();

  // Rapidly select bright while dark is still awaiting getUser()
  const pBright = ctrl.setPreference('bright');
  await flushMicrotasks();

  // Release dark's getUser() — dark must see it is superseded BEFORE calling updateUser()
  darkGetUserBarrier.resolve();
  const [resDark, resBright] = await Promise.all([pDark, pBright]);

  assert.strictEqual(resDark.stale, true);
  assert.strictEqual(resDark.superseded, true);
  assert.strictEqual(resBright.ok, true);
  assert.strictEqual(resBright.status, 'synced');

  assert.strictEqual(ctrl.getState().preference, 'bright');
  assert.strictEqual(doc.attrs['data-theme'], 'bright');
  assert.strictEqual(storage.getItem('qcoach_theme_pref_v2:user:acct-A'), 'bright');
  assert.strictEqual(appearance.readAccountPendingSync('acct-A', storage), null);
  assert.strictEqual(sb.getUserRecord('acct-A').user_metadata.qcoach_preferences.appearance.themePreference, 'bright');
  // Dark was dropped before updateUser(), so only bright was written remotely
  assert.deepStrictEqual(sb.getUpdateCalls().map((c) => c.themePreference), ['bright']);
  ctrl.dispose();
});

// R1-T02: Older updateUser resolves after newer intent; pending remains until newer write confirms
test('R1-T02: Older updateUser resolving after newer intent cannot clear pending marker or publish synced', async () => {
  const storage = createMemoryStorage();
  const doc = createFakeDocument();
  const mm = createMatchMedia(false);
  const sb = createBarrierSupabaseAuth([{ id: 'acct-A', user_metadata: {} }]);

  const ctrl = appearance.createAppearanceController({
    storage, document: doc, matchMedia: mm.matchMedia, supabaseClient: sb.client, attachWindowOnline: false
  });
  ctrl.init();
  await ctrl.handleAuthIdentityChange(sb.getUserRecord('acct-A'), { supabaseClient: sb.client, fetchFreshUser: false });

  // Hold dark's updateUser() in flight
  const darkUpdateBarrier = sb.holdNextUpdate();
  const pDark = ctrl.setPreference('dark');
  await flushMicrotasks();

  // While dark's updateUser is in flight, user selects bright; also hold bright's updateUser
  const brightUpdateBarrier = sb.holdNextUpdate();
  const pBright = ctrl.setPreference('bright');
  await flushMicrotasks();

  // Release dark's updateUser first
  darkUpdateBarrier.resolve();
  const resDark = await pDark;
  await flushMicrotasks();

  // Dark completion MUST be marked stale; pending marker MUST still be 'bright'; status MUST NOT be 'synced'
  assert.strictEqual(resDark.stale, true);
  assert.strictEqual(ctrl.getState().preference, 'bright');
  assert.notStrictEqual(ctrl.getState().sync.status, 'synced');
  const pendingMid = appearance.readAccountPendingSync('acct-A', storage);
  assert.ok(pendingMid && pendingMid.preference === 'bright', 'Pending marker must remain bright until bright confirms');
  // Serialized queue guarantees max concurrency === 1
  assert.strictEqual(sb.getMaxConcurrentUpdates(), 1);

  // Now release bright's updateUser -> ONLY bright's success clears pending and publishes synced
  brightUpdateBarrier.resolve();
  const resBright = await pBright;
  assert.strictEqual(resBright.ok, true);
  assert.strictEqual(resBright.status, 'synced');
  assert.strictEqual(ctrl.getState().sync.status, 'synced');
  assert.strictEqual(appearance.readAccountPendingSync('acct-A', storage), null);
  assert.strictEqual(sb.getUserRecord('acct-A').user_metadata.qcoach_preferences.appearance.themePreference, 'bright');
  assert.strictEqual(sb.getMaxConcurrentUpdates(), 1);
  ctrl.dispose();
});

// R1-T03: Three rapid selections (light -> dark -> bright) coalesce obsolete queued intent; retry cannot replay old value
test('R1-T03: Three rapid selections coalesce middle intent (dark skipped) and retry cannot replay obsolete intent', async () => {
  const storage = createMemoryStorage();
  const doc = createFakeDocument();
  const mm = createMatchMedia(false);
  const sb = createBarrierSupabaseAuth([{ id: 'acct-A', user_metadata: {} }]);

  const ctrl = appearance.createAppearanceController({
    storage, document: doc, matchMedia: mm.matchMedia, supabaseClient: sb.client, attachWindowOnline: false
  });
  ctrl.init();
  await ctrl.handleAuthIdentityChange(sb.getUserRecord('acct-A'), { supabaseClient: sb.client, fetchFreshUser: false });

  // Hold light's updateUser
  const lightBarrier = sb.holdNextUpdate();
  const pLight = ctrl.setPreference('light');
  await flushMicrotasks();

  // Rapidly queue dark, then bright before light settles -> dark is coalesced immediately!
  const pDark = ctrl.setPreference('dark');
  const pBright = ctrl.setPreference('bright');
  const resDark = await pDark;
  assert.strictEqual(resDark.stale, true);
  assert.strictEqual(resDark.superseded, true);

  // Release light -> light completes stale, then bright dispatches and commits
  lightBarrier.resolve();
  const [resLight, resBright] = await Promise.all([pLight, pBright]);

  assert.strictEqual(resLight.stale, true);
  assert.strictEqual(resBright.ok, true);
  assert.strictEqual(resBright.status, 'synced');
  assert.strictEqual(sb.getUserRecord('acct-A').user_metadata.qcoach_preferences.appearance.themePreference, 'bright');
  // Middle 'dark' was NEVER dispatched to updateUser
  assert.deepStrictEqual(sb.getUpdateCalls().map((c) => c.themePreference), ['light', 'bright']);

  // Calling retryPendingSync() after convergence is a safe no-op and never replays light/dark
  const retryRes = await ctrl.retryPendingSync();
  assert.strictEqual(retryRes.ok, true);
  assert.strictEqual(retryRes.noop, true);
  assert.strictEqual(sb.getUserRecord('acct-A').user_metadata.qcoach_preferences.appearance.themePreference, 'bright');
  ctrl.dispose();
});

// R1-T04: Account switch during in-flight write isolates Account A from Account B
test('R1-T04: Account switch during in-flight write isolates A from B and preserves A pending marker under A UID', async () => {
  const storage = createMemoryStorage();
  const doc = createFakeDocument();
  const mm = createMatchMedia(false);
  const sb = createBarrierSupabaseAuth([
    { id: 'acct-A', user_metadata: { qcoach_preferences: { appearance: { themePreference: 'light' } } } },
    { id: 'acct-B', user_metadata: { qcoach_preferences: { appearance: { themePreference: 'dark' } } } }
  ]);

  const ctrl = appearance.createAppearanceController({
    storage, document: doc, matchMedia: mm.matchMedia, supabaseClient: sb.client, attachWindowOnline: false
  });
  ctrl.init();
  sb.setSessionUid('acct-A');
  await ctrl.handleAuthIdentityChange(sb.getUserRecord('acct-A'), { supabaseClient: sb.client, fetchFreshUser: false });

  // Start A write to bright and hold updateUser
  const aBarrier = sb.holdNextUpdate();
  const pWriteA = ctrl.setPreference('bright');
  await flushMicrotasks();

  // Switch to Account B while A's write is in flight
  sb.setSessionUid('acct-B');
  await ctrl.handleAuthIdentityChange(sb.getUserRecord('acct-B'), { supabaseClient: sb.client, fetchFreshUser: false });
  assert.strictEqual(ctrl.getState().userId, 'acct-B');
  assert.strictEqual(ctrl.getState().preference, 'dark');

  // Release A's write -> must be discarded as stale and never affect B
  aBarrier.resolve();
  const resA = await pWriteA;
  assert.strictEqual(resA.stale, true);
  assert.strictEqual(ctrl.getState().userId, 'acct-B');
  assert.strictEqual(ctrl.getState().preference, 'dark');
  assert.strictEqual(doc.attrs['data-theme'], 'dark');
  assert.strictEqual(sb.getUserRecord('acct-B').user_metadata.qcoach_preferences.appearance.themePreference, 'dark');
  // A's pending marker remains UID-scoped to acct-A (never leaked to acct-B)
  assert.strictEqual(appearance.readAccountPendingSync('acct-A', storage).preference, 'bright');
  assert.strictEqual(appearance.readAccountPendingSync('acct-B', storage), null);
  ctrl.dispose();
});

// R1-T05: Logout during in-flight write immediately restores guest and discards old completion
test('R1-T05: Logout during in-flight write applies guest immediately and discards old account completion', async () => {
  const storage = createMemoryStorage({ qcoach_theme_pref_v2: 'light' });
  const doc = createFakeDocument();
  const mm = createMatchMedia(false);
  const sb = createBarrierSupabaseAuth([{ id: 'acct-A', user_metadata: {} }]);

  const ctrl = appearance.createAppearanceController({
    storage, document: doc, matchMedia: mm.matchMedia, supabaseClient: sb.client, attachWindowOnline: false
  });
  ctrl.init();
  await ctrl.handleAuthIdentityChange(sb.getUserRecord('acct-A'), { supabaseClient: sb.client, fetchFreshUser: false });

  const barrier = sb.holdNextUpdate();
  const pWrite = ctrl.setPreference('dark');
  await flushMicrotasks();

  // Logout before write resolves
  sb.setSessionUid(null);
  await ctrl.handleAuthIdentityChange(null);
  assert.strictEqual(ctrl.getState().identityStatus, 'guest');
  assert.strictEqual(ctrl.getState().preference, 'light');
  assert.strictEqual(doc.attrs['data-theme'], 'light');

  barrier.resolve();
  const res = await pWrite;
  assert.strictEqual(res.stale, true);
  assert.strictEqual(ctrl.getState().identityStatus, 'guest');
  assert.strictEqual(ctrl.getState().preference, 'light');
  assert.strictEqual(doc.attrs['data-theme'], 'light');
  ctrl.dispose();
});

// R1-T06: Cached account first paint survives head bootstrap + controller init without guest flash
test('R1-T06: Cached account first paint preserves UID bright theme through head bootstrap, init(), and confirmation', async () => {
  const storage = createMemoryStorage({
    qcoach_theme_pref_v2: 'light', // Guest preference is light
    qcoach_cached_cloud_user_v1: JSON.stringify({ id: 'acct-A' }),
    'qcoach_theme_pref_v2:user:acct-A': 'bright'
  });
  const doc = createFakeDocument();
  const mm = createMatchMedia(false);

  // Step 1: Execute real <head> zero-flash bootstrap script from index.html
  const m = html.match(/<script>\s*\/\* M5\.5\.1 Zero-Flash Synchronous Theme Bootstrap[\s\S]*?<\/script>/);
  assert(m, 'Zero-flash bootstrap script missing');
  const headCode = m[0].replace(/^<script>/, '').replace(/<\/script>$/, '');
  vm.runInNewContext(headCode, {
    localStorage: storage, document: doc, window: { matchMedia: mm.matchMedia }, matchMedia: mm.matchMedia, JSON, String
  });
  assert.strictEqual(doc.attrs['data-theme'], 'bright');
  assert.strictEqual(doc.attrs['data-theme-pref'], 'bright');

  // Step 2: Execute controller.init() — MUST NOT flash guest 'light'!
  const seenThemes = [doc.attrs['data-theme']];
  const ctrl = appearance.createAppearanceController({
    storage, document: doc, matchMedia: mm.matchMedia, attachWindowOnline: false
  });
  ctrl.subscribe((s) => seenThemes.push(s.resolvedTheme));
  const initSnap = ctrl.init();

  assert.strictEqual(initSnap.identityStatus, 'provisional_cached');
  assert.strictEqual(initSnap.isSignedIn, false); // Hint is NOT auth authority
  assert.strictEqual(initSnap.preference, 'bright');
  assert.strictEqual(initSnap.resolvedTheme, 'bright');
  assert.notStrictEqual(initSnap.sync.status, 'synced');
  assert.strictEqual(doc.attrs['data-theme'], 'bright');

  // Step 3: Auth confirms Account A
  const sb = createBarrierSupabaseAuth([
    { id: 'acct-A', user_metadata: { qcoach_preferences: { appearance: { themePreference: 'bright' } } } }
  ]);
  await ctrl.handleAuthIdentityChange(sb.getUserRecord('acct-A'), { supabaseClient: sb.client });
  assert.strictEqual(ctrl.getState().identityStatus, 'confirmed_account');
  assert.strictEqual(ctrl.getState().sync.status, 'synced');
  assert.strictEqual(ctrl.getState().preference, 'bright');
  // Guest 'light' was NEVER flashed at any step!
  assert.strictEqual(seenThemes.includes('light'), false, `Guest theme flashed during startup: ${JSON.stringify(seenThemes)}`);
  ctrl.dispose();
});

// R1-T07: Cached UID mismatch (hint A, confirmed B) immediately switches to B and never retains A
test('R1-T07: Cached UID mismatch (hint A, confirmed B) switches immediately to B preference', async () => {
  const storage = createMemoryStorage({
    qcoach_cached_cloud_user_v1: JSON.stringify({ id: 'acct-A' }),
    'qcoach_theme_pref_v2:user:acct-A': 'bright'
  });
  const doc = createFakeDocument();
  const mm = createMatchMedia(false);
  const sb = createBarrierSupabaseAuth([
    { id: 'acct-B', user_metadata: { qcoach_preferences: { appearance: { themePreference: 'dark' } } } }
  ]);

  const ctrl = appearance.createAppearanceController({
    storage, document: doc, matchMedia: mm.matchMedia, supabaseClient: sb.client, attachWindowOnline: false
  });
  ctrl.init();
  assert.strictEqual(ctrl.getState().identityStatus, 'provisional_cached');
  assert.strictEqual(ctrl.getState().preference, 'bright');

  // Auth confirms Account B instead of hinted Account A
  await ctrl.handleAuthIdentityChange(sb.getUserRecord('acct-B'), { supabaseClient: sb.client });
  assert.strictEqual(ctrl.getState().identityStatus, 'confirmed_account');
  assert.strictEqual(ctrl.getState().userId, 'acct-B');
  assert.strictEqual(ctrl.getState().preference, 'dark');
  assert.strictEqual(doc.attrs['data-theme'], 'dark');
  ctrl.dispose();
});

// R1-T08: Cached session with auth unavailable retains provisional cache (not synced), then logout applies guest
test('R1-T08: Cached session offline/unavailable retains provisional cache (not synced); confirmed logout applies guest', async () => {
  const storage = createMemoryStorage({
    qcoach_theme_pref_v2: 'light',
    qcoach_cached_cloud_user_v1: JSON.stringify({ id: 'acct-A' }),
    'qcoach_theme_pref_v2:user:acct-A': 'dark'
  });
  const doc = createFakeDocument();
  const mm = createMatchMedia(false);

  const ctrl = appearance.createAppearanceController({
    storage, document: doc, matchMedia: mm.matchMedia, navigator: { onLine: false }, attachWindowOnline: false
  });
  const snap = ctrl.init();
  assert.strictEqual(snap.identityStatus, 'provisional_cached');
  assert.strictEqual(snap.preference, 'dark');
  assert.strictEqual(snap.sync.status, 'provisional');
  assert.strictEqual(doc.attrs['data-theme'], 'dark');

  // Later confirmed logout -> transitions to guest 'light'
  await ctrl.handleAuthIdentityChange(null);
  assert.strictEqual(ctrl.getState().identityStatus, 'guest');
  assert.strictEqual(ctrl.getState().preference, 'light');
  assert.strictEqual(doc.attrs['data-theme'], 'light');
  ctrl.dispose();
});

// R1-T09: Fresh guest without cached hint behaves normally
test('R1-T09: Fresh guest with no cached auth hint defaults to System and persists guest selections', async () => {
  const storage = createMemoryStorage();
  const doc = createFakeDocument();
  const mm = createMatchMedia(true);

  const ctrl = appearance.createAppearanceController({
    storage, document: doc, matchMedia: mm.matchMedia, attachWindowOnline: false
  });
  const snap = ctrl.init();
  assert.strictEqual(snap.identityStatus, 'guest');
  assert.strictEqual(snap.preference, 'system');
  assert.strictEqual(snap.resolvedTheme, 'dark');

  await ctrl.setPreference('bright');
  assert.strictEqual(storage.getItem('qcoach_theme_pref_v2'), 'bright');
  assert.strictEqual(ctrl.getState().sync.status, 'local');
  ctrl.dispose();
});

// R1-T10: Deeply nested unrelated user_metadata preserved; app_metadata untouched
test('R1-T10: Nested unrelated user_metadata survives updateUser; app_metadata untouched', async () => {
  const storage = createMemoryStorage();
  const doc = createFakeDocument();
  const mm = createMatchMedia(false);
  const sb = createBarrierSupabaseAuth([
    {
      id: 'acct-meta',
      user_metadata: {
        display_name: 'Worship Leader',
        nested: { a: 1, b: [2, 3] },
        qcoach_preferences: { audio: { metronomeClick: 'woodblock' }, appearance: { legacyNote: 'keep' } }
      },
      app_metadata: { provider: 'email', roles: ['user'] }
    }
  ]);

  const ctrl = appearance.createAppearanceController({
    storage, document: doc, matchMedia: mm.matchMedia, supabaseClient: sb.client, attachWindowOnline: false
  });
  ctrl.init();
  await ctrl.handleAuthIdentityChange(sb.getUserRecord('acct-meta'), { supabaseClient: sb.client, fetchFreshUser: false });
  await ctrl.setPreference('bright');

  const saved = sb.getUserRecord('acct-meta');
  assert.strictEqual(saved.user_metadata.display_name, 'Worship Leader');
  assert.deepStrictEqual(saved.user_metadata.nested, { a: 1, b: [2, 3] });
  assert.deepStrictEqual(saved.user_metadata.qcoach_preferences.audio, { metronomeClick: 'woodblock' });
  assert.strictEqual(saved.user_metadata.qcoach_preferences.appearance.legacyNote, 'keep');
  assert.strictEqual(saved.user_metadata.qcoach_preferences.appearance.themePreference, 'bright');
  assert.deepStrictEqual(saved.app_metadata, { provider: 'email', roles: ['user'] });
  ctrl.dispose();
});

// R1-T11: Service Worker lifecycle (unique cache key, install precache, scoped activate cleanup, fetch cache write)
test('R1-T11: sw.js uses unique M5.5.1 cache key, retires old QCoach caches only, and retains unrelated origin caches', async () => {
  assert(swSource.includes("const CACHE_NAME = 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2';"), 'sw.js must advance CACHE_NAME to v7-5-5-m5-5-1');

  const cacheStore = new Map([
    ['qcoach-studio-v7-5-5-m5', new Map()],
    ['qcoach-studio-v7-4-1-m4', new Map()],
    ['unrelated-origin-cache-v1', new Map([['keep', 'yes']])]
  ]);
  const deletedCaches = [];
  const addedAll = [];
  const putEntries = [];

  const mockCaches = {
    async open(name) {
      if (!cacheStore.has(name)) cacheStore.set(name, new Map());
      const bucket = cacheStore.get(name);
      return {
        async addAll(urls) { addedAll.push({ name, count: urls.length }); urls.forEach((u) => bucket.set(u, 'cached')); },
        async put(req, res) { putEntries.push({ name, url: req.url }); bucket.set(req.url, res); }
      };
    },
    async keys() { return Array.from(cacheStore.keys()); },
    async delete(name) { deletedCaches.push(name); return cacheStore.delete(name); },
    async match() { return null; }
  };

  const listeners = {};
  const swSelf = {
    location: { origin: 'https://tortoi-ship-it.github.io' },
    addEventListener(type, fn) { listeners[type] = fn; },
    skipWaiting() { return Promise.resolve(); },
    clients: { claim() { return Promise.resolve(); } }
  };

  vm.runInNewContext(swSource, {
    self: swSelf,
    caches: mockCaches,
    fetch: async () => ({ status: 200, clone() { return { status: 200 }; } }),
    Promise
  });

  // 1. Install precaches into qcoach-studio-v7-5-5-m5-9-r1-4-2-2
  let installPromise;
  listeners.install({ waitUntil(p) { installPromise = p; } });
  await installPromise;
  assert.strictEqual(addedAll.length, 1);
  assert.strictEqual(addedAll[0].name, 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2');

  // 2. Activate deletes ONLY old qcoach-studio-* caches and RETAINS unrelated-origin-cache-v1
  let activatePromise;
  listeners.activate({ waitUntil(p) { activatePromise = p; } });
  await activatePromise;
  assert.deepStrictEqual(deletedCaches.sort(), ['qcoach-studio-v7-4-1-m4', 'qcoach-studio-v7-5-5-m5']);
  assert.strictEqual(cacheStore.has('unrelated-origin-cache-v1'), true, 'Unrelated origin cache must not be deleted');
  assert.strictEqual(cacheStore.has('qcoach-studio-v7-5-5-m5-9-r1-4-2-2'), true);

  // 3. Fetch writes successful same-origin response into qcoach-studio-v7-5-5-m5-9-r1-4-2-2
  let fetchPromise;
  listeners.fetch({
    request: { method: 'GET', url: 'https://tortoi-ship-it.github.io/qcoach-studio/index.html' },
    respondWith(p) { fetchPromise = p; }
  });
  await fetchPromise;
  await flushMicrotasks();
  assert.strictEqual(putEntries.length, 1);
  assert.strictEqual(putEntries[0].name, 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2');
});


// R1-T12: Pending local preference conflicts with stale remote metadata during auth hydration
test('R1-T12: Pending local Bright wins over stale remote Dark, queues through serialized queue, and clears pending only after remote ack', async () => {
  const storage = createMemoryStorage({
    'qcoach_theme_pref_v2:user:acct-A': 'bright',
    'qcoach_theme_sync_pending_v2:user:acct-A': JSON.stringify({
      preference: 'bright',
      updatedAt: '2026-12-03T00:00:00.000Z'
    })
  });
  const doc = createFakeDocument();
  const mm = createMatchMedia(false);
  const sb = createBarrierSupabaseAuth([
    { id: 'acct-A', user_metadata: { qcoach_preferences: { appearance: { themePreference: 'dark' } } } }
  ]);

  const ctrl = appearance.createAppearanceController({
    storage, document: doc, matchMedia: mm.matchMedia, supabaseClient: sb.client, attachWindowOnline: false
  });
  ctrl.init();

  // Hold updateUser() so we can inspect mid-flight state before remote acknowledges Bright
  const updateBarrier = sb.holdNextUpdate();
  const hydratePromise = ctrl.handleAuthIdentityChange(
    sb.getUserRecord('acct-A'),
    { supabaseClient: sb.client }
  );
  await flushMicrotasks(10);

  // While Bright upload is in flight: UI MUST remain Bright, pending marker MUST remain Bright, status MUST NOT be synced
  assert.strictEqual(ctrl.getState().preference, 'bright', 'Stale remote Dark must NOT overwrite pending Bright');
  assert.strictEqual(doc.attrs['data-theme'], 'bright');
  assert.notStrictEqual(ctrl.getState().sync.status, 'synced', 'Cannot claim synced before Bright updateUser succeeds');
  const pendingMid = appearance.readAccountPendingSync('acct-A', storage);
  assert.ok(pendingMid && pendingMid.preference === 'bright', 'Pending marker must remain until Bright upload is acknowledged');

  // Release updateUser() -> Bright commits to remote, ONLY THEN pending clears and status becomes synced
  updateBarrier.resolve();
  await hydratePromise;

  assert.strictEqual(ctrl.getState().preference, 'bright');
  assert.strictEqual(ctrl.getState().sync.status, 'synced');
  assert.strictEqual(appearance.readAccountPendingSync('acct-A', storage), null);
  assert.strictEqual(sb.getUserRecord('acct-A').user_metadata.qcoach_preferences.appearance.themePreference, 'bright');
  assert.deepStrictEqual(sb.getUpdateCalls().map((c) => c.themePreference), ['bright']);
  assert.strictEqual(sb.getMaxConcurrentUpdates(), 1);
  ctrl.dispose();
});

// R1-T13: Pending local preference already matches confirmed remote metadata
test('R1-T13: Pending local Bright matching remote Bright clears pending only after explicit same-UID equality check with no redundant write', async () => {
  const storage = createMemoryStorage({
    'qcoach_theme_pref_v2:user:acct-A': 'bright',
    'qcoach_theme_sync_pending_v2:user:acct-A': JSON.stringify({
      preference: 'bright',
      updatedAt: '2026-12-03T00:00:00.000Z'
    })
  });
  const doc = createFakeDocument();
  const mm = createMatchMedia(false);
  const sb = createBarrierSupabaseAuth([
    { id: 'acct-A', user_metadata: { qcoach_preferences: { appearance: { themePreference: 'bright' } } } }
  ]);

  const ctrl = appearance.createAppearanceController({
    storage, document: doc, matchMedia: mm.matchMedia, supabaseClient: sb.client, attachWindowOnline: false
  });
  ctrl.init();

  // Hold getUser() barrier so we can verify pending is NOT cleared before equality comparison
  const getUserBarrier = sb.holdNextGetUser();
  const hydratePromise = ctrl.handleAuthIdentityChange(
    sb.getUserRecord('acct-A'),
    { supabaseClient: sb.client }
  );
  await flushMicrotasks();

  assert.strictEqual(ctrl.getState().preference, 'bright');
  assert.notStrictEqual(ctrl.getState().sync.status, 'synced', 'Status must not be synced before remote equality check completes');
  assert.ok(appearance.readAccountPendingSync('acct-A', storage), 'Pending marker must remain until explicit same-UID equality verification');

  // Release getUser() -> remote equals Bright -> pending cleared, synced reported, ZERO updateUser calls
  getUserBarrier.resolve();
  await hydratePromise;

  assert.strictEqual(ctrl.getState().preference, 'bright');
  assert.strictEqual(doc.attrs['data-theme'], 'bright');
  assert.strictEqual(ctrl.getState().sync.status, 'synced');
  assert.strictEqual(appearance.readAccountPendingSync('acct-A', storage), null);
  assert.strictEqual(sb.getUpdateCalls().length, 0, 'No redundant updateUser call should be dispatched when remote already matches pending');
  ctrl.dispose();
});

// R1-T14 (Race Assertion): Hydration in flight (G) cannot overwrite newer user selection (G+1)
test('R1-T14: Older getUser() hydration (G) resolving after newer user selection Dark (G+1) cannot overwrite Dark or clear its pending marker', async () => {
  const storage = createMemoryStorage();
  const doc = createFakeDocument();
  const mm = createMatchMedia(false);
  const sb = createBarrierSupabaseAuth([
    { id: 'acct-A', user_metadata: { qcoach_preferences: { appearance: { themePreference: 'bright' } } } }
  ]);

  const ctrl = appearance.createAppearanceController({
    storage, document: doc, matchMedia: mm.matchMedia, supabaseClient: sb.client, attachWindowOnline: false
  });
  ctrl.init();

  // Hold hydration's getUser() (generation G)
  const hydrateGetUserBarrier = sb.holdNextGetUser();
  const pHydrate = ctrl.handleAuthIdentityChange({ id: 'acct-A', user_metadata: {} }, { supabaseClient: sb.client });
  await flushMicrotasks();

  // While hydration getUser() is in flight, user explicitly selects Dark (generation G+1); hold Dark's updateUser()
  const darkUpdateBarrier = sb.holdNextUpdate();
  const pDark = ctrl.setPreference('dark');
  await flushMicrotasks();

  // Resolve older hydration returning Bright -> MUST be discarded as stale (G !== G+1)
  hydrateGetUserBarrier.resolve();
  const hydrateRes = await pHydrate;
  assert.strictEqual(hydrateRes.stale, true);
  assert.strictEqual(ctrl.getState().preference, 'dark', 'Stale hydration must NOT replace newer Dark selection');
  assert.strictEqual(doc.attrs['data-theme'], 'dark');
  assert.notStrictEqual(ctrl.getState().sync.status, 'synced');
  assert.strictEqual(appearance.readAccountPendingSync('acct-A', storage).preference, 'dark');

  // Release Dark's updateUser -> serialized queue commits Dark to remote and clears pending
  darkUpdateBarrier.resolve();
  const darkRes = await pDark;
  assert.strictEqual(darkRes.ok, true);
  assert.strictEqual(darkRes.status, 'synced');
  assert.strictEqual(ctrl.getState().preference, 'dark');
  assert.strictEqual(appearance.readAccountPendingSync('acct-A', storage), null);
  assert.strictEqual(sb.getUserRecord('acct-A').user_metadata.qcoach_preferences.appearance.themePreference, 'dark');
  ctrl.dispose();
});

async function runAll() {
  console.log('=== QCoach Studio M5.5.1 R1 Deterministic Corrective Regression Suite ===');
  let passed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      console.log(`  ✓ ${t.name}`);
      passed++;
    } catch (err) {
      console.error(`  ✗ ${t.name}`);
      console.error(err);
      process.exitCode = 1;
      return;
    }
  }
  console.log(`ALL ${passed}/${tests.length} M5.5.1 R1 DETERMINISTIC REGRESSION TESTS PASSED!`);
}

runAll();
