# QCoach Studio — M5.5.2 Change Inventory

**Baseline:** `QCoach_Studio_v7.5.5_M5.5.1_R1_1_Design_System_Foundation.zip` (`236d012ab9f8b5ef42d5949427f734f8ea52f336ec866d33f2f399ae1127fb63`)

## Added Files

| Path | Category | Reason |
|---|---|---|
| `src/stage/activity-descriptor.js` | Application Module | Canonical validated, immutable ActivityDescriptor contract and schema validation (M552-03). |
| `src/stage/instrument-renderers.js` | Application Module | Explicit 6-instrument × 4-activity-family renderer profiles and mount/unmount adapters (M552-04..08). |
| `src/stage/activity-registry.js` | Application Module | Authoritative source adapter (syllabus, Songbook, M4 plan, M3 assessment) and Next-activity sequencing (M552-03, M552-12). |
| `src/stage/stage-shell.js` | Application Module | Universal Stage Shell lifecycle coordinator (Play, Done, Next, Interrupt, Resume, single-stream mic coordination) (M552-02, M552-09..14, M552-18). |
| `src/stage/stage-dom-adapter.js` | Application Module | Minimal non-destructive DOM adapter connecting Stage Shell and Learn resume strip to existing `index.html` hooks (M552-02, M552-09..13). |
| `tests/m5_5_2_universal_stage_architecture.test.js` | Automated Tests | Comprehensive M5.5.2 verification suite covering descriptors, 6×4 renderers, Play/Done/Next, interrupt/resume, scoping, mic lifecycle, tokens, and SW cache identity. |
| `M5_5_2_IMPLEMENTATION_REPORT.md` | Governance Report | M5.5.2 architecture, decisions, reused engines, and scope boundaries. |
| `M5_5_2_CHANGE_INVENTORY.md` | Governance Report | Complete added/modified/removed file inventory with rationale. |
| `M5_5_2_ACCEPTANCE_TRACEABILITY.md` | Governance Report | M552-01 through M552-22 traceability matrix. |
| `M5_5_2_ARCHITECTURE_DIAGRAMS.md` | Architecture Artefact | Flow, descriptor/registry, shell/renderer, and lifecycle state diagrams. |
| `M5_5_2_RENDERER_COVERAGE_MATRIX.md` | Architecture Artefact | Six-instrument × four-activity-family renderer coverage matrix. |
| `M5_5_2_QA_AND_TEST_REPORT.md` | QA Report | Environment versions, commands, exit codes, baseline vs final test summary. |
| `M5_5_2_SECURITY_DATA_INTEGRITY_REPORT.md` | Security Report | Confirmation of zero schema/RLS/production changes and client secret scan results. |
| `M5_5_2_KNOWN_LIMITATIONS.md` | Governance Report | Honest list of non-verified runtime/device/backend checks and architectural boundaries. |
| `M5_5_2_RELEASE_MANIFEST.md` | Release Provenance | Candidate version, baseline SHA-256, cache key, file counts, and verification commands. |
| `M5_5_2_BASELINE_RAW_TEST_LOG.txt` | Raw Evidence | Captured raw stdout/stderr of baseline checks prior to M5.5.2 edits. |
| `M5_5_2_RAW_TEST_LOG.txt` | Raw Evidence | Captured raw stdout/stderr of final M5.5.2 verification suite. |

## Modified Files

| Path | Category | Reason |
|---|---|---|
| `index.html` | Application Shell | Added token-only `#qcoachStageShellStyles`, `#qcStageShellBar`, `#qcStageShellFallback`, `#qcStageShellLiveRegion`, minimal `#qcLearnResumeStrip`, and 5 `<script src="./src/stage/...">` tags. Zero changes to `QCoach.appearance`, R1.1 theme bootstrap, or M3/M4/M5 engines. |
| `src/core/config.js` | Core Config | Added `stageMilestone: 'M5.5.2'`, `stageArchitectureVersion: '7.5.5-m5.5.2'`, `stageResumeSuffix: 'stage_resume_v1'`, and bumped `serviceWorkerCacheName` to `'qcoach-studio-v7-5-5-m5-5-2'` while preserving `version: '7.5.5-m5'` and `designSystemMilestone: 'M5.5.1'`. |
| `src/app/bootstrap.js` | Shell Bootstrap | Added `stageArchitectureReady` and `missingStageNamespaces` reporting in `verifyCoreArchitecture()` without altering legacy M1 `ok` checks. |
| `sw.js` | PWA Service Worker | Bumped `CACHE_NAME` to `'qcoach-studio-v7-5-5-m5-5-2'` and added all 5 `./src/stage/*.js` modules to `CORE_ASSETS`. |
| `README.md` | Documentation | Updated release/layout/test metadata for M5.5.2 and fixed stale `M5.5.1 R1` sample GitHub commit message. Publication remains explicitly marked **NOT AUTHORISED**. |
| `tests/m2_3_unified_learn_and_onboarding.test.js` | Legacy Cache Check | Updated expected `sw.js` `CACHE_NAME` literal from `qcoach-studio-v7-5-5-m5-5-1` to `qcoach-studio-v7-5-5-m5-5-2` (same progression pattern used in M5.5.1). |
| `tests/m2_ux_migration_and_entitlements.test.js` | Legacy Infra Check | Updated expected `sw.js` `CACHE_NAME` literal to `qcoach-studio-v7-5-5-m5-5-2` and expected local module count from `38` to `43` (accounting for 5 new `src/stage/*.js` modules). |
| `tests/m4_song_links_and_learn_ui_integration.test.js` | Legacy Cache Check | Updated expected `sw.js` `CACHE_NAME` literal to `qcoach-studio-v7-5-5-m5-5-2`. |
| `tests/m5_5_1_r1_corrective_regression.test.js` | R1-T11 Cache Check | Updated expected `sw.js` `CACHE_NAME` literal in R1-T11 to `qcoach-studio-v7-5-5-m5-5-2`; **R1-T01..T10 and R1-T12..T14 remain 100% untouched byte-for-byte**. |
| `CHECKSUMS_SHA256.txt` | Checksums | Regenerated SHA-256 manifest covering every delivered file except itself. |

## Removed Files

None. Zero files were removed.
