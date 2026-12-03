# M5.5.1 R1.1 Security & Data Integrity Report

**Date:** 03 December 2026  
**Scope:** M5.5.1 R1.1 Pending Appearance Preference Reconciliation Correction (`R1-08`)

## 1. Pending Reconciliation & Identity Integrity
- **Same-UID Confirmation Required:** Pending local appearance preferences (`qcoach_theme_sync_pending_v2:user:<uid>`) are read and reconciled **only** after the real authentication session confirms matching UID `U` inside `handleAuthIdentityChange()`. Cached UID hints (`qcoach_cached_cloud_user_v1`) remain strictly visual hints and never trigger remote writes or claim `'synced'`.
- **No Silent Data Loss:** Stale remote metadata returned by `getUser()` can no longer overwrite an unsynced local preference or clear its pending marker (`R1-T12`).
- **Explicit Equality or Acknowledged Upload Required to Clear Pending:** A pending marker is cleared only when `isIntentCurrent(uid, capturedEpoch, capturedHydrationGen)` passes AND either explicit same-UID equality (`freshRemote === pendingPref` with matching stored record) is confirmed (`R1-T13`) OR the existing serialized per-UID write queue receives an acknowledged `updateUser()` success (`R1-T12`).
- **Stale Hydration Suppression:** If a user makes a newer selection (`G+1`) while `getUser()` (`G`) is in flight, the older hydration fails `isIntentCurrent()` and discards its result without mutating UI, cache, pending marker, or sync status (`R1-T14`).
- **Cross-Account Isolation & Logout:** Account A's pending marker is never read for Account B (`R1-T04`); logout immediately restores guest preference and invalidates queued/in-flight account operations (`R1-T05`).

## 2. Metadata, Schema & Secret Boundaries
- Writes only `user_metadata.qcoach_preferences.appearance.themePreference`; preserves all unrelated `user_metadata` keys (`R1-T10`); never touches `app_metadata` or `profiles.learning_state`.
- Zero changes to `supabase/` SQL schemas, migrations, RLS policies, pgTAP tests, or Edge Functions.
- Zero secrets found across 54 client files (`scripts/check_syntax_and_secrets.py`); zero new dependencies added.
