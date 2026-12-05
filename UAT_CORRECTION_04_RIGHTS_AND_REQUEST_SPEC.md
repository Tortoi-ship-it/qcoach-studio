# QCoach Studio — Rights-State Model, Fuzzy Request Matching & Supabase Migration Proposal (Workstream B)
**Date:** 4 December 2026  
**Governance:** Design specification + client/service implementation + **migration proposal ONLY** (zero production Supabase schema changes, migrations, or writes were executed).

## 1. Fail-Closed Rights-State Model
Replaces the prior hard-coded `QCOACH_COPYRIGHTED_ARTISTS` heuristic blacklist with 9 explicit, fail-closed states in `window.QCoachSongRequestEngine`:
- `unknown` / `needs_review` (default for new requests — approval disabled)
- `likely_protected` (commercial/modern indicator — preserved in demand analytics; approval permanently disabled unless verified permission is recorded)
- `public_domain_candidate` (historical/traditional indicator — approval disabled until human verification of composition, lyrics, translation, arrangement, and recording)
- `original_user_work_claimed` (user assertion alone is never sufficient verification — approval disabled)
- `licensed_documented` (pending final admin verification)
- `verified_public_domain` (approvable ONLY with `evidenceUrl`, `territory`, `reviewerId`, `reviewedAt`, and verified `rightsScope.composition` & `rightsScope.lyrics`)
- `verified_permission` (approvable ONLY with documented licence/permission scope, territory, expiry/conditions, reviewer, and server-verified admin role)
- `blocked` (explicitly blocked with audit reason)

## 2. Deterministic Local Fuzzy Matching & Privacy Minimization
- Normalization: Unicode NFD + combining diacritic stripping, lowercase, punctuation folding, whitespace collapse, and transliteration folding (`yeshu`→`jesu`, `khrist`→`christ`, `aa`→`a`, `ee`→`i`, `oo`→`u`).
- Similarity: Max of normalized Levenshtein edit similarity and typo-tolerant token Jaccard across `title`, `artist`/aliases, and lawful already-bundled catalogue lyric lines (zero external APIs, zero web scraping).
- Confidence thresholds: `>= 0.72` high-confidence candidate; `0.42–0.71` ambiguous candidate surfaced for human selection; `< 0.42` unresolved (never claimed as fact).
- Lyric hint minimization: `sanitizeLyricHint(raw)` caps stored hint text at `MAX_LYRIC_HINT_CHARS = 80` characters and generates a deterministic one-way FNV-1a fingerprint (`fp_<hex>`). Full copyrighted lyrics are never stored.
- Demand analytics: `aggregateDemand(requests)` groups by stable candidate identity and tracks both `totalRequests` and deduplicated `uniqueRequesters` (by `submitted_by` / requester ID).

## 3. Supabase Schema Gap Analysis & Migration Proposal ONLY (Not Executed)
Existing `supabase/schema.sql` table `public.community_song_submissions` currently stores `(id, submitted_by, title, artist, language, youtube_url, status, payload jsonb, created_at)`.
**Gaps for full server-side enforcement:**
1. No dedicated indexed columns for `rights_state`, `candidate_song_id`, `lyric_hint_fingerprint`, `territory`, `evidence_url`, `rights_scope jsonb`, `reviewed_by`, `reviewed_at`, or `blocked_reason`.
2. No server-side CHECK constraint / trigger preventing `status = 'approved'` unless `rights_state IN ('verified_public_domain', 'verified_permission')` and `reviewed_by` is an authenticated admin in `public.admin_roles` / `app_metadata`.
3. No immutable `public.song_request_audit_log` table recording every triage/approve/reject/block action.

**Proposed Migration (for separate architect & DB approval — NOT applied):**
```sql
-- PROPOSAL ONLY — DO NOT RUN WITHOUT SEPARATE APPROVAL
ALTER TABLE public.community_song_submissions
  ADD COLUMN IF NOT EXISTS candidate_song_id text,
  ADD COLUMN IF NOT EXISTS rights_state text NOT NULL DEFAULT 'needs_review'
    CHECK (rights_state IN (
      'unknown','needs_review','likely_protected','public_domain_candidate',
      'licensed_documented','original_user_work_claimed',
      'verified_public_domain','verified_permission','blocked'
    )),
  ADD COLUMN IF NOT EXISTS lyric_hint_fingerprint text,
  ADD COLUMN IF NOT EXISTS evidence_url text,
  ADD COLUMN IF NOT EXISTS territory text DEFAULT 'UNSPECIFIED',
  ADD COLUMN IF NOT EXISTS rights_scope jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS blocked_reason text;

-- Fail-closed DB constraint: approval impossible without verified rights & reviewer
ALTER TABLE public.community_song_submissions
  ADD CONSTRAINT chk_verified_rights_for_approval CHECK (
    status <> 'approved' OR (
      rights_state IN ('verified_public_domain', 'verified_permission')
      AND evidence_url IS NOT NULL
      AND reviewed_by IS NOT NULL
      AND reviewed_at IS NOT NULL
      AND (rights_scope->>'composition') = 'verified'
      AND (rights_scope->>'lyrics') = 'verified'
    )
  );
```
