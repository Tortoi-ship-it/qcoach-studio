-- QCoach Studio M0 follow-up migration
-- Applied to the live qcoach-studio Supabase project on 2026-12-01.
-- Aligns profiles.role constraint with canonical schema and optimizes RLS predicates.
-- Safe to re-run against a database where the M0 policies already exist.

begin;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_role_check'
  ) then
    alter table public.profiles
      add constraint profiles_role_check
      check (role in ('user', 'admin'));
  end if;
end
$$;

-- Evaluate auth.uid() and the admin predicate once per statement rather than per row.
alter policy "Users read own profile" on public.profiles
  using ((select auth.uid()) = id);
alter policy "Users insert own profile" on public.profiles
  with check (
    (select auth.uid()) = id
    and role = 'user'
    and subscription_tier = 'free'
  );
alter policy "Users update own profile" on public.profiles
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);
alter policy "Admins read all profiles" on public.profiles
  using ((select public.is_admin()));

alter policy "Users read own song progress" on public.song_progress
  using ((select auth.uid()) = user_id);
alter policy "Users insert own song progress" on public.song_progress
  with check ((select auth.uid()) = user_id);
alter policy "Users update own song progress" on public.song_progress
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
alter policy "Admins read all song progress" on public.song_progress
  using ((select public.is_admin()));

alter policy "Users read own drill scorecards" on public.drill_scorecards
  using ((select auth.uid()) = user_id);
alter policy "Users insert own client_reported scorecards" on public.drill_scorecards
  with check (
    (select auth.uid()) = user_id
    and verification_status = 'client_reported'
  );
alter policy "Users update own client_reported scorecards" on public.drill_scorecards
  using (
    (select auth.uid()) = user_id
    and verification_status = 'client_reported'
  )
  with check (
    (select auth.uid()) = user_id
    and verification_status = 'client_reported'
  );
alter policy "Admins read all drill scorecards" on public.drill_scorecards
  using ((select public.is_admin()));

alter policy "Users read own practice events" on public.practice_events
  using ((select auth.uid()) = user_id);
alter policy "Users insert own practice events" on public.practice_events
  with check ((select auth.uid()) = user_id);
alter policy "Admins read all practice events" on public.practice_events
  using ((select public.is_admin()));

alter policy "Users read own submissions" on public.community_song_submissions
  using ((select auth.uid()) = submitted_by);
alter policy "Users insert own pending submissions" on public.community_song_submissions
  with check (
    (select auth.uid()) = submitted_by
    and status = 'pending'
  );
alter policy "Admins read all song submissions" on public.community_song_submissions
  using ((select public.is_admin()));
alter policy "Admins update all song submissions" on public.community_song_submissions
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

commit;
