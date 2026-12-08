# M6.6 Consolidated Publication Pack — Verification Report

**Prepared:** 8 December 2026  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Baseline:** `a9fdd2960f69346187395291f961fddf75348783`  
**Purpose:** Single upload pack for M6.6 repository publication.  
**Status:** Pack assembled; not yet uploaded/committed to GitHub.

## Verified input

- Source ZIP: `QCoach_M6_6_Source_Baseline.zip`
- ZIP integrity: passed.
- Extracted repository file entries: 1,561 (1,507 non-directory entries).
- Source baseline matches the M6.6 review context: `a9fdd2960f69346187395291f961fddf75348783`.
- M6.6 return ZIP integrity: passed; 22 entries.

## Corrections incorporated

1. Updated root README, roadmap, project manifest, session handoff, open-gate register and development-plan addendum to identify M6.6 as the latest milestone publication represented by this pack.
2. Recorded Product Owner decisions DEC-M65-AC08 and DEC-M66-01 through DEC-M66-04, including explicit boundaries and remaining approvals.
3. Added M6.6 evidence reports/catalogue/raw evidence into `M6_6_EVIDENCE/`.
4. Corrected account-deletion inventory wording: `account_analytics_preferences` is named accurately; `k>=10` is not described as irreversible anonymisation; experiment-assignment cascade and audit-log actor nulling semantics are described; retention remains subject to approval.
5. Corrected three historical tests to validate preserved milestone evidence rather than require current root README to retain mutable historical milestone wording. No tests deleted or disabled.
6. Regenerated both checksum manifests over the complete resulting repository file tree (excluding the two checksum files themselves and this pack's upload instructions/inventory, which are publication-pack metadata).

## Tests executed in this environment

- Targeted three historical test files: **16/16 passed**.
- Full Node regression `node --test tests/*.test.js`: **266/266 passed**.
- The tests ran against the assembled publication tree.

## Not independently executed

- PostgreSQL/pgTAP suite.
- Chromium/browser end-to-end suite.
- Live Supabase migrations, grants, `pg_cron`, reporting consumer or production activation.
- External Counsel/Privacy/Security/Ops approvals and Product Owner UAT.

These are not implied by the Node regression result.

## Publication status

This is a proposed upload pack. It is not yet committed to GitHub. After upload and commit, verify the actual `main` SHA and ensure all inventory paths are present. Do not describe M6 as production-ready: programme status remains **NOT_READY**.
