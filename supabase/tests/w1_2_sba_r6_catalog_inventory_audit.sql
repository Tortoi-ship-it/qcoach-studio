-- =============================================================================
-- QCoach Studio — W1.2-SBA R7 Live Catalog Access-Surface Inventory Audit
-- (Section B closure for R6-10)
-- Verifies every protected table (29), revoked operational SBA table (7),
-- wrapped SECURITY DEFINER RPC (9), is_admin(), documented safe receipt-status
-- exception, zero uninventoried public tables, and zero storage buckets
-- directly against PostgreSQL system catalogs (`pg_class`, `pg_namespace`,
-- `pg_tables`, `pg_policies`, `pg_proc`).
-- =============================================================================

\set ON_ERROR_STOP on

DO $$
DECLARE
  v_expected_protected text[] := ARRAY[
    'profiles', 'song_progress', 'drill_scorecards', 'practice_events', 'community_song_submissions',
    'instrument_learning_states', 'guest_progress_migrations', 'subscription_plans', 'user_subscriptions',
    'account_achievement_preferences', 'achievement_drill_thresholds', 'achievement_event_inbox',
    'achievement_ledger', 'achievement_day_facts', 'achievement_guest_imports', 'achievement_guest_import_batches',
    'account_analytics_preferences', 'analytics_events', 'analytics_daily_rollups', 'analytics_governance_audit_log',
    'experiment_definitions', 'experiment_assignments', 'analytics_reporting_domains', 'analytics_disclosure_ledger',
    'assessment_task_catalog', 'assessment_sessions', 'assessment_evidence_ledger',
    'assessment_evidence_supersessions', 'assessment_mastery_projections'
  ];
  v_expected_revoked text[] := ARRAY[
    'sba_rate_limit_buckets', 'sba_privacy_purge_audit', 'sba_account_deletion_requests',
    'sba_account_access_blocks', 'sba_deletion_approvals', 'sba_deletion_state_transitions',
    'sba_deletion_notifications'
  ];
  v_expected_rpcs text[] := ARRAY[
    'get_my_entitlements', 'set_account_achievement_timezone', 'submit_achievement_event',
    'sync_client_reported_achievements', 'import_guest_achievements', 'get_my_analytics_preferences',
    'set_analytics_consent', 'ingest_analytics_events', 'get_or_create_experiment_assignment'
  ];
  v_tbl text;
  v_rpc text;
  v_uninventoried text[];
  v_cnt integer;
  v_rls_enabled boolean;
  v_bucket_count integer;
BEGIN
  -- 1. Confirm zero uninventoried public tables exist
  SELECT array_agg(tablename ORDER BY tablename)
    INTO v_uninventoried
    FROM pg_tables
   WHERE schemaname = 'public'
     AND tablename <> ALL(v_expected_protected || v_expected_revoked);

  IF v_uninventoried IS NOT NULL AND array_length(v_uninventoried, 1) > 0 THEN
    RAISE EXCEPTION 'R7-B FAIL: Uninventoried public tables detected: %', v_uninventoried;
  END IF;

  -- 2. Confirm every one of the 29 protected tables:
  --    (a) exists in schema `public`
  --    (b) has `pg_class.relrowsecurity = true`
  --    (c) has exact count = 1 RESTRICTIVE policy named `p_sba_restrictive_block_access`
  FOREACH v_tbl IN ARRAY v_expected_protected LOOP
    SELECT c.relrowsecurity
      INTO v_rls_enabled
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relname = v_tbl
       AND c.relkind IN ('r', 'p');

    IF NOT FOUND THEN
      RAISE EXCEPTION 'R7-B FAIL: Protected table public.% does not exist in pg_class', v_tbl;
    END IF;

    IF v_rls_enabled IS NOT TRUE THEN
      RAISE EXCEPTION 'R7-B FAIL: Protected table public.% has pg_class.relrowsecurity = % (expected true)', v_tbl, v_rls_enabled;
    END IF;

    SELECT count(*) INTO v_cnt
      FROM pg_policies
     WHERE schemaname = 'public'
       AND tablename = v_tbl
       AND policyname = 'p_sba_restrictive_block_access'
       AND permissive = 'RESTRICTIVE';

    IF v_cnt <> 1 THEN
      RAISE EXCEPTION 'R7-B FAIL: Protected table public.% has % RESTRICTIVE p_sba_restrictive_block_access policies (expected exactly 1)', v_tbl, v_cnt;
    END IF;
  END LOOP;

  -- 3. Confirm operational SBA tables have zero write grants to anon/authenticated,
  -- and that sba_account_deletion_requests enforces RLS (relrowsecurity=true) + RESTRICTIVE p_sba_restrictive_block_access
  FOREACH v_tbl IN ARRAY v_expected_revoked LOOP
    IF v_tbl = 'sba_account_deletion_requests' THEN
      IF has_table_privilege('authenticated', 'public.sba_account_deletion_requests', 'INSERT,UPDATE,DELETE')
         OR has_table_privilege('anon', 'public.sba_account_deletion_requests', 'SELECT,INSERT,UPDATE,DELETE') THEN
        RAISE EXCEPTION 'R7-B FAIL: public.sba_account_deletion_requests has forbidden direct write/anon grants';
      END IF;

      SELECT c.relrowsecurity
        INTO v_rls_enabled
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public'
         AND c.relname = 'sba_account_deletion_requests'
         AND c.relkind IN ('r', 'p');

      IF NOT FOUND OR v_rls_enabled IS NOT TRUE THEN
        RAISE EXCEPTION 'R7-B FAIL: public.sba_account_deletion_requests does not have pg_class.relrowsecurity = true';
      END IF;

      SELECT count(*) INTO v_cnt
        FROM pg_policies
       WHERE schemaname = 'public' AND tablename = 'sba_account_deletion_requests'
         AND policyname = 'p_sba_restrictive_block_access' AND permissive = 'RESTRICTIVE';
      IF v_cnt <> 1 THEN
        RAISE EXCEPTION 'R7-B FAIL: public.sba_account_deletion_requests has % RESTRICTIVE p_sba_restrictive_block_access policies (expected 1)', v_cnt;
      END IF;
    ELSIF has_table_privilege('authenticated', format('public.%I', v_tbl), 'SELECT,INSERT,UPDATE,DELETE')
          OR has_table_privilege('anon', format('public.%I', v_tbl), 'SELECT,INSERT,UPDATE,DELETE') THEN
      RAISE EXCEPTION 'R7-B FAIL: Operational table public.% has direct grants to anon/authenticated', v_tbl;
    END IF;
  END LOOP;

  -- 4. Confirm all 9 wrapped SECURITY DEFINER RPCs invoke sba_is_account_access_blocked
  FOREACH v_rpc IN ARRAY v_expected_rpcs LOOP
    SELECT count(*) INTO v_cnt
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname = v_rpc
       AND p.prosrc LIKE '%sba_is_account_access_blocked%';
    IF v_cnt < 1 THEN
      RAISE EXCEPTION 'R7-B FAIL: RPC public.% does not enforce sba_is_account_access_blocked', v_rpc;
    END IF;
  END LOOP;

  -- 5. Confirm public.is_admin() checks sba_is_account_access_blocked
  SELECT count(*) INTO v_cnt
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public'
     AND p.proname = 'is_admin'
     AND p.prosrc LIKE '%sba_is_account_access_blocked%';
  IF v_cnt < 1 THEN
    RAISE EXCEPTION 'R7-B FAIL: public.is_admin() does not check sba_is_account_access_blocked';
  END IF;

  -- 6. Confirm documented safe receipt-status exception exists and is executable by anon & authenticated
  IF to_regprocedure('public.sba_check_deletion_receipt_status(text)') IS NULL THEN
    RAISE EXCEPTION 'R7-B FAIL: Documented safe exception public.sba_check_deletion_receipt_status(text) is missing';
  END IF;
  IF NOT has_function_privilege('anon', 'public.sba_check_deletion_receipt_status(text)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.sba_check_deletion_receipt_status(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'R7-B FAIL: public.sba_check_deletion_receipt_status(text) missing anon/authenticated EXECUTE grant';
  END IF;

  -- 7. Confirm zero storage buckets if storage.buckets exists in this database
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM storage.buckets' INTO v_bucket_count;
    IF v_bucket_count <> 0 THEN
      RAISE EXCEPTION 'R7-B FAIL: Expected 0 storage.buckets, found %', v_bucket_count;
    END IF;
  END IF;

  RAISE NOTICE 'PASS [R7-B / R6-10]: Catalog audit verified 29/29 protected tables (pg_class.relrowsecurity=true + exactly 1 RESTRICTIVE p_sba_restrictive_block_access), 7/7 operational SBA tables, 9/9 wrapped RPCs, is_admin(), safe receipt-status exception, 0 uninventoried tables, and 0 storage buckets.';
END $$;
