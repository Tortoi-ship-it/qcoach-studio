# D4 — Target Architecture (W1.2-SBA R7)

**Status:** LOCAL IMPLEMENTATION AUTHORISED (R2) — NOT AUTHORISED FOR HOSTED APPLICATION  
**Baseline Anchor:** `Tortoi-ship-it/qcoach-studio` branch `main` HEAD `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`  
**Supersedes:** R4/R3 `D4_TARGET_ARCHITECTURE.md` (addresses `R5-01`..`R5-05`; selects Option B PostgREST wrapper architecture)

## 1. Architectural Direction & Controlling R11 Policy

Phase 1 (Wave 1: Ukulele + Guitar) implements **Server-Backed Attestation (`trust_level = 'server_attested'`, `score_origin = 'client_calculated'`)** preserving `DEC-R11-01`:
- **Two qualifying independent demonstrations in separate sessions** (no 3-day minimum elapsed gap between Demo 1 and Demo 2; `R3-01`).
- **Retention checkpoint:** Exactly **7 elapsed UTC days** after Demo 2 (server UTC `now()` authoritative).
- **Phase 1 Trust Boundary:** Structurally unable to create `server_verified` (enforced by DB `CHECK (trust_level = 'server_attested')` and hardcoded RPC values). Future `server_verified` requires a separate Phase 2+ migration and independent server evaluator.
- **Preserved Guardrails:** Wave 1 Ukulele + Guitar only; progression gates/capstones inactive (`blocks_guided_path = false`); zero raw audio upload/retention; guest attempts local-only (never transferred or backfilled); online-only direct submission with fail-closed UX (**"Not saved — will not count toward mastery"** on failure, local formative feedback allowed).

## 2. Authoritative Trust Boundary — Backend-Only `sba_internal` Pattern (R3-02, R3-05, R3-09)

See `diagrams/03_target_architecture_and_trust_boundaries.mmd` and `diagrams/04_target_challenge_submit_sequence.mmd`.

1. **Why Direct PostgREST Write Bypass Is Impossible (`R3-02`, `TR-01`):**
   - All mutating SBA RPCs (`consume_rate_limit`, `issue_session`, `submit_attested_attempt`, `supersede_attempt`, `cleanup_expired_sessions`, `cleanup_rate_limit_buckets`, `privacy_purge_user_data`) live in a **private PostgreSQL schema `sba_internal`** that is **NOT exposed in PostgREST `db_schemas`**, with `REVOKE ALL ON SCHEMA sba_internal FROM PUBLIC, anon, authenticated;`.
   - `authenticated` learners can invoke **only** the read-only `public.sba_get_my_mastery_state()` RPC (scoped strictly to `auth.uid()`, with `service_role` execute grant revoked; `R3-09`).
   - Consequently, no browser or `authenticated` JWT holder can invoke any write RPC directly to bypass Edge Function rate limiting, JWT verification, or schema validation.
2. **Defense-in-Depth Inside PostgreSQL (`R3-02`, `TR-02`, `TR-05`, `TR-06`):**
   - Edge Functions verify the caller's JWT via `supabase.auth.getUser(token)` (never trusting unverified claims or body `userId`) and pass verified `p_actor_user_id` into `sba_internal.*` using `service_role`.
   - Even at the database boundary, `public.sba_rpc_submit_attested_attempt` -> `sba_internal.submit_attested_attempt` accepts **no caller-supplied `payload_sha256`**, enforces the **complete top-level JSONB allowlist**, computes `payload_sha256` authoritatively via `sba_internal.compute_canonical_payload_sha256()`, and hardcodes `trust_level = 'server_attested'` and `score_origin = 'client_calculated'`.
   - **Service-Role Blast Radius Containment:** `service_role` has **zero direct DML (`INSERT/UPDATE/DELETE/TRUNCATE`)** on any SBA table, cannot insert `server_verified`, cannot mutate immutable ledger/supersession rows, and cannot execute `sba_internal.privacy_purge_user_data` (restricted solely to `sba_privacy_ops`).
3. **Two-Step Decoupled Rate Limiting (`R3-05`):**
   - Edge Functions invoke **Step 1** (`public.sba_rpc_consume_rate_limit` -> `sba_internal.consume_rate_limit`) in its **own auto-committed transaction** BEFORE **Step 2** (the business RPC). Business validation failures roll back Step 2 while Step 1's rate-limit increment remains committed.
4. **Deadlock-Free Global Lock Order (`R3-03`, `R3-04`, `CON-10`):**
   - Level 1: Per-user bucket lock (`sba_user_bucket:<uid>`) -> Level 2: Session row lock (`assessment_sessions FOR UPDATE`) -> Level 3: Exclusive supersession graph lock (`sba_sup_graph:<uid|inst|bundle>`) -> Level 4: Projection lock (`sba_proj:<uid|inst|bundle>`).
5. **Dual Immutability, Protected Consumed Sessions & Pseudonymised Purge Audit (`R2-02`, `R2-03`, `R3-08`):**
   - Both `assessment_evidence_ledger` and `assessment_evidence_supersessions` enforce `BEFORE UPDATE OR DELETE` immutability triggers (zero GUC bypass) and `ON DELETE RESTRICT` FKs.
   - Account erasure runs strictly through `sba_internal.privacy_purge_user_data` (`sba_purge_owner` / `sba_privacy_ops` only), recording `database_session_role`, `database_effective_role`, strict-regex `operator_ticket_ref`, and **pseudonymised** `target_user_id_sha256` (explicitly classified as pseudonymised deterministic identifier data, not anonymous data).

## Selected Option B Edge-to-PostgreSQL Invocation Architecture (introduced in R5; retained in R7)

W1.2-SBA R7 resolves the R4 PostgREST exposure contradiction by adopting **Option B — Narrowly Scoped PostgREST Wrapper RPCs in `public`**:

1. **Private Schema Stays Unexposed:** `sba_internal` is **NOT** added to PostgREST `db_schemas`. No internal table (`public.sba_rate_limit_buckets`) or internal function is directly reachable over PostgREST.
2. **Six `SECURITY INVOKER` Wrappers in `public`:** `public.sba_rpc_consume_rate_limit`, `public.sba_rpc_issue_session`, `public.sba_rpc_submit_attested_attempt`, `public.sba_rpc_supersede_attempt`, `public.sba_rpc_cleanup_expired_sessions`, and `public.sba_rpc_cleanup_rate_limit_buckets`. Each sets `SET search_path = ''`, enforces `if current_user <> 'service_role' then raise exception 'FORBIDDEN_WRAPPER_CALLER' using errcode = '42501'; end if;`, revokes `ALL` from `PUBLIC`, `anon`, `authenticated`, and `service_role`, and grants `EXECUTE` **exclusively** to `service_role`.
3. **Zero Public Purge Wrapper:** `sba_internal.privacy_purge_user_data` has **no** `public` wrapper and remains callable only via direct SQL login as `sba_privacy_runner` (`NOINHERIT`) followed by `SET LOCAL ROLE sba_privacy_ops`.
4. **Two-Step Transaction Model & Failure Behaviour:** Edge Functions authenticate the browser JWT via `supabase.auth.getUser(token)`, then use a server-side `service_role` client (`SUPABASE_SERVICE_ROLE_KEY`) to call Step 1 (`public.sba_rpc_consume_rate_limit`, standalone auto-committed TX) before JSON parse, followed by Step 2 (`public.sba_rpc_submit_attested_attempt`, atomic business TX) only if Step 1 returns `{ allowed: true }`. Any PostgREST schema-cache miss (`PGRST202`) or transport outage fails closed with HTTP `503` (`SERVICE_SCHEMA_CACHE_STALE` / `RATE_LIMITER_UNAVAILABLE`), never invokes Step 2, and recovers via `NOTIFY pgrst, 'reload schema';`.

> **DEC-SBA-02 Option B Update (2026-12-30, PO Approved):** A new server practice-session bucket is created **only** when the server UTC calendar date changes. Same-day idle gaps (including 30+ minutes) share the same bucket. The earlier R7 proposal of `>= 30 minutes idle OR distinct UTC calendar day` is superseded.
