-- =============================================================================
-- LOCAL IMPLEMENTATION AUTHORISED — NOT AUTHORISED FOR HOSTED APPLICATION;
-- do not apply to hosted Supabase without separate Product Owner authorisation
-- and closed external gates.
-- =============================================================================
-- QCoach Studio — W1.2-SBA Forward-Only Catalog RLS Closure Migration (MIG-07 / R7)
-- File: supabase/migrations/20261230120600_w1_2_sba_r7_catalog_rls_closure.sql
--
-- Purpose (Append-Only Migration Governance — R7 Section D):
--   Delivers the missing RESTRICTIVE account-block RLS policies on
--   `public.assessment_task_catalog` and `public.assessment_evidence_supersessions`
--   as a new append-only forward migration after `20261230120500`, without
--   modifying any previously issued migration file.
--
-- Invariants:
--   - Idempotent (`to_regclass` check, `ENABLE ROW LEVEL SECURITY`,
--     `DROP POLICY IF EXISTS` + `CREATE POLICY ... AS RESTRICTIVE`).
--   - Explicit defensive write revokes for `anon` and `authenticated`
--     (preserving read-only authenticated SELECT under RLS).
--   - Recovery policy: forward-fix only; never drop security controls as a
--     rollback convenience.
-- =============================================================================

begin;

do $$
declare
  v_tbl text;
begin
  foreach v_tbl in array array[
    'assessment_task_catalog',
    'assessment_evidence_supersessions'
  ] loop
    if to_regclass('public.' || v_tbl) is not null then
      execute format('alter table public.%I enable row level security', v_tbl);
      execute format('revoke insert, update, delete on table public.%I from anon, authenticated', v_tbl);
      execute format('drop policy if exists p_sba_restrictive_block_access on public.%I', v_tbl);
      execute format(
        'create policy p_sba_restrictive_block_access on public.%I as restrictive for all to authenticated using (not public.sba_is_account_access_blocked(auth.uid())) with check (not public.sba_is_account_access_blocked(auth.uid()))',
        v_tbl
      );
    end if;
  end loop;
end;
$$;

commit;
