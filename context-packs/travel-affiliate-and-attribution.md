# TravelKit Context Pack: Travel Affiliate, Deep Links & Attribution

> Context-preserving deep links, CPC/CPA/CPS economics, attribution windows, postbacks and packaged travel distribution.
> Version: 1.0.0 · Updated: 2026-12-12 · License: CC-BY-4.0
> Canonical URL: https://travelkit.dev/context-packs/travel-affiliate-and-attribution
> Machine JSON: https://travelkit.dev/context-packs/v1/travel-affiliate-and-attribution.json

## Core Domain Glossary

- **Deep Link** (Context-preserving URL): A parameterized referral URL sending the traveler directly to the exact selected hotel, flight or activity with dates, occupancy, currency and tracking IDs intact.
- **Landing Page** (Post-click destination): The provider checkout or offer page opened after a referral click; HTTP 200 alone is insufficient if the preselected dates, room or price fail to match.
- **Attribution** (Conversion credit): The ruleset assigning booking commission credit across clicks, sessions, sub-IDs and marketing touchpoints.
- **Attribution Window** (Conversion eligibility period): The lookback duration (e.g. session-only, 7 days, 30 days) during which a downstream booking remains eligible for referral credit after a click.
- **Assisted Conversion** (Multi-touch contribution): A discovery touchpoint that influenced a travel booking without being the final click before checkout—common in long-lead trip planning.
- **Conversion Tracking** (Outcome measurement): End-to-end measurement of bookings, modifications, cancellations and net revenue tied back to stable click IDs and server-to-server postbacks.
- **CPC** (Cost Per Click): Performance pricing charged per outbound offer click regardless of whether the traveler completes a booking.
- **CPA** (Cost Per Acquisition): Performance pricing paid per confirmed or completed booking acquisition, heavily impacted by attribution windows and cancellation policies.
- **CPS** (Cost Per Sale): Percentage or fixed fee tied to a commercially completed sale; in travel, payout usually matures only after stay/departure completes without cancellation.
- **Commission** (Revenue share): Partner revenue share calculated on net or gross booking value; must distinguish gross booked commission from net post-cancellation payout.
- **ROAS** (Return on Ad Spend): Revenue returned per unit of paid media spend; in travel, net contribution margin ROAS after cancellations is far more reliable than gross booking ROAS.
- **Tour Operator** (Packaged travel organizer): A travel organizer contracting and bundling accommodation, flights, transfers and excursions into dynamic or fixed package holidays.

## Non-Negotiable Business Rules

- **TA-01 — Preserve complete search context in every outbound deep link:** Include canonical property/route ID, ISO dates, exact adult/child occupancy, currency, locale and a unique `subId`/`clickId` on every outbound referral URL. *Why:* Sending travelers to a generic homepage forces them to re-enter dates and cuts click-to-book conversion dramatically.
- **TA-02 — Track matured net bookings, not just initial booking webhooks:** Model affiliate conversions through `PENDING -> CONFIRMED -> STAYED/MATURED` or `CANCELLED`, reconciling final payouts after check-out or departure. *Why:* Free-cancellation hotel rates often experience 25–40% cancellation rates; optimizing bids on raw unmatured bookings destroys unit economics.
- **TA-03 — Never let affiliate commission silently bias technical recommendations:** Disclose affiliate relationships visibly (`rel="sponsored"` / disclosure notice) and keep objective ranking criteria separate from commercial payout rates. *Why:* Hidden commercial bias violates consumer-protection rules (FTC/EU) and erodes developer and traveler trust.
- **TA-04 — Verify partner AI/agent redistribution terms before wrapping affiliate links in an LLM:** Check each affiliate programme's permitted channels (web, app, AI assistant, email, paid search brand bidding) before emitting links from an AI agent. *Why:* Many travel affiliate programmes restrict automated agents, incentivized traffic or trademark bidding and forfeit unpaid commissions on violation.

## Anti-Patterns to Avoid

- **Avoid:** Evaluating travel metasearch or affiliate campaigns by CTR alone. → *Risk:* Misleading low teaser prices produce high CTR and high CPC spend with dismal downstream booking conversion. → **Do instead:** Measure net contribution per click by linking `clickId` through conversion tracking and post-stay reconciliation.
- **Avoid:** Hardcoding raw partner URLs without validating currency and locale parameters. → *Risk:* Users in Europe land on USD pages or wrong languages, causing immediate checkout abandonment. → **Do instead:** Generate deep links via a tested URL builder that normalizes ISO-4217 currency, BCP-47 locale and URL-encoded query parameters.
- **Avoid:** Relying exclusively on third-party browser cookies for attribution. → *Risk:* Safari ITP, mobile webviews and AI-assistant handoffs drop cookie attribution, losing 30%+ of earned commissions. → **Do instead:** Pass explicit click/sub-ID parameters in deep links and reconcile via server-to-server postback webhooks or partner reporting APIs.

## Primary References

- [TravelKit Travel Affiliate Programmes Directory](https://travelkit.dev/affiliate) — Source-verified directory of 13 travel affiliate programmes across flights, hotels, activities, eSIM and insurance
