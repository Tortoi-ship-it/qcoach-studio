# M3.3C.1-R1 — Known Limitations & Scope Boundaries

## 1. Unexecuted Verification Layers (NOT RUN)

1. **Physical-Device Microphone & Instrument UAT (T0):** Real-world acoustic pitch/chord/rhythm capture on physical devices (Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium) was not run in this sandbox environment.
2. **Chromium / Headless Browser E2E:** No live browser UI/DOM or Web Audio end-to-end suite was executed; verification is limited to Node.js (`v18.20.4`) unit/integration tests and Python (`3.11.2`) static pack/syntax/artwork validators.
3. **PostgreSQL / Supabase / pgTAP:** No database schema, migration, RPC, or RLS tests were executed because M3.3C.1-R1 makes zero database or backend changes.

---

## 2. Production Consumer Integration Disclosure

- `resolveAdaptivePoolPolicy()` in `src/core/assessment-contracts.js` (`policyVersion: 'm3.3c.1-r1-v4'`) enforces both R1 (`requested_task_type_mismatch` prior to anchor selection/locking) and R2 (`difficulty_metadata_missing` / `difficulty_metadata_invalid` fail-closed without caller `diffBand` fallback) at the contract resolver boundary.
- Any downstream runtime caller that invokes `resolveAdaptivePoolPolicy()` with candidates lacking `difficultyBand`, `unit`, and `level` will now receive fail-closed rejection (`difficulty_metadata_missing`) rather than silent fallback to caller `diffBand`. Callers requesting `'chord_progression'` with single-chord `chord_and_rhythm` candidates will now receive `requested_task_type_mismatch`.
- No new UI surfaces, production feature flags, or remote telemetry endpoints were introduced or activated by this correction.

---

## 3. Governance & Release Limitations

- **No GitHub Commit or Deployment:** All 24 cumulative files are delivered exclusively inside `source_changes/` of this return archive; no branch push, PR, or production deployment occurred.
- **No Acceptance Claim:** This package provides engineering evidence for Architect and Product Owner review; formal acceptance remains solely with the Architect and Product Owner.
