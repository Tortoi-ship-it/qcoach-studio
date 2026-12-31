/**
 * QCoach Studio — W1.2-SBA Shared Edge Function Module (WP2 / Option B)
 *
 * GOVERNANCE NOTICE:
 * - LOCAL IMPLEMENTATION ARTIFACT — DO NOT DEPLOY TO HOSTED SUPABASE WITHOUT
 *   EXPLICIT PRODUCT OWNER STAGING/PRODUCTION AUTHORISATION.
 * - Option B Frozen Boundary:
 *   * Edge Functions invoke ONLY the six `public.sba_rpc_*` wrappers using a
 *     server-side `service_role` Supabase client.
 *   * NEVER invoke `sba_internal.*` directly.
 *   * NEVER expose or invoke `sba_internal.privacy_purge_user_data` from Edge.
 * - Approved PO Rate Limits (DEC-SBA-06 Option A, per user per UTC minute):
 *   * session_start: 10
 *   * attempt_submit: 20
 *   * supersede_attempt: 10
 */

export const MAX_INGRESS_BYTES = 8192;

export const APPROVED_RATE_LIMITS = Object.freeze({
  session_start: 10,
  attempt_submit: 20,
  supersede_attempt: 10,
  account_delete: 5,
  window_seconds: 60,
});

export const WAVE1_INSTRUMENTS = new Set(['ukulele', 'guitar']);

export const ALLOWED_REASON_CODES = new Set([
  'rubric_defect',
  'abuse_revocation',
  'duplicate_remediation',
  'admin_correction',
]);

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
};

export interface PostgrestErrorShape {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
}

export interface MappedHttpError {
  status: number;
  errorCode: string;
  message: string;
  retryable: boolean;
}

export interface SafeLogger {
  info: (event: string, meta?: Record<string, unknown>) => void;
  warn: (event: string, meta?: Record<string, unknown>) => void;
  error: (event: string, meta?: Record<string, unknown>) => void;
}

export interface AuthVerifier {
  getUser: (token: string) => Promise<{
    data: { user: { id: string } | null } | null;
    error: { message?: string } | null;
  }>;
}

export interface SupabaseAdminRpcClient {
  rpc: (
    fnName: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: PostgrestErrorShape | null }>;
}

export interface SbaHandlerDeps {
  authVerifier: AuthVerifier;
  supabaseAdmin: SupabaseAdminRpcClient;
  logger?: SafeLogger;
  rateLimitConfig?: {
    session_start?: number;
    attempt_submit?: number;
    supersede_attempt?: number;
    window_seconds?: number;
  };
}

const REDACTED_KEYS = new Set([
  'authorization',
  'jwt',
  'token',
  'accesstoken',
  'service_role_key',
  'servicerolekey',
  'apikey',
  'nonce',
  'noncehash',
  'rawaudio',
  'audio',
  'pcm',
  'payload',
]);

export function sanitizeLogMeta(meta?: Record<string, unknown>): Record<string, unknown> {
  if (!meta || typeof meta !== 'object') return {};
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (REDACTED_KEYS.has(k.toLowerCase())) continue;
    if (typeof v === 'string' && v.length > 256) {
      clean[k] = `${v.slice(0, 64)}...[truncated]`;
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

export function createDefaultLogger(scope: string): SafeLogger {
  const emit = (level: string, event: string, meta?: Record<string, unknown>) => {
    const entry = {
      ts: new Date().toISOString(),
      level,
      scope,
      event,
      ...sanitizeLogMeta(meta),
    };
    if (level === 'error') console.error(JSON.stringify(entry));
    else if (level === 'warn') console.warn(JSON.stringify(entry));
    else console.info(JSON.stringify(entry));
  };
  return {
    info: (event, meta) => emit('info', event, meta),
    warn: (event, meta) => emit('warn', event, meta),
    error: (event, meta) => emit('error', event, meta),
  };
}

export function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, ...(extraHeaders || {}) },
  });
}

export function errorEnvelopeResponse(
  mapped: MappedHttpError,
  requestId: string,
  extraHeaders?: Record<string, string>,
): Response {
  return jsonResponse(
    mapped.status,
    {
      errorCode: mapped.errorCode,
      message: mapped.message,
      retryable: mapped.retryable,
      requestId,
    },
    extraHeaders,
  );
}

/**
 * Canonical PostgREST / SQLSTATE -> HTTP Error Mapper (R7 D5 Authoritative Table)
 * Expects realistic PostgREST error objects `{ code: SQLSTATE, message: businessText }`.
 */
export function mapPostgrestError(err: PostgrestErrorShape | null | undefined): MappedHttpError {
  const code = String(err?.code || '').trim();
  const msg = String(err?.message || '').trim();

  if (code === 'PGRST202') {
    return {
      status: 503,
      errorCode: 'SERVICE_SCHEMA_CACHE_STALE',
      message: 'Assessment service temporarily unavailable (schema cache reload required).',
      retryable: true,
    };
  }
  if (code === '28000') {
    return {
      status: 401,
      errorCode: 'UNAUTHORIZED',
      message: 'Authentication required.',
      retryable: false,
    };
  }
  if (code === '42501') {
    if (msg.includes('FORBIDDEN_OR_UNKNOWN_FIELD')) {
      return {
        status: 400,
        errorCode: 'FORBIDDEN_OR_UNKNOWN_FIELD',
        message: 'Request contains an unknown or prohibited field.',
        retryable: false,
      };
    }
    if (msg.includes('INVALID_NONCE')) {
      return {
        status: 403,
        errorCode: 'INVALID_NONCE',
        message: 'Session nonce verification failed.',
        retryable: false,
      };
    }
    if (msg.includes('ACCOUNT_ACCESS_BLOCKED')) {
      return {
        status: 403,
        errorCode: 'ACCOUNT_ACCESS_BLOCKED',
        message: 'Account access is blocked while account deletion is processing.',
        retryable: false,
      };
    }
    if (msg.includes('APPROVER_MFA_REQUIRED')) {
      return {
        status: 403,
        errorCode: 'APPROVER_MFA_REQUIRED',
        message: 'MFA assurance (aal2) is required for deletion approvals.',
        retryable: false,
      };
    }
    if (msg.includes('SELF_APPROVAL_PROHIBITED')) {
      return {
        status: 403,
        errorCode: 'SELF_APPROVAL_PROHIBITED',
        message: 'An approver cannot approve their own deletion request.',
        retryable: false,
      };
    }
    return {
      status: 403,
      errorCode: 'FORBIDDEN',
      message: 'Caller is not authorised for this operation.',
      retryable: false,
    };
  }
  if (code === 'P0404') {
    const known404 = [
      'TASK_NOT_ELIGIBLE',
      'SESSION_NOT_FOUND',
      'LEDGER_RECORD_NOT_FOUND',
      'REPLACEMENT_LEDGER_NOT_FOUND',
    ];
    const matched = known404.find((k) => msg.includes(k)) || 'RESOURCE_NOT_FOUND';
    return {
      status: 404,
      errorCode: matched,
      message: 'Requested assessment resource was not found or is not eligible.',
      retryable: false,
    };
  }
  if (code === 'P0409') {
    const known409 = [
      'IDEMPOTENCY_CONFLICT',
      'SESSION_ALREADY_CONSUMED',
      'TASK_DISABLED_OR_RETIRED',
      'ALREADY_SUPERSEDED',
      'REPLACEMENT_ALREADY_SUPERSEDED',
    ];
    const matched = known409.find((k) => msg.includes(k)) || 'CONFLICT';
    return {
      status: 409,
      errorCode: matched,
      message: 'Assessment operation conflicts with existing server state.',
      retryable: false,
    };
  }
  if (code === 'P0410') {
    return {
      status: 410,
      errorCode: 'SESSION_EXPIRED',
      message: 'Assessment session has expired.',
      retryable: false,
    };
  }
  if (code === '22023') {
    const known400 = [
      'SELF_SUPERSESSION_PROHIBITED',
      'REPLACEMENT_SCOPE_MISMATCH',
      'SUPERSESSION_CYCLE_DETECTED',
      'INVALID_REASON_CODE',
    ];
    const matched = known400.find((k) => msg.includes(k)) || 'INVALID_REQUEST';
    return {
      status: 400,
      errorCode: matched,
      message: 'Request failed server validation.',
      retryable: false,
    };
  }
  return {
    status: 503,
    errorCode: 'SERVICE_UNAVAILABLE',
    message: 'Assessment service temporarily unavailable.',
    retryable: true,
  };
}

/**
 * Step 0: Enforce 8 KB raw body cap BEFORE JSON parsing.
 */
export async function readBoundedRawBody(
  req: Request,
  maxBytes: number = MAX_INGRESS_BYTES,
): Promise<{ ok: true; rawText: string } | { ok: false; mapped: MappedHttpError }> {
  const contentLengthHeader = req.headers.get('content-length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return {
        ok: false,
        mapped: {
          status: 413,
          errorCode: 'PAYLOAD_TOO_LARGE',
          message: `Request body exceeds ${maxBytes}-byte limit.`,
          retryable: false,
        },
      };
    }
  }

  let buf: ArrayBuffer;
  try {
    buf = await req.arrayBuffer();
  } catch {
    return {
      ok: false,
      mapped: {
        status: 400,
        errorCode: 'INVALID_REQUEST_BODY',
        message: 'Unable to read request body.',
        retryable: false,
      },
    };
  }

  if (buf.byteLength > maxBytes) {
    return {
      ok: false,
      mapped: {
        status: 413,
        errorCode: 'PAYLOAD_TOO_LARGE',
        message: `Request body exceeds ${maxBytes}-byte limit.`,
        retryable: false,
      },
    };
  }

  const rawText = new TextDecoder('utf-8', { fatal: false }).decode(buf);
  return { ok: true, rawText };
}

/**
 * Step 0.5: Verify Bearer JWT via Supabase Auth (fail closed on verifier throw -> 503).
 */
export async function verifyBearerJwt(
  req: Request,
  authVerifier: AuthVerifier,
  logger: SafeLogger,
  requestId: string,
): Promise<{ ok: true; actorUserId: string } | { ok: false; mapped: MappedHttpError }> {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      mapped: {
        status: 401,
        errorCode: 'UNAUTHORIZED',
        message: 'Missing or invalid Bearer token.',
        retryable: false,
      },
    };
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return {
      ok: false,
      mapped: {
        status: 401,
        errorCode: 'UNAUTHORIZED',
        message: 'Empty Bearer token.',
        retryable: false,
      },
    };
  }

  try {
    const { data, error } = await authVerifier.getUser(token);
    if (error || !data?.user?.id) {
      return {
        ok: false,
        mapped: {
          status: 401,
          errorCode: 'UNAUTHORIZED',
          message: 'Invalid or expired caller session.',
          retryable: false,
        },
      };
    }
    return { ok: true, actorUserId: String(data.user.id) };
  } catch (err) {
    logger.error('auth_verifier_unavailable', {
      requestId,
      errName: err instanceof Error ? err.name : 'AuthError',
    });
    return {
      ok: false,
      mapped: {
        status: 503,
        errorCode: 'AUTH_SERVICE_UNAVAILABLE',
        message: 'Authentication service temporarily unavailable.',
        retryable: true,
      },
    };
  }
}

/**
 * Step 1: Independent committed rate-limit transaction via Option B wrapper.
 * Fail closed on transport throw, PGRST202, RPC error, or over-limit.
 */
export async function consumeRateLimitStep1(
  supabaseAdmin: SupabaseAdminRpcClient,
  actorUserId: string,
  action: 'session_start' | 'attempt_submit' | 'supersede_attempt' | 'account_delete',
  limit: number,
  windowSeconds: number,
  logger: SafeLogger,
  requestId: string,
): Promise<{ ok: true } | { ok: false; mapped: MappedHttpError; retryAfterSec?: number }> {
  let rpcRes: { data: unknown; error: PostgrestErrorShape | null };
  try {
    rpcRes = await supabaseAdmin.rpc('sba_rpc_consume_rate_limit', {
      p_actor_user_id: actorUserId,
      p_action: action,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
  } catch (err) {
    logger.error('rate_limit_transport_failure', {
      requestId,
      action,
      errName: err instanceof Error ? err.name : 'TransportError',
    });
    return {
      ok: false,
      mapped: {
        status: 503,
        errorCode: 'RATE_LIMIT_UNAVAILABLE',
        message: 'Rate-limit service temporarily unavailable.',
        retryable: true,
      },
    };
  }

  if (rpcRes.error) {
    const mapped = mapPostgrestError(rpcRes.error);
    logger.warn('rate_limit_rpc_error', {
      requestId,
      action,
      sqlstate: rpcRes.error.code || 'unknown',
      httpStatus: mapped.status,
    });
    return { ok: false, mapped };
  }

  const row = rpcRes.data as { allowed?: boolean; retryAfterSec?: number } | null;
  if (!row || typeof row.allowed !== 'boolean') {
    return {
      ok: false,
      mapped: {
        status: 503,
        errorCode: 'RATE_LIMIT_UNAVAILABLE',
        message: 'Malformed rate-limit response.',
        retryable: true,
      },
    };
  }

  if (!row.allowed) {
    const retryAfterSec = typeof row.retryAfterSec === 'number' && row.retryAfterSec > 0
      ? Math.ceil(row.retryAfterSec)
      : 60;
    logger.warn('rate_limit_exceeded', { requestId, action, retryAfterSec });
    return {
      ok: false,
      retryAfterSec,
      mapped: {
        status: 429,
        errorCode: 'RATE_LIMITED',
        message: 'Too many requests. Please wait before retrying.',
        retryable: true,
      },
    };
  }

  return { ok: true };
}

export function parseStrictJsonObject(
  rawText: string,
): { ok: true; body: Record<string, unknown> } | { ok: false; mapped: MappedHttpError } {
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ok: false,
        mapped: {
          status: 400,
          errorCode: 'INVALID_JSON_PAYLOAD',
          message: 'Request body must be a JSON object.',
          retryable: false,
        },
      };
    }
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return {
      ok: false,
      mapped: {
        status: 400,
        errorCode: 'INVALID_JSON_PAYLOAD',
        message: 'Malformed JSON request body.',
        retryable: false,
      },
    };
  }
}

export function isHex64(val: unknown): val is string {
  return typeof val === 'string' && /^[0-9a-f]{64}$/.test(val);
}

/**
 * Converts a validated 64-character lowercase hex string (32 bytes) into
 * PostgreSQL bytea hex-input format (`\x<64-hex>`) for PostgREST RPC binding.
 * Throws if input is not an exact 64-character lowercase hex string.
 */
export function encodeHex64ToPgBytea(hex64: string): string {
  if (!isHex64(hex64)) {
    throw new Error('INVALID_NONCE_HEX64');
  }
  return `\\x${hex64}`;
}

export function isUuid(val: unknown): val is string {
  return (
    typeof val === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val)
  );
}

export function createRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Historical compatibility helpers for the retained admin-approval Edge Function.
 * This function is not part of the consumer self-service deletion path.
 */
export async function readBoundedJsonBody(
  req: Request,
  maxBytes: number = MAX_INGRESS_BYTES,
): Promise<
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; status: number; errorCode: string }
> {
  const raw = await readBoundedRawBody(req, maxBytes);
  if (!raw.ok) {
    return { ok: false, status: raw.mapped.status, errorCode: raw.mapped.errorCode };
  }
  const parsed = parseStrictJsonObject(raw.rawText);
  if (!parsed.ok) {
    return { ok: false, status: parsed.mapped.status, errorCode: parsed.mapped.errorCode };
  }
  return { ok: true, body: parsed.body };
}

/** Emit only explicitly supplied, non-sensitive event metadata. */
export function safeLog(event: string, meta?: Record<string, unknown>): void {
  console.info(JSON.stringify({
    ts: new Date().toISOString(),
    level: 'info',
    scope: 'legacy-deletion-approval',
    event,
    ...sanitizeLogMeta(meta),
  }));
}

