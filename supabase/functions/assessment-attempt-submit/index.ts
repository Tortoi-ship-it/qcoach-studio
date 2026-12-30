/**
 * QCoach Studio — W1.2-SBA Edge Function: assessment-attempt-submit (WP2)
 *
 * GOVERNANCE NOTICE:
 * - SOURCE ONLY — DO NOT DEPLOY TO HOSTED SUPABASE WITHOUT EXPLICIT PO AUTHORISATION.
 * - Option B: Calls ONLY `public.sba_rpc_consume_rate_limit` (Step 1) and
 *   `public.sba_rpc_submit_attested_attempt` (Step 2) via server-side `service_role`.
 * - Approved DEC-SBA-06 Limit: 20 attempt submissions / user / UTC minute.
 * - Phase 1 Trust: `server_attested` / `client_calculated` only; zero raw audio.
 */
import {
  APPROVED_RATE_LIMITS,
  CORS_HEADERS,
  SbaHandlerDeps,
  consumeRateLimitStep1,
  createDefaultLogger,
  createRequestId,
  errorEnvelopeResponse,
  encodeHex64ToPgBytea,
  isHex64,
  isUuid,
  jsonResponse,
  mapPostgrestError,
  parseStrictJsonObject,
  readBoundedRawBody,
  verifyBearerJwt,
} from '../_shared/sba.ts';

const ALLOWED_TOP_KEYS = new Set(['sessionId', 'nonceHash', 'idempotencyKey', 'attempt']);
const PROHIBITED_AUDIO_KEYS = new Set(['rawAudio', 'audioBlob', 'audioBuffer', 'pcmFrames', 'wavBase64']);

export function createAttemptSubmitHandler(deps: SbaHandlerDeps) {
  const logger = deps.logger || createDefaultLogger('assessment-attempt-submit');
  const limit = deps.rateLimitConfig?.attempt_submit ?? APPROVED_RATE_LIMITS.attempt_submit;
  const windowSeconds = deps.rateLimitConfig?.window_seconds ?? APPROVED_RATE_LIMITS.window_seconds;

  return async function handleAttemptSubmit(req: Request): Promise<Response> {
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
      'attempt_submit',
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
      if (!ALLOWED_TOP_KEYS.has(k)) {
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

    const sessionId = body.sessionId;
    const nonceHash = body.nonceHash;
    const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
    const attempt = body.attempt;

    if (
      !isUuid(sessionId) ||
      !isHex64(nonceHash) ||
      !isUuid(idempotencyKey) ||
      !attempt ||
      typeof attempt !== 'object' ||
      Array.isArray(attempt)
    ) {
      return errorEnvelopeResponse(
        {
          status: 400,
          errorCode: 'INVALID_REQUEST',
          message: 'Invalid attempt-submit envelope.',
          retryable: false,
        },
        requestId,
      );
    }

    // Reject any raw audio fields at the Edge boundary
    for (const k of Object.keys(attempt as Record<string, unknown>)) {
      if (PROHIBITED_AUDIO_KEYS.has(k)) {
        return errorEnvelopeResponse(
          {
            status: 400,
            errorCode: 'FORBIDDEN_OR_UNKNOWN_FIELD',
            message: 'Raw audio upload is strictly prohibited.',
            retryable: false,
          },
          requestId,
        );
      }
    }

    // 5. Step 2: Business Option B wrapper RPC (independent transaction)
    try {
      const { data, error } = await deps.supabaseAdmin.rpc('sba_rpc_submit_attested_attempt', {
        p_actor_user_id: authRes.actorUserId,
        p_session_id: sessionId,
        p_nonce_hash: encodeHex64ToPgBytea(nonceHash),
        p_idempotency_key: idempotencyKey,
        p_attempt: attempt,
      });
      if (error) {
        const mapped = mapPostgrestError(error);
        logger.warn('attempt_submit_rpc_error', {
          requestId,
          sqlstate: error.code || 'unknown',
          httpStatus: mapped.status,
        });
        return errorEnvelopeResponse(mapped, requestId);
      }
      const payload = (data || {}) as Record<string, unknown>;
      const status = payload.idempotentReplay === true ? 200 : 201;
      return jsonResponse(status, { ...payload, requestId });
    } catch (err) {
      logger.error('attempt_submit_transport_error', {
        requestId,
        errName: err instanceof Error ? err.name : 'TransportError',
      });
      return errorEnvelopeResponse(
        {
          status: 503,
          errorCode: 'SERVICE_UNAVAILABLE',
          message: 'Assessment submission service temporarily unavailable.',
          retryable: true,
        },
        requestId,
      );
    }
  };
}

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
  const handler = createAttemptSubmitHandler({
    authVerifier: { getUser: (token) => supabaseAdmin.auth.getUser(token) },
    supabaseAdmin,
  });
  Deno.serve(handler);
}
