# QCoach Studio — M3.2.1.1 Release Manifest (`v7.3.2.1-m3.2.1.1`)

- **Release Identifier:** `7.3.2.1-m3.2.1.1`
- **Milestone:** `M3.2.1.1` (Chord Progression Duration & Repetition Integrity Corrective Release)
- **Deliverable Archive:** `qcoach_studio_v7_3_2_1_1_m3_2_1_1.zip`
- **Source Baseline Archive:** `qcoach_studio_v7_3_2_1_m3_2_1.zip` (960,396 bytes)
- **Verified Baseline SHA-256:** `a2cc26df39c315f598c7eb055a2e3c44da4369d807b475b866f85af3b3031bce`
- **Service Worker Cache:** `qcoach-studio-v7-3-2-1-m3-2-1-1`
- **Checksum Manifest Convention:** `CHECKSUMS_SHA256.txt` covers every delivered file in the archive except `CHECKSUMS_SHA256.txt` itself (relative paths `./...`, sorted lexicographically, verified via `sha256sum -c CHECKSUMS_SHA256.txt` after clean extraction into a fresh directory).

## Verification Summary
- **Automated JS Tests:** 13/13 suites, **154/154 tests PASS** (143/143 retained M3.2.1 baseline + 11/11 new M3.2.1.1 tests), all exit code `0`.
- **Pack Validation:** 6/6 instrument syllabi + 6/6 hosted song packs (216 unique songs, 194 YouTube-synced), `0` errors.
- **Syntax & Secret Scan:** 3 inline `<script>` blocks in `index.html` + `sw.js` + 33 `src/` modules (`0` syntax errors); 49 client files scanned (`0` secrets).
- **Governance:** Zero GitHub commits/pushes, zero Supabase schema/RLS/Edge Function changes, zero production publication, zero paid dependencies, zero raw audio retention/upload.
- **Prior Milestone Evidence Retained:** All M0, M1, M2, M2.3, M2.3-R1, M2.3-R1.1, M3, M3.1, M3.2, and M3.2.1 reports, raw test logs, and test suites are preserved intact.
