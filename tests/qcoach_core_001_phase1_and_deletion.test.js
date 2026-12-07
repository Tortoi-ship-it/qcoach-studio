'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const contracts = require('../src/core/assessment-contracts.js');
const engine = require('../src/core/assessment-engine.js');
const achievementEngine = require('../src/core/achievement-engine.js');
const placement = require('../src/core/assessment-placement.js');
const store = require('../src/core/assessment-store.js');
const dashboard = require('../src/core/dashboard.js');
const practiceSession = require('../src/core/practice-session.js');
const progressMigration = require('../src/core/progress-migration.js');
const policyConsent = require('../src/core/policy-consent.js');
const accountDeletion = require('../src/core/account-deletion.js');
const secondaryScreens = require('../src/core/secondary-screens.js');
const evidenceAdapter = require('../src/coach/evidence-adapter.js');
const longitudinalEngine = require('../src/coach/longitudinal-engine.js');

function createMemoryStorage() {
  const map = new Map();
  return {
    _map: map,
    get length() { return map.size; },
    key(i) { return Array.from(map.keys())[i] || null; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    clear() { map.clear(); }
  };
}

function makeSyllabus() {
  const guidedUnits = [];
  const drillLibrary = { warmup: [{ id: 'warm-1', title: 'Warmup' }], guided: [] };
  for (let u = 1; u <= 8; u++) {
    const lessonIds = [`u${u}-d1`, `u${u}-d2`, `u${u}-d3`, `mile-${u}`];
    guidedUnits.push({ unit: u, title: `Unit ${u}`, lessonIds, testOutId: `mile-${u}` });
    lessonIds.forEach((id) => drillLibrary.guided.push({ id, title: id, unit: u, bpm: 80, chords: ['C', 'G'] }));
  }
  return { guidedUnits, drillLibrary };
}

function makeVerifiedCapstone(grade, attemptId) {
  return {
    schemaVersion: 1,
    attemptId: attemptId || `cap_${grade}`,
    sessionId: `sess_cap_${grade}`,
    instrumentId: 'ukulele',
    taskId: `mile-${grade}`,
    competencyBundleId: 'uke_chord_progression_v1',
    rubricId: 'uke_chord_progression_v1',
    rubricVersion: 'v1',
    rubricPassScore: 72,
    evidenceClass: 'audio_independent',
    score: 88,
    confidence: 'high',
    qualifiesAsIndependentDemo: true,
    assistanceUsed: { metronome: true, hints: false, displayedSolutions: false, liveCorrectnessFeedback: false, slowedPlayback: false, backingAccompaniment: false, waitMode: false, autoSlowdown: false },
    verification_status: 'client_reported',
    rawAudioRetained: false,
    rawAudioUploaded: false,
    recordedAt: `2026-12-0${grade}T10:00:00.000Z`
  };
}

// ============================================================================
// 1. CONFIDENCE & RUBRIC VERSION (T-CONF-01..02, T-RUB-01..05)
// ============================================================================
test('T-CONF-01 & T-CONF-02: Canonical CONF_RANK, fail-closed normalization & zero lexical trap', () => {
  assert.strictEqual(contracts.normalizeConfidence('high'), 'high');
  assert.strictEqual(contracts.normalizeConfidence('MEDIUM'), 'medium');
  assert.strictEqual(contracts.normalizeConfidence('low'), 'low');
  assert.strictEqual(contracts.normalizeConfidence('unassessable'), 'unassessable');
  for (const bad of [null, undefined, '', '   ', 0.85, 100, true, {}, 'good']) {
    assert.strictEqual(contracts.normalizeConfidence(bad), 'unassessable');
    assert.strictEqual(contracts.meetsConfidenceThreshold(bad, 'medium'), false);
  }
  // Lexical trap: 'medium' > 'high' lexically, but CONF_RANK['high'](3) > CONF_RANK['medium'](2)
  assert.strictEqual(contracts.meetsConfidenceThreshold('high', 'medium'), true);
  assert.strictEqual(contracts.meetsConfidenceThreshold('medium', 'medium'), true);
  assert.strictEqual(contracts.meetsConfidenceThreshold('low', 'medium'), false);
  assert.strictEqual(contracts.meetsConfidenceThreshold('unassessable', 'low'), false);
  assert.strictEqual(evidenceAdapter.mapConfidenceToCoachCertainty('high'), 'strong');
  assert.strictEqual(evidenceAdapter.mapConfidenceToCoachCertainty('medium'), 'moderate');
  assert.strictEqual(evidenceAdapter.mapConfidenceToCoachCertainty('low'), 'cautious');
  assert.strictEqual(evidenceAdapter.mapConfidenceToCoachCertainty(null), 'withheld');
});

test('T-RUB-01..05: Verifiable rubricId + rubricVersion classification & no silent v1 fallback', () => {
  // All 12 rubrics carry explicit rubricVersion: 'v1'
  let rubricCount = 0;
  for (const inst of contracts.SUPPORTED_INSTRUMENTS) {
    for (const r of Object.values(contracts.TASK_ASSESSMENT_RUBRICS[inst])) {
      assert.strictEqual(r.rubricVersion, 'v1');
      rubricCount++;
    }
  }
  assert.strictEqual(rubricCount, 12);

  const cur = { rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', confidence: 'high' };
  const missingVer = { rubricId: 'uke_chord_progression_v1', rubricVersion: null, confidence: 'high' };
  const badId = { rubricId: 'unknown_rubric', rubricVersion: 'v1', confidence: 'high' };
  const unknownVer = { rubricId: 'uke_chord_progression_v1', rubricVersion: '1.0.0-legacy', confidence: 'high' };
  const retiredVer = { rubricId: 'uke_chord_progression_v1', rubricVersion: 'v0', confidence: 'high' };

  assert.strictEqual(contracts.classifyEvidenceVersion(cur), 'current_versioned');
  assert.strictEqual(contracts.classifyEvidenceVersion(missingVer), 'legacy_unversioned');
  assert.strictEqual(contracts.classifyEvidenceVersion(badId), 'legacy_unversioned');
  assert.strictEqual(contracts.classifyEvidenceVersion(unknownVer), 'unknown_rubric_version');
  assert.strictEqual(
    contracts.classifyEvidenceVersion(retiredVer, { retiredRubricVersions: { uke_chord_progression_v1: ['v0'] } }),
    'retired_versioned'
  );
  // Stored legacy object is never mutated/backfilled
  assert.strictEqual(missingVer.rubricVersion, null);

  // achievement-engine.js no longer silently promotes missing rubricVersion to 'v1'
  const pbs = achievementEngine.evaluatePersonalBests([
    { attemptId: 'leg1', instrumentId: 'ukulele', taskId: 'drill-ch-c', rubricId: 'uke_chord_progression_v1', score: 85, confidence: 'high', evidenceClass: 'audio_independent', recordedAt: '2026-12-01T10:00:00Z' }
  ], { instrumentId: 'ukulele' });
  const pbList = Array.isArray(pbs) ? pbs : (pbs.personalBests || []);
  assert.strictEqual(pbList.length, 1);
  assert.strictEqual(pbList[0].rubricVersion, null);

  // New attempts finalized by assessment-engine.js carry explicit rubricVersion: 'v1'
  const tracker = engine.createAttemptTracker({ instrumentId: 'ukulele', taskId: 'u1-d1', requestedMode: 'independent', sessionId: 's1' });
  const finalized = engine.finalizeAttemptEvidence(tracker, { score: 86, confidence: 'high', evidenceClass: 'audio_independent', passed: true });
  assert.strictEqual(finalized.rubricVersion, 'v1');
  assert.strictEqual(finalized.qualifiesAsIndependentDemo, true);
});

// ============================================================================
// 2. PLACEMENT CONJUNCTION & RECALIBRATION (T-PLACE-01..06)
// ============================================================================
test('T-PLACE-01..06: Supported conjunction (2 medium-only -> provisional; >=2 with agg high -> supported) & recalibration', () => {
  // 1 usable high probe -> provisional
  const p1 = placement.finalizePlacement({
    instrumentId: 'ukulele',
    responses: [{ taskId: 'pl-uke-2', targetGrade: 2, dimension: 'strum_rhythm', score: 85, confidence: 'high', evidenceClass: 'audio_independent', passed: true, elapsedSec: 40 }]
  });
  assert.strictEqual(p1.placementStatus, 'provisional');
  assert.strictEqual(p1.placementConfidence, 'medium');
  assert.strictEqual(p1.isIndependentMastery, false);

  // 2 medium-only probes -> MUST remain provisional (CORE-P0-03)
  const p2Med = placement.finalizePlacement({
    instrumentId: 'ukulele',
    responses: [
      { taskId: 'pl-uke-2', targetGrade: 2, dimension: 'strum_rhythm', score: 80, confidence: 'medium', evidenceClass: 'audio_independent', passed: true, elapsedSec: 40 },
      { taskId: 'pl-uke-3', targetGrade: 3, dimension: 'chord_accuracy', score: 82, confidence: 'medium', evidenceClass: 'audio_independent', passed: true, elapsedSec: 45 }
    ]
  });
  assert.strictEqual(p2Med.placementConfidence, 'medium');
  assert.strictEqual(p2Med.placementStatus, 'provisional');

  // 2 probes with aggregate high (high + medium => highCount=1 >= ceil(2*0.5)=1) -> supported
  const p2High = placement.finalizePlacement({
    instrumentId: 'ukulele',
    responses: [
      { taskId: 'pl-uke-2', targetGrade: 2, dimension: 'strum_rhythm', score: 85, confidence: 'high', evidenceClass: 'audio_independent', passed: true, elapsedSec: 40 },
      { taskId: 'pl-uke-3', targetGrade: 3, dimension: 'chord_accuracy', score: 82, confidence: 'medium', evidenceClass: 'audio_independent', passed: true, elapsedSec: 45 }
    ]
  });
  assert.strictEqual(p2High.placementConfidence, 'high');
  assert.strictEqual(p2High.placementStatus, 'supported');
  assert.strictEqual(p2High.isIndependentMastery, false);

  // Recalibration trigger after >=2 distinct-session current_versioned independent fails at placed unit
  const trigger = placement.evaluatePlacementRecalibrationTrigger(
    { startingGrade: 3, placementStatus: 'supported' },
    [
      { rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', rubricPassScore: 72, score: 50, confidence: 'high', evidenceClass: 'audio_independent', sessionId: 's1', unitNum: 3 },
      { rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', rubricPassScore: 72, score: 55, confidence: 'medium', evidenceClass: 'audio_independent', sessionId: 's2', unitNum: 3 }
    ]
  );
  assert.strictEqual(trigger.shouldRecalibrate, true);
  assert.strictEqual(trigger.failingDistinctSessions, 2);
});

// ============================================================================
// 3. UNIT, DRILL, PARTIAL ACCESS & BONUS_PREREQS (T-ACC-01..10)
// ============================================================================
test('T-ACC-01..10: Orthogonal unit/drill access, default_onboarding, partial access & BONUS_PREREQS', () => {
  const syllabus = makeSyllabus();

  // Empty learner -> Unit 1 default_onboarding + current (NEVER placement_access)
  const mEmpty = dashboard.resolveAccessModel({ syllabus, scorecards: {}, attempts: [], proficiency: {}, placement: null });
  assert.strictEqual(mEmpty.currentVerifiedGrade, 0);
  assert.strictEqual(mEmpty.currentProgressionUnit, 1);
  assert.strictEqual(mEmpty.placementStartingGrade, null);
  assert.strictEqual(mEmpty.effectiveAccessUnitFloor, 1);
  const u1Empty = dashboard.resolveUnitAccessState(1, { syllabus, accessModel: mEmpty, scorecards: {} });
  assert.strictEqual(u1Empty.unitAccessEligible, true);
  assert.strictEqual(u1Empty.unitPartialAccess, false);
  assert.strictEqual(u1Empty.unitAccessSource, 'default_onboarding');
  assert.strictEqual(u1Empty.unitProgressionStatus, 'current');

  // Phase 1+ capstones mile-1 & mile-2 passed -> currentVerifiedGrade=2, currentProgressionUnit=3
  const mVer = dashboard.resolveAccessModel({
    syllabus, scorecards: {}, proficiency: {}, placement: null,
    attempts: [makeVerifiedCapstone(1), makeVerifiedCapstone(2)]
  });
  assert.strictEqual(mVer.currentVerifiedGrade, 2);
  assert.strictEqual(mVer.currentProgressionUnit, 3);
  const u2Ver = dashboard.resolveUnitAccessState(2, { syllabus, accessModel: mVer, scorecards: {} });
  const u3Ver = dashboard.resolveUnitAccessState(3, { syllabus, accessModel: mVer, scorecards: {} });
  const u4Ver = dashboard.resolveUnitAccessState(4, { syllabus, accessModel: mVer, scorecards: {} });
  assert.strictEqual(u2Ver.unitProgressionStatus, 'verified');
  assert.strictEqual(u3Ver.unitAccessSource, 'verified_progression');
  assert.strictEqual(u3Ver.unitProgressionStatus, 'current');
  assert.strictEqual(u4Ver.unitProgressionStatus, 'locked');

  // Grandfathered pre-Phase-1 proficiency_v6.verifiedGrade=4 (no Phase 1+ capstone) -> legacy_access, 0 verified
  const mGrand = dashboard.resolveAccessModel({ syllabus, scorecards: {}, attempts: [], proficiency: { verifiedGrade: 4 }, placement: null });
  assert.strictEqual(mGrand.currentVerifiedGrade, 0);
  assert.strictEqual(mGrand.legacyAccessUnitFloor, 4);
  assert.strictEqual(mGrand.effectiveAccessUnitFloor, 4);
  assert.strictEqual(dashboard.resolveUnitAccessState(3, { syllabus, accessModel: mGrand, scorecards: {} }).unitAccessSource, 'legacy_access');
  assert.strictEqual(dashboard.resolveUnitAccessState(3, { syllabus, accessModel: mGrand, scorecards: {} }).unitProgressionStatus, 'accessible_unverified');
  assert.strictEqual(dashboard.resolveUnitAccessState(4, { syllabus, accessModel: mGrand, scorecards: {} }).unitProgressionStatus, 'current');

  // Above-floor Unit 5 with 1 legacy-passed drill (u5-d3) -> partially_accessible + child_drill_exception
  const scPartial = { 'u5-d3': { passed: true } };
  const u5Part = dashboard.resolveUnitAccessState(5, { syllabus, accessModel: mEmpty, scorecards: scPartial });
  assert.strictEqual(u5Part.unitAccessEligible, false);
  assert.strictEqual(u5Part.unitPartialAccess, true);
  assert.strictEqual(u5Part.unitAccessSource, 'child_drill_exception');
  assert.strictEqual(u5Part.unitProgressionStatus, 'partially_accessible');
  assert.strictEqual(u5Part.accessibleDrillCount, 2); // u5-d3 (legacy) + mile-5 (linear_prereq)

  // Standalone BONUS_PREREQS ('mile-hindi-bonus' -> 'mile-4') does not mutate any unit's K
  const dBonusStandalone = dashboard.resolveDrillAccess('mile-hindi-bonus', {
    syllabus, accessModel: mEmpty, scorecards: { 'mile-4': { passed: true } }
  });
  assert.strictEqual(dBonusStandalone.containingUnit, null);
  assert.strictEqual(dBonusStandalone.drillAccessEligible, true);
  assert.strictEqual(dBonusStandalone.drillAccessSource, 'bonus_prereq');
  assert.strictEqual(dBonusStandalone.bonusPrereqScope, 'standalone_bonus');

  // In-unit external bonus prerequisite (u6-d2 requires u1-d1 passed) -> Unit 6 partially_accessible + child_drill_exception
  const dBonusExt = dashboard.resolveDrillAccess('u6-d2', {
    syllabus, accessModel: mEmpty, scorecards: { 'u1-d1': { passed: true } }, bonusPrereqs: { 'u6-d2': 'u1-d1' }
  });
  assert.strictEqual(dBonusExt.drillAccessEligible, true);
  assert.strictEqual(dBonusExt.drillAccessSource, 'bonus_prereq');
  assert.strictEqual(dBonusExt.bonusPrereqScope, 'external_unit');
  const u6Bonus = dashboard.resolveUnitAccessState(6, {
    syllabus, accessModel: mEmpty, scorecards: { 'u1-d1': { passed: true } }, bonusPrereqs: { 'u6-d2': 'u1-d1' }
  });
  assert.strictEqual(u6Bonus.unitAccessEligible, false);
  assert.strictEqual(u6Bonus.unitPartialAccess, true);
  assert.strictEqual(u6Bonus.unitAccessSource, 'child_drill_exception');
  assert.strictEqual(u6Bonus.unitProgressionStatus, 'partially_accessible');
});

// ============================================================================
// 4. EVIDENCE, ASSISTED RUN, COACH ADAPTER & PLAIN-LANGUAGE COPY (T-EVID-01..05)
// ============================================================================
test('T-EVID-01..05: Assisted run never latches pass, creditPriorGradesClearedByExam retired, Coach non-inference', () => {
  const mem = createMemoryStorage();
  const card = practiceSession.saveDrillScorecard('u1-d1', 92, { assisted: true, waitMode: true }, { storage: mem });
  assert.strictEqual(card.attempts, 1);
  assert.strictEqual(card.passed, false);

  // Verify index.html retired creditPriorGradesClearedByExam
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /function creditPriorGradesClearedByExam\(\)\s*\{\s*return 0;\s*\}/);

  // Coach Context Adapter: never infers proficiency from 'current' or 'partially_accessible'
  const ctxCurrent = evidenceAdapter.buildCoachContext({
    instrumentId: 'ukulele',
    activityId: 'u3-d1',
    attempt: { rubricId: 'uke_chord_progression_v1', rubricVersion: null, confidence: 'high', evidenceClass: 'audio_independent', qualifiesAsIndependentDemo: false },
    unitState: { unitAccessEligible: true, unitPartialAccess: false, unitAccessSource: 'verified_progression', unitProgressionStatus: 'current' },
    drillState: { drillAccessEligible: true, drillAccessSource: 'unit_floor' }
  });
  assert.strictEqual(ctxCurrent.evidenceVersionStatus, 'legacy_unversioned');
  assert.strictEqual(ctxCurrent.coachCertainty, 'withheld');
  assert.strictEqual(ctxCurrent.canClaimVerifiedProficiency, false);
  assert.strictEqual(ctxCurrent.canClaimUnitVerified, false);

  // Plain-language copy exposes ZERO internal technical enums
  const copy = secondaryScreens.formatUnitProgressionCopy({ unitProgressionStatus: 'partially_accessible', accessibleDrillCount: 2, totalDrillCount: 4 });
  assert.strictEqual(copy.badge, 'Partially available');
  assert.strictEqual(copy.detail, '2 of 4 activities available to practise.');
  assert(!/legacy_access|current_versioned|child_drill_exception|CONF_RANK/.test(copy.badge + copy.detail));
});

// ============================================================================
// 5. CONSENT-GATED GUEST TRANSFER, SYNC & ISOLATION (T-SYNC-01..05)
// ============================================================================
test('T-SYNC-01..05: Fail-closed transfer consent, Terms != transfer consent, provenance preserved across merge', () => {
  const mem = createMemoryStorage();
  const s0 = placement.startPlacementSession({ instrumentId: 'ukulele', declaration: { experience: 'beginner' }, nowIso: '2026-12-01T10:00:00Z' });
  store.savePlacement(s0.placement, [], { storage: mem, scopeId: 'guest', instrumentId: 'ukulele' });

  // 1. Default config -> disabled fail-closed
  const blocked1 = progressMigration.migrateGuestAssessmentDataIfPermitted('uidA', { storage: mem });
  assert.strictEqual(blocked1.transferred, false);
  assert.strictEqual(blocked1.reason, 'transfer_disabled_by_default_config');

  // 2. Accepting Terms alone NEVER grants assessment transfer consent
  const acc = policyConsent.recordPolicyAcceptance('uidA', { storage: mem, nowIso: '2026-12-07T10:00:00Z' });
  assert.strictEqual(acc.ok, true);
  assert.strictEqual(acc.record.grantsAssessmentTransferConsent, false);
  const blocked2 = progressMigration.migrateGuestAssessmentDataIfPermitted('uidA', {
    storage: mem,
    transferConfig: { assessmentTransferEnabled: true, approvedPolicyVersion: '2026-12-07-v1' }
  });
  assert.strictEqual(blocked2.transferred, false);
  assert.strictEqual(blocked2.reason, 'consent_absent');

  // 3. Stale policy version fails closed
  policyConsent.recordAssessmentTransferConsent('uidA', { storage: mem, granted: true, policyVersion: '2026-11-01-old' });
  const blocked3 = progressMigration.migrateGuestAssessmentDataIfPermitted('uidA', {
    storage: mem,
    transferConfig: { assessmentTransferEnabled: true, approvedPolicyVersion: '2026-12-07-v1' }
  });
  assert.strictEqual(blocked3.transferred, false);
  assert.strictEqual(blocked3.reason, 'consent_policy_version_stale');

  // 4. Matching approved version + explicit consent -> transfers preserving provisional provenance
  policyConsent.recordAssessmentTransferConsent('uidA', { storage: mem, granted: true, policyVersion: '2026-12-07-v1' });
  const okRes = progressMigration.migrateGuestAssessmentDataIfPermitted('uidA', {
    storage: mem,
    transferConfig: { assessmentTransferEnabled: true, approvedPolicyVersion: '2026-12-07-v1' }
  });
  assert.strictEqual(okRes.transferred, true);
  assert.deepStrictEqual(okRes.instrumentsMerged, ['ukulele']);
  const destState = store.loadInstrumentAssessmentState({ storage: mem, scopeId: 'uidA', instrumentId: 'ukulele' });
  assert.strictEqual(destState.placement.placementStatus, 'provisional'); // Never upgraded to supported!

  // 5. Revoked consent fails closed & Account B remains isolated
  policyConsent.revokeAssessmentTransferConsent('uidA', { storage: mem });
  const blocked4 = progressMigration.migrateGuestAssessmentDataIfPermitted('uidA', {
    storage: mem,
    transferConfig: { assessmentTransferEnabled: true, approvedPolicyVersion: '2026-12-07-v1' }
  });
  assert.strictEqual(blocked4.transferred, false);
  assert.strictEqual(blocked4.reason, 'consent_declined_or_revoked');
  const acctB = store.loadInstrumentAssessmentState({ storage: mem, scopeId: 'uidB', instrumentId: 'ukulele' });
  assert.strictEqual(acctB.placement, null);
});

// ============================================================================
// 6. ACCOUNT DELETION & DATA ERASURE (Addendum §7 Items 1–17)
// ============================================================================
test('DEL-01..17: Two-step confirmation, re-auth, CSRF, partial failure retry, billing mock, isolation & fresh start', async () => {
  accountDeletion.resetSessionDeletionRegistryForTest();
  const mem = createMemoryStorage();
  mem.setItem('qcoach_u_uidA_assessment_v1', JSON.stringify({ schemaVersion: 1, placement: { startingGrade: 3 } }));
  mem.setItem('qcoach_acct_uidA_policy_acceptance_v1', JSON.stringify({ userId: 'uidA' }));
  mem.setItem('qcoach_u_uidB_assessment_v1', JSON.stringify({ schemaVersion: 1, placement: { startingGrade: 5 } }));
  mem.setItem('qcoach_u_guest_assessment_v1', JSON.stringify({ schemaVersion: 1, placement: { startingGrade: 1 } }));

  // 1. Settings discoverability & accessibility metadata
  const vm = secondaryScreens.buildAccountDeletionSettingsViewModel({ user: { id: 'uidA' } });
  assert.strictEqual(vm.visible, true);
  assert.strictEqual(vm.actionLabel, 'Delete account');
  assert.strictEqual(vm.cancelLabel, 'Cancel / Keep my account');
  assert.strictEqual(vm.destructivePreselected, false);
  assert.strictEqual(vm.requiresTwoConfirmations, true);
  assert.strictEqual(accountDeletion.DATA_DELETION_INVENTORY.length, 11);

  let fakeNow = 1700000000000;
  const ctrl = accountDeletion.createAccountDeletionController({ storage: mem, nowMs: () => fakeNow, rateLimitMs: 0 });

  // 2. Unauthenticated blocked
  assert.strictEqual(ctrl.openDeletionFlow({ user: null }).code, 'AUTH_REQUIRED');

  // 3. Open Step 1 -> Cancel preserves account
  const s1 = ctrl.openDeletionFlow({ user: { id: 'uidA' } });
  assert.strictEqual(s1.ok, true);
  assert.strictEqual(ctrl.cancelDeletion().preservedAccount, true);
  assert.ok(mem.getItem('qcoach_u_uidA_assessment_v1'));

  // 4. Open Step 1 -> Cross-account & CSRF rejected -> Confirm Step 1
  const s1b = ctrl.openDeletionFlow({ user: { id: 'uidA' }, deletionRequestId: 'req_del_1' });
  assert.strictEqual(ctrl.confirmFirstStep({ user: { id: 'uidB' }, csrfToken: s1b.csrfToken, explicitContinue: true }).code, 'CROSS_ACCOUNT_MISMATCH');
  assert.strictEqual(ctrl.confirmFirstStep({ user: { id: 'uidA' }, csrfToken: 'wrong', explicitContinue: true }).code, 'CSRF_INVALID');
  assert.strictEqual(ctrl.confirmFirstStep({ user: { id: 'uidA' }, csrfToken: s1b.csrfToken, explicitContinue: false }).code, 'EXPLICIT_CONFIRMATION_REQUIRED');
  const s2 = ctrl.confirmFirstStep({ user: { id: 'uidA' }, csrfToken: s1b.csrfToken, explicitContinue: true });
  assert.strictEqual(s2.ok, true);

  // 5. Stale re-authentication rejected
  const staleReauth = await ctrl.executeFinalDeletion({
    user: { id: 'uidA' }, csrfToken: s1b.csrfToken, explicitPermanentDelete: true,
    reauthenticatedAtMs: fakeNow - (10 * 60 * 1000),
    serverDeleteExecutor: async () => ({ ok: true })
  });
  assert.strictEqual(staleReauth.ok, false);
  assert.strictEqual(staleReauth.code, 'REAUTH_REQUIRED');

  // 6. Partial subsystem failure reports FAILED_RETRYABLE (never false success)
  const partialFail = await ctrl.executeFinalDeletion({
    user: { id: 'uidA' }, csrfToken: s1b.csrfToken, explicitPermanentDelete: true,
    reauthenticatedAtMs: fakeNow - 1000,
    serverDeleteExecutor: async () => ({ ok: false, failedSubsystems: ['analytics_events'] })
  });
  assert.strictEqual(partialFail.ok, false);
  assert.strictEqual(partialFail.state, 'failed_retryable');
  assert.ok(mem.getItem('qcoach_u_uidA_assessment_v1')); // Local not wiped prematurely

  // 7. Retry succeeds -> purges uidA only, revokes session, billing disabled_mock = not_applicable, idempotent replay
  let sessionRevokedFor = null;
  const done = await ctrl.executeFinalDeletion({
    user: { id: 'uidA' }, csrfToken: s1b.csrfToken, explicitPermanentDelete: true,
    reauthenticatedAtMs: fakeNow - 1000,
    onRevokeSession: async (uid) => { sessionRevokedFor = uid; },
    serverDeleteExecutor: async () => ({ ok: true, status: 'completed' })
  });
  assert.strictEqual(done.ok, true);
  assert.strictEqual(done.state, 'completed');
  assert.strictEqual(done.sessionRevoked, true);
  assert.strictEqual(sessionRevokedFor, 'uidA');
  assert.strictEqual(done.billingOutcome.status, 'not_applicable_billing_disabled');
  assert.strictEqual(done.billingOutcome.automaticRefund, false);
  assert.strictEqual(mem.getItem('qcoach_u_uidA_assessment_v1'), null);
  assert.strictEqual(mem.getItem('qcoach_acct_uidA_policy_acceptance_v1'), null);
  // Account B and Guest untouched!
  assert.ok(mem.getItem('qcoach_u_uidB_assessment_v1'));
  assert.ok(mem.getItem('qcoach_u_guest_assessment_v1'));

  // 8. Idempotent duplicate replay
  const replay = await ctrl.executeFinalDeletion({
    user: { id: 'uidA' }, csrfToken: s1b.csrfToken, deletionRequestId: 'req_del_1', explicitPermanentDelete: true, reauthenticatedAtMs: fakeNow - 1000
  });
  assert.strictEqual(replay.ok, true);
  assert.strictEqual(replay.idempotentReplay, true);

  // 9. Deleted account blocked from guest migration re-population
  const blockedMig = progressMigration.migrateGuestAssessmentDataIfPermitted('uidA', {
    storage: mem, transferConfig: { assessmentTransferEnabled: true, approvedPolicyVersion: '2026-12-07-v1' }
  });
  assert.strictEqual(blockedMig.transferred, false);
  assert.strictEqual(blockedMig.reason, 'target_account_deleted');
});
