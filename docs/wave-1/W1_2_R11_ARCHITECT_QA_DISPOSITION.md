# W1.2 R11 — Architect QA Disposition

**Date:** 29 December 2026  
**Return:** `QCoach_W1_2_Assessment_Validity_Audio_Reliability_Return_R11.zip`  
**SHA-256:** `32f7f1ba13e2cd587c50b1e68276bec94c67f4cb164504f61e48d199326155bf`  
**Baseline:** `628f29d80072f9c752ed2320b060f25c3f383c77`  
**Disposition:** **ACCEPTED WITH QUALIFICATION — INTERIM FAIL-CLOSED CLIENT IMPLEMENTATION**  
**Milestone status:** W1.2 is not finally closed; Wave 1 remains NOT_READY.

## 1. Archive and evidence checks

- Archive opened and inventory inspected.
- SHA-256 matches `32f7f1ba13e2cd587c50b1e68276bec94c67f4cb164504f61e48d199326155bf`.
- SHA256SUMS entries inside the archive were checked successfully.
- The return contains cumulative source/test overlay files, diffs, logs, inventory and 12 reports.
- Developer-reported full repository regression: 84/84 test files PASS.
- Developer-reported W1.1: 16/16; W1.2 unit: 43/43; R11 browser: 4/4.
- These test results are not represented as an independent Architect rerun.

## 2. R11-A — In-process assessment-result origin

R11 binds qualifying finalisation to a runtime-registered assessment execution and a private, one-use audio result produced by the approved audio evaluation pathway. The reported controls reject caller-created result objects, cross-tracker/task/instrument reuse, replay, post-evaluation mutation and cancelled/closed executions.

The API matrix and browser tests cover the public paths and positive Ukulele/Guitar flows. This is a meaningful improvement over trusting a caller-provided score object.

**Qualification:** this is still a client-side runtime boundary. A determined user controlling the browser runtime can inject synthetic PCM or alter application code. R11 does not establish physical microphone origin or server-verified musical correctness.

## 3. R11-B — Persisted evidence

R11 removes the public deterministic digest and hydration-authority path that allowed persisted records to self-authenticate. Records loaded from browser storage or remote merge payloads are retained as historical/unverified and do not regain qualifying status after reload.

Without durable server authority, the two-demonstration and seven-day retention rules cannot be accumulated reliably across browser reloads. This is why the interim R11 state must not be mistaken for final W1.2 completion.

## 4. Product Owner decision

DEC-R11-01 approves server-backed attestation (Option B) as the target architecture. The Product Owner further clarified:
- Learner must already be signed in when the assessment is completed.
- Guest attempts are not retroactively transferred after login.
- Direct online submission only; no offline queue/background sync.
- Failed submission may lose the attempt; it must not count toward durable mastery and the learner must be told it was not saved.
- Local formative feedback may still be shown.
- Existing mastery eligibility and retention rules remain unchanged.

Authentication is necessary, not sufficient. Server receipt of a client-reported score does not prove musical correctness.

## 5. Acceptance qualifications and next work

1. R11 source overlay publication is verified on GitHub `main` at commit `9e8a0511ae1175d935c5191f84fa5641603b2d91` (36 source/test paths, return archive and checksum manifest).
2. W1.2-SBA architecture/security design remains outstanding.
3. Design must distinguish client-reported, server-attested receipt and server-verified assessment.
4. No audio upload/retention, schema migration, Edge Function, RLS/grant update, production Supabase change or deployment is authorised.
5. Physical T0/CAL-01 remains NOT_EXECUTED.
6. Wave 1 remains NOT_READY; G1–G10 are not passed by R11.

This disposition does not approve new scoring thresholds, competency changes, content/rights clearance, billing or public release.
