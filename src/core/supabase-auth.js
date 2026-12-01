/**
 * QCoach Studio — Supabase Authentication & Fail-Closed Admin Guard (M1.2 / M0 Preservation)
 * Preserves all live M0 security guarantees:
 * - Admin role is held strictly in volatile memory (never trusted from localStorage).
 * - Requires authenticated user ID match + online state + backend-confirmed 'admin' role.
 * - Fails closed on offline, sign-out, account switch, or missing role.
 * - Never embeds or requests service_role keys.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  let verifiedRole = null;
  let verifiedRoleUserId = null;
  let activeCloudUser = null;

  function getConfig() {
    if (QCoach.config) return QCoach.config;
    if (typeof require === 'function') return require('./config.js');
    return {};
  }

  function resetVerifiedAdminState() {
    verifiedRole = null;
    verifiedRoleUserId = null;
  }

  function setVerifiedCloudRole(role, userId) {
    if (role && userId && (role === 'admin' || role === 'user')) {
      verifiedRole = role;
      verifiedRoleUserId = String(userId);
    } else {
      resetVerifiedAdminState();
    }
  }

  function getVerifiedRoleSnapshot() {
    return { role: verifiedRole, userId: verifiedRoleUserId };
  }

  function setActiveCloudUser(user) {
    const prevId = activeCloudUser && activeCloudUser.id ? String(activeCloudUser.id) : null;
    const nextId = user && user.id ? String(user.id) : null;
    if (prevId !== nextId) {
      resetVerifiedAdminState();
    }
    activeCloudUser = user || null;
  }

  function getActiveCloudUser() {
    return activeCloudUser;
  }

  function isCurrentUserAdmin(opts) {
    const options = opts || {};
    const nav = options.navigator || (typeof navigator !== 'undefined' ? navigator : { onLine: true });
    if (nav && nav.onLine === false) return false;
    const u = options.user !== undefined
      ? options.user
      : (activeCloudUser || (typeof root.qcoachCloudUser !== 'undefined' ? root.qcoachCloudUser : null));
    if (!u || !u.id) return false;
    const roleToCheck = options.verifiedRole !== undefined ? options.verifiedRole : verifiedRole;
    const uidToCheck = options.verifiedRoleUserId !== undefined ? options.verifiedRoleUserId : verifiedRoleUserId;
    return roleToCheck === 'admin' && String(uidToCheck) === String(u.id);
  }

  function getSavedSupabaseConfig(storageOverride) {
    const cfg = getConfig();
    const defaults = cfg.SUPABASE_PUBLIC_DEFAULTS || {
      url: 'https://ismsbmehuzzgypdovawu.supabase.co',
      publishableKey: 'sb_publishable_q60o_c6oD5fN7u70bB1oBQ_2a3V8r8u'
    };
    const key = (cfg.STORAGE_KEYS && cfg.STORAGE_KEYS.supabaseConfig) || 'qcoach_supabase_config_v1';
    const store = storageOverride || (typeof localStorage !== 'undefined' ? localStorage : null);
    try {
      const saved = store ? JSON.parse(store.getItem(key) || 'null') : null;
      if (saved && saved.url && saved.anonKey) {
        // Security guard: never accept a service_role key in browser config
        if (/sb_secret_/i.test(String(saved.anonKey))) {
          return { url: defaults.url, anonKey: defaults.publishableKey };
        }
        return { url: saved.url, anonKey: saved.anonKey };
      }
    } catch (e) {}
    return { url: defaults.url, anonKey: defaults.publishableKey };
  }

  const authModule = Object.freeze({
    resetVerifiedAdminState,
    setVerifiedCloudRole,
    getVerifiedRoleSnapshot,
    setActiveCloudUser,
    getActiveCloudUser,
    isCurrentUserAdmin,
    getSavedSupabaseConfig
  });

  QCoach.auth = authModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = authModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
