# Data Retention & Consent Withdrawal — M6.4-R4

| Table / Store | Identifier Classification | On Consent Withdrawal | On Account Deletion | Retention / Governance Gate |
|---|---|---|---|---|
| Local account outbox (`localStorage`) | Account-scoped client queue (Class R7, max 100 events) | Immediate client purge | Immediate client purge | Client-side TTL cap |
| `experiment_assignments` | Account-linked pseudonymous (`user_id`) | `eligibility_epoch` incremented; no new exposure | `ON DELETE CASCADE` | Pending Ops/Privacy schedule |
| `analytics_governance_audit_log` | **Account-linked pseudonymous personal data** while `actor_user_id IS NOT NULL` (never "non-PII" or "anonymous") | Preserved for governance accountability | **`ON DELETE SET NULL`** clears `actor_user_id` | **OPEN GATE:** Counsel/Privacy retention TTL & DSAR scope |
| `analytics_reporting_domains` | Non-user server configuration (`domain_key`, `canonical_scope`, `is_active`) | Unaffected | Unaffected | Controlled by Ops/Security migration |
| `analytics_disclosure_ledger` | Non-user query metadata under canonical scope (`canonical_qcoach_reporting`) | Unaffected | Unaffected | **OPEN GATE:** Privacy/Ops retention & controlled reset policy |
| `analytics_daily_rollups` | Aggregate only (`k >= 10`, complementary suppression; `anon`/`authenticated` revoked) | Not individually linkable | Not individually linkable | Pending Ops/Analytics TTL |
