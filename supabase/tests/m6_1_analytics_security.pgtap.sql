-- QCoach Studio — M6.1.1 Analytics Foundation Security, Recursive Metadata & Retention pgTAP Suite
-- Executes against isolated PostgreSQL 15 / Supabase-compatible staging database.
begin;

select plan(34);

-- 1. Schema existence, additive boundary & superseded 4-arg bypass removal (C-01)
select has_table('public', 'account_analytics_preferences', 'account_analytics_preferences table exists');
select has_table('public', 'analytics_events', 'analytics_events table exists');
select has_table('public', 'analytics_daily_rollups', 'analytics_daily_rollups table exists');
select has_table('public', 'analytics_governance_audit_log', 'analytics_governance_audit_log table exists');
select hasnt_table('public', 'experiment_definitions', 'M6.4 experiment_definitions must NOT exist in M6.1');
select hasnt_table('public', 'experiment_assignments', 'M6.4 experiment_assignments must NOT exist in M6.1');
select has_table('public', 'practice_events', 'Legacy practice_events table remains intact');
select has_function('public', 'set_analytics_consent', array['boolean','boolean','text'], '3-arg set_analytics_consent exists (no p_delete_existing bypass)');
select hasnt_function('public', 'set_analytics_consent', array['boolean','boolean','text','boolean'], 'Superseded 4-arg bypass signature does not exist');

-- 2. RLS enabled & direct client write privileges revoked
select ok(
  (select relrowsecurity from pg_class where oid = 'public.analytics_events'::regclass),
  'RLS enabled on analytics_events'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.account_analytics_preferences'::regclass),
  'RLS enabled on account_analytics_preferences'
);
select ok(
  not has_table_privilege('authenticated', 'public.analytics_events', 'INSERT')
  and not has_table_privilege('authenticated', 'public.analytics_events', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.analytics_events', 'DELETE'),
  'authenticated has zero direct INSERT/UPDATE/DELETE privileges on analytics_events'
);
select ok(
  not has_table_privilege('anon', 'public.analytics_events', 'SELECT')
  and not has_table_privilege('anon', 'public.analytics_events', 'INSERT'),
  'anon has zero access to analytics_events'
);
select ok(
  not has_function_privilege('authenticated', 'public.purge_expired_analytics_events(timestamptz)', 'EXECUTE'),
  'authenticated cannot execute purge_expired_analytics_events'
);

-- Seed two disposable test users (User A and User B)
insert into auth.users (id, email)
values
  ('11111111-1111-1111-1111-111111111111', 'm6_user_a@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'm6_user_b@test.local')
on conflict (id) do nothing;

insert into public.profiles (id, display_name, role)
values
  ('11111111-1111-1111-1111-111111111111', 'M6 User A', 'user'),
  ('22222222-2222-2222-2222-222222222222', 'M6 User B', 'user')
on conflict (id) do nothing;

-- Switch to User A
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

-- 3. Absent preference fails closed (DEC-M6-01)
select is(
  (public.get_my_analytics_preferences()->>'analytics_consent')::boolean,
  false,
  'Absent preference row returns analytics_consent = false'
);
select is(
  public.ingest_analytics_events(jsonb_build_array(jsonb_build_object(
    'client_event_id', 'ev_no_pref_001',
    'event_name', 'practice.session_started',
    'session_id', 'sess_001',
    'instrument_id', 'ukulele',
    'app_surface', 'stage',
    'client_occurred_at', now()
  )))->>'reason',
  'CONSENT_NOT_GRANTED',
  'ingest_analytics_events fails closed when preference row is absent'
);

-- 4. Grant consent -> valid event + safe nested metadata accepted; duplicate idempotent (C-03)
select is(
  (public.set_analytics_consent(true, false, '2026-12.v1')->>'analytics_consent')::boolean,
  true,
  'User A can opt in via 3-arg set_analytics_consent'
);
select is(
  (public.ingest_analytics_events(jsonb_build_array(
    jsonb_build_object(
      'client_event_id', 'ev_seg_001',
      'event_name', 'practice.active_segment_completed',
      'session_id', 'sess_001',
      'instrument_id', 'ukulele',
      'app_surface', 'stage',
      'active_play_ms', 15000,
      'client_occurred_at', now(),
      'metadata', jsonb_build_object(
        'end_reason', 'completed',
        'context', jsonb_build_object('bpm', 84, 'bars', jsonb_build_array(1, 2, 3, 4))
      )
    ),
    jsonb_build_object(
      'client_event_id', 'ev_seg_001',
      'event_name', 'practice.active_segment_completed',
      'session_id', 'sess_001',
      'instrument_id', 'ukulele',
      'app_surface', 'stage',
      'active_play_ms', 15000,
      'client_occurred_at', now()
    )
  ))->>'accepted')::int,
  1,
  'Safe nested metadata accepted and duplicate client_event_id deduplicated on retry'
);

-- 5. C-03 Recursive forbidden metadata keys (nested object, array object, mixed-case nested key)
select is(
  (public.ingest_analytics_events(jsonb_build_array(
    jsonb_build_object('client_event_id','ev_nest_obj','event_name','practice.session_started','session_id','sess_n','app_surface','stage','client_occurred_at',now(),'metadata',jsonb_build_object('context',jsonb_build_object('email','secret@example.com')))
  ))->>'validation_reason'),
  'FORBIDDEN_METADATA_KEY',
  'Nested object { context: { email } } rejected with safe FORBIDDEN_METADATA_KEY reason'
);
select is(
  (public.ingest_analytics_events(jsonb_build_array(
    jsonb_build_object('client_event_id','ev_nest_arr','event_name','practice.session_started','session_id','sess_n','app_surface','stage','client_occurred_at',now(),'metadata',jsonb_build_object('items',jsonb_build_array(jsonb_build_object('raw_audio','base64data'))))
  ))->>'rejected')::int,
  1,
  'Array containing object { items: [{ raw_audio }] } rejected'
);
select is(
  (public.ingest_analytics_events(jsonb_build_array(
    jsonb_build_object('client_event_id','ev_nest_case','event_name','practice.session_started','session_id','sess_n','app_surface','stage','client_occurred_at',now(),'metadata',jsonb_build_object('nested',jsonb_build_object('Display_Name','Joy')))
  ))->>'rejected')::int,
  1,
  'Mixed-case nested key Display_Name rejected case-insensitively'
);

-- 6. Anti-spoofing, 5s floor, clock-skew, and batch limit 25
select is(
  (public.ingest_analytics_events(jsonb_build_array(
    jsonb_build_object('client_event_id','ev_bad_1','user_id','22222222-2222-2222-2222-222222222222','event_name','practice.session_started','session_id','sess_1','app_surface','stage','client_occurred_at',now()),
    jsonb_build_object('client_event_id','ev_bad_2','trust_class','server_verified','event_name','practice.session_started','session_id','sess_1','app_surface','stage','client_occurred_at',now()),
    jsonb_build_object('client_event_id','ev_bad_3','event_name','practice.active_segment_completed','session_id','sess_1','app_surface','stage','active_play_ms',4999,'client_occurred_at',now()),
    jsonb_build_object('client_event_id','ev_bad_4','event_name','practice.session_started','session_id','sess_1','app_surface','stage','client_occurred_at',now() + interval '20 minutes'),
    jsonb_build_object('client_event_id','ev_bad_5','event_name','practice.session_started','session_id','sess_1','app_surface','stage','client_occurred_at',now() - interval '35 days')
  ))->>'rejected')::int,
  5,
  'All 5 spoofed/below-floor/out-of-window events rejected'
);
select is(
  public.ingest_analytics_events(
    (select jsonb_agg(jsonb_build_object(
      'client_event_id', 'ev_batch_' || g::text,
      'event_name', 'practice.session_started',
      'session_id', 'sess_b',
      'app_surface', 'stage',
      'client_occurred_at', now()
    )) from generate_series(1, 26) as g)
  )->>'reason',
  'BATCH_LIMIT_EXCEEDED',
  'Batch > 25 events rejected'
);

-- 7. User B cannot read User A rows; User B opts in and logs 1 event
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
select is((select count(*)::int from public.analytics_events), 0, 'User B sees 0 of User A rows via RLS');
select is((public.set_analytics_consent(true, false, '2026-12.v1')->>'analytics_consent')::boolean, true, 'User B opts in');
select is(
  (public.ingest_analytics_events(jsonb_build_array(jsonb_build_object(
    'client_event_id', 'ev_b_001',
    'event_name', 'practice.session_started',
    'session_id', 'sess_b1',
    'instrument_id', 'guitar',
    'app_surface', 'stage',
    'client_occurred_at', now()
  )))->>'accepted')::int,
  1,
  'User B event accepted'
);

-- 8. C-01 Unconditional withdrawal erasure + repeated withdrawal + cross-user isolation
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
select is(
  (public.set_analytics_consent(false, false, '2026-12.v1')->>'deleted_raw_events')::int,
  1,
  'User A withdrawal unconditionally deletes User A raw events in same transaction'
);
select is(
  (public.set_analytics_consent(false, false, '2026-12.v1')->>'deleted_raw_events')::int,
  0,
  'Repeated withdrawal is idempotent and deletes 0 rows'
);
select is(
  public.ingest_analytics_events(jsonb_build_array(jsonb_build_object(
    'client_event_id', 'ev_after_withdraw',
    'event_name', 'practice.session_started',
    'session_id', 'sess_w',
    'app_surface', 'stage',
    'client_occurred_at', now()
  )))->>'reason',
  'CONSENT_NOT_GRANTED',
  'Subsequent ingestion fails closed after withdrawal'
);

-- Verify User B row survived User A withdrawal
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
select is((select count(*)::int from public.analytics_events), 1, 'User B raw events untouched when User A withdraws');

-- 9. C-01 minor_restricted forced-false deletes any existing raw events & blocks ingestion
reset role;
insert into public.analytics_events (
  user_id, client_event_id, event_name, session_id, app_surface, client_occurred_at
) values (
  '11111111-1111-1111-1111-111111111111', 'ev_minor_pre', 'practice.session_started', 's_m0', 'stage', now()
);
update public.account_analytics_preferences
set age_band_flag = 'minor_restricted'
where user_id = '11111111-1111-1111-1111-111111111111';

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
select is(
  (public.set_analytics_consent(true, false, '2026-12.v1')->>'deleted_raw_events')::int,
  1,
  'minor_restricted forced-false unconditionally deletes caller raw events even when p_analytics_consent=true is passed'
);

-- 10. C-02 Exact retention boundaries: R1 (180d) & R2 (90d) purged, R4 daily rollups preserved
reset role;
insert into public.analytics_daily_rollups (rollup_date, metric_id, instrument_id, segment_key, learner_count, event_count)
values (current_date - 400, 'M6-RET-01', 'ukulele', 'all', 12, 45)
on conflict do nothing;

insert into public.analytics_events (
  user_id, client_event_id, event_name, session_id, app_surface, client_occurred_at, server_received_at
) values
  ('22222222-2222-2222-2222-222222222222', 'ev_r1_181d', 'practice.session_started', 's_old', 'stage', now() - interval '181 days', now() - interval '181 days'),
  ('22222222-2222-2222-2222-222222222222', 'ev_r1_179d', 'practice.session_started', 's_ok', 'stage', now() - interval '179 days', now() - interval '179 days'),
  ('22222222-2222-2222-2222-222222222222', 'ev_r2_91d', 'audio.mic_friction_observed', 's_old', 'stage', now() - interval '91 days', now() - interval '91 days'),
  ('22222222-2222-2222-2222-222222222222', 'ev_r2_89d', 'audio.mic_friction_observed', 's_ok', 'stage', now() - interval '89 days', now() - interval '89 days');

select is(
  (public.purge_expired_analytics_events(now())->>'r1_deleted')::int,
  1,
  'purge_expired_analytics_events deletes R1 > 180d (181d) and retains R1 <= 180d (179d)'
);
select is(
  (select count(*)::int from public.analytics_events where user_id = '22222222-2222-2222-2222-222222222222'),
  3,
  'User B retains ev_b_001 + ev_r1_179d + ev_r2_89d (R2 91d deleted, R2 89d retained)'
);
select is(
  (select count(*)::int from public.analytics_daily_rollups where metric_id = 'M6-RET-01'),
  1,
  'Class R4 anonymised daily rollups older than 400 days are untouched by retention purge'
);

select * from finish();
rollback;
