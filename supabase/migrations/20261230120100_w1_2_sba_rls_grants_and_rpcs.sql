-- =============================================================================
-- LOCAL IMPLEMENTATION AUTHORISED — NOT AUTHORISED FOR HOSTED APPLICATION; do not apply to hosted Supabase without separate Product Owner authorisation and closed external gates. — DO NOT APPLY TO ANY DATABASE
-- =============================================================================
-- QCoach Studio W1.2-SBA (R7) — Proposed RLS, Least-Privilege Grants &
-- Complete Hardened SECURITY DEFINER RPC Bodies (R5-01..R5-05)
--
-- GLOBAL LOCK ORDER (CON-10 — DEADLOCK-FREE):
--   Level 1: Per-user bucket lock       hashtextextended('sba_user_bucket:' || uid, 0)
--   Level 2: Session row lock           assessment_sessions FOR UPDATE
--   Level 3: Supersession graph lock    hashtextextended('sba_sup_graph:' || uid|inst|bundle, 0)
--   Level 4: Projection lock            hashtextextended('sba_proj:' || uid|inst|bundle, 0)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Table Ownership & RLS Enablement
-- -----------------------------------------------------------------------------
alter table public.assessment_task_catalog owner to sba_definer_owner;
alter table public.assessment_sessions owner to sba_definer_owner;
alter table public.assessment_evidence_ledger owner to sba_definer_owner;
alter table public.assessment_evidence_supersessions owner to sba_definer_owner;
alter table public.assessment_mastery_projections owner to sba_definer_owner;
alter table public.sba_rate_limit_buckets owner to sba_definer_owner;
alter table public.sba_privacy_purge_audit owner to sba_purge_owner;

alter table public.assessment_task_catalog enable row level security;
alter table public.assessment_sessions enable row level security;
alter table public.assessment_evidence_ledger enable row level security;
alter table public.assessment_evidence_supersessions enable row level security;
alter table public.assessment_mastery_projections enable row level security;
alter table public.sba_rate_limit_buckets enable row level security;
alter table public.sba_privacy_purge_audit enable row level security;

-- -----------------------------------------------------------------------------
-- 2. Least-Privilege Table Grants (ZERO direct DML for anon/authenticated/service_role)
-- -----------------------------------------------------------------------------
revoke all on table
  public.assessment_task_catalog,
  public.assessment_sessions,
  public.assessment_evidence_ledger,
  public.assessment_evidence_supersessions,
  public.assessment_mastery_projections,
  public.sba_rate_limit_buckets,
  public.sba_privacy_purge_audit
from public, anon, authenticated, service_role;

grant select on table
  public.assessment_task_catalog,
  public.assessment_sessions,
  public.assessment_evidence_ledger,
  public.assessment_evidence_supersessions,
  public.assessment_mastery_projections
to authenticated;

grant select on table
  public.assessment_task_catalog
to service_role;

-- Least-privilege column-level SELECT on public.profiles so sba_internal.supersede_attempt
-- (owned by sba_definer_owner) can verify admin role server-side.
grant select (id, role) on table public.profiles to sba_definer_owner;

grant select, delete on table
  public.assessment_mastery_projections,
  public.assessment_evidence_supersessions,
  public.assessment_evidence_ledger,
  public.assessment_sessions,
  public.sba_rate_limit_buckets
to sba_purge_owner;

-- -----------------------------------------------------------------------------
-- 3. Granular SELECT-Only RLS Policies (initPlan-optimized)
-- -----------------------------------------------------------------------------
create policy "Authenticated read active task catalog"
  on public.assessment_task_catalog for select to authenticated
  using (status = 'active');

create policy "Users read own assessment sessions"
  on public.assessment_sessions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Admins read all assessment sessions"
  on public.assessment_sessions for select to authenticated
  using ((select public.is_admin()));

create policy "Users read own evidence ledger"
  on public.assessment_evidence_ledger for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Admins read all evidence ledger"
  on public.assessment_evidence_ledger for select to authenticated
  using ((select public.is_admin()));

create policy "Users read own evidence supersessions"
  on public.assessment_evidence_supersessions for select to authenticated
  using (exists (
    select 1 from public.assessment_evidence_ledger l
    where l.id = superseded_ledger_id and l.user_id = (select auth.uid())
  ));
create policy "Admins read all evidence supersessions"
  on public.assessment_evidence_supersessions for select to authenticated
  using ((select public.is_admin()));

create policy "Users read own mastery projections"
  on public.assessment_mastery_projections for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Admins read all mastery projections"
  on public.assessment_mastery_projections for select to authenticated
  using ((select public.is_admin()));

-- R4-01 (PUR-R4-01, PUR-R4-03): Explicit least-privilege role-targeted RLS policies for sba_purge_owner.
-- Zero BYPASSRLS grant; zero purge access for authenticated, service_role, anon, or PUBLIC.
create policy "Purge owner select mastery projections"
  on public.assessment_mastery_projections for select to sba_purge_owner
  using (true);
create policy "Purge owner delete mastery projections"
  on public.assessment_mastery_projections for delete to sba_purge_owner
  using (true);

create policy "Purge owner select evidence supersessions"
  on public.assessment_evidence_supersessions for select to sba_purge_owner
  using (true);
create policy "Purge owner delete evidence supersessions"
  on public.assessment_evidence_supersessions for delete to sba_purge_owner
  using (true);

create policy "Purge owner select evidence ledger"
  on public.assessment_evidence_ledger for select to sba_purge_owner
  using (true);
create policy "Purge owner delete evidence ledger"
  on public.assessment_evidence_ledger for delete to sba_purge_owner
  using (true);

create policy "Purge owner select assessment sessions"
  on public.assessment_sessions for select to sba_purge_owner
  using (true);
create policy "Purge owner delete assessment sessions"
  on public.assessment_sessions for delete to sba_purge_owner
  using (true);

create policy "Purge owner select rate limit buckets"
  on public.sba_rate_limit_buckets for select to sba_purge_owner
  using (true);
create policy "Purge owner delete rate limit buckets"
  on public.sba_rate_limit_buckets for delete to sba_purge_owner
  using (true);

create policy "Privacy ops read purge audit"
  on public.sba_privacy_purge_audit for select to sba_privacy_ops
  using (true);

grant select on table public.sba_privacy_purge_audit to sba_privacy_ops;

-- -----------------------------------------------------------------------------
-- 4. Independent Committed Rate-Limit RPC (R3-05, RL-01..RL-08)
--    Called by Edge Function in Step 1 (its OWN auto-committed transaction)
--    BEFORE Step 2 business RPC. Never raises on over-limit so counter ALWAYS
--    commits and persists even if Step 2 fails/rolls back.
--    NOTE: Rate limiting is an abuse/cost control, NOT an identity-proof mechanism.
-- -----------------------------------------------------------------------------
create or replace function sba_internal.consume_rate_limit(
  p_actor_user_id uuid,
  p_action text,
  p_limit int,
  p_window_seconds int default 60
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_epoch bigint;
  v_window_start timestamptz;
  v_reset_at timestamptz;
  v_hits int;
begin
  if p_actor_user_id is null
     or p_action not in ('session_start','attempt_submit','supersede_attempt')
     or p_limit < 1
     or p_window_seconds < 1 then
    raise exception 'INVALID_RATE_LIMIT_ARGS' using errcode = '22023';
  end if;

  v_epoch := floor(extract(epoch from v_now))::bigint;
  v_window_start := pg_catalog.to_timestamp((v_epoch / p_window_seconds) * p_window_seconds);
  v_reset_at := v_window_start + make_interval(secs => p_window_seconds);

  insert into public.sba_rate_limit_buckets (user_id, action, window_start, hit_count)
  values (p_actor_user_id, p_action, v_window_start, 1)
  on conflict (user_id, action, window_start)
  do update set hit_count = public.sba_rate_limit_buckets.hit_count + 1
  returning hit_count into v_hits;

  return jsonb_build_object(
    'allowed', (v_hits <= p_limit),
    'currentHits', v_hits,
    'limit', p_limit,
    'windowStartUtc', v_window_start,
    'resetAtUtc', v_reset_at
  );
end;
$$;

alter function sba_internal.consume_rate_limit(uuid, text, int, int) owner to sba_definer_owner;
revoke all on function sba_internal.consume_rate_limit(uuid, text, int, int) from public, anon, authenticated, service_role;
grant execute on function sba_internal.consume_rate_limit(uuid, text, int, int) to service_role;

-- -----------------------------------------------------------------------------
-- 5. DB-Authoritative Canonical Payload SHA-256 (R3-02, TR-02, TR-10)
--    Single authoritative canonicalization at the database boundary.
--    Excludes advisory clientReportedAt; normalizes omitted optionals, sorted keys,
--    sorted/deduplicated interruptionReasons, and UTF-8 bytes.
-- -----------------------------------------------------------------------------
create or replace function sba_internal.compute_canonical_payload_sha256(
  p_session_id uuid,
  p_attempt jsonb
)
returns bytea
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_assistance_canon jsonb;
  v_metrics_canon jsonb;
  v_reasons_canon jsonb;
  v_duration jsonb;
  v_canonical_obj jsonb;
begin
  -- R4-06 (CAN-R4-01..07): Lossless DB-authoritative canonicalization over PostgreSQL JSONB.
  -- ZERO regex whitespace rewriting: string literals containing '": ', ', "', quotes,
  -- backslashes, or Unicode are preserved verbatim by PostgreSQL jsonb::text.
  -- Rules:
  --   * assistanceUsed: all 8 explicit boolean flags preserved verbatim.
  --   * metricsSummary: numeric normalization (-0 -> 0; integral decimals/exponents -> integer;
  --     fractional values -> trim_scale).
  --   * interruptionReasons: exact array order preserved (duplicates rejected during validation).
  --   * clientDurationMs: omitted and explicit null both canonicalize to JSON null.
  --   * clientReportedAt: advisory field excluded from canonical idempotency digest.
  --   * Strings: preserved verbatim in UTF-8 without silent Unicode NFC/NFD mutation.

  select coalesce(
    (select jsonb_object_agg(k, v)
       from jsonb_each(coalesce(p_attempt->'assistanceUsed', '{}'::jsonb)) as t(k, v)),
    '{}'::jsonb
  ) into v_assistance_canon;

  select coalesce(
    (select jsonb_object_agg(
              k,
              case
                when (v::text)::numeric = 0 then to_jsonb(0)
                when (v::text)::numeric = trunc((v::text)::numeric) then to_jsonb(((v::text)::numeric)::bigint)
                else to_jsonb(trim_scale((v::text)::numeric))
              end
            )
       from jsonb_each(coalesce(p_attempt->'metricsSummary', '{}'::jsonb)) as t(k, v)),
    '{}'::jsonb
  ) into v_metrics_canon;

  -- Preserve exact array order (duplicates already rejected in submit_attested_attempt)
  v_reasons_canon := coalesce(p_attempt->'interruptionReasons', '[]'::jsonb);

  v_duration := case
    when p_attempt ? 'clientDurationMs' and jsonb_typeof(p_attempt->'clientDurationMs') = 'number'
    then to_jsonb(((p_attempt->>'clientDurationMs')::numeric)::bigint)
    else 'null'::jsonb
  end;

  -- PostgreSQL jsonb_build_object::text emits deterministic RFC 8259 JSON with canonical
  -- key ordering (key length, then lexicographical) and lossless string escaping.
  v_canonical_obj := jsonb_build_object(
    'sessionId', p_session_id::text,
    'instrumentId', p_attempt->>'instrumentId',
    'taskId', p_attempt->>'taskId',
    'rubricId', p_attempt->>'rubricId',
    'rubricVersion', p_attempt->>'rubricVersion',
    'effectiveMode', p_attempt->>'effectiveMode',
    'evidenceClass', p_attempt->>'evidenceClass',
    'claimedScore', ((p_attempt->>'claimedScore')::numeric)::int,
    'claimedConfidence', p_attempt->>'claimedConfidence',
    'claimedMusicalOutcome', p_attempt->>'claimedMusicalOutcome',
    'assistanceUsed', v_assistance_canon,
    'interrupted', (p_attempt->>'interrupted')::boolean,
    'interruptionReasons', v_reasons_canon,
    'metricsSummary', v_metrics_canon,
    'clientDurationMs', v_duration
  );

  return pg_catalog.sha256(pg_catalog.convert_to(v_canonical_obj::text, 'UTF8'));
end;
$$;

alter function sba_internal.compute_canonical_payload_sha256(uuid, jsonb) owner to sba_definer_owner;
revoke all on function sba_internal.compute_canonical_payload_sha256(uuid, jsonb) from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 6. Deterministic Mastery Projection Recomputation (R3-01, R3-03, POL-01..05)
--    * Controlling R11 rule: TWO qualifying independent demonstrations in
--      SEPARATE server practice sessions; NO 3-day minimum gap between Demo 1
--      and Demo 2; EXACTLY 7 elapsed UTC days after Demo 2 for retention.
--    * Lock Level 4: pg_advisory_xact_lock('sba_proj:' || uid|inst|bundle).
-- -----------------------------------------------------------------------------
create or replace function sba_internal.recompute_mastery_projection(
  p_user_id uuid,
  p_instrument_id text,
  p_competency_bundle_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_retention_interval interval := interval '7 days';

  v_any_attempt boolean := false;
  v_qualifying_count int := 0;
  v_distinct_session_count int := 0;
  v_first_demo_id uuid := null;
  v_second_demo_id uuid := null;
  v_second_demo_at timestamptz := null;
  v_retention_eligible_at timestamptz := null;
  v_latest_retention_id uuid := null;
  v_latest_retention_outcome text := null;
  v_mastery_state text := 'not_started';
  v_highest_trust text := 'none';
  v_seen_buckets text[] := '{}'::text[];
  v_row record;
begin
  -- Level 4 lock (acquired after Level 1/2/3 per global lock order)
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('sba_proj:' || p_user_id::text || '|' || p_instrument_id || '|' || p_competency_bundle_id, 0)
  );

  for v_row in
    select
      l.id,
      l.trust_level,
      l.evidence_class,
      l.qualifies_for_mastery,
      l.server_rule_passed,
      l.practice_session_bucket_id,
      l.received_at
    from public.assessment_evidence_ledger l
    where l.user_id = p_user_id
      and l.instrument_id = p_instrument_id
      and l.competency_bundle_id = p_competency_bundle_id
      and not exists (
        select 1
        from public.assessment_evidence_supersessions s
        where s.superseded_ledger_id = l.id
      )
    order by l.received_at asc, l.id asc
  loop
    v_any_attempt := true;

    if v_row.trust_level = 'server_attested'
       and v_row.evidence_class = 'audio_independent'
       and v_row.qualifies_for_mastery = true then

      v_qualifying_count := v_qualifying_count + 1;
      v_highest_trust := 'server_attested';

      if not (v_row.practice_session_bucket_id = any(v_seen_buckets)) then
        v_seen_buckets := array_append(v_seen_buckets, v_row.practice_session_bucket_id);
        v_distinct_session_count := v_distinct_session_count + 1;
        if v_first_demo_id is null then
          v_first_demo_id := v_row.id;
        elsif v_second_demo_id is null then
          v_second_demo_id := v_row.id;
          v_second_demo_at := v_row.received_at;
          v_retention_eligible_at := v_second_demo_at + v_retention_interval;
        end if;
      end if;

      if v_retention_eligible_at is not null and v_row.received_at >= v_retention_eligible_at then
        v_latest_retention_id := v_row.id;
        v_latest_retention_outcome := 'passed';
      end if;
    elsif v_retention_eligible_at is not null
          and v_row.trust_level = 'server_attested'
          and v_row.evidence_class = 'audio_independent'
          and v_row.received_at >= v_retention_eligible_at
          and v_row.server_rule_passed = false then
      v_latest_retention_id := v_row.id;
      v_latest_retention_outcome := 'failed';
    end if;
  end loop;

  if v_second_demo_id is not null then
    if v_latest_retention_outcome = 'passed' then
      v_mastery_state := 'retention_confirmed';
    elsif v_latest_retention_outcome = 'failed' then
      v_mastery_state := 'needs_review';
    elsif v_now >= v_retention_eligible_at then
      v_mastery_state := 'retention_pending';
    else
      v_mastery_state := 'mastery_confirmed';
    end if;
  elsif v_first_demo_id is not null then
    v_mastery_state := 'independently_demonstrated';
  elsif v_any_attempt then
    v_mastery_state := 'practised';
  else
    v_mastery_state := 'not_started';
  end if;

  insert into public.assessment_mastery_projections (
    user_id, instrument_id, competency_bundle_id,
    mastery_state, highest_trust_level, qualifying_demo_count,
    distinct_session_demo_count, first_demo_ledger_id, second_demo_ledger_id,
    second_demo_received_at, retention_eligible_at, latest_retention_ledger_id,
    latest_retention_outcome, blocks_guided_path, recomputed_at
  ) values (
    p_user_id, p_instrument_id, p_competency_bundle_id,
    v_mastery_state, v_highest_trust, v_qualifying_count,
    v_distinct_session_count, v_first_demo_id, v_second_demo_id,
    v_second_demo_at, v_retention_eligible_at, v_latest_retention_id,
    v_latest_retention_outcome, false, v_now
  )
  on conflict (user_id, instrument_id, competency_bundle_id)
  do update set
    mastery_state = excluded.mastery_state,
    highest_trust_level = excluded.highest_trust_level,
    qualifying_demo_count = excluded.qualifying_demo_count,
    distinct_session_demo_count = excluded.distinct_session_demo_count,
    first_demo_ledger_id = excluded.first_demo_ledger_id,
    second_demo_ledger_id = excluded.second_demo_ledger_id,
    second_demo_received_at = excluded.second_demo_received_at,
    retention_eligible_at = excluded.retention_eligible_at,
    latest_retention_ledger_id = excluded.latest_retention_ledger_id,
    latest_retention_outcome = excluded.latest_retention_outcome,
    blocks_guided_path = false,
    recomputed_at = excluded.recomputed_at;

  return jsonb_build_object(
    'instrumentId', p_instrument_id,
    'competencyBundleId', p_competency_bundle_id,
    'masteryState', v_mastery_state,
    'highestTrustLevel', v_highest_trust,
    'qualifyingDemoCount', v_qualifying_count,
    'distinctSessionDemoCount', v_distinct_session_count,
    'secondDemoReceivedAt', v_second_demo_at,
    'retentionEligibleAt', v_retention_eligible_at,
    'retentionDue', (v_retention_eligible_at is not null and v_now >= v_retention_eligible_at and coalesce(v_latest_retention_outcome, '') <> 'passed'),
    'latestRetentionOutcome', v_latest_retention_outcome,
    'blocksGuidedPath', false,
    'recomputedAt', v_now
  );
end;
$$;

alter function sba_internal.recompute_mastery_projection(uuid, text, text) owner to sba_definer_owner;
revoke all on function sba_internal.recompute_mastery_projection(uuid, text, text) from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 7. Backend-Only RPC 1: Issue Challenge Session (R3-02, R3-06, R3-09)
--    Inaccessible to anon/authenticated; called ONLY by Edge Function after
--    auth.getUser() JWT verification and Step 1 consume_rate_limit().
-- -----------------------------------------------------------------------------
create or replace function sba_internal.issue_session(
  p_actor_user_id uuid,
  p_instrument_id text,
  p_task_id text,
  p_requested_mode text,
  p_nonce_hash bytea,
  p_client_app_version text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_ttl interval := interval '15 minutes';
  v_cat record;
  v_session_id uuid;
  v_expires_at timestamptz;
begin
  if p_actor_user_id is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;

  if p_requested_mode not in ('independent','guided') then
    raise exception 'INVALID_REQUEST_MODE' using errcode = '22023';
  end if;

  if p_nonce_hash is null or pg_catalog.octet_length(p_nonce_hash) <> 32 then
    raise exception 'INVALID_NONCE_HASH' using errcode = '22023';
  end if;

  select *
  into v_cat
  from public.assessment_task_catalog c
  where c.instrument_id = p_instrument_id
    and c.task_id = p_task_id
    and c.status = 'active'
    and c.sba_enabled = true
  order by c.updated_at desc
  limit 1;

  if not found then
    raise exception 'TASK_NOT_ELIGIBLE' using errcode = 'P0404';
  end if;

  v_expires_at := v_now + v_ttl;

  insert into public.assessment_sessions (
    user_id, instrument_id, task_id, rubric_id, rubric_version,
    bound_pass_score, bound_min_confidence, bound_evidence_class_allowed,
    bound_competency_bundle_id, bound_competency_ids, bound_min_duration_ms,
    requested_mode, nonce_hash, status, issued_at, expires_at, client_app_version
  ) values (
    p_actor_user_id, v_cat.instrument_id, v_cat.task_id, v_cat.rubric_id, v_cat.rubric_version,
    v_cat.pass_score, v_cat.min_confidence, v_cat.evidence_class_allowed,
    v_cat.competency_bundle_id, v_cat.competency_ids, v_cat.min_duration_ms,
    p_requested_mode, p_nonce_hash, 'issued', v_now, v_expires_at,
    pg_catalog.left(p_client_app_version, 64)
  )
  returning id into v_session_id;

  return jsonb_build_object(
    'sessionId', v_session_id,
    'issuedAt', v_now,
    'expiresAt', v_expires_at,
    'boundTask', jsonb_build_object(
      'instrumentId', v_cat.instrument_id,
      'taskId', v_cat.task_id,
      'rubricId', v_cat.rubric_id,
      'rubricVersion', v_cat.rubric_version,
      'passScore', v_cat.pass_score,
      'competencyBundleId', v_cat.competency_bundle_id,
      'competencyIds', to_jsonb(v_cat.competency_ids)
    )
  );
end;
$$;

alter function sba_internal.issue_session(uuid, text, text, text, bytea, text) owner to sba_definer_owner;
revoke all on function sba_internal.issue_session(uuid, text, text, text, bytea, text) from public, anon, authenticated, service_role;
grant execute on function sba_internal.issue_session(uuid, text, text, text, bytea, text) to service_role;

-- -----------------------------------------------------------------------------
-- 8. Backend-Only RPC 2: Submit Server-Attested Attempt (R3-02, R3-03, R3-09)
--    * Inaccessible to anon/authenticated (sba_internal + service_role ONLY).
--    * NO caller-supplied p_payload_sha256: computed authoritatively inside DB.
--    * Full top-level JSONB allowlist enforced at DB boundary (TR-05, TR-06).
--    * Global lock order: Level 1 (sba_user_bucket) -> Level 2 (session FOR UPDATE)
--      -> Level 4 (sba_proj) prevents bucket race (CON-01) and deadlocks (CON-10).
--    * No rolled-back UPDATE on SESSION_EXPIRED (STATE-01).
-- -----------------------------------------------------------------------------
create or replace function sba_internal.submit_attested_attempt(
  p_actor_user_id uuid,
  p_session_id uuid,
  p_nonce_hash bytea,
  p_idempotency_key uuid,
  p_attempt jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_session record;
  v_existing record;
  v_cat_active boolean := false;
  v_payload_sha256 bytea;

  v_claimed_instrument text;
  v_claimed_task text;
  v_claimed_rubric text;
  v_claimed_rubric_ver text;
  v_claimed_mode text;
  v_claimed_evidence_class text;
  v_claimed_score int;
  v_claimed_confidence text;
  v_claimed_outcome text;
  v_assistance jsonb;
  v_interrupted boolean;
  v_interruption_reasons text[];
  v_metrics jsonb;
  v_client_duration_ms int;
  v_client_reported_at timestamptz;

  v_server_rule_passed boolean := false;
  v_qualifies boolean := false;
  v_disq text[] := '{}'::text[];
  v_confidence_ok boolean := false;
  v_has_prohibited_assistance boolean := false;
  v_prev_received_at timestamptz;
  v_prev_bucket text;
  v_bucket_id text;
  v_ledger_id uuid;
  v_projection jsonb;
  v_key text;

  -- Complete top-level allowlist for p_attempt (TR-05, TR-06)
  v_allowed_top_keys text[] := array[
    'instrumentId','taskId','rubricId','rubricVersion',
    'effectiveMode','evidenceClass','claimedScore','claimedConfidence',
    'claimedMusicalOutcome','assistanceUsed','interrupted',
    'interruptionReasons','metricsSummary','clientDurationMs','clientReportedAt'
  ];
  v_allowed_assistance_keys text[] := array[
    'metronome','hints','displayedSolutions','liveCorrectnessFeedback',
    'slowedPlayback','backingAccompaniment','waitMode','autoSlowdown'
  ];
  v_allowed_metrics_keys text[] := array[
    'pitchAccuracyPct','rhythmAccuracyPct','chordMatchPct','onsetCount','validWindowCount','snrDb'
  ];
begin
  if p_actor_user_id is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;

  if p_session_id is null or p_idempotency_key is null
     or p_nonce_hash is null or pg_catalog.octet_length(p_nonce_hash) <> 32 then
    raise exception 'INVALID_SUBMISSION_ENVELOPE' using errcode = '22023';
  end if;

  -- Payload shape, 8 KB size cap & COMPLETE top-level allowlist (TR-05, TR-06)
  if p_attempt is null or jsonb_typeof(p_attempt) <> 'object' then
    raise exception 'INVALID_PAYLOAD_TYPE' using errcode = '22023';
  end if;
  if pg_catalog.octet_length(p_attempt::text) > 8192 then
    raise exception 'PAYLOAD_TOO_LARGE' using errcode = '22023';
  end if;

  for v_key in select jsonb_object_keys(p_attempt) loop
    if not (v_key = any(v_allowed_top_keys)) then
      raise exception 'FORBIDDEN_OR_UNKNOWN_FIELD' using errcode = '42501';
    end if;
  end loop;

  -- Validate domain types, lengths, ranges & cross-field rules BEFORE canonical digest (R4-07, VAL-R4-01..07)
  if not (p_attempt ? 'instrumentId') or jsonb_typeof(p_attempt->'instrumentId') <> 'string' then
    raise exception 'INVALID_INSTRUMENT' using errcode = '22023';
  end if;
  v_claimed_instrument := p_attempt->>'instrumentId';
  if v_claimed_instrument not in ('ukulele','guitar','piano','bass','harmonica','harmonium') then
    raise exception 'INVALID_INSTRUMENT' using errcode = '22023';
  end if;

  if not (p_attempt ? 'taskId') or jsonb_typeof(p_attempt->'taskId') <> 'string'
     or length(btrim(p_attempt->>'taskId')) not between 1 and 128 then
    raise exception 'INVALID_TASK_ID' using errcode = '22023';
  end if;
  v_claimed_task := p_attempt->>'taskId';

  if not (p_attempt ? 'rubricId') or jsonb_typeof(p_attempt->'rubricId') <> 'string'
     or length(btrim(p_attempt->>'rubricId')) not between 1 and 128 then
    raise exception 'INVALID_RUBRIC_ID' using errcode = '22023';
  end if;
  v_claimed_rubric := p_attempt->>'rubricId';

  if not (p_attempt ? 'rubricVersion') or jsonb_typeof(p_attempt->'rubricVersion') <> 'string'
     or length(btrim(p_attempt->>'rubricVersion')) not between 1 and 32 then
    raise exception 'INVALID_RUBRIC_VERSION' using errcode = '22023';
  end if;
  v_claimed_rubric_ver := p_attempt->>'rubricVersion';

  if not (p_attempt ? 'effectiveMode') or jsonb_typeof(p_attempt->'effectiveMode') <> 'string' then
    raise exception 'INVALID_EFFECTIVE_MODE' using errcode = '22023';
  end if;
  v_claimed_mode := p_attempt->>'effectiveMode';
  if v_claimed_mode not in ('independent','guided') then
    raise exception 'INVALID_EFFECTIVE_MODE' using errcode = '22023';
  end if;

  if not (p_attempt ? 'evidenceClass') or jsonb_typeof(p_attempt->'evidenceClass') <> 'string' then
    raise exception 'INVALID_EVIDENCE_CLASS' using errcode = '22023';
  end if;
  v_claimed_evidence_class := p_attempt->>'evidenceClass';
  if v_claimed_evidence_class not in ('audio_independent','audio_guided','non_audio_task','self_check') then
    raise exception 'INVALID_EVIDENCE_CLASS' using errcode = '22023';
  end if;

  if not (p_attempt ? 'claimedScore')
     or jsonb_typeof(p_attempt->'claimedScore') <> 'number'
     or (p_attempt->>'claimedScore')::numeric <> trunc((p_attempt->>'claimedScore')::numeric)
     or (p_attempt->>'claimedScore')::numeric < 0
     or (p_attempt->>'claimedScore')::numeric > 100 then
    raise exception 'INVALID_SCORE_DOMAIN' using errcode = '22023';
  end if;
  v_claimed_score := ((p_attempt->>'claimedScore')::numeric)::int;

  if not (p_attempt ? 'claimedConfidence') or jsonb_typeof(p_attempt->'claimedConfidence') <> 'string' then
    raise exception 'INVALID_CONFIDENCE_DOMAIN' using errcode = '22023';
  end if;
  v_claimed_confidence := p_attempt->>'claimedConfidence';
  if v_claimed_confidence not in ('high','medium','low','unassessable') then
    raise exception 'INVALID_CONFIDENCE_DOMAIN' using errcode = '22023';
  end if;

  -- VAL-R4-04: claimedMusicalOutcome must be an explicit non-empty string (1..64 chars); no silent fallback
  if not (p_attempt ? 'claimedMusicalOutcome')
     or jsonb_typeof(p_attempt->'claimedMusicalOutcome') <> 'string'
     or length(btrim(p_attempt->>'claimedMusicalOutcome')) not between 1 and 64 then
    raise exception 'INVALID_CLAIMED_OUTCOME' using errcode = '22023';
  end if;
  v_claimed_outcome := p_attempt->>'claimedMusicalOutcome';

  -- VAL-R4-05: assistanceUsed MUST be an object containing ALL 8 explicit boolean flags (no silent false default)
  if not (p_attempt ? 'assistanceUsed') or jsonb_typeof(p_attempt->'assistanceUsed') <> 'object' then
    raise exception 'INVALID_ASSISTANCE_OBJECT' using errcode = '22023';
  end if;
  v_assistance := p_attempt->'assistanceUsed';
  for v_key in select jsonb_object_keys(v_assistance) loop
    if not (v_key = any(v_allowed_assistance_keys)) then
      raise exception 'UNKNOWN_ASSISTANCE_FIELD' using errcode = '22023';
    end if;
    if jsonb_typeof(v_assistance->v_key) <> 'boolean' then
      raise exception 'INVALID_ASSISTANCE_VALUE' using errcode = '22023';
    end if;
  end loop;
  foreach v_key in array v_allowed_assistance_keys loop
    if not (v_assistance ? v_key) then
      raise exception 'MISSING_ASSISTANCE_FLAGS' using errcode = '22023';
    end if;
  end loop;

  -- VAL-R4-04 & VAL-R4-06: interrupted boolean & interruptionReasons strict type/length/uniqueness/consistency
  if not (p_attempt ? 'interrupted') or jsonb_typeof(p_attempt->'interrupted') <> 'boolean' then
    raise exception 'INVALID_INTERRUPTED_FLAG' using errcode = '22023';
  end if;
  v_interrupted := (p_attempt->>'interrupted')::boolean;

  if p_attempt ? 'interruptionReasons' then
    if jsonb_typeof(p_attempt->'interruptionReasons') <> 'array' then
      raise exception 'INVALID_INTERRUPTION_REASONS' using errcode = '22023';
    end if;
    if jsonb_array_length(p_attempt->'interruptionReasons') > 16 then
      raise exception 'INVALID_INTERRUPTION_REASONS' using errcode = '22023';
    end if;
    if exists (
      select 1
        from jsonb_array_elements(p_attempt->'interruptionReasons') as elem
       where jsonb_typeof(elem) <> 'string'
          or length(btrim(elem #>> '{}')) not between 1 and 64
    ) then
      raise exception 'INVALID_INTERRUPTION_REASONS' using errcode = '22023';
    end if;
    select coalesce(array_agg(elem #>> '{}'), '{}'::text[])
      into v_interruption_reasons
      from jsonb_array_elements(p_attempt->'interruptionReasons') as elem;
    if cardinality(v_interruption_reasons) <> (select count(distinct r) from unnest(v_interruption_reasons) as r) then
      raise exception 'DUPLICATE_INTERRUPTION_REASON' using errcode = '22023';
    end if;
  else
    v_interruption_reasons := '{}'::text[];
  end if;

  if (not v_interrupted and cardinality(v_interruption_reasons) > 0)
     or (v_interrupted and cardinality(v_interruption_reasons) = 0) then
    raise exception 'INVALID_INTERRUPTION_STATE' using errcode = '22023';
  end if;

  -- VAL-R4-01..03: metricsSummary strict allowlist, type, integer & range enforcement matching JSON schema
  if p_attempt ? 'metricsSummary' then
    if jsonb_typeof(p_attempt->'metricsSummary') <> 'object' then
      raise exception 'INVALID_METRICS_SUMMARY' using errcode = '22023';
    end if;
    v_metrics := p_attempt->'metricsSummary';
  else
    v_metrics := '{}'::jsonb;
  end if;
  for v_key in select jsonb_object_keys(v_metrics) loop
    if not (v_key = any(v_allowed_metrics_keys)) then
      raise exception 'UNKNOWN_METRICS_FIELD' using errcode = '22023';
    end if;
    if jsonb_typeof(v_metrics->v_key) <> 'number' then
      raise exception 'INVALID_METRICS_VALUE' using errcode = '22023';
    end if;
    if v_key in ('pitchAccuracyPct','rhythmAccuracyPct','chordMatchPct') then
      if (v_metrics->>v_key)::numeric < 0 or (v_metrics->>v_key)::numeric > 100 then
        raise exception 'METRICS_RANGE_VIOLATION' using errcode = '22023';
      end if;
    elsif v_key = 'onsetCount' then
      if (v_metrics->>v_key)::numeric <> trunc((v_metrics->>v_key)::numeric)
         or (v_metrics->>v_key)::numeric < 0 or (v_metrics->>v_key)::numeric > 10000 then
        raise exception 'METRICS_RANGE_VIOLATION' using errcode = '22023';
      end if;
    elsif v_key = 'validWindowCount' then
      if (v_metrics->>v_key)::numeric <> trunc((v_metrics->>v_key)::numeric)
         or (v_metrics->>v_key)::numeric < 0 or (v_metrics->>v_key)::numeric > 100000 then
        raise exception 'METRICS_RANGE_VIOLATION' using errcode = '22023';
      end if;
    elsif v_key = 'snrDb' then
      if (v_metrics->>v_key)::numeric < -60 or (v_metrics->>v_key)::numeric > 120 then
        raise exception 'METRICS_RANGE_VIOLATION' using errcode = '22023';
      end if;
    end if;
  end loop;

  if p_attempt ? 'clientDurationMs' and jsonb_typeof(p_attempt->'clientDurationMs') <> 'null' then
    if jsonb_typeof(p_attempt->'clientDurationMs') <> 'number'
       or (p_attempt->>'clientDurationMs')::numeric <> trunc((p_attempt->>'clientDurationMs')::numeric)
       or (p_attempt->>'clientDurationMs')::numeric < 0
       or (p_attempt->>'clientDurationMs')::numeric > 1800000 then
      raise exception 'INVALID_CLIENT_DURATION' using errcode = '22023';
    end if;
    v_client_duration_ms := ((p_attempt->>'clientDurationMs')::numeric)::int;
  end if;

  -- VAL-R4-04: clientReportedAt if non-null must be a valid ISO-8601 string (<= 40 chars); reject invalid values
  if p_attempt ? 'clientReportedAt' and jsonb_typeof(p_attempt->'clientReportedAt') <> 'null' then
    if jsonb_typeof(p_attempt->'clientReportedAt') <> 'string'
       or length(p_attempt->>'clientReportedAt') > 40 then
      raise exception 'INVALID_CLIENT_REPORTED_AT' using errcode = '22023';
    end if;
    begin
      v_client_reported_at := (p_attempt->>'clientReportedAt')::timestamptz;
    exception when others then
      raise exception 'INVALID_CLIENT_REPORTED_AT' using errcode = '22023';
    end;
  end if;

  -- DB-authoritative canonical digest (R3-02, TR-02)
  v_payload_sha256 := sba_internal.compute_canonical_payload_sha256(p_session_id, p_attempt);

  -- GLOBAL LOCK LEVEL 1: Per-user bucket serialization lock (R3-03, CON-01, CON-02, CON-10)
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('sba_user_bucket:' || p_actor_user_id::text, 0)
  );

  -- GLOBAL LOCK LEVEL 2: Session row lock FOR UPDATE scoped to p_actor_user_id
  select *
  into v_session
  from public.assessment_sessions s
  where s.id = p_session_id
    and s.user_id = p_actor_user_id
  for update;

  if not found then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0404';
  end if;

  -- Idempotency check BEFORE status='consumed' check (TR-03, TR-04, CON-05, CON-06)
  select
    l.id, l.session_id, l.payload_sha256, l.trust_level, l.score_origin,
    l.server_rule_passed, l.qualifies_for_mastery, l.disqualification_reasons,
    l.received_at, l.practice_session_bucket_id, l.instrument_id, l.competency_bundle_id
  into v_existing
  from public.assessment_evidence_ledger l
  where l.user_id = p_actor_user_id
    and l.idempotency_key = p_idempotency_key;

  if found then
    if v_existing.payload_sha256 = v_payload_sha256 and v_existing.session_id = p_session_id then
      select jsonb_build_object(
        'instrumentId', p.instrument_id,
        'competencyBundleId', p.competency_bundle_id,
        'masteryState', p.mastery_state,
        'highestTrustLevel', p.highest_trust_level,
        'qualifyingDemoCount', p.qualifying_demo_count,
        'distinctSessionDemoCount', p.distinct_session_demo_count,
        'secondDemoReceivedAt', p.second_demo_received_at,
        'retentionEligibleAt', p.retention_eligible_at,
        'retentionDue', (p.retention_eligible_at is not null and v_now >= p.retention_eligible_at and coalesce(p.latest_retention_outcome, '') <> 'passed'),
        'latestRetentionOutcome', p.latest_retention_outcome,
        'blocksGuidedPath', p.blocks_guided_path,
        'recomputedAt', p.recomputed_at
      )
      into v_projection
      from public.assessment_mastery_projections p
      where p.user_id = p_actor_user_id
        and p.instrument_id = v_existing.instrument_id
        and p.competency_bundle_id = v_existing.competency_bundle_id;

      return jsonb_build_object(
        'ledgerId', v_existing.id,
        'sessionId', v_existing.session_id,
        'idempotencyKey', p_idempotency_key,
        'idempotentReplay', true,
        'trustLevel', v_existing.trust_level,
        'scoreOrigin', v_existing.score_origin,
        'serverRulePassed', v_existing.server_rule_passed,
        'qualifiesForMastery', v_existing.qualifies_for_mastery,
        'disqualificationReasons', to_jsonb(v_existing.disqualification_reasons),
        'receivedAtUtc', v_existing.received_at,
        'practiceSessionBucketId', v_existing.practice_session_bucket_id,
        'projection', v_projection
      );
    else
      raise exception 'IDEMPOTENCY_CONFLICT' using errcode = 'P0409';
    end if;
  end if;

  -- Session state & expiry check (R3-09 / STATE-01: NO rolled-back UPDATE on expiry)
  if v_session.status <> 'issued' then
    raise exception 'SESSION_ALREADY_CONSUMED' using errcode = 'P0409';
  end if;

  if v_session.expires_at <= v_now then
    raise exception 'SESSION_EXPIRED' using errcode = 'P0410';
  end if;

  -- Nonce hash check
  if v_session.nonce_hash <> p_nonce_hash then
    raise exception 'INVALID_NONCE' using errcode = '42501';
  end if;

  -- Binding consistency check
  if v_claimed_instrument <> v_session.instrument_id
     or v_claimed_task <> v_session.task_id
     or v_claimed_rubric <> v_session.rubric_id
     or v_claimed_rubric_ver <> v_session.rubric_version then
    raise exception 'SESSION_BINDING_MISMATCH' using errcode = '22023';
  end if;

  -- Task catalog active & SBA-enabled check
  select exists (
    select 1
    from public.assessment_task_catalog c
    where c.instrument_id = v_session.instrument_id
      and c.task_id = v_session.task_id
      and c.rubric_id = v_session.rubric_id
      and c.rubric_version = v_session.rubric_version
      and c.status = 'active'
      and c.sba_enabled = true
  ) into v_cat_active;

  if not v_cat_active then
    raise exception 'TASK_DISABLED_OR_RETIRED' using errcode = 'P0409';
  end if;

  -- Normative server rule & qualification predicates
  v_confidence_ok := (
    (v_session.bound_min_confidence = 'medium' and v_claimed_confidence in ('medium','high'))
    or (v_session.bound_min_confidence = 'high' and v_claimed_confidence = 'high')
  );

  if v_claimed_score < v_session.bound_pass_score then
    v_disq := array_append(v_disq, 'SCORE_BELOW_THRESHOLD');
  end if;
  if not v_confidence_ok then
    v_disq := array_append(v_disq, 'CONFIDENCE_BELOW_MINIMUM');
  end if;

  v_server_rule_passed := (v_claimed_score >= v_session.bound_pass_score and v_confidence_ok);

  if v_claimed_evidence_class <> v_session.bound_evidence_class_allowed then
    v_disq := array_append(v_disq, 'EVIDENCE_CLASS_MISMATCH');
  end if;
  if v_claimed_evidence_class <> 'audio_independent' then
    v_disq := array_append(v_disq, 'NON_AUDIO_OR_NON_INDEPENDENT_CLASS');
  end if;
  if v_claimed_mode <> 'independent' or v_session.requested_mode <> 'independent' then
    v_disq := array_append(v_disq, 'GUIDED_MODE_EXCLUDED');
  end if;

  if v_interrupted then
    v_disq := array_append(v_disq, 'ATTEMPT_INTERRUPTED');
  end if;

  v_has_prohibited_assistance := (
    coalesce((v_assistance->>'hints')::boolean, false)
    or coalesce((v_assistance->>'displayedSolutions')::boolean, false)
    or coalesce((v_assistance->>'liveCorrectnessFeedback')::boolean, false)
    or coalesce((v_assistance->>'slowedPlayback')::boolean, false)
    or coalesce((v_assistance->>'backingAccompaniment')::boolean, false)
    or coalesce((v_assistance->>'waitMode')::boolean, false)
    or coalesce((v_assistance->>'autoSlowdown')::boolean, false)
  );
  if v_has_prohibited_assistance then
    v_disq := array_append(v_disq, 'PROHIBITED_ASSISTANCE_CLAIMED');
  end if;

  if v_client_duration_ms is not null and v_client_duration_ms < v_session.bound_min_duration_ms then
    v_disq := array_append(v_disq, 'DURATION_BELOW_MINIMUM_SIGNAL');
  end if;

  v_qualifies := (cardinality(v_disq) = 0 and v_server_rule_passed);

  -- Serialized under Level 1 lock: read user's latest ledger row & assign bucket
  -- DEC-SBA-02 Option B (PO Approved): Distinct server UTC calendar day ONLY.
  -- Same-day idle gaps (including 30+ minutes or hours) share the same bucket.
  -- A new bucket is created ONLY when the server UTC calendar date changes (no 24h or 3d minimum).
  select l.received_at, l.practice_session_bucket_id
    into v_prev_received_at, v_prev_bucket
    from public.assessment_evidence_ledger l
   where l.user_id = p_actor_user_id
   order by l.received_at desc, l.id desc
   limit 1;

  if v_prev_received_at is not null
     and (v_now at time zone 'UTC')::date = (v_prev_received_at at time zone 'UTC')::date then
    v_bucket_id := v_prev_bucket;
  else
    v_bucket_id := to_char(v_now at time zone 'UTC', 'YYYYMMDD') || '-' || left(p_session_id::text, 8);
  end if;

  -- Consume session & append immutable ledger row
  update public.assessment_sessions
     set status = 'consumed',
         consumed_at = v_now
   where id = v_session.id;

  insert into public.assessment_evidence_ledger (
    user_id, session_id, idempotency_key, payload_sha256,
    instrument_id, task_id, rubric_id, rubric_version, bound_pass_score,
    competency_bundle_id, competency_ids, trust_level, score_origin,
    evidence_class, effective_mode, claimed_score, claimed_confidence,
    claimed_musical_outcome, assistance_used, interrupted, interruption_reasons,
    metrics_summary, server_rule_passed, qualifies_for_mastery,
    disqualification_reasons, received_at, practice_session_bucket_id,
    client_duration_ms, client_reported_at, raw_audio_retained, raw_audio_uploaded
  ) values (
    p_actor_user_id, v_session.id, p_idempotency_key, v_payload_sha256,
    v_session.instrument_id, v_session.task_id, v_session.rubric_id, v_session.rubric_version,
    v_session.bound_pass_score, v_session.bound_competency_bundle_id, v_session.bound_competency_ids,
    'server_attested', 'client_calculated',
    v_claimed_evidence_class, v_claimed_mode, v_claimed_score, v_claimed_confidence,
    v_claimed_outcome, v_assistance, v_interrupted, v_interruption_reasons,
    v_metrics, v_server_rule_passed, v_qualifies, v_disq, v_now, v_bucket_id,
    v_client_duration_ms, v_client_reported_at, false, false
  )
  returning id into v_ledger_id;

  -- Level 4 projection recomputation in same atomic transaction
  v_projection := sba_internal.recompute_mastery_projection(
    p_actor_user_id,
    v_session.instrument_id,
    v_session.bound_competency_bundle_id
  );

  return jsonb_build_object(
    'ledgerId', v_ledger_id,
    'sessionId', v_session.id,
    'idempotencyKey', p_idempotency_key,
    'idempotentReplay', false,
    'trustLevel', 'server_attested',
    'scoreOrigin', 'client_calculated',
    'serverRulePassed', v_server_rule_passed,
    'qualifiesForMastery', v_qualifies,
    'disqualificationReasons', to_jsonb(v_disq),
    'receivedAtUtc', v_now,
    'practiceSessionBucketId', v_bucket_id,
    'projection', v_projection
  );
end;
$$;

alter function sba_internal.submit_attested_attempt(uuid, uuid, bytea, uuid, jsonb) owner to sba_definer_owner;
revoke all on function sba_internal.submit_attested_attempt(uuid, uuid, bytea, uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function sba_internal.submit_attested_attempt(uuid, uuid, bytea, uuid, jsonb) to service_role;

-- -----------------------------------------------------------------------------
-- 9. User-Facing Read RPC: Read Own Mastery State (R3-09 / TR-08)
--    Executable ONLY by authenticated (service_role grant REMOVED).
--    Derives caller strictly from auth.uid().
-- -----------------------------------------------------------------------------
create or replace function public.sba_get_my_mastery_state(
  p_instrument_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := pg_catalog.now();
  v_projections jsonb;
  v_recent jsonb;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;

  if p_instrument_id is not null
     and p_instrument_id not in ('ukulele','guitar','piano','bass','harmonica','harmonium') then
    raise exception 'INVALID_INSTRUMENT' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'instrumentId', p.instrument_id,
      'competencyBundleId', p.competency_bundle_id,
      'masteryState',
        case
          when p.mastery_state = 'mastery_confirmed'
               and p.retention_eligible_at is not null
               and v_now >= p.retention_eligible_at
          then 'retention_pending'
          else p.mastery_state
        end,
      'highestTrustLevel', p.highest_trust_level,
      'qualifyingDemoCount', p.qualifying_demo_count,
      'distinctSessionDemoCount', p.distinct_session_demo_count,
      'secondDemoReceivedAt', p.second_demo_received_at,
      'retentionEligibleAt', p.retention_eligible_at,
      'retentionDue', (p.retention_eligible_at is not null and v_now >= p.retention_eligible_at and coalesce(p.latest_retention_outcome, '') <> 'passed'),
      'latestRetentionOutcome', p.latest_retention_outcome,
      'blocksGuidedPath', p.blocks_guided_path,
      'recomputedAt', p.recomputed_at
    ) order by p.instrument_id, p.competency_bundle_id
  ), '[]'::jsonb)
  into v_projections
  from public.assessment_mastery_projections p
  where p.user_id = v_uid
    and (p_instrument_id is null or p.instrument_id = p_instrument_id);

  select coalesce(jsonb_agg(r.obj), '[]'::jsonb)
  into v_recent
  from (
    select jsonb_build_object(
      'ledgerId', l.id,
      'instrumentId', l.instrument_id,
      'taskId', l.task_id,
      'competencyBundleId', l.competency_bundle_id,
      'trustLevel', l.trust_level,
      'scoreOrigin', l.score_origin,
      'claimedScore', l.claimed_score,
      'claimedConfidence', l.claimed_confidence,
      'serverRulePassed', l.server_rule_passed,
      'qualifiesForMastery', l.qualifies_for_mastery,
      'disqualificationReasons', to_jsonb(l.disqualification_reasons),
      'receivedAtUtc', l.received_at,
      'superseded', exists (
        select 1 from public.assessment_evidence_supersessions s
        where s.superseded_ledger_id = l.id
      )
    ) as obj
    from public.assessment_evidence_ledger l
    where l.user_id = v_uid
      and (p_instrument_id is null or l.instrument_id = p_instrument_id)
    order by l.received_at desc, l.id desc
    limit 25
  ) r;

  return jsonb_build_object(
    'serverNowUtc', v_now,
    'projections', v_projections,
    'recentReceipts', v_recent
  );
end;
$$;

alter function public.sba_get_my_mastery_state(text) owner to sba_definer_owner;
revoke all on function public.sba_get_my_mastery_state(text) from public, anon, authenticated, service_role;
grant execute on function public.sba_get_my_mastery_state(text) to authenticated;

-- -----------------------------------------------------------------------------
-- 10. Backend-Only RPC 3: Admin Supersession (R3-04, CON-03, CON-04)
--     * Serializes graph mutations via exclusive Level 3 advisory lock
--       ('sba_sup_graph:' || uid|inst|bundle) BEFORE duplicate/cycle checks.
--     * Rejects self-reference, double supersession, already-superseded
--       replacement rows, cross-scope replacement, and graph cycles.
--     * Recomputes projection atomically (Level 4) in same transaction.
-- -----------------------------------------------------------------------------
create or replace function sba_internal.supersede_attempt(
  p_actor_user_id uuid,
  p_superseded_ledger_id uuid,
  p_reason_code text,
  p_reason_note text default null,
  p_replacement_ledger_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_admin boolean := false;
  v_target record;
  v_replacement record;
  v_has_cycle boolean := false;
  v_supersession_id uuid;
  v_projection jsonb;
begin
  -- Verify admin role server-side from public.profiles (never trust client claims)
  if p_actor_user_id is null then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  select exists (
    select 1 from public.profiles p
    where p.id = p_actor_user_id and p.role = 'admin'
  ) into v_is_admin;
  if not v_is_admin then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if p_reason_code not in ('rubric_defect','abuse_revocation','duplicate_remediation','admin_correction') then
    raise exception 'INVALID_REASON_CODE' using errcode = '22023';
  end if;

  if p_replacement_ledger_id is not null and p_replacement_ledger_id = p_superseded_ledger_id then
    raise exception 'SELF_SUPERSESSION_PROHIBITED' using errcode = '22023';
  end if;

  select id, user_id, instrument_id, competency_bundle_id
    into v_target
    from public.assessment_evidence_ledger
   where id = p_superseded_ledger_id;

  if not found then
    raise exception 'LEDGER_RECORD_NOT_FOUND' using errcode = 'P0404';
  end if;

  -- GLOBAL LOCK LEVEL 3: Exclusive graph mutation lock per (user, instrument, bundle) (R3-04)
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('sba_sup_graph:' || v_target.user_id::text || '|' || v_target.instrument_id || '|' || v_target.competency_bundle_id, 0)
  );

  if exists (
    select 1 from public.assessment_evidence_supersessions s
    where s.superseded_ledger_id = p_superseded_ledger_id
  ) then
    raise exception 'ALREADY_SUPERSEDED' using errcode = 'P0409';
  end if;

  if p_replacement_ledger_id is not null then
    select id, user_id, instrument_id, competency_bundle_id
      into v_replacement
      from public.assessment_evidence_ledger
     where id = p_replacement_ledger_id;

    if not found then
      raise exception 'REPLACEMENT_LEDGER_NOT_FOUND' using errcode = 'P0404';
    end if;

    if v_replacement.user_id <> v_target.user_id
       or v_replacement.instrument_id <> v_target.instrument_id
       or v_replacement.competency_bundle_id <> v_target.competency_bundle_id then
      raise exception 'REPLACEMENT_SCOPE_MISMATCH' using errcode = '22023';
    end if;

    -- Reject pointing to a replacement row that is itself already superseded (R3-04 #4)
    if exists (
      select 1 from public.assessment_evidence_supersessions s
      where s.superseded_ledger_id = p_replacement_ledger_id
    ) then
      raise exception 'REPLACEMENT_ALREADY_SUPERSEDED' using errcode = 'P0409';
    end if;

    -- Cycle check serialized under Level 3 exclusive lock (CON-03)
    with recursive chain as (
      select s.superseded_ledger_id, s.replacement_ledger_id
        from public.assessment_evidence_supersessions s
       where s.superseded_ledger_id = p_replacement_ledger_id
      union
      select s.superseded_ledger_id, s.replacement_ledger_id
        from public.assessment_evidence_supersessions s
        join chain c on s.superseded_ledger_id = c.replacement_ledger_id
       where c.replacement_ledger_id is not null
    )
    select exists (
      select 1 from chain where replacement_ledger_id = p_superseded_ledger_id
    ) into v_has_cycle;

    if v_has_cycle then
      raise exception 'SUPERSESSION_CYCLE_DETECTED' using errcode = '22023';
    end if;
  end if;

  insert into public.assessment_evidence_supersessions (
    superseded_ledger_id, replacement_ledger_id, reason_code, reason_note, actor_user_id
  ) values (
    p_superseded_ledger_id, p_replacement_ledger_id, p_reason_code,
    pg_catalog.left(p_reason_note, 1000), p_actor_user_id
  )
  returning id into v_supersession_id;

  -- Level 4 projection recomputation in same transaction
  v_projection := sba_internal.recompute_mastery_projection(
    v_target.user_id,
    v_target.instrument_id,
    v_target.competency_bundle_id
  );

  return jsonb_build_object(
    'supersessionId', v_supersession_id,
    'supersededLedgerId', p_superseded_ledger_id,
    'replacementLedgerId', p_replacement_ledger_id,
    'reasonCode', p_reason_code,
    'projection', v_projection
  );
end;
$$;

alter function sba_internal.supersede_attempt(uuid, uuid, text, text, uuid) owner to sba_definer_owner;
revoke all on function sba_internal.supersede_attempt(uuid, uuid, text, text, uuid) from public, anon, authenticated, service_role;
grant execute on function sba_internal.supersede_attempt(uuid, uuid, text, text, uuid) to service_role;

-- -----------------------------------------------------------------------------
-- 11. Operational Cleanup Functions (service_role ONLY; Never Delete Consumed Sessions)
-- -----------------------------------------------------------------------------
create or replace function sba_internal.cleanup_expired_sessions(
  p_grace_interval interval default interval '24 hours',
  p_batch_limit int default 1000
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted int := 0;
  v_cap int := greatest(1, least(coalesce(p_batch_limit, 1000), 10000));
begin
  if p_grace_interval < interval '1 hour' then
    raise exception 'GRACE_INTERVAL_TOO_SHORT' using errcode = '22023';
  end if;

  with candidates as (
    select s.id
      from public.assessment_sessions s
     where s.status = 'issued'
       and s.expires_at < (pg_catalog.now() - p_grace_interval)
       and not exists (
         select 1 from public.assessment_evidence_ledger l where l.session_id = s.id
       )
     order by s.expires_at asc
     limit v_cap
     for update skip locked
  )
  delete from public.assessment_sessions s
   using candidates c
   where s.id = c.id;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

alter function sba_internal.cleanup_expired_sessions(interval, int) owner to sba_definer_owner;
revoke all on function sba_internal.cleanup_expired_sessions(interval, int) from public, anon, authenticated, service_role;
grant execute on function sba_internal.cleanup_expired_sessions(interval, int) to service_role;

create or replace function sba_internal.cleanup_rate_limit_buckets(
  p_older_than interval default interval '24 hours',
  p_batch_limit int default 5000
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted int := 0;
  v_cap int := greatest(1, least(coalesce(p_batch_limit, 5000), 50000));
begin
  if p_older_than < interval '1 hour' then
    raise exception 'RETENTION_WINDOW_TOO_SHORT' using errcode = '22023';
  end if;

  with candidates as (
    select b.ctid
      from public.sba_rate_limit_buckets b
     where b.window_start < (pg_catalog.now() - p_older_than)
     order by b.window_start asc
     limit v_cap
  )
  delete from public.sba_rate_limit_buckets b
   using candidates c
   where b.ctid = c.ctid;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

alter function sba_internal.cleanup_rate_limit_buckets(interval, int) owner to sba_definer_owner;
revoke all on function sba_internal.cleanup_rate_limit_buckets(interval, int) from public, anon, authenticated, service_role;
grant execute on function sba_internal.cleanup_rate_limit_buckets(interval, int) to service_role;

-- -----------------------------------------------------------------------------
-- 12. Authorised Privacy Purge Function (R3-08, PUR-01..PUR-05)
--     Owned by sba_purge_owner; EXECUTE granted ONLY to sba_privacy_ops.
--     Records database_session_role & database_effective_role + strict regex
--     operator_ticket_ref; target_user_id_sha256 is pseudonymised identifier data.
-- -----------------------------------------------------------------------------
-- Managed HMAC secret resolver (DEC-SBA-07):
-- 1. Production/Staging: reads named secret 'sba_purge_hmac_key_<version>' from Supabase Vault
--    (`vault.decrypted_secrets`) under least-privilege `sba_purge_owner` custody.
-- 2. Disposable Local Testing ONLY: when `vault.decrypted_secrets` is not installed, reads
--    session-scoped synthetic test key from `current_setting('sba.local_test_hmac_secret', true)`.
-- 3. Fails closed with SQLSTATE 55000 (`PURGE_HMAC_KEY_UNAVAILABLE`) if no key >= 32 bytes is found.
-- Zero secret literals exist anywhere in SQL migrations or source control.
create or replace function sba_internal.resolve_purge_hmac_secret(
  p_key_version text
)
returns bytea
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret_name text;
  v_secret_text text;
  v_has_vault boolean := false;
begin
  if p_key_version is null or p_key_version !~ '^v[0-9]{1,6}$' then
    raise exception 'INVALID_HMAC_KEY_VERSION' using errcode = '22023';
  end if;

  v_secret_name := 'sba_purge_hmac_key_' || p_key_version;

  select exists (
    select 1
      from pg_catalog.pg_class c
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'vault'
       and c.relname = 'decrypted_secrets'
  ) into v_has_vault;

  if v_has_vault then
    execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1'
      into v_secret_text
      using v_secret_name;
  else
    v_secret_text := pg_catalog.current_setting('sba.local_test_hmac_secret', true);
  end if;

  if v_secret_text is null or pg_catalog.octet_length(pg_catalog.convert_to(v_secret_text, 'UTF8')) < 32 then
    raise exception 'PURGE_HMAC_KEY_UNAVAILABLE' using errcode = '55000';
  end if;

  return pg_catalog.convert_to(v_secret_text, 'UTF8');
end;
$$;

alter function sba_internal.resolve_purge_hmac_secret(text) owner to sba_purge_owner;
revoke all on function sba_internal.resolve_purge_hmac_secret(text) from public, anon, authenticated, service_role;

create or replace function sba_internal.privacy_purge_user_data(
  p_target_user_id uuid,
  p_operator_ticket_ref text,
  p_key_version text default 'v1'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_del_proj int := 0;
  v_del_sup int := 0;
  v_del_led int := 0;
  v_del_ses int := 0;
  v_del_rl int := 0;
  v_counts jsonb;
  v_hmac_secret bytea;
  v_target_hmac bytea;
begin
  if p_target_user_id is null
     or p_operator_ticket_ref is null
     or p_operator_ticket_ref !~ '^[A-Z]{2,8}-[0-9]{1,8}$'
     or p_key_version is null
     or p_key_version !~ '^v[0-9]{1,6}$' then
    raise exception 'INVALID_PURGE_ARGUMENTS' using errcode = '22023';
  end if;

  -- Resolve managed HMAC key BEFORE mutating any table (fail closed if key unavailable)
  v_hmac_secret := sba_internal.resolve_purge_hmac_secret(p_key_version);
  v_target_hmac := extensions.hmac(
    pg_catalog.convert_to(p_target_user_id::text, 'UTF8'),
    v_hmac_secret,
    'sha256'
  );

  delete from public.assessment_mastery_projections where user_id = p_target_user_id;
  get diagnostics v_del_proj = row_count;

  delete from public.assessment_evidence_supersessions s
   where exists (
     select 1 from public.assessment_evidence_ledger l
      where l.user_id = p_target_user_id
        and (s.superseded_ledger_id = l.id or s.replacement_ledger_id = l.id)
   );
  get diagnostics v_del_sup = row_count;

  delete from public.assessment_evidence_ledger where user_id = p_target_user_id;
  get diagnostics v_del_led = row_count;

  delete from public.assessment_sessions where user_id = p_target_user_id;
  get diagnostics v_del_ses = row_count;

  delete from public.sba_rate_limit_buckets where user_id = p_target_user_id;
  get diagnostics v_del_rl = row_count;

  v_counts := jsonb_build_object(
    'projections', v_del_proj,
    'supersessions', v_del_sup,
    'ledger', v_del_led,
    'sessions', v_del_ses,
    'rateLimitBuckets', v_del_rl
  );

  insert into public.sba_privacy_purge_audit (
    target_user_id_hmac,
    hmac_key_version,
    operator_ticket_ref,
    database_session_role,
    database_effective_role,
    rows_deleted
  ) values (
    v_target_hmac,
    p_key_version,
    p_operator_ticket_ref,
    session_user::text,
    current_user::text,
    v_counts
  );

  return jsonb_build_object(
    'status', 'purged',
    'operatorTicketRef', p_operator_ticket_ref,
    'hmacKeyVersion', p_key_version,
    'rowsDeleted', v_counts
  );
end;
$$;

grant usage on schema extensions to sba_purge_owner;
alter function sba_internal.privacy_purge_user_data(uuid, text, text) owner to sba_purge_owner;
revoke all on function sba_internal.privacy_purge_user_data(uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function sba_internal.privacy_purge_user_data(uuid, text, text) to sba_privacy_ops;


-- -----------------------------------------------------------------------------
-- 13. Exposed PostgREST Wrapper RPCs (R5-01 Option B: Selected Architecture)
--     * sba_internal remains EXCLUDED from PostgREST pgrst.db_schemas.
--     * Edge Functions call public.sba_rpc_* via supabaseAdmin.rpc() using
--       server-side SUPABASE_SERVICE_ROLE_KEY (never sent to browser or logged).
--     * All wrappers are SECURITY INVOKER (zero unnecessary SECURITY DEFINER),
--       SET search_path = '', enforce current_user = 'service_role', and revoke
--       EXECUTE from PUBLIC, anon, and authenticated.
--     * sba_internal.privacy_purge_user_data has NO public wrapper and remains
--       unreachable via PostgREST or service_role.
--     * Post-deployment: run `NOTIFY pgrst, 'reload schema';` to refresh cache.
-- -----------------------------------------------------------------------------
create or replace function public.sba_rpc_consume_rate_limit(
  p_actor_user_id uuid,
  p_action text,
  p_limit int,
  p_window_seconds int default 60
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user <> 'service_role' then
    raise exception 'FORBIDDEN_WRAPPER_CALLER' using errcode = '42501';
  end if;
  return sba_internal.consume_rate_limit(p_actor_user_id, p_action, p_limit, p_window_seconds);
end;
$$;
alter function public.sba_rpc_consume_rate_limit(uuid, text, int, int) owner to sba_definer_owner;
revoke all on function public.sba_rpc_consume_rate_limit(uuid, text, int, int) from public, anon, authenticated, service_role;
grant execute on function public.sba_rpc_consume_rate_limit(uuid, text, int, int) to service_role;

create or replace function public.sba_rpc_issue_session(
  p_actor_user_id uuid,
  p_instrument_id text,
  p_task_id text,
  p_requested_mode text,
  p_nonce_hash bytea,
  p_client_app_version text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user <> 'service_role' then
    raise exception 'FORBIDDEN_WRAPPER_CALLER' using errcode = '42501';
  end if;
  return sba_internal.issue_session(
    p_actor_user_id, p_instrument_id, p_task_id, p_requested_mode, p_nonce_hash, p_client_app_version
  );
end;
$$;
alter function public.sba_rpc_issue_session(uuid, text, text, text, bytea, text) owner to sba_definer_owner;
revoke all on function public.sba_rpc_issue_session(uuid, text, text, text, bytea, text) from public, anon, authenticated, service_role;
grant execute on function public.sba_rpc_issue_session(uuid, text, text, text, bytea, text) to service_role;

create or replace function public.sba_rpc_submit_attested_attempt(
  p_actor_user_id uuid,
  p_session_id uuid,
  p_nonce_hash bytea,
  p_idempotency_key uuid,
  p_attempt jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user <> 'service_role' then
    raise exception 'FORBIDDEN_WRAPPER_CALLER' using errcode = '42501';
  end if;
  return sba_internal.submit_attested_attempt(
    p_actor_user_id, p_session_id, p_nonce_hash, p_idempotency_key, p_attempt
  );
end;
$$;
alter function public.sba_rpc_submit_attested_attempt(uuid, uuid, bytea, uuid, jsonb) owner to sba_definer_owner;
revoke all on function public.sba_rpc_submit_attested_attempt(uuid, uuid, bytea, uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.sba_rpc_submit_attested_attempt(uuid, uuid, bytea, uuid, jsonb) to service_role;

create or replace function public.sba_rpc_supersede_attempt(
  p_actor_user_id uuid,
  p_superseded_ledger_id uuid,
  p_reason_code text,
  p_reason_note text default null,
  p_replacement_ledger_id uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user <> 'service_role' then
    raise exception 'FORBIDDEN_WRAPPER_CALLER' using errcode = '42501';
  end if;
  return sba_internal.supersede_attempt(
    p_actor_user_id, p_superseded_ledger_id, p_reason_code, p_reason_note, p_replacement_ledger_id
  );
end;
$$;
alter function public.sba_rpc_supersede_attempt(uuid, uuid, text, text, uuid) owner to sba_definer_owner;
revoke all on function public.sba_rpc_supersede_attempt(uuid, uuid, text, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.sba_rpc_supersede_attempt(uuid, uuid, text, text, uuid) to service_role;

create or replace function public.sba_rpc_cleanup_expired_sessions(
  p_grace_interval interval default interval '24 hours',
  p_batch_limit int default 1000
)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user <> 'service_role' then
    raise exception 'FORBIDDEN_WRAPPER_CALLER' using errcode = '42501';
  end if;
  return sba_internal.cleanup_expired_sessions(p_grace_interval, p_batch_limit);
end;
$$;
alter function public.sba_rpc_cleanup_expired_sessions(interval, int) owner to sba_definer_owner;
revoke all on function public.sba_rpc_cleanup_expired_sessions(interval, int) from public, anon, authenticated, service_role;
grant execute on function public.sba_rpc_cleanup_expired_sessions(interval, int) to service_role;

create or replace function public.sba_rpc_cleanup_rate_limit_buckets(
  p_older_than interval default interval '24 hours',
  p_batch_limit int default 5000
)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user <> 'service_role' then
    raise exception 'FORBIDDEN_WRAPPER_CALLER' using errcode = '42501';
  end if;
  return sba_internal.cleanup_rate_limit_buckets(p_older_than, p_batch_limit);
end;
$$;
alter function public.sba_rpc_cleanup_rate_limit_buckets(interval, int) owner to sba_definer_owner;
revoke all on function public.sba_rpc_cleanup_rate_limit_buckets(interval, int) from public, anon, authenticated, service_role;
grant execute on function public.sba_rpc_cleanup_rate_limit_buckets(interval, int) to service_role;
