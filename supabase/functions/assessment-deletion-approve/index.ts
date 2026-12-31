// =============================================================================
// DEPRECATED FROM CONSUMER PATH / HISTORICAL ONLY (PO Decision, 30 Dec 2026)
// Consumer self-service account deletion (`supabase/functions/account-delete/index.ts`
// + MIG-08) replaces operator-mediated dual-approval and external DSAR bridge
// execution for the initial consumer product. Retained strictly for historical
// regression coverage and optional future enterprise/regulated deployments.
// =============================================================================
/**
 * QCoach Studio — W1.2-SBA Authenticated Admin Deletion Approval Edge Function (R4)
 *
 * Implements DEC-SBA-11 Option A attributable two-person approval (R4-11 / R4-12):
 * - Authenticates the individual admin via their own live Supabase Auth JWT using
 *   `callerClient.auth.getUser(jwt)` (stateless, compatible with `persistSession: false`).
 * - Does NOT call `callerClient.auth.mfa.getAuthenticatorAssuranceLevel()` (which
 *   requires a locally persisted session and fails under `persistSession: false`).
 * - Explicitly decodes the verified JWT payload AFTER `getUser(jwt)` succeeds,
 *   rejects `role === 'service_role'` with 403 `SERVICE_ROLE_FORBIDDEN`, and
 *   requires `aal === 'aal2' || aal === 'aal3'` (`403 APPROVER_MFA_REQUIRED`).
 * - NEVER accepts a caller-supplied approverId; invokes `public.sba_submit_deletion_approval`
 *   using the approver's own JWT (so PostgreSQL derives `auth.uid()` and re-verifies
 *   `request.jwt.claim.aal` as final database authority).
 * - NEVER invokes `sba_internal.privacy_purge_user_data` or any purge function.
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  MAX_INGRESS_BYTES,
  isUuid,
  jsonResponse,
  mapPostgrestError,
  readBoundedJsonBody,
  safeLog,
} from '../_shared/sba.ts';

const DSAR_TICKET_RE = /^[A-Z]{2,8}-[0-9]{1,8}$/;

export function decodeVerifiedJwtPayload(jwt: string): Record<string, unknown> | null {
  try {
    const parts = jwt.split('.');
    if (parts.length !== 3 || !parts[1]) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const decoded = atob(padded);
    const parsed = JSON.parse(decoded);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export interface DeletionApproveDeps {
  getEnv?: (key: string) => string | undefined;
  createSupabaseClient?: (url: string, anonKey: string, jwt: string) => {
    auth: {
      getUser: (token: string) => Promise<{ data: { user: { id: string; aal?: string } | null }; error: unknown }>;
    };
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
  };
}

export async function handleDeletionApproveRequest(
  req: Request,
  deps: DeletionApproveDeps = {},
): Promise<Response> {
  if (req.method !== 'POST') {
    return jsonResponse(405, { errorCode: 'METHOD_NOT_ALLOWED', retryable: false });
  }

  const authHeader = req.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse(401, { errorCode: 'UNAUTHORIZED', retryable: false });
  }
  const jwt = authHeader.slice(7).trim();
  if (!jwt) {
    return jsonResponse(401, { errorCode: 'UNAUTHORIZED', retryable: false });
  }

  // Reject service_role tokens upfront even before network round-trip
  const preClaims = decodeVerifiedJwtPayload(jwt);
  if (preClaims && String(preClaims.role || '').toLowerCase() === 'service_role') {
    return jsonResponse(403, { errorCode: 'SERVICE_ROLE_FORBIDDEN', retryable: false });
  }

  const getEnv = deps.getEnv || ((k: string) => (typeof Deno !== 'undefined' ? Deno.env.get(k) : undefined));
  const supabaseUrl = getEnv('SUPABASE_URL') || '';
  const anonKey = getEnv('SUPABASE_ANON_KEY') || '';
  if (!supabaseUrl || !anonKey) {
    return jsonResponse(503, { errorCode: 'SERVICE_UNAVAILABLE', retryable: true });
  }

  const callerClient = deps.createSupabaseClient
    ? deps.createSupabaseClient(supabaseUrl, anonKey, jwt)
    : createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: `Bearer ${jwt}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });

  // Cryptographically verify caller JWT against Supabase Auth (stateless)
  const { data: userData, error: userErr } = await callerClient.auth.getUser(jwt);
  if (userErr || !userData?.user?.id) {
    return jsonResponse(401, { errorCode: 'UNAUTHORIZED', retryable: false });
  }

  // Extract verified claims from the authenticated JWT (works with persistSession: false)
  const verifiedClaims = decodeVerifiedJwtPayload(jwt);
  if (!verifiedClaims) {
    return jsonResponse(401, { errorCode: 'UNAUTHORIZED', retryable: false });
  }

  if (String(verifiedClaims.role || '').toLowerCase() === 'service_role') {
    return jsonResponse(403, { errorCode: 'SERVICE_ROLE_FORBIDDEN', retryable: false });
  }

  const verifiedAal = String(verifiedClaims.aal || (userData.user as { aal?: string }).aal || '').toLowerCase();
  if (verifiedAal !== 'aal2' && verifiedAal !== 'aal3') {
    return jsonResponse(403, { errorCode: 'APPROVER_MFA_REQUIRED', retryable: false });
  }

  const bodyRes = await readBoundedJsonBody(req, MAX_INGRESS_BYTES);
  if (!bodyRes.ok) {
    return jsonResponse(bodyRes.status, { errorCode: bodyRes.errorCode, retryable: false });
  }

  const body = bodyRes.body;
  if ('approverId' in body || 'p_approver_id' in body) {
    return jsonResponse(400, { errorCode: 'FORBIDDEN_APPROVER_OVERRIDE', retryable: false });
  }

  const requestId = body.requestId;
  const dsarTicketRef = body.dsarTicketRef;
  const approvalStatement = body.approvalStatement;

  if (!isUuid(requestId) || typeof dsarTicketRef !== 'string' || !DSAR_TICKET_RE.test(dsarTicketRef)
      || typeof approvalStatement !== 'string' || approvalStatement.trim().length < 8) {
    return jsonResponse(400, { errorCode: 'INVALID_REQUEST', retryable: false });
  }

  // Invoke public.sba_submit_deletion_approval AS THE AUTHENTICATED ADMIN (DB is final authority)
  const { data, error } = await callerClient.rpc('sba_submit_deletion_approval', {
    p_request_id: requestId,
    p_dsar_ticket_ref: dsarTicketRef,
    p_approval_statement: approvalStatement.trim(),
  });

  if (error) {
    safeLog('deletion_approval_rejected', { code: error.code });
    const mapped = mapPostgrestError(error);
    return jsonResponse(mapped.status, { errorCode: mapped.errorCode, retryable: mapped.retryable });
  }

  return jsonResponse(200, data);
}

if (import.meta.main && typeof Deno !== 'undefined' && typeof Deno.serve === 'function') {
  Deno.serve((req: Request): Promise<Response> => handleDeletionApproveRequest(req));
}
