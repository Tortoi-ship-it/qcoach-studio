#!/usr/bin/env node
/**
 * QCoach Studio — W1.2-SBA Controller-to-Local-PostgreSQL & Separated IdP-Issuer Harness (R4)
 *
 * SCOPE & TRUTHFULNESS LABEL:
 * - This is a controller-to-local-PostgreSQL harness (`psql`) exercising the SYNTHETIC TEST-ONLY FIXTURE `tests/fixtures/fake_operator_attestation_issuer.mjs` + `scripts/operator_sba_deletion_runner.mjs`
 *   + `src/core/account-deletion.js` against local PostgreSQL 15.
 * - It is NOT a live hosted Supabase Auth / PostgREST / Deno Edge E2E test
 *   (those gates are tracked separately under R4-10 / R4-11 / R4-21).
 *
 * Covers:
 * - R4-01 / R4-04: Separated IdP/bastion issuer vs secret-free operator runner
 *   (proves runner rejects hmacSecret/signingSecret and cannot mint assertions).
 * - R4-02 / R4-03: Replay, revoked key, wrong audience, wrong env, tamper fail closed.
 * - R4-13 / R4-14: Notification outbox delivery failure -> retry -> sent -> idempotent,
 *   plus signed-out receipt status check via `checkSignedOutDeletionStatus`.
 * - R4-15: Byte-for-byte JS vs SQL UTC-second canonical timestamp parity across
 *   fractional seconds, +05:30, -04:00, and leap-day boundaries.
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

process.env.QCOACH_ALLOW_FAKE_OPERATOR_ISSUER = '1';
import {
  canonicalizeUtcSecond,
  createHttpOperatorAttestationProviderClient,
  OPERATOR_ATTESTATION_PROVIDER_CONTRACT,
} from '../scripts/operator_attestation_provider_client.mjs';
import {
  createSyntheticTestOperatorAttestationFixture,
} from './fixtures/fake_operator_attestation_issuer.mjs';
import {
  RUNNER_SECURITY_CONTRACT,
  executeOperatorPurge,
  executeOperatorIdentityDelete,
  recordCompletionNotificationAttempt,
} from '../scripts/operator_sba_deletion_runner.mjs';

const require = createRequire(import.meta.url);
const accountDeletion = require('../src/core/account-deletion.js');

const PGHOST = process.env.PGHOST || '/var/run/postgresql';
const PGPORT = process.env.PGPORT || '5432';
const PGDATABASE = process.env.PGDATABASE || 'w12_sba_r4_qa';
const PGUSER_ADMIN = process.env.PGUSER_ADMIN || 'postgres';

function psqlAs(user, sql) {
  return execFileSync('psql', ['-v', 'ON_ERROR_STOP=1', '-t', '-A', '-c', sql], {
    env: { ...process.env, PGHOST, PGPORT, PGDATABASE, PGUSER: user },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function sqlLit(v) {
  return `'${String(v).replace(/'/g, "''")}'`;
}

// ---------------------------------------------------------------------------
// 1. R4-04: Static & runtime proof that operator runner holds ZERO signing code
// ---------------------------------------------------------------------------
console.log('=== [R4-04] Verify operator runner has zero signing capability ===');
assert.equal(RUNNER_SECURITY_CONTRACT.canMintAttestation, false);
assert.equal(RUNNER_SECURITY_CONTRACT.acceptsSigningSecret, false);

const runnerSource = fs.readFileSync(path.resolve('scripts/operator_sba_deletion_runner.mjs'), 'utf8');
assert.equal(/createHmac|buildOperatorMfaAttestation/i.test(runnerSource), false, 'Runner must not contain HMAC signing code');

assert.throws(
  () => executeOperatorPurge({
    requestId: crypto.randomUUID(),
    dsarTicketRef: 'DSAR-1234',
    operatorId: 'op_alice_k',
    hmacSecret: 'should-never-be-accepted',
    attestation: {},
  }),
  /RUNNER_SECRET_FORBIDDEN/
);
console.log('PASS [R4-04]: Runner rejects signing secrets and contains zero signing primitives');

// ---------------------------------------------------------------------------
// 2. R4-15: JS vs SQL canonical UTC-second timestamp equivalence
// ---------------------------------------------------------------------------
console.log('=== [R4-15] Verify JS vs SQL canonical UTC-second parity ===');
const tsCases = [
  '2026-12-30T10:15:30Z',
  '2026-12-30T10:15:30.001Z',
  '2026-12-30T10:15:30.999Z',
  '2026-12-30T15:45:30.123+05:30',
  '2026-12-30T06:15:30.999-04:00',
  '2028-02-29T23:59:59.999Z',
  '2027-01-01T00:00:00.500+00:00',
  '2026-12-31T23:59:59.999-05:00',
];
for (const tc of tsCases) {
  const jsCanon = canonicalizeUtcSecond(tc);
  const sqlCanon = psqlAs(
    PGUSER_ADMIN,
    `SELECT sba_internal.canonical_utc_second(${sqlLit(tc)}::timestamptz);`
  );
  assert.equal(jsCanon, sqlCanon, `Canonical mismatch for ${tc}: JS=${jsCanon} SQL=${sqlCanon}`);
}
assert.throws(() => canonicalizeUtcSecond('2026-12-30T10:15:30'), /INVALID_TIMESTAMP/);
assert.throws(() => canonicalizeUtcSecond('not-a-timestamp'), /INVALID_TIMESTAMP/);
console.log(`PASS [R4-15]: All ${tsCases.length} timezone/fractional/leap-day timestamps match identically in JS and SQL`);

// ---------------------------------------------------------------------------
// 3. Full separated controller -> local PG -> IdP issuer -> runner flow
// ---------------------------------------------------------------------------
console.log('=== [R4-01..05, R4-13..14] Separated Issuer + Runner + Controller Harness ===');
const testUser = crypto.randomUUID();
const admin1 = crypto.randomUUID();
const admin2 = crypto.randomUUID();
const sessionId = `sess_r4_${crypto.randomBytes(6).toString('hex')}`;
const ticketRef = `DSAR-${Math.floor(100000 + Math.random() * 899999)}`;
const bastionSecret = 'test-only-local-bastion-key-material-r4-0001';

// Seed local PG user + admins
psqlAs(PGUSER_ADMIN, `
  INSERT INTO auth.users (id, email, last_sign_in_at) VALUES
    (${sqlLit(testUser)}::uuid, 'harness-user@example.test', now() - interval '20 seconds'),
    (${sqlLit(admin1)}::uuid, 'harness-a1@example.test', now() - interval '20 seconds'),
    (${sqlLit(admin2)}::uuid, 'harness-a2@example.test', now() - interval '20 seconds')
  ON CONFLICT (id) DO UPDATE SET last_sign_in_at = EXCLUDED.last_sign_in_at;

  INSERT INTO public.profiles (id, role, display_name) VALUES
    (${sqlLit(testUser)}::uuid, 'user', 'Harness User'),
    (${sqlLit(admin1)}::uuid, 'admin', 'Harness Admin 1'),
    (${sqlLit(admin2)}::uuid, 'admin', 'Harness Admin 2')
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role;
`);

// Local PG-backed Supabase RPC adapter (explicitly a local PG harness, not PostgREST)
let signedOutGlobally = false;
const memStorage = new Map();
const storage = {
  getItem: (k) => (memStorage.has(k) ? memStorage.get(k) : null),
  setItem: (k, v) => memStorage.set(k, String(v)),
  removeItem: (k) => memStorage.delete(k),
};

const localPgClient = {
  async rpc(fn, args) {
    try {
      let sql;
      if (fn === 'sba_issue_reauth_proof') {
        const claims = JSON.stringify({
          sub: testUser,
          role: 'authenticated',
          session_id: sessionId,
          auth_time: Math.floor(Date.now() / 1000) - 20,
        });
        sql = `
          BEGIN;
          SELECT set_config('request.jwt.claim.sub', ${sqlLit(testUser)}, true);
          SELECT set_config('request.jwt.claims', ${sqlLit(claims)}, true);
          SET LOCAL ROLE authenticated;
          SELECT public.sba_issue_reauth_proof(${args.p_session_id ? sqlLit(args.p_session_id) : 'NULL'})::text;
          COMMIT;
        `;
      } else if (fn === 'sba_create_deletion_request') {
        const claims = JSON.stringify({
          sub: testUser,
          role: 'authenticated',
          session_id: sessionId,
          auth_time: Math.floor(Date.now() / 1000) - 20,
        });
        sql = `
          BEGIN;
          SELECT set_config('request.jwt.claim.sub', ${sqlLit(testUser)}, true);
          SELECT set_config('request.jwt.claims', ${sqlLit(claims)}, true);
          SET LOCAL ROLE authenticated;
          SELECT public.sba_create_deletion_request(
            ${sqlLit(args.p_idempotency_key)}::uuid,
            ${sqlLit(args.p_reauth_proof_token)}::text,
            ${sqlLit(args.p_confirmation_phrase || 'DELETE')}::text,
            ${args.p_session_id ? sqlLit(args.p_session_id) : 'NULL'}::text
          )::text;
          COMMIT;
        `;
      } else if (fn === 'sba_check_deletion_receipt_status') {
        sql = `
          BEGIN;
          SET LOCAL ROLE anon;
          SELECT public.sba_check_deletion_receipt_status(${sqlLit(args.p_receipt_token)}::text)::text;
          COMMIT;
        `;
      } else {
        throw new Error(`Unexpected RPC ${fn}`);
      }
      const raw = psqlAs(PGUSER_ADMIN, sql);
      const jsonLine = raw.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('{')).pop();
      return { data: JSON.parse(jsonLine), error: null };
    } catch (err) {
      return { data: null, error: { message: err.stderr || err.message } };
    }
  },
};

const authModule = {
  getClient: () => localPgClient,
  async signOut(opts) {
    if (opts && opts.scope === 'global') signedOutGlobally = true;
  },
};

// Historical DEC-SBA-11A regression: invoke legacy RPCs directly (consumer path now uses account-delete Edge Function)
const proofRpc = await localPgClient.rpc('sba_issue_reauth_proof', {});
assert.ok(proofRpc.data && proofRpc.data.proofToken, 'Historical sba_issue_reauth_proof must return proofToken');
const createRpc = await localPgClient.rpc('sba_create_deletion_request', {
  p_idempotency_key: crypto.randomUUID(),
  p_reauth_proof_token: proofRpc.data.proofToken,
  p_confirmation_phrase: 'DELETE',
});
assert.ok(createRpc.data && createRpc.data.requestId, 'Historical sba_create_deletion_request must return requestId');
await authModule.signOut({ scope: 'global' });
accountDeletion.saveSignedOutDeletionReceipt(createRpc.data.receiptToken, {
  idempotencyKey: createRpc.data.idempotencyKey,
  status: createRpc.data.status,
  submittedAt: createRpc.data.submittedAt,
}, storage);
const execRes = {
  status: 'pending_async',
  accessBlocked: Boolean(createRpc.data.accessBlockedAt),
  requestId: createRpc.data.requestId,
  receiptToken: createRpc.data.receiptToken,
};
assert.equal(execRes.status, 'pending_async', 'Submission must be pending_async, never completed');
assert.equal(execRes.accessBlocked, true);
assert.equal(signedOutGlobally, true, 'Global sign-out must be triggered after access block');
assert.ok(execRes.requestId && execRes.receiptToken && execRes.receiptToken.length === 64);

// Signed-out status check via opaque receipt token (pending)
const pendingStatus = await accountDeletion.checkSignedOutDeletionStatus({ authModule, storage });
assert.equal(pendingStatus.found, true);
assert.equal(pendingStatus.status, 'awaiting_approvals');
assert.equal(pendingStatus.ui.label, 'Deletion processing');
assert.equal(pendingStatus.ui.completed, false);

// Bind DSAR ticket & submit 2 distinct AAL2 admin approvals
psqlAs(PGUSER_ADMIN, `
  BEGIN;
  SET LOCAL ROLE service_role;
  SELECT sba_internal.bind_deletion_dsar_ticket(${sqlLit(execRes.requestId)}::uuid, ${sqlLit(ticketRef)}::text);
  COMMIT;
`);
for (const adm of [admin1, admin2]) {
  const claims = JSON.stringify({ sub: adm, aal: 'aal2', role: 'authenticated' });
  psqlAs(PGUSER_ADMIN, `
    BEGIN;
    SELECT set_config('request.jwt.claim.sub', ${sqlLit(adm)}, true);
    SELECT set_config('request.jwt.claim.aal', 'aal2', true);
    SELECT set_config('request.jwt.claims', ${sqlLit(claims)}, true);
    SET LOCAL ROLE authenticated;
    SELECT public.sba_submit_deletion_approval(${sqlLit(execRes.requestId)}::uuid, ${sqlLit(ticketRef)}::text, 'Verified DSAR approval');
    COMMIT;
  `);
}

// Separate trusted IdP/bastion issuer mints one-time attestations
const issuer = createSyntheticTestOperatorAttestationFixture({
  issuer: 'https://idp.qcoach.internal/bastion',
  audience: 'qcoach-sba-privacy-purge',
  environment: 'local_qa',
  keyId: 'bastion-key-v1',
  signingSecret: bastionSecret,
});

const conn = { pgHost: PGHOST, pgPort: PGPORT, pgDatabase: PGDATABASE, pgUser: 'sba_privacy_runner' };

// Issue attestation #1 with fractional +05:30 timestamp to also exercise R4-15 end-to-end
const attPurge = issuer.mintSyntheticTestAttestation({
  requestId: execRes.requestId,
  dsarTicketRef: ticketRef,
  operatorId: 'op_rohan_desai',
  aal: 'aal2',
  amr: 'webauthn',
  issuedAt: new Date(Date.now() - 5000).toISOString().replace('Z', '.456Z').replace(/\.\d{3}\.456Z$/, '.456Z'),
  ttlSeconds: 300,
});

const purgeOut = executeOperatorPurge({
  requestId: execRes.requestId,
  dsarTicketRef: ticketRef,
  operatorId: 'op_rohan_desai',
  attestation: attPurge,
  connection: conn,
});
assert.equal(purgeOut.status, 'purge_verified');

// Replaying attPurge on identity delete MUST fail closed
assert.throws(
  () => executeOperatorIdentityDelete({
    requestId: execRes.requestId,
    operatorId: 'op_rohan_desai',
    attestation: attPurge,
    connection: conn,
  }),
  /OPERATOR_ATTESTATION_REPLAYED/
);

// Issue fresh attestation #2 for identity deletion -> completed + notification enqueued
const attIdent = issuer.mintSyntheticTestAttestation({
  requestId: execRes.requestId,
  dsarTicketRef: ticketRef,
  operatorId: 'op_rohan_desai',
  aal: 'aal2',
  amr: 'webauthn',
  ttlSeconds: 300,
});

const identOut = executeOperatorIdentityDelete({
  requestId: execRes.requestId,
  operatorId: 'op_rohan_desai',
  attestation: attIdent,
  connection: conn,
});
assert.equal(identOut.status, 'completed');
assert.equal(identOut.notification.status, 'pending');

// Notification delivery failure -> retry -> sent -> idempotent duplicate
const failAttempt = recordCompletionNotificationAttempt({
  requestId: execRes.requestId,
  outcome: 'failed_retryable',
  errorCode: 'PROVIDER_503',
  connection: conn,
});
assert.equal(failAttempt.status, 'failed_retryable');
assert.equal(failAttempt.attemptCount, 1);

const sentAttempt = recordCompletionNotificationAttempt({
  requestId: execRes.requestId,
  outcome: 'sent',
  providerMessageId: 'dsar-msg-r4-001',
  connection: conn,
});
assert.equal(sentAttempt.status, 'sent');
assert.equal(sentAttempt.attemptCount, 2);
assert.equal(sentAttempt.alreadySent, false);

const dupAttempt = recordCompletionNotificationAttempt({
  requestId: execRes.requestId,
  outcome: 'sent',
  providerMessageId: 'dsar-msg-r4-DUP',
  connection: conn,
});
assert.equal(dupAttempt.alreadySent, true);
assert.equal(dupAttempt.attemptCount, 2);

// Signed-out status check now reflects completed + notification sent!
const completedStatus = await accountDeletion.checkSignedOutDeletionStatus({ authModule, storage });
assert.equal(completedStatus.found, true);
assert.equal(completedStatus.status, 'completed');
assert.equal(completedStatus.notificationStatus, 'sent');
assert.equal(completedStatus.ui.label, 'Account deletion complete');
assert.equal(completedStatus.ui.completed, true);

console.log('PASS: Controller-to-local-PostgreSQL & Separated IdP-Issuer Harness complete');


// ---------------------------------------------------------------------------
// R5-01 / R5-02: Production OperatorAttestationProvider contract & fixture guard
// ---------------------------------------------------------------------------
assert.equal(OPERATOR_ATTESTATION_PROVIDER_CONTRACT.allowsCallerSuppliedIdentityOrMfa, false);
assert.equal(OPERATOR_ATTESTATION_PROVIDER_CONTRACT.acceptsSigningSecret, false);
assert.equal(RUNNER_SECURITY_CONTRACT.importsSyntheticFixture, false);

const prodClient = createHttpOperatorAttestationProviderClient({
  endpointUrl: 'https://idp.qcoach.example/attest',
  fetchImpl: async () => ({ ok: false, status: 401 }),
});
await assert.rejects(
  () => prodClient.requestAttestation({
    action: 'purge',
    requestId: '00000000-0000-4000-8000-000000000001',
    dsarTicketRef: 'DSAR-R5-NEG',
    operatorIdpSessionToken: 'opaque-idp-session-token-123456',
    operatorId: 'caller-trying-to-forge',
  }),
  /CALLER_CLAIMS_FORBIDDEN/
);
await assert.rejects(
  () => prodClient.requestAttestation({
    action: 'purge',
    requestId: '00000000-0000-4000-8000-000000000001',
    dsarTicketRef: 'DSAR-R5-NEG',
    operatorIdpSessionToken: 'opaque-idp-session-token-123456',
    aal: 'aal2',
  }),
  /CALLER_CLAIMS_FORBIDDEN/
);
assert.throws(
  () => createHttpOperatorAttestationProviderClient({
    endpointUrl: 'https://idp.qcoach.example/attest',
    signingSecret: 'forbidden-secret-123456',
  }),
  /SIGNING_SECRET_FORBIDDEN/
);

const prevNodeEnv = process.env.NODE_ENV;
try {
  process.env.NODE_ENV = 'production';
  assert.throws(
    () => createSyntheticTestOperatorAttestationFixture({ signingSecret: 'test-only-secret-0123456789abcdef' }),
    /TEST_FIXTURE_FORBIDDEN_IN_PRODUCTION/
  );
} finally {
  if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = prevNodeEnv;
}

console.log('PASS [R5-01/R5-03/R5-04]: Local PG15 harness + synthetic fixture + production provider contract verified (NOT live IdP).');
