-- QCoach Studio v7.5.5-m5 — Proposed Additive Forward Migration (M5 Remediation v1.4)
-- Milestone M5: Gamification and Motivation (Hybrid Trust/Persistence Architecture)
--
-- IMPORTANT GOVERNANCE NOTICE:
--   * SOURCE ONLY — DO NOT APPLY TO PRODUCTION WITHOUT EXPLICIT OWNER APPROVAL
--     AND A VERIFIED, RESTORABLE OFF-SITE BACKUP.
--   * Strictly ADDITIVE: preserves all M0–M4 tables, RLS policies, grants,
--     profiles.role / subscription_tier protections, drill_scorecards.verification_status
--     guards, and append-only practice_events history without rewriting historical rows.
--   * Remediation v1.4 (P1-A / P1-B / P2-A / P2-B) guarantees:
--       - P1-A: Authoritative task-specific drill completion joins read-only
--         `public.achievement_drill_thresholds` (362 canonical drills across all 6
--         instruments) and requires `best_score >= dt.min_pass_score` (and `between 1 and 100`),
--         `attempt_count >= 1`, `passed = true`, `passed_at is not null`, and `updated_at >= now() - 24h`.
--         Client-writable `passed`/`passed_at`/`unit_num` cannot bypass task thresholds;
--         non-canonical drill IDs fail closed as `client_reported_only`.
--         Plan-block drill corroboration requires exact non-NULL persisted `dailyPlanExpected`
--         identity (no NULL wildcard). Song completion requires `stars >= 2`,
--         `loops_completed >= 1`, `best_listen_score >= 65`, and `updated_at >= now() - 24h`.
--       - P1-B: Authoritative account IANA timezone stored in additive
--         `public.account_achievement_preferences` (validated against `pg_timezone_names`,
--         set via `public.set_account_achievement_timezone(text)` with 24h change cooldown).
--         `submit_achievement_event` derives `local_date` server-side from `client_occurred_at`
--         using the authoritative account timezone and rejects conflicting browser `local_date`.
--         If no authoritative account timezone exists, fails closed (zero day facts, zero
--         server-validated consistency awards). Prevents reuse of the same underlying source
--         evidence or timestamp to manufacture multiple distinct practice days via unique
--         `corroborated_source_key` and timestamp reuse checks.
--       - P2-A: Resumable, idempotent multi-batch guest import via
--         `public.achievement_guest_import_batches` + `import_guest_achievements(text, jsonb, int, int)`.
--         Parent `achievement_guest_imports` transitions to `status = 'completed'` ONLY when
--         all batches `0 .. batch_total - 1` have been acknowledged.
--       - P2-B: `public.m5_validate_achievement_item(uuid, jsonb)` enforces owner-scoped
--         existence + user_id + instrument verification for ALL DB-backed evidence ref types
--         (`event`, `scorecard`, `song`), rejecting orphan/cross-account/wrong-instrument refs,
--         and explicitly classifies local-only refs (`attempt`, `plan_block`, `unit_lesson`,
--         `local_date`, `guest_import`) as non-authoritative client-reported references.

begin;

-- =============================================================================
-- 0. PRECHECKS
-- =============================================================================
do $$
begin
  if to_regclass('public.profiles') is null then
    raise exception 'M5 Precheck failed: public.profiles does not exist. Apply M0/M2 baseline first.';
  end if;
  if to_regclass('public.drill_scorecards') is null then
    raise exception 'M5 Precheck failed: public.drill_scorecards does not exist.';
  end if;
  if to_regclass('public.song_progress') is null then
    raise exception 'M5 Precheck failed: public.song_progress does not exist.';
  end if;
  if to_regclass('public.instrument_learning_states') is null then
    raise exception 'M5 Precheck failed: public.instrument_learning_states does not exist.';
  end if;
  if not exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'is_admin'
  ) then
    raise exception 'M5 Precheck failed: public.is_admin() function does not exist.';
  end if;
end $$;

-- =============================================================================
-- 1. AUTHORITATIVE ACCOUNT TIMEZONE PREFERENCES (P1-B / R12-02)
--    Additive table holding validated IANA timezone per account; fails closed
--    for server-validated consistency awards if unset.
-- =============================================================================
create table if not exists public.account_achievement_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  iana_timezone text not null check (length(btrim(iana_timezone)) between 1 and 80),
  timezone_updated_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- =============================================================================
-- 1b. CANONICAL DRILL PASS THRESHOLDS (P1-A v1.4)
--     Server-authoritative read-only lookup table seeded from the 6 canonical
--     instrument syllabi (packs/syllabus*.json) + QCOACH_UNIT_MASTERY_RULES.
--     Prevents client-writable drill_scorecards.passed / passed_at / unit_num
--     shortcuts; unknown drill_ids fail closed as client_reported_only.
-- =============================================================================
create table if not exists public.achievement_drill_thresholds (
  instrument text not null check (instrument in ('ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium')),
  drill_id text not null check (length(btrim(drill_id)) between 1 and 120),
  canonical_unit_num int not null check (canonical_unit_num between 0 and 8),
  min_pass_score int not null check (min_pass_score between 65 and 100),
  primary key (instrument, drill_id)
);

insert into public.achievement_drill_thresholds (instrument, drill_id, canonical_unit_num, min_pass_score)
values
  ('ukulele', 'drill-ch-am', 1, 65),
  ('ukulele', 'drill-ch-c', 1, 65),
  ('ukulele', 'drill-ch-d-a', 3, 74),
  ('ukulele', 'drill-ch-dm', 3, 74),
  ('ukulele', 'drill-ch-f', 1, 65),
  ('ukulele', 'drill-ch-g', 2, 70),
  ('ukulele', 'drill-ch-g7', 0, 65),
  ('ukulele', 'drill-ch-jazz-worship', 8, 93),
  ('ukulele', 'drill-ek-ear-triads', 6, 86),
  ('ukulele', 'drill-ek-maj-min', 0, 65),
  ('ukulele', 'drill-ek-nashville', 7, 90),
  ('ukulele', 'drill-ek-transpose', 6, 86),
  ('ukulele', 'drill-sc-arp', 6, 86),
  ('ukulele', 'drill-sc-arp6-master', 8, 93),
  ('ukulele', 'drill-sc-chord-melody', 7, 90),
  ('ukulele', 'drill-sc-cmaj', 1, 65),
  ('ukulele', 'drill-sc-melodic-fill', 7, 90),
  ('ukulele', 'drill-sc-pent', 3, 74),
  ('ukulele', 'drill-sc-travis', 6, 86),
  ('ukulele', 'drill-sc-waltz-riff', 7, 90),
  ('ukulele', 'drill-sr-rhythm-keys', 8, 93),
  ('ukulele', 'drill-sr-treble', 7, 90),
  ('ukulele', 'drill-st-ballad-sync', 3, 74),
  ('ukulele', 'drill-st-chuck', 5, 82),
  ('ukulele', 'drill-st-dadra', 4, 78),
  ('ukulele', 'drill-st-dadra-chuck', 4, 78),
  ('ukulele', 'drill-st-down', 1, 65),
  ('ukulele', 'drill-st-downup', 2, 70),
  ('ukulele', 'drill-st-driving', 0, 65),
  ('ukulele', 'drill-st-driving16', 5, 82),
  ('ukulele', 'drill-st-folk', 0, 65),
  ('ukulele', 'drill-st-island', 2, 70),
  ('ukulele', 'drill-st-keherwa', 4, 78),
  ('ukulele', 'drill-st-sync-riff', 8, 93),
  ('ukulele', 'drill-st-waltz', 2, 70),
  ('ukulele', 'drill-st-waltz-chuck', 6, 86),
  ('ukulele', 'drill-tr-4chord', 0, 65),
  ('ukulele', 'drill-tr-c-am', 0, 65),
  ('ukulele', 'drill-tr-c-f', 0, 65),
  ('ukulele', 'drill-tr-c-g', 2, 70),
  ('ukulele', 'drill-tr-f-g', 0, 65),
  ('ukulele', 'drill-tr-indian-minor', 4, 78),
  ('ukulele', 'drill-tr-key-d', 5, 82),
  ('ukulele', 'drill-tr-key-g', 3, 74),
  ('ukulele', 'drill-tr-modulation', 8, 93),
  ('ukulele', 'drill-tr-split-bar', 4, 78),
  ('ukulele', 'drill-wu-barre-flow', 0, 65),
  ('ukulele', 'drill-wu-bb', 5, 82),
  ('ukulele', 'drill-wu-bm', 5, 82),
  ('ukulele', 'drill-wu-buzz', 0, 65),
  ('ukulele', 'drill-wu-spider', 0, 65),
  ('ukulele', 'mile-1', 1, 65),
  ('ukulele', 'mile-2', 2, 70),
  ('ukulele', 'mile-3', 3, 74),
  ('ukulele', 'mile-4', 4, 78),
  ('ukulele', 'mile-5', 5, 82),
  ('ukulele', 'mile-6', 6, 86),
  ('ukulele', 'mile-7', 7, 90),
  ('ukulele', 'mile-8', 8, 93),
  ('ukulele', 'mile-hindi-bonus', 0, 65),
  ('bass', 'drill-ch-am', 1, 65),
  ('bass', 'drill-ch-c', 1, 65),
  ('bass', 'drill-ch-d-a', 3, 74),
  ('bass', 'drill-ch-dm', 3, 74),
  ('bass', 'drill-ch-f', 1, 65),
  ('bass', 'drill-ch-g', 2, 70),
  ('bass', 'drill-ch-g7', 0, 65),
  ('bass', 'drill-ch-jazz-worship', 8, 93),
  ('bass', 'drill-ek-ear-triads', 6, 86),
  ('bass', 'drill-ek-maj-min', 0, 65),
  ('bass', 'drill-ek-nashville', 7, 90),
  ('bass', 'drill-ek-transpose', 6, 86),
  ('bass', 'drill-sc-arp', 6, 86),
  ('bass', 'drill-sc-arp6-master', 8, 93),
  ('bass', 'drill-sc-chord-melody', 7, 90),
  ('bass', 'drill-sc-cmaj', 1, 65),
  ('bass', 'drill-sc-melodic-fill', 7, 90),
  ('bass', 'drill-sc-pent', 3, 74),
  ('bass', 'drill-sc-travis', 6, 86),
  ('bass', 'drill-sc-waltz-riff', 7, 90),
  ('bass', 'drill-sr-rhythm-keys', 8, 93),
  ('bass', 'drill-sr-treble', 7, 90),
  ('bass', 'drill-st-ballad-sync', 3, 74),
  ('bass', 'drill-st-chuck', 5, 82),
  ('bass', 'drill-st-dadra', 4, 78),
  ('bass', 'drill-st-dadra-chuck', 4, 78),
  ('bass', 'drill-st-down', 1, 65),
  ('bass', 'drill-st-downup', 2, 70),
  ('bass', 'drill-st-driving', 0, 65),
  ('bass', 'drill-st-driving16', 5, 82),
  ('bass', 'drill-st-folk', 0, 65),
  ('bass', 'drill-st-island', 0, 65),
  ('bass', 'drill-st-keherwa', 4, 78),
  ('bass', 'drill-st-sync-riff', 8, 93),
  ('bass', 'drill-st-waltz', 2, 70),
  ('bass', 'drill-st-waltz-chuck', 6, 86),
  ('bass', 'drill-tr-4chord', 0, 65),
  ('bass', 'drill-tr-c-am', 0, 65),
  ('bass', 'drill-tr-c-f', 2, 70),
  ('bass', 'drill-tr-c-g', 2, 70),
  ('bass', 'drill-tr-f-g', 0, 65),
  ('bass', 'drill-tr-indian-minor', 4, 78),
  ('bass', 'drill-tr-key-d', 5, 82),
  ('bass', 'drill-tr-key-g', 3, 74),
  ('bass', 'drill-tr-modulation', 8, 93),
  ('bass', 'drill-tr-split-bar', 4, 78),
  ('bass', 'drill-wu-barre-flow', 0, 65),
  ('bass', 'drill-wu-bb', 5, 82),
  ('bass', 'drill-wu-bm', 5, 82),
  ('bass', 'drill-wu-buzz', 0, 65),
  ('bass', 'drill-wu-spider', 0, 65),
  ('bass', 'mile-1', 1, 65),
  ('bass', 'mile-2', 2, 70),
  ('bass', 'mile-3', 3, 74),
  ('bass', 'mile-4', 4, 78),
  ('bass', 'mile-5', 5, 82),
  ('bass', 'mile-6', 6, 86),
  ('bass', 'mile-7', 7, 90),
  ('bass', 'mile-8', 8, 93),
  ('bass', 'mile-hindi-bonus', 0, 65),
  ('guitar', 'drill-ch-am', 2, 70),
  ('guitar', 'drill-ch-c', 1, 65),
  ('guitar', 'drill-ch-d', 2, 70),
  ('guitar', 'drill-ch-d-a', 3, 74),
  ('guitar', 'drill-ch-dm', 3, 74),
  ('guitar', 'drill-ch-em', 1, 65),
  ('guitar', 'drill-ch-f', 4, 78),
  ('guitar', 'drill-ch-g', 1, 65),
  ('guitar', 'drill-ch-g7', 0, 65),
  ('guitar', 'drill-ch-jazz-worship', 8, 93),
  ('guitar', 'drill-ek-ear-triads', 6, 86),
  ('guitar', 'drill-ek-maj-min', 0, 65),
  ('guitar', 'drill-ek-nashville', 7, 90),
  ('guitar', 'drill-ek-transpose', 6, 86),
  ('guitar', 'drill-sc-arp', 6, 86),
  ('guitar', 'drill-sc-arp6-master', 8, 93),
  ('guitar', 'drill-sc-chord-melody', 7, 90),
  ('guitar', 'drill-sc-cmaj', 1, 65),
  ('guitar', 'drill-sc-melodic-fill', 7, 90),
  ('guitar', 'drill-sc-pent', 3, 74),
  ('guitar', 'drill-sc-travis', 6, 86),
  ('guitar', 'drill-sc-waltz-riff', 7, 90),
  ('guitar', 'drill-sr-rhythm-keys', 8, 93),
  ('guitar', 'drill-sr-treble', 7, 90),
  ('guitar', 'drill-st-ballad-sync', 0, 65),
  ('guitar', 'drill-st-chuck', 5, 82),
  ('guitar', 'drill-st-dadra', 4, 78),
  ('guitar', 'drill-st-dadra-chuck', 0, 65),
  ('guitar', 'drill-st-down', 1, 65),
  ('guitar', 'drill-st-downup', 2, 70),
  ('guitar', 'drill-st-driving', 0, 65),
  ('guitar', 'drill-st-driving16', 5, 82),
  ('guitar', 'drill-st-folk', 0, 65),
  ('guitar', 'drill-st-island', 3, 74),
  ('guitar', 'drill-st-keherwa', 4, 78),
  ('guitar', 'drill-st-sync-riff', 8, 93),
  ('guitar', 'drill-st-waltz', 2, 70),
  ('guitar', 'drill-st-waltz-chuck', 6, 86),
  ('guitar', 'drill-tr-4chord', 4, 78),
  ('guitar', 'drill-tr-c-am', 0, 65),
  ('guitar', 'drill-tr-c-f', 0, 65),
  ('guitar', 'drill-tr-c-g', 2, 70),
  ('guitar', 'drill-tr-f-g', 0, 65),
  ('guitar', 'drill-tr-indian-minor', 0, 65),
  ('guitar', 'drill-tr-key-d', 5, 82),
  ('guitar', 'drill-tr-key-g', 3, 74),
  ('guitar', 'drill-tr-modulation', 8, 93),
  ('guitar', 'drill-tr-split-bar', 4, 78),
  ('guitar', 'drill-wu-barre-flow', 0, 65),
  ('guitar', 'drill-wu-bb', 5, 82),
  ('guitar', 'drill-wu-bm', 5, 82),
  ('guitar', 'drill-wu-buzz', 0, 65),
  ('guitar', 'drill-wu-spider', 0, 65),
  ('guitar', 'mile-1', 1, 65),
  ('guitar', 'mile-2', 2, 70),
  ('guitar', 'mile-3', 3, 74),
  ('guitar', 'mile-4', 4, 78),
  ('guitar', 'mile-5', 5, 82),
  ('guitar', 'mile-6', 6, 86),
  ('guitar', 'mile-7', 7, 90),
  ('guitar', 'mile-8', 8, 93),
  ('guitar', 'mile-hindi-bonus', 0, 65),
  ('harmonica', 'drill-ch-am', 1, 65),
  ('harmonica', 'drill-ch-c', 1, 65),
  ('harmonica', 'drill-ch-d-a', 3, 74),
  ('harmonica', 'drill-ch-dm', 3, 74),
  ('harmonica', 'drill-ch-f', 0, 65),
  ('harmonica', 'drill-ch-g', 1, 65),
  ('harmonica', 'drill-ch-g7', 0, 65),
  ('harmonica', 'drill-ch-jazz-worship', 8, 93),
  ('harmonica', 'drill-ek-ear-triads', 6, 86),
  ('harmonica', 'drill-ek-maj-min', 0, 65),
  ('harmonica', 'drill-ek-nashville', 7, 90),
  ('harmonica', 'drill-ek-transpose', 6, 86),
  ('harmonica', 'drill-sc-arp', 6, 86),
  ('harmonica', 'drill-sc-arp6-master', 8, 93),
  ('harmonica', 'drill-sc-chord-melody', 7, 90),
  ('harmonica', 'drill-sc-cmaj', 2, 70),
  ('harmonica', 'drill-sc-melodic-fill', 7, 90),
  ('harmonica', 'drill-sc-pent', 3, 74),
  ('harmonica', 'drill-sc-travis', 6, 86),
  ('harmonica', 'drill-sc-waltz-riff', 7, 90),
  ('harmonica', 'drill-sr-rhythm-keys', 8, 93),
  ('harmonica', 'drill-sr-treble', 7, 90),
  ('harmonica', 'drill-st-ballad-sync', 4, 78),
  ('harmonica', 'drill-st-chuck', 5, 82),
  ('harmonica', 'drill-st-dadra', 4, 78),
  ('harmonica', 'drill-st-dadra-chuck', 0, 65),
  ('harmonica', 'drill-st-down', 1, 65),
  ('harmonica', 'drill-st-downup', 3, 74),
  ('harmonica', 'drill-st-driving', 0, 65),
  ('harmonica', 'drill-st-driving16', 0, 65),
  ('harmonica', 'drill-st-folk', 0, 65),
  ('harmonica', 'drill-st-island', 3, 74),
  ('harmonica', 'drill-st-keherwa', 4, 78),
  ('harmonica', 'drill-st-sync-riff', 8, 93),
  ('harmonica', 'drill-st-waltz', 2, 70),
  ('harmonica', 'drill-st-waltz-chuck', 6, 86),
  ('harmonica', 'drill-tr-4chord', 0, 65),
  ('harmonica', 'drill-tr-c-am', 2, 70),
  ('harmonica', 'drill-tr-c-f', 2, 70),
  ('harmonica', 'drill-tr-c-g', 2, 70),
  ('harmonica', 'drill-tr-f-g', 0, 65),
  ('harmonica', 'drill-tr-indian-minor', 4, 78),
  ('harmonica', 'drill-tr-key-d', 5, 82),
  ('harmonica', 'drill-tr-key-g', 5, 82),
  ('harmonica', 'drill-tr-modulation', 8, 93),
  ('harmonica', 'drill-tr-split-bar', 4, 78),
  ('harmonica', 'drill-wu-barre-flow', 0, 65),
  ('harmonica', 'drill-wu-bb', 5, 82),
  ('harmonica', 'drill-wu-bm', 5, 82),
  ('harmonica', 'drill-wu-buzz', 1, 65),
  ('harmonica', 'drill-wu-spider', 0, 65),
  ('harmonica', 'mile-1', 1, 65),
  ('harmonica', 'mile-2', 2, 70),
  ('harmonica', 'mile-3', 3, 74),
  ('harmonica', 'mile-4', 4, 78),
  ('harmonica', 'mile-5', 5, 82),
  ('harmonica', 'mile-6', 6, 86),
  ('harmonica', 'mile-7', 7, 90),
  ('harmonica', 'mile-8', 8, 93),
  ('harmonica', 'mile-hindi-bonus', 0, 65),
  ('harmonium', 'drill-ch-am', 1, 65),
  ('harmonium', 'drill-ch-c', 1, 65),
  ('harmonium', 'drill-ch-d-a', 3, 74),
  ('harmonium', 'drill-ch-dm', 3, 74),
  ('harmonium', 'drill-ch-f', 1, 65),
  ('harmonium', 'drill-ch-g', 2, 70),
  ('harmonium', 'drill-ch-g7', 4, 78),
  ('harmonium', 'drill-ch-jazz-worship', 8, 93),
  ('harmonium', 'drill-ek-ear-triads', 6, 86),
  ('harmonium', 'drill-ek-maj-min', 0, 65),
  ('harmonium', 'drill-ek-nashville', 7, 90),
  ('harmonium', 'drill-ek-transpose', 6, 86),
  ('harmonium', 'drill-sc-arp', 5, 82),
  ('harmonium', 'drill-sc-arp6-master', 8, 93),
  ('harmonium', 'drill-sc-chord-melody', 7, 90),
  ('harmonium', 'drill-sc-cmaj', 1, 65),
  ('harmonium', 'drill-sc-melodic-fill', 7, 90),
  ('harmonium', 'drill-sc-pent', 3, 74),
  ('harmonium', 'drill-sc-travis', 6, 86),
  ('harmonium', 'drill-sc-waltz-riff', 7, 90),
  ('harmonium', 'drill-sr-rhythm-keys', 8, 93),
  ('harmonium', 'drill-sr-treble', 7, 90),
  ('harmonium', 'drill-st-ballad-sync', 4, 78),
  ('harmonium', 'drill-st-chuck', 5, 82),
  ('harmonium', 'drill-st-dadra', 4, 78),
  ('harmonium', 'drill-st-dadra-chuck', 0, 65),
  ('harmonium', 'drill-st-down', 1, 65),
  ('harmonium', 'drill-st-downup', 3, 74),
  ('harmonium', 'drill-st-driving', 0, 65),
  ('harmonium', 'drill-st-driving16', 6, 86),
  ('harmonium', 'drill-st-folk', 0, 65),
  ('harmonium', 'drill-st-island', 0, 65),
  ('harmonium', 'drill-st-keherwa', 4, 78),
  ('harmonium', 'drill-st-sync-riff', 8, 93),
  ('harmonium', 'drill-st-waltz', 2, 70),
  ('harmonium', 'drill-st-waltz-chuck', 6, 86),
  ('harmonium', 'drill-tr-4chord', 0, 65),
  ('harmonium', 'drill-tr-c-am', 2, 70),
  ('harmonium', 'drill-tr-c-f', 2, 70),
  ('harmonium', 'drill-tr-c-g', 2, 70),
  ('harmonium', 'drill-tr-f-g', 0, 65),
  ('harmonium', 'drill-tr-indian-minor', 0, 65),
  ('harmonium', 'drill-tr-key-d', 5, 82),
  ('harmonium', 'drill-tr-key-g', 3, 74),
  ('harmonium', 'drill-tr-modulation', 8, 93),
  ('harmonium', 'drill-tr-split-bar', 4, 78),
  ('harmonium', 'drill-wu-barre-flow', 0, 65),
  ('harmonium', 'drill-wu-bb', 5, 82),
  ('harmonium', 'drill-wu-bm', 5, 82),
  ('harmonium', 'drill-wu-buzz', 0, 65),
  ('harmonium', 'drill-wu-spider', 0, 65),
  ('harmonium', 'mile-1', 1, 65),
  ('harmonium', 'mile-2', 2, 70),
  ('harmonium', 'mile-3', 3, 74),
  ('harmonium', 'mile-4', 4, 78),
  ('harmonium', 'mile-5', 5, 82),
  ('harmonium', 'mile-6', 6, 86),
  ('harmonium', 'mile-7', 7, 90),
  ('harmonium', 'mile-8', 8, 93),
  ('harmonium', 'mile-hindi-bonus', 0, 65),
  ('piano', 'drill-ch-am', 1, 65),
  ('piano', 'drill-ch-c', 1, 65),
  ('piano', 'drill-ch-d-a', 3, 74),
  ('piano', 'drill-ch-dm', 3, 74),
  ('piano', 'drill-ch-f', 1, 65),
  ('piano', 'drill-ch-g', 2, 70),
  ('piano', 'drill-ch-g7', 4, 78),
  ('piano', 'drill-ch-jazz-worship', 8, 93),
  ('piano', 'drill-ek-ear-triads', 6, 86),
  ('piano', 'drill-ek-maj-min', 0, 65),
  ('piano', 'drill-ek-nashville', 7, 90),
  ('piano', 'drill-ek-transpose', 6, 86),
  ('piano', 'drill-sc-arp', 5, 82),
  ('piano', 'drill-sc-arp6-master', 8, 93),
  ('piano', 'drill-sc-chord-melody', 7, 90),
  ('piano', 'drill-sc-cmaj', 1, 65),
  ('piano', 'drill-sc-melodic-fill', 7, 90),
  ('piano', 'drill-sc-pent', 3, 74),
  ('piano', 'drill-sc-travis', 6, 86),
  ('piano', 'drill-sc-waltz-riff', 7, 90),
  ('piano', 'drill-sr-rhythm-keys', 8, 93),
  ('piano', 'drill-sr-treble', 7, 90),
  ('piano', 'drill-st-ballad-sync', 4, 78),
  ('piano', 'drill-st-chuck', 5, 82),
  ('piano', 'drill-st-dadra', 4, 78),
  ('piano', 'drill-st-dadra-chuck', 0, 65),
  ('piano', 'drill-st-down', 1, 65),
  ('piano', 'drill-st-downup', 3, 74),
  ('piano', 'drill-st-driving', 0, 65),
  ('piano', 'drill-st-driving16', 6, 86),
  ('piano', 'drill-st-folk', 0, 65),
  ('piano', 'drill-st-island', 0, 65),
  ('piano', 'drill-st-keherwa', 4, 78),
  ('piano', 'drill-st-sync-riff', 8, 93),
  ('piano', 'drill-st-waltz', 2, 70),
  ('piano', 'drill-st-waltz-chuck', 6, 86),
  ('piano', 'drill-tr-4chord', 0, 65),
  ('piano', 'drill-tr-c-am', 2, 70),
  ('piano', 'drill-tr-c-f', 2, 70),
  ('piano', 'drill-tr-c-g', 2, 70),
  ('piano', 'drill-tr-f-g', 0, 65),
  ('piano', 'drill-tr-indian-minor', 0, 65),
  ('piano', 'drill-tr-key-d', 5, 82),
  ('piano', 'drill-tr-key-g', 3, 74),
  ('piano', 'drill-tr-modulation', 8, 93),
  ('piano', 'drill-tr-split-bar', 4, 78),
  ('piano', 'drill-wu-barre-flow', 0, 65),
  ('piano', 'drill-wu-bb', 5, 82),
  ('piano', 'drill-wu-bm', 5, 82),
  ('piano', 'drill-wu-buzz', 0, 65),
  ('piano', 'drill-wu-spider', 0, 65),
  ('piano', 'mile-1', 1, 65),
  ('piano', 'mile-2', 2, 70),
  ('piano', 'mile-3', 3, 74),
  ('piano', 'mile-4', 4, 78),
  ('piano', 'mile-5', 5, 82),
  ('piano', 'mile-6', 6, 86),
  ('piano', 'mile-7', 7, 90),
  ('piano', 'mile-8', 8, 93),
  ('piano', 'mile-hindi-bonus', 0, 65)
on conflict (instrument, drill_id) do update
  set canonical_unit_num = excluded.canonical_unit_num,
      min_pass_score = excluded.min_pass_score;

-- =============================================================================
-- 2. ACHIEVEMENT EVENT INBOX (public.achievement_event_inbox)
-- =============================================================================
create table if not exists public.achievement_event_inbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  client_event_id text not null check (length(btrim(client_event_id)) between 4 and 128),
  instrument text not null check (instrument in ('ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium')),
  event_type text not null check (event_type in (
    'drill_complete',
    'song_complete',
    'assessment_attempt',
    'plan_block_complete',
    'unit_complete',
    'm3_independent_demo',
    'm3_mastery_confirmed',
    'm3_retention_confirmed'
  )),
  schema_version int not null default 1 check (schema_version >= 1),
  source_ref text not null check (length(btrim(source_ref)) between 1 and 180),
  local_date date not null,
  client_occurred_at timestamptz not null,
  server_received_at timestamptz not null default now(),
  provenance text not null default 'client_reported' check (provenance in ('client_reported', 'guest_import')),
  validation_status text not null default 'accepted' check (validation_status in ('accepted', 'rejected')),
  corroboration_status text not null default 'client_reported_only' check (corroboration_status in ('corroborated', 'client_reported_only')),
  corroboration_ref jsonb not null default '{}'::jsonb check (pg_column_size(corroboration_ref) <= 2048),
  payload_hash text not null,
  rejection_reason text,
  metadata jsonb not null default '{}'::jsonb check (pg_column_size(metadata) <= 4096),
  unique (user_id, client_event_id)
);

alter table public.achievement_event_inbox add column if not exists corroboration_status text not null default 'client_reported_only';
alter table public.achievement_event_inbox add column if not exists corroboration_ref jsonb not null default '{}'::jsonb;
alter table public.achievement_event_inbox add column if not exists payload_hash text not null default '';

create index if not exists idx_ach_inbox_user_received
  on public.achievement_event_inbox(user_id, server_received_at desc);
create index if not exists idx_ach_inbox_user_local_date
  on public.achievement_event_inbox(user_id, local_date desc);
create index if not exists idx_ach_inbox_user_occurred
  on public.achievement_event_inbox(user_id, client_occurred_at);

-- =============================================================================
-- 3. AUTHORITATIVE ACHIEVEMENT LEDGER (public.achievement_ledger)
-- =============================================================================
create table if not exists public.achievement_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  scope_key text not null check (length(btrim(scope_key)) between 1 and 240),
  instrument text check (instrument is null or instrument in ('ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium')),
  achievement_id text not null check (length(btrim(achievement_id)) between 1 and 80),
  definition_version text not null check (definition_version ~ '^\d+\.\d+\.\d+$'),
  family text not null check (family in ('improvement', 'personal_best', 'musical_milestone', 'practice_consistency')),
  trust_class text not null check (trust_class in ('client_reported', 'server_validated_activity', 'server_verified')),
  origin text not null default 'account' check (origin in ('account', 'guest_local')),
  status text not null default 'active' check (status in ('active', 'superseded', 'reversed')),
  awarded_at timestamptz not null default now(),
  evidence_refs jsonb not null default '[]'::jsonb check (pg_column_size(evidence_refs) <= 4096),
  corroboration_ref jsonb not null default '{}'::jsonb check (pg_column_size(corroboration_ref) <= 2048),
  display_payload jsonb not null default '{}'::jsonb check (pg_column_size(display_payload) <= 4096),
  unique (user_id, scope_key, achievement_id, definition_version)
);

alter table public.achievement_ledger add column if not exists corroboration_ref jsonb not null default '{}'::jsonb;

create index if not exists idx_ach_ledger_user_status
  on public.achievement_ledger(user_id, status, awarded_at desc);

-- =============================================================================
-- 4. QUALIFYING PRACTICE DAY FACTS (public.achievement_day_facts)
--    P1-A + P1-B: Only corroborated real-time non-guest events with an
--    authoritative account timezone; unique `corroborated_source_key` prevents
--    reusing the same underlying persisted source update across multiple days.
-- =============================================================================
create table if not exists public.achievement_day_facts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  local_date date not null,
  qualifying_scope text not null default 'account' check (qualifying_scope in ('account', 'ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium')),
  first_event_id uuid references public.achievement_event_inbox(id) on delete set null,
  source_provenance text not null default 'client_reported' check (source_provenance in ('client_reported')),
  trust_class text not null default 'server_validated_activity' check (trust_class in ('server_validated_activity')),
  corroborated_source_key text,
  corroboration_ref jsonb not null default '{}'::jsonb check (pg_column_size(corroboration_ref) <= 2048),
  recorded_at timestamptz not null default now(),
  unique (user_id, local_date, qualifying_scope)
);

alter table public.achievement_day_facts add column if not exists trust_class text not null default 'server_validated_activity';
alter table public.achievement_day_facts add column if not exists corroboration_ref jsonb not null default '{}'::jsonb;
alter table public.achievement_day_facts add column if not exists corroborated_source_key text;

create unique index if not exists idx_ach_day_facts_unique_source_reuse
  on public.achievement_day_facts(user_id, qualifying_scope, corroborated_source_key)
  where corroborated_source_key is not null;

create index if not exists idx_ach_day_facts_user_scope_date
  on public.achievement_day_facts(user_id, qualifying_scope, local_date desc);

-- =============================================================================
-- 5. SERVER-CONTROLLED MULTI-BATCH GUEST IMPORTS (P1-C & P2-A / R12-03)
-- =============================================================================
create table if not exists public.achievement_guest_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  import_id text not null check (length(btrim(import_id)) between 4 and 128),
  batch_total int not null default 1 check (batch_total >= 1),
  completed_batches int not null default 0 check (completed_batches >= 0),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  award_count int not null default 0 check (award_count >= 0),
  imported_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (user_id, import_id)
);

alter table public.achievement_guest_imports add column if not exists batch_total int not null default 1;
alter table public.achievement_guest_imports add column if not exists completed_batches int not null default 0;
alter table public.achievement_guest_imports add column if not exists status text not null default 'in_progress';
alter table public.achievement_guest_imports add column if not exists completed_at timestamptz;

create table if not exists public.achievement_guest_import_batches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  import_id text not null check (length(btrim(import_id)) between 4 and 128),
  batch_index int not null check (batch_index >= 0),
  batch_total int not null check (batch_total >= 1),
  award_count int not null default 0 check (award_count >= 0),
  imported_count int not null default 0 check (imported_count >= 0),
  payload_hash text not null default '',
  processed_at timestamptz not null default now(),
  unique (user_id, import_id, batch_index)
);
alter table public.achievement_guest_import_batches add column if not exists payload_hash text not null default '';

create index if not exists idx_ach_guest_imports_user
  on public.achievement_guest_imports(user_id, imported_at desc);

-- =============================================================================
-- 6. ROW LEVEL SECURITY & STRICT LEAST-PRIVILEGE GRANTS
--    Ordinary authenticated users get SELECT on own rows ONLY.
--    ZERO direct INSERT, UPDATE, or DELETE grants for anon or authenticated.
-- =============================================================================
alter table public.account_achievement_preferences enable row level security;
alter table public.achievement_drill_thresholds enable row level security;
alter table public.achievement_event_inbox enable row level security;
alter table public.achievement_ledger enable row level security;
alter table public.achievement_day_facts enable row level security;
alter table public.achievement_guest_imports enable row level security;
alter table public.achievement_guest_import_batches enable row level security;

drop policy if exists "Users read own achievement preferences" on public.account_achievement_preferences;
drop policy if exists "Admins read all achievement preferences" on public.account_achievement_preferences;
create policy "Users read own achievement preferences" on public.account_achievement_preferences
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Admins read all achievement preferences" on public.account_achievement_preferences
  for select to authenticated using ((select public.is_admin()));

drop policy if exists "Authenticated read canonical drill thresholds" on public.achievement_drill_thresholds;
create policy "Authenticated read canonical drill thresholds" on public.achievement_drill_thresholds
  for select to authenticated using (true);

drop policy if exists "Users read own achievement inbox" on public.achievement_event_inbox;
drop policy if exists "Admins read all achievement inbox" on public.achievement_event_inbox;
create policy "Users read own achievement inbox" on public.achievement_event_inbox
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Admins read all achievement inbox" on public.achievement_event_inbox
  for select to authenticated using ((select public.is_admin()));

drop policy if exists "Users read own achievement ledger" on public.achievement_ledger;
drop policy if exists "Admins read all achievement ledger" on public.achievement_ledger;
create policy "Users read own achievement ledger" on public.achievement_ledger
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Admins read all achievement ledger" on public.achievement_ledger
  for select to authenticated using ((select public.is_admin()));

drop policy if exists "Users read own achievement day facts" on public.achievement_day_facts;
drop policy if exists "Admins read all achievement day facts" on public.achievement_day_facts;
create policy "Users read own achievement day facts" on public.achievement_day_facts
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Admins read all achievement day facts" on public.achievement_day_facts
  for select to authenticated using ((select public.is_admin()));

drop policy if exists "Users read own guest achievement imports" on public.achievement_guest_imports;
drop policy if exists "Admins read all guest achievement imports" on public.achievement_guest_imports;
create policy "Users read own guest achievement imports" on public.achievement_guest_imports
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Admins read all guest achievement imports" on public.achievement_guest_imports
  for select to authenticated using ((select public.is_admin()));

drop policy if exists "Users read own guest achievement import batches" on public.achievement_guest_import_batches;
drop policy if exists "Admins read all guest achievement import batches" on public.achievement_guest_import_batches;
create policy "Users read own guest achievement import batches" on public.achievement_guest_import_batches
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Admins read all guest achievement import batches" on public.achievement_guest_import_batches
  for select to authenticated using ((select public.is_admin()));

revoke all on table public.account_achievement_preferences from public, anon, authenticated;
revoke all on table public.achievement_drill_thresholds from public, anon, authenticated;
revoke all on table public.achievement_event_inbox from public, anon, authenticated;
revoke all on table public.achievement_ledger from public, anon, authenticated;
revoke all on table public.achievement_day_facts from public, anon, authenticated;
revoke all on table public.achievement_guest_imports from public, anon, authenticated;
revoke all on table public.achievement_guest_import_batches from public, anon, authenticated;

grant select on table public.account_achievement_preferences to authenticated;
grant select on table public.achievement_drill_thresholds to authenticated;
grant select on table public.achievement_event_inbox to authenticated;
grant select on table public.achievement_ledger to authenticated;
grant select on table public.achievement_day_facts to authenticated;
grant select on table public.achievement_guest_imports to authenticated;
grant select on table public.achievement_guest_import_batches to authenticated;

grant all on table
  public.account_achievement_preferences,
  public.achievement_drill_thresholds,
  public.achievement_event_inbox,
  public.achievement_ledger,
  public.achievement_day_facts,
  public.achievement_guest_imports,
  public.achievement_guest_import_batches
to service_role;

-- =============================================================================
-- 7. ACCOUNT TIMEZONE RPC (P1-B / R12-02):
--    Validates IANA timezone against `pg_timezone_names` and enforces a 24-hour
--    cooldown on timezone changes to prevent timezone-hopping streak abuse.
-- =============================================================================
create or replace function public.set_account_achievement_timezone(p_iana_timezone text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_tz text;
  v_existing record;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'UNAUTHENTICATED: authenticated session required' using errcode = '42501';
  end if;

  v_tz := nullif(btrim(coalesce(p_iana_timezone, '')), '');
  if v_tz is null or not exists (select 1 from pg_catalog.pg_timezone_names where name = v_tz) then
    raise exception 'VALIDATION_FAILED: invalid IANA timezone' using errcode = '22023';
  end if;

  select iana_timezone, timezone_updated_at into v_existing
  from public.account_achievement_preferences
  where user_id = v_uid;

  if v_existing.iana_timezone is not null then
    if v_existing.iana_timezone = v_tz then
      return jsonb_build_object('ok', true, 'iana_timezone', v_tz, 'unchanged', true);
    end if;
    if v_existing.timezone_updated_at > (now() - interval '24 hours') then
      raise exception 'RATE_LIMIT_EXCEEDED: account timezone may only change once every 24 hours' using errcode = 'P0001';
    end if;
    update public.account_achievement_preferences
      set iana_timezone = v_tz, timezone_updated_at = now(), updated_at = now()
      where user_id = v_uid;
  else
    insert into public.account_achievement_preferences (user_id, iana_timezone, timezone_updated_at, updated_at)
    values (v_uid, v_tz, now(), now());
  end if;

  return jsonb_build_object('ok', true, 'iana_timezone', v_tz, 'unchanged', false);
end;
$$;

revoke all on function public.set_account_achievement_timezone(text) from public, anon;
grant execute on function public.set_account_achievement_timezone(text) to authenticated, service_role;

-- =============================================================================
-- 8. INTERNAL VALIDATION HELPER (P1-C & P2-B / R12-04):
--    Owner-scoped existence + instrument checks for ALL DB-backed evidence refs
--    (`event`, `scorecard`, `song`); rejects orphan/cross-account/wrong-instrument.
--    Explicitly classifies local-only refs (`attempt`, `plan_block`, `unit_lesson`,
--    `local_date`, `guest_import`) as non-authoritative client-reported references.
-- =============================================================================
create or replace function public.m5_validate_achievement_item(p_uid uuid, p_item jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scope_key text;
  v_instrument text;
  v_ach_id text;
  v_def_ver text;
  v_family text;
  v_expected_family text;
  v_requires_inst boolean;
  v_evidence_refs jsonb;
  v_display_payload jsonb;
  v_ref jsonb;
  v_ref_key text;
  v_ref_type text;
  v_ref_id text;
  v_ref_inst text;
  v_effective_inst text;
  v_exists boolean;
begin
  if p_item is null or jsonb_typeof(p_item) <> 'object' then
    raise exception 'VALIDATION_FAILED: award item must be an object' using errcode = '22023';
  end if;
  if (p_item ? 'user_id') and nullif(btrim(p_item->>'user_id'), '') is not null and (p_item->>'user_id') <> p_uid::text then
    raise exception 'FORBIDDEN_USER_MISMATCH: cannot sync awards for another user' using errcode = '42501';
  end if;
  if coalesce(p_item->>'trust_class', '') in ('server_verified', 'server_validated_activity') then
    raise exception 'VALIDATION_FAILED: client sync cannot set server trust classes' using errcode = '22023';
  end if;

  v_scope_key := nullif(btrim(coalesce(p_item->>'scope_key', '')), '');
  v_instrument := nullif(lower(btrim(coalesce(p_item->>'instrument', ''))), '');
  v_ach_id := nullif(btrim(coalesce(p_item->>'achievement_id', '')), '');
  v_def_ver := nullif(btrim(coalesce(p_item->>'definition_version', '1.0.0')), '');
  v_family := lower(nullif(btrim(coalesce(p_item->>'family', '')), ''));
  v_evidence_refs := p_item->'evidence_refs';
  v_display_payload := coalesce(p_item->'display_payload', '{}'::jsonb);

  case v_ach_id
    when 'clear_improvement' then v_expected_family := 'improvement'; v_requires_inst := true;
    when 'personal_best_score', 'personal_best_tempo', 'personal_best_song' then v_expected_family := 'personal_best'; v_requires_inst := true;
    when 'first_independent_demo', 'repeated_independent_demo', 'mastery_confirmed', 'skill_retained', 'plan_block_completed', 'unit_completed' then v_expected_family := 'musical_milestone'; v_requires_inst := true;
    when 'streak_3_days', 'streak_7_days', 'streak_14_days', 'total_days_3', 'total_days_7', 'total_days_14' then v_expected_family := 'practice_consistency'; v_requires_inst := false;
    else raise exception 'VALIDATION_FAILED: unsupported achievement_id' using errcode = '22023';
  end case;

  if v_family <> v_expected_family then
    raise exception 'VALIDATION_FAILED: achievement_id % requires family %, got %', v_ach_id, v_expected_family, coalesce(v_family, 'null') using errcode = '22023';
  end if;
  if v_def_ver !~ '^\d+\.\d+\.\d+$' then
    raise exception 'VALIDATION_FAILED: invalid definition_version' using errcode = '22023';
  end if;
  if v_scope_key is null or length(v_scope_key) > 240 then
    raise exception 'VALIDATION_FAILED: invalid scope_key' using errcode = '22023';
  end if;

  if v_requires_inst then
    if v_instrument is null or v_instrument not in ('ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium') then
      raise exception 'VALIDATION_FAILED: instrument-scoped achievement requires valid instrument' using errcode = '22023';
    end if;
    if left(v_scope_key, length('inst:' || v_instrument || ':')) <> ('inst:' || v_instrument || ':') then
      raise exception 'VALIDATION_FAILED: scope_key must match instrument scope prefix' using errcode = '22023';
    end if;
  else
    if v_instrument is not null then
      raise exception 'VALIDATION_FAILED: account-scoped consistency achievement must have null instrument' using errcode = '22023';
    end if;
    if v_scope_key <> 'account' then
      raise exception 'VALIDATION_FAILED: account-scoped consistency achievement must use scope_key=account' using errcode = '22023';
    end if;
  end if;

  if jsonb_typeof(v_display_payload) <> 'object' or pg_column_size(v_display_payload) > 4096 then
    raise exception 'VALIDATION_FAILED: invalid or oversized display_payload' using errcode = '22023';
  end if;
  if v_evidence_refs is null or jsonb_typeof(v_evidence_refs) <> 'array' then
    raise exception 'VALIDATION_FAILED: evidence_refs must be a JSON array' using errcode = '22023';
  end if;
  if jsonb_array_length(v_evidence_refs) < 1 or jsonb_array_length(v_evidence_refs) > 20 then
    raise exception 'VALIDATION_FAILED: evidence_refs must contain between 1 and 20 items' using errcode = '22023';
  end if;
  if pg_column_size(v_evidence_refs) > 4096 then
    raise exception 'VALIDATION_FAILED: oversized evidence_refs' using errcode = '22023';
  end if;

  for v_ref in select * from jsonb_array_elements(v_evidence_refs) loop
    if jsonb_typeof(v_ref) <> 'object' then
      raise exception 'VALIDATION_FAILED: each evidence_ref must be a typed JSON object' using errcode = '22023';
    end if;
    for v_ref_key in select jsonb_object_keys(v_ref) loop
      if v_ref_key not in ('ref_type', 'ref_id', 'instrument') then
        raise exception 'VALIDATION_FAILED: unknown key % in evidence_ref', v_ref_key using errcode = '22023';
      end if;
    end loop;

    v_ref_type := nullif(lower(btrim(coalesce(v_ref->>'ref_type', ''))), '');
    v_ref_id := nullif(btrim(coalesce(v_ref->>'ref_id', '')), '');
    v_ref_inst := nullif(lower(btrim(coalesce(v_ref->>'instrument', ''))), '');

    if v_ref_type not in ('attempt', 'event', 'scorecard', 'song', 'plan_block', 'unit_lesson', 'local_date', 'guest_import') then
      raise exception 'VALIDATION_FAILED: unsupported evidence ref_type' using errcode = '22023';
    end if;
    if v_ref_id is null or length(v_ref_id) > 128 or v_ref_id !~ '^[A-Za-z0-9_:\-\.]+$' then
      raise exception 'VALIDATION_FAILED: malformed evidence ref_id' using errcode = '22023';
    end if;
    if v_ref_inst is not null then
      if v_ref_inst not in ('ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium') then
        raise exception 'VALIDATION_FAILED: invalid evidence_ref instrument' using errcode = '22023';
      end if;
      if v_instrument is not null and v_ref_inst <> v_instrument then
        raise exception 'VALIDATION_FAILED: evidence_ref instrument mismatch' using errcode = '22023';
      end if;
    end if;

    v_effective_inst := coalesce(v_instrument, v_ref_inst);

    -- P2-B (R12-04): Strictly owner-scoped existence + instrument checks for ALL DB-backed ref types
    if v_ref_type = 'event' then
      select exists (
        select 1 from public.achievement_event_inbox
        where user_id = p_uid
          and client_event_id = v_ref_id
          and (v_effective_inst is null or instrument = v_effective_inst)
      ) into v_exists;
      if not v_exists then
        raise exception 'VALIDATION_FAILED: event evidence_ref not found for owner/instrument' using errcode = '42501';
      end if;
    elsif v_ref_type = 'scorecard' then
      if v_effective_inst is null then
        raise exception 'VALIDATION_FAILED: scorecard evidence_ref requires instrument' using errcode = '22023';
      end if;
      select exists (
        select 1 from public.drill_scorecards
        where user_id = p_uid
          and instrument = v_effective_inst
          and drill_id = v_ref_id
      ) into v_exists;
      if not v_exists then
        raise exception 'VALIDATION_FAILED: scorecard evidence_ref not found for owner/instrument' using errcode = '42501';
      end if;
    elsif v_ref_type = 'song' then
      if v_effective_inst is null then
        raise exception 'VALIDATION_FAILED: song evidence_ref requires instrument' using errcode = '22023';
      end if;
      select exists (
        select 1 from public.song_progress
        where user_id = p_uid
          and instrument = v_effective_inst
          and song_norm_key = v_ref_id
      ) into v_exists;
      if not v_exists then
        raise exception 'VALIDATION_FAILED: song evidence_ref not found for owner/instrument' using errcode = '42501';
      end if;
    end if;
    -- Local-only client-reported ref types (`attempt`, `plan_block`, `unit_lesson`, `local_date`, `guest_import`)
    -- are structurally validated above and explicitly remain non-authoritative client-reported references.
  end loop;

  return jsonb_build_object(
    'scope_key', v_scope_key,
    'instrument', v_instrument,
    'achievement_id', v_ach_id,
    'definition_version', v_def_ver,
    'family', v_family,
    'evidence_refs', v_evidence_refs,
    'display_payload', v_display_payload
  );
end;
$$;

revoke all on function public.m5_validate_achievement_item(uuid, jsonb) from public, anon, authenticated;

-- =============================================================================
-- 9. ATOMIC, CONCURRENCY-SAFE, QUALIFYING-COMPLETION & TIMEZONE-VALIDATED RPC:
--    public.submit_achievement_event(p_payload jsonb)
--    Fixes P1-A (meaningful qualifying completion predicates) and P1-B
--    (authoritative account IANA timezone + fail-closed + anti-evidence-reuse).
-- =============================================================================
create or replace function public.submit_achievement_event(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_client_event_id text;
  v_instrument text;
  v_event_type text;
  v_schema_version int;
  v_source_ref text;
  v_local_date date;
  v_derived_local_date date;
  v_account_tz text;
  v_tz_authoritative boolean := false;
  v_occurred_at timestamptz;
  v_provenance text;
  v_metadata jsonb;
  v_payload_hash text;
  v_recent_count int;
  v_event_id uuid;
  v_existing record;
  v_is_realtime_window boolean := false;
  v_corroborated boolean := false;
  v_corroboration_ref jsonb := '{}'::jsonb;
  v_corroborated_source_key text := null;
  v_timestamp_reused boolean := false;
  v_award_trust text := 'client_reported';
  v_award_origin text := 'account';
  v_block_key text;
  v_expected_drill_id text;
  v_persisted_expected text;
  v_expected_song_norm_key text;
  v_plan_confirmed boolean := false;
  v_scorecard_id uuid;
  v_scorecard_updated_at timestamptz;
  v_canonical_unit_num int;
  v_canonical_pass_score int;
  v_song_row_id uuid;
  v_song_updated_at timestamptz;
  v_inst_state_id uuid;
  v_total_days_val int := 0;
  v_streak_val int := 0;
  v_threshold int;
  v_awarded jsonb := '[]'::jsonb;
  v_inserted_id uuid;
  v_day_fact_id uuid;
  v_day_fact_created boolean := false;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'UNAUTHENTICATED: authenticated session required' using errcode = '42501';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'VALIDATION_FAILED: payload must be a JSON object' using errcode = '22023';
  end if;
  if (p_payload ? 'user_id') and nullif(btrim(p_payload->>'user_id'), '') is not null and (p_payload->>'user_id') <> v_uid::text then
    raise exception 'FORBIDDEN_USER_MISMATCH: client cannot submit events for another user' using errcode = '42501';
  end if;
  if coalesce(p_payload->>'trust_class', '') in ('server_verified', 'server_validated_activity')
     or coalesce(p_payload->>'verification_status', '') = 'server_verified'
     or coalesce(p_payload->'metadata'->>'trust_class', '') in ('server_verified', 'server_validated_activity')
     or coalesce(p_payload->'metadata'->>'verification_status', '') = 'server_verified' then
    raise exception 'VALIDATION_FAILED: client cannot set server trust or server_verified' using errcode = '22023';
  end if;
  if pg_column_size(p_payload) > 4096 then
    raise exception 'VALIDATION_FAILED: payload exceeds 4096-byte limit' using errcode = '22023';
  end if;

  v_client_event_id := nullif(btrim(coalesce(p_payload->>'client_event_id', '')), '');
  v_instrument := lower(nullif(btrim(coalesce(p_payload->>'instrument', '')), ''));
  v_event_type := lower(nullif(btrim(coalesce(p_payload->>'event_type', '')), ''));
  v_schema_version := coalesce((p_payload->>'schema_version')::int, 1);
  v_source_ref := nullif(btrim(coalesce(p_payload->>'source_ref', '')), '');
  v_provenance := lower(coalesce(nullif(btrim(p_payload->>'provenance'), ''), 'client_reported'));
  v_metadata := coalesce(p_payload->'metadata', '{}'::jsonb);

  if v_client_event_id is null or length(v_client_event_id) < 4 or length(v_client_event_id) > 128 then
    raise exception 'VALIDATION_FAILED: invalid client_event_id' using errcode = '22023';
  end if;
  if v_instrument not in ('ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium') then
    raise exception 'VALIDATION_FAILED: unsupported instrument' using errcode = '22023';
  end if;
  if v_event_type not in (
    'drill_complete', 'song_complete', 'assessment_attempt', 'plan_block_complete',
    'unit_complete', 'm3_independent_demo', 'm3_mastery_confirmed', 'm3_retention_confirmed'
  ) then
    raise exception 'VALIDATION_FAILED: disallowed or non-qualifying event_type' using errcode = '22023';
  end if;
  if v_source_ref is null or length(v_source_ref) > 180 then
    raise exception 'VALIDATION_FAILED: invalid source_ref' using errcode = '22023';
  end if;
  if v_provenance not in ('client_reported', 'guest_import') then
    raise exception 'VALIDATION_FAILED: invalid provenance' using errcode = '22023';
  end if;
  if jsonb_typeof(v_metadata) <> 'object' or pg_column_size(v_metadata) > 4096 then
    raise exception 'VALIDATION_FAILED: invalid or oversized metadata' using errcode = '22023';
  end if;

  begin
    v_occurred_at := (p_payload->>'client_occurred_at')::timestamptz;
    v_local_date := (p_payload->>'local_date')::date;
  exception when others then
    raise exception 'VALIDATION_FAILED: invalid timestamp or local_date' using errcode = '22023';
  end;

  if v_occurred_at is null or v_local_date is null then
    raise exception 'VALIDATION_FAILED: missing client_occurred_at or local_date' using errcode = '22023';
  end if;
  if v_occurred_at > (now() + interval '15 minutes') then
    raise exception 'VALIDATION_FAILED: future timestamp exceeds 15-minute clock skew allowance' using errcode = '22023';
  end if;
  if v_provenance <> 'guest_import' and v_occurred_at < (now() - interval '30 days') then
    raise exception 'VALIDATION_FAILED: backdated timestamp exceeds 30-day offline grace window' using errcode = '22023';
  end if;
  if v_provenance = 'guest_import' and v_occurred_at < (now() - interval '365 days') then
    raise exception 'VALIDATION_FAILED: guest_import timestamp exceeds 365-day bound' using errcode = '22023';
  end if;

  -- P1-B (R12-02): Look up authoritative account IANA timezone (fail closed if absent!)
  select iana_timezone into v_account_tz
  from public.account_achievement_preferences
  where user_id = v_uid;

  if v_account_tz is not null and exists (select 1 from pg_catalog.pg_timezone_names where name = v_account_tz) then
    v_tz_authoritative := true;
    v_derived_local_date := (v_occurred_at at time zone v_account_tz)::date;
    if v_local_date <> v_derived_local_date then
      raise exception 'VALIDATION_FAILED: local_date conflicts with authoritative account timezone % (expected %)', v_account_tz, v_derived_local_date::text using errcode = '22023';
    end if;
  else
    v_tz_authoritative := false;
    if abs(v_local_date - (v_occurred_at at time zone 'UTC')::date) > 1 then
      raise exception 'VALIDATION_FAILED: local_date inconsistent with client_occurred_at' using errcode = '22023';
    end if;
  end if;

  v_payload_hash := md5(
    jsonb_build_object(
      'instrument', v_instrument,
      'event_type', v_event_type,
      'schema_version', v_schema_version,
      'source_ref', v_source_ref,
      'local_date', v_local_date::text,
      'client_occurred_at', to_char(v_occurred_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'provenance', v_provenance,
      'metadata', v_metadata
    )::text
  );

  select id, payload_hash, corroboration_status into v_existing
  from public.achievement_event_inbox
  where user_id = v_uid and client_event_id = v_client_event_id;

  if v_existing.id is not null then
    if v_existing.payload_hash = v_payload_hash then
      return jsonb_build_object(
        'ok', true, 'idempotent_replay', true, 'conflict', false,
        'event_id', v_existing.id, 'corroboration_status', v_existing.corroboration_status, 'awarded', '[]'::jsonb
      );
    else
      return jsonb_build_object(
        'ok', false, 'permanent', true, 'conflict', true,
        'code', 'EVENT_ID_PAYLOAD_CONFLICT', 'event_id', v_existing.id,
        'error', 'client_event_id already exists with a materially different payload'
      );
    end if;
  end if;

  select count(*) into v_recent_count
  from public.achievement_event_inbox
  where user_id = v_uid and server_received_at >= (now() - interval '1 minute');
  if v_recent_count >= 30 then
    raise exception 'RATE_LIMIT_EXCEEDED: maximum 30 achievement events per minute' using errcode = 'P0001';
  end if;

  -- Check anti-timestamp-reuse before corroboration (P1-B)
  select exists (
    select 1 from public.achievement_event_inbox
    where user_id = v_uid
      and client_occurred_at = v_occurred_at
      and corroboration_status = 'corroborated'
  ) into v_timestamp_reused;

  -- P1-A (R12-01): Meaningful qualifying completion corroboration (NEVER mere row existence)
  v_is_realtime_window := (
    v_tz_authoritative
    and v_provenance <> 'guest_import'
    and v_occurred_at >= (now() - interval '24 hours')
  );

  if v_is_realtime_window and not v_timestamp_reused then
    if v_event_type = 'plan_block_complete' then
      v_block_key := coalesce(nullif(btrim(v_metadata->>'blockKey'), ''), v_source_ref);
      v_expected_drill_id := nullif(btrim(coalesce(v_metadata->>'expectedDrillId', '')), '');

      select
        id,
        nullif(btrim(coalesce(learning_state->'dailyPlanExpected'->(v_local_date::text)->>v_block_key, '')), '')
      into v_inst_state_id, v_persisted_expected
      from public.instrument_learning_states
      where user_id = v_uid
        and instrument = v_instrument
        and coalesce((learning_state->'dailyPlans'->(v_local_date::text)->>v_block_key)::boolean, false) = true
        and updated_at >= (now() - interval '24 hours')
      limit 1;

      if v_inst_state_id is not null then
        if v_expected_drill_id is not null and left(v_expected_drill_id, 5) = 'song:' then
          v_expected_song_norm_key := nullif(btrim(substr(v_expected_drill_id, 6)), '');
          if v_persisted_expected is not null
             and v_persisted_expected = v_expected_drill_id
             and v_expected_song_norm_key is not null then
            select id, updated_at into v_song_row_id, v_song_updated_at
            from public.song_progress
            where user_id = v_uid
              and instrument = v_instrument
              and song_norm_key = v_expected_song_norm_key
              and coalesce(stars, 0) >= 2
              and coalesce(loops_completed, 0) >= 1
              and coalesce(best_listen_score, 0) >= 65
              and updated_at >= (now() - interval '24 hours')
            limit 1;
            v_plan_confirmed := (v_song_row_id is not null);
            if v_plan_confirmed then
              v_corroborated_source_key := format('song:%s:%s', v_song_row_id::text, to_char(v_song_updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
            end if;
          end if;
        elsif v_expected_drill_id is not null then
          -- P1-A (v1.4): Exact non-NULL persisted expected-task identity required (no NULL wildcard)
          -- plus server-authoritative canonical drill threshold validation.
          if v_persisted_expected is not null
             and v_persisted_expected = v_expected_drill_id then
            select ds.id, ds.updated_at, dt.canonical_unit_num, dt.min_pass_score
            into v_scorecard_id, v_scorecard_updated_at, v_canonical_unit_num, v_canonical_pass_score
            from public.drill_scorecards ds
            join public.achievement_drill_thresholds dt
              on dt.instrument = ds.instrument
             and dt.drill_id = ds.drill_id
            where ds.user_id = v_uid
              and ds.instrument = v_instrument
              and ds.drill_id = v_expected_drill_id
              and coalesce(ds.attempt_count, 0) >= 1
              and coalesce(ds.passed, false) = true
              and ds.passed_at is not null
              and coalesce(ds.best_score, 0) >= dt.min_pass_score
              and ds.best_score between 1 and 100
              and ds.updated_at >= (now() - interval '24 hours')
            limit 1;
            v_plan_confirmed := (v_scorecard_id is not null);
            if v_plan_confirmed then
              v_corroborated_source_key := format('drill:%s:%s', v_scorecard_id::text, to_char(v_scorecard_updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
            end if;
          end if;
        end if;
      end if;

      if v_plan_confirmed then
        v_corroborated := true;
        v_corroboration_ref := jsonb_build_object(
          'method', 'persisted_m4_plan_and_qualifying_activity_corroboration',
          'instrument_learning_state_id', v_inst_state_id,
          'drill_scorecard_id', v_scorecard_id,
          'song_progress_id', v_song_row_id,
          'expected_song_norm_key', v_expected_song_norm_key,
          'account_timezone', v_account_tz,
          'verified_at', now()
        );
      end if;

    elsif v_event_type = 'drill_complete' then
      -- P1-A (v1.4): Derive pass against server-authoritative canonical drill thresholds.
      -- Unknown/non-canonical drill_ids and below-threshold or zero-score rows fail closed.
      select ds.id, ds.updated_at, dt.canonical_unit_num, dt.min_pass_score
      into v_scorecard_id, v_scorecard_updated_at, v_canonical_unit_num, v_canonical_pass_score
      from public.drill_scorecards ds
      join public.achievement_drill_thresholds dt
        on dt.instrument = ds.instrument
       and dt.drill_id = ds.drill_id
      where ds.user_id = v_uid
        and ds.instrument = v_instrument
        and ds.drill_id = v_source_ref
        and coalesce(ds.attempt_count, 0) >= 1
        and coalesce(ds.passed, false) = true
        and ds.passed_at is not null
        and coalesce(ds.best_score, 0) >= dt.min_pass_score
        and ds.best_score between 1 and 100
        and ds.updated_at >= (now() - interval '24 hours')
      limit 1;
      if v_scorecard_id is not null then
        v_corroborated := true;
        v_corroborated_source_key := format('drill:%s:%s', v_scorecard_id::text, to_char(v_scorecard_updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
        v_corroboration_ref := jsonb_build_object(
          'method', 'persisted_canonical_drill_threshold_corroboration',
          'drill_scorecard_id', v_scorecard_id,
          'canonical_unit_num', v_canonical_unit_num,
          'canonical_min_pass_score', v_canonical_pass_score,
          'account_timezone', v_account_tz,
          'verified_at', now()
        );
      end if;

    elsif v_event_type = 'song_complete' then
      select id, updated_at into v_song_row_id, v_song_updated_at
      from public.song_progress
      where user_id = v_uid
        and instrument = v_instrument
        and song_norm_key = v_source_ref
        and coalesce(stars, 0) >= 2
        and coalesce(loops_completed, 0) >= 1
        and coalesce(best_listen_score, 0) >= 65
        and updated_at >= (now() - interval '24 hours')
      limit 1;
      if v_song_row_id is not null then
        v_corroborated := true;
        v_corroborated_source_key := format('song:%s:%s', v_song_row_id::text, to_char(v_song_updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
        v_corroboration_ref := jsonb_build_object(
          'method', 'persisted_qualifying_song_progress_corroboration',
          'song_progress_id', v_song_row_id,
          'account_timezone', v_account_tz,
          'verified_at', now()
        );
      end if;
    end if;
  end if;

  v_award_trust := case when v_corroborated and v_tz_authoritative and v_provenance <> 'guest_import' then 'server_validated_activity' else 'client_reported' end;
  v_award_origin := case when v_provenance = 'guest_import' then 'guest_local' else 'account' end;

  insert into public.achievement_event_inbox (
    user_id, client_event_id, instrument, event_type, schema_version,
    source_ref, local_date, client_occurred_at, provenance, validation_status,
    corroboration_status, corroboration_ref, payload_hash, metadata
  )
  values (
    v_uid, v_client_event_id, v_instrument, v_event_type, v_schema_version,
    v_source_ref, v_local_date, v_occurred_at, v_provenance, 'accepted',
    case when v_corroborated then 'corroborated' else 'client_reported_only' end,
    v_corroboration_ref, v_payload_hash, v_metadata
  )
  on conflict (user_id, client_event_id) do nothing
  returning id into v_event_id;

  if v_event_id is null then
    select id, payload_hash, corroboration_status into v_existing
    from public.achievement_event_inbox
    where user_id = v_uid and client_event_id = v_client_event_id;

    if v_existing.payload_hash = v_payload_hash then
      return jsonb_build_object(
        'ok', true, 'idempotent_replay', true, 'conflict', false,
        'event_id', v_existing.id, 'corroboration_status', v_existing.corroboration_status, 'awarded', '[]'::jsonb
      );
    else
      return jsonb_build_object(
        'ok', false, 'permanent', true, 'conflict', true,
        'code', 'EVENT_ID_PAYLOAD_CONFLICT', 'event_id', v_existing.id,
        'error', 'client_event_id already exists with a materially different payload'
      );
    end if;
  end if;

  -- P1-A & P1-B: Create qualifying day facts ONLY when corroborated AND NOT guest_import
  -- AND an authoritative account IANA timezone exists AND source evidence was not already reused!
  if v_corroborated and v_provenance <> 'guest_import' and v_tz_authoritative then
    v_day_fact_id := null;
    insert into public.achievement_day_facts (
      user_id, local_date, qualifying_scope, first_event_id, source_provenance,
      trust_class, corroborated_source_key, corroboration_ref
    )
    values (
      v_uid, v_derived_local_date, 'account', v_event_id, 'client_reported',
      'server_validated_activity', v_corroborated_source_key, v_corroboration_ref
    )
    on conflict do nothing
    returning id into v_day_fact_id;

    v_day_fact_created := (v_day_fact_id is not null);

    insert into public.achievement_day_facts (
      user_id, local_date, qualifying_scope, first_event_id, source_provenance,
      trust_class, corroborated_source_key, corroboration_ref
    )
    values (
      v_uid, v_derived_local_date, v_instrument, v_event_id, 'client_reported',
      'server_validated_activity', v_corroborated_source_key, v_corroboration_ref
    )
    on conflict do nothing;
  end if;

  if v_event_type = 'plan_block_complete' then
    v_block_key := coalesce(nullif(btrim(v_metadata->>'blockKey'), ''), v_source_ref);
    v_inserted_id := null;
    insert into public.achievement_ledger (
      user_id, scope_key, instrument, achievement_id, definition_version,
      family, trust_class, origin, status, evidence_refs, corroboration_ref, display_payload
    )
    values (
      v_uid,
      format('inst:%s:plan:%s:%s', v_instrument, v_local_date::text, v_block_key),
      v_instrument, 'plan_block_completed', '1.0.0', 'musical_milestone',
      v_award_trust, v_award_origin, 'active',
      jsonb_build_array(jsonb_build_object('ref_type', 'event', 'ref_id', v_client_event_id, 'instrument', v_instrument)),
      v_corroboration_ref,
      jsonb_build_object(
        'title', 'Plan Block Completed',
        'localDate', v_local_date::text,
        'rationale', format('Completed personalised practice block "%s" on %s (%s).', v_block_key, v_instrument, v_local_date::text),
        'evidenceBasis', case when v_corroborated then 'Server-corroborated M4 persisted plan completion' else 'Client-reported M4 plan completion (not independently corroborated)' end
      )
    )
    on conflict (user_id, scope_key, achievement_id, definition_version) do nothing
    returning id into v_inserted_id;

    if v_inserted_id is not null then
      v_awarded := v_awarded || jsonb_build_array(jsonb_build_object('achievement_id', 'plan_block_completed', 'trust_class', v_award_trust));
    end if;
  end if;

  if v_corroborated and v_provenance <> 'guest_import' and v_tz_authoritative then
    select count(*) into v_total_days_val
    from public.achievement_day_facts
    where user_id = v_uid and qualifying_scope = 'account' and trust_class = 'server_validated_activity';

    with ordered_val as (
      select local_date, local_date - (row_number() over (order by local_date))::int as grp
      from public.achievement_day_facts
      where user_id = v_uid and qualifying_scope = 'account' and trust_class = 'server_validated_activity'
    )
    select coalesce(max(cnt), 0) into v_streak_val from (select count(*) as cnt from ordered_val group by grp) s;

    foreach v_threshold in array array[3, 7, 14] loop
      if v_total_days_val >= v_threshold then
        v_inserted_id := null;
        insert into public.achievement_ledger (
          user_id, scope_key, instrument, achievement_id, definition_version,
          family, trust_class, origin, status, evidence_refs, corroboration_ref, display_payload
        )
        values (
          v_uid, 'account', null, format('total_days_%s', v_threshold), '1.0.0',
          'practice_consistency', 'server_validated_activity', 'account', 'active',
          jsonb_build_array(jsonb_build_object('ref_type', 'event', 'ref_id', v_client_event_id)),
          jsonb_build_object('corroborated_days', v_total_days_val, 'threshold', v_threshold, 'account_timezone', v_account_tz),
          jsonb_build_object(
            'title', format('Practised %s Days', v_threshold),
            'localDate', v_derived_local_date::text,
            'rationale', format('Completed qualifying practice on %s distinct local calendar days.', v_threshold),
            'evidenceBasis', format('%s corroborated qualifying local calendar days', v_total_days_val)
          )
        )
        on conflict (user_id, scope_key, achievement_id, definition_version) do nothing
        returning id into v_inserted_id;

        if v_inserted_id is not null then
          v_awarded := v_awarded || jsonb_build_array(jsonb_build_object('achievement_id', format('total_days_%s', v_threshold), 'trust_class', 'server_validated_activity'));
        end if;
      end if;

      if v_streak_val >= v_threshold then
        v_inserted_id := null;
        insert into public.achievement_ledger (
          user_id, scope_key, instrument, achievement_id, definition_version,
          family, trust_class, origin, status, evidence_refs, corroboration_ref, display_payload
        )
        values (
          v_uid, 'account', null, format('streak_%s_days', v_threshold), '1.0.0',
          'practice_consistency', 'server_validated_activity', 'account', 'active',
          jsonb_build_array(jsonb_build_object('ref_type', 'event', 'ref_id', v_client_event_id)),
          jsonb_build_object('corroborated_streak', v_streak_val, 'threshold', v_threshold, 'account_timezone', v_account_tz),
          jsonb_build_object(
            'title', format('%s-Day Practice Streak', v_threshold),
            'localDate', v_derived_local_date::text,
            'rationale', format('Completed qualifying practice on %s consecutive local calendar days.', v_threshold),
            'evidenceBasis', format('%s consecutive corroborated qualifying local calendar days', v_streak_val)
          )
        )
        on conflict (user_id, scope_key, achievement_id, definition_version) do nothing
        returning id into v_inserted_id;

        if v_inserted_id is not null then
          v_awarded := v_awarded || jsonb_build_array(jsonb_build_object('achievement_id', format('streak_%s_days', v_threshold), 'trust_class', 'server_validated_activity'));
        end if;
      end if;
    end loop;
  end if;

  return jsonb_build_object(
    'ok', true,
    'idempotent_replay', false,
    'conflict', false,
    'event_id', v_event_id,
    'corroboration_status', case when v_corroborated then 'corroborated' else 'client_reported_only' end,
    'timezone_authoritative', v_tz_authoritative,
    'day_fact_created', v_day_fact_created,
    'corroborated_qualifying_days', v_total_days_val,
    'corroborated_best_streak', v_streak_val,
    'awarded', v_awarded
  );
end;
$$;

revoke all on function public.submit_achievement_event(jsonb) from public, anon;
grant execute on function public.submit_achievement_event(jsonb) to authenticated, service_role;

-- =============================================================================
-- 10. DURABLE CLIENT-REPORTED ACCOUNT LEDGER SYNC RPC
-- =============================================================================
create or replace function public.sync_client_reported_achievements(p_awards jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_item jsonb;
  v_valid jsonb;
  v_awarded_at timestamptz;
  v_inserted_count int := 0;
  v_updated_pb_count int := 0;
  v_skipped_count int := 0;
  v_row_id uuid;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'UNAUTHENTICATED: authenticated session required' using errcode = '42501';
  end if;
  if p_awards is null or jsonb_typeof(p_awards) <> 'array' then
    raise exception 'VALIDATION_FAILED: p_awards must be a JSON array' using errcode = '22023';
  end if;
  if jsonb_array_length(p_awards) > 50 then
    raise exception 'VALIDATION_FAILED: maximum 50 awards per sync batch' using errcode = '22023';
  end if;

  for v_item in select * from jsonb_array_elements(p_awards) loop
    if lower(coalesce(nullif(btrim(v_item->>'origin'), ''), 'account')) <> 'account' then
      raise exception 'VALIDATION_FAILED: guest-origin awards must use import_guest_achievements RPC' using errcode = '22023';
    end if;

    v_valid := public.m5_validate_achievement_item(v_uid, v_item);

    begin
      v_awarded_at := coalesce((v_item->>'awarded_at')::timestamptz, now());
    exception when others then
      v_awarded_at := now();
    end;
    if v_awarded_at > (now() + interval '15 minutes') then
      raise exception 'VALIDATION_FAILED: future awarded_at exceeds clock skew' using errcode = '22023';
    end if;

    v_row_id := null;
    if (v_valid->>'family') = 'personal_best' then
      insert into public.achievement_ledger (
        user_id, scope_key, instrument, achievement_id, definition_version,
        family, trust_class, origin, status, awarded_at, evidence_refs, corroboration_ref, display_payload
      )
      values (
        v_uid, v_valid->>'scope_key', v_valid->>'instrument', v_valid->>'achievement_id', v_valid->>'definition_version',
        v_valid->>'family', 'client_reported', 'account', 'active', v_awarded_at, v_valid->'evidence_refs', '{}'::jsonb, v_valid->'display_payload'
      )
      on conflict (user_id, scope_key, achievement_id, definition_version) do update
        set awarded_at = excluded.awarded_at,
            evidence_refs = excluded.evidence_refs,
            display_payload = excluded.display_payload,
            origin = 'account'
        where public.achievement_ledger.trust_class = 'client_reported'
          and coalesce((excluded.display_payload->'details'->>'value')::numeric, -1)
              > coalesce((public.achievement_ledger.display_payload->'details'->>'value')::numeric, -1)
      returning id into v_row_id;

      if v_row_id is not null then v_updated_pb_count := v_updated_pb_count + 1;
      else v_skipped_count := v_skipped_count + 1; end if;
    else
      insert into public.achievement_ledger (
        user_id, scope_key, instrument, achievement_id, definition_version,
        family, trust_class, origin, status, awarded_at, evidence_refs, corroboration_ref, display_payload
      )
      values (
        v_uid, v_valid->>'scope_key', v_valid->>'instrument', v_valid->>'achievement_id', v_valid->>'definition_version',
        v_valid->>'family', 'client_reported', 'account', 'active', v_awarded_at, v_valid->'evidence_refs', '{}'::jsonb, v_valid->'display_payload'
      )
      on conflict (user_id, scope_key, achievement_id, definition_version) do nothing
      returning id into v_row_id;

      if v_row_id is not null then v_inserted_count := v_inserted_count + 1;
      else v_skipped_count := v_skipped_count + 1; end if;
    end if;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'inserted', v_inserted_count,
    'updated_personal_bests', v_updated_pb_count,
    'skipped_existing', v_skipped_count
  );
end;
$$;

revoke all on function public.sync_client_reported_achievements(jsonb) from public, anon;
grant execute on function public.sync_client_reported_achievements(jsonb) to authenticated, service_role;

-- =============================================================================
-- 11. RESUMABLE MULTI-BATCH SERVER-CONTROLLED GUEST IMPORT RPC (P2-A / R12-03):
--     public.import_guest_achievements(p_import_id, p_awards, p_batch_index, p_batch_total)
--     Tracks parent import + per-batch idempotency; marks parent `completed`
--     ONLY when all batches 0 .. batch_total - 1 have been acknowledged.
-- =============================================================================
drop function if exists public.import_guest_achievements(text, jsonb);

create or replace function public.import_guest_achievements(
  p_import_id text,
  p_awards jsonb,
  p_batch_index int default 0,
  p_batch_total int default 1
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_import_id text;
  v_parent record;
  v_batch_hash text;
  v_existing_batch record;
  v_batch_row_id uuid;
  v_completed_batches int;
  v_all_indices_present boolean := false;
  v_item jsonb;
  v_valid jsonb;
  v_awarded_at timestamptz;
  v_imported_count int := 0;
  v_skipped_count int := 0;
  v_row_id uuid;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'UNAUTHENTICATED: authenticated session required' using errcode = '42501';
  end if;

  v_import_id := nullif(btrim(coalesce(p_import_id, '')), '');
  if v_import_id is null or length(v_import_id) < 4 or length(v_import_id) > 128 then
    raise exception 'VALIDATION_FAILED: invalid import_id' using errcode = '22023';
  end if;
  if p_batch_total is null or p_batch_total < 1 or p_batch_total > 100 then
    raise exception 'VALIDATION_FAILED: invalid batch_total (must be 1..100)' using errcode = '22023';
  end if;
  if p_batch_index is null or p_batch_index < 0 or p_batch_index >= p_batch_total then
    raise exception 'VALIDATION_FAILED: batch_index out of bounds for batch_total' using errcode = '22023';
  end if;
  if p_awards is null or jsonb_typeof(p_awards) <> 'array' then
    raise exception 'VALIDATION_FAILED: p_awards must be a JSON array' using errcode = '22023';
  end if;
  if jsonb_array_length(p_awards) > 50 then
    raise exception 'VALIDATION_FAILED: maximum 50 awards per guest import batch' using errcode = '22023';
  end if;

  -- Register parent manifest idempotently, then lock FOR UPDATE to serialise concurrent batches
  insert into public.achievement_guest_imports (user_id, import_id, batch_total, completed_batches, status, award_count)
  values (v_uid, v_import_id, p_batch_total, 0, 'in_progress', 0)
  on conflict (user_id, import_id) do nothing;

  select batch_total, status into v_parent
  from public.achievement_guest_imports
  where user_id = v_uid and import_id = v_import_id
  for update;

  -- Immutable parent batch_total check (P2-A / R13-07)
  if v_parent.batch_total <> p_batch_total then
    raise exception 'VALIDATION_FAILED: batch_total (%) does not match immutable parent import manifest (%)', p_batch_total, v_parent.batch_total using errcode = '22023';
  end if;

  v_batch_hash := md5(coalesce(p_awards::text, '[]'));

  for v_item in select * from jsonb_array_elements(p_awards) loop
    perform public.m5_validate_achievement_item(v_uid, v_item);
  end loop;

  insert into public.achievement_guest_import_batches (
    user_id, import_id, batch_index, batch_total, award_count, imported_count, payload_hash
  )
  values (v_uid, v_import_id, p_batch_index, v_parent.batch_total, jsonb_array_length(p_awards), 0, v_batch_hash)
  on conflict (user_id, import_id, batch_index) do nothing
  returning id into v_batch_row_id;

  if v_batch_row_id is null then
    select payload_hash into v_existing_batch
    from public.achievement_guest_import_batches
    where user_id = v_uid and import_id = v_import_id and batch_index = p_batch_index;

    if v_existing_batch.payload_hash <> v_batch_hash then
      return jsonb_build_object(
        'ok', false,
        'permanent', true,
        'conflict', true,
        'code', 'BATCH_PAYLOAD_CONFLICT',
        'import_id', v_import_id,
        'batch_index', p_batch_index,
        'error', 'Duplicate batch_index submitted with different payload contents'
      );
    end if;

    select count(*)::int into v_completed_batches
    from public.achievement_guest_import_batches
    where user_id = v_uid and import_id = v_import_id;

    select not exists (
      select gs from pg_catalog.generate_series(0, v_parent.batch_total - 1) as gs
      where not exists (
        select 1 from public.achievement_guest_import_batches b
        where b.user_id = v_uid and b.import_id = v_import_id and b.batch_index = gs
      )
    ) into v_all_indices_present;

    return jsonb_build_object(
      'ok', true,
      'idempotent_replay', true,
      'conflict', false,
      'import_id', v_import_id,
      'batch_index', p_batch_index,
      'batch_total', v_parent.batch_total,
      'completed_batches', v_completed_batches,
      'all_batches_completed', v_all_indices_present,
      'imported', 0,
      'skipped_existing', jsonb_array_length(p_awards)
    );
  end if;

  for v_item in select * from jsonb_array_elements(p_awards) loop
    v_valid := public.m5_validate_achievement_item(v_uid, v_item);
    begin
      v_awarded_at := coalesce((v_item->>'awarded_at')::timestamptz, now());
    exception when others then
      v_awarded_at := now();
    end;
    if v_awarded_at > (now() + interval '15 minutes') then
      raise exception 'VALIDATION_FAILED: future awarded_at exceeds clock skew' using errcode = '22023';
    end if;

    v_row_id := null;
    insert into public.achievement_ledger (
      user_id, scope_key, instrument, achievement_id, definition_version,
      family, trust_class, origin, status, awarded_at, evidence_refs, corroboration_ref, display_payload
    )
    values (
      v_uid, v_valid->>'scope_key', v_valid->>'instrument', v_valid->>'achievement_id', v_valid->>'definition_version',
      v_valid->>'family', 'client_reported', 'guest_local', 'active', v_awarded_at, v_valid->'evidence_refs',
      jsonb_build_object('guest_import_id', v_import_id, 'batch_index', p_batch_index), v_valid->'display_payload'
    )
    on conflict (user_id, scope_key, achievement_id, definition_version) do nothing
    returning id into v_row_id;

    if v_row_id is not null then v_imported_count := v_imported_count + 1;
    else v_skipped_count := v_skipped_count + 1; end if;
  end loop;

  update public.achievement_guest_import_batches
    set imported_count = v_imported_count
    where id = v_batch_row_id;

  select count(*)::int into v_completed_batches
  from public.achievement_guest_import_batches
  where user_id = v_uid and import_id = v_import_id;

  select not exists (
    select gs from pg_catalog.generate_series(0, v_parent.batch_total - 1) as gs
    where not exists (
      select 1 from public.achievement_guest_import_batches b
      where b.user_id = v_uid and b.import_id = v_import_id and b.batch_index = gs
    )
  ) into v_all_indices_present;

  update public.achievement_guest_imports
    set completed_batches = v_completed_batches,
        award_count = award_count + v_imported_count,
        status = case when v_all_indices_present then 'completed' else 'in_progress' end,
        completed_at = case when v_all_indices_present then coalesce(completed_at, now()) else completed_at end
    where user_id = v_uid and import_id = v_import_id;

  return jsonb_build_object(
    'ok', true,
    'idempotent_replay', false,
    'conflict', false,
    'import_id', v_import_id,
    'batch_index', p_batch_index,
    'batch_total', v_parent.batch_total,
    'completed_batches', v_completed_batches,
    'all_batches_completed', v_all_indices_present,
    'imported', v_imported_count,
    'skipped_existing', v_skipped_count
  );
end;
$$;

revoke all on function public.import_guest_achievements(text, jsonb, int, int) from public, anon;
grant execute on function public.import_guest_achievements(text, jsonb, int, int) to authenticated, service_role;

commit;
