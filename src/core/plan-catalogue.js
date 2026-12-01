/**
 * QCoach Studio — Versioned Plan Catalogue Module (M2 Work Package D)
 *
 * Separates plan catalogue presentation from billing execution and entitlement decisions.
 *
 * Governance invariants:
 * - Prices are represented strictly in integer minor units (never floating-point currency).
 * - Only the safe Free plan is active and visible.
 * - 'pro' exists strictly as an unconfigured, disabled technical placeholder pending
 *   explicit owner commercial decisions (M2_OWNER_DECISIONS_REQUIRED.md).
 * - Never invent prices, discount claims, trial lengths, savings badges, or payment logos.
 * - Displaying a plan in UI NEVER activates or grants any entitlement.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const CATALOGUE_VERSION = '2026-12-01.v1';

  const FREE_CORE_ENTITLEMENTS = Object.freeze([
    'core.six_instruments',
    'core.guided_path',
    'core.songbook_public',
    'core.tuner',
    'core.offline_pwa',
    'core.account_sync'
  ]);

  const DEFAULT_PLANS = Object.freeze([
    Object.freeze({
      id: 'free',
      displayName: 'QCoach Free',
      description: 'Guest-first music learning across all six instruments (Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium), guided paths, public-domain songbook, tuner, offline PWA support, and optional account sync.',
      active: true,
      visible: true,
      checkoutEnabled: false,
      commercialStatus: 'active_free',
      billingInterval: 'none',
      currency: 'INR',
      priceMinorUnits: 0,
      entitlements: FREE_CORE_ENTITLEMENTS,
      effectiveFrom: '2026-12-01',
      effectiveTo: null,
      catalogueVersion: CATALOGUE_VERSION
    }),
    Object.freeze({
      id: 'pro',
      displayName: 'Paid Plan (Not Yet Configured)',
      description: 'Paid plans, benefits, pricing, and billing terms have not been finalised or enabled yet.',
      active: false,
      visible: false,
      checkoutEnabled: false,
      commercialStatus: 'unconfigured_pending_owner_approval',
      billingInterval: null,
      currency: null,
      priceMinorUnits: null,
      entitlements: Object.freeze([]),
      effectiveFrom: null,
      effectiveTo: null,
      catalogueVersion: CATALOGUE_VERSION
    })
  ]);

  function getCatalogue(overridePlans) {
    const plans = Array.isArray(overridePlans) ? overridePlans : DEFAULT_PLANS;
    return {
      catalogueVersion: CATALOGUE_VERSION,
      paidCheckoutConfigured: false,
      plans: plans.map((p) => Object.assign({}, p, {
        entitlements: Array.isArray(p.entitlements) ? [...p.entitlements] : []
      }))
    };
  }

  function getVisiblePlans(overridePlans) {
    return getCatalogue(overridePlans).plans.filter((p) => p.active === true && p.visible === true);
  }

  function getPlanById(planId, overridePlans) {
    if (typeof planId !== 'string' || !planId.trim()) return null;
    const id = planId.trim().toLowerCase();
    return getCatalogue(overridePlans).plans.find((p) => p.id === id) || null;
  }

  function isPaidCheckoutConfigured() {
    return false;
  }

  function formatMinorUnits(priceMinorUnits, currency) {
    if (priceMinorUnits === null || priceMinorUnits === undefined) return 'Not configured';
    if (!Number.isInteger(priceMinorUnits) || priceMinorUnits < 0) return 'Invalid price';
    if (priceMinorUnits === 0) return 'Free';
    const major = (priceMinorUnits / 100).toFixed(2);
    return `${currency || 'INR'} ${major}`;
  }

  function getPublicStatusNotice() {
    return 'QCoach Free is active across all six instruments. Paid plans and checkout are not yet configured or enabled.';
  }

  const planCatalogueModule = Object.freeze({
    CATALOGUE_VERSION,
    FREE_CORE_ENTITLEMENTS,
    DEFAULT_PLANS,
    getCatalogue,
    getVisiblePlans,
    getPlanById,
    isPaidCheckoutConfigured,
    formatMinorUnits,
    getPublicStatusNotice
  });

  QCoach.planCatalogue = planCatalogueModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = planCatalogueModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
