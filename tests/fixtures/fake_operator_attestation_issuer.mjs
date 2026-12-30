#!/usr/bin/env node
/**
 * QCoach Studio — W1.2-SBA SYNTHETIC TEST-ONLY Operator Attestation Fixture (R5)
 *
 * WARNING — TEST INFRASTRUCTURE ONLY (NOT A REAL IdP OR BASTION):
 * - This fixture exists ONLY to generate synthetic HMAC-signed test assertions for
 *   local PostgreSQL verifier tests (signature, tamper, expiry, replay, key revocation,
 *   timezone canonicalisation).
 * - It does NOT authenticate an operator, does NOT verify an IdP session, and MUST
 *   NEVER be imported by production runner or production application code (R5-01).
 * - Fails closed in production environments or when `QCOACH_ALLOW_FAKE_OPERATOR_ISSUER !== '1'`.
 */

import crypto from 'node:crypto';
import {
  ATTESTATION_VERSION,
  DEFAULT_ISSUER,
  DEFAULT_AUDIENCE,
  MAX_TTL_SECONDS,
  canonicalizeUtcSecond,
  buildCanonicalAttestationPayload,
} from '../../scripts/operator_attestation_provider_client.mjs';

const ALLOWED_AAL = new Set(['aal2', 'aal3']);
const ALLOWED_AMR = new Set(['webauthn', 'totp', 'fido2', 'hardware_key']);
const SHARED_ID_RE = /^(admin|root|service_role|postgres|ops|system|operator|shared|anonymous)$/i;
const SHARED_PREFIX_RE = /^(shared|generic|bot|svc|service|automation|team)[-_:]?/i;

export function assertSyntheticFixtureAllowed() {
  const nodeEnv = String(process.env.NODE_ENV || '').toLowerCase();
  const qcoachEnv = String(process.env.QCOACH_ENV || '').toLowerCase();
  if (nodeEnv === 'production' || qcoachEnv === 'production' || qcoachEnv === 'staging') {
    throw new Error(
      'TEST_FIXTURE_FORBIDDEN_IN_PRODUCTION: Synthetic operator attestation fixture cannot load in production/staging.'
    );
  }
  if (process.env.QCOACH_ALLOW_FAKE_OPERATOR_ISSUER !== '1') {
    throw new Error(
      'TEST_FIXTURE_OPT_IN_REQUIRED: Set QCOACH_ALLOW_FAKE_OPERATOR_ISSUER=1 in local test harness only.'
    );
  }
}

/**
 * Creates a SYNTHETIC test-only HMAC assertion minter for local SQL verifier testing.
 * Never use in production; never claim this represents a real IdP/bastion integration.
 */
export function createSyntheticTestOperatorAttestationFixture(config) {
  assertSyntheticFixtureAllowed();
  if (!config || typeof config.signingSecret !== 'string' || config.signingSecret.length < 16) {
    throw new Error('FIXTURE_CONFIG_INVALID: Synthetic test fixture requires test signingSecret.');
  }
  const keyId = String(config.keyId || 'k-sba-test-1');
  const issuer = String(config.issuer || DEFAULT_ISSUER);
  const audience = String(config.audience || DEFAULT_AUDIENCE);
  const environment = String(config.environment || 'local_test');
  const signingSecret = String(config.signingSecret);

  return Object.freeze({
    isSyntheticTestFixture: true,
    fixtureWarning: 'SYNTHETIC_TEST_FIXTURE_ONLY_NOT_REAL_IDP',
    keyId,
    issuer,
    audience,
    environment,

    mintSyntheticTestAttestation(params) {
      assertSyntheticFixtureAllowed();
      const operatorId = String(params.operatorId || '').trim();
      if (!operatorId || SHARED_ID_RE.test(operatorId) || SHARED_PREFIX_RE.test(operatorId)) {
        throw new Error('FIXTURE_SHARED_OPERATOR_REJECTED: Synthetic fixture requires individual operatorId.');
      }
      const aal = String(params.aal || 'aal2').toLowerCase();
      const amr = String(params.amr || 'webauthn').toLowerCase();
      if (!params.allowInvalidMfaForNegativeTest) {
        if (!ALLOWED_AAL.has(aal)) throw new Error(`FIXTURE_INVALID_AAL: ${aal}`);
        if (!ALLOWED_AMR.has(amr)) throw new Error(`FIXTURE_INVALID_AMR: ${amr}`);
      }
      const ttlSeconds = Number(params.ttlSeconds ?? 180);
      if (!params.allowInvalidTtlForNegativeTest && (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0 || ttlSeconds > MAX_TTL_SECONDS)) {
        throw new Error(`FIXTURE_INVALID_TTL: ${ttlSeconds}`);
      }

      const issuedRaw = params.issuedAt !== undefined ? params.issuedAt : new Date();
      const issuedCanon = canonicalizeUtcSecond(issuedRaw);
      const expiresRaw = params.expiresAt !== undefined
        ? params.expiresAt
        : new Date(Date.parse(issuedCanon) + ttlSeconds * 1000);
      const expiresCanon = canonicalizeUtcSecond(expiresRaw);

      const claims = {
        version: ATTESTATION_VERSION,
        issuer: params.issuerOverride || issuer,
        audience: params.audienceOverride || audience,
        environment: params.environmentOverride || environment,
        key_id: params.keyIdOverride || keyId,
        jti: params.jti || crypto.randomUUID(),
        request_id: String(params.requestId),
        dsar_ticket_ref: String(params.dsarTicketRef),
        operator_id: operatorId,
        aal,
        amr,
        issued_at: params.preserveRawTimestamps ? String(issuedRaw) : issuedCanon,
        expires_at: params.preserveRawTimestamps ? String(expiresRaw) : expiresCanon,
      };

      const payload = buildCanonicalAttestationPayload(claims);
      const signature = crypto
        .createHmac('sha256', signingSecret)
        .update(payload, 'utf8')
        .digest('hex');

      return Object.freeze({ ...claims, signature });
    },
  });
}

export { canonicalizeUtcSecond, buildCanonicalAttestationPayload };
