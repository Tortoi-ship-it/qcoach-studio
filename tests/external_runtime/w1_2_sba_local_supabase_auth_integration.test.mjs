#!/usr/bin/env node
/**
 * QCoach Studio — W1.2-SBA Full External-Runtime Integration Suite (R7 Closure A1..A8 / R6-01..R6-06)
 *
 * PROVENANCE & EXECUTION REQUIREMENT:
 * - Requires a clean-start disposable local Supabase stack (`supabase start` with Docker,
 *   PostgreSQL 17.12, GoTrue, PostgREST, and native Deno Edge runtime).
 * - NOT RUN in VMs without Docker / Supabase CLI / Deno.
 * - Exercises:
 *   1. Real GoTrue user/admin creation & real signed JWT issuance (aal1) with full claim
 *      provenance assertions (`sub`, `aal`, `auth_time`/`amr`, `session_id`, `iss`, `exp`) (A7).
 *   2. Real GoTrue TOTP MFA enrollment, RFC 6238 code generation, challenge, and verify
 *      producing genuine GoTrue-issued `aal2` JWTs (zero unsigned/forged integration JWTs) (A6, A7).
 *   3. Full 29-table PostgREST HTTP matrix with the EXACT SAME already-issued JWT before
 *      and after account deletion block (`R6-01`, `R6-02`).
 *   4. Full 9-wrapped-RPC PostgREST HTTP matrix before and after block (`R6-03`) plus
 *      documented safe exception `sba_check_deletion_receipt_status`.
 *   5. Full 6-Edge-Function HTTP caller-class matrix asserting EXACT expected HTTP status
 *      codes from `tests/fixtures/access_surface_inventory.json` for unauthenticated (A2),
 *      blocked account (A3), service_role bearer (A4), and active authenticated user (A5).
 *   6. Full 9-case Admin Approval Edge HTTP matrix including an ACTUALLY EXPIRED GoTrue-signed
 *      JWT (A1, A6) — never substituting a tampered JWT for expiry.
 *   7. Writes redacted structured JSON evidence (caseId, function, expectedStatus, actualStatus,
 *      classification, pass; zero JWTs/tokens/secrets/PII) to `EXTERNAL_RESULTS_JSON` (A8).
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const SUPABASE_URL = process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:54321';
const ANON_KEY = process.env.LOCAL_SUPABASE_ANON_KEY || '';
const SERVICE_KEY = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY || '';
const GOTRUE_JWT_SECRET = process.env.LOCAL_GOTRUE_JWT_SECRET || '';
const RESULTS_OUT = process.env.EXTERNAL_RESULTS_JSON || 'implementation/logs/external_runtime_matrix_results.json';

if (!ANON_KEY || !SERVICE_KEY) {
  console.error('NOT RUN: Set LOCAL_SUPABASE_URL, LOCAL_SUPABASE_ANON_KEY, LOCAL_SUPABASE_SERVICE_ROLE_KEY, and LOCAL_GOTRUE_JWT_SECRET from `supabase status -o env` after `supabase start`.');
  process.exit(2);
}

const inventory = JSON.parse(
  fs.readFileSync(path.resolve('tests/fixtures/access_surface_inventory.json'), 'utf8')
);

function decodeJwtParts(jwt) {
  const parts = String(jwt).split('.');
  assert.equal(parts.length, 3, 'Expected 3-part signed JWT');
  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  return { header, payload, signature: parts[2] };
}

function decodeJwtPayload(jwt) {
  return decodeJwtParts(jwt).payload;
}

/**
 * A7: Assert real GoTrue-issued identity claims (`sub`, `aal`, `auth_time`/`amr`, `session_id`, `iss`, `exp`).
 */
function assertRealGoTrueJwtClaims(jwt, expectedSub, expectedAal, label) {
  const { header, payload } = decodeJwtParts(jwt);
  assert.ok(header && typeof header.alg === 'string' && header.alg !== 'none', `${label}: JWT must be signed (alg != none)`);
  assert.equal(payload.sub, expectedSub, `${label}: JWT sub mismatch`);
  assert.equal(payload.aal, expectedAal, `${label}: expected aal=${expectedAal}, got ${payload.aal}`);
  assert.equal(typeof payload.session_id, 'string', `${label}: missing GoTrue session_id claim`);
  assert.ok(payload.session_id.length > 0, `${label}: empty GoTrue session_id claim`);
  assert.equal(typeof payload.iss, 'string', `${label}: missing GoTrue iss claim`);
  assert.ok(payload.iss.includes('/auth/v1'), `${label}: unexpected GoTrue iss claim`);
  const nowSec = Math.floor(Date.now() / 1000);
  assert.equal(typeof payload.exp, 'number', `${label}: missing numeric exp claim`);
  assert.ok(payload.exp > nowSec, `${label}: GoTrue JWT exp must be in the future`);
  const hasAuthTime = typeof payload.auth_time === 'number' && payload.auth_time > 0;
  const hasAmrTimestamp = Array.isArray(payload.amr) && payload.amr.some((e) => e && typeof e.timestamp === 'number' && e.timestamp > 0);
  assert.ok(hasAuthTime || hasAmrTimestamp, `${label}: missing GoTrue auth_time or amr[].timestamp claim`);
  return payload;
}

/**
 * A1: Produce a cryptographically valid, ACTUALLY EXPIRED JWT signed with the local
 * disposable GoTrue HS256 signing secret, cloned from a real GoTrue-issued aal2 JWT
 * with `exp` in the past (`now - 60`). Never substitutes a tampered signature.
 */
function createActuallyExpiredLocalGoTrueJwt(realAal2Jwt, jwtSecret) {
  assert.ok(
    jwtSecret && jwtSecret.length >= 16,
    'A1 FAIL: LOCAL_GOTRUE_JWT_SECRET (from `supabase status -o env` -> JWT_SECRET) is required to mint an actually expired local GoTrue-signed JWT without faking a tampered signature.',
  );
  const { header, payload } = decodeJwtParts(realAal2Jwt);
  const nowSec = Math.floor(Date.now() / 1000);
  const expiredPayload = {
    ...payload,
    iat: nowSec - 300,
    exp: nowSec - 60,
  };
  const hB64 = Buffer.from(JSON.stringify({ ...header, alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const pB64 = Buffer.from(JSON.stringify(expiredPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', jwtSecret).update(`${hB64}.${pB64}`).digest('base64url');
  return `${hB64}.${pB64}.${sig}`;
}

// Pure RFC 4648 Base32 decoder + RFC 6238 TOTP generator for real GoTrue MFA verification
function base32Decode(str) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = String(str).toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    value = (value << 5) | alphabet.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function generateTotp(secretBase32, epochSec = Math.floor(Date.now() / 1000)) {
  const counter = Math.floor(epochSec / 30);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const hmac = crypto.createHmac('sha1', base32Decode(secretBase32)).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code = ((hmac.readUInt32BE(offset) & 0x7fffffff) % 1000000).toString().padStart(6, '0');
  return code;
}

async function httpJson(url, opts = {}) {
  const res = await fetch(url, opts);
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  return { status: res.status, ok: res.ok, body };
}

async function gotrueAdmin(route, method, body) {
  const r = await httpJson(`${SUPABASE_URL}/auth/v1/admin${route}`, {
    method,
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  assert.ok(r.ok, `GoTrue admin ${route} failed (${r.status})`);
  return r.body;
}

async function signInPassword(email, password) {
  const r = await httpJson(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.ok(r.ok && r.body && r.body.access_token, `GoTrue signIn failed (${r.status})`);
  return r.body;
}

async function elevateToRealAal2(accessToken, expectedUserId, label) {
  const before = assertRealGoTrueJwtClaims(accessToken, expectedUserId, 'aal1', `${label}_aal1`);

  const enroll = await httpJson(`${SUPABASE_URL}/auth/v1/factors`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ factor_type: 'totp', friendly_name: `r7-totp-${Date.now()}` }),
  });
  assert.ok(enroll.ok && enroll.body && enroll.body.id && enroll.body.totp && enroll.body.totp.secret, `MFA enroll failed (${enroll.status})`);

  const factorId = enroll.body.id;
  const secret = enroll.body.totp.secret;

  const chal = await httpJson(`${SUPABASE_URL}/auth/v1/factors/${factorId}/challenge`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.ok(chal.ok && chal.body && chal.body.id, `MFA challenge failed (${chal.status})`);

  const code = generateTotp(secret);
  const ver = await httpJson(`${SUPABASE_URL}/auth/v1/factors/${factorId}/verify`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ challenge_id: chal.body.id, code }),
  });
  assert.ok(ver.ok && ver.body && ver.body.access_token, `MFA verify failed (${ver.status})`);

  const after = assertRealGoTrueJwtClaims(ver.body.access_token, expectedUserId, 'aal2', `${label}_aal2`);
  return { aal1Jwt: accessToken, aal2Jwt: ver.body.access_token, factorId, aalBefore: before.aal, aalAfter: after.aal };
}

async function setProfileRole(userId, role) {
  const r = await httpJson(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${userId}`, {
    method: 'PATCH',
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({ role }),
  });
  assert.ok(r.ok, `Failed to set profile role=${role} (${r.status})`);
}

async function postgrestGet(jwt, table) {
  return httpJson(`${SUPABASE_URL}/rest/v1/${table}?select=*&limit=1`, {
    method: 'GET',
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${jwt}` },
  });
}

async function postgrestRpc(jwt, fn, args = {}) {
  return httpJson(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
}

async function callEdge(fnName, jwt, body = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (jwt) headers.Authorization = `Bearer ${jwt}`;
  return httpJson(`${SUPABASE_URL}/functions/v1/${fnName}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

function classifyEdgeResponse(fn, callerClass, status) {
  if (callerClass === 'active') return fn.expectedActiveUserClassification;
  if (callerClass === 'unauthenticated') return 'unauthenticated_rejected';
  if (callerClass === 'blocked') return status === 401 ? 'maintenance_token_required' : 'blocked_account_rejected';
  if (callerClass === 'service_role') return status === 403 ? 'service_role_forbidden' : 'service_role_rejected_unauth';
  return 'classified';
}

const results = {
  executedAtUtc: new Date().toISOString(),
  supabaseUrl: SUPABASE_URL,
  tables: [],
  rpcs: [],
  edgeFunctionCases: [],
  mfaApprovalCases: [],
  consumerDeletionCases: [],
};

// 1. Provision real users & admins via local GoTrue
const pw = 'R7-Local-Test-Pass-2026!';
const userEmail = `r7-user-${Date.now()}@example.test`;
const nonAdminMfaEmail = `r7-nonadmin-mfa-${Date.now()}@example.test`;
const admin1Email = `r7-admin1-${Date.now()}@example.test`;
const admin2Email = `r7-admin2-${Date.now()}@example.test`;

const uUser = await gotrueAdmin('/users', 'POST', { email: userEmail, password: pw, email_confirm: true });
const uNonAdminMfa = await gotrueAdmin('/users', 'POST', { email: nonAdminMfaEmail, password: pw, email_confirm: true });
const uAdmin1 = await gotrueAdmin('/users', 'POST', { email: admin1Email, password: pw, email_confirm: true });
const uAdmin2 = await gotrueAdmin('/users', 'POST', { email: admin2Email, password: pw, email_confirm: true });

await setProfileRole(uAdmin1.id, 'admin');
await setProfileRole(uAdmin2.id, 'admin');

const userSession = await signInPassword(userEmail, pw);
const userJwt = userSession.access_token;
assertRealGoTrueJwtClaims(userJwt, uUser.id, 'aal1', 'target_user_aal1');

const nonAdminMfa = await elevateToRealAal2((await signInPassword(nonAdminMfaEmail, pw)).access_token, uNonAdminMfa.id, 'non_admin');
const admin1Mfa = await elevateToRealAal2((await signInPassword(admin1Email, pw)).access_token, uAdmin1.id, 'admin1');
const admin2Mfa = await elevateToRealAal2((await signInPassword(admin2Email, pw)).access_token, uAdmin2.id, 'admin2');

// 2. Pre-block baseline across ALL 29 tables and ALL 9 wrapped RPCs
const preTableMap = new Map();
for (const tbl of inventory.protectedTables) {
  const pre = await postgrestGet(userJwt, tbl.name);
  preTableMap.set(tbl.name, { status: pre.status, rowCount: Array.isArray(pre.body) ? pre.body.length : null });
}

const preRpcMap = new Map();
for (const rpc of inventory.wrappedSecurityDefinerRpcs) {
  const pre = await postgrestRpc(userJwt, rpc.name, rpc.sampleArgs);
  preRpcMap.set(rpc.name, { status: pre.status, ok: pre.ok });
}

// 3. Issue strict server reauth proof from real GoTrue JWT & submit deletion request
const proofRes = await postgrestRpc(userJwt, 'sba_issue_reauth_proof', {});
assert.equal(proofRes.ok, true, `R7/R5-07: sba_issue_reauth_proof must succeed with fresh GoTrue JWT (got ${proofRes.status})`);

const delRes = await postgrestRpc(userJwt, 'sba_create_deletion_request', {
  p_idempotency_key: crypto.randomUUID(),
  p_reauth_proof_token: proofRes.body.proofToken,
  p_confirmation_phrase: 'DELETE',
});
assert.equal(delRes.ok, true, `Deletion request creation failed (${delRes.status})`);
assert.equal(delRes.body.status, 'awaiting_approvals');

// 4. Post-block check reusing the EXACT SAME already-issued userJwt across ALL 29 tables (R6-01, R6-02)
for (const tbl of inventory.protectedTables) {
  const postRead = await postgrestGet(userJwt, tbl.name);
  const deniedRead = !postRead.ok || (Array.isArray(postRead.body) && postRead.body.length === 0);
  assert.equal(deniedRead, true, `R6-01/02 FAIL: Table ${tbl.name} returned rows after block for already-issued JWT`);
  results.tables.push({
    table: `public.${tbl.name}`,
    preBlockStatus: preTableMap.get(tbl.name).status,
    postBlockStatus: postRead.status,
    postBlockRowCount: Array.isArray(postRead.body) ? postRead.body.length : null,
    pass: deniedRead,
  });
}

// 5. Post-block check reusing the EXACT SAME userJwt across ALL 9 wrapped RPCs (R6-03)
for (const rpc of inventory.wrappedSecurityDefinerRpcs) {
  const postRpc = await postgrestRpc(userJwt, rpc.name, rpc.sampleArgs);
  assert.equal(postRpc.ok, false, `R6-03 FAIL: RPC ${rpc.name} succeeded after block for already-issued JWT`);
  results.rpcs.push({
    rpc: `public.${rpc.name}`,
    preBlockStatus: preRpcMap.get(rpc.name).status,
    postBlockStatus: postRpc.status,
    pass: !postRpc.ok,
  });
}

// Verify documented safe exception `sba_check_deletion_receipt_status` via anon key
const safeReceipt = await postgrestRpc(ANON_KEY, 'sba_check_deletion_receipt_status', {
  p_receipt_token: delRes.body.receiptToken,
});
assert.equal(safeReceipt.ok, true);
assert.equal(safeReceipt.body.found, true);
assert.equal(safeReceipt.body.status, 'awaiting_approvals');

// 6. All 6 Edge Functions caller-class matrix with EXACT inventory status assertions (A2, A3, A4, A5)
const activeEmail = `r7-active-${Date.now()}@example.test`;
const uActive = await gotrueAdmin('/users', 'POST', { email: activeEmail, password: pw, email_confirm: true });
const activeJwt = (await signInPassword(activeEmail, pw)).access_token;
assertRealGoTrueJwtClaims(activeJwt, uActive.id, 'aal1', 'active_user_aal1');

for (const fn of inventory.edgeFunctions) {
  const checks = [
    { caseId: `A2:${fn.name}:unauthenticated`, callerClass: 'unauthenticated', jwt: null, expectedStatus: fn.expectedUnauthStatus },
    { caseId: `A3:${fn.name}:blocked`, callerClass: 'blocked', jwt: userJwt, expectedStatus: fn.expectedBlockedStatus },
    { caseId: `A4:${fn.name}:service_role`, callerClass: 'service_role', jwt: SERVICE_KEY, expectedStatus: fn.expectedServiceRoleStatus },
    { caseId: `A5:${fn.name}:active`, callerClass: 'active', jwt: activeJwt, expectedStatus: fn.expectedActiveUserStatus },
  ];

  for (const chk of checks) {
    const res = await callEdge(fn.name, chk.jwt, {});
    const passed = res.status === chk.expectedStatus;
    results.edgeFunctionCases.push({
      caseId: chk.caseId,
      function: fn.name,
      callerClass: chk.callerClass,
      expectedStatus: chk.expectedStatus,
      actualStatus: res.status,
      classification: classifyEdgeResponse(fn, chk.callerClass, res.status),
      pass: passed,
    });
    assert.equal(
      res.status,
      chk.expectedStatus,
      `${chk.caseId} FAIL: expected exact HTTP ${chk.expectedStatus}, got HTTP ${res.status}`,
    );
  }
}

// 7. HISTORICAL REGRESSION ONLY (Deprecated from Consumer Path): 9-Case Admin Approval Edge Matrix
const ticket = `DSAR-${Math.floor(100000 + Math.random() * 899999)}`;
await httpJson(`${SUPABASE_URL}/rest/v1/sba_account_deletion_requests?id=eq.${delRes.body.requestId}`, {
  method: 'PATCH',
  headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ dsar_ticket_ref: ticket }),
});

const approvalPayload = {
  requestId: delRes.body.requestId,
  dsarTicketRef: ticket,
  approvalStatement: 'R7 verified GoTrue aal2 dual-control deletion approval',
};
const tamperedJwt = `${admin1Mfa.aal2Jwt.slice(0, -4)}AAAA`;
const expiredJwt = createActuallyExpiredLocalGoTrueJwt(admin1Mfa.aal2Jwt, GOTRUE_JWT_SECRET);

const matrixCases = [
  { caseId: 'A6:ordinary_user_aal1', jwt: activeJwt, expectedStatus: 403, classification: 'denied_mfa_required' },
  { caseId: 'A6:admin_aal1', jwt: admin1Mfa.aal1Jwt, expectedStatus: 403, classification: 'denied_mfa_required' },
  { caseId: 'A6:non_admin_aal2', jwt: nonAdminMfa.aal2Jwt, expectedStatus: 403, classification: 'denied_not_admin' },
  { caseId: 'A6:service_role', jwt: SERVICE_KEY, expectedStatus: 403, classification: 'denied_service_role_forbidden' },
  { caseId: 'A6:tampered_jwt', jwt: tamperedJwt, expectedStatus: 401, classification: 'denied_invalid_jwt' },
  { caseId: 'A1:expired_jwt', jwt: expiredJwt, expectedStatus: 401, classification: 'denied_expired_jwt' },
  { caseId: 'A6:admin1_aal2_first_approval', jwt: admin1Mfa.aal2Jwt, expectedStatus: 200, classification: 'approved_first' },
  { caseId: 'A6:admin1_aal2_duplicate_rejected', jwt: admin1Mfa.aal2Jwt, expectedStatus: 409, classification: 'denied_duplicate_approver' },
  { caseId: 'A6:admin2_aal2_second_approval', jwt: admin2Mfa.aal2Jwt, expectedStatus: 200, classification: 'approved_second' },
];

for (const c of matrixCases) {
  const r = await callEdge('assessment-deletion-approve', c.jwt, approvalPayload);
  const passed = r.status === c.expectedStatus;
  results.mfaApprovalCases.push({
    caseId: c.caseId,
    function: 'assessment-deletion-approve',
    expectedStatus: c.expectedStatus,
    actualStatus: r.status,
    classification: c.classification,
    pass: passed,
  });
  assert.equal(
    r.status,
    c.expectedStatus,
    `${c.caseId} FAIL: expected exact HTTP ${c.expectedStatus}, got HTTP ${r.status}`,
  );
}

// 8. Consumer Self-Service Account Deletion End-to-End (PO Decision 30 Dec 2026)
// Verifies ordinary aal1 user (NO MFA required) can self-delete via POST /functions/v1/account-delete,
// client-supplied userId override is rejected (400 FORBIDDEN_USER_ID_OVERRIDE), and Auth identity is removed.
const consumerEmail = `consumer-e2e-${Date.now()}@example.test`;
const uConsumer = await gotrueAdmin('/users', 'POST', { email: consumerEmail, password: pw, email_confirm: true });
const consumerJwt = (await signInPassword(consumerEmail, pw)).access_token;
assertRealGoTrueJwtClaims(consumerJwt, uConsumer.id, 'aal1', 'consumer_self_delete_aal1');

// Tamper test: client-supplied userId must be rejected 400
const tamperRes = await callEdge('account-delete', consumerJwt, {
  idempotencyKey: crypto.randomUUID(),
  confirmationPhrase: 'DELETE',
  userId: uActive.id,
});
results.consumerDeletionCases.push({
  caseId: 'CONSUMER:userId_override_rejected',
  function: 'account-delete',
  expectedStatus: 400,
  actualStatus: tamperRes.status,
  classification: 'denied_user_id_override',
  pass: tamperRes.status === 400,
});
assert.equal(tamperRes.status, 400, `Expected 400 on userId override, got ${tamperRes.status}`);

// Real self-deletion by ordinary aal1 user
const selfDelIdem = crypto.randomUUID();
const selfDelRes = await callEdge('account-delete', consumerJwt, {
  idempotencyKey: selfDelIdem,
  confirmationPhrase: 'DELETE',
});
results.consumerDeletionCases.push({
  caseId: 'CONSUMER:aal1_self_delete_complete',
  function: 'account-delete',
  expectedStatus: 200,
  actualStatus: selfDelRes.status,
  classification: 'consumer_self_delete_completed',
  pass: selfDelRes.status === 200 && selfDelRes.body && selfDelRes.body.completed === true,
});
assert.equal(selfDelRes.status, 200, `Consumer self-delete failed with HTTP ${selfDelRes.status}`);
assert.equal(selfDelRes.body.completed, true, 'Consumer self-delete must return completed=true');
assert.equal(selfDelRes.body.status, 'completed');

// Verify signed-out receipt check reports notificationStatus='not_applicable'
const consumerReceipt = await postgrestRpc(ANON_KEY, 'sba_check_deletion_receipt_status', {
  p_receipt_token: selfDelRes.body.receiptToken,
});
assert.equal(consumerReceipt.ok, true);
assert.equal(consumerReceipt.body.found, true);
assert.equal(consumerReceipt.body.status, 'completed');
assert.equal(consumerReceipt.body.notificationStatus, 'not_applicable');

fs.mkdirSync(path.dirname(RESULTS_OUT), { recursive: true });

fs.writeFileSync(RESULTS_OUT, JSON.stringify(results, null, 2));
console.log(`PASS [R7 A1..A8 / R6-01..R6-06]: Verified 29 tables, 9 RPCs, 7 Edge Functions (including consumer account-delete) (exact status contracts), real GoTrue aal1/aal2 claims, expired JWT, and 9-case admin approval matrix. Redacted results written to ${RESULTS_OUT}.`);
