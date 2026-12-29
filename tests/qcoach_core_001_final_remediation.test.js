'use strict';
require('./_helpers/register_w1_1_traceability_fixture.js').registerAuthoritativeWave1Fixtures(globalThis);

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const accountDeletion = require(path.join(ROOT, 'src/core/account-deletion.js'));
const coachWelcome = require(path.join(ROOT, 'src/coach/coach-welcome.js'));
const dashboard = require(path.join(ROOT, 'src/core/dashboard.js'));
const assessmentStore = require(path.join(ROOT, 'src/core/assessment-store.js'));
const evidenceAdapter = require(path.join(ROOT, 'src/coach/evidence-adapter.js'));
const onboarding = require(path.join(ROOT, 'src/core/onboarding.js'));
const cloudSync = require(path.join(ROOT, 'src/core/cloud-sync.js'));
const coachProfile = require(path.join(ROOT, 'src/coach/coach-profile.js'));
const coachSpeech = require(path.join(ROOT, 'src/core/coach-speech.js'));
const speechEngineMod = require(path.join(ROOT, 'src/coach/speech-engine.js'));

const SIX_INSTRUMENTS = ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];

function makeMemoryStorage() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key(i) { return Array.from(map.keys())[i] || null; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); }
  };
}

function makeFakeElement(id) {
  const classes = new Set();
  const listeners = new Map();
  const attrs = new Map();
  const children = [];
  let focused = false;
  return {
    id,
    textContent: '',
    disabled: false,
    dataset: {},
    classList: {
      add(c) { classes.add(c); },
      remove(c) { classes.delete(c); },
      contains(c) { return classes.has(c); },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c); else classes.add(c);
        } else if (force) { classes.add(c); } else { classes.delete(c); }
      }
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      if (!listeners.has(type)) return;
      listeners.set(type, listeners.get(type).filter((x) => x !== fn));
    },
    async click() {
      const fns = listeners.get('click') || [];
      for (const fn of fns) await fn({ type: 'click' });
    },
    dispatchKey(key) {
      const fns = listeners.get('keydown') || [];
      for (const fn of fns) fn({ type: 'keydown', key });
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    appendChild(el) { children.push(el); return el; },
    focus() { focused = true; },
    isFocused() { return focused; },
    children
  };
}

function makeFakeDoc(ids) {
  const map = new Map();
  ids.forEach((id) => map.set(id, makeFakeElement(id)));
  return {
    getElementById(id) { return map.get(id) || null; },
    createElement(tag) { return makeFakeElement(tag); },
    _els: map
  };
}

// ============================================================================
// WORKSTREAM A (C-04): PROVIDER-BACKED ACCOUNT DELETION RE-AUTH & DORMANT EXECUTOR
// ============================================================================

test('C-04: Provider re-auth tracker enforces freshness, account binding, session binding, and rejects client-manufactured assertions', () => {
  let now = Date.parse('2026-12-07T10:00:00.000Z');
  const tracker = accountDeletion.createProviderReauthTracker({ nowMs: () => now });
  const userA = { id: 'acct_alpha', email: 'a@example.com' };
  const userB = { id: 'acct_beta', email: 'b@example.com' };
  const sessA1 = { access_token: 'tok_a1', user: userA };
  const sessA2 = { access_token: 'tok_a2', user: userA };

  // Client-manufactured assertion without providerVerified: true is rejected
  const forged = tracker.recordProviderReauth({ user: userA, verifiedAtMs: now - 1000, providerVerified: false });
  assert.equal(forged.ok, false);
  assert.equal(forged.code, 'PROVIDER_VERIFICATION_REQUIRED');
  assert.equal(tracker.resolveRecentReauthMs({ user: userA }), null);

  // Valid provider verification succeeds
  const ok = tracker.recordProviderReauth({
    user: userA,
    session: sessA1,
    verifiedAtMs: now - 30_000,
    provider: 'google',
    method: 'supabase_signed_in_event',
    providerVerified: true
  });
  assert.equal(ok.ok, true);
  assert.equal(tracker.resolveRecentReauthMs({ user: userA, session: sessA1 }), now - 30_000);

  // Wrong account fails closed and invalidates tracker
  assert.equal(tracker.resolveRecentReauthMs({ user: userB }), null);
  assert.equal(tracker.getSnapshot(), null);

  // Session retirement invalidates tracker
  tracker.recordProviderReauth({ user: userA, session: sessA1, verifiedAtMs: now - 10_000, providerVerified: true });
  assert.equal(tracker.resolveRecentReauthMs({ user: userA, session: sessA2 }), null);
  assert.equal(tracker.getSnapshot(), null);

  // Expiry (>5 min) fails closed
  tracker.recordProviderReauth({ user: userA, session: sessA1, verifiedAtMs: now, providerVerified: true });
  now += 5 * 60 * 1000 + 1000;
  assert.equal(tracker.resolveRecentReauthMs({ user: userA, session: sessA1 }), null);
});

test('C-04: Mounted Settings deletion UI completes provider re-auth handshake, keeps server executor dormant (no false success), and supports both cancels + Escape', async () => {
  const doc = makeFakeDoc([
    'settingsAccountDeletionPanel', 'btnSettingsDeleteAccount',
    'settingsDeleteStep1', 'settingsDeleteConsequencesList', 'btnSettingsDeleteContinue', 'btnSettingsDeleteCancel1',
    'settingsDeleteStep2', 'btnSettingsDeleteReauth', 'settingsDeleteReauthStatus', 'btnSettingsDeleteConfirmFinal', 'btnSettingsDeleteCancel2',
    'settingsDeleteStatusBanner'
  ]);
  const storage = makeMemoryStorage();
  let now = Date.parse('2026-12-07T10:00:00.000Z');
  let activeUser = { id: 'acct_owner_1', email: 'owner@example.com' };
  const tracker = accountDeletion.createProviderReauthTracker({ nowMs: () => now });
  let reauthCalls = 0;

  const ui = accountDeletion.mountAccountDeletionSettingsUi(doc, {
    getUser: () => activeUser,
    reauthTracker: tracker,
    nowMs: () => now,
    rateLimitMs: 0,
    storage,
    requestReauth: async (u) => {
      reauthCalls += 1;
      return { ok: true, verifiedAtMs: now - 5000, provider: 'supabase', method: 'supabase_live_session_verified' };
    },
    serverDeleteExecutor: null // Dormant by design
  });

  // Panel visible for signed-in user
  assert.equal(doc.getElementById('settingsAccountDeletionPanel').classList.contains('hidden'), false);

  // Step 1 -> Cancel 1 preserves account & restores focus
  await doc.getElementById('btnSettingsDeleteAccount').click();
  assert.equal(doc.getElementById('settingsDeleteStep1').classList.contains('hidden'), false);
  assert.equal(doc.getElementById('btnSettingsDeleteCancel1').isFocused(), true);
  await doc.getElementById('btnSettingsDeleteCancel1').click();
  assert.equal(doc.getElementById('settingsDeleteStep1').classList.contains('hidden'), true);
  assert.match(doc.getElementById('settingsDeleteStatusBanner').textContent, /cancelled/i);

  // Step 1 -> Step 2 -> Final without re-auth rejected with REAUTH_REQUIRED
  await doc.getElementById('btnSettingsDeleteAccount').click();
  await doc.getElementById('btnSettingsDeleteContinue').click();
  assert.equal(doc.getElementById('settingsDeleteStep2').classList.contains('hidden'), false);
  await doc.getElementById('btnSettingsDeleteConfirmFinal').click();
  assert.match(doc.getElementById('settingsDeleteStatusBanner').textContent, /re-authentication/i);

  // Click provider re-auth button -> verifies fresh re-auth -> click Final -> stops at dormant server executor (never claims deleted)
  await doc.getElementById('btnSettingsDeleteReauth').click();
  assert.equal(reauthCalls, 1);
  assert.equal(doc.getElementById('settingsDeleteReauthStatus').dataset.reauthState, 'verified');

  await doc.getElementById('btnSettingsDeleteConfirmFinal').click();
  const statusText = doc.getElementById('settingsDeleteStatusBanner').textContent;
  assert.match(statusText, /not yet available|not configured/i);
  assert.match(statusText, /has not been deleted/i);
  assert.doesNotMatch(statusText, /deletion is complete/i);

  // Escape key cancels cleanly
  doc.getElementById('settingsAccountDeletionPanel').dispatchKey('Escape');
  assert.equal(doc.getElementById('settingsDeleteStep2').classList.contains('hidden'), true);

  // Sign-out invalidates re-auth and hides panel
  activeUser = null;
  ui.invalidateReauth('signed_out');
  ui.syncVisibility();
  assert.equal(tracker.getSnapshot(), null);
  assert.equal(doc.getElementById('settingsAccountDeletionPanel').classList.contains('hidden'), true);
});

// ============================================================================
// WORKSTREAM B (C-01): READ-ONLY COACH WELCOME APPLICATION CONTEXT ADAPTER (6 INSTRUMENTS)
// ============================================================================

test('C-01: buildWelcomeContextFromAppState connects persisted stores across all 6 instruments with strict scope isolation and fail-closed fallbacks', () => {
  const storage = makeMemoryStorage();
  const nowMs = Date.parse('2026-12-07T12:00:00.000Z');
  const userA = { id: 'user_a', email: 'a@example.com' };
  const userB = { id: 'user_b', email: 'b@example.com' };

  for (const inst of SIX_INSTRUMENTS) {
    // 1. Fresh guest with no history -> first_time
    const guestCtx = coachWelcome.buildWelcomeContextFromAppState({
      user: null,
      instrumentId: inst,
      storage,
      nowMs,
      dashboard,
      assessmentStore,
      evidenceAdapter,
      onboarding,
      cloudSync,
      coachProfile,
      coachSpeech
    });
    const guestPayload = coachWelcome.buildWelcomePayload(guestCtx);
    assert.equal(guestPayload.scenario, 'first_time', `guest first_time for ${inst}`);
    assert.equal(guestPayload.nextActionLabel, 'Start exploring');
    assert.equal(guestPayload.autoStartPlacement, false);

    // 2. Seed persisted last activity + fresh attempt with open gap for userA on this instrument
    dashboard.recordLastActivity({
      type: 'drill',
      id: `drill_${inst}_1`,
      title: `Chord Transition 88% for ${inst}`,
      instrumentId: inst,
      completed: true
    }, { user: userA, instrumentId: inst, storage, now: () => new Date(nowMs - 3600_000).toISOString() });

    const st = assessmentStore.loadInstrumentAssessmentState({ user: userA, instrumentId: inst, storage });
    const instRubricMap = {
      ukulele: { taskId: 'drill-ch-c', rubricId: 'uke_chord_progression_v1' },
      guitar: { taskId: 'drill-ch-em', rubricId: 'gtr_chord_progression_v1' },
      piano: { taskId: 'drill-ch-c', rubricId: 'pno_triads_harmony_v1' },
      bass: { taskId: 'drill-ch-dm', rubricId: 'bss_root_fifth_octave_v1' },
      singing: { taskId: 'drill-sc-cmaj', rubricId: 'sng_pitch_intonation_v1' },
      drums: { taskId: 'drill-rh-44', rubricId: 'drm_groove_tempo_v1' }
    };
    const ir = instRubricMap[inst] || { taskId: 'drill-ch-c', rubricId: 'uke_chord_progression_v1' };
    st.attempts.push({
      attemptId: `att_welcome_${inst}_1`,
      sessionId: `sess_welcome_${inst}_1`,
      instrumentId: inst,
      taskId: ir.taskId,
      rubricId: ir.rubricId,
      rubricVersion: 'v1',
      evidenceClass: 'audio_independent',
      score: 88,
      passed: true,
      confidence: 'high',
      recordedAt: new Date(nowMs - 3600_000).toISOString()
    });
    st.competencyProfile = {
      dimensions: {
        rhythm_stability: { status: 'needs_work', label: 'Steady rhythm' }
      }
    };
    assessmentStore.saveInstrumentAssessmentState(st, { user: userA, instrumentId: inst, storage });

    const ctxA = coachWelcome.buildWelcomeContextFromAppState({
      user: userA,
      instrumentId: inst,
      storage,
      nowMs,
      dashboard,
      assessmentStore,
      evidenceAdapter,
      onboarding,
      cloudSync,
      coachProfile,
      coachSpeech
    });
    const payloadA = coachWelcome.buildWelcomePayload(ctxA);
    assert.equal(payloadA.scenario, 'returning_evidence_backed', `returning for ${inst}`);
    assert.match(payloadA.body, /Chord Transition/);
    assert.match(payloadA.body, /steady rhythm/i);
    assert.doesNotMatch(payloadA.body, /\d+\s*%/, 'must never recite numeric percentages');

    // 3. User B must NEVER see User A's history
    const ctxB = coachWelcome.buildWelcomeContextFromAppState({
      user: userB,
      instrumentId: inst,
      storage,
      nowMs,
      dashboard,
      assessmentStore,
      evidenceAdapter,
      onboarding,
      cloudSync,
      coachProfile,
      coachSpeech
    });
    const payloadB = coachWelcome.buildWelcomePayload(ctxB);
    assert.equal(payloadB.scenario, 'first_time', `userB must not inherit userA history for ${inst}`);
    assert.doesNotMatch(payloadB.body, /Chord Transition/);
  }

  // 4. Stale history (>14 days) -> neutral fallback
  const staleCtx = coachWelcome.buildWelcomeContextFromAppState({
    user: userA,
    instrumentId: 'ukulele',
    storage,
    nowMs: nowMs + 20 * 24 * 60 * 60 * 1000,
    dashboard,
    assessmentStore,
    evidenceAdapter,
    onboarding,
    cloudSync,
    coachProfile,
    coachSpeech
  });
  const stalePayload = coachWelcome.buildWelcomePayload(staleCtx);
  assert.equal(stalePayload.scenario, 'returning_neutral_fallback');
  assert.equal(stalePayload.nextActionLabel, 'Continue practising');

  // 5. Cloud error / offline without local history -> neutral fallback
  const offlineNoHistory = coachWelcome.buildWelcomeContextFromAppState({
    user: userB,
    instrumentId: 'guitar',
    storage,
    nowMs,
    navigator: { onLine: false },
    dashboard,
    assessmentStore,
    evidenceAdapter,
    onboarding,
    cloudSync,
    coachProfile,
    coachSpeech
  });
  assert.equal(offlineNoHistory.offlineWithoutLocalHistory, true);
  assert.equal(coachWelcome.buildWelcomePayload(offlineNoHistory).scenario, 'returning_neutral_fallback');

  // 6. Supported placement suppresses optional placement invite; self-declared experience without supported placement invites optionally
  const stPiano = assessmentStore.loadInstrumentAssessmentState({ user: userA, instrumentId: 'piano', storage });
  stPiano.placement = { instrumentId: 'piano', placementStatus: 'supported', startingGrade: 3, startingLevel: 'Developing' };
  assessmentStore.saveInstrumentAssessmentState(stPiano, { user: userA, instrumentId: 'piano', storage });
  onboarding.writeOnboardingState({ optionalExperience: 'experienced', completed: true }, { user: userA, storage });

  const ctxPiano = coachWelcome.buildWelcomeContextFromAppState({
    user: userA, instrumentId: 'piano', storage, nowMs,
    dashboard, assessmentStore, evidenceAdapter, onboarding, cloudSync, coachProfile, coachSpeech
  });
  assert.equal(coachWelcome.buildWelcomePayload(ctxPiano).showOptionalPlacementInvite, false);

  const ctxGuitar = coachWelcome.buildWelcomeContextFromAppState({
    user: userA, instrumentId: 'guitar', storage, nowMs,
    dashboard, assessmentStore, evidenceAdapter, onboarding, cloudSync, coachProfile, coachSpeech
  });
  const guitarPayload = coachWelcome.buildWelcomePayload(ctxGuitar);
  assert.equal(guitarPayload.showOptionalPlacementInvite, true);
  assert.equal(guitarPayload.autoStartPlacement, false);
});

// ============================================================================
// WORKSTREAM B/C (C-02) & D (C-03): SPEECH SERVICE, LIFECYCLE & NEXT-ACTION ROUTING
// ============================================================================

test('C-02 & C-03: Mounted Coach Welcome integrates real speech engine, respects modalities, suppresses on active audio, cancels on lifecycle events, and wires next-action + placement CTAs', async () => {
  const doc = makeFakeDoc([
    'learnCoachWelcomePanel', 'learnCoachWelcomeHeadline', 'learnCoachWelcomeBody',
    'learnCoachWelcomeDetailsWrap', 'learnCoachWelcomeDetails', 'learnCoachWelcomePlacementInvite',
    'btnCoachWelcomeNextAction', 'btnCoachWelcomePlacementAction', 'learnCoachWelcomeStatus',
    'btnCoachWelcomeReplay', 'btnCoachWelcomeDismiss'
  ]);
  const storage = makeMemoryStorage();
  const user = { id: 'user_voice', email: 'v@example.com' };
  const nowMs = Date.parse('2026-12-07T14:00:00.000Z');

  // Deterministic test double at the speechSynthesis boundary (exercising real speech-engine.js)
  const spokenUtterances = [];
  let cancelCount = 0;
  let synthAvailable = true;
  const fakeSynth = {
    speak(utt) { spokenUtterances.push(utt.text); },
    cancel() { cancelCount += 1; },
    getVoices() { return [{ voiceURI: 'en-US-test', name: 'Test Voice', lang: 'en-US', default: true }]; }
  };
  function FakeUtterance(text) { this.text = text; }

  const speechEngine = speechEngineMod.createSpeechEngineAdapter({
    getSynth: () => (synthAvailable ? fakeSynth : null),
    getUtteranceCtor: () => (synthAvailable ? FakeUtterance : null)
  });

  let activeInstrument = 'ukulele';
  let isAudioActive = false;
  let nextActionCalls = [];
  let placementCalls = 0;

  // 1. text_only modality never invokes TTS
  coachProfile.setModality('text_only', { user, storage });
  const ui = coachWelcome.mountLearnCoachWelcomeUi(doc, {
    getContext: () => coachWelcome.buildWelcomeContextFromAppState({
      user,
      instrumentId: activeInstrument,
      storage,
      nowMs,
      isAudioActive,
      dashboard,
      assessmentStore,
      evidenceAdapter,
      onboarding,
      cloudSync,
      coachProfile,
      coachSpeech,
      unifiedLearnViewModel: { nextAction: { actionType: 'drill', targetId: 'drill_u1', targetTab: 'stage', title: 'C Major', ctaLabel: 'Start' } }
    }),
    onSpeak: (text, payload, meta) => speechEngine.speak({
      text,
      cueId: `coach_welcome_${payload.scenario}`,
      user,
      storage,
      modality: payload.modality,
      userInitiated: Boolean(meta && (meta.isReplay || meta.userInitiated)),
      dedupeKey: (meta && meta.isReplay) ? null : `coach_welcome:${payload.scopeId}:${payload.instrumentId}:${payload.dateKey}`
    }),
    onCancelSpeech: () => speechEngine.stop(),
    onNextAction: (action) => { nextActionCalls.push(action); return { ok: true }; },
    onOpenPlacement: () => { placementCalls += 1; return { ok: true, autoStarted: false }; }
  });

  assert.equal(spokenUtterances.length, 0);
  assert.equal(doc.getElementById('btnCoachWelcomeNextAction').classList.contains('hidden'), false);
  assert.equal(doc.getElementById('btnCoachWelcomeNextAction').textContent, 'Start exploring');
  assert.equal(doc.getElementById('btnCoachWelcomePlacementAction').classList.contains('hidden'), false);

  // Next action click cancels speech and routes
  await doc.getElementById('btnCoachWelcomeNextAction').click();
  assert.equal(nextActionCalls.length, 1);
  assert.equal(nextActionCalls[0].type, 'explore_guided_path');

  // Placement click opens optional placement entry point without auto-starting
  await doc.getElementById('btnCoachWelcomePlacementAction').click();
  assert.equal(placementCalls, 1);

  // 2. voice_text + Replay invokes real speechEngine with exact visible text
  coachProfile.setModality('voice_text', { user, storage });
  await doc.getElementById('btnCoachWelcomeReplay').click();
  assert.equal(spokenUtterances.length, 1);
  assert.match(spokenUtterances[0], /Welcome to QCoach for Ukulele/);
  assert.equal(doc.getElementById('learnCoachWelcomePanel').dataset.speechState, 'spoken');

  // 3. Ordinary refresh within same day does NOT duplicate speech
  ui.refresh();
  assert.equal(spokenUtterances.length, 1);

  // 4. Active audio suppresses/defers speech on Replay
  isAudioActive = true;
  await doc.getElementById('btnCoachWelcomeReplay').click();
  assert.equal(spokenUtterances.length, 1);
  assert.equal(doc.getElementById('learnCoachWelcomePanel').dataset.speechState, 'deferred_audio_active');

  // 5. voice_only with unavailable speech service retains visible text and does NOT report spoken
  isAudioActive = false;
  synthAvailable = false;
  coachProfile.setModality('voice_only', { user, storage });
  await doc.getElementById('btnCoachWelcomeReplay').click();
  assert.equal(doc.getElementById('learnCoachWelcomePanel').classList.contains('hidden'), false);
  assert.equal(doc.getElementById('learnCoachWelcomePanel').dataset.speechState, 'tts_unavailable');

  // 6. Instrument switch cancels speech and refreshes context for Piano
  synthAvailable = true;
  const cancelsBefore = cancelCount;
  activeInstrument = 'piano';
  ui.refresh();
  assert.ok(cancelCount > cancelsBefore);
  assert.equal(doc.getElementById('learnCoachWelcomePanel').dataset.instrumentId, 'piano');
  assert.match(doc.getElementById('learnCoachWelcomeHeadline').textContent, /Piano/);

  // 7. Dismiss cancels speech and hides panel for today
  const cancelsBeforeDismiss = cancelCount;
  await doc.getElementById('btnCoachWelcomeDismiss').click();
  assert.ok(cancelCount > cancelsBeforeDismiss);
  assert.equal(doc.getElementById('learnCoachWelcomePanel').classList.contains('hidden'), true);

  ui.teardown();
});

// ============================================================================
// PRODUCTION MOUNT SOURCE VERIFICATION (index.html)
// ============================================================================

test('App mount wiring in index.html closes C-01, C-02, C-03, and C-04 without activating server deletion', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

  // C-04: no permanently null getReauthAtMs; provider tracker & requestReauth wired; server executor dormant
  assert.doesNotMatch(html, /getReauthAtMs:\s*\(\)\s*=>\s*null/);
  assert.match(html, /createProviderReauthTracker/);
  assert.match(html, /requestReauth:\s*requestProviderReauthForDeletion/);
  assert.match(html, /serverDeleteExecutor:\s*null/);
  assert.match(html, /id="btnSettingsDeleteReauth"/);
  assert.match(html, /id="settingsDeleteReauthStatus"/);

  // C-01: full read-only context adapter wired at mount
  assert.match(html, /buildWelcomeContextFromAppState/);

  // C-02: real Coach speech service and cancellation wired at mount
  assert.match(html, /onSpeak:\s*\(spokenText,\s*payload,\s*meta\)/);
  assert.match(html, /defaultSpeechEngine/);
  assert.match(html, /onCancelSpeech:/);

  // C-03: next-action & optional placement buttons rendered and wired
  assert.match(html, /id="btnCoachWelcomeNextAction"/);
  assert.match(html, /id="btnCoachWelcomePlacementAction"/);
  assert.match(html, /onNextAction:/);
  assert.match(html, /onOpenPlacement:/);
});
