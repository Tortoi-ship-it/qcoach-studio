# QCoach Studio — M5.5.2 R1 Known Limitations & Deferred UAT Boundary

## 1. Checks Not Executed in This Sandbox (Owner UAT / Deferred)

| Area | Status | Reason |
|---|---|---|
| Live browser visual rendering across System / Light / Dark / Bright themes | **Not verified/blocked** | Automated CSS token and DOM integration tests ran in Node.js VM; no interactive browser screenshot walkthrough was run. |
| Physical mobile / tablet / desktop responsive & touch UAT | **Not verified/blocked** | Responsive media queries and 44px touch targets are verified in source/tests; physical device check is deferred to owner UAT. |
| Real hardware microphone & live Web Audio pitch detection | **Not verified/blocked** | Real `startChordListener`/`stopChordListener` integration was verified with deterministic fake `getUserMedia` tracks and `AudioContext`; live hardware mic testing on HTTPS is deferred to owner UAT. |
| Screen-reader (NVDA / VoiceOver / TalkBack) & live keyboard traversal | **Not verified/blocked** | ARIA landmarks and focus styles are verified in source/tests; assistive-technology UAT is deferred to owner UAT. |
| Live Supabase backend / cross-device sync / production deployment | **Not verified/blocked** | Strictly prohibited in this milestone; zero `supabase/` files were modified and zero remote calls were made. |

## 2. Daily-Plan Stale/Unavailable Fallback Behavior (Documented per R1-03)

When `Next` is pressed from a daily-plan activity and `state.latestPersonalisedPlan` is missing, targets a different `instrumentId`, carries a different `planId`, or no longer contains the originating `planBlockKey`, `activityRegistry.resolveNextActivity()` refuses to cross-link or fabricate a sequence and returns `{ ok: true, hasNext: false, reason: 'plan_unavailable_or_stale', returnTo: 'learn' }`, transitioning Stage cleanly to its end-of-sequence recovery state back to Learn.
