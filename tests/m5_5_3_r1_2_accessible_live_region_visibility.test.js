/**
 * QCoach Studio — M5.5.3 R1.2 Accessible Live-Region Visibility Regression Suite
 *
 * Verifies F-R12-A11Y-01 (R12-A11Y-01, R12-A11Y-04, R12-A11Y-05):
 * - Local authored <style> block in <head> (independent of Tailwind CDN) defines `.sr-only`
 *   with visually-hidden clipping and out-of-flow rules (position:absolute, 1px x 1px,
 *   overflow:hidden, clip/clip-path, white-space:nowrap, border:0).
 * - Neither `.sr-only` nor `#m5LiveAnnouncer` uses forbidden hiding techniques
 *   (display:none, visibility:hidden, content-visibility:hidden, hidden, aria-hidden, inert).
 * - Exactly one persistent `#m5LiveAnnouncer` exists outside all `<details>` subtrees and
 *   retains `class="sr-only"`, `aria-live="polite"`, and `aria-atomic="true"`.
 * - Real `src/core/achievement-ui.js` announces a new award once and suppresses duplicates.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
const achievementUiMod = require(path.join(ROOT, 'src/core/achievement-ui.js'));

function extractHeadStyleBlocks(source) {
  const bodyIdx = source.indexOf('<body');
  assert(bodyIdx > 0, 'index.html must contain <body>');
  const headHtml = source.slice(0, bodyIdx);
  const blocks = [];
  const re = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let m;
  while ((m = re.exec(headHtml)) !== null) {
    blocks.push(m[1]);
  }
  return blocks;
}

function extractBalancedDetailsBlocks(source) {
  const blocks = [];
  const tokenRe = /<details\b[^>]*>|<\/details>/gi;
  let depth = 0;
  let start = -1;
  let m;
  while ((m = tokenRe.exec(source)) !== null) {
    if (m[0].toLowerCase().startsWith('<details')) {
      if (depth === 0) start = m.index;
      depth += 1;
    } else {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        blocks.push(source.slice(start, tokenRe.lastIndex));
        start = -1;
      }
    }
  }
  return blocks;
}

test('R12-A11Y-01: Local authored <head> <style> defines .sr-only visually-hidden rule independent of Tailwind CDN', () => {
  const styleBlocks = extractHeadStyleBlocks(html);
  assert(styleBlocks.length > 0, 'Expected local <style> blocks in <head>');

  const srOnlyRe = /\.sr-only\s*\{([^}]*)\}/;
  let matchedBody = null;
  for (const block of styleBlocks) {
    const m = block.match(srOnlyRe);
    if (m) {
      matchedBody = m[1];
      break;
    }
  }
  assert(matchedBody, 'Local authored <head> <style> must define a `.sr-only { ... }` CSS rule');

  // Required visually-hidden properties
  assert(/position\s*:\s*absolute\s*;/i.test(matchedBody), '.sr-only must declare position: absolute');
  assert(/width\s*:\s*1px\s*;/i.test(matchedBody), '.sr-only must declare width: 1px');
  assert(/height\s*:\s*1px\s*;/i.test(matchedBody), '.sr-only must declare height: 1px');
  assert(/overflow\s*:\s*hidden\s*;/i.test(matchedBody), '.sr-only must declare overflow: hidden');
  assert(/clip\s*:\s*rect\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)\s*;/i.test(matchedBody), '.sr-only must declare clip: rect(0, 0, 0, 0)');
  assert(/clip-path\s*:\s*inset\(\s*50%\s*\)\s*;/i.test(matchedBody), '.sr-only must declare clip-path: inset(50%)');
  assert(/white-space\s*:\s*nowrap\s*;/i.test(matchedBody), '.sr-only must declare white-space: nowrap');
  assert(/border\s*:\s*0\s*;/i.test(matchedBody), '.sr-only must declare border: 0');

  // Forbidden hiding techniques that remove content from assistive technology
  assert(!/display\s*:\s*none/i.test(matchedBody), '.sr-only must NOT use display: none');
  assert(!/visibility\s*:\s*hidden/i.test(matchedBody), '.sr-only must NOT use visibility: hidden');
  assert(!/content-visibility\s*:\s*hidden/i.test(matchedBody), '.sr-only must NOT use content-visibility: hidden');
});

test('R12-A11Y-04: Exactly one #m5LiveAnnouncer exists outside all <details> subtrees with polite atomic ARIA and no forbidden attributes', () => {
  const idMatches = html.match(/id="m5LiveAnnouncer"/g) || [];
  assert.strictEqual(idMatches.length, 1, 'Exactly one #m5LiveAnnouncer element must exist');

  const detailsBlocks = extractBalancedDetailsBlocks(html);
  assert(detailsBlocks.length > 0, 'Expected disclosure <details> blocks in index.html');
  for (const blk of detailsBlocks) {
    assert(!blk.includes('id="m5LiveAnnouncer"'), '#m5LiveAnnouncer must NOT reside inside any <details> subtree');
  }

  const tagMatch = html.match(/<div\b[^>]*id="m5LiveAnnouncer"[^>]*>/i);
  assert(tagMatch, 'Could not locate #m5LiveAnnouncer opening tag');
  const tag = tagMatch[0];
  assert(/\bclass="[^"]*\bsr-only\b[^"]*"/.test(tag), '#m5LiveAnnouncer must carry the sr-only class');
  assert(/\baria-live="polite"/.test(tag), '#m5LiveAnnouncer must have aria-live="polite"');
  assert(/\baria-atomic="true"/.test(tag), '#m5LiveAnnouncer must have aria-atomic="true"');
  assert(!/\bhidden\b/i.test(tag), '#m5LiveAnnouncer must NOT have hidden attribute');
  assert(!/\baria-hidden="true"/i.test(tag), '#m5LiveAnnouncer must NOT have aria-hidden="true"');
  assert(!/\binert\b/i.test(tag), '#m5LiveAnnouncer must NOT have inert attribute');
});

test('R12-A11Y-05: Real achievement-ui.js announces a new unlock once and does not duplicate on re-render', () => {
  achievementUiMod.resetAnnouncedUnlocksForTests();
  const liveEl = { id: 'm5LiveAnnouncer', textContent: '' };
  const awards = [
    {
      awardKey: 'm5_r12_live_region_check:ukulele:2026-12-03',
      achievementId: 'first_clean_run',
      title: 'First Clean Run',
      rationale: 'Completed your first clean drill run.',
      instrumentId: 'ukulele',
      earnedAt: '2026-12-03T12:00:00Z'
    }
  ];

  const first = achievementUiMod.announceNewUnlocksOnce(awards, liveEl);
  assert.strictEqual(first.length, 1, 'New award must announce once');
  assert(liveEl.textContent.includes('Achievement unlocked: First Clean Run'), 'Announcement text must populate live region');

  liveEl.textContent = '';
  const second = achievementUiMod.announceNewUnlocksOnce(awards, liveEl);
  assert.strictEqual(second.length, 0, 'Duplicate render of same award must not announce again');
  assert.strictEqual(liveEl.textContent, '', 'Live region text must remain empty on duplicate render');
});

test('R12-REL-01: Root README identifies M5.5.3 R1.2 candidate, NOT AUTHORISED status, and R1.2 change inventory', () => {
  assert(readme.includes('M5.5.3 R1.2'), 'README must identify M5.5.3 R1.2');
  assert(readme.includes('NOT AUTHORISED'), 'README must state NOT AUTHORISED');
  assert(readme.includes('qcoach-studio-v7-5-5-m5-5-3'), 'README must preserve SW cache key qcoach-studio-v7-5-5-m5-5-3');
  assert(readme.includes('M5_5_3_R1_2_CHANGE_INVENTORY.md'), 'README must reference M5_5_3_R1_2_CHANGE_INVENTORY.md');
});
