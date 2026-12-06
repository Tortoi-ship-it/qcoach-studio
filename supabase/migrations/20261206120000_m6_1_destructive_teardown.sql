-- =============================================================================
-- QCoach Studio — M6.1.1 DESTRUCTIVE TEARDOWN SCRIPT (IRREVERSIBLE DATA LOSS)
-- =============================================================================
-- WARNING: THIS SCRIPT PERMANENTLY DROPS ALL FOUR M6.1 ANALYTICS TABLES AND
-- DESTROYS ALL COLLECTED ANALYTICS EVENTS, USER CONSENT PREFERENCES, DAILY
-- ROLLUPS, AND GOVERNANCE AUDIT RECORDS.
--
-- MANDATORY PRECONDITIONS BEFORE EXECUTION:
--   1. Verified off-site backup / export of all M6.1 tables completed.
--   2. Explicit written deployment-owner & Product Owner approval obtained.
--   3. Operational rollback (20261206120000_m6_1_operational_rollback.sql)
--      evaluated first and confirmed insufficient.
--
-- Leaves M0, M2, M3, M5, M5.8 tables and legacy public.practice_events intact.
-- =============================================================================

begin;

do $$
declare
  v_job_id bigint;
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    select jobid into v_job_id
    from cron.job
    where jobname = 'qcoach_m6_daily_analytics_retention_purge';
    if v_job_id is not null then
      perform cron.unschedule(v_job_id);
    end if;
  end if;
end
$$;

drop function if exists public.purge_expired_analytics_events(timestamptz);
drop function if exists public.ingest_analytics_events(jsonb);
drop function if exists public.set_analytics_consent(boolean, boolean, text);
drop function if exists public.get_my_analytics_preferences();
drop function if exists public.m6_jsonb_contains_forbidden_key(jsonb, int);

drop table if exists public.analytics_governance_audit_log;
drop table if exists public.analytics_daily_rollups;
drop table if exists public.analytics_events;
drop table if exists public.account_analytics_preferences;

commit;
