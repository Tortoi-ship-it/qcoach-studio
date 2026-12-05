# QCoach Studio — M5.8 Security & Data Integrity Report (Gate 1)

1. **Zero Secret Exposure:** `python3 scripts/check_syntax_and_secrets.py` scanned all 74 client files (including `src/coach/longitudinal-engine.js`) with **0 secrets or hard-coded credentials** detected.
2. **Zero Network / Telemetry / Audio Capture:** Static audit in `M5.8-F02` verifies zero references to `fetch(`, `XMLHttpRequest`, `WebSocket`, `navigator.mediaDevices`, or `AudioContext` in `src/coach/longitudinal-engine.js`. Raw audio keys (`/audio|pcm|sample|buffer|wav|blob|stream/i`) are stripped defensively before fingerprinting and normalization.
3. **Strict Read-Only & Account/Instrument Isolation:**
   - Verified in `M5.8-F01` and headless Chromium smoke (`verify_m5_8_longitudinal_browser.py`) that `localStorage` is byte-identical before and after all M5.8 calls (zero writes to M3 mastery, M5 achievements, or derived keys).
   - Verified zero cross-contamination across `guest`, `acct-A`, and `acct-B` and across all 6 equal instruments (`ukulele`, `guitar`, `piano`, `bass`, `harmonica`, `harmonium`).
4. **Canonical Integrity & Fail-Closed Conflict Quarantine:**
   - Both `dimensionScores` and `metrics` are captured separately in the canonical payload prior to normalization.
   - Conflicting `attemptId` payloads quarantine ALL occurrences (`conflicting_longitudinal_payload`); cross-bag same-key conflicts (`conflicting_cross_bag_metric_values`) and alias collisions (`conflicting_metric_alias_values`) fail closed with zero silent precedence.
   - Provenance is never upgraded (`client_reported` stays `client_reported`; bare `status: 'verified'` without `authoritativeServerVerified === true` downgrades to `client_reported`).
5. **Zero Database / Backend Exposure:** Zero Supabase schema, migration, RLS, or RPC modifications.
