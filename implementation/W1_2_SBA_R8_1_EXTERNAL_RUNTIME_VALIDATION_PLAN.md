# W1.2-SBA R8.1 External Runtime Validation Plan

**Date:** 31 December 2026 | **Baseline:** `267a0300a6a8e8cb6f734d58597994298de1f675`

## Required sequence

1. Execute the W1.2-SBA workflow on an exact commit in disposable GitHub-hosted CI and retain the run URL.
2. Record Node, Deno, Supabase CLI, Docker and PostgreSQL **server** versions. PostgreSQL must report exactly `17.12`; major version 17 is insufficient. The runner now fails closed if the server version differs.
3. Run all seven `deno check` targets and both Deno test files.
4. Run SQL suites and real local GoTrue/PostgREST/Edge HTTP integration, including ordinary authenticated consumer self-deletion and user-ID override rejection.
5. Execute MIG-09 historical validation in a separate disposable PG17.12 database: bootstrap MIG-01..MIG-08; execute `w1_2_sba_mig09_pre_seed.sql`; apply MIG-09; execute `w1_2_sba_mig09_historical_scrub_assertions.sql`. Do not run pre-seed after MIG-09 is installed.
6. Retain redacted logs, server-version evidence, exact workflow URL/commit, cleanup evidence and pass/fail/not-run traceability.

## Known limitation

The current runner now asserts exact server version but explicitly records the MIG-09 historical upgrade phase as NOT RUN because a dedicated pre-MIG-09 database harness is still required. A green workflow for the existing matrix would not close this separate gate. Do not call R8.1 runtime validation complete until the historical phase is implemented and passed.

No hosted project reference, hosted URL, production secret or live deployment may be used. No retention change, billing activation or production operation is authorised. Any failed, skipped or unavailable check remains open.


## R8.1 clean-start diagnosis addendum (31 Dec 2026)

The original clean-start database stage is held. The canonical M0 schema exists in `supabase/schema.sql`, but the repository migration directory is not a safe generic replay sequence: the first historical M0 migration assumes `public.profiles` exists; the M0 migration filenames do not reflect recorded production application order; and the directory contains operational rollback/destructive teardown scripts plus W1.2-SBA SQL explicitly marked `DO NOT APPLY TO ANY DATABASE`. The runner and workflow have therefore been narrowed to seven Deno type checks and two Deno unit-test files. PostgreSQL/PostgREST/GoTrue/Edge integration tests are `NOT RUN`, not passed. See `implementation/W1_2_SBA_R8_1_CLEAN_START_DIAGNOSIS.md`. Wave 1 remains `NOT_READY`.
