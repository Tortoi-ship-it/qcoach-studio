# M3.5 Assessment, Curriculum Audit & Decision Records

This directory is the authoritative navigation point for the M3.5 curriculum and assessment framework, the FW-07 Product Owner decisions, and the follow-on competency development programme.

## Programme strategy records

- [Product Owner Decision — phased instrument rollout and tiered subscriptions](../PRODUCT_OWNER_DECISION_2026-12-17_INSTRUMENT_ROLLOUT_AND_SUBSCRIPTION_TIERS.md)
- [Commercial Model & Instrument Entitlements](../COMMERCIAL_MODEL_AND_INSTRUMENT_ENTITLEMENTS.md)

The current delivery priority is Wave 1 Ukulele/Guitar, Wave 2 Piano/Bass, Wave 3 Harmonium/Harmonica. The six-instrument vision and all 105 competency approvals remain intact; the QCD backlog is sequenced by these waves.

## Read in this order

1. [Assessment Audit & Decision Record](ASSESSMENT_AUDIT_AND_DECISION_RECORD.md) — audit scope, findings, approved decisions, boundaries and evidence trail.
2. [Competency Development Backlog](COMPETENCY_DEVELOPMENT_BACKLOG.md) — prioritised development portfolio mapped to every recorded gap.
3. [FW-07 Product Owner Decision Pack](FW_07_PRODUCT_OWNER_DECISION_PACK.md) — governing decisions DEC-01 through DEC-06 and ratification history.
4. [Batch Decision Register](FW_07_DEC05_BATCH_DECISION_REGISTER.csv) — machine-readable approval ledger for all seven batches.
5. [Competency Decision Overlay](FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv) — row-level Product Owner-approved role, levels and candidate modality for all 105 competencies; capstone unassigned and implementation_authorised=NO.
5. Individual batch review records:
   - [Batch 1 — Common competencies (41)](FW_07_DEC05_BATCH_01_COMMON_COMPETENCIES.md)
   - [Batch 2 — Ukulele (9)](FW_07_DEC05_BATCH_02_UKULELE_COMPETENCIES.md)
   - [Batch 3 — Guitar (11)](FW_07_DEC05_BATCH_03_GUITAR_COMPETENCIES.md)
   - [Batch 4 — Piano (11)](FW_07_DEC05_BATCH_04_PIANO_COMPETENCIES.md)
   - [Batch 5 — Bass (11)](FW_07_DEC05_BATCH_05_BASS_COMPETENCIES.md)
   - [Batch 6 — Harmonica (11)](FW_07_DEC05_BATCH_06_HARMONICA_COMPETENCIES.md)
   - [Batch 7 — Harmonium (11)](FW_07_DEC05_BATCH_07_HARMONIUM_COMPETENCIES.md)

## Canonical source evidence

The R5.1 evidence set is stored at `developer/returns/M3.5/M3.5K-PROFILES/R5.1/`:

- `PROFILE_COMPETENCY_CROSSWALK.csv` — 105 competency records, role/level/modality recommendations and maturity/evidence fields.
- `PROFILE_COMPETENCY_EVIDENCE_TRACE.csv` — source trace for the consolidated profile claims.
- `PROFILE_GAP_REGISTER.csv` — 23 source gap records (17 M3.5G gaps and 6 profile-specific gaps).
- `PROFILE_MODALITY_EXCEPTION_REGISTER.csv` — 16 corrected modality exceptions and non-claims.

Do not edit or replace source evidence merely to make it agree with a later interpretation. Approved decisions are recorded separately in the FW-07 pack, individual batch reviews, batch register and row-level decision overlay. The overlay is a derived decision record; the canonical crosswalk remains unchanged source evidence.

## Rules for future architects and developers

- Fetch current GitHub `main`; never rely on a chat summary or stale commit SHA as the source of truth.
- Product Owner decisions are authoritative. The decision register records scope and implementation-authorisation status.
- The seven batch approvals ratify competency role, introduced/practised-from/demonstrated-by levels and candidate assessment modality only.
- Capstone contribution remains unassigned for all 105 competencies.
- No competency was promoted to Ready, no assessment or mastery gate was activated, and no runtime implementation was authorised by the batch approvals.
- Preserve Future/pending-validation states, evidence coverage, construct validity, reliability and modality restrictions.
- Audio-bounded assessment remains conditional on T0 calibration and task-specific construct-validity/reliability validation.
- Never claim physical technique, expressive intent, ensemble behaviour, stylistic interpretation or other explicitly disclaimed constructs from microphone-only pitch/onset evidence.
- Backlog entries are planning records. Each implementation milestone still needs an explicit, bounded developer handoff, acceptance criteria and any required Product Owner/specialist approval.
