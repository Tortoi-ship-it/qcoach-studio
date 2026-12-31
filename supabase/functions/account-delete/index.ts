/**
 * QCoach Studio — W1.2-SBA Consumer Self-Service Account Deletion Edge Function
 *
 * CONTROLLING PRODUCT OWNER DECISION (30 December 2026):
 * Replaces the operator-mediated dual-approval deletion path for the initial
 * consumer product with a proportionate, Supabase-native in-app self-service flow:
 * - Zero two-person approval, zero admin/support contact, zero operator/bastion,
 *   zero mandatory external DSAR ticket or email/notification bridge.
 * - Cryptographically verifies live caller identity via Supabase Auth `getUser(jwt)`.
 * - Target account is derived EXCLUSIVELY from the verified JWT identity (`actorUserId`);
 *   rejects any caller-supplied `userId`/`targetUserId` payload tampering (`400 FORBIDDEN_USER_ID_OVERRIDE`).
 * - Rejects `service_role` tokens upfront (`403 SERVICE_ROLE_FORBIDDEN`).
 * - Enforces proportionate recent reauthentication (JWT `auth_time` or latest `amr[].timestamp`
 *   within 5 minutes + live `session_id`); MFA (`aal2`) is NOT required for ordinary users.
 * - Enforces bounded JSON body (8 KB), explicit `confirmationPhrase === 'DELETE'`,
 *   UUID idempotency key, and per-user rate limiting (`account_delete`, 5/min).
 * - Uses server-side `service_role` ONLY inside this Edge Function after identity verification
 *   to invoke the FK-safe DB purge wrapper (`sba_rpc_execute_consumer_deletion_purge`),
 *   delete the Supabase Auth user (`auth.admin.deleteUser`), verify deletion server-side
 *   (`auth.admin.getUserById`), and mark `completed` (`sba_rpc_complete_consumer_deletion`).
 * - Supports safe signed-out reconciliation (`mode: 'reconcile'` with 64-hex opaque
 *   `receiptToken` + `idempotencyKey`) ONLY for requests whose DB purge already succeeded
 *   but Auth identity deletion previously failed (`identity_deletion_pending` / `reconciliation_required`).
 * - Never logs JWTs, tokens, passwords, emails, or raw PII.
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  APPROVED_RATE_LIMITS,
  CORS_HEADERS,
  MAX_INGRESS_BYTES,
  consumeRateLimitStep1,
  createDefaultLogger,
  createRequestId,
  errorEnvelopeResponse,
  isUuid,
  jsonResponse,
  mapPostgrestError,
  parseStrictJsonObject,
  readBoundedRawBody,
  type AuthVerifier,
  type SafeLogger,
  type SupabaseAdminRpcClient,
} from '../_shared/sba.ts';

export const DEFAULT_MAX_REAUTH_AGE_SEC = 300; // 5 minutes
export const DEFAULT_DELETE_RATE_LIMIT = 5; // 5 requests per UTC minute per user

const FORBIDDEN_TARGET_FIELDS = new Set([
  'userid',
  'user_id',
  'targetuserid',
  'target_user_id',
  'actoruserid',
  'actor_user_id',
  'p_user_id',
  'p_target_user_id',
  'p_actor_user_id',
]);

export interface AuthAdminError {
  message?: string;
  status?: number;
  code?: string;
  name?: string;
}

export interface AuthAdminClient {
  deleteUser: (userId: string) => Promise<{ data?: unknown; error: AuthAdminError | null }>;
  getUserById: (userId: string) => Promise<{ data: { user: { id?: string } | null } | null; error: AuthAdminError | null }>;
}

export interface ConsumerDeleteDeps {
  authVerifier?: AuthVerifier;
  supabaseAdmin?: SupabaseAdminRpcClient & { auth?: { admin?: AuthAdminClient } };
  authAdmin?: AuthAdminClient;
  logger?: SafeLogger;
  nowSec?: () => number;
  maxReauthAgeSec?: number;
  rateLimitPerMinute?: number;
  getEnv?: (key: string) => string | undefined;
}

export function decodeJwtPayload(jwt: string): Record<string, unknown> | null {
  try {
    const parts = jwt.split('.');
    if (parts.length !== 3 || !parts[1]) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const decoded = atob(padded);
    const parsed = JSON.parse(decoded);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Extracts verified recent authentication timestamp from a live Supabase GoTrue JWT:
 * accepts numeric `auth_time` OR the latest numeric `amr[].timestamp`.
 * NEVER falls back to `iat` or client-supplied timestamps.
 */
export function extractVerifiedAuthTimeSec(claims: Record<string, unknown>): number | null {
  const rawAuthTime = claims.auth_time;
  if (typeof rawAuthTime === 'number' && Number.isFinite(rawAuthTime) && rawAuthTime > 0) {
    return Math.floor(rawAuthTime);
  }
  if (typeof rawAuthTime === 'string' && /^[0-9]+(\.[0-9]+)?$/.test(rawAuthTime.trim())) {
    return Math.floor(Number(rawAuthTime.trim()));
  }
  if (Array.isArray(claims.amr)) {
    let latest = 0;
    for (const entry of claims.amr) {
      if (entry && typeof entry === 'object') {
        const ts = (entry as Record<string, unknown>).timestamp;
        if (typeof ts === 'number' && Number.isFinite(ts) && ts > latest) {
          latest = Math.floor(ts);
        }
      }
    }
    if (latest > 0) return latest;
  }
  return null;
}

function createRuntimeClients(getEnv: (k: string) => string | undefined) {
  const supabaseUrl = getEnv('SUPABASE_URL') || '';
  const anonKey = getEnv('SUPABASE_ANON_KEY') || '';
  const serviceRoleKey = getEnv('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return null;
  }
  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return {
    authVerifier: authClient.auth as unknown as AuthVerifier,
    supabaseAdmin: adminClient as unknown as SupabaseAdminRpcClient & { auth: { admin: AuthAdminClient } },
    authAdmin: adminClient.auth.admin as unknown as AuthAdminClient,
  };
}

/**
 * Returns true ONLY when Supabase Auth explicitly reports a definitive 404 / user-not-found
 * outcome. Non-404 HTTP statuses (e.g. 500, 502, 503, 429, 400, 401, 403), empty errors,
 * or ambiguous messages ALWAYS return false (fail closed).
 */
export function isDefinitiveAuthUserNotFoundError(err: AuthAdminError | null | undefined): boolean {
  if (!err || typeof err !== 'object') return false;
  if (err.status !== undefined && err.status !== null) {
    return Number(err.status) === 404;
  }
  const code = typeof err.code === 'string' ? err.code.trim().toLowerCase() : '';
  if (code === 'user_not_found') return true;
  const msg = typeof err.message === 'string' ? err.message.trim().toLowerCase() : '';
  if (msg === 'user not found' || msg === 'user_not_found') return true;
  return false;
}

/**
 * Deletes the caller's Supabase Auth identity and performs fail-closed server-side
 * verification via `auth.admin.getUserById(userId)`.
 *
 * Returns `{ ok: true }` ONLY on a positive, definitive 404 / user-not-found response
 * from `getUserById`. Any user-present response, mismatched user ID, HTTP 5xx/service
 * error, network exception/timeout, or empty/null/malformed response fails closed with
 * a stable, retryable failure code so the request remains reconcilable and never emits
 * a false completed state.
 */
export async function deleteAndVerifyAuthIdentity(
  authAdmin: AuthAdminClient,
  userId: string,
  logger: SafeLogger,
  requestId: string,
): Promise<{ ok: true } | { ok: false; failureCode: string }> {
  try {
    const delRes = await authAdmin.deleteUser(userId);
    if (!delRes || typeof delRes !== 'object') {
      logger.error('auth_admin_delete_malformed', { requestId });
      return { ok: false, failureCode: 'AUTH_DELETE_USER_FAILED' };
    }
    if (delRes.error) {
      if (!isDefinitiveAuthUserNotFoundError(delRes.error)) {
        logger.error('auth_admin_delete_failed', {
          requestId,
          status: Number(delRes.error.status) || 500,
        });
        return { ok: false, failureCode: 'AUTH_DELETE_USER_FAILED' };
      }
      // Already absent on deleteUser; still run post-delete verification below.
    }
  } catch (err) {
    logger.error('auth_admin_delete_exception', {
      requestId,
      errName: err instanceof Error ? err.name : 'AuthAdminError',
    });
    return { ok: false, failureCode: 'AUTH_DELETE_USER_EXCEPTION' };
  }

  // Fail-closed server-side verification: confirm the Auth identity is definitively absent
  try {
    const checkRes = await authAdmin.getUserById(userId);
    if (!checkRes || typeof checkRes !== 'object') {
      logger.error('auth_admin_verify_malformed', { requestId });
      return { ok: false, failureCode: 'AUTH_VERIFY_MALFORMED_RESPONSE' };
    }

    const returnedUser = checkRes.data && typeof checkRes.data === 'object' ? checkRes.data.user : null;
    if (returnedUser && typeof returnedUser === 'object') {
      const returnedId = typeof returnedUser.id === 'string' ? returnedUser.id.trim() : '';
      if (!returnedId) {
        logger.error('auth_admin_verify_malformed', { requestId });
        return { ok: false, failureCode: 'AUTH_VERIFY_MALFORMED_RESPONSE' };
      }
      if (returnedId !== String(userId)) {
        logger.error('auth_verify_user_id_mismatch', { requestId });
        return { ok: false, failureCode: 'AUTH_VERIFY_USER_MISMATCH' };
      }
      logger.error('auth_identity_still_present_after_delete', { requestId });
      return { ok: false, failureCode: 'AUTH_DELETE_VERIFICATION_FAILED' };
    }

    if (checkRes.error) {
      if (isDefinitiveAuthUserNotFoundError(checkRes.error)) {
        return { ok: true };
      }
      logger.error('auth_admin_verify_service_error', {
        requestId,
        status: Number(checkRes.error.status) || 500,
      });
      return { ok: false, failureCode: 'AUTH_VERIFY_SERVICE_ERROR' };
    }

    // Ambiguous empty/null response without definitive not-found confirmation: fail closed
    logger.error('auth_admin_verify_ambiguous_empty', { requestId });
    return { ok: false, failureCode: 'AUTH_VERIFY_MALFORMED_RESPONSE' };
  } catch (err) {
    logger.error('auth_admin_verify_exception', {
      requestId,
      errName: err instanceof Error ? err.name : 'AuthAdminError',
    });
    return { ok: false, failureCode: 'AUTH_VERIFY_EXCEPTION' };
  }
}

export async function handleConsumerAccountDeleteRequest(
  req: Request,
  deps: ConsumerDeleteDeps = {},
): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const requestId = createRequestId();
  const logger = deps.logger || createDefaultLogger('account-delete');
  const nowSec = deps.nowSec || (() => Math.floor(Date.now() / 1000));
  const maxReauthAgeSec = typeof deps.maxReauthAgeSec === 'number' ? deps.maxReauthAgeSec : DEFAULT_MAX_REAUTH_AGE_SEC;
  const rateLimit = typeof deps.rateLimitPerMinute === 'number'
    ? deps.rateLimitPerMinute
    : (APPROVED_RATE_LIMITS.account_delete || DEFAULT_DELETE_RATE_LIMIT);

  if (req.method !== 'POST') {
    return errorEnvelopeResponse(
      { status: 405, errorCode: 'METHOD_NOT_ALLOWED', message: 'Only POST is supported.', retryable: false },
      requestId,
    );
  }

  // Step 0: Bounded raw body read BEFORE JSON parsing
  const rawRes = await readBoundedRawBody(req, MAX_INGRESS_BYTES);
  if (!rawRes.ok) {
    return errorEnvelopeResponse(rawRes.mapped, requestId);
  }

  const parsedRes = parseStrictJsonObject(rawRes.rawText);
  if (!parsedRes.ok) {
    return errorEnvelopeResponse(parsedRes.mapped, requestId);
  }
  const body = parsedRes.body;

  // Reject any attempt to supply a target userId in the request payload (DEL-05)
  for (const key of Object.keys(body)) {
    if (FORBIDDEN_TARGET_FIELDS.has(key.toLowerCase())) {
      return errorEnvelopeResponse(
        {
          status: 400,
          errorCode: 'FORBIDDEN_USER_ID_OVERRIDE',
          message: 'Target account is derived strictly from the verified session and cannot be specified in the request body.',
          retryable: false,
        },
        requestId,
      );
    }
  }

  const getEnv = deps.getEnv || ((k: string) => (typeof Deno !== 'undefined' ? Deno.env.get(k) : undefined));
  let authVerifier = deps.authVerifier;
  let supabaseAdmin = deps.supabaseAdmin;
  let authAdmin = deps.authAdmin || deps.supabaseAdmin?.auth?.admin;

  if (!authVerifier || !supabaseAdmin || !authAdmin) {
    const runtime = createRuntimeClients(getEnv);
    if (!runtime) {
      return errorEnvelopeResponse(
        { status: 503, errorCode: 'SERVICE_UNAVAILABLE', message: 'Account deletion service is not configured.', retryable: true },
        requestId,
      );
    }
    authVerifier = authVerifier || runtime.authVerifier;
    supabaseAdmin = supabaseAdmin || runtime.supabaseAdmin;
    authAdmin = authAdmin || runtime.authAdmin;
  }

  // Optional safe signed-out reconciliation path (DEL-11):
  // ONLY completes an ALREADY-PURGED request using its 256-bit opaque receiptToken + idempotencyKey.
  // Cannot initiate deletion of any active account.
  if (body.mode === 'reconcile') {
    const receiptToken = typeof body.receiptToken === 'string' ? body.receiptToken.trim().toLowerCase() : '';
    const idempotencyKey = body.idempotencyKey;
    if (!/^[0-9a-f]{64}$/.test(receiptToken) || !isUuid(idempotencyKey)) {
      return errorEnvelopeResponse(
        { status: 400, errorCode: 'INVALID_REQUEST', message: 'Valid receiptToken and idempotencyKey are required for reconciliation.', retryable: false },
        requestId,
      );
    }

    const lookupRes = await supabaseAdmin.rpc('sba_rpc_lookup_reconcilable_deletion', {
      p_receipt_token: receiptToken,
      p_idempotency_key: idempotencyKey,
    });
    if (lookupRes.error) {
      return errorEnvelopeResponse(mapPostgrestError(lookupRes.error), requestId);
    }
    const rec = lookupRes.data as {
      found?: boolean;
      requestId?: string;
      userId?: string;
      status?: string;
      purgeVerified?: boolean;
      completed?: boolean;
      completedAt?: string | null;
    } | null;

    if (!rec || !rec.found || !rec.requestId) {
      return errorEnvelopeResponse(
        { status: 404, errorCode: 'DELETION_REQUEST_NOT_FOUND', message: 'No matching reconcilable deletion request was found.', retryable: false },
        requestId,
      );
    }

    if (rec.completed || rec.status === 'completed') {
      return jsonResponse(200, {
        ok: true,
        status: 'completed',
        completed: true,
        idempotentReplay: true,
        requestId: rec.requestId,
        idempotencyKey,
        verifiedAuthDeleted: true,
        completedAt: rec.completedAt || null,
      });
    }

    if (!rec.userId) {
      return errorEnvelopeResponse(
        { status: 409, errorCode: 'DELETION_REQUEST_NOT_RECONCILABLE', message: 'Pending deletion request is missing target identity.', retryable: false },
        requestId,
      );
    }

    if (!rec.purgeVerified) {
      return errorEnvelopeResponse(
        { status: 409, errorCode: 'PURGE_NOT_VERIFIED', message: 'Reconciliation is only available after database purge has been verified.', retryable: false },
        requestId,
      );
    }

    const authDel = await deleteAndVerifyAuthIdentity(authAdmin, rec.userId, logger, requestId);
    if (!authDel.ok) {
      await supabaseAdmin.rpc('sba_rpc_mark_consumer_deletion_retryable', {
        p_request_id: rec.requestId,
        p_actor_user_id: rec.userId,
        p_failure_code: authDel.failureCode,
      });
      return jsonResponse(503, {
        ok: false,
        errorCode: 'DELETION_RECONCILIATION_REQUIRED',
        status: 'reconciliation_required',
        completed: false,
        retryable: true,
        accessBlocked: true,
        requestId: rec.requestId,
        idempotencyKey,
        message: 'Account data is purged and access is blocked, but Auth identity deletion did not complete yet. Please retry safely.',
      });
    }

    const compRes = await supabaseAdmin.rpc('sba_rpc_complete_consumer_deletion', {
      p_request_id: rec.requestId,
      p_actor_user_id: rec.userId,
    });
    if (compRes.error) {
      return errorEnvelopeResponse(mapPostgrestError(compRes.error), requestId);
    }
    const compData = (compRes.data || {}) as { completedAt?: string | null };
    return jsonResponse(200, {
      ok: true,
      status: 'completed',
      completed: true,
      reconciled: true,
      requestId: rec.requestId,
      idempotencyKey,
      verifiedAuthDeleted: true,
      completedAt: compData.completedAt || new Date().toISOString(),
    });
  }

  // Step 1: Verify Bearer JWT upfront & reject service_role
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return errorEnvelopeResponse(
      { status: 401, errorCode: 'UNAUTHORIZED', message: 'Missing or invalid Bearer token.', retryable: false },
      requestId,
    );
  }
  const jwt = authHeader.slice(7).trim();
  if (!jwt) {
    return errorEnvelopeResponse(
      { status: 401, errorCode: 'UNAUTHORIZED', message: 'Empty Bearer token.', retryable: false },
      requestId,
    );
  }

  const preClaims = decodeJwtPayload(jwt);
  if (preClaims && String(preClaims.role || '').toLowerCase() === 'service_role') {
    return errorEnvelopeResponse(
      { status: 403, errorCode: 'SERVICE_ROLE_FORBIDDEN', message: 'Service role tokens cannot invoke user self-service account deletion.', retryable: false },
      requestId,
    );
  }

  // Cryptographically verify live caller JWT via Supabase Auth
  let actorUserId = '';
  try {
    const { data, error } = await authVerifier.getUser(jwt);
    if (error || !data?.user?.id) {
      return errorEnvelopeResponse(
        { status: 401, errorCode: 'UNAUTHORIZED', message: 'Invalid or expired caller session.', retryable: false },
        requestId,
      );
    }
    actorUserId = String(data.user.id);
  } catch (err) {
    logger.error('auth_verifier_unavailable', {
      requestId,
      errName: err instanceof Error ? err.name : 'AuthError',
    });
    return errorEnvelopeResponse(
      { status: 503, errorCode: 'AUTH_SERVICE_UNAVAILABLE', message: 'Authentication service temporarily unavailable.', retryable: true },
      requestId,
    );
  }

  const verifiedClaims = decodeJwtPayload(jwt);
  if (!verifiedClaims) {
    return errorEnvelopeResponse(
      { status: 401, errorCode: 'UNAUTHORIZED', message: 'Malformed verified session token.', retryable: false },
      requestId,
    );
  }
  if (String(verifiedClaims.role || '').toLowerCase() === 'service_role') {
    return errorEnvelopeResponse(
      { status: 403, errorCode: 'SERVICE_ROLE_FORBIDDEN', message: 'Service role tokens cannot invoke user self-service account deletion.', retryable: false },
      requestId,
    );
  }

  // Validate required self-service confirmation & idempotency key
  const idempotencyKey = body.idempotencyKey;
  const confirmationPhrase = typeof body.confirmationPhrase === 'string' ? body.confirmationPhrase.trim() : '';
  if (!isUuid(idempotencyKey) || confirmationPhrase !== 'DELETE') {
    return errorEnvelopeResponse(
      {
        status: 400,
        errorCode: 'INVALID_REQUEST',
        message: 'A valid UUID idempotencyKey and exact confirmationPhrase "DELETE" are required.',
        retryable: false,
      },
      requestId,
    );
  }

  // Step 2: Proportionate recent reauthentication check (ordinary users; MFA NOT required)
  const sessionId = typeof verifiedClaims.session_id === 'string' ? verifiedClaims.session_id.trim() : '';
  const authTimeSec = extractVerifiedAuthTimeSec(verifiedClaims);
  const currentSec = nowSec();
  if (!sessionId || sessionId.length < 4 || authTimeSec === null) {
    return errorEnvelopeResponse(
      {
        status: 403,
        errorCode: 'REAUTH_REQUIRED',
        message: 'Recent sign-in verification is required before deleting your account.',
        retryable: false,
      },
      requestId,
    );
  }
  const reauthAgeSec = currentSec - authTimeSec;
  if (reauthAgeSec < -30 || reauthAgeSec > maxReauthAgeSec) {
    return errorEnvelopeResponse(
      {
        status: 403,
        errorCode: 'REAUTH_REQUIRED',
        message: 'Your recent sign-in window has expired. Please sign in again to confirm permanent deletion.',
        retryable: false,
      },
      requestId,
    );
  }

  // Step 3: Rate limiting (independent committed transaction)
  const rlRes = await consumeRateLimitStep1(
    supabaseAdmin,
    actorUserId,
    'account_delete',
    rateLimit,
    APPROVED_RATE_LIMITS.window_seconds,
    logger,
    requestId,
  );
  if (!rlRes.ok) {
    const headers = rlRes.retryAfterSec ? { 'Retry-After': String(rlRes.retryAfterSec) } : undefined;
    return errorEnvelopeResponse(rlRes.mapped, requestId, headers);
  }

  // Step 4: Atomic DB access block, session revocation, and FK-safe consumer data purge
  let purgeRes: { data: unknown; error: { code?: string; message?: string } | null };
  try {
    purgeRes = await supabaseAdmin.rpc('sba_rpc_execute_consumer_deletion_purge', {
      p_actor_user_id: actorUserId,
      p_idempotency_key: idempotencyKey,
    });
  } catch (err) {
    logger.error('db_purge_transport_error', {
      requestId,
      errName: err instanceof Error ? err.name : 'TransportError',
    });
    return errorEnvelopeResponse(
      { status: 503, errorCode: 'DELETION_PURGE_UNAVAILABLE', message: 'Account deletion service temporarily unavailable. Please retry safely.', retryable: true },
      requestId,
    );
  }

  if (purgeRes.error || !purgeRes.data) {
    logger.warn('db_purge_rpc_error', { requestId, sqlstate: purgeRes.error?.code || 'unknown' });
    return errorEnvelopeResponse(mapPostgrestError(purgeRes.error), requestId);
  }

  const purgeData = purgeRes.data as {
    requestId?: string;
    idempotencyKey?: string;
    status?: string;
    completed?: boolean;
    idempotentReplay?: boolean;
    receiptToken?: string | null;
    completedAt?: string | null;
  };

  if (purgeData.completed || purgeData.status === 'completed') {
    return jsonResponse(200, {
      ok: true,
      status: 'completed',
      completed: true,
      idempotentReplay: true,
      requestId: purgeData.requestId || null,
      idempotencyKey: purgeData.idempotencyKey || idempotencyKey,
      receiptToken: purgeData.receiptToken || null,
      accessBlocked: true,
      verifiedAuthDeleted: true,
      completedAt: purgeData.completedAt || null,
    });
  }

  if (!purgeData.requestId) {
    return errorEnvelopeResponse(
      { status: 503, errorCode: 'DELETION_PURGE_MALFORMED', message: 'Unexpected server purge response.', retryable: true },
      requestId,
    );
  }

  // Step 5: Server-side Supabase Auth identity deletion + server-side verification
  const authDel = await deleteAndVerifyAuthIdentity(authAdmin, actorUserId, logger, requestId);
  if (!authDel.ok) {
    await supabaseAdmin.rpc('sba_rpc_mark_consumer_deletion_retryable', {
      p_request_id: purgeData.requestId,
      p_actor_user_id: actorUserId,
      p_failure_code: authDel.failureCode,
    });
    return jsonResponse(503, {
      ok: false,
      errorCode: 'DELETION_RECONCILIATION_REQUIRED',
      status: 'reconciliation_required',
      completed: false,
      retryable: true,
      accessBlocked: true,
      requestId: purgeData.requestId,
      idempotencyKey: purgeData.idempotencyKey || idempotencyKey,
      receiptToken: purgeData.receiptToken || null,
      message: 'Your account access is blocked and data purge succeeded, but Auth identity deletion has not completed yet. You can safely retry to finish deletion.',
    });
  }

  // Step 6: Mark request completed ONLY after verified Auth identity deletion
  const compRes = await supabaseAdmin.rpc('sba_rpc_complete_consumer_deletion', {
    p_request_id: purgeData.requestId,
    p_actor_user_id: actorUserId,
  });
  if (compRes.error) {
    logger.error('completion_mark_failed', { requestId, sqlstate: compRes.error.code || 'unknown' });
    return jsonResponse(503, {
      ok: false,
      errorCode: 'DELETION_COMPLETION_RECORD_FAILED',
      status: 'identity_deletion_pending',
      completed: false,
      retryable: true,
      accessBlocked: true,
      requestId: purgeData.requestId,
      idempotencyKey: purgeData.idempotencyKey || idempotencyKey,
      receiptToken: purgeData.receiptToken || null,
      message: 'Deletion processing — please retry status reconciliation to confirm final completion.',
    });
  }

  const compData = (compRes.data || {}) as { completedAt?: string | null };
  return jsonResponse(200, {
    ok: true,
    status: 'completed',
    completed: true,
    idempotentReplay: Boolean(purgeData.idempotentReplay),
    requestId: purgeData.requestId,
    idempotencyKey: purgeData.idempotencyKey || idempotencyKey,
    receiptToken: purgeData.receiptToken || null,
    accessBlocked: true,
    verifiedAuthDeleted: true,
    completedAt: compData.completedAt || new Date().toISOString(),
  });
}

if (import.meta.main && typeof Deno !== 'undefined' && typeof Deno.serve === 'function') {
  Deno.serve((req: Request): Promise<Response> => handleConsumerAccountDeleteRequest(req));
}
