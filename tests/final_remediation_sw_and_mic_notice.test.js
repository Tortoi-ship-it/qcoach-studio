'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const SW_PATH = path.join(ROOT, 'sw.js');
const HTML_PATH = path.join(ROOT, 'index.html');
const CONFIG_PATH = path.join(ROOT, 'src', 'core', 'config.js');

const swSource = fs.readFileSync(SW_PATH, 'utf8');
const htmlSource = fs.readFileSync(HTML_PATH, 'utf8');
const configSource = fs.readFileSync(CONFIG_PATH, 'utf8');

const EXPECTED_CACHE_KEY = 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2';
const PRIOR_CACHE_KEY = 'qcoach-studio-v7-5-5-m5-5-4-r1-3-1';

// Helper: load src/core/config.js into sandbox
function loadConfig() {
  const ctx = { window: {}, globalThis: {} };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.runInNewContext(configSource, ctx, { filename: 'src/core/config.js' });
  return ctx.QCoach.config;
}

// Helper: boot sw.js inside a full ServiceWorkerGlobalScope mock
function createSwHarness({ initialCaches = {}, fetchImpl = null } = {}) {
  const listeners = {};
  const cacheStore = new Map();
  for (const [k, entries] of Object.entries(initialCaches)) {
    cacheStore.set(k, new Map(Object.entries(entries)));
  }

  let skipWaitingCalled = 0;
  let clientsClaimCalled = 0;
  const deletedCaches = [];
  const openedCaches = [];
  const addedAllLog = [];

  function makeCacheObj(name) {
    if (!cacheStore.has(name)) cacheStore.set(name, new Map());
    const map = cacheStore.get(name);
    return {
      addAll: async (assets) => {
        addedAllLog.push({ name, assets: assets.slice() });
        for (const asset of assets) {
          map.set(asset, { status: 200, url: `https://example.github.io/qcoach/${asset.replace(/^\.\//, '')}`, body: `cached:${name}:${asset}` });
        }
      },
      put: async (req, res) => {
        const url = typeof req === 'string' ? req : req.url;
        map.set(url, res);
      },
      match: async (req, opts) => {
        const raw = typeof req === 'string' ? req : req.url;
        const normalized = opts && opts.ignoreSearch ? raw.split('?')[0] : raw;
        if (map.has(normalized)) return map.get(normalized);
        const rel = normalized.replace('https://example.github.io/qcoach/', './');
        if (map.has(rel)) return map.get(rel);
        return undefined;
      }
    };
  }

  const cachesMock = {
    open: async (name) => {
      openedCaches.push(name);
      return makeCacheObj(name);
    },
    keys: async () => Array.from(cacheStore.keys()),
    delete: async (name) => {
      deletedCaches.push(name);
      return cacheStore.delete(name);
    },
    match: async (req, opts) => {
      for (const name of cacheStore.keys()) {
        const found = await makeCacheObj(name).match(req, opts);
        if (found) return found;
      }
      return undefined;
    }
  };

  const selfMock = {
    location: { origin: 'https://example.github.io' },
    addEventListener: (type, fn) => {
      listeners[type] = fn;
    },
    skipWaiting: () => {
      skipWaitingCalled += 1;
      return Promise.resolve();
    },
    clients: {
      claim: () => {
        clientsClaimCalled += 1;
        return Promise.resolve();
      }
    }
  };

  const defaultFetch = async (req) => {
    const url = typeof req === 'string' ? req : req.url;
    return {
      status: 200,
      url,
      body: `live:${url}`,
      clone() { return { status: this.status, url: this.url, body: this.body }; }
    };
  };

  const sandbox = {
    self: selfMock,
    caches: cachesMock,
    fetch: fetchImpl || defaultFetch,
    Promise,
    Map,
    Set,
    console
  };
  vm.runInNewContext(swSource, sandbox, { filename: 'sw.js' });

  async function dispatchLifecycle(type) {
    const waitPromises = [];
    const evt = { waitUntil: (p) => waitPromises.push(Promise.resolve(p)) };
    listeners[type](evt);
    await Promise.all(waitPromises);
  }

  async function dispatchFetch(url, method = 'GET') {
    let responsePromise = null;
    const evt = {
      request: { url, method },
      respondWith: (p) => { responsePromise = Promise.resolve(p); }
    };
    listeners.fetch(evt);
    return responsePromise ? await responsePromise : undefined;
  }

  return {
    cacheStore,
    deletedCaches,
    openedCaches,
    addedAllLog,
    getSkipWaitingCalled: () => skipWaitingCalled,
    getClientsClaimCalled: () => clientsClaimCalled,
    dispatchLifecycle,
    dispatchFetch
  };
}

// Helper: extract real showToast + mic notice manager + startChordListener from index.html
function extractBlock(source, startMarker, endMarker) {
  const s = source.indexOf(startMarker);
  assert(s !== -1, `Start marker not found: ${startMarker}`);
  const e = source.indexOf(endMarker, s);
  assert(e !== -1, `End marker not found: ${endMarker}`);
  return source.slice(s, e);
}

function createDomToastHarness({ isSecureContext = true, mediaDevices = undefined } = {}) {
  const focusLog = [];
  let timerSeq = 1;
  const timers = new Map();

  function makeEl(tag) {
    const attrs = new Map();
    const listeners = new Map();
    const el = {
      tagName: String(tag || 'div').toUpperCase(),
      className: '',
      style: {},
      children: [],
      parentNode: null,
      _textContent: '',
      get textContent() { return this._textContent; },
      set textContent(v) { this._textContent = String(v); },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      click() {
        for (const fn of (listeners.get('click') || [])) fn({ target: el });
      },
      focus() {
        focusLog.push(el);
      },
      appendChild(child) {
        child.parentNode = el;
        el.children.push(child);
        return child;
      },
      remove() {
        if (this.parentNode) {
          const idx = this.parentNode.children.indexOf(this);
          if (idx !== -1) this.parentNode.children.splice(idx, 1);
          this.parentNode = null;
        }
      },
      querySelector(sel) {
        if (sel === '.qc-toast-text') {
          return this.children.find((c) => c.className.includes('qc-toast-text')) || null;
        }
        if (sel === '.qc-toast-dismiss') {
          return this.children.find((c) => c.className.includes('qc-toast-dismiss')) || null;
        }
        return null;
      },
      querySelectorAll(sel) {
        const m = sel.match(/^\[data-notice-key="([^"]+)"\]$/);
        if (m) {
          return this.children.filter((c) => c.getAttribute('data-notice-key') === m[1]);
        }
        return [];
      }
    };
    return el;
  }

  const toastContainer = makeEl('div');
  toastContainer.setAttribute('id', 'toastContainer');
  toastContainer.setAttribute('role', 'region');
  toastContainer.setAttribute('aria-label', 'Notifications');

  const doc = {
    getElementById: (id) => (id === 'toastContainer' ? toastContainer : null),
    createElement: (tag) => makeEl(tag)
  };

  const state = {
    listenEnabled: false,
    globalMicWanted: false,
    ytSyncEnabled: false,
    tunerActive: false
  };
  const listenEngine = { ctx: null, stream: null, source: null, analyser: null, rafId: null };

  const toastCode = extractBlock(
    htmlSource,
    '    const _qcActiveNotices =',
    '    async function safeFetch('
  );
  const micCode = extractBlock(
    htmlSource,
    '    async function startChordListener() {',
    '    function stopChordListener('
  );

  const sandbox = {
    window: null,
    document: doc,
    navigator: { mediaDevices },
    isSecureContext,
    state,
    listenEngine,
    Map,
    Set,
    Number,
    String,
    Error,
    Uint8Array,
    Float32Array,
    AudioContext: function FakeAudioCtx() {
      this.state = 'running';
      this.resume = async () => {};
      this.close = () => {};
      this.createMediaStreamSource = () => ({ connect() {}, disconnect() {} });
      this.createAnalyser = () => ({ fftSize: 4096, frequencyBinCount: 2048, smoothingTimeConstant: 0.5 });
    },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    setTimeout: (fn, ms) => {
      const id = timerSeq++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimeout: (id) => {
      timers.delete(id);
    },
    resetListenSessionScores: () => {},
    renderAll: () => {},
    chordListenLoop: () => {},
    updateListenStageUi: () => {},
    stopTunerMicrophone: () => {},
    console
  };
  sandbox.window = sandbox;

  vm.runInNewContext(toastCode + '\n' + micCode, sandbox, { filename: 'index.html#r2-notices' });

  return {
    sandbox,
    toastContainer,
    state,
    focusLog,
    timers
  };
}

// ============================================================================
// R1: SERVICE WORKER CACHE REVISION TESTS (7 REQUIRED PROOFS)
// ============================================================================

test('R1-01: Unique active SW cache key matches config, preserves displayVersion 7.5.5, and all CORE_ASSETS exist without cache-busting queries', () => {
  const cfg = loadConfig();
  assert.strictEqual(cfg.APP_META.displayVersion, '7.5.5');
  assert.strictEqual(cfg.APP_META.serviceWorkerCacheName, EXPECTED_CACHE_KEY);

  const matches = swSource.match(/const CACHE_NAME\s*=\s*'([^']+)'/g) || [];
  assert.strictEqual(matches.length, 1, 'sw.js must declare exactly one CACHE_NAME');
  assert(swSource.includes(`const CACHE_NAME = '${EXPECTED_CACHE_KEY}';`));
  assert(!swSource.includes(PRIOR_CACHE_KEY), 'sw.js must not reference superseded cache key');

  const assetsMatch = swSource.match(/const CORE_ASSETS = \[([\s\S]*?)\];/);
  assert(assetsMatch, 'sw.js must declare CORE_ASSETS');
  const assets = Array.from(assetsMatch[1].matchAll(/'([^']+)'/g)).map((m) => m[1]);
  assert(assets.length >= 65, `Expected >= 65 core assets, got ${assets.length}`);

  for (const rel of assets) {
    assert(!rel.includes('?'), `CORE_ASSETS must not use cache-busting query params: ${rel}`);
    if (rel === './') continue;
    const diskPath = path.join(ROOT, rel.replace(/^\.\//, ''));
    assert(fs.existsSync(diskPath), `Precached asset missing on disk: ${rel}`);
  }
});

test('R1-02 & R1-05: Install opens the new cache, precaches all declared CORE_ASSETS, and calls skipWaiting()', async () => {
  const sw = createSwHarness();
  await sw.dispatchLifecycle('install');

  assert.strictEqual(sw.getSkipWaitingCalled(), 1, 'install must call self.skipWaiting()');
  assert(sw.openedCaches.includes(EXPECTED_CACHE_KEY), 'install must open the new cache');
  assert.strictEqual(sw.addedAllLog.length, 1);
  assert.strictEqual(sw.addedAllLog[0].name, EXPECTED_CACHE_KEY);
  assert(sw.addedAllLog[0].assets.includes('./index.html'));
  assert(sw.addedAllLog[0].assets.includes('./src/coach/coach-integration.js'));
  assert(sw.addedAllLog[0].assets.includes('./packs/syllabus.json'));
});

test('R1-03, R1-04 & R1-05: Activate deletes obsolete qcoach-studio-* caches, preserves unrelated caches, and calls clients.claim()', async () => {
  const sw = createSwHarness({
    initialCaches: {
      [PRIOR_CACHE_KEY]: { './index.html': { status: 200, body: 'old-shell' } },
      'qcoach-studio-v7-5-5-m5-5-3': { './index.html': { status: 200, body: 'older-shell' } },
      'qcoach-studio-v7-0-5-m0': { './index.html': { status: 200, body: 'oldest-shell' } },
      'other-app-cache': { './other.js': { status: 200, body: 'keep-me' } },
      'third-party-assets-v1': { './font.woff2': { status: 200, body: 'keep-me-too' } }
    }
  });

  await sw.dispatchLifecycle('install');
  await sw.dispatchLifecycle('activate');

  assert.strictEqual(sw.getClientsClaimCalled(), 1, 'activate must call self.clients.claim()');
  assert.strictEqual(sw.cacheStore.has(EXPECTED_CACHE_KEY), true, 'new cache must be retained');
  assert.strictEqual(sw.cacheStore.has(PRIOR_CACHE_KEY), false, 'prior qcoach-studio cache must be deleted');
  assert.strictEqual(sw.cacheStore.has('qcoach-studio-v7-5-5-m5-5-3'), false, 'older qcoach-studio cache must be deleted');
  assert.strictEqual(sw.cacheStore.has('qcoach-studio-v7-0-5-m0'), false, 'm0 qcoach-studio cache must be deleted');
  assert.strictEqual(sw.cacheStore.has('other-app-cache'), true, 'unrelated cache other-app-cache must be preserved');
  assert.strictEqual(sw.cacheStore.has('third-party-assets-v1'), true, 'unrelated cache third-party-assets-v1 must be preserved');
});

test('R1-06 & R1-07: Previously installed PWA upgrades to new shell on activate and serves shell + modules + packs offline', async () => {
  let offline = false;
  const sw = createSwHarness({
    initialCaches: {
      [PRIOR_CACHE_KEY]: {
        './index.html': { status: 200, body: 'STALE_V1_SHELL' }
      }
    },
    fetchImpl: async (req) => {
      if (offline) throw new Error('Network offline');
      return {
        status: 200,
        url: req.url,
        body: `LIVE_NEW:${req.url}`,
        clone() { return { status: this.status, url: this.url, body: this.body }; }
      };
    }
  });

  // Upgrade lifecycle
  await sw.dispatchLifecycle('install');
  await sw.dispatchLifecycle('activate');

  assert.strictEqual(sw.cacheStore.has(PRIOR_CACHE_KEY), false, 'stale shell cache purged on activate');
  assert.strictEqual(sw.cacheStore.has(EXPECTED_CACHE_KEY), true, 'upgraded cache active');

  // Switch offline and verify navigation + coach module + syllabus pack serve from upgraded cache
  offline = true;
  const shellRes = await sw.dispatchFetch('https://example.github.io/qcoach/index.html?source=pwa');
  assert(shellRes && shellRes.body.includes(EXPECTED_CACHE_KEY), 'offline navigation must serve upgraded shell from new cache');
  assert(!shellRes.body.includes('STALE_V1_SHELL'), 'stale shell must never be served after upgrade');

  const coachRes = await sw.dispatchFetch('https://example.github.io/qcoach/src/coach/coach-integration.js');
  assert(coachRes && coachRes.body.includes(EXPECTED_CACHE_KEY), 'offline fetch must serve coach module from new cache');

  const packRes = await sw.dispatchFetch('https://example.github.io/qcoach/packs/syllabus.json');
  assert(packRes && packRes.body.includes(EXPECTED_CACHE_KEY), 'offline fetch must serve syllabus pack from new cache');
});

// ============================================================================
// R2: MICROPHONE-UNAVAILABLE NOTICE DEDUPLICATION TESTS (8 REQUIRED PROOFS)
// ============================================================================

test('R2-01 & R2-08: Multiple identical warning triggers create at most one visible notice with live-region semantics, no focus stealing, and no duplicate announcements', () => {
  const h = createDomToastHarness({ isSecureContext: false, mediaDevices: undefined });

  const msg = 'Microphone API unavailable here — open QCoach on your HTTPS GitHub Pages URL.';
  const firstEl = h.sandbox.showToast(msg, 'warn', { noticeKey: 'mic_notice' });
  const secondEl = h.sandbox.showToast(msg, 'warn', { noticeKey: 'mic_notice' });
  const thirdEl = h.sandbox.showToast(msg, 'warn');

  assert.strictEqual(h.toastContainer.children.length, 1, 'at most one visible notice DOM node');
  assert.strictEqual(firstEl, secondEl, 'second trigger must retain existing DOM node');
  assert.strictEqual(firstEl, thirdEl, 'third trigger classified as mic_notice must retain existing DOM node');
  assert.strictEqual(firstEl.getAttribute('role'), 'status');
  assert.strictEqual(firstEl.getAttribute('aria-live'), 'polite');
  assert.strictEqual(firstEl.getAttribute('aria-atomic'), 'true');
  assert.strictEqual(h.focusLog.length, 0, 'notice must never steal focus');
  assert.strictEqual(h.sandbox._qcNoticeStats.announcements, 1, 'must emit exactly 1 screen-reader live-region announcement');
  assert.strictEqual(h.sandbox._qcNoticeStats.deduplicated, 2, 'must record 2 deduplicated triggers');
});

test('R2-02: Repeated Stage mount/unmount and repeated startChordListener calls never stack duplicate notices', async () => {
  const deniedErr = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });
  const h = createDomToastHarness({
    isSecureContext: true,
    mediaDevices: { getUserMedia: async () => { throw deniedErr; } }
  });

  for (let i = 0; i < 5; i += 1) {
    await h.sandbox.startChordListener({ trigger: 'auto_stage_entry' });
  }

  assert.strictEqual(h.toastContainer.children.length, 1, 'repeated Stage mounts must produce at most 1 notice');
  assert.strictEqual(h.sandbox._qcNoticeStats.announcements, 1, 'no duplicate announcements across repeated mounts');
});

test('R2-03: Instrument switching clears stale microphone notice and never duplicates it', async () => {
  const deniedErr = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });
  const h = createDomToastHarness({
    isSecureContext: true,
    mediaDevices: { getUserMedia: async () => { throw deniedErr; } }
  });

  await h.sandbox.startChordListener();
  assert.strictEqual(h.toastContainer.children.length, 1);

  // Verify index.html syncInstrumentUi calls clearMicNotice()
  assert(
    /function syncInstrumentUi\(reloadSyllabus = false\) \{\s*if \(typeof clearMicNotice === 'function'\) clearMicNotice\(\);/.test(htmlSource),
    'syncInstrumentUi must call clearMicNotice()'
  );

  // Execute clearMicNotice() as syncInstrumentUi does
  h.sandbox.clearMicNotice();
  assert.strictEqual(h.toastContainer.children.length, 0, 'stale mic notice must clear on instrument switch');
});

test('R2-04: Secure context with working microphone produces zero warnings and clears any prior warning', async () => {
  const fakeStream = { getTracks: () => [{ readyState: 'live', stop() {} }] };
  const h = createDomToastHarness({
    isSecureContext: true,
    mediaDevices: { getUserMedia: async () => fakeStream }
  });

  // Even if a prior warning existed, acquiring mic clears it and emits no warning
  h.sandbox.showToast('Microphone permission denied — allow microphone access in your browser settings to enable listening.', 'warn');
  assert.strictEqual(h.toastContainer.children.length, 1);

  await h.sandbox.startChordListener();
  assert.strictEqual(h.state.listenEnabled, true);
  assert.strictEqual(h.toastContainer.children.length, 0, 'working mic in secure context must show zero warnings');
});

test('R2-05: Permission denied in secure context produces exactly one accurate notice', async () => {
  const deniedErr = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });
  const h = createDomToastHarness({
    isSecureContext: true,
    mediaDevices: { getUserMedia: async () => { throw deniedErr; } }
  });

  await h.sandbox.startChordListener();
  assert.strictEqual(h.toastContainer.children.length, 1);
  const textNode = h.toastContainer.children[0].querySelector('.qc-toast-text');
  assert(textNode.textContent.toLowerCase().includes('permission denied'), 'must show accurate permission-denied explanation');
});

test('R2-06: Insecure context does not warn on passive initial load / Stage entry, while explicit mic action shows one concise notice', async () => {
  const h = createDomToastHarness({ isSecureContext: false, mediaDevices: undefined });

  // Passive Stage entry (e.g. switchTab('stage')) must NOT warn in insecure context
  await h.sandbox.startChordListener({ trigger: 'auto_stage_entry' });
  assert.strictEqual(h.toastContainer.children.length, 0, 'passive Stage entry in insecure context must not show warning');

  // Explicit user microphone action shows exactly one concise notice
  await h.sandbox.startChordListener({ trigger: 'user_action' });
  await h.sandbox.startChordListener({ trigger: 'user_action' });
  assert.strictEqual(h.toastContainer.children.length, 1, 'explicit mic action shows at most one notice');
  const textNode = h.toastContainer.children[0].querySelector('.qc-toast-text');
  assert(textNode.textContent.includes('HTTPS'), 'notice explains HTTPS requirement');
});

test('R2-07: Notice clears when user clicks dismiss button or when condition resolves', async () => {
  const h = createDomToastHarness({ isSecureContext: false, mediaDevices: undefined });

  await h.sandbox.startChordListener({ trigger: 'user_action' });
  assert.strictEqual(h.toastContainer.children.length, 1);

  const dismissBtn = h.toastContainer.children[0].querySelector('.qc-toast-dismiss');
  assert(dismissBtn, 'notice must render an accessible dismiss button');
  assert.strictEqual(dismissBtn.getAttribute('aria-label'), 'Dismiss notice');
  dismissBtn.click();
  assert.strictEqual(h.toastContainer.children.length, 0, 'clicking dismiss must clear the notice');
  assert.strictEqual(h.sandbox._qcNoticeStats.dismissed, 1);
});

test('R2-08b: #toastContainer in index.html has accessible region semantics and launchDrillOnStage does not double-fire startChordListener', () => {
  assert(htmlSource.includes('id="toastContainer"') && htmlSource.includes('role="region"') && htmlSource.includes('aria-label="Notifications"'));
  assert(htmlSource.includes("startChordListener({ trigger: 'auto_stage_entry' })"));
  assert(!/switchTab\('stage'\);\s*renderAll\(\);\s*\/\/ Auto-enable Real-Time Chord & Strum Listening on every Learn drill!\s*if \(!state\.listenEnabled\) \{\s*startChordListener\(\);/.test(htmlSource),
    'launchDrillOnStage must not immediately double-fire startChordListener after switchTab(stage)');
});
