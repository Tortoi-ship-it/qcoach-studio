# QCoach Studio — M5.5.3 Release Manifest

| Field | Value |
|---|---|
| Project | QCoach Studio |
| Milestone | **M5.5.3 — Broad Learn Workspace Redesign** |
| Return Archive Filename | `QCoach_Studio_v7.5.5_M5.5.3_Learn_Workspace_Redesign.zip` |
| Working Baseline Archive | `QCoach_Studio_v7.5.5_M5.5.2_R1_2_Universal_Stage_Architecture.zip` |
| Working Baseline SHA-256 | `9b819daa0f82512e896ec0ee84e631b5cfc6cc133d2e3045ff1715b385b7470f` |
| Immutable Design System Reference | `QCoach_Studio_v7.5.5_M5.5.1_R1_1_Design_System_Foundation.zip` |
| Immutable Reference SHA-256 | `236d012ab9f8b5ef42d5949427f734f8ea52f336ec866d33f2f399ae1127fb63` |
| Application Compatibility Version | `7.5.5-m5` (`milestone: 'M5'`) |
| Design System Foundation | `M5.5.1` (`7.5.5-m5.5.1-r1.1`) |
| Stage Architecture Version | `7.5.5-m5.5.2` (`stageRevision: 'R1.2'`) |
| Learn Workspace Version | `7.5.5-m5.5.3` (`learnWorkspaceMilestone: 'M5.5.3'`) |
| Service Worker Cache Key | `qcoach-studio-v7-5-5-m5-5-3` |
| Publication Status | **NOT AUTHORISED** (Independent Architect Review Candidate; Owner UAT Deferred) |
| Runtime Versions | Node `v18.20.4` / Python `3.11.2` / Headless Chromium |
| Test Suites Passing | `31/31` test files (`58/58` Node test runs, `0` failed, `0` skipped) |
| Responsive/Theme Evidence | `22` Chromium PNG screenshots + `responsive_theme_audit.json` (`0 px` overflow) |
| Remote / Production / Schema Changes | **None** (`0` GitHub actions, `0` deployments, `0` Supabase/schema edits) |
| External / Paid Dependencies Added | **None** (`0`) |

## Reproducible Verification Commands

```bash
python3 scripts/validate_and_build_packs.py --check
python3 scripts/check_syntax_and_secrets.py
node --test tests/m5_5_3_learn_workspace_redesign.test.js
node --test tests/*.test.js
sha256sum -c CHECKSUMS_SHA256.txt
```
