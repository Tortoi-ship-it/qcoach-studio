/**
 * QCoach Studio — Server-Authoritative Entitlement Edge Function (M2 Work Package E)
 *
 * GOVERNANCE NOTICE:
 * - SOURCE ONLY — DO NOT DEPLOY TO PRODUCTION WITHOUT EXPLICIT OWNER APPROVAL.
 * - Required server-side environment variables (names only; NEVER commit values):
 *     * SUPABASE_URL
 *     * SUPABASE_ANON_KEY
 *     * SUPABASE_SERVICE_ROLE_KEY (optional if using caller-scoped RPC only;
 *       this function uses caller JWT + SECURITY DEFINER RPC get_my_entitlements
 *       so no service-role bypass is even required for routine reads)
 *
 * Security invariants:
 * - Authenticates caller strictly via Bearer JWT against Supabase Auth.
 * - Ignores any client-supplied userId, planId, subscription_tier, or isPro fields.
 * - Fails closed (401 on missing/invalid JWT; Free-only on expired/canceled/missing sub).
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

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');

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

  try {
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false }
    });

    const { data: userData, error: userErr } = await supabase.auth.getUser();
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

    // Call hardened SECURITY DEFINER RPC (strictly scoped to auth.uid())
    const { data, error } = await supabase.rpc('get_my_entitlements');
    if (error || !data) {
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
});
