/**
 * QCoach Studio — M5.5.4 Focused Musician UX & Coach Presence Verification Suite
 *
 * Covers AC-001 through AC-030:
 * - Stage-only control ownership & navigation isolation (Learn, Songs, Tuner)
 * - Stage transport (Play/Pause only; no Restart, BPM +/-, BPM readout, presets, Auto-Ramp)
 * - Shared header (QCoach, safe learner name, no email, no song/bar metadata outside Stage)
 * - Practice level display ('expert' -> 'Advanced', internal enum preserved)
 * - Central displayVersion ('QCoach v7.5.5', no stale 7.2.4 string) & unique M5.5.4 SW cache
 * - Focused Stage shell (quiet musical task title, completion-only actions, no Quick Start)
 * - Learn simplification (no plan/instrument/routine-sync clutter, Lessons/Practice labels, Your progress disclosure)
 * - Songs Filters disclosure & Tuner preservation
 * - Integrated Voice + Text teacher, QCoach-owned speechEngine adapter, fallback, active-playing guard, and account-scoped modality isolation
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
const navMod = require(path.join(ROOT, 'src/core/navigation.js'));
const coachSpeech = require(path.join(ROOT, 'src/core/coach-speech.js'));
const stageShellMod = require(path.join(ROOT, 'src/stage/stage-shell.js'));

function makeMockEl(id) {
  const attrs = {};
  const classes = new Set();
  return {
    id,
    textContent: '',
    disabled: false,
    inert: false,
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
    removeAttribute: (k) => { delete attrs[k]; }
  };
}

function makeMockStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(String(k)) ? m.get(String(k)) : null),
    setItem: (k, v) => { m.set(String(k), String(v)); },
    removeItem: (k) => { m.delete(String(k)); }
  };
}

test('AC-001/AC-002/AC-003/AC-018: Stage-only controls live inside #viewStage, are inert off-Stage, and transport is Play/Pause only', () => {
  const stageStart = html.indexOf('<div id="viewStage"');
  const songsStart = html.indexOf('<div id="viewSongbook"');
  assert(stageStart > 0 && songsStart > stageStart);
  const stageHtml = html.slice(stageStart, songsStart);
  const beforeStageHtml = html.slice(0, stageStart);
  const afterStageHtml = html.slice(songsStart);

  // Beat bar and bottom dock mounted strictly inside #viewStage
  assert(stageHtml.includes('id="zoneStickyBeatBar"'), '#zoneStickyBeatBar must be inside #viewStage');
  assert(stageHtml.includes('id="zoneBottomDock"'), '#zoneBottomDock must be inside #viewStage');
  assert(!beforeStageHtml.includes('id="zoneStickyBeatBar"'), '#zoneStickyBeatBar must not appear globally before #viewStage');
  assert(!afterStageHtml.includes('id="zoneBottomDock"'), '#zoneBottomDock must not appear globally after #viewStage');

  // Stage transport has Play/Pause only — no Restart, BPM +/-, BPM readout, presets, Auto-Ramp
  const dockStart = stageHtml.indexOf('<footer id="zoneBottomDock"');
  const dockEnd = stageHtml.indexOf('</footer>', dockStart);
  assert(dockStart > 0 && dockEnd > dockStart);
  const dockHtml = stageHtml.slice(dockStart, dockEnd);
  assert(dockHtml.includes('id="btnPlayPause"'), 'Play/Pause must remain on Stage');
  assert(!dockHtml.includes('id="btnRestartSection"'), 'Restart must be removed from Stage dock');
  assert(!dockHtml.includes('id="btnBpmMinus"'), 'BPM minus must be removed from Stage dock');
  assert(!dockHtml.includes('id="btnBpmPlus"'), 'BPM plus must be removed from Stage dock');
  assert(!dockHtml.includes('id="bpmReadout"'), 'BPM readout must be removed from Stage dock');
  assert(!dockHtml.includes('speed-preset-btn'), 'Speed presets must be removed from Stage dock');
  assert(!dockHtml.includes('id="btnToggleAutoRamp"'), 'Auto-Ramp must be removed from Stage dock');

  // Manual tempo slider remains in Settings only
  assert(html.includes('id="sliderBpm"'), 'Manual tempo slider remains available in Settings');

  // Navigation contract marks Stage-only controls hidden + inert on Learn, Songs, Tuner
  const ids = ['viewLearnPath', 'viewStage', 'viewSongbook', 'viewTuner', 'zoneStickyBeatBar', 'zoneBottomDock'];
  const map = Object.fromEntries(ids.map((id) => [id, makeMockEl(id)]));
  const mockDoc = { getElementById: (id) => map[id] || null, querySelectorAll: () => [] };

  for (const tab of ['learn', 'songbook', 'tuner']) {
    navMod.switchTab(tab, { document: mockDoc, state: {} });
    assert.strictEqual(map.viewStage.classList.contains('hidden'), true, `Stage hidden on ${tab}`);
    assert.strictEqual(map.viewStage.inert, true, `Stage inert on ${tab}`);
    assert.strictEqual(map.zoneBottomDock.classList.contains('hidden'), true, `Dock hidden on ${tab}`);
    assert.strictEqual(map.zoneBottomDock.inert, true, `Dock inert on ${tab}`);
    assert.strictEqual(map.zoneStickyBeatBar.classList.contains('hidden'), true, `Beat bar hidden on ${tab}`);
    assert.strictEqual(map.zoneStickyBeatBar.inert, true, `Beat bar inert on ${tab}`);
  }

  navMod.switchTab('stage', { document: mockDoc, state: {} });
  assert.strictEqual(map.viewStage.classList.contains('hidden'), false);
  assert.strictEqual(map.viewStage.inert, false);
  assert.strictEqual(map.zoneBottomDock.classList.contains('hidden'), false);
  assert.strictEqual(map.zoneBottomDock.inert, false);
});

test('AC-004/AC-005/AC-019/AC-020: Shared header identity, safe display name (no email), Advanced display mapping, and central displayVersion', () => {
  const hdrStart = html.indexOf('<header id="zoneHeader"');
  const hdrEnd = html.indexOf('</header>', hdrStart);
  assert(hdrStart > 0 && hdrEnd > hdrStart);
  const hdrHtml = html.slice(hdrStart, hdrEnd);

  assert(hdrHtml.includes('id="headerBrandName"') && hdrHtml.includes('QCoach'));
  assert(hdrHtml.includes('id="headerLearnerName"'));
  assert(hdrHtml.includes('id="headerLevelBadge"'));
  assert(!hdrHtml.includes('id="headerSongTitle"'), 'Active song title must not appear in shared header');
  assert(!hdrHtml.includes('id="headerSongArtist"'), 'Active song artist must not appear in shared header');
  assert(!hdrHtml.includes('id="currentBarReadout"'), 'Bar counter must not appear in shared header');

  // Safe display name rules (never expose email)
  assert.strictEqual(coachSpeech.resolveSafeDisplayName(null), 'Guest');
  assert.strictEqual(coachSpeech.resolveSafeDisplayName({ id: 'u1', email: 'joy@example.com' }), 'Learner');
  assert.strictEqual(
    coachSpeech.resolveSafeDisplayName({ id: 'u1', email: 'joy@example.com', user_metadata: { preferred_name: 'Joy' } }),
    'Joy'
  );
  assert.strictEqual(
    coachSpeech.resolveSafeDisplayName({ id: 'u1', email: 'joy@example.com', user_metadata: { full_name: 'joy@example.com' } }),
    'Learner'
  );
  assert.strictEqual(
    coachSpeech.resolveSafeDisplayName({ id: 'u1', email: 'joy@example.com' }, { display_name: 'Joy T.' }),
    'Joy T.'
  );

  // Practice level display mapping preserves internal 'expert'
  assert.strictEqual(coachSpeech.formatPracticeLevelLabel('beginner'), 'Beginner');
  assert.strictEqual(coachSpeech.formatPracticeLevelLabel('intermediate'), 'Intermediate');
  assert.strictEqual(coachSpeech.formatPracticeLevelLabel('expert'), 'Advanced');
  assert(html.includes('data-skill="expert"'), 'Internal expert value must remain preserved');

  // Central displayVersion & friendly Settings heading
  assert.strictEqual(configMod.APP_META.displayVersion, '7.5.5');
  assert(html.includes('id="settingsBrandVersionHeading"'));
  assert(html.includes('QCoach v7.5.5'));
  assert(!html.includes('QCoach v7.2.4-m2.3-R1.1 Settings'), 'Stale 7.2.4 Settings heading must be removed');
});

test('AC-006/AC-009/AC-011: Focused Stage shell strips generic prefixes, removes Quick Start, and shows completion actions only on completion', () => {
  assert(!html.includes('id="firstLaunchWelcomeStrip"'), 'Quick Start strip must be removed from Stage');
  assert(html.includes('id="btnOpenHelpModal"'), 'Help must remain reachable from Settings');

  const ids = [
    'qcStageShellBar', 'qcStageShellFallback', 'qcStageShellActivityBadge',
    'qcStageShellInstrumentBadge', 'qcStageShellTitle', 'qcStageShellStatusPill',
    'qcStageShellSurfaceMeta', 'qcStageShellActions', 'btnStageShellDone', 'btnStageShellNext',
    'qcStageShellLiveRegion'
  ];
  const map = Object.fromEntries(ids.map((id) => [id, makeMockEl(id)]));
  const mockDoc = { getElementById: (id) => map[id] || null };

  const shell = stageShellMod.createStageShell({ document: mockDoc, launchEngine: () => {} });
  shell.play({
    activityType: 'skill-gym',
    instrumentId: 'ukulele',
    sourceRef: 'drill_weak_1',
    launchContext: { title: 'Weak Spot Fix: C7 → Em → Dm7' }
  }, { document: mockDoc });

  assert.strictEqual(map.qcStageShellTitle.textContent, 'C7 → Em → Dm7', 'Generic prefix must be stripped to show musical task');
  assert.strictEqual(map.qcStageShellActions.classList.contains('hidden'), true, 'Completion actions stay hidden during active play');
  assert.strictEqual(map.btnStageShellDone.disabled, true, 'Done remains disabled until real completion evidence');

  shell.notifyEngineCompleted({ passed: true, score: 88 }, { document: mockDoc });
  assert.strictEqual(map.qcStageShellActions.classList.contains('hidden'), false, 'Completion actions appear on COMPLETION_READY');
  assert.strictEqual(map.btnStageShellDone.disabled, false, 'Done enabled on true completion');
});

test('AC-012/AC-013/AC-014/AC-015/AC-016/AC-017: Learn simplification, plain labels, Your progress disclosure, and Songs Filters disclosure', () => {
  const learnStart = html.indexOf('<div id="viewLearnPath"');
  const learnEnd = html.indexOf('<!-- /#viewLearnPath -->', learnStart);
  const learnHtml = html.slice(learnStart, learnEnd);

  assert(learnHtml.includes('id="learnHeroDrillsBadge"'));
  assert(learnHtml.includes('id="btnLearnPrimaryCta"'));
  assert(!learnHtml.includes('id="learnHeroPlanBadge"'), 'QCoach Free badge must be removed from Learn hero');
  assert(!learnHtml.includes('qc-learn-instrument-pill'), 'Selected-instrument pill must be removed from Learn hero');
  assert(!learnHtml.includes('id="learnSyncStatusBar"'), 'Routine sync footer must be removed from Learn hero');
  assert(learnHtml.includes('>Lessons</button>'), 'Guided Path displays as Lessons');
  assert(learnHtml.includes('>Practice</button>'), 'Skill Gym displays as Practice');
  assert(learnHtml.includes('id="learnGuidedPathContainer"'), 'Internal Guided Path container preserved');
  assert(learnHtml.includes('id="learnSkillGymContainer"'), 'Internal Skill Gym container preserved');
  assert(learnHtml.includes('<details id="learnYourProgressDisclosure"'), 'Secondary progress consolidated under Your progress');
  assert(html.includes('<details id="songbookFiltersDisclosure"'), 'Songs secondary filters consolidated under Filters disclosure');
});

test('AC-021..AC-025: Voice + Text teacher default, modality account isolation, exact caption parity, active-playing guard, and graceful fallback', () => {
  const store = makeMockStorage();
  const userA = { id: 'acct-A' };
  const userB = { id: 'acct-B' };

  // Default is voice_text
  assert.strictEqual(coachSpeech.getModality({ user: null, storage: store }), 'voice_text');
  assert.strictEqual(coachSpeech.getModality({ user: userA, storage: store }), 'voice_text');

  // Strict guest vs Account A vs Account B isolation
  coachSpeech.setModality('text_only', { user: null, storage: store });
  coachSpeech.setModality('voice_only', { user: userA, storage: store });
  assert.strictEqual(coachSpeech.getModality({ user: null, storage: store }), 'text_only');
  assert.strictEqual(coachSpeech.getModality({ user: userA, storage: store }), 'voice_only');
  assert.strictEqual(coachSpeech.getModality({ user: userB, storage: store }), 'voice_text');

  // Speech engine mock with exact caption/speech parity
  const spokenUtterances = [];
  let cancelCount = 0;
  function MockUtterance(text) { this.text = text; }
  const mockSynth = {
    speak: (u) => { spokenUtterances.push(u.text); },
    cancel: () => { cancelCount += 1; },
    getVoices: () => [{ name: 'Daniel', lang: 'en-GB' }]
  };
  const engine = coachSpeech.createSpeechEngine({
    speechSynthesis: mockSynth,
    SpeechSynthesisUtterance: MockUtterance
  });

  // 1. Page load / passive update does NOT speak
  const passive = engine.deliverCue({ text: 'Ready for C Major.', speak: false, modality: 'voice_text' });
  assert.strictEqual(passive.spoken, false);
  assert.strictEqual(passive.captionText, 'Ready for C Major.');
  assert.strictEqual(spokenUtterances.length, 0);

  // 2. Text Only never speaks
  const textOnly = engine.deliverCue({ text: 'Land C cleanly.', speak: true, modality: 'text_only' });
  assert.strictEqual(textOnly.spoken, false);
  assert.strictEqual(spokenUtterances.length, 0);

  // 3. Voice + Text speaks exact matching string
  const vt = engine.deliverCue({ text: 'Take it steady on bar one.', speak: true, modality: 'voice_text' });
  assert.strictEqual(vt.spoken, true);
  assert.strictEqual(vt.captionText, 'Take it steady on bar one.');
  assert.strictEqual(vt.spokenText, vt.captionText);
  assert.strictEqual(spokenUtterances[0], 'Take it steady on bar one.');

  // 4. Active playing suppresses noncritical speech and queues until playback pauses
  engine.setActivePlaying(true);
  const suppressed = engine.deliverCue({ text: 'Nice timing on Am.', speak: true, modality: 'voice_text' });
  assert.strictEqual(suppressed.spoken, false);
  assert.strictEqual(suppressed.queued, true);
  assert.strictEqual(suppressed.reason, 'suppressed_during_active_playing');
  assert.strictEqual(spokenUtterances.length, 1);

  engine.setActivePlaying(false);
  assert.strictEqual(spokenUtterances.length, 2);
  assert.strictEqual(spokenUtterances[1], 'Nice timing on Am.');

  // 5. Missing speech API gracefully falls back to text without changing saved preference
  const noApiEngine = coachSpeech.createSpeechEngine({ speechSynthesis: null, SpeechSynthesisUtterance: null });
  const fb = noApiEngine.deliverCue({ text: 'Try C to G slowly.', speak: true, modality: 'voice_text', user: userB, storage: store });
  assert.strictEqual(fb.spoken, false);
  assert.strictEqual(fb.fallbackToText, true);
  assert.strictEqual(fb.captionText, 'Try C to G slowly.');
  assert.strictEqual(coachSpeech.getModality({ user: userB, storage: store }), 'voice_text', 'Fallback must not overwrite saved preference');
});

test('AC-027/AC-029: Six instruments preserved and M5.5.4 service worker cache key is unique and precaches coach-speech.js', () => {
  assert.deepStrictEqual(
    Array.from(configMod.APP_META.supportedInstruments),
    ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium']
  );
  assert.strictEqual(configMod.APP_META.serviceWorkerCacheName, 'qcoach-studio-v7-5-5-m5-5-4-r1-3-1');
  assert(swSource.includes("const CACHE_NAME = 'qcoach-studio-v7-5-5-m5-5-4-r1-3-1';"));
  assert(swSource.includes("'./src/core/coach-speech.js'"));
});
