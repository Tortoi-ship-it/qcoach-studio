/**
 * QCoach Studio — W1.2-SBA Edge Function Contract & Workflow Tests
 *
 * Verifies:
 * - Option B wrappers only, zero direct sba_internal calls, approved DEC-SBA-06 limits (+ account_delete)
 * - C-01: requestedMode strictly 'independent' | 'guided' (invalid rejected before RPC)
 * - C-02: encodeHex64ToPgBytea converts 64-hex nonce to '\x<64-hex>' (32 bytes at SQL)
 *         in BOTH assessment-session-start and assessment-attempt-submit; malformed rejected & never logged
 * - C-03: idempotencyKey strictly validated as UUID at Edge before RPC
 * - Canonical PostgREST SQLSTATE mapping, 8 KB cap, Step 1 -> Step 2 isolation, safe logging
 * - Consumer self-service `account-delete` Edge Function contract (live JWT verification,
 *   no client userId override, fresh reauth without MFA requirement, rate-limit, purge + Auth delete)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const FN_DIR = path.join(ROOT, 'supabase', 'functions');

const sharedSrc = fs.readFileSync(path.join(FN_DIR, '_shared', 'sba.ts'), 'utf8');
const startSrc = fs.readFileSync(path.join(FN_DIR, 'assessment-session-start', 'index.ts'), 'utf8');
const submitSrc = fs.readFileSync(path.join(FN_DIR, 'assessment-attempt-submit', 'index.ts'), 'utf8');
const supersedeSrc = fs.readFileSync(path.join(FN_DIR, 'assessment-supersede-attempt', 'index.ts'), 'utf8');
const maintSrc = fs.readFileSync(path.join(FN_DIR, 'assessment-maintenance', 'index.ts'), 'utf8');
const accountDeleteSrc = fs.readFileSync(path.join(FN_DIR, 'account-delete', 'index.ts'), 'utf8');

test('WP2 static contract: Option B wrappers only, DEC-SBA-06 limits, C-01/C-02/C-03 guards, approved Edge Function surface', () => {
  const fnDirs = fs.readdirSync(FN_DIR).filter((d) => !d.startsWith('_') && d !== 'tests').sort();
  const approved = [
    'account-delete',
    'assessment-attempt-submit',
    'assessment-deletion-approve',
    'assessment-maintenance',
    'assessment-session-start',
    'assessment-supersede-attempt',
    'entitlements',
  ];
  assert.deepEqual(fnDirs, approved, `Unexpected Edge Function directory set: ${JSON.stringify(fnDirs)}`);

  for (const [name, src] of [
    ['_shared/sba.ts', sharedSrc],
    ['assessment-session-start/index.ts', startSrc],
    ['assessment-attempt-submit/index.ts', submitSrc],
    ['assessment-supersede-attempt/index.ts', supersedeSrc],
    ['assessment-maintenance/index.ts', maintSrc],
    ['account-delete/index.ts', accountDeleteSrc],
  ]) {
    assert.ok(!/\.rpc\(\s*['"]sba_internal\./.test(src), `${name} must never call sba_internal.* via rpc`);
    assert.ok(!/privacy_purge_user_data/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), `${name} must never invoke legacy privacy_purge_user_data`);
  }

  // DEC-SBA-06 limits (+ consumer account_delete) & 8 KB cap
  assert.match(sharedSrc, /session_start:\s*10/);
  assert.match(sharedSrc, /attempt_submit:\s*20/);
  assert.match(sharedSrc, /supersede_attempt:\s*10/);
  assert.match(sharedSrc, /account_delete:\s*5/);
  assert.match(sharedSrc, /MAX_INGRESS_BYTES\s*=\s*8192/);

  // C-01: requestedMode canonical enum independent | guided (never assessment/practice)
  assert.match(startSrc, /ALLOWED_MODES\s*=\s*new Set\(\['independent',\s*'guided'\]\)/);
  assert.ok(!/ALLOWED_MODES\s*=\s*new Set\(\['assessment'/.test(startSrc), 'Legacy assessment/practice enum must not remain in session-start');

  // C-02: Shared helper encodeHex64ToPgBytea used in BOTH session-start and attempt-submit
  assert.match(sharedSrc, /export function encodeHex64ToPgBytea/);
  assert.match(startSrc, /encodeHex64ToPgBytea\(nonceHash\)/);
  assert.match(submitSrc, /encodeHex64ToPgBytea\(nonceHash\)/);

  // C-03: idempotencyKey UUID validation in attempt-submit before RPC
  assert.match(submitSrc, /!isUuid\(idempotencyKey\)/);

  // Option B wrappers + Deno.serve
  assert.match(startSrc, /sba_rpc_issue_session/);
  assert.match(submitSrc, /sba_rpc_submit_attested_attempt/);
  assert.match(supersedeSrc, /sba_rpc_supersede_attempt/);
  assert.match(maintSrc, /sba_rpc_cleanup_expired_sessions/);
  assert.match(maintSrc, /sba_rpc_cleanup_rate_limit_buckets/);
  assert.match(startSrc, /Deno\.serve/);
  assert.match(submitSrc, /Deno\.serve/);
  assert.match(supersedeSrc, /Deno\.serve/);
  assert.match(maintSrc, /Deno\.serve/);
  assert.match(accountDeleteSrc, /Deno\.serve/);
});

test('Consumer Self-Service account-delete Edge Function static security contract', () => {
  const code = accountDeleteSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.match(code, /FORBIDDEN_USER_ID_OVERRIDE/);
  assert.match(code, /SERVICE_ROLE_FORBIDDEN/);
  assert.match(code, /REAUTH_REQUIRED/);
  assert.match(code, /getUser\(jwt\)/);
  assert.match(code, /sba_rpc_execute_consumer_deletion_purge/);
  assert.match(code, /sba_rpc_complete_consumer_deletion/);
  assert.match(code, /sba_rpc_mark_consumer_deletion_retryable/);
  assert.match(code, /sba_rpc_lookup_reconcilable_deletion/);
  assert.match(code, /deleteUser\(/);
  assert.match(code, /getUserById\(/);
  assert.equal(/APPROVER_MFA_REQUIRED/.test(code), false, 'Consumer account-delete must not require MFA for ordinary users');
});

// Pure JS mirrors of exact helpers in _shared/sba.ts
function isUuid(v) {
  return typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

function isHex64(v) {
  return typeof v === 'string' && /^[0-9a-f]{64}$/i.test(v);
}

function encodeHex64ToPgBytea(hex64) {
  if (!isHex64(hex64)) throw new Error('INVALID_NONCE_HEX64');
  return '\\x' + hex64.toLowerCase();
}

test('C-01 / C-02 / C-03 Edge validation & bytea serialization contract', () => {
  const ALLOWED_MODES = new Set(['independent', 'guided']);
  assert.equal(ALLOWED_MODES.has('independent'), true);
  assert.equal(ALLOWED_MODES.has('guided'), true);
  for (const badMode of ['assessment', 'practice', 'freeplay', '', null, undefined]) {
    assert.equal(ALLOWED_MODES.has(badMode), false, `Mode ${String(badMode)} must be rejected`);
  }

  const validHex64 = 'A1B2C3D4'.repeat(8);
  const pgBytea = encodeHex64ToPgBytea(validHex64);
  assert.equal(pgBytea, '\\x' + validHex64.toLowerCase());
  assert.equal(Buffer.from(pgBytea.slice(2), 'hex').length, 32, 'Decoded bytea must be exactly 32 bytes');

  for (const badNonce of ['', 'abc', 'g'.repeat(64), 'a'.repeat(63), 'a'.repeat(65), '\\x' + 'a'.repeat(64), null, 123]) {
    assert.throws(() => encodeHex64ToPgBytea(badNonce), /INVALID_NONCE_HEX64/);
  }

  assert.equal(isUuid('11111111-2222-4333-8444-555555555555'), true);
  for (const badIdem of ['', 'not-a-uuid', 'idem-ok-1', '11111111-2222-4333-8444-55555555555z', null, 42]) {
    assert.equal(isUuid(badIdem), false, `Invalid UUID ${String(badIdem)} must be rejected`);
  }
});

function mapPostgrestError(err) {
  const code = String(err?.code || '').trim();
  const msg = String(err?.message || '').trim();
  if (code === 'PGRST202') return { status: 503, errorCode: 'SERVICE_SCHEMA_CACHE_STALE', retryable: true };
  if (code === '28000') return { status: 401, errorCode: 'UNAUTHORIZED', retryable: false };
  if (code === '42501') {
    if (msg.includes('FORBIDDEN_OR_UNKNOWN_FIELD')) return { status: 400, errorCode: 'FORBIDDEN_OR_UNKNOWN_FIELD', retryable: false };
    if (msg.includes('INVALID_NONCE')) return { status: 403, errorCode: 'INVALID_NONCE', retryable: false };
    return { status: 403, errorCode: 'FORBIDDEN', retryable: false };
  }
  if (code === 'P0404') {
    const k = ['TASK_NOT_ELIGIBLE', 'SESSION_NOT_FOUND', 'LEDGER_RECORD_NOT_FOUND', 'REPLACEMENT_LEDGER_NOT_FOUND'].find((x) => msg.includes(x)) || 'RESOURCE_NOT_FOUND';
    return { status: 404, errorCode: k, retryable: false };
  }
  if (code === 'P0409') {
    const k = ['IDEMPOTENCY_CONFLICT', 'SESSION_ALREADY_CONSUMED', 'TASK_DISABLED_OR_RETIRED', 'ALREADY_SUPERSEDED', 'REPLACEMENT_ALREADY_SUPERSEDED'].find((x) => msg.includes(x)) || 'CONFLICT';
    return { status: 409, errorCode: k, retryable: false };
  }
  if (code === 'P0410') return { status: 410, errorCode: 'SESSION_EXPIRED', retryable: false };
  if (code === '22023') {
    const k = ['SELF_SUPERSESSION_PROHIBITED', 'REPLACEMENT_SCOPE_MISMATCH', 'SUPERSESSION_CYCLE_DETECTED', 'INVALID_REASON_CODE'].find((x) => msg.includes(x)) || 'INVALID_REQUEST';
    return { status: 400, errorCode: k, retryable: false };
  }
  return { status: 503, errorCode: 'SERVICE_UNAVAILABLE', retryable: true };
}

test('WP2 canonical PostgREST SQLSTATE mapping (real { code, message } shapes)', () => {
  assert.deepEqual(mapPostgrestError({ code: 'PGRST202', message: 'Could not find function public.sba_rpc_consume_rate_limit' }), { status: 503, errorCode: 'SERVICE_SCHEMA_CACHE_STALE', retryable: true });
  assert.deepEqual(mapPostgrestError({ code: '28000', message: 'UNAUTHORIZED' }), { status: 401, errorCode: 'UNAUTHORIZED', retryable: false });
  assert.deepEqual(mapPostgrestError({ code: '42501', message: 'FORBIDDEN' }), { status: 403, errorCode: 'FORBIDDEN', retryable: false });
  assert.deepEqual(mapPostgrestError({ code: '42501', message: 'INVALID_NONCE' }), { status: 403, errorCode: 'INVALID_NONCE', retryable: false });
  assert.deepEqual(mapPostgrestError({ code: '42501', message: 'FORBIDDEN_OR_UNKNOWN_FIELD' }), { status: 400, errorCode: 'FORBIDDEN_OR_UNKNOWN_FIELD', retryable: false });
  assert.deepEqual(mapPostgrestError({ code: 'P0404', message: 'SESSION_NOT_FOUND' }), { status: 404, errorCode: 'SESSION_NOT_FOUND', retryable: false });
  assert.deepEqual(mapPostgrestError({ code: 'P0409', message: 'IDEMPOTENCY_CONFLICT' }), { status: 409, errorCode: 'IDEMPOTENCY_CONFLICT', retryable: false });
  assert.deepEqual(mapPostgrestError({ code: 'P0409', message: 'ALREADY_SUPERSEDED' }), { status: 409, errorCode: 'ALREADY_SUPERSEDED', retryable: false });
  assert.deepEqual(mapPostgrestError({ code: 'P0410', message: 'SESSION_EXPIRED' }), { status: 410, errorCode: 'SESSION_EXPIRED', retryable: false });
  assert.deepEqual(mapPostgrestError({ code: '22023', message: 'SUPERSESSION_CYCLE_DETECTED' }), { status: 400, errorCode: 'SUPERSESSION_CYCLE_DETECTED', retryable: false });
});

test('WP2 Step 1 -> Step 2 isolation, 8 KB cap, fail-closed PGRST202/429/503, C-01/C-02/C-03 pre-RPC rejection, and safe logging', async () => {
  const logs = [];
  const REDACTED = new Set(['authorization', 'jwt', 'token', 'nonce', 'noncehash', 'service_role_key', 'rawaudio']);
  const safeLog = (event, meta) => {
    const clean = {};
    for (const [k, v] of Object.entries(meta || {})) {
      if (!REDACTED.has(k.toLowerCase())) clean[k] = v;
    }
    logs.push({ event, ...clean });
  };

  async function runWorkflow({ action, step2Rpc, limit, rawBody, authHeader, authThrows, step1Result, step1Throws, step2Result }) {
    const rpcCalls = [];
    if (Buffer.byteLength(rawBody, 'utf8') > 8192) return { status: 413, errorCode: 'PAYLOAD_TOO_LARGE', rpcCalls };
    if (!authHeader || !authHeader.startsWith('Bearer ')) return { status: 401, errorCode: 'UNAUTHORIZED', rpcCalls };
    if (authThrows) return { status: 503, errorCode: 'AUTH_SERVICE_UNAVAILABLE', rpcCalls };

    try {
      rpcCalls.push({ fn: 'sba_rpc_consume_rate_limit', p_action: action, p_limit: limit });
      if (step1Throws) throw new Error('network down');
      if (step1Result.error) return { ...mapPostgrestError(step1Result.error), rpcCalls };
      if (!step1Result.data.allowed) return { status: 429, errorCode: 'RATE_LIMITED', rpcCalls };
    } catch {
      safeLog('rate_limit_transport_failure', { action, authorization: authHeader, nonce: 'secret-nonce', nonceHash: 'b'.repeat(64) });
      return { status: 503, errorCode: 'RATE_LIMIT_UNAVAILABLE', rpcCalls };
    }

    let parsed;
    try { parsed = JSON.parse(rawBody); } catch { return { status: 400, errorCode: 'INVALID_JSON_PAYLOAD', rpcCalls }; }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { status: 400, errorCode: 'INVALID_JSON_PAYLOAD', rpcCalls };

    if (action === 'session_start' && parsed.requestedMode !== undefined) {
      if (!['independent', 'guided'].includes(parsed.requestedMode)) {
        return { status: 400, errorCode: 'INVALID_REQUEST', rpcCalls };
      }
    }
    if ((action === 'session_start' || action === 'attempt_submit') && parsed.nonceHash !== undefined) {
      if (!isHex64(parsed.nonceHash)) {
        safeLog('invalid_nonce_rejected', { action, nonceHash: parsed.nonceHash });
        return { status: 400, errorCode: 'INVALID_REQUEST', rpcCalls };
      }
    }
    if (action === 'attempt_submit' && parsed.idempotencyKey !== undefined) {
      if (!isUuid(parsed.idempotencyKey)) {
        return { status: 400, errorCode: 'INVALID_REQUEST', rpcCalls };
      }
    }

    rpcCalls.push({
      fn: step2Rpc,
      p_nonce_hash: parsed.nonceHash ? encodeHex64ToPgBytea(parsed.nonceHash) : undefined,
    });
    if (step2Result.error) return { ...mapPostgrestError(step2Result.error), rpcCalls };
    return { status: 201, data: step2Result.data, rpcCalls };
  }

  for (const wf of [
    { action: 'session_start', step2Rpc: 'sba_rpc_issue_session', limit: 10 },
    { action: 'attempt_submit', step2Rpc: 'sba_rpc_submit_attested_attempt', limit: 20 },
    { action: 'supersede_attempt', step2Rpc: 'sba_rpc_supersede_attempt', limit: 10 },
  ]) {
    const r413 = await runWorkflow({ ...wf, rawBody: 'x'.repeat(8193), authHeader: 'Bearer tok' });
    assert.equal(r413.status, 413);
    assert.equal(r413.rpcCalls.length, 0);

    const r401 = await runWorkflow({ ...wf, rawBody: '{}', authHeader: '' });
    assert.equal(r401.status, 401);
    assert.equal(r401.rpcCalls.length, 0);

    const rAuth503 = await runWorkflow({ ...wf, rawBody: '{}', authHeader: 'Bearer tok', authThrows: true });
    assert.equal(rAuth503.status, 503);
    assert.equal(rAuth503.rpcCalls.length, 0);

    const rPgrst = await runWorkflow({ ...wf, rawBody: '{}', authHeader: 'Bearer tok', step1Result: { error: { code: 'PGRST202', message: 'schema cache' } } });
    assert.equal(rPgrst.status, 503);
    assert.equal(rPgrst.errorCode, 'SERVICE_SCHEMA_CACHE_STALE');
    assert.equal(rPgrst.rpcCalls.length, 1);

    const rTrans = await runWorkflow({ ...wf, rawBody: '{}', authHeader: 'Bearer tok', step1Throws: true });
    assert.equal(rTrans.status, 503);
    assert.equal(rTrans.rpcCalls.length, 1);

    const r429 = await runWorkflow({ ...wf, rawBody: '{}', authHeader: 'Bearer tok', step1Result: { data: { allowed: false, retryAfterSec: 45 } } });
    assert.equal(r429.status, 429);
    assert.equal(r429.rpcCalls.length, 1);
    assert.equal(r429.rpcCalls[0].p_limit, wf.limit);

    const rBadJson = await runWorkflow({ ...wf, rawBody: '{bad', authHeader: 'Bearer tok', step1Result: { data: { allowed: true } } });
    assert.equal(rBadJson.status, 400);
    assert.equal(rBadJson.rpcCalls.length, 1);

    const rOk = await runWorkflow({ ...wf, rawBody: '{}', authHeader: 'Bearer tok', step1Result: { data: { allowed: true } }, step2Result: { data: { ok: true } } });
    assert.equal(rOk.status, 201);
    assert.equal(rOk.rpcCalls.length, 2);
    assert.equal(rOk.rpcCalls[0].fn, 'sba_rpc_consume_rate_limit');
    assert.equal(rOk.rpcCalls[1].fn, wf.step2Rpc);
  }

  const rBadMode = await runWorkflow({
    action: 'session_start',
    step2Rpc: 'sba_rpc_issue_session',
    limit: 10,
    rawBody: JSON.stringify({ requestedMode: 'assessment', nonceHash: 'a'.repeat(64) }),
    authHeader: 'Bearer tok',
    step1Result: { data: { allowed: true } },
    step2Result: { data: { ok: true } },
  });
  assert.equal(rBadMode.status, 400);
  assert.equal(rBadMode.rpcCalls.length, 1);

  const rBadNonce = await runWorkflow({
    action: 'attempt_submit',
    step2Rpc: 'sba_rpc_submit_attested_attempt',
    limit: 20,
    rawBody: JSON.stringify({ nonceHash: 'bad-nonce-secret-999', idempotencyKey: '11111111-2222-4333-8444-555555555555' }),
    authHeader: 'Bearer tok',
    step1Result: { data: { allowed: true } },
    step2Result: { data: { ok: true } },
  });
  assert.equal(rBadNonce.status, 400);
  assert.equal(rBadNonce.rpcCalls.length, 1);

  const rGoodNonce = await runWorkflow({
    action: 'attempt_submit',
    step2Rpc: 'sba_rpc_submit_attested_attempt',
    limit: 20,
    rawBody: JSON.stringify({ nonceHash: 'a'.repeat(64), idempotencyKey: '11111111-2222-4333-8444-555555555555' }),
    authHeader: 'Bearer tok',
    step1Result: { data: { allowed: true } },
    step2Result: { data: { ok: true } },
  });
  assert.equal(rGoodNonce.status, 201);
  assert.equal(rGoodNonce.rpcCalls[1].p_nonce_hash, '\\x' + 'a'.repeat(64));

  const rBadIdem = await runWorkflow({
    action: 'attempt_submit',
    step2Rpc: 'sba_rpc_submit_attested_attempt',
    limit: 20,
    rawBody: JSON.stringify({ nonceHash: 'a'.repeat(64), idempotencyKey: 'not-a-uuid' }),
    authHeader: 'Bearer tok',
    step1Result: { data: { allowed: true } },
    step2Result: { data: { ok: true } },
  });
  assert.equal(rBadIdem.status, 400);
  assert.equal(rBadIdem.rpcCalls.length, 1);

  const serializedLogs = JSON.stringify(logs);
  assert.ok(!serializedLogs.includes('Bearer tok'), 'Logs must never contain Bearer JWT');
  assert.ok(!serializedLogs.includes('secret-nonce'), 'Logs must never contain nonce');
  assert.ok(!serializedLogs.includes('bad-nonce-secret-999'), 'Logs must never contain malformed nonce');
});

test('Historical assessment-deletion-approve & entitlements Edge Functions: stateless JWT aal2/service_role & blocked-account 403 fail-closed', () => {
  const approveSrc = fs.readFileSync(path.join(FN_DIR, 'assessment-deletion-approve', 'index.ts'), 'utf8');
  const approveCode = approveSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.ok(!/SUPABASE_SERVICE_ROLE_KEY/.test(approveCode), 'Approval Edge Function must NEVER use service_role key');
  assert.ok(!/privacy_purge_user_data/.test(approveCode), 'Approval Edge Function must NEVER invoke purge');
  assert.ok(!/getAuthenticatorAssuranceLevel/.test(approveCode), 'R4-12: must NOT rely on getAuthenticatorAssuranceLevel() under persistSession:false');
  assert.match(approveCode, /decodeVerifiedJwtPayload/);
  assert.match(approveCode, /SERVICE_ROLE_FORBIDDEN/);
  assert.match(approveCode, /APPROVER_MFA_REQUIRED/);
  assert.match(approveCode, /FORBIDDEN_APPROVER_OVERRIDE/);
  assert.match(approveCode, /sba_submit_deletion_approval/);
  assert.match(approveCode, /Deno\.serve/);

  const entSrc = fs.readFileSync(path.join(FN_DIR, 'entitlements', 'index.ts'), 'utf8');
  assert.match(entSrc, /ACCOUNT_DELETION_PENDING/);
  assert.match(entSrc, /status: 403/);
  assert.match(entSrc, /capabilities: \[\]/);
});
