# QCoach Studio — M5.5.2 R1 QA & Test Report

## 1. Execution Environment

| Property | Value |
|---|---|
| Operating System | `Linux ace 6.12.105+ #1 SMP Sat Sep 19 19:37:41 UTC 2026 x86_64 GNU/Linux` |
| Node.js | `v18.20.4` |
| Python | `Python 3.11.2` |

## 2. Validation Commands & Results

Full raw stdout/stderr is captured in `M5_5_2_R1_RAW_TEST_LOG.txt`.

| # | Command | Exit Code | Result |
|---|---|---|---|
| 1 | `python3 scripts/validate_and_build_packs.py --check` | `0` | **PASS** — all packs and manifest valid |
| 2 | `python3 scripts/check_syntax_and_secrets.py` | `0` | **PASS** — 4 inline script blocks + `sw.js` + 43 `src/` modules (0 syntax errors); 59 client files scanned (0 secrets) |
| 3 | `node --test tests/m5_5_1_r1_corrective_regression.test.js` | `0` | **PASS** — 14/14 R1.1 regression tests (including R1-T12, R1-T13, R1-T14) |
| 4 | `node --test tests/m5_5_2_universal_stage_architecture.test.js` | `0` | **PASS** — 7/7 M5.5.2 unit/architecture tests |
| 5 | `node --test tests/m5_5_2_r1_integration_rectification.test.js` | `0` | **PASS** — 4/4 R1 real-adapter integration test groups covering R1-01a/b/c, R1-02a/b/c, R1-03a/b/c, R1-04a/b/c, R1-05 |
| 6 | `node --test tests/*.test.js` | `0` | **PASS** — 28/28 test files (`37` reported test runs, `0` failed, `0` skipped) |

## 3. Defect Caught During R1 Integration Testing

Running the real `stage-dom-adapter.js` integration test (`R1-03`) immediately surfaced a genuine async re-entrancy bug in the M5.5.2 `selectSongById` wrapper: because `stageShellDispatching` was reset in a synchronous `finally` block before `await origSelect(...)` resumed, launching a song via `stageShell.play()` caused `selectSongById` to re-enter `stageShell.play()` on the microtask queue. Capturing `const dispatchedByShell = stageShellDispatching;` synchronously before `await` resolved the bug cleanly.

## 4. Controlled Fakes & Assumptions in R1 Integration Tests

- `tests/m5_5_2_r1_integration_rectification.test.js` executes the **actual** `src/stage/stage-dom-adapter.js`, `src/stage/stage-shell.js`, `src/stage/activity-registry.js`, `src/stage/instrument-renderers.js`, `src/stage/activity-descriptor.js`, and **extracted verbatim** `openPlacementCheckModal`/`closePlacementCheckModal`/`applyPlacementResult` and `startChordListener`/`stopChordListener` functions from `index.html`.
- Only browser-boundary primitives (`document` element map, `localStorage` memory store, `navigator.mediaDevices.getUserMedia`, and `AudioContext`) are faked at the VM boundary so track `stopCalls`, `readyState`, permission denial (`NotAllowedError`), and late-resolving async promises can be asserted deterministically.
