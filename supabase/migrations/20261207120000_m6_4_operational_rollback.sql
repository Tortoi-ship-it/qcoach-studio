-- QCoach Studio — M6.4-R1 Non-Destructive Operational Rollback
-- Revokes M6.4 RPCs and pauses active experiments without dropping tables or audit history.

begin;

revoke all on function public.refresh_analytics_daily_rollups(date, date) from public, anon, authenticated, service_role;
drop function if exists public.refresh_analytics_daily_rollups(date, date);

revoke all on function public.get_or_create_experiment_assignment(text) from public, anon, authenticated, service_role;
drop function if exists public.get_or_create_experiment_assignment(text);

update public.experiment_definitions
set status = 'paused', updated_at = now()
where status = 'active';

revoke all on function public.get_safe_analytics_rollup_window(text, date, text, text, text) from public, anon, authenticated, service_role;
drop function if exists public.get_safe_analytics_rollup_window(text, date, text, text, text);
drop function if exists public.get_safe_analytics_rollup_window(text, date, text, text, text, text);
drop function if exists public.get_safe_analytics_rollup_window(text, date, text);
drop table if exists public.analytics_disclosure_ledger cascade;
drop table if exists public.analytics_reporting_domains cascade;
grant select on table public.analytics_daily_rollups to authenticated;

commit;
