-- QCoach Studio — M6.4-R1 Additive Experimentation & Cohort Insights Migration
-- Approved Product Owner Decisions (7 Dec 2026): DEC-01 through DEC-08, AGE-01.
-- Remediations implemented: F-01, F-02, F-04, F-05.
-- GOVERNANCE NOTICE:
--   * Do NOT apply to live Supabase without separate Product Owner, Counsel, Privacy, and Ops approval.
--   * Do NOT register or activate pg_cron schedules under this migration (OPS-01).
--   * No billing, subscription, or monetisation experiments permitted (DEC-08).

begin;

-- =============================================================================
-- 0. ADDITIVE ELIGIBILITY EPOCH ON PREFERENCES (F-04: Fresh epoch on withdrawal/re-consent)
-- =============================================================================
alter table public.account_analytics_preferences
  add column if not exists eligibility_epoch int not null default 1
    check (eligibility_epoch >= 1);

-- =============================================================================
-- 1. ADDITIVE TABLE: public.experiment_definitions (DEC-01, DEC-06, DEC-08)
-- =============================================================================
create table if not exists public.experiment_definitions (
  experiment_key text primary key
    check (
      length(btrim(experiment_key)) between 3 and 64
      and experiment_key ~ '^[a-z0-9][a-z0-9._-]*$'
      and experiment_key !~* '(billing|subscription|paywall|pricing|price|monetis|monetiz|checkout|purchase)'
    ),
  layer text not null check (
    layer in ('onboarding_flow', 'learn_surface', 'stage_hud', 'coach_prompts')
  ),
  status text not null default 'draft' check (
    status in ('draft', 'active', 'paused', 'completed', 'terminated')
  ),
  version int not null default 1 check (version >= 1),
  variants jsonb not null default '["control","treatment"]'::jsonb
    check (
      jsonb_typeof(variants) = 'array'
      and jsonb_array_length(variants) between 2 and 8
    ),
  traffic_allocation_bps int not null default 10000
    check (traffic_allocation_bps between 0 and 10000),
  exposure_rule text not null default 'variant_rendered_visible'
    check (exposure_rule in ('variant_rendered_visible')),
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create index if not exists idx_experiment_definitions_layer_status
  on public.experiment_definitions(layer, status);

-- =============================================================================
-- 2. ADDITIVE TABLE: public.experiment_assignments (DEC-01, DEC-06, F-01, F-04)
-- =============================================================================
create table if not exists public.experiment_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  experiment_key text not null references public.experiment_definitions(experiment_key) on delete restrict,
  layer text not null check (
    layer in ('onboarding_flow', 'learn_surface', 'stage_hud', 'coach_prompts')
  ),
  experiment_version int not null check (experiment_version >= 1),
  eligibility_epoch int not null default 1 check (eligibility_epoch >= 1),
  variant_key text not null check (length(btrim(variant_key)) between 1 and 64),
  hash_algorithm text not null default 'sha256_v1' check (hash_algorithm in ('sha256_v1')),
  assignment_hash text not null check (length(btrim(assignment_hash)) between 16 and 128),
  assigned_at timestamptz not null default now(),
  unique (user_id, experiment_key)
);

create index if not exists idx_experiment_assignments_user_layer
  on public.experiment_assignments(user_id, layer);
create index if not exists idx_experiment_assignments_exp_variant
  on public.experiment_assignments(experiment_key, variant_key, assigned_at desc);

-- =============================================================================
-- 3. RLS & LEAST-PRIVILEGE GRANTS (F-01: Zero direct client writes)
-- =============================================================================
alter table public.experiment_definitions enable row level security;
alter table public.experiment_assignments enable row level security;

drop policy if exists "Authenticated read active experiment definitions" on public.experiment_definitions;
drop policy if exists "Users read own experiment assignments" on public.experiment_assignments;

create policy "Authenticated read active experiment definitions"
  on public.experiment_definitions
  for select to authenticated
  using (status in ('active', 'completed'));

create policy "Users read own experiment assignments"
  on public.experiment_assignments
  for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.experiment_definitions from public, anon, authenticated;
revoke all on table public.experiment_assignments from public, anon, authenticated;

grant select on table public.experiment_definitions to authenticated;
grant select on table public.experiment_assignments to authenticated;

grant all on table public.experiment_definitions, public.experiment_assignments to service_role;

-- =============================================================================
-- 4. ADDITIVE EVENT ALLOWLIST UPDATE: ONLY 'experiment.exposed' ADDED (DEC-01, DEC-03)
-- =============================================================================
alter table public.analytics_events
  drop constraint if exists analytics_events_event_name_check;

alter table public.analytics_events
  add constraint analytics_events_event_name_check
  check (event_name in (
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
    'audio.mic_friction_observed',
    'experiment.exposed'
  ));

-- =============================================================================
-- 5. F-01: SERVER-AUTHORITATIVE DURABLE ASSIGNMENT RPC
--    * Validates auth.uid() (never trusts client-supplied user_id).
--    * Enforces analytics_consent=true, experiment_consent=true, age_band_flag='adult'.
--    * Enforces transactional per-(user, layer) advisory lock for race-safe idempotency
--      and non-overlapping active layer exclusivity.
--    * Deterministic sha256_v1 hashing; immutable once assigned; does NOT emit exposure.
-- =============================================================================
create or replace function public.get_or_create_experiment_assignment(
  p_experiment_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_key text := btrim(coalesce(p_experiment_key, ''));
  v_pref public.account_analytics_preferences%rowtype;
  v_def public.experiment_definitions%rowtype;
  v_existing public.experiment_assignments%rowtype;
  v_conflict_key text;
  v_hash_bytes bytea;
  v_hash_hex text;
  v_bps_bucket int;
  v_variant_count int;
  v_variant_idx int;
  v_variant_key text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'assigned', false, 'reason', 'UNAUTHENTICATED');
  end if;

  if length(v_key) < 3 or length(v_key) > 64 then
    return jsonb_build_object('ok', false, 'assigned', false, 'reason', 'INVALID_EXPERIMENT_KEY');
  end if;

  -- Check authoritative server consent & AGE-01 eligibility
  select * into v_pref
  from public.account_analytics_preferences
  where user_id = v_uid;

  if not found or v_pref.analytics_consent is distinct from true then
    return jsonb_build_object('ok', false, 'assigned', false, 'reason', 'ANALYTICS_CONSENT_REQUIRED');
  end if;
  if v_pref.age_band_flag = 'minor_restricted' then
    return jsonb_build_object('ok', false, 'assigned', false, 'reason', 'AGE_BAND_MINOR_RESTRICTED');
  end if;
  if v_pref.age_band_flag is distinct from 'adult' then
    return jsonb_build_object('ok', false, 'assigned', false, 'reason', 'AGE_BAND_UNKNOWN_FAIL_CLOSED');
  end if;
  if v_pref.experiment_consent is distinct from true then
    return jsonb_build_object('ok', false, 'assigned', false, 'reason', 'EXPERIMENT_OPT_IN_REQUIRED');
  end if;

  -- Read authoritative experiment definition
  select * into v_def
  from public.experiment_definitions
  where experiment_key = v_key;

  if not found then
    return jsonb_build_object('ok', false, 'assigned', false, 'reason', 'EXPERIMENT_NOT_FOUND');
  end if;
  if v_def.status <> 'active' then
    return jsonb_build_object('ok', false, 'assigned', false, 'reason', 'EXPERIMENT_NOT_ACTIVE');
  end if;
  if v_def.starts_at is not null and now() < v_def.starts_at then
    return jsonb_build_object('ok', false, 'assigned', false, 'reason', 'EXPERIMENT_NOT_STARTED');
  end if;
  if v_def.ends_at is not null and now() > v_def.ends_at then
    return jsonb_build_object('ok', false, 'assigned', false, 'reason', 'EXPERIMENT_EXPIRED');
  end if;

  v_variant_count := jsonb_array_length(v_def.variants);
  if v_variant_count < 2 then
    return jsonb_build_object('ok', false, 'assigned', false, 'reason', 'INVALID_VARIANTS');
  end if;

  -- Transactional per-(user, layer) advisory lock guarantees race-safe idempotency & layer exclusivity
  perform pg_advisory_xact_lock(hashtext('qcoach:exp_assign:' || v_uid::text || ':' || v_def.layer));

  -- 1. Immutability: reuse existing persisted assignment for (user_id, experiment_key)
  select * into v_existing
  from public.experiment_assignments
  where user_id = v_uid
    and experiment_key = v_def.experiment_key;

  if found then
    return jsonb_build_object(
      'ok', true,
      'assigned', true,
      'reused_existing', true,
      'experiment_key', v_existing.experiment_key,
      'layer', v_existing.layer,
      'experiment_version', v_existing.experiment_version,
      'variant_key', v_existing.variant_key,
      'exposure_rule', v_def.exposure_rule,
      'assigned_at', v_existing.assigned_at
    );
  end if;

  -- 2. Non-overlapping layer exclusivity across active experiments in same layer
  select a.experiment_key into v_conflict_key
  from public.experiment_assignments a
  join public.experiment_definitions d
    on d.experiment_key = a.experiment_key
  where a.user_id = v_uid
    and a.layer = v_def.layer
    and a.experiment_key <> v_def.experiment_key
    and d.status = 'active'
  limit 1;

  if v_conflict_key is not null then
    return jsonb_build_object('ok', false, 'assigned', false, 'reason', 'LAYER_OVERLAP_BLOCKED');
  end if;

  -- 3. Deterministic sha256_v1 bucketing (scoped to user, experiment, layer, version, eligibility_epoch)
  v_hash_bytes := public.digest(
    v_uid::text || '|' || v_def.experiment_key || '|' || v_def.layer || '|v' || v_def.version::text || '|e' || v_pref.eligibility_epoch::text,
    'sha256'
  );
  v_hash_hex := encode(v_hash_bytes, 'hex');

  -- Use first 4 bytes for traffic allocation (0..9999 bps) and next 4 bytes for variant index
  v_bps_bucket := (
    ((get_byte(v_hash_bytes, 0) * 256 + get_byte(v_hash_bytes, 1)) % 10000)
  );
  if v_bps_bucket >= v_def.traffic_allocation_bps then
    return jsonb_build_object('ok', true, 'assigned', false, 'reason', 'OUTSIDE_TRAFFIC_ALLOCATION');
  end if;

  v_variant_idx := (
    (get_byte(v_hash_bytes, 2) * 256 + get_byte(v_hash_bytes, 3)) % v_variant_count
  );
  v_variant_key := btrim(v_def.variants->>v_variant_idx);
  if v_variant_key is null or length(v_variant_key) = 0 then
    return jsonb_build_object('ok', false, 'assigned', false, 'reason', 'INVALID_VARIANT_KEY');
  end if;

  insert into public.experiment_assignments (
    user_id, experiment_key, layer, experiment_version,
    eligibility_epoch, variant_key, hash_algorithm, assignment_hash
  )
  values (
    v_uid, v_def.experiment_key, v_def.layer, v_def.version,
    v_pref.eligibility_epoch, v_variant_key, 'sha256_v1', v_hash_hex
  )
  on conflict (user_id, experiment_key) do nothing;

  select * into v_existing
  from public.experiment_assignments
  where user_id = v_uid
    and experiment_key = v_def.experiment_key;

  return jsonb_build_object(
    'ok', true,
    'assigned', true,
    'reused_existing', false,
    'experiment_key', v_existing.experiment_key,
    'layer', v_existing.layer,
    'experiment_version', v_existing.experiment_version,
    'variant_key', v_existing.variant_key,
    'exposure_rule', v_def.exposure_rule,
    'assigned_at', v_existing.assigned_at
  );
end;
$$;

revoke all on function public.get_or_create_experiment_assignment(text) from public, anon;
grant execute on function public.get_or_create_experiment_assignment(text) to authenticated, service_role;

-- =============================================================================
-- 6. F-04: UPDATE set_analytics_consent WITH EXPLICIT WITHDRAWAL & ASSIGNMENT PURGE
--    * Analytics withdrawal: purges ALL raw analytics_events + ALL experiment_assignments,
--      increments eligibility_epoch so re-consent starts a fresh epoch without replay.
--    * Experiment-only opt-out: purges caller's experiment_assignments + experiment.exposed
--      events while preserving non-experiment analytics events, increments eligibility_epoch.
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
  v_exp_consent boolean := false;
  v_prev_analytics boolean := false;
  v_prev_exp boolean := false;
  v_prev_epoch int := 1;
  v_next_epoch int := 1;
  v_deleted_events int := 0;
  v_deleted_assignments int := 0;
  v_age_band text := 'unknown';
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if length(v_ver) > 64 then
    raise exception 'Invalid consent_version length' using errcode = '22023';
  end if;

  select analytics_consent, experiment_consent, age_band_flag, eligibility_epoch
  into v_prev_analytics, v_prev_exp, v_age_band, v_prev_epoch
  from public.account_analytics_preferences
  where user_id = v_uid;

  v_age_band := coalesce(v_age_band, 'unknown');
  v_prev_analytics := coalesce(v_prev_analytics, false);
  v_prev_exp := coalesce(v_prev_exp, false);
  v_prev_epoch := coalesce(v_prev_epoch, 1);

  if v_age_band = 'minor_restricted' then
    v_consent := false;
    v_exp_consent := false;
  elsif v_consent = true and v_age_band = 'adult' then
    v_exp_consent := coalesce(p_experiment_consent, false);
  else
    v_exp_consent := false;
  end if;

  -- Advance eligibility_epoch whenever experiment eligibility is withdrawn or analytics is withdrawn
  if (v_consent = false) or (v_prev_exp = true and v_exp_consent = false) then
    v_next_epoch := v_prev_epoch + 1;
  else
    v_next_epoch := v_prev_epoch;
  end if;

  insert into public.account_analytics_preferences (
    user_id, analytics_consent, experiment_consent, eligibility_epoch, consent_version, updated_at
  )
  values (
    v_uid, v_consent, v_exp_consent, v_next_epoch, v_ver, now()
  )
  on conflict (user_id) do update set
    analytics_consent = excluded.analytics_consent,
    experiment_consent = excluded.experiment_consent,
    eligibility_epoch = excluded.eligibility_epoch,
    consent_version = excluded.consent_version,
    updated_at = now();

  -- Transactional, idempotent purge semantics (F-04)
  if v_consent = false then
    delete from public.analytics_events where user_id = v_uid;
    get diagnostics v_deleted_events = row_count;
    delete from public.experiment_assignments where user_id = v_uid;
    get diagnostics v_deleted_assignments = row_count;
  elsif v_exp_consent = false then
    delete from public.experiment_assignments where user_id = v_uid;
    get diagnostics v_deleted_assignments = row_count;
    delete from public.analytics_events
    where user_id = v_uid
      and event_name = 'experiment.exposed';
    get diagnostics v_deleted_events = row_count;
  end if;

  insert into public.analytics_governance_audit_log (actor_user_id, action, target, details)
  values (
    v_uid,
    case
      when v_consent = false then 'consent_withdrawn'
      when v_exp_consent = false and v_prev_exp = true then 'experiment_consent_withdrawn'
      else 'consent_granted'
    end,
    'account_analytics_preferences',
    jsonb_build_object(
      'analytics_consent', v_consent,
      'experiment_consent', v_exp_consent,
      'age_band_flag', v_age_band,
      'eligibility_epoch', v_next_epoch,
      'consent_version', v_ver,
      'deleted_raw_events', v_deleted_events,
      'deleted_assignments', v_deleted_assignments
    )
  );

  return jsonb_build_object(
    'ok', true,
    'analytics_consent', v_consent,
    'experiment_consent', v_exp_consent,
    'age_band_flag', v_age_band,
    'eligibility_epoch', v_next_epoch,
    'consent_version', v_ver,
    'deleted_raw_events', v_deleted_events,
    'deleted_assignments', v_deleted_assignments,
    'updated_at', now()
  );
end;
$$;

revoke all on function public.set_analytics_consent(boolean, boolean, text) from public, anon;
grant execute on function public.set_analytics_consent(boolean, boolean, text) to authenticated, service_role;

-- =============================================================================
-- 7. F-02: SERVER-AUTHORITATIVE EXPOSURE VALIDATION IN ingest_analytics_events
--    * Joins against authoritative experiment_definitions AND persisted experiment_assignments.
--    * Rejects fabricated keys, inactive/expired definitions, mismatched layer/version/variant,
--      unassigned accounts, stale pre-epoch assignments, or non-rendered/non-visible payloads.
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
  v_def public.experiment_definitions%rowtype;
  v_assign public.experiment_assignments%rowtype;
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
  v_exp_key text;
  v_exp_layer text;
  v_exp_variant text;
  v_exp_version int;
  v_exp_rule text;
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
         'audio.mic_friction_observed',
         'experiment.exposed'
       )
       or (v_instrument_id is not null and v_instrument_id not in ('ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'))
       or (v_entity_id is not null and length(v_entity_id) > 180)
       or jsonb_typeof(v_metadata) <> 'object'
       or pg_column_size(v_metadata) > 2048
    then
      v_rejected := v_rejected + 1;
      continue;
    end if;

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

    -- F-02: Server-authoritative validation for experiment.exposed
    if v_event_name = 'experiment.exposed' then
      if v_pref.experiment_consent is distinct from true
         or v_pref.age_band_flag is distinct from 'adult' then
        v_rejected := v_rejected + 1;
        continue;
      end if;

      v_exp_key := btrim(coalesce(v_metadata->>'experiment_key', ''));
      v_exp_layer := btrim(coalesce(v_metadata->>'layer', ''));
      v_exp_variant := btrim(coalesce(v_metadata->>'variant_key', ''));
      v_exp_rule := btrim(coalesce(v_metadata->>'exposure_rule', ''));

      begin
        v_exp_version := (v_metadata->>'experiment_version')::int;
      exception when others then
        v_rejected := v_rejected + 1;
        continue;
      end;

      -- Must satisfy supported exposure rule and explicit rendered+visible signal (assignment != exposure)
      if v_exp_rule <> 'variant_rendered_visible'
         or (v_metadata->>'rendered_visible') is distinct from 'true' then
        v_rejected := v_rejected + 1;
        continue;
      end if;

      -- 1. Validate against authoritative experiment_definitions row (must be active & in window)
      select * into v_def
      from public.experiment_definitions
      where experiment_key = v_exp_key;

      if not found
         or v_def.status <> 'active'
         or v_def.layer <> v_exp_layer
         or v_def.version <> v_exp_version
         or v_def.exposure_rule <> v_exp_rule
         or (v_def.starts_at is not null and v_client_occurred_at < v_def.starts_at)
         or (v_def.ends_at is not null and v_client_occurred_at > v_def.ends_at)
      then
        v_rejected := v_rejected + 1;
        continue;
      end if;

      -- 2. Validate against account's persisted experiment_assignments row & current eligibility epoch
      select * into v_assign
      from public.experiment_assignments
      where user_id = v_uid
        and experiment_key = v_def.experiment_key;

      if not found
         or v_assign.layer <> v_def.layer
         or v_assign.experiment_version <> v_def.version
         or v_assign.variant_key <> v_exp_variant
         or v_assign.eligibility_epoch <> v_pref.eligibility_epoch
         or v_client_occurred_at < (v_assign.assigned_at - interval '5 seconds')
      then
        v_rejected := v_rejected + 1;
        continue;
      end if;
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
-- 8. F-05: SERVICE-ROLE-ONLY DAILY ROLLUP RPC WITH COMPLEMENTARY SUPPRESSION
--    * Distinct-account aggregation at both child and parent ('all'/'all') levels.
--    * Primary suppression (learner_count < 10) + complementary sibling suppression
--      when exactly 1 child cell in a (rollup_date, metric_id) group is suppressed.
--    * Parent total suppressed if parent < 10 or if subtraction would reveal < 10.
--    * Zeroes counts & nulls value_numeric on suppressed rows (no auxiliary leak).
--    * Strictly service_role only; NO pg_cron registration (OPS-01).
-- =============================================================================
create or replace function public.refresh_analytics_daily_rollups(
  p_start_date date default (current_date - 1),
  p_end_date date default current_date
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_span_days int;
  v_upserted int := 0;
  v_suppressed int := 0;
  v_k_threshold constant int := 10;
begin
  if p_start_date is null or p_end_date is null then
    raise exception 'p_start_date and p_end_date are required' using errcode = '22023';
  end if;

  if p_start_date > p_end_date then
    raise exception 'p_start_date must be <= p_end_date' using errcode = '22023';
  end if;

  v_span_days := (p_end_date - p_start_date) + 1;
  if v_span_days > 31 then
    raise exception 'Date range exceeds bounded maximum of 31 days' using errcode = '22023';
  end if;

  if p_end_date > (current_date + 1) then
    raise exception 'p_end_date cannot be in the future' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('qcoach:refresh_analytics_daily_rollups'));

  -- Remove stale rollup rows in the recomputed date window so withdrawn/purged data never lingers
  delete from public.analytics_daily_rollups
  where rollup_date between p_start_date and p_end_date;

  with eligible_events as (
    select
      (e.client_occurred_at at time zone 'UTC')::date as rollup_date,
      e.event_name as metric_id,
      coalesce(e.instrument_id, 'all') as instrument_id,
      case
        when e.event_name = 'experiment.exposed' then
          left(coalesce(e.metadata->>'experiment_key', 'unknown') || ':' || coalesce(e.metadata->>'variant_key', 'unknown'), 96)
        else 'all'
      end as segment_key,
      e.user_id,
      e.active_play_ms
    from public.analytics_events e
    join public.account_analytics_preferences p
      on p.user_id = e.user_id
    where (e.client_occurred_at at time zone 'UTC')::date between p_start_date and p_end_date
      and p.analytics_consent = true
      and p.age_band_flag <> 'minor_restricted'
      and (
        e.event_name <> 'experiment.exposed'
        or (p.experiment_consent = true and p.age_band_flag = 'adult')
      )
  ),
  -- Child cells grouped by (date, metric, instrument, segment)
  child_agg as (
    select
      rollup_date,
      metric_id,
      instrument_id,
      segment_key,
      count(distinct user_id)::int as learner_count,
      count(*)::int as event_count,
      sum(coalesce(active_play_ms, 0))::numeric as sum_active_ms
    from eligible_events
    group by rollup_date, metric_id, instrument_id, segment_key
  ),
  -- Primary suppression & sibling ranking per (rollup_date, metric_id)
  child_ranked as (
    select
      c.*,
      (c.learner_count < v_k_threshold) as primary_suppressed,
      count(*) filter (where c.learner_count < v_k_threshold) over (partition by c.rollup_date, c.metric_id) as primary_suppressed_cnt,
      count(*) filter (where c.learner_count >= v_k_threshold) over (partition by c.rollup_date, c.metric_id) as reportable_cnt,
      row_number() over (
        partition by c.rollup_date, c.metric_id, (c.learner_count >= v_k_threshold)
        order by c.learner_count asc, c.instrument_id asc, c.segment_key asc
      ) as rn_within_bucket
    from child_agg c
  ),
  child_final as (
    select
      rollup_date,
      metric_id,
      instrument_id,
      segment_key,
      learner_count,
      event_count,
      sum_active_ms,
      (
        primary_suppressed
        or (primary_suppressed_cnt = 1 and not primary_suppressed and rn_within_bucket = 1)
      ) as final_suppressed
    from child_ranked
  ),
  -- Parent totals computed directly from distinct accounts at (rollup_date, metric_id) level
  parent_agg as (
    select
      e.rollup_date,
      e.metric_id,
      'all'::text as instrument_id,
      '__parent_total__'::text as segment_key,
      count(distinct e.user_id)::int as learner_count,
      count(*)::int as event_count,
      sum(coalesce(e.active_play_ms, 0))::numeric as sum_active_ms
    from eligible_events e
    group by e.rollup_date, e.metric_id
  ),
  parent_with_guard as (
    select
      p.rollup_date,
      p.metric_id,
      p.instrument_id,
      p.segment_key,
      p.learner_count,
      p.event_count,
      p.sum_active_ms,
      (
        p.learner_count < v_k_threshold
        or coalesce((select count(*) from child_final cf where cf.rollup_date = p.rollup_date and cf.metric_id = p.metric_id and not cf.final_suppressed), 0) = 0
        or (
          coalesce((select count(*) from child_final cf where cf.rollup_date = p.rollup_date and cf.metric_id = p.metric_id and cf.final_suppressed), 0) > 0
          and (p.learner_count - coalesce((select sum(cf.learner_count) from child_final cf where cf.rollup_date = p.rollup_date and cf.metric_id = p.metric_id and not cf.final_suppressed), 0)) < v_k_threshold
        )
      ) as final_suppressed
    from parent_agg p
  ),
  combined as (
    select rollup_date, metric_id, instrument_id, segment_key, learner_count, event_count, sum_active_ms, final_suppressed from child_final
    union all
    select rollup_date, metric_id, instrument_id, segment_key, learner_count, event_count, sum_active_ms, final_suppressed from parent_with_guard
  ),
  upserted as (
    insert into public.analytics_daily_rollups (
      rollup_date, metric_id, instrument_id, segment_key,
      learner_count, event_count, value_numeric, suppressed, computed_at
    )
    select
      c.rollup_date,
      c.metric_id,
      c.instrument_id,
      c.segment_key,
      case when c.final_suppressed then 0 else c.learner_count end,
      case when c.final_suppressed then 0 else c.event_count end,
      case when c.final_suppressed then null else c.sum_active_ms end,
      c.final_suppressed,
      now()
    from combined c
    on conflict (rollup_date, metric_id, instrument_id, segment_key) do update set
      learner_count = excluded.learner_count,
      event_count = excluded.event_count,
      value_numeric = excluded.value_numeric,
      suppressed = excluded.suppressed,
      computed_at = now()
    returning suppressed
  )
  select
    count(*)::int,
    count(*) filter (where suppressed = true)::int
  into v_upserted, v_suppressed
  from upserted;

  insert into public.analytics_governance_audit_log (actor_user_id, action, target, details)
  values (
    null,
    'daily_rollups_refreshed',
    'analytics_daily_rollups',
    jsonb_build_object(
      'start_date', p_start_date,
      'end_date', p_end_date,
      'span_days', v_span_days,
      'rows_upserted', v_upserted,
      'rows_suppressed', v_suppressed,
      'k_threshold', v_k_threshold,
      'complementary_suppression', true
    )
  );

  return jsonb_build_object(
    'ok', true,
    'start_date', p_start_date,
    'end_date', p_end_date,
    'rows_upserted', v_upserted,
    'rows_suppressed', v_suppressed,
    'k_threshold', v_k_threshold,
    'complementary_suppression', true
  );
end;
$$;

revoke all on function public.refresh_analytics_daily_rollups(date, date) from public, anon, authenticated;
grant execute on function public.refresh_analytics_daily_rollups(date, date) to service_role;


-- =============================================================================
-- 9. R2-02 / R3-02 / R4-01: TRUSTED SERVER-DERIVED REPORTING DOMAIN,
--    PERSISTENT CROSS-REQUEST DISCLOSURE-CONTROL LEDGER & GATEWAY RPC
--    * R4-01: Removes ALL caller control over governance_scope. Canonical scope
--      is derived strictly from server-side public.analytics_reporting_domains.
--      Missing or inactive configuration fails closed (TRUSTED_SCOPE_CONFIG_MISSING).
--    * Serializes concurrent callers via pg_advisory_xact_lock on canonical scope.
--    * Blocks daily+weekly, daily+monthly, weekly+monthly, reverse ordering,
--      shifted/nested, and alternate report-shape/metric combinations over
--      overlapping dates across all sessions and consumers.
--    * Strictly service_role only (NO widening of grants to anon/authenticated).
-- =============================================================================
create table if not exists public.analytics_reporting_domains (
  domain_key text primary key,
  canonical_scope text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (domain_key = 'qcoach_analytics_v1' and canonical_scope = 'canonical_qcoach_reporting')
);

insert into public.analytics_reporting_domains (domain_key, canonical_scope, is_active)
values ('qcoach_analytics_v1', 'canonical_qcoach_reporting', true)
on conflict (domain_key) do nothing;

alter table public.analytics_reporting_domains enable row level security;

revoke all on table public.analytics_reporting_domains from public, anon, authenticated;
grant select on table public.analytics_reporting_domains to service_role;

comment on table public.analytics_reporting_domains is
  'Server-side authoritative mapping for the single canonical disclosure-control reporting scope. Read-only for service_role reporting gateway; untrusted roles have zero access.';

create table if not exists public.analytics_disclosure_ledger (
  id bigserial primary key,
  governance_scope text not null check (governance_scope = 'canonical_qcoach_reporting'),
  dataset_key text not null default 'analytics_events',
  window_policy text not null check (window_policy in ('utc_day', 'iso_week', 'utc_month')),
  bucket_start date not null,
  bucket_end date not null check (bucket_end >= bucket_start),
  report_shape text not null default 'metric_by_instrument_segment',
  metric_id text not null,
  consumer_id text not null default 'service_role',
  released_at timestamptz not null default now(),
  unique (governance_scope, dataset_key, window_policy, bucket_start, bucket_end, report_shape, metric_id)
);

create index if not exists idx_analytics_disclosure_ledger_scope_dates
  on public.analytics_disclosure_ledger (governance_scope, dataset_key, bucket_start, bucket_end);

alter table public.analytics_disclosure_ledger enable row level security;

-- R3-02 / R4-01: Close direct bypass on analytics_daily_rollups so all reporting goes through the disclosure gateway
revoke all on table public.analytics_daily_rollups from public, anon, authenticated;
grant select, insert, update, delete on table public.analytics_daily_rollups to service_role;

revoke all on table public.analytics_disclosure_ledger from public, anon, authenticated;
grant select, insert on table public.analytics_disclosure_ledger to service_role;
grant usage, select on sequence public.analytics_disclosure_ledger_id_seq to service_role;

comment on table public.analytics_disclosure_ledger is
  'Append-only server-side disclosure-control ledger governing cross-request rollup releases under the single canonical server-derived scope. Restricted to service_role; retention/reset requires Ops and Privacy governance approval.';

-- Remove ALL prior overloads so no caller-controlled scope signature or bypass exists
drop function if exists public.get_safe_analytics_rollup_window(text, date, text);
drop function if exists public.get_safe_analytics_rollup_window(text, date, text, text, text, text);

create or replace function public.get_safe_analytics_rollup_window(
  p_window_policy text,
  p_bucket_start date,
  p_metric_id text,
  p_report_shape text default 'metric_by_instrument_segment',
  p_consumer_id text default 'service_role'
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_policy text := btrim(coalesce(p_window_policy, ''));
  v_metric text := btrim(coalesce(p_metric_id, ''));
  v_shape text := btrim(coalesce(p_report_shape, 'metric_by_instrument_segment'));
  v_consumer text := left(btrim(coalesce(p_consumer_id, 'service_role')), 120);
  v_scope text;
  v_dataset constant text := 'analytics_events';
  v_bucket_end date;
  v_k_threshold constant int := 10;
  v_parent_count int := 0;
  v_parent_suppressed boolean := true;
  v_cells jsonb := '[]'::jsonb;
  v_idempotent boolean := false;
  v_conflict record;
begin
  if p_bucket_start is null or length(v_metric) = 0 then
    raise exception 'p_bucket_start and p_metric_id are required' using errcode = '22023';
  end if;

  if v_shape not in ('metric_by_instrument_segment', 'instrument_overview', 'experiment_variants') then
    raise exception 'Unsupported report_shape: must be metric_by_instrument_segment, instrument_overview, or experiment_variants' using errcode = '22023';
  end if;

  -- R4-01: Derive canonical governance scope strictly from trusted server-side table (fail closed if missing/inactive)
  select d.canonical_scope
  into v_scope
  from public.analytics_reporting_domains d
  where d.domain_key = 'qcoach_analytics_v1'
    and d.is_active = true;

  if v_scope is null or length(btrim(v_scope)) = 0 then
    raise exception 'TRUSTED_SCOPE_CONFIG_MISSING: authoritative reporting domain configuration missing or inactive'
      using errcode = 'P0001';
  end if;

  if v_policy = 'utc_day' then
    v_bucket_end := p_bucket_start;
  elsif v_policy = 'iso_week' then
    if extract(isodow from p_bucket_start)::int <> 1 then
      raise exception 'iso_week bucket must start on Monday (ISODOW=1)' using errcode = '22023';
    end if;
    v_bucket_end := p_bucket_start + 6;
  elsif v_policy = 'utc_month' then
    if extract(day from p_bucket_start)::int <> 1 then
      raise exception 'utc_month bucket must start on day 1 of the month' using errcode = '22023';
    end if;
    v_bucket_end := (date_trunc('month', p_bucket_start)::date + interval '1 month - 1 day')::date;
  else
    raise exception 'Unsupported window policy: must be utc_day, iso_week, or utc_month' using errcode = '22023';
  end if;

  if v_bucket_end > (current_date + 1) then
    raise exception 'Window end cannot exceed current_date + 1' using errcode = '22023';
  end if;

  -- R4-01: Serialize all disclosure checks and ledger writes on the canonical trusted scope
  perform pg_advisory_xact_lock(hashtextextended('m6_4_disclosure:' || v_scope || ':' || v_dataset, 0));

  -- Check for exact idempotent repeat (releases zero new information)
  if exists (
    select 1
    from public.analytics_disclosure_ledger l
    where l.governance_scope = v_scope
      and l.dataset_key = v_dataset
      and l.window_policy = v_policy
      and l.bucket_start = p_bucket_start
      and l.bucket_end = v_bucket_end
      and l.report_shape = v_shape
      and l.metric_id = v_metric
  ) then
    v_idempotent := true;
  else
    -- Reject ANY overlapping release with different granularity, shape, metric, or bounds
    select l.window_policy, l.bucket_start, l.bucket_end, l.report_shape, l.metric_id
    into v_conflict
    from public.analytics_disclosure_ledger l
    where l.governance_scope = v_scope
      and l.dataset_key = v_dataset
      and l.bucket_start <= v_bucket_end
      and l.bucket_end >= p_bucket_start
    limit 1;

    if found then
      if v_conflict.window_policy <> v_policy then
        raise exception 'DISCLOSURE_GRANULARITY_CONFLICT: requested % [%..%] overlaps released % [%..%]',
          v_policy, p_bucket_start, v_bucket_end, v_conflict.window_policy, v_conflict.bucket_start, v_conflict.bucket_end
          using errcode = 'P0001';
      elsif v_conflict.report_shape <> v_shape or v_conflict.metric_id <> v_metric then
        raise exception 'DISCLOSURE_ALTERNATE_SHAPE_OR_METRIC_BLOCKED: requested (%, %) overlaps released (%, %) on [%..%]',
          v_shape, v_metric, v_conflict.report_shape, v_conflict.metric_id, v_conflict.bucket_start, v_conflict.bucket_end
          using errcode = 'P0001';
      else
        raise exception 'DISCLOSURE_OVERLAPPING_WINDOW_BLOCKED: requested [%..%] overlaps released [%..%]',
          p_bucket_start, v_bucket_end, v_conflict.bucket_start, v_conflict.bucket_end
          using errcode = 'P0001';
      end if;
    end if;

    insert into public.analytics_disclosure_ledger (
      governance_scope, dataset_key, window_policy, bucket_start, bucket_end, report_shape, metric_id, consumer_id
    ) values (
      v_scope, v_dataset, v_policy, p_bucket_start, v_bucket_end, v_shape, v_metric, v_consumer
    );
  end if;

  with eligible_events as (
    select
      case
        when v_shape = 'experiment_variants' then 'all'
        else coalesce(e.instrument_id, 'all')
      end as instrument_id,
      case
        when v_shape = 'instrument_overview' then 'all'
        when e.event_name = 'experiment.exposed' then
          left(coalesce(e.metadata->>'experiment_key', 'unknown') || ':' || coalesce(e.metadata->>'variant_key', 'unknown'), 96)
        else 'all'
      end as segment_key,
      e.user_id
    from public.analytics_events e
    join public.account_analytics_preferences p
      on p.user_id = e.user_id
    where (e.client_occurred_at at time zone 'UTC')::date between p_bucket_start and v_bucket_end
      and e.event_name = v_metric
      and p.analytics_consent = true
      and p.age_band_flag <> 'minor_restricted'
      and (
        e.event_name <> 'experiment.exposed'
        or (p.experiment_consent = true and p.age_band_flag = 'adult')
      )
  ),
  parent_distinct as (
    select count(distinct user_id)::int as cnt from eligible_events
  ),
  child_agg as (
    select
      instrument_id,
      segment_key,
      count(distinct user_id)::int as learner_count,
      count(*)::int as event_count
    from eligible_events
    group by instrument_id, segment_key
  ),
  child_ranked as (
    select
      c.*,
      (c.learner_count < v_k_threshold) as primary_suppressed,
      count(*) filter (where c.learner_count < v_k_threshold) over () as primary_suppressed_cnt,
      row_number() over (
        partition by (c.learner_count >= v_k_threshold)
        order by c.learner_count asc, c.instrument_id asc, c.segment_key asc
      ) as rn_within_bucket
    from child_agg c
  ),
  child_final as (
    select
      instrument_id,
      segment_key,
      learner_count,
      event_count,
      (
        primary_suppressed
        or (primary_suppressed_cnt = 1 and not primary_suppressed and rn_within_bucket = 1)
      ) as final_suppressed
    from child_ranked
  ),
  summary as (
    select
      (select cnt from parent_distinct) as p_cnt,
      coalesce((select count(*) from child_final where not final_suppressed), 0) as rep_cnt,
      coalesce((select count(*) from child_final where final_suppressed), 0) as sup_cnt,
      coalesce((select sum(learner_count) from child_final where not final_suppressed), 0) as vis_sum,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'instrument_id', instrument_id,
          'segment_key', segment_key,
          'suppressed', final_suppressed,
          'learner_count', case when final_suppressed then null else learner_count end,
          'event_count', case when final_suppressed then null else event_count end
        ) order by instrument_id, segment_key)
        from child_final
      ), '[]'::jsonb) as cells_json
  )
  select
    p_cnt,
    (
      p_cnt < v_k_threshold
      or rep_cnt = 0
      or (sup_cnt > 0 and (p_cnt - vis_sum) < v_k_threshold)
    ),
    cells_json
  into v_parent_count, v_parent_suppressed, v_cells
  from summary;

  return jsonb_build_object(
    'ok', true,
    'authoritative', true,
    'governance_scope', v_scope,
    'report_shape', v_shape,
    'idempotent_repeat', v_idempotent,
    'window_policy', v_policy,
    'bucket_start', p_bucket_start,
    'bucket_end', v_bucket_end,
    'metric_id', v_metric,
    'k_threshold', v_k_threshold,
    'parent_suppressed', v_parent_suppressed,
    'parent_unique_accounts', case when v_parent_suppressed then null else v_parent_count end,
    'cells', v_cells
  );
end;
$$;

revoke all on function public.get_safe_analytics_rollup_window(text, date, text, text, text) from public, anon, authenticated;
grant execute on function public.get_safe_analytics_rollup_window(text, date, text, text, text) to service_role;

-- =============================================================================
-- 10. R2-05: ACCURATE PRIVACY CLASSIFICATION COMMENTS ON AUDIT LOG
-- =============================================================================
comment on table public.analytics_governance_audit_log is
  'Append-only governance and consent audit log. Restricted to service_role and verified admins (RLS). Contains account-linked pseudonymous personal data (actor_user_id) for consent/governance accountability; not anonymous.';
comment on column public.analytics_governance_audit_log.actor_user_id is
  'Account-linked pseudonymous personal data (UUID referencing public.profiles.id with ON DELETE SET NULL). Purpose-limited to consent and governance auditability; set to NULL when the account profile is deleted. Retention period subject to Counsel and Privacy review.';

commit;
