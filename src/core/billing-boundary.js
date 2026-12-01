/**
 * QCoach Studio — Provider-Neutral Billing Boundary (M2 Work Package F)
 *
 * Governance invariants:
 * - No real payment provider has been selected or approved by the owner.
 * - Real checkout, webhook processing, and payment collection are DISABLED.
 * - The default mock adapter CANNOT create real charges, CANNOT persist production
 *   entitlements, and contains NO fake success path that grants paid access.
 * - Separates 4 operations:
 *   1. createCheckoutSession
 *   2. verifyWebhookSignature
 *   3. getSubscriptionStatus
 *   4. cancelSubscription
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const REQUIRED_ADAPTER_METHODS = Object.freeze([
    'createCheckoutSession',
    'verifyWebhookSignature',
    'getSubscriptionStatus',
    'cancelSubscription'
  ]);

  function createDisabledMockBillingAdapter() {
    return Object.freeze({
      providerId: 'disabled_mock',
      mode: 'disabled_mock',
      liveChargesAllowed: false,
      checkoutEnabled: false,

      async createCheckoutSession(params) {
        return {
          ok: false,
          code: 'BILLING_DISABLED',
          providerId: 'disabled_mock',
          chargeable: false,
          grantsEntitlement: false,
          requestedPlanId: (params && params.planId) || null,
          message: 'Paid checkout is disabled pending owner commercial, pricing, and payment-provider approval.'
        };
      },

      async verifyWebhookSignature() {
        return {
          ok: false,
          verified: false,
          code: 'WEBHOOK_DISABLED',
          providerId: 'disabled_mock',
          message: 'Webhook signature verification is disabled until a payment provider is approved and configured server-side.'
        };
      },

      async getSubscriptionStatus() {
        return {
          ok: false,
          code: 'BILLING_DISABLED',
          providerId: 'disabled_mock',
          status: 'none',
          message: 'No live billing provider is configured.'
        };
      },

      async cancelSubscription() {
        return {
          ok: false,
          code: 'BILLING_DISABLED',
          providerId: 'disabled_mock',
          canceled: false,
          message: 'Subscription cancellation is unavailable while billing is disabled.'
        };
      }
    });
  }

  function validateBillingAdapter(adapter) {
    const errors = [];
    if (!adapter || typeof adapter !== 'object') {
      return { valid: false, errors: ['Billing adapter must be an object'] };
    }
    if (typeof adapter.providerId !== 'string' || !adapter.providerId.trim()) {
      errors.push('Billing adapter missing providerId');
    }
    for (const m of REQUIRED_ADAPTER_METHODS) {
      if (typeof adapter[m] !== 'function') {
        errors.push(`Billing adapter missing required method: ${m}`);
      }
    }
    return { valid: errors.length === 0, errors };
  }

  function getBillingProvider(config) {
    const cfg = config || {};
    // Fail-closed: live billing cannot be enabled from browser config in M2
    if (cfg.liveBillingRequested === true) {
      return createDisabledMockBillingAdapter();
    }
    return createDisabledMockBillingAdapter();
  }

  const billingBoundaryModule = Object.freeze({
    REQUIRED_ADAPTER_METHODS,
    createDisabledMockBillingAdapter,
    validateBillingAdapter,
    getBillingProvider
  });

  QCoach.billingBoundary = billingBoundaryModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = billingBoundaryModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
