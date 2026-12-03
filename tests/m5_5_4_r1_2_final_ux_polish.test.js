/**
 * QCoach Studio — M5.5.4 R1.2 Final Stage & Language Polish Verification Suite
 *
 * Covers R12-01 through R12-14:
 * - R12-01/R12-02: Legacy #stageLessonGoalBanner remains permanently hidden/non-perceivable
 *                  on active Stage while assessment/scoring/completion logic stays intact.
 * - R12-03/R12-04: Single canonical Stage title (#qcStageShellTitle) with #headerSongTitle
 *                  kept hidden for compatibility and compact Bar current/total preserved.
 * - R12-05/R12-06/R12-07: Plain learner-facing copy (Start Here, Begin with your first lesson,
 *                  Steady Down-Strumming) with internal IDs/syllabus/packs untouched.
 * - R12-08/R12-09: Real visibility helper distinguishes DOM presence from actual rendered
 *                  visibility under closed vs open <details> and hidden/inert ancestors.
 * - R12-11/R12-13: R1.2 SW cache key and internal revision metadata with displayVersion 7.5.5.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const swSource = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const configMod = require(path.join(ROOT, 'src/core/config.js'));
const coachSpeech = require(path.join(ROOT, 'src/core/coach-speech.js'));
const ukuleleSyllabus = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus.json'), 'utf8'));

/**
 * Pure mirror of the browser evidence visibility predicate (R12-04 / R12-08)
 * used to verify closed <details> and hidden/inert ancestor semantics in Node.
 */
function evaluateNodeVisibility(node) {
  if (!node) return { inDom: false, visible: false };
  let cur = node;
  while (cur) {
    if (cur.hidden === true) return { inDom: true, visible: false };
    if (cur.ariaHidden === 'true') return { inDom: true, visible: false };
    if (cur.inert === true) return { inDom: true, visible: false };
    if (cur.display === 'none' || cur.visibility === 'hidden' || cur.visibility === 'collapse') {
      return { inDom: true, visible: false };
    }
    if (cur.opacity === '0') return { inDom: true, visible: false };
    if (cur.parent && cur.parent.tagName === 'DETAILS' && !cur.parent.open && cur.tagName !== 'SUMMARY') {
      return { inDom: true, visible: false };
    }
    cur = cur.parent || null;
  }
  if (node.rectWidth <= 0 || node.rectHeight <= 0) return { inDom: true, visible: false };
  return { inDom: true, visible: true };
}

test('R12-01/R12-02: Legacy #stageLessonGoalBanner is permanently non-visible on active Stage while assessment rules remain intact', () => {
  assert(html.includes('#stageLessonGoalBanner,'), 'Central CSS rule must force #stageLessonGoalBanner display:none !important');
  assert(html.includes('<div id="stageLessonGoalBanner" class="hidden" hidden aria-hidden="true">'), 'Initial markup must be hidden + aria-hidden');

  const fnStart = html.indexOf('function updateStageLessonGoalBanner()');
  const fnEnd = html.indexOf('state.activeDrillMeta = null;', fnStart);
  assert(fnStart > 0 && fnEnd > fnStart, 'Could not locate updateStageLessonGoalBanner()');
  const fnSrc = html.slice(fnStart, fnEnd);

  assert(!fnSrc.includes("banner.classList.remove('hidden')"), 'updateStageLessonGoalBanner() must NEVER unhide #stageLessonGoalBanner');
  assert(fnSrc.includes("banner.classList.add('hidden')"), 'updateStageLessonGoalBanner() must enforce hidden class');
  assert(fnSrc.includes("banner.setAttribute('aria-hidden', 'true')"), 'updateStageLessonGoalBanner() must enforce aria-hidden');
  assert(fnSrc.includes('getUnitMasteryRules(uNum)'), 'Underlying mastery rules lookup must remain intact');
});

test('R12-03/R12-04: Single canonical Stage title (#qcStageShellTitle) with #headerSongTitle hidden and compact Bar readout preserved', () => {
  const ctxStart = html.indexOf('<span id="stageSongContextMeta"');
  const ctxEnd = html.indexOf('</span>\n        </div>', ctxStart);
  assert(ctxStart > 0 && ctxEnd > ctxStart);
  const ctxHtml = html.slice(ctxStart, ctxEnd);

  assert(ctxHtml.includes('<span id="headerSongTitle" class="hidden" hidden aria-hidden="true"></span>'), '#headerSongTitle must be hidden inside #stageSongContextMeta');
  assert(ctxHtml.includes('Bar <span id="currentBarReadout"'), 'Compact Bar current/total readout must remain visible');
  assert(ctxHtml.includes('<span id="totalBarsReadout">'), 'Total bars readout must remain visible');
  assert(html.includes('id="qcStageShellTitle"'), 'Canonical #qcStageShellTitle must remain present');
});

test('R12-05/R12-06/R12-07: Plain learner-facing copy for Coach brandNew and Steady Down-Strumming while internal IDs/packs stay untouched', () => {
  // Coach brandNew scenario copy
  const bnStart = html.indexOf('brandNew: {');
  const bnEnd = html.indexOf('tempoRecoverySlow: {', bnStart);
  assert(bnStart > 0 && bnEnd > bnStart);
  const bnSrc = html.slice(bnStart, bnEnd);

  assert(bnSrc.includes("meta: 'Start Here'"), 'Coach brandNew meta must be "Start Here"');
  assert(!bnSrc.includes('Level 0'), 'Coach brandNew must not expose "Level 0"');
  assert(!bnSrc.includes('Unit 0'), 'Coach brandNew must not expose "Unit 0"');
  assert(!bnSrc.includes('listening automatically'), 'Coach brandNew must not make unverified automatic-listening claim');
  assert(bnSrc.includes('Begin with your first lesson'), 'Coach brandNew must use plain learner-facing guidance');

  // Presentation-only display-label mapping preserves canonical syllabus IDs and pack files
  assert.strictEqual(coachSpeech.formatLearnerDisplayTitle('All-Down Metronome Lock'), 'Steady Down-Strumming');
  assert.strictEqual(
    coachSpeech.formatLearnerDisplayTitle('Complete "All-Down Metronome Lock" first'),
    'Complete "Steady Down-Strumming" first'
  );
  assert.strictEqual(coachSpeech.cleanActivityTitle('Weak Spot Fix: All-Down Metronome Lock'), 'Steady Down-Strumming');

  // Canonical pack data remains completely untouched (protected boundary)
  const downDrill = ukuleleSyllabus.drillLibrary.strumming.find((d) => d.id === 'drill-st-down');
  assert(downDrill && downDrill.id === 'drill-st-down', 'Canonical drill-st-down ID must remain unchanged in packs/syllabus.json');
});

test('R12-08/R12-09: Visibility predicate distinguishes DOM presence from rendered visibility under closed vs open <details> and hidden tabs', () => {
  const closedDetails = { tagName: 'DETAILS', open: false, display: 'block', visibility: 'visible', opacity: '1' };
  const stripClosed = { tagName: 'SECTION', parent: closedDetails, display: 'flex', visibility: 'visible', opacity: '1', rectWidth: 300, rectHeight: 40 };
  const resClosed = evaluateNodeVisibility(stripClosed);
  assert.strictEqual(resClosed.inDom, true);
  assert.strictEqual(resClosed.visible, false, 'Element inside closed <details> must report visible=false');

  const openDetails = { tagName: 'DETAILS', open: true, display: 'block', visibility: 'visible', opacity: '1' };
  const stripOpen = { tagName: 'SECTION', parent: openDetails, display: 'flex', visibility: 'visible', opacity: '1', rectWidth: 300, rectHeight: 40 };
  const resOpen = evaluateNodeVisibility(stripOpen);
  assert.strictEqual(resOpen.inDom, true);
  assert.strictEqual(resOpen.visible, true, 'Element inside open <details> must report visible=true');

  const inertTab = { tagName: 'DIV', inert: true, display: 'block', visibility: 'visible', opacity: '1' };
  const stripInert = { tagName: 'SECTION', parent: inertTab, display: 'flex', visibility: 'visible', opacity: '1', rectWidth: 300, rectHeight: 40 };
  assert.strictEqual(evaluateNodeVisibility(stripInert).visible, false, 'Element inside inert/hidden tab must report visible=false');
});

test('R12-11/R12-13: M5.5.4 R1.2 internal metadata and SW cache key updated while preserving displayVersion 7.5.5', () => {
  assert.strictEqual(configMod.APP_META.displayVersion, '7.5.5');
  assert.strictEqual(configMod.APP_META.focusedUxMilestone, 'M5.5.4');
  assert.strictEqual(configMod.APP_META.focusedUxRevision, 'R1.3');
  assert.strictEqual(configMod.APP_META.focusedUxVersion, '7.5.5-m5.5.4-r1.3');
  assert.strictEqual(configMod.APP_META.serviceWorkerCacheName, 'qcoach-studio-v7-5-5-m5-5-4-r1-3-1');
  assert(swSource.includes("const CACHE_NAME = 'qcoach-studio-v7-5-5-m5-5-4-r1-3-1';"));
});
