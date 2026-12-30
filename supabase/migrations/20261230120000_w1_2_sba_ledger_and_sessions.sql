-- =============================================================================
-- LOCAL IMPLEMENTATION AUTHORISED — NOT AUTHORISED FOR HOSTED APPLICATION; do not apply to hosted Supabase without separate Product Owner authorisation and closed external gates. — DO NOT APPLY TO ANY DATABASE
-- =============================================================================
-- QCoach Studio W1.2-SBA (R7) — Proposed Schema Design (Part 1: Private Schema,
-- Roles, Tables, Constraints, Indexes & Immutability Triggers)
--
-- GOVERNANCE:
--   * Design proposal only (W1.2-SBA-R5). Requires Product Owner approval of
--     DEC-SBA-01..DEC-SBA-10, Counsel/Privacy retention/deletion sign-off, live
--     Supabase read-only reconciliation (E0-T1), and explicit implementation
--     authorisation before any DDL is applied.
--   * Does NOT modify public.drill_scorecards, public.profiles, or M0/M2 tables.
--   * R3-02: Backend-only write RPCs live in private schema sba_internal (NOT
--     exposed to PostgREST / anon / authenticated).
--   * R2-01 / R3-09: Phase 1 structurally permits only trust_level = 'server_attested' (never independent server verification)
--     and non-client score origins; ZERO direct DML for anon, authenticated,
--     and service_role.
--   * R2-02 / R3-08: Immutability triggers on BOTH assessment_evidence_ledger and
--     assessment_evidence_supersessions (plus sba_privacy_purge_audit); zero GUC
--     bypass; purge audit records database_session_role + database_effective_role
--     and classifies target_user_id_sha256 as pseudonymised identifier data.
--   * R2-03: ON DELETE RESTRICT on session_id prevents consumed-session cascade.
-- =============================================================================

-- 0. Dedicated Non-Login Owner & Operational Roles (R2-01, R2-02, R3-08, R3-09)
-- Feasibility of creating NOLOGIN roles in hosted Supabase is verified in E0-T1.
do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'sba_definer_owner') then
    create role sba_definer_owner nologin noinherit nobypassrls;
  end if;
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'sba_purge_owner') then
    create role sba_purge_owner nologin noinherit nobypassrls;
  end if;
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'sba_privacy_ops') then
    create role sba_privacy_ops nologin noinherit nobypassrls;
  end if;
  -- R4-09 (PUR-R4-05): Concrete least-privilege login principal for controlled privacy ops runner.
  -- NOINHERIT requires explicit `SET LOCAL ROLE sba_privacy_ops;` inside an audited transaction.
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'sba_privacy_runner') then
    create role sba_privacy_runner login nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
  end if;
  grant sba_privacy_ops to sba_privacy_runner;
end;
$$;

-- Private backend-only schema (NOT exposed in PostgREST db_schemas; R3-02)
create schema if not exists sba_internal authorization sba_definer_owner;
revoke all on schema sba_internal from public, anon, authenticated;
grant usage on schema sba_internal to service_role, sba_definer_owner, sba_purge_owner, sba_privacy_ops;

-- 1. Canonical Server-Side Task & Rubric Catalog
create table if not exists public.assessment_task_catalog (
  instrument_id text not null
    check (instrument_id in ('ukulele','guitar','piano','bass','harmonica','harmonium')),
  task_id text not null check (length(btrim(task_id)) between 1 and 128),
  rubric_id text not null check (length(btrim(rubric_id)) between 1 and 128),
  rubric_version text not null default 'v1' check (length(btrim(rubric_version)) between 1 and 32),
  pass_score int not null check (pass_score between 0 and 100),
  min_confidence text not null default 'medium' check (min_confidence in ('medium','high')),
  evidence_class_allowed text not null default 'audio_independent'
    check (evidence_class_allowed in ('audio_independent','non_audio_task')),
  competency_bundle_id text not null check (length(btrim(competency_bundle_id)) between 1 and 128),
  competency_ids text[] not null check (cardinality(competency_ids) >= 1),
  min_duration_ms int not null default 3000 check (min_duration_ms between 0 and 600000),
  calibration_status text not null default 'provisional_uncalibrated'
    check (calibration_status in ('provisional_uncalibrated','t0_calibrated','retired')),
  sba_enabled boolean not null default false,
  status text not null default 'active' check (status in ('active','retired')),
  updated_at timestamptz not null default now(),
  primary key (instrument_id, task_id, rubric_version)
);

-- 2. Short-Lived Server-Issued Challenge Sessions
-- R3-06: nonce_hash stores SHA-256(32 raw challenge bytes) where wire encoding is 64 lowercase hex chars.
-- R3-09 (STATE-01): Expiry is evaluated dynamically via (expires_at <= now()); no rolled-back status update.
create table if not exists public.assessment_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  instrument_id text not null
    check (instrument_id in ('ukulele','guitar','piano','bass','harmonica','harmonium')),
  task_id text not null,
  rubric_id text not null,
  rubric_version text not null,
  bound_pass_score int not null check (bound_pass_score between 0 and 100),
  bound_min_confidence text not null check (bound_min_confidence in ('medium','high')),
  bound_evidence_class_allowed text not null
    check (bound_evidence_class_allowed in ('audio_independent','non_audio_task')),
  bound_competency_bundle_id text not null,
  bound_competency_ids text[] not null check (cardinality(bound_competency_ids) >= 1),
  bound_min_duration_ms int not null default 3000 check (bound_min_duration_ms between 0 and 600000),
  requested_mode text not null check (requested_mode in ('independent','guided')),
  nonce_hash bytea not null unique check (octet_length(nonce_hash) = 32),
  status text not null default 'issued' check (status in ('issued','consumed','revoked')),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null check (expires_at > issued_at),
  consumed_at timestamptz,
  client_app_version text check (client_app_version is null or length(client_app_version) <= 64),
  check ((status = 'consumed' and consumed_at is not null) or (status <> 'consumed' and consumed_at is null))
);

create index if not exists idx_sba_sessions_user_status
  on public.assessment_sessions (user_id, status, expires_at desc);

create index if not exists idx_sba_sessions_cleanup_expired
  on public.assessment_sessions (expires_at asc)
  where status = 'issued';

-- 3. Canonical Append-Only Assessment Evidence Ledger
create table if not exists public.assessment_evidence_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  session_id uuid not null unique references public.assessment_sessions(id) on delete restrict,
  idempotency_key uuid not null,
  -- R3-02: Computed authoritatively inside PostgreSQL by sba_internal.compute_canonical_payload_sha256().
  payload_sha256 bytea not null check (octet_length(payload_sha256) = 32),

  instrument_id text not null
    check (instrument_id in ('ukulele','guitar','piano','bass','harmonica','harmonium')),
  task_id text not null,
  rubric_id text not null,
  rubric_version text not null,
  bound_pass_score int not null check (bound_pass_score between 0 and 100),
  competency_bundle_id text not null,
  competency_ids text[] not null check (cardinality(competency_ids) >= 1),

  -- Phase 1 structural trust boundary: future server_verified requires Phase 2+ migration.
  trust_level text not null check (trust_level = 'server_attested'),
  score_origin text not null check (score_origin = 'client_calculated'),

  evidence_class text not null
    check (evidence_class in ('audio_independent','audio_guided','non_audio_task','self_check')),
  effective_mode text not null check (effective_mode in ('independent','guided')),

  claimed_score int not null check (claimed_score between 0 and 100),
  claimed_confidence text not null check (claimed_confidence in ('high','medium','low','unassessable')),
  claimed_musical_outcome text not null check (length(btrim(claimed_musical_outcome)) between 1 and 64),
  assistance_used jsonb not null check (jsonb_typeof(assistance_used) = 'object'),
  interrupted boolean not null,
  interruption_reasons text[] not null default '{}'::text[],
  metrics_summary jsonb not null default '{}'::jsonb check (jsonb_typeof(metrics_summary) = 'object'),

  -- Server-derived protocol & rule check result (NOT independent musical verification)
  server_rule_passed boolean not null,
  qualifies_for_mastery boolean not null,
  disqualification_reasons text[] not null default '{}'::text[],

  received_at timestamptz not null default now(),
  practice_session_bucket_id text not null check (length(btrim(practice_session_bucket_id)) between 1 and 64),

  client_duration_ms int check (client_duration_ms between 0 and 1800000),
  client_reported_at timestamptz,

  raw_audio_retained boolean not null default false check (raw_audio_retained = false),
  raw_audio_uploaded boolean not null default false check (raw_audio_uploaded = false),

  check (not qualifies_for_mastery or (server_rule_passed and evidence_class = 'audio_independent' and effective_mode = 'independent' and not interrupted)),

  unique (user_id, idempotency_key)
);

create index if not exists idx_sba_ledger_user_inst_bundle_time
  on public.assessment_evidence_ledger (user_id, instrument_id, competency_bundle_id, received_at asc);

create index if not exists idx_sba_ledger_user_received_desc
  on public.assessment_evidence_ledger (user_id, received_at desc, id desc);

-- 4. Append-Only Supersessions / Invalidations
create table if not exists public.assessment_evidence_supersessions (
  id uuid primary key default gen_random_uuid(),
  superseded_ledger_id uuid not null unique
    references public.assessment_evidence_ledger(id) on delete restrict,
  replacement_ledger_id uuid
    references public.assessment_evidence_ledger(id) on delete restrict,
  reason_code text not null
    check (reason_code in ('rubric_defect','abuse_revocation','duplicate_remediation','admin_correction')),
  reason_note text check (reason_note is null or length(reason_note) <= 1000),
  actor_user_id uuid not null,
  created_at timestamptz not null default now(),
  check (replacement_ledger_id is null or replacement_ledger_id <> superseded_ledger_id)
);

create index if not exists idx_sba_supersessions_replacement
  on public.assessment_evidence_supersessions (replacement_ledger_id)
  where replacement_ledger_id is not null;

-- 5. Server-Computed Mastery & 7-Day UTC Retention Projection
create table if not exists public.assessment_mastery_projections (
  user_id uuid not null references public.profiles(id) on delete restrict,
  instrument_id text not null
    check (instrument_id in ('ukulele','guitar','piano','bass','harmonica','harmonium')),
  competency_bundle_id text not null,
  mastery_state text not null
    check (mastery_state in (
      'not_started',
      'practised',
      'independently_demonstrated',
      'mastery_confirmed',
      'retention_pending',
      'retention_confirmed',
      'needs_review'
    )),
  highest_trust_level text not null
    check (highest_trust_level in ('none','server_attested')),
  qualifying_demo_count int not null default 0 check (qualifying_demo_count >= 0),
  distinct_session_demo_count int not null default 0 check (distinct_session_demo_count >= 0),
  first_demo_ledger_id uuid references public.assessment_evidence_ledger(id) on delete restrict,
  second_demo_ledger_id uuid references public.assessment_evidence_ledger(id) on delete restrict,
  second_demo_received_at timestamptz,
  retention_eligible_at timestamptz,
  latest_retention_ledger_id uuid references public.assessment_evidence_ledger(id) on delete restrict,
  latest_retention_outcome text
    check (latest_retention_outcome is null or latest_retention_outcome in ('passed','failed','skipped')),
  blocks_guided_path boolean not null default false check (blocks_guided_path = false),
  recomputed_at timestamptz not null default now(),
  primary key (user_id, instrument_id, competency_bundle_id)
);

-- 6. Internal Per-User Fixed-Window UTC Rate-Limit Buckets (R3-05)
-- Incremented in an independent committed transaction before business RPC execution.
create table if not exists public.sba_rate_limit_buckets (
  user_id uuid not null references public.profiles(id) on delete restrict,
  action text not null check (action in ('session_start','attempt_submit','supersede_attempt')),
  window_start timestamptz not null,
  hit_count int not null default 1 check (hit_count >= 1),
  primary key (user_id, action, window_start)
);

create index if not exists idx_sba_rate_limit_window_cleanup
  on public.sba_rate_limit_buckets (window_start asc);

-- 7. Append-Only Privacy Purge Audit Log (DEC-SBA-07: Keyed HMAC-SHA256 Pseudonymisation)
-- NOTE: target_user_id_hmac is PSEUDONYMISED keyed HMAC-SHA256(secret[hmac_key_version], target_user_id)
-- (NOT anonymous; never plaintext UUID; never unkeyed SHA-256).
-- Secret custody: retrieved at runtime from managed Supabase Vault/KMS (never stored in SQL or repo).
-- database_session_role records PostgreSQL session_user; human operator identity is linked
-- externally via operator_ticket_ref (strictly regex-bounded to prevent PII entry).
create table if not exists public.sba_privacy_purge_audit (
  id uuid primary key default gen_random_uuid(),
  target_user_id_hmac bytea not null check (octet_length(target_user_id_hmac) = 32),
  hmac_key_version text not null check (hmac_key_version ~ '^v[0-9]{1,6}$'),
  operator_ticket_ref text not null check (operator_ticket_ref ~ '^[A-Z]{2,8}-[0-9]{1,8}$'),
  database_session_role text not null,
  database_effective_role text not null,
  rows_deleted jsonb not null check (jsonb_typeof(rows_deleted) = 'object'),
  purged_at timestamptz not null default now()
);

-- 8. Immutability Guard Trigger Function (R2-02, R3-08, PUR-04, PUR-05)
-- Strictly blocks ALL UPDATEs; blocks ALL DELETEs except when current_user = 'sba_purge_owner'.
-- Ignores all caller-settable GUCs.
create or replace function sba_internal.prevent_immutable_table_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'SBA_IMMUTABLE_VIOLATION: %.% is strictly append-only; UPDATE is prohibited.',
      tg_table_schema, tg_table_name
      using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    if tg_table_name = 'sba_privacy_purge_audit' then
      raise exception 'SBA_IMMUTABLE_VIOLATION: %.% cannot be deleted.',
        tg_table_schema, tg_table_name
        using errcode = '42501';
    end if;

    if current_user = 'sba_purge_owner' then
      return old;
    end if;

    raise exception 'SBA_IMMUTABLE_VIOLATION: %.% is strictly append-only; direct DELETE is prohibited.',
      tg_table_schema, tg_table_name
      using errcode = '42501';
  end if;

  return null;
end;
$$;

alter function sba_internal.prevent_immutable_table_mutation() owner to sba_definer_owner;

drop trigger if exists trg_sba_ledger_immutable on public.assessment_evidence_ledger;
create trigger trg_sba_ledger_immutable
  before update or delete on public.assessment_evidence_ledger
  for each row execute function sba_internal.prevent_immutable_table_mutation();

drop trigger if exists trg_sba_supersessions_immutable on public.assessment_evidence_supersessions;
create trigger trg_sba_supersessions_immutable
  before update or delete on public.assessment_evidence_supersessions
  for each row execute function sba_internal.prevent_immutable_table_mutation();

drop trigger if exists trg_sba_purge_audit_immutable on public.sba_privacy_purge_audit;
create trigger trg_sba_purge_audit_immutable
  before update or delete on public.sba_privacy_purge_audit
  for each row execute function sba_internal.prevent_immutable_table_mutation();
