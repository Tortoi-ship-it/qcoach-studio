# QCoach Studio — Commercial Model & Instrument Entitlements

**Document ID:** QCS-COM-001  
**Revision:** 1.0  
**Date:** 17 December 2026  
**Status:** Product Owner-approved strategic direction; detailed prices and customer-facing policy pending  
**Authority:** [Product Owner Decision Record — Phased Instrument Rollout & Tiered Instrument Subscriptions](PRODUCT_OWNER_DECISION_2026-12-17_INSTRUMENT_ROLLOUT_AND_SUBSCRIPTION_TIERS.md)

## 1. Commercial principle

QCoach will move from a single paid subscription that unlocks all six instruments to a tiered model in which the paid plan determines how many instruments an account may access.

This allows a learner to pay for the breadth they need:
- one instrument;
- two instruments;
- all six instruments.

The six-instrument platform vision remains intact. The commercial packaging reflects learner choice and the phased delivery strategy.

## 2. Offer architecture

| Offer | Instrument entitlement | Status |
|---|---:|---|
| Free | Existing free experience | Retain; detailed limits governed separately |
| Plus Single | 1 selected instrument | Approved strategic tier |
| Plus Duo | 2 selected instruments | Approved strategic tier |
| Plus All Instruments | All 6 instruments | Approved strategic tier; activation timing open |

The labels Plus Single, Plus Duo and Plus All Instruments are working names. Final naming, copy and pricing require later Product Owner approval.

Premium benefits should build on the existing product strategy: deeper curriculum, continuity, personalised recommendations, richer progress insights and eligible Coach assistance. The free experience must remain genuinely useful and should not be arbitrarily crippled to force an upgrade.

## 3. Instrument availability by development wave

| Wave | Instruments | Commercial availability implication |
|---|---|---|
| 1 | Ukulele, Guitar | First commercial instrument catalogue. Single and Duo can be evaluated against the two released instruments. |
| 2 | Piano, Bass | Add these instruments to the eligible selection catalogue after their release gates pass. |
| 3 | Harmonium, Harmonica | Complete the six-instrument catalogue after their release gates pass. |

Do not advertise or charge for instrument access before the relevant instrument experience is released, supportable and covered by its content, assessment, legal/rights and operational gates.

**Architect recommendation pending Product Owner confirmation:** do not activate or sell Plus All Instruments until all six instruments are released. The plan catalogue and entitlement architecture should support this tier from the outset, but it should remain unavailable for purchase until its promise can be fulfilled. Do not imply a guaranteed future-release date or early-access right.

## 4. Entitlement model

The commercial system must represent an explicit set of instrument entitlements, not merely a generic paid/unpaid or `isPro` boolean.

Minimum logical concepts:
- **Plan definition:** versioned offer, tier, price, currency, billing interval, effective dates, channel eligibility and permitted instrument count.
- **Subscription:** account-level commercial agreement and lifecycle state.
- **Instrument selection:** the specific instrument IDs currently covered by the subscription.
- **Entitlement:** server-authoritative permission to access a released instrument experience and its premium capabilities.
- **Transaction ledger:** verified purchases, renewals, refunds, reversals and provider events.
- **Audit history:** who/what changed an instrument selection or entitlement, when, why and under which plan version.

The entitlement resolver must enforce:
- Plus Single: exactly one selected, released instrument.
- Plus Duo: exactly two selected, released instruments.
- Plus All Instruments: all six instrument IDs, only when the plan is activated for sale and the six instrument experiences are released.
- Free: the separately approved free capability matrix, independent of paid entitlement state.

The entitlement service must be server-authoritative and fail closed. The client may display access state but cannot grant itself instrument access. Web, Android and later iOS purchases must resolve to the same account-level entitlement model.

## 5. Upgrade, downgrade and instrument switching

The architecture must support changes in plan tier and instrument selection, but customer-facing rules are not yet approved.

Open policy decisions:
- How often can a Single or Duo subscriber change selected instruments?
- Does a change take effect immediately, at the next renewal, or after a defined waiting period?
- Is proration or a price adjustment applied?
- What happens to in-progress lessons, saved practice, assessment history and achievements when an instrument is deselected?
- How are upgrades from Single to Duo or All Instruments handled?
- How are downgrades handled when a subscriber has selected more instruments than the new tier permits?
- How are complimentary tester grants, gift codes and referral rewards mapped to the new tiers?

Recommended default for design exploration: preserve all learner history when an instrument is deselected; remove access to premium instrument content while retaining the account's historical progress data. Do not delete or reset competencies, achievements, practice history or assessment evidence because an entitlement changes. This is a design recommendation, not an approved customer-facing policy.

## 6. Pricing and packaging

No price is approved by this decision. Earlier price figures in the development plan remain hypotheses only and must not be presented as approved prices.

Pricing research should compare:
- Single-instrument willingness to pay and conversion;
- incremental value and conversion of Duo versus Single;
- All Instruments willingness to pay after all six instruments are available;
- monthly versus annual billing;
- regional purchasing power and tax;
- payment gateway/store fees, refunds, churn, support, AI/infra costs and customer acquisition cost.

Do not assume that Duo must cost exactly twice Single, or that All Instruments must be six times Single. Price tiers should reflect perceived value, incremental costs and sustainable unit economics.

Retain the existing commercial principles:
- low introductory price to encourage trials;
- useful Free tier;
- clear paid value;
- referral and gifting capabilities remain strategic options, but their application to instrument-count entitlements needs a separate decision.

## 7. Commercial analytics

Extend the M7.0 event taxonomy to measure the instrument-based offer:
- offer/tier viewed;
- instrument selected/deselected;
- Single/Duo/All plan selected;
- checkout started and abandoned;
- payment initiated and verified;
- entitlement activated/changed/revoked;
- instrument experience first activated;
- upgrade/downgrade;
- renewal, failure, cancellation and refund.

Keep payment ledger as financial system of record. Analytics must not contain sensitive payment credentials and must comply with approved consent, privacy and retention requirements.

## 8. Required M7.0 delivery scope

M7.0 must explicitly close the impact of this model on:
- versioned plan/product catalogue;
- plan-to-instrument entitlement schema;
- server-side entitlement resolver and fail-closed checks;
- subscription purchase, renewal, cancellation, refund and dispute lifecycle;
- customer portal and instrument selection management;
- account/profile isolation and guest-to-account behaviour;
- web, Google Play and later Apple purchase reconciliation;
- commercial event taxonomy and dashboards;
- finance reconciliation, tax, legal disclosures, support and incident operations;
- migration/compatibility strategy for the existing Free/Pro placeholder and any complimentary grants.

No live payment, production billing or customer-facing subscription activation is authorised by this document.

## 9. Source references

- [Product Owner Decision Record](PRODUCT_OWNER_DECISION_2026-12-17_INSTRUMENT_ROLLOUT_AND_SUBSCRIPTION_TIERS.md)
- [Unified Development Plan — Section 11, M7.0](../DEVELOPMENT_PLAN.md)
- [Product & Delivery Roadmap](../ROADMAP.md)
- [Session Handoff](../SESSION_HANDOFF.md)
- [M3.5 Competency Development Backlog](m3.5/COMPETENCY_DEVELOPMENT_BACKLOG.md)
