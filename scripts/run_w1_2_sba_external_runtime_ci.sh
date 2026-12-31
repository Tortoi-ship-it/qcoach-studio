#!/usr/bin/env bash
# QCoach Studio — W1.2-SBA Reproducible Clean-Start External-Runtime Runner
# Runs the exact disposable local Docker + Supabase CLI + PG 17 + Deno matrix
# locally on any developer/CI machine that has Docker, Supabase CLI, and Deno installed.
# NEVER contacts hosted Supabase or requires GitHub write access.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOG_DIR="${ROOT_DIR}/implementation/logs/ci_external_runtime"
mkdir -p "${LOG_DIR}"

MISSING=()
for bin in docker supabase deno node psql; do
  if ! command -v "${bin}" >/dev/null 2>&1; then
    MISSING+=("${bin}")
  fi
done

if [ "${#MISSING[@]}" -gt 0 ]; then
  echo "NOT RUN: Missing required external runtimes in this host: ${MISSING[*]}" | tee "${LOG_DIR}/00_not_run_reason.log"
  exit 2
fi

cleanup() {
  (cd "${ROOT_DIR}" && supabase stop --no-backup >/dev/null 2>&1 || true)
  rm -f /tmp/local_supabase_w12_sba.env
}
trap cleanup EXIT

{
  echo "UTC_TIMESTAMP=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "DOCKER_VERSION=$(docker --version)"
  echo "SUPABASE_CLI_VERSION=$(supabase --version)"
  echo "DENO_VERSION=$(deno --version | tr '\n' ' ')"
  echo "NODE_VERSION=$(node --version)"
  echo "PSQL_CLIENT_VERSION=$(psql --version)"
} | tee "${LOG_DIR}/00_runtime_versions.log"

cd "${ROOT_DIR}"
for fn in entitlements assessment-session-start assessment-attempt-submit assessment-supersede-attempt assessment-maintenance account-delete assessment-deletion-approve; do
  deno check "supabase/functions/${fn}/index.ts" 2>&1 | tee -a "${LOG_DIR}/01_deno_check.log"
done
deno test --allow-env supabase/functions/tests/account_delete_deno_test.ts 2>&1 | tee "${LOG_DIR}/02a_deno_account_delete_unit_test.log"
deno test --allow-env supabase/functions/tests/assessment_deletion_approve_deno_test.ts 2>&1 | tee "${LOG_DIR}/02b_deno_legacy_approve_unit_test.log"

supabase stop --no-backup || true
supabase start 2>&1 | tee "${LOG_DIR}/03_supabase_start.log"
supabase status -o env > /tmp/local_supabase_w12_sba.env
# shellcheck disable=SC1091
source /tmp/local_supabase_w12_sba.env

# Fail closed if any required local Supabase env variable is missing
for required_var in DB_URL API_URL ANON_KEY SERVICE_ROLE_KEY JWT_SECRET; do
  if [ -z "${!required_var:-}" ]; then
    echo "FAIL: Missing required local Supabase env var ${required_var} from 'supabase status -o env'." | tee -a "${LOG_DIR}/03_supabase_start.log"
    exit 1
  fi
done

SERVER_VERSION="$(psql "${DB_URL}" -v ON_ERROR_STOP=1 -Atc "SHOW server_version")"
SERVER_VERSION_NUM="$(psql "${DB_URL}" -v ON_ERROR_STOP=1 -Atc "SHOW server_version_num")"
{
  echo "POSTGRES_SERVER_VERSION=${SERVER_VERSION}"
  echo "POSTGRES_SERVER_VERSION_NUM=${SERVER_VERSION_NUM}"
} | tee -a "${LOG_DIR}/00_runtime_versions.log"
if [ "${SERVER_VERSION}" != "17.12" ]; then
  echo "FAIL: Expected PostgreSQL server 17.12 exactly; got ${SERVER_VERSION}. Major version 17 is not parity." | tee "${LOG_DIR}/00_postgres_version_gate.log"
  exit 1
fi
# MIG-09 historical fixtures require a pre-MIG-09 database state. The normal
# Supabase reset has already applied all migrations, so running the pre-seed
# here would be invalid. Keep this gate explicitly NOT RUN until the dedicated
# PG17.12 MIG-01..MIG-08 -> pre-seed -> MIG-09 -> assertion harness exists.
echo "NOT RUN: MIG-09 historical upgrade path requires dedicated PG17.12 pre-MIG-09 harness; see R8.1 validation plan." | tee "${LOG_DIR}/09_mig09_historical_upgrade_not_run.log"
psql "${DB_URL}" -v ON_ERROR_STOP=1 -f supabase/tests/w1_2_sba_security_and_logic.sql 2>&1 | tee "${LOG_DIR}/04_pg17_security_and_logic.log"
psql "${DB_URL}" -v ON_ERROR_STOP=1 -f supabase/tests/w1_2_sba_wrappers_and_privileges.sql 2>&1 | tee "${LOG_DIR}/05_pg17_wrappers_and_privileges.log"
psql "${DB_URL}" -v ON_ERROR_STOP=1 -f supabase/tests/w1_2_sba_r4_security_and_access_tests.sql 2>&1 | tee "${LOG_DIR}/06_pg17_r4_security_and_access.log"
psql "${DB_URL}" -v ON_ERROR_STOP=1 -f supabase/tests/w1_2_sba_r5_reauth_and_notification_tests.sql 2>&1 | tee "${LOG_DIR}/07_pg17_r5_reauth_and_notification.log"
psql "${DB_URL}" -v ON_ERROR_STOP=1 -f supabase/tests/w1_2_sba_r6_catalog_inventory_audit.sql 2>&1 | tee "${LOG_DIR}/08_pg17_r7_catalog_audit.log"
psql "${DB_URL}" -v ON_ERROR_STOP=1 -f supabase/tests/w1_2_sba_consumer_self_service_deletion_tests.sql 2>&1 | tee "${LOG_DIR}/08b_pg17_consumer_self_service_deletion.log"

supabase functions serve --no-verify-jwt > "${LOG_DIR}/09_edge_serve.log" 2>&1 &
EDGE_PID=$!
sleep 6

LOCAL_SUPABASE_URL="${API_URL}" \
LOCAL_SUPABASE_ANON_KEY="${ANON_KEY}" \
LOCAL_SUPABASE_SERVICE_ROLE_KEY="${SERVICE_ROLE_KEY}" \
LOCAL_GOTRUE_JWT_SECRET="${JWT_SECRET}" \
EXTERNAL_RESULTS_JSON="${LOG_DIR}/10_external_runtime_matrix_results.json" \
node tests/external_runtime/w1_2_sba_local_supabase_auth_integration.test.mjs 2>&1 | tee "${LOG_DIR}/10_gotrue_postgrest_edge_matrix.log"

kill "${EDGE_PID}" >/dev/null 2>&1 || true
echo "PASS: Clean-start W1.2-SBA external runtime matrix completed cleanly."
