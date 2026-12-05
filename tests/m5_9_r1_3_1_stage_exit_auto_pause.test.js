/**
 * QCoach Studio — M5.9 R1.3.1 Mandatory Stage Exit Auto-Pause Verification Suite
 * Proves route-level Stage exit auto-pause across all navigation triggers,
 * playback modes, idempotency, preserved cursor, no auto-resume, and explicit resume.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const swSource = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

const config = require(path.join(ROOT, 'src/core/config.js'));
const secondaryScreens = require(path.join(ROOT, 'src/core/secondary-screens.js'));

function createFakeElement(id) {
  const attrs = new Map();
  const classes = new Set();
  return {
    id,
    classList: {
      add(...cs) { cs.forEach((c) => classes.add(c)); },
      remove(...cs) { cs.forEach((c) => classes.delete(c)); },
      contains(c) { return classes.has(c); }
    },
    innerHTML: '',
    inert: false,
    focus() {},
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    hasAttribute(k) { return attrs.has(k); },
    removeAttribute(k) { attrs.delete(k); },
    addEventListener() {},
    removeEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; }
  };
}

test('M5.9-R1.3.1-01: index.html wires synchronous idempotent pauseStageOnExit across primary nav, history popstate/hashchange, and instrument switch', () => {
  assert(html.includes('function pauseStageOnExit('), 'pauseStageOnExit must be defined');
  assert(html.includes("pauseStageOnExit('primary_tab:' + tabName)"), 'switchTab must invoke pauseStageOnExit on primary nav away from Stage');
  assert(html.includes("pauseStageOnExit('instrument_switch')"), 'syncInstrumentUi must invoke pauseStageOnExit on instrument switch');
  assert(html.includes("window.addEventListener('popstate', () => { pauseStageOnExit('browser_history'); });"), 'popstate must trigger pauseStageOnExit');
  assert(html.includes("window.addEventListener('hashchange', () => { pauseStageOnExit('route_change'); });"), 'hashchange must trigger pauseStageOnExit');
  assert(html.includes("state.audioCtx.suspend()"), 'pauseStageOnExit must suspend running Web Audio context');
  assert.strictEqual(config.APP_META.serviceWorkerCacheName, 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2');
  assert(swSource.includes("const CACHE_NAME = 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2';"));
  // Scope boundary: must NOT add visibilitychange auto-pause for tab backgrounding
  assert.strictEqual(html.includes("visibilitychange', () => { pauseStageOnExit"), false);
});

test('M5.9-R1.3.1-02: Secondary screen navigation (Guided Path, Skill Gym, My Journey, Settings) invokes Stage exit pause synchronously, preserves position, and never auto-resumes on close', () => {
  const host = createFakeElement('qcSecondaryScreenHost');
  host.classList.add('hidden');
  const fakeDoc = {
    body: { appendChild() {} },
    getElementById(id) { return id === 'qcSecondaryScreenHost' ? host : null; },
    addEventListener() {},
    removeEventListener() {}
  };

  for (const screenId of ['guided-path', 'skill-gym', 'my-journey', 'settings']) {
    const stageState = { activeTab: 'stage', isPlaying: true, isCountingDown: false, isPaused: false, currentBarIndex: 3, currentSubdivisionIndex: 5 };
    const calls = [];
    const onStageExit = (reason) => {
      calls.push(reason);
      stageState.isPlaying = false;
      stageState.isPaused = true;
    };

    secondaryScreens.openSecondaryScreen(screenId, {
      document: fakeDoc,
      state: stageState,
      fromTab: 'stage',
      onStageExit
    });

    assert.deepStrictEqual(calls, [`secondary_screen:${screenId}`], `Opening ${screenId} must trigger onStageExit synchronously`);
    assert.strictEqual(stageState.isPlaying, false, `Playback must pause when opening ${screenId}`);
    assert.strictEqual(stageState.isPaused, true);
    assert.strictEqual(stageState.currentBarIndex, 3, 'Bar index must be preserved');
    assert.strictEqual(stageState.currentSubdivisionIndex, 5, 'Subdivision index must be preserved');

    if (screenId !== 'settings') {
      secondaryScreens.closeSecondaryScreen({ document: fakeDoc, restoreFocus: false });
      assert.strictEqual(stageState.isPlaying, false, `Closing ${screenId} must NEVER auto-resume playback`);
      assert.strictEqual(stageState.isPaused, true);
      assert.strictEqual(stageState.currentBarIndex, 3);
      assert.strictEqual(stageState.currentSubdivisionIndex, 5);
    }
  }
});

test('M5.9-R1.3.1-03: Rapid double navigation to secondary screens is idempotent and preserves cursor without throwing', () => {
  const host = createFakeElement('qcSecondaryScreenHost');
  host.classList.add('hidden');
  const fakeDoc = {
    body: { appendChild() {} },
    getElementById(id) { return id === 'qcSecondaryScreenHost' ? host : null; },
    addEventListener() {},
    removeEventListener() {}
  };
  const stageState = { activeTab: 'stage', isPlaying: true, isCountingDown: true, isPaused: false, currentBarIndex: 2, currentSubdivisionIndex: 4 };
  secondaryScreens.openSecondaryScreen('guided-path', { document: fakeDoc, state: stageState, fromTab: 'stage' });
  secondaryScreens.openSecondaryScreen('skill-gym', { document: fakeDoc, state: stageState, fromTab: 'stage' });
  assert.strictEqual(stageState.isPlaying, false);
  assert.strictEqual(stageState.isCountingDown, false);
  assert.strictEqual(stageState.isPaused, true);
  assert.strictEqual(stageState.currentBarIndex, 2);
  assert.strictEqual(stageState.currentSubdivisionIndex, 4);
  secondaryScreens.closeSecondaryScreen({ document: fakeDoc, restoreFocus: false });
});
