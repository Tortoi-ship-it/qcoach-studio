-- QCoach Studio M5 Remediation v1.4 (7.5.5-m5) — pgTAP Database Security, Canonical Drill Thresholds, Plan-Block Identity, Timezone, Multi-Batch & Evidence Ownership Tests
-- Run ONLY against an isolated local/staging test database (NEVER production).

begin;
select plan(55);

insert into auth.users (id, email)
values
  ('11111111-1111-1111-1111-111111111111', 'm5_user_a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'm5_user_b@example.test')
on conflict (id) do nothing;

insert into public.profiles (id, display_name, role, subscription_tier)
values
  ('11111111-1111-1111-1111-111111111111', 'M5 User A', 'user', 'free'),
  ('22222222-2222-2222-2222-222222222222', 'M5 User B', 'user', 'free')
on conflict (id) do nothing;

-- 1-6: RLS enabled on all 6 additive M5 tables
select ok((select relrowsecurity from pg_class where oid = 'public.account_achievement_preferences'::regclass), 'RLS enabled on account_achievement_preferences');
select ok((select relrowsecurity from pg_class where oid = 'public.achievement_event_inbox'::regclass), 'RLS enabled on achievement_event_inbox');
select ok((select relrowsecurity from pg_class where oid = 'public.achievement_ledger'::regclass), 'RLS enabled on achievement_ledger');
select ok((select relrowsecurity from pg_class where oid = 'public.achievement_day_facts'::regclass), 'RLS enabled on achievement_day_facts');
select ok((select relrowsecurity from pg_class where oid = 'public.achievement_guest_imports'::regclass), 'RLS enabled on achievement_guest_imports');
select ok((select relrowsecurity from pg_class where oid = 'public.achievement_guest_import_batches'::regclass), 'RLS enabled on achievement_guest_import_batches');

-- 7-10: Zero direct authenticated write grants; anon zero access
select ok(not has_table_privilege('authenticated', 'public.achievement_ledger', 'INSERT'), 'authenticated cannot directly INSERT achievement_ledger');
select ok(not has_table_privilege('authenticated', 'public.achievement_day_facts', 'INSERT'), 'authenticated cannot directly INSERT achievement_day_facts');
select ok(not has_table_privilege('authenticated', 'public.achievement_guest_import_batches', 'INSERT'), 'authenticated cannot directly INSERT achievement_guest_import_batches');
select ok(not has_function_privilege('anon', 'public.set_account_achievement_timezone(text)', 'EXECUTE'), 'anon cannot EXECUTE set_account_achievement_timezone');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

-- 11: Direct INSERT into achievement_ledger denied
select throws_ok(
  $$insert into public.achievement_ledger (user_id, scope_key, achievement_id, definition_version, family, trust_class)
    values ('11111111-1111-1111-1111-111111111111', 'account', 'streak_14_days', '1.0.0', 'practice_consistency', 'server_verified')$$,
  '42501', null, 'Direct authenticated INSERT into achievement_ledger is denied'
);

-- 12-13 (P1-B fail-closed): Without authoritative account timezone, even a qualifying scorecard creates ZERO day facts
insert into public.drill_scorecards (user_id, instrument, drill_id, best_score, attempt_count, passed, passed_at, updated_at)
values ('11111111-1111-1111-1111-111111111111', 'ukulele', 'drill-ch-c', 85, 1, true, now(), now())
on conflict (user_id, instrument, drill_id) do update set best_score = 85, passed = true, passed_at = now(), updated_at = now();

select is(
  (public.submit_achievement_event(jsonb_build_object(
    'client_event_id', 'ev_no_tz_001', 'instrument', 'ukulele', 'event_type', 'drill_complete',
    'source_ref', 'drill-ch-c',
    'local_date', to_char(now() at time zone 'UTC', 'YYYY-MM-DD'), 'client_occurred_at', now()::text
  ))->>'day_fact_created')::boolean,
  false, 'P1-B: Without authoritative timezone, day_fact_created=false (fail closed)'
);
select is((select count(*)::int from public.achievement_day_facts), 0, 'P1-B: 0 day facts without authoritative timezone');

-- 14-15 (P1-B): Invalid timezone rejected; valid IANA timezone accepted (America/New_York)
select throws_ok($$select public.set_account_achievement_timezone('Mars/Olympus_Mons')$$, '22023', null, 'P1-B: Invalid IANA timezone rejected');
select is((public.set_account_achievement_timezone('America/New_York')->>'ok')::boolean, true, 'P1-B: Valid IANA timezone accepted');

-- 16 (P1-B): Conflicting browser local_date vs authoritative America/New_York date is REJECTED
select throws_ok(
  $$select public.submit_achievement_event(jsonb_build_object(
    'client_event_id', 'ev_bad_tz_date', 'instrument', 'ukulele', 'event_type', 'drill_complete',
    'source_ref', 'drill-ch-c',
    'local_date', to_char(((now() at time zone 'America/New_York')::date + 1), 'YYYY-MM-DD'),
    'client_occurred_at', now()::text
  ))$$,
  '22023', null, 'P1-B: Conflicting browser local_date rejected against authoritative timezone'
);

-- 17-18 (P1-A): Zero-progress / empty default drill_scorecard & song_progress rows DO NOT corroborate
insert into public.drill_scorecards (user_id, instrument, drill_id, best_score, attempt_count, passed, updated_at)
values ('11111111-1111-1111-1111-111111111111', 'ukulele', 'drill-empty-0', 0, 1, false, now())
on conflict (user_id, instrument, drill_id) do update set best_score = 0, passed = false, updated_at = now();

select is(
  (public.submit_achievement_event(jsonb_build_object(
    'client_event_id', 'ev_empty_drill', 'instrument', 'ukulele', 'event_type', 'drill_complete',
    'source_ref', 'drill-empty-0',
    'local_date', to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), 'client_occurred_at', now()::text
  ))->>'corroboration_status'),
  'client_reported_only', 'P1-A: Zero-score unpassed drill_scorecard row does NOT corroborate'
);

insert into public.song_progress (user_id, instrument, song_norm_key, best_listen_score, stars, loops_completed, updated_at)
values ('11111111-1111-1111-1111-111111111111', 'ukulele', 'song_zero', 0, 0, 0, now())
on conflict (user_id, instrument, song_norm_key) do update set best_listen_score = 0, stars = 0, loops_completed = 0, updated_at = now();

select is(
  (public.submit_achievement_event(jsonb_build_object(
    'client_event_id', 'ev_empty_song', 'instrument', 'ukulele', 'event_type', 'song_complete',
    'source_ref', 'song_zero',
    'local_date', to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), 'client_occurred_at', now()::text
  ))->>'corroboration_status'),
  'client_reported_only', 'P1-A: Zero-progress default song_progress row does NOT corroborate'
);

-- 19-20 (P1-A + P1-B positive): Qualifying drill_scorecard + authoritative timezone creates day facts ONCE
select is(
  (public.submit_achievement_event(jsonb_build_object(
    'client_event_id', 'ev_valid_tz_001', 'instrument', 'ukulele', 'event_type', 'drill_complete',
    'source_ref', 'drill-ch-c',
    'local_date', to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), 'client_occurred_at', (now() - interval '1 second')::text
  ))->>'day_fact_created')::boolean,
  true, 'P1-A/P1-B: Qualifying drill_scorecard + authoritative timezone creates day fact'
);
select is((select count(*)::int from public.achievement_day_facts), 2, 'Account + instrument day facts created once');

-- 21 (P1-B): Reusing the SAME underlying scorecard update cannot manufacture a second day fact
select is(
  (public.submit_achievement_event(jsonb_build_object(
    'client_event_id', 'ev_reuse_source_001', 'instrument', 'ukulele', 'event_type', 'drill_complete',
    'source_ref', 'drill-ch-c',
    'local_date', to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), 'client_occurred_at', now()::text
  ))->>'day_fact_created')::boolean,
  false, 'P1-B: Reusing same scorecard update does not create a second day fact'
);

-- 22-23 (P1-B song plan exact match): Song B does NOT corroborate Song A; exact qualifying Song A corroborates
insert into public.instrument_learning_states (user_id, instrument, learning_state, updated_at)
values (
  '11111111-1111-1111-1111-111111111111', 'guitar',
  jsonb_build_object(
    'dailyPlans', jsonb_build_object(to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), jsonb_build_object('song', true)),
    'dailyPlanExpected', jsonb_build_object(to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), jsonb_build_object('song', 'song:song_a'))
  ), now()
) on conflict (user_id, instrument) do update set learning_state = excluded.learning_state, updated_at = now();

insert into public.song_progress (user_id, instrument, song_norm_key, best_listen_score, stars, loops_completed, updated_at)
values ('11111111-1111-1111-1111-111111111111', 'guitar', 'song_b', 90, 3, 2, now())
on conflict (user_id, instrument, song_norm_key) do update set best_listen_score = 90, stars = 3, updated_at = now();

select is(
  (public.submit_achievement_event(jsonb_build_object(
    'client_event_id', 'ev_song_mismatch', 'instrument', 'guitar', 'event_type', 'plan_block_complete',
    'source_ref', 'song',
    'local_date', to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), 'client_occurred_at', (now() - interval '2 seconds')::text,
    'metadata', jsonb_build_object('blockKey', 'song', 'expectedDrillId', 'song:song_a')
  ))->>'corroboration_status'),
  'client_reported_only', 'Song B does NOT corroborate expected Song A'
);

insert into public.song_progress (user_id, instrument, song_norm_key, best_listen_score, stars, loops_completed, updated_at)
values ('11111111-1111-1111-1111-111111111111', 'guitar', 'song_a', 86, 3, 1, now())
on conflict (user_id, instrument, song_norm_key) do update set best_listen_score = 86, stars = 3, updated_at = now();

select is(
  (public.submit_achievement_event(jsonb_build_object(
    'client_event_id', 'ev_song_exact', 'instrument', 'guitar', 'event_type', 'plan_block_complete',
    'source_ref', 'song',
    'local_date', to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), 'client_occurred_at', (now() - interval '3 seconds')::text,
    'metadata', jsonb_build_object('blockKey', 'song', 'expectedDrillId', 'song:song_a')
  ))->>'corroboration_status'),
  'corroborated', 'Qualifying exact Song A corroborates expected Song A'
);

-- 24-27 (P2-B): DB-backed evidence_refs reject orphan event/scorecard/song and wrong-instrument scorecard; accept owned valid refs
select throws_ok(
  $$select public.sync_client_reported_achievements(jsonb_build_array(jsonb_build_object(
    'scope_key', 'inst:ukulele:plan:2026-12-02:f', 'instrument', 'ukulele', 'achievement_id', 'plan_block_completed',
    'definition_version', '1.0.0', 'family', 'musical_milestone',
    'evidence_refs', jsonb_build_array(jsonb_build_object('ref_type', 'event', 'ref_id', 'nonexistent_event_999', 'instrument', 'ukulele'))
  )))$$, '42501', null, 'P2-B: Orphan event evidence_ref rejected'
);
select throws_ok(
  $$select public.sync_client_reported_achievements(jsonb_build_array(jsonb_build_object(
    'scope_key', 'inst:ukulele:unit:1', 'instrument', 'ukulele', 'achievement_id', 'unit_completed',
    'definition_version', '1.0.0', 'family', 'musical_milestone',
    'evidence_refs', jsonb_build_array(jsonb_build_object('ref_type', 'scorecard', 'ref_id', 'nonexistent_drill_999', 'instrument', 'ukulele'))
  )))$$, '42501', null, 'P2-B: Orphan scorecard evidence_ref rejected'
);
select throws_ok(
  $$select public.sync_client_reported_achievements(jsonb_build_array(jsonb_build_object(
    'scope_key', 'inst:piano:pb:s1', 'instrument', 'piano', 'achievement_id', 'personal_best_song',
    'definition_version', '1.0.0', 'family', 'personal_best',
    'evidence_refs', jsonb_build_array(jsonb_build_object('ref_type', 'song', 'ref_id', 'song_a', 'instrument', 'piano'))
  )))$$, '42501', null, 'P2-B: Wrong-instrument song evidence_ref rejected (song_a belongs to guitar, not piano)'
);
select set_config(
  'qcoach.test_pb_res',
  public.sync_client_reported_achievements(jsonb_build_array(jsonb_build_object(
    'scope_key', 'inst:guitar:pb:song_a', 'instrument', 'guitar', 'achievement_id', 'personal_best_song',
    'definition_version', '1.0.0', 'family', 'personal_best',
    'evidence_refs', jsonb_build_array(jsonb_build_object('ref_type', 'song', 'ref_id', 'song_a', 'instrument', 'guitar')),
    'display_payload', jsonb_build_object('title', 'New Personal Best (Song)', 'details', jsonb_build_object('value', 86))
  )))::text,
  true
);
select is(
  jsonb_build_object(
    'updated_personal_bests', (current_setting('qcoach.test_pb_res')::jsonb->>'updated_personal_bests')::int,
    'ledger_verified', exists(
      select 1
      from public.achievement_ledger l
      where l.user_id = '11111111-1111-1111-1111-111111111111'
        and l.scope_key = 'inst:guitar:pb:song_a'
        and l.instrument = 'guitar'
        and l.achievement_id = 'personal_best_song'
        and l.family = 'personal_best'
        and l.evidence_refs @> jsonb_build_array(jsonb_build_object('ref_type', 'song', 'ref_id', 'song_a', 'instrument', 'guitar'))
    )
  ),
  jsonb_build_object('updated_personal_bests', 1, 'ledger_verified', true),
  'P2-B: Owned valid song evidence_ref accepted (updated_personal_bests=1 and ledger row verified)'
);

-- 28-31 (P2-A): Multi-batch guest import completes ONLY after all batches acknowledged
select is(
  (public.import_guest_achievements('imp_multi_1', jsonb_build_array(
    jsonb_build_object('scope_key', 'inst:bass:ctx:b1', 'instrument', 'bass', 'achievement_id', 'clear_improvement', 'definition_version', '1.0.0', 'family', 'improvement', 'evidence_refs', jsonb_build_array(jsonb_build_object('ref_type', 'guest_import', 'ref_id', 'b1', 'instrument', 'bass')))
  ), 0, 2)->>'all_batches_completed')::boolean,
  false, 'P2-A: Batch 0 of 2 returns all_batches_completed=false'
);
select is((select status from public.achievement_guest_imports where import_id = 'imp_multi_1'), 'in_progress', 'P2-A: Parent import remains in_progress after batch 0/2');
select is(
  (public.import_guest_achievements('imp_multi_1', jsonb_build_array(
    jsonb_build_object('scope_key', 'inst:harmonium:ctx:h1', 'instrument', 'harmonium', 'achievement_id', 'clear_improvement', 'definition_version', '1.0.0', 'family', 'improvement', 'evidence_refs', jsonb_build_array(jsonb_build_object('ref_type', 'guest_import', 'ref_id', 'h1', 'instrument', 'harmonium')))
  ), 1, 2)->>'all_batches_completed')::boolean,
  true, 'P2-A: Batch 1 of 2 returns all_batches_completed=true'
);
select is((select status from public.achievement_guest_imports where import_id = 'imp_multi_1'), 'completed', 'P2-A: Parent import transitions to completed after all batches acknowledged');

-- 32-34: Batch replay is idempotent; wrong ID/family & self-asserted guest origin still rejected
select is(
  (select jsonb_build_object(
    'ok', (r->>'ok')::boolean,
    'conflict', (r->>'conflict')::boolean,
    'idempotent_replay', (r->>'idempotent_replay')::boolean
  ) from (
    select public.import_guest_achievements('imp_multi_1', jsonb_build_array(
      jsonb_build_object('scope_key', 'inst:harmonium:ctx:h1', 'instrument', 'harmonium', 'achievement_id', 'clear_improvement', 'definition_version', '1.0.0', 'family', 'improvement', 'evidence_refs', jsonb_build_array(jsonb_build_object('ref_type', 'guest_import', 'ref_id', 'h1', 'instrument', 'harmonium')))
    ), 1, 2) as r
  ) s),
  jsonb_build_object('ok', true, 'conflict', false, 'idempotent_replay', true),
  'P2-A: Replayed identical batch 1 returns ok=true, conflict=false, idempotent_replay=true'
);
select throws_ok(
  $$select public.sync_client_reported_achievements(jsonb_build_array(jsonb_build_object(
    'scope_key', 'inst:ukulele:ctx:c1', 'instrument', 'ukulele', 'achievement_id', 'clear_improvement',
    'definition_version', '1.0.0', 'family', 'practice_consistency',
    'evidence_refs', jsonb_build_array(jsonb_build_object('ref_type', 'attempt', 'ref_id', 'a1'))
  )))$$, '22023', null, 'Wrong ID-to-family pair still rejected'
);
select throws_ok(
  $$select public.sync_client_reported_achievements(jsonb_build_array(jsonb_build_object(
    'scope_key', 'inst:ukulele:ctx:c2', 'instrument', 'ukulele', 'achievement_id', 'clear_improvement',
    'definition_version', '1.0.0', 'family', 'improvement', 'origin', 'guest_local',
    'evidence_refs', jsonb_build_array(jsonb_build_object('ref_type', 'attempt', 'ref_id', 'a1'))
  )))$$, '22023', null, 'Self-asserted origin=guest_local still rejected'
);

-- Switch to User B
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

-- 35-40: Cross-account RLS isolation + User B cannot reference User A's event/scorecard/song
select is((select count(*)::int from public.achievement_event_inbox), 0, 'User B sees 0 of User A inbox rows');
select is((select count(*)::int from public.achievement_ledger), 0, 'User B sees 0 of User A ledger rows');
select is((select count(*)::int from public.achievement_day_facts), 0, 'User B sees 0 of User A day facts');
select is((select count(*)::int from public.achievement_guest_import_batches), 0, 'User B sees 0 of User A guest import batches');
select throws_ok(
  $$select public.sync_client_reported_achievements(jsonb_build_array(jsonb_build_object(
    'scope_key', 'inst:ukulele:unit:1', 'instrument', 'ukulele', 'achievement_id', 'unit_completed',
    'definition_version', '1.0.0', 'family', 'musical_milestone',
    'evidence_refs', jsonb_build_array(jsonb_build_object('ref_type', 'scorecard', 'ref_id', 'drill-ch-c', 'instrument', 'ukulele'))
  )))$$, '42501', null, 'P2-B: User B cannot reference User A drill_scorecard'
);
select throws_ok(
  $$select public.sync_client_reported_achievements(jsonb_build_array(jsonb_build_object(
    'scope_key', 'inst:guitar:pb:song_a', 'instrument', 'guitar', 'achievement_id', 'personal_best_song',
    'definition_version', '1.0.0', 'family', 'personal_best',
    'evidence_refs', jsonb_build_array(jsonb_build_object('ref_type', 'song', 'ref_id', 'song_a', 'instrument', 'guitar'))
  )))$$, '42501', null, 'P2-B: User B cannot reference User A song_progress'
);


-- 41 (P1-A v1.3): Failed drill with best_score=70 (passed=false) MUST NOT corroborate
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

insert into public.drill_scorecards (user_id, instrument, drill_id, best_score, attempt_count, passed, passed_at, updated_at)
values ('11111111-1111-1111-1111-111111111111', 'ukulele', 'drill-fail-70', 70, 1, false, null, now())
on conflict (user_id, instrument, drill_id) do update set best_score = 70, passed = false, passed_at = null, updated_at = now();

select is(
  (public.submit_achievement_event(jsonb_build_object(
    'client_event_id', 'ev_fail_70', 'instrument', 'ukulele', 'event_type', 'drill_complete',
    'source_ref', 'drill-fail-70',
    'local_date', to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), 'client_occurred_at', (now() - interval '10 seconds')::text
  ))->>'corroboration_status'),
  'client_reported_only', 'P1-A v1.3: Failed drill with score 70 (passed=false) does NOT corroborate'
);

-- 42 (P1-A v1.3): Minimal positive song score (1 star, score=15) MUST NOT corroborate
insert into public.song_progress (user_id, instrument, song_norm_key, best_listen_score, stars, loops_completed, updated_at)
values ('11111111-1111-1111-1111-111111111111', 'ukulele', 'song_min_1star', 15, 1, 1, now())
on conflict (user_id, instrument, song_norm_key) do update set best_listen_score = 15, stars = 1, loops_completed = 1, updated_at = now();

select is(
  (public.submit_achievement_event(jsonb_build_object(
    'client_event_id', 'ev_song_1star', 'instrument', 'ukulele', 'event_type', 'song_complete',
    'source_ref', 'song_min_1star',
    'local_date', to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), 'client_occurred_at', (now() - interval '11 seconds')::text
  ))->>'corroboration_status'),
  'client_reported_only', 'P1-A v1.3: Minimal 1-star song score (15%) does NOT corroborate'
);

-- 43 (P1-B v1.3): Missing timezone for User B keeps plan_block_completed strictly client_reported
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
insert into public.instrument_learning_states (user_id, instrument, learning_state, updated_at)
values ('22222222-2222-2222-2222-222222222222', 'ukulele', jsonb_build_object('dailyPlans', jsonb_build_object(to_char(now() at time zone 'UTC', 'YYYY-MM-DD'), jsonb_build_object('focus', true))), now())
on conflict (user_id, instrument) do update set learning_state = excluded.learning_state, updated_at = now();
insert into public.drill_scorecards (user_id, instrument, drill_id, best_score, attempt_count, passed, passed_at, updated_at)
values ('22222222-2222-2222-2222-222222222222', 'ukulele', 'drill-b-pass', 90, 1, true, now(), now())
on conflict (user_id, instrument, drill_id) do update set best_score = 90, passed = true, passed_at = now(), updated_at = now();

select is(
  (public.submit_achievement_event(jsonb_build_object(
    'client_event_id', 'ev_b_notz_plan', 'instrument', 'ukulele', 'event_type', 'plan_block_complete',
    'source_ref', 'focus', 'local_date', to_char(now() at time zone 'UTC', 'YYYY-MM-DD'), 'client_occurred_at', now()::text,
    'metadata', jsonb_build_object('blockKey', 'focus', 'expectedDrillId', 'drill-b-pass')
  ))->'awarded'->0->>'trust_class'),
  'client_reported', 'P1-B v1.3: Missing timezone forces plan_block_completed trust_class=client_reported'
);

-- 44-46 (P2-A v1.3): Immutable parent batch_total, changed duplicate batch conflict, exact index set
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select throws_ok(
  $$select public.import_guest_achievements('imp_multi_1', jsonb_build_array(), 0, 5)$$,
  '22023', null, 'P2-A v1.3: Conflicting batch_total against immutable parent manifest rejected'
);
select is(
  (public.import_guest_achievements('imp_multi_1', jsonb_build_array(
    jsonb_build_object('scope_key', 'inst:piano:ctx:diff', 'instrument', 'piano', 'achievement_id', 'clear_improvement', 'definition_version', '1.0.0', 'family', 'improvement', 'evidence_refs', jsonb_build_array(jsonb_build_object('ref_type', 'guest_import', 'ref_id', 'diff1', 'instrument', 'piano')))
  ), 0, 2)->>'code'),
  'BATCH_PAYLOAD_CONFLICT', 'P2-A v1.3: Changed payload under duplicate batch_index returns BATCH_PAYLOAD_CONFLICT'
);
select throws_ok(
  $$select public.import_guest_achievements('imp_multi_1', jsonb_build_array(), 2, 2)$$,
  '22023', null, 'P2-A v1.3: Out-of-range batch_index rejected'
);


-- 47-48 (P1-A v1.4): achievement_drill_thresholds RLS enabled and read-only for authenticated
select ok((select relrowsecurity from pg_class where oid = 'public.achievement_drill_thresholds'::regclass), 'P1-A v1.4: RLS enabled on achievement_drill_thresholds');
select ok(not has_table_privilege('authenticated', 'public.achievement_drill_thresholds', 'INSERT') and not has_table_privilege('authenticated', 'public.achievement_drill_thresholds', 'UPDATE'), 'P1-A v1.4: authenticated cannot INSERT or UPDATE achievement_drill_thresholds');

-- 49 (P1-A v1.4): passed=true + passed_at=now() with best_score=0 MUST NOT corroborate
insert into public.drill_scorecards (user_id, instrument, drill_id, unit_num, best_score, attempt_count, passed, passed_at, updated_at)
values ('11111111-1111-1111-1111-111111111111', 'ukulele', 'drill-ch-am', 1, 0, 1, true, now(), now())
on conflict (user_id, instrument, drill_id) do update set best_score = 0, passed = true, passed_at = now(), updated_at = now();

select is(
  (public.submit_achievement_event(jsonb_build_object(
    'client_event_id', 'ev_v14_zero_score_passed', 'instrument', 'ukulele', 'event_type', 'drill_complete',
    'source_ref', 'drill-ch-am',
    'local_date', to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), 'client_occurred_at', (now() - interval '20 seconds')::text
  ))->>'corroboration_status'),
  'client_reported_only', 'P1-A v1.4: passed=true with best_score=0 does NOT corroborate'
);

-- 50-51 (P1-A v1.4): Unit 8 drill mile-8 (canonical min_pass_score=93) rejects below-threshold best_score=80 even with spoofed unit_num=1; accepts best_score=93
insert into public.drill_scorecards (user_id, instrument, drill_id, unit_num, best_score, attempt_count, passed, passed_at, updated_at)
values ('11111111-1111-1111-1111-111111111111', 'ukulele', 'mile-8', 1, 80, 1, true, now(), now())
on conflict (user_id, instrument, drill_id) do update set unit_num = 1, best_score = 80, passed = true, passed_at = now(), updated_at = now();

select is(
  (public.submit_achievement_event(jsonb_build_object(
    'client_event_id', 'ev_v14_below_unit8_thresh', 'instrument', 'ukulele', 'event_type', 'drill_complete',
    'source_ref', 'mile-8',
    'local_date', to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), 'client_occurred_at', (now() - interval '21 seconds')::text
  ))->>'corroboration_status'),
  'client_reported_only', 'P1-A v1.4: Unit 8 mile-8 with best_score=80 (< 93) does NOT corroborate even with passed=true and unit_num=1'
);

update public.drill_scorecards
  set best_score = 93, updated_at = now()
  where user_id = '11111111-1111-1111-1111-111111111111' and instrument = 'ukulele' and drill_id = 'mile-8';

select is(
  (public.submit_achievement_event(jsonb_build_object(
    'client_event_id', 'ev_v14_at_unit8_thresh', 'instrument', 'ukulele', 'event_type', 'drill_complete',
    'source_ref', 'mile-8',
    'local_date', to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), 'client_occurred_at', (now() - interval '22 seconds')::text
  ))->>'corroboration_status'),
  'corroborated', 'P1-A v1.4: Unit 8 mile-8 with best_score=93 (>= 93) corroborates'
);

-- 52 (P1-A v1.4): Unknown/non-canonical drill_id fails closed as client_reported_only even with best_score=100
insert into public.drill_scorecards (user_id, instrument, drill_id, unit_num, best_score, attempt_count, passed, passed_at, updated_at)
values ('11111111-1111-1111-1111-111111111111', 'ukulele', 'drill-unknown-synthetic', 1, 100, 1, true, now(), now())
on conflict (user_id, instrument, drill_id) do update set best_score = 100, passed = true, passed_at = now(), updated_at = now();

select is(
  (public.submit_achievement_event(jsonb_build_object(
    'client_event_id', 'ev_v14_unknown_drill', 'instrument', 'ukulele', 'event_type', 'drill_complete',
    'source_ref', 'drill-unknown-synthetic',
    'local_date', to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), 'client_occurred_at', (now() - interval '23 seconds')::text
  ))->>'corroboration_status'),
  'client_reported_only', 'P1-A v1.4: Unknown/non-canonical drill_id fails closed as client_reported_only'
);

-- 53-55 (P1-A v1.4): Plan-block drill corroboration requires exact non-NULL dailyPlanExpected (no NULL wildcard)
insert into public.instrument_learning_states (user_id, instrument, learning_state, updated_at)
values (
  '11111111-1111-1111-1111-111111111111', 'ukulele',
  jsonb_build_object(
    'dailyPlans', jsonb_build_object(to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), jsonb_build_object('focus', true))
  ), now()
) on conflict (user_id, instrument) do update set learning_state = excluded.learning_state, updated_at = now();

select is(
  (public.submit_achievement_event(jsonb_build_object(
    'client_event_id', 'ev_v14_plan_null_expected', 'instrument', 'ukulele', 'event_type', 'plan_block_complete',
    'source_ref', 'focus',
    'local_date', to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), 'client_occurred_at', (now() - interval '24 seconds')::text,
    'metadata', jsonb_build_object('blockKey', 'focus', 'expectedDrillId', 'drill-ch-c')
  ))->>'corroboration_status'),
  'client_reported_only', 'P1-A v1.4: Plan-block drill with NULL dailyPlanExpected fails closed (no NULL wildcard)'
);

update public.instrument_learning_states
  set learning_state = jsonb_build_object(
    'dailyPlans', jsonb_build_object(to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), jsonb_build_object('focus', true)),
    'dailyPlanExpected', jsonb_build_object(to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), jsonb_build_object('focus', 'drill-ch-f'))
  ), updated_at = now()
  where user_id = '11111111-1111-1111-1111-111111111111' and instrument = 'ukulele';

select is(
  (public.submit_achievement_event(jsonb_build_object(
    'client_event_id', 'ev_v14_plan_mismatch_expected', 'instrument', 'ukulele', 'event_type', 'plan_block_complete',
    'source_ref', 'focus',
    'local_date', to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), 'client_occurred_at', (now() - interval '25 seconds')::text,
    'metadata', jsonb_build_object('blockKey', 'focus', 'expectedDrillId', 'drill-ch-c')
  ))->>'corroboration_status'),
  'client_reported_only', 'P1-A v1.4: Plan-block drill with mismatched dailyPlanExpected fails closed'
);

update public.instrument_learning_states
  set learning_state = jsonb_build_object(
    'dailyPlans', jsonb_build_object(to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), jsonb_build_object('focus', true)),
    'dailyPlanExpected', jsonb_build_object(to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), jsonb_build_object('focus', 'drill-ch-c'))
  ), updated_at = now()
  where user_id = '11111111-1111-1111-1111-111111111111' and instrument = 'ukulele';

select is(
  (public.submit_achievement_event(jsonb_build_object(
    'client_event_id', 'ev_v14_plan_exact_expected', 'instrument', 'ukulele', 'event_type', 'plan_block_complete',
    'source_ref', 'focus',
    'local_date', to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD'), 'client_occurred_at', (now() - interval '26 seconds')::text,
    'metadata', jsonb_build_object('blockKey', 'focus', 'expectedDrillId', 'drill-ch-c')
  ))->>'corroboration_status'),
  'corroborated', 'P1-A v1.4: Plan-block drill with exact non-NULL dailyPlanExpected and qualifying canonical scorecard corroborates'
);

select * from finish();
rollback;
