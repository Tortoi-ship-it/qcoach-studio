#!/usr/bin/env node
/**
 * QCoach Studio — W1.2-SBA SYNTHETIC TEST-ONLY Fake DSAR Notification Bridge (R5)
 *
 * WARNING — TEST INFRASTRUCTURE ONLY (NOT A PRODUCTION DSAR EMAIL BRIDGE):
 * - Deterministic local test fixture for testing delivery success, transient failure
 *   followed by retry, duplicate suppression, and zero-PII payload enforcement.
 * - Fails closed in production/staging environments or without explicit test opt-in.
 */

import { assertZeroPiiObject } from '../../scripts/dsar_notification_bridge_adapter.mjs';

export function assertFakeDsarBridgeAllowed() {
  const nodeEnv = String(process.env.NODE_ENV || '').toLowerCase();
  const qcoachEnv = String(process.env.QCOACH_ENV || '').toLowerCase();
  if (nodeEnv === 'production' || qcoachEnv === 'production' || qcoachEnv === 'staging') {
    throw new Error('TEST_FIXTURE_FORBIDDEN_IN_PRODUCTION: Fake DSAR bridge cannot load in production/staging.');
  }
  if (process.env.QCOACH_ALLOW_FAKE_DSAR_BRIDGE !== '1') {
    throw new Error('TEST_FIXTURE_OPT_IN_REQUIRED: Set QCOACH_ALLOW_FAKE_DSAR_BRIDGE=1 in local test harness only.');
  }
}

export function createFakeDsarNotificationBridge(options = {}) {
  assertFakeDsarBridgeAllowed();
  let remainingFailures = Number(options.failFirstN || 0);
  const sentByRequestId = new Map();
  const deliveries = [];

  return Object.freeze({
    adapterType: 'synthetic_fake_dsar_bridge',
    isSyntheticTestFixture: true,
    deliveries,

    async sendCompletionNotice(notice) {
      assertFakeDsarBridgeAllowed();
      assertZeroPiiObject(notice, 'fake_bridge_notice');

      if (remainingFailures > 0) {
        remainingFailures -= 1;
        return {
          ok: false,
          retryable: true,
          errorCode: 'FAKE_DSAR_TRANSIENT_503',
          providerMessageId: null,
        };
      }

      const key = `${notice.requestId}:${notice.eventType || 'deletion_completed'}`;
      if (sentByRequestId.has(key)) {
        return {
          ok: true,
          retryable: false,
          duplicateSuppressed: true,
          providerMessageId: sentByRequestId.get(key),
          errorCode: null,
        };
      }

      const msgId = `fake-dsar-msg-${deliveries.length + 1}`;
      sentByRequestId.set(key, msgId);
      deliveries.push({
        providerMessageId: msgId,
        notificationId: notice.notificationId,
        requestId: notice.requestId,
        dsarTicketRef: notice.dsarTicketRef,
        eventType: notice.eventType || 'deletion_completed',
      });
      return {
        ok: true,
        retryable: false,
        duplicateSuppressed: false,
        providerMessageId: msgId,
        errorCode: null,
      };
    },
  });
}
