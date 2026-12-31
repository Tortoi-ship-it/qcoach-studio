/**
 * QCoach Studio — W1.2-SBA Consumer Self-Service Account Deletion Deno Unit Tests (R8-01 hardened)
 *
 * Exercises `supabase/functions/account-delete/index.ts` under native Deno:
 * - Unauthenticated rejection (401)
 * - Service-role rejection (403 SERVICE_ROLE_FORBIDDEN)
 * - Cross-account target payload tampering rejection (400 FORBIDDEN_USER_ID_OVERRIDE)
 * - Ordinary user (aal1, NO MFA required) full self-service deletion -> 200 completed
 * - All R8-01 fail-closed `deleteAndVerifyAuthIdentity()` scenarios:
 *   1. deleteUser succeeds + getUserById definitive 404 -> ok: true
 *   2. deleteUser already 404 + getUserById still called & returns 404 -> ok: true
 *   3. user still present -> ok: false (AUTH_DELETE_VERIFICATION_FAILED)
 *   4. mismatched user ID -> ok: false (AUTH_VERIFY_USER_MISMATCH)
 *   5. getUserById 500/service error -> ok: false (AUTH_VERIFY_SERVICE_ERROR)
 *   6. getUserById network exception -> ok: false (AUTH_VERIFY_EXCEPTION)
 *   7. getUserById empty `{ data: { user: null }, error: null }` -> ok: false (AUTH_VERIFY_MALFORMED_RESPONSE)
 *   8. getUserById malformed `{ data: null, error: null }` -> ok: false (AUTH_VERIFY_MALFORMED_RESPONSE)
 *   9. deleteUser non-404 error -> ok: false (AUTH_DELETE_USER_FAILED)
 *  10. Handler-level verification: fail-closed verify leaves request retryable (503 reconciliation_required),
 *      calls `sba_rpc_mark_consumer_deletion_retryable`, never calls `sba_rpc_complete_consumer_deletion`,
 *      and never logs PII/secrets.
 */
import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  deleteAndVerifyAuthIdentity,
  handleConsumerAccountDeleteRequest,
  isDefinitiveAuthUserNotFoundError,
} from '../account-delete/index.ts';

function makeFakeJwt(payload: Record<string, unknown>): string {
  const b64u = (obj: unknown) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u(payload)}.sig`;
}

const VALID_UUID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_USER_ID = '99999999-9999-4999-8999-999999999999';
const NOW_SEC = 1800000000;

function makeCaptureLogger() {
  const entries: Array<{ level: string; event: string; fields?: Record<string, unknown> }> = [];
  return {
    entries,
    logger: {
      info: (event: string, fields?: Record<string, unknown>) => entries.push({ level: 'info', event, fields }),
      warn: (event: string, fields?: Record<string, unknown>) => entries.push({ level: 'warn', event, fields }),
      error: (event: string, fields?: Record<string, unknown>) => entries.push({ level: 'error', event, fields }),
    },
  };
}

Deno.test('account-delete: rejects unauthenticated caller with 401', async () => {
  const req = new Request('http://localhost/account-delete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idempotencyKey: VALID_UUID, confirmationPhrase: 'DELETE' }),
  });
  const res = await handleConsumerAccountDeleteRequest(req, {
    authVerifier: { getUser: async () => ({ data: { user: null }, error: { message: 'invalid' } }) },
    supabaseAdmin: { rpc: async () => ({ data: null, error: null }) },
    authAdmin: {
      deleteUser: async () => ({ error: null }),
      getUserById: async () => ({ data: { user: null }, error: { status: 404, message: 'User not found' } }),
    },
    nowSec: () => NOW_SEC,
  });
  assertEquals(res.status, 401);
});

Deno.test('account-delete: rejects service_role bearer with 403 SERVICE_ROLE_FORBIDDEN', async () => {
  const jwt = makeFakeJwt({ role: 'service_role', sub: USER_ID });
  const req = new Request('http://localhost/account-delete', {
    method: 'POST',
    headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ idempotencyKey: VALID_UUID, confirmationPhrase: 'DELETE' }),
  });
  const res = await handleConsumerAccountDeleteRequest(req, {
    authVerifier: { getUser: async () => ({ data: { user: { id: USER_ID } }, error: null }) },
    supabaseAdmin: { rpc: async () => ({ data: null, error: null }) },
    authAdmin: {
      deleteUser: async () => ({ error: null }),
      getUserById: async () => ({ data: { user: null }, error: { status: 404, message: 'User not found' } }),
    },
    nowSec: () => NOW_SEC,
  });
  assertEquals(res.status, 403);
  const body = await res.json();
  assertEquals(body.errorCode, 'SERVICE_ROLE_FORBIDDEN');
});

Deno.test('account-delete: rejects target userId tampering in body with 400 FORBIDDEN_USER_ID_OVERRIDE', async () => {
  const jwt = makeFakeJwt({ role: 'authenticated', sub: USER_ID, session_id: 'sess-1234', auth_time: NOW_SEC - 10, aal: 'aal1' });
  const req = new Request('http://localhost/account-delete', {
    method: 'POST',
    headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ idempotencyKey: VALID_UUID, confirmationPhrase: 'DELETE', userId: OTHER_USER_ID }),
  });
  const res = await handleConsumerAccountDeleteRequest(req, {
    authVerifier: { getUser: async () => ({ data: { user: { id: USER_ID } }, error: null }) },
    supabaseAdmin: { rpc: async () => ({ data: null, error: null }) },
    authAdmin: {
      deleteUser: async () => ({ error: null }),
      getUserById: async () => ({ data: { user: null }, error: { status: 404, message: 'User not found' } }),
    },
    nowSec: () => NOW_SEC,
  });
  assertEquals(res.status, 400);
  const body = await res.json();
  assertEquals(body.errorCode, 'FORBIDDEN_USER_ID_OVERRIDE');
});

Deno.test('account-delete: ordinary aal1 user completes self-service deletion with verified Auth removal', async () => {
  const jwt = makeFakeJwt({ role: 'authenticated', sub: USER_ID, session_id: 'sess-1234', auth_time: NOW_SEC - 30, aal: 'aal1' });
  let deletedAuthId = '';
  const req = new Request('http://localhost/account-delete', {
    method: 'POST',
    headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ idempotencyKey: VALID_UUID, confirmationPhrase: 'DELETE' }),
  });
  const res = await handleConsumerAccountDeleteRequest(req, {
    authVerifier: { getUser: async () => ({ data: { user: { id: USER_ID } }, error: null }) },
    supabaseAdmin: {
      rpc: async (fn) => {
        if (fn === 'sba_rpc_consume_rate_limit') return { data: { allowed: true }, error: null };
        if (fn === 'sba_rpc_execute_consumer_deletion_purge') {
          return {
            data: {
              requestId: '33333333-3333-4333-8333-333333333333',
              idempotencyKey: VALID_UUID,
              status: 'identity_deletion_pending',
              completed: false,
              receiptToken: 'a'.repeat(64),
            },
            error: null,
          };
        }
        if (fn === 'sba_rpc_complete_consumer_deletion') {
          return { data: { status: 'completed', completed: true, completedAt: '2026-12-30T12:00:00Z' }, error: null };
        }
        return { data: null, error: null };
      },
    },
    authAdmin: {
      deleteUser: async (uid) => { deletedAuthId = uid; return { error: null }; },
      getUserById: async () => ({ data: { user: null }, error: { status: 404, message: 'User not found' } }),
    },
    nowSec: () => NOW_SEC,
  });
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.ok, true);
  assertEquals(body.status, 'completed');
  assertEquals(body.verifiedAuthDeleted, true);
  assertEquals(deletedAuthId, USER_ID);
});

Deno.test('R8-01: isDefinitiveAuthUserNotFoundError rejects 500 even with not-found text and accepts explicit 404 / user_not_found', () => {
  assertEquals(isDefinitiveAuthUserNotFoundError({ status: 404, message: 'User not found' }), true);
  assertEquals(isDefinitiveAuthUserNotFoundError({ code: 'user_not_found' }), true);
  assertEquals(isDefinitiveAuthUserNotFoundError({ status: 500, message: 'User not found' }), false);
  assertEquals(isDefinitiveAuthUserNotFoundError({ status: 503, message: 'Service Unavailable' }), false);
  assertEquals(isDefinitiveAuthUserNotFoundError({}), false);
  assertEquals(isDefinitiveAuthUserNotFoundError(null), false);
});

Deno.test('R8-01: deleteAndVerifyAuthIdentity fails closed on 500, empty, malformed, mismatch, still-present, exception, and non-404 delete error', async () => {
  const { logger } = makeCaptureLogger();

  // Case 1: deleteUser already 404 still calls getUserById
  let getCalled = 0;
  const c1 = await deleteAndVerifyAuthIdentity(
    {
      deleteUser: async () => ({ error: { status: 404, message: 'User not found' } }),
      getUserById: async () => { getCalled++; return { data: { user: null }, error: { status: 404, code: 'user_not_found' } }; },
    },
    USER_ID,
    logger,
    'req-1',
  );
  assertEquals(c1.ok, true);
  assertEquals(getCalled, 1);

  // Case 2: user still present
  const c2 = await deleteAndVerifyAuthIdentity(
    {
      deleteUser: async () => ({ error: null }),
      getUserById: async () => ({ data: { user: { id: USER_ID } }, error: null }),
    },
    USER_ID,
    logger,
    'req-2',
  );
  assertEquals(c2, { ok: false, failureCode: 'AUTH_DELETE_VERIFICATION_FAILED' });

  // Case 3: mismatched user ID
  const c3 = await deleteAndVerifyAuthIdentity(
    {
      deleteUser: async () => ({ error: null }),
      getUserById: async () => ({ data: { user: { id: OTHER_USER_ID } }, error: null }),
    },
    USER_ID,
    logger,
    'req-3',
  );
  assertEquals(c3, { ok: false, failureCode: 'AUTH_VERIFY_USER_MISMATCH' });

  // Case 4: 500 service error on getUserById
  const c4 = await deleteAndVerifyAuthIdentity(
    {
      deleteUser: async () => ({ error: null }),
      getUserById: async () => ({ data: null, error: { status: 500, message: 'Internal Server Error' } }),
    },
    USER_ID,
    logger,
    'req-4',
  );
  assertEquals(c4, { ok: false, failureCode: 'AUTH_VERIFY_SERVICE_ERROR' });

  // Case 5: network exception on getUserById
  const c5 = await deleteAndVerifyAuthIdentity(
    {
      deleteUser: async () => ({ error: null }),
      getUserById: async () => { throw new Error('ETIMEDOUT'); },
    },
    USER_ID,
    logger,
    'req-5',
  );
  assertEquals(c5, { ok: false, failureCode: 'AUTH_VERIFY_EXCEPTION' });

  // Case 6: empty `{ data: { user: null }, error: null }`
  const c6 = await deleteAndVerifyAuthIdentity(
    {
      deleteUser: async () => ({ error: null }),
      getUserById: async () => ({ data: { user: null }, error: null }),
    },
    USER_ID,
    logger,
    'req-6',
  );
  assertEquals(c6, { ok: false, failureCode: 'AUTH_VERIFY_MALFORMED_RESPONSE' });

  // Case 7: malformed `{ data: null, error: null }`
  const c7 = await deleteAndVerifyAuthIdentity(
    {
      deleteUser: async () => ({ error: null }),
      getUserById: async () => ({ data: null, error: null }),
    },
    USER_ID,
    logger,
    'req-7',
  );
  assertEquals(c7, { ok: false, failureCode: 'AUTH_VERIFY_MALFORMED_RESPONSE' });

  // Case 8: non-404 deleteUser error
  const c8 = await deleteAndVerifyAuthIdentity(
    {
      deleteUser: async () => ({ error: { status: 503, message: 'Auth down' } }),
      getUserById: async () => ({ data: { user: null }, error: { status: 404 } }),
    },
    USER_ID,
    logger,
    'req-8',
  );
  assertEquals(c8, { ok: false, failureCode: 'AUTH_DELETE_USER_FAILED' });
});

Deno.test('R8-01 handler: fail-closed Auth verify marks request retryable (503 reconciliation_required) and never completes', async () => {
  const jwt = makeFakeJwt({ role: 'authenticated', sub: USER_ID, session_id: 'sess-1234', auth_time: NOW_SEC - 20, aal: 'aal1' });
  const rpcCalls: Array<{ fn: string; params: Record<string, unknown> }> = [];
  const { entries, logger } = makeCaptureLogger();

  const req = new Request('http://localhost/account-delete', {
    method: 'POST',
    headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ idempotencyKey: VALID_UUID, confirmationPhrase: 'DELETE' }),
  });

  const res = await handleConsumerAccountDeleteRequest(req, {
    authVerifier: { getUser: async () => ({ data: { user: { id: USER_ID } }, error: null }) },
    supabaseAdmin: {
      rpc: async (fn, params) => {
        rpcCalls.push({ fn, params: (params || {}) as Record<string, unknown> });
        if (fn === 'sba_rpc_consume_rate_limit') return { data: { allowed: true }, error: null };
        if (fn === 'sba_rpc_execute_consumer_deletion_purge') {
          return {
            data: {
              requestId: '33333333-3333-4333-8333-333333333333',
              idempotencyKey: VALID_UUID,
              status: 'identity_deletion_pending',
              completed: false,
              receiptToken: 'b'.repeat(64),
            },
            error: null,
          };
        }
        if (fn === 'sba_rpc_mark_consumer_deletion_retryable') {
          return { data: { status: 'reconciliation_required', retryable: true }, error: null };
        }
        return { data: null, error: null };
      },
    },
    authAdmin: {
      deleteUser: async () => ({ error: null }),
      getUserById: async () => ({ data: { user: null }, error: null }), // ambiguous empty -> MUST fail closed
    },
    logger,
    nowSec: () => NOW_SEC,
  });

  assertEquals(res.status, 503);
  const body = await res.json();
  assertEquals(body.ok, false);
  assertEquals(body.status, 'reconciliation_required');
  assertEquals(body.completed, false);
  assertEquals(body.retryable, true);
  assertEquals(rpcCalls.some((c) => c.fn === 'sba_rpc_complete_consumer_deletion'), false);
  const markCall = rpcCalls.find((c) => c.fn === 'sba_rpc_mark_consumer_deletion_retryable');
  assertEquals(markCall?.params.p_failure_code, 'AUTH_VERIFY_MALFORMED_RESPONSE');
  assertEquals(JSON.stringify(entries).includes(USER_ID), false);
});
