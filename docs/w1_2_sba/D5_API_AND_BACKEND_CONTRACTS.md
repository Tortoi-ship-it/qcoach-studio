# D5 — API and Backend Contracts (W1.2-SBA R7)

**Status:** LOCAL IMPLEMENTATION AUTHORISED (R2) — NOT AUTHORISED FOR HOSTED APPLICATION  
**Supersedes:** R6 `D5_API_AND_BACKEND_CONTRACTS.md` (updated for `R7-01`, `R7-02`, `R7-04`, `R7-05`, `R7-09`)

## 1. Exact Edge Request Execution Sequence (Option B Frozen)

All write Edge Functions (`assessment-session-start`, `assessment-attempt-submit`, `assessment-supersede-attempt`) execute this exact sequence using server-side `SUPABASE_SERVICE_ROLE_KEY` credentials (never sent to browsers, client bundles, or logs). Direct PostgREST calls to private `sba_internal` functions are **prohibited**; every Edge/PostgREST call targets an Option B `public.sba_rpc_*` wrapper:

1. **Ingress Hard Body-Size Guard (`<= 8,192` bytes):** Enforced before JWT extraction or DB contact. Requests `> 8,192` bytes immediately return `413 PAYLOAD_TOO_LARGE` (counted by Edge/IP ingress limiter only; NOT counted in per-user `public.sba_rate_limit_buckets`).
2. **Extract & Verify Bearer JWT (`supabase.auth.getUser(token)`):** Missing or invalid tokens return `401 UNAUTHENTICATED`. Auth verifier transport exceptions return deterministic `503 AUTH_SERVICE_UNAVAILABLE` (retryable; Step 1 and Step 2 are never called). `actorUserId` is derived exclusively from the verified Auth response; any client-supplied `userId`, `actorUserId`, `isAdmin`, or `role` is rejected (`400 FORBIDDEN_OR_UNKNOWN_FIELD`).
3. **Step 1 — Per-User Rate Limit (`public.sba_rpc_consume_rate_limit` -> delegate `sba_internal.consume_rate_limit`) in Standalone Auto-Committed Transaction:** Executed immediately after verified identity and **before** JSON parsing or business schema validation. Rate-limit thresholds are injectable configuration parameters gated under **`DEC-SBA-06` (OPEN — not yet approved for production)**.
   - **Schema-cache miss (`PGRST202`):** Fail closed with `503 SERVICE_SCHEMA_CACHE_STALE` (retryable). Step 2 is **NEVER** invoked.
   - **Transport/DB outage:** Fail closed with `503 RATE_LIMITER_UNAVAILABLE` (retryable). Step 2 is **NEVER** invoked.
   - **Over limit (`allowed = false`):** Return `429 RATE_LIMITED` with `resetAtUtc`. Step 2 is **NEVER** invoked.
4. **JSON Parse & Strict Schema Validation:** Because Step 1 already committed, authenticated malformed JSON (`400 MALFORMED_JSON`), unknown/server-owned keys (`400 FORBIDDEN_OR_UNKNOWN_FIELD`), invalid nonce format (`400 INVALID_NONCE_FORMAT`), missing assistance flags, or invalid field values all durably consume a per-user rate-limit hit.
5. **Step 2 — Option B Public PostgREST Business Wrapper (`public.sba_rpc_issue_session`, `public.sba_rpc_submit_attested_attempt`, or `public.sba_rpc_supersede_attempt`):** Invoked via `supabaseAdmin.rpc(...)` using `service_role` in a separate PostgreSQL transaction. Each wrapper enforces `SECURITY INVOKER`, `SET search_path = ''`, and `current_user = 'service_role'`, then delegates internally to `sba_internal.*`. Any Step 2 business error rolls back Step 2 cleanly while Step 1's rate-limit increment remains durably committed.

## 2. Authoritative Six-Wrapper PostgREST Contract Table (`R7-01`, `A04`, `A11`)

| # | Exact PostgREST Wrapper (`public`) | Exact Arguments, PostgreSQL Types & Defaults | Return Type | Allowed Role | Internal Delegate (`sba_internal`, `SECURITY DEFINER`) |
|---|---|---|---|---|---|
| 1 | `public.sba_rpc_consume_rate_limit` | `p_actor_user_id uuid`, `p_action text`, `p_limit int`, `p_window_seconds int default 60` | `jsonb` (`{allowed, currentHits, limit, resetAtUtc}`) | `service_role` ONLY | `sba_internal.consume_rate_limit` |
| 2 | `public.sba_rpc_issue_session` | `p_actor_user_id uuid`, `p_instrument_id text`, `p_task_id text`, `p_requested_mode text`, `p_nonce_hash bytea`, `p_client_app_version text default null` | `jsonb` (`{sessionId, expiresAtUtc, ...}`) | `service_role` ONLY | `sba_internal.issue_session` |
| 3 | `public.sba_rpc_submit_attested_attempt` | `p_actor_user_id uuid`, `p_session_id uuid`, `p_nonce_hash bytea`, `p_idempotency_key uuid`, `p_attempt jsonb` | `jsonb` (`{ledgerId, trustLevel:'server_attested', ...}`) | `service_role` ONLY | `sba_internal.submit_attested_attempt` |
| 4 | `public.sba_rpc_supersede_attempt` | `p_actor_user_id uuid`, `p_superseded_ledger_id uuid`, `p_reason_code text`, `p_reason_note text default null`, `p_replacement_ledger_id uuid default null` | `jsonb` (`{supersessionId, ...}`) | `service_role` ONLY | `sba_internal.supersede_attempt` |
| 5 | `public.sba_rpc_cleanup_expired_sessions` | `p_grace_interval interval default interval '24 hours'`, `p_batch_limit int default 1000` | `integer` (deleted row count) | `service_role` ONLY | `sba_internal.cleanup_expired_sessions` |
| 6 | `public.sba_rpc_cleanup_rate_limit_buckets` | `p_older_than interval default interval '24 hours'`, `p_batch_limit int default 5000` | `integer` (deleted row count) | `service_role` ONLY | `sba_internal.cleanup_rate_limit_buckets` |

*Privacy purge exception:* `sba_internal.privacy_purge_user_data` has **zero** `public` wrapper and is never invoked via PostgREST or `service_role`.

## 3. Canonical SQLSTATE / PostgREST Error Contract (`R7-02`)

PostgREST returns PostgreSQL exceptions as `{ code: "<SQLSTATE>", message: "<SQL exception text>", details, hint }`. `mapPostgrestError(errObj)` in `tests/edge/edge_handlers_sim.mjs` maps this exact real PostgREST shape deterministically:

| SQLSTATE (`error.code`) | SQL Exception (`error.message`) | HTTP Status | Public `errorCode` | Retryable | Source Workflow / RPC |
|---|---|---|---|---|---|
| `PGRST202` | PostgREST schema cache miss | `503` | `SERVICE_SCHEMA_CACHE_STALE` | Yes (after `NOTIFY pgrst, 'reload schema'`) | Step 1 or Step 2 PostgREST call |
| *(Transport throw)* | Auth verifier exception | `503` | `AUTH_SERVICE_UNAVAILABLE` | Yes | All 3 Edge workflows |
| *(Transport throw)* | Step 1 network/DB error | `503` | `RATE_LIMITER_UNAVAILABLE` | Yes | All 3 Edge workflows (Step 1) |
| *(Transport throw)* | Step 2 network/DB error | `503` | `BACKEND_UNAVAILABLE` | Yes | All 3 Edge workflows (Step 2) |
| `28000` | `UNAUTHORIZED` | `401` | `UNAUTHENTICATED` | No | `issue_session`, `submit_attested_attempt` |
| `42501` | `FORBIDDEN` | `403` | `FORBIDDEN` | No | `supersede_attempt` (non-admin) |
| `42501` | `FORBIDDEN_WRAPPER_CALLER` | `403` | `FORBIDDEN_WRAPPER_CALLER` | No | All 6 `public.sba_rpc_*` wrappers |
| `42501` | `INVALID_NONCE` | `403` | `INVALID_NONCE` | No | `submit_attested_attempt` |
| `42501` | `FORBIDDEN_OR_UNKNOWN_FIELD` | `400` | `FORBIDDEN_OR_UNKNOWN_FIELD` | No | `submit_attested_attempt` |
| `P0404` | `TASK_NOT_ELIGIBLE` | `404` | `TASK_NOT_ELIGIBLE` | No | `issue_session` |
| `P0404` | `SESSION_NOT_FOUND` | `404` | `SESSION_NOT_FOUND` | No | `submit_attested_attempt` |
| `P0404` | `LEDGER_RECORD_NOT_FOUND` | `404` | `LEDGER_RECORD_NOT_FOUND` | No | `supersede_attempt` |
| `P0404` | `REPLACEMENT_LEDGER_NOT_FOUND` | `404` | `REPLACEMENT_LEDGER_NOT_FOUND` | No | `supersede_attempt` |
| `P0409` | `IDEMPOTENCY_CONFLICT` | `409` | `IDEMPOTENCY_CONFLICT` | No | `submit_attested_attempt` |
| `P0409` | `SESSION_ALREADY_CONSUMED` | `409` | `SESSION_ALREADY_CONSUMED` | No | `submit_attested_attempt` |
| `P0409` | `TASK_DISABLED_OR_RETIRED` | `409` | `TASK_DISABLED_OR_RETIRED` | No | `submit_attested_attempt` |
| `P0409` | `ALREADY_SUPERSEDED` | `409` | `ALREADY_SUPERSEDED` | No | `supersede_attempt` |
| `P0409` | `REPLACEMENT_ALREADY_SUPERSEDED` | `409` | `REPLACEMENT_ALREADY_SUPERSEDED` | No | `supersede_attempt` |
| `P0410` | `SESSION_EXPIRED` | `410` | `SESSION_EXPIRED` | No | `submit_attested_attempt` |
| `22023` | `INVALID_REQUEST_MODE`, `INVALID_INSTRUMENT`, `INVALID_TASK_ID`, `INVALID_REASON_CODE`, `SELF_SUPERSESSION_PROHIBITED`, `SUPERSESSION_CYCLE_DETECTED`, `METRICS_RANGE_VIOLATION`, `MISSING_ASSISTANCE_FLAGS`, `INVALID_INTERRUPTION_STATE`, etc. | `400` | Exact SQL exception token | No | All business RPCs |
| *(Other)* | Unexpected SQLSTATE | `500` | `INTERNAL_BACKEND_ERROR` | Yes | Any RPC |

**Post-Migration & `PGRST202` Recovery Runbook:**
1. Immediately after applying `migrations/02_PROPOSED_sba_rls_grants_and_rpcs.sql`, execute `NOTIFY pgrst, 'reload schema';`.
2. On any `503 SERVICE_SCHEMA_CACHE_STALE` (`PGRST202`) alert, execute `NOTIFY pgrst, 'reload schema';` and verify `public.sba_rpc_*` grants for `service_role`.

## 4. Unified Nonce Wire & Hash Contract

- **Wire format (`challengeNonce`):** Exactly **64 lowercase hexadecimal characters (`^[0-9a-f]{64}$`)** encoding 32 CSPRNG bytes.
- **Storage & verification:** Edge decodes 64-hex to 32 raw bytes and passes `\\x<sha256_hex>` (`bytea`) to `public.sba_rpc_issue_session` and `public.sba_rpc_submit_attested_attempt`.
- **Log hygiene:** Structured logs allowlist ONLY `requestId`, `endpoint`, `rpcName`, `httpStatus`, `errorCode`, `sessionId`, `ledgerId`, `supersessionId`, `rateLimitAllowed`. Raw `challengeNonce`, Bearer JWTs, and `SUPABASE_SERVICE_ROLE_KEY` are never logged.

## 5. DB-Authoritative Lossless Canonicalization & Validation Parity

PostgreSQL `sba_internal.compute_canonical_payload_sha256(p_session_id uuid, p_attempt jsonb)` is the single authoritative canonical digest implementation (zero `regexp_replace`, lossless RFC 8259 JSON, UTF-8 preserved verbatim, `-0`/`85.0`/`8.5e1` normalized to `0`/`85`, omitted/`null` `clientDurationMs` equivalent, `interruptionReasons` order preserved with duplicates rejected). Every field in `schemas/attempt_submit_request.schema.json` (18 envelope keys, 8 required boolean `assistanceUsed` flags, `interrupted` state rules, metric bounds, `clientDurationMs`, `clientReportedAt`) is independently enforced in SQL before ledger insertion.

## 6. Edge Function Handler Dependency-Injection Contract (`R7-01`, `R7-05`)

All three Edge handlers are formalized in `tests/edge/edge_handlers_sim.mjs` using consistent dependency injection:
- `createSessionStartHandler({ authVerifier, supabaseAdmin, logger, nonceGenerator, rateLimitConfig })`
- `createAttemptSubmitHandler({ authVerifier, supabaseAdmin, logger, rateLimitConfig })`
- `createSupersedeHandler({ authVerifier, supabaseAdmin, logger, rateLimitConfig })`

In this design-only package, `tests/edge/test_all_edge_workflows.mjs` runs **Local Simulation** tests (all 10 cases per workflow). Live Supabase Auth `getUser(token)` verification and deployed Edge Function integration remain **`BLOCKED — NOT EXECUTED`**.

> **DEC-SBA-02 Option B Update (2026-12-30, PO Approved):** A new server practice-session bucket is created **only** when the server UTC calendar date changes. Same-day idle gaps (including 30+ minutes) share the same bucket. The earlier R7 proposal of `>= 30 minutes idle OR distinct UTC calendar day` is superseded.
