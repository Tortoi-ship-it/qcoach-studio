#!/usr/bin/env node
/**
 * QCoach Studio — W1.2-SBA Provider-Neutral Operator Attestation Contract & Client (R5)
 *
 * SECURITY TRUST BOUNDARY (R5-01, R5-02, R5-03, R5-04):
 * - This module defines the production `OperatorAttestationProvider` client contract.
 * - It NEVER holds, accepts, or reads signing keys/HMAC secrets and NEVER mints assertions.
 * - Callers CANNOT supply or override `operatorId`, `operatorSubject`, `aal`, or `amr`.
 *   Those claims MUST be derived exclusively by the remote enterprise IdP / privileged
 *   bastion service from the operator's authenticated MFA session (`operatorIdpSessionToken`).
 * - Live enterprise IdP/bastion integration remains OPEN until provisioned and authorized
 *   by Product Owner / Platform Operations (R5-02).
 */

export const ATTESTATION_VERSION = 'v1';
export const DEFAULT_ISSUER = 'https://idp.qcoach.internal/bastion';
export const DEFAULT_AUDIENCE = 'qcoach-sba-privacy-purge';
export const MAX_TTL_SECONDS = 900;

const FORBIDDEN_CALLER_CLAIM_KEYS = Object.freeze([
  'operatorId', 'operator_id', 'operatorSubject', 'operator_subject',
  'aal', 'amr', 'subject', 'sub',
]);

const FORBIDDEN_SECRET_KEYS = Object.freeze([
  'signingSecret', 'hmacSecret', 'privateKey', 'mfaSecret', 'attestationSecret', 'secret',
]);

const REQUIRED_ATTESTATION_FIELDS = Object.freeze([
  'version', 'issuer', 'audience', 'environment', 'key_id', 'jti',
  'request_id', 'dsar_ticket_ref', 'operator_id', 'aal', 'amr',
  'issued_at', 'expires_at', 'signature',
]);

/**
 * Canonical UTC whole-second serializer (R4-15 / R5-04).
 * Identical to PostgreSQL `to_char(date_trunc('second', p_ts at time zone 'UTC'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`.
 */
export function canonicalizeUtcSecond(input) {
  let ms;
  if (input instanceof Date) {
    ms = input.getTime();
  } else if (typeof input === 'number') {
    ms = input;
  } else if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) {
      throw new Error('INVALID_TIMESTAMP: Empty timestamp string.');
    }
    if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
      throw new Error('INVALID_TIMESTAMP: Timestamp must include explicit UTC or offset timezone.');
    }
    ms = Date.parse(trimmed);
  } else {
    throw new Error('INVALID_TIMESTAMP: Unsupported timestamp type.');
  }
  if (!Number.isFinite(ms)) {
    throw new Error('INVALID_TIMESTAMP: Unparseable timestamp.');
  }
  const flooredSecondsMs = Math.floor(ms / 1000) * 1000;
  return new Date(flooredSecondsMs).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function buildCanonicalAttestationPayload(claims) {
  const canonIssued = canonicalizeUtcSecond(claims.issued_at);
  const canonExpires = canonicalizeUtcSecond(claims.expires_at);
  return [
    ATTESTATION_VERSION,
    String(claims.issuer),
    String(claims.audience),
    String(claims.environment),
    String(claims.key_id),
    String(claims.jti),
    String(claims.request_id),
    String(claims.dsar_ticket_ref),
    String(claims.operator_id),
    String(claims.aal).toLowerCase(),
    String(claims.amr).toLowerCase(),
    canonIssued,
    canonExpires,
  ].join('|');
}

export function validateAttestationEnvelope(attestation) {
  if (!attestation || typeof attestation !== 'object') {
    throw new Error('OPERATOR_ATTESTATION_MALFORMED: Provider returned non-object attestation.');
  }
  for (const field of REQUIRED_ATTESTATION_FIELDS) {
    if (typeof attestation[field] !== 'string' || attestation[field].trim() === '') {
      throw new Error(`OPERATOR_ATTESTATION_MALFORMED: Missing required claim '${field}'.`);
    }
  }
  return Object.freeze({ ...attestation });
}

export function assertNoCallerClaimsOrSecrets(input) {
  if (!input || typeof input !== 'object') return;
  for (const key of FORBIDDEN_SECRET_KEYS) {
    if (Object.prototype.hasOwnProperty.call(input, key) && input[key] !== undefined) {
      throw new Error(
        `SIGNING_SECRET_FORBIDDEN: Production attestation provider client never accepts '${key}'.`
      );
    }
  }
  for (const key of FORBIDDEN_CALLER_CLAIM_KEYS) {
    if (Object.prototype.hasOwnProperty.call(input, key) && input[key] !== undefined) {
      throw new Error(
        `CALLER_CLAIMS_FORBIDDEN: Production attestation request cannot supply '${key}'; operator identity, AAL, and AMR must be derived by the trusted IdP/bastion from the authenticated MFA session.`
      );
    }
  }
}

/**
 * Production provider-neutral HTTP client for an external trusted IdP / bastion issuer.
 * Sends ONLY the authenticated IdP session token + request scope (`action`, `requestId`,
 * `dsarTicketRef`). The external IdP verifies the operator's live MFA session and returns
 * a signed, single-use attestation bound to the verified operator identity and AAL/AMR.
 */
export function createHttpOperatorAttestationProviderClient(config = {}) {
  assertNoCallerClaimsOrSecrets(config);
  const endpointUrl = String(config.endpointUrl || '').trim();
  if (!endpointUrl || !/^https:\/\//i.test(endpointUrl)) {
    throw new Error(
      'ATTESTATION_PROVIDER_UNCONFIGURED: Trusted IdP/bastion HTTPS endpointUrl is required (R5-02).'
    );
  }
  const fetchImpl = config.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (typeof fetchImpl !== 'function') {
    throw new Error('ATTESTATION_PROVIDER_FETCH_UNAVAILABLE: HTTP fetch implementation is required.');
  }

  return Object.freeze({
    providerType: 'external_idp_bastion_http',
    isSyntheticTestFixture: false,

    async requestAttestation(params) {
      assertNoCallerClaimsOrSecrets(params);
      if (!params || typeof params !== 'object') {
        throw new Error('ATTESTATION_REQUEST_INVALID: Request parameters required.');
      }
      const { action, requestId, dsarTicketRef, operatorIdpSessionToken } = params;
      if (!operatorIdpSessionToken || typeof operatorIdpSessionToken !== 'string' || operatorIdpSessionToken.trim().length < 16) {
        throw new Error('IDP_SESSION_REQUIRED: Authenticated IdP/bastion MFA session token is required.');
      }
      if (!action || !requestId || !dsarTicketRef) {
        throw new Error('ATTESTATION_SCOPE_REQUIRED: action, requestId, and dsarTicketRef are required.');
      }

      const resp = await fetchImpl(endpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${operatorIdpSessionToken.trim()}`,
        },
        body: JSON.stringify({
          action: String(action),
          request_id: String(requestId),
          dsar_ticket_ref: String(dsarTicketRef),
        }),
      });

      if (!resp || !resp.ok) {
        const status = resp ? resp.status : 0;
        throw new Error(`IDP_ATTESTATION_REJECTED: Trusted IdP/bastion rejected request (HTTP ${status}).`);
      }
      const body = await resp.json();
      return validateAttestationEnvelope(body && body.attestation ? body.attestation : body);
    },
  });
}

export const OPERATOR_ATTESTATION_PROVIDER_CONTRACT = Object.freeze({
  allowsCallerSuppliedIdentityOrMfa: false,
  acceptsSigningSecret: false,
  liveProviderStatus: 'OPEN_PENDING_OPS_PROVISIONING',
});
