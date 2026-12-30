#!/usr/bin/env node
/**
 * QCoach Studio — W1.2-SBA Notification Bridge Adapter Integration Test (R5-09, R5-10, R5-11)
 *
 * PROVENANCE LABEL:
 * - Local PostgreSQL 15 outbox (`public.sba_deletion_notifications`) + SYNTHETIC TEST-ONLY
 *   fake DSAR bridge (`tests/fixtures/fake_dsar_notification_bridge.mjs`).
 * - Live external DSAR email provider delivery remains OPEN / NOT RUN (`R5-10`).
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

process.env.QCOACH_ALLOW_FAKE_DSAR_BRIDGE = '1';
process.env.QCOACH_ALLOW_FAKE_OPERATOR_ISSUER = '1';

import {
  DSAR_BRIDGE_CONTRACT,
  assertZeroPiiObject,
  deliverCompletionNoticeFromOutbox,
  createHttpDsarNotificationBridgeAdapter,
} from '../scripts/dsar_notification_bridge_adapter.mjs';
import { createFakeDsarNotificationBridge } from './fixtures/fake_dsar_notification_bridge.mjs';
import { createSyntheticTestOperatorAttestationFixture } from './fixtures/fake_operator_attestation_issuer.mjs';
import {
  executeOperatorPurge,
  executeOperatorIdentityDelete,
  enqueueCompletionNotice,
  fetchCompletionOutboxRow,
  recordCompletionNotificationAttempt,
} from '../scripts/operator_sba_deletion_runner.mjs';

const PGHOST = process.env.PGHOST || '/var/run/postgresql';
const PGPORT = process.env.PGPORT || '5432';
const PGDATABASE = process.env.PGDATABASE || 'w12_sba_r5_qa';
const PGUSER_ADMIN = process.env.PGUSER_ADMIN || 'postgres';

function psqlAs(user, sql) {
  return execFileSync('psql', ['-v', 'ON_ERROR_STOP=1', '-t', '-A', '-c', sql], {
    env: { ...process.env, PGHOST, PGPORT, PGDATABASE, PGUSER: user },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

// 1. Contract truthfulness & PII rejection
assert.equal(DSAR_BRIDGE_CONTRACT.outboxEqualsDelivered, false);
assert.equal(DSAR_BRIDGE_CONTRACT.storesPiiInSbaDatabase, false);
assert.throws(
  () => assertZeroPiiObject({ requestId: '1', email: 'user@example.test' }),
  /PII_FORBIDDEN/
);
assert.throws(
  () => assertZeroPiiObject({ requestId: '1', dsarTicketRef: 'ticket-for-user@example.test' }),
  /PII_FORBIDDEN/
);
assert.throws(
  () => createHttpDsarNotificationBridgeAdapter({ endpointUrl: 'http://insecure.example' }),
  /DSAR_BRIDGE_UNCONFIGURED/
);

// 2. Fake bridge fails closed in production
const prevEnv = process.env.NODE_ENV;
try {
  process.env.NODE_ENV = 'production';
  assert.throws(() => createFakeDsarNotificationBridge(), /TEST_FIXTURE_FORBIDDEN_IN_PRODUCTION/);
} finally {
  if (prevEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = prevEnv;
}

// 3. End-to-end PG15 outbox -> transient failure -> retry -> sent -> idempotent duplicate suppression
const uid = crypto.randomUUID();
const adm1 = crypto.randomUUID();
const adm2 = crypto.randomUUID();
const ticket = `DSAR-${Math.floor(100000 + Math.random() * 899999)}`;
const signingSecret = 'test-only-local-bastion-key-material-r4-0001';
const keyId = 'bastion-key-v1';
const nowEpoch = Math.floor(Date.now() / 1000);

psqlAs(PGUSER_ADMIN, `
  INSERT INTO auth.users (id, email, last_sign_in_at)
  VALUES
    ('${uid}', 'bridge-user@example.test', now()),
    ('${adm1}', 'bridge-adm1@example.test', now()),
    ('${adm2}', 'bridge-adm2@example.test', now())
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.profiles (id, role)
  VALUES ('${uid}', 'user'), ('${adm1}', 'admin'), ('${adm2}', 'admin')
  ON CONFLICT (id) DO NOTHING;

`);

// Create request via strict JWT auth_time + session_id
const reqJson = psqlAs(PGUSER_ADMIN, `
  BEGIN;
  SELECT set_config('request.jwt.claims', '{"sub":"${uid}","role":"authenticated","session_id":"sess-bridge-1","auth_time":${nowEpoch}}', true);
  SET LOCAL ROLE authenticated;
  WITH p AS (SELECT public.sba_issue_reauth_proof('sess-bridge-1') AS proof)
  SELECT public.sba_create_deletion_request(gen_random_uuid(), p.proof->>'proofToken', 'DELETE', 'sess-bridge-1')::text FROM p;
  COMMIT;
`).split('\n').filter((l) => l.startsWith('{')).pop();
const req = JSON.parse(reqJson);
const requestId = req.requestId;

psqlAs(PGUSER_ADMIN, `UPDATE public.sba_account_deletion_requests SET dsar_ticket_ref = '${ticket}' WHERE id = '${requestId}'::uuid;`);

// Two distinct admin approvals
for (const adm of [adm1, adm2]) {
  psqlAs(PGUSER_ADMIN, `
    BEGIN;
    SELECT set_config('request.jwt.claim.sub', '${adm}', true);
    SELECT set_config('request.jwt.claim.aal', 'aal2', true);
    SELECT set_config('request.jwt.claims', '{"sub":"${adm}","role":"authenticated","aal":"aal2"}', true);
    SET LOCAL ROLE authenticated;
    SELECT public.sba_submit_deletion_approval('${requestId}'::uuid, '${ticket}'::text, 'Verified DSAR approval');
    COMMIT;
  `);
}

// Before completion: enqueue MUST fail closed
assert.throws(
  () => enqueueCompletionNotice({ requestId, connection: { pgHost: PGHOST, pgPort: PGPORT, pgDatabase: PGDATABASE } }),
  /COMPLETION_REQUIRED_BEFORE_NOTICE/
);

// Execute purge + identity deletion using synthetic fixture
const fixture = createSyntheticTestOperatorAttestationFixture({
  signingSecret,
  keyId,
  environment: 'local_qa',
});
const conn = { pgHost: PGHOST, pgPort: PGPORT, pgDatabase: PGDATABASE };
const attPurge = fixture.mintSyntheticTestAttestation({
  requestId,
  dsarTicketRef: ticket,
  operatorId: 'ops.bridge.test',
  aal: 'aal2',
  amr: 'webauthn',
});
executeOperatorPurge({ requestId, dsarTicketRef: ticket, operatorId: 'ops.bridge.test', attestation: attPurge, connection: conn });

const attId = fixture.mintSyntheticTestAttestation({
  requestId,
  dsarTicketRef: ticket,
  operatorId: 'ops.bridge.test',
  aal: 'aal2',
  amr: 'webauthn',
});
executeOperatorIdentityDelete({ requestId, operatorId: 'ops.bridge.test', attestation: attId, connection: conn });

// Verify DB rejects email-like PII in provider_message_id / error_code
assert.throws(
  () => recordCompletionNotificationAttempt({
    requestId,
    outcome: 'failed_retryable',
    errorCode: 'failed for leak@example.test',
    connection: conn,
  }),
  /PII_FORBIDDEN_IN_NOTIFICATION_RECORD/
);

// Deliver via fake DSAR bridge configured to fail once then succeed
const fakeBridge = createFakeDsarNotificationBridge({ failFirstN: 1 });
const getOutboxRow = async (rid) => fetchCompletionOutboxRow({ requestId: rid, connection: conn });
const recordAttempt = async (p) => recordCompletionNotificationAttempt({ ...p, connection: conn });

// Attempt 1: transient failure -> failed_retryable
const attempt1 = await deliverCompletionNoticeFromOutbox({ requestId, adapter: fakeBridge, getOutboxRow, recordAttempt });
assert.equal(attempt1.ok, false);
assert.equal(attempt1.status, 'failed_retryable');
assert.equal(attempt1.delivered, false);
assert.equal(fakeBridge.deliveries.length, 0);

// Attempt 2: retry succeeds -> sent
const attempt2 = await deliverCompletionNoticeFromOutbox({ requestId, adapter: fakeBridge, getOutboxRow, recordAttempt });
assert.equal(attempt2.ok, true);
assert.equal(attempt2.status, 'sent');
assert.equal(attempt2.delivered, true);
assert.equal(attempt2.idempotentNoOp, false);
assert.equal(fakeBridge.deliveries.length, 1);

// Attempt 3: duplicate call -> idempotent no-op, never sends twice
const attempt3 = await deliverCompletionNoticeFromOutbox({ requestId, adapter: fakeBridge, getOutboxRow, recordAttempt });
assert.equal(attempt3.ok, true);
assert.equal(attempt3.idempotentNoOp, true);
assert.equal(fakeBridge.deliveries.length, 1);

console.log('PASS [R5-09/R5-11]: PG15 outbox + synthetic fake DSAR bridge verified (completion gate, zero-PII guard, failure->retry->sent, duplicate suppression; live DSAR provider remains OPEN/NOT RUN).');
