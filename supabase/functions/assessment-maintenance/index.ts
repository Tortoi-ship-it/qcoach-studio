/**
 * QCoach Studio — W1.2-SBA Edge Function: assessment-maintenance (WP2)
 *
 * GOVERNANCE NOTICE:
 * - SOURCE ONLY — DO NOT DEPLOY OR SCHEDULE IN HOSTED SUPABASE WITHOUT EXPLICIT
 *   PO STAGING AUTHORISATION AND COUNSEL/SECURITY SIGN-OFF FOR DEC-SBA-08.
 * - Option B: Calls ONLY `public.sba_rpc_cleanup_expired_sessions` (24-hour grace)
 *   and `public.sba_rpc_cleanup_rate_limit_buckets` (24-hour window) via `service_role`.
 * - NEVER touches consumed sessions or privacy purge.
 */
import {
  CORS_HEADERS,
  SafeLogger,
  SupabaseAdminRpcClient,
  createDefaultLogger,
  createRequestId,
  errorEnvelopeResponse,
  jsonResponse,
  mapPostgrestError,
} from '../_shared/sba.ts';

export interface MaintenanceHandlerDeps {
  supabaseAdmin: SupabaseAdminRpcClient;
  maintenanceToken: string;
  logger?: SafeLogger;
}

export function createMaintenanceHandler(deps: MaintenanceHandlerDeps) {
  const logger = deps.logger || createDefaultLogger('assessment-maintenance');

  return async function handleMaintenance(req: Request): Promise<Response> {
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

    const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
    if (!deps.maintenanceToken || authHeader !== `Bearer ${deps.maintenanceToken}`) {
      return errorEnvelopeResponse(
        { status: 401, errorCode: 'UNAUTHORIZED', message: 'Invalid maintenance credential.', retryable: false },
        requestId,
      );
    }

    try {
      const sesRes = await deps.supabaseAdmin.rpc('sba_rpc_cleanup_expired_sessions', {
        p_grace_interval: '24 hours',
        p_batch_limit: 1000,
      });
      if (sesRes.error) {
        const mapped = mapPostgrestError(sesRes.error);
        logger.warn('maintenance_sessions_cleanup_error', { requestId, sqlstate: sesRes.error.code });
        return errorEnvelopeResponse(mapped, requestId);
      }

      const rlRes = await deps.supabaseAdmin.rpc('sba_rpc_cleanup_rate_limit_buckets', {
        p_older_than: '24 hours',
        p_batch_limit: 5000,
      });
      if (rlRes.error) {
        const mapped = mapPostgrestError(rlRes.error);
        logger.warn('maintenance_rate_limit_cleanup_error', { requestId, sqlstate: rlRes.error.code });
        return errorEnvelopeResponse(mapped, requestId);
      }

      return jsonResponse(200, {
        status: 'ok',
        expiredUnconsumedSessionsDeleted: sesRes.data,
        rateLimitBucketsDeleted: rlRes.data,
        requestId,
      });
    } catch (err) {
      logger.error('maintenance_transport_error', {
        requestId,
        errName: err instanceof Error ? err.name : 'TransportError',
      });
      return errorEnvelopeResponse(
        { status: 503, errorCode: 'SERVICE_UNAVAILABLE', message: 'Maintenance cleanup unavailable.', retryable: true },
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
  const maintenanceToken = Deno.env.get('SBA_MAINTENANCE_BEARER_TOKEN') || '';
  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const handler = createMaintenanceHandler({ supabaseAdmin, maintenanceToken });
  Deno.serve(handler);
}
