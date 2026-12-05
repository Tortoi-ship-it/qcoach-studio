-- ============================================================================
-- QCoach Studio — UAT Correction 04 R1: Rights-Verification & Atomic Approval
-- MIGRATION PROPOSAL ONLY — DO NOT APPLY TO PRODUCTION WITHOUT SEPARATE APPROVAL
-- Idempotent, reversible, least-privilege RLS, server-side auth.uid() admin check.
-- ============================================================================

BEGIN;

-- 1. Dedicated rights-verification columns on community_song_submissions
ALTER TABLE public.community_song_submissions
  ADD COLUMN IF NOT EXISTS candidate_song_id text,
  ADD COLUMN IF NOT EXISTS rights_state text NOT NULL DEFAULT 'needs_review',
  ADD COLUMN IF NOT EXISTS lyric_hint_sha256 text,
  ADD COLUMN IF NOT EXISTS evidence_url text,
  ADD COLUMN IF NOT EXISTS territory text NOT NULL DEFAULT 'UNSPECIFIED',
  ADD COLUMN IF NOT EXISTS rights_scope jsonb NOT NULL DEFAULT '{"composition":"unverified","lyrics":"unverified","arrangement":"unverified","recording":"unverified"}'::jsonb,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS blocked_reason text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_song_sub_rights_state') THEN
    ALTER TABLE public.community_song_submissions
      ADD CONSTRAINT chk_song_sub_rights_state CHECK (
        rights_state IN (
          'unknown','needs_review','likely_protected','public_domain_candidate',
          'licensed_documented','original_user_work_claimed',
          'verified_public_domain','verified_permission','blocked'
        )
      );
  END IF;

  -- Fail-closed DB boundary: status='approved' is impossible without verified rights, evidence, scope, territory & reviewer
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_song_sub_verified_approval') THEN
    ALTER TABLE public.community_song_submissions
      ADD CONSTRAINT chk_song_sub_verified_approval CHECK (
        status <> 'approved' OR (
          rights_state IN ('verified_public_domain', 'verified_permission')
          AND evidence_url IS NOT NULL AND length(trim(evidence_url)) > 8
          AND territory IS NOT NULL AND territory <> 'UNSPECIFIED'
          AND reviewed_by IS NOT NULL
          AND reviewed_at IS NOT NULL
          AND (rights_scope->>'composition') = 'verified'
          AND (rights_scope->>'lyrics') = 'verified'
        )
      );
  END IF;
END $$;

-- 2. Immutable audit trail for every triage/review/approve/reject/block action
CREATE TABLE IF NOT EXISTS public.song_request_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES public.community_song_submissions(id) ON DELETE CASCADE,
  actor_user_id uuid NOT NULL REFERENCES auth.users(id),
  action text NOT NULL CHECK (action IN ('triage','review_updated','approved','rejected','blocked')),
  previous_rights_state text,
  new_rights_state text,
  evidence_url text,
  territory text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.song_request_audit_log ENABLE ROW LEVEL SECURITY;

-- Least-privilege RLS: only server-verified admins in public.admin_roles may read audit log; inserts only via RPC
DROP POLICY IF EXISTS song_request_audit_admin_read ON public.song_request_audit_log;
CREATE POLICY song_request_audit_admin_read ON public.song_request_audit_log
  FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.admin_roles ar WHERE ar.user_id = auth.uid()));

-- 3. Atomic server-side approval RPC (never trusts client-supplied isVerifiedServerAdmin)
CREATE OR REPLACE FUNCTION public.approve_song_request_atomic(
  p_submission_id uuid,
  p_rights_state text,
  p_evidence_url text,
  p_territory text,
  p_rights_scope jsonb,
  p_notes text DEFAULT NULL
)
RETURNS public.community_song_submissions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_prev public.community_song_submissions;
  v_updated public.community_song_submissions;
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (SELECT 1 FROM public.admin_roles WHERE user_id = v_actor) THEN
    RAISE EXCEPTION 'Forbidden: server-verified admin role required';
  END IF;

  IF p_rights_state NOT IN ('verified_public_domain', 'verified_permission') THEN
    RAISE EXCEPTION 'Approval blocked: rights_state % is not human-verified', p_rights_state;
  END IF;

  IF p_evidence_url IS NULL OR length(trim(p_evidence_url)) <= 8 OR p_territory IS NULL OR p_territory = 'UNSPECIFIED' THEN
    RAISE EXCEPTION 'Approval blocked: evidence_url and explicit territory are required';
  END IF;

  IF coalesce(p_rights_scope->>'composition', '') <> 'verified' OR coalesce(p_rights_scope->>'lyrics', '') <> 'verified' THEN
    RAISE EXCEPTION 'Approval blocked: composition and lyrics rights_scope must both be verified';
  END IF;

  SELECT * INTO v_prev FROM public.community_song_submissions WHERE id = p_submission_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Submission % not found', p_submission_id;
  END IF;

  UPDATE public.community_song_submissions
     SET status = 'approved',
         rights_state = p_rights_state,
         evidence_url = trim(p_evidence_url),
         territory = trim(p_territory),
         rights_scope = p_rights_scope,
         reviewed_by = v_actor,
         reviewed_at = now()
   WHERE id = p_submission_id
   RETURNING * INTO v_updated;

  INSERT INTO public.song_request_audit_log (
    submission_id, actor_user_id, action, previous_rights_state, new_rights_state, evidence_url, territory, notes
  ) VALUES (
    p_submission_id, v_actor, 'approved', v_prev.rights_state, p_rights_state, trim(p_evidence_url), trim(p_territory), p_notes
  );

  RETURN v_updated;
END;
$$;

COMMIT;

-- ============================================================================
-- ROLLBACK PROCEDURE (Documented, not executed):
--   DROP FUNCTION IF EXISTS public.approve_song_request_atomic(uuid, text, text, text, jsonb, text);
--   DROP TABLE IF EXISTS public.song_request_audit_log;
--   ALTER TABLE public.community_song_submissions DROP CONSTRAINT IF EXISTS chk_song_sub_verified_approval;
--   ALTER TABLE public.community_song_submissions DROP CONSTRAINT IF EXISTS chk_song_sub_rights_state;
--   ALTER TABLE public.community_song_submissions
--     DROP COLUMN IF EXISTS candidate_song_id, DROP COLUMN IF EXISTS rights_state,
--     DROP COLUMN IF EXISTS lyric_hint_sha256, DROP COLUMN IF EXISTS evidence_url,
--     DROP COLUMN IF EXISTS territory, DROP COLUMN IF EXISTS rights_scope,
--     DROP COLUMN IF EXISTS reviewed_by, DROP COLUMN IF EXISTS reviewed_at,
--     DROP COLUMN IF EXISTS blocked_reason;
-- ============================================================================
