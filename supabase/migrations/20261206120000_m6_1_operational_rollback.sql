-- QCoach Studio — M6.1.1 Operational Rollback (NON-DESTRUCTIVE / DATA-PRESERVING)
-- Preferred rollback strategy (C-04):
--   * Immediately halts all client analytics ingestion at the database boundary.
--   * Unschedules the pg_cron daily retention purge job if registered.
--   * PRESERVES all four M6.1 tables, user consent preferences, collected events,
--     anonymised rollups, and governance audit logs intact.
--
-- Pair with client kill-switch: set ANALYTICS_ENABLED = false in src/core/config.js.
-- Do NOT run in production without deployment-owner authorisation.

begin;

-- 1. Stop client event ingestion immediately (retains set_analytics_consent so users can still withdraw)
revoke execute on function public.ingest_analytics_events(jsonb) from authenticated;

-- 2. Pause scheduled daily retention purge if pg_cron job is registered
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

-- 3. Record operational disablement in audit log
insert into public.analytics_governance_audit_log (actor_user_id, action, target, details)
values (
  null,
  'operational_rollback_disable',
  'ingest_analytics_events',
  jsonb_build_object('data_preserved', true, 'scheduler_paused', true)
);

commit;
