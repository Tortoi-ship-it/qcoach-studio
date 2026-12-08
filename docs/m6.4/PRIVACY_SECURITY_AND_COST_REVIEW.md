# Privacy, Security & Cost Review — M6.4-R4

## 1. Trusted Disclosure Boundary Architecture (R4-01, R4-02, R4-04)

- **Single Canonical Scope:** Derived strictly server-side from `public.analytics_reporting_domains` (`qcoach_analytics_v1 -> canonical_qcoach_reporting`). Callers have zero ability to pass, forge, or create governance scopes; missing/inactive configuration fails closed (`TRUSTED_SCOPE_CONFIG_MISSING`).
- **Concurrency-Safe Persistent Ledger:** `public.analytics_disclosure_ledger` (append-only for `service_role`, zero grants for `anon`/`authenticated`) serialized via `pg_advisory_xact_lock` on the canonical scope prevents daily/weekly/monthly, reverse-order, cross-session, and concurrent-request differencing.
- **Client-Side Boundary:** Public ledger creation and reset helpers are removed. `fetchAuthoritativeCohortReport` routes exclusively to `get_safe_analytics_rollup_window` and fails closed when unavailable. `buildCohortReport` is explicitly marked `authoritative: false` (`local_non_authoritative_preview`), rejects caller-supplied ledgers/scopes, and never exposes raw suppressed counts.

## 2. Trust Boundary & Residual Risks

- **Operational DBA boundary:** A PostgreSQL superuser or DBA with unrestricted direct table access to `public.analytics_events` or `TRUNCATE`/`DELETE` on `analytics_disclosure_ledger` sits outside the SQL gateway and must be controlled via IAM and privilege separation.
- **Threshold vs. anonymisation:** `k=10` primary and complementary suppression with disjoint partition locking is a disclosure-control threshold, **not** absolute anonymisation or differential privacy.
- **Audit-log classification (R2-05 preserved):** `public.analytics_governance_audit_log.actor_user_id` is account-linked pseudonymous personal data (`ON DELETE SET NULL`), never "non-PII" or "anonymous".

## 3. Open External Review Gates

1. **Counsel / Privacy:** Retention TTL and pre-deletion DSAR treatment for `analytics_governance_audit_log.actor_user_id`.
2. **Privacy / Ops:** Retention and authorized reset governance for `public.analytics_disclosure_ledger`.
3. **Security / Ops:** Production IAM privilege separation ensuring reporting services use least-privilege gateway roles.
4. **Architect / Owner:** Formal technical acceptance, production activation authorization, and Owner UAT.
