/**
 * QCoach Studio — W1.2-SBA Edge Function: assessment-supersede-attempt (WP2)
 *
 * GOVERNANCE NOTICE:
 * - SOURCE ONLY — DO NOT DEPLOY TO HOSTED SUPABASE WITHOUT EXPLICIT PO AUTHORISATION.
 * - Option B: Calls ONLY `public.sba_rpc_consume_rate_limit` (Step 1) and
 *   `public.sba_rpc_supersede_attempt` (Step 2) via server-side `service_role`.
 * - Approved DEC-SBA-05: Admin-only (DB-authoritative `public.profiles.role = 'admin'`),
 *   one-time per target, atomic, cycle-free, audited.
 * - Approved DEC-SBA-06 Limit: 10 admin supersede calls / user / UTC minute.
 */
import {
  ALLOWED_REASON_CODES,
  APPROVED_RATE_LIMITS,
  CORS_HEADERS,
  SbaHandlerDeps,
  consumeRateLimitStep1,
  createDefaultLogger,
  createRequestId,
  errorEnvelopeResponse,
  isUuid,
  jsonResponse,
  mapPostgrestError,
  parseStrictJsonObject,
  readBoundedRawBody,
  verifyBearerJwt,
} from '../_shared/sba.ts';

const ALLOWED_KEYS = new Set([
  'supersededLedgerId',
  'reasonCode',
  'reasonNote',
  'replacementLedgerId',
]);

export function createSupersedeAttemptHandler(deps: SbaHandlerDeps) {
  const logger = deps.logger || createDefaultLogger('assessment-supersede-attempt');
  const limit = deps.rateLimitConfig?.supersede_attempt ?? APPROVED_RATE_LIMITS.supersede_attempt;
  const windowSeconds = deps.rateLimitConfig?.window_seconds ?? APPROVED_RATE_LIMITS.window_seconds;

  return async function handleSupersedeAttempt(req: Request): Promise<Response> {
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
      'supersede_attempt',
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

    const supersededLedgerId = body.supersededLedgerId;
    const reasonCode = typeof body.reasonCode === 'string' ? body.reasonCode.trim() : '';
    const reasonNote =
      body.reasonNote === undefined || body.reasonNote === null
        ? null
        : typeof body.reasonNote === 'string'
        ? body.reasonNote.trim().slice(0, 1000)
        : null;
    const replacementLedgerId =
      body.replacementLedgerId === undefined || body.replacementLedgerId === null
        ? null
        : body.replacementLedgerId;

    if (
      !isUuid(supersededLedgerId) ||
      !ALLOWED_REASON_CODES.has(reasonCode) ||
      (replacementLedgerId !== null && !isUuid(replacementLedgerId))
    ) {
      return errorEnvelopeResponse(
        {
          status: 400,
          errorCode: 'INVALID_REQUEST',
          message: 'Invalid supersede-attempt parameters.',
          retryable: false,
        },
        requestId,
      );
    }

    // 5. Step 2: Business Option B wrapper RPC (DB checks admin role authoritatively)
    try {
      const { data, error } = await deps.supabaseAdmin.rpc('sba_rpc_supersede_attempt', {
        p_actor_user_id: authRes.actorUserId,
        p_superseded_ledger_id: supersededLedgerId,
        p_reason_code: reasonCode,
        p_reason_note: reasonNote,
        p_replacement_ledger_id: replacementLedgerId,
      });
      if (error) {
        const mapped = mapPostgrestError(error);
        logger.warn('supersede_attempt_rpc_error', {
          requestId,
          sqlstate: error.code || 'unknown',
          httpStatus: mapped.status,
        });
        return errorEnvelopeResponse(mapped, requestId);
      }
      return jsonResponse(201, { ...(data as Record<string, unknown>), requestId });
    } catch (err) {
      logger.error('supersede_attempt_transport_error', {
        requestId,
        errName: err instanceof Error ? err.name : 'TransportError',
      });
      return errorEnvelopeResponse(
        {
          status: 503,
          errorCode: 'SERVICE_UNAVAILABLE',
          message: 'Assessment supersession service temporarily unavailable.',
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
  const handler = createSupersedeAttemptHandler({
    authVerifier: { getUser: (token) => supabaseAdmin.auth.getUser(token) },
    supabaseAdmin,
  });
  Deno.serve(handler);
}
