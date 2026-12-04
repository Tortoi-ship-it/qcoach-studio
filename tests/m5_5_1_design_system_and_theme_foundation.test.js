/**
 * QCoach Studio — M5.5.1 Design System & Theme Foundation Test Suite
 *
 * Covers acceptance criteria T-01 through T-19 & T-22 via automated unit/mock tests
 * and static/runtime source verification.
 *
 * Note: Supabase Auth metadata sync tests in this file use deterministic mocks
 * (NOT live hosted Supabase or physical cross-device verification).
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const REPO_ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
const uiModule = require('../src/core/ui-components.js');
const appearance = uiModule.appearance;
const config = require('../src/core/config.js');
require('../src/instruments/registry.js');
require('../src/instruments/index.js');
const instruments = globalThis.QCoach.instruments;

function createMemoryStorage(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    keys() { return Array.from(map.keys()); },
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

function createControllableMatchMedia(initialDark) {
  let prefersDark = !!initialDark;
  const listeners = new Set();
  const matchMedia = (query) => ({
    media: query,
    get matches() {
      if (query.includes('dark')) return prefersDark;
      if (query.includes('light')) return !prefersDark;
      return false;
    },
    addEventListener(type, fn) { if (type === 'change') listeners.add(fn); },
    removeEventListener(type, fn) { if (type === 'change') listeners.delete(fn); }
  });
  return {
    matchMedia,
    setPrefersDark(val) {
      prefersDark = !!val;
      listeners.forEach((fn) => fn({ matches: prefersDark }));
    }
  };
}

function createMockSupabaseAuth(initialUsers) {
  const usersById = new Map();
  for (const u of (initialUsers || [])) {
    usersById.set(u.id, JSON.parse(JSON.stringify(u)));
  }
  let currentUid = initialUsers && initialUsers[0] ? initialUsers[0].id : null;
  let failNextUpdate = false;
  let delayGetUserMs = 0;
  let delayUpdateMs = 0;
  const updateCalls = [];

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  return {
    setCurrentUid(uid) { currentUid = uid; },
    setFailNextUpdate(flag) { failNextUpdate = !!flag; },
    setDelays({ getUserMs = 0, updateMs = 0 }) {
      delayGetUserMs = getUserMs;
      delayUpdateMs = updateMs;
    },
    getUserRecord(uid) { return usersById.get(uid) || null; },
    getUpdateCalls() { return updateCalls.slice(); },
    client: {
      auth: {
        async getUser() {
          const captured = currentUid;
          if (delayGetUserMs > 0) await sleep(delayGetUserMs);
          const u = captured ? usersById.get(captured) : null;
          return { data: { user: u ? JSON.parse(JSON.stringify(u)) : null }, error: null };
        },
        async updateUser(payload) {
          const captured = currentUid;
          if (delayUpdateMs > 0) await sleep(delayUpdateMs);
          if (failNextUpdate) {
            failNextUpdate = false;
            return { data: { user: null }, error: { message: 'Simulated network failure' } };
          }
          const u = captured ? usersById.get(captured) : null;
          if (!u) return { data: { user: null }, error: { message: 'No active session' } };
          const updated = JSON.parse(JSON.stringify(u));
          updated.user_metadata = Object.assign({}, updated.user_metadata || {}, payload.data || {});
          usersById.set(captured, updated);
          updateCalls.push({ uid: captured, data: JSON.parse(JSON.stringify(payload.data)) });
          return { data: { user: JSON.parse(JSON.stringify(updated)) }, error: null };
        }
      }
    }
  };
}

function hexToRgb(h) {
  const clean = h.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255
  ];
}
function relLuminance(h) {
  const [r, g, b] = hexToRgb(h).map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrastRatio(c1, c2) {
  const l1 = relLuminance(c1);
  const l2 = relLuminance(c2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

// T-01 & T-02: Four preferences, default System, invalid fallback
test('T-01/T-02: Canonical preference enum (system/light/dark/bright), invalid fallback, and System default', () => {
  assert.deepStrictEqual(Array.from(appearance.PREFERENCES), ['system', 'light', 'dark', 'bright']);
  assert.deepStrictEqual(Array.from(appearance.RESOLVED_THEMES), ['light', 'dark', 'bright']);
  assert.strictEqual(appearance.DEFAULT_PREFERENCE, 'system');

  assert.strictEqual(appearance.normalizeThemePreference('system'), 'system');
  assert.strictEqual(appearance.normalizeThemePreference('LIGHT'), 'light');
  assert.strictEqual(appearance.normalizeThemePreference(' dark '), 'dark');
  assert.strictEqual(appearance.normalizeThemePreference('bright'), 'bright');
  assert.strictEqual(appearance.normalizeThemePreference('gray'), null);
  assert.strictEqual(appearance.normalizeThemePreference('auto'), null);
  assert.strictEqual(appearance.normalizeThemePreference(''), null);
  assert.strictEqual(appearance.normalizeThemePreference(null), null);

  const storage = createMemoryStorage();
  const doc = createFakeDocument();
  const mm = createControllableMatchMedia(false);
  const ctrl = appearance.createAppearanceController({ storage, document: doc, matchMedia: mm.matchMedia, attachWindowOnline: false });
  const snap = ctrl.init();
  assert.strictEqual(snap.preference, 'system');
  assert.strictEqual(snap.resolvedTheme, 'bright');
  assert.strictEqual(snap.readout, 'System \u2014 Light');
  assert.strictEqual(doc.attrs['data-theme'], 'bright');
  assert.strictEqual(doc.attrs['data-theme-pref'], 'system');
  ctrl.dispose();
});

// T-03 & T-04: System tracks OS changes live; explicit modes ignore OS changes
test('T-03/T-04: System follows OS light/dark changes live; explicit Light/Dark/Bright ignore OS changes', async () => {
  const storage = createMemoryStorage();
  const doc = createFakeDocument();
  const mm = createControllableMatchMedia(false);
  const ctrl = appearance.createAppearanceController({ storage, document: doc, matchMedia: mm.matchMedia, attachWindowOnline: false });
  ctrl.init();

  assert.strictEqual(doc.attrs['data-theme'], 'bright');
  mm.setPrefersDark(true);
  assert.strictEqual(ctrl.getState().resolvedTheme, 'dark');
  assert.strictEqual(doc.attrs['data-theme'], 'dark');
  assert.strictEqual(doc.classes.has('dark'), true);
  assert.strictEqual(ctrl.getState().readout, 'System \u2014 Dark');

  mm.setPrefersDark(false);
  assert.strictEqual(ctrl.getState().resolvedTheme, 'bright');
  assert.strictEqual(doc.classes.has('dark'), false);

  for (const explicit of ['light', 'dark', 'bright']) {
    await ctrl.setPreference(explicit);
    assert.strictEqual(ctrl.getState().preference, explicit);
    assert.strictEqual(ctrl.getState().resolvedTheme, explicit);
    mm.setPrefersDark(true);
    assert.strictEqual(ctrl.getState().resolvedTheme, explicit);
    mm.setPrefersDark(false);
    assert.strictEqual(ctrl.getState().resolvedTheme, explicit);
  }

  // Switching back to System restores live OS detection
  mm.setPrefersDark(true);
  await ctrl.setPreference('system');
  assert.strictEqual(ctrl.getState().resolvedTheme, 'dark');
  ctrl.dispose();
});

// T-06 & T-07: Immediate application without reload & guest local persistence
test('T-06/T-07: Guest preference applies immediately without reload and persists in qcoach_theme_pref_v2', async () => {
  const storage = createMemoryStorage();
  const doc1 = createFakeDocument();
  const mm = createControllableMatchMedia(false);
  const ctrl1 = appearance.createAppearanceController({ storage, document: doc1, matchMedia: mm.matchMedia, attachWindowOnline: false });
  ctrl1.init();

  const res = await ctrl1.setPreference('bright');
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.mode, 'guest');
  assert.strictEqual(doc1.attrs['data-theme'], 'bright');
  assert.strictEqual(storage.getItem('qcoach_theme_pref_v2'), 'bright');
  ctrl1.dispose();

  // Simulated reload / new tab with same localStorage
  const doc2 = createFakeDocument();
  const ctrl2 = appearance.createAppearanceController({ storage, document: doc2, matchMedia: mm.matchMedia, attachWindowOnline: false });
  const snap2 = ctrl2.init();
  assert.strictEqual(snap2.preference, 'bright');
  assert.strictEqual(snap2.resolvedTheme, 'bright');
  assert.strictEqual(doc2.attrs['data-theme'], 'bright');
  ctrl2.dispose();
});

// T-14: Legacy migration mappings (auto->system, light->light, dark->dark, gray->dark, invalid->system)
test('T-14: One-time legacy migration maps auto/light/dark/gray/invalid accurately without relabeling gray as bright', () => {
  const cases = [
    ['auto', 'system'],
    ['light', 'light'],
    ['dark', 'dark'],
    ['gray', 'dark'],
    ['bogus_value', 'system']
  ];
  for (const [legacy, expected] of cases) {
    const storage = createMemoryStorage({ qcoach_theme_pref: legacy });
    const res = appearance.readGuestThemePreference(storage);
    assert.strictEqual(res.preference, expected, `Legacy '${legacy}' should migrate to '${expected}'`);
    assert.strictEqual(res.source, 'legacy_migrated');
    assert.strictEqual(storage.getItem('qcoach_theme_pref_v2'), expected);
  }
  // Missing key defaults to system
  const emptyStore = createMemoryStorage();
  assert.strictEqual(appearance.readGuestThemePreference(emptyStore).preference, 'system');

  // Once v2 exists, legacy key is ignored
  const v2Store = createMemoryStorage({ qcoach_theme_pref: 'dark', qcoach_theme_pref_v2: 'bright' });
  assert.strictEqual(appearance.readGuestThemePreference(v2Store).preference, 'bright');
});

// T-08, T-10, T-12: Signed-in Auth user_metadata round-trip, unrelated keys preserved, no guest leakage
test('T-08/T-10/T-12: Signed-in round-trip uses user_metadata, preserves unrelated keys, and never inherits guest preference', async () => {
  const storage = createMemoryStorage({ qcoach_theme_pref_v2: 'bright' });
  const doc = createFakeDocument();
  const mm = createControllableMatchMedia(false);
  const sb = createMockSupabaseAuth([
    {
      id: 'user-a',
      user_metadata: {
        full_name: 'Joy Musician',
        avatar_url: 'https://example.test/a.png',
        qcoach_preferences: { existingFlag: true }
      },
      app_metadata: { role: 'user' }
    }
  ]);

  const ctrl = appearance.createAppearanceController({
    storage,
    document: doc,
    matchMedia: mm.matchMedia,
    supabaseClient: sb.client,
    attachWindowOnline: false
  });
  ctrl.init();
  assert.strictEqual(ctrl.getState().preference, 'bright');

  // Sign in as fresh Account A (no remote theme yet) -> MUST default to System, NEVER inherit guest 'bright'
  await ctrl.handleAuthIdentityChange(sb.getUserRecord('user-a'), { supabaseClient: sb.client });
  assert.strictEqual(ctrl.getState().preference, 'system');
  assert.strictEqual(doc.attrs['data-theme'], 'bright');

  // Account A selects Dark -> writes to user_metadata while preserving unrelated keys
  const writeRes = await ctrl.setPreference('dark');
  assert.strictEqual(writeRes.ok, true);
  assert.strictEqual(writeRes.status, 'synced');
  assert.strictEqual(storage.getItem('qcoach_theme_pref_v2:user:user-a'), 'dark');
  assert.strictEqual(storage.getItem('qcoach_theme_pref_v2'), 'bright'); // guest key untouched!

  const savedUser = sb.getUserRecord('user-a');
  assert.strictEqual(savedUser.user_metadata.full_name, 'Joy Musician');
  assert.strictEqual(savedUser.user_metadata.avatar_url, 'https://example.test/a.png');
  assert.strictEqual(savedUser.user_metadata.qcoach_preferences.existingFlag, true);
  assert.strictEqual(savedUser.user_metadata.qcoach_preferences.appearance.themePreference, 'dark');
  assert.deepStrictEqual(savedUser.app_metadata, { role: 'user' }); // app_metadata untouched!

  // Fresh device/browser hydration reads authoritative remote preference
  const freshStorage = createMemoryStorage({ 'qcoach_theme_pref_v2:user:user-a': 'light' });
  const freshDoc = createFakeDocument();
  const ctrlDevice2 = appearance.createAppearanceController({
    storage: freshStorage,
    document: freshDoc,
    matchMedia: mm.matchMedia,
    supabaseClient: sb.client,
    attachWindowOnline: false
  });
  ctrlDevice2.init();
  await ctrlDevice2.handleAuthIdentityChange({ id: 'user-a', user_metadata: {} }, { supabaseClient: sb.client });
  assert.strictEqual(ctrlDevice2.getState().preference, 'dark'); // remote beats stale local cache!
  assert.strictEqual(freshDoc.attrs['data-theme'], 'dark');

  ctrl.dispose();
  ctrlDevice2.dispose();
});

// T-09 & T-11: Account A/B isolation, logout restores guest, and stale async hydration is discarded
test('T-09/T-11: Account A/B isolation, logout restores guest, and stale async hydration is discarded', async () => {
  const storage = createMemoryStorage({ qcoach_theme_pref_v2: 'light' });
  const doc = createFakeDocument();
  const mm = createControllableMatchMedia(false);
  const sb = createMockSupabaseAuth([
    {
      id: 'acct-A',
      user_metadata: { qcoach_preferences: { appearance: { themePreference: 'bright' } } }
    },
    {
      id: 'acct-B',
      user_metadata: { qcoach_preferences: { appearance: { themePreference: 'dark' } } }
    }
  ]);

  const ctrl = appearance.createAppearanceController({
    storage,
    document: doc,
    matchMedia: mm.matchMedia,
    supabaseClient: sb.client,
    attachWindowOnline: false
  });
  ctrl.init();
  assert.strictEqual(ctrl.getState().preference, 'light');

  // Start slow hydration for Account A
  sb.setCurrentUid('acct-A');
  sb.setDelays({ getUserMs: 60 });
  const slowHydrationA = ctrl.handleAuthIdentityChange({ id: 'acct-A', user_metadata: {} }, { supabaseClient: sb.client });

  // Immediately switch to Account B before Account A's network response finishes
  sb.setCurrentUid('acct-B');
  sb.setDelays({ getUserMs: 5 });
  await ctrl.handleAuthIdentityChange(sb.getUserRecord('acct-B'), { supabaseClient: sb.client });
  assert.strictEqual(ctrl.getState().userId, 'acct-B');
  assert.strictEqual(ctrl.getState().preference, 'dark');

  // Wait for Account A's stale promise to settle — it MUST be discarded
  const resA = await slowHydrationA;
  assert.strictEqual(resA.stale, true);
  assert.strictEqual(ctrl.getState().userId, 'acct-B');
  assert.strictEqual(ctrl.getState().preference, 'dark');
  assert.strictEqual(doc.attrs['data-theme'], 'dark');

  // Logout immediately detaches Account B and restores guest preference ('light')
  await ctrl.handleAuthIdentityChange(null);
  assert.strictEqual(ctrl.getState().isSignedIn, false);
  assert.strictEqual(ctrl.getState().preference, 'light');
  assert.strictEqual(doc.attrs['data-theme'], 'light');

  ctrl.dispose();
});

// T-13: Offline / failed remote sync applies local choice, never claims synced, and retries safely
test('T-13: Offline or failed sync retains local account choice, reports pending/error, and retries safely', async () => {
  const storage = createMemoryStorage();
  const doc = createFakeDocument();
  const mm = createControllableMatchMedia(false);
  const nav = { onLine: false };
  const sb = createMockSupabaseAuth([{ id: 'acct-off', user_metadata: {} }]);

  const ctrl = appearance.createAppearanceController({
    storage,
    document: doc,
    matchMedia: mm.matchMedia,
    navigator: nav,
    supabaseClient: sb.client,
    attachWindowOnline: false
  });
  ctrl.init();
  await ctrl.handleAuthIdentityChange(sb.getUserRecord('acct-off'), { supabaseClient: sb.client, navigator: nav });

  // Offline write: applies locally, marks pending, never claims synced
  const offRes = await ctrl.setPreference('bright', { navigator: nav });
  assert.strictEqual(offRes.ok, false);
  assert.strictEqual(offRes.status, 'pending');
  assert.strictEqual(ctrl.getState().preference, 'bright');
  assert.strictEqual(doc.attrs['data-theme'], 'bright');
  assert.strictEqual(ctrl.getState().sync.status, 'pending');
  assert.strictEqual(storage.getItem('qcoach_theme_pref_v2:user:acct-off'), 'bright');
  assert.ok(appearance.readAccountPendingSync('acct-off', storage));

  // Online but server returns error: keeps local choice, reports error
  nav.onLine = true;
  sb.setFailNextUpdate(true);
  const errRes = await ctrl.retryPendingSync({ navigator: nav });
  assert.strictEqual(errRes.ok, false);
  assert.strictEqual(errRes.status, 'error');
  assert.strictEqual(ctrl.getState().sync.status, 'error');

  // Retry succeeds when server recovers
  const okRes = await ctrl.retryPendingSync({ navigator: nav });
  assert.strictEqual(okRes.ok, true);
  assert.strictEqual(okRes.status, 'synced');
  assert.strictEqual(ctrl.getState().sync.status, 'synced');
  assert.strictEqual(appearance.readAccountPendingSync('acct-off', storage), null);
  assert.strictEqual(sb.getUserRecord('acct-off').user_metadata.qcoach_preferences.appearance.themePreference, 'bright');

  ctrl.dispose();
});

// T-05, T-15, T-16, T-17, T-18, T-19: Design tokens, Bright distinctness, WCAG contrast, Settings location, no persistent Learn/Stage switcher, 6 instruments
test('T-05/T-15/T-16/T-17/T-18/T-19: Semantic tokens, WCAG AA contrast, Settings controls, no persistent header switcher, 6 instruments', () => {
  // Required semantic tokens in index.html
  const requiredTokens = [
    '--qc-color-page', '--qc-color-surface', '--qc-color-surface-raised',
    '--qc-color-text', '--qc-color-text-muted', '--qc-color-border',
    '--qc-color-accent', '--qc-color-accent-contrast', '--qc-color-focus',
    '--qc-color-success', '--qc-color-warning', '--qc-color-danger',
    '--qc-color-overlay', '--qc-color-disabled',
    '--qc-shadow-sm', '--qc-radius-md', '--qc-space-4', '--qc-font-sans', '--qc-line-normal'
  ];
  for (const tok of requiredTokens) {
    assert(html.includes(tok), `Missing required semantic CSS token: ${tok}`);
  }

  // Distinct Light vs Dark vs Bright palettes & WCAG 2.2 AA contrast verification
  function extractBlock(selector) {
    const idx = html.indexOf(selector);
    assert(idx !== -1, `Missing CSS block for ${selector}`);
    const end = html.indexOf('}', idx);
    return html.slice(idx, end);
  }
  function getHex(block, prop) {
    const m = block.match(new RegExp(`${prop}:\\s*(#[0-9A-Fa-f]{6})`));
    assert(m, `Missing hex value for ${prop}`);
    return m[1];
  }
  const lightBlock = extractBlock('html[data-theme="light"] {');
  const darkBlock = extractBlock('html[data-theme="dark"] {');
  const brightBlock = extractBlock('html[data-theme="bright"] {');

  // Bright must be genuinely distinct from Light
  assert.notStrictEqual(getHex(brightBlock, '--qc-color-page'), getHex(lightBlock, '--qc-color-page'));
  assert.notStrictEqual(getHex(brightBlock, '--qc-color-accent'), getHex(lightBlock, '--qc-color-accent'));
  assert.notStrictEqual(getHex(brightBlock, '--qc-color-text'), getHex(lightBlock, '--qc-color-text'));

  for (const [name, blk] of [['light', lightBlock], ['dark', darkBlock], ['bright', brightBlock]]) {
    const page = getHex(blk, '--qc-color-page');
    const surface = getHex(blk, '--qc-color-surface');
    const text = getHex(blk, '--qc-color-text');
    const muted = getHex(blk, '--qc-color-text-muted');
    const accent = getHex(blk, '--qc-color-accent');
    const accentContrast = getHex(blk, '--qc-color-accent-contrast');
    const focus = getHex(blk, '--qc-color-focus');

    assert(contrastRatio(text, page) >= 4.5, `${name}: text/page contrast below 4.5`);
    assert(contrastRatio(text, surface) >= 4.5, `${name}: text/surface contrast below 4.5`);
    assert(contrastRatio(muted, surface) >= 4.5, `${name}: muted/surface contrast below 4.5`);
    assert(contrastRatio(accentContrast, accent) >= 4.5, `${name}: accent-contrast/accent below 4.5`);
    assert(contrastRatio(focus, surface) >= 3.0, `${name}: focus/surface below 3.0`);
  }

  // T-15: Settings reached via three-dot menu & contains accessible Appearance radiogroup
  assert(html.includes('id="btnOpenSettingsDrawer"'), 'Missing three-dot Settings trigger');
  assert(html.includes('id="settingsAppearanceSection"'), 'Missing Settings Appearance section');
  assert(html.includes('role="radiogroup"'), 'Missing accessible radiogroup');
  for (const p of ['system', 'light', 'dark', 'bright']) {
    assert(html.includes(`data-theme-pref="${p}"`), `Missing Settings radio option for ${p}`);
  }

  // T-16: No persistent quick-theme switcher on Learn or Stage
  assert(!html.includes('id="btnQuickThemeCycle"'), 'Persistent quick-theme switcher must not exist in header/Learn/Stage');

  // T-18 & T-19: Musical SVG selectors cover Light & Bright, focus-visible & reduced-motion present
  assert(html.includes('html[data-theme="bright"] #nowFretboardSvgWrap'), 'Missing Bright fretboard SVG readability rule');
  assert(html.includes('html[data-theme="bright"] #tunerGaugeSvg'), 'Missing Bright tuner SVG readability rule');
  assert(html.includes('prefers-reduced-motion: reduce'), 'Missing prefers-reduced-motion media query');
  assert(html.includes(':focus-visible'), 'Missing :focus-visible styling');
  assert(html.includes('Zero-Flash Synchronous Theme Bootstrap'), 'Missing zero-flash head bootstrap');

  // T-17: All six instruments remain registered
  assert.deepStrictEqual(
    Array.from(instruments.listIds()),
    ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium']
  );
  assert.strictEqual(config.APP_META.designSystemMilestone, 'M5.5.1');
});


// Zero-Flash Head Bootstrap Runtime Execution (VM)
test('Zero-Flash Head Bootstrap executes synchronously for guest, legacy migration, and cached UID without cross-account leakage', () => {
  const vm = require('vm');
  const m = html.match(/<script>\s*\/\* M5\.5\.1 Zero-Flash Synchronous Theme Bootstrap[\s\S]*?<\/script>/);
  assert(m, 'Zero-flash bootstrap script block not found in index.html');
  const code = m[0].replace(/^<script>/, '').replace(/<\/script>$/, '');

  function runHead(initialStorage, prefersDark) {
    const store = createMemoryStorage(initialStorage);
    const doc = createFakeDocument();
    const mm = createControllableMatchMedia(prefersDark);
    const ctx = {
      localStorage: store,
      document: doc,
      window: { matchMedia: mm.matchMedia },
      matchMedia: mm.matchMedia,
      JSON,
      String
    };
    vm.runInNewContext(code, ctx);
    return { attrs: doc.attrs, darkClass: doc.classes.has('dark'), store: store.dump() };
  }

  // Fresh guest + OS dark -> system resolves to dark before paint
  const r1 = runHead({}, true);
  assert.strictEqual(r1.attrs['data-theme-pref'], 'system');
  assert.strictEqual(r1.attrs['data-theme'], 'dark');
  assert.strictEqual(r1.darkClass, true);

  // Legacy gray guest -> migrates to dark before paint
  const r2 = runHead({ qcoach_theme_pref: 'gray' }, false);
  assert.strictEqual(r2.attrs['data-theme-pref'], 'dark');
  assert.strictEqual(r2.attrs['data-theme'], 'dark');
  assert.strictEqual(r2.store.qcoach_theme_pref_v2, 'dark');

  // Cached signed-in user with NO account cache ignores guest bright preference -> system
  const r3 = runHead({
    qcoach_theme_pref_v2: 'bright',
    qcoach_cached_cloud_user_v1: JSON.stringify({ id: 'u-99' })
  }, false);
  assert.strictEqual(r3.attrs['data-theme-pref'], 'system');
  assert.strictEqual(r3.attrs['data-theme'], 'bright');

  // Cached signed-in user WITH UID-scoped cache -> applies UID cache immediately
  const r4 = runHead({
    qcoach_theme_pref_v2: 'dark',
    qcoach_cached_cloud_user_v1: JSON.stringify({ id: 'u-99' }),
    'qcoach_theme_pref_v2:user:u-99': 'bright'
  }, true);
  assert.strictEqual(r4.attrs['data-theme-pref'], 'bright');
  assert.strictEqual(r4.attrs['data-theme'], 'bright');
  assert.strictEqual(r4.darkClass, false);
});

async function runAll() {
  console.log('=== QCoach Studio M5.5.1 Design System & Theme Foundation Tests ===');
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
  console.log(`ALL ${passed}/${tests.length} M5.5.1 DESIGN SYSTEM & THEME TESTS PASSED!`);
}

runAll();
