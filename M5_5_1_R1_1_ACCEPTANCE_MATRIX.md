# M5.5.1 R1.1 Acceptance Matrix

Canonical R1.1 acceptance criteria aligned with `05_TEST_AND_ACCEPTANCE_PLAN.md`:

| ID | Acceptance Condition | Required Test / Verification | Evidence Classification |
|---|---|---|---|
| R11-AC01 | Pending local preference wins over stale remote metadata for same confirmed UID | `R1-T12` | Automated unit/mock test (deferred barriers) |
| R11-AC02 | Matching remote value clears only matching pending marker after equality verification | `R1-T13` | Automated unit/mock test (deferred barriers) |
| R11-AC03 | Hydration started before a newer local intent cannot overwrite it | `R1-T14` (deterministic race assertion) | Automated unit/mock test (deferred barriers) |
| R11-AC04 | Existing serialized write queue and intent/identity guards remain effective | `R1-T01`–`R1-T11` + `R1-T12`–`R1-T14` | Automated unit/mock test |
| R11-AC05 | Account A pending state cannot leak to B; logout remains safe | `R1-T04`, `R1-T05`, source review | Automated unit/mock test + source inspection |
| R11-AC06 | Metadata merge preserves unrelated keys; `app_metadata` untouched | `R1-T10` + source diff | Automated unit/mock test + source inspection |
| R11-AC07 | No schema/migration/learning-contract changes | Protected-boundary diff | Source inspection |
| R11-AC08 | Full existing automated suite and validators pass | `validate_and_build_packs.py`, `check_syntax_and_secrets.py`, `node --test tests/*.test.js` | Automated unit/mock test (raw logs) |
| R11-AC09 | All documentation and checksums updated | Document review + `sha256sum -c` | Source inspection + hash verification |
| R11-AC10 | Complete ZIP is self-contained and reproducible | Clean extraction and rerun | Package + checksum verification |
