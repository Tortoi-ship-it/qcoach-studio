# M5.6 Virtual Coach Foundation — Deterministic Decision Rules (`v1.0.0`)

- **Purity & Determinism:** `decisionEngine.evaluate(input)` is pure; identical inputs and rule version produce byte-identical frozen JSON output.
- **Thresholds:**
  - Strength (`<= 1`): highest usable metric with `value >= 0.80` (`confidence` in `['medium', 'high']`).
  - Improvement (`<= 1`): lowest usable distinct metric with `value < 0.78` (`confidence` in `['medium', 'high']`).
  - Mid-band (`0.78 <= value < 0.80`): `outcome: 'steady_practice'`, `ruleId: 'evidence.steady_continuation.v1'`.
- **No-Evidence Path:** Zero usable metrics (empty, low-confidence, stale, mismatched, or unsupported) → `outcome: 'insufficient_evidence'`, `ruleId: 'evidence.insufficient.v1'`, `strength: null`, `improvement: null`, `confidence: 'unassessable'`.
- **Next Activity Resolution:** Resolves strictly from the supplied real content catalogue matching `instrumentId` and `eligible !== false` / `locked !== true`. Returns `null` with `reasonCode: 'no_compatible_next_activity'` if none exists. Never fabricates IDs.
- **Prohibited Inferences:** Never emits grades, global scores, mastery/retention conclusions, plateau claims, or sustained-improvement claims from single attempts (owned by future M5.8).
