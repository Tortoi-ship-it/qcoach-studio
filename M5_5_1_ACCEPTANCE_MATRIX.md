# M5.5.1 Acceptance Matrix

| ID | Requirement | Evidence required | Severity if failed |
|---|---|---|---|
| T-01 | System/Light/Dark/Bright available | Settings UI + DOM/runtime evidence | Blocker |
| T-02 | Default is System | fresh guest and fresh account test | Blocker |
| T-03 | System follows OS light/dark and changes live | automated matchMedia test | Blocker |
| T-04 | Explicit themes ignore OS changes | automated test for all explicit modes | Major |
| T-05 | Bright is distinct from Light | token/palette comparison + screenshots | Major |
| T-06 | Theme applies without reload | runtime test | Major |
| T-07 | Guest preference persists locally | reload/new-tab test | Blocker |
| T-08 | Account preference syncs remotely | Auth metadata read/write round-trip | Blocker |
| T-09 | Account A/B preferences isolated | multi-user test | Blocker |
| T-10 | Guest choice does not leak into account | guest→sign-in test | Blocker |
| T-11 | Stale async response discarded | delayed hydration/account-switch test | Blocker |
| T-12 | Existing user_metadata keys preserved | mocked metadata merge test | Blocker |
| T-13 | Offline failure does not claim cloud sync | offline/failure test | Major |
| T-14 | Legacy values migrated as specified | four-value migration tests | Major |
| T-15 | Settings remains under three-dot menu | navigation/runtime test | Major |
| T-16 | No persistent theme control on Learn/Stage | DOM/source review | Major |
| T-17 | All six instruments remain available | registry + instrument smoke tests | Blocker |
| T-18 | Musical visuals readable in all themes | six-instrument screenshots/checklist | Blocker |
| T-19 | Contrast/focus/labels/reduced-motion | automated + manual evidence | Major |
| T-20 | Existing M0–M5 tests unchanged and pass | raw test logs | Blocker |
| T-21 | No new paid dependency/secrets | dependency and secret scan | Blocker |
| T-22 | No DB migration/schema change | changed-file inventory and SQL diff | Blocker |
| T-23 | Complete package/checksums/reports | ZIP inspection | Blocker |

## Required viewports

At minimum capture:
- narrow mobile: 360×800 or closest available;
- larger mobile: 390×844 or closest available;
- tablet: 768×1024;
- desktop: 1366×768.

Capture Settings Appearance and representative Learn, Stage, Songs and Tuner states for each theme where practical. Do not substitute screenshots for runtime tests.

## Required distinction in evidence

Label each check as:
- automated mock/unit test;
- local browser runtime test;
- non-production Supabase integration test;
- physical-device test;
- not run.

Never describe a mocked account sync as verified cross-device sync.
