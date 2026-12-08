# M6.4-R4 Trusted Disclosure Boundary Closure — Acceptance Matrix

| ID | Test | Status | Execution Layer | Evidence Reference |
|---|---|---|---|---|
| AT-01 | Forged SQL scope | **PASS** | Local PostgreSQL 15.20 | `evidence/postgres/raw_postgres_output.txt` (AT-01) |
| AT-02 | Canonical scope consistency | **PASS** | Local PostgreSQL 15.20 | `evidence/postgres/raw_postgres_output.txt` (AT-02: `canonical_qcoach_reporting`) |
| AT-03 | Cross-shape differencing | **PASS** | Local PostgreSQL 15.20 + Node | `evidence/postgres/raw_postgres_output.txt` (AT-03), `evidence/node/RAW_TEST_LOG.txt` |
| AT-04 | Reverse-order differencing | **PASS** | Local PostgreSQL 15.20 + Node | `evidence/postgres/raw_postgres_output.txt` (AT-04), `evidence/node/RAW_TEST_LOG.txt` |
| AT-05 | Fresh SQL session | **PASS** | Local PostgreSQL 15.20 (new `libpq` conn) | `evidence/postgres/raw_postgres_output.txt` (AT-05) |
| AT-06 | Concurrent SQL requests | **PASS** | Local PostgreSQL 15.20 (2 synchronized sessions) | `evidence/postgres/raw_postgres_output.txt` (AT-06a & AT-06b) |
| AT-07 | Forged JS ledger | **PASS** | Node full repo + overlay | `evidence/node/RAW_TEST_LOG.txt` (`CALLER_CONTROLLED_DISCLOSURE_STATE_DISALLOWED`) |
| AT-08 | Fresh JS ledger | **PASS** | Node full repo + overlay | `evidence/node/RAW_TEST_LOG.txt` (`createDisclosureLedger === undefined`, `resetDisclosureLedgerForTests === undefined`) |
| AT-09 | Mutated/copied ledger | **PASS** | Node full repo + overlay | `evidence/node/RAW_TEST_LOG.txt` (`UNTRUSTED_OR_FORGED_PROVENANCE`) |
| AT-10 | Alternate helper paths | **PASS** | Node full repo + overlay | `evidence/node/RAW_TEST_LOG.txt` (`fetchAuthoritativeCohortReport` vs `local_non_authoritative_preview`) |
| AT-11 | Unknown configuration | **PASS** | Local PostgreSQL 15.20 | `evidence/postgres/raw_postgres_output.txt` (AT-11: `TRUSTED_SCOPE_CONFIG_MISSING`) |
| AT-12 | Role boundary | **PASS** | Local PostgreSQL 15.20 | `evidence/postgres/raw_postgres_output.txt` (AT-12: `anon`/`authenticated` all denied) |
| AT-13 | Single boundary call graph | **PASS** | Static audit + Node + PG 15.20 | `docs/IMPLEMENTATION_REPORT.md` (Section 3 Call Graph) + negative tests |
| AT-14 | Consent/deletion regression | **PASS** | Local PostgreSQL 15.20 pgTAP + Node | `evidence/postgres/raw_postgres_output.txt` (`24/24` pgTAP), `evidence/node/RAW_TEST_LOG.txt` |
| AT-15 | M6.4 regression | **PASS** | Complete repo + overlay (`266/266` Node + PG 15.20) | `evidence/node/RAW_TEST_LOG.txt`, `evidence/postgres/raw_postgres_output.txt` |
| AT-16 | Browser regression | **PASS** | Headless Chromium `Chrome/156.0.8078.73` | `evidence/browser/` (`3409bedc0e822321...` vs `4ca6d79ba4473a10...`, 0 errors) |
