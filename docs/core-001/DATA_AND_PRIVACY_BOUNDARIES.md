# Data and Privacy Boundaries

- **No new database schema or backend changes:** Zero Supabase tables, columns, SQL migrations, RPCs, or cron jobs were added or modified.
- **No new analytics events:** Zero telemetry or analytics events were introduced for Coach Welcome or Account Deletion.
- **No duplicate stores or coaching engines:** Coach Welcome reads strictly from existing persisted stores (`QCoach.dashboard`, `QCoach.assessmentStore`, `QCoach.onboarding`, `QCoach.coach.profile`, `QCoach.coachSpeech`, `QCoach.cloudSync`) via `buildWelcomeContextFromAppState()`.
- **Strict account & instrument isolation:** Every read and deduplication marker (`qcoach_u_<scopeId>_<inst?>coach_welcome_seen_v1`) is scoped to `(scopeId, instrumentId)`. Guest never inherits signed-in history; Account A never leaks to Account B; Ukulele never leaks to Piano or any other instrument.
- **Volatile re-authentication state:** `createProviderReauthTracker()` stores verification state strictly in volatile memory (never `localStorage`), bound to `userId` and session fingerprint, and invalidates immediately on account switch, sign-out, session retirement, or 5-minute expiry.
- **Local vs. Cloud deletion honesty:** `serverDeleteExecutor` remains `null` (dormant). No local-only cleanup is ever represented as full cloud account deletion, and no success state is shown when server deletion is unavailable.
- **Guest assessment transfer:** Remains disabled fail-closed by default (`assessmentTransferEnabled: false`).
- **Draft Terms & Privacy:** Remain drafts; no legal/counsel approval is claimed.
