#!/usr/bin/env bash
# W1.2-SBA R7 — Reproducible Privacy Runner Login & Role-Switch Proof (R5-03 / PUR-R5-01..04)
#
# Usage (against a disposable local PostgreSQL 15+ cluster after 01_PROPOSED + 02_PROPOSED):
#   PGHOST=/tmp/pgsock PGPORT=55432 PGDATABASE=postgres bash tests/privacy_runner_role_chain.sh
#
# Security:
#   - Zero hardcoded passwords (uses Unix socket trust/peer in disposable local cluster, or
#     caller-supplied PGPASSWORD via environment variable if password auth is enabled).
#   - Proves:
#       PUR-R5-01: Dedicated login role `sba_privacy_runner` authenticates cleanly (PGUSER=sba_privacy_runner)
#       PUR-R5-02: NOINHERIT blocks purge BEFORE `SET LOCAL ROLE sba_privacy_ops`, and explicit
#                  `SET LOCAL ROLE sba_privacy_ops` succeeds inside a transaction and resets after COMMIT
#       PUR-R5-03: `sba_privacy_purge_audit` records `database_session_role = 'sba_privacy_runner'`,
#                  `database_effective_role = 'sba_purge_owner'`, and exact `operator_ticket_ref`
#       PUR-R5-04: `anon`, `authenticated`, and `service_role` cannot invoke purge directly or via public wrapper

set -euo pipefail

PGHOST="${PGHOST:-localhost}"
PGPORT="${PGPORT:-5432}"
PGDATABASE="${PGDATABASE:-postgres}"
ADMIN_USER="${ADMIN_USER:-postgres}"

SYNTH_USER="00000000-0000-4000-8500-000000000099"
TICKET_REF="DSAR-5001"

echo "=== [R7 / PUR-R5-01..04] Privacy Runner Login & Role-Switch Verification ==="

# 0. Seed synthetic rubric + target user + evidence/session/projection/rate-limit rows via Option B wrappers as service_role
psql -h "$PGHOST" -p "$PGPORT" -U "$ADMIN_USER" -d "$PGDATABASE" -v ON_ERROR_STOP=1 <<SQL
INSERT INTO auth.users(id) VALUES ('${SYNTH_USER}') ON CONFLICT DO NOTHING;
INSERT INTO public.profiles(id, role) VALUES ('${SYNTH_USER}', 'learner') ON CONFLICT DO NOTHING;

INSERT INTO public.assessment_task_catalog (
  instrument_id, task_id, rubric_id, rubric_version,
  pass_score, min_confidence, evidence_class_allowed,
  competency_bundle_id, competency_ids, min_duration_ms,
  calibration_status, sba_enabled, status
) VALUES (
  'ukulele', 'uku_r5_purge_task', 'rub_r5_v1', 'v1',
  80, 'medium', 'audio_independent',
  'bundle_r5_v1', ARRAY['comp_r5_1'], 3000,
  'provisional_uncalibrated', true, 'active'
) ON CONFLICT (instrument_id, task_id, rubric_version) DO NOTHING;

DO \$\$
DECLARE
  v_sid uuid;
  v_nonce text := 'aabbccddeeff00112233445566778899aabbccddeeff00112233445566778899';
  v_nhash bytea := extensions.digest(decode(v_nonce, 'hex'), 'sha256');
BEGIN
  SET LOCAL ROLE service_role;
  PERFORM public.sba_rpc_consume_rate_limit('${SYNTH_USER}', 'attempt_submit', 30, 60);
  v_sid := (public.sba_rpc_issue_session('${SYNTH_USER}', 'ukulele', 'uku_r5_purge_task', 'independent', v_nhash, 'r5-runner-test')->>'sessionId')::uuid;
  PERFORM public.sba_rpc_submit_attested_attempt(
    '${SYNTH_USER}',
    v_sid,
    v_nhash,
    '00000000-0000-4000-8500-000000000199'::uuid,
    jsonb_build_object(
      'instrumentId','ukulele','taskId','uku_r5_purge_task','rubricId','rub_r5_v1','rubricVersion','v1',
      'effectiveMode','independent','evidenceClass','audio_independent',
      'claimedScore',90,'claimedConfidence','high','claimedMusicalOutcome','steady_strum',
      'assistanceUsed',jsonb_build_object(
        'metronome',false,'hints',false,'displayedSolutions',false,
        'liveCorrectnessFeedback',false,'slowedPlayback',false,
        'backingAccompaniment',false,'waitMode',false,'autoSlowdown',false
      ),
      'interrupted',false,'interruptionReasons','[]'::jsonb,
      'metricsSummary',jsonb_build_object('pitchAccuracyPct',91,'onsetCount',12,'snrDb',18),
      'clientDurationMs',7500
    )
  );
  RESET ROLE;
END \$\$;
SQL

# 1. PUR-R5-01: Verify dedicated login as PGUSER=sba_privacy_runner (zero hardcoded passwords)
LOGIN_CHECK="$(PGUSER=sba_privacy_runner psql -h "$PGHOST" -p "$PGPORT" -d "$PGDATABASE" -tAc "SELECT session_user || '|' || current_user;")"
if [[ "$LOGIN_CHECK" != "sba_privacy_runner|sba_privacy_runner" ]]; then
  echo "FAIL [PUR-R5-01]: unexpected login identity: $LOGIN_CHECK"
  exit 1
fi
echo "PASS [PUR-R5-01]: authenticated directly as PGUSER=sba_privacy_runner ($LOGIN_CHECK)"

# 2. PUR-R5-02 (Part A): Confirm NOINHERIT blocks purge BEFORE SET LOCAL ROLE sba_privacy_ops
set +e
NOINHERIT_ERR="$(PGUSER=sba_privacy_runner psql -h "$PGHOST" -p "$PGPORT" -d "$PGDATABASE" -v ON_ERROR_STOP=1 -c \
  "SELECT sba_internal.privacy_purge_user_data('${SYNTH_USER}', '${TICKET_REF}');" 2>&1)"
NOINHERIT_RC=$?
set -e
if [[ "$NOINHERIT_RC" -eq 0 ]]; then
  echo "FAIL [PUR-R5-02]: NOINHERIT did not block sba_privacy_runner before SET LOCAL ROLE!"
  exit 1
fi
echo "PASS [PUR-R5-02a]: NOINHERIT blocked direct purge call before SET LOCAL ROLE (exit=$NOINHERIT_RC)"

# 3. PUR-R5-02 (Part B): Explicit SET LOCAL ROLE sba_privacy_ops -> execute purge -> COMMIT -> verify role resets
PURGE_OUT="$(PGUSER=sba_privacy_runner psql -h "$PGHOST" -p "$PGPORT" -d "$PGDATABASE" -v ON_ERROR_STOP=1 -tA <<SQL
BEGIN;
SELECT pg_catalog.set_config('sba.local_test_hmac_secret', 'local-synthetic-test-hmac-key-0123456789abcdef', true);
SET LOCAL ROLE sba_privacy_ops;
SELECT current_user;
SELECT sba_internal.privacy_purge_user_data('${SYNTH_USER}', '${TICKET_REF}')::text;
COMMIT;
SELECT session_user || '|' || current_user;
SQL
)"
echo "$PURGE_OUT" | grep -q '^sba_privacy_ops$' || { echo "FAIL [PUR-R5-02b]: SET LOCAL ROLE did not switch to sba_privacy_ops"; exit 1; }
echo "$PURGE_OUT" | grep -q '"status": "purged"' || { echo "FAIL [PUR-R5-02b]: purge did not return status=purged: $PURGE_OUT"; exit 1; }
echo "$PURGE_OUT" | tail -n 1 | grep -qx 'sba_privacy_runner|sba_privacy_runner' || { echo "FAIL [PUR-R5-02b]: role did not reset after COMMIT"; exit 1; }
echo "PASS [PUR-R5-02b]: SET LOCAL ROLE sba_privacy_ops succeeded, purged synthetic user, and reset to sba_privacy_runner after COMMIT"

# 4. PUR-R5-03: Verify audit attribution (database_session_role, database_effective_role, operator_ticket_ref, zero remaining rows)
AUDIT_ROW="$(psql -h "$PGHOST" -p "$PGPORT" -U "$ADMIN_USER" -d "$PGDATABASE" -tAc "
  SELECT database_session_role || '|' || database_effective_role || '|' || operator_ticket_ref
    FROM public.sba_privacy_purge_audit
   WHERE operator_ticket_ref = '${TICKET_REF}'
   ORDER BY purged_at DESC LIMIT 1;
")"
if [[ "$AUDIT_ROW" != "sba_privacy_runner|sba_purge_owner|${TICKET_REF}" ]]; then
  echo "FAIL [PUR-R5-03]: unexpected audit attribution: '$AUDIT_ROW'"
  exit 1
fi
REM_ROWS="$(psql -h "$PGHOST" -p "$PGPORT" -U "$ADMIN_USER" -d "$PGDATABASE" -tAc "
  SELECT (SELECT count(*) FROM public.assessment_evidence_ledger WHERE user_id = '${SYNTH_USER}')
       + (SELECT count(*) FROM public.assessment_sessions WHERE user_id = '${SYNTH_USER}')
       + (SELECT count(*) FROM public.assessment_mastery_projections WHERE user_id = '${SYNTH_USER}')
       + (SELECT count(*) FROM public.sba_rate_limit_buckets WHERE user_id = '${SYNTH_USER}');
")"
if [[ "$REM_ROWS" != "0" ]]; then
  echo "FAIL [PUR-R5-03]: expected 0 remaining user rows after purge, found $REM_ROWS"
  exit 1
fi
echo "PASS [PUR-R5-03]: audit attribution exact ($AUDIT_ROW) and 0 target rows remain across all 4 tables"

# 5. PUR-R5-04: Confirm anon, authenticated, and service_role are all denied purge (and no public wrapper exists)
psql -h "$PGHOST" -p "$PGPORT" -U "$ADMIN_USER" -d "$PGDATABASE" -v ON_ERROR_STOP=1 <<SQL
DO \$\$
DECLARE
  v_role text;
  v_denied boolean;
  v_pub_cnt int;
BEGIN
  SELECT count(*) INTO v_pub_cnt
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname LIKE '%purge%';
  IF v_pub_cnt <> 0 THEN
    RAISE EXCEPTION 'PUR-R5-04 FAIL: found % purge function(s) in public schema!', v_pub_cnt;
  END IF;

  FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    v_denied := false;
    BEGIN
      EXECUTE format('SET LOCAL ROLE %I', v_role);
      PERFORM sba_internal.privacy_purge_user_data('${SYNTH_USER}', 'DSAR-DENY');
    EXCEPTION WHEN insufficient_privilege THEN
      v_denied := true;
    END;
    RESET ROLE;
    IF NOT v_denied THEN
      RAISE EXCEPTION 'PUR-R5-04 FAIL: role % was able to call privacy_purge_user_data!', v_role;
    END IF;
  END LOOP;
END \$\$;
SQL
echo "PASS [PUR-R5-04]: anon, authenticated, and service_role denied purge; 0 purge wrappers in public"
echo "=== ALL R7 PRIVACY RUNNER LOGIN & ROLE-SWITCH TESTS PASSED ==="
