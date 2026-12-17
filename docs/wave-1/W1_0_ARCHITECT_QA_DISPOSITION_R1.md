# QCoach Studio — W1.0 Architect QA & Disposition

**Record ID:** QCS-W1.0-QA-2026-12-17-R1  
**Return:** `QCoach_W1_0_Baseline_Readiness_Audit_Return_R1.zip`  
**Audit ID:** QCS-W1.0-AUDIT-R1  
**Review date:** 17 December 2026  
**Repository:** `Tortoi-ship-it/qcoach-studio`, branch `main`  
**Audited baseline:** `d9347029eb1f99b0c9bfeb1816fa387fa01bab48`  
**Return ZIP SHA-256:** `62bd5f323e18b8de77bcc4e06d0678c9dca2fb4ef0aef7f8a2999816cd7f779e`

## 1. Architect disposition

**ACCEPT WITH CONDITIONS — W1.0 AUDIT DELIVERABLE ONLY.**

The developer has supplied a complete and internally coherent read-only baseline/readiness audit for Wave 1 Ukulele and Guitar. The audit is accepted as the working baseline for architect planning, subject to the evidence clarifications and sequencing corrections in this record.

This disposition does **not** mean that Wave 1 is release-ready. The audit's overall `NOT_READY` conclusion is accepted. It does **not** authorise W1.1 implementation, source changes, schema/data changes, Ready promotion, assessment activation, mastery/progression gates, rights clearance, production operations, live billing or public release. A separate Product Owner approval is required before W1.1 starts.

## 2. Package and baseline verification

| Check | Architect result |
|---|---|
| ZIP readable | PASS |
| ZIP CRC test | PASS |
| Required audit deliverables | 14/14 present |
| Raw execution logs | Both present |
| SHA-256 manifest | All 16 listed payloads match |
| Return ZIP SHA-256 | `62bd5f323e18b8de77bcc4e06d0678c9dca2fb4ef0aef7f8a2999816cd7f779e` |
| Baseline commit exists | PASS |
| Kit baseline → audited baseline comparison | 10 commits ahead, 0 behind |
| Files changed in comparison | Nine paths; all documentation-only |
| Application/runtime/schema/pack/test delta | None in the compared range |

The audited baseline is `d9347029eb1f99b0c9bfeb1816fa387fa01bab48`. The GitHub comparison from `cc1d057b8451faa86b34f598dc349f1f2f983e57` confirms ten documentation commits and no application-code delta.

The ZIP's 313/313 Node test result, static syntax/secret scan and artwork check are supported by included raw logs and matching hashes. **The Architect has not independently rerun those test commands in a checked-out repository.** They are therefore accepted as reproducible developer-reported evidence, not represented as a fresh Architect test execution.

## 3. Source-level spot checks independently corroborated

The following high-impact findings were checked against repository source at the exact audited commit:

1. **Exam-pool song draw / Jump Here path:** `index.html` defines `pickRandomExamSongForDrill()`, obtains the active instrument's exam pool, resolves candidate songs from the song catalogue and selects a draw. `launchInteractiveDrill()` invokes this for milestone drills and sets the selected song as the current song. The Jump Here UI invokes the milestone drill with `isJumpExam: true`. This corroborates the report's finding that the existing exam/progression path can draw catalogue songs without the required rights/arrangement evidence.
2. **Ukulele exam-pool duplication:** `src/instruments/ukulele.js` contains `How Great Thou Art` and `Prayer of St. Francis (Make Me)` in both `mile-7` and `mile-8`.
3. **Guitar exam-pool coverage:** `src/instruments/guitar.js` defines explicit pools only for `mile-1` through `mile-5`; the registry's default pools contain Ukulele-origin repertoire for later milestones.
4. **Syllabus metadata asymmetry:** `packs/syllabus.json` has no top-level `instrument` field, while the Guitar syllabus is separately versioned. The reported schema/manifest parity issue is credible.
5. **Inactive future adapter:** `FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT` is explicitly inactive; this does not disable the separate legacy exam-pool draw path described above.

## 4. Conditions and required report refinements

These are evidence-quality and sequencing refinements; they do not invalidate the W1.0 audit as a whole.

### C1 — Root filename defect requires a reproducible checkout record

The report identifies a 335-byte malformed root filename and says it prevents normal clone/checkout. The return does not include the exact filename bytes/path or a raw failed clean-clone transcript. Treat this as a high-priority repository-integrity finding, but reproduce it from a clean clone and preserve the exact error/path evidence before deleting or renaming anything. Do not guess the intended filename or silently discard its contents.

### C2 — Use evidence-based arrangement terminology

The content audit shows that the pack records do not carry explicit `arrangementStatus`/`arrangementVerified` fields. The safe conclusion is that the 221 songs are **not demonstrated to be arrangement-verified and must be treated as unverified for product/assessment use** until evidence is supplied. Avoid implying that every record literally stores the value `arrangement_unverified` unless the field/value is actually present.

Rights clearance, arrangement verification and assessment suitability remain three separate determinations.

### C3 — Correct W1.1 sequencing language

The executive recommendation says not to authorise W1.1 before immediate repository hygiene cleanup, while the proposed W1.1 scope itself includes that cleanup. Resolve this by making clean-clone reproduction and the approved repository-hygiene correction the **first gated task inside W1.1**. No dependent schema/provenance work should proceed until the checkout issue is understood and resolved.

### C4 — Keep test evidence provenance explicit

The raw logs and hashes are present and internally consistent. Future reports must continue to distinguish:
- developer-executed tests with raw logs;
- Architect-executed tests with raw logs;
- prior milestone claims not rerun in the current milestone;
- physical-device, database and browser tests not run.

No test should be described as Architect-verified unless independently executed by the Architect.

## 5. Accepted audit conclusions

The following are accepted as the W1.0 planning baseline, subject to subsequent milestone evidence:

- Wave 1 is **NOT_READY**; no G1–G10 release gate is accepted as passed by this audit.
- Ukulele and Guitar require competency traceability, curriculum and construct-valid assessment work.
- The legacy Jump Here / exam-pool path must be remediated before it can be relied upon as a progression or assessment mechanism.
- Physical CAL-01 UAT and the authorised non-calibrated exploratory T0 pilot remain outstanding. Numeric thresholds and production calibration remain unapproved.
- Rights clearance and arrangement verification remain outstanding for the song catalogue. Song presence or chord-chart compatibility is not clearance.
- M6 governance remains NOT_READY; privacy, security, legal, operational and Product Owner gates remain open as listed in the return.
- Tiered instrument-ID entitlements are not implemented; commercial policy decisions remain open.
- All six-instrument compatibility constraints remain in force. Wave 2/3 instrument-specific work remains deferred.
- The 105 FW-07 mappings remain approved only within their stated role/level/candidate-modality scope. No Ready promotion, runtime activation, mastery/progression gate or capstone assignment is authorised.

## 6. W1.1 entry recommendation — not an authorisation

After this QA disposition, the Architect recommends that the Product Owner consider a separate W1.1 approval. If approved, W1.1 should be split into controlled checkpoints:

1. Reproduce and resolve the malformed-root-entry/clean-checkout issue, with before/after evidence.
2. Complete QCD-00 provenance inventory and source-package checksum reconciliation.
3. Normalise shared syllabus/manifest metadata while preserving all six-instrument compatibility.
4. Add Wave 1 `competency_id` traceability and schema validators, preserving zero Ready and `mandatory_gate=no`.
5. Prepare QCD-23 Grade 1/Grade 6 mapping proposals for Product Owner disposition; do not activate them.

Each checkpoint must have explicit changed-file lists, tests, hashes and rollback notes. No W1.2 or later implementation is authorised by this W1.0 disposition.

## 7. Change declaration

This QA review made no application-source, schema, pack, rights, assessment, progression, database or production changes. The only repository publication associated with this review is this QA/disposition record and related governance-document indexing.

## 8. Source references

- [Audited baseline commit](https://github.com/Tortoi-ship-it/qcoach-studio/commit/d9347029eb1f99b0c9bfeb1816fa387fa01bab48)
- [Wave 1 delivery plan](https://github.com/Tortoi-ship-it/qcoach-studio/blob/main/docs/wave-1/WAVE_1_DELIVERY_PLAN.md)
- [W1.0 developer kit](https://github.com/Tortoi-ship-it/qcoach-studio/blob/main/docs/wave-1/W1_0_DEVELOPER_KIT.md)
- [Product Owner Wave 1 approval](https://github.com/Tortoi-ship-it/qcoach-studio/blob/main/docs/PRODUCT_OWNER_APPROVAL_2026-12-17_WAVE_1.md)
