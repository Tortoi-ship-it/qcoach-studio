-- QCoach Studio v7.2.0-m2 — Proposed Forward Migration
-- Milestone M2: Six-Instrument Cloud Progress Integrity, Plan Catalogue & Server-Authoritative Entitlements
--
-- IMPORTANT GOVERNANCE NOTICE:
--   * SOURCE ONLY — DO NOT APPLY TO PRODUCTION WITHOUT EXPLICIT OWNER APPROVAL
--     AND A VERIFIED, RESTORABLE OFF-SITE BACKUP.
--   * Assumes M0 migrations (20261201120000_m0_security_hardening &
--     20261201094402_m0_role_constraint_and_rls_policy_optimization) are already applied.
--   * Preserves ALL M0 RLS policies, column-level grants, profiles.role / subscription_tier
--     protections, and drill_scorecards.verification_status guards.
--   * Keeps paid plans ('pro') INACTIVE and HIDDEN until the owner approves commercial terms.

begin;

-- =============================================================================
-- 0. PRECHECKS (Fail fast if M0 baseline tables or functions are missing)
-- =============================================================================
do $$
begin
  if to_regclass('public.profiles') is null then
    raise exception 'M2 Precheck failed: public.profiles does not exist. Apply M0 baseline first.';
  end if;
  if to_regclass('public.song_progress') is null then
    raise exception 'M2 Precheck failed: public.song_progress does not exist.';
  end if;
  if to_regclass('public.drill_scorecards') is null then
    raise exception 'M2 Precheck failed: public.drill_scorecards does not exist.';
  end if;
  if not exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'is_admin'
  ) then
    raise exception 'M2 Precheck failed: public.is_admin() function does not exist.';
  end if;
end $$;

-- =============================================================================
-- 1. SIX-INSTRUMENT ISOLATION FOR public.song_progress
--    Deterministic backfill: existing legacy rows default to 'ukulele'.
-- =============================================================================
alter table public.song_progress
  add column if not exists instrument text not null default 'ukulele';

update public.song_progress
  set instrument = 'ukulele'
  where instrument is null or btrim(instrument) = '';

alter table public.song_progress
  drop constraint if exists song_progress_instrument_check;

alter table public.song_progress
  add constraint song_progress_instrument_check
  check (instrument in ('ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'));

alter table public.song_progress
  drop constraint if exists song_progress_user_id_song_norm_key_key;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'song_progress_user_id_instrument_song_norm_key_key'
      and conrelid = 'public.song_progress'::regclass
  ) then
    alter table public.song_progress
      add constraint song_progress_user_id_instrument_song_norm_key_key
      unique (user_id, instrument, song_norm_key);
  end if;
end $$;

create index if not exists idx_song_progress_user_instrument
  on public.song_progress(user_id, instrument);

-- Least-privilege column-level grant extension (M0 preserved):
-- M0 granted INSERT/UPDATE on specific public.song_progress columns to authenticated.
-- Extend ONLY the new instrument column so authenticated instrument-scoped upserts
-- (onConflict: user_id,instrument,song_norm_key) succeed without broadening table privileges.
grant insert (instrument) on table public.song_progress to authenticated;
grant update (instrument) on table public.song_progress to authenticated;

-- =============================================================================
-- 2. PER-USER, PER-INSTRUMENT LEARNING STATE (public.instrument_learning_states)
--    Isolates learning state across all 6 instruments without exposing role,
--    subscription, payment, entitlement, or server-verification fields.
-- =============================================================================
create table if not exists public.instrument_learning_states (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  instrument text not null check (instrument in ('ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium')),
  learning_state jsonb not null default '{}'::jsonb,
  last_activity jsonb,
  migration_id text,
  updated_at timestamptz not null default now(),
  unique (user_id, instrument)
);

create index if not exists idx_inst_learning_states_user
  on public.instrument_learning_states(user_id);

alter table public.instrument_learning_states enable row level security;

drop policy if exists "Users read own instrument learning state" on public.instrument_learning_states;
drop policy if exists "Users insert own instrument learning state" on public.instrument_learning_states;
drop policy if exists "Users update own instrument learning state" on public.instrument_learning_states;
drop policy if exists "Admins read all instrument learning states" on public.instrument_learning_states;

create policy "Users read own instrument learning state" on public.instrument_learning_states
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users insert own instrument learning state" on public.instrument_learning_states
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users update own instrument learning state" on public.instrument_learning_states
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Admins read all instrument learning states" on public.instrument_learning_states
  for select to authenticated
  using ((select public.is_admin()));

revoke all on public.instrument_learning_states from public, anon, authenticated;
grant select, insert, update on public.instrument_learning_states to authenticated;
grant all on public.instrument_learning_states to service_role;

-- =============================================================================
-- 3. IDEMPOTENT GUEST-TO-ACCOUNT MIGRATION LEDGER (public.guest_progress_migrations)
-- =============================================================================
create table if not exists public.guest_progress_migrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  migration_id text not null,
  snapshot_version int not null default 1 check (snapshot_version >= 1),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed', 'declined')),
  summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (user_id, migration_id)
);

alter table public.guest_progress_migrations enable row level security;

drop policy if exists "Users read own migration ledger" on public.guest_progress_migrations;
drop policy if exists "Users insert own migration ledger" on public.guest_progress_migrations;
drop policy if exists "Users update own migration ledger" on public.guest_progress_migrations;
drop policy if exists "Admins read all migration ledgers" on public.guest_progress_migrations;

create policy "Users read own migration ledger" on public.guest_progress_migrations
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users insert own migration ledger" on public.guest_progress_migrations
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users update own migration ledger" on public.guest_progress_migrations
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Admins read all migration ledgers" on public.guest_progress_migrations
  for select to authenticated
  using ((select public.is_admin()));

revoke all on public.guest_progress_migrations from public, anon, authenticated;
grant select, insert, update on public.guest_progress_migrations to authenticated;
grant all on public.guest_progress_migrations to service_role;

-- =============================================================================
-- 4. VERSIONED PLAN CATALOGUE (public.subscription_plans)
--    Integer minor units only; 'pro' remains disabled/hidden until owner approval.
--    ZERO client write privileges.
-- =============================================================================
create table if not exists public.subscription_plans (
  id text primary key,
  display_name text not null,
  description text not null default '',
  active boolean not null default false,
  visible boolean not null default false,
  billing_interval text check (billing_interval is null or billing_interval in ('none', 'month', 'year')),
  currency text,
  price_minor_units int check (price_minor_units is null or price_minor_units >= 0),
  entitlements text[] not null default '{}'::text[],
  catalogue_version text not null default '2026-12-01.v1',
  effective_from date,
  effective_to date,
  updated_at timestamptz not null default now()
);

alter table public.subscription_plans enable row level security;

drop policy if exists "Public read active visible plans" on public.subscription_plans;
drop policy if exists "Admins read all plans" on public.subscription_plans;

create policy "Public read active visible plans" on public.subscription_plans
  for select to anon, authenticated
  using (active = true and visible = true);

create policy "Admins read all plans" on public.subscription_plans
  for select to authenticated
  using ((select public.is_admin()));

revoke all on public.subscription_plans from public, anon, authenticated;
grant select on public.subscription_plans to anon, authenticated;
grant all on public.subscription_plans to service_role;

insert into public.subscription_plans (
  id, display_name, description, active, visible,
  billing_interval, currency, price_minor_units, entitlements,
  catalogue_version, effective_from
)
values (
  'free',
  'QCoach Free',
  'Guest-first music learning across all six instruments, guided paths, public-domain songbook, tuner, offline PWA support, and optional account sync.',
  true,
  true,
  'none',
  'INR',
  0,
  array[
    'core.six_instruments',
    'core.guided_path',
    'core.songbook_public',
    'core.tuner',
    'core.offline_pwa',
    'core.account_sync'
  ],
  '2026-12-01.v1',
  date '2026-12-01'
)
on conflict (id) do nothing;

insert into public.subscription_plans (
  id, display_name, description, active, visible,
  billing_interval, currency, price_minor_units, entitlements,
  catalogue_version, effective_from
)
values (
  'pro',
  'Paid Plan (Not Yet Configured)',
  'Disabled technical placeholder pending owner approval of packaging, pricing, trials, and payment provider.',
  false,
  false,
  null,
  null,
  null,
  '{}'::text[],
  '2026-12-01.v1',
  null
)
on conflict (id) do nothing;

-- =============================================================================
-- 5. SERVER-AUTHORITATIVE SUBSCRIPTION RECORDS (public.user_subscriptions)
--    Users may SELECT only their own rows; ZERO INSERT/UPDATE/DELETE for clients.
-- =============================================================================
create table if not exists public.user_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id text not null references public.subscription_plans(id),
  provider text not null default 'none',
  provider_subscription_id text,
  status text not null default 'inactive' check (status in ('inactive', 'active', 'past_due', 'canceled', 'expired')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  canceled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_user_subscriptions_user_status
  on public.user_subscriptions(user_id, status);

alter table public.user_subscriptions enable row level security;

drop policy if exists "Users read own subscriptions" on public.user_subscriptions;
drop policy if exists "Admins read all subscriptions" on public.user_subscriptions;

create policy "Users read own subscriptions" on public.user_subscriptions
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Admins read all subscriptions" on public.user_subscriptions
  for select to authenticated
  using ((select public.is_admin()));

revoke all on public.user_subscriptions from public, anon, authenticated;
grant select on public.user_subscriptions to authenticated;
grant all on public.user_subscriptions to service_role;

-- =============================================================================
-- 6. SERVER-AUTHORITATIVE ENTITLEMENT RPC (public.get_my_entitlements)
--    Default-deny, fail-closed on unauthenticated, expired, canceled, or missing.
--    Never trusts client-supplied parameters or profiles.learning_state.
-- =============================================================================
create or replace function public.get_my_entitlements()
returns jsonb
language plpgsql
security definer
stable
set search_path = ''
as $$
declare
  v_uid uuid;
  v_sub record;
  v_free_caps text[] := array[
    'core.six_instruments',
    'core.guided_path',
    'core.songbook_public',
    'core.tuner',
    'core.offline_pwa',
    'core.account_sync'
  ];
begin
  v_uid := auth.uid();
  if v_uid is null then
    return jsonb_build_object(
      'source', 'server',
      'userId', null,
      'planId', 'free',
      'status', 'inactive',
      'capabilities', to_jsonb(v_free_caps),
      'evaluatedAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'expiresAt', null
    );
  end if;

  select
    s.plan_id,
    s.status,
    s.current_period_end,
    p.entitlements
  into v_sub
  from public.user_subscriptions s
  join public.subscription_plans p on p.id = s.plan_id
  where s.user_id = v_uid
    and s.status = 'active'
    and p.active = true
    and (s.current_period_end is null or s.current_period_end > now())
  order by s.updated_at desc
  limit 1;

  if found then
    return jsonb_build_object(
      'source', 'server',
      'userId', v_uid::text,
      'planId', v_sub.plan_id,
      'status', 'active',
      'capabilities', to_jsonb(
        (select array_agg(distinct c) from unnest(v_free_caps || coalesce(v_sub.entitlements, '{}'::text[])) as c)
      ),
      'evaluatedAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'expiresAt', case
        when v_sub.current_period_end is not null
          then to_char(v_sub.current_period_end at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
        else null
      end
    );
  end if;

  -- Default-deny / fail-closed: return active Free plan only
  return jsonb_build_object(
    'source', 'server',
    'userId', v_uid::text,
    'planId', 'free',
    'status', 'active',
    'capabilities', to_jsonb(v_free_caps),
    'evaluatedAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'expiresAt', null
  );
end;
$$;

revoke all on function public.get_my_entitlements() from public, anon;
grant execute on function public.get_my_entitlements() to authenticated, service_role;

commit;

-- =============================================================================
-- ROLLBACK / RECOVERY NOTES (Manual execution only after off-site backup):
--   1. drop function if exists public.get_my_entitlements();
--   2. drop table if exists public.user_subscriptions;
--   3. drop table if exists public.subscription_plans;
--   4. drop table if exists public.guest_progress_migrations;
--   5. drop table if exists public.instrument_learning_states;
--   6. For public.song_progress, keep the instrument column (backward compatible)
--      or restore from pre-migration backup if multi-instrument rows exist.
-- =============================================================================
