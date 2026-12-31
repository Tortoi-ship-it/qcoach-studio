#!/usr/bin/env node
// =============================================================================
// DEPRECATED FROM CONSUMER PATH / HISTORICAL ONLY (PO Decision, 30 Dec 2026)
// Consumer self-service account deletion (`supabase/functions/account-delete/index.ts`
// + MIG-08) replaces operator-mediated dual-approval and external DSAR bridge
// execution for the initial consumer product. Retained strictly for historical
// regression coverage and optional future enterprise/regulated deployments.
// =============================================================================
/**
 * QCoach Studio — W1.2-SBA Operator Privacy Purge & Identity Deletion Runner (R5)
 *
 * SECURITY INVARIANTS (DEC-SBA-11 Option A, R5-01..R5-04, R5-09..R5-11):
 * - This runner NEVER possesses, accepts, reads, or uses any attestation signing
 *   secret or private key, and CANNOT mint or self-sign MFA attestations.
 * - Zero imports from synthetic test fixtures or local issuers.
 * - Every privileged operator step requires a pre-issued, single-use signed
 *   attestation object produced by the separate trusted IdP / bastion authority.
 * - Executes strictly via `PGUSER=sba_privacy_runner` -> `SET LOCAL ROLE sba_privacy_ops`
 *   -> private `sba_internal.*` functions inside a single transaction.
 * - Enqueues completion notice ONLY after purge audit + identity deletion complete.
 * - Never logs secrets, credentials, raw JWTs, PII, or attestation signatures.
 */

import { execFileSync } from 'node:child_process';

function assertSafeAttestationShape(attestation) {
  if (!attestation || typeof attestation !== 'object') {
    throw new Error('OPERATOR_ATTESTATION_MISSING: Runner requires a pre-issued signed attestation from the trusted IdP/bastion.');
  }
  const required = [
    'version', 'issuer', 'audience', 'environment', 'key_id', 'jti',
    'request_id', 'dsar_ticket_ref', 'operator_id', 'aal', 'amr',
    'issued_at', 'expires_at', 'signature',
  ];
  for (const field of required) {
    if (typeof attestation[field] !== 'string' || attestation[field].trim() === '') {
      throw new Error(`OPERATOR_ATTESTATION_MALFORMED: Missing required claim '${field}'.`);
    }
  }
}

function assertNoSigningSecretPassed(params) {
  const forbiddenKeys = ['hmacSecret', 'signingSecret', 'privateKey', 'mfaSecret', 'attestationSecret'];
  for (const key of forbiddenKeys) {
    if (params && Object.prototype.hasOwnProperty.call(params, key) && params[key] !== undefined) {
      throw new Error(
        `RUNNER_SECRET_FORBIDDEN: Operator runner does not accept '${key}' and cannot mint MFA attestations. Obtain a signed assertion from the trusted IdP/bastion issuer.`
      );
    }
  }
}

function sqlLiteral(val) {
  return `'${String(val).replace(/'/g, "''")}'`;
}

function buildPsqlEnv(conn) {
  const env = { ...process.env };
  env.PGUSER = conn.pgUser || 'sba_privacy_runner';
  if (conn.pgHost) env.PGHOST = conn.pgHost;
  if (conn.pgPort) env.PGPORT = String(conn.pgPort);
  if (conn.pgDatabase) env.PGDATABASE = conn.pgDatabase;
  const host = String(conn.pgHost || 'localhost');
  const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.startsWith('/');
  if (!isLoopback) {
    env.PGSSLMODE = conn.pgSslMode || 'verify-full';
  } else if (conn.pgSslMode) {
    env.PGSSLMODE = conn.pgSslMode;
  }
  return env;
}

function runOperatorSql(conn, sqlBody) {
  const txSql = [
    'BEGIN;',
    'SET LOCAL ROLE sba_privacy_ops;',
    sqlBody,
    'COMMIT;',
  ].join('\n');

  const out = execFileSync('psql', ['-v', 'ON_ERROR_STOP=1', '-t', '-A', '-c', txSql], {
    env: buildPsqlEnv(conn),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const lines = out
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('{') && l.endsWith('}'));
  if (lines.length === 0) {
    throw new Error('OPERATOR_SQL_EMPTY_RESPONSE: Expected JSON result from operator function.');
  }
  return JSON.parse(lines[lines.length - 1]);
}

export function executeOperatorPurge(params) {
  assertNoSigningSecretPassed(params);
  assertSafeAttestationShape(params.attestation);

  const sql = `
    SELECT sba_internal.operator_execute_deletion_purge(
      ${sqlLiteral(params.requestId)}::uuid,
      ${sqlLiteral(params.dsarTicketRef)}::text,
      ${sqlLiteral(params.operatorId)}::text,
      ${sqlLiteral(JSON.stringify(params.attestation))}::jsonb
    )::text;
  `;
  return runOperatorSql(params.connection || {}, sql);
}

export function executeOperatorIdentityDelete(params) {
  assertNoSigningSecretPassed(params);
  assertSafeAttestationShape(params.attestation);

  const delProfile = params.deleteProfile !== false;
  const delAuth = params.deleteAuthUser !== false;
  const sql = `
    SELECT sba_internal.operator_delete_user_identity(
      ${sqlLiteral(params.requestId)}::uuid,
      ${sqlLiteral(params.operatorId)}::text,
      ${sqlLiteral(JSON.stringify(params.attestation))}::jsonb,
      ${delProfile ? 'true' : 'false'},
      ${delAuth ? 'true' : 'false'}
    )::text;
  `;
  return runOperatorSql(params.connection || {}, sql);
}

export function enqueueCompletionNotice(params) {
  assertNoSigningSecretPassed(params);
  const sql = `
    SELECT sba_internal.enqueue_deletion_completion_notice(
      ${sqlLiteral(params.requestId)}::uuid
    )::text;
  `;
  return runOperatorSql(params.connection || {}, sql);
}

export function fetchCompletionOutboxRow(params) {
  assertNoSigningSecretPassed(params);
  const sql = `
    SELECT sba_internal.get_deletion_notification_outbox(
      ${sqlLiteral(params.requestId)}::uuid
    )::text;
  `;
  const row = runOperatorSql(params.connection || {}, sql);
  return row && row.not_found ? null : row;
}

export function recordCompletionNotificationAttempt(params) {
  assertNoSigningSecretPassed(params);
  const providerMsgSql = params.providerMessageId ? `${sqlLiteral(params.providerMessageId)}::text` : 'NULL';
  const errCodeSql = params.errorCode ? `${sqlLiteral(params.errorCode)}::text` : 'NULL';
  const sql = `
    SELECT sba_internal.record_notification_delivery_attempt(
      ${sqlLiteral(params.requestId)}::uuid,
      ${sqlLiteral(params.outcome)}::text,
      ${providerMsgSql},
      ${errCodeSql}
    )::text;
  `;
  return runOperatorSql(params.connection || {}, sql);
}

export const RUNNER_SECURITY_CONTRACT = Object.freeze({
  canMintAttestation: false,
  acceptsSigningSecret: false,
  importsSyntheticFixture: false,
  executionRoleChain: 'sba_privacy_runner -> SET LOCAL ROLE sba_privacy_ops -> sba_internal.*',
});
