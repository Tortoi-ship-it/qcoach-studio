# Test Results

## Environment & Versions
- **Node.js:** `v18.20.4`
- **Python:** `3.11.2`
- **Chromium:** `Chrome/156.0.8078.73` (headless CDP)
- **Date (UTC):** `2026-12-07`

## Executed Commands & Exit Codes

| # | Command | Exit Code | Result |
|---|---|---|---|
| 1 | `python3 scripts/check_syntax_and_secrets.py` | `0` | **PASS** — `0` syntax errors across 4 inline `<script>` blocks in `index.html`, `sw.js`, and 67 `src/` modules; `0` secrets across 83 client files |
| 2 | `node --test tests/*.test.js` | `0` | **PASS** — `255` executed, `255` passed, `0` failed, `0` skipped (`~11.7 s`) |
| 3 | `git -C repo apply --check PATCH.diff` | `0` | **PASS** — clean unified patch against pinned baseline `045fe8533b9174953ac1f846bf8b883870218d90` |
| 4 | Headless Chromium CDP integration suite (`index.html` served locally via CDP `Fetch.fulfillRequest`, external CDNs blocked) | `0` | **PASS** — 5/5 scenarios passed (`B-01`..`B-05`), `0` runtime console errors, 5 PNG screenshots captured |

## Blocked / Not Run
- Live online Supabase OAuth/OTP round-trip and external CDN loading: **NOT RUN** (offline sandbox environment; live cloud auth and Owner UAT are separate external gates).
- Full raw stdout/stderr logs for Commands 1 and 2 are included verbatim in `RAW_TEST_LOG.txt`.
