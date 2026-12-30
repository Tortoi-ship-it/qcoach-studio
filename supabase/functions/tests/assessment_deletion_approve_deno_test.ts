// PROVENANCE: UNIT TEST ONLY (synthetic unsigned JWT + mocked getUser; NOT real GoTrue JWT verification — see tests/external_runtime/w1_2_sba_local_supabase_auth_integration.test.mjs for real GoTrue integration).
/**
 * QCoach Studio — Native Deno Runtime Test for assessment-deletion-approve & entitlements (R4-11 / R4-12)
 *
 * EXECUTION STATUS IN DEVELOPER VM: AUTHORED-ONLY / NOT RUN (deno binary not installed in VM).
 * Run in CI / staging workstation with Deno installed:
 *   deno check supabase/functions/assessment-deletion-approve/index.ts supabase/functions/entitlements/index.ts
 *   deno test --allow-env supabase/functions/tests/assessment_deletion_approve_deno_test.ts
 */
import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { handleDeletionApproveRequest } from '../assessment-deletion-approve/index.ts';
import { handleEntitlementsRequest } from '../entitlements/index.ts';

function makeUnsignedTestJwt(payload: Record<string, unknown>): string {
  const b64 = (obj: unknown) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.test_sig`;
}

const VALID_BODY = JSON.stringify({
  requestId: '11111111-1111-4111-8111-111111111111',
  dsarTicketRef: 'DSAR-20261230',
  approvalStatement: 'Admin verified DSAR identity and scope',
});

const ENV = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_ANON_KEY: 'anon-test-key' };

Deno.test('R4-12: rejects service_role JWT with 403 SERVICE_ROLE_FORBIDDEN', async () => {
  const jwt = makeUnsignedTestJwt({ sub: 'svc', role: 'service_role', aal: 'aal2' });
  const req = new Request('https://edge.local/approve', {
    method: 'POST',
    headers: { authorization: `Bearer ${jwt}`, 'content-type': 'application/json' },
    body: VALID_BODY,
  });
  const res = await handleDeletionApproveRequest(req, { getEnv: (k) => ENV[k as keyof typeof ENV] });
  assertEquals(res.status, 403);
  const body = await res.json();
  assertEquals(body.errorCode, 'SERVICE_ROLE_FORBIDDEN');
});

Deno.test('R4-12: rejects aal1 admin JWT with 403 APPROVER_MFA_REQUIRED under persistSession:false', async () => {
  const jwt = makeUnsignedTestJwt({ sub: 'admin-1', role: 'authenticated', aal: 'aal1' });
  const req = new Request('https://edge.local/approve', {
    method: 'POST',
    headers: { authorization: `Bearer ${jwt}`, 'content-type': 'application/json' },
    body: VALID_BODY,
  });
  const res = await handleDeletionApproveRequest(req, {
    getEnv: (k) => ENV[k as keyof typeof ENV],
    createSupabaseClient: () => ({
      auth: { getUser: async () => ({ data: { user: { id: 'admin-1' } }, error: null }) },
      rpc: async () => ({ data: null, error: null }),
    }),
  });
  assertEquals(res.status, 403);
  const body = await res.json();
  assertEquals(body.errorCode, 'APPROVER_MFA_REQUIRED');
});

Deno.test('R4-12: accepts verified aal2 admin JWT statelessly and invokes sba_submit_deletion_approval', async () => {
  const jwt = makeUnsignedTestJwt({ sub: 'admin-1', role: 'authenticated', aal: 'aal2' });
  let calledFn = '';
  const req = new Request('https://edge.local/approve', {
    method: 'POST',
    headers: { authorization: `Bearer ${jwt}`, 'content-type': 'application/json' },
    body: VALID_BODY,
  });
  const res = await handleDeletionApproveRequest(req, {
    getEnv: (k) => ENV[k as keyof typeof ENV],
    createSupabaseClient: () => ({
      auth: { getUser: async () => ({ data: { user: { id: 'admin-1' } }, error: null }) },
      rpc: async (fn) => {
        calledFn = fn;
        return { data: { status: 'awaiting_approvals', approvalCount: 1 }, error: null };
      },
    }),
  });
  assertEquals(res.status, 200);
  assertEquals(calledFn, 'sba_submit_deletion_approval');
});

Deno.test('R4-07: entitlements Edge Function fails closed 403 ACCOUNT_DELETION_PENDING for blocked JWT', async () => {
  const jwt = makeUnsignedTestJwt({ sub: 'blocked-user', role: 'authenticated' });
  const req = new Request('https://edge.local/entitlements', {
    method: 'GET',
    headers: { Authorization: `Bearer ${jwt}` },
  });
  const res = await handleEntitlementsRequest(req, {
    getEnv: (k) => ENV[k as keyof typeof ENV],
    createSupabaseClient: () => ({
      auth: { getUser: async () => ({ data: { user: { id: 'blocked-user' } }, error: null }) },
      rpc: async () => ({ data: null, error: { code: '42501', message: 'ACCOUNT_DELETION_PENDING' } }),
    }),
  });
  assertEquals(res.status, 403);
  const body = await res.json();
  assertEquals(body.errorCode, 'ACCOUNT_DELETION_PENDING');
  assertEquals(body.capabilities.length, 0);
});
