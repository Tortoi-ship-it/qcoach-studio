# M3.5K — Instrument Profile Source Audit

**Date:** 9 December 2026  
**Repository:** Tortoi-ship-it/qcoach-studio  
**Audited ref:** main at `e30a431fca770eeb2c943f8a050600c6363b8b92`  
**Audit status:** PARTIAL — source artefacts found; formal profile approval not established.

## 1. Findings

The repository already contains six instrument-specific syllabus configurations. They are dated 2026-12-01 and each contains eight guided units. These are existing curriculum/runtime artefacts and must be treated as source evidence, not recreated from scratch.

| Instrument | Existing repository file | Blob SHA | Observed schema |
|---|---|---|---|
| Ukulele | `packs/syllabus.json` | `3bc7f04d1e34dcda34c2e60663c17ae12c6eeb1f` | 7.0.0 |
| Guitar | `packs/syllabus_guitar.json` | `09edfe52797667b0edebc98034b538b78c0cf316` | 7.0.5 |
| Piano | `packs/syllabus_piano.json` | `9ff8e4814690c8d237492cbdd9961617b3f9952c` | 7.0.0 |
| Bass | `packs/syllabus_bass.json` | `51c43d63e471109978b7ceb18ddcbb52a86f2e63` | 7.0.0 |
| Harmonica | `packs/syllabus_harmonica.json` | `e32f09d6f1ac4dd939b9cdbc23c56995042aca0b` | 7.0.0 |
| Harmonium | `packs/syllabus_harmonium.json` | `472d0913578c3dec23fdec107c00ee712a5c4688` | 7.0.0 |

All six files have `updatedAt: 2026-12-01`. The generic `syllabus.json` is the Ukulele syllabus: its guided-unit content is explicitly ukulele-oriented (including 4-string arpeggios, open chords and strumming).

The repository also contains instrument implementation/configuration modules:
- `src/instruments/guitar.js`
- `src/instruments/piano.js`
- `src/instruments/ukulele.js`
- `src/instruments/bass.js`
- `src/instruments/harmonica.js`
- `src/instruments/harmonium.js`
- `src/instruments/registry.js`

These are application source/configuration modules, not by themselves evidence of Product Owner-approved pedagogical profile documents.

## 2. M3.5 handoff constraints already recorded

The committed `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md` explicitly requires six instrument profiles as an input and records the following constraints:
- Harmonium: Indian orientation.
- Harmonica: initial 10-hole C diatonic.
- Bass: standard four-string.
- Instrument authenticity must be preserved.
- Eight levels remain core instrument proficiency; musical roles and genres/traditions are separate dimensions.

The committed M3.5J architect disposition further establishes independent instrument curricula, separate instrument progress/capstones, and no automatic transfer of instrument-specific proficiency.

## 3. What this audit does and does not establish

**Established:**
- Six syllabus JSON artefacts exist on main.
- Six corresponding instrument source modules exist on main.
- The generic syllabus file is the Ukulele curriculum configuration.
- M3.5J and the M3.5K handoff contain explicit profile-related design constraints.

**Not established:**
- A separate, canonical six-profile specification set (for example, profile IDs, instrument construction/tuning assumptions, technique scope, repertoire/tradition boundaries, level-specific identity and exclusions).
- Formal Product Owner approval/version history for such a six-profile specification set.
- A traceable source link from each syllabus JSON and source module to an approved profile version.
- Whether the six profile documents were created in an earlier chat/package but never committed.

A syllabus file, source module, or prior assistant summary must not be silently relabelled as a formally approved instrument profile.

## 4. Required next action

Do not ask the Product Owner to recreate six profiles yet. First search all available historical M3.5 source packages and earlier conversation handoffs for the profile artefacts referenced by the M3.5K handoff. If found, recover the exact files, inspect their provenance and approval status, then archive them to GitHub.

If no authoritative profile specifications are recoverable, prepare a new six-instrument profile specification as a controlled M3.5 work item. Derive only what is directly supported by existing syllabus/source files and explicit M3.5J decisions; label inferred or proposed content clearly and submit material scope decisions to the Product Owner. Do not promote profiles to approved or implementation-ready without approval.

## 5. Related governance sources

- `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md`
- `docs/m3.5/M3_5J_ARCHITECT_DISPOSITION.md`
- `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv`
- `GITHUB_PUBLICATION_GOVERNANCE.md`

## 6. Conclusion

The profile work is not wholly absent: the repository contains six real syllabus configurations and six instrument source modules. What remains unverified is the separate, formally approved profile-specification layer required as an input to M3.5K. The correct next step is historical artefact recovery, followed by a gap-based profile specification only if recovery fails.
