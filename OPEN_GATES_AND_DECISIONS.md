# QCoach Studio — Outstanding Acceptance Gates & Decision Register

**Register revision:** 1.0  
**Prepared:** 8 December 2026  
**Purpose:** Carry unresolved approvals and decisions into M6.5 and later work without implying approval.

## 1. M6.4 gates still open

| ID | Gate / decision | Required owner | Current status | Closure evidence |
|---|---|---|---|---|
| G-64-01 | Owner UAT for M6.4 R4 | Product Owner | Deferred / open | Recorded UAT and explicit disposition. |
| G-64-02 | Retention TTL and DSAR treatment for account-linked audit records | Counsel / Privacy | Open | Written policy decision for `analytics_governance_audit_log.actor_user_id`. |
| G-64-03 | Disclosure-ledger retention and authorised reset policy | Privacy / Operations | Open | Approved schedule, reset roles, audit and operational procedure. |
| G-64-04 | Production IAM privilege separation | Security / Operations | Open | Least-privilege roles and verified access controls. |
| G-64-05 | Trusted reporting consumer/deployment review | Architect / Security / Operations | Open | Approved server-side consumer design and operational controls. |
| G-64-06 | Live migration/RPC grant execution | Product Owner + required reviewers | Not authorised | Separate explicit approval and execution evidence. |
| G-64-07 | `pg_cron` registration / scheduler activation | Product Owner + Operations | Not authorised | Separate explicit approval and observed job verification. |
| G-64-08 | Production cohort reporting activation | Product Owner + required reviewers | Not authorised | Separate activation approval and monitoring evidence. |

## 2. M6.5 decisions to be proposed, not assumed

The first M6.5 deliverable is M6.5-A Data Readiness & Journey Architecture. The architect must bring evidence and recommendations; these are not pre-approved design choices:

1. Canonical journey lifecycle and event definitions.
2. Meaning and evidence threshold for `potentially_abandoned` versus paused/inactive.
3. Observation windows and per-journey abandonment thresholds.
4. Confidence/evidence classes and treatment of missing or unsynchronised data.
5. Whether new events/fields are needed, and the minimum viable additions.
6. Consent/purpose/retention/deletion implications of any new collection.
7. Account, learner-profile, instrument and guest-mode aggregation boundaries.
8. Data quality, duplicate/out-of-order event handling and offline sync limitations.
9. Reporting grain, cohort dimensions, privacy thresholds and suppression requirements.
10. Storage/query cost and operational monitoring requirements.

No new taxonomy, schema, collection, consent change, production query or paid service until the Product Owner approves the proposal and relevant reviewers approve privacy/security aspects.

## 3. Programme decisions that remain hypotheses or require explicit approval

| Topic | Current position | Required treatment |
|---|---|---|
| Free / Individual Plus packaging | Recommended model, not final approved commercial policy | Validate learner value, costs and willingness to pay before committing prices/entitlements. |
| Prices | Prior hypotheses: Individual ₹999/year and ₹149/month; Family ₹1,999/year and ₹299/month; gifts ₹299/3 months, ₹549/6 months, ₹999/12 months | Do not hard-code or publish without explicit Product Owner approval and commercial/legal review. |
| Family plan | Proposed one owner plus up to four independent learner profiles | Defer implementation until demand and support burden validated. |
| Gift subscriptions | Proposed fixed-duration non-auto-renewing gifts | Defer until core subscription lifecycle is proven. |
| Referral reward | Proposed 30 days Plus per qualifying new annual subscriber | Anti-fraud, attribution, refund reversal and unit economics need design/approval. |
| Payment provider | Razorpay and Cashfree shortlist | Obtain current merchant quotes and validate recurring payments, refunds, webhooks, reconciliation, tax and support. |
| Android billing route | Google Play Billing default assumption; India alternative billing requires separate compliance/cost analysis | Verify current Play policy at implementation time. No website checkout link in Play app absent applicable approval/programme compliance. |
| iOS billing | Apple IAP is the planning assumption for digital subscriptions/features, subject to applicable regional rules | Revalidate App Store policy at M8.1. |
| Beta cohort sizes | Proposed waves: 5–8 expert reviewers; 15–20 usability; 40–60 founding beta; then 100–150 extended beta | Treat as planning targets, adjust to recruitment and learning evidence. |
| Founding tester reward | Proposed 30–40 engaged contributors receive 12 months Plus after launch | Written terms; reward contribution, never positive reviews/ratings. |
| Launch eligibility | 18+ initial public launch decision approved 7 Dec 2026 | Preserve explicit 18+ declaration across auth paths; legal counsel review required. |
| Native distribution | Android first, then iOS, both final programme stage | Public store release only after M8 gates and explicit approval. |

## 4. Approved product / governance decisions to preserve

- 18+ initial public launch eligibility; explicit age declaration on every authentication path. Google sign-in/email possession is not age verification. Minimise DOB collection and obtain legal review.
- General music-learning positioning with worship-music specialisation, not worship-only.
- Six equal instruments; guest-first; PWA-first; Android before iOS.
- One primary Coach persona with instrument specialists; text/voice user-controlled; deterministic mastery cannot be overridden by generated coaching.
- M5.8 trend classes: improving, stable, inconsistent, needs_attention, insufficient_evidence; plateau_suspected deferred.
- M5.8 comparable-session threshold: minimum four distinct comparable sessions, at least three elapsed UTC days, 30-day rolling window, latest session no older than 14 days.
- Existing accepted assessment/mastery semantics must be preserved unless the Product Owner approves a change.

## 5. Operational approvals always separate

Technical acceptance or inclusion in the roadmap does not authorise:

- production Supabase migrations, grants, data changes, scheduler registration or account-deletion executor activation;
- production analytics/reporting activation;
- payment collection, billing activation, new paid provider or recurring service cost;
- app-store submission or public release;
- changes to personal-data collection, consent or retention;
- use or publication of music/content without verified rights clearance.

Each needs explicit Product Owner authorisation and any required specialist approval.
