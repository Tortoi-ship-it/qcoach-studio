# M5.5.1 R1 Acceptance Matrix

Canonical R1 corrective acceptance criteria aligned with `04_TEST_AND_ACCEPTANCE_PLAN.md`:

| ID | Acceptance Condition | Required Regression Test(s) | Required Evidence Type |
|---|---|---|---|
| AC-01 | Latest same-identity preference wins locally and remotely | `R1-T01`, `R1-T02`, `R1-T03` | Automated unit/mock (deferred barriers) |
| AC-02 | Stale completions cannot mutate state or clear latest pending marker | `R1-T01`, `R1-T02`, `R1-T03`, `R1-T04`, `R1-T05` | Automated unit/mock (deferred barriers) |
| AC-03 | Account switch and logout isolate queued and in-flight operations | `R1-T04`, `R1-T05` | Automated unit/mock (deferred barriers) |
| AC-04 | Cached account theme survives startup without guest flash | `R1-T06`, `R1-T07`, `R1-T08` | Automated unit/mock + VM head bootstrap |
| AC-05 | Fresh guest remains correct | `R1-T09` | Automated unit/mock |
| AC-06 | Unrelated `user_metadata` preserved; no schema or `app_metadata` changes | `R1-T10` + diff inspection | Automated unit/mock + source inspection |
| AC-07 | Unique M5.5.1 SW cache identity and scoped QCoach-only cleanup | `R1-T11` | Automated VM SW lifecycle test |
| AC-08 | `README.md`, `FILE_CHANGE_INVENTORY.md`, acceptance matrix, and traceability accurate | Document review | Source inspection |
| AC-09 | Original M5 v1.6 baseline provenance verified or explicitly blocked | SHA-256 verification of `06_SOURCE_BASELINE/` | Hash verification |
| AC-10 | Full automated suite and validators pass | `R1-T12` (26 test files + validators) | Raw test logs |
| AC-11 | No out-of-scope product, learning, or data contract changes | Protected-boundary diff review | Source inspection |
| AC-12 | Complete reproducible standalone ZIP with SHA-256 manifest | Package + checksum verification | Manifest + SHA-256 |
