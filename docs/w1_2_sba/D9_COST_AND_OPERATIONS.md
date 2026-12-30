# D9 — Cost and Operations (W1.2-SBA R7)

**Status:** LOCAL IMPLEMENTATION AUTHORISED (R2) — NOT AUTHORISED FOR HOSTED APPLICATION  
**Supersedes:** R6 `D9_COST_AND_OPERATIONS.md` (updated for `R7-01`, `R7-05`, `R7-09`)

## 1. Operational Abuse Controls & Exact Rate-Limit Ordering

Rate limits are **operational abuse/quota controls**, not identity-proof mechanisms. `D5`, `D9`, and `diagrams/04_target_challenge_submit_sequence.mmd` enforce the exact request order:

1. **Ingress Hard Body-Size Guard (`<= 8,192` bytes) & Pre-JWT Edge/IP Throttling:** Oversized bodies (`> 8,192` bytes -> `413`) and unauthenticated floods (`401`) are bounded by the Edge/IP ingress limiter and explicitly **do NOT** increment per-user DB `public.sba_rate_limit_buckets`.
2. **Step 1 — Standalone Auto-Committed Per-User Rate Limit via `public.sba_rpc_consume_rate_limit` (Option B PostgREST wrapper -> internal delegate `sba_internal.consume_rate_limit`) BEFORE JSON Parse / Schema Validation:**
   - Executed immediately after `auth.getUser(token)` succeeds using server-side `SUPABASE_SERVICE_ROLE_KEY`.
   - If PostgREST returns `PGRST202` -> **fail closed (`503 SERVICE_SCHEMA_CACHE_STALE`)**; Step 2 is never called.
   - If limiter transport/DB is unavailable -> **fail closed (`503 RATE_LIMITER_UNAVAILABLE`)**; Step 2 is never called.
   - If `allowed = false` -> return `429 RATE_LIMITED` with `resetAtUtc`; Step 2 is never called.
   - Because Step 1 commits before JSON parsing, authenticated malformed JSON, unknown/server-owned keys, and Step 2 business errors all durably consume a rate-limit hit.
3. **Provisional Rate-Limit Thresholds (`DEC-SBA-06` — OPEN — NOT APPROVED):**
   - Proposed starting figures for Product Owner review: `10` session starts / UTC min, `20` attempt submits / UTC min, `10` admin supersede calls / UTC min, max `3` active open sessions per user, `8,192`-byte body cap.
   - **Gate Requirement:** Production thresholds are **NOT** hard-coded or decided by engineering; all limits are injectable configuration parameters pending formal **`DEC-SBA-06`** approval. Any values in `tests/edge/edge_handlers_sim.mjs` (`PROVISIONAL_TEST_FIXTURE_LIMITS`) are strictly local test fixtures.

## 2. Scheduled Maintenance & Privacy Operations (`R7-01`)

- **Expired Unconsumed Sessions (Scheduled PostgREST Job):** Invokes **`public.sba_rpc_cleanup_expired_sessions(p_grace_interval, p_batch_limit)`** via `service_role` (Option B wrapper -> internal delegate `sba_internal.cleanup_expired_sessions`; never deletes consumed sessions; grace period pending `DEC-SBA-07` / `DEC-SBA-08`).
- **Stale Rate-Limit Buckets (Scheduled PostgREST Job):** Invokes **`public.sba_rpc_cleanup_rate_limit_buckets(p_older_than, p_batch_limit)`** via `service_role` (Option B wrapper -> internal delegate `sba_internal.cleanup_rate_limit_buckets`; hard `>= 1 hour` floor protects active UTC minute bucket).
- **Privacy Purge Runner (Sole Direct-SQL Exception — Never PostgREST):** Invoked exclusively by `sba_privacy_runner` (`LOGIN`, `NOINHERIT`, `NOBYPASSRLS`) executing `SET LOCAL ROLE sba_privacy_ops;` -> `sba_internal.privacy_purge_user_data(target_user_id, operator_ticket_ref)` under MFA, two-person DSAR ticket approval, short-lived Vault credentials, and documented revocation (`D8`). Hosted Supabase role feasibility is a mandatory `E0-T1` (`DEC-SBA-09`) gate.

## 3. PostgREST Configuration, Service-Role Custody & Schema-Cache Recovery

- **Supabase Exposed Schemas:** `public` ONLY (`sba_internal` strictly excluded from PostgREST `db_schemas`).
- **Service-Role Custody:** `SUPABASE_SERVICE_ROLE_KEY` is stored solely as a server-side Supabase Edge Function secret; never committed to Git, never shipped in client bundles, never emitted in structured logs or test fixtures.
- **Schema-Cache Recovery (`PGRST202`):** Post-migration and on any sustained HTTP `503 SERVICE_SCHEMA_CACHE_STALE` (`PGRST202`) alert, an authorised operator executes `NOTIFY pgrst, 'reload schema';` and verifies `service_role` `EXECUTE` grants on all six `public.sba_rpc_*` wrappers (not executed against hosted Supabase in design-only mode).

## 4. Cost Envelope & Privacy-Safe Observability

- Assuming 1,000 active learners (~20,000 attempts/month): ~40K–50K Edge invocations/month, < 50 MB/month ledger + index growth, **$0 audio storage/egress** (hard zero-audio invariant).
- Structured logs allowlist ONLY `requestId`, `endpoint`, `rpcName`, `httpStatus`, `errorCode`, `sessionId`, `ledgerId`, `supersessionId`, `rateLimitAllowed`.
- Alerts on spikes in `429`, `503 SERVICE_SCHEMA_CACHE_STALE`, `503 RATE_LIMITER_UNAVAILABLE`, `503 AUTH_SERVICE_UNAVAILABLE`, `INVALID_NONCE`, `5xx`, cleanup job failures, or any unexpected PostgREST exposure of `sba_internal`.

> **DEC-SBA-02 Option B Update (2026-12-30, PO Approved):** A new server practice-session bucket is created **only** when the server UTC calendar date changes. Same-day idle gaps (including 30+ minutes) share the same bucket. The earlier R7 proposal of `>= 30 minutes idle OR distinct UTC calendar day` is superseded.
