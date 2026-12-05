#!/usr/bin/env node
'use strict';

/**
 * QCoach Studio — M4 Song-to-Skill Links & Real Learn UI Integration Test Suite
 * Covers: A12, A13, A14, A15, A16, A17
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const config = require('../src/core/config.js');
const m4 = require('../src/core/personalised-practice.js');
const contracts = require('../src/core/assessment-contracts.js');
const dashboard = require('../src/core/dashboard.js');
const dateUtils = require('../src/core/date-utils.js');
const storageMod = require('../src/core/storage.js');
const assessmentEngine = require('../src/core/assessment-engine.js');
const assessmentStore = require('../src/core/assessment-store.js');

const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const swSource = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

function loadSyllabus(inst) {
  const file = inst === 'ukulele' ? 'syllabus.json' : `syllabus_${inst}.json`;
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'packs', file), 'utf8'));
}

function loadRealSongs() {
  const pack1 = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs', 'catholic_and_hymns.json'), 'utf8'));
  const pack2 = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs', 'christmas_and_worship.json'), 'utf8'));
  return [].concat(pack1.songs || pack1, pack2.songs || pack2);
}

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err && err.stack ? err.stack : err}`);
    failed++;
  }
}

console.log('=== QCoach Studio M4 Song-to-Skill & Learn UI Integration Tests ===');

test('A12 & A15: Positive chord-vocabulary song links for Ukulele, Guitar, Piano, Harmonium & native Harmonica chord drill', () => {
  const realSongs = loadRealSongs();
  ['ukulele', 'guitar', 'piano', 'harmonium'].forEach((inst) => {
    const syl = loadSyllabus(inst);
    const transDrill = syl.drillLibrary.transitions.find((d) => d.id === 'drill-tr-c-am');
    assert(transDrill, `${inst} should have drill-tr-c-am`);

    const res = m4.matchSongsToSkills({ instrumentId: inst, drill: transDrill, songs: realSongs });
    assert.strictEqual(res.supported, true, `${inst} chord transition drill should find grounded song link`);
    assert.strictEqual(res.reasonCode, 'shared_chord_vocabulary');
    assert(res.bestMatch.matchedChords.includes('C') && res.bestMatch.matchedChords.includes('Am'));
    assert(res.bestMatch.reasonText.includes('C') && res.bestMatch.reasonText.includes('Am'));
    assert(res.bestMatch.nonClaim.toLowerCase().includes('does not verify'));
  });

  // Harmonica native blow chord drill (+4+5+6 C major)
  const hcaSyl = loadSyllabus('harmonica');
  const hcaChordDrill = hcaSyl.drillLibrary.chords.find((d) => d.id === 'drill-ch-c');
  const hcaRes = m4.matchSongsToSkills({ instrumentId: 'harmonica', drill: hcaChordDrill, songs: realSongs });
  assert.strictEqual(hcaRes.supported, true, 'Harmonica native C blow-chord drill may match songs containing C');
  assert(hcaRes.bestMatch.nonClaim.toLowerCase().includes('embouchure'));
});

test('A12 & A15 (Negative): Bass, Harmonica single-note/scale, and melody drills NEVER fabricate chord-only skill links', () => {
  const realSongs = loadRealSongs();

  // 1. Bass chord-chart songs must NEVER claim a bassline skill link
  const bassSyl = loadSyllabus('bass');
  const bassDrill = bassSyl.drillLibrary.chords[0];
  const bassRes = m4.matchSongsToSkills({ instrumentId: 'bass', drill: bassDrill, songs: realSongs });
  assert.strictEqual(bassRes.supported, false);
  assert.strictEqual(bassRes.reasonCode, 'unsupported_instrument_song_metadata');
  assert.strictEqual(bassRes.matches.length, 0);

  // 2. Harmonica single-note / scale drill must NEVER claim melody/hole link from chords
  const hcaSyl = loadSyllabus('harmonica');
  const hcaScale = hcaSyl.drillLibrary.scales.find((d) => d.id === 'drill-sc-cmaj');
  const hcaScaleRes = m4.matchSongsToSkills({ instrumentId: 'harmonica', drill: hcaScale, songs: realSongs });
  assert.strictEqual(hcaScaleRes.supported, false);
  assert.strictEqual(hcaScaleRes.reasonCode, 'no_melody_metadata_in_song');

  // 3. Piano/Ukulele scale drill must NEVER infer melody from chord-only song metadata
  const pnoSyl = loadSyllabus('piano');
  const pnoScale = pnoSyl.drillLibrary.scales.find((d) => d.id === 'drill-sc-cmaj');
  const pnoScaleRes = m4.matchSongsToSkills({ instrumentId: 'piano', drill: pnoScale, songs: realSongs });
  assert.strictEqual(pnoScaleRes.supported, false);
  assert.strictEqual(pnoScaleRes.reasonCode, 'no_melody_metadata_in_song');

  // 4. Song with completely unrelated chords returns no link
  const unrelatedSongs = [{ id: 'song-unrel', title: 'Unrelated Song', musicalMeta: { key: 'F#', meter: '4/4', bpm: 90, chords: ['F#', 'B'] } }];
  const ukeDrill = loadSyllabus('ukulele').drillLibrary.transitions[0]; // C, Am
  const noMatch = m4.matchSongsToSkills({ instrumentId: 'ukulele', drill: ukeDrill, songs: unrelatedSongs });
  assert.strictEqual(noMatch.supported, false);
  assert.strictEqual(noMatch.reasonCode, 'no_defensible_song_overlap');
});

test('A13 & A14: Real index.html renderWeeklyPracticePlan & completion-only scoping runtime test', () => {
  // Verify actual Learn HTML contains the M4 personalised practice container
  assert(indexHtml.includes('id="learnPersonalisedPracticeCard"'), 'index.html missing #learnPersonalisedPracticeCard');
  assert(indexHtml.includes('id="weeklyPlanBlocks"'), 'index.html missing #weeklyPlanBlocks');
  assert(indexHtml.includes('id="weeklyPlanProgressBadge"'), 'index.html missing #weeklyPlanProgressBadge');
  assert(indexHtml.includes('id="m4PlanSummary"'), 'index.html missing #m4PlanSummary');
  assert(indexHtml.includes('<script src="./src/core/personalised-practice.js"></script>'), 'index.html missing personalised-practice.js script tag');

  // Extract real functions from index.html and execute them in a controlled VM harness
  const extractFn = (src, startMarker, endMarker) => {
    const s = src.indexOf(startMarker);
    const e = src.indexOf(endMarker, s);
    assert(s >= 0 && e > s, `Failed to extract ${startMarker}`);
    return src.slice(s, e);
  };

  const planCtxCode = extractFn(
    indexHtml,
    'function getDailyPlanStorageKey(dateStr)',
    'function getActiveUserScopePrefix()'
  );
  const renderPlanCode = extractFn(
    indexHtml,
    'function escapeM4Html(str)',
    '// 📲 PWA SERVICE WORKER & INSTALL PROMPT'
  );

  // Build minimal DOM & storage harness
  const storeMap = new Map();
  const fakeLocalStorage = {
    getItem: (k) => (storeMap.has(k) ? storeMap.get(k) : null),
    setItem: (k, v) => storeMap.set(String(k), String(v)),
    removeItem: (k) => storeMap.delete(k)
  };

  const listeners = {};
  const badgeEl = { textContent: '' };
  const summaryEl = { textContent: '' };
  const wrapEl = {
    innerHTML: '',
    querySelector(sel) {
      const m = sel.match(/data-plan-block="([^"]+)"/);
      if (!m) return null;
      const key = m[1];
      return {
        addEventListener(ev, fn) {
          if (ev === 'click') listeners[key] = fn;
        }
      };
    }
  };

  const launchedDrills = [];
  const selectedSongs = [];
  let activeView = 'learn';
  let currentDate = '2026-12-02';
  let currentAccount = 'guest';
  let currentInst = 'ukulele';

  const ukeSyl = loadSyllabus('ukulele');
  const realSongs = loadRealSongs();

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    localStorage: fakeLocalStorage,
    QCoach: {
      config,
      dateUtils,
      storage: storageMod,
      dashboard,
      assessmentContracts: contracts,
      assessmentEngine,
      assessmentStore,
      personalisedPractice: m4
    },
    QCOACH_GUIDED_UNITS: ukeSyl.guidedUnits,
    QCOACH_DRILL_LIBRARY: ukeSyl.drillLibrary,
    qcoachCloudUser: null,
    state: { pendingPlanContext: null, songs: realSongs, latestPersonalisedPlan: null },
    document: {
      getElementById(id) {
        if (id === 'weeklyPlanBlocks') return wrapEl;
        if (id === 'weeklyPlanProgressBadge') return badgeEl;
        if (id === 'm4PlanSummary') return summaryEl;
        return null;
      }
    },
    getLocalDateKey: () => currentDate,
    getActiveAccountScopeId: () => currentAccount,
    getActiveInstrument: () => currentInst,
    getActiveUserScopePrefix: () => (currentInst === 'ukulele' ? `qcoach_u_${currentAccount}_` : `qcoach_u_${currentAccount}_${currentInst}_`),
    getDrillScorecardsMap: () => ({}),
    getProficiencyProfile: () => ({ verifiedGrade: 1 }),
    launchInteractiveDrill: (drill) => {
      sandbox.clearPendingPracticePlanContext();
      launchedDrills.push(drill);
    },
    selectSongById: async (songId) => {
      sandbox.clearPendingPracticePlanContext();
      selectedSongs.push(songId);
    },
    setActiveView: (v) => { activeView = v; }
  };

  vm.createContext(sandbox);
  vm.runInContext(planCtxCode + '\n' + renderPlanCode, sandbox);

  // 1. Render plan -> 4 blocks with "Why this:" explanations and 0 / 4 done
  sandbox.renderWeeklyPracticePlan();
  assert.strictEqual(badgeEl.textContent, '0 / 4 Blocks Today');
  assert(summaryEl.textContent.toLowerCase().includes('building your practice profile'));
  assert(wrapEl.innerHTML.includes('Why this:'), 'Cards must display learner-facing Why this reasoning');
  assert(wrapEl.innerHTML.includes('data-plan-block="warmup"'));
  assert(wrapEl.innerHTML.includes('data-plan-block="focus"'));
  assert(wrapEl.innerHTML.includes('data-plan-block="revision"'));
  assert(wrapEl.innerHTML.includes('data-plan-block="song"'));

  // 2. Click focus card -> launches drill, sets pending context, does NOT mark complete on launch!
  const focusBlock = sandbox.state.latestPersonalisedPlan.blocks.find((b) => b.blockKey === 'focus');
  listeners.focus();
  assert.strictEqual(launchedDrills.length, 1);
  assert.strictEqual(launchedDrills[0].id, focusBlock.activityId);
  assert.strictEqual(badgeEl.textContent, '0 / 4 Blocks Today', 'Launching a block must NEVER mark it complete');

  // 3. Completing an UNRELATED drill does NOT complete the focus block
  const wrongCompleted = sandbox.completePendingPracticePlanIfMatched('drill-unrelated-999');
  assert.strictEqual(wrongCompleted, false);
  assert.strictEqual(badgeEl.textContent, '0 / 4 Blocks Today');

  // 4. Switching instrument prevents completing previous instrument's plan block
  currentInst = 'guitar';
  const crossInst = sandbox.completePendingPracticePlanIfMatched(focusBlock.completionTargetId);
  assert.strictEqual(crossInst, false);
  currentInst = 'ukulele';

  // 5. Re-launch focus and complete the EXACT matching drill -> marks ONLY focus done (1 / 4)
  listeners.focus();
  const matched = sandbox.completePendingPracticePlanIfMatched(focusBlock.completionTargetId);
  assert.strictEqual(matched, true);
  assert.strictEqual(badgeEl.textContent, '1 / 4 Blocks Today');

  // 6. Switching to Account B starts fresh at 0 / 4 (strict account isolation)
  currentAccount = 'acct-B';
  sandbox.renderWeeklyPracticePlan();
  assert.strictEqual(badgeEl.textContent, '0 / 4 Blocks Today');
});

test('A16 & A17: Offline/corrupt-storage/missing-pack resilience, SW precache, version alignment, and zero raw audio persistence', () => {
  // Corrupt storage that throws on getItem/setItem
  const brokenStorage = {
    getItem() { throw new Error('QuotaExceededError'); },
    setItem() { throw new Error('QuotaExceededError'); }
  };

  // Must never throw or require network/syllabus/songs
  const fallbackPlan = m4.buildPersonalisedPracticePlan({
    instrumentId: 'bass',
    storage: brokenStorage,
    syllabus: null,
    songs: [],
    now: new Date('2026-12-02T12:00:00.000Z')
  });
  assert.strictEqual(fallbackPlan.instrumentId, 'bass');
  assert.strictEqual(fallbackPlan.blocks.length, 4);

  // Version & SW cache/precache check
  assert.strictEqual(config.APP_META.version, '7.5.5-m5');
  assert.strictEqual(config.APP_META.milestone, 'M5');
  assert(swSource.includes("CACHE_NAME = 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2'"), 'sw.js CACHE_NAME must be bumped for M4');
  assert(swSource.includes("'./src/core/personalised-practice.js'"), 'sw.js CORE_ASSETS must precache personalised-practice.js');

  // Zero raw audio persistence or network fetch in M4 module
  const m4Src = fs.readFileSync(path.join(ROOT, 'src/core/personalised-practice.js'), 'utf8');
  assert(!/\bfetch\s*\(/.test(m4Src), 'personalised-practice.js must have zero network fetch calls');
  assert(!/AudioBuffer|MediaRecorder|getUserMedia/.test(m4Src), 'personalised-practice.js must not capture or store raw audio');
});

console.log(`\n${failed === 0 ? 'ALL' : 'SOME'} ${passed}/${passed + failed} M4 SONG-LINKS & LEARN UI INTEGRATION TESTS PASSED!`);
process.exit(failed === 0 ? 0 : 1);
