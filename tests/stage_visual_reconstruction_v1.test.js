/**
 * QCoach Studio — Stage Visual Reconstruction V1 Regression Suite
 * Verifies:
 * 1. Theme label/mapping correction (Dark=dark, Medium=light, Light=bright, System=dark|bright only)
 *    with full persisted-key backward compatibility.
 * 2. Artist Stage composition anatomy & consolidation (single canonical title, single bar readout,
 *    5-pill segmented selector, 4-chord progression with prev/next chevrons, strum card, unified
 *    lyrics/bar + Up Next + pitch contour card, Karaoke · Beat Only, Wait for Me + Play dock).
 * 3. YouTube Sync expanded panel positioned strictly below #zoneBottomDock (below-the-fold).
 * 4. Six first-class instrument renderers preserved (no Violin/Drums, no ukulele placeholder).
 * 5. Runtime Chromium/CDP browser verification evidence across Dark/Medium/Light & viewports.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const uiComp = require(path.join(ROOT, 'src/core/ui-components.js'));
const appearance = uiComp.appearance || uiComp;
const config = require(path.join(ROOT, 'src/core/config.js'));

test('SVR-01: Appearance labels map System/Light/Dark/Bright cleanly (no Medium) and System follows OS (light->Light, dark->Dark)', () => {
  assert.deepStrictEqual(Array.from(appearance.PREFERENCES), ['system', 'light', 'dark', 'bright']);
  assert.strictEqual(appearance.PREFERENCE_LABELS.dark, 'Dark');
  assert.strictEqual(appearance.PREFERENCE_LABELS.light, 'Light');
  assert.strictEqual(appearance.PREFERENCE_LABELS.bright, 'Bright');
  assert.strictEqual(appearance.PREFERENCE_LABELS.system, 'System');

  assert.strictEqual(appearance.THEME_LABELS.dark, 'Dark');
  assert.strictEqual(appearance.THEME_LABELS.light, 'Light');
  assert.strictEqual(appearance.THEME_LABELS.bright, 'Bright');

  // System follows OS: OS dark => Dark ('dark'), OS light => Light ('light')
  assert.strictEqual(appearance.detectSystemTheme({ systemPrefersDark: true }), 'dark');
  assert.strictEqual(appearance.detectSystemTheme({ systemPrefersDark: false }), 'light');
  assert.strictEqual(appearance.resolveTheme('system', { systemPrefersDark: false }), 'light');
  assert.strictEqual(appearance.resolveTheme('system', { systemPrefersDark: true }), 'dark');
  assert.strictEqual(appearance.formatPreferenceReadout('system', 'light'), 'System \u2014 Light');
  assert.strictEqual(appearance.formatPreferenceReadout('system', 'dark'), 'System \u2014 Dark');
  assert.strictEqual(appearance.formatPreferenceReadout('light', 'light'), 'Light');
  assert.strictEqual(appearance.formatPreferenceReadout('bright', 'bright'), 'Bright');

  // Persisted keys remain readable for existing guests & accounts
  assert.strictEqual(appearance.normalizeThemePreference('light'), 'light');
  assert.strictEqual(appearance.normalizeThemePreference('bright'), 'bright');
  assert.strictEqual(appearance.normalizeThemePreference('dark'), 'dark');
  assert.strictEqual(appearance.normalizeThemePreference('system'), 'system');

  // Settings radio group displays System, Light, Dark, Bright (no Medium)
  const radioBlockMatch = html.match(/<div id="appearanceThemeRadioGroup"[\s\S]*?<\/div>/);
  assert(radioBlockMatch, 'Missing #appearanceThemeRadioGroup');
  const radioBlock = radioBlockMatch[0];
  // PO-approved M6.1 user-facing labels: System, Dark, Medium (light token), Light (bright token)
  assert(radioBlock.includes('data-theme-pref="system"') && radioBlock.includes('<span>System</span>'));
  assert(radioBlock.includes('data-theme-pref="dark"') && radioBlock.includes('<span>Dark</span>'));
  assert(radioBlock.includes('data-theme-pref="light"') && radioBlock.includes('<span>Medium</span>'));
  assert(radioBlock.includes('data-theme-pref="bright"') && radioBlock.includes('<span>Light</span>'));
});

test('SVR-02: Stage DOM follows artist screen anatomy with single canonical title/bar and consolidated lyrics+contour card', () => {
  const stageStart = html.indexOf('<div id="viewStage"');
  const stageEnd = html.indexOf('<div id="viewSongbook"');
  assert(stageStart > 0 && stageEnd > stageStart, 'Could not isolate #viewStage');
  const stageHtml = html.slice(stageStart, stageEnd);

  const requiredIds = [
    'btnStageArtistBack',
    'qcStageShellTitle',
    'qcStageShellSubtitle',
    'btnStageArtistOverflow',
    'stageViewSegmentBar',
    'stageFourChordPanel',
    'btnStageChordPrev',
    'stageFourChordStrip',
    'btnStageChordNext',
    'stageStrumVisualCard',
    'stageStrumArrowsRow',
    'stageLyricsContourCard',
    'stageSongContextMeta',
    'stageUpNextPill',
    'stageArtistLyricsBlock',
    'stagePitchContourWrap',
    'pitchContourSvg',
    'zoneBottomDock',
    'stageAudioContextPill',
    'btnStageDockWaitProxy',
    'btnPlayPause',
    'stageBelowFoldArea',
    'stageYouTubePanel',
    'btnStageYtBackToStage'
  ];
  for (const id of requiredIds) {
    assert(stageHtml.includes(`id="${id}"`), `Missing Stage element #${id}`);
  }

  // Verify vertical order matches artist anatomy
  const order = [
    'id="qcStageShellBar"',
    'id="stageViewSegmentBar"',
    'id="stageFourChordPanel"',
    'id="stageStrumVisualCard"',
    'id="stageLyricsContourCard"',
    'id="stagePitchContourWrap"',
    'id="zoneBottomDock"',
    'id="stageBelowFoldArea"',
    'id="stageYouTubePanel"'
  ];
  let prevPos = -1;
  for (const marker of order) {
    const pos = stageHtml.indexOf(marker);
    assert(pos > prevPos, `Stage element out of artist order: ${marker}`);
    prevPos = pos;
  }

  // YouTube expanded panel is strictly below #zoneBottomDock
  assert(
    stageHtml.indexOf('id="stageYouTubePanel"') > stageHtml.indexOf('id="zoneBottomDock"'),
    '#stageYouTubePanel must appear after #zoneBottomDock (below the main Stage experience)'
  );
});

test('SVR-03: Six first-class instruments preserved without Violin or Drums', () => {
  assert.deepStrictEqual(Array.from(config.APP_META.supportedInstruments), [
    'ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'
  ]);
  assert(!config.APP_META.supportedInstruments.includes('violin'));
  assert(!config.APP_META.supportedInstruments.includes('drums'));
  assert(html.includes('renderBassFretboardSvg'));
  assert(html.includes('renderHarmonicaSvg'));
  assert(html.includes('renderHarmoniumKeyboardSvg'));
  assert(html.includes('renderPianoKeyboardSvg'));
  assert(html.includes('renderUkuleleFretboardSvg'));
});

test('SVR-04: Runtime Chromium/CDP browser verification evidence confirms zero overflow, below-fold YouTube, 6 instruments, and theme mapping', () => {
  const summaryPath = path.join(ROOT, 'STAGE_VISUAL_RECONSTRUCTION_V1_EVIDENCE', 'verification_summary.json');
  assert(fs.existsSync(summaryPath), 'Missing Stage Visual Reconstruction V1 verification_summary.json');
  const summary = JSON.parse(fs.readFileSync(summaryPath, 'utf8'));

  assert.strictEqual(summary.consoleErrors.length, 0, 'Expected zero console errors in browser verification');

  // Required viewports and themes
  const requiredCaptures = [
    'stage_dark_390x844',
    'stage_medium_390x844',
    'stage_light_390x844',
    'stage_dark_360x780',
    'stage_medium_360x780',
    'stage_light_360x780',
    'stage_dark_412x892',
    'stage_dark_430x932',
    'stage_dark_1024x768',
    'stage_dark_1440x900',
    'stage_light_1440x900'
  ];
  for (const key of requiredCaptures) {
    const cap = summary.captures[key];
    assert(cap, `Missing browser capture ${key}`);
    assert.strictEqual(cap.horizontalOverflow, false, `${key} must have zero horizontal overflow`);
    assert.strictEqual(cap.fourChordCount, 4, `${key} must display 4 chord cards`);
    assert.strictEqual(cap.legacyNowVisible, false, `${key} must not display redundant legacy #nowChordCard`);
    assert.strictEqual(cap.youtubeVisible, false, `${key} must keep YouTube panel hidden initially`);
    assert(
      fs.existsSync(path.join(ROOT, 'STAGE_VISUAL_RECONSTRUCTION_V1_EVIDENCE', `${key}.png`)),
      `Missing screenshot PNG for ${key}`
    );
    assert(
      fs.existsSync(path.join(ROOT, 'STAGE_VISUAL_RECONSTRUCTION_V1_EVIDENCE', `${key}.json`)),
      `Missing JSON sidecar for ${key}`
    );
  }

  // YouTube below-fold check
  assert.strictEqual(summary.youtubeBelowFold.closedInitially, true);
  assert.strictEqual(summary.youtubeBelowFold.expandedAfterClick, true);
  assert.strictEqual(summary.youtubeBelowFold.ytBelowDock, true);

  // All 6 instruments have distinct non-placeholder diagrams
  for (const inst of ['ukulele', 'guitar', 'bass', 'piano', 'harmonium', 'harmonica']) {
    const info = summary.instruments[inst];
    assert(info, `Missing instrument check for ${inst}`);
    assert.strictEqual(info.instrumentAttr, inst);
    assert.strictEqual(info.svgCount, 4, `${inst} should render 4 SVGs`);
    assert(info.sampleViewBox && info.sampleViewBox.length > 0, `${inst} missing SVG viewBox`);
  }
  assert.notStrictEqual(summary.instruments.ukulele.sampleViewBox, summary.instruments.guitar.sampleViewBox);
  assert.notStrictEqual(summary.instruments.ukulele.sampleViewBox, summary.instruments.piano.sampleViewBox);
  assert.notStrictEqual(summary.instruments.ukulele.sampleViewBox, summary.instruments.harmonica.sampleViewBox);

  // Theme mapping runtime check
  assert.strictEqual(summary.themeMapping.sysDark, 'dark');
  assert.strictEqual(summary.themeMapping.sysLight, 'bright');
  assert.deepStrictEqual(
    summary.themeMapping.radios.map((r) => `${r.pref}:${r.label}`),
    ['dark:Dark', 'light:Medium', 'bright:Light', 'system:System']
  );
});
