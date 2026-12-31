/**
 * QCoach Studio — Server-Authoritative Entitlement Edge Function (M2 Work Package E + W1.2-SBA R4 Hardening)
 *
 * GOVERNANCE NOTICE:
 * - SOURCE ONLY — DO NOT DEPLOY TO PRODUCTION WITHOUT EXPLICIT OWNER APPROVAL.
 * - Required server-side environment variables (names only; NEVER commit values):
 *     * SUPABASE_URL
 *     * SUPABASE_ANON_KEY
 *
 * Security invariants:
 * - Authenticates caller strictly via Bearer JWT against Supabase Auth.
 * - Ignores any client-supplied userId, planId, subscription_tier, or isPro fields.
 * - Fails closed (401 on missing/invalid JWT; 403 ACCOUNT_DELETION_PENDING with ZERO
 *   capabilities when account access is blocked pending deletion; Free-only on expired/missing sub).
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Content-Type': 'application/json'
};

const FREE_CAPABILITIES = [
  'core.six_instruments',
  'core.guided_path',
  'core.songbook_public',
  'core.tuner',
  'core.offline_pwa',
  'core.account_sync'
];

export async function handleEntitlementsRequest(req: Request, deps: {
  getEnv?: (key: string) => string | undefined;
  createSupabaseClient?: (url: string, anonKey: string, authHeader: string) => {
    auth: { getUser: (jwt?: string) => Promise<{ data: { user: { id: string } | null }; error: unknown }> };
    rpc: (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
  };
} = {}): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  const getEnv = deps.getEnv || ((k: string) => (typeof Deno !== 'undefined' ? Deno.env.get(k) : undefined));
  const supabaseUrl = getEnv('SUPABASE_URL');
  const supabaseAnonKey = getEnv('SUPABASE_ANON_KEY');

  if (!supabaseUrl || !supabaseAnonKey) {
    return new Response(
      JSON.stringify({
        error: 'Entitlement service configuration missing on server',
        source: 'server',
        status: 'unavailable'
      }),
      { status: 503, headers: CORS_HEADERS }
    );
  }

  const authHeader = req.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return new Response(
      JSON.stringify({
        error: 'Authentication required',
        source: 'server',
        planId: 'free',
        status: 'inactive',
        capabilities: FREE_CAPABILITIES
      }),
      { status: 401, headers: CORS_HEADERS }
    );
  }
  const jwt = authHeader.slice(7).trim();

  try {
    const supabase = deps.createSupabaseClient
      ? deps.createSupabaseClient(supabaseUrl, supabaseAnonKey, authHeader)
      : createClient(supabaseUrl, supabaseAnonKey, {
          global: { headers: { Authorization: authHeader } },
          auth: { persistSession: false, autoRefreshToken: false }
        });

    const { data: userData, error: userErr } = await supabase.auth.getUser(jwt);
    if (userErr || !userData?.user?.id) {
      return new Response(
        JSON.stringify({
          error: 'Invalid or expired caller session',
          source: 'server',
          planId: 'free',
          status: 'inactive',
          capabilities: FREE_CAPABILITIES
        }),
        { status: 401, headers: CORS_HEADERS }
      );
    }

    // Call hardened SECURITY DEFINER RPC (strictly scoped to auth.uid(); guarded by R4 access block)
    const { data, error } = await supabase.rpc('get_my_entitlements');
    if (error) {
      const msg = String(error.message || '');
      if (error.code === '42501' || msg.includes('ACCOUNT_DELETION_PENDING')) {
        return new Response(
          JSON.stringify({
            errorCode: 'ACCOUNT_DELETION_PENDING',
            error: 'Account access is blocked pending deletion.',
            source: 'server',
            status: 'blocked',
            capabilities: []
          }),
          { status: 403, headers: CORS_HEADERS }
        );
      }
      return new Response(
        JSON.stringify({
          source: 'server',
          userId: userData.user.id,
          planId: 'free',
          status: 'inactive',
          capabilities: FREE_CAPABILITIES,
          evaluatedAt: new Date().toISOString(),
          expiresAt: null
        }),
        { status: 200, headers: CORS_HEADERS }
      );
    }

    if (!data) {
      return new Response(
        JSON.stringify({
          source: 'server',
          userId: userData.user.id,
          planId: 'free',
          status: 'inactive',
          capabilities: FREE_CAPABILITIES,
          evaluatedAt: new Date().toISOString(),
          expiresAt: null
        }),
        { status: 200, headers: CORS_HEADERS }
      );
    }

    return new Response(JSON.stringify(data), { status: 200, headers: CORS_HEADERS });
  } catch (_err) {
    return new Response(
      JSON.stringify({
        error: 'Entitlement evaluation failed closed',
        source: 'server',
        planId: 'free',
        status: 'unavailable',
        capabilities: FREE_CAPABILITIES
      }),
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

if (import.meta.main && typeof Deno !== 'undefined' && typeof Deno.serve === 'function') {
  Deno.serve((req: Request): Promise<Response> => handleEntitlementsRequest(req));
}
