# QCoach Studio — M3.2.1.2 Release Manifest (`v7.3.2.2-m3.2.1.2`)

- **Release Identifier:** `7.3.2.2-m3.2.1.2`
- **Milestone:** `M3.2.1.2` (Live Chord Classification & Progression Integration Corrective Release)
- **Deliverable Archive:** `qcoach_studio_v7_3_2_1_2_m3_2_1_2.zip`
- **Source Baseline Archive:** `qcoach_studio_v7_3_2_1_1_m3_2_1_1.zip` (990,637 bytes)
- **Verified Baseline SHA-256:** `12ef5a9f2b85bc677017ec0a46173018c58cdbd19bb1680a5eec757b1c95b3bd`
- **Service Worker Cache:** `qcoach-studio-v7-3-2-2-m3-2-1-2`
- **Checksum Manifest Convention:** `CHECKSUMS_SHA256.txt` covers every delivered file in the archive except `CHECKSUMS_SHA256.txt` itself (relative paths `./...`, lexicographically sorted, verified via `sha256sum -c CHECKSUMS_SHA256.txt` after clean extraction into a fresh directory).

## Verification Summary
- **Automated JS Tests:** 14/14 suites, **162/162 tests PASS** (154/154 retained M3.2.1.1 baseline + 8/8 new M3.2.1.2 tests), all exit code `0`.
- **Pack Validation:** 6/6 instrument syllabi + 6/6 song packs (216 unique songs, 194 YouTube-synced), `0` errors.
- **Syntax & Secret Scan:** 3 inline `<script>` blocks in `index.html` + `sw.js` + 33 `src/` modules (`0` syntax errors); 49 client files scanned (`0` secrets).
- **Governance & Status:** Zero GitHub commits/pushes, zero Supabase schema/RLS/migration/Edge Function changes, zero production publication, zero paid dependencies, zero raw audio retention/upload. Submitted for independent review; not self-certified as accepted or publish-ready.
- **Historical Evidence Retained:** All M0, M1, M2, M2.3, M2.3-R1, M2.3-R1.1, M3, M3.1, M3.2, M3.2.1, and M3.2.1.1 reports, raw logs, and test suites are preserved intact.
