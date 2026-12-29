# QCoach Studio — Project Status Snapshot

**Date:** 29 December 2026  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Branch:** `main`  
**Baseline anchor before documentation reconciliation:** `628f29d80072f9c752ed2320b060f25c3f383c77`  
**Status:** Current architect reference; fetch live `main` before source work.

## Executive status

- Product: six-instrument music learning/coaching platform; delivery waves remain Ukulele/Guitar, Piano/Bass, Harmonium/Harmonica.
- M6 programme: **NOT_READY**.
- Wave 1: **NOT_READY**.
- W1.2 R11: accepted with qualification as interim fail-closed client implementation; not final W1.2 closure.
- R11 cumulative source/test overlay: published to GitHub `main` at commit `9e8a0511ae1175d935c5191f84fa5641603b2d91`.
- DEC-R11-01: Option B server-backed attestation approved as target architecture; implementation is not authorised.
- Next work: W1.2-SBA architecture/security design only.

## R11 evidence

Return archive: `QCoach_W1_2_Assessment_Validity_Audio_Reliability_Return_R11.zip`  
SHA-256: `32f7f1ba13e2cd587c50b1e68276bec94c67f4cb164504f61e48d199326155bf`

Developer reports 84/84 repository test files passing, W1.1 16/16, W1.2 unit 43/43 and R11 browser 4/4. The archive SHA and included SHA256SUMS were checked during this reconciliation. These test results remain developer-reported; do not describe them as an independent Architect rerun.

R11 hardens the live in-process assessment execution path and prevents persisted browser records from self-authenticating after reload. The interim implementation remains client-local and `client_reported`; it does not prove physical microphone origin or independently verify musical correctness.

## Product Owner mastery direction

Only assessments completed while the learner is already signed in may contribute to durable mastery. Existing canonical task/rubric, confidence, mode, assistance, two-demonstration, separate-session and seven-day retention rules remain unchanged.

Submission is direct and online:
- Submit the completed result to the authenticated server when connected.
- Do not implement an offline queue, background sync or retroactive guest-to-account transfer.
- If submission fails, the attempt may be lost and must not count toward durable mastery. Tell the learner it was not saved; local formative feedback may still be shown.
- The server derives account identity from the authenticated context and records server receipt time.
- Server receipt of a browser-calculated result is not proof of musical correctness. The W1.2-SBA design must resolve whether server-attested client-reported results are sufficient or whether server-side evaluation is required.

## Commercial launch objective\n\nThe next objective is a commercially usable Wave 1 Ukulele + Guitar V1. Follow W1.2-SBA design, W1.3 curriculum/pathways, W1.4 product integration, W1.5 UAT/release candidate and W1.6 commercial readiness. Coordinate M3 audit, M6.7 legal, M6.8 copyright, M6.9 song verification, T0 beta operations and M7.0 controlled launch. After Wave 1 is live and stable, continue Wave 2 Piano/Bass and Wave 3 Harmonium/Harmonica.\n\nSee [Architect Transition & Commercial Launch Handoff](ARCHITECT_TRANSITION_HANDOFF_COMMERCIAL_LAUNCH_2026-12-29.md).\n\n## Remaining work and gates

1. W1.2-SBA current-state audit, threat model, trust model and architecture design.
2. Product Owner approval of the detailed design.
3. Privacy/Counsel review for any data transmission or retention; no audio upload/retention authorised.
4. Security review of Auth, RLS, ownership, replay/idempotency and privileged functions.
5. Cost/operations approval.
6. Separate implementation and migration authority.
7. Physical T0/CAL-01, curriculum/content, rights, UAT and all other Wave 1 gates.

No production Supabase change, schema migration, Edge Function, RLS/grant update, audio collection, billing, deployment or public release is authorised by this status snapshot.
