/**
 * QCoach Studio — M5.5.4 R1.1 UX Completion & Valid Stage Verification Suite
 *
 * Covers R11-01 through R11-21:
 * - F-01: Valid Stage launch wiring, CSS hidden-specificity fix, live window bindings,
 *         and negative-path invalid-descriptor safeguard (Activity unavailable intact).
 * - F-02: Learn primary-surface simplification (single primary CTA + compact progress cue,
 *         duplicate Grade/Today/Done/Pass/Full-Journey/Jump-Grade moved into Your progress,
 *         plain learner language).
 * - F-03: Contextual Voice + Text teacher lifecycle integration (activity_ready,
 *         help_requested, step_changed deduplication & bar-tick suppression,
 *         verified-only activity_completed debrief, active-play suppression & stale-cue
 *         discarding, exact caption/speech parity, no page-load autoplay, account/guest isolation).
 * - F-04: Conditional Up Next Diagram hiding/showing predicate and R1.1 SW/metadata hygiene.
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
const stageShellMod = require(path.join(ROOT, 'src/stage/stage-shell.js'));
const registryMod = require(path.join(ROOT, 'src/stage/activity-registry.js'));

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

test('R11-01/R11-02/R11-03 (F-01): Stage launch wiring fixed, .qc-stage-fallback.hidden enforced, and invalid-descriptor ERROR fallback remains intact', () => {
  // 1. CSS specificity fix ensures hidden Stage fallback/shell/actions do not render when .hidden is set
  assert(html.includes('.qc-stage-fallback.hidden'), '.qc-stage-fallback.hidden must be explicitly styled display:none !important');
  assert(html.includes('.qc-stage-shell.hidden'), '.qc-stage-shell.hidden must be explicitly styled display:none !important');

  // 2. Primary Learn CTA no longer calls non-existent startSmartDrillById; launches real drill/song
  assert(!html.includes('startSmartDrillById'), 'Non-existent startSmartDrillById call must be removed');
  assert(html.includes('launchInteractiveDrill(drillObj, false)'), 'Primary Learn CTA must launch real drill via launchInteractiveDrill');

  // 3. Live window getters expose syllabus/state/user for stage-dom-adapter.js
  assert(html.includes("Object.defineProperty(window, 'QCOACH_GUIDED_UNITS'"), 'Live window.QCOACH_GUIDED_UNITS getter required');
  assert(html.includes("Object.defineProperty(window, 'QCOACH_DRILL_LIBRARY'"), 'Live window.QCOACH_DRILL_LIBRARY getter required');
  assert(html.includes("Object.defineProperty(window, 'qcoachCloudUser'"), 'Live window.qcoachCloudUser getter required');

  // 4. Negative path: genuinely invalid descriptor STILL enters ERROR and reveals #qcStageShellFallback
  const ids = [
    'qcStageShellBar', 'qcStageShellFallback', 'qcStageShellFallbackTitle', 'qcStageShellFallbackMsg',
    'qcStageShellActivityBadge', 'qcStageShellInstrumentBadge', 'qcStageShellTitle',
    'qcStageShellStatusPill', 'qcStageShellSurfaceMeta', 'qcStageShellActions',
    'btnStageShellDone', 'btnStageShellNext', 'qcStageShellLiveRegion'
  ];
  const map = Object.fromEntries(ids.map((id) => [id, makeMockEl(id)]));
  map.qcStageShellFallback.classList.add('hidden');
  const mockDoc = { getElementById: (id) => map[id] || null };

  const shell = stageShellMod.createStageShell({
    document: mockDoc,
    activityRegistry: registryMod,
    getSources: () => ({ activeInstrumentId: 'ukulele', syllabus: { guidedUnits: [], drillLibrary: {} }, songs: [] }),
    launchEngine: () => {}
  });

  const res = shell.play({
    activityType: 'guided-lesson',
    instrumentId: 'ukulele',
    sourceRef: 'nonexistent-invalid-drill-xyz'
  }, { document: mockDoc });

  const st = shell.getState();
  assert.strictEqual(res.ok, false, 'Invalid descriptor must fail resolution');
  assert.strictEqual(st.status, 'error', 'Stage shell must enter ERROR state for invalid descriptor');
  assert(st.lastError && st.lastError.code, 'lastError must be populated for invalid descriptor');
  assert.strictEqual(map.qcStageShellFallback.classList.contains('hidden'), false, 'Activity unavailable fallback must be visible on ERROR');
});

test('R11-04/R11-05/R11-06 (F-02): Learn primary surface has single next action + compact progress cue; duplicate metrics consolidated in Your progress with plain language', () => {
  const learnStart = html.indexOf('<div id="viewLearnPath"');
  const learnEnd = html.indexOf('<!-- /#viewLearnPath -->', learnStart);
  assert(learnStart > 0 && learnEnd > learnStart);
  const learnHtml = html.slice(learnStart, learnEnd);

  const disclosureStart = learnHtml.indexOf('<details id="learnYourProgressDisclosure"');
  assert(disclosureStart > 0, 'Your progress disclosure must exist');
  const defaultSurfaceHtml = learnHtml.slice(0, disclosureStart);
  const disclosureHtml = learnHtml.slice(disclosureStart);

  // Default surface retains single hero progress pill + single primary CTA + Lessons/Practice
  assert(defaultSurfaceHtml.includes('id="learnHeroDrillsBadge"'));
  assert(defaultSurfaceHtml.includes('id="btnLearnPrimaryCta"'));
  assert(defaultSurfaceHtml.includes('>Lessons</button>'));
  assert(defaultSurfaceHtml.includes('>Practice</button>'));

  // Competing progress strip (Grade 1 · Novice + Today: 0/3) is NOT on default primary surface; it lives inside Your progress
  assert(!defaultSurfaceHtml.includes('id="learnProgressSummaryStrip"'), 'Progress summary strip must not clutter default Learn primary surface');
  assert(!defaultSurfaceHtml.includes('id="learnRankBadge"'), 'Duplicate Grade/Novice badge must not clutter default Learn primary surface');
  assert(!defaultSurfaceHtml.includes('id="learnDailyRingPill"'), 'Today 0/3 pill must not clutter default Learn primary surface');
  assert(disclosureHtml.includes('id="learnProgressSummaryStrip"'), 'Progress summary strip must be preserved inside Your progress');
  assert(disclosureHtml.includes('id="learnRankBadge"'), 'Rank badge must be preserved inside Your progress');
  assert(disclosureHtml.includes('id="learnDailyRingPill"'), 'Daily ring pill must be preserved inside Your progress');
  assert(disclosureHtml.includes('id="learnRoadmapInsideProgress"'), 'Collapsed full roadmap host must live inside Your progress');

  // Plain language audit on renderLearnPathView dynamic templates
  assert(!html.includes('▶ Current Focus · ${activeUnit.badge}'), 'Administrative all-caps Current Focus + Done + Pass >= line must be removed');
  assert(html.includes('Your current lessons'), 'Plain learner label "Your current lessons" must be present');
  assert(html.includes('All units &amp; basics'), 'Plain roadmap disclosure label "All units & basics" must be present');
  assert(!html.includes('Full Journey: Unit 0 Basics &amp; Units 1–8 (${masteredItems.length}/${flatSeq.length} Mastered)'), 'Duplicate 0/48 Mastered Full Journey line must be removed');
});

test('R11-07..R11-14 (F-03): Contextual teacher lifecycle (activity_ready, help_requested, step_changed, verified activity_completed), active-play suppression, stale-cue discard, parity, and isolation', () => {
  const spoken = [];
  let cancelCalls = 0;
  function MockUtterance(text) { this.text = text; }
  const mockSynth = {
    speak: (u) => { spoken.push(u.text); },
    cancel: () => { cancelCalls += 1; },
    getVoices: () => [{ name: 'Daniel', lang: 'en-GB' }]
  };
  const store = makeMockStorage();
  const userA = { id: 'learner-A' };
  const userB = { id: 'learner-B' };

  const engine = coachSpeech.createSpeechEngine({
    speechSynthesis: mockSynth,
    SpeechSynthesisUtterance: MockUtterance
  });
  const teacher = coachSpeech.createTeacherController({
    speechEngine: engine,
    getStorage: () => store
  });

  // 1. Passive load / silent restore: caption updated, ZERO speech autoplay
  const passiveReady = teacher.onActivityReady({
    sessionToken: 'sess-1',
    activityId: 'guided-lesson:ukulele:drill-ch-c',
    activityType: 'guided-lesson',
    activityTitle: 'C Major Mastery',
    instrumentId: 'ukulele',
    firstTarget: 'C',
    nextTarget: 'G',
    user: userA,
    userInitiated: false
  });
  assert.strictEqual(passiveReady.ok, true);
  assert.strictEqual(passiveReady.kind, coachSpeech.CUE_KINDS.ACTIVITY_READY);
  assert(passiveReady.text.includes('C Major Mastery') && passiveReady.text.includes('C'));
  assert.strictEqual(passiveReady.delivery.spoken, false, 'Passive activity_ready must never autoplay speech');
  assert.strictEqual(spoken.length, 0);

  // 2. User-initiated activity_ready in Voice + Text speaks exact matching caption
  const activeReady = teacher.onActivityReady({
    sessionToken: 'sess-2',
    activityId: 'song-practice:guitar:song-1',
    activityType: 'song-practice',
    activityTitle: 'Amazing Grace',
    instrumentId: 'guitar',
    firstTarget: 'G',
    nextTarget: 'C',
    user: userA,
    userInitiated: true
  });
  assert.strictEqual(activeReady.delivery.spoken, true);
  assert.strictEqual(activeReady.delivery.captionText, activeReady.delivery.spokenText, 'Exact caption/speech parity required');
  assert.strictEqual(spoken[spoken.length - 1], activeReady.text);
  assert(activeReady.text.includes('Amazing Grace') && activeReady.text.includes('Guitar') && activeReady.text.includes('G'));

  // 3. Learner-requested Help uses current descriptor/chord context
  const helpCue = teacher.onHelpRequested({
    sessionToken: 'sess-2',
    activityId: 'song-practice:guitar:song-1',
    activityTitle: 'Amazing Grace',
    instrumentId: 'guitar',
    currentTarget: 'G',
    nextTarget: 'C',
    targetDetail: 'Frets: 3-2-0-0-0-3',
    user: userA,
    userInitiated: true
  });
  assert.strictEqual(helpCue.kind, coachSpeech.CUE_KINDS.HELP_REQUESTED);
  assert(helpCue.text.includes('G') && helpCue.text.includes('3-2-0-0-0-3') && helpCue.text.includes('C'));
  assert.strictEqual(helpCue.delivery.spoken, true);
  assert.strictEqual(helpCue.delivery.captionText, helpCue.delivery.spokenText);

  // 4. Meaningful step/section transition speaks once, deduplicates repeats, ignores ordinary bar ticks
  const barTick = teacher.onStepChanged({
    sessionToken: 'sess-2',
    sectionName: 'Verse 1',
    isOrdinaryBarTick: true,
    user: userA,
    userInitiated: true
  });
  assert.strictEqual(barTick.skipped, true);
  assert.strictEqual(barTick.reason, 'ordinary_bar_tick');

  const sec1 = teacher.onStepChanged({
    sessionToken: 'sess-2',
    sectionName: 'Chorus',
    transitionKey: 'section:Chorus',
    currentTarget: 'C',
    nextTarget: 'D',
    user: userA,
    userInitiated: true
  });
  assert.strictEqual(sec1.ok, true);
  assert(sec1.text.includes('Chorus') && sec1.text.includes('C'));

  const sec1Dup = teacher.onStepChanged({
    sessionToken: 'sess-2',
    sectionName: 'Chorus',
    transitionKey: 'section:Chorus',
    currentTarget: 'C',
    nextTarget: 'D',
    user: userA,
    userInitiated: true
  });
  assert.strictEqual(sec1Dup.skipped, true);
  assert.strictEqual(sec1Dup.reason, 'duplicate_transition');

  // 5. Active playing suppresses speech; stale cue discarded if session changes before pause
  const spokenBeforePlay = spoken.length;
  engine.setActivePlaying(true);
  const duringPlay = teacher.onStepChanged({
    sessionToken: 'sess-2',
    sectionName: 'Bridge',
    transitionKey: 'section:Bridge',
    currentTarget: 'Em',
    user: userA,
    userInitiated: true
  });
  assert.strictEqual(duringPlay.delivery.spoken, false, 'Must not speak during active playing');
  assert.strictEqual(duringPlay.delivery.queued, true, 'Cue queued while playing');
  assert.strictEqual(spoken.length, spokenBeforePlay);

  // Switch activity/session before stopping playback -> stale queued cue MUST be discarded, NOT replayed
  teacher.resetContext({ sessionToken: 'sess-3', user: userB, instrumentId: 'piano' });
  engine.setActivePlaying(false);
  assert.strictEqual(spoken.length, spokenBeforePlay, 'Stale cue from sess-2/userA must NEVER replay after context switch');
  assert(engine.getStatus().staleDiscardedCount >= 1, 'Stale discarded counter must increment');

  // 6. Valid completion debrief requires verified === true and matching sessionToken; never invents score
  const unverified = teacher.onActivityCompleted({
    verified: false,
    sessionToken: 'sess-3',
    activityTitle: 'C Major Triad',
    scorePct: 95,
    passed: true,
    user: userB,
    userInitiated: true
  });
  assert.strictEqual(unverified.skipped, true);
  assert.strictEqual(unverified.reason, 'unverified_completion');

  const staleComp = teacher.onActivityCompleted({
    verified: true,
    sessionToken: 'sess-2',
    activityTitle: 'Amazing Grace',
    scorePct: 90,
    passed: true,
    user: userB,
    userInitiated: true
  });
  assert.strictEqual(staleComp.skipped, true);
  assert.strictEqual(staleComp.reason, 'stale_session_completion');

  const validComp = teacher.onActivityCompleted({
    verified: true,
    sessionToken: 'sess-3',
    activityTitle: 'C Major Triad',
    scorePct: 88,
    passed: true,
    user: userB,
    userInitiated: true
  });
  assert.strictEqual(validComp.ok, true);
  assert(validComp.text.includes('88%') && validComp.text.includes('C Major Triad'));
  assert.strictEqual(validComp.delivery.captionText, validComp.delivery.spokenText);

  // 7. Blocked / unavailable speech falls back to text without altering saved modality preference
  coachSpeech.setModality('voice_text', { user: userB, storage: store });
  const blockedEngine = coachSpeech.createSpeechEngine({
    speechSynthesis: {
      speak: () => { const e = new Error('blocked'); e.name = 'NotAllowedError'; throw e; },
      cancel: () => {},
      getVoices: () => [{ name: 'Daniel', lang: 'en-GB' }]
    },
    SpeechSynthesisUtterance: MockUtterance
  });
  const blockedRes = blockedEngine.deliverCue({
    text: 'Keep steady tempo.',
    speak: true,
    user: userB,
    storage: store
  });
  assert.strictEqual(blockedRes.spoken, false);
  assert.strictEqual(blockedRes.fallbackToText, true);
  assert.strictEqual(blockedRes.reason, 'autoplay_blocked');
  assert.strictEqual(coachSpeech.getModality({ user: userB, storage: store }), 'voice_text', 'Saved modality preference must not be overwritten on fallback');
});

test('R11-15/R11-20 (F-04): Conditional Up Next Diagram predicate & M5.5.4 R1.1 cache/metadata hygiene', () => {
  assert(html.includes('id="optionalNextFretboardRow" class="hidden rounded-lg bg-[#121212] border border-cyan-500/30 p-1.5 items-center justify-between" hidden aria-hidden="true"'));
  assert(html.includes('#optionalNextFretboardRow.hidden'));
  assert(html.includes('hasValidNextDiagramMarkup'));
  assert(html.includes('id="btnStageCoachHelp"'));
  assert(html.includes('id="stageCoachFallbackHint"'));

  // Metadata & unique R1.1 cache key while keeping user-facing displayVersion 7.5.5
  assert.strictEqual(configMod.APP_META.displayVersion, '7.5.5');
  assert.strictEqual(configMod.APP_META.focusedUxMilestone, 'M5.5.4');
  assert.strictEqual(configMod.APP_META.focusedUxRevision, 'R1.3');
  assert.strictEqual(configMod.APP_META.serviceWorkerCacheName, 'qcoach-studio-v7-5-5-m5-5-4-r1-3-1');
  assert(swSource.includes("const CACHE_NAME = 'qcoach-studio-v7-5-5-m5-5-4-r1-3-1';"));
});
