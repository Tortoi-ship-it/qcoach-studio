# D7 — Evidence and Mastery Qualification Policy (W1.2-SBA R7)

**Status:** LOCAL IMPLEMENTATION AUTHORISED (R2) — NOT AUTHORISED FOR HOSTED APPLICATION  
**Supersedes:** R4/R3 `D7_EVIDENCE_AND_MASTERY_POLICY.md` (updated to R5 governance status; preserves `DEC-R11-01` controlling policy verbatim)

## 1. Controlling R11 Mastery Policy (`R3-01`, `POL-01`–`POL-05`)

Grounded verbatim in `DEVELOPMENT_PLAN.md:290`, `docs/wave-1/PRODUCT_OWNER_DECISION_DEC_R11_01_SERVER_BACKED_ATTESTATION.md:14–20`, and `src/core/assessment-engine.js:44,421–548` at verified HEAD `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`:
- **Mastery Confirmation:** Requires **two qualifying independent demonstrations in separate server practice sessions** (`distinct_session_demo_count >= 2`). There is **no** 3-day minimum elapsed gap between Demo 1 and Demo 2. Unrelated M5 trend-analysis thresholds are never imported into SBA mastery (`POL-05`).
- **Retention Checkpoint:** Exactly **7 elapsed UTC days** (`second_demo_received_at + interval '7 days'`) after Demo 2, evaluated strictly against server UTC `now()` (`POL-04`).
- **Separate-Session Boundary (`DEC-SBA-02`):** Proposed default is a new `practice_session_bucket_id` when `>= 30` minutes idle since the user's prior attempt OR on a distinct UTC calendar day (serialized per user via Level 1 lock `sba_user_bucket:<uid>`, `R3-03`).

## 2. Epistemic Classification & Trust Limitations

- **`client_claimed`:** `claimedScore`, `claimedConfidence`, `claimedMusicalOutcome`, `assistanceUsed`, `interrupted`, `interruptionReasons`, `metricsSummary`, `clientDurationMs`, `clientReportedAt`.
- **`server_derived`:** `user_id` (from verified JWT `auth.getUser()`), `received_at` (`now()`), `practice_session_bucket_id`, `trust_level = 'server_attested'`, `score_origin = 'client_calculated'`, `server_rule_passed`, `qualifies_for_mastery`, `disqualification_reasons`, `mastery_state`, `retention_eligible_at`.
- **`server_bound`:** Task, rubric, pass score, min confidence, evidence class allowed, bundle/competencies, and min duration snapshotted from `public.assessment_task_catalog`.
- **`server_validated`:** `challengeNonce` (64-hex -> 32B -> SHA-256), DB-computed canonical `payload_sha256`, `idempotencyKey`, 8 KB cap, complete top-level JSONB allowlist, session `status`/`expires_at`.
- **Assistance & Duration Trust Limitations:** `assistanceUsed: false` and `interrupted: false` are client claims, not tamper-proof proof of unassisted performance. `clientDurationMs` is a weak abuse signal only (`DURATION_BELOW_MINIMUM_SIGNAL`), never proof of human performance.

## 3. Normative Qualification Algorithm (`CHK-01`–`CHK-14`, Strictly Ordered, Fail-Closed)

| ID | Seq | Field / Input | Provenance | Exact Predicate & Boundary | Fail Outcome | Code | Recorded? | Mastery? |
|---|---|---|---|---|---|---|---|---|
| **CHK-01** | 1 | Verified JWT `p_actor_user_id`, session `user_id` | `server_derived` | Non-null verified user AND `session.user_id = p_actor_user_id` | Reject (`401`/`404`) | `UNAUTHORIZED` / `SESSION_NOT_FOUND` | No | No |
| **CHK-02** | 2 | Payload bytes & complete top-level allowlist | `server_validated` | `<= 8192` B; ONLY the 15 allowlisted top-level keys; strict `assistanceUsed` & `metricsSummary` allowlists | Reject (`400`/`403`/`413`) | `PAYLOAD_TOO_LARGE` / `FORBIDDEN_OR_UNKNOWN_FIELD` | No | No |
| **CHK-03** | 3 | `idempotencyKey` & DB-computed `payload_sha256` | `server_validated` | Checked immediately after Level 1+2 locks (BEFORE `consumed`): same key + same DB canonical digest + same session -> replay (`200`); mismatch -> conflict (`409`) | Replay or `409` | `IDEMPOTENCY_CONFLICT` | No duplicate | No double count |
| **CHK-04** | 4 | `session.status`, `session.expires_at` | `server_validated` | `status = 'issued'` AND `expires_at > now()` (no rolled-back status update) | Reject (`409`/`410`) | `SESSION_ALREADY_CONSUMED` / `SESSION_EXPIRED` | No | No |
| **CHK-05** | 5 | 64-hex `challengeNonce` -> `SHA-256(32B)` | `server_validated` | Exact 32-byte match against `v_session.nonce_hash` | Reject (`403`) | `INVALID_NONCE` | No | No |
| **CHK-06** | 6 | `instrumentId`, `taskId`, `rubricId`, `rubricVersion` | `server_bound` | Exact equality with session-bound values | Reject (`400`) | `SESSION_BINDING_MISMATCH` | No | No |
| **CHK-07** | 7 | Live catalog `status`, `sba_enabled` | `server_bound` | Catalog row exists with `status = 'active'` AND `sba_enabled = true` | Reject (`409`) | `TASK_DISABLED_OR_RETIRED` | No | No |
| **CHK-08** | 8 | `claimedScore`, `claimedConfidence` | `client_claimed` vs `server_bound` | Domain: int `0..100`, valid confidence enum. Rule: `claimedScore >= bound_pass_score` AND confidence meets `bound_min_confidence` -> `server_rule_passed` | Malformed -> Reject (`400`); below rule -> Record non-qualifying | `SCORE_BELOW_THRESHOLD` / `CONFIDENCE_BELOW_MINIMUM` | Valid domain only | Only if `server_rule_passed = true` |
| **CHK-09** | 9 | `evidenceClass`, `effectiveMode` | `client_claimed` vs `server_bound` | `evidenceClass = bound_evidence_class_allowed = 'audio_independent'` AND `effectiveMode = 'independent'` AND `requested_mode = 'independent'` | Record non-qualifying (`non_audio_task` excluded per `DEC-M3-05`) | `EVIDENCE_CLASS_MISMATCH` / `NON_AUDIO_OR_NON_INDEPENDENT_CLASS` / `GUIDED_MODE_EXCLUDED` | Yes | No |
| **CHK-10** | 10 | `interrupted`, `assistanceUsed` | `client_claimed` | `interrupted = false` AND zero prohibited assistance flags (`metronome` permitted) | Record non-qualifying | `ATTEMPT_INTERRUPTED` / `PROHIBITED_ASSISTANCE_CLAIMED` | Yes | No |
| **CHK-11** | 11 | `clientDurationMs` (optional) | `client_claimed` | Weak abuse signal: if provided, `>= bound_min_duration_ms` (default 3000 ms) | Record non-qualifying | `DURATION_BELOW_MINIMUM_SIGNAL` | Yes | No |
| **CHK-12** | 12 | `practice_session_bucket_id` | `server_derived` | Assigned under Level 1 per-user lock: new bucket if `>= 30 min` idle OR distinct UTC day (`DEC-SBA-02`). Two qualifying demos in **distinct** buckets confirm mastery (no 3-day gap). | Same bucket -> `distinct_session_demo_count` unchanged | Projection rule | Yes | 1st demo per bucket |
| **CHK-13** | 13 | `second_demo_received_at + interval '7 days'` | `server_derived` | Exact 7 elapsed UTC days after Demo 2 establishes retention checkpoint (`now() >= retention_eligible_at`). | Before 7d -> `mastery_confirmed`; at/after -> `retention_pending` | Projection rule | Yes | Governs `retention_confirmed`/`needs_review` |
| **CHK-14** | 14 | `assessment_evidence_supersessions` | `server_derived` | Projection excludes every ledger row present in `superseded_ledger_id`. | Superseded row excluded on atomic recompute | Supersession reason code | Immutable row retained | Excluded |

> **DEC-SBA-02 Option B Update (2026-12-30, PO Approved):** A new server practice-session bucket is created **only** when the server UTC calendar date changes. Same-day idle gaps (including 30+ minutes) share the same bucket. The earlier R7 proposal of `>= 30 minutes idle OR distinct UTC calendar day` is superseded.
