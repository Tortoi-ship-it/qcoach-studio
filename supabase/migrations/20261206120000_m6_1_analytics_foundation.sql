-- QCoach Studio — M6.1.1 Corrected Additive Analytics Foundation Migration
-- Approved Product Owner Decisions: DEC-M6-01 (Option A), DEC-M6-02 (Option A),
--   DEC-M6-03 (Option A), DEC-M6-04 (Option A).
-- Baseline commit: fbbf5c22e1f1c49f4a724a7f3c5f219839feae7b
--
-- M6.1.1 QA REMEDIATIONS INCORPORATED:
--   * C-01: Removed p_delete_existing bypass from set_analytics_consent(). Any
--           effective analytics_consent = false (withdrawal or minor_restricted)
--           unconditionally deletes caller's raw analytics_events in the same tx.
--   * C-02: Added idempotent pg_cron daily retention schedule registration when
--           pg_cron extension is installed (03:00 UTC daily), plus explicit
--           scheduler documentation for environments without pg_cron.
--   * C-03: Added recursive, case-insensitive JSONB forbidden-key validator
--           (m6_jsonb_contains_forbidden_key) covering nested objects & arrays.
--   * C-04: Separated non-destructive operational rollback from destructive teardown.

begin;

-- Drop superseded 4-arg signature if present from earlier draft
drop function if exists public.set_analytics_consent(boolean, boolean, text, boolean);

-- =============================================================================
-- 1. ACCOUNT ANALYTICS PREFERENCES (public.account_analytics_preferences)
-- =============================================================================
create table if not exists public.account_analytics_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  analytics_consent boolean not null default false,
  experiment_consent boolean not null default false,
  age_band_flag text not null default 'unknown'
    check (age_band_flag in ('unknown', 'adult', 'minor_restricted')),
  consent_version text not null default '2026-12.v1'
    check (length(btrim(consent_version)) between 1 and 64),
  updated_at timestamptz not null default now()
);

-- =============================================================================
-- 2. APPEND-ONLY CONSENT-GATED ANALYTICS EVENTS (public.analytics_events)
-- =============================================================================
create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  client_event_id text not null
    check (length(btrim(client_event_id)) between 4 and 128),
  event_name text not null check (event_name in (
    'practice.session_started',
    'practice.active_segment_completed',
    'practice.drill_completed',
    'practice.song_completed',
    'practice.challenge_completed',
    'progress.grade_promoted',
    'progress.instrument_switched',
    'onboarding.started',
    'onboarding.instrument_confirmed',
    'onboarding.completed',
    'onboarding.first_practice_activated',
    'practice.attempt_exited_early',
    'audio.mic_friction_observed'
  )),
  schema_version int not null default 1 check (schema_version >= 1),
  session_id text not null
    check (length(btrim(session_id)) between 4 and 128),
  client_seq_num int not null default 0 check (client_seq_num >= 0),
  instrument_id text check (
    instrument_id is null
    or instrument_id in ('ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium')
  ),
  app_surface text not null check (
    app_surface in ('learn', 'songs', 'stage', 'tuner', 'secondary', 'auth')
  ),
  app_version text not null default '' check (length(app_version) <= 32),
  trust_class text not null default 'client_reported' check (
    trust_class in ('client_reported', 'server_persisted', 'server_verified')
  ),
  entity_id text check (entity_id is null or length(entity_id) <= 180),
  active_play_ms int check (
    active_play_ms is null or (active_play_ms between 0 and 3600000)
  ),
  client_occurred_at timestamptz not null,
  server_received_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object' and pg_column_size(metadata) <= 2048),
  unique (user_id, client_event_id)
);

create index if not exists idx_analytics_events_name_received
  on public.analytics_events(event_name, server_received_at desc);
create index if not exists idx_analytics_events_user_occurred
  on public.analytics_events(user_id, client_occurred_at desc);
create index if not exists idx_analytics_events_inst_name_received
  on public.analytics_events(instrument_id, event_name, server_received_at desc);

-- =============================================================================
-- 3. IRREVERSIBLY ANONYMISED DAILY ROLLUPS (public.analytics_daily_rollups)
-- =============================================================================
create table if not exists public.analytics_daily_rollups (
  rollup_date date not null,
  metric_id text not null check (length(btrim(metric_id)) between 1 and 64),
  instrument_id text not null default 'all' check (
    instrument_id in ('all', 'ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium')
  ),
  segment_key text not null default 'all' check (length(btrim(segment_key)) between 1 and 96),
  learner_count int not null default 0 check (learner_count >= 0),
  event_count int not null default 0 check (event_count >= 0),
  value_numeric numeric,
  suppressed boolean not null default false,
  computed_at timestamptz not null default now(),
  primary key (rollup_date, metric_id, instrument_id, segment_key)
);

-- =============================================================================
-- 4. APPEND-ONLY GOVERNANCE AUDIT LOG (public.analytics_governance_audit_log)
-- =============================================================================
create table if not exists public.analytics_governance_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.profiles(id) on delete set null,
  action text not null check (length(btrim(action)) between 1 and 96),
  target text not null check (length(btrim(target)) between 1 and 128),
  details jsonb not null default '{}'::jsonb
    check (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 2048),
  created_at timestamptz not null default now()
);

create index if not exists idx_analytics_gov_audit_time
  on public.analytics_governance_audit_log(created_at desc);

-- =============================================================================
-- 5. ROW LEVEL SECURITY & STRICT LEAST-PRIVILEGE GRANTS
-- =============================================================================
alter table public.account_analytics_preferences enable row level security;
alter table public.analytics_events enable row level security;
alter table public.analytics_daily_rollups enable row level security;
alter table public.analytics_governance_audit_log enable row level security;

drop policy if exists "Users read own analytics preferences" on public.account_analytics_preferences;
drop policy if exists "Users read own analytics events" on public.analytics_events;
drop policy if exists "Admins read analytics daily rollups" on public.analytics_daily_rollups;
drop policy if exists "Admins read analytics governance audit" on public.analytics_governance_audit_log;

create policy "Users read own analytics preferences"
  on public.account_analytics_preferences
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users read own analytics events"
  on public.analytics_events
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Admins read analytics daily rollups"
  on public.analytics_daily_rollups
  for select to authenticated
  using ((select public.is_admin()));

create policy "Admins read analytics governance audit"
  on public.analytics_governance_audit_log
  for select to authenticated
  using ((select public.is_admin()));

revoke all on table public.account_analytics_preferences from public, anon, authenticated;
revoke all on table public.analytics_events from public, anon, authenticated;
revoke all on table public.analytics_daily_rollups from public, anon, authenticated;
revoke all on table public.analytics_governance_audit_log from public, anon, authenticated;

grant select on table public.account_analytics_preferences to authenticated;
grant select on table public.analytics_events to authenticated;
grant select on table public.analytics_daily_rollups to authenticated;
grant select on table public.analytics_governance_audit_log to authenticated;

grant all on table
  public.account_analytics_preferences,
  public.analytics_events,
  public.analytics_daily_rollups,
  public.analytics_governance_audit_log
to service_role;

-- =============================================================================
-- 6. HELPER: m6_jsonb_contains_forbidden_key(p_val, p_depth) (C-03)
--    Recursively inspects nested JSONB objects and arrays (case-insensitive).
--    Fails closed (returns true) if nesting exceeds 32 levels.
-- =============================================================================
create or replace function public.m6_jsonb_contains_forbidden_key(
  p_val jsonb,
  p_depth int default 0
)
returns boolean
language plpgsql
immutable
strict
set search_path = ''
as $$
declare
  v_type text := jsonb_typeof(p_val);
  v_rec record;
  v_elem jsonb;
  v_forbidden_keys text[] := array[
    'email', 'display_name', 'phone', 'ip', 'ip_address',
    'lyric', 'lyrics', 'lyric_hint', 'raw_audio', 'audio_buffer',
    'title', 'entity_title', 'free_text', 'notes'
  ];
begin
  if p_depth > 32 then
    return true;
  end if;

  if v_type = 'object' then
    for v_rec in select key, value from jsonb_each(p_val) loop
      if lower(btrim(v_rec.key)) = any(v_forbidden_keys) then
        return true;
      end if;
      if jsonb_typeof(v_rec.value) in ('object', 'array') then
        if public.m6_jsonb_contains_forbidden_key(v_rec.value, p_depth + 1) then
          return true;
        end if;
      end if;
    end loop;
  elsif v_type = 'array' then
    for v_elem in select value from jsonb_array_elements(p_val) loop
      if jsonb_typeof(v_elem) in ('object', 'array') then
        if public.m6_jsonb_contains_forbidden_key(v_elem, p_depth + 1) then
          return true;
        end if;
      end if;
    end loop;
  end if;

  return false;
end;
$$;

revoke all on function public.m6_jsonb_contains_forbidden_key(jsonb, int) from public, anon, authenticated;
grant execute on function public.m6_jsonb_contains_forbidden_key(jsonb, int) to service_role;

-- =============================================================================
-- 7. RPC: get_my_analytics_preferences()
-- =============================================================================
create or replace function public.get_my_analytics_preferences()
returns jsonb
language plpgsql
security definer
stable
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.account_analytics_preferences%rowtype;
begin
  if v_uid is null then
    return jsonb_build_object(
      'authenticated', false,
      'exists', false,
      'analytics_consent', false,
      'experiment_consent', false,
      'age_band_flag', 'unknown',
      'consent_version', '2026-12.v1',
      'updated_at', null
    );
  end if;

  select * into v_row
  from public.account_analytics_preferences
  where user_id = v_uid;

  if not found then
    return jsonb_build_object(
      'authenticated', true,
      'exists', false,
      'analytics_consent', false,
      'experiment_consent', false,
      'age_band_flag', 'unknown',
      'consent_version', '2026-12.v1',
      'updated_at', null
    );
  end if;

  return jsonb_build_object(
    'authenticated', true,
    'exists', true,
    'analytics_consent', v_row.analytics_consent,
    'experiment_consent', v_row.experiment_consent,
    'age_band_flag', v_row.age_band_flag,
    'consent_version', v_row.consent_version,
    'updated_at', v_row.updated_at
  );
end;
$$;

revoke all on function public.get_my_analytics_preferences() from public, anon;
grant execute on function public.get_my_analytics_preferences() to authenticated, service_role;

-- =============================================================================
-- 8. RPC: set_analytics_consent(...) (C-01: Unconditional Erasure, Zero Bypass)
--    Caller-only (auth.uid()). Whenever effective analytics_consent is false
--    (explicit withdrawal OR minor_restricted forced-false), atomically deletes
--    all raw analytics_events for auth.uid() within the same transaction.
-- =============================================================================
create or replace function public.set_analytics_consent(
  p_analytics_consent boolean,
  p_experiment_consent boolean default false,
  p_consent_version text default '2026-12.v1'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_ver text := coalesce(nullif(btrim(p_consent_version), ''), '2026-12.v1');
  v_consent boolean := coalesce(p_analytics_consent, false);
  v_exp_consent boolean := case when v_consent then coalesce(p_experiment_consent, false) else false end;
  v_deleted_count int := 0;
  v_age_band text := 'unknown';
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if length(v_ver) > 64 then
    raise exception 'Invalid consent_version length' using errcode = '22023';
  end if;

  select age_band_flag into v_age_band
  from public.account_analytics_preferences
  where user_id = v_uid;

  if coalesce(v_age_band, 'unknown') = 'minor_restricted' then
    v_consent := false;
    v_exp_consent := false;
  end if;

  insert into public.account_analytics_preferences (
    user_id, analytics_consent, experiment_consent, consent_version, updated_at
  )
  values (
    v_uid, v_consent, v_exp_consent, v_ver, now()
  )
  on conflict (user_id) do update set
    analytics_consent = excluded.analytics_consent,
    experiment_consent = excluded.experiment_consent,
    consent_version = excluded.consent_version,
    updated_at = now();

  -- Unconditional atomic erasure whenever effective consent is false (DEC-M6-03 Option A / C-01)
  if v_consent = false then
    delete from public.analytics_events where user_id = v_uid;
    get diagnostics v_deleted_count = row_count;
  end if;

  insert into public.analytics_governance_audit_log (actor_user_id, action, target, details)
  values (
    v_uid,
    case when v_consent then 'consent_granted' else 'consent_withdrawn' end,
    'account_analytics_preferences',
    jsonb_build_object(
      'analytics_consent', v_consent,
      'age_band_flag', coalesce(v_age_band, 'unknown'),
      'consent_version', v_ver,
      'deleted_raw_events', v_deleted_count
    )
  );

  return jsonb_build_object(
    'ok', true,
    'analytics_consent', v_consent,
    'experiment_consent', v_exp_consent,
    'consent_version', v_ver,
    'deleted_raw_events', v_deleted_count,
    'updated_at', now()
  );
end;
$$;

revoke all on function public.set_analytics_consent(boolean, boolean, text) from public, anon;
grant execute on function public.set_analytics_consent(boolean, boolean, text) to authenticated, service_role;

-- =============================================================================
-- 9. RPC: ingest_analytics_events(p_events jsonb) (C-03 recursive metadata check)
-- =============================================================================
create or replace function public.ingest_analytics_events(p_events jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_pref public.account_analytics_preferences%rowtype;
  v_batch_len int;
  v_item jsonb;
  v_accepted int := 0;
  v_duplicates int := 0;
  v_rejected int := 0;
  v_rejected_forbidden_metadata int := 0;
  v_client_event_id text;
  v_event_name text;
  v_schema_version int;
  v_session_id text;
  v_client_seq_num int;
  v_instrument_id text;
  v_app_surface text;
  v_app_version text;
  v_entity_id text;
  v_active_play_ms int;
  v_client_occurred_at timestamptz;
  v_metadata jsonb;
  v_inserted_id uuid;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'UNAUTHENTICATED', 'accepted', 0, 'duplicates', 0, 'rejected', 0);
  end if;

  if p_events is null or jsonb_typeof(p_events) <> 'array' then
    return jsonb_build_object('ok', false, 'reason', 'INVALID_PAYLOAD', 'accepted', 0, 'duplicates', 0, 'rejected', 0);
  end if;

  v_batch_len := jsonb_array_length(p_events);
  if v_batch_len = 0 then
    return jsonb_build_object('ok', true, 'reason', 'EMPTY_BATCH', 'accepted', 0, 'duplicates', 0, 'rejected', 0);
  end if;

  if v_batch_len > 25 then
    return jsonb_build_object('ok', false, 'reason', 'BATCH_LIMIT_EXCEEDED', 'max_batch', 25, 'accepted', 0, 'duplicates', 0, 'rejected', v_batch_len);
  end if;

  select * into v_pref
  from public.account_analytics_preferences
  where user_id = v_uid;

  if not found or v_pref.analytics_consent is distinct from true then
    return jsonb_build_object('ok', false, 'reason', 'CONSENT_NOT_GRANTED', 'accepted', 0, 'duplicates', 0, 'rejected', v_batch_len);
  end if;

  if v_pref.age_band_flag = 'minor_restricted' then
    return jsonb_build_object('ok', false, 'reason', 'MINOR_RESTRICTED', 'accepted', 0, 'duplicates', 0, 'rejected', v_batch_len);
  end if;

  for v_item in select value from jsonb_array_elements(p_events) loop
    if jsonb_typeof(v_item) <> 'object' then
      v_rejected := v_rejected + 1;
      continue;
    end if;

    if (v_item ? 'user_id') and nullif(btrim(v_item->>'user_id'), '') is not null
       and (v_item->>'user_id') <> v_uid::text then
      v_rejected := v_rejected + 1;
      continue;
    end if;

    if (v_item ? 'trust_class') and nullif(btrim(v_item->>'trust_class'), '') is not null
       and (v_item->>'trust_class') <> 'client_reported' then
      v_rejected := v_rejected + 1;
      continue;
    end if;

    v_client_event_id := btrim(coalesce(v_item->>'client_event_id', ''));
    v_event_name := btrim(coalesce(v_item->>'event_name', ''));
    v_session_id := btrim(coalesce(v_item->>'session_id', ''));
    v_app_surface := btrim(coalesce(v_item->>'app_surface', ''));
    v_app_version := left(btrim(coalesce(v_item->>'app_version', '')), 32);
    v_instrument_id := nullif(btrim(coalesce(v_item->>'instrument_id', '')), '');
    v_entity_id := nullif(btrim(coalesce(v_item->>'entity_id', '')), '');
    v_metadata := coalesce(v_item->'metadata', '{}'::jsonb);

    if length(v_client_event_id) < 4 or length(v_client_event_id) > 128
       or length(v_session_id) < 4 or length(v_session_id) > 128
       or v_app_surface not in ('learn', 'songs', 'stage', 'tuner', 'secondary', 'auth')
       or v_event_name not in (
         'practice.session_started',
         'practice.active_segment_completed',
         'practice.drill_completed',
         'practice.song_completed',
         'practice.challenge_completed',
         'progress.grade_promoted',
         'progress.instrument_switched',
         'onboarding.started',
         'onboarding.instrument_confirmed',
         'onboarding.completed',
         'onboarding.first_practice_activated',
         'practice.attempt_exited_early',
         'audio.mic_friction_observed'
       )
       or (v_instrument_id is not null and v_instrument_id not in ('ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'))
       or (v_entity_id is not null and length(v_entity_id) > 180)
       or jsonb_typeof(v_metadata) <> 'object'
       or pg_column_size(v_metadata) > 2048
    then
      v_rejected := v_rejected + 1;
      continue;
    end if;

    -- C-03: Recursive case-insensitive forbidden-key check across nested objects & arrays
    if public.m6_jsonb_contains_forbidden_key(v_metadata, 0) then
      v_rejected := v_rejected + 1;
      v_rejected_forbidden_metadata := v_rejected_forbidden_metadata + 1;
      continue;
    end if;

    begin
      v_schema_version := coalesce((v_item->>'schema_version')::int, 1);
      v_client_seq_num := coalesce((v_item->>'client_seq_num')::int, 0);
      v_active_play_ms := case
        when (v_item->>'active_play_ms') is null or btrim(v_item->>'active_play_ms') = '' then null
        else (v_item->>'active_play_ms')::int
      end;
      v_client_occurred_at := (v_item->>'client_occurred_at')::timestamptz;
    exception when others then
      v_rejected := v_rejected + 1;
      continue;
    end;

    if v_schema_version < 1 or v_client_seq_num < 0 or v_client_occurred_at is null then
      v_rejected := v_rejected + 1;
      continue;
    end if;

    if v_client_occurred_at > now() + interval '15 minutes'
       or v_client_occurred_at < now() - interval '30 days' then
      v_rejected := v_rejected + 1;
      continue;
    end if;

    if v_event_name = 'practice.active_segment_completed' then
      if v_active_play_ms is null or v_active_play_ms < 5000 or v_active_play_ms > 3600000 then
        v_rejected := v_rejected + 1;
        continue;
      end if;
    elsif v_active_play_ms is not null and (v_active_play_ms < 0 or v_active_play_ms > 3600000) then
      v_rejected := v_rejected + 1;
      continue;
    end if;

    v_inserted_id := null;
    insert into public.analytics_events (
      user_id, client_event_id, event_name, schema_version,
      session_id, client_seq_num, instrument_id, app_surface,
      app_version, trust_class, entity_id, active_play_ms,
      client_occurred_at, metadata
    )
    values (
      v_uid, v_client_event_id, v_event_name, v_schema_version,
      v_session_id, v_client_seq_num, v_instrument_id, v_app_surface,
      v_app_version, 'client_reported', v_entity_id, v_active_play_ms,
      v_client_occurred_at, v_metadata
    )
    on conflict (user_id, client_event_id) do nothing
    returning id into v_inserted_id;

    if v_inserted_id is not null then
      v_accepted := v_accepted + 1;
    else
      v_duplicates := v_duplicates + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'accepted', v_accepted,
    'duplicates', v_duplicates,
    'rejected', v_rejected,
    'validation_reason', case when v_rejected_forbidden_metadata > 0 then 'FORBIDDEN_METADATA_KEY' else null end
  );
end;
$$;

revoke all on function public.ingest_analytics_events(jsonb) from public, anon;
grant execute on function public.ingest_analytics_events(jsonb) to authenticated, service_role;

-- =============================================================================
-- 10. RETENTION PURGE FUNCTION & IDEMPOTENT PG_CRON SCHEDULE (C-02)
-- =============================================================================
create or replace function public.purge_expired_analytics_events(
  p_as_of timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_as_of timestamptz := coalesce(p_as_of, now());
  v_r2_deleted int := 0;
  v_r1_deleted int := 0;
begin
  -- Class R2: 90 days from server_received_at
  delete from public.analytics_events
  where event_name = 'audio.mic_friction_observed'
    and server_received_at < (v_as_of - interval '90 days');
  get diagnostics v_r2_deleted = row_count;

  -- Class R1: 180 days from server_received_at
  delete from public.analytics_events
  where event_name <> 'audio.mic_friction_observed'
    and server_received_at < (v_as_of - interval '180 days');
  get diagnostics v_r1_deleted = row_count;

  insert into public.analytics_governance_audit_log (actor_user_id, action, target, details)
  values (
    null,
    'retention_purge',
    'analytics_events',
    jsonb_build_object(
      'as_of', v_as_of,
      'r1_180d_deleted', v_r1_deleted,
      'r2_90d_deleted', v_r2_deleted
    )
  );

  return jsonb_build_object(
    'ok', true,
    'as_of', v_as_of,
    'r1_deleted', v_r1_deleted,
    'r2_deleted', v_r2_deleted
  );
end;
$$;

revoke all on function public.purge_expired_analytics_events(timestamptz) from public, anon, authenticated;
grant execute on function public.purge_expired_analytics_events(timestamptz) to service_role;

-- Idempotent pg_cron registration (03:00 UTC daily) when pg_cron is installed.
-- If pg_cron is not installed in the target database, this block logs a notice
-- and skips cleanly; use the documented Supabase Cron / Edge Function fallback.
do $$
declare
  v_existing_job_id bigint;
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    select jobid into v_existing_job_id
    from cron.job
    where jobname = 'qcoach_m6_daily_analytics_retention_purge';

    if v_existing_job_id is not null then
      perform cron.unschedule(v_existing_job_id);
    end if;

    perform cron.schedule(
      'qcoach_m6_daily_analytics_retention_purge',
      '0 3 * * *',
      'select public.purge_expired_analytics_events(now());'
    );
  else
    raise notice 'pg_cron extension not installed; register daily retention purge via pg_cron or documented platform scheduler before production activation.';
  end if;
end
$$;

commit;
