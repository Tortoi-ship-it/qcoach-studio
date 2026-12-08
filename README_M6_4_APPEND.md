
---

## M6.4 — Experimentation, Cohort Insights & Trusted Disclosure Boundary

**Architect status (8 December 2026): TECHNICALLY ACCEPTED at M6.4-R4.** This is implementation-level acceptance only. Owner UAT, Counsel, Privacy, Security/IAM and Operations approvals remain separate and pending. GitHub publication is not implied by technical acceptance.

M6.4 adds the experimentation and cohort-insights foundation with:
- Explicit experiment opt-in, dependent on analytics consent and defaulting to off.
- Authenticated, server-authoritative experiment assignment and validated exposure ingestion.
- Approved experiment layers: `onboarding_flow`, `learn_surface`, `stage_hud`, and `coach_prompts`.
- Exposure-based experiment reporting, with k≥10 distinct consented accounts per cell and complementary suppression.
- A trusted disclosure boundary using canonical server-side reporting scope and persistent disclosure history. Browser-side preview/report formatting is non-authoritative and cannot reset disclosure history.
- Service-role-restricted reporting and rollup operations; service-role credentials must never be exposed to the browser.

**Operational restrictions:** Source publication does not authorise applying migrations to live Supabase, registering `pg_cron`, activating production experiments, deploying production services, enabling an Admin UI, or activating billing. Those require separate explicit approval.

**M6.4 records:** see [`docs/m6.4/`](docs/m6.4/) for the acceptance matrix, implementation report, privacy/security/cost review, data-retention and consent-withdrawal notes, and rollback guide.
