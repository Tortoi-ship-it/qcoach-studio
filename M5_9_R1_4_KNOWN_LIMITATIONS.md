# QCoach Studio — M5.9 R1.4 Known Limitations

1. **Session-Local Challenge Results:** Per change control (zero new persistence keys/DB writes), completed Challenge results are retained in memory for the current session only and are not persisted across full page reloads.
2. **Offline Headless Browser Verification:** Live Chromium verification (`scripts/verify_m5_9_r1_4_browser.py`) runs offline with inlined local assets/scripts and without live microphone capture or Supabase calls.
3. **No GitHub Write Performed:** Per change control, no GitHub commit, push, merge, or deployment was performed for M5.9 R1.4.
