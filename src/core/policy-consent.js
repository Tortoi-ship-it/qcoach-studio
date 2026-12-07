/**
 * QCoach Studio — QCOACH-CORE-001 Phase 1 Versioned Policy Acceptance &
 * Purpose-Specific Guest Assessment Transfer Consent (Fail-Closed + Verified Persistence)
 *
 * Governance invariants:
 * - Policy text & versions remain DRAFT_PENDING_COUNSEL_AND_PRIVACY_REVIEW until formally approved.
 * - Guest-to-account assessment_v1 / transfer_v1 transfer is DISABLED by default.
 * - Accepting Terms of Service alone NEVER grants purpose-specific assessment transfer consent.
 * - Every write verifies storage availability, catches quota/write exceptions, and performs
 *   mandatory read-back verification before returning { ok: true }.
 * - Local storage records are explicitly tagged `auditDurability: 'local_device_only_not_server_audit'`
 *   and are NEVER represented as a durable server audit trail.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const POLICY_APPROVAL_STATUS = 'DRAFT_PENDING_COUNSEL_AND_PRIVACY_REVIEW';
  const AUDIT_DURABILITY_LOCAL = 'local_device_only_not_server_audit';
  const POLICY_VERSIONS = Object.freeze({
    terms: '2026-12-07-draft',
    privacy: '2026-12-07-draft',
    assessmentTransfer: '2026-12-07-draft'
  });

  const DEFAULT_TRANSFER_CONFIG = Object.freeze({
    assessmentTransferEnabled: false,
    approvedPolicyVersion: null
  });

  function getStore(override) {
    if (override !== undefined) return override;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (_) {}
    return null;
  }

  function getAcceptanceKey(userId) {
    return `qcoach_acct_${String(userId || 'guest')}_policy_acceptance_v1`;
  }

  function getTransferConsentKey(userId) {
    return `qcoach_acct_${String(userId || 'guest')}_assessment_transfer_consent_v1`;
  }

  function readJson(store, key) {
    if (!store || typeof store.getItem !== 'function') return null;
    try {
      const raw = store.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  /**
   * Truthful persistence writer with exception classification and mandatory read-back check.
   */
  function writeJsonVerified(store, key, value, verifyFn) {
    if (!store || typeof store.setItem !== 'function' || typeof store.getItem !== 'function') {
      return { ok: false, reason: 'storage_unavailable' };
    }
    let serialized = '';
    try {
      serialized = JSON.stringify(value);
    } catch (_) {
      return { ok: false, reason: 'serialization_failed' };
    }
    try {
      store.setItem(key, serialized);
    } catch (err) {
      const name = err && err.name ? String(err.name) : '';
      const msg = err && err.message ? String(err.message) : '';
      const isQuota = name === 'QuotaExceededError' || /quota/i.test(msg);
      return { ok: false, reason: isQuota ? 'storage_quota_exceeded' : 'storage_write_failed' };
    }
    let readRaw = null;
    try {
      readRaw = store.getItem(key);
    } catch (_) {
      return { ok: false, reason: 'storage_readback_failed' };
    }
    if (typeof readRaw !== 'string' || !readRaw) {
      return { ok: false, reason: 'storage_readback_missing' };
    }
    let parsed = null;
    try {
      parsed = JSON.parse(readRaw);
    } catch (_) {
      return { ok: false, reason: 'storage_readback_malformed' };
    }
    if (typeof verifyFn === 'function' && !verifyFn(parsed, value)) {
      return { ok: false, reason: 'storage_readback_mismatch' };
    }
    return { ok: true, persisted: parsed };
  }

  function recordPolicyAcceptance(userId, params) {
    const uid = typeof userId === 'string' && userId.trim() ? userId.trim() : null;
    if (!uid || uid === 'guest') return { ok: false, reason: 'authenticated_user_required' };
    const p = params || {};
    const store = getStore(p.storage);
    const nowIso = p.nowIso || new Date().toISOString();
    const record = {
      schemaVersion: 1,
      userId: uid,
      termsVersion: String(p.termsVersion || POLICY_VERSIONS.terms),
      privacyVersion: String(p.privacyVersion || POLICY_VERSIONS.privacy),
      acceptedAt: nowIso,
      approvalStatus: p.approvalStatus || POLICY_APPROVAL_STATUS,
      auditDurability: AUDIT_DURABILITY_LOCAL,
      grantsAssessmentTransferConsent: false // Hard invariant: Terms != transfer consent
    };
    const res = writeJsonVerified(store, getAcceptanceKey(uid), record, (got, exp) => (
      Boolean(got && got.userId === exp.userId && got.termsVersion === exp.termsVersion &&
        got.privacyVersion === exp.privacyVersion && got.acceptedAt === exp.acceptedAt &&
        got.grantsAssessmentTransferConsent === false)
    ));
    if (!res.ok) return { ok: false, reason: res.reason };
    return { ok: true, record: res.persisted };
  }

  function getPolicyAcceptance(userId, opts) {
    const uid = typeof userId === 'string' && userId.trim() ? userId.trim() : null;
    if (!uid || uid === 'guest') return null;
    const rec = readJson(getStore(opts && opts.storage), getAcceptanceKey(uid));
    if (!rec || rec.userId !== uid) return null;
    return rec;
  }

  function recordAssessmentTransferConsent(userId, params) {
    const uid = typeof userId === 'string' && userId.trim() ? userId.trim() : null;
    if (!uid || uid === 'guest') return { ok: false, reason: 'authenticated_user_required' };
    const p = params || {};
    const store = getStore(p.storage);
    const nowIso = p.nowIso || new Date().toISOString();
    const granted = p.granted === true;
    const record = {
      schemaVersion: 1,
      userId: uid,
      scope: 'guest_to_account_assessment_v1_and_transfer_v1',
      policyVersion: String(p.policyVersion || POLICY_VERSIONS.assessmentTransfer),
      granted,
      recordedAt: nowIso,
      revokedAt: granted ? null : nowIso,
      auditDurability: AUDIT_DURABILITY_LOCAL
    };
    const res = writeJsonVerified(store, getTransferConsentKey(uid), record, (got, exp) => (
      Boolean(got && got.userId === exp.userId && got.policyVersion === exp.policyVersion &&
        got.granted === exp.granted && got.recordedAt === exp.recordedAt &&
        got.revokedAt === exp.revokedAt)
    ));
    if (!res.ok) return { ok: false, reason: res.reason };
    return { ok: true, record: res.persisted };
  }

  function revokeAssessmentTransferConsent(userId, opts) {
    const uid = typeof userId === 'string' && userId.trim() ? userId.trim() : null;
    if (!uid || uid === 'guest') return { ok: false, reason: 'authenticated_user_required' };
    const o = opts || {};
    const store = getStore(o.storage);
    const nowIso = o.nowIso || new Date().toISOString();
    const prev = readJson(store, getTransferConsentKey(uid));
    const record = Object.assign({}, prev || {
      schemaVersion: 1,
      userId: uid,
      scope: 'guest_to_account_assessment_v1_and_transfer_v1',
      policyVersion: POLICY_VERSIONS.assessmentTransfer
    }, {
      userId: uid,
      granted: false,
      revokedAt: nowIso,
      auditDurability: AUDIT_DURABILITY_LOCAL
    });
    const res = writeJsonVerified(store, getTransferConsentKey(uid), record, (got, exp) => (
      Boolean(got && got.userId === exp.userId && got.granted === false && got.revokedAt === exp.revokedAt)
    ));
    if (!res.ok) return { ok: false, reason: res.reason };
    return { ok: true, record: res.persisted };
  }

  function getAssessmentTransferConsent(userId, opts) {
    const uid = typeof userId === 'string' && userId.trim() ? userId.trim() : null;
    if (!uid || uid === 'guest') return null;
    const rec = readJson(getStore(opts && opts.storage), getTransferConsentKey(uid));
    if (!rec || rec.userId !== uid) return null;
    return rec;
  }

  function isAssessmentTransferPermitted(userId, opts) {
    const o = opts || {};
    const cfg = Object.assign({}, DEFAULT_TRANSFER_CONFIG, o.transferConfig || {});
    if (cfg.assessmentTransferEnabled !== true) {
      return { permitted: false, reason: 'transfer_disabled_by_default_config' };
    }
    if (typeof cfg.approvedPolicyVersion !== 'string' || !cfg.approvedPolicyVersion.trim()) {
      return { permitted: false, reason: 'missing_approved_policy_version' };
    }
    const uid = typeof userId === 'string' && userId.trim() ? userId.trim() : null;
    if (!uid || uid === 'guest') {
      return { permitted: false, reason: 'authenticated_user_required' };
    }
    const consent = getAssessmentTransferConsent(uid, o);
    if (!consent) {
      return { permitted: false, reason: 'consent_absent' };
    }
    if (consent.userId !== uid) {
      return { permitted: false, reason: 'consent_user_mismatch' };
    }
    if (consent.granted !== true || consent.revokedAt) {
      return { permitted: false, reason: 'consent_declined_or_revoked' };
    }
    if (consent.policyVersion !== cfg.approvedPolicyVersion.trim()) {
      return { permitted: false, reason: 'consent_policy_version_stale' };
    }
    return { permitted: true, reason: 'approved_and_consented', consent };
  }

  const policyConsentModule = Object.freeze({
    POLICY_APPROVAL_STATUS,
    AUDIT_DURABILITY_LOCAL,
    POLICY_VERSIONS,
    DEFAULT_TRANSFER_CONFIG,
    getAcceptanceKey,
    getTransferConsentKey,
    recordPolicyAcceptance,
    getPolicyAcceptance,
    recordAssessmentTransferConsent,
    revokeAssessmentTransferConsent,
    getAssessmentTransferConsent,
    isAssessmentTransferPermitted
  });

  QCoach.policyConsent = policyConsentModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = policyConsentModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
