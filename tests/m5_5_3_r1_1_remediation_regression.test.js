/**
 * QCoach Studio — M5.5.3 R1.1 Remediation Regression Suite
 *
 * Verifies all three independent architect findings:
 * - F-01 (R11-CTA-01..04): Eliminates duplicate prominent green Continue CTA in Guided Path
 *   when nextStep.item.id === unifiedVm.nextAction.targetId (actionType === 'drill'), while
 *   preserving the active lesson tile, lock/prerequisite semantics, and subordinate non-drill fallback.
 * - F-02 (R11-A11Y-01..04): Verifies #m5LiveAnnouncer is placed outside #learnAchievementsDisclosure
 *   and outside any hidden/aria-hidden/inert ancestor, retains sr-only + aria-live="polite" +
 *   aria-atomic="true", and announces newly unlocked awards once via real achievement-ui.js.
 * - F-03 (R11-DOC-01..03): Verifies root README.md accurately describes M5.5.3 R1.1 and
 *   qcoach-studio-v7-5-5-m5-5-3, and root FILE_CHANGE_INVENTORY.md is explicitly historical.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
const legacyInventory = fs.readFileSync(path.join(ROOT, 'FILE_CHANGE_INVENTORY.md'), 'utf8');

const dashboardMod = require(path.join(ROOT, 'src/core/dashboard.js'));
const achievementUiMod = require(path.join(ROOT, 'src/core/achievement-ui.js'));
const UKULELE_SYLLABUS = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus.json'), 'utf8'));

/**
 * Balanced <details>...</details> extractor so nested disclosures cannot fool a naive indexOf('</details>').
 */
function extractBalancedDetailsBlock(source, openTagSubstring) {
  const start = source.indexOf(openTagSubstring);
  assert(start >= 0, `Could not find ${openTagSubstring}`);
  const tokenRe = /<details\b[^>]*>|<\/details>/gi;
  tokenRe.lastIndex = start;
  let depth = 0;
  let match;
  while ((match = tokenRe.exec(source)) !== null) {
    if (match[0].toLowerCase().startsWith('<details')) {
      depth += 1;
    } else {
      depth -= 1;
      if (depth === 0) {
        return source.slice(start, tokenRe.lastIndex);
      }
    }
  }
  assert.fail(`Unbalanced <details> tag starting at ${openTagSubstring}`);
}

/**
 * Extracts the real Guided Path current-focus header rendering logic from renderLearnPathView()
 * and executes it against a real canonical QCoach.dashboard view model or controlled VM.
 */
function runRealGuidedHeaderSnippet(unifiedVm, nextStep) {
  const s = html.indexOf('          const canonicalNext = (unifiedVm && unifiedVm.nextAction)');
  const e = html.indexOf('          unitsWrap.appendChild(unitTrack);', s);
  assert(s > 0 && e > s, 'Could not locate Guided Path current-focus header snippet in index.html');
  const snippet = html.slice(s, e);

  const unitTrack = { innerHTML: '' };
  const activeUnit = UKULELE_SYLLABUS.guidedUnits[0];
  const ctx = {
    unifiedVm,
    nextStep,
    activeUnit,
    passedInUnit: 0,
    unitRules: { passPct: 65 },
    stepsHtml: `<button type="button" data-guided-id="${nextStep.item.id}" class="guided-node-btn">Tile: ${nextStep.item.title}</button>`,
    unitTrack
  };
  vm.createContext(ctx);
  vm.runInContext(snippet, ctx);
  return unitTrack.innerHTML;
}

// ============================================================================
// R11-CTA-01..04: One obvious next-action CTA; no duplicate green Continue CTA
// ============================================================================
test('R11-CTA-01/02/03: Duplicate green Continue CTA is suppressed when Guided Path nextStep matches canonical hero drill target, while lesson tile stays intact', () => {
  // Build real canonical view model via QCoach.dashboard (no forked recommendation logic)
  const canonicalVm = dashboardMod.buildDashboardViewModel({
    instrumentId: 'ukulele',
    syllabus: UKULELE_SYLLABUS,
    user: null,
    isLessonPassed: () => false,
    isLessonUnlocked: (id) => UKULELE_SYLLABUS.guidedUnits[0].lessonIds.includes(id),
    syncStatus: { state: 'guest_local' }
  });
  assert.strictEqual(canonicalVm.nextAction.actionType, 'drill');
  const targetId = canonicalVm.nextAction.targetId;
  const targetItem = UKULELE_SYLLABUS.drillLibrary.chords.find((d) => d.id === targetId) || { id: targetId, title: canonicalVm.nextAction.title };

  const renderedHtml = runRealGuidedHeaderSnippet(canonicalVm, { item: targetItem, unit: 1 });

  // Duplicate standalone green Continue: CTA MUST NOT be rendered
  assert(!renderedHtml.includes('▶ Continue:'), 'Duplicate standalone Continue: CTA must not render when matching canonical hero target');
  assert(!renderedHtml.includes('bg-emerald-500'), 'High-emphasis green CTA class must not appear in Guided Path header');
  // Lesson tile inside stepsHtml MUST remain present and bound to data-guided-id
  assert(renderedHtml.includes(`data-guided-id="${targetId}"`), 'Active Guided Path lesson tile must remain present and actionable');
  // M5.5.4 R1.1 F-02: Jump-grade test-out button removed from primary unit header, preserved in collapsed Your progress roadmap
  assert(!renderedHtml.includes('Jump to Grade'), 'Primary unit header must not show competing Jump to Grade button');
  assert(html.includes('unit-testout-btn'), 'Unit test-out button must remain available inside collapsed roadmap');
});

test('R11-CTA-04: Non-drill canonical hero target keeps Guided Path action visually subordinate (never a competing green hero CTA)', () => {
  const firstLessonId = UKULELE_SYLLABUS.guidedUnits[0].lessonIds[0];
  const firstItem = UKULELE_SYLLABUS.drillLibrary.chords.find((d) => d.id === firstLessonId);
  const nonDrillVm = {
    nextAction: {
      actionType: 'song',
      targetId: 'song-grace',
      title: 'Amazing Grace',
      ctaLabel: 'Play Song'
    }
  };

  const renderedHtml = runRealGuidedHeaderSnippet(nonDrillVm, { item: firstItem, unit: 1 });
  assert(renderedHtml.includes('Next in Path:'), 'Subordinate pathway-specific action may appear when canonical hero targets a non-drill');
  assert(!renderedHtml.includes('bg-emerald-500'), 'Subordinate pathway action must NOT use competing hero-level green emphasis');
  assert(renderedHtml.includes('var(--qc-color-surface-raised)'), 'Subordinate pathway action must use quiet semantic surface token');
});

// ============================================================================
// R11-A11Y-01..04: Persistent #m5LiveAnnouncer outside closed <details>
// ============================================================================
test('R11-A11Y-01/02: #m5LiveAnnouncer sits outside #learnAchievementsDisclosure and outside any hidden/aria-hidden/inert ancestor', () => {
  // 1. Balanced <details> check on #learnAchievementsDisclosure
  const achDisclosure = extractBalancedDetailsBlock(html, '<details id="learnAchievementsDisclosure"');
  assert(!achDisclosure.includes('id="m5LiveAnnouncer"'), '#m5LiveAnnouncer MUST NOT be inside #learnAchievementsDisclosure');

  // 2. Verify exact single persistent element exists directly under <main>
  const matches = html.match(/id="m5LiveAnnouncer"/g) || [];
  assert.strictEqual(matches.length, 1, 'Exactly one #m5LiveAnnouncer element must exist');

  const mainStart = html.indexOf('<main ');
  const viewStageStart = html.indexOf('id="viewStage"', mainStart);
  assert(mainStart > 0 && viewStageStart > mainStart);
  const mainTopSlice = html.slice(mainStart, viewStageStart);
  assert(
    mainTopSlice.includes('<div id="m5LiveAnnouncer" class="sr-only" aria-live="polite" aria-atomic="true"></div>'),
    '#m5LiveAnnouncer must be a direct persistent child of <main> with sr-only, aria-live="polite", and aria-atomic="true"'
  );

  // Confirm <main> opening tag has no hidden, aria-hidden="true", or inert attribute
  const mainOpenTag = html.slice(mainStart, html.indexOf('>', mainStart) + 1);
  assert(!/\bhidden\b/.test(mainOpenTag), '<main> must not have hidden attribute');
  assert(!/aria-hidden="true"/.test(mainOpenTag), '<main> must not have aria-hidden="true"');
  assert(!/\binert\b/.test(mainOpenTag), '<main> must not be inert');
});

test('R11-A11Y-03/04: Newly unlocked achievement is announced once to persistent #m5LiveAnnouncer while achievements disclosure stays closed', () => {
  achievementUiMod.resetAnnouncedUnlocksForTests();
  const liveEl = { id: 'm5LiveAnnouncer', textContent: '' };
  const sampleAwards = [
    {
      awardKey: 'm5_first_clean_run:ukulele:2026-12-03',
      achievementId: 'first_clean_run',
      title: 'First Clean Run',
      rationale: 'Completed your first clean drill run.',
      instrumentId: 'ukulele',
      earnedAt: '2026-12-03T06:00:00Z'
    }
  ];

  // First render announces once
  const firstAnnounced = achievementUiMod.announceNewUnlocksOnce(sampleAwards, liveEl);
  assert.strictEqual(firstAnnounced.length, 1, 'First unlock must return 1 newly announced award');
  assert(liveEl.textContent.includes('Achievement unlocked: First Clean Run'), 'Live region must receive expected announcement text');

  // Clear liveEl and re-render with the exact same award -> must NOT emit duplicate announcement
  liveEl.textContent = '';
  const secondAnnounced = achievementUiMod.announceNewUnlocksOnce(sampleAwards, liveEl);
  assert.strictEqual(secondAnnounced.length, 0, 'Duplicate re-render of same award must return 0 newly announced awards');
  assert.strictEqual(liveEl.textContent, '', 'Live region must not receive duplicate announcement');
});

// ============================================================================
// R11-DOC-01..03: Root README & historical FILE_CHANGE_INVENTORY accuracy
// ============================================================================
test('R11-DOC-01/02/03: Root README accurately describes M5.5.3 R1.1 and qcoach-studio-v7-5-5-m5-5-3; root legacy inventory is labelled historical', () => {
  assert(readme.includes('M5.5.3 R1.1'), 'README must identify M5.5.3 R1.1 as the current corrective candidate');
  assert(readme.includes('qcoach-studio-v7-5-5-m5-5-3'), 'README must state the actual current SW cache key qcoach-studio-v7-5-5-m5-5-3');
  assert(!readme.includes('qcoach-studio-v7-5-5-m5-5-2'), 'README must not state stale M5.5.2 SW cache key as current');
  assert(readme.includes('NOT AUTHORISED'), 'README must preserve NOT AUTHORISED publication status');
  assert(readme.includes('M5_5_3_R1_1_CHANGE_INVENTORY.md'), 'README must reference M5_5_3_R1_1_CHANGE_INVENTORY.md');
  assert(legacyInventory.includes('HISTORICAL RECORD ONLY'), 'Root FILE_CHANGE_INVENTORY.md must be explicitly labelled historical');
  assert(legacyInventory.includes('M5_5_3_R1_1_CHANGE_INVENTORY.md'), 'Root FILE_CHANGE_INVENTORY.md must link to M5_5_3_R1_1_CHANGE_INVENTORY.md');
});
