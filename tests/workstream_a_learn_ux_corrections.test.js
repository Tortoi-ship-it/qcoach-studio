'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const secondaryScreensJs = fs.readFileSync(path.join(ROOT, 'src/core/secondary-screens.js'), 'utf8');

test('UX-01: Learn page retains the 6 core shortcut tiles and single horizontal Next Level Readiness bar', () => {
  const gridMatch = html.match(/<div id="learnShortcutGrid"[\s\S]*?<\/div>/);
  assert(gridMatch, 'learnShortcutGrid must exist');
  const gridHtml = gridMatch[0];

  const expectedTiles = ['guided-path', 'skill-gym', 'challenges', 'quick-test', 'my-journey', 'achievements'];
  for (const tile of expectedTiles) {
    assert(gridHtml.includes(`data-learn-shortcut="${tile}"`), `Missing retained shortcut tile: ${tile}`);
  }
  assert(!gridHtml.includes('data-learn-shortcut="next-level"'), 'Compact duplicate next-level tile must be removed from Learn');

  const tileButtons = gridHtml.match(/class="qc-shortcut-tile"/g) || [];
  assert.strictEqual(tileButtons.length, 6, 'Learn shortcut grid must contain exactly 6 tiles');

  // Exactly one horizontal Next Level Readiness bar card on Learn
  const readinessMatches = html.match(/id="learnReadinessBarCard"/g) || [];
  assert.strictEqual(readinessMatches.length, 1, 'Horizontal Next Level Readiness bar must appear exactly once');
  assert(html.includes('id="learnReadinessFill"'), 'Next Level Readiness progress bar fill preserved');
  assert(html.includes('id="btnLearnOpenReadiness"'), 'Next Level Readiness Details trigger preserved');
});

test('UX-01: Duplicated Learn page progress cards and lower Lessons/Practice/Current Lessons blocks are hidden from Learn presentation', () => {
  assert(
    /<section id="learnArtistProgressCard"[^>]*hidden[^>]*qc-learn-ux01-hidden/.test(html),
    'Standalone Your Progress card (#learnArtistProgressCard) must be hidden from Learn presentation'
  );
  assert(
    /<nav id="learnPathwayBar"[^>]*hidden[^>]*qc-learn-ux01-hidden/.test(html),
    'Lower Lessons/Practice selector (#learnPathwayBar) must be hidden from Learn presentation'
  );
  assert(
    /<div id="learnWorkspaceGrid"[^>]*hidden[^>]*qc-learn-ux01-hidden/.test(html),
    'Lower inline Current Lessons & duplicate Your progress disclosure (#learnWorkspaceGrid) must be hidden from Learn presentation'
  );
  assert(html.includes('.qc-learn-ux01-hidden {\n      display: none !important;'), 'UX-01 hidden utility class must enforce display: none');
});

test('UX-01 Preservation: Dedicated Guided Path, Skill Gym (Practice), Challenges, My Journey, Achievements, My Progress and Level Readiness routes remain intact', () => {
  for (const screenId of ['guided-path', 'skill-gym', 'challenges', 'my-journey', 'my-progress', 'achievements', 'level-readiness']) {
    assert(secondaryScreensJs.includes(`'${screenId}'`), `Dedicated secondary screen "${screenId}" must remain registered`);
  }
  // Ensure underlying Practice / Skill Gym & Lessons containers & state nodes were not deleted
  assert(html.includes('id="learnSkillGymContainer"'), 'Underlying Skill Gym / Practice container preserved');
  assert(html.includes('id="learnGuidedPathContainer"'), 'Underlying Guided Path container preserved');
  assert(html.includes('id="learnRankBadge"'), 'Authoritative rank badge state hook preserved');
  assert(html.includes('id="learnRankProgressBar"'), 'Authoritative readiness bar state hook preserved');
  assert(html.includes('id="btnM3QuickPlacement"'), 'Quick Test placement trigger preserved');
});

test('UX-02: Instrument image is repositioned upwards in identity column with compact data-backed standing tag below', () => {
  const heroMatch = html.match(/<section id="learnHeroCard"[\s\S]*?<\/section>/);
  assert(heroMatch, 'learnHeroCard must exist');
  const heroHtml = heroMatch[0];

  assert(heroHtml.includes('class="qc-learn-hero-identity-col"'), 'Hero identity column wrapper must exist');
  const artPos = heroHtml.indexOf('id="learnHeroInstrumentArt"');
  const tagPos = heroHtml.indexOf('id="learnHeroStandingTag"');
  assert(artPos > 0 && tagPos > artPos, 'Learner standing tag must appear directly below the instrument artwork');

  // CSS moves identity column upwards (flex-start) rather than vertically centered
  assert(html.includes('.qc-learn-hero-identity-col {'), 'Identity column CSS must exist');
  assert(html.includes('justify-content: flex-start;'), 'Instrument identity column must align upwards (flex-start)');
  assert(html.includes('object-fit: contain;'), 'Instrument image aspect ratio must be preserved via object-fit: contain');

  // Dynamic authoritative standing population (no invented taxonomy)
  assert(html.includes('id="learnHeroStandingLabel"'), 'Dynamic standing label element must exist');
  assert(html.includes("const standingTagEl = document.getElementById('learnHeroStandingTag')"), 'Standing tag must be dynamically synced in syncVisualFidelityLearnAndHeader');
  assert(html.includes('stats.tier.label'), 'Standing tag must read from authoritative getLearnStats().tier.label');
});

test('Theme Labels: Settings exposes three distinct user-facing themes (Dark, Medium, Light) preserving existing tokens', () => {
  assert(html.includes('data-theme-pref="dark" class="theme-pref-btn"><span class="theme-check-mark" aria-hidden="true">✓</span><span>Dark</span>'), 'Dark theme label present');
  assert(html.includes('data-theme-pref="light" class="theme-pref-btn"><span class="theme-check-mark" aria-hidden="true">✓</span><span>Medium</span>'), 'Medium theme label present on Artist Medium palette');
  assert(html.includes('data-theme-pref="bright" class="theme-pref-btn"><span class="theme-check-mark" aria-hidden="true">✓</span><span>Light</span>'), 'Light theme label present on Artist Bright ivory palette');
});
