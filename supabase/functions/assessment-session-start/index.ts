/**
 * QCoach Studio — W1.2-SBA Edge Function: assessment-session-start (WP2)
 *
 * GOVERNANCE NOTICE:
 * - SOURCE ONLY — DO NOT DEPLOY TO HOSTED SUPABASE WITHOUT EXPLICIT PO AUTHORISATION.
 * - Option B: Calls ONLY `public.sba_rpc_consume_rate_limit` (Step 1) and
 *   `public.sba_rpc_issue_session` (Step 2) via server-side `service_role`.
 * - Approved DEC-SBA-06 Limit: 10 session starts / user / UTC minute.
 * - Approved DEC-SBA-03 TTL: 15 minutes (enforced server-side in SQL).
 */
import {
  APPROVED_RATE_LIMITS,
  CORS_HEADERS,
  WAVE1_INSTRUMENTS,
  SbaHandlerDeps,
  consumeRateLimitStep1,
  createDefaultLogger,
  createRequestId,
  errorEnvelopeResponse,
  encodeHex64ToPgBytea,
  isHex64,
  jsonResponse,
  mapPostgrestError,
  parseStrictJsonObject,
  readBoundedRawBody,
  verifyBearerJwt,
} from '../_shared/sba.ts';

const ALLOWED_KEYS = new Set([
  'instrumentId',
  'taskId',
  'requestedMode',
  'nonceHash',
  'clientAppVersion',
]);

const ALLOWED_MODES = new Set(['independent', 'guided']);

export function createSessionStartHandler(deps: SbaHandlerDeps) {
  const logger = deps.logger || createDefaultLogger('assessment-session-start');
  const limit = deps.rateLimitConfig?.session_start ?? APPROVED_RATE_LIMITS.session_start;
  const windowSeconds = deps.rateLimitConfig?.window_seconds ?? APPROVED_RATE_LIMITS.window_seconds;

  return async function handleSessionStart(req: Request): Promise<Response> {
    if (req.method === 'OPTIONS') {
      return new Response('ok', { headers: CORS_HEADERS });
    }
    const requestId = createRequestId();
    if (req.method !== 'POST') {
      return errorEnvelopeResponse(
        { status: 405, errorCode: 'METHOD_NOT_ALLOWED', message: 'POST required.', retryable: false },
        requestId,
      );
    }

    // 1. 8 KB ingress cap BEFORE parsing
    const rawRes = await readBoundedRawBody(req);
    if (!rawRes.ok) return errorEnvelopeResponse(rawRes.mapped, requestId);

    // 2. Verify Bearer JWT
    const authRes = await verifyBearerJwt(req, deps.authVerifier, logger, requestId);
    if (!authRes.ok) return errorEnvelopeResponse(authRes.mapped, requestId);

    // 3. Step 1: Standalone committed rate-limit RPC (fail closed)
    const rlRes = await consumeRateLimitStep1(
      deps.supabaseAdmin,
      authRes.actorUserId,
      'session_start',
      limit,
      windowSeconds,
      logger,
      requestId,
    );
    if (!rlRes.ok) {
      const extra = rlRes.retryAfterSec ? { 'Retry-After': String(rlRes.retryAfterSec) } : undefined;
      return errorEnvelopeResponse(rlRes.mapped, requestId, extra);
    }

    // 4. Strict JSON & schema validation
    const parsedRes = parseStrictJsonObject(rawRes.rawText);
    if (!parsedRes.ok) return errorEnvelopeResponse(parsedRes.mapped, requestId);
    const body = parsedRes.body;

    for (const k of Object.keys(body)) {
      if (!ALLOWED_KEYS.has(k)) {
        return errorEnvelopeResponse(
          {
            status: 400,
            errorCode: 'FORBIDDEN_OR_UNKNOWN_FIELD',
            message: `Unknown or prohibited field: ${k}`,
            retryable: false,
          },
          requestId,
        );
      }
    }

    const instrumentId = typeof body.instrumentId === 'string' ? body.instrumentId.trim().toLowerCase() : '';
    const taskId = typeof body.taskId === 'string' ? body.taskId.trim() : '';
    const requestedMode = typeof body.requestedMode === 'string' ? body.requestedMode.trim() : '';
    const nonceHash = body.nonceHash;
    const clientAppVersion =
      typeof body.clientAppVersion === 'string' && body.clientAppVersion.trim()
        ? body.clientAppVersion.trim().slice(0, 64)
        : null;

    if (!WAVE1_INSTRUMENTS.has(instrumentId) || !taskId || taskId.length > 128 || !ALLOWED_MODES.has(requestedMode) || !isHex64(nonceHash)) {
      return errorEnvelopeResponse(
        {
          status: 400,
          errorCode: 'INVALID_REQUEST',
          message: 'Invalid session-start parameters (Wave 1 Ukulele/Guitar, valid taskId, requestedMode in [independent|guided], and 64-hex nonceHash required).',
          retryable: false,
        },
        requestId,
      );
    }

    // 5. Step 2: Business Option B wrapper RPC (independent transaction)
    try {
      const { data, error } = await deps.supabaseAdmin.rpc('sba_rpc_issue_session', {
        p_actor_user_id: authRes.actorUserId,
        p_instrument_id: instrumentId,
        p_task_id: taskId,
        p_requested_mode: requestedMode,
        p_nonce_hash: encodeHex64ToPgBytea(nonceHash),
        p_client_app_version: clientAppVersion,
      });
      if (error) {
        const mapped = mapPostgrestError(error);
        logger.warn('session_start_rpc_error', {
          requestId,
          sqlstate: error.code || 'unknown',
          httpStatus: mapped.status,
        });
        return errorEnvelopeResponse(mapped, requestId);
      }
      return jsonResponse(201, { ...(data as Record<string, unknown>), requestId });
    } catch (err) {
      logger.error('session_start_transport_error', {
        requestId,
        errName: err instanceof Error ? err.name : 'TransportError',
      });
      return errorEnvelopeResponse(
        {
          status: 503,
          errorCode: 'SERVICE_UNAVAILABLE',
          message: 'Assessment session service temporarily unavailable.',
          retryable: true,
        },
        requestId,
      );
    }
  };
}

// Deno Edge Runtime Entrypoint
declare const Deno: {
  env: { get: (k: string) => string | undefined };
  serve: (handler: (req: Request) => Promise<Response>) => void;
} | undefined;

if (typeof Deno !== 'undefined' && typeof Deno.serve === 'function') {
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const handler = createSessionStartHandler({
    authVerifier: { getUser: (token) => supabaseAdmin.auth.getUser(token) },
    supabaseAdmin,
  });
  Deno.serve(handler);
}
