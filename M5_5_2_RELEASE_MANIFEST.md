# QCoach Studio — M5.5.2 Release Manifest

| Field | Value |
|---|---|
| Project | QCoach Studio |
| Milestone | **M5.5.2 — Universal Stage & Activity Architecture** |
| Candidate Version | `7.5.5-m5.5.2` |
| Application Compatibility Version | `7.5.5-m5` (`milestone: 'M5'`) |
| Design System Foundation | `M5.5.1` (`7.5.5-m5.5.1-r1.1`) |
| Service Worker Cache Key | `qcoach-studio-v7-5-5-m5-5-2` |
| Source Baseline Archive | `QCoach_Studio_v7.5.5_M5.5.1_R1_1_Design_System_Foundation.zip` |
| Source Baseline SHA-256 | `236d012ab9f8b5ef42d5949427f734f8ea52f336ec866d33f2f399ae1127fb63` |
| Publication Status | **NOT AUTHORISED** (Architect Review Candidate) |
| Node.js / Python Used | Node `v18.20.4` / Python `3.11.2` |
| Test Suites | 27/27 test files passing (26 inherited + 1 new M5.5.2 suite) |
| Supabase Schema / Migration Changes | None (`0` files changed under `supabase/`) |
| New External / Paid Dependencies | None (`0`) |

## Verification Commands

```bash
python3 scripts/validate_and_build_packs.py --check
python3 scripts/check_syntax_and_secrets.py
node --test tests/m5_5_1_r1_corrective_regression.test.js
node --test tests/m5_5_2_universal_stage_architecture.test.js
node --test tests/*.test.js
sha256sum -c CHECKSUMS_SHA256.txt
```

## Owner-Only Manual Upload Notice (After Architect Acceptance Only)

Publication is **NOT AUTHORISED** by this delivery. Do not upload to GitHub Pages until independent architect review accepts this candidate ZIP and the owner explicitly approves release.
