# R8.1 Clean-Start Database Validation Diagnosis

**Status:** Database runtime validation held; Deno source validation retained.
**Repository:** Tortoi-ship-it/qcoach-studio
**Reviewed head:** d11ad8cbc2c63fbc260c747b8329eaaddda1a848

## Finding 1 — Why the clean-start workflow failed

The workflow invokes supabase start, which attempts to replay the repository migration directory against an empty local database. The first migration, 20261201094402_m0_role_constraint_and_rls_policy_optimization.sql, alters policies on public.profiles; it fails because the empty database has no such relation.

The canonical schema does exist at supabase/schema.sql. It defines the M0 application tables, policies, grants, helper function and analytics views. However, supabase/MIGRATION_INSTRUCTIONS.md explicitly defines this file as the fresh-install path and says not to run the two historical M0 upgrade migrations after applying it. The historical M0 scripts are also ordered differently from their recorded production application order. Simply copying schema.sql into the migration directory would therefore create an unsafe and misleading migration chain.

## Finding 2 — Migration directory is not a safe generic clean-start sequence

The directory includes historical M0 upgrade scripts that assume the baseline schema already exists; operational rollback scripts, including an M6.1 destructive teardown that drops analytics tables and data; and W1.2-SBA implementation SQL carrying explicit authority banners: DO NOT APPLY TO ANY DATABASE / not authorised for hosted application. W1.2-SBA external approval gates remain open.

Consequently, replaying every SQL file with supabase start/reset is not an acceptable test harness design. A disposable local database does not override the SQL files' explicit governance restrictions.

## Changes made

1. Removed the attempted baseline migration. It would have caused the canonical M0 schema to be followed by historical M0 upgrade scripts in filename order, contrary to the repository's own migration instructions.
2. Changed scripts/run_w1_2_sba_external_runtime_ci.sh to run the seven Deno type checks and the two Deno unit-test files only.
3. The runner writes 03_database_runtime_not_run.log with the exact reason the database stage is held. It no longer requires Docker, Supabase CLI or psql and cannot start or modify a database.
4. Updated the workflow name and job label so a successful run cannot be mistaken for a full PostgreSQL/Supabase integration pass.

## Validation boundary

A green workflow after this change means only that seven Edge Function Deno type checks passed and both Deno unit-test files passed. It does not mean PostgreSQL migrations, RLS, PostgREST, GoTrue or Edge Function integration tests passed. Those are explicitly NOT RUN.

## Required next engineering work

Build a separately curated disposable-database harness with an explicit baseline bootstrap from the canonical schema; only forward migrations authorised for local test application; explicit exclusion of operational rollback/destructive teardown scripts; documented migration order consistent with recorded production M0 history; and an explicit decision on whether W1.2-SBA SQL may be applied to disposable local test databases despite the current DO NOT APPLY TO ANY DATABASE banners.

Do not close Wave 1 readiness based on the Deno-only workflow. Counsel/Privacy and Security/Ops approvals remain open, MIG-09 historical upgrade validation remains separate, and Wave 1 remains NOT_READY.