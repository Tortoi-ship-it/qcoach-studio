# QCoach Studio — Product Owner Approval: W1.2

**Decision ID:** PO-APPROVAL-W1.2-2026-12-17  
**Date:** 17 December 2026  
**Milestone:** W1.2 — Assessment Validity & Audio Reliability Foundations  
**Developer kit:** `docs/wave-1/W1_2_DEVELOPER_KIT.md`, Revision 1.0  
**Status:** APPROVED TO START, SUBJECT TO THE MANDATORY ENTRY GATE

## Approval record

The Product Owner instructed the Architect to finalise the W1.2 developer kit and provide the implementation prompt after the Architect confirmed that the W1.1 R2 implementation files were properly published to GitHub `main`.

The Architect fetched all ten original W1.1 R2 changed files from GitHub. All ten were present at their required paths, and all ten Git blob SHA values exactly matched the accepted R2 payload. The W1.1 payload publication commit is `04b510ca643ca58ba523cbcfec24098c73defa07`.

On that basis, the Product Owner's instruction to prepare the final developer kit and prompt is recorded as authorisation to begin W1.2 within the bounded scope of Revision 1.0.

## Approved scope

The developer may execute WP1–WP5 exactly as specified in the W1.2 Revision 1.0 kit:

1. Assessment task-routing audit and bounded correction.
2. Guitar Unit 1 capstone-pool alignment investigation and bounded deterministic correction where existing authority is unambiguous.
3. Wave 1 assessment construct and modality audit.
4. Audio pipeline reliability and confidence-handling audit/correction within existing approved thresholds and pathways.
5. Evidence, test coverage and readiness reporting.

## Conditions and exclusions

- The developer must first pass the W1.1 baseline entry gate in the kit. A failed entry gate means STOP; this approval does not authorise repairing or reconstructing W1.1 as part of W1.2.
- Developer returns a checksum-complete ZIP only. No commit, push or PR.
- No Ready promotion; no changes to the 105 approved competency IDs, roles, levels, modalities, eligibility or maturity.
- No assessment, mastery, progression, readiness or capstone gate activation.
- No capstone competency assignment; all contributions remain UNASSIGNED.
- No invented/substituted musical content, song, arrangement, notation, fingering, chord, rhythm, melody, exercise or pedagogy. Architect owns musical research and supplies any required versioned content pack.
- No rights-clearance or arrangement-verification claims.
- No new numeric scoring/audio/calibration thresholds.
- No new audio/device telemetry or personal-data collection; no physical T0/CAL-01 pilot under this approval.
- No production Supabase changes, billing, checkout, live entitlements, deployment, public release or Wave 2/3 instrument-specific implementation.
- No dependency upgrades, lockfile changes or unrelated refactoring.

## What this approval does not mean

W1.2 implementation authorisation is not Wave 1 acceptance or release approval. Wave 1 remains NOT_READY until all applicable gates are independently evidenced and accepted. Existing legal, privacy, security, rights, assessment and production gates remain in force.

## Controlling record

`docs/wave-1/W1_2_DEVELOPER_KIT.md` Revision 1.0 is the controlling implementation specification. If this approval record and the kit appear to conflict, the stricter restriction applies and the developer must stop for Architect clarification.