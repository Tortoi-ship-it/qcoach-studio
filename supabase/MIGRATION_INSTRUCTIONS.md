# QCoach Studio M0 — Supabase Migration & Rollback Instructions

## 1. Pre-Migration Checks
Before applying the M0 migration to your production Supabase project:

1. **Take a database backup / snapshot** in Supabase Dashboard (`Database -> Backups`).
2. **Confirm PostgreSQL version >= 15** (required for `WITH (security_invoker = true)` on views):
   ```sql
   select version();
   ```
3. **Audit existing privileged accounts** by running `supabase/admin_audit.sql` in Supabase SQL Editor and recording every legitimate `admin` and `pro` UUID.
4. **Verify row counts** before migration so you can confirm zero data loss afterward:
   ```sql
   select 'profiles' as tbl, count(*) from public.profiles
   union all select 'drill_scorecards', count(*) from public.drill_scorecards
   union all select 'song_progress', count(*) from public.song_progress
   union all select 'practice_events', count(*) from public.practice_events
   union all select 'community_song_submissions', count(*) from public.community_song_submissions;
   ```

## 2. Manual Application Steps (Supabase SQL Editor)
1. Open your Supabase project -> **SQL Editor** -> **New query**.
2. Copy the entire contents of `supabase/migrations/20261201120000_m0_security_hardening.sql`.
3. Paste into the SQL Editor and click **Run**.
4. Confirm the script completes cleanly (`Success. No rows returned`).
   - The migration is idempotent and safe to re-run if needed.
   - No tables are dropped and no user progress, songs, or accounts are deleted.

## 3. Post-Migration Verification
1. Re-run the row-count query above and confirm all counts match pre-migration values.
2. Run `supabase/admin_audit.sql` and verify that:
   - Your intended administrator account(s) have `role = 'admin'`.
   - No unauthorized account has `role = 'admin'` or `subscription_tier <> 'free'`.
   - If your admin account does not yet have `role = 'admin'`, promote it manually using its verified Auth UUID via `supabase/admin_bootstrap_example.sql`.
3. Verify all existing scorecards are classified as `client_reported`:
   ```sql
   select verification_status, count(*) from public.drill_scorecards group by 1;
   ```
4. Deploy the updated frontend (`index.html`, `sw.js`, `README.md`) and verify:
   - Regular users can sign in, practice, sync progress, and submit pending song requests.
   - Administrators see the Admin tab only when signed in online with a backend-confirmed `admin` profile, and can approve/reject community song submissions.
   - The GitHub Actions `Sync Approved Songs to Songbook` workflow continues to run using `SUPABASE_SERVICE_ROLE_KEY`.

## 4. Rollback & Recovery Notes
- **Do NOT roll back M0 security fixes** in production, as doing so re-opens critical privilege escalation (self-promotion to `admin`/`pro`), self-approval of community song submissions, and public exposure of admin analytics views.
- **Do NOT drop tables or delete user data** during any recovery procedure.
- If a specific client query encounters an unexpected permission error after migration:
  1. Inspect the exact PostgreSQL error in Supabase Logs (`Logs -> Postgres` / `API`).
  2. Restore from your pre-migration snapshot ONLY in a staging/recovery branch if needed, or apply a targeted forward patch that grants the exact missing non-privileged column rather than restoring `FOR ALL` policies.
  3. The `verification_status` column on `public.drill_scorecards` is strictly additive and backwards-compatible with older clients that do not select or insert it.
