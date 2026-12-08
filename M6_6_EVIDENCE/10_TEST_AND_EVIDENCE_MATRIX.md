# Test & Evidence Matrix — M6.6 (`AC-16`)

## 1. Execution Environment (Developer Sandbox)
- **UTC Execution Window:** `2026-12-08T09:17:07Z` – `2026-12-08T09:21:02Z`
- **Repository / Branch / Exact Commit:** `Tortoi-ship-it/qcoach-studio` `main` @ `a9fdd2960f69346187395291f961fddf75348783`
- **OS / Kernel:** Linux x86_64 (container sandbox; exact `uname -a` in `raw_logs/node_full_suite_raw.log`)
- **Node.js / npm:** `v18.20.4` / `9.2.0`
- **Python:** `Python 3.11.2`
- **PostgreSQL / pgTAP (`psql` / `pg_prove`):** **Not installed in this sandbox** — PostgreSQL/pgTAP and concurrency suites were **NOT rerun** (`NOT_VERIFIED` for independent rerun; historical M6.4 results remain `DEVELOPER_REPORTED` / `ARCHITECT_REVIEWED`).
- **Chromium:** `/usr/bin/chromium` present; Playwright/CDP browser harness not rerun in this read-only consolidation pass (`NOT_VERIFIED` for rerun; historical M6.4 5/5 remains `DEVELOPER_REPORTED` / `ARCHITECT_REVIEWED`).

## 2. Executed Commands & Exact Results (`TEST_RERUN`)

| Command | Exit Code | Exact Summary | Raw Log File | Provenance |
|---|---|---|---|---|
| `sha256sum -c SHA256SUMS.txt` *(M6.6 Developer Kit)* | `0` | `7/7 OK` — kit integrity verified | Recorded in execution trace | `TEST_RERUN` |
| `node --test tests/*.test.js` | **`1`** | **`263/266` PASS, `3/266` FAIL**, `0` skipped. All 3 failures are stale legacy README substring tests (`m5_5_2:533`, `m5_5_3_r1_1:185`, `m5_5_3_r1_2:137`) broken by Revision 3.0 `README.md` refresh. | `raw_logs/node_full_suite_raw.log` | `TEST_RERUN` |
| `node --test tests/m6_*.test.js` | `0` | **`38/38` PASS, `0` FAIL** (M6.1: 6, M6.2: 7, M6.3/6.3.1/6.3.1.1: 18, M6.4: 7) | `raw_logs/browser_boundary_audit_raw.log` | `TEST_RERUN` |
| `python3 scripts/validate_and_build_packs.py --check` | `0` | 6 syllabi (362 drills), 6 packs, 216 unique songs, 194 YouTube-synced, **0 errors** | `raw_logs/scripts_check_raw.log` | `TEST_RERUN` |
| `python3 scripts/check_syntax_and_secrets.py` | `0` | 4 inline `index.html` scripts + `sw.js` + 68 `src/` modules: **0 syntax errors**; 84 client files: **0 secrets / hard-coded admin credentials** | `raw_logs/scripts_check_raw.log` | `TEST_RERUN` |
| Static `.rpc()` & `service_role` boundary scan | `0` | Verified all 11 client `.rpc()` sites; zero `service_role`/`sb_secret_` secrets in client code; `get_safe_analytics_rollup_window` restricted to `service_role` | `raw_logs/browser_boundary_audit_raw.log` | `TEST_RERUN` |
| `sha256sum -c SHA256SUMS.txt` *(repo root)* | **`1`** | `2 OK`, **`3 FAILED`** (`README.md`, `ROADMAP.md`, `DEVELOPMENT_PLAN.md`) — stale manifest on `main` | `raw_logs/checksums_check_raw.log` | `TEST_RERUN` |
| `sha256sum -c CHECKSUMS_SHA256.txt` *(repo root)* | **`1`** | **`23 FAILED`** — stale historical manifest on `main` | `raw_logs/checksums_check_raw.log` | `TEST_RERUN` |

## 3. T-01 through T-16 Verification Matrix

| ID | Test / Evidence Area | Status | Provenance | Evidence Reference |
|---|---|---|---|---|
| `T-01` | Baseline identity (`HEAD`, commits, clean tree) | **PASS** | `TEST_RERUN` / `SOURCE_VERIFIED` | `02_BASELINE_AND_CHANGED_FILE_MANIFEST.md` (`a9fdd2960f69346187395291f961fddf75348783`) |
| `T-02` | Source inventory (M6.1–M6.5 producers/consumers/migrations) | **PASS** | `SOURCE_VERIFIED` | `01_EXECUTIVE_RECONCILIATION_REPORT.md` §2; `04_LINEAGE_AND_DASHBOARD_RECONCILIATION.md` |
| `T-03` | Metric definition audit (40 canonical rows, unknowns marked) | **PASS** | `SOURCE_VERIFIED` | `03_M6_ANALYTICS_CATALOGUE.csv` |
| `T-04` | End-to-end lineage per metric | **PASS** | `SOURCE_VERIFIED` | `04_LINEAGE_AND_DASHBOARD_RECONCILIATION.md` §1 |
| `T-05` | Dashboard/report reconciliation & flagged claims | **PASS** | `SOURCE_VERIFIED` | `04_LINEAGE_AND_DASHBOARD_RECONCILIATION.md` §2–§3 (`FLAG-01`–`FLAG-04`) |
| `T-06` | Consent withdrawal (local outbox + SQL unconditional purge) | **PASS (JS/SQL source); PG rerun NOT_VERIFIED** | `TEST_RERUN` (Node 38/38) + `SOURCE_VERIFIED` (SQL) | `06_PRIVACY_SECURITY_COST_OPS_REVIEW.md` §1; `raw_logs/browser_boundary_audit_raw.log` |
| `T-07` | Guest/account isolation (no silent guest merge) | **PASS** | `TEST_RERUN` + `SOURCE_VERIFIED` | `tests/m6_1_*`, `tests/m6_3_*`, `tests/m6_4_*` (38/38 PASS); `06_PRIVACY_SECURITY_COST_OPS_REVIEW.md` §2 |
| `T-08` | Profile/account/instrument isolation | **PASS** | `TEST_RERUN` + `SOURCE_VERIFIED` | `src/core/analytics-client.js:90-94,269-291`; `src/core/practice-insights.js:100-140` |
| `T-09` | Role/RLS boundary (code vs deployed IAM separated) | **PASS (code); Deployed IAM OPEN** | `SOURCE_VERIFIED` (SQL) + `DEVELOPER_REPORTED` (24/24 pgTAP) | `06_PRIVACY_SECURITY_COST_OPS_REVIEW.md` §4; `07_OPEN_GATE_REGISTER.md` (`G-64-04`) |
| `T-10` | Service-role boundary (browser bundle scan & call graph) | **PASS** | `TEST_RERUN` | `raw_logs/scripts_check_raw.log` (0 secrets/84 files); `raw_logs/browser_boundary_audit_raw.log` |
| `T-11` | Retention & DSAR (unknown TTLs marked OPEN) | **PASS (audit); Live cron & 4 TTLs OPEN** | `SOURCE_VERIFIED` | `06_PRIVACY_SECURITY_COST_OPS_REVIEW.md` §3 (`G-61-01`, `G-64-02`, `G-64-03`, `G-66-03`) |
| `T-12` | Late/offline/duplicate events & non-abandonment discipline | **PASS** | `TEST_RERUN` + `SOURCE_VERIFIED` | `tests/m6_3_1_1_cross_instrument_history.test.js`; `06_PRIVACY_SECURITY_COST_OPS_REVIEW.md` §5 |
| `T-13` | AC-08 onboarding authority (options compared; fail-closed) | **PASS (decision paper); Gate OPEN** | `SOURCE_VERIFIED` | `08_AC08_ONBOARDING_AUTHORITY_DECISION_PAPER.md` |
| `T-14` | Full regression suite | **PARTIAL (`263/266` Node; `38/38` M6)** | `TEST_RERUN` | `raw_logs/node_full_suite_raw.log` (`3` stale M5.5.2/M5.5.3 README tests failed) |
| `T-15` | Cost & operational dependencies | **PASS (no invented figures)** | `SOURCE_VERIFIED` | `06_PRIVACY_SECURITY_COST_OPS_REVIEW.md` §6 |
| `T-16` | M6 outcome-to-evidence matrix | **PASS** | `SOURCE_VERIFIED` | `05_M6_OUTCOME_TO_EVIDENCE_MATRIX.md` |
