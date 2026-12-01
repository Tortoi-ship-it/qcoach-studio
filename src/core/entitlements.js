/**
 * QCoach Studio — Server-Authoritative Entitlement Service Client (M2 Work Package E)
 *
 * Security invariants:
 * - Default-deny for all non-free capabilities.
 * - Effective entitlement state is held STRICTLY in volatile memory; never read from
 *   localStorage, sessionStorage, URL query/hash params, profiles.learning_state, or
 *   any client-editable isPro flag.
 * - Fails closed on unauthenticated, offline, expired, canceled, missing, invalid,
 *   mismatched userId, or unavailable backend response.
 * - Client-side UI visibility is convenience only; real protected backend actions must
 *   enforce authorization server-side. Locally bundled static music packs are not
 *   cryptographically DRM-protected.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const FREE_CAPABILITIES = Object.freeze([
    'core.six_instruments',
    'core.guided_path',
    'core.songbook_public',
    'core.tuner',
    'core.offline_pwa',
    'core.account_sync'
  ]);

  const VALID_SERVER_STATUSES = Object.freeze(['active', 'inactive', 'expired', 'canceled', 'past_due', 'unavailable']);

  // Strictly volatile in-memory state — never hydrated from localStorage or URL params
  let verifiedSnapshot = null;

  function createFailClosedSnapshot(reason, userId) {
    return Object.freeze({
      source: 'fail_closed_default',
      userId: userId ? String(userId) : null,
      planId: 'free',
      status: 'inactive',
      capabilities: FREE_CAPABILITIES,
      evaluatedAt: new Date().toISOString(),
      expiresAt: null,
      failClosedReason: reason || 'unverified'
    });
  }

  function resetEntitlementState() {
    verifiedSnapshot = null;
  }

  function isIsoExpired(expiresAt, nowMs) {
    if (!expiresAt) return false;
    const parsed = Date.parse(expiresAt);
    if (Number.isNaN(parsed)) return true; // Fail closed on unparseable expiry
    const current = typeof nowMs === 'number' ? nowMs : Date.now();
    return parsed <= current;
  }

  function validateServerEntitlementPayload(payload, expectedUserId, nowMs) {
    if (!payload || typeof payload !== 'object') {
      return { ok: false, reason: 'invalid_payload' };
    }
    if (!expectedUserId || String(payload.userId || '') !== String(expectedUserId)) {
      return { ok: false, reason: 'user_id_mismatch' };
    }
    if (payload.source !== 'server') {
      return { ok: false, reason: 'untrusted_source' };
    }
    if (!VALID_SERVER_STATUSES.includes(payload.status)) {
      return { ok: false, reason: 'invalid_status' };
    }
    if (payload.status !== 'active') {
      return { ok: false, reason: `status_${payload.status}` };
    }
    if (payload.expiresAt && isIsoExpired(payload.expiresAt, nowMs)) {
      return { ok: false, reason: 'subscription_expired' };
    }
    if (!Array.isArray(payload.capabilities)) {
      return { ok: false, reason: 'invalid_capabilities' };
    }
    const cleanCaps = Array.from(new Set([
      ...FREE_CAPABILITIES,
      ...payload.capabilities.filter((c) => typeof c === 'string' && /^[a-z0-9_.-]+$/i.test(c))
    ]));
    return {
      ok: true,
      snapshot: Object.freeze({
        source: 'server',
        userId: String(expectedUserId),
        planId: typeof payload.planId === 'string' && payload.planId.trim() ? payload.planId.trim() : 'free',
        status: 'active',
        capabilities: Object.freeze(cleanCaps),
        evaluatedAt: typeof payload.evaluatedAt === 'string' ? payload.evaluatedAt : new Date().toISOString(),
        expiresAt: payload.expiresAt || null,
        failClosedReason: null
      })
    };
  }

  /**
   * Fetch and verify entitlements from the trusted backend (Supabase RPC get_my_entitlements
   * or Supabase Edge Function /functions/v1/entitlements). Never trusts client flags.
   */
  async function resolveEntitlementsFromServer(opts) {
    const options = opts || {};
    const user = options.user || null;
    const nav = options.navigator || (typeof navigator !== 'undefined' ? navigator : { onLine: true });
    const nowMs = typeof options.nowMs === 'number' ? options.nowMs : Date.now();

    if (!user || !user.id) {
      verifiedSnapshot = null;
      return createFailClosedSnapshot('unauthenticated', null);
    }

    if (nav && nav.onLine === false) {
      verifiedSnapshot = null;
      return createFailClosedSnapshot('offline', user.id);
    }

    if (typeof options.fetchRemote !== 'function') {
      verifiedSnapshot = null;
      return createFailClosedSnapshot('backend_unavailable', user.id);
    }

    try {
      const payload = await options.fetchRemote(user);
      const check = validateServerEntitlementPayload(payload, user.id, nowMs);
      if (!check.ok) {
        verifiedSnapshot = null;
        return createFailClosedSnapshot(check.reason, user.id);
      }
      verifiedSnapshot = check.snapshot;
      return verifiedSnapshot;
    } catch (e) {
      verifiedSnapshot = null;
      return createFailClosedSnapshot('backend_error', user.id);
    }
  }

  function getEffectiveEntitlements(opts) {
    const options = opts || {};
    const user = options.user || null;
    const nowMs = typeof options.nowMs === 'number' ? options.nowMs : Date.now();
    if (!user || !user.id) {
      return createFailClosedSnapshot('guest_free', null);
    }
    if (
      verifiedSnapshot &&
      verifiedSnapshot.source === 'server' &&
      verifiedSnapshot.status === 'active' &&
      verifiedSnapshot.userId === String(user.id) &&
      !isIsoExpired(verifiedSnapshot.expiresAt, nowMs)
    ) {
      return verifiedSnapshot;
    }
    return createFailClosedSnapshot('unverified_or_expired', user.id);
  }

  /**
   * Default-deny capability check.
   * Free core capabilities are available to guests and signed-in users.
   * Any non-free capability requires an active, unexpired, user-matched server snapshot.
   */
  function hasCapability(capabilityKey, opts) {
    if (typeof capabilityKey !== 'string' || !capabilityKey.trim()) return false;
    if (FREE_CAPABILITIES.includes(capabilityKey)) return true;

    const options = opts || {};
    const nav = options.navigator || (typeof navigator !== 'undefined' ? navigator : { onLine: true });
    if (nav && nav.onLine === false) return false;

    const snap = getEffectiveEntitlements(options);
    if (snap.source !== 'server' || snap.status !== 'active') return false;
    return snap.capabilities.includes(capabilityKey);
  }

  const entitlementsModule = Object.freeze({
    FREE_CAPABILITIES,
    VALID_SERVER_STATUSES,
    resetEntitlementState,
    validateServerEntitlementPayload,
    resolveEntitlementsFromServer,
    getEffectiveEntitlements,
    hasCapability
  });

  QCoach.entitlements = entitlementsModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = entitlementsModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
