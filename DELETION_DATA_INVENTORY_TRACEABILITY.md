# QCoach Studio — Account Deletion Data Inventory & Traceability Matrix (W1.2-SBA-R8)

**Effective Policy:** Consumer Self-Service Account Deletion (Product Owner Decision, 30 December 2026; R8 Remediation, 31 December 2026)  
**Verified Schema Baseline:** `supabase/schema.sql` + `M0`–`M6.4` + `W1.2-SBA MIG-01`–`MIG-09`  
**Protected Public Table Count:** `29` (plus `7` revoked operational SBA tables; `0` Supabase Storage buckets)

---

## 1. Complete Server & Client Data Store Traceability

| # | Schema & Table / Store | User-Linked Column(s) / Key Pattern | Consumer Deletion Action (`MIG-08` / Edge / Client) | Verified In | Notes / Open Policy Dependencies |
|---|---|---|---|---|---|
| 1 | `auth.users` | `id` | **DELETE** via `auth.admin.deleteUser(uid)` + **fail-closed verification** via `auth.admin.getUserById(uid)` (succeeds ONLY on definitive 404 / `user_not_found`) | `account-delete/index.ts`, `02b` Node (`R8-01.1..10`) | Live GoTrue HTTP execution remains `NOT RUN` in VM |
| 2 | `auth.sessions`, `auth.refresh_tokens` | `user_id` | **REVOKE / DELETE** via `sba_internal.revoke_user_auth_sessions(uid)` | `MIG-08`, `06d` SQL (`Inv-4`) | Immediate session invalidation before/during purge; User B sessions preserved |
| 3 | `public.profiles` | `id` | **DELETE** (final step after dependent FK tables purged) | `MIG-08`, `06d` SQL (`Inv-2/3`) | User B profile verified untouched |
| 4 | `public.song_progress` | `user_id` | **DELETE** | `MIG-08`, `06d` SQL (`Inv-2/3`) | User B rows verified untouched |
| 5 | `public.drill_scorecards` | `user_id` | **DELETE** | `MIG-08`, `06d` SQL (`Inv-2/3`) | User B rows verified untouched |
| 6 | `public.practice_events` | `user_id` | **DELETE** | `MIG-08`, `06d` SQL (`Inv-2/3`) | User B rows verified untouched |
| 7 | `public.community_song_submissions` | `submitted_by` | **UNLINK** (`SET submitted_by = NULL`) | `MIG-08`, `06d` SQL (`Inv-6`) | Community catalog rows preserved without author link; **OPEN** Counsel/Product confirmation |
| 8 | `public.instrument_learning_states` | `user_id` | **DELETE** | `MIG-08`, `06d` SQL (`Inv-2/3`) | User B rows verified untouched |
| 9 | `public.guest_progress_migrations` | `user_id` | **DELETE** | `MIG-08`, `06d` SQL (`Inv-2/3`) | User B rows verified untouched |
| 10 | `public.user_subscriptions` | `user_id` | **DELETE** | `MIG-08`, `06d` SQL (`Inv-2/3`) | **OPEN** Counsel/Finance confirmation if statutory billing retention requires separate ledger |
| 11 | `public.account_achievement_preferences` | `user_id` | **DELETE** | `MIG-08`, `06d` SQL (`Inv-2/3`) | User B rows verified untouched |
| 12 | `public.achievement_event_inbox` | `user_id` | **DELETE** | `MIG-08`, `06d` SQL (`Inv-2/3`) | User B rows verified untouched |
| 13 | `public.achievement_ledger` | `user_id` | **DELETE** | `MIG-08`, `06d` SQL (`Inv-2/3`) | User B rows verified untouched |
| 14 | `public.achievement_day_facts` | `user_id` | **DELETE** | `MIG-08`, `06d` SQL (`Inv-2/3`) | User B rows verified untouched |
| 15 | `public.achievement_guest_imports` | `user_id` | **DELETE** | `MIG-08`, `06d` SQL (`Inv-2/3`) | User B rows verified untouched |
| 16 | `public.achievement_guest_import_batches` | `user_id` | **DELETE** | `MIG-08`, `06d` SQL (`Inv-2/3`) | User B rows verified untouched |
| 17 | `public.account_analytics_preferences` | `user_id` | **DELETE** | `MIG-08`, `06d` SQL (`Inv-2/3`) | User B rows verified untouched |
| 18 | `public.analytics_events` | `user_id` | **DELETE** | `MIG-08`, `06d` SQL (`Inv-2/3`) | User B rows verified untouched |
| 19 | `public.analytics_governance_audit_log` | `actor_user_id` | **UNLINK** (`SET actor_user_id = NULL`) | `MIG-08`, `06d` SQL (`Inv-6`) | Governance audit continuity preserved without user link; **OPEN** Counsel/Privacy confirmation |
| 20 | `public.experiment_assignments` | `user_id` | **DELETE** | `MIG-08`, `06d` SQL (`Inv-2/3`) | User B rows verified untouched |
| 21 | `public.assessment_evidence_supersessions` | `actor_user_id`, `superseded_ledger_id`, `replacement_ledger_id` | **DELETE** via `sba_purge_owner` before `assessment_evidence_ledger` | `MIG-08`, `06d` SQL (`Inv-5`) | FK-safe order verified with linked supersession rows |
| 22 | `public.assessment_mastery_projections` | `user_id` | **DELETE** via `sba_purge_owner` | `MIG-08`, `06d` SQL (`Inv-2/3/5`) | User B rows verified untouched |
| 23 | `public.assessment_evidence_ledger` | `user_id` | **DELETE** via `sba_purge_owner` | `MIG-08`, `06d` SQL (`Inv-2/3/5`) | Immutable ledger rows purged cleanly |
| 24 | `public.assessment_sessions` | `user_id` | **DELETE** via `sba_purge_owner` | `MIG-08`, `06d` SQL (`Inv-2/3/5`) | User B rows verified untouched |
| 25 | `public.sba_rate_limit_buckets` | `user_id` | **DELETE** | `MIG-08`, `06d` SQL (`Inv-2/3/9`) | User B rows verified untouched |
| 26 | `sba_internal.sba_user_reauth_proofs` | `user_id` | **DELETE** | `MIG-08` | Volatile reauth proofs cleared |
| 27 | `public.sba_privacy_purge_audit` | `user_id_hash` (HMAC-SHA256) | **RETAIN MINIMISED PSEUDONYMISED AUDIT** (zero raw UUID, zero email, zero plaintext token; RLS + `REVOKE ALL` from `PUBLIC`/`anon`/`authenticated`) | `MIG-08`, `MIG-09`, `06d` SQL (`Inv-10 & Inv-12`) | **OPEN** Counsel/Privacy & Product Owner retention duration and pseudonymisation approval |
| 28 | `public.sba_account_deletion_requests`, `public.sba_account_access_blocks`, `public.sba_deletion_state_transitions` | `user_id` (scrubbed to `NULL` on completion by `MIG-09`), `user_id_hash` (SHA-256), `status_receipt_hash` (SHA-256), pseudonymised `actor_id` (`self:<16-hex>`) | **SCRUB RAW UUID -> `NULL` & RETAIN MINIMISED PSEUDONYMISED OPERATIONAL STATE** (zero raw UUID, zero email, zero plaintext receipt token, zero JWT/secrets; retained strictly for post-completion idempotency, stale-JWT access blocking, and signed-out receipt verification; RLS + `REVOKE ALL` from `PUBLIC`/`anon`/`authenticated`) | `MIG-08`, `MIG-09`, `06d` SQL (`Inv-10 & Inv-12`), `02b` Node (`DEL-11b`) | **OPEN** Counsel/Privacy & Product Owner retention duration and pseudonymisation policy approval (not described as zero-PII) |
| 29 | Reference / Aggregate Tables (`subscription_plans`, `achievement_drill_thresholds`, `analytics_daily_rollups`, `experiment_definitions`, `analytics_reporting_domains`, `analytics_disclosure_ledger`, `assessment_task_catalog`) | None (non-user reference or k-anonymous aggregates) | **NOT APPLICABLE** (no per-user rows) | `06c` Catalog Audit | All 29 protected tables maintain `relrowsecurity = true` |
| 30 | Browser `localStorage` | `qcoach_u_<uid>_*`, `qcoach_acct_<uid>_*`, `qcoach_guest_migration_v1_<uid>`, `qcoach_cached_cloud_user_v1` (if matching `uid`), `qcoach_cached_cloud_role_v1` | **DELETE** strictly account-scoped keys via `purgeLocalAccountStorage(uid)`; **PRESERVE** guest & User B keys | `02b` Node (`DEL-12/13`), `08` Chromium UI | Signed-out receipt token stored separately for status check |
| 31 | Browser IndexedDB: `QCoachDB_v7` (and legacy `QCoachDB_v6/v5/v4`) | Object stores: `songs` (`keyPath: 'id'`), `audioBlobs` (`keyPath: 'songId'`) | **PRESERVE (DO NOT CLEAR)** — browser-global local songbook & backing-track blobs with zero `userId`/email/account scoping | R8-02m code audit (`index.html:9816-9957`), `02b` Node (`DEL-13/R8-02m`) | Clearing globally would destroy guest/local songbooks and other users' shared local media |
| 32 | Browser IndexedDB: `qcoach_fw01_mic_calibration_profiles` | Object store: `profiles` (`keyPath: 'profile_id'`, index `by_updated_at`) | **PRESERVE (DO NOT CLEAR)** — device-scoped microphone readiness metadata (`FORBIDDEN_KEYS` blocks raw audio; zero cloud sync; zero account/user IDs) | R8-02m code audit (`src/core/mic-readiness-calibration.js:38-40, 517-549`) | Hardware-readiness profile is browser/device-global with no account PII |
| 33 | Service Worker Cache API (`qcoach-studio-v7-5-5-m5-9-r1-4-2-2`) | Static same-origin `GET` app-shell assets (`CORE_ASSETS`) | **PRESERVE (DO NOT CLEAR)** — `sw.js:554-586` ignores non-GET requests and caches only `self.location.origin` static files; zero Supabase API responses or PII | R8-02m code audit (`sw.js:554-586`), `02b` Node (`DEL-13/R8-02m`) | Blindly deleting the app-shell cache would break offline PWA shell without removing any user data |
| 34 | Supabase Storage Buckets | N/A | **NONE** (`0` buckets) | `06c` Catalog Audit | No user audio or file uploads exist |
| 35 | Database Backups / DR Snapshots | Point-in-time snapshots | **ROLL OFF ON BACKUP EXPIRY** | Disclosed in UI consequences | **OPEN** Counsel/Privacy/PO exact retention period |

---

## 2. R8-02m Browser Storage Audit Evidence Summary

1. **`QCoachDB_v7` (`index.html:9816–9957`):** Creates `songs` (`keyPath: 'id'`) and `audioBlobs` (`keyPath: 'songId'`). Neither store contains `user_id`, `account_id`, email, or auth token columns; both are merged with `DEFAULT_SONGS` and shared across guest/local mode. Blindly wiping `QCoachDB_v7` on account deletion would delete guest/local songs and another user's local songbook. **Disposition:** Browser-global, no account PII; intentionally preserved.
2. **`qcoach_fw01_mic_calibration_profiles` (`src/core/mic-readiness-calibration.js:38–40, 517–549`):** Creates `profiles` (`keyPath: 'profile_id'`). Stores local hardware readiness metadata with SHA-256 integrity checks, explicitly blocks raw audio fields via `FORBIDDEN_KEYS`, performs zero cloud sync, and stores no account/user identifiers. **Disposition:** Device-global hardware profile, no account PII; intentionally preserved.
3. **Service Worker Cache API (`sw.js:554–586`, `src/core/config.js:34`):** `CACHE_NAME = 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2'`. The `fetch` handler strictly guards `if (event.request.method !== 'GET') return;` and `event.request.url.startsWith(self.location.origin)`. No cross-origin Supabase Auth, PostgREST, or Edge Function responses are ever cached. **Disposition:** Static app-shell cache only; intentionally preserved.
4. **Account-Scoped `localStorage` (`src/core/account-deletion.js:97–154`):** `purgeLocalAccountStorage(userId)` removes only `qcoach_u_<uid>_*`, `qcoach_acct_<uid>_*`, `qcoach_guest_migration_v1_<uid>`, and `qcoach_cached_cloud_user_v1`/`qcoach_cached_cloud_role_v1` (only when cached `id === uid`), while preserving guest keys and User B keys (verified in `tests/w1_2_sba_consumer_deletion.test.mjs` and `tests/w1_2_sba_browser_deletion_ui.test.mjs`).

---

## 3. Post-Completion Retained Identifier Minimisation & Governance (`MIG-09`)

Forward-only migration `MIG-09` (`supabase/migrations/20261231120000_w1_2_sba_post_completion_identifier_pseudonymisation.sql`) removes raw `user_id` UUID retention after terminal deletion completion while preserving pending-deletion security, idempotency, stale-JWT blocking, and signed-out receipt verification:

- **What Is Scrubbed (Historical & Post-Completion):** `MIG-09` backfills SHA-256 `user_id_hash` for all existing records and immediately scrubs raw `user_id = NULL` on **all previously completed deletion requests and their corresponding access-block records** (verified by `06e` pre-`MIG-09` migration test, `51/51` assertions), while `sba_internal.consumer_complete_self_deletion()` (and legacy `operator_delete_user_identity()`) scrubs `user_id = NULL` on every future completion. The tightened `sba_del_req_user_id_presence_check` constraint enforces `user_id IS NULL` + valid 64-hex `user_id_hash` on all `status = 'completed'` rows, while pending and `reconciliation_required` requests strictly preserve non-null `user_id` (plus `idx_sba_del_req_one_active_per_user`).
- **What Is Retained & Precise Operational Purpose:**
  - `user_id_hash` (64-hex SHA-256 of UUID) in `sba_account_deletion_requests` and `sba_account_access_blocks`: preserves post-completion idempotency replay and cross-user collision rejection (`42501`), and enables `public.sba_is_account_access_blocked(uuid)` to continue blocking any unexpired stale JWT for the deleted account without storing the raw UUID.
  - `status_receipt_hash` (64-hex SHA-256 of opaque receipt token) in `sba_account_deletion_requests`: supports signed-out receipt verification via `public.sba_check_deletion_receipt_status(receiptToken)`.
  - Pseudonymised `actor_id` (`self:<16-hex>`) in `sba_deletion_state_transitions` and HMAC-SHA256 `user_id_hash` in `sba_privacy_purge_audit`: provides tamper-evident completion/purge audit continuity.
- **Zero Prohibited Direct Identifiers (Verified by `06d` SQL `Inv-10 & Inv-12`):** Full `row_to_json(t)::text` sweeps across all four retained tables assert zero raw user UUIDs, zero emails, zero plaintext receipt tokens, and zero `Bearer ` tokens/secrets.
- **Access Controls:** All four tables enforce PostgreSQL Row Level Security (`relrowsecurity = true`) and `REVOKE ALL` from `PUBLIC`, `anon`, and `authenticated` (server/internal access only).
- **Truthful Privacy Classification & Open Approval:** Because cryptographic hashes (`SHA-256`/`HMAC-SHA256`) of user IDs and receipts are pseudonymous operational data rather than strictly anonymous "zero-PII" data, these tables are **not** described as zero-PII. Exact retention duration, scheduled purge/pruning cadence, and pseudonymisation sufficiency remain **OPEN** for **Counsel/Privacy and Product Owner** approval.
