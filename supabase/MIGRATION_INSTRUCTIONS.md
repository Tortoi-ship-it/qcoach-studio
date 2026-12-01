# QCoach Studio — Supabase Migration, Fresh Install & Safety Instructions

**Applies to:** QCoach Studio M0 live-hardened database and M1 (`v7.1.0-m1`) application release  
**Production Supabase project:** `qcoach-studio` (`ismsbmehuzzgypdovawu`, PostgreSQL 17, region `ap-northeast-1`)  

---

## 1. Existing Production Installation — DO NOT RE-RUN MIGRATIONS

**STOP: Both M0 database migrations have ALREADY been applied and verified on the live production `qcoach-studio` Supabase project.**

- **Do NOT execute** `supabase/migrations/20261201120000_m0_security_hardening.sql` again against production.
- **Do NOT execute** `supabase/migrations/20261201094402_m0_role_constraint_and_rls_policy_optimization.sql` again against production.
- **Do NOT run** `supabase/schema.sql` against the existing production database.
- **M1 (`v7.1.0-m1`) requires NO production database migration** and NO changes to production Supabase tables, RLS policies, grants, views, or migration history.

### Recorded Production Migration History (Authoritative State)

| Application Order | Recorded Supabase Version | Recorded Migration Name | Repository Source File |
|---:|---|---|---|
| **1st** | `20261201094238` | `20261201120000_m0_security_hardening` | `supabase/migrations/20261201120000_m0_security_hardening.sql` |
| **2nd** | `20261201094402` | `m0_role_constraint_and_rls_policy_optimization` | `supabase/migrations/20261201094402_m0_role_constraint_and_rls_policy_optimization.sql` |

---

## 2. Historical Migration Ordering & Reconciliation Warning (Critical)

**WARNING: Do NOT blindly execute files in `supabase/migrations/` in alphabetical/filename order (e.g., via an automated `ls | sort` runner or naive CLI replay).**

### Why Filename Order Differs from Actual Execution Order
1. `20261201120000_m0_security_hardening.sql` carries timestamp `20261201120000` in its filename, but it was **applied FIRST** in production (recorded as version `20261201094238`). It creates the granular M0 RLS policies (`"Users read own profile"`, `"Users insert own profile"`, etc.), adds `drill_scorecards.verification_status`, hardens `public.is_admin()`, applies least-privilege column grants, and recreates the `v_insights_*` views with `security_invoker = true`.
2. `20261201094402_m0_role_constraint_and_rls_policy_optimization.sql` carries an **earlier** timestamp (`20261201094402`) in its filename, but it was **applied SECOND** in production (recorded as version `20261201094402`). It adds `profiles_role_check` and runs `ALTER POLICY` on the granular M0 policies to wrap `auth.uid()` and `public.is_admin()` in scalar subqueries.
3. Because `20261201094402_...` sorts *before* `20261201120000_...` lexicographically, executing migrations strictly in filename order against a pre-M0 database will fail when `ALTER POLICY` references granular policies that have not been created yet.

### Reconciling Migration History on an Existing Installation
If you are auditing or reconciling an existing Supabase project (or connecting Supabase CLI to the live project):
1. **Inspect** `supabase_migrations.schema_migrations` first (read-only):
   ```sql
   select version, name
   from supabase_migrations.schema_migrations
   order by version;
   ```
2. **Preserve** the recorded production versions (`20261201094238` and `20261201094402`) as-is. Do **not** delete, rename, or rewrite existing rows in `supabase_migrations.schema_migrations`, and do **not** rename the historical files in `supabase/migrations/`.
3. If migrating a **legacy pre-M0 (v7.0.5)** non-production staging/clone database that has **neither** migration applied:
   - Take a restorable logical dump first (`pg_dump` or `supabase db dump`).
   - Run `supabase/admin_audit.sql` and record row counts across all 5 tables.
   - Apply **Step 1:** `supabase/migrations/20261201120000_m0_security_hardening.sql` first.
   - Apply **Step 2:** `supabase/migrations/20261201094402_m0_role_constraint_and_rls_policy_optimization.sql` second.
   - Verify row counts, `profiles_role_check`, RLS policies, and `verification_status` counts (Section 4).

---

## 3. Fresh Installation (New Empty Supabase Project Only)

For a brand-new, empty Supabase project (PostgreSQL 15+ required for `WITH (security_invoker = true)`):

1. **Use the canonical schema file:** `supabase/schema.sql`.
   - `supabase/schema.sql` represents the **complete, final M0 hardened state**, including the `profiles` role check constraint (`role in ('user', 'admin')`), `drill_scorecards.verification_status`, hardened `public.is_admin()`, least-privilege column grants, `security_invoker = true` analytics views, and the scalar-subquery RLS optimizations (`(select auth.uid())`, `(select public.is_admin())`).
   - The two files in `supabase/migrations/` are **historical upgrade scripts** for pre-M0 (v7.0.5) databases. **Do NOT run the historical migrations after applying `supabase/schema.sql`.**
2. Open the new Supabase project -> **SQL Editor** -> **New query**.
3. Confirm PostgreSQL version >= 15:
   ```sql
   select version();
   ```
4. Execute the complete contents of `supabase/schema.sql`.
5. After the first admin user signs up via Supabase Auth, promote that account manually by verified Auth UUID using `supabase/admin_bootstrap_example.sql` (never by mutable display name or email).
6. Run `supabase/admin_audit.sql` to verify only intended administrator accounts have `role = 'admin'`.

---

## 4. Read-Only Verification Queries (Safe on Production & Staging)

These read-only queries never modify data or schema:

```sql
-- 1. Table row counts
select 'profiles' as tbl, count(*) from public.profiles
union all select 'drill_scorecards', count(*) from public.drill_scorecards
union all select 'song_progress', count(*) from public.song_progress
union all select 'practice_events', count(*) from public.practice_events
union all select 'community_song_submissions', count(*) from public.community_song_submissions;

-- 2. Scorecard verification classification
select verification_status, count(*) from public.drill_scorecards group by 1;
```

Also run `supabase/admin_audit.sql` (read-only) to confirm privileged accounts.

---

## 5. Rollback, Recovery & Free-Plan Backup Limitation

- **Do NOT roll back M0 security fixes** in production: doing so re-opens privilege escalation (`role`/`subscription_tier`), self-approval of community song submissions, and exposure of admin analytics views.
- **Do NOT drop tables or delete user data** during any recovery procedure. If a client query hits an unexpected permission error, inspect `Logs -> Postgres` / `API` and prepare a targeted forward patch rather than restoring `FOR ALL` policies.
- **Free-Plan Backup Limitation:** Supabase Free projects do not provide automatic daily backups or dashboard-downloadable backups. Before any future production schema change (beyond M1), create and verify an off-site logical export using `supabase db dump` or `pg_dump`. Row-count checks are a verification aid, not a restorable backup.

---

## 6. Proposed M2 Forward Migration & Entitlement Edge Function (SOURCE ONLY — NOT APPLIED)

**GOVERNANCE STOP:** Do **NOT** apply the M2 migration or deploy the Edge Function to production `qcoach-studio` (`ismsbmehuzzgypdovawu`) without explicit owner approval AND a verified, restorable off-site backup (`pg_dump` / `supabase db dump`).

### 6.1 Proposed Migration File
- **File:** `supabase/migrations/20261201180000_m2_progress_and_entitlements.sql`
- **Prerequisite:** Live M0-hardened database (versions `20261201094238` and `20261201094402` already applied).
- **Prechecks built into SQL:** Verifies `public.profiles`, `public.song_progress`, `public.drill_scorecards`, and `public.is_admin()` exist before mutating anything.
- **Impact Analysis & Backfill:**
  1. `public.song_progress`: Adds `instrument text not null default 'ukulele'` with 6-instrument CHECK constraint; deterministically backfills all existing rows to `'ukulele'`; replaces unique key `(user_id, song_norm_key)` with `(user_id, instrument, song_norm_key)` so all six instruments are isolated without losing any legacy song records.
  2. `public.instrument_learning_states`: Adds per-user, per-instrument cloud learning state table with strict owner-only RLS (`(select auth.uid()) = user_id`). Contains zero role, subscription, payment, entitlement, or server-verification columns.
  3. `public.guest_progress_migrations`: Adds idempotent guest-to-account migration ledger (`unique (user_id, migration_id)`) with owner-only RLS.
  4. `public.subscription_plans`: Adds versioned plan catalogue table (`price_minor_units int`). Seeds `free` (`active=true, visible=true, price_minor_units=0`) and `pro` (`active=false, visible=false, price_minor_units=null` — disabled placeholder). Zero client write grants.
  5. `public.user_subscriptions`: Adds server-authoritative subscription lifecycle table. Users can `SELECT` only their own rows; ZERO `INSERT`/`UPDATE`/`DELETE` grants for `anon` or `authenticated` (`service_role` only).
  6. `public.get_my_entitlements()`: Adds `SECURITY DEFINER` (`set search_path = ''`) RPC returning default-deny, fail-closed entitlements scoped strictly to `auth.uid()`.
- **M0 Preservation:** All existing M0 policies, column-level grants on `profiles.role` and `profiles.subscription_tier`, `drill_scorecards.verification_status` guards, and `v_insights_*` views remain completely untouched.

### 6.2 Proposed Edge Function (Source Only — Not Deployed)
- **File:** `supabase/functions/entitlements/index.ts`
- **Required server-side environment variable names (NEVER commit values):**
  - `SUPABASE_URL`
  - `SUPABASE_ANON_KEY`
- **Behaviour:** Verifies caller Bearer JWT via Supabase Auth and invokes `public.get_my_entitlements()`. Fails closed on missing/invalid JWT (HTTP 401) or backend error.

### 6.3 M2 pgTAP Verification Suite
- **File:** `supabase/tests/m2_progress_and_entitlements.pgtap.sql` (22 assertions covering fresh schema + M0-hardened upgrade, 6-instrument `song_progress` isolation, RLS cross-user isolation, negative client write checks, M0 `subscription_tier` protection, and fail-closed expired subscription checks).

### 6.4 Rollback & Recovery Notes
- Take a full logical dump (`pg_dump` / `supabase db dump`) before ever running M2 migration on staging or production.
- If rollback is required: drop `public.get_my_entitlements()`, `public.user_subscriptions`, `public.subscription_plans`, `public.guest_progress_migrations`, and `public.instrument_learning_states`. Keep `song_progress.instrument` (backward compatible) or restore from pre-migration dump if needed. Never roll back M0 security controls.
