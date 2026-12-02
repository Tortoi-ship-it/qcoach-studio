# QCoach Studio — M4 Manual UAT Guide (`7.4.1-m4`)

**Status:** Pending owner execution at Joy's convenience (after independent review).

## 1. Fresh Guest & Sparse-Evidence Fallback (Desktop & Mobile)
1. Open QCoach Studio in a fresh browser profile (Guest mode, no sign-in, no microphone permission granted).
2. Confirm the **Learn** tab loads immediately with **Today's 10-Min Personalised Plan** showing `0 / 4 Blocks Today`.
3. Confirm the summary reads `"Building your practice profile..."` and each of the 4 cards (`Warm-Up`, `Guided Focus`, `Reinforcement`, `Song-Skill Link` / `General Application`) displays a clear **"Why this:"** explanation.
4. Confirm there is **no** instrument switcher on the Learn screen (instrument selection remains in **Settings → My Learning Setup**).

## 2. Completion-Only Semantics
1. Click the **Warm-Up** card to launch it on Stage, then immediately return to **Learn** without finishing.
2. Confirm progress remains `0 / 4 Blocks Today` and your daily streak did **not** increment.
3. Launch the **Warm-Up** card again and complete it. Return to **Learn** and confirm ONLY the **Warm-Up** card shows `✅` (`1 / 4 Blocks Today`).

## 3. Weak-Spot Identification & Adaptive Pacing
1. Complete 2 reliable runs on a Grade 1 chord/transition drill scoring below its rubric threshold (e.g., ~50–60%).
2. Return to **Learn** and confirm the **Focus** card updates to **3 MIN · WEAK-SPOT FOCUS** explaining your recent average score and target threshold, and shows an **↘ Ease Pace** badge (with bounded BPM only when timing metadata is supported).
3. Complete 2 consecutive high-scoring reliable runs (≥10 points above rubric) and confirm the Focus card suggests **↗ Step Up** by at most one step. When an unlocked higher-tier sibling drill is substituted, confirm Stage launches at the substituted drill's own syllabus BPM (never carrying over an adjusted BPM from the previous drill).

## 4. Revision Scheduling (Read-Only over M3 Mastery)
1. After practising a drill on an earlier calendar day (or after a due interval of 1/3/7/14 days), confirm the **2 MIN · DUE REVISION** card explains the scheduled review date and states it does not alter M3 mastery.
2. Confirm your M3 Mastery/Retention status in the assessment strip is unchanged merely because a revision prompt appeared.

## 5. Six-Instrument Parity & Song-to-Skill Links
Switch instruments via **Settings → My Learning Setup** and verify on **Learn**:
- **Ukulele, Guitar, Piano, Harmonium:** Chord/transition drills link to a real Songbook song sharing verified chords with a `"Why this:"` explanation (e.g. shared chords + non-claim note).
- **Bass:** Confirm the plan targets monophonic bass dimensions (`Low-Frequency Monophonic Pitch` / `Root, Fifth & Octave Patterns`) and the Song card honestly states no bassline skill link is claimed from chord-only song charts.
- **Harmonica:** Confirm single-note/scale drills do NOT claim chord-only melody links.

## 6. Offline & Account Switching
1. Turn on Airplane Mode / Offline in browser DevTools and reload the page. Confirm the 4-block personalised plan still renders from local M3 evidence and precached packs (`qcoach-studio-v7-4-1-m4`).
2. Sign in to Account A, verify its plan/completion state, sign out, and sign in to Account B. Confirm zero cross-account or guest leakage.
