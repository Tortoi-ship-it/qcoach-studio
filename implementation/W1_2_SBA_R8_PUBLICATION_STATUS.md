# W1.2-SBA R8 Publication Status

**Date:** 31 December 2026  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Branch:** `main`  
**Baseline reviewed:** `a61e89b7c42a9e63aeceddb6e9b07a6bc295c8a9`  
**Architect disposition:** **ACCEPTED FOR GITHUB PUBLICATION**

## Accepted scope

- Consumer in-app self-service account deletion.
- Fail-closed Supabase Auth identity deletion verification.
- Executable consumer deletion Node and PostgreSQL acceptance tests.
- MIG-09 historical and new-record pseudonymisation/scrubbing.
- Completed deletion requests require `user_id IS NULL` and a pseudonymous `user_id_hash`.
- Historical completed access-block records are scrubbed; pending/reconciliation-required identifiers are retained only as operationally necessary.
- Idempotency, rate limiting, access blocking, signed-out receipt verification and audit minimisation remain required.

## Developer-reported local evidence

| Evidence | Result |
|---|---:|
| Consumer Node tests | 21/21 |
| Consumer PostgreSQL assertions | 124/124 |
| MIG-09 historical scrub assertions | 51/51 |
| Local QA runner | 19/19 steps |

The architect reviewed the return, source, migrations, test sources and raw logs. The figures are developer-reported; not every database/runtime test was independently reproduced.

## Remaining gates

- PostgreSQL 17.12 parity — NOT RUN.
- Native Deno runtime — NOT RUN.
- Disposable Supabase/GoTrue/PostgREST/Edge HTTP matrix — NOT RUN.
- GitHub Actions workflow dispatch — NOT RUN.
- Counsel/Privacy retention and pseudonymisation approval — OPEN.
- Security/Ops approval — OPEN.

SHA-256 pseudonyms are pseudonymous data, not proof of anonymisation.

## Governance

This is repository publication only. Hosted Supabase migrations, Edge Function deployment, secret provisioning and staging/production operations remain NOT AUTHORISED. Wave 1 remains **NOT_READY**.

## Product Owner upload coordination

The developer return contains 60 files, below the Product Owner's 100-file preference. This status/documentation update is committed separately. The companion remaining-implementation ZIP contains the files still requiring upload and its own manifest.


## Publication verification addendum — 31 December 2026

The R8 remaining implementation overlay is now published on GitHub `main` at `3ebc06cd137327fc397793484080413c56f9fd3c`. The commit comparison reports 48 changed repository paths. The developer's final QA report records 19/19 local QA steps (not 18/18); consumer Node 21/21, consumer PostgreSQL 124/124 and MIG-09 historical scrub 51/51. These are developer-reported results, not a fresh independent Architect rerun. Current `main` has subsequent documentation reconciliation commits; fetch live `main` before further work.
