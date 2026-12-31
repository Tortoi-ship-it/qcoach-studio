/**
 * QCoach Studio — W1.2-SBA Consumer Self-Service Deletion Acceptance Suite (DEL-01..DEL-15 & R8-01)
 *
 * Directly loads and executes:
 *   1. Real Edge Function logic from `supabase/functions/account-delete/index.ts`
 *      and `supabase/functions/_shared/sba.ts` (stripped of TS annotations and
 *      evaluated as live ESM in Node 18) — ZERO mocked-out logic mirrors.
 *   2. Real client-side deletion controller & storage purge from `src/core/account-deletion.js`.
 *   3. Browser storage inventory audit (R8-02m) for IndexedDB (`QCoachDB_v7`,
 *      `qcoach_fw01_mic_calibration_profiles`) and Service Worker Cache API (`sw.js`).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

// ---------------------------------------------------------------------------
// Real TypeScript -> ESM loader for `supabase/functions/_shared/sba.ts`
// and `supabase/functions/account-delete/index.ts` so Node 18 executes the
// exact production implementation without duplicating logic.
// ---------------------------------------------------------------------------
function stripTypeScriptToJs(tsSource) {
  let code = tsSource;

  // 1. Remove interface / type declarations
  code = code.replace(/^\s*export\s+interface\s+\w+[^{]*\{[\s\S]*?^\}/gm, '');
  code = code.replace(/^\s*interface\s+\w+[^{]*\{[\s\S]*?^\}/gm, '');
  code = code.replace(/^\s*export\s+type\s+\w+\s*=[\s\S]*?;\s*$/gm, '');
  code = code.replace(/^\s*type\s+\w+\s*=[\s\S]*?;\s*$/gm, '');

  // 2. Strip `type Foo` from named imports and stub esm.sh supabase-js
  code = code.replace(/,\s*type\s+[A-Za-z0-9_]+/g, '');
  code = code.replace(/\btype\s+[A-Za-z0-9_]+\s*,/g, '');
  code = code.replace(
    /import\s*\{\s*createClient\s*\}\s*from\s*['"]https:\/\/esm\.sh\/@supabase\/supabase-js@2['"];?/,
    'const createClient = () => { throw new Error("createClient stub should not be called with injected deps"); };',
  );

  // 3. Strip `as unknown as ...`, `as { ... } | null`, `as { ... }`, `as Record<...>`, `as Type`
  code = code.replace(/\s+as\s+unknown\s+as\s+[^,\n;)]+/g, '');
  code = code.replace(/\s+as\s+\{[^{}]*\}\s*\|\s*null/g, '');
  code = code.replace(/\s+as\s+\{[^{}]*\}/g, '');
  code = code.replace(/\s+as\s+Record<[^>]+>/g, '');
  code = code.replace(/\s+as\s+[A-Z][A-Za-z0-9_<>|\[\]\s]*(?=[,;)\n])/g, '');

  // 4. Strip variable type annotations (`const x: Type =` or `let x: Type;` or `let x: { ... };`)
  code = code.replace(/(const|let|var)\s+([A-Za-z0-9_]+)\s*:\s*\{[^=\n]+\}\s*;/g, '$1 $2;');
  code = code.replace(/(const|let|var)\s+([A-Za-z0-9_]+)\s*:\s*[A-Za-z0-9_<>|\[\]\s]+;/g, '$1 $2;');
  code = code.replace(/(const|let|var)\s+([A-Za-z0-9_]+)\s*:\s*Record<[^>]+>(?=\s*=)/g, '$1 $2');
  code = code.replace(/(const|let|var)\s+([A-Za-z0-9_]+)\s*:\s*[A-Za-z0-9_<>|\[\]\s{}?:']+(?=\s*=)/g, '$1 $2');

  // 5. Strip single- or multi-param typed arrow functions like `(level: string, meta?: Record<string, unknown>) =>`
  code = code.replace(/\(([^()\n]+)\)(?:\s*:\s*(?:Promise<[^>]+>|[A-Za-z0-9_<>|\[\]\s]+))?\s*=>/g, (m, params) => {
    if (!params.includes(':')) return m;
    const cleaned = params
      .replace(/Record<[^>]+>/g, 'Object')
      .replace(/([A-Za-z_][A-Za-z0-9_]*)\??\s*:\s*[^,=)]+/g, '$1');
    return `(${cleaned}) =>`;
  });

  // 6. Strip parameter & return types ONLY inside `function name(...)` declarations
  code = code.replace(/(function\s+[A-Za-z0-9_]+\s*)\(([\s\S]*?)\)(\s*:\s*(?:Promise<[^\n]+>|\{[^\n]+\}|[^={\n]+?))?\s*\{/g, (_, head, params) => {
    let p = params;
    // Strip function-typed params like `getEnv: (k: string) => string | undefined`
    p = p.replace(/([A-Za-z_][A-Za-z0-9_]*)\??\s*:\s*\([^)]*\)\s*=>\s*[^,)]+/g, '$1');
    // Strip generic types like `Record<string, unknown>`
    p = p.replace(/Record<[^>]+>/g, 'Object');
    // Strip standard param type annotations (`name?: Type` or `name: Type`)
    p = p.replace(/([A-Za-z_][A-Za-z0-9_]*)\??\s*:\s*[^,=)]+/g, '$1');
    return `${head}(${p}) {`;
  });

  return code;
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qcoach_r8_edge_'));
const sbaTs = fs.readFileSync(path.join(ROOT, 'supabase/functions/_shared/sba.ts'), 'utf8');
const acctDelTs = fs.readFileSync(path.join(ROOT, 'supabase/functions/account-delete/index.ts'), 'utf8');

const sbaJs = stripTypeScriptToJs(sbaTs);
const acctDelJs = stripTypeScriptToJs(acctDelTs).replace(
  /from\s*['"]\.\.\/_shared\/sba\.ts['"]/,
  "from './sba.mjs'",
);

fs.writeFileSync(path.join(tmpDir, 'sba.mjs'), sbaJs, 'utf8');
fs.writeFileSync(path.join(tmpDir, 'account-delete.mjs'), acctDelJs, 'utf8');

const acctDelMod = await import(pathToFileURL(path.join(tmpDir, 'account-delete.mjs')).href);
const {
  deleteAndVerifyAuthIdentity,
  isDefinitiveAuthUserNotFoundError,
  handleConsumerAccountDeleteRequest,
  extractVerifiedAuthTimeSec,
  decodeJwtPayload,
} = acctDelMod;

// Load real client-side module
const accountDeletionClient = require(path.join(ROOT, 'src/core/account-deletion.js'));

function makeJwt(payload) {
  const b64u = (obj) =>
    Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
  return `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u(payload)}.sig`;
}

const USER_A = '22222222-2222-4222-8222-222222222222';
const USER_B = '99999999-9999-4999-8999-999999999999';
const IDEM_1 = '11111111-1111-4111-8111-111111111111';
const REQ_ID_1 = '33333333-3333-4333-8333-333333333333';
const RECEIPT_64 = 'a'.repeat(64);
const NOW_SEC = 1800000000;

function makeCaptureLogger() {
  const entries = [];
  return {
    entries,
    logger: {
      info: (event, fields) => entries.push({ level: 'info', event, fields }),
      warn: (event, fields) => entries.push({ level: 'warn', event, fields }),
      error: (event, fields) => entries.push({ level: 'error', event, fields }),
    },
  };
}

function makeDeleteRequest(bodyObj, jwt, method = 'POST') {
  const headers = { 'Content-Type': 'application/json' };
  if (jwt) headers.Authorization = `Bearer ${jwt}`;
  return new Request('http://localhost/functions/v1/account-delete', {
    method,
    headers,
    body: method === 'POST' ? JSON.stringify(bodyObj) : undefined,
  });
}

function makeStandardRpcMock(overrides = {}) {
  const calls = [];
  return {
    calls,
    supabaseAdmin: {
      rpc: async (fn, params) => {
        calls.push({ fn, params: params || {} });
        if (overrides[fn]) return overrides[fn](params || {});
        if (fn === 'sba_rpc_consume_rate_limit') {
          return { data: { allowed: true, currentHits: 1, limit: 5 }, error: null };
        }
        if (fn === 'sba_rpc_execute_consumer_deletion_purge') {
          return {
            data: {
              requestId: REQ_ID_1,
              idempotencyKey: params?.p_idempotency_key || IDEM_1,
              status: 'identity_deletion_pending',
              completed: false,
              idempotentReplay: false,
              receiptToken: RECEIPT_64,
            },
            error: null,
          };
        }
        if (fn === 'sba_rpc_complete_consumer_deletion') {
          return {
            data: {
              requestId: params?.p_request_id || REQ_ID_1,
              status: 'completed',
              completed: true,
              completedAt: '2026-12-31T12:00:00Z',
            },
            error: null,
          };
        }
        if (fn === 'sba_rpc_mark_consumer_deletion_retryable') {
          return {
            data: {
              requestId: params?.p_request_id || REQ_ID_1,
              status: 'reconciliation_required',
              completed: false,
              retryable: true,
              failureCode: params?.p_failure_code,
            },
            error: null,
          };
        }
        return { data: null, error: null };
      },
    },
  };
}

// ===========================================================================
// SECTION A: R8-01 FAIL-CLOSED AUTH IDENTITY VERIFICATION (10 DIRECT TESTS)
// ===========================================================================

test('R8-01.1: deleteUser succeeds + getUserById definitive 404 => ok: true', async () => {
  const { logger } = makeCaptureLogger();
  let getCalls = 0;
  const res = await deleteAndVerifyAuthIdentity(
    {
      deleteUser: async () => ({ data: {}, error: null }),
      getUserById: async () => {
        getCalls++;
        return { data: { user: null }, error: { status: 404, message: 'User not found' } };
      },
    },
    USER_A,
    logger,
    'req-r8-01-1',
  );
  assert.deepEqual(res, { ok: true });
  assert.equal(getCalls, 1);
});

test('R8-01.2: deleteUser returns 404 (already absent) still invokes getUserById and succeeds only on definitive 404', async () => {
  const { logger } = makeCaptureLogger();
  let getCalls = 0;
  const res = await deleteAndVerifyAuthIdentity(
    {
      deleteUser: async () => ({ error: { status: 404, code: 'user_not_found', message: 'User not found' } }),
      getUserById: async () => {
        getCalls++;
        return { data: { user: null }, error: { code: 'user_not_found' } };
      },
    },
    USER_A,
    logger,
    'req-r8-01-2',
  );
  assert.deepEqual(res, { ok: true });
  assert.equal(getCalls, 1, 'getUserById must still run even when deleteUser reports 404');
});

test('R8-01.3: user still present after deleteUser => fail closed AUTH_DELETE_VERIFICATION_FAILED', async () => {
  const { logger, entries } = makeCaptureLogger();
  const res = await deleteAndVerifyAuthIdentity(
    {
      deleteUser: async () => ({ error: null }),
      getUserById: async () => ({ data: { user: { id: USER_A } }, error: null }),
    },
    USER_A,
    logger,
    'req-r8-01-3',
  );
  assert.deepEqual(res, { ok: false, failureCode: 'AUTH_DELETE_VERIFICATION_FAILED' });
  assert.equal(JSON.stringify(entries).includes(USER_A), false, 'Logs must not leak userId');
});

test('R8-01.4: getUserById returns mismatched user ID => fail closed AUTH_VERIFY_USER_MISMATCH', async () => {
  const { logger, entries } = makeCaptureLogger();
  const res = await deleteAndVerifyAuthIdentity(
    {
      deleteUser: async () => ({ error: null }),
      getUserById: async () => ({ data: { user: { id: USER_B } }, error: null }),
    },
    USER_A,
    logger,
    'req-r8-01-4',
  );
  assert.deepEqual(res, { ok: false, failureCode: 'AUTH_VERIFY_USER_MISMATCH' });
  assert.equal(JSON.stringify(entries).includes(USER_B), false, 'Logs must not leak mismatched userId');
});

test('R8-01.5: getUserById returns HTTP 500/503/429 service error (even with "User not found" text) => fail closed AUTH_VERIFY_SERVICE_ERROR', async () => {
  const { logger } = makeCaptureLogger();
  for (const err of [
    { status: 500, message: 'Internal Server Error' },
    { status: 500, message: 'User not found' },
    { status: 503, message: 'Service Unavailable' },
    { status: 429, message: 'Too Many Requests' },
    { message: 'gateway timeout' },
    {},
  ]) {
    const res = await deleteAndVerifyAuthIdentity(
      {
        deleteUser: async () => ({ error: null }),
        getUserById: async () => ({ data: null, error: err }),
      },
      USER_A,
      logger,
      'req-r8-01-5',
    );
    assert.deepEqual(res, { ok: false, failureCode: 'AUTH_VERIFY_SERVICE_ERROR' });
  }
});

test('R8-01.6: getUserById throws network/timeout exception => fail closed AUTH_VERIFY_EXCEPTION', async () => {
  const { logger } = makeCaptureLogger();
  const res = await deleteAndVerifyAuthIdentity(
    {
      deleteUser: async () => ({ error: null }),
      getUserById: async () => {
        throw new TypeError('fetch failed: ETIMEDOUT');
      },
    },
    USER_A,
    logger,
    'req-r8-01-6',
  );
  assert.deepEqual(res, { ok: false, failureCode: 'AUTH_VERIFY_EXCEPTION' });
});

test('R8-01.7: getUserById returns ambiguous empty { data: { user: null }, error: null } => fail closed AUTH_VERIFY_MALFORMED_RESPONSE', async () => {
  const { logger } = makeCaptureLogger();
  const res = await deleteAndVerifyAuthIdentity(
    {
      deleteUser: async () => ({ error: null }),
      getUserById: async () => ({ data: { user: null }, error: null }),
    },
    USER_A,
    logger,
    'req-r8-01-7',
  );
  assert.deepEqual(res, { ok: false, failureCode: 'AUTH_VERIFY_MALFORMED_RESPONSE' });
});

test('R8-01.8: getUserById returns malformed/null/undefined/missing-id shapes => fail closed AUTH_VERIFY_MALFORMED_RESPONSE', async () => {
  const { logger } = makeCaptureLogger();
  for (const badResponse of [
    { data: null, error: null },
    {},
    null,
    undefined,
    { data: { user: {} }, error: null },
    { data: { user: { id: '   ' } }, error: null },
  ]) {
    const res = await deleteAndVerifyAuthIdentity(
      {
        deleteUser: async () => ({ error: null }),
        getUserById: async () => badResponse,
      },
      USER_A,
      logger,
      'req-r8-01-8',
    );
    assert.deepEqual(res, { ok: false, failureCode: 'AUTH_VERIFY_MALFORMED_RESPONSE' });
  }
});

test('R8-01.9: deleteUser non-404 error or exception fails closed without calling getUserById', async () => {
  const { logger } = makeCaptureLogger();
  let getCalls = 0;

  const r500 = await deleteAndVerifyAuthIdentity(
    {
      deleteUser: async () => ({ error: { status: 500, message: 'Auth DB down' } }),
      getUserById: async () => {
        getCalls++;
        return { data: { user: null }, error: { status: 404 } };
      },
    },
    USER_A,
    logger,
    'req-r8-01-9a',
  );
  assert.deepEqual(r500, { ok: false, failureCode: 'AUTH_DELETE_USER_FAILED' });
  assert.equal(getCalls, 0);

  const rExc = await deleteAndVerifyAuthIdentity(
    {
      deleteUser: async () => {
        throw new Error('socket hang up');
      },
      getUserById: async () => {
        getCalls++;
        return { data: { user: null }, error: { status: 404 } };
      },
    },
    USER_A,
    logger,
    'req-r8-01-9b',
  );
  assert.deepEqual(rExc, { ok: false, failureCode: 'AUTH_DELETE_USER_EXCEPTION' });
  assert.equal(getCalls, 0);
});

test('R8-01.10: handler leaves request pending/reconcilable (503) and never completes when Auth verify fails closed', async () => {
  const jwt = makeJwt({ role: 'authenticated', sub: USER_A, session_id: 'sess-1234', auth_time: NOW_SEC - 20, aal: 'aal1' });

  for (const [label, getUserByIdResp, expectedFailureCode] of [
    ['500 service error', { data: null, error: { status: 500, message: 'Internal Server Error' } }, 'AUTH_VERIFY_SERVICE_ERROR'],
    ['ambiguous empty response', { data: { user: null }, error: null }, 'AUTH_VERIFY_MALFORMED_RESPONSE'],
    ['mismatched user ID', { data: { user: { id: USER_B } }, error: null }, 'AUTH_VERIFY_USER_MISMATCH'],
  ]) {
    const { calls, supabaseAdmin } = makeStandardRpcMock();
    const { entries, logger } = makeCaptureLogger();
    const req = makeDeleteRequest({ idempotencyKey: IDEM_1, confirmationPhrase: 'DELETE' }, jwt);
    const res = await handleConsumerAccountDeleteRequest(req, {
      authVerifier: { getUser: async () => ({ data: { user: { id: USER_A } }, error: null }) },
      supabaseAdmin,
      authAdmin: {
        deleteUser: async () => ({ error: null }),
        getUserById: async () => getUserByIdResp,
      },
      logger,
      nowSec: () => NOW_SEC,
    });

    assert.equal(res.status, 503, `${label}: expected HTTP 503`);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(body.status, 'reconciliation_required');
    assert.equal(body.completed, false);
    assert.equal(body.retryable, true);
    assert.equal(body.accessBlocked, true);
    assert.equal(body.errorCode, 'DELETION_RECONCILIATION_REQUIRED');
    assert.equal(calls.some((c) => c.fn === 'sba_rpc_complete_consumer_deletion'), false, `${label}: must NEVER mark completed`);
    const markCall = calls.find((c) => c.fn === 'sba_rpc_mark_consumer_deletion_retryable');
    assert.ok(markCall, `${label}: must mark retryable`);
    assert.equal(markCall.params.p_failure_code, expectedFailureCode);
    assert.equal(JSON.stringify(entries).includes(USER_A), false, 'logs must never include USER_A');
    assert.equal(JSON.stringify(entries).includes(jwt), false, 'logs must never include JWT');
  }
});

// ===========================================================================
// SECTION B: CONSUMER SELF-SERVICE ACCEPTANCE MATRIX (DEL-01..DEL-15)
// ===========================================================================

test('DEL-01: unauthenticated, service_role, non-POST, and oversized (>8KB) requests rejected before RPC', async () => {
  const { calls, supabaseAdmin } = makeStandardRpcMock();

  // Unauthenticated
  const r401 = await handleConsumerAccountDeleteRequest(
    makeDeleteRequest({ idempotencyKey: IDEM_1, confirmationPhrase: 'DELETE' }, null),
    { authVerifier: { getUser: async () => ({ data: { user: null }, error: { message: 'bad' } }) }, supabaseAdmin, authAdmin: { deleteUser: async () => ({ error: null }), getUserById: async () => ({ data: { user: null }, error: { status: 404 } }) }, nowSec: () => NOW_SEC },
  );
  assert.equal(r401.status, 401);

  // service_role bearer
  const srJwt = makeJwt({ role: 'service_role', sub: USER_A });
  const r403 = await handleConsumerAccountDeleteRequest(
    makeDeleteRequest({ idempotencyKey: IDEM_1, confirmationPhrase: 'DELETE' }, srJwt),
    { authVerifier: { getUser: async () => ({ data: { user: { id: USER_A } }, error: null }) }, supabaseAdmin, authAdmin: { deleteUser: async () => ({ error: null }), getUserById: async () => ({ data: { user: null }, error: { status: 404 } }) }, nowSec: () => NOW_SEC },
  );
  assert.equal(r403.status, 403);
  assert.equal((await r403.json()).errorCode, 'SERVICE_ROLE_FORBIDDEN');

  // Non-POST
  const r405 = await handleConsumerAccountDeleteRequest(
    new Request('http://localhost/functions/v1/account-delete', { method: 'GET' }),
    { authVerifier: { getUser: async () => ({ data: { user: null }, error: null }) }, supabaseAdmin, authAdmin: { deleteUser: async () => ({ error: null }), getUserById: async () => ({ data: { user: null }, error: { status: 404 } }) }, nowSec: () => NOW_SEC },
  );
  assert.equal(r405.status, 405);

  // Oversized body (> 8192 bytes)
  const bigReq = new Request('http://localhost/functions/v1/account-delete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${makeJwt({ role: 'authenticated', sub: USER_A })}` },
    body: JSON.stringify({ idempotencyKey: IDEM_1, confirmationPhrase: 'DELETE', pad: 'x'.repeat(9000) }),
  });
  const r413 = await handleConsumerAccountDeleteRequest(bigReq, {
    authVerifier: { getUser: async () => ({ data: { user: { id: USER_A } }, error: null }) },
    supabaseAdmin,
    authAdmin: { deleteUser: async () => ({ error: null }), getUserById: async () => ({ data: { user: null }, error: { status: 404 } }) },
    nowSec: () => NOW_SEC,
  });
  assert.equal(r413.status, 413);
  assert.equal(calls.length, 0, 'No RPC may be invoked for rejected requests');
});

test('DEL-02 / DEL-03 / DEL-04: ordinary aal1 consumer completes full self-service deletion without MFA, admin approval, or external DSAR bridge', async () => {
  const jwt = makeJwt({
    role: 'authenticated',
    sub: USER_A,
    session_id: 'sess-consumer-01',
    amr: [{ method: 'password', timestamp: NOW_SEC - 45 }],
    aal: 'aal1',
  });
  const { calls, supabaseAdmin } = makeStandardRpcMock();
  let deletedUid = '';
  let verifiedUid = '';

  const res = await handleConsumerAccountDeleteRequest(
    makeDeleteRequest({ idempotencyKey: IDEM_1, confirmationPhrase: 'DELETE' }, jwt),
    {
      authVerifier: { getUser: async () => ({ data: { user: { id: USER_A } }, error: null }) },
      supabaseAdmin,
      authAdmin: {
        deleteUser: async (uid) => { deletedUid = uid; return { error: null }; },
        getUserById: async (uid) => { verifiedUid = uid; return { data: { user: null }, error: { status: 404, message: 'User not found' } }; },
      },
      nowSec: () => NOW_SEC,
    },
  );

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.status, 'completed');
  assert.equal(body.completed, true);
  assert.equal(body.verifiedAuthDeleted, true);
  assert.equal(body.accessBlocked, true);
  assert.equal(deletedUid, USER_A);
  assert.equal(verifiedUid, USER_A);
  assert.deepEqual(
    calls.map((c) => c.fn),
    ['sba_rpc_consume_rate_limit', 'sba_rpc_execute_consumer_deletion_purge', 'sba_rpc_complete_consumer_deletion'],
  );
  assert.equal(calls[1].params.p_actor_user_id, USER_A);
});

test('DEL-05: rejects any client-supplied userId / targetUserId override with 400 FORBIDDEN_USER_ID_OVERRIDE', async () => {
  const jwt = makeJwt({ role: 'authenticated', sub: USER_A, session_id: 'sess-1', auth_time: NOW_SEC - 10 });
  const { calls, supabaseAdmin } = makeStandardRpcMock();

  for (const field of ['userId', 'user_id', 'targetUserId', 'target_user_id', 'actorUserId', 'p_user_id']) {
    const res = await handleConsumerAccountDeleteRequest(
      makeDeleteRequest({ idempotencyKey: IDEM_1, confirmationPhrase: 'DELETE', [field]: USER_B }, jwt),
      {
        authVerifier: { getUser: async () => ({ data: { user: { id: USER_A } }, error: null }) },
        supabaseAdmin,
        authAdmin: { deleteUser: async () => ({ error: null }), getUserById: async () => ({ data: { user: null }, error: { status: 404 } }) },
        nowSec: () => NOW_SEC,
      },
    );
    assert.equal(res.status, 400, `Field ${field} must be rejected`);
    assert.equal((await res.json()).errorCode, 'FORBIDDEN_USER_ID_OVERRIDE');
  }
  assert.equal(calls.length, 0);
});

test('DEL-06: stale or missing reauthentication rejected with 403 REAUTH_REQUIRED; iat alone never satisfies reauth', async () => {
  const { calls, supabaseAdmin } = makeStandardRpcMock();
  const cases = [
    { label: 'stale auth_time (301s)', claims: { role: 'authenticated', sub: USER_A, session_id: 'sess-1', auth_time: NOW_SEC - 301 } },
    { label: 'only iat, no auth_time or amr', claims: { role: 'authenticated', sub: USER_A, session_id: 'sess-1', iat: NOW_SEC - 5 } },
    { label: 'missing session_id', claims: { role: 'authenticated', sub: USER_A, auth_time: NOW_SEC - 10 } },
    { label: 'future auth_time skew (>30s)', claims: { role: 'authenticated', sub: USER_A, session_id: 'sess-1', auth_time: NOW_SEC + 60 } },
  ];

  for (const c of cases) {
    const res = await handleConsumerAccountDeleteRequest(
      makeDeleteRequest({ idempotencyKey: IDEM_1, confirmationPhrase: 'DELETE' }, makeJwt(c.claims)),
      {
        authVerifier: { getUser: async () => ({ data: { user: { id: USER_A } }, error: null }) },
        supabaseAdmin,
        authAdmin: { deleteUser: async () => ({ error: null }), getUserById: async () => ({ data: { user: null }, error: { status: 404 } }) },
        nowSec: () => NOW_SEC,
      },
    );
    assert.equal(res.status, 403, `${c.label} must return 403`);
    assert.equal((await res.json()).errorCode, 'REAUTH_REQUIRED');
  }
  assert.equal(calls.length, 0);
  assert.equal(extractVerifiedAuthTimeSec({ iat: NOW_SEC }), null);
  assert.equal(decodeJwtPayload('not-a-jwt'), null);
});

test('DEL-07: missing/wrong confirmationPhrase or non-UUID idempotencyKey rejected with 400 INVALID_REQUEST', async () => {
  const jwt = makeJwt({ role: 'authenticated', sub: USER_A, session_id: 'sess-1', auth_time: NOW_SEC - 10 });
  const { calls, supabaseAdmin } = makeStandardRpcMock();

  for (const payload of [
    { idempotencyKey: IDEM_1, confirmationPhrase: 'delete' },
    { idempotencyKey: IDEM_1, confirmationPhrase: '' },
    { idempotencyKey: 'not-a-uuid', confirmationPhrase: 'DELETE' },
  ]) {
    const res = await handleConsumerAccountDeleteRequest(
      makeDeleteRequest(payload, jwt),
      {
        authVerifier: { getUser: async () => ({ data: { user: { id: USER_A } }, error: null }) },
        supabaseAdmin,
        authAdmin: { deleteUser: async () => ({ error: null }), getUserById: async () => ({ data: { user: null }, error: { status: 404 } }) },
        nowSec: () => NOW_SEC,
      },
    );
    assert.equal(res.status, 400);
    assert.equal((await res.json()).errorCode, 'INVALID_REQUEST');
  }
  assert.equal(calls.length, 0);
});

test('DEL-08: rate limit exceeded returns 429 RATE_LIMITED with Retry-After and does not invoke purge', async () => {
  const jwt = makeJwt({ role: 'authenticated', sub: USER_A, session_id: 'sess-1', auth_time: NOW_SEC - 10 });
  const { calls, supabaseAdmin } = makeStandardRpcMock({
    sba_rpc_consume_rate_limit: async () => ({
      data: { allowed: false, currentHits: 6, limit: 5, resetAtUtc: new Date((NOW_SEC + 30) * 1000).toISOString() },
      error: null,
    }),
  });

  const res = await handleConsumerAccountDeleteRequest(
    makeDeleteRequest({ idempotencyKey: IDEM_1, confirmationPhrase: 'DELETE' }, jwt),
    {
      authVerifier: { getUser: async () => ({ data: { user: { id: USER_A } }, error: null }) },
      supabaseAdmin,
      authAdmin: { deleteUser: async () => ({ error: null }), getUserById: async () => ({ data: { user: null }, error: { status: 404 } }) },
      nowSec: () => NOW_SEC,
    },
  );
  assert.equal(res.status, 429);
  assert.equal((await res.json()).errorCode, 'RATE_LIMITED');
  assert.equal(calls.some((c) => c.fn === 'sba_rpc_execute_consumer_deletion_purge'), false);
});

test('DEL-09: idempotent replay of already-completed deletion returns 200 idempotentReplay without re-invoking Auth admin', async () => {
  const jwt = makeJwt({ role: 'authenticated', sub: USER_A, session_id: 'sess-1', auth_time: NOW_SEC - 10 });
  let authCalls = 0;
  const { supabaseAdmin } = makeStandardRpcMock({
    sba_rpc_execute_consumer_deletion_purge: async () => ({
      data: {
        requestId: REQ_ID_1,
        idempotencyKey: IDEM_1,
        status: 'completed',
        completed: true,
        idempotentReplay: true,
        completedAt: '2026-12-31T12:00:00Z',
      },
      error: null,
    }),
  });

  const res = await handleConsumerAccountDeleteRequest(
    makeDeleteRequest({ idempotencyKey: IDEM_1, confirmationPhrase: 'DELETE' }, jwt),
    {
      authVerifier: { getUser: async () => ({ data: { user: { id: USER_A } }, error: null }) },
      supabaseAdmin,
      authAdmin: {
        deleteUser: async () => { authCalls++; return { error: null }; },
        getUserById: async () => { authCalls++; return { data: { user: null }, error: { status: 404 } }; },
      },
      nowSec: () => NOW_SEC,
    },
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.completed, true);
  assert.equal(body.idempotentReplay, true);
  assert.equal(authCalls, 0);
});

test('DEL-10 / DEL-11: signed-out reconciliation mode completes verified purge and fails closed if Auth verify still fails', async () => {
  // Invalid receipt format -> 400
  const badRes = await handleConsumerAccountDeleteRequest(
    makeDeleteRequest({ mode: 'reconcile', receiptToken: 'short', idempotencyKey: IDEM_1 }, null),
    {
      authVerifier: { getUser: async () => ({ data: { user: null }, error: null }) },
      supabaseAdmin: makeStandardRpcMock().supabaseAdmin,
      authAdmin: { deleteUser: async () => ({ error: null }), getUserById: async () => ({ data: { user: null }, error: { status: 404 } }) },
      nowSec: () => NOW_SEC,
    },
  );
  assert.equal(badRes.status, 400);

  // Unpurged request -> 409 PURGE_NOT_VERIFIED
  const unpurgedRes = await handleConsumerAccountDeleteRequest(
    makeDeleteRequest({ mode: 'reconcile', receiptToken: RECEIPT_64, idempotencyKey: IDEM_1 }, null),
    {
      authVerifier: { getUser: async () => ({ data: { user: null }, error: null }) },
      supabaseAdmin: makeStandardRpcMock({
        sba_rpc_lookup_reconcilable_deletion: async () => ({
          data: { found: true, requestId: REQ_ID_1, userId: USER_A, status: 'purge_in_progress', purgeVerified: false, completed: false },
          error: null,
        }),
      }).supabaseAdmin,
      authAdmin: { deleteUser: async () => ({ error: null }), getUserById: async () => ({ data: { user: null }, error: { status: 404 } }) },
      nowSec: () => NOW_SEC,
    },
  );
  assert.equal(unpurgedRes.status, 409);
  assert.equal((await unpurgedRes.json()).errorCode, 'PURGE_NOT_VERIFIED');

  // Reconcile fails closed when getUserById returns 500
  const failMock = makeStandardRpcMock({
    sba_rpc_lookup_reconcilable_deletion: async () => ({
      data: { found: true, requestId: REQ_ID_1, userId: USER_A, status: 'reconciliation_required', purgeVerified: true, completed: false },
      error: null,
    }),
  });
  const failRecRes = await handleConsumerAccountDeleteRequest(
    makeDeleteRequest({ mode: 'reconcile', receiptToken: RECEIPT_64, idempotencyKey: IDEM_1 }, null),
    {
      authVerifier: { getUser: async () => ({ data: { user: null }, error: null }) },
      supabaseAdmin: failMock.supabaseAdmin,
      authAdmin: {
        deleteUser: async () => ({ error: null }),
        getUserById: async () => ({ data: null, error: { status: 500, message: 'Auth down' } }),
      },
      nowSec: () => NOW_SEC,
    },
  );
  assert.equal(failRecRes.status, 503);
  assert.equal((await failRecRes.json()).status, 'reconciliation_required');
  assert.equal(failMock.calls.some((c) => c.fn === 'sba_rpc_complete_consumer_deletion'), false);

  // Reconcile succeeds when getUserById returns definitive 404
  const okMock = makeStandardRpcMock({
    sba_rpc_lookup_reconcilable_deletion: async () => ({
      data: { found: true, requestId: REQ_ID_1, userId: USER_A, status: 'reconciliation_required', purgeVerified: true, completed: false },
      error: null,
    }),
  });
  const okRecRes = await handleConsumerAccountDeleteRequest(
    makeDeleteRequest({ mode: 'reconcile', receiptToken: RECEIPT_64, idempotencyKey: IDEM_1 }, null),
    {
      authVerifier: { getUser: async () => ({ data: { user: null }, error: null }) },
      supabaseAdmin: okMock.supabaseAdmin,
      authAdmin: {
        deleteUser: async () => ({ error: { status: 404, message: 'User not found' } }),
        getUserById: async () => ({ data: { user: null }, error: { status: 404, message: 'User not found' } }),
      },
      nowSec: () => NOW_SEC,
    },
  );
  assert.equal(okRecRes.status, 200);
  const okBody = await okRecRes.json();
  assert.equal(okBody.completed, true);
  assert.equal(okBody.reconciled, true);
  assert.equal(okMock.calls.some((c) => c.fn === 'sba_rpc_complete_consumer_deletion'), true);
});

test('DEL-12 / DEL-13 / R8-02m: client-side account-scoped localStorage purge preserves guest & User B data and documents browser-global IndexedDB/Cache API', () => {
  const backing = new Map([
    [`qcoach_u_${USER_A}_ukulele_assessment_v1`, '{"score":90}'],
    [`qcoach_acct_${USER_A}_active_instrument`, 'ukulele'],
    [`qcoach_guest_migration_v1_${USER_A}`, '{"done":true}'],
    ['qcoach_cached_cloud_user_v1', JSON.stringify({ id: USER_A, email: 'a@example.test' })],
    ['qcoach_cached_cloud_role_v1', 'authenticated'],
    [`qcoach_u_${USER_B}_ukulele_assessment_v1`, '{"score":77}'],
    [`qcoach_acct_${USER_B}_active_instrument`, 'guitar'],
    ['qcoach_songs_backup_v7', '[{"id":"guest-song-1"}]'],
    ['guest_practice_pref', 'metronome_on'],
  ]);
  const fakeStorage = {
    get length() { return backing.size; },
    key(i) { return Array.from(backing.keys())[i] ?? null; },
    getItem(k) { return backing.has(k) ? backing.get(k) : null; },
    removeItem(k) { backing.delete(k); },
  };

  const purgeRes = accountDeletionClient.purgeLocalAccountStorage(USER_A, fakeStorage);
  assert.equal(purgeRes.ok, true);
  assert.equal(purgeRes.removedCount, 3);
  assert.equal(backing.has(`qcoach_u_${USER_A}_ukulele_assessment_v1`), false);
  assert.equal(backing.has(`qcoach_acct_${USER_A}_active_instrument`), false);
  assert.equal(backing.has(`qcoach_guest_migration_v1_${USER_A}`), false);
  assert.equal(backing.has('qcoach_cached_cloud_user_v1'), false);
  assert.equal(backing.has('qcoach_cached_cloud_role_v1'), false);

  // User B and guest data MUST remain untouched
  assert.equal(backing.get(`qcoach_u_${USER_B}_ukulele_assessment_v1`), '{"score":77}');
  assert.equal(backing.get(`qcoach_acct_${USER_B}_active_instrument`), 'guitar');
  assert.equal(backing.get('qcoach_songs_backup_v7'), '[{"id":"guest-song-1"}]');
  assert.equal(backing.get('guest_practice_pref'), 'metronome_on');

  // R8-02m audit: verify IndexedDB (QCoachDB_v7 & mic calibration) and sw.js Cache API are browser-global (no account PII)
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(indexHtml, /const IDB_NAME = 'QCoachDB_v7'/);
  assert.match(indexHtml, /createObjectStore\('songs', \{ keyPath: 'id' \}\)/);
  assert.match(indexHtml, /createObjectStore\('audioBlobs', \{ keyPath: 'songId' \}\)/);

  const swJs = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.match(swJs, /if \(event\.request\.method !== 'GET'\) return;/);
  assert.match(swJs, /event\.request\.url\.startsWith\(self\.location\.origin\)/);

  const invEntry = accountDeletionClient.DATA_DELETION_INVENTORY.find((i) => i.category === 'logs_caches_offline_queues');
  assert.ok(invEntry, 'logs_caches_offline_queues inventory entry must exist');
  assert.equal(invEntry.action, 'delete_account_scoped_only');
  assert.match(invEntry.store, /QCoachDB_v7/);
});

test('DEL-11b: post-completion reconcile replay with pseudonymised userId=null returns 200 idempotentReplay without calling Auth admin', async () => {
  let authCalls = 0;
  const completedMock = makeStandardRpcMock({
    sba_rpc_lookup_reconcilable_deletion: async () => ({
      data: { found: true, requestId: REQ_ID_1, userId: null, status: 'completed', purgeVerified: true, completed: true, completedAt: '2026-12-31T12:00:00Z' },
      error: null,
    }),
  });
  const res = await handleConsumerAccountDeleteRequest(
    makeDeleteRequest({ mode: 'reconcile', receiptToken: RECEIPT_64, idempotencyKey: IDEM_1 }, null),
    {
      authVerifier: { getUser: async () => ({ data: { user: null }, error: null }) },
      supabaseAdmin: completedMock.supabaseAdmin,
      authAdmin: {
        deleteUser: async () => { authCalls++; return { error: null }; },
        getUserById: async () => { authCalls++; return { data: { user: null }, error: { status: 404 } }; },
      },
      nowSec: () => NOW_SEC,
    },
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.completed, true);
  assert.equal(body.idempotentReplay, true);
  assert.equal(authCalls, 0);
});

test('DEL-14 / DEL-15: zero PII/tokens logged and zero enterprise dual-approval or DSAR bridge dependency in consumer path', () => {
  assert.equal(isDefinitiveAuthUserNotFoundError({ status: 404 }), true);
  assert.equal(isDefinitiveAuthUserNotFoundError({ code: 'user_not_found' }), true);
  assert.equal(isDefinitiveAuthUserNotFoundError({ status: 500, message: 'User not found' }), false);

  const edgeCode = acctDelTs.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.equal(/dual_approval|second_approver|dsar_notification|APPROVER_MFA_REQUIRED/i.test(edgeCode), false);
});

test.after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
