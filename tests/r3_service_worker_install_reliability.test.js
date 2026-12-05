'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const SW_PATH = path.join(ROOT, 'sw.js');
const swSource = fs.readFileSync(SW_PATH, 'utf8');

const EXPECTED_CACHE_NAME = 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2';
const PREDECESSOR_CACHE_NAME = 'qcoach-studio-v7-5-5-m5-5-4-r1-3-1';
const UNRELATED_CACHE_NAME = 'other-app-cache';

function extractDeclaredCoreAssets(source) {
  const m = source.match(/const CORE_ASSETS = \[([\s\S]*?)\];/);
  assert(m, 'sw.js must declare CORE_ASSETS');
  return Array.from(m[1].matchAll(/'([^']+)'/g)).map((x) => x[1]);
}

function createSwInstallVm({
  initialCaches = {},
  addAllImpl = null,
  deleteImpl = null
} = {}) {
  const listeners = {};
  const eventOrder = [];
  const openedCaches = [];
  const deletedCaches = [];
  const addAllCalls = [];
  let skipWaitingCalled = 0;
  let clientsClaimCalled = 0;

  const cacheStore = new Map();
  for (const [name, entries] of Object.entries(initialCaches)) {
    cacheStore.set(name, new Map(Object.entries(entries)));
  }

  const cachesMock = {
    open: async (name) => {
      eventOrder.push(`caches.open:${name}`);
      openedCaches.push(name);
      if (!cacheStore.has(name)) cacheStore.set(name, new Map());
      const map = cacheStore.get(name);
      return {
        addAll: async (assets) => {
          eventOrder.push('cache.addAll:start');
          addAllCalls.push({ name, assets: Array.from(assets) });
          if (addAllImpl) {
            await addAllImpl(assets, map, eventOrder);
          } else {
            for (const asset of assets) {
              map.set(asset, { status: 200, asset });
            }
          }
          eventOrder.push('cache.addAll:resolved');
        },
        put: async (req, res) => {
          map.set(typeof req === 'string' ? req : req.url, res);
        },
        match: async (req) => map.get(typeof req === 'string' ? req : req.url)
      };
    },
    keys: async () => Array.from(cacheStore.keys()),
    delete: async (name) => {
      eventOrder.push(`caches.delete:${name}`);
      deletedCaches.push(name);
      if (deleteImpl) {
        return await deleteImpl(name, cacheStore);
      }
      return cacheStore.delete(name);
    },
    match: async () => undefined
  };

  const selfMock = {
    location: { origin: 'https://example.github.io' },
    addEventListener: (type, fn) => {
      listeners[type] = fn;
    },
    skipWaiting: () => {
      eventOrder.push('self.skipWaiting');
      skipWaitingCalled += 1;
      return Promise.resolve();
    },
    clients: {
      claim: () => {
        eventOrder.push('self.clients.claim');
        clientsClaimCalled += 1;
        return Promise.resolve();
      }
    }
  };

  vm.runInNewContext(swSource, {
    self: selfMock,
    caches: cachesMock,
    fetch: async () => ({ status: 200, clone() { return { status: 200 }; } }),
    Promise,
    Map,
    Set,
    console
  }, { filename: 'sw.js' });

  function triggerInstall() {
    assert.strictEqual(typeof listeners.install, 'function', 'sw.js must register an install listener');
    const waitUntilPromises = [];
    const installEvent = {
      waitUntil: (p) => {
        waitUntilPromises.push(p);
      }
    };
    listeners.install(installEvent);
    return waitUntilPromises;
  }

  return {
    cacheStore,
    eventOrder,
    openedCaches,
    deletedCaches,
    addAllCalls,
    getSkipWaitingCalled: () => skipWaitingCalled,
    getClientsClaimCalled: () => clientsClaimCalled,
    triggerInstall
  };
}

test('R3-SUCCESS: install tracks full async lifecycle via waitUntil, precaches all CORE_ASSETS, calls skipWaiting() once strictly after addAll resolves, and retains candidate cache', async () => {
  const declaredAssets = extractDeclaredCoreAssets(swSource);
  let resolveAddAll;
  const addAllGate = new Promise((resolve) => { resolveAddAll = resolve; });

  const env = createSwInstallVm({
    initialCaches: {
      [PREDECESSOR_CACHE_NAME]: { './index.html': { status: 200, version: 'prev' } },
      [UNRELATED_CACHE_NAME]: { './other.js': { status: 200, owner: 'other-app' } }
    },
    addAllImpl: async (assets, map) => {
      await addAllGate;
      for (const a of assets) {
        map.set(a, { status: 200, asset: a });
      }
    }
  });

  const waitPromises = env.triggerInstall();
  assert.strictEqual(waitPromises.length, 1, 'install must register exactly one promise with event.waitUntil');
  assert(waitPromises[0] && typeof waitPromises[0].then === 'function', 'waitUntil argument must be a Promise');

  // Allow microtasks up to addAllGate to settle; skipWaiting MUST NOT have run yet.
  await new Promise((r) => setImmediate(r));
  assert.deepStrictEqual(env.openedCaches, [EXPECTED_CACHE_NAME], 'caches.open(CACHE_NAME) must be called');
  assert.strictEqual(env.addAllCalls.length, 1, 'cache.addAll must be invoked once');
  assert.deepStrictEqual(env.addAllCalls[0].assets, declaredAssets, 'cache.addAll must receive the complete declared CORE_ASSETS list');
  assert.strictEqual(env.getSkipWaitingCalled(), 0, 'self.skipWaiting() must NOT be called before cache.addAll resolves');

  // Now resolve cache.addAll and await full install completion
  resolveAddAll();
  await waitPromises[0];

  assert.strictEqual(env.getSkipWaitingCalled(), 1, 'self.skipWaiting() must be called exactly once after addAll resolves');
  assert.deepStrictEqual(env.deletedCaches, [], 'successful install must not delete candidate or any other cache');
  assert.strictEqual(env.cacheStore.has(EXPECTED_CACHE_NAME), true, 'candidate cache must remain populated');
  assert.deepStrictEqual(env.eventOrder, [
    `caches.open:${EXPECTED_CACHE_NAME}`,
    'cache.addAll:start',
    'cache.addAll:resolved',
    'self.skipWaiting'
  ]);
});

test('R3-FAILURE: failed cache.addAll rejects waitUntil with original error, skips skipWaiting, deletes only candidate cache, and leaves predecessor and unrelated caches untouched', async () => {
  const precacheError = new Error('Simulated network failure while precaching ./src/coach/coach-integration.js');
  const prevEntry = { status: 200, body: 'active-predecessor-shell' };
  const otherEntry = { status: 200, body: 'unrelated-app-asset' };

  const env = createSwInstallVm({
    initialCaches: {
      [PREDECESSOR_CACHE_NAME]: { './index.html': prevEntry },
      [UNRELATED_CACHE_NAME]: { './other.js': otherEntry }
    },
    addAllImpl: async () => {
      throw precacheError;
    }
  });

  const waitPromises = env.triggerInstall();
  assert.strictEqual(waitPromises.length, 1, 'install must register a promise with event.waitUntil');

  await assert.rejects(
    () => waitPromises[0],
    (err) => {
      assert.strictEqual(err, precacheError, 'waitUntil promise must reject with the exact original precache error');
      return true;
    }
  );

  assert.strictEqual(env.getSkipWaitingCalled(), 0, 'self.skipWaiting() must NOT be called on precache failure');
  assert.strictEqual(env.getClientsClaimCalled(), 0, 'activation / clients.claim() must NOT run as a consequence of failed install');
  assert.deepStrictEqual(env.deletedCaches, [EXPECTED_CACHE_NAME], 'cleanup must attempt to delete ONLY CACHE_NAME');
  assert.strictEqual(env.cacheStore.has(EXPECTED_CACHE_NAME), false, 'incomplete candidate cache must be removed');
  assert.strictEqual(env.cacheStore.has(PREDECESSOR_CACHE_NAME), true, 'active predecessor cache must remain untouched');
  assert.strictEqual(env.cacheStore.get(PREDECESSOR_CACHE_NAME).get('./index.html'), prevEntry, 'predecessor cache contents must remain intact');
  assert.strictEqual(env.cacheStore.has(UNRELATED_CACHE_NAME), true, 'unrelated origin cache must remain untouched');
  assert.strictEqual(env.cacheStore.get(UNRELATED_CACHE_NAME).get('./other.js'), otherEntry, 'unrelated origin cache contents must remain intact');
});

test('R3-FAILURE-CLEANUP-ERROR: best-effort candidate cache cleanup failure never masks the original precache error', async () => {
  const precacheError = new TypeError('Failed to fetch ./packs/syllabus.json');
  const cleanupError = new Error('Simulated Quota/Storage error during caches.delete');

  const env = createSwInstallVm({
    initialCaches: {
      [PREDECESSOR_CACHE_NAME]: { './index.html': { status: 200, body: 'keep' } },
      [UNRELATED_CACHE_NAME]: { './other.js': { status: 200, body: 'keep' } }
    },
    addAllImpl: async () => {
      throw precacheError;
    },
    deleteImpl: async () => {
      throw cleanupError;
    }
  });

  const waitPromises = env.triggerInstall();
  assert.strictEqual(waitPromises.length, 1);

  await assert.rejects(
    () => waitPromises[0],
    (err) => {
      assert.strictEqual(err, precacheError, 'original precache error must be preserved even when caches.delete rejects');
      assert.notStrictEqual(err, cleanupError, 'cleanup error must not mask original precache error');
      return true;
    }
  );

  assert.strictEqual(env.getSkipWaitingCalled(), 0, 'self.skipWaiting() must NOT be called');
  assert.deepStrictEqual(env.deletedCaches, [EXPECTED_CACHE_NAME], 'cleanup must only attempt deleting CACHE_NAME');
  assert.strictEqual(env.cacheStore.has(PREDECESSOR_CACHE_NAME), true, 'predecessor cache remains untouched');
  assert.strictEqual(env.cacheStore.has(UNRELATED_CACHE_NAME), true, 'unrelated cache remains untouched');
});
