# QCoach Studio — M5.5.2 R1.2 Release Manifest

| Field | Value |
|---|---|
| Project | QCoach Studio |
| Milestone | **M5.5.2 R1.2 — Universal Stage & Activity Architecture (Wait Mode Origin Rectification)** |
| Return Archive Filename | `QCoach_Studio_v7.5.5_M5.5.2_R1_2_Universal_Stage_Architecture.zip` |
| Working Candidate Archive | `QCoach_Studio_v7.5.5_M5.5.2_R1_1_Universal_Stage_Architecture.zip` |
| Working Candidate SHA-256 | `074187ecca61017b47891c41ff8537796de82861cdb9216a11410f8193cbf780` |
| Accepted Immutable Baseline | `QCoach_Studio_v7.5.5_M5.5.1_R1_1_Design_System_Foundation.zip` |
| Accepted Baseline SHA-256 | `236d012ab9f8b5ef42d5949427f734f8ea52f336ec866d33f2f399ae1127fb63` |
| Application Compatibility Version | `7.5.5-m5` (`milestone: 'M5'`) |
| Design System Foundation | `M5.5.1` (`7.5.5-m5.5.1-r1.1`) |
| Stage Architecture Version | `7.5.5-m5.5.2` (`stageRevision: 'R1.2'`) |
| Service Worker Cache Key | `qcoach-studio-v7-5-5-m5-5-2` |
| Renderer Coverage Matrix | `M5_5_2_RENDERER_COVERAGE_MATRIX.md` (unchanged; 6 instruments × 4 activity families preserved) |
| Publication Status | **NOT AUTHORISED** (Independent Architect Review Candidate; Owner UAT Deferred) |
| Runtime Versions | Node `v18.20.4` / Python `3.11.2` |
| Test Suites Passing | `30/30` test files (`54/54` Node test runs, `0` failed, `0` skipped) |
| Remote / Production / Schema Changes | **None** (`0` GitHub actions, `0` deployments, `0` Supabase/schema edits) |
| External / Paid Dependencies Added | **None** (`0`) |

## Reproducible Verification Commands

```bash
python3 scripts/validate_and_build_packs.py --check
python3 scripts/check_syntax_and_secrets.py
node --test tests/m5_5_1_r1_corrective_regression.test.js
node --test tests/m5_5_2_universal_stage_architecture.test.js
node --test tests/m5_5_2_r1_integration_rectification.test.js
node --test tests/m5_5_2_r1_1_lifecycle_and_origin_identity.test.js
node --test tests/m5_5_2_r1_2_wait_mode_origin_identity.test.js
node --test tests/*.test.js
sha256sum -c CHECKSUMS_SHA256.txt
```
