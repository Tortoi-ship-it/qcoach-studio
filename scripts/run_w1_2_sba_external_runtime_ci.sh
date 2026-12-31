#!/usr/bin/env bash
# QCoach Studio — W1.2-SBA safe source-validation runner.
# Intentionally does NOT apply Supabase migrations or start a database.
# W1.2-SBA SQL carries explicit "DO NOT APPLY TO ANY DATABASE" banners and
# external Counsel/Privacy + Security/Ops gates remain open.
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOG_DIR="${ROOT_DIR}/implementation/logs/ci_external_runtime"
mkdir -p "${LOG_DIR}"
MISSING=()
for bin in deno node; do
  if ! command -v "${bin}" >/dev/null 2>&1; then MISSING+=("${bin}"); fi
done
if [ "${#MISSING[@]}" -gt 0 ]; then
  echo "NOT RUN: Missing required source-validation runtimes: ${MISSING[*]}" | tee "${LOG_DIR}/00_not_run_reason.log"
  exit 2
fi
{
  echo "UTC_TIMESTAMP=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "DENO_VERSION=$(deno --version | tr '\n' ' ')"
  echo "NODE_VERSION=$(node --version)"
} | tee "${LOG_DIR}/00_runtime_versions.log"
cd "${ROOT_DIR}"
for fn in entitlements assessment-session-start assessment-attempt-submit assessment-supersede-attempt assessment-maintenance account-delete assessment-deletion-approve; do
  deno check "supabase/functions/${fn}/index.ts" 2>&1 | tee -a "${LOG_DIR}/01_deno_check.log"
done
deno test --allow-env supabase/functions/tests/account_delete_deno_test.ts 2>&1 | tee "${LOG_DIR}/02a_deno_account_delete_unit_test.log"
deno test --allow-env supabase/functions/tests/assessment_deletion_approve_deno_test.ts 2>&1 | tee "${LOG_DIR}/02b_deno_legacy_approve_unit_test.log"
cat > "${LOG_DIR}/03_database_runtime_not_run.log" <<'EOF'
NOT RUN — database/migration runtime deliberately held.
The first migration assumes public.profiles exists; the canonical M0 schema is
supabase/schema.sql and the repository instructions prohibit running the
historical M0 migrations after that fresh-install schema. The migration directory
also includes operational rollback/destructive teardown scripts and W1.2-SBA SQL
marked "DO NOT APPLY TO ANY DATABASE". Counsel/Privacy and Security/Ops approvals
remain open. Do not replay the entire directory with supabase start/db reset.
No local or hosted database was started or modified.
A separately curated and explicitly authorised disposable-database harness is
required before PostgreSQL/PostgREST/GoTrue/Edge integration tests can run.
EOF
echo "PASS: Deno type checks and Edge Function unit tests completed. Database runtime: NOT RUN (governance hold)."
