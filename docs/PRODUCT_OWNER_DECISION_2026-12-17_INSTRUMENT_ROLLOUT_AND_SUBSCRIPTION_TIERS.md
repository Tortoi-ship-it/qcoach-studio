# Product Owner Decision Record — Phased Instrument Rollout & Tiered Instrument Subscriptions

**Decision record ID:** QCS-PO-2026-12-17-IR01  
**Date:** 17 December 2026  
**Authority:** Explicit Product Owner direction in the QCoach architect conversation  
**Status:** APPROVED — strategic direction and product model; detailed pricing and entitlement policies remain open  
**Supersedes:** Earlier direction to develop all six instruments with equal delivery priority and the earlier single all-instrument paid subscription concept.

## 1. Decisions recorded

### DEC-IR-01 — Instrument development sequence

**Approved direction:** Develop and bring the product end-to-end for instruments in three sequential waves:

| Wave | Instruments | Priority |
|---|---|---|
| Wave 1 | Ukulele and Guitar | First complete end-to-end product and initial instrument launch |
| Wave 2 | Piano and Bass | Begin after Wave 1 reaches its agreed completion/acceptance gates |
| Wave 3 | Harmonium and Harmonica | Begin after Wave 2 reaches its agreed completion/acceptance gates |

"End-to-end" includes the instrument-specific learning journey: curriculum and content, lessons and practice, assessment and valid evidence, progression/readiness, song experience subject to rights clearance, Coach support, UX, analytics, testing, support and commercial entitlements.

The intent is not to deliver two instruments as a thin prototype. Wave 1 must establish a complete, coherent and commercially testable product experience for Ukulele and Guitar.

### DEC-IR-02 — Six-instrument product vision retained

The long-term product remains a six-instrument platform: Ukulele, Guitar, Piano, Bass, Harmonium and Harmonica.

This decision changes delivery priority, not the approved competency taxonomy, long-term product scope, instrument-specific standards or six-instrument architecture. The 105 competency mappings and their seven batch approvals remain valid. No approved competency mapping, maturity state, evidence restriction, modality exception or instrument profile is deleted or silently changed.

Shared platform foundations should be implemented once and designed to support all six instruments. Instrument-specific curriculum, content, assessment implementation and release readiness should be delivered in the approved waves rather than developed concurrently for all six.

Common competencies may be designed once, but their complete learner-facing teaching and assessment implementation must be prioritised for the instruments in the current wave. Later waves reuse shared components while retaining instrument-specific demonstration and evidence requirements.

### DEC-COM-01 — Tiered instrument subscription model

**Approved direction:** Replace the earlier single paid subscription that granted all six instruments with paid subscription tiers based on the number of instruments included.

| Offer tier | Instrument entitlement |
|---|---:|
| Free | Existing free experience; exact per-instrument limits remain governed by the approved free-tier policy |
| Plus Single | One selected instrument |
| Plus Duo | Two selected instruments |
| Plus All Instruments | All six instruments |

The tier names are working labels, not final customer-facing brand copy. The paid value proposition should continue to preserve the existing principles: a genuinely useful free experience, low introductory pricing, and premium value through deeper curriculum, continuity, personalisation and richer progress insights.

A paid subscription grants an account entitlement to the selected instrument set. It must not be implemented as a client-side UI-only flag. The server-authoritative entitlement resolver must determine which instrument experiences are accessible.

### DEC-COM-02 — Subscription architecture

The commercial architecture must support instrument-count entitlements and explicit instrument selection:
- one instrument for Plus Single;
- two instruments for Plus Duo;
- all six instruments for Plus All Instruments.

The plan catalogue must be versioned and server-controlled. Product/price IDs, currency, billing interval, effective dates, eligible instrument set, entitlement count and purchase channel must be explicit. The entitlement resolver must be provider-neutral and shared across PWA, Android and later iOS distribution.

The system must be capable of changing tier packaging and prices without hard-coding plan names or instrument access throughout the client application.

## 2. Superseded direction

The following earlier directions are superseded prospectively:
- Develop all six instruments with equal delivery priority/in parallel.
- Treat one paid subscription as automatically granting all six instruments.

Historical documents and decisions must not be erased. They should be marked as superseded by this decision record where they would otherwise mislead a future architect or developer.

## 3. Boundaries — what this decision does not approve

This decision does not:
- approve any specific price, currency, billing interval, discount or tax treatment;
- approve customer-facing tier names or final marketing claims;
- authorise payment-provider selection, checkout, live billing or production subscription activation;
- settle how often a subscriber may change selected instruments, whether changes take effect immediately or at renewal, or whether proration applies;
- approve refunds, grace periods, cancellation or renewal policies beyond existing legal/commercial gates;
- authorise selling access to an instrument before that instrument is released and supported;
- authorise an all-six early-access promise or future-instrument guarantee before the relevant release;
- change the existing free-tier value principles, referral/gifting decisions or legal/privacy/security gates.

## 4. Open Product Owner decisions for later commercial design

The following require a separate recommendation and explicit approval before customer-facing implementation:
1. Instrument selection/change policy for Single and Duo tiers (frequency, effective date, proration and treatment of progress history).
2. Whether Plus All Instruments is activated only after all six instruments have launched, or whether any phased early-access offer is desired. Architect recommendation: do not sell an all-six promise until all six are available and supportable.
3. Monthly/annual billing options, actual price points, introductory offers and regional pricing.
4. Whether the Free tier offers the same introductory stages for every released instrument or a different instrument-selection model.
5. Final plan names, plan catalogue IDs and upgrade/downgrade rules.
6. Treatment of existing complimentary tester grants, referral rewards and gift codes under the new instrument-count model.

## 5. Implementation guidance

- Preserve the six-instrument canonical competency and standards model.
- Re-sequence instrument-specific delivery into Waves 1–3.
- Build shared services and schemas once, with future-wave compatibility; avoid premature implementation of all future instrument experiences.
- Build instrument access as a server-authoritative entitlement set, not a boolean `isPro` flag.
- Keep subscription plan catalogue, purchase transaction, subscription lifecycle and instrument entitlement as separate concepts.
- Ensure account/profile isolation and guest-to-account migration rules remain unchanged.
- Maintain auditability for plan changes and entitlement grants/revocations.
- Do not make production billing or public launch claims until M7.0 and all existing legal, privacy, security, rights, support and finance gates are satisfied.

## 6. Required repository follow-through

The controlling references are:
- `DEVELOPMENT_PLAN.md` — revised wave sequencing and M7.0 offer model.
- `ROADMAP.md` — wave priorities and dependencies.
- `PROJECT_MANIFEST.md` — current strategy snapshot.
- `SESSION_HANDOFF.md` — mandatory instructions for the next architect.
- `OPEN_GATES_AND_DECISIONS.md` — decision and unresolved policy register.
- `docs/COMMERCIAL_MODEL_AND_INSTRUMENT_ENTITLEMENTS.md` — commercial offer and entitlement design.
- `docs/m3.5/COMPETENCY_DEVELOPMENT_BACKLOG.md` — wave-based delivery of the 105 approved competencies and 24 QCD work packages.

This record is the source of truth for the strategy change. If a historical plan conflicts with it, follow this record and update the plan through controlled revision rather than silently changing historical decision evidence.
