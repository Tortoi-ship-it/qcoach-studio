# M5.5.1 R1 Acceptance Traceability

Evidence classifications follow `04_TEST_AND_ACCEPTANCE_PLAN.md`:
- **Automated unit/mock** (includes deterministic VM execution)
- **Local browser runtime**
- **Non-production Supabase integration**
- **Physical-device / assistive technology**
- **Source inspection**
- **Not run / blocked**

| ID | Condition | Status | Evidence Type | Test / Artifact Reference |
|---|---|---|---|---|
| AC-01 | Latest same-identity preference wins locally and remotely | Pass (Automated) | Automated unit/mock | `tests/m5_5_1_r1_corrective_regression.test.js`: `R1-T01`, `R1-T02`, `R1-T03` (serialized per-UID coalescing queue; `maxConcurrentUpdates === 1`). Live hosted Supabase: **Not run**. |
| AC-02 | Stale completions cannot mutate state or clear latest pending marker | Pass (Automated) | Automated unit/mock | `tests/m5_5_1_r1_corrective_regression.test.js`: `R1-T01`–`R1-T05` prove stale completions return `{ stale: true }`, leave newer pending marker intact, and cannot publish `synced`. |
| AC-03 | Account switch/logout isolates queued and in-flight operations | Pass (Automated) | Automated unit/mock | `tests/m5_5_1_r1_corrective_regression.test.js`: `R1-T04`, `R1-T05` prove Account A in-flight write cannot affect Account B or guest and preserves UID-scoped pending marker. |
| AC-04 | Cached account theme survives startup without guest flash | Pass (Automated) | Automated unit/mock | `tests/m5_5_1_r1_corrective_regression.test.js`: `R1-T06`, `R1-T07`, `R1-T08` execute real `<head>` bootstrap + `init()` + auth confirmation/mismatch/offline. Local browser visual check: **Not run / blocked**. |
| AC-05 | Fresh guest remains correct | Pass (Automated) | Automated unit/mock | `tests/m5_5_1_r1_corrective_regression.test.js`: `R1-T09` + `tests/m5_5_1_design_system_and_theme_foundation.test.js`. |
| AC-06 | Metadata preserved; no schema/`app_metadata` changes | Pass (Automated + Source) | Automated unit/mock; Source inspection | `R1-T10` verifies nested unrelated `user_metadata` survives and `app_metadata` is untouched; `supabase/` diff confirms 0 schema/migration changes. |
| AC-07 | Unique cache identity and scoped cleanup | Pass (Automated) | Automated unit/mock | `R1-T11` executes real `sw.js` in VM: verifies `qcoach-studio-v7-5-5-m5-5-1`, deletes only old `qcoach-studio-*` caches, retains `unrelated-origin-cache-v1`. |
| AC-08 | README/inventory/matrix/traceability accurate | Pass | Source inspection | Updated `README.md`, root `FILE_CHANGE_INVENTORY.md`, added `M5_5_1_ACCEPTANCE_MATRIX.md`, `M5_5_1_R1_ACCEPTANCE_MATRIX.md`, and this traceability matrix. |
| AC-09 | Baseline provenance verified | Pass | Hash verification | `06_SOURCE_BASELINE/QCoach_Studio_v7.5.5_M5_v1.6_corrected_test_baseline.zip` included and verified SHA-256 `947fbaf9e108aa4af76a137a3273a5f8af201ee47379dd33fd18d624edd83c73`. |
| AC-10 | Full automated suite and validators pass | Pass | Automated unit/mock | `M5_5_1_R1_RAW_TEST_LOG.txt`: `validate_and_build_packs.py --check` (0 errors), `check_syntax_and_secrets.py` (0 errors, 0 secrets), `node --test tests/*.test.js` (`26/26` pass). |
| AC-11 | No out-of-scope product/learning/data changes | Pass | Source inspection | `M5_5_1_R1_CHANGE_INVENTORY.md` confirms `supabase/`, `packs/`, `src/instruments/*`, and M0–M5 learning/assessment/achievement modules untouched. |
| AC-12 | Complete reproducible ZIP with checksums | Pass | Manifest + SHA-256 | Standalone ZIP with `CHECKSUMS_SHA256.txt` covering all delivered files except itself and clean extraction re-verification. |

## Unexecuted Checks (Explicitly Kept Unverified)
- Local browser rendering & responsive viewport screenshots (`360×800`, `390×844`, `768×1024`, `1366×768`): **Not run / blocked** (sandbox Chromium `net::ERR_BLOCKED_BY_ADMINISTRATOR`).
- Live non-production Supabase two-session cross-device sync: **Not run** (no non-production test credentials provided; production untouched).
- Physical-device and assistive-technology UAT: **Not run** (deferred to owner/architect review).
