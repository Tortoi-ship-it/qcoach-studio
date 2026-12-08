# QCoach Studio — Open Gates & Approved Decisions

**Register revision:** 2.0  
**Prepared:** 8 December 2026  
**Latest milestone publication:** M6.6  
**Programme status:** **NOT_READY**

## 1. Product Owner decisions recorded

| Decision | Approved disposition | Boundary |
|---|---|---|
| DEC-M65-AC08 | Option 3: dedicated server-owned `public.account_onboarding_status` plus narrowly scoped `SECURITY DEFINER` RPC writer | Design direction only; detailed security/privacy design required; no migration or production implementation authorised |
| Legacy accounts | `no_backfill` | Existing accounts fail closed until required steps are completed |
| Re-onboarding | `reset_current` | Preserve completion history; reset current completion |
| Required onboarding steps | `all_three` | Explicit instrument confirmation, 18+ declaration, applicable policy acceptance |
| DEC-M66-01 | M6 programme `NOT_READY` | Until outstanding gates close |
| DEC-M66-02 | Account-deletion inventory/wording correction approved | Privacy review of resulting language remains required |
| DEC-M66-03 | Correct three stale README-dependent tests and regenerate checksum manifests | Preserve historical test intent; do not delete/disable tests |
| DEC-M66-04 | Retention TTLs remain open | Counsel/Privacy and Security/Ops approval required; no technical defaults approved |

The server, not the caller, determines active `onboarding_version` and `policy_version`. A self-declared 18+ value is not age verification. An RPC invocation does not prove a user viewed a walkthrough or legally accepted terms unless separate authoritative records capture those facts. Account-linked user IDs are pseudonymous personal data, not anonymous/zero-PII.

## 2. M6.4 operational gates

| ID | Gate | Owner | Status |
|---|---|---|---|
| G-64-01 | Product Owner UAT for M6.4 R4 | Product Owner | Open |
| G-64-02 | Audit-log retention TTL and DSAR treatment for `analytics_governance_audit_log.actor_user_id` | Counsel / Privacy | Open |
| G-64-03 | `analytics_disclosure_ledger` retention and authorised reset governance | Privacy / Operations | Open |
| G-64-04 | Production IAM privilege separation and least-privilege reporting roles | Security / Operations | Open |
| G-64-05 | Trusted server-side reporting consumer/deployment review | Architect / Security / Operations | Open |
| G-64-06 | Live migration/RPC grants | Product Owner + required reviewers | Not authorised |
| G-64-07 | `pg_cron` registration and scheduler activation | Product Owner + Operations | Not authorised |
| G-64-08 | Production cohort reporting activation | Product Owner + required reviewers | Not authorised |

## 3. Other inherited gates

- M6.1 live retention scheduler registration and execution verification.
- M6.2 Product Owner UAT.
- M6.3 Product Owner UAT and cloud-ingestion qualification.
- M6.5 AC-08 implementation remains separate from the approved design direction.
- Account-deletion correction requires Privacy review.
- M6.6 regression/checksum corrections must be verified on the uploaded resulting tree.
- PostgreSQL/pgTAP and Chromium tests were not independently rerun in the M6.6 return review.

## 4. M6.6 analytics qualifications

The 40-metric catalogue records 12 supported, 19 supported with limitations, 7 unsupported, 1 not verified and 1 not implemented. Unsupported subscription conversion, revenue, churn, causal experiment uplift and definitive abandonment claims must not be represented as measured outcomes. Local previews are not trusted server-side reporting. `k=10` is a disclosure control, not anonymisation or differential privacy.

## 5. Decisions still required

- Counsel/Privacy and Security/Ops: retention TTLs and related audit/DSAR controls.
- Privacy/Ops: disclosure-ledger retention/reset governance.
- Security/Ops: production IAM and trusted reporting consumer.
- Product Owner: UAT dispositions and separate authorisation for any live production operation.
- AC-08: detailed security/privacy design review before any implementation approval.

No live Supabase migration, grants, scheduler activation, production reporting, payment/billing, new paid service, data-collection expansion or app-store release is authorised by this register.
