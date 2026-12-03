# M5 Known Limitations (`7.5.5-m5` Remediation v1.4)

1. **Live PostgreSQL / Supabase pgTAP Execution Pending Isolated Environment:**
   `supabase/migrations/20261202120000_m5_achievements_and_motivation.sql` and the 55-assertion `supabase/tests/m5_achievements_security.pgtap.sql` were statically audited and paired with simulated backend tests in Node.js, but have NOT been executed against a live PostgreSQL/Supabase instance because `psql`, `pg_prove`, and `supabase` CLI are not installed in this sandbox.
2. **Real Browser / Physical Device Manual UAT Pending:**
   Desktop/mobile viewport screenshots, live keyboard/screen-reader voiceover checks, live microphone audio, and live PWA service-worker offline/reconnect tests have not been executed in this headless sandbox.
3. **Plan-Block Expected Key Persistence (Fail-Closed by Design):**
   Until an approved future M4 cloud-sync extension persists `dailyPlanExpected` inside `instrument_learning_states.learning_state`, both drill and `song:` plan blocks fail closed as `client_reported` when `dailyPlanExpected` is absent.
4. **Browser-Originated Performance Remains `client_reported`:**
   `server_verified` remains reserved exclusively for a future trusted server assessment service.
