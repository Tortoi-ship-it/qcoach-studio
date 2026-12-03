# M5.5.1 R1 Security & Data Integrity Report

**Date:** 02 December 2026  
**Scope:** M5.5.1 R1 Design System & Theme Foundation Corrective Revision

## 1. Identity Isolation & Race-Safety Guarantees
- **Per-UID Serialized Latest-Value Queue (`src/core/ui-components.js`):** Remote appearance writes for a confirmed UID are strictly serialized (`maxConcurrentUpdates === 1`) and guarded by three independent checks (`identityEpoch`, `activeUserId`, and monotonic `intentGeneration`) before starting, after `getUser()`, immediately before `updateUser()`, after `updateUser()`, and before updating `activeUserSnapshot`, clearing pending storage, or publishing `synced`.
- **Cross-Account Protection:** On account switch or logout, `identityEpoch` and `intentGeneration` immediately increment and all queued intents are superseded. Account A's queue or in-flight completion can never execute under or mutate Account B's session, local cache, or pending marker (`R1-T04`, `R1-T05`).
- **Cached UID Hint Non-Authority:** `qcoach_cached_cloud_user_v1` is read strictly as a visual first-paint hint (`identityStatus = 'provisional_cached'`) to prevent guest-theme flash. It never grants authentication authority, never triggers remote `updateUser()` writes, and never claims `'synced'` (`R1-T06`, `R1-T07`, `R1-T08`).

## 2. Metadata & Schema Integrity
- **Non-Security Preference Store Only:** Uses `user_metadata.qcoach_preferences.appearance.themePreference`. Strictly ignores and never writes `app_metadata` (`R1-T10`).
- **Unrelated Key Preservation:** `buildMergedUserMetadata()` deep-clones existing `user_metadata` and merges only `qcoach_preferences.appearance`, preserving all unrelated top-level and nested keys (`R1-T10`).
- **Zero Learning-State or DB Coupling:** `profiles.learning_state` and all `supabase/` SQL schemas, migrations, RLS policies, and Edge Functions are completely untouched (0 modified files).
- **No Sensitive Logging:** `QCoach.appearance` never logs access tokens, refresh tokens, full `user_metadata`, or personal user data.

## 3. Service Worker Cache Boundary
- `sw.js` uses unique cache key `'qcoach-studio-v7-5-5-m5-5-1'` and deletes only superseded caches matching `k.startsWith('qcoach-studio-') && k !== CACHE_NAME`, preventing accidental deletion of unrelated same-origin caches (`R1-T11`).

## 4. Secret & Dependency Scan
- `python3 scripts/check_syntax_and_secrets.py` passed across all 54 client files with **0 findings** for service-role keys, payment secrets, cloud keys, or hard-coded admin allowlists.
- **0 new dependencies** added; zero paid services introduced.
