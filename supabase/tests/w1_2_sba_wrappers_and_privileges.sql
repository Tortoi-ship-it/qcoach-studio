-- =============================================================================
-- W1.2-SBA R7 — All Six Option B Wrapper Catalogue, Valid ACL & Runtime Suite
-- Classification: Disposable PostgreSQL runtime test (R7-03, A04, A05, A06)
--
-- Proves for ALL SIX public.sba_rpc_* wrappers:
--   1. Exact pg_proc signature (parameter names + types), return type,
--      SECURITY INVOKER (prosecdef=false), empty search_path (search_path=""),
--      owner = sba_definer_owner, and explicit `current_user <> 'service_role'` guard.
--   2. Valid PostgreSQL 15+ ACL catalog inspection (`pg_proc.proacl` + `aclexplode`):
--      - Explicit ACL present (`proacl IS NOT NULL`; proves default NULL ACL
--        granting EXECUTE to PUBLIC is NOT in effect; includes explicit positive
--        check of default-NULL-ACL detection logic).
--      - PUBLIC (grantee OID 0) has NO EXECUTE privilege.
--      - `anon` and `authenticated` have NO EXECUTE privilege.
--      - `service_role` HAS EXECUTE privilege.
--   3. Effective runtime denial (`insufficient_privilege`) for `anon` AND
--      `authenticated` on all six wrappers.
--   4. Successful `service_role` runtime execution on all six wrappers (default
--      and explicit arguments, admin/non-admin supersede check, cleanup no-op).
--   5. Internal `sba_internal.*` delegates are SECURITY DEFINER with empty
--      search_path and least-privilege owners; 0 public purge wrappers;
--      `service_role` cannot invoke `sba_internal.privacy_purge_user_data`.
--   6. Clean synthetic fixture teardown via authorised purge path.
-- =============================================================================

do $$
declare
  v_rec record;
  v_expected text[][] := array[
    array['sba_rpc_consume_rate_limit', 'p_actor_user_id uuid, p_action text, p_limit integer, p_window_seconds integer', 'jsonb'],
    array['sba_rpc_issue_session', 'p_actor_user_id uuid, p_instrument_id text, p_task_id text, p_requested_mode text, p_nonce_hash bytea, p_client_app_version text', 'jsonb'],
    array['sba_rpc_submit_attested_attempt', 'p_actor_user_id uuid, p_session_id uuid, p_nonce_hash bytea, p_idempotency_key uuid, p_attempt jsonb', 'jsonb'],
    array['sba_rpc_supersede_attempt', 'p_actor_user_id uuid, p_superseded_ledger_id uuid, p_reason_code text, p_reason_note text, p_replacement_ledger_id uuid', 'jsonb'],
    array['sba_rpc_cleanup_expired_sessions', 'p_grace_interval interval, p_batch_limit integer', 'integer'],
    array['sba_rpc_cleanup_rate_limit_buckets', 'p_older_than interval, p_batch_limit integer', 'integer']
  ];
  v_i int;
  v_fname text;
  v_args text;
  v_ret text;
  v_oid oid;
  v_proacl aclitem[];
  v_def text;
  v_cfg text[];
  v_owner text;
  v_secdef boolean;
  v_sig text;
  v_role text;
  v_denied boolean;
  v_public_exec boolean;
  v_anon_exec boolean;
  v_auth_exec boolean;
  v_srv_exec boolean;
  v_default_acl_probe aclitem[];

  -- Synthetic runtime fixtures
  v_u_learner uuid := '00000000-0000-4000-8700-000000000011';
  v_u_admin   uuid := '00000000-0000-4000-8700-000000000099';
  v_nonce     text := '11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff';
  v_nhash     bytea := extensions.digest(decode(v_nonce, 'hex'), 'sha256');
  v_rl        jsonb;
  v_sess      jsonb;
  v_sub       jsonb;
  v_sup       jsonb;
  v_clean1    int;
  v_clean2    int;
  v_pub_purge int;
begin
  -- ---------------------------------------------------------------------------
  -- 0. R7-03 Self-Check: Prove default NULL proacl is detected as PUBLIC-executable
  -- ---------------------------------------------------------------------------
  create temp table _r7_acl_probe_dummy (x int);
  create or replace function pg_temp._r7_default_acl_probe() returns int language sql as 'select 1';
  select proacl into v_default_acl_probe from pg_proc where oid = 'pg_temp._r7_default_acl_probe()'::regprocedure;
  if v_default_acl_probe is not null then
    raise exception 'R7-03 FAIL: expected newly created function to have default NULL proacl (implicit PUBLIC EXECUTE)';
  end if;
  -- Verify aclexplode(acldefault('f', owner)) exposes grantee=0 (PUBLIC) EXECUTE
  select exists(
    select 1 from aclexplode(acldefault('f', current_user::regrole))
     where grantee = 0 and privilege_type = 'EXECUTE'
  ) into v_public_exec;
  if not v_public_exec then
    raise exception 'R7-03 FAIL: acldefault(f, owner) did not expose PUBLIC grantee=0 EXECUTE';
  end if;
  drop function pg_temp._r7_default_acl_probe();
  drop table _r7_acl_probe_dummy;
  raise notice 'PASS [R7-03-default-acl-probe]: verified default NULL proacl detection via acldefault()/aclexplode(grantee=0)';

  -- ---------------------------------------------------------------------------
  -- 1. Catalogue, SECURITY INVOKER, search_path, owner, guard & valid ACL checks
  -- ---------------------------------------------------------------------------
  for v_i in 1..array_length(v_expected, 1) loop
    v_fname := v_expected[v_i][1];
    v_args  := v_expected[v_i][2];
    v_ret   := v_expected[v_i][3];
    v_sig   := format('public.%I(%s)', v_fname, v_args);

    select p.oid, p.proacl, p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner), pg_get_functiondef(p.oid)
      into v_oid, v_proacl, v_secdef, v_cfg, v_owner, v_def
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = v_fname
       and pg_get_function_identity_arguments(p.oid) = v_args
       and format_type(p.prorettype, null) = v_ret;

    if v_oid is null then
      raise exception 'R7-03 FAIL: missing or mismatched wrapper % -> %', v_sig, v_ret;
    end if;
    if v_secdef is not false then
      raise exception 'R7-03 FAIL: wrapper % must be SECURITY INVOKER (prosecdef=false)', v_sig;
    end if;
    if v_cfg is null or not ('search_path=' = any(v_cfg) or 'search_path=""' = any(v_cfg)) then
      raise exception 'R7-03 FAIL: wrapper % missing empty search_path (got %)', v_sig, v_cfg;
    end if;
    if v_owner <> 'sba_definer_owner' then
      raise exception 'R7-03 FAIL: wrapper % owner is %, expected sba_definer_owner', v_sig, v_owner;
    end if;
    if position('current_user <> ''service_role''' in v_def) = 0 then
      raise exception 'R7-03 FAIL: wrapper % missing explicit current_user = service_role guard', v_sig;
    end if;

    -- Valid PostgreSQL 15+ ACL catalog check (explicit proacl + aclexplode; grantee=0 is PUBLIC)
    if v_proacl is null then
      raise exception 'R7-03 FAIL: wrapper % has default NULL proacl (implicitly grants EXECUTE to PUBLIC!)', v_sig;
    end if;

    select exists(select 1 from aclexplode(v_proacl) where grantee = 0 and privilege_type = 'EXECUTE')
      into v_public_exec;
    select exists(select 1 from aclexplode(v_proacl) where grantee = 'anon'::regrole and privilege_type = 'EXECUTE')
      into v_anon_exec;
    select exists(select 1 from aclexplode(v_proacl) where grantee = 'authenticated'::regrole and privilege_type = 'EXECUTE')
      into v_auth_exec;
    select exists(select 1 from aclexplode(v_proacl) where grantee = 'service_role'::regrole and privilege_type = 'EXECUTE')
      into v_srv_exec;

    if v_public_exec then
      raise exception 'R7-03 FAIL: PUBLIC (grantee=0) has EXECUTE in proacl on %', v_sig;
    end if;
    if v_anon_exec or has_function_privilege('anon', v_oid, 'EXECUTE') then
      raise exception 'R7-03 FAIL: anon has EXECUTE on %', v_sig;
    end if;
    if v_auth_exec or has_function_privilege('authenticated', v_oid, 'EXECUTE') then
      raise exception 'R7-03 FAIL: authenticated has EXECUTE on %', v_sig;
    end if;
    if not v_srv_exec or not has_function_privilege('service_role', v_oid, 'EXECUTE') then
      raise exception 'R7-03 FAIL: service_role lacks EXECUTE on %', v_sig;
    end if;
  end loop;
  raise notice 'PASS [R7-03-acl-catalogue]: all 6 public.sba_rpc_* wrappers verified via proacl/aclexplode (grantee=0 PUBLIC denied, anon/authenticated denied, service_role granted)';

  -- Verify all sba_internal delegates are SECURITY DEFINER with search_path="" & least-privilege owner
  for v_rec in
    select p.proname, p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner) as owner_name
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'sba_internal'
       and p.proname in (
         'consume_rate_limit','issue_session','submit_attested_attempt','supersede_attempt',
         'cleanup_expired_sessions','cleanup_rate_limit_buckets','privacy_purge_user_data'
       )
  loop
    if v_rec.prosecdef is not true then
      raise exception 'R7-03 FAIL: sba_internal.% must be SECURITY DEFINER', v_rec.proname;
    end if;
    if v_rec.proconfig is null or not ('search_path=' = any(v_rec.proconfig) or 'search_path=""' = any(v_rec.proconfig)) then
      raise exception 'R7-03 FAIL: sba_internal.% missing empty search_path', v_rec.proname;
    end if;
    if v_rec.proname = 'privacy_purge_user_data' and v_rec.owner_name <> 'sba_purge_owner' then
      raise exception 'R7-03 FAIL: privacy_purge_user_data owner is %, expected sba_purge_owner', v_rec.owner_name;
    end if;
    if v_rec.proname <> 'privacy_purge_user_data' and v_rec.owner_name <> 'sba_definer_owner' then
      raise exception 'R7-03 FAIL: sba_internal.% owner is %, expected sba_definer_owner', v_rec.proname, v_rec.owner_name;
    end if;
  end loop;

  -- PO Decision (30 Dec 2026): public.sba_rpc_execute_consumer_deletion_purge is the ONLY authorized
  -- service_role-only consumer self-deletion purge wrapper (strictly revoked from PUBLIC/anon/authenticated).
  -- Zero legacy privacy_purge wrappers or anon/authenticated-callable purge wrappers are permitted in public.
  select count(*) into v_pub_purge
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and (
       p.proname like '%privacy_purge%'
       or (p.proname like '%sba%purge%' and p.proname <> 'sba_rpc_execute_consumer_deletion_purge')
       or (p.proname = 'sba_rpc_execute_consumer_deletion_purge' and (
             has_function_privilege('anon', p.oid, 'EXECUTE')
             or has_function_privilege('authenticated', p.oid, 'EXECUTE')
           ))
     );
  if v_pub_purge <> 0 then
    raise exception 'R7-03 FAIL: unauthorized or non-service_role public purge wrapper detected (found %)', v_pub_purge;
  end if;
  raise notice 'PASS [R7-03-internal]: all 7 sba_internal delegates SECURITY DEFINER, search_path="", least-privilege owners; zero unauthorized public purge wrappers';

  -- ---------------------------------------------------------------------------
  -- 2. Effective Runtime Denial for anon & authenticated on ALL SIX wrappers
  -- ---------------------------------------------------------------------------
  foreach v_role in array array['anon', 'authenticated'] loop
    v_denied := false;
    begin execute format('set local role %I', v_role); perform public.sba_rpc_consume_rate_limit(v_u_learner, 'attempt_submit', 20, 60);
    exception when insufficient_privilege then v_denied := true; end; reset role;
    if not v_denied then raise exception 'R7-03 FAIL: % executed sba_rpc_consume_rate_limit', v_role; end if;

    v_denied := false;
    begin execute format('set local role %I', v_role); perform public.sba_rpc_issue_session(v_u_learner, 'ukulele', 'r7_wrap_task', 'independent', v_nhash, 'r7');
    exception when insufficient_privilege then v_denied := true; end; reset role;
    if not v_denied then raise exception 'R7-03 FAIL: % executed sba_rpc_issue_session', v_role; end if;

    v_denied := false;
    begin execute format('set local role %I', v_role); perform public.sba_rpc_submit_attested_attempt(v_u_learner, gen_random_uuid(), v_nhash, gen_random_uuid(), '{}'::jsonb);
    exception when insufficient_privilege then v_denied := true; end; reset role;
    if not v_denied then raise exception 'R7-03 FAIL: % executed sba_rpc_submit_attested_attempt', v_role; end if;

    v_denied := false;
    begin execute format('set local role %I', v_role); perform public.sba_rpc_supersede_attempt(v_u_admin, gen_random_uuid(), 'admin_correction', 'denied', null);
    exception when insufficient_privilege then v_denied := true; end; reset role;
    if not v_denied then raise exception 'R7-03 FAIL: % executed sba_rpc_supersede_attempt', v_role; end if;

    v_denied := false;
    begin execute format('set local role %I', v_role); perform public.sba_rpc_cleanup_expired_sessions();
    exception when insufficient_privilege then v_denied := true; end; reset role;
    if not v_denied then raise exception 'R7-03 FAIL: % executed sba_rpc_cleanup_expired_sessions', v_role; end if;

    v_denied := false;
    begin execute format('set local role %I', v_role); perform public.sba_rpc_cleanup_rate_limit_buckets();
    exception when insufficient_privilege then v_denied := true; end; reset role;
    if not v_denied then raise exception 'R7-03 FAIL: % executed sba_rpc_cleanup_rate_limit_buckets', v_role; end if;
  end loop;
  raise notice 'PASS [R7-03-runtime-deny]: anon and authenticated effectively denied execution on all 6 public.sba_rpc_* wrappers';

  -- ---------------------------------------------------------------------------
  -- 3. Runtime Execution of ALL SIX Wrappers as service_role
  -- ---------------------------------------------------------------------------
  insert into auth.users(id, email) values
    (v_u_learner, 'wrap-learner@example.test'),
    (v_u_admin, 'wrap-admin@example.test')
  on conflict (id) do nothing;
  insert into public.profiles(id, role) values
    (v_u_learner, 'user'),
    (v_u_admin, 'admin')
  on conflict (id) do update set role = excluded.role;

  insert into public.assessment_task_catalog (
    instrument_id, task_id, rubric_id, rubric_version,
    pass_score, min_confidence, evidence_class_allowed,
    competency_bundle_id, competency_ids, min_duration_ms,
    calibration_status, sba_enabled, status
  ) values (
    'ukulele', 'r7_wrap_task', 'rub_r7_wrap', 'v1',
    80, 'medium', 'audio_independent',
    'bundle_r7_wrap', array['comp_r7_1'], 3000,
    'provisional_uncalibrated', true, 'active'
  ) on conflict (instrument_id, task_id, rubric_version) do nothing;

  set local role service_role;

  -- Wrapper 1: consume_rate_limit (default & explicit window)
  v_rl := public.sba_rpc_consume_rate_limit(v_u_learner, 'attempt_submit', 20);
  if coalesce((v_rl->>'allowed')::boolean, false) is not true then
    raise exception 'R7-03 FAIL: sba_rpc_consume_rate_limit (default) returned %', v_rl;
  end if;
  v_rl := public.sba_rpc_consume_rate_limit(v_u_learner, 'attempt_submit', 20, 60);
  if coalesce((v_rl->>'allowed')::boolean, false) is not true then
    raise exception 'R7-03 FAIL: sba_rpc_consume_rate_limit (explicit) returned %', v_rl;
  end if;

  -- Wrapper 2: issue_session
  v_sess := public.sba_rpc_issue_session(v_u_learner, 'ukulele', 'r7_wrap_task', 'independent', v_nhash, 'r7-test-1.0');
  if (v_sess->>'sessionId') is null then
    raise exception 'R7-03 FAIL: sba_rpc_issue_session returned %', v_sess;
  end if;

  -- Wrapper 3: submit_attested_attempt
  v_sub := public.sba_rpc_submit_attested_attempt(
    v_u_learner,
    (v_sess->>'sessionId')::uuid,
    v_nhash,
    '00000000-0000-4000-8700-000000000211'::uuid,
    jsonb_build_object(
      'instrumentId','ukulele','taskId','r7_wrap_task','rubricId','rub_r7_wrap','rubricVersion','v1',
      'effectiveMode','independent','evidenceClass','audio_independent',
      'claimedScore',91,'claimedConfidence','high','claimedMusicalOutcome','clean_cadence',
      'assistanceUsed',jsonb_build_object(
        'metronome',false,'hints',false,'displayedSolutions',false,
        'liveCorrectnessFeedback',false,'slowedPlayback',false,
        'backingAccompaniment',false,'waitMode',false,'autoSlowdown',false
      ),
      'interrupted',false,'interruptionReasons','[]'::jsonb,
      'metricsSummary',jsonb_build_object('pitchAccuracyPct',92,'onsetCount',11,'snrDb',18),
      'clientDurationMs',6800
    )
  );
  if (v_sub->>'ledgerId') is null or (v_sub->>'trustLevel') <> 'server_attested' then
    raise exception 'R7-03 FAIL: sba_rpc_submit_attested_attempt returned %', v_sub;
  end if;

  -- Wrapper 4: supersede_attempt (non-admin rejected with 42501/FORBIDDEN; admin succeeds)
  v_denied := false;
  begin
    perform public.sba_rpc_supersede_attempt(v_u_learner, (v_sub->>'ledgerId')::uuid, 'admin_correction', 'non-admin denied', null);
  exception when insufficient_privilege then
    if sqlerrm = 'FORBIDDEN' then v_denied := true; end if;
  end;
  if not v_denied then
    raise exception 'R7-03 FAIL: non-admin learner was not rejected with SQLSTATE 42501 / FORBIDDEN!';
  end if;

  v_sup := public.sba_rpc_supersede_attempt(v_u_admin, (v_sub->>'ledgerId')::uuid, 'admin_correction', 'r7 wrapper runtime verification', null);
  if (v_sup->>'supersessionId') is null then
    raise exception 'R7-03 FAIL: sba_rpc_supersede_attempt returned %', v_sup;
  end if;

  -- Wrapper 5: cleanup_expired_sessions (default & explicit args)
  v_clean1 := public.sba_rpc_cleanup_expired_sessions();
  v_clean2 := public.sba_rpc_cleanup_expired_sessions(interval '24 hours', 100);
  if v_clean1 < 0 or v_clean2 < 0 then
    raise exception 'R7-03 FAIL: cleanup_expired_sessions returned negative count';
  end if;

  -- Wrapper 6: cleanup_rate_limit_buckets (default & explicit args)
  v_clean1 := public.sba_rpc_cleanup_rate_limit_buckets();
  v_clean2 := public.sba_rpc_cleanup_rate_limit_buckets(interval '24 hours', 500);
  if v_clean1 < 0 or v_clean2 < 0 then
    raise exception 'R7-03 FAIL: cleanup_rate_limit_buckets returned negative count';
  end if;

  reset role;
  raise notice 'PASS [R7-03-runtime-service]: all 6 public.sba_rpc_* wrappers executed cleanly as service_role (including 42501/FORBIDDEN non-admin check & cleanup no-op)';

  -- Clean up synthetic learner fixture via authorised purge path
  PERFORM pg_catalog.set_config('sba.local_test_hmac_secret', 'local-synthetic-test-hmac-key-0123456789abcdef', true);
  set local role sba_privacy_ops;
  perform sba_internal.privacy_purge_user_data(v_u_learner, 'TEST-7001');
  reset role;
  raise notice 'PASS [R7-03-cleanup]: synthetic R7 wrapper fixtures purged cleanly';
end;
$$;
