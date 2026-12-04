# M5.6 Virtual Coach Foundation — Evidence Schema (`schemaVersion: 1`)

## Envelope Fields
- `schemaVersion`: `1`
- `evidenceId`: deterministic local ID (`ev_<inst>:<activity>:<metric>:<record>`)
- `source`: `{ module: "assessment|practice|activity|history", recordId: string|null }`
- `instrumentId`: `"ukulele|guitar|piano|bass|harmonica|harmonium"`
- `activityId`: string
- `metricId`: instrument-supported metric ID mapped from `src/core/assessment-contracts.js`
- `value`: normalized ratio `0..1` (or `null` when unassessable)
- `unit`: `"normalized_ratio"` or `null`
- `evidenceClass`: `"audio_independent|audio_guided|non_audio_task|self_check|unassessable"`
- `status`: `"verified|observed|client_reported|heuristic|unassessable"`
- `confidence`: `"high|medium|low|unassessable"`
- `capturedAt`: ISO-8601 string or `null`
- `limitations`: frozen array of explicit limitation strings

## Provenance & Invalid-Case Rules
- `server_verified` (or `status: 'verified'` with `authoritativeServerVerified: true`) maps to `verified`.
- `client_reported` always stays `client_reported` (never upgraded). Bare `status: 'verified'` without authoritative flag is downgraded to `client_reported`.
- Missing/malformed numeric values, stale records (>7 days default), instrument mismatches, unsupported metrics, or `unassessable` evidence classes are downgraded to `status: 'unassessable'`, `confidence: 'unassessable'`.
- Raw audio keys (`audio`, `pcm`, `sample`, `buffer`, `wav`, `blob`, `stream`) are explicitly stripped and never persisted.
