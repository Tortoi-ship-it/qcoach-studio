# Exact Source Baseline & Changed-File Manifest — M6.6

## 1. Verified GitHub Baseline (`T-01` / `AC-01`)

- **Repository:** `Tortoi-ship-it/qcoach-studio` (`https://github.com/Tortoi-ship-it/qcoach-studio.git`)
- **Branch:** `main`
- **Freshly Fetched HEAD SHA:** `a9fdd2960f69346187395291f961fddf75348783`
- **Commit Author / Date:** `Tortoi-ship-it` | `2026-12-08 08:56:12 +0530` (`2026-12-08T03:26:12Z`)
- **Commit Message:** `Add files via upload`
- **Local Working Tree Status:** Clean (`## main...origin/main`, zero modified or untracked files in cloned repository)
- **Kit Reference SHA Comparison:** Matches kit's recorded reference SHA `a9fdd2960f69346187395291f961fddf75348783`.

## 2. Intervening Commit Reconciliation (`045fe85` → `a9fdd29`)

| Commit SHA | Timestamp (+0530) | Summary of Changes | Reconciliation Finding |
|---|---|---|---|
| `045fe8533b9174953ac1f846bf8b883870218d90` | 2026-12-07 08:48:28 | Record M6.4 decisions and proficiency-first audit | Historical developer execution base for M6.4-R4 |
| `8c077586d6e86d3f43d45862a0ecde9c00308497` | 2026-12-07 16:30:18 | `QCOACH-CORE-001` final remediation (`coach-welcome.js`, `account-deletion.js`, `policy-consent.js`, `dashboard.js`, `docs/core-001/*`) | Surfaced `account-deletion.js:40` analytics terminology/table-name mismatch (`G-66-01`) |
| `b1b047902806b4cd70213153f4f87dc4daaffd4d` | 2026-12-08 07:44:18 | M6.4-R4 source overlay + `docs/m6.4/*` + `20261207120000_m6_4_experimentation_cohort_insights.sql` | Published M6.4-R4 implementation & tests to `main` |
| `82d88ba71d736d78a1c5d113e2e04540006ff8e9` | 2026-12-08 08:07:13 | Refreshed `DEVELOPMENT_PLAN.md`, `README.md`, `ROADMAP.md`, `SHA256SUMS.txt`, `docs/m6.4/IMPLEMENTATION_REPORT.md` | First README refresh (began breaking legacy M5.5.2/M5.5.3 README substring tests) |
| `e65565f44efd0e314d873eeb1ca83bfc3993eea5` | 2026-12-08 08:47:02 | Published `DEVELOPMENT_PLAN.md` Revision 3.0 (+1157 / -138 lines) | Controlling Revision 3.0 plan published on `main` |
| `a9fdd2960f69346187395291f961fddf75348783` | 2026-12-08 08:56:12 | Uploaded `PROJECT_MANIFEST.md`, `ROADMAP.md`, `SESSION_HANDOFF.md`, `README.md`, `OPEN_GATES_AND_DECISIONS.md`, `M6_4_R4_EVIDENCE_AND_QA_STATUS.md`, `README_PACKAGE_CONTENTS.txt` | **HEAD inconsistency resolved:** these files were generated against `e65565f` before upload, so `PROJECT_MANIFEST.md` still prints `e65565f` as Verified HEAD even though `main` is now `a9fdd29`. Also left `SHA256SUMS.txt` (3 fails) and `CHECKSUMS_SHA256.txt` (23 fails) stale. |

## 3. Changed-File Manifest (M6.6 Scope Discipline)

- **Production source files modified (`src/`, `index.html`, `sw.js`, `packs/`, `supabase/`):** **NONE (0 files modified).**
- **Historical acceptance/implementation reports modified (`docs/m6.4/*`, `M6_4_R4_EVIDENCE_AND_QA_STATUS.md`, etc.):** **NONE (0 files modified; preserved untouched as historical evidence).**
- **New M6.6 deliverable files created in this return package:**
  - `01_EXECUTIVE_RECONCILIATION_REPORT.md`
  - `02_BASELINE_AND_CHANGED_FILE_MANIFEST.md`
  - `03_M6_ANALYTICS_CATALOGUE.csv`
  - `04_LINEAGE_AND_DASHBOARD_RECONCILIATION.md`
  - `05_M6_OUTCOME_TO_EVIDENCE_MATRIX.md`
  - `06_PRIVACY_SECURITY_COST_OPS_REVIEW.md`
  - `07_OPEN_GATE_REGISTER.md`
  - `08_AC08_ONBOARDING_AUTHORITY_DECISION_PAPER.md`
  - `09_PROPOSED_DECISION_RECORDS.md`
  - `10_TEST_AND_EVIDENCE_MATRIX.md`
  - `11_ROLLBACK_NOTES.md`
  - `raw_logs/node_full_suite_raw.log`
  - `raw_logs/scripts_check_raw.log`
  - `raw_logs/checksums_check_raw.log`
  - `raw_logs/browser_boundary_audit_raw.log`
  - `proposed_repo_docs/PROJECT_MANIFEST.md`
  - `proposed_repo_docs/ROADMAP.md`
  - `proposed_repo_docs/SESSION_HANDOFF.md`
  - `proposed_repo_docs/README.md`
  - `proposed_repo_docs/OPEN_GATES_AND_DECISIONS.md`
  - `SHA256SUMS.txt`

## 4. Audited Source File Checksums (`main` @ `a9fdd2960f69346187395291f961fddf75348783`)

| Repository Path | SHA-256 | Bytes |
|---|---|---|
| `DEVELOPMENT_PLAN.md` | `15538a439a9072a0a0d415478155b92158ce1c5eaa5c2f99b7348131cd1ca5a5` | 65306 |
| `ROADMAP.md` | `11aa031a8c091fac53b115aff174c1b1aa8baab660f63b4765d1fb1b5cb0588f` | 5758 |
| `PROJECT_MANIFEST.md` | `34a38841f9f2ae8d1bcbcb5ffdfaa21ee23473a5dd13d376b844166094ad18b9` | 7494 |
| `SESSION_HANDOFF.md` | `75c78cd14505a29565ccbc94c4cc36c1842398d9aee130d5e867ca0b02dd011a` | 7075 |
| `README.md` | `64f95c728f3aaee95a21c2bdac123e7e4368d0b6dfe6a0ef5412f0e5eaef8f47` | 6653 |
| `GITHUB_PUBLICATION_GOVERNANCE.md` | `92a062d2a1f46f0bf04249d09da3e48580ac31ca77ab52182fcf0ce4382ddb0b` | 4523 |
| `OPEN_GATES_AND_DECISIONS.md` | `e56dd82912666aadfd863a16b10a49f310ea20ea23c6530c79f78971e372434f` | 6739 |
| `M6_4_R4_EVIDENCE_AND_QA_STATUS.md` | `a2546a5656b445190241ab53617b272c427494417364989e045d0a83fd06fe8f` | 6223 |
| `docs/m6.4/IMPLEMENTATION_REPORT.md` | `29b7ad7dbb38065180fdd257d98321f6d6d08de69e8e8dd8e7e1d4dc8ce4c4f8` | 5916 |
| `docs/m6.4/ACCEPTANCE_MATRIX.md` | `75279a3019aa7d5162b0f3152e1db6e13c625966978c54b004ed21fcd360629b` | 2722 |
| `docs/m6.4/DATA_RETENTION_AND_CONSENT_WITHDRAWAL.md` | `9c86a9a5f1291b1163b54bb4a4cb4e0103797903bd81eef40b168dd9279a6c70` | 1429 |
| `docs/m6.4/PRIVACY_SECURITY_AND_COST_REVIEW.md` | `51d3dc122a3fa6bb4be6ddcce12340f3d6e1d852f65aa8309cdd3018f3ea232f` | 2336 |
| `docs/m6.4/ROLLBACK.md` | `568106c94f39d452af4b67131e46cd349d88162da39cbe18977386533b01841b` | 833 |
| `src/core/analytics-client.js` | `bfa5afa32252d6c9c29fdba17dcbecd7e6cc261217c6dea80b459398707df430` | 31241 |
| `src/core/practice-insights.js` | `0d0d3930cb9859cf2044216e6e9f48b964428f861a8ffdc3a73d353235ab2f3b` | 14582 |
| `src/core/funnel-insights.js` | `b1ef238e6493ca7653f01597572a8d0494d6a16b2e7f44c357082118e211e453` | 30052 |
| `src/core/experimentation-cohort-insights.js` | `5e6df438588437085aea8670e43c89e96ecce070377879c0375e6c0e9be33dc2` | 50224 |
| `src/core/onboarding.js` | `28f93fea9518f28737abe0712f586ebf5a8a77d6774481f4936c5afde0ef70b4` | 40447 |
| `src/core/achievement-store.js` | `317cd4b60b4c1822c0ce3374d072ac5d75a6c995958ab9342f7f4a3cea3852bf` | 58192 |
| `src/core/secondary-screens.js` | `a783e8d436e6a6b54eda031429bb9f044f09737b4597ec8987104649e6eb30f4` | 159013 |
| `src/core/policy-consent.js` | `52653bcdbef66b874957bb92b36a6a8193af1bc1ef1280612caa263fdacd4cfe` | 9654 |
| `src/core/account-deletion.js` | `cc5f6870e9a2adf50aa8fcc12af792c7ba836581965c406a6736835ecdaab61d` | 34653 |
| `src/core/challenges.js` | `c41c481c79cc9f54ac58c0580da3a1e06c8a94ff76f3c3a9ea624700723eebde` | 31986 |
| `src/stage/stage-shell.js` | `cb977cc0ca65df75d66c2412c332575287839ebd4084e744e89b61c65e923a92` | 44236 |
| `supabase/schema.sql` | `4142e106a8926e1266e61870954ee3f28fd2ef4aa1b4e1d279677b25c2c6c384` | 21177 |
| `supabase/migrations/20261201094402_m0_role_constraint_and_rls_policy_optimization.sql` | `9ff7a31742cee6c15ed865813f7f09d7ddc65d6c413dd5ad255abe92905287a3` | 3290 |
| `supabase/migrations/20261201180000_m2_progress_and_entitlements.sql` | `87461b8cea062f5891237c9d742a40d6891fb77ee1c5982dde847e2e92ad758b` | 16095 |
| `supabase/migrations/20261206120000_m6_1_analytics_foundation.sql` | `dbf816a5ce5f26b79a15dd121ce646e5a6250e59ce4a8863c86a251cf35a9ef1` | 25134 |
| `supabase/migrations/20261207120000_m6_4_experimentation_cohort_insights.sql` | `04b0492a7dcb9cf3999b55a9ffc7f4fda1a82275cea0cf74a6e224fecbb4e1e5` | 49485 |
| `index.html` | `021692ecec569a1b138f1acc8c83efd0f269ea239f928f140e416f8cb12fb8a9` | 1954506 |
| `sw.js` | `a6d44bd565691d14bddaa7af5bb1f97350941ded427b2fae0bb146025f388615` | 26006 |
