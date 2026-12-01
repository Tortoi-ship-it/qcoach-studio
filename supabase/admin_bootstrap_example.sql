-- QCoach Studio M0 — Manual Administrator Bootstrap Example
-- Run ONLY in Supabase SQL Editor (or a trusted backend migration) as a privileged DB role.
--
-- NEVER promote administrators by display_name, email text, or user-editable metadata.
-- Always look up and verify the user's exact UUID in Authentication -> Users first.
--
-- Step 1: Verify the target Auth user UUID:
--   select id, email, created_at from auth.users where email = 'owner@example.com';
--
-- Step 2: Replace the placeholder UUID below with the verified UUID and run:

update public.profiles
set role = 'admin'
where id = '00000000-0000-0000-0000-000000000000'::uuid;

-- Step 3: Confirm the update affected exactly 1 row and audit all privileged accounts
-- by running supabase/admin_audit.sql.
