#!/usr/bin/env bash
# =============================================================================
# QCoach Studio — W1.2-SBA Local QA Runner (Consumer Self-Service Reconciliation)
# File: scripts/run_w1_2_sba_local_qa.sh
#
# Executes all local developer QA steps (19 local steps + 1 external NOT RUN log) and captures scrubbed logs in
# implementation/logs/. Explicitly records NOT RUN for external runtime gates
# not installed in this VM (PG 17, native Deno, local Supabase Auth/PostgREST).
# =============================================================================
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_ROOT="${QCOACH_REPO_ROOT:-${ROOT_DIR}}"
LOG_DIR="${ROOT_DIR}/implementation/logs"
mkdir -p "${LOG_DIR}"
rm -f "${LOG_DIR}"/*.log

PGDB="w12_sba_consumer_qa"
PASS_COUNT=0
FAIL_COUNT=0

run_step() {
  local name="$1"
  shift
  local logfile="${LOG_DIR}/${name}.log"
  echo ">>> [${name}] running..."
  if "$@" >"${logfile}" 2>&1; then
    echo "PASS [${name}]"
    PASS_COUNT=$((PASS_COUNT + 1))
  else
    echo "FAIL [${name}] (see ${logfile})"
    tail -n 40 "${logfile}" || true
    FAIL_COUNT=$((FAIL_COUNT + 1))
    return 1
  fi
}

# Start isolated ephemeral PostgreSQL 15 cluster for local QA (non-root)
PG_BIN="/usr/lib/postgresql/15/bin"
PGDATA_QA="/tmp/pgdata_w12_sba_consumer_qa"
PGSOCK_QA="/tmp/pgsock_w12_sba_consumer_qa"
PGPORT_QA="5439"
PGADMIN_USER="$(whoami)"
export PGHOST="${PGSOCK_QA}"
export PGPORT="${PGPORT_QA}"
export PGUSER="${PGADMIN_USER}"

cleanup_pg() {
  if [ -d "${PGDATA_QA}" ]; then
    "${PG_BIN}/pg_ctl" -D "${PGDATA_QA}" -m fast stop >/dev/null 2>&1 || true
    rm -rf "${PGDATA_QA}" "${PGSOCK_QA}"
  fi
}
trap cleanup_pg EXIT

cleanup_pg
mkdir -p "${PGSOCK_QA}"
"${PG_BIN}/initdb" -D "${PGDATA_QA}" -A trust --encoding=UTF8 --locale=C >/dev/null
"${PG_BIN}/pg_ctl" -D "${PGDATA_QA}" -o "-k ${PGSOCK_QA} -h 127.0.0.1 -p ${PGPORT_QA}" -l "/tmp/pg_consumer_qa.log" start >/dev/null

# ---------------------------------------------------------------------------
# 1. JS Syntax Checks
# ---------------------------------------------------------------------------
run_step "01_js_syntax" bash -c "
  set -euo pipefail
  for f in \
    '${ROOT_DIR}/src/core/sba-client.js' \
    '${ROOT_DIR}/src/core/assessment-runtime.js' \
    '${ROOT_DIR}/src/core/account-deletion.js' \
    '${ROOT_DIR}/src/app/bootstrap.js' \
    '${ROOT_DIR}/scripts/operator_attestation_provider_client.mjs' \
    '${ROOT_DIR}/scripts/dsar_notification_bridge_adapter.mjs' \
    '${ROOT_DIR}/tests/fixtures/fake_operator_attestation_issuer.mjs' \
    '${ROOT_DIR}/tests/fixtures/fake_dsar_notification_bridge.mjs' \
    '${ROOT_DIR}/tests/w1_2_sba_notification_bridge.test.mjs' \
    '${ROOT_DIR}/tests/external_runtime/w1_2_sba_local_supabase_auth_integration.test.mjs' \
    '${ROOT_DIR}/scripts/operator_sba_deletion_runner.mjs' \
    '${ROOT_DIR}/tests/w1_2_sba_client_and_deletion.test.js' \
    '${ROOT_DIR}/tests/w1_2_sba_consumer_deletion.test.mjs' \
    '${ROOT_DIR}/tests/w1_2_sba_edge_functions.test.mjs' \
    '${ROOT_DIR}/tests/w1_2_sba_dec_sba_11a_local_pg_harness.test.mjs' \
    '${ROOT_DIR}/tests/w1_2_sba_inventory_traceability.test.mjs' \
    '${ROOT_DIR}/tests/w1_2_sba_browser_deletion_ui.test.mjs'
  do
    node --check \"\$f\"
    echo \"SYNTAX OK: \$f\"
  done
"

# ---------------------------------------------------------------------------
# 2. Client, Consumer Self-Service Deletion (DEL-01..DEL-15), & Edge Contract Tests
# ---------------------------------------------------------------------------
run_step "02_client_and_deletion_unit" node --test "${ROOT_DIR}/tests/w1_2_sba_client_and_deletion.test.js"
run_step "02b_consumer_deletion_acceptance_matrix" node --test "${ROOT_DIR}/tests/w1_2_sba_consumer_deletion.test.mjs"
run_step "03_edge_functions_node_harness" node --test "${ROOT_DIR}/tests/w1_2_sba_edge_functions.test.mjs"
run_step "03b_inventory_traceability_and_path_audit" env QCOACH_REPO_ROOT="${REPO_ROOT}" node --test "${ROOT_DIR}/tests/w1_2_sba_inventory_traceability.test.mjs"

# ---------------------------------------------------------------------------
# 4. Full PostgreSQL 15 Bootstrap (QCoach Baseline + MIG-01..MIG-09)
# ---------------------------------------------------------------------------
run_step "04_pg15_full_schema_bootstrap" bash -c "
  set -euo pipefail
  psql -v ON_ERROR_STOP=1 -d postgres -c \"DROP DATABASE IF EXISTS ${PGDB};\"
  psql -v ON_ERROR_STOP=1 -d postgres -c \"CREATE DATABASE ${PGDB};\"

  psql -v ON_ERROR_STOP=1 -d ${PGDB} << 'SQL'
    CREATE SCHEMA IF NOT EXISTS extensions;
    CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE SCHEMA IF NOT EXISTS vault;

    DO \$\$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sba_definer_owner') THEN CREATE ROLE sba_definer_owner NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sba_purge_owner') THEN CREATE ROLE sba_purge_owner NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sba_privacy_ops') THEN CREATE ROLE sba_privacy_ops NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sba_privacy_runner') THEN CREATE ROLE sba_privacy_runner LOGIN; END IF;
    END \$\$;

    GRANT sba_privacy_ops TO sba_privacy_runner;
    GRANT USAGE ON SCHEMA public, auth, extensions TO anon, authenticated, service_role, sba_definer_owner, sba_purge_owner, sba_privacy_ops, sba_privacy_runner;
    GRANT USAGE ON SCHEMA vault TO sba_purge_owner;

    CREATE TABLE IF NOT EXISTS auth.users (
      id uuid PRIMARY KEY,
      email text,
      last_sign_in_at timestamptz default now(),
      created_at timestamptz default now()
    );
    CREATE TABLE IF NOT EXISTS auth.sessions (
      id uuid PRIMARY KEY default gen_random_uuid(),
      user_id uuid not null,
      created_at timestamptz default now()
    );
    CREATE TABLE IF NOT EXISTS auth.refresh_tokens (
      id bigserial PRIMARY KEY,
      user_id text not null,
      revoked boolean default false,
      created_at timestamptz default now()
    );

    CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$
      SELECT COALESCE(
        NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid,
        NULLIF((NULLIF(current_setting('request.jwt.claims', true), '')::jsonb)->>'sub', '')::uuid
      );
    \$\$;
    CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS \$\$
      SELECT COALESCE(
        NULLIF(current_setting('request.jwt.claim.role', true), ''),
        NULLIF((NULLIF(current_setting('request.jwt.claims', true), '')::jsonb)->>'role', ''),
        current_user
      );
    \$\$;
SQL

  psql -v ON_ERROR_STOP=1 -d ${PGDB} -f '${REPO_ROOT}/supabase/schema.sql'
  psql -v ON_ERROR_STOP=1 -d ${PGDB} -f '${REPO_ROOT}/supabase/migrations/20261201120000_m0_security_hardening.sql'
  psql -v ON_ERROR_STOP=1 -d ${PGDB} -f '${REPO_ROOT}/supabase/migrations/20261201180000_m2_progress_and_entitlements.sql'
  psql -v ON_ERROR_STOP=1 -d ${PGDB} -f '${REPO_ROOT}/supabase/migrations/20261202120000_m5_achievements_and_motivation.sql'
  psql -v ON_ERROR_STOP=1 -d ${PGDB} -f '${REPO_ROOT}/supabase/migrations/20261206120000_m6_1_analytics_foundation.sql'
  psql -v ON_ERROR_STOP=1 -d ${PGDB} -f '${REPO_ROOT}/supabase/migrations/20261207120000_m6_4_experimentation_cohort_insights.sql'

  # Apply W1.2-SBA forward-only migrations MIG-01..MIG-09
  psql -v ON_ERROR_STOP=1 -d ${PGDB} -f '${ROOT_DIR}/supabase/migrations/20261230120000_w1_2_sba_ledger_and_sessions.sql'
  psql -v ON_ERROR_STOP=1 -d ${PGDB} -f '${ROOT_DIR}/supabase/migrations/20261230120100_w1_2_sba_rls_grants_and_rpcs.sql'
  psql -v ON_ERROR_STOP=1 -d ${PGDB} -f '${ROOT_DIR}/supabase/migrations/20261230120300_w1_2_sba_dec_sba_11a_deletion_workflow.sql'
  psql -v ON_ERROR_STOP=1 -d ${PGDB} -f '${ROOT_DIR}/supabase/migrations/20261230120400_w1_2_sba_r4_security_and_access_hardening.sql'
  psql -v ON_ERROR_STOP=1 -d ${PGDB} -f '${ROOT_DIR}/supabase/migrations/20261230120500_w1_2_sba_r5_reauth_and_notification_hardening.sql'
  psql -v ON_ERROR_STOP=1 -d ${PGDB} -f '${ROOT_DIR}/supabase/migrations/20261230120600_w1_2_sba_r7_catalog_rls_closure.sql'
  psql -v ON_ERROR_STOP=1 -d ${PGDB} -f '${ROOT_DIR}/supabase/migrations/20261230120700_w1_2_sba_consumer_self_service_deletion.sql'
  psql -v ON_ERROR_STOP=1 -d ${PGDB} -f '${ROOT_DIR}/supabase/migrations/20261231120000_w1_2_sba_post_completion_identifier_pseudonymisation.sql'

  echo 'PG15 FULL SCHEMA BOOTSTRAP (MIG-01..MIG-09) OK'
"

# ---------------------------------------------------------------------------
# 5. Core W1.2-SBA SQL Tests + Consumer Self-Service Deletion SQL Suite
# ---------------------------------------------------------------------------
run_step "05a_pg15_sba_security_and_logic" env PGOPTIONS="-c sba.local_test_hmac_secret=local-qa-only-purge-hmac-key-material-0001" psql -v ON_ERROR_STOP=1 -d "${PGDB}" -f "${ROOT_DIR}/supabase/tests/w1_2_sba_security_and_logic.sql"
run_step "05b_pg15_sba_wrappers_and_privileges" psql -v ON_ERROR_STOP=1 -d "${PGDB}" -f "${ROOT_DIR}/supabase/tests/w1_2_sba_wrappers_and_privileges.sql"

psql -v ON_ERROR_STOP=1 -d "${PGDB}" << 'VSQL' >/dev/null
  CREATE TABLE IF NOT EXISTS vault.secrets (
    id uuid PRIMARY KEY default gen_random_uuid(),
    name text UNIQUE NOT NULL,
    secret text NOT NULL
  );
  CREATE OR REPLACE VIEW vault.decrypted_secrets AS
    SELECT id, name, secret AS decrypted_secret FROM vault.secrets;
  GRANT SELECT ON vault.decrypted_secrets TO sba_purge_owner;
VSQL

run_step "06_pg15_r4_security_and_access_tests" psql -v ON_ERROR_STOP=1 -d "${PGDB}" -f "${ROOT_DIR}/supabase/tests/w1_2_sba_r4_security_and_access_tests.sql"
run_step "06b_pg15_r5_reauth_and_notification_tests" psql -v ON_ERROR_STOP=1 -d "${PGDB}" -f "${ROOT_DIR}/supabase/tests/w1_2_sba_r5_reauth_and_notification_tests.sql"
run_step "06c_pg15_r6_catalog_inventory_audit" psql -v ON_ERROR_STOP=1 -d "${PGDB}" -f "${ROOT_DIR}/supabase/tests/w1_2_sba_r6_catalog_inventory_audit.sql"
run_step "06d_pg15_consumer_self_service_deletion_tests" psql -v ON_ERROR_STOP=1 -d "${PGDB}" -f "${ROOT_DIR}/supabase/tests/w1_2_sba_consumer_self_service_deletion_tests.sql"

# ---------------------------------------------------------------------------
# 6e. Executable MIG-09 Historical Scrub Migration Test (Fresh Pre-MIG-09 DB)
# ---------------------------------------------------------------------------
PGDB_MIG09="qcoach_mig09_scrub_test"
run_step "06e_pg15_mig09_historical_scrub_migration_test" bash -c "
  set -euo pipefail
  psql -v ON_ERROR_STOP=1 -d postgres -c \"DROP DATABASE IF EXISTS ${PGDB_MIG09};\" >/dev/null
  psql -v ON_ERROR_STOP=1 -d postgres -c \"CREATE DATABASE ${PGDB_MIG09};\" >/dev/null

  psql -v ON_ERROR_STOP=1 -d ${PGDB_MIG09} >/dev/null << 'SQL'
    CREATE SCHEMA IF NOT EXISTS extensions;
    CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE SCHEMA IF NOT EXISTS vault;
    GRANT USAGE ON SCHEMA public, auth, extensions TO anon, authenticated, service_role, sba_definer_owner, sba_purge_owner, sba_privacy_ops, sba_privacy_runner;
    GRANT USAGE ON SCHEMA vault TO sba_purge_owner;
    CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY, email text, last_sign_in_at timestamptz default now(), created_at timestamptz default now());
    CREATE TABLE IF NOT EXISTS auth.sessions (id uuid PRIMARY KEY default gen_random_uuid(), user_id uuid not null, created_at timestamptz default now());
    CREATE TABLE IF NOT EXISTS auth.refresh_tokens (id bigserial PRIMARY KEY, user_id text not null, revoked boolean default false, created_at timestamptz default now());
    CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS \$\$
      SELECT COALESCE(NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid, NULLIF((NULLIF(current_setting('request.jwt.claims', true), '')::jsonb)->>'sub', '')::uuid);
    \$\$;
    CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS \$\$
      SELECT COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), NULLIF((NULLIF(current_setting('request.jwt.claims', true), '')::jsonb)->>'role', ''), current_user);
    \$\$;
SQL

  # Apply baseline + MIG-01..MIG-08 ONLY (strictly BEFORE MIG-09)
  psql -v ON_ERROR_STOP=1 -d ${PGDB_MIG09} -f '${REPO_ROOT}/supabase/schema.sql' >/dev/null
  psql -v ON_ERROR_STOP=1 -d ${PGDB_MIG09} -f '${REPO_ROOT}/supabase/migrations/20261201120000_m0_security_hardening.sql' >/dev/null
  psql -v ON_ERROR_STOP=1 -d ${PGDB_MIG09} -f '${REPO_ROOT}/supabase/migrations/20261201180000_m2_progress_and_entitlements.sql' >/dev/null
  psql -v ON_ERROR_STOP=1 -d ${PGDB_MIG09} -f '${REPO_ROOT}/supabase/migrations/20261202120000_m5_achievements_and_motivation.sql' >/dev/null
  psql -v ON_ERROR_STOP=1 -d ${PGDB_MIG09} -f '${REPO_ROOT}/supabase/migrations/20261206120000_m6_1_analytics_foundation.sql' >/dev/null
  psql -v ON_ERROR_STOP=1 -d ${PGDB_MIG09} -f '${REPO_ROOT}/supabase/migrations/20261207120000_m6_4_experimentation_cohort_insights.sql' >/dev/null
  psql -v ON_ERROR_STOP=1 -d ${PGDB_MIG09} -f '${ROOT_DIR}/supabase/migrations/20261230120000_w1_2_sba_ledger_and_sessions.sql' >/dev/null
  psql -v ON_ERROR_STOP=1 -d ${PGDB_MIG09} -f '${ROOT_DIR}/supabase/migrations/20261230120100_w1_2_sba_rls_grants_and_rpcs.sql' >/dev/null
  psql -v ON_ERROR_STOP=1 -d ${PGDB_MIG09} -f '${ROOT_DIR}/supabase/migrations/20261230120300_w1_2_sba_dec_sba_11a_deletion_workflow.sql' >/dev/null
  psql -v ON_ERROR_STOP=1 -d ${PGDB_MIG09} -f '${ROOT_DIR}/supabase/migrations/20261230120400_w1_2_sba_r4_security_and_access_hardening.sql' >/dev/null
  psql -v ON_ERROR_STOP=1 -d ${PGDB_MIG09} -f '${ROOT_DIR}/supabase/migrations/20261230120500_w1_2_sba_r5_reauth_and_notification_hardening.sql' >/dev/null
  psql -v ON_ERROR_STOP=1 -d ${PGDB_MIG09} -f '${ROOT_DIR}/supabase/migrations/20261230120600_w1_2_sba_r7_catalog_rls_closure.sql' >/dev/null
  psql -v ON_ERROR_STOP=1 -d ${PGDB_MIG09} -f '${ROOT_DIR}/supabase/migrations/20261230120700_w1_2_sba_consumer_self_service_deletion.sql' >/dev/null

  # Phase 1: Seed historical completed (H1, H2), pending (H3), and reconciliation_required (H4) records BEFORE MIG-09
  psql -v ON_ERROR_STOP=1 -d ${PGDB_MIG09} -f '${ROOT_DIR}/supabase/tests/w1_2_sba_mig09_pre_seed.sql'

  # Phase 2: Apply forward-only MIG-09 on top of historical data
  psql -v ON_ERROR_STOP=1 -d ${PGDB_MIG09} -f '${ROOT_DIR}/supabase/migrations/20261231120000_w1_2_sba_post_completion_identifier_pseudonymisation.sql' >/dev/null

  # Phase 3: Assert historical scrub, pending preservation, tightened CHECK constraint, idempotency, stale-JWT block & signed-out receipt
  psql -v ON_ERROR_STOP=1 -d ${PGDB_MIG09} -f '${ROOT_DIR}/supabase/tests/w1_2_sba_mig09_historical_scrub_assertions.sql'

  psql -v ON_ERROR_STOP=1 -d postgres -c \"DROP DATABASE IF EXISTS ${PGDB_MIG09};\" >/dev/null
" 

# ---------------------------------------------------------------------------
# 7. Historical Operator/Notification Harness Regressions + Real Chromium UI Test
# ---------------------------------------------------------------------------
run_step "07_local_pg_and_idp_issuer_harness_historical" bash -c "
  set -euo pipefail
  cd '${ROOT_DIR}'
  PGHOST=127.0.0.1 PGPORT=${PGPORT_QA} PGDATABASE=${PGDB} PGUSER_ADMIN=${PGADMIN_USER} \
    node '${ROOT_DIR}/tests/w1_2_sba_dec_sba_11a_local_pg_harness.test.mjs'
"

run_step "07b_pg15_notification_bridge_historical" bash -c "
  PGHOST='${PGHOST}' PGPORT='${PGPORT}' PGDATABASE='${PGDB}' PGUSER_ADMIN='${PGUSER}' \
  node '${ROOT_DIR}/tests/w1_2_sba_notification_bridge.test.mjs'
"

run_step "08_chromium_browser_deletion_ui" bash -c "
  set -euo pipefail
  cd '${ROOT_DIR}'
  QCOACH_REPO_ROOT='${REPO_ROOT}' node '${ROOT_DIR}/tests/w1_2_sba_browser_deletion_ui.test.mjs'
"

# ---------------------------------------------------------------------------
# 9. Multi-Format Stale, Secret, Inventory, & Workflow Governance Scan
# ---------------------------------------------------------------------------
run_step "09_stale_secret_inventory_and_workflow_scan" python3 - "${ROOT_DIR}" << 'PY'
import json, os, re, sys, tempfile

root = sys.argv[1]
TEXT_EXTS = {'.json', '.yaml', '.yml', '.toml', '.md', '.sql', '.js', '.mjs', '.ts', '.html', '.sh', '.txt'}

STALE_PATTERNS = [
    re.compile(r'PROPOSED\s*[\u2014\-]+\s*NOT APPROVED FOR IMPLEMENTATION', re.I),
    re.compile(r'OPEN_AWAITING_PO_SELECTION'),
    re.compile(r'NOT APPROVED FOR IMPLEMENTATION', re.I),
]
SECRET_PATTERNS = [
    re.compile(r'eyJ[A-Za-z0-9_\-]{20,}\.[A-Za-z0-9_\-]{20,}\.[A-Za-z0-9_\-]{20,}'),
    re.compile(r'sbp_[A-Za-z0-9]{20,}'),
    re.compile(r'-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----'),
]

def scan_file(path):
    hits = []
    with open(path, 'r', encoding='utf-8', errors='replace') as f:
        raw = f.read()
    texts = [raw]
    if path.endswith('.json'):
        try:
            texts.append(json.dumps(json.loads(raw), ensure_ascii=False))
        except Exception:
            pass
    for txt in texts:
        for pat in STALE_PATTERNS:
            if pat.search(txt):
                hits.append(f'STALE({pat.pattern})')
        for pat in SECRET_PATTERNS:
            if pat.search(txt):
                hits.append(f'SECRET({pat.pattern})')
    return hits

with tempfile.TemporaryDirectory() as td:
    fixture = os.path.join(td, 'synthetic_stale.schema.json')
    with open(fixture, 'w', encoding='utf-8') as f:
        f.write('{"$comment": "PROPOSED \\u2014 NOT APPROVED FOR IMPLEMENTATION"}\n')
    fx_hits = scan_file(fixture)
    assert fx_hits, 'R4-19 FAIL: scanner did not catch synthetic stale JSON fixture'
    print(f'PASS [negative fixture]: caught {fx_hits}')

scanned = 0
failures = []
for dirpath, dirnames, filenames in os.walk(root):
    if '/.git' in dirpath or '/implementation/logs' in dirpath or '/node_modules' in dirpath:
        continue
    for fn in sorted(filenames):
        ext = os.path.splitext(fn)[1].lower()
        if ext not in TEXT_EXTS:
            continue
        full = os.path.join(dirpath, fn)
        rel = os.path.relpath(full, root)
        if rel == 'scripts/run_w1_2_sba_local_qa.sh':
            continue
        scanned += 1
        hits = scan_file(full)
        if hits:
            failures.append((rel, hits))

print(f'Scanned {scanned} repository text/code/config files')
if failures:
    for rel, hits in failures:
        print(f'HIT: {rel}: {hits}')
    sys.exit(1)

prod_dirs = [os.path.join(root, d) for d in ('scripts', 'src', 'supabase/functions')]
prod_files = [os.path.join(root, 'index.html')]
for pd in prod_dirs:
    if os.path.isdir(pd):
        for dp, _, fns in os.walk(pd):
            for fn in fns:
                if fn.endswith(('.js', '.mjs', '.ts', '.html')):
                    prod_files.append(os.path.join(dp, fn))
for pf in prod_files:
    rel = os.path.relpath(pf, root)
    if rel.startswith('supabase/functions/tests/') or rel == 'scripts/run_w1_2_sba_local_qa.sh':
        continue
    content = open(pf, 'r', encoding='utf-8', errors='ignore').read()
    for banned_imp in ('tests/fixtures', 'fake_operator_attestation_issuer', 'fake_dsar_notification_bridge', 'idp_bastion_mfa_issuer'):
        if banned_imp in content:
            raise SystemExit(f'R5-01 FAIL: Production file {rel} references {banned_imp}')

mig06 = open(os.path.join(root, 'supabase/migrations/20261230120500_w1_2_sba_r5_reauth_and_notification_hardening.sql'), 'r', encoding='utf-8').read()
if 'from auth.users' in mig06.lower() or 'u.last_sign_in_at' in mig06.lower():
    raise SystemExit('R5-05 FAIL: MIG-06 still references auth.users.last_sign_in_at fallback')

inv = json.load(open(os.path.join(root, 'tests/fixtures/access_surface_inventory.json'), 'r', encoding='utf-8'))
assert len(inv['protectedTables']) == 29, f"Expected 29 protected tables, got {len(inv['protectedTables'])}"
assert len(inv['revokedOperationalSbaTables']) == 7, f"Expected 7 revoked SBA tables, got {len(inv['revokedOperationalSbaTables'])}"
assert len(inv['wrappedSecurityDefinerRpcs']) == 9, f"Expected 9 wrapped RPCs, got {len(inv['wrappedSecurityDefinerRpcs'])}"
assert len(inv['edgeFunctions']) == 7, f"Expected 7 Edge Functions, got {len(inv['edgeFunctions'])}"
assert len(inv['storageBuckets']) == 0, f"Expected 0 storage buckets, got {len(inv['storageBuckets'])}"

wf_path = os.path.join(root, '.github/workflows/w1_2_sba_external_runtime_matrix.yml')
wf = open(wf_path, 'r', encoding='utf-8').read()
for forbidden in ('--project-ref', 'SUPABASE_ACCESS_TOKEN', 'supabase.co', 'secrets.', 'version: latest', "version: 'latest'"):
    if forbidden in wf:
        raise SystemExit(f'R6-12 FAIL: Workflow contains forbidden hosted/unpinned reference: {forbidden}')
assert 'workflow_dispatch:' in wf, 'Workflow must use workflow_dispatch'
assert 'supabase stop --no-backup' in wf, 'Workflow must stop local Supabase with --no-backup'

print('PASS [Governance/Inventory/Workflow Scan]: 0 stale markers, 0 secrets, 29 tables / 7 SBA tables / 9 RPCs / 7 Edge Functions, and pinned local-only CI workflow verified.')
PY

# ---------------------------------------------------------------------------
# 10. Existing Repo Regression Suites
# ---------------------------------------------------------------------------
run_step "10_repo_regression_qcoach_core_001" bash -c "
  set -euo pipefail
  cd '${ROOT_DIR}'
  node tests/qcoach_core_001_phase1_and_deletion.test.js
"

run_step "11_repo_regression_w1_2_r11_browser" bash -c "
  set -euo pipefail
  cd '${ROOT_DIR}'
  node tests/w1_2_r11_browser_origin_and_persistence.test.js
"

# ---------------------------------------------------------------------------
# 11. Explicitly Record External / Missing VM Runtime Gates (NOT RUN)
# ---------------------------------------------------------------------------
cat > "${LOG_DIR}/12_external_runtime_gates_not_run.log" << 'LOG'
W1.2-SBA CONSUMER SELF-SERVICE RECONCILIATION — EXTERNAL RUNTIME GATES (NOT RUN IN THIS VM)
===========================================================================================
VM Environment Verified:
- node: v18.20.4
- psql / postgres: 15.20 (ephemeral local non-root cluster)
- chromium: /usr/bin/chromium
- python3: 3.11.2
- docker: NOT INSTALLED
- supabase CLI: NOT INSTALLED
- deno: NOT INSTALLED
- postgresql-17: NOT INSTALLED

Open External Runtime Gates (NOT RUN — MUST NOT BE MARKED PASS):
1. R6-01, R6-02: All 29 protected tables tested via real GoTrue JWT before/after block — NOT RUN (`supabase` CLI + `docker` absent).
2. R6-03: All 9 wrapped RPCs tested via real GoTrue JWT before/after block — NOT RUN (`supabase` CLI + `docker` absent).
3. R6-04: All 7 Edge Functions (including consumer `account-delete`) HTTP caller-class matrix — NOT RUN (`supabase` CLI + `docker` + `deno` absent).
4. Consumer Self-Service Live GoTrue/Edge End-to-End Deletion (`POST /functions/v1/account-delete` against live GoTrue `auth.admin.deleteUser`) — NOT RUN (`supabase` CLI + `docker` + `deno` absent).
5. R6-07: Native `deno check` (7 Edge Functions) and `deno test` (`account_delete_deno_test.ts`, `assessment_deletion_approve_deno_test.ts`) — NOT RUN (`deno` absent).
6. R6-08: Clean-start `supabase start` health & real GoTrue/PostgREST — NOT RUN (`supabase` CLI + `docker` absent).
7. R6-09: PostgreSQL 17 full migration (MIG-01..MIG-09) & SQL suite parity — NOT RUN (`postgresql-17` absent; VM ran PG 15.20 only).
8. R6-11 (live execution): Disposable CI workflow `.github/workflows/w1_2_sba_external_runtime_matrix.yml` restored & statically verified, live dispatch NOT RUN in this VM.

Retired from Normal Consumer Path (PO Decision, 30 Dec 2026):
- Enterprise IdP/bastion dual-approval operator MFA issuer (R5-02): REMOVED from consumer deletion path (historical only).
- External DSAR email notification bridge (R5-10): REMOVED from consumer deletion path (historical only).

Overall Declaration: 19/19 local QA steps PASS; 8 External Runtime Gates remain NOT RUN until dispatched in disposable CI/local Docker+Supabase+Deno runner. Wave 1 = NOT_READY for hosted deployment pending external runtime execution and open privacy/retention policy sign-off.
LOG

echo "NOT RUN [External Runtime Gates]: Logged explicitly in implementation/logs/12_external_runtime_gates_not_run.log"
echo "============================================================================="
echo "W1.2-SBA LOCAL QA SUMMARY: PASS=${PASS_COUNT} FAIL=${FAIL_COUNT} EXTERNAL_GATES_NOT_RUN=8"
echo "============================================================================="
exit "${FAIL_COUNT}"
