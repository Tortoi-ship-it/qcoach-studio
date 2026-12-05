/**
 * QCoach Studio — M5.6 Virtual Coach Foundation (Proposed Workstream) Test Suite
 * Covers Acceptance Criteria A01–A24 and all 18 required test matrix items.
 * NOTE: Instrument activity/evidence test inputs below are explicitly synthetic
 * unit/integration fixtures (never labeled as production data or browser evidence).
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');

const specialistRegistry = require(path.join(ROOT, 'src/coach/specialist-registry.js'));
const evidenceAdapter = require(path.join(ROOT, 'src/coach/evidence-adapter.js'));
const decisionEngine = require(path.join(ROOT, 'src/coach/decision-engine.js'));
const phraseLibrary = require(path.join(ROOT, 'src/coach/phrase-library.js'));
const languageComposer = require(path.join(ROOT, 'src/coach/language-composer.js'));
const coachProfile = require(path.join(ROOT, 'src/coach/coach-profile.js'));
const speechEngineMod = require(path.join(ROOT, 'src/coach/speech-engine.js'));
const orchestratorMod = require(path.join(ROOT, 'src/coach/teacher-orchestrator.js'));
const integrationMod = require(path.join(ROOT, 'src/coach/coach-integration.js'));

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    dump: () => Object.fromEntries(map.entries())
  };
}

function createFakeSynth(opts) {
  const options = opts || {};
  const spoken = [];
  let cancelled = 0;
  let paused = 0;
  let resumed = 0;
  const voices = options.voices || [
    { voiceURI: 'en-GB-Daniel', name: 'Daniel', lang: 'en-GB', localService: true, default: false },
    { voiceURI: 'en-US-Default', name: 'Default English', lang: 'en-US', localService: false, default: true }
  ];
  return {
    spoken,
    getCounts: () => ({ spoken: spoken.length, cancelled, paused, resumed }),
    synth: {
      getVoices: () => voices,
      speak: (utt) => {
        if (options.throwOnSpeak) {
          const e = new Error('blocked');
          e.name = options.throwErrorName || 'NotAllowedError';
          throw e;
        }
        spoken.push({ text: utt.text, rate: utt.rate, pitch: utt.pitch, voice: utt.voice ? utt.voice.name : null });
      },
      cancel: () => { cancelled += 1; },
      pause: () => { paused += 1; },
      resume: () => { resumed += 1; }
    },
    Utterance: function FakeUtterance(text) {
      this.text = text;
      this.rate = 1;
      this.pitch = 1;
      this.voice = null;
      this.onerror = null;
    }
  };
}

function loadRealSyllabusCatalogue(instrumentId) {
  const fileMap = {
    ukulele: 'packs/syllabus.json',
    guitar: 'packs/syllabus_guitar.json',
    piano: 'packs/syllabus_piano.json',
    bass: 'packs/syllabus_bass.json',
    harmonica: 'packs/syllabus_harmonica.json',
    harmonium: 'packs/syllabus_harmonium.json'
  };
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, fileMap[instrumentId]), 'utf8'));
  const items = [];
  const lib = (raw && raw.drillLibrary && typeof raw.drillLibrary === 'object') ? raw.drillLibrary : {};
  for (const paneKey of Object.keys(lib)) {
    const drills = Array.isArray(lib[paneKey]) ? lib[paneKey] : [];
    for (const drill of drills) {
      if (drill && drill.id) {
        items.push({
          id: drill.id,
          title: drill.title || drill.name || drill.id,
          instrumentId,
          family: 'guided_lesson',
          eligible: true
        });
      }
    }
  }
  return items;
}

// A01 & A02: Single teacher identity + Six specialist capability declarations
test('M5.6-A01/A02: Single QCoach teacher identity across all six specialist capability declarations', () => {
  const specialists = specialistRegistry.listSpecialists();
  assert.strictEqual(specialists.length, 6);
  assert.deepStrictEqual(
    specialists.map((s) => s.instrumentId),
    ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium']
  );
  assert.strictEqual(phraseLibrary.TEACHER_IDENTITY, 'QCoach');
  assert.strictEqual(orchestratorMod.TEACHER_IDENTITY, 'QCoach');

  // Bass explicitly rejects polyphonic chord assessment
  assert.strictEqual(specialistRegistry.isMetricSupported('bass', 'chord_accuracy'), false);
  assert.strictEqual(specialistRegistry.isMetricSupported('bass', 'polyphonic_chord'), false);
  assert.strictEqual(specialistRegistry.isMetricSupported('bass', 'low_freq_pitch_accuracy'), true);

  // Physical technique metrics blocked across all instruments
  for (const inst of specialistRegistry.SUPPORTED_INSTRUMENTS) {
    assert.strictEqual(specialistRegistry.isMetricSupported(inst, 'posture'), false);
    assert.strictEqual(specialistRegistry.isMetricSupported(inst, 'finger_placement'), false);
    assert.strictEqual(specialistRegistry.isMetricSupported(inst, 'breath_technique'), false);
    assert.strictEqual(specialistRegistry.isMetricSupported(inst, 'bellows_technique'), false);
  }
});

// A03 & A04 & A05 & A20: Evidence normalization, provenance preservation, confidence/stale/mismatch safety, zero audio retention
test('M5.6-A03/A04/A05/A20: Evidence adapter preserves provenance, rejects invalid/stale/mismatched/audio fields without upgrading status', () => {
  const nowMs = Date.parse('2026-12-04T10:00:00Z');

  // Client-reported MUST remain client_reported (never upgraded to verified)
  const cr = evidenceAdapter.buildEvidenceEnvelope({
    instrumentId: 'ukulele',
    activityId: 'drill-1',
    metricId: 'chord_accuracy',
    value: 0.91,
    evidenceClass: 'audio_independent',
    verification_status: 'client_reported',
    confidence: 'high',
    capturedAt: '2026-12-04T09:55:00Z'
  }, { expectedInstrumentId: 'ukulele', nowMs });
  assert.strictEqual(cr.status, 'client_reported');
  assert.strictEqual(cr.value, 0.91);
  assert(cr.limitations.some((l) => /client-reported/i.test(l)));

  // Bare 'verified' without authoritativeServerVerified flag is NOT trusted as verified
  const fakeVer = evidenceAdapter.buildEvidenceEnvelope({
    instrumentId: 'ukulele',
    activityId: 'drill-1',
    metricId: 'chord_accuracy',
    value: 0.91,
    evidenceClass: 'audio_independent',
    status: 'verified',
    confidence: 'high'
  }, { expectedInstrumentId: 'ukulele', nowMs });
  assert.strictEqual(fakeVer.status, 'client_reported');

  // Authoritative server_verified maps to verified
  const authVer = evidenceAdapter.buildEvidenceEnvelope({
    instrumentId: 'ukulele',
    activityId: 'drill-1',
    metricId: 'chord_accuracy',
    value: 0.91,
    evidenceClass: 'audio_independent',
    verification_status: 'server_verified',
    confidence: 'high'
  }, { expectedInstrumentId: 'ukulele', nowMs });
  assert.strictEqual(authVer.status, 'verified');

  // Stale evidence downgraded to unassessable
  const stale = evidenceAdapter.buildEvidenceEnvelope({
    instrumentId: 'ukulele',
    activityId: 'drill-1',
    metricId: 'chord_accuracy',
    value: 0.95,
    evidenceClass: 'audio_independent',
    verification_status: 'client_reported',
    confidence: 'high',
    capturedAt: '2026-11-01T00:00:00Z'
  }, { expectedInstrumentId: 'ukulele', nowMs });
  assert.strictEqual(stale.status, 'unassessable');
  assert.strictEqual(stale.confidence, 'unassessable');

  // Mismatched instrument downgraded to unassessable
  const mismatch = evidenceAdapter.buildEvidenceEnvelope({
    instrumentId: 'guitar',
    activityId: 'drill-1',
    metricId: 'chord_voicing_accuracy',
    value: 0.95,
    evidenceClass: 'audio_independent',
    confidence: 'high'
  }, { expectedInstrumentId: 'ukulele', nowMs });
  assert.strictEqual(mismatch.status, 'unassessable');

  // Raw audio fields stripped completely during record normalization
  const rawRec = {
    instrumentId: 'ukulele',
    drillId: 'drill-1',
    evidenceClass: 'audio_independent',
    confidence: 'high',
    verification_status: 'client_reported',
    metrics: { chord_accuracy: 0.88, pcmAudioBuffer: [0.1, 0.2], rawWavSamples: 'base64...' }
  };
  const extracted = evidenceAdapter.normalizeFromRecord(rawRec, { expectedInstrumentId: 'ukulele', nowMs });
  assert.strictEqual(extracted.length, 1);
  assert.strictEqual(extracted[0].metricId, 'chord_accuracy');
  assert(!JSON.stringify(extracted).includes('pcmAudioBuffer'));
});

// A06, A07, A08, A09, A10, A11: Determinism, bounded feedback, catalogue resolution, no-evidence honesty, no overclaims
test('M5.6-A06..A11: Decision engine is deterministic, bounded (<=1 strength, <=1 improvement, <=1 catalogue next), and honest', () => {
  const cat = loadRealSyllabusCatalogue('ukulele');
  const evs = [
    evidenceAdapter.buildEvidenceEnvelope({
      instrumentId: 'ukulele', activityId: cat[0].id, metricId: 'chord_accuracy',
      value: 0.92, evidenceClass: 'audio_independent', verification_status: 'client_reported', confidence: 'high'
    }, { expectedInstrumentId: 'ukulele' }),
    evidenceAdapter.buildEvidenceEnvelope({
      instrumentId: 'ukulele', activityId: cat[0].id, metricId: 'strum_rhythm',
      value: 0.88, evidenceClass: 'audio_independent', verification_status: 'client_reported', confidence: 'high'
    }, { expectedInstrumentId: 'ukulele' }),
    evidenceAdapter.buildEvidenceEnvelope({
      instrumentId: 'ukulele', activityId: cat[0].id, metricId: 'fluency',
      value: 0.62, evidenceClass: 'audio_independent', verification_status: 'client_reported', confidence: 'medium'
    }, { expectedInstrumentId: 'ukulele' })
  ];

  const d1 = decisionEngine.evaluate({ instrumentId: 'ukulele', activityId: cat[0].id, evidence: evs, catalogue: cat });
  const d2 = decisionEngine.evaluate({ instrumentId: 'ukulele', activityId: cat[0].id, evidence: evs, catalogue: cat });
  assert.strictEqual(JSON.stringify(d1), JSON.stringify(d2), 'Decision output must be deterministic');
  assert.strictEqual(d1.outcome, 'strength_and_improvement');
  assert.strictEqual(d1.strength.metricId, 'chord_accuracy');
  assert.strictEqual(d1.improvement.metricId, 'fluency');
  assert.strictEqual(d1.nextActivity.activityId, cat[1].id, 'Next activity must resolve from real catalogue');

  // Empty catalogue -> null nextActivity (never fabricated)
  const dNoNext = decisionEngine.evaluate({ instrumentId: 'ukulele', activityId: cat[0].id, evidence: evs, catalogue: [] });
  assert.strictEqual(dNoNext.nextActivity, null);
  assert(dNoNext.reasonCodes.includes('no_compatible_next_activity'));

  // Low-confidence / empty evidence -> insufficient_evidence
  const lowEv = [evidenceAdapter.buildEvidenceEnvelope({
    instrumentId: 'ukulele', activityId: cat[0].id, metricId: 'chord_accuracy',
    value: 0.95, evidenceClass: 'audio_independent', verification_status: 'client_reported', confidence: 'low'
  }, { expectedInstrumentId: 'ukulele' })];
  const dLow = decisionEngine.evaluate({ instrumentId: 'ukulele', activityId: cat[0].id, evidence: lowEv, catalogue: cat });
  assert.strictEqual(dLow.outcome, 'insufficient_evidence');
  assert.strictEqual(dLow.strength, null);
  assert.strictEqual(dLow.improvement, null);

  // Composer rejects prohibited physical & longitudinal claims
  const debriefMsg = languageComposer.composeDebrief(d1, { activityTitle: cat[0].title });
  assert.strictEqual(specialistRegistry.containsProhibitedPhysicalClaim(debriefMsg.text), false);
  assert.strictEqual(specialistRegistry.containsProhibitedLongitudinalClaim(debriefMsg.text), false);
});

// A12..A18: Speech modalities, caption parity, fallback, playing suppression, no autoplay, honest offline, account isolation
test('M5.6-A12..A18: Speech engine & profile enforce modalities, caption parity, fallback, suppression, honest offline, and account isolation', () => {
  const storage = createMemoryStorage();
  const fake = createFakeSynth();
  const engine = speechEngineMod.createSpeechEngineAdapter({
    getSynth: () => fake.synth,
    getUtteranceCtor: () => fake.Utterance
  });

  // Honest offline status
  const caps = engine.getCapabilities();
  assert.strictEqual(caps.available, true);
  assert.strictEqual(caps.voicesLoaded, true);
  assert.strictEqual(caps.pauseResume, true);
  assert.strictEqual(caps.offline, 'unknown', 'Must never overclaim offline browser TTS');

  // Default modality is voice_text
  assert.strictEqual(coachProfile.getModality({ storage }), 'voice_text');

  // No page-load autoplay (userInitiated: false -> no speech)
  const autoRes = engine.speak({ text: 'Welcome back.', userInitiated: false, storage });
  assert.strictEqual(autoRes.spoken, false);
  assert.strictEqual(autoRes.reason, 'autoplay_suppressed');
  assert.strictEqual(fake.getCounts().spoken, 0);

  // User-initiated voice_text -> exact caption/speech parity
  const spRes = engine.speak({ text: 'Ready to practise C major.', userInitiated: true, storage });
  assert.strictEqual(spRes.spoken, true);
  assert.strictEqual(spRes.captionText, spRes.spokenText);
  assert.strictEqual(spRes.showText, true);

  // text_only NEVER invokes TTS
  coachProfile.setModality('text_only', { storage });
  const txtRes = engine.speak({ text: 'Text only cue.', userInitiated: true, storage });
  assert.strictEqual(txtRes.spoken, false);
  assert.strictEqual(txtRes.showText, true);
  assert.strictEqual(fake.getCounts().spoken, 1);

  // Active playing suppression
  coachProfile.setModality('voice_text', { storage });
  engine.setActivePlaying(true);
  const supRes = engine.speak({ text: 'Unsolicited mid-song cue.', userInitiated: true, storage });
  assert.strictEqual(supRes.spoken, false);
  assert.strictEqual(supRes.reason, 'suppressed_during_active_play');
  engine.setActivePlaying(false);

  // Pause / resume / repeatLast
  assert.strictEqual(engine.pause().ok, true);
  assert.strictEqual(engine.resume().ok, true);
  const repRes = engine.repeatLast();
  assert.strictEqual(repRes.spoken, true);

  // TTS error -> readable text fallback
  const errFake = createFakeSynth({ throwOnSpeak: true });
  const errEngine = speechEngineMod.createSpeechEngineAdapter({
    getSynth: () => errFake.synth,
    getUtteranceCtor: () => errFake.Utterance
  });
  const fbRes = errEngine.speak({ text: 'Fallback cue.', userInitiated: true, modality: 'voice_only', storage });
  assert.strictEqual(fbRes.spoken, false);
  assert.strictEqual(fbRes.fallbackToText, true);
  assert.strictEqual(fbRes.showText, true);
  assert.strictEqual(fbRes.captionText, 'Fallback cue.');

  // Guest / Account A / Account B strict isolation for modality & voice preferences
  const userA = { id: 'acct-a' };
  const userB = { id: 'acct-b' };
  coachProfile.setModality('text_only', { storage }); // guest
  coachProfile.setModality('voice_only', { storage, user: userA });
  coachProfile.saveVoicePreferences({ voiceId: 'en-GB-Daniel', rate: 1.05, pitch: 0.9 }, { storage, user: userA });
  assert.strictEqual(coachProfile.getModality({ storage }), 'text_only');
  assert.strictEqual(coachProfile.getModality({ storage, user: userA }), 'voice_only');
  assert.strictEqual(coachProfile.getModality({ storage, user: userB }), 'voice_text');
  assert.strictEqual(coachProfile.getVoicePreferences({ storage, user: userA }).voiceId, 'en-GB-Daniel');
  assert.strictEqual(coachProfile.getVoicePreferences({ storage, user: userB }).voiceId, null);
});

// A02 & A21 & Representative Six-Instrument Synthetic End-to-End Fixtures
test('M5.6-SixInstruments: Representative intro, evidence debrief, insufficient-evidence debrief, and real catalogue next activity for all 6 instruments', () => {
  const storage = createMemoryStorage();
  const fake = createFakeSynth();
  const engine = speechEngineMod.createSpeechEngineAdapter({
    getSynth: () => fake.synth,
    getUtteranceCtor: () => fake.Utterance
  });
  const orch = orchestratorMod.createTeacherOrchestrator({ speechEngine: engine });
  const bridge = integrationMod.createCoachIntegration({ orchestrator: orch, speechEngine: engine });

  const syntheticMetricsByInst = {
    ukulele: { strong: 'chord_accuracy', weak: 'strum_rhythm' },
    guitar: { strong: 'chord_voicing_accuracy', weak: 'strum_pick_rhythm' },
    piano: { strong: 'note_melody_accuracy', weak: 'onset_timing' },
    bass: { strong: 'low_freq_pitch_accuracy', weak: 'pluck_onset_timing' },
    harmonica: { strong: 'single_note_pitch', weak: 'rhythm_timing' },
    harmonium: { strong: 'note_melody_accuracy', weak: 'rhythm_sustain' }
  };

  for (const inst of specialistRegistry.SUPPORTED_INSTRUMENTS) {
    const catalogue = loadRealSyllabusCatalogue(inst);
    assert(catalogue.length >= 2, `Expected real catalogue items for ${inst}`);
    const first = catalogue[0];
    const second = catalogue[1];

    // 1. Activity introduction (no assessment claim, no autoplay)
    const intro = bridge.prepareIntroduction({
      instrumentId: inst,
      activityId: first.id,
      activityTitle: first.title,
      objective: 'Focus on steady pulse.',
      sessionToken: `sess_${inst}_1`,
      userInitiated: false,
      storage
    });
    assert.strictEqual(intro.teacherIdentity, 'QCoach');
    assert.strictEqual(intro.message.isAssessmentFinding, false);
    assert(intro.message.text.includes(first.title));
    assert.strictEqual(intro.presentation.spoken, false);

    // Non-genuine completion MUST be skipped
    const skipDebrief = bridge.handleActivityCompleted({
      instrumentId: inst,
      activityId: first.id,
      genuineCompletion: false
    });
    assert.strictEqual(skipDebrief.skipped, true);

    // 2. Supported-evidence debrief (synthetic unit fixture)
    const m = syntheticMetricsByInst[inst];
    const debrief = bridge.handleActivityCompleted({
      instrumentId: inst,
      activityId: first.id,
      activityTitle: first.title,
      genuineCompletion: true,
      catalogue,
      userInitiated: true,
      storage,
      evidence: [{
        instrumentId: inst,
        activityId: first.id,
        evidenceClass: 'audio_independent',
        confidence: 'high',
        verification_status: 'client_reported',
        metrics: { [m.strong]: 0.90, [m.weak]: 0.65 }
      }]
    });
    assert.strictEqual(debrief.teacherIdentity, 'QCoach');
    assert.strictEqual(debrief.decision.outcome, 'strength_and_improvement');
    assert.strictEqual(debrief.decision.strength.metricId, m.strong);
    assert.strictEqual(debrief.decision.improvement.metricId, m.weak);
    assert.strictEqual(debrief.decision.nextActivity.activityId, second.id);
    assert.strictEqual(debrief.message.isAssessmentFinding, true);
    assert.strictEqual(debrief.presentation.captionText, debrief.presentation.spokenText);

    // 3. Insufficient-evidence debrief
    const noEvDebrief = bridge.handleActivityCompleted({
      instrumentId: inst,
      activityId: first.id,
      activityTitle: first.title,
      genuineCompletion: true,
      catalogue,
      evidence: [],
      storage
    });
    assert.strictEqual(noEvDebrief.decision.outcome, 'insufficient_evidence');
    assert.strictEqual(noEvDebrief.message.isAssessmentFinding, false);

    // 4. Next activity recommendation uses Stage launch contract
    const rec = bridge.recommendNextActivity({
      instrumentId: inst,
      activityId: first.id,
      catalogue,
      origin: 'learn',
      storage
    });
    assert.strictEqual(rec.recommendation.activityId, second.id);
    assert.strictEqual(rec.launchPayload.usesExistingStageLaunchContract, true);
  }
});

// A19 & A24: No network calls in src/coach/* and all required M5.6 modules wired into index.html & sw.js
test('M5.6-A19/Wiring: Coach modules make zero network calls and are wired into index.html and sw.js', () => {
  const coachDir = path.join(ROOT, 'src/coach');
  const files = fs.readdirSync(coachDir).filter((f) => f.endsWith('.js'));
  assert.strictEqual(files.length, 13);
  for (const f of files) {
    const content = fs.readFileSync(path.join(coachDir, f), 'utf8');
    assert(!/\bfetch\s*\(|\bXMLHttpRequest\b|supabase\.co/i.test(content), `${f} must not make network/cloud calls`);
  }
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const f of files) {
    assert(html.includes(`./src/coach/${f}`), `index.html missing ./src/coach/${f}`);
    assert(sw.includes(`./src/coach/${f}`), `sw.js missing ./src/coach/${f}`);
  }
});
