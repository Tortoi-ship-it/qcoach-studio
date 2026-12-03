# M5 Manual Review Deployment Instructions (`7.5.0-m5`)

**IMPORTANT:** These instructions are for **isolated review and testing ONLY**. Do **NOT** apply the M5 SQL migration to production, do **NOT** push to the production GitHub Pages branch, and do **NOT** publish to live learners until independent technical review and explicit owner approval are complete.

## 1. Verify Package Integrity Locally
1. Download the candidate ZIP (`QCoach_Studio_v7.5.0_M5_Gamification_and_Motivation_Candidate.zip`) and compare its SHA-256 hash against the handoff message.
2. Extract the ZIP into a fresh local folder.
3. Verify internal file hashes against `CHECKSUMS_SHA256.txt`.
4. Run the automated verification suite locally:
   - `python3 scripts/validate_and_build_packs.py --check`
   - `python3 scripts/check_syntax_and_secrets.py`
   - `node --test tests/*.test.js`

## 2. Isolated Frontend Preview (Guest & Offline Review)
1. Serve the extracted folder locally using a static HTTP server (e.g., `python3 -m http.server 8080` on `localhost`).
2. Open `http://localhost:8080/` in Chrome/Safari/Edge.
3. Verify:
   - Learn view renders `#learnM5MotivationCard` cleanly below the M4 Personalised Practice card without displacing the primary Learn Hero.
   - Guest mode shows `"On this device"` provenance and works with DevTools Network set to Offline.
   - Completing a drill or M4 daily plan block updates consistency metrics and unlocks explainable awards; merely opening a lesson or loading a song does not.
   - Keyboard navigation (`Tab`, `Enter`, `Escape` on the Achievements detail modal) and `prefers-reduced-motion` work cleanly.

## 3. Isolated Test Supabase Project Review (DO NOT USE PRODUCTION)
1. Use a dedicated **non-production** test Supabase project (never the live production project).
2. In the test project's Supabase Dashboard → **SQL Editor**, run:
   - Baseline `supabase/schema.sql` and `supabase/migrations/20261201180000_m2_progress_and_entitlements.sql` (if not already present in the test project).
   - `supabase/migrations/20261202120000_m5_achievements_and_motivation.sql`.
3. Run the pgTAP security test suite against the isolated test database:
   - `pg_prove -d "$TEST_DATABASE_URL" supabase/tests/m5_achievements_security.pgtap.sql`
4. Confirm all 18 pgTAP assertions pass, then re-run the M5 migration SQL once to verify idempotency.

## 4. Production Release Gate
Production GitHub upload (via owner manual upload to `main`) and production Supabase migration remain separately gated on:
1. Independent architect/QA acceptance of this candidate ZIP; and
2. Explicit owner authorisation after review/UAT.
