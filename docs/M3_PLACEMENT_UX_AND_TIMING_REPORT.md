# QCoach Studio — M3 Placement UX & Timing Report (`v7.3.0-m3`)

## Fast-Start Product Targets vs Implemented Behaviour
- **Target:** Useful initial placement in ~2–4 minutes (hard design ceiling 5 minutes / 300 seconds); beginners enter immediately without mandatory diagnostic.
- **Hard Guardrails in `src/core/assessment-placement.js`:**
  - `MAX_ADAPTIVE_TASKS = 4`
  - `TARGET_DURATION_RANGE_SEC = { min: 120, max: 240, hardCeilingSec: 300 }`
  - Early-stop triggers as soon as bracket narrows (`highBoundFailed - lowBoundPassed <= 1`), top/bottom probe reached, elapsed modeled time reaches `240s`, or 2 low-confidence readings occur.
  - `blocksGuidedPath: false` and `noLowerLevelGate: true` on every route.

## Observed Automated Route Timings (Simulated / Modeled in `tests/m3_music_assessment_and_competency.test.js`)

| Learner Journey | Route | Tasks Executed | Modeled Duration | Resulting Starting Level | Status |
|---|---|---|---|---|---|
| **Journey A — Beginner** | `beginner_direct` | `0` (diagnostic bypassed) | `0 sec` | `Novice` | `provisional` (immediate Guided Path entry) |
| **Journey B — Experienced Band Musician (Guitar)** | `experienced_accelerated` | `2` (Grade 4 → Grade 5) | `105 sec` (~1m 45s) | `Band Player` | `supported` (direct entry, no lower-level gate) |
| **Journey C — Unsure Learner (Piano)** | `unsure_adaptive` | `2` (Grade 2 pass → Grade 3 miss → early stop) | `85 sec` (~1m 25s) | `Apprentice` | `supported` |
| **Journey D — Transferable Knowledge (Piano → Bass Beginner)** | `beginner_direct` + transfer hypothesis | `0` | `0 sec` | `Novice` (theory flagged as hypothesis) | `provisional` (does not assume Bass physical skill) |
| **Fallback — Skip / Mic Denied / Offline** | Any route | `0–1` | `< 30 sec` | Derived provisionally from declaration | `provisional` (never blocks Guided Path) |

*Note:* Timings above are modeled from per-probe task estimates (`35–55s/probe`) verified in automated Node.js tests; live physical learner timing should be confirmed during owner UAT.
