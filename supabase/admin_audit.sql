-- QCoach Studio M0 — Privileged Account Audit Query
-- Run in Supabase SQL Editor (as postgres / project owner) after applying the M0 migration.
-- Lists every profile with administrator privileges or a non-free subscription tier,
-- joined with auth.users for authoritative Auth UUID and email verification.

select
  p.id as auth_user_id,
  u.email as auth_email,
  p.display_name,
  p.role,
  p.subscription_tier,
  p.created_at as profile_created_at,
  u.last_sign_in_at
from public.profiles p
left join auth.users u on u.id = p.id
where p.role = 'admin'
   or p.subscription_tier <> 'free'
order by
  (p.role = 'admin') desc,
  p.subscription_tier desc,
  p.created_at asc;
