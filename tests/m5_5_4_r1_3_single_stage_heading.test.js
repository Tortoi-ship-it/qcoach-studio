/**
 * QCoach Studio — M5.5.4 R1.3 Single Stage Heading & Bar Readout Verification Suite
 *
 * Covers R13-01 through R13-11:
 * - Executes the real extracted #activeSectionBadge and Stage shell heading/bar rendering logic
 *   against a live DOM fixture across:
 *   1. Guided lesson where section name equals task title (chip hidden, 1 title, 1 Bar n/total).
 *   2. Coach Weak-Spot / Split-Bar drill with internal classification metadata (chip hidden,
 *      zero "Weak Spot Fix", "Coach Drill", or "Split-Bar Drill" visible).
 *   3. Song where section name equals song title (chip hidden, 1 title, 1 Bar n/total).
 *   4. Song with genuinely distinct section (e.g., "Chorus 1", "Verse 1") -> section-only label
 *      shown without song title or duplicate Bar n/total, with concise aria-label.
 *   5. Activity switch + bar advance (no stale prior title, single Bar n/total updates cleanly).
 * - Verifies R1.3 config & SW cache metadata while keeping displayVersion 7.5.5.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const swSource = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const configMod = require(path.join(ROOT, 'src/core/config.js'));
const coachSpeech = require(path.join(ROOT, 'src/core/coach-speech.js'));

function makeFixtureEl(id, initialText = '') {
  const attrs = {};
  const classes = new Set();
  return {
    id,
    textContent: initialText,
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
      toggle: (c, force) => {
        if (force === true) classes.add(c);
        else if (force === false) classes.delete(c);
        else if (classes.has(c)) classes.delete(c);
        else classes.add(c);
      }
    },
    setAttribute: (k, v) => { attrs[k] = String(v); },
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    removeAttribute: (k) => { delete attrs[k]; },
    isVisible() {
      return !classes.has('hidden') && !('hidden' in attrs) && attrs['aria-hidden'] !== 'true';
    }
  };
}

/**
 * Executes the real extracted #activeSectionBadge update snippet from renderTeleprompterAndContour()
 * alongside the real #stageSongContextMeta bar update logic to inspect learner-perceivable headings.
 */
function runRealStageHeadingFixture({ shellTitle, song, section, barIndex }) {
  const startMarker = "      const secBadgeEl = document.getElementById('activeSectionBadge');";
  const endMarker = "      document.getElementById('editBarNumLabel').textContent = state.currentBarIndex + 1;";
  const s = html.indexOf(startMarker);
  const e = html.indexOf(endMarker, s);
  assert(s > 0 && e > s, 'Could not locate R1.3 #activeSectionBadge render snippet in index.html');
  const snippet = html.slice(s, e);

  const bars = section.bars || [];
  const currentBar = bars[barIndex] || bars[0] || {};

  const els = {
    qcStageShellTitle: makeFixtureEl('qcStageShellTitle', coachSpeech.cleanActivityTitle(shellTitle)),
    stageSongContextMeta: makeFixtureEl('stageSongContextMeta'),
    headerSongTitle: makeFixtureEl('headerSongTitle', song.title || ''),
    headerSongArtist: makeFixtureEl('headerSongArtist', song.artist || ''),
    currentBarReadout: makeFixtureEl('currentBarReadout', String(barIndex + 1)),
    totalBarsReadout: makeFixtureEl('totalBarsReadout', String(bars.length)),
    activeSectionBadge: makeFixtureEl('activeSectionBadge', '')
  };
  els.headerSongTitle.classList.add('hidden');
  els.headerSongTitle.setAttribute('hidden', '');
  els.headerSongTitle.setAttribute('aria-hidden', 'true');
  els.headerSongArtist.classList.add('hidden');
  els.headerSongArtist.setAttribute('hidden', '');
  els.headerSongArtist.setAttribute('aria-hidden', 'true');

  const mockDoc = { getElementById: (id) => els[id] || null };
  const ctx = {
    document: mockDoc,
    window: { QCoach: { coachSpeech } },
    song,
    section,
    currentBar,
    bars,
    state: { currentBarIndex: barIndex }
  };
  vm.createContext(ctx);
  vm.runInContext(snippet, ctx);

  // Gather all learner-perceivable heading/bar strings across the 3 locations
  const visibleTexts = [];
  if (els.qcStageShellTitle.isVisible() && els.qcStageShellTitle.textContent.trim()) {
    visibleTexts.push(els.qcStageShellTitle.textContent.trim());
  }
  if (els.headerSongTitle.isVisible() && els.headerSongTitle.textContent.trim()) {
    visibleTexts.push(els.headerSongTitle.textContent.trim());
  }
  if (els.stageSongContextMeta.isVisible()) {
    visibleTexts.push(`Bar ${els.currentBarReadout.textContent}/${els.totalBarsReadout.textContent}`);
  }
  if (els.activeSectionBadge.isVisible() && els.activeSectionBadge.textContent.trim()) {
    visibleTexts.push(els.activeSectionBadge.textContent.trim());
  }

  return { els, visibleTexts };
}

test('R13-01..R13-04: Guided lesson, Weak-Spot drill, Split-Bar drill, equal-title song, and distinct-section song render exactly one title and one Bar readout', () => {
  // 1. Guided lesson where section name equals task title
  const guided = runRealStageHeadingFixture({
    shellTitle: 'C Major Mastery',
    song: { title: '🎯 C Major Mastery', isDrillSession: true },
    section: { name: 'C Major Mastery', bars: Array.from({ length: 8 }, () => ({ sectionPartName: 'Coach Drill' })) },
    barIndex: 0
  });
  assert.strictEqual(guided.els.activeSectionBadge.isVisible(), false, 'Guided lesson must hide #activeSectionBadge');
  assert.strictEqual(guided.els.activeSectionBadge.getAttribute('aria-hidden'), 'true');
  assert.deepStrictEqual(guided.visibleTexts, ['C Major Mastery', 'Bar 1/8']);

  // 2. Weak-Spot drill carrying Weak Spot Fix / Coach Drill / Split-Bar Drill labels
  const weakSpot = runRealStageHeadingFixture({
    shellTitle: 'Weak Spot Fix: C ↔ F Worship Switch',
    song: { title: '🎯 Weak Spot Fix: C ↔ F Worship Switch', isDrillSession: true },
    section: { name: 'Weak Spot Fix: C ↔ F Worship Switch', bars: Array.from({ length: 8 }, () => ({ sectionPartName: 'Split-Bar Drill' })) },
    barIndex: 0
  });
  assert.strictEqual(weakSpot.els.activeSectionBadge.isVisible(), false, 'Weak-Spot drill must hide #activeSectionBadge');
  const joinedWeak = weakSpot.visibleTexts.join(' | ');
  assert(!/Weak Spot Fix|Coach Drill|Split-Bar Drill/i.test(joinedWeak), 'No internal drill classification may appear in visible Stage headings');
  assert.deepStrictEqual(weakSpot.visibleTexts, ['C ↔ F Worship Switch', 'Bar 1/8']);

  // 3. Song where section name equals song title (no distinct part)
  const sameTitleSong = runRealStageHeadingFixture({
    shellTitle: 'Amazing Grace',
    song: { title: 'Amazing Grace', isDrillSession: false },
    section: { name: 'Amazing Grace', bars: Array.from({ length: 16 }, () => ({})) },
    barIndex: 3
  });
  assert.strictEqual(sameTitleSong.els.activeSectionBadge.isVisible(), false, 'Equal-title song section must hide #activeSectionBadge');
  assert.deepStrictEqual(sameTitleSong.visibleTexts, ['Amazing Grace', 'Bar 4/16']);

  // 4. Song with genuinely distinct section (Chorus 1 / Verse 1) -> section-only label without title or duplicate Bar n/total
  const distinctSong = runRealStageHeadingFixture({
    shellTitle: 'Where Can I Go',
    song: { title: 'Where Can I Go', isDrillSession: false },
    section: { name: 'Full Song', bars: Array.from({ length: 20 }, () => ({ sectionPartName: 'Chorus 1' })) },
    barIndex: 0
  });
  assert.strictEqual(distinctSong.els.activeSectionBadge.isVisible(), true, 'Distinct song section may remain visible');
  assert.strictEqual(distinctSong.els.activeSectionBadge.textContent, 'Chorus 1', 'Chip must show section-only label without Full Song or Bar n/total');
  assert.strictEqual(distinctSong.els.activeSectionBadge.getAttribute('aria-label'), 'Section: Chorus 1');
  assert(!distinctSong.els.activeSectionBadge.textContent.includes('Bar '), 'Section chip must never append Bar n/total');
  assert(!distinctSong.els.activeSectionBadge.textContent.includes('Where Can I Go'), 'Section chip must never repeat song title');
  assert.deepStrictEqual(distinctSong.visibleTexts, ['Where Can I Go', 'Bar 1/20', 'Chorus 1']);
});

test('R13-05: Bar advance and activity switch update single Bar readout and shell title with zero stale title or duplicate Bar strings', () => {
  const songBars = [
    { sectionPartName: 'Verse 1' },
    { sectionPartName: 'Verse 1' },
    { sectionPartName: 'Chorus' }
  ];
  const bar1 = runRealStageHeadingFixture({
    shellTitle: 'Where Can I Go',
    song: { title: 'Where Can I Go', isDrillSession: false },
    section: { name: 'Full Song', bars: songBars },
    barIndex: 0
  });
  assert.deepStrictEqual(bar1.visibleTexts, ['Where Can I Go', 'Bar 1/3', 'Verse 1']);

  const bar3 = runRealStageHeadingFixture({
    shellTitle: 'Where Can I Go',
    song: { title: 'Where Can I Go', isDrillSession: false },
    section: { name: 'Full Song', bars: songBars },
    barIndex: 2
  });
  assert.deepStrictEqual(bar3.visibleTexts, ['Where Can I Go', 'Bar 3/3', 'Chorus']);
  assert.strictEqual(bar3.visibleTexts.filter((t) => /^Bar \d+\/\d+$/.test(t)).length, 1, 'Exactly one Bar n/total readout');

  // Switch from song to guided drill -> section chip hides cleanly and no stale song title remains
  const afterSwitch = runRealStageHeadingFixture({
    shellTitle: 'All-Down Metronome Lock',
    song: { title: '🎯 All-Down Metronome Lock', isDrillSession: true },
    section: { name: 'All-Down Metronome Lock', bars: Array.from({ length: 8 }, () => ({ sectionPartName: 'Coach Drill' })) },
    barIndex: 0
  });
  assert.deepStrictEqual(afterSwitch.visibleTexts, ['Steady Down-Strumming', 'Bar 1/8']);
  assert.strictEqual(afterSwitch.els.activeSectionBadge.isVisible(), false);
});

test('R13-11: M5.5.4 R1.3 internal config and SW cache metadata updated while displayVersion stays 7.5.5', () => {
  assert(html.includes('#activeSectionBadge.hidden'), 'CSS must enforce #activeSectionBadge.hidden display:none !important');
  assert.strictEqual(configMod.APP_META.displayVersion, '7.5.5');
  assert.strictEqual(configMod.APP_META.focusedUxMilestone, 'M5.5.4');
  assert.strictEqual(configMod.APP_META.focusedUxRevision, 'R1.3');
  assert.strictEqual(configMod.APP_META.focusedUxVersion, '7.5.5-m5.5.4-r1.3');
  assert.strictEqual(configMod.APP_META.serviceWorkerCacheName, 'qcoach-studio-v7-5-5-m5-5-4-r1-3-1');
  assert(swSource.includes("const CACHE_NAME = 'qcoach-studio-v7-5-5-m5-5-4-r1-3-1';"));
});
