# QCoach Studio — M5.9 R1.1 Known Limitations

1. **GitHub `main` Divergence:** `Tortoi-ship-it/qcoach-studio` (`main` @ `002066b3810edace55e9c6975a2c6f54f97204fe`) is currently at M5.8 Gate 1 and contains 156 misplaced root-level `song_*.png`/`song_*.webp` files. Per instructions, no GitHub commits, pushes, or merges were performed; repository sync remains Owner-controlled after review/UAT.
2. **Offline Headless Browser Verification:** Live Chromium CDP verification (`scripts/verify_m5_9_r1_1_browser.py`) executes offline without external CDN fonts/Tailwind or live Supabase network calls, using the inlined styles and local assets shipped in the app.
3. **Cutout Weight vs. Resolution:** Derived transparent PNG cutouts are sized to 560px max dimension (195–436 KB each, ~1.64 MB total across all 6 instruments) to balance retina crispness with fast offline PWA precaching.
