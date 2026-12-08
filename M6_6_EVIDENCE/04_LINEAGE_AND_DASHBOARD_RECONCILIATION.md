# Metric Lineage Matrix & Dashboard / Report Reconciliation — M6.6

## 1. End-to-End Metric Lineage (`FR-04` / `AC-05`)

| Catalogue IDs | Producer (Source Code) | Raw Store / Event | Transformation / Aggregation | Consumer / Reporting Surface | Authority Class |
|---|---|---|---|---|---|
| `M6.1-E01` | `src/core/analytics-client.js::createStagePracticeStopwatch` (invoked by `src/stage/stage-shell.js`) | `localStorage` outbox (`qcoach_m6_acct_<uid>_outbox_v1`, max 100 / 14d) → RPC `ingest_analytics_events()` → `public.analytics_events` (`practice.active_segment_completed`) | `refresh_analytics_daily_rollups()` sums `active_play_ms` + `count(distinct user_id)` with `k>=10` primary & complementary suppression | `public.get_safe_analytics_rollup_window()` (service-role only; **no live consumer deployed**) | Server-persisted aggregate (pending live activation) |
| `M6.1-E02`–`M6.1-E09` | `src/stage/stage-shell.js:140,152`, `index.html:13987,14021,14044,14417,23193`, `src/core/challenges.js:590` | Same M6.1 outbox → `ingest_analytics_events()` → `public.analytics_events` | `refresh_analytics_daily_rollups()` by `(rollup_date UTC, metric_id, instrument_id, segment_key)` + `__parent_total__` | `public.get_safe_analytics_rollup_window()` (service-role only; **no live consumer deployed**) | Server-persisted aggregate (pending live activation) |
| `M6.2-M01`–`M6.2-M12` | `src/core/achievement-store.js` & `index.html` completion handlers (M3/M5 records) | Local guest/account M5 qualifying events + hydrated `achievement_event_inbox` / `achievementConsistency` | `src/core/practice-insights.js::computePracticeRetentionInsights()` (pure read-only deterministic JS; zero writes/network) | `src/core/secondary-screens.js` (`My Progress` → `Overview` & `Practice` tabs) | Authoritative for single-learner local/account display only |
| `M6.3-F01`–`M6.3-F06` | `src/core/onboarding.js:109,995,1005` (`onboarding.started`, `instrument_confirmed`, `completed`) & `src/core/achievement-store.js:363` (`onboarding.first_practice_activated`, fail-closed 6-instrument probe) | M6.1 outbox → `public.analytics_events` | `src/core/funnel-insights.js::computeFunnelInsights()` (deterministic sort, `(user_id, client_event_id)` dedupe, strict sequential progression) | `src/core/funnel-insights.js::renderInternalFunnelSummaryHtml()` (internal-only HTML; **not mounted in learner nav**) | Pure read-only helper (**NOT** a multi-account disclosure gateway without `k>=10` server enforcement) |
| `M6.4-C01`–`M6.4-C03` | `src/core/experimentation-cohort-insights.js::createExperimentLifecycleController` + `get_or_create_experiment_assignment()` RPC | `public.experiment_assignments` + `public.analytics_events` (`experiment.exposed`) | `refresh_analytics_daily_rollups()` + `get_safe_analytics_rollup_window()` with server-derived `canonical_qcoach_reporting` scope & advisory-locked `analytics_disclosure_ledger` | `QCoach.experimentation.fetchAuthoritativeCohortReport()` → trusted server-side consumer (**not yet deployed: `G-64-05`**) | Authoritative SQL gateway (service-role only; not live) |
| `M6.4-C04` | Local dev/test caller | In-memory JS event array | `buildCohortReport()` + private non-resettable `internalLocalPreviewLedger` | Local dev/test preview only | Explicitly **`local_non_authoritative_preview`** |
| `M6.5-J01`–`M6.5-J02` | Not present in `main` (`a9fdd29`) | Not present in `main` | Blocked on AC-08 (`DEC-M65-AC08`) | None | `NOT_VERIFIED` / `NOT_IMPLEMENTED` |

---

## 2. Dashboard, Report & UI Surface Reconciliation (`FR-09` / `AC-06` / `T-05`)

### Surface A: Learner-Facing `My Progress` (`src/core/secondary-screens.js`)
| UI Tab & Displayed Field | Source Code Reference | Mapped Catalogue ID | Reconciliation Status |
|---|---|---|---|
| **Overview:** `Xd / 7d · Yd / 30d` | `secondary-screens.js:1767` | `M6.2-M03`, `M6.2-M04` | **CLEAN** — single canonical `computePracticeRetentionInsights()` path |
| **Overview:** Weekly Habit Label | `secondary-screens.js:1769` | `M6.2-M09` | **CLEAN** — identical to Practice tab |
| **Overview:** 4-Week Recurrence Label | `secondary-screens.js:1770` | `M6.2-M10` | **CLEAN** — gated by `>=2` days & `>=7d` span |
| **Overview:** Weekly Cadence Trend Label | `secondary-screens.js:1771` | `M6.2-M11` | **CLEAN** — gated by `>=14d` span & `>=2` days |
| **Overview:** Overall Lesson Progress % & Score Trend SVG | `secondary-screens.js:1757,1777` | Non-M6 (M2/M3/M5.8 curriculum & assessment progress) | **CLEAN** — distinct from M6 analytics; no fabrication |
| **Practice:** Current Streak / Best Streak | `secondary-screens.js:1830-1831` | `M6.2-M01`, `M6.2-M02` | **CLEAN** — reuses M5 consistency or identical local derivation |
| **Practice:** Last 7 / 30 Days & Total Qualifying Days | `secondary-screens.js:1832-1833` | `M6.2-M03`, `M6.2-M04`, `M6.2-M05` | **CLEAN** |
| **Practice:** Effort Points & Daily Ring (`x / 3`) | `secondary-screens.js:1834-1835` | Non-M6 (M5 gamification/proficiency state) | **RECONCILED** — learner-facing M5 motivation counters, not M6.1 telemetry |
| **Practice:** Consistency & Recurrence, 4-Week Recurrence, Weekly Cadence Trend | `secondary-screens.js:1840-1851` | `M6.2-M09`, `M6.2-M10`, `M6.2-M11` | **CLEAN** |
| **Practice:** Last 14 Days Strip & `N completed in 30d` & Recent Qualifying Practice | `secondary-screens.js:1854-1864` | `M6.2-M06`, `M6.2-M12` | **CLEAN** |

### Surface B: Internal Funnel Summary (`src/core/funnel-insights.js::renderInternalFunnelSummaryHtml`)
| Report Field | Source Code Reference | Mapped Catalogue ID | Reconciliation Status |
|---|---|---|---|
| Stage 0–3 Observed, Strict Seq., Step Conv., Drop-Off, Median Time | `funnel-insights.js:659-702` | `M6.3-F01`, `M6.3-F02`, `M6.3-F03`, `M6.3-F05` | **SUPPORTED_WITH_LIMITATIONS** — internal only; `minCohortSize` defaults to `1` (must not be used for multi-user external release without `k>=10` server gate) |
| Overall Activation %, Incomplete Journey Counters, Exclusions | `funnel-insights.js:704-710` | `M6.3-F04`, `M6.3-F01` | **CLEAN** — transparently reports missing prior stages, out-of-order, duplicates, and guest exclusions |
| Section 2: Subscription-Intent & Paid Conversion Funnel | `funnel-insights.js:713-719` | `M6.6-U01` | **CLEAN** — explicitly renders `Unsupported Taxonomy Gap` with non-misrepresentation notice |

### Surface C: Cohort & Experiment Reports (`src/core/experimentation-cohort-insights.js` & SQL Gateway)
| Report Field | Source Code Reference | Mapped Catalogue ID | Reconciliation Status |
|---|---|---|---|
| `fetchAuthoritativeCohortReport()` → `get_safe_analytics_rollup_window()` | `experimentation-cohort-insights.js:937-990`; `20261207120000_m6_4...sql:971-1196` | `M6.4-C01`, `M6.4-C02`, `M6.4-C03` | **AUTHORITATIVE (NOT YET ACTIVATED)** — server-derived scope, `k>=10` + complementary suppression, advisory-locked ledger; requires trusted server consumer (`G-64-05`) |
| `buildCohortReport()` | `experimentation-cohort-insights.js:659-920` | `M6.4-C04` | **NON-AUTHORITATIVE PREVIEW** — clearly labelled `local_non_authoritative_preview` |

---

## 3. Flagged Discrepancies & Claims Exceeding Evidence

1. **FLAG-01 (`src/core/account-deletion.js:40`) — Inaccurate table name & privacy claim:** Lists `analytics_consents` (actual table is `public.account_analytics_preferences`), describes `analytics_daily_rollups (k>=10)` as *"irreversibly anonymised"* (contravening M6.4 R4's rule that `k=10` is a disclosure control, not anonymisation or differential privacy), and omits `experiment_assignments` (`ON DELETE CASCADE`) and `analytics_governance_audit_log.actor_user_id` (`ON DELETE SET NULL`). **Action:** Proposed non-production documentation/code correction tracked in `DEC-M66-02` (`G-66-01`); not unilaterally modified in M6.6.
2. **FLAG-02 (`supabase/migrations/20261206120000_m6_1_analytics_foundation.sql:94`) — Stale SQL comment:** Section 3 comment reads `IRREVERSIBLY ANONYMISED DAILY ROLLUPS`. **Action:** Historical migration preserved untouched; superseded in documentation by M6.4 R4 privacy qualification (`k=10` is disclosure control, not anonymisation or DP).
3. **FLAG-03 (`src/core/funnel-insights.js:282,292-294`) — Default `minCohortSize=1`:** Safe for internal single-account or test debugging, but could expose small cohorts if ever wired to a multi-user report without passing `minCohortSize >= 10` or routing through the M6.4 SQL gateway. **Action:** Documented as a governance constraint; no multi-user funnel UI exists.
4. **FLAG-04 (`PROJECT_MANIFEST.md`, `ROADMAP.md`, `SESSION_HANDOFF.md`, `README.md`) — Stale HEAD & M6.5 status:** Cite `e65565f` instead of `a9fdd29` and predate M6.5-A/B review and M6.6 consolidation. **Action:** Proposed updates included in `proposed_repo_docs/` for Product Owner review.
