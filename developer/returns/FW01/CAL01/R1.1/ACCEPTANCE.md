# CAL-01 R1.1 — Independent Acceptance Record

**Decision:** ACCEPTED FOR SOFTWARE INTEGRATION, subject to Product Owner physical UAT remaining outstanding.

## Return identity
- Return ZIP: `QCoach_FW01_CAL01_Two_Note_Mic_Readiness_Return_R1_1.zip`
- SHA-256: `cec47f1a2dc216e5a5a7b2a334a6ce6037bebc2ceaaa303250290611ec4f6098`
- Baseline: `6c8ad513ee5dbc834eae08e87bda4a7e0f61879d`
- Accepted R1.6 reference: `ee187bcac362c678bf47befb4455bb1640be870e933f195f1c2c8cd8de1fbfc4`

## Independent checks
- ZIP integrity: PASS.
- Internal SHA-256 manifest: 16/16 PASS.
- Independent `node --check`: 4/4 PASS.
- Inspected R1.1 evidence rule: minimum 12 frames; at least `max(6, ceil(N/2))` exact note matches, plus the confident-window majority rule.
- Inspected safe-boundary deferred device-change integration in `index.html` and controller.
- Inspected Settings manual recheck force-intent propagation for active and inactive microphone flows.
- Inspected modal dismissal cancellation Promise resolution.
- Developer reports baseline 296/296, focused R1.1 17/17 and full suite 313/313. Full suite was not independently rerun from the overlay-only return ZIP because the complete baseline source tree is not included.
- Developer confirms protected files unchanged and no GitHub writes in their return.

## Acceptance boundary and remaining work
- Accepted for software integration only.
- Physical Product Owner UAT on Redmi Note 15 Pro+ 5G (Chrome) and Lenovo ThinkPad X13 Gen 5 (Chrome): NOT RUN.
- No claim of lab-grade microphone sensitivity, SPL, SNR or frequency-response calibration.
- Harmonica remains disabled pending FW-02.
- Physical T0 remains a separate, unexecuted workstream.
- No DSP/YIN, assessment contract, score, competency, syllabus, instrument range, auth, Supabase, billing or schema changes authorised.
