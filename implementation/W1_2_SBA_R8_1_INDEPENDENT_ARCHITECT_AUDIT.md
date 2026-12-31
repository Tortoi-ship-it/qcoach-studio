# W1.2-SBA R8.1 Independent Architect Audit

**Date:** 31 December 2026  
**Baseline:** `267a0300a6a8e8cb6f734d58597994298de1f675`  
**R8 publication:** `3ebc06cd137327fc397793484080413c56f9fd3c`  
**Disposition:** R8 publication acceptance preserved; external validation NOT RUN; Wave 1 NOT_READY.

## Findings

1. The recursively inspected main tree contained only `.github/workflows/sync-approved-songs.yml`; the historically referenced W1.2-SBA external-runtime workflow was absent.
2. The external runner printed PostgreSQL version but did not assert the actual server was exactly 17.12. Configuring major version 17 does not prove 17.12 parity.
3. The runner did not invoke `w1_2_sba_mig09_pre_seed.sql` or `w1_2_sba_mig09_historical_scrub_assertions.sql`. Those fixtures require MIG-01..MIG-08 state before MIG-09 and need a separate historical-upgrade database phase.
4. The R4 privacy/rollback runbook described retired operator/dual-approval/enterprise IdP/DSAR steps and destructive rollback language. It is now marked historical/superseded; use the R8 runbook.
5. Historical R7/R5-02/R5-10 sections remain in older reports. Preserve history but treat the R8.1 current-state addenda as the current disposition.

## Evidence status

| Check | Developer-reported | Architect rerun |
|---|---:|---:|
| Consumer Node | 21/21 | NOT RERUN |
| Consumer PostgreSQL | 124/124 | NOT RERUN |
| MIG-09 historical scrub | 51/51 | NOT RERUN |
| Local QA | 19/19 | NOT RERUN |
| PostgreSQL 17.12 | — | NOT RUN |
| Native Deno | — | NOT RUN |
| Disposable Supabase/GoTrue/PostgREST/Edge HTTP | — | NOT RUN |
| GitHub Actions external matrix | — | NOT RUN at audit baseline |

R5-02 enterprise IdP/bastion and R5-10 external DSAR bridge are retired from the normal consumer path. Counsel/Privacy retention and pseudonymisation and Security/Ops approvals remain OPEN. SHA-256 hashes are pseudonymous data, not anonymous data. Hosted operations remain NOT AUTHORISED. No application source or migration change is included in this audit.
