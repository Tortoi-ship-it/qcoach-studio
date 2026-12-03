/**
 * QCoach Studio — Visual Fidelity V1 Correction 01 Automated Verification Suite
 * Task ID: QCOACH-VISUAL-FIDELITY-V1-CORRECTION-01
 *
 * Covers:
 * - C01: Wait for Me canonical state (`state.waitModeEnabled`), single-delegate dock proxy,
 *        synchronized label & aria-pressed, centralized single OFF->ON genuine song Recent
 *        recording, negative tests (OFF, non-song, rerender/sync/select), and guest/account isolation.
 * - C02: Full Stage title visibility at mobile widths (no ellipsis/nowrap/truncate on
 *        `.qc-stage-shell-title` or `#qcStageShellTitle`) + runtime geometry/screenshot evidence.
 * - C03: Real same-session R13-05 browser verification script + continuous-session trace evidence
 *        with shared runId and accurate supplemental-evidence labelling.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const vf = require(path.join(ROOT, 'src/core/visual-fidelity.js'));

function createMemoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    clear: () => m.clear()
  };
}

// C01.1..C01.6: Canonical state.waitModeEnabled & centralized single OFF->ON Recent recording
test('C01: Wait for Me uses canonical state.waitModeEnabled, dock proxy delegates once, and OFF->ON records Recent once for genuine songs only', () => {
  // Zero stale `state.waitMode` (without Enabled/Paused) references anywhere in index.html
  const staleMatches = html.match(/state\.waitMode(?![A-Za-z0-9_])/g) || [];
  assert.strictEqual(staleMatches.length, 0, `Found stale state.waitMode references: ${staleMatches}`);

  // Verify syncDockWaitButton reads state.waitModeEnabled
  const syncStart = html.indexOf('function syncDockWaitButton()');
  assert(syncStart > 0, 'Missing syncDockWaitButton()');
  const syncSnippet = html.slice(syncStart, syncStart + 500);
  assert(syncSnippet.includes('state.waitModeEnabled'), 'syncDockWaitButton must read state.waitModeEnabled');

  // Verify dockWaitBtn delegates strictly once to origWaitBtn.click() with no separate record call
  const dockStart = html.indexOf('if (dockWaitBtn && origWaitBtn)');
  assert(dockStart > 0, 'Missing dockWaitBtn delegation block');
  const dockSnippet = html.slice(dockStart, dockStart + 260);
  assert(dockSnippet.includes('origWaitBtn.click()'), 'Dock proxy must delegate to origWaitBtn.click()');
  assert(!dockSnippet.includes('recordCurrentSongIfGenuineSongSession'), 'Dock proxy must not separately record Recent');

  // Verify live browser C01 verification artifact recorded exact single-transition behaviour
  const c01Path = path.join(ROOT, 'R13_GATE_SUPPLEMENTAL_EVIDENCE', 'c01_wait_for_me_browser_verification.json');
  assert(fs.existsSync(c01Path), 'Missing C01 browser verification JSON');
  const c01 = JSON.parse(fs.readFileSync(c01Path, 'utf8'));
  assert.strictEqual(c01.status, 'PASS');
  assert.strictEqual(c01.results.afterSelectCalls, 0);
  assert.strictEqual(c01.results.step1.waitModeEnabled, true);
  assert.strictEqual(c01.results.step1.origPressed, 'true');
  assert.strictEqual(c01.results.step1.dockPressed, 'true');
  assert.strictEqual(c01.results.step1.dockLabel, 'Wait for Me · On');
  assert.strictEqual(c01.results.step1.callCount, 1);
  assert.strictEqual(c01.results.step2.waitModeEnabled, false);
  assert.strictEqual(c01.results.step2.dockPressed, 'false');
  assert.strictEqual(c01.results.step2.callCount, 1);
  assert.strictEqual(c01.results.step3.waitModeEnabled, true);
  assert.strictEqual(c01.results.step3.dockPressed, 'true');
  assert.strictEqual(c01.results.step3.callCount, 2);
  assert.strictEqual(c01.results.step4.waitModeEnabled, false);
  assert.strictEqual(c01.results.step4.callCount, 2);
  assert.strictEqual(c01.results.step5NonSongOn.callCount, 2);
  assert.strictEqual(c01.results.afterRerenderCalls, 2);

  // Verify guest vs signed-in account Recent isolation remains intact
  const store = createMemoryStorage();
  vf.recordGenuineSongPlay('song_alpha', { storage: store, user: null, now: 100 });
  vf.recordGenuineSongPlay('song_beta', { storage: store, user: { id: 'acct-1' }, now: 200 });
  assert.deepStrictEqual(vf.getRecentSongs({ storage: store, user: null }).map((r) => r.id), ['song_alpha']);
  assert.deepStrictEqual(vf.getRecentSongs({ storage: store, user: { id: 'acct-1' } }).map((r) => r.id), ['song_beta']);
  assert.deepStrictEqual(vf.getRecentSongs({ storage: store, user: { id: 'acct-2' } }), []);
});

// C02.1..C02.4: Full Stage title visibility at mobile widths (360x800 & 390x844)
test('C02: #qcStageShellTitle and .qc-stage-shell-title allow full mobile wrapping without ellipsis/clipping and have 360x800 & 390x844 evidence', () => {
  const cssStart = html.indexOf('.qc-stage-shell-title {');
  assert(cssStart > 0, 'Missing .qc-stage-shell-title CSS rule');
  const cssBlock = html.slice(cssStart, html.indexOf('}', cssStart));
  assert(!cssBlock.includes('text-overflow: ellipsis'), '.qc-stage-shell-title must not use text-overflow: ellipsis');
  assert(!cssBlock.includes('white-space: nowrap'), '.qc-stage-shell-title must not use white-space: nowrap');
  assert(!cssBlock.includes('overflow: hidden'), '.qc-stage-shell-title must not use overflow: hidden');

  const titleTagMatch = html.match(/<div id="qcStageShellTitle"[^>]*>/);
  assert(titleTagMatch, 'Missing #qcStageShellTitle element');
  assert(!titleTagMatch[0].includes('truncate'), '#qcStageShellTitle must not carry Tailwind truncate class');

  for (const vp of ['360x800', '390x844']) {
    const jsonPath = path.join(ROOT, 'R13_GATE_SUPPLEMENTAL_EVIDENCE', `c02_r13_09_long_title_${vp}.json`);
    const pngPath = path.join(ROOT, 'R13_GATE_SUPPLEMENTAL_EVIDENCE', `c02_r13_09_long_title_${vp}.png`);
    assert(fs.existsSync(jsonPath) && fs.existsSync(pngPath), `Missing C02 evidence for ${vp}`);
    const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    assert.strictEqual(data.viewport, vp);
    assert.strictEqual(data.audit.title.innerText, data.titleSourceString);
    assert.strictEqual(data.audit.title.whiteSpace, 'normal');
    assert.notStrictEqual(data.audit.title.textOverflow, 'ellipsis');
    assert.notStrictEqual(data.audit.title.overflow, 'hidden');
    assert(data.audit.title.renderedLineCount >= 2, `${vp} must paint >=2 wrapped lines`);
    assert.strictEqual(data.audit.visibleBarReadoutCount, 1);
    assert.strictEqual(data.audit.horizontalOverflow, false);
    assert.deepStrictEqual(data.audit.clippingOrOverlap, []);
  }
});

// C03.1..C03.4: Real same-session R13-05 browser lifecycle script & shared-runId evidence
test('C03: Runnable same-session browser verification script and 5-step continuous-session R13-05 trace share one runId and verify every transition', () => {
  const scriptPath = path.join(ROOT, 'scripts', 'verify_r13_same_session_and_c01_c02.py');
  assert(fs.existsSync(scriptPath), 'Missing runnable same-session browser verification script');

  const tracePath = path.join(ROOT, 'R13_GATE_SUPPLEMENTAL_EVIDENCE', 'c03_r13_05_same_session_trace.json');
  assert(fs.existsSync(tracePath), 'Missing C03 same-session trace JSON');
  const trace = JSON.parse(fs.readFileSync(tracePath, 'utf8'));

  assert(typeof trace.runId === 'string' && trace.runId.startsWith('vf-c01-'), 'Missing shared runId');
  assert.strictEqual(trace.samePageSameDomVerified, true, 'All steps must share the same page and DOM node');
  assert.strictEqual(trace.stepCount, 5, 'Must include all 5 sequential steps');
  assert(trace.evidenceLabel.toLowerCase().includes('developer supplemental evidence'), 'Must label evidence accurately');
  assert(trace.r13GateStatus.includes('NOT ACCEPTED'), 'Must not claim R1.3 architect acceptance');

  const stepKeys = trace.steps.map((s) => s.step);
  assert.deepStrictEqual(stepKeys, [
    'step1_launch',
    'step2_bar_advance',
    'step3_section_update',
    'step4_rerender',
    'step5_activity_switch'
  ]);

  // Verify real progression across steps
  assert.notStrictEqual(trace.steps[0].stageSongContextMeta, trace.steps[1].stageSongContextMeta, 'Bar readout must advance');
  assert.notStrictEqual(trace.steps[0].activeSectionBadgeText, trace.steps[2].activeSectionBadgeText, 'Section badge must update on section change');
  assert.notStrictEqual(trace.steps[0].title, trace.steps[4].title, 'Title must replace song title on activity switch');
  assert.strictEqual(trace.steps[4].activeSectionBadgeVisible, false, 'Stale song section badge must hide on activity switch');

  for (const st of trace.steps) {
    assert.strictEqual(st.visibleBarReadoutCount, 1);
    assert.strictEqual(st.horizontalOverflow, false);
    assert(fs.existsSync(path.join(ROOT, st.screenshotPath)), `Missing screenshot ${st.screenshotPath}`);
    const stepJsonPath = path.join(ROOT, st.screenshotPath.replace(/\.png$/, '.json'));
    const stepSidecar = JSON.parse(fs.readFileSync(stepJsonPath, 'utf8'));
    assert.strictEqual(stepSidecar.runId, trace.runId, 'Every step sidecar must carry the exact shared runId');
  }
});
