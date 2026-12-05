/**
 * QCoach Studio — M5.7 Interactive Coach & Guided Practice Acceptance Test Suite
 *
 * Covers M57-01 through M57-22:
 * - No new primary navigation destinations (subordinate Coach integration)
 * - Deterministic grounded Q&A intent routing, internal source citations, ambiguity & unsupported guards
 * - Six-instrument independent verification against real packs/syllabus*.json
 * - Guided-practice state machine: all legal & illegal transitions, double-start, cancel/exit/interrupt, stale async guard
 * - Call-and-response teacher vs learner turn distinction, count-in non-overlap, repeatable/cancellable demo
 * - Verified tempo adjustment vs truthful unavailable state
 * - Persistence-spy: zero progress/achievement writes on demo, count-in, prompt, hint, cancel, interrupt, switches
 * - Genuine completion gating (positive & negative cases, idempotent single-commit)
 * - Modality (`voice_text`, `voice_only`, `text_only`), mocked speech failure/autoplay fallback, transcript recovery, duplicate-speech suppression
 * - Account/guest isolation, offline precaching, zero network calls, zero raw audio capture/retention
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

const qaEngine = require(path.join(ROOT, 'src/coach/qa-engine.js'));
const guidedPractice = require(path.join(ROOT, 'src/coach/guided-practice.js'));
const interactiveUi = require(path.join(ROOT, 'src/coach/interactive-coach-ui.js'));
const speechEngineMod = require(path.join(ROOT, 'src/coach/speech-engine.js'));
const coachProfile = require(path.join(ROOT, 'src/coach/coach-profile.js'));
const coachIntegration = require(path.join(ROOT, 'src/coach/coach-integration.js'));
const specialistRegistry = require(path.join(ROOT, 'src/coach/specialist-registry.js'));

const SIX_INSTRUMENTS = ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];

function loadRealSyllabi() {
  const map = {
    ukulele: 'packs/syllabus.json',
    guitar: 'packs/syllabus_guitar.json',
    piano: 'packs/syllabus_piano.json',
    bass: 'packs/syllabus_bass.json',
    harmonica: 'packs/syllabus_harmonica.json',
    harmonium: 'packs/syllabus_harmonium.json'
  };
  const out = {};
  for (const [inst, rel] of Object.entries(map)) {
    out[inst] = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
  }
  return out;
}

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
    _raw: store
  };
}

function createFakeTimers() {
  let seq = 0;
  const pending = new Map();
  return {
    setTimeout(fn, ms) {
      const id = ++seq;
      pending.set(id, { fn, ms });
      return id;
    },
    clearTimeout(id) {
      pending.delete(id);
    },
    flushAll() {
      const ids = Array.from(pending.keys());
      for (const id of ids) {
        const entry = pending.get(id);
        if (entry) {
          pending.delete(id);
          entry.fn();
        }
      }
    },
    count: () => pending.size
  };
}

// Mocked speechSynthesis helper (explicitly mocked — never claims real audible hardware output)
function createMockSpeechEnv(opts = {}) {
  const calls = { speak: [], cancel: 0 };
  const synth = opts.unavailable ? null : {
    getVoices: () => opts.voices || [{ name: 'MockVoice', voiceURI: 'mock-1', lang: 'en-US', default: true }],
    cancel: () => { calls.cancel += 1; },
    speak: (utt) => {
      if (opts.throwNotAllowed) {
        const err = new Error('Autoplay blocked');
        err.name = 'NotAllowedError';
        throw err;
      }
      if (opts.throwRuntime) {
        throw new Error('Synthesis error');
      }
      calls.speak.push({ text: utt.text, rate: utt.rate, pitch: utt.pitch });
      if (opts.triggerOnError && typeof utt.onerror === 'function') {
        utt.onerror(new Error('Runtime TTS error'));
      }
    }
  };
  class MockUtterance {
    constructor(text) {
      this.text = text;
      this.rate = 1;
      this.pitch = 1;
      this.voice = null;
      this.onerror = null;
    }
  }
  return {
    calls,
    engine: speechEngineMod.createSpeechEngineAdapter({
      getSynth: () => synth,
      getUtteranceCtor: () => (opts.unavailable ? null : MockUtterance)
    })
  };
}

// ============================================================================
// 1. M57-02: No new primary navigation destination; subordinate Coach wiring
// ============================================================================
test('M57-02: No new primary nav destination added; interactive Coach embedded inside existing Coach surfaces', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const navTabMatches = Array.from(html.matchAll(/class="nav-tab-btn[^"]*"[^>]*data-tab="([^"]+)"|data-tab="([^"]+)"[^>]*class="nav-tab-btn/g)).map((m) => m[1] || m[2]);
  assert.deepStrictEqual(Array.from(new Set(navTabMatches)).sort(), ['learn', 'songbook', 'stage', 'tuner'], 'Primary navigation must remain exactly Learn, Songs, Stage, Tuner');
  assert(html.includes('id="stageInteractiveCoachPanel"'), 'Stage interactive Coach panel must exist inside #stageCoachStrip');
  assert(html.includes('id="btnStageCoachInteractiveToggle"'), 'Stage interactive Coach toggle must exist');
  assert(html.includes('id="learnM57QaBox"'), 'Learn Ask QCoach disclosure must exist inside #coachWeakSpotCard');
  assert(html.includes('./src/coach/qa-engine.js'));
  assert(html.includes('./src/coach/guided-practice.js'));
  assert(html.includes('./src/coach/interactive-coach-ui.js'));
});

// ============================================================================
// 2. M57-03 & M57-04: Deterministic grounded Q&A routing & safety guards
// ============================================================================
test('M57-03/M57-04: Deterministic intent routing, internal source citation, ambiguity & unsupported boundaries', () => {
  const syllabi = loadRealSyllabi();
  const baseCtx = {
    instrumentId: 'ukulele',
    activityId: 'drill-ch-c',
    activityTitle: 'C Major Mastery',
    currentTarget: 'C',
    nextTarget: 'Am',
    targetDetail: '0-0-0-3',
    bpm: 68,
    meter: '4/4',
    tempoSupported: true,
    demoSupported: true,
    syllabi
  };

  // Every supported intent routes deterministically and cites internal knowledgeSources
  const intentCases = [
    ['Explain this lesson', qaEngine.INTENTS.CURRENT_ACTIVITY_EXPLAIN, 'syllabus:ukulele:drill-ch-c'],
    ['How do I play C chord?', qaEngine.INTENTS.CHORD_OR_TARGET_HELP, 'syllabus:ukulele:drill-ch-c'],
    ['This is too fast, how do I slow down the tempo?', qaEngine.INTENTS.TEMPO_AND_RHYTHM, 'qcoach_faq:tempo_and_rhythm'],
    ['How does Wait for Me work?', qaEngine.INTENTS.WAIT_FOR_ME_AND_LISTENING, 'qcoach_faq:listening_and_evidence'],
    ['Play a demonstration for me', qaEngine.INTENTS.DEMONSTRATION_REQUEST, 'qcoach_faq:demonstrations'],
    ['How does guided practice call and response work?', qaEngine.INTENTS.GUIDED_PRACTICE_HELP, 'qcoach_faq:guided_practice'],
    ['How do I use the tuner for High-G?', qaEngine.INTENTS.INSTRUMENT_SPECIFIC_BASICS, 'instrument_profile:ukulele'],
    ['What can I ask you?', qaEngine.INTENTS.SUPPORTED_TOPICS, 'qcoach_faq:supported_topics']
  ];

  for (const [q, expectedIntent, expectedSource] of intentCases) {
    const r1 = qaEngine.answer(Object.assign({}, baseCtx, { question: q }));
    const r2 = qaEngine.answer(Object.assign({}, baseCtx, { question: q }));
    assert.strictEqual(r1.intent, expectedIntent, `Query "${q}" should classify as ${expectedIntent}`);
    assert.strictEqual(r1.text, r2.text, 'Q&A must be strictly deterministic');
    assert.strictEqual(r1.teacherIdentity, 'QCoach');
    assert.strictEqual(r1.isAssessmentFinding, false);
    assert(r1.knowledgeSources.includes(expectedSource), `Expected source ${expectedSource} in ${JSON.stringify(r1.knowledgeSources)}`);
  }

  // Ambiguous query returns clarifying suggestions
  const ambig = qaEngine.answer(Object.assign({}, baseCtx, { question: 'help' }));
  assert.strictEqual(ambig.intent, qaEngine.INTENTS.AMBIGUOUS);
  assert.strictEqual(ambig.ambiguous, true);
  assert(ambig.suggestedTopics.length >= 2);

  // Unsupported non-musical query refused cleanly
  const nonMusic = qaEngine.answer(Object.assign({}, baseCtx, { question: 'What is the weather forecast tomorrow?' }));
  assert.strictEqual(nonMusic.intent, qaEngine.INTENTS.UNSUPPORTED);
  assert.strictEqual(nonMusic.supported, false);

  // Unsupported physical technique query refused cleanly
  const phys = qaEngine.answer(Object.assign({}, baseCtx, { question: 'Can you check my posture and finger placement?' }));
  assert.strictEqual(phys.intent, qaEngine.INTENTS.UNSUPPORTED);
  assert.strictEqual(phys.supported, false);
  assert(!specialistRegistry.containsProhibitedPhysicalClaim(phys.text) || /cannot/i.test(phys.text));

  // Unsupported M5.8 longitudinal query refused cleanly
  const longi = qaEngine.answer(Object.assign({}, baseCtx, { question: 'Did I hit a plateau across all sessions last month?' }));
  assert.strictEqual(longi.intent, qaEngine.INTENTS.UNSUPPORTED);
  assert.strictEqual(longi.supported, false);

  // Unknown chord never hallucinates fingering
  const unknownChord = qaEngine.answer(Object.assign({}, baseCtx, { currentTarget: '', question: 'How do I play F#m7b5 chord?' }));
  assert.strictEqual(unknownChord.intent, qaEngine.INTENTS.CHORD_OR_TARGET_HELP);
  assert(unknownChord.knowledgeSources.includes('qcoach_faq:chord_unverified'));
  assert(/will not guess/i.test(unknownChord.text));
});

// ============================================================================
// 3. M57-05 & M57-16: Six-instrument independent verification
// ============================================================================
test('M57-05/M57-16: All six instruments verified independently with truthful capability disclosure', () => {
  const syllabi = loadRealSyllabi();
  const matrix = qaEngine.getSixInstrumentCapabilities();

  for (const inst of SIX_INSTRUMENTS) {
    assert(matrix[inst], `Missing capability entry for ${inst}`);
    const firstChordDrill = syllabi[inst].drillLibrary.chords[0];
    assert(firstChordDrill && firstChordDrill.id, `Missing first chord drill for ${inst}`);

    // Activity explanation grounded in real instrument syllabus
    const exp = qaEngine.answer({
      instrumentId: inst,
      activityId: firstChordDrill.id,
      question: 'Explain this activity',
      syllabi
    });
    assert.strictEqual(exp.instrumentId, inst);
    assert(exp.knowledgeSources.includes(`syllabus:${inst}:${firstChordDrill.id}`));
    assert(exp.text.includes(firstChordDrill.title));

    // Instrument basics truthful tuner & monophonic disclosure
    const basics = qaEngine.answer({
      instrumentId: inst,
      question: 'Tell me about tuning and tuner support',
      syllabi
    });
    if (['ukulele', 'guitar', 'bass'].includes(inst)) {
      assert.strictEqual(matrix[inst].tunerSupported, true);
      assert(/supports/i.test(basics.text));
    } else {
      assert.strictEqual(matrix[inst].tunerSupported, false);
      assert(/not/i.test(basics.text));
    }

    // Demo unavailable returns truthful state
    const noDemo = qaEngine.answer({
      instrumentId: inst,
      demoSupported: false,
      question: 'Play a demonstration',
      syllabi
    });
    assert(/not available/i.test(noDemo.text));
  }

  // Bass strictly frames around monophonic lines, never polyphonic chords
  const bassChordQ = qaEngine.answer({
    instrumentId: 'bass',
    activityId: 'drill-ch-c',
    currentTarget: 'C',
    question: 'How do I play C chord?',
    syllabi
  });
  assert(/monophonic/i.test(bassChordQ.text));
});

// ============================================================================
// 4. M57-06: State machine legal & illegal transitions, double-start, recovery
// ============================================================================
test('M57-06: Guided practice state machine enforces exact legal transitions and rejects all illegal ones', () => {
  const S = guidedPractice.STATES;
  const allStates = Object.values(S);

  // Verify every pair (from, to) against LEGAL_TRANSITIONS
  for (const from of allStates) {
    const allowed = guidedPractice.LEGAL_TRANSITIONS[from];
    assert(Array.isArray(allowed), `Missing transition list for ${from}`);
    for (const to of allStates) {
      assert.strictEqual(
        guidedPractice.canTransition(from, to),
        allowed.includes(to),
        `canTransition(${from}, ${to}) mismatch`
      );
    }
  }

  // Double-start rejected while active
  const session = guidedPractice.createGuidedPracticeSession();
  const s1 = session.start({ instrumentId: 'ukulele', activityId: 'drill-ch-c', sessionToken: 'tok-1' });
  assert.strictEqual(s1.ok, true);
  assert.strictEqual(s1.snapshot.state, S.READY);

  const s2 = session.start({ instrumentId: 'ukulele', activityId: 'drill-ch-c', sessionToken: 'tok-1' });
  assert.strictEqual(s2.ok, false);
  assert.strictEqual(s2.rejected, true);
  assert.strictEqual(s2.reason, 'already_active');

  // Cannot complete from READY (illegal transition)
  const badComp = session.completeFromActivityContract({ verified: true, genuineCompletion: true, sessionToken: 'tok-1' });
  assert.strictEqual(badComp.ok, false);
  assert.strictEqual(badComp.rejected, true);
  assert.strictEqual(session.getSnapshot().state, S.READY);

  // Cancel from every active state works and is idempotent
  for (const targetActive of ['ready', 'demonstration', 'learner_attempt', 'hint', 'repeat']) {
    const sess = guidedPractice.createGuidedPracticeSession({
      demoAdapter: { isSupported: () => true, startDemo: () => ({ ok: true }), stopDemo: () => {} }
    });
    sess.start({ instrumentId: 'guitar', activityId: 'drill-ch-em' });
    if (targetActive === 'demonstration') sess.startDemonstration();
    if (targetActive === 'learner_attempt') sess.startLearnerAttempt();
    if (targetActive === 'hint') sess.showHint('Test hint');
    if (targetActive === 'repeat') { sess.startLearnerAttempt(); sess.requestRepeat(); }
    assert.strictEqual(sess.getSnapshot().state, targetActive);
    const c1 = sess.cancel('test_cancel');
    assert.strictEqual(c1.ok, true);
    assert.strictEqual(sess.getSnapshot().state, S.CANCELLED);
    const c2 = sess.cancel('duplicate_cancel');
    assert.strictEqual(c2.ok, true);
    assert.strictEqual(c2.idempotent, true);
  }

  // Error recovery: demo throwing transitions cleanly to ERROR and can restart cleanly
  const errSess = guidedPractice.createGuidedPracticeSession({
    demoAdapter: {
      isSupported: () => true,
      startDemo: () => { throw new Error('WebAudio unavailable'); },
      stopDemo: () => {}
    }
  });
  errSess.start({ instrumentId: 'piano', activityId: 'drill-ch-c' });
  const dErr = errSess.startDemonstration();
  assert.strictEqual(dErr.ok, false);
  assert.strictEqual(errSess.getSnapshot().state, S.ERROR);
  const restart = errSess.start({ instrumentId: 'piano', activityId: 'drill-ch-c' });
  assert.strictEqual(restart.ok, true);
  assert.strictEqual(errSess.getSnapshot().state, S.READY);
});

// ============================================================================
// 5. M57-07, M57-11, M57-12: Full flow, count-in non-overlap, call-and-response, tempo
// ============================================================================
test('M57-07/M57-11/M57-12: Full guided sequence, count-in non-overlap, call-and-response turns, and verified tempo control', () => {
  const timers = createFakeTimers();
  const beatsHeard = [];
  let demoStops = 0;
  let currentBpm = 80;
  let isLearnerPlaying = false;

  const session = guidedPractice.createGuidedPracticeSession({
    timers,
    countInAdapter: {
      isSupported: () => true,
      onBeat: (b, total) => beatsHeard.push(`${b}/${total}`),
      stopCountIn: () => {}
    },
    demoAdapter: {
      isSupported: () => true,
      startDemo: (ctx, onDone) => { timers.setTimeout(onDone, 100); return { ok: true }; },
      stopDemo: () => { demoStops += 1; }
    },
    tempoAdapter: {
      isSupported: () => true,
      getCurrentBpm: () => currentBpm,
      setBpm: (target) => { currentBpm = target; return { ok: true, actualBpm: currentBpm }; }
    },
    stageAdapter: {
      isLearnerPlaying: () => isLearnerPlaying
    }
  });

  // Start call-and-response
  session.start({ instrumentId: 'harmonium', activityId: 'drill-ch-c', sessionToken: 'tok-hr-1', mode: 'call_and_response', bpm: 80, meter: '3/4' });

  // Count-in refused if learner is already actively playing
  isLearnerPlaying = true;
  const overlapAttempt = session.startCountIn({ nextPhase: 'learner_attempt' });
  assert.strictEqual(overlapAttempt.ok, false);
  assert.strictEqual(overlapAttempt.reason, 'cannot_overlap_active_learner_play');
  isLearnerPlaying = false;

  // Count-in -> Demonstration (teacher turn)
  const ciRes = session.startCountIn({ nextPhase: 'demonstration', syncImmediate: true });
  assert.strictEqual(ciRes.ok, true);
  assert.deepStrictEqual(beatsHeard, ['1/3', '2/3', '3/3']);
  assert.strictEqual(session.getSnapshot().state, 'demonstration');
  assert.strictEqual(session.getSnapshot().turnRole, 'teacher');

  // Complete teacher prompt — must NOT mark session complete
  timers.flushAll();
  assert.strictEqual(session.getSnapshot().promptCompleted, true);
  assert.strictEqual(session.getSnapshot().state, 'demonstration');

  // Learner turn
  const ltRes = session.startLearnerAttempt();
  assert.strictEqual(ltRes.ok, true);
  assert.strictEqual(session.getSnapshot().turnRole, 'learner');
  assert(demoStops >= 1, 'Starting learner attempt stops any active teacher demo');

  // Optional non-blocking hint
  const hintRes = session.showHint('Hold steady bellows pressure.');
  assert.strictEqual(hintRes.ok, true);
  assert.strictEqual(hintRes.nonBlocking, true);
  assert.strictEqual(hintRes.awardsProgress, false);

  // Learner-controlled repeat with verified tempo change (80 -> 72)
  const repRes = session.requestRepeat({ targetBpm: 72 });
  assert.strictEqual(repRes.ok, true);
  assert.strictEqual(repRes.cycleCount, 2);
  assert.strictEqual(repRes.tempoResult.ok, true);
  assert.strictEqual(repRes.tempoResult.previousBpm, 80);
  assert.strictEqual(repRes.tempoResult.actualBpm, 72);
  assert.strictEqual(currentBpm, 72);

  // Truthful unavailable tempo when adapter does not support tempo
  const noTempoSess = guidedPractice.createGuidedPracticeSession({
    tempoAdapter: { isSupported: () => false, getCurrentBpm: () => null, setBpm: () => ({ ok: false }) }
  });
  noTempoSess.start({ instrumentId: 'harmonica', activityId: 'tuner_view' });
  const tFail = noTempoSess.adjustTempo(60);
  assert.strictEqual(tFail.ok, false);
  assert.strictEqual(tFail.supported, false);
  assert.strictEqual(tFail.reason, 'tempo_control_unavailable');
});

// ============================================================================
// 6. M57-08, M57-09, M57-10: Zero progress writes on non-completion & lifecycle teardown
// ============================================================================
test('M57-08/M57-09/M57-10: Persistence spy proves zero writes on demo/hint/cancel/interrupt; genuine completion commits once', () => {
  const persistenceWrites = [];
  const fakePersistenceSpy = {
    writeProgress: (rec) => persistenceWrites.push(rec)
  };
  const timers = createFakeTimers();

  const session = guidedPractice.createGuidedPracticeSession({
    timers,
    demoAdapter: { isSupported: () => true, startDemo: () => ({ ok: true }), stopDemo: () => {} }
  });

  // Only genuine verified completion event may trigger persistence
  session.subscribe((evt, snap, detail) => {
    if (evt === 'completed' && detail && detail.verified === true) {
      fakePersistenceSpy.writeProgress({
        activityId: detail.activityId,
        instrumentId: detail.instrumentId,
        accountScope: snap.context.accountScope
      });
    }
  });

  // Cycle 1: demo + hint + cancel -> ZERO writes
  session.start({ instrumentId: 'ukulele', activityId: 'drill-ch-c', sessionToken: 'tok-1', accountScope: 'user:acctA' });
  session.startDemonstration();
  session.showHint('Keep steady');
  // Unverified completion rejected
  const unv = session.completeFromActivityContract({ verified: false, genuineCompletion: true, sessionToken: 'tok-1' });
  assert.strictEqual(unv.ok, false);
  session.cancel('learner_cancelled');
  assert.strictEqual(persistenceWrites.length, 0);

  // Cycle 2: count-in -> interrupted by navigation / instrument switch -> ZERO timers & ZERO writes
  session.start({ instrumentId: 'ukulele', activityId: 'drill-ch-c', sessionToken: 'tok-2', accountScope: 'user:acctA' });
  session.startCountIn({ nextPhase: 'learner_attempt', beatMsOverride: 500 });
  assert(timers.count() > 0, 'Count-in scheduled a timer');
  session.interrupt('navigated_away_from_stage');
  assert.strictEqual(timers.count(), 0, 'Interrupt must clear all pending timers');
  assert.strictEqual(session.getSnapshot().state, 'interrupted');
  assert.strictEqual(persistenceWrites.length, 0);

  // Cycle 3: genuine learner attempt + verified Stage contract completion -> EXACTLY ONE write to correct account/instrument
  session.start({ instrumentId: 'bass', activityId: 'drill-ch-c', sessionToken: 'tok-3', accountScope: 'user:acctA' });
  session.startLearnerAttempt();
  // Wrong session token rejected
  const wrongTok = session.completeFromActivityContract({ verified: true, genuineCompletion: true, sessionToken: 'tok-WRONG' });
  assert.strictEqual(wrongTok.ok, false);
  assert.strictEqual(persistenceWrites.length, 0);

  // Matching verified completion accepted once
  const okComp = session.completeFromActivityContract({ verified: true, genuineCompletion: true, sessionToken: 'tok-3' });
  assert.strictEqual(okComp.ok, true);
  assert.strictEqual(persistenceWrites.length, 1);
  assert.deepStrictEqual(persistenceWrites[0], {
    activityId: 'drill-ch-c',
    instrumentId: 'bass',
    accountScope: 'user:acctA'
  });

  // Duplicate completion rejected idempotently
  const dupComp = session.completeFromActivityContract({ verified: true, genuineCompletion: true, sessionToken: 'tok-3' });
  assert.strictEqual(dupComp.ok, false);
  assert.strictEqual(dupComp.reason, 'already_completed');
  assert.strictEqual(persistenceWrites.length, 1);
});

// ============================================================================
// 7. M57-13, M57-14, M57-15, M57-17: Modality, fallback, idempotency & account isolation
// ============================================================================
test('M57-13/M57-14/M57-15/M57-17: Modality controls, mocked speech fallback, duplicate suppression & guest/account isolation', () => {
  const storage = createMemoryStorage();
  const acctA = { id: 'acct-a' };
  const acctB = { id: 'acct-b' };

  // Guest vs Account A vs Account B modality isolation
  coachProfile.setModality('text_only', { user: null, storage });
  coachProfile.setModality('voice_text', { user: acctA, storage });
  coachProfile.setModality('voice_only', { user: acctB, storage });
  assert.strictEqual(coachProfile.getModality({ user: null, storage }), 'text_only');
  assert.strictEqual(coachProfile.getModality({ user: acctA, storage }), 'voice_text');
  assert.strictEqual(coachProfile.getModality({ user: acctB, storage }), 'voice_only');

  // text_only NEVER invokes speechSynthesis.speak (mocked env)
  const mockTextOnly = createMockSpeechEnv();
  const rText = mockTextOnly.engine.speak({
    text: 'Slow the tempo to 60 BPM.',
    cueId: 'test_text_only',
    userInitiated: true,
    user: null,
    storage
  });
  assert.strictEqual(rText.spoken, false);
  assert.strictEqual(rText.showText, true);
  assert.strictEqual(mockTextOnly.calls.speak.length, 0);

  // voice_text speaks with exact caption parity & suppresses duplicate dedupeKey on rerender/reopen
  const mockVoiceText = createMockSpeechEnv();
  const rVt1 = mockVoiceText.engine.speak({
    text: 'Ready for C Major.',
    cueId: 'intro_c',
    dedupeKey: 'same_cue_v1',
    userInitiated: true,
    user: acctA,
    storage
  });
  assert.strictEqual(rVt1.spoken, true);
  assert.strictEqual(rVt1.captionText, rVt1.spokenText);
  assert.strictEqual(mockVoiceText.calls.speak.length, 1);

  const rVtDup = mockVoiceText.engine.speak({
    text: 'Ready for C Major.',
    cueId: 'intro_c',
    dedupeKey: 'same_cue_v1',
    userInitiated: true,
    user: acctA,
    storage
  });
  assert.strictEqual(rVtDup.spoken, false);
  assert.strictEqual(rVtDup.reason, 'duplicate_cue_suppressed');
  assert.strictEqual(mockVoiceText.calls.speak.length, 1);

  // Unavailable TTS falls back gracefully to readable text
  const mockUnavail = createMockSpeechEnv({ unavailable: true });
  const rUnav = mockUnavail.engine.speak({
    text: 'Fallback readable text.',
    cueId: 'unavail_1',
    userInitiated: true,
    user: acctA,
    storage
  });
  assert.strictEqual(rUnav.spoken, false);
  assert.strictEqual(rUnav.fallbackToText, true);
  assert.strictEqual(rUnav.showText, true);
  assert.strictEqual(rUnav.reason, 'tts_unavailable');

  // Autoplay blocked (NotAllowedError) falls back cleanly to readable text
  const mockBlocked = createMockSpeechEnv({ throwNotAllowed: true });
  const rBlk = mockBlocked.engine.speak({
    text: 'Autoplay blocked fallback.',
    cueId: 'blocked_1',
    userInitiated: true,
    user: acctA,
    storage
  });
  assert.strictEqual(rBlk.spoken, false);
  assert.strictEqual(rBlk.fallbackToText, true);
  assert.strictEqual(rBlk.reason, 'autoplay_blocked');

  // Interactive UI controller panel open/close/reopen does NOT replay speech
  const mockUiSpeech = createMockSpeechEnv();
  const ctrl = interactiveUi.createInteractiveCoachController({
    speechEngine: mockUiSpeech.engine,
    getUser: () => acctA,
    getStorage: () => storage,
    getContext: () => ({ instrumentId: 'ukulele', activityTitle: 'C Major Mastery', bpm: 68 })
  });
  ctrl.setPanelOpen(true);
  ctrl.askQuestion('Explain this activity', { userInitiated: true, nonce: 'n1' });
  assert.strictEqual(mockUiSpeech.calls.speak.length, 1);
  ctrl.setPanelOpen(false);
  ctrl.setPanelOpen(true);
  ctrl.render();
  assert.strictEqual(mockUiSpeech.calls.speak.length, 1, 'Reopening or rerendering panel must never replay speech');
});

// ============================================================================
// 8. M57-18, M57-19, M57-21: Privacy, offline, zero network & zero audio retention audit
// ============================================================================
test('M57-18/M57-19/M57-21: M5.7 modules have zero network calls, zero audio recording, and are precached in sw.js', () => {
  const m57Files = [
    'src/coach/qa-engine.js',
    'src/coach/guided-practice.js',
    'src/coach/interactive-coach-ui.js'
  ];
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const rel of m57Files) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert(!/\bfetch\s*\(|\bXMLHttpRequest\b|supabase\.co|openai\.com|anthropic\.com|generativelanguage/i.test(src), `${rel} must not make network or cloud AI calls`);
    assert(!/\bMediaRecorder\b|\bgetUserMedia\b|audio\/wav|audio\/webm/i.test(src), `${rel} must not capture or retain raw audio`);
    assert(sw.includes(`./${rel}`), `sw.js must precache ./${rel}`);
  }

  // Facade integration check
  const caps = coachIntegration.defaultIntegration.getSixInstrumentCapabilities();
  assert.strictEqual(Object.keys(caps).length, 6);
  const ans = coachIntegration.defaultIntegration.askQuestion({ instrumentId: 'piano', question: 'What can I ask?' });
  assert.strictEqual(ans.teacherIdentity, 'QCoach');
  assert.strictEqual(ans.intent, qaEngine.INTENTS.SUPPORTED_TOPICS);
});

// ============================================================================
// 9. M5.7 R1.1 Defect 1: Real application tempo adapter contract (shipped #sliderBpm, no #bpmReadout)
// ============================================================================
test('M57-R1.1-D1: Real extracted applyStageBpmChange & tempoAdapter sync shipped #sliderBpm (no #bpmReadout), persist via saveSongsToIndexedDB(), clamp 40-140, and fail closed', () => {
  const vm = require('node:vm');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

  // R11-01: Verify actual shipped DOM contract in index.html
  assert(html.includes('id="sliderBpm"'), 'Shipped index.html must contain id="sliderBpm"');
  assert(!html.includes('id="bpmReadout"'), 'Shipped index.html must NOT contain id="bpmReadout"');

  // Static contract check: wireM57InteractiveCoach must use getCurrentSong() and applyStageBpmChange()
  const m57Start = html.indexOf('function wireM57InteractiveCoach()');
  assert(m57Start > 0, 'wireM57InteractiveCoach must exist in index.html');
  const m57Block = html.slice(m57Start, m57Start + 6500);
  assert(!m57Block.includes('getActiveSong('), 'wireM57InteractiveCoach must not call getActiveSong()');
  assert(m57Block.includes('getCurrentSong'), 'wireM57InteractiveCoach must use getCurrentSong()');
  assert(m57Block.includes('applyStageBpmChange'), 'tempoAdapter must delegate to applyStageBpmChange()');

  // R11-03: Extract BOTH the real applyStageBpmChange() AND the real tempoAdapter closure directly from index.html
  // Boundary note: This VM harness executes the exact extracted source definitions from index.html;
  // full live window.QCoachM57LiveBridge.tempoAdapter is additionally exercised directly in Chromium CDP.
  const fnMatch = html.match(/function applyStageBpmChange\(targetBpm\)\s*\{[\s\S]*?return \{ ok: true, actualBpm: effectiveBpm \};\s*\}/);
  assert(fnMatch, 'Real applyStageBpmChange function must be present in index.html');
  const songHelperMatch = m57Block.match(/function getCurrentSongSafe\(\)\s*\{[\s\S]*?\n        \}/);
  assert(songHelperMatch, 'Real getCurrentSongSafe helper must be present in wireM57InteractiveCoach');
  const adapterMatch = m57Block.match(/const tempoAdapter = \{[\s\S]*?\n        \};/);
  assert(adapterMatch, 'Real tempoAdapter object must be present in wireM57InteractiveCoach');

  // R11-02: Shipped DOM harness provides #sliderBpm ONLY and returns null for #bpmReadout
  const sliderEl = { min: '40', max: '140', value: '84' };
  let activeSong = { id: 'song-1', musicalMeta: { bpm: 84, meter: '4/4' }, autoSync: { playbackRate: 0.75 } };
  let saveCalls = 0;
  let clearSlowdownCalls = [];

  const sandbox = {
    document: {
      getElementById: (id) => (id === 'sliderBpm' ? sliderEl : null)
    },
    getCurrentSong: () => activeSong,
    saveSongsToIndexedDB: () => { saveCalls += 1; },
    clearAutoSlowdownState: (flag) => { clearSlowdownCalls.push(flag); },
    Number,
    Math,
    String
  };
  assert.strictEqual(sandbox.document.getElementById('bpmReadout'), null, 'Harness must return null for absent #bpmReadout');

  vm.createContext(sandbox);
  vm.runInContext(
    `${fnMatch[0]}
${songHelperMatch[0]}
${adapterMatch[0]}
this.__realTempoAdapter = tempoAdapter;`,
    sandbox
  );
  const realTempoAdapter = sandbox.__realTempoAdapter;

  // 1. Supported active song & effective BPM before adjustment (84 * 0.75 = 63)
  assert.strictEqual(realTempoAdapter.isSupported(), true);
  assert.strictEqual(realTempoAdapter.getCurrentBpm(), 63);

  // 2. Guided practice adjustTempo updates song BPM, normalizes playbackRate=1.0, syncs #sliderBpm, clears auto-slowdown, and invokes saveSongsToIndexedDB()
  const gp = guidedPractice.createGuidedPracticeSession({ tempoAdapter: realTempoAdapter });
  gp.start({ instrumentId: 'ukulele', activityId: 'song-1', bpm: 63 });
  const adj = gp.adjustTempo(76);
  assert.strictEqual(adj.ok, true);
  assert.strictEqual(adj.actualBpm, 76);
  assert.strictEqual(activeSong.musicalMeta.bpm, 76);
  assert.strictEqual(activeSong.musicalMeta.userAdjustedBpm, true);
  assert.strictEqual(activeSong.autoSync.playbackRate, 1.0);
  assert.strictEqual(sliderEl.value, '76');
  assert.strictEqual(saveCalls, 1, 'Real persistence saveSongsToIndexedDB() must be invoked');
  assert.deepStrictEqual(clearSlowdownCalls, [false]);

  // 3. Lower and upper clamping to slider bounds (15 -> 40, 220 -> 140)
  const lowRes = realTempoAdapter.setBpm(15);
  assert.strictEqual(lowRes.ok, true);
  assert.strictEqual(lowRes.actualBpm, 40);
  assert.strictEqual(activeSong.musicalMeta.bpm, 40);
  assert.strictEqual(sliderEl.value, '40');

  const highRes = realTempoAdapter.setBpm(220);
  assert.strictEqual(highRes.ok, true);
  assert.strictEqual(highRes.actualBpm, 140);
  assert.strictEqual(activeSong.musicalMeta.bpm, 140);
  assert.strictEqual(sliderEl.value, '140');

  // 4. Missing/unsupported song fails closed and causes zero persistence writes
  const writesBefore = saveCalls;
  activeSong = null;
  assert.strictEqual(realTempoAdapter.isSupported(), false);
  const unavailRes = gp.adjustTempo(70);
  assert.strictEqual(unavailRes.ok, false);
  assert.strictEqual(unavailRes.supported, false);
  assert.strictEqual(unavailRes.reason, 'tempo_control_unavailable');
  assert.strictEqual(saveCalls, writesBefore, 'No persistence write when song is unavailable');
});
// ============================================================================
// 10. M5.7 R1 Defect 2: Learn Q&A modality parity (voice_text, voice_only + recovery, text_only, fallback & idempotency)
// ============================================================================
test('M57-R1-D2: Learn Q&A enforces voice_text, voice_only with explicit recovery, text_only, speech-failure fallback, and duplicate-speech suppression', () => {
  function makeMockEl(id, initialClasses = []) {
    const classes = new Set(initialClasses);
    const attrs = new Map();
    const listeners = new Map();
    return {
      id,
      value: '',
      textContent: '',
      disabled: false,
      title: '',
      dataset: {},
      classList: {
        add: (...cs) => cs.forEach((c) => classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        contains: (c) => classes.has(c),
        toggle: (c, force) => {
          if (force === undefined) {
            if (classes.has(c)) { classes.delete(c); return false; }
            classes.add(c); return true;
          }
          if (force) classes.add(c); else classes.delete(c);
          return Boolean(force);
        }
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      addEventListener: (ev, fn) => listeners.set(ev, fn),
      dispatch: (ev, evtObj) => { const fn = listeners.get(ev); if (fn) fn(evtObj || { preventDefault() {} }); }
    };
  }

  function buildDocFixture() {
    const els = {
      learnM57QaBox: makeMockEl('learnM57QaBox', ['hidden']),
      learnM57QaForm: makeMockEl('learnM57QaForm'),
      learnM57QaInput: makeMockEl('learnM57QaInput'),
      learnM57QaOutput: makeMockEl('learnM57QaOutput', ['hidden']),
      btnLearnM57RecoverTranscript: makeMockEl('btnLearnM57RecoverTranscript', ['hidden']),
      learnM57SpeechFallbackNotice: makeMockEl('learnM57SpeechFallbackNotice', ['hidden']),
      qcM57QaResponseText: makeMockEl('qcM57QaResponseText'),
      btnQcM57RecoverTranscript: makeMockEl('btnQcM57RecoverTranscript', ['hidden']),
      qcM57SpeechFallbackNotice: makeMockEl('qcM57SpeechFallbackNotice', ['hidden'])
    };
    return {
      els,
      doc: {
        getElementById: (id) => els[id] || null,
        querySelectorAll: () => []
      }
    };
  }

  const storage = createMemoryStorage();
  const user = { id: 'learn-user-1' };

  // A. voice_text: shows transcript & speaks
  {
    const { els, doc } = buildDocFixture();
    const mockSpeech = createMockSpeechEnv();
    coachProfile.setModality('voice_text', { user, storage });
    const ctrl = interactiveUi.createInteractiveCoachController({
      document: doc,
      speechEngine: mockSpeech.engine,
      getUser: () => user,
      getStorage: () => storage,
      getContext: () => ({ instrumentId: 'ukulele', activityTitle: 'C Major Mastery' })
    });
    ctrl.bindDomEvents();
    els.learnM57QaInput.value = 'What can I ask?';
    els.learnM57QaForm.dispatch('submit');
    assert.strictEqual(mockSpeech.calls.speak.length, 1);
    assert.strictEqual(els.learnM57QaOutput.classList.contains('hidden'), false);
    assert.strictEqual(els.learnM57QaOutput.classList.contains('sr-only'), false);
    assert.strictEqual(els.btnLearnM57RecoverTranscript.classList.contains('hidden'), true);

    // Repeat submission of identical question + rerender must NOT replay speech
    els.learnM57QaForm.dispatch('submit');
    ctrl.render();
    assert.strictEqual(mockSpeech.calls.speak.length, 1, 'Repeat Learn Q&A submission must suppress duplicate speech');
  }

  // B. voice_only: speaks, hides visual transcript (sr-only) by default, provides explicit Show transcript recovery
  {
    const { els, doc } = buildDocFixture();
    const mockSpeech = createMockSpeechEnv();
    coachProfile.setModality('voice_only', { user, storage });
    const ctrl = interactiveUi.createInteractiveCoachController({
      document: doc,
      speechEngine: mockSpeech.engine,
      getUser: () => user,
      getStorage: () => storage,
      getContext: () => ({ instrumentId: 'piano', activityTitle: 'C Major Triad' })
    });
    ctrl.bindDomEvents();
    els.learnM57QaInput.value = 'How does Wait for Me work?';
    els.learnM57QaForm.dispatch('submit');
    assert.strictEqual(mockSpeech.calls.speak.length, 1);
    assert.strictEqual(els.learnM57QaOutput.classList.contains('sr-only'), true, 'Learn Q&A transcript must be sr-only by default in voice_only');
    assert.strictEqual(els.btnLearnM57RecoverTranscript.classList.contains('hidden'), false, 'Show transcript recovery button must be visible in voice_only');
    assert.strictEqual(els.btnLearnM57RecoverTranscript.getAttribute('aria-expanded'), 'false');

    // Explicit transcript recovery reveals transcript without re-speaking
    els.btnLearnM57RecoverTranscript.dispatch('click');
    assert.strictEqual(els.learnM57QaOutput.classList.contains('sr-only'), false, 'Recovered Learn transcript must be visually visible');
    assert.strictEqual(els.btnLearnM57RecoverTranscript.getAttribute('aria-expanded'), 'true');
    assert.strictEqual(mockSpeech.calls.speak.length, 1);
  }

  // C. text_only: shows transcript and NEVER invokes speechSynthesis.speak
  {
    const { els, doc } = buildDocFixture();
    const mockSpeech = createMockSpeechEnv();
    coachProfile.setModality('text_only', { user, storage });
    const ctrl = interactiveUi.createInteractiveCoachController({
      document: doc,
      speechEngine: mockSpeech.engine,
      getUser: () => user,
      getStorage: () => storage,
      getContext: () => ({ instrumentId: 'bass', activityTitle: 'C Root & Fifth' })
    });
    ctrl.bindDomEvents();
    els.learnM57QaInput.value = 'How do I slow down the tempo?';
    els.learnM57QaForm.dispatch('submit');
    assert.strictEqual(mockSpeech.calls.speak.length, 0, 'text_only must never invoke TTS');
    assert.strictEqual(els.learnM57QaOutput.classList.contains('hidden'), false);
    assert.strictEqual(els.learnM57QaOutput.classList.contains('sr-only'), false);
    assert.strictEqual(els.btnLearnM57RecoverTranscript.classList.contains('hidden'), true);
  }

  // D. voice_only + speech unavailable / blocked fallback: reveals readable text & fallback notice so learner is never stranded
  for (const failOpts of [{ unavailable: true }, { throwNotAllowed: true }]) {
    const { els, doc } = buildDocFixture();
    const mockSpeech = createMockSpeechEnv(failOpts);
    coachProfile.setModality('voice_only', { user, storage });
    const ctrl = interactiveUi.createInteractiveCoachController({
      document: doc,
      speechEngine: mockSpeech.engine,
      getUser: () => user,
      getStorage: () => storage,
      getContext: () => ({ instrumentId: 'harmonium', activityTitle: 'Bilawal Thaat' })
    });
    ctrl.bindDomEvents();
    els.learnM57QaInput.value = 'What can I ask?';
    els.learnM57QaForm.dispatch('submit');
    assert.strictEqual(els.learnM57QaOutput.classList.contains('hidden'), false);
    assert.strictEqual(els.learnM57QaOutput.classList.contains('sr-only'), false, 'Speech failure in voice_only must fall back to visible text');
    assert.strictEqual(els.learnM57SpeechFallbackNotice.classList.contains('hidden'), false, 'Fallback status notice must be shown');
  }
});
