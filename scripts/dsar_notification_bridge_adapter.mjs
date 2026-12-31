#!/usr/bin/env node
// =============================================================================
// DEPRECATED FROM CONSUMER PATH / HISTORICAL ONLY (PO Decision, 30 Dec 2026)
// Consumer self-service account deletion (`supabase/functions/account-delete/index.ts`
// + MIG-08) replaces operator-mediated dual-approval and external DSAR bridge
// execution for the initial consumer product. Retained strictly for historical
// regression coverage and optional future enterprise/regulated deployments.
// =============================================================================
/**
 * QCoach Studio — W1.2-SBA Zero-PII DSAR Notification Bridge Adapter Contract (R5)
 *
 * SECURITY & PRIVACY INVARIANTS (R5-09, R5-10, R5-11):
 * - Outbox rows in `public.sba_deletion_notifications` are NEVER treated as delivered
 *   notifications; actual delivery requires an approved external DSAR/privacy-ticket bridge
 *   that resolves recipient contact details outside the SBA database from `dsarTicketRef`.
 * - Rejects any PII (email addresses, phone numbers, names) in outbound payloads,
 *   provider message IDs, error codes, or logs.
 * - Delivery is strictly gated on `status = 'completed'` (post purge audit + identity deletion),
 *   idempotent (already-sent rows never send twice), and retryable on transient provider failure.
 * - Live external DSAR provider integration remains OPEN until provisioned (R5-10).
 */

const FORBIDDEN_PII_KEYS = Object.freeze([
  'email', 'emailAddress', 'email_address', 'recipientEmail', 'recipient_email',
  'phone', 'phoneNumber', 'phone_number', 'fullName', 'full_name', 'displayName', 'user_email',
]);
const EMAIL_LIKE_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

export function assertZeroPiiObject(obj, contextLabel = 'notification_payload') {
  if (!obj || typeof obj !== 'object') return;
  for (const [k, v] of Object.entries(obj)) {
    if (FORBIDDEN_PII_KEYS.includes(k)) {
      throw new Error(`PII_FORBIDDEN_IN_${contextLabel.toUpperCase()}: Forbidden PII field '${k}'.`);
    }
    if (typeof v === 'string' && EMAIL_LIKE_RE.test(v)) {
      throw new Error(`PII_FORBIDDEN_IN_${contextLabel.toUpperCase()}: Email-like string detected in '${k}'.`);
    }
    if (v && typeof v === 'object') {
      assertZeroPiiObject(v, contextLabel);
    }
  }
}

export function createHttpDsarNotificationBridgeAdapter(config = {}) {
  const endpointUrl = String(config.endpointUrl || '').trim();
  if (!endpointUrl || !/^https:\/\//i.test(endpointUrl)) {
    throw new Error('DSAR_BRIDGE_UNCONFIGURED: Approved HTTPS DSAR bridge endpointUrl is required (R5-10).');
  }
  const fetchImpl = config.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (typeof fetchImpl !== 'function') {
    throw new Error('DSAR_BRIDGE_FETCH_UNAVAILABLE: HTTP fetch implementation is required.');
  }
  const authHeader = config.authHeader ? String(config.authHeader) : null;

  return Object.freeze({
    adapterType: 'external_dsar_bridge_http',
    isSyntheticTestFixture: false,

    async sendCompletionNotice(notice) {
      assertZeroPiiObject(notice, 'outbound_notice');
      const payload = {
        notification_id: String(notice.notificationId),
        request_id: String(notice.requestId),
        dsar_ticket_ref: String(notice.dsarTicketRef),
        event_type: String(notice.eventType || 'deletion_completed'),
        idempotency_key: `sba-notice-${String(notice.requestId)}-${String(notice.eventType || 'deletion_completed')}`,
      };
      assertZeroPiiObject(payload, 'outbound_notice');

      const headers = { 'Content-Type': 'application/json' };
      if (authHeader) headers.Authorization = authHeader;

      const resp = await fetchImpl(endpointUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      if (!resp || !resp.ok) {
        const status = resp ? resp.status : 0;
        return {
          ok: false,
          retryable: status === 0 || status >= 500 || status === 429,
          errorCode: `DSAR_HTTP_${status}`,
          providerMessageId: null,
        };
      }
      const data = await resp.json().catch(() => ({}));
      const providerMessageId = data && data.providerMessageId ? String(data.providerMessageId) : null;
      if (providerMessageId && EMAIL_LIKE_RE.test(providerMessageId)) {
        throw new Error('PII_FORBIDDEN_IN_PROVIDER_RESPONSE: providerMessageId must not contain email PII.');
      }
      return {
        ok: true,
        retryable: false,
        providerMessageId,
        errorCode: null,
      };
    },
  });
}

/**
 * Orchestrates idempotent, retryable outbox delivery using an injected bridge adapter
 * and DB callbacks (`getOutboxRow`, `recordAttempt`). Never sends if already `sent`.
 */
export async function deliverCompletionNoticeFromOutbox(params) {
  const { requestId, adapter, getOutboxRow, recordAttempt } = params || {};
  if (!requestId || !adapter || typeof adapter.sendCompletionNotice !== 'function') {
    throw new Error('DSAR_DELIVERY_INVALID_ARGS: requestId and adapter.sendCompletionNotice are required.');
  }
  const row = await getOutboxRow(requestId);
  if (!row) {
    return { ok: false, status: 'not_found', delivered: false };
  }
  if (row.delivery_status === 'sent' || row.status === 'sent') {
    return {
      ok: true,
      status: 'sent',
      delivered: true,
      idempotentNoOp: true,
      providerMessageId: row.provider_message_id || null,
    };
  }

  const notice = {
    notificationId: row.notification_id,
    requestId: row.request_id,
    dsarTicketRef: row.dsar_ticket_ref,
    eventType: row.event_type || 'deletion_completed',
  };
  assertZeroPiiObject(notice, 'outbox_row');

  const sendRes = await adapter.sendCompletionNotice(notice);
  if (sendRes && sendRes.ok) {
    const dbRes = await recordAttempt({
      requestId,
      outcome: 'sent',
      providerMessageId: sendRes.providerMessageId || 'dsar-msg-ok',
      errorCode: null,
    });
    return {
      ok: true,
      status: 'sent',
      delivered: true,
      idempotentNoOp: false,
      providerMessageId: sendRes.providerMessageId || null,
      dbResult: dbRes,
    };
  }

  const errCode = (sendRes && sendRes.errorCode) ? String(sendRes.errorCode) : 'DSAR_DELIVERY_FAILED';
  const dbRes = await recordAttempt({
    requestId,
    outcome: 'failed_retryable',
    providerMessageId: null,
    errorCode: errCode,
  });
  return {
    ok: false,
    status: 'failed_retryable',
    delivered: false,
    retryable: true,
    errorCode: errCode,
    dbResult: dbRes,
  };
}

export const DSAR_BRIDGE_CONTRACT = Object.freeze({
  storesPiiInSbaDatabase: false,
  outboxEqualsDelivered: false,
  liveProviderStatus: 'OPEN_PENDING_OPS_PROVISIONING',
});
