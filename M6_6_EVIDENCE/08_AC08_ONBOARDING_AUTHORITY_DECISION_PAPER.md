# AC-08 Decision Paper: Authoritative Server-Owned Onboarding Completion Source
**Decision ID:** `DEC-M65-AC08`  
**Approval Status:** **`REQUIRES_PRODUCT_OWNER_APPROVAL`** *(Developer recommendation only; zero tables, columns, events, or migrations have been created in M6.6.)*  
**Fail-Closed Invariant (`FR-14` / `AC-13`):** Until an authoritative server-owned onboarding completion source is approved, implemented, and tested, the M6.5 journey eligibility evaluator **MUST remain fail-closed** (missing/unknown onboarding evidence is never treated as completed).

---

## 1. Source Audit: Why Current Repository Artifacts Cannot Serve as AC-08 Authority

Direct inspection of `Tortoi-ship-it/qcoach-studio` (`main` @ `a9fdd2960f69346187395291f961fddf75348783`) confirms **no authoritative server-owned onboarding completion source currently exists**:

| Existing Artifact | Source Location | Why Insufficient for AC-08 |
|---|---|---|
| Browser `localStorage` onboarding record (`qcoach_u_<uid>_qcoach_onboarding_state_v2`) | `src/core/onboarding.js:202-207,541-610` | Client-only, device-local, trivially editable in DevTools, lost on browser clear, not readable server-side. |
| `public.profiles.learning_state` JSONB (`activeInstrument`, `instrumentPreferenceConfirmed`, `instrumentPreferenceConfirmedAt`) | `supabase/schema.sql:16-32,192-195`; `20261201094402_m0_...sql:32-34`; `src/core/onboarding.js:887-924` | **Client-writable under RLS:** Policy `"Users update own profile"` allows `authenticated` to directly `UPDATE public.profiles` with arbitrary `learning_state` JSONB. Any caller can forge `instrumentPreferenceConfirmed: true` directly via PostgREST without completing onboarding. Furthermore, `instrumentPreferenceConfirmed` is also set by Settings switches (`source: 'settings'`) and legacy inference (`LEGACY_CONFIRMED`), not exclusively onboarding completion. |
| `public.instrument_learning_states`, `public.drill_scorecards`, `public.song_progress` | `supabase/schema.sql:34-65`; `20261201180000_m2_...sql:87-120` | All directly `INSERT`/`UPDATE`-writable by `authenticated` under RLS; represent learning activity rather than onboarding completion (and miss learners who completed onboarding before their first drill/song). |
| `public.analytics_events` (`onboarding.completed`) | `src/core/onboarding.js:1005`; `20261206120000_m6_1_analytics_foundation.sql:54,67` | Explicitly `trust_class = 'client_reported'`, gated by optional `analytics_consent = true`, purged unconditionally on consent withdrawal (`C-01`), and deleted after 180 days (`Class R1`). Using it would break opted-out users and conflate analytics telemetry with authoritative product state. |
| Auth / Email / Google sign-in possession | `supabase/schema.sql:17` | Authentication proves identity creation, never onboarding completion (explicitly rejected by `OPEN_GATES_AND_DECISIONS.md` §B). |

---

## 2. Evaluation of Feasible Options

### Option 1: Reuse `public.profiles.learning_state` (or add a column on `public.profiles` without changing writer boundary)
- **Source of truth:** `public.profiles.learning_state` (existing JSONB).
- **Assessment:** **REJECTED (Unsafe as-is).** Because `"Users update own profile"` grants `authenticated` direct `UPDATE` on `public.profiles`, `learning_state` cannot be trusted as server-owned unless a trigger blocks client mutation of onboarding keys — and mixing server-owned immutable/versioned audit fields inside a client-patched JSONB blob (`buildProfileLearningStatePatch` overwrites keys from client state) creates high risk of accidental clobbering, race conditions, and bypass bugs.

### Option 2: Derive Onboarding Completion from Existing Server-Owned Prerequisites
- **Source of truth:** Composite query across existing server tables (`profiles`, `instrument_learning_states`, `drill_scorecards`, `song_progress`, `achievement_event_inbox`).
- **Assessment:** **REJECTED (No adequate server-owned prerequisites exist).**
  - Every existing learning table (`profiles`, `instrument_learning_states`, `drill_scorecards`, `song_progress`) is directly client-writable under `authenticated` RLS.
  - Even `achievement_event_inbox` (M5) only records *practice/achievement* events, NOT onboarding completion — so a user who completes onboarding and has not yet practiced (the exact cohort M6.5 needs to evaluate for post-onboarding activation!) would appear un-onboarded, while a user who skipped onboarding and played a drill would appear onboarded.
  - Not transactionally atomic across tables; no completion version or policy version.

### Option 3 (RECOMMENDED — `REQUIRES_PRODUCT_OWNER_APPROVAL`): Dedicated Server-Owned Table + `SECURITY DEFINER` RPC Writer
Introduce a small, purpose-built, server-owned table `public.account_onboarding_status` (one row per `user_id` referencing `public.profiles(id) ON DELETE CASCADE`) with **zero direct `INSERT`/`UPDATE`/`DELETE` grants** for `anon` or `authenticated`, written **exclusively** through a validated `SECURITY DEFINER` RPC (`public.complete_account_onboarding(...)`) and an explicit reset/re-onboarding RPC (`public.reset_account_onboarding(...)`) when authorised.

---

## 3. Detailed Specification for Recommended Option 3 (Pending PO Approval)

| Required Field (`FR-13` / `OPEN_GATES_AND_DECISIONS.md`) | Specification |
|---|---|
| **Source of truth** | New server-owned table `public.account_onboarding_status (user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE, onboarding_version int NOT NULL, policy_version text NOT NULL, status text NOT NULL CHECK (status IN ('completed','reset')), selected_instrument text NOT NULL CHECK (selected_instrument IN ('ukulele','guitar','piano','bass','harmonica','harmonium')), optional_goal text, completed_at timestamptz NOT NULL, reset_at timestamptz, completion_source text NOT NULL CHECK (completion_source IN ('onboarding_rpc','legacy_backfill')), updated_at timestamptz NOT NULL DEFAULT now())`. |
| **Completion definition & required steps** | An authenticated account has `status = 'completed'` for the active `onboarding_version` (e.g., `1`) after explicitly confirming a valid instrument (`1 of 6`) through the onboarding flow (and satisfying any PO-mandated 18+ / policy acceptance step at the time of implementation). |
| **Authoritative writer & privilege boundary** | `REVOKE INSERT, UPDATE, DELETE ON public.account_onboarding_status FROM public, anon, authenticated;` `GRANT SELECT ON public.account_onboarding_status TO authenticated;` (with RLS `using ((select auth.uid()) = user_id)`). Writes occur **strictly** inside `SECURITY DEFINER` RPC `public.complete_account_onboarding(p_instrument_id text, p_onboarding_version int, p_policy_version text, p_optional_goal text default null)` which derives `v_uid := auth.uid()`, validates inputs against canonical allow-lists, stamps server `now()`, and refuses `anon` or mismatched callers. |
| **Transaction & consistency model** | Single PostgreSQL transaction with row-level `INSERT ... ON CONFLICT (user_id) DO UPDATE` guarded by idempotency check (if already `status = 'completed'` at the same `onboarding_version`, preserve original `completed_at` and return idempotent `already_completed: true`). |
| **Account / profile scoping** | Strictly 1:1 with `public.profiles(id)` (`user_id = auth.uid()`). Zero guest rows (guests remain 100% browser-local). If multi-profile Family plans are introduced in M7.0+, extend PK to `(user_id, profile_id)` via separate migration. |
| **Idempotency, retries & concurrency** | Safe under concurrent retries/double-clicks: `ON CONFLICT (user_id)` with `pg_advisory_xact_lock` or atomic conditional upsert ensures original `completed_at` is never overwritten on duplicate submissions. |
| **Reset, reversal & re-onboarding** | If a learner reopens onboarding (`reopenOnboarding()`), either: (a) preserve `completed_at` as immutable historical first-completion while updating `selected_instrument`, OR (b) transition `status = 'reset'` with `reset_at = now()` via dedicated `reset_account_onboarding()` RPC and log an audit entry. **Unresolved PO choice** (see Section 4). |
| **Migration, backfill & legacy accounts** | **Zero silent guessing.** Legacy signed-in accounts created before migration have no row in `account_onboarding_status`, so M6.5 eligibility **fails closed** by default for them unless PO approves a bounded, auditable one-time backfill rule (e.g., tagging accounts with `profiles.learning_state->>'instrumentPreferenceConfirmed' = 'true'` as `completion_source = 'legacy_backfill'`, explicitly distinguishable from `onboarding_rpc`). |
| **Privacy, retention, deletion & audit** | Core product state (not optional analytics telemetry) — independent of `analytics_consent` withdrawal so opted-out learners don't lose onboarding state. `ON DELETE CASCADE` on `public.profiles(id)` ensures complete erasure on account deletion. Contains zero PII (only `user_id` FK, instrument enum, optional goal enum, version, and UTC timestamps). |
| **Threat model & negative tests** | Threats mitigated: (1) Direct PostgREST `INSERT/UPDATE/DELETE` by `authenticated`/`anon` → denied by `REVOKE` + RLS; (2) Cross-account write (`user B` completing for `user A`) → impossible because RPC derives `auth.uid()` internally; (3) Forged client Boolean or client analytics event → ignored by M6.5 eligibility evaluator, which reads strictly from `account_onboarding_status`; (4) Forged `completed_at` timestamp → ignored because server stamps `now()`. |
| **Test plan & operational dependencies** | Requires: (1) pgTAP suite testing direct DML denial, cross-user isolation, idempotency, invalid instrument rejection, `ON DELETE CASCADE`; (2) Node unit tests for `onboarding.js` RPC integration and M6.5 fail-closed eligibility; (3) Separate explicit PO authorisation before live Supabase migration (`G-64-06` pattern). |
| **Implementation effort & risk** | **Low-Medium effort** (~1 additive SQL migration, ~15 pgTAP assertions, small client call in `onboarding.js::completeOnboarding()`). **Low risk** — strictly additive, zero changes to existing `profiles` RLS or M6.1–M6.4 analytics tables; cleanly reversible via operational rollback SQL. |

---

## 4. Unresolved Product Owner Choices Required Before Implementation

1. **Approve Option 3 (`account_onboarding_status` + `SECURITY DEFINER` RPC)?** *(Yes / No / Defer)*
2. **Legacy accounts backfill rule:** Keep pre-migration accounts fail-closed (no backfill) OR run an audited backfill tagged `completion_source = 'legacy_backfill'` for accounts with existing `instrumentPreferenceConfirmed = true`?
3. **Re-onboarding semantics:** When a user reopens onboarding to switch instruments, should `completed_at` remain immutable (first-ever onboarding stays completed) or transition to `status = 'reset'` until re-completed?
4. **Scope of required onboarding steps:** Is explicit instrument confirmation (`1 of 6`) sufficient for `onboarding_version = 1`, or must 18+ age declaration / policy acceptance also be verified server-side inside the same RPC?
