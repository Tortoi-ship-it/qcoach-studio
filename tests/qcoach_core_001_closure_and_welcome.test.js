'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const contracts = require('../src/core/assessment-contracts.js');
const placement = require('../src/core/assessment-placement.js');
const policyConsent = require('../src/core/policy-consent.js');
const accountDeletion = require('../src/core/account-deletion.js');
const coachWelcome = require('../src/coach/coach-welcome.js');

function createMemoryStorage() {
  const map = new Map();
  return {
    _map: map,
    get length() { return map.size; },
    key(i) { return Array.from(map.keys())[i] || null; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); }
  };
}

function createFakeDom(ids) {
  const els = {};
  for (const id of ids) {
    const classes = new Set();
    const listeners = {};
    els[id] = {
      id,
      textContent: '',
      dataset: {},
      children: [],
      classList: {
        add(c) { classes.add(c); },
        remove(c) { classes.delete(c); },
        contains(c) { return classes.has(c); },
        toggle(c, force) {
          if (force === undefined) { if (classes.has(c)) classes.delete(c); else classes.add(c); }
          else if (force) classes.add(c); else classes.delete(c);
        }
      },
      appendChild(child) { this.children.push(child); },
      addEventListener(ev, fn) { listeners[ev] = listeners[ev] || []; listeners[ev].push(fn); },
      async click() {
        for (const fn of (listeners.click || [])) await fn();
      }
    };
  }
  return {
    els,
    getElementById(id) { return els[id] || null; },
    createElement(tag) { return { tag, textContent: '' }; }
  };
}

// ============================================================================
// WORKSTREAM A — A-01: Browser Script Loading & Order
// ============================================================================
test('A-01: index.html and sw.js load policy-consent, account-deletion, and coach-welcome in dependency-safe order', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

  const idxPolicy = html.indexOf('<script src="./src/core/policy-consent.js"></script>');
  const idxDeletion = html.indexOf('<script src="./src/core/account-deletion.js"></script>');
  const idxMigration = html.indexOf('<script src="./src/core/progress-migration.js"></script>');
  const idxCoachInt = html.indexOf('<script src="./src/coach/coach-integration.js"></script>');
  const idxWelcome = html.indexOf('<script src="./src/coach/coach-welcome.js"></script>');

  assert(idxPolicy > 0, 'policy-consent.js must be loaded in index.html');
  assert(idxDeletion > 0, 'account-deletion.js must be loaded in index.html');
  assert(idxWelcome > 0, 'coach-welcome.js must be loaded in index.html');
  assert(idxPolicy < idxMigration, 'policy-consent.js must load before progress-migration.js');
  assert(idxDeletion < idxMigration, 'account-deletion.js must load before progress-migration.js');
  assert(idxCoachInt < idxWelcome, 'coach-welcome.js must load after coach-integration.js');

  assert(sw.includes("'./src/core/policy-consent.js'"));
  assert(sw.includes("'./src/core/account-deletion.js'"));
  assert(sw.includes("'./src/coach/coach-welcome.js'"));
});

// ============================================================================
// WORKSTREAM A — A-02 / A-03: Real Settings Account Deletion DOM Journey
// ============================================================================
test('A-02 & A-03: Real Settings Account Deletion DOM wiring, cancel, dormant unavailable state & mock completion', async () => {
  accountDeletion.resetSessionDeletionRegistryForTest();
  const mem = createMemoryStorage();
  mem.setItem('qcoach_u_uidA_assessment_v1', JSON.stringify({ schemaVersion: 1 }));
  mem.setItem('qcoach_u_uidB_assessment_v1', JSON.stringify({ schemaVersion: 1 }));

  const ids = [
    'settingsAccountDeletionPanel', 'btnSettingsDeleteAccount', 'settingsDeleteStep1',
    'settingsDeleteConsequencesList', 'btnSettingsDeleteContinue', 'btnSettingsDeleteCancel1',
    'settingsDeleteStep2', 'btnSettingsDeleteConfirmFinal', 'btnSettingsDeleteCancel2',
    'settingsDeleteStatusBanner'
  ];

  // 1. Dormant production mode (serverDeleteExecutor: null) -> NEVER fakes success!
  const domDormant = createFakeDom(ids);
  let activeUser = null;
  const uiDormant = accountDeletion.mountAccountDeletionSettingsUi(domDormant, {
    storage: mem,
    getUser: () => activeUser,
    getReauthAtMs: () => Date.now() - 1000,
    rateLimitMs: 0,
    serverDeleteExecutor: null
  });
  // Hidden when signed out
  assert.strictEqual(domDormant.els.settingsAccountDeletionPanel.classList.contains('hidden'), true);

  // Visible when signed in
  activeUser = { id: 'uidA' };
  uiDormant.syncVisibility();
  assert.strictEqual(domDormant.els.settingsAccountDeletionPanel.classList.contains('hidden'), false);
  assert.strictEqual(domDormant.els.settingsDeleteConsequencesList.children.length, accountDeletion.CONSEQUENCE_SUMMARY_ITEMS.length);

  // Click Delete -> Cancel at Step 1 -> preserves account
  await domDormant.els.btnSettingsDeleteAccount.click();
  assert.strictEqual(domDormant.els.settingsDeleteStep1.classList.contains('hidden'), false);
  await domDormant.els.btnSettingsDeleteCancel1.click();
  assert.strictEqual(domDormant.els.settingsDeleteStep1.classList.contains('hidden'), true);
  assert.ok(mem.getItem('qcoach_u_uidA_assessment_v1'));

  // Click Delete -> Continue -> Cancel at Step 2 -> preserves account
  await domDormant.els.btnSettingsDeleteAccount.click();
  await domDormant.els.btnSettingsDeleteContinue.click();
  assert.strictEqual(domDormant.els.settingsDeleteStep2.classList.contains('hidden'), false);
  await domDormant.els.btnSettingsDeleteCancel2.click();
  assert.strictEqual(domDormant.els.settingsDeleteStep2.classList.contains('hidden'), true);

  // Click Delete -> Continue -> Final confirm with dormant server -> honest unavailable message, NO fake success
  await domDormant.els.btnSettingsDeleteAccount.click();
  await domDormant.els.btnSettingsDeleteContinue.click();
  await domDormant.els.btnSettingsDeleteConfirmFinal.click();
  assert.match(domDormant.els.settingsDeleteStatusBanner.textContent, /not configured|not been deleted/i);
  assert.ok(mem.getItem('qcoach_u_uidA_assessment_v1'));

  // 2. With mock server executor confirming success -> purges uidA only, keeps uidB
  const domMock = createFakeDom(ids);
  accountDeletion.mountAccountDeletionSettingsUi(domMock, {
    storage: mem,
    getUser: () => ({ id: 'uidA' }),
    getReauthAtMs: () => Date.now() - 1000,
    rateLimitMs: 0,
    serverDeleteExecutor: async () => ({ ok: true, status: 'completed' })
  });
  await domMock.els.btnSettingsDeleteAccount.click();
  await domMock.els.btnSettingsDeleteContinue.click();
  await domMock.els.btnSettingsDeleteConfirmFinal.click();
  assert.match(domMock.els.settingsDeleteStatusBanner.textContent, /deletion is complete/i);
  assert.strictEqual(mem.getItem('qcoach_u_uidA_assessment_v1'), null);
  assert.ok(mem.getItem('qcoach_u_uidB_assessment_v1'));
});

// ============================================================================
// WORKSTREAM A — A-04 / A-05 / A-06: Truthful Consent Persistence Failures
// ============================================================================
test('A-04..A-06: Consent persistence catches unavailable, quota, throwing, and read-back mismatch', () => {
  // 1. Unavailable storage
  const rUnavail = policyConsent.recordPolicyAcceptance('uidA', { storage: null });
  assert.strictEqual(rUnavail.ok, false);
  assert.strictEqual(rUnavail.reason, 'storage_unavailable');

  // 2. QuotaExceededError
  const quotaStore = {
    getItem() { return null; },
    setItem() { const e = new Error('Storage quota exceeded'); e.name = 'QuotaExceededError'; throw e; }
  };
  const rQuota = policyConsent.recordAssessmentTransferConsent('uidA', { storage: quotaStore, granted: true });
  assert.strictEqual(rQuota.ok, false);
  assert.strictEqual(rQuota.reason, 'storage_quota_exceeded');

  // 3. Generic write throw
  const throwStore = { getItem() { return null; }, setItem() { throw new Error('disk io error'); } };
  const rThrow = policyConsent.recordPolicyAcceptance('uidA', { storage: throwStore });
  assert.strictEqual(rThrow.ok, false);
  assert.strictEqual(rThrow.reason, 'storage_write_failed');

  // 4. Silent drop / read-back missing
  const dropStore = { getItem() { return null; }, setItem() {} };
  const rDrop = policyConsent.recordAssessmentTransferConsent('uidA', { storage: dropStore, granted: true });
  assert.strictEqual(rDrop.ok, false);
  assert.strictEqual(rDrop.reason, 'storage_readback_missing');

  // 5. Read-back mismatch (corrupted store returns altered userId)
  const corruptStore = {
    setItem() {},
    getItem() { return JSON.stringify({ userId: 'uidB', policyVersion: '2026-12-07-draft', granted: true }); }
  };
  const rMismatch = policyConsent.recordAssessmentTransferConsent('uidA', { storage: corruptStore, granted: true });
  assert.strictEqual(rMismatch.ok, false);
  assert.strictEqual(rMismatch.reason, 'storage_readback_mismatch');

  // 6. Valid write tags auditDurability as local-only (never server audit) & isolates Account B
  const mem = createMemoryStorage();
  const okPol = policyConsent.recordPolicyAcceptance('uidA', { storage: mem });
  assert.strictEqual(okPol.ok, true);
  assert.strictEqual(okPol.record.auditDurability, 'local_device_only_not_server_audit');
  assert.strictEqual(okPol.record.grantsAssessmentTransferConsent, false);
  assert.strictEqual(policyConsent.getPolicyAcceptance('uidB', { storage: mem }), null);
});

// ============================================================================
// WORKSTREAM A — A-07: Zero Placement Supported-State Bypasses
// ============================================================================
test('A-07: No caller flag, legacy call shape, or incomplete evidence can bypass supported conjunction', () => {
  const existing = { placement: { instrumentId: 'ukulele', startingLevel: 'Novice', startingGrade: 1, updatedAt: '2026-12-01T00:00:00Z' }, placementHistory: [] };

  // 1. Legacy fromLearningEvidence: true WITHOUT supportingAttempts -> MUST stay provisional!
  const b1 = placement.recalibratePlacement(existing, { targetLabel: 'Rhythm Player', fromLearningEvidence: true });
  assert.strictEqual(b1.placement.placementStatus, 'provisional');
  assert.strictEqual(b1.placement.placementConfidence, 'low');

  // 2. Explicit placementStatus: 'supported' + placementConfidence: 'high' WITHOUT probes -> MUST stay provisional!
  const b2 = placement.recalibratePlacement(existing, { targetLabel: 'Rhythm Player', placementStatus: 'supported', placementConfidence: 'high' });
  assert.strictEqual(b2.placement.placementStatus, 'provisional');

  // 3. finalizePlacement with caller placementStatus: 'supported' and only 1 probe -> MUST stay provisional!
  const b3 = placement.finalizePlacement({
    instrumentId: 'ukulele',
    placementStatus: 'supported',
    placementConfidence: 'high',
    responses: [{ taskId: 'pl-uke-1', targetGrade: 1, evidenceClass: 'audio_independent', confidence: 'high', score: 90, passed: true }]
  });
  assert.strictEqual(b3.placementStatus, 'provisional');

  // 4. recalibratePlacement with 2 legacy unversioned attempts (missing rubricVersion) -> MUST stay provisional!
  const b4 = placement.recalibratePlacement(existing, {
    targetLabel: 'Rhythm Player',
    supportingAttempts: [
      { attemptId: 'a1', instrumentId: 'ukulele', rubricId: 'uke_chord_progression_v1', rubricVersion: null, evidenceClass: 'audio_independent', confidence: 'high', score: 90 },
      { attemptId: 'a2', instrumentId: 'ukulele', rubricId: 'uke_single_note_v1', rubricVersion: null, evidenceClass: 'audio_independent', confidence: 'high', score: 90 }
    ]
  });
  assert.strictEqual(b4.placement.placementStatus, 'provisional');

  // 5. recalibratePlacement with 2 medium-only current_versioned attempts -> MUST stay provisional!
  const b5 = placement.recalibratePlacement(existing, {
    targetLabel: 'Rhythm Player',
    supportingAttempts: [
      { attemptId: 'a1', instrumentId: 'ukulele', rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', evidenceClass: 'audio_independent', confidence: 'medium', score: 85 },
      { attemptId: 'a2', instrumentId: 'ukulele', rubricId: 'uke_single_note_v1', rubricVersion: 'v1', evidenceClass: 'audio_independent', confidence: 'medium', score: 85 }
    ]
  });
  assert.strictEqual(b5.placement.placementStatus, 'provisional');
  assert.strictEqual(b5.placement.placementConfidence, 'medium');
});

// ============================================================================
// WORKSTREAM B — B-01..B-09: Coach Welcome & Daily Re-engagement
// ============================================================================
test('B-01..B-09: First-time, returning evidence-backed, neutral fallback, 6-instrument & account isolation, dismiss/replay & audio suppression', async () => {
  const mem = createMemoryStorage();
  const nowMs = Date.parse('2026-12-07T09:00:00Z');

  // 1. First-time guest with voice OFF -> text visible, no speech, no voice+text claim, optional placement invite (autoStartPlacement: false)
  const w1 = coachWelcome.buildWelcomePayload({
    user: null, instrumentId: 'ukulele', storage: mem, nowMs,
    preferences: { modality: 'text_only', ttsEnabled: false }
  });
  assert.strictEqual(w1.scenario, 'first_time');
  assert.strictEqual(w1.visible, true);
  assert.strictEqual(w1.shouldSpeak, false);
  assert.strictEqual(w1.autoStartPlacement, false);
  assert.strictEqual(w1.showOptionalPlacementInvite, true);
  assert(!/Both voice and text/i.test(w1.body + (w1.expandedDetails || '')));

  // 2. Rerender same day -> deduplicated (no repeated auto-speech)
  const w1Again = coachWelcome.buildWelcomePayload({
    user: null, instrumentId: 'ukulele', storage: mem, nowMs: nowMs + 60000,
    preferences: { modality: 'voice_text', ttsEnabled: true }
  });
  assert.strictEqual(w1Again.alreadyShownToday, true);
  assert.strictEqual(w1Again.shouldSpeak, false);

  // 3. Returning learner with verified persisted history (no numeric percentages in text!)
  const wRet = coachWelcome.buildWelcomePayload({
    user: { id: 'uidA' }, instrumentId: 'guitar', storage: mem, nowMs,
    preferences: { modality: 'voice_text', ttsEnabled: true },
    lastActivity: { instrumentId: 'guitar', scopeId: 'uidA', title: 'C to G Transitions 85%', updatedAt: '2026-12-06T10:00:00Z' },
    openCompetencyGaps: [{ instrumentId: 'guitar', label: 'Strumming Rhythm' }],
    isAudioActive: false
  });
  assert.strictEqual(wRet.scenario, 'returning_evidence_backed');
  assert.match(wRet.body, /C to G Transitions/);
  assert.match(wRet.body, /strumming rhythm/i);
  assert(!/\d+\s*%/.test(wRet.body + (wRet.spokenText || '')), 'Welcome must not recite numeric percentages');
  assert.strictEqual(wRet.shouldSpeak, true);

  // 4. Active audio suppresses/defers speech without interrupting playback
  const wAudio = coachWelcome.buildWelcomePayload({
    user: { id: 'uidA' }, instrumentId: 'piano', storage: mem, nowMs,
    preferences: { modality: 'voice_text', ttsEnabled: true },
    isAudioActive: true
  });
  assert.strictEqual(wAudio.shouldSpeak, false);
  assert.strictEqual(wAudio.speechDeferred, true);

  // 5. Stale / cloud-error returning learner -> neutral fallback (never fabricates history/plan)
  const wStale = coachWelcome.buildWelcomePayload({
    user: { id: 'uidA' }, instrumentId: 'bass', storage: mem, nowMs,
    completedPracticeCount: 5,
    lastActivity: { instrumentId: 'bass', scopeId: 'uidA', title: 'Old Drill', updatedAt: '2026-10-01T10:00:00Z' }
  });
  assert.strictEqual(wStale.scenario, 'returning_neutral_fallback');
  assert(!/Old Drill/.test(wStale.body));

  // 6. Account switch isolation (Account B never sees Account A's guitar history or dismissal)
  const wAcctB = coachWelcome.buildWelcomePayload({
    user: { id: 'uidB' }, instrumentId: 'guitar', storage: mem, nowMs,
    lastActivity: { instrumentId: 'guitar', scopeId: 'uidA', title: 'Secret Account A Drill', updatedAt: '2026-12-06T10:00:00Z' }
  });
  assert.strictEqual(wAcctB.scenario, 'first_time');
  assert(!/Secret Account A/.test(wAcctB.body));

  // 7. Real DOM mount: Dismiss suppresses, Replay re-displays and triggers speech callback
  const domW = createFakeDom([
    'learnCoachWelcomePanel', 'learnCoachWelcomeHeadline', 'learnCoachWelcomeBody',
    'learnCoachWelcomeDetailsWrap', 'learnCoachWelcomeDetails', 'learnCoachWelcomePlacementInvite',
    'btnCoachWelcomeDismiss', 'btnCoachWelcomeReplay'
  ]);
  let spokenCount = 0;
  coachWelcome.mountLearnCoachWelcomeUi(domW, {
    getContext: () => ({
      user: { id: 'uidC' }, instrumentId: 'harmonium', storage: mem, nowMs,
      preferences: { modality: 'voice_text', ttsEnabled: true }, isAudioActive: false
    }),
    onSpeak: () => { spokenCount++; }
  });
  assert.strictEqual(domW.els.learnCoachWelcomePanel.classList.contains('hidden'), false);
  assert.strictEqual(spokenCount, 1);
  await domW.els.btnCoachWelcomeDismiss.click();
  assert.strictEqual(domW.els.learnCoachWelcomePanel.classList.contains('hidden'), true);
  await domW.els.btnCoachWelcomeReplay.click();
  assert.strictEqual(domW.els.learnCoachWelcomePanel.classList.contains('hidden'), false);
  assert.strictEqual(spokenCount, 2);
});

// ============================================================================
// WORKSTREAM C — A-09: Browser-Global Script-Order Boot (Zero CommonJS require())
// ============================================================================
test('A-09/C-01: Browser global script-order execution populates window.QCoach.policyConsent, accountDeletion & coach.welcome without CommonJS require()', () => {
  const vm = require('node:vm');
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const scriptSrcs = [];
  const re = /<script\s+src="(\.\/src\/[^"]+)"><\/script>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    scriptSrcs.push(m[1]);
  }
  assert(scriptSrcs.includes('./src/core/policy-consent.js'));
  assert(scriptSrcs.includes('./src/core/account-deletion.js'));
  assert(scriptSrcs.includes('./src/coach/coach-welcome.js'));

  const mem = createMemoryStorage();
  const sandbox = {
    window: null,
    globalThis: null,
    self: null,
    localStorage: mem,
    navigator: { onLine: true, userAgent: 'QCoach-Browser-Boot-Test' },
    document: { getElementById: () => null, addEventListener: () => {} },
    console,
    setTimeout,
    clearTimeout,
    Date,
    Math,
    JSON,
    Object,
    Array,
    Set,
    Map,
    RegExp,
    Error,
    Number,
    String,
    Boolean,
    Promise
    // Intentionally NO `require` and NO `module` — pure browser global execution!
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  const ctx = vm.createContext(sandbox);

  for (const rel of scriptSrcs) {
    const code = fs.readFileSync(path.join(__dirname, '..', rel.replace(/^\.\//, '')), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }

  assert.ok(sandbox.QCoach, 'QCoach global must be initialized');
  assert.ok(sandbox.QCoach.policyConsent && typeof sandbox.QCoach.policyConsent.isAssessmentTransferPermitted === 'function');
  assert.ok(sandbox.QCoach.accountDeletion && typeof sandbox.QCoach.accountDeletion.mountAccountDeletionSettingsUi === 'function');
  assert.ok(sandbox.QCoach.coach && sandbox.QCoach.coach.welcome && typeof sandbox.QCoach.coach.welcome.mountLearnCoachWelcomeUi === 'function');
  assert.strictEqual(sandbox.QCoach.policyConsent.isAssessmentTransferPermitted('uidA').permitted, false);
});
