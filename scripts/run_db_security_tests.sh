#!/usr/bin/env bash
set -euo pipefail

# QCoach Studio M0 — Local PostgreSQL 15 + pgTAP Security Test Runner
# Tests BOTH:
#   Phase 1: Genuine upgrade from exact unmodified v7.0.5 schema fixture
#            (supabase/tests/fixtures/v7.0.5/schema.sql) -> pre-migration baseline verification
#            -> M0 forward migration (run twice for idempotency) -> 62-assertion pgTAP suite.
#   Phase 2: Fresh installation via canonical supabase/schema.sql (run twice)
#            -> 62-assertion pgTAP suite.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

V705_FIXTURE="${REPO_ROOT}/supabase/tests/fixtures/v7.0.5/schema.sql"
EXPECTED_V705_SHA256="39e9268a1b0bba596a571654d3d2c5d6e8ee13464422646c74d96cefab6bc738"

if [ ! -f "${V705_FIXTURE}" ]; then
  echo "ERROR: Exact v7.0.5 schema fixture missing at ${V705_FIXTURE}" >&2
  exit 1
fi

ACTUAL_SHA256="$(sha256sum "${V705_FIXTURE}" | awk '{print $1}')"
if [ "${ACTUAL_SHA256}" != "${EXPECTED_V705_SHA256}" ]; then
  echo "ERROR: v7.0.5 fixture SHA-256 mismatch!" >&2
  echo "  Expected: ${EXPECTED_V705_SHA256}" >&2
  echo "  Actual:   ${ACTUAL_SHA256}" >&2
  exit 1
fi
echo "Verified immutable v7.0.5 schema fixture SHA-256: ${ACTUAL_SHA256}"

PG_BIN="/usr/lib/postgresql/15/bin"
if [ ! -x "${PG_BIN}/initdb" ]; then
  echo "ERROR: PostgreSQL 15 binaries not found at ${PG_BIN}" >&2
  exit 1
fi

TMP_PG="$(mktemp -d /tmp/qcoach_pg_test.XXXXXX)"
PGDATA="${TMP_PG}/data"
PGSOCK="${TMP_PG}/sock"
mkdir -p "${PGSOCK}"

cleanup() {
  "${PG_BIN}/pg_ctl" -D "${PGDATA}" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "${TMP_PG}"
}
trap cleanup EXIT

"${PG_BIN}/initdb" -D "${PGDATA}" --auth=trust --no-locale --encoding=UTF8 >/dev/null
"${PG_BIN}/pg_ctl" -D "${PGDATA}" -o "-k ${PGSOCK} -h '' -p 55432" -l "${TMP_PG}/pg.log" start >/dev/null

PSQL=("${PG_BIN}/psql" -h "${PGSOCK}" -p 55432 -v ON_ERROR_STOP=1)

setup_supabase_harness() {
  local dbname="$1"
  "${PSQL[@]}" -d postgres -c "drop database if exists ${dbname};" >/dev/null
  "${PSQL[@]}" -d postgres -c "create database ${dbname};" >/dev/null
  "${PSQL[@]}" -d "${dbname}" <<'SQL' >/dev/null
create extension if not exists pgcrypto;
create extension if not exists pgtap;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;

create schema if not exists auth;
create table auth.users (
  id uuid primary key,
  email text,
  last_sign_in_at timestamptz default now()
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'admin@example.com');
SQL
}

seed_test_rows() {
  local dbname="$1"
  "${PSQL[@]}" -d "${dbname}" <<'SQL' >/dev/null
insert into public.profiles (id, display_name, role, subscription_tier, daily_streak, learning_state) values
  ('11111111-1111-1111-1111-111111111111', 'Alice', 'user', 'free', 3, '{"proficiency":{"verifiedGrade":2}}'::jsonb),
  ('22222222-2222-2222-2222-222222222222', 'Bob', 'user', 'pro', 5, '{"proficiency":{"verifiedGrade":3}}'::jsonb),
  ('33333333-3333-3333-3333-333333333333', 'Admin', 'admin', 'free', 7, '{"proficiency":{"verifiedGrade":5}}'::jsonb);

insert into public.drill_scorecards (user_id, instrument, drill_id, unit_num, best_score, passed) values
  ('11111111-1111-1111-1111-111111111111', 'ukulele', 'drill-ch-c', 1, 90, true),
  ('22222222-2222-2222-2222-222222222222', 'ukulele', 'drill-ch-c', 1, 78, true);

insert into public.community_song_submissions (submitted_by, title, artist, status) values
  ('22222222-2222-2222-2222-222222222222', 'Bob Existing Song', 'Traditional', 'pending');

insert into public.practice_events (user_id, instrument, event_type, entity_id, entity_title, grade_at_event, score_pct, passed) values
  ('22222222-2222-2222-2222-222222222222', 'ukulele', 'song_complete', 'this little light of mine', 'This Little Light of Mine', 2, 85, true),
  ('22222222-2222-2222-2222-222222222222', 'ukulele', 'grade_promoted', 'grade_2', 'Promoted to Grade 2', 2, 85, true);
SQL
}

seed_verified_scorecard() {
  local dbname="$1"
  "${PSQL[@]}" -d "${dbname}" <<'SQL' >/dev/null
insert into public.drill_scorecards (user_id, instrument, drill_id, unit_num, best_score, passed, verification_status)
values ('11111111-1111-1111-1111-111111111111', 'ukulele', 'mile-1-verified', 1, 92, true, 'server_verified');
SQL
}


run_pgtap() {
  local dbname="$1"
  local testfile="$2"
  local out
  out="$("${PSQL[@]}" -t -A -d "${dbname}" -f "${testfile}")"
  echo "${out}"
  if echo "${out}" | grep -qE '^(not ok |# Looks like you failed|# Looks like you planned)'; then
    echo "ERROR: pgTAP test failure detected in ${testfile} on ${dbname}" >&2
    exit 1
  fi
}

echo "=== PHASE 1: Genuine upgrade from exact v7.0.5 schema fixture via M0 migration (with idempotent rerun) ==="
setup_supabase_harness "qcoach_upgrade"

# Apply the EXACT unmodified v7.0.5 schema fixture (tables, FOR ALL policies, broad grants, owner-executed views)
"${PSQL[@]}" -d qcoach_upgrade -f "${V705_FIXTURE}" >/dev/null

# Seed pre-existing users & progress data
seed_test_rows "qcoach_upgrade"

echo "--- Running pre-migration baseline pgTAP check (proving insecure v7.0.5 objects exist before migration) ---"
run_pgtap qcoach_upgrade "${REPO_ROOT}/supabase/tests/v705_baseline_precheck.pgtap.sql"

# Apply M0 forward migration TWICE to verify idempotency and safe upgrade of live v7.0.5 objects
"${PSQL[@]}" -d qcoach_upgrade -f "${REPO_ROOT}/supabase/migrations/20261201120000_m0_security_hardening.sql" >/dev/null
"${PSQL[@]}" -d qcoach_upgrade -f "${REPO_ROOT}/supabase/migrations/20261201120000_m0_security_hardening.sql" >/dev/null
seed_verified_scorecard "qcoach_upgrade"

echo "--- Running post-migration 62-assertion pgTAP security suite on upgraded v7.0.5 database ---"
run_pgtap qcoach_upgrade "${REPO_ROOT}/supabase/tests/m0_security_tests.pgtap.sql"

echo "--- Running admin_audit.sql on upgraded database ---"
"${PSQL[@]}" -d qcoach_upgrade -f "${REPO_ROOT}/supabase/admin_audit.sql"

echo "=== PHASE 2: Fresh install via canonical supabase/schema.sql (with idempotent rerun) ==="
setup_supabase_harness "qcoach_fresh"
"${PSQL[@]}" -d qcoach_fresh -f "${REPO_ROOT}/supabase/schema.sql" >/dev/null
"${PSQL[@]}" -d qcoach_fresh -f "${REPO_ROOT}/supabase/schema.sql" >/dev/null
seed_test_rows "qcoach_fresh"
seed_verified_scorecard "qcoach_fresh"

echo "--- Running 62-assertion pgTAP security suite on fresh canonical database ---"
run_pgtap qcoach_fresh "${REPO_ROOT}/supabase/tests/m0_security_tests.pgtap.sql"

echo "ALL POSTGRESQL / PGTAP SECURITY TESTS PASSED!"
