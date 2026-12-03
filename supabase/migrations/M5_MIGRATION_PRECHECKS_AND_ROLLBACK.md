# M5 Supabase Migration — Prechecks, Isolated Testing, Rollback & Forward-Recovery Notes (`7.5.5-m5`)

**Migration file:** `supabase/migrations/20261202120000_m5_achievements_and_motivation.sql`  
**Security test file:** `supabase/tests/m5_achievements_security.pgtap.sql`  
**Status:** SOURCE ONLY — NOT APPLIED TO PRODUCTION. Requires explicit owner approval before any live deployment.

## 1. Prechecks & Additive Design Notes (v1.4)
1. Confirm M0 and M2 migrations are applied (`public.profiles`, `public.drill_scorecards`, `public.song_progress`, `public.instrument_learning_states`, `public.is_admin()` exist).
2. **P1-B Authoritative Account Timezone:** Existing `public.profiles` has no timezone column. This migration adds `public.account_achievement_preferences` (`user_id`, `iana_timezone`, `timezone_updated_at`) and `public.set_account_achievement_timezone(text)` (validated against `pg_timezone_names`, 24-hour change cooldown). When an account has no authoritative timezone set, `submit_achievement_event` fails closed for server-validated day facts and consistency awards.
3. **P1-A Canonical Task-Specific Drill & Song Completion Predicates:** Adds read-only `public.achievement_drill_thresholds` (362 canonical drills seeded from all 6 instrument syllabi + `QCOACH_UNIT_MASTERY_RULES`). Drill corroboration joins `achievement_drill_thresholds` on `(instrument, drill_id)` and requires `attempt_count >= 1 AND passed = true AND passed_at IS NOT NULL AND best_score >= dt.min_pass_score AND best_score BETWEEN 1 AND 100 AND updated_at >= now() - 24h` (non-canonical drill IDs fail closed). Plan-block drill corroboration requires exact non-NULL `dailyPlanExpected` identity (no NULL wildcard). Song corroboration requires `stars >= 2 AND loops_completed >= 1 AND best_listen_score >= 65 AND updated_at >= now() - 24h`.

## 2. Isolated Test Execution Steps
1. Create or reset a disposable local/staging Supabase project (never production).
2. Apply `supabase/schema.sql`, `supabase/migrations/20261201180000_m2_progress_and_entitlements.sql`, and `supabase/migrations/20261202120000_m5_achievements_and_motivation.sql`.
3. Run pgTAP security verification:
   ```bash
   pg_prove -d "$TEST_DATABASE_URL" supabase/tests/m5_achievements_security.pgtap.sql
   ```
4. Re-run `supabase/migrations/20261202120000_m5_achievements_and_motivation.sql` a second time to verify idempotency.

## 3. Rollback Plan (Additive-Only Clean Reversal)
```sql
begin;
drop function if exists public.import_guest_achievements(text, jsonb, int, int);
drop function if exists public.sync_client_reported_achievements(jsonb);
drop function if exists public.submit_achievement_event(jsonb);
drop function if exists public.m5_validate_achievement_item(uuid, jsonb);
drop function if exists public.set_account_achievement_timezone(text);
drop table if exists public.achievement_guest_import_batches;
drop table if exists public.achievement_guest_imports;
drop table if exists public.achievement_day_facts;
drop table if exists public.achievement_ledger;
drop table if exists public.achievement_event_inbox;
drop table if exists public.achievement_drill_thresholds;
drop table if exists public.account_achievement_preferences;
commit;
```
