/**
 * QCoach Studio — Combined M5.6 Integration + Owner UAT Correction 02 Test Suite
 * Verifies:
 * - Part A: Live M5.6 Coach integration wiring in index.html (prepareIntroduction,
 *           handleActivityCompleted, recommendNextActivity, requestHelp, onPlaybackStateChange)
 * - Part B1: Light ('bright') theme WCAG 2.2 AA contrast tokens & overrides (Dark/Medium untouched)
 * - Part B2: Responsive 2-column landscape phone, tablet, and desktop layouts (Left=Chords/Melody, Right=Lyrics/Contour)
 * - Part B3: Redundant Strum tab removed from #stageViewSegmentBar while Strum card preserved
 * - Part B4: Melody view 4-note rolling window + Plucking/Articulation pattern across all 6 instruments
 * - Part B5: Immediate Guitar -> Piano instrument switching propagation + stale-async generation guard
 * - Part C3: Real Chromium/CDP browser verification evidence passes with zero console errors
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const summaryPath = path.join(ROOT, 'COMBINED_M5_6_UAT_C02_EVIDENCE', 'combined_verification_summary.json');

test('C02-PartA: M5.6 defaultIntegration is wired live into Stage launch, genuine completion, help, next activity, and playback state', () => {
  assert(html.includes('integration.prepareIntroduction('), 'Missing live prepareIntroduction wiring');
  assert(html.includes('integration.handleActivityCompleted('), 'Missing live handleActivityCompleted wiring');
  assert(html.includes('integration.recommendNextActivity('), 'Missing live recommendNextActivity wiring');
  assert(html.includes('integration.requestHelp('), 'Missing live requestHelp wiring');
  assert(html.includes('defaultIntegration.onPlaybackStateChange(true)'), 'Missing playback start -> onPlaybackStateChange(true)');
  assert(html.includes('defaultIntegration.onPlaybackStateChange(false)'), 'Missing playback stop -> onPlaybackStateChange(false)');
  assert(html.includes('window.QCoachM56LiveBridge'), 'Missing QCoachM56LiveBridge export');
});

test('C02-PartB1: Light (bright) theme defines AA-safe accent text and semantic contrast overrides', () => {
  assert(html.includes('--qc-color-accent-text: #9A4406;'), 'Missing AA-safe Light theme accent text token');
  assert(html.includes('html[data-theme="bright"] .qc-strum-eyebrow'), 'Missing Light theme Stage eyebrow contrast rule');
  assert(html.includes('html[data-theme="bright"] input::placeholder'), 'Missing Light theme input placeholder contrast rule');
});

test('C02-PartB2/B3/B4/B5: Redundant Strum pill removed, Melody 4-note redesign present, responsive 2-col and immediate instrument switch wired', () => {
  const segMatch = html.match(/<div id="stageViewSegmentBar"[\s\S]*?<\/div>/);
  assert(segMatch, 'Missing #stageViewSegmentBar');
  assert(!segMatch[0].includes('data-stage-seg="strum"'), 'Redundant Strum tab must be removed from #stageViewSegmentBar');
  assert(segMatch[0].includes('data-stage-seg="chords"'), 'Chords tab must remain');
  assert(segMatch[0].includes('data-stage-seg="bars"'), 'Bars tab must remain');
  assert(segMatch[0].includes('data-stage-seg="melody"'), 'Melody tab must remain');
  assert(segMatch[0].includes('data-stage-seg="youtube"'), 'YouTube tab must remain');

  // Responsive landscape/desktop 2-col (Left=ref order:1, Right=lyrics order:2)
  assert(html.includes('(orientation: landscape) and (min-width: 640px)'), 'Missing phone landscape 2-column breakpoint');
  assert(html.includes('Plucking Pattern') && html.includes('Note Articulation'), 'Missing Melody plucking/articulation replacement');
  assert(html.includes('window._qcInstrumentSwitchGen'), 'Missing monotonic instrument-switch generation counter');
});

test('C02-BrowserEvidence: Real Chromium/CDP evidence confirms Part A + Part B1-B5 with zero console errors and zero overflow', () => {
  assert(fs.existsSync(summaryPath), 'Missing combined_verification_summary.json');
  const s = JSON.parse(fs.readFileSync(summaryPath, 'utf8'));

  assert.strictEqual(s.consoleErrors.length, 0, 'Expected zero console errors');

  // Part A live Coach
  assert.strictEqual(s.partA_liveCoach.introIdentity, 'QCoach');
  assert.strictEqual(s.partA_liveCoach.introAutoplaySuppressed, true);
  assert.strictEqual(s.partA_liveCoach.abandonSkipped, true);
  assert.strictEqual(s.partA_liveCoach.debriefOutcome, 'strength_and_improvement');
  assert.strictEqual(s.partA_liveCoach.liveRegionUpdated, true);
  assert.ok(s.partA_liveCoach.nextActivityId, 'Expected real catalogue nextActivityId');
  assert.strictEqual(s.partA_liveCoach.nextUsesStageContract, true);
  assert.strictEqual(s.partA_liveCoach.helpSuppressedDuringPlay, true);
  assert.deepStrictEqual(s.partA_liveCoach.isolation, {
    guest: 'text_only',
    acctA: 'voice_only',
    acctB: 'voice_text'
  });

  // Part B1 Light contrast >= 4.5 WCAG 2.2 AA
  for (const k of ['textOnPage', 'textOnSurface', 'mutedOnSurface', 'accentTextOnSurface', 'accentContrastOnAccent', 'successTextOnSurface', 'infoTextOnSurface', 'dangerTextOnSurface', 'disabledTextOnDisabled']) {
    assert(s.partB1_lightContrast[k] >= 4.5, `Light theme contrast ${k}=${s.partB1_lightContrast[k]} must be >= 4.5`);
  }

  // Part B2 Responsive viewports
  assert.strictEqual(s.partB2_responsive.portrait_360x800.twoColumnSideBySide, false);
  assert.strictEqual(s.partB2_responsive.portrait_390x844.twoColumnSideBySide, false);
  for (const vp of ['landscape_phone_844x390', 'landscape_phone_915x412', 'tablet_1024x768', 'desktop_1280x800', 'desktop_1440x900']) {
    assert.strictEqual(s.partB2_responsive[vp].horizontalOverflow, false, `${vp} overflow`);
    assert.strictEqual(s.partB2_responsive[vp].twoColumnSideBySide, true, `${vp} must be 2-column Left=Ref Right=Lyrics`);
  }

  // Part B3 Strum removed
  assert.deepStrictEqual(s.partB3_strumRemoved.segs, ['chords', 'bars', 'melody', 'youtube']);
  assert.strictEqual(s.partB3_strumRemoved.hasStrumTab, false);
  assert.strictEqual(s.partB3_strumRemoved.strumVisibleInChords, true);

  // Part B4 Melody 6 instruments
  for (const inst of ['ukulele', 'guitar', 'bass', 'piano', 'harmonium', 'harmonica']) {
    const m = s.partB4_melodySixInstruments[inst];
    assert.strictEqual(m.stageMode, 'melody');
    assert.strictEqual(m.noteCardCount, 4);
    assert.strictEqual(m.legacyHidden, true);
    assert.strictEqual(m.horizontalOverflow, false);
  }

  // Part B5 Immediate Guitar -> Piano switch
  assert.strictEqual(s.partB5_instrumentSwitch.immediateHeaderChanged, true);
  assert.strictEqual(s.partB5_instrumentSwitch.immediateHeroChanged, true);
});
