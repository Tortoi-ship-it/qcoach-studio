# QCoach Studio — M5 Remediation v1.4 Release Manifest (`7.5.5-m5`)

- **Candidate Release:** `7.5.5-m5` (M5 Remediation v1.4 Candidate)
- **Milestone:** `M5 — Gamification and Motivation`
- **Submission Status:** Remediation candidate submitted for independent review (NOT accepted, NOT published, no GitHub or production actions taken)
- **Prior Candidate Baseline (Not Accepted):** `7.5.4-m5` (`6eb8cf3a9551ca042ef9450165a2b79ab2c4929455c16d3973f5b842027dfe7c`)
- **Accepted M4 Reference Baseline:** `7.4.1-m4` (`8454e334c39c4e463d5a91c8177e464fa1dc889afd65b9ea2d280f181f419c60`)
- **Candidate Archive Filename:** `QCoach_Studio_v7.5.5_M5_Remediation_Candidate.zip`
- **Candidate Archive SHA-256:** Computed after final archive packaging and recorded in the delivery response.
- **Total Files in Candidate Archive:** `202`
- **Internal Checksum Manifest (`CHECKSUMS_SHA256.txt`):** `201` entries (every delivered file except `CHECKSUMS_SHA256.txt` itself)
- **File Delta vs `7.5.4-m5`:** `1` added, `24` modified, `0` removed
- **Service Worker Cache Version:** `qcoach-studio-v7-5-5-m5`
- **Database / Supabase Migration Included:** Yes — additive, source-only (`supabase/migrations/20261202120000_m5_achievements_and_motivation.sql`; NOT applied to production)
- **New Paid Dependencies:** None (`0`)
- **Automated Verification Summary:** Pack validator PASS (`0` errors), syntax/secret scan PASS (`3` inline scripts + `sw.js` + `38` `src/` modules, `54` client files scanned, `0` secrets), `24/24` JS test suites PASS (`17` M0–M4 regression suites + `7` M5 suites). Live PostgreSQL pgTAP (55 assertions) and real browser/device UAT not run in sandbox.
