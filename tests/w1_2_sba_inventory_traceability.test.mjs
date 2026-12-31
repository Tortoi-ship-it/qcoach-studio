#!/usr/bin/env node
/**
 * QCoach Studio — W1.2-SBA Inventory Traceability & Append-Only Migration Audit
 *
 * Verifies:
 * 1. Every path listed in `tests/fixtures/access_surface_inventory.json -> verifiedAgainst`
 *    exists in the repository checkout (including MIG-07 and MIG-08).
 * 2. Inventory counts match the approved access surface (29 protected tables, 7 operational
 *    SBA tables, 9 wrapped RPCs, 7 Edge Functions including consumer `account-delete`, 0 storage buckets).
 * 3. Every Edge Function entry declares exact numeric status expectations (`expectedUnauthStatus`,
 *    `expectedBlockedStatus`, `expectedServiceRoleStatus`, `expectedActiveUserStatus`) and its
 *    implementation file exists under `supabase/functions/<name>/index.ts`.
 * 4. Append-only migration governance: MIG-07 and MIG-08 exist as forward-only migrations and
 *    prior published migrations (e.g. MIG-06) remain unmodified.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const PACKAGE_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const REPO_ROOT = process.env.QCOACH_REPO_ROOT
  ? path.resolve(process.env.QCOACH_REPO_ROOT)
  : PACKAGE_ROOT;

const inventoryPath = path.join(PACKAGE_ROOT, 'tests/fixtures/access_surface_inventory.json');
const inventory = JSON.parse(fs.readFileSync(inventoryPath, 'utf8'));

function resolveRepoFile(relPath) {
  const inPkg = path.join(PACKAGE_ROOT, relPath);
  if (fs.existsSync(inPkg)) return inPkg;
  const inRepo = path.join(REPO_ROOT, relPath);
  if (fs.existsSync(inRepo)) return inRepo;
  return null;
}

test('R7-C1: every verifiedAgainst path in access_surface_inventory.json exists', () => {
  assert.ok(Array.isArray(inventory.verifiedAgainst) && inventory.verifiedAgainst.length >= 14,
    'verifiedAgainst must list baseline and W1.2-SBA migrations including MIG-07 and MIG-08');

  const missing = [];
  for (const relPath of inventory.verifiedAgainst) {
    if (!resolveRepoFile(relPath)) {
      missing.push(relPath);
    }
  }
  assert.deepEqual(missing, [], `Missing verifiedAgainst paths: ${missing.join(', ')}`);

  assert.ok(
    inventory.verifiedAgainst.includes('supabase/migrations/20261230120100_w1_2_sba_rls_grants_and_rpcs.sql'),
    'verifiedAgainst must include 20261230120100_w1_2_sba_rls_grants_and_rpcs.sql',
  );
  assert.ok(
    inventory.verifiedAgainst.includes('supabase/migrations/20261230120600_w1_2_sba_r7_catalog_rls_closure.sql'),
    'verifiedAgainst must include 20261230120600_w1_2_sba_r7_catalog_rls_closure.sql',
  );
  assert.ok(
    inventory.verifiedAgainst.includes('supabase/migrations/20261230120700_w1_2_sba_consumer_self_service_deletion.sql'),
    'verifiedAgainst must include 20261230120700_w1_2_sba_consumer_self_service_deletion.sql',
  );
});

test('R7-C2: inventory surface counts and exact Edge Function HTTP status contracts are complete', () => {
  assert.equal(inventory.protectedTables.length, 29, 'Expected 29 protectedTables');
  assert.equal(inventory.revokedOperationalSbaTables.length, 7, 'Expected 7 revokedOperationalSbaTables');
  assert.equal(inventory.wrappedSecurityDefinerRpcs.length, 9, 'Expected 9 wrappedSecurityDefinerRpcs');
  assert.equal(inventory.edgeFunctions.length, 7, 'Expected 7 edgeFunctions (including consumer account-delete)');
  assert.equal(inventory.storageBuckets.length, 0, 'Expected 0 storageBuckets');

  const accountDeleteEntry = inventory.edgeFunctions.find((f) => f.name === 'account-delete');
  assert.ok(accountDeleteEntry, 'Inventory must include account-delete Edge Function');
  assert.equal(accountDeleteEntry.consumerSelfService, true);
  assert.equal(accountDeleteEntry.requiresAal2, false);

  const deprecatedApprove = inventory.edgeFunctions.find((f) => f.name === 'assessment-deletion-approve');
  assert.ok(deprecatedApprove, 'Inventory must retain historical assessment-deletion-approve entry');
  assert.equal(deprecatedApprove.deprecatedFromConsumerPath, true);

  for (const fn of inventory.edgeFunctions) {
    assert.equal(typeof fn.expectedUnauthStatus, 'number', `${fn.name} missing numeric expectedUnauthStatus`);
    assert.equal(typeof fn.expectedBlockedStatus, 'number', `${fn.name} missing numeric expectedBlockedStatus`);
    assert.equal(typeof fn.expectedServiceRoleStatus, 'number', `${fn.name} missing numeric expectedServiceRoleStatus`);
    assert.equal(typeof fn.expectedActiveUserStatus, 'number', `${fn.name} missing numeric expectedActiveUserStatus`);
    assert.equal(typeof fn.expectedActiveUserClassification, 'string', `${fn.name} missing expectedActiveUserClassification`);
    assert.ok(
      resolveRepoFile(`supabase/functions/${fn.name}/index.ts`),
      `Edge Function source missing for ${fn.name}`,
    );
  }
});

test('R7-D1: append-only migration governance — MIG-07 & MIG-08 exist and prior MIG-06 is unmodified', () => {
  const mig06Path = resolveRepoFile('supabase/migrations/20261230120500_w1_2_sba_r5_reauth_and_notification_hardening.sql');
  const mig07Path = resolveRepoFile('supabase/migrations/20261230120600_w1_2_sba_r7_catalog_rls_closure.sql');
  const mig08Path = resolveRepoFile('supabase/migrations/20261230120700_w1_2_sba_consumer_self_service_deletion.sql');
  assert.ok(mig06Path, 'MIG-06 must exist');
  assert.ok(mig07Path, 'MIG-07 forward-only closure migration must exist');
  assert.ok(mig08Path, 'MIG-08 forward-only consumer self-service deletion migration must exist');

  const mig06 = fs.readFileSync(mig06Path, 'utf8');
  assert.equal(
    mig06.includes('assessment_task_catalog') || mig06.includes('assessment_evidence_supersessions'),
    false,
    'R5 MIG-06 must NOT contain R6/R7 catalog-closure edits',
  );

  const mig07 = fs.readFileSync(mig07Path, 'utf8');
  assert.ok(mig07.includes('assessment_task_catalog'), 'MIG-07 must cover assessment_task_catalog');
  assert.ok(mig07.includes('assessment_evidence_supersessions'), 'MIG-07 must cover assessment_evidence_supersessions');
  assert.ok(mig07.includes('enable row level security'), 'MIG-07 must enable row level security');
  assert.ok(mig07.includes('p_sba_restrictive_block_access'), 'MIG-07 must create p_sba_restrictive_block_access');

  const mig08 = fs.readFileSync(mig08Path, 'utf8');
  assert.ok(mig08.includes('sba_rpc_execute_consumer_deletion_purge'), 'MIG-08 must define consumer purge wrapper');
  assert.ok(mig08.includes('sba_rpc_complete_consumer_deletion'), 'MIG-08 must define consumer completion wrapper');
  assert.ok(mig08.includes('account_delete'), 'MIG-08 must extend rate-limit action for account_delete');
  const mig09Path = resolveRepoFile('supabase/migrations/20261231120000_w1_2_sba_post_completion_identifier_pseudonymisation.sql');
  assert.ok(mig09Path, 'MIG-09 forward-only post-completion identifier pseudonymisation migration must exist');
  const mig09 = fs.readFileSync(mig09Path, 'utf8');
  assert.ok(mig09.includes('user_id_hash'), 'MIG-09 must add user_id_hash pseudonymisation column');
  assert.ok(mig09.includes('populate_deletion_user_id_hash'), 'MIG-09 must define populate_deletion_user_id_hash trigger');
  assert.ok(inventory.verifiedAgainst.includes('supabase/migrations/20261231120000_w1_2_sba_post_completion_identifier_pseudonymisation.sql'), 'verifiedAgainst must include MIG-09');
});
