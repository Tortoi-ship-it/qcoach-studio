# QCoach Studio — M2 Architecture & Data Contracts (`v7.2.0-m2`)

**Milestone:** M2 — User Experience, Onboarding and Subscriptions  
**Baseline:** `qcoach_studio_v7_1_0_m1_final.zip` (SHA-256: `295ea537bd6c12a69b70d075bb921859391569f2b2d53407d5b0a9de7dc0b5f4`)  
**Architecture Style:** Zero-build, modular browser/PWA JavaScript (`./src/...`), Node.js testable, relative asset paths for GitHub Pages and offline use.

---

## 1. Module Inventory (26 Client Modules)

M2 adds 6 focused core modules under `src/core/` while preserving all 20 M1 modules and all 6 equal-priority instrument modules (`ukulele`, `guitar`, `piano`, `bass`, `harmonica`, `harmonium`):

| Module | Work Package | Responsibility |
|---|---|---|
| `src/core/onboarding.js` | WP A | Versioned, resumable, dismissible guest-first onboarding across all 6 instruments with storage-unavailable fallback. |
| `src/core/dashboard.js` | WP B | Home dashboard view-model builder and deterministic next-recommended-action engine. |
| `src/core/progress-migration.js` | WP C | Explicit allowlist, versioned guest snapshot capture, 6-instrument idempotent conflict merge, retry & decline semantics, and account isolation. |
| `src/core/plan-catalogue.js` | WP D | Versioned plan catalogue (integer minor units; `free` active/visible, `pro` disabled/unconfigured placeholder). |
| `src/core/entitlements.js` | WP E | Server-authoritative, default-deny, volatile-memory entitlement resolver (never reads `localStorage`, URL params, or client `isPro` flags). |
| `src/core/billing-boundary.js` | WP F | Provider-neutral 4-method billing interface + disabled mock adapter that cannot charge or grant entitlements. |

---

## 2. Work Package A — Guest-First Onboarding Contract

- **Storage key:** `qcoach_onboarding_state_v2` (degrades cleanly to volatile memory if `localStorage` throws).
- **Schema (`schemaVersion: 1`):**
  ```json
  {
    "schemaVersion": 1,
    "completed": false,
    "dismissed": false,
    "selectedInstrument": "ukulele | guitar | piano | bass | harmonica | harmonium | null",
    "optionalGoal": "basics | songs | placement | null",
    "optionalExperience": "new | returning | experienced | null",
    "competencyClaim": "self_reported_preference_only",
    "updatedAt": "ISO-8601 | null"
  }
  ```
- **Rules:**
  - Returning guests with `qcoach_active_instrument_v1` set or signed-in users are never forced through onboarding.
  - Zero mandatory registration; zero personal data fields (no DOB, location, contacts, etc.).
  - Optional focus/experience inputs are strictly self-reported UI preferences, never verified competency claims.
  - Escape key and explicit **Continue as Guest (Skip)** button dismiss safely without trapping the user.

---

## 3. Work Package B — Home Dashboard & Deterministic Next-Action Rules

`QCoach.dashboard.computeNextRecommendedAction()` applies a transparent, deterministic rule chain (explicitly non-AI, non-adaptive):

1. **`resume_interrupted`**: If scoped `last_activity_v1` exists for the active instrument, is not `completed`, and still resolves in the syllabus or songbook → resume it.
2. **`new_learner_start` / `new_learner_song_start` / `new_learner_placement`**: If zero scorecards exist for the active instrument → honor optional onboarding goal (`songs` → starter song, `placement` → Learn path jump-ahead checks, default → first guided drill in Unit 0 / earliest unit).
3. **`next_syllabus_activity`**: Walk `syllabus.guidedUnits` in ascending unit order and pick the first drill where `scorecards[id].passed !== true`.
4. **`syllabus_complete_song_practice`**: When all 48 guided drills are passed → recommend song practice in the Songbook.
5. **`syllabus_unavailable_fallback`**: If syllabus data is unavailable → direct safely to Stage/Tuner.

---

## 4. Work Package C — Guest-to-Account Migration Allowlist & Conflict Rules

### 4.1 Exact Transferable Key Allowlist
- **Account-scoped keys:**
  - `qcoach_acct_guest_streak_count`, `qcoach_acct_guest_streak_last_date`
  - `qcoach_active_instrument_v1`, `qcoach_skill_level`, `qcoach_group_setlist_v1`
- **Per-instrument keys (collected across ALL 6 instruments via `qcoach_u_guest_<inst>_*`):**
  - `drill_scorecards_v2`, `drill_scores_v4`, `proficiency_v6`, `chord_history_v1`, `today_date_v1`, `today_lessons_v1`, `chord_rush_best_v1`, `last_activity_v1`, `song_progress_v1`, and `daily_plan_<YYYY-MM-DD>`.
- **Explicitly excluded (never copied):**
  - `qcoach_cached_cloud_user_v1`, `qcoach_cached_cloud_role_v1`, `qcoach_supabase_config_v1`, `qcoach_sb_url`, `qcoach_sb_anon`, `qcoach_yt_api_key`, `qcoach_yt_caption_worker_url_v1`, `qcoach_onboarding_state_v2`, and any `qcoach_u_<other_uid>_*` / `qcoach_acct_<other_uid>_*`.

### 4.2 Deterministic, Idempotent Conflict Rules
| Record Type | Merge Rule |
|---|---|
| `drill_scorecards_v2` | If destination is `server_verified`, preserve untouched. Never promote `client_reported` to `server_verified`. Otherwise `Math.max` for scores & `attempt_count` (no double-counting), logical OR for `passed`, earliest `first_attempted_at`/`passed_at`, latest `updated_at`. |
| `song_progress_v1` | Scoped by `(instrument, song_norm_key)`. `Math.max` for `best_listen_score`, `stars`, `loops_completed`, `max_clean_bpm`; latest `updated_at`. |
| Account Streak | Never summed. Fresher `lastDate` wins; equal dates take `Math.max(count)`. |
| `daily_plan_<YYYY-MM-DD>` | Set-union of completed block flags (`true` wins). |
| `activeInstrument` / `skillLevel` | Preserve destination account's existing preference if destination already has progress; otherwise adopt guest's. |
| Malformed legacy JSON | Skipped safely and recorded in `warnings` without crashing or corrupting valid records. |

### 4.3 Lifecycle & Safety Semantics
1. Snapshot captured with deterministic content hash (`mig_v1_...`) before identity scope change.
2. Explicit user action required (`merge` vs `decline`). Declining does not block sign-in and keeps `qcoach_guest_snapshot_v1` intact for later recovery.
3. Migration status transitions `in_progress` → `retry_pending` (on network/remote error, preserving snapshot) → `completed` (only after remote write confirms).
4. Re-running with the same `(targetUserId, migrationId)` after completion returns an idempotent no-op.
5. Sign-out and account switching keep `qcoach_u_<A>_*`, `qcoach_u_<B>_*`, and `qcoach_u_guest_*` strictly isolated.

---

## 5. Work Packages D, E & F — Catalogue, Entitlements & Billing Boundary

- **Catalogue (`src/core/plan-catalogue.js`):** Version `2026-12-01.v1`. `free` is active/visible (`priceMinorUnits: 0`, integer minor units). `pro` is inactive/hidden (`priceMinorUnits: null`, `checkoutEnabled: false`). Zero invented prices, discounts, or trials.
- **Entitlements (`src/core/entitlements.js` + `supabase/functions/entitlements/index.ts` + `public.get_my_entitlements()`):**
  - Volatile memory only; ignores `localStorage`, URL params, and client `isPro` flags.
  - Default-deny for all non-free capabilities; fails closed on unauthenticated, offline, expired, canceled, mismatched `userId`, or backend error.
  - Practical boundary honestly documented: client UI gating is convenience only; locally bundled static music packs are not DRM-protected; protected backend actions must verify authorization server-side.
- **Billing Boundary (`src/core/billing-boundary.js`):**
  - 4 separated operations: `createCheckoutSession`, `verifyWebhookSignature`, `getSubscriptionStatus`, `cancelSubscription`.
  - Default `disabled_mock` adapter returns `BILLING_DISABLED` / `WEBHOOK_DISABLED` with `chargeable: false`, `grantsEntitlement: false`.
