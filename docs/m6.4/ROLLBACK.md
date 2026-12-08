# Rollback Guide — M6.4-R4 Trusted Disclosure Boundary Closure

## 1. Code Rollback (Git)

```bash
git apply -R patch/PATCH.diff
```

Restores the repository cleanly to baseline `045fe8533b9174953ac1f846bf8b883870218d90`.

## 2. Local / Staging SQL Rollback

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f source/supabase/migrations/20261207120000_m6_4_operational_rollback.sql
```

Cleanly revokes/drops `public.get_safe_analytics_rollup_window(text, date, text, text, text)`, drops `public.analytics_disclosure_ledger` and `public.analytics_reporting_domains`, restores prior `analytics_daily_rollups` grants, and removes all M6.4 objects (verified on PostgreSQL 15.20).

## 3. Production Impact

- **Zero live Supabase migrations, RPC grants, `pg_cron` jobs, or GitHub writes occurred.** No production rollback is required.
