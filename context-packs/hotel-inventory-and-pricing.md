# TravelKit Context Pack: Hotel Inventory, Room Types & Pricing

> Normalized semantics for room types, rate plans, occupancy pricing, stay restrictions, taxes and offer comparison.
> Version: 1.0.0 · Updated: 2026-12-12 · License: CC-BY-4.0
> Canonical URL: https://travelkit.dev/context-packs/hotel-inventory-and-pricing
> Machine JSON: https://travelkit.dev/context-packs/v1/hotel-inventory-and-pricing.json

## Core Domain Glossary

- **Room Type** (Accommodation product): The physical accommodation class within a hotel (e.g. Standard King, Junior Suite); stable identity and bed/occupancy semantics matter more than marketing titles.
- **Rate Plan** (Commercial rate rules): Commercial rules attached to a room type governing cancellation deadlines, board/meal inclusions, payment timing, promotions and guest eligibility.
- **Occupancy Pricing** (Guest-dependent pricing): A pricing model where room prices change based on adult count, child count and exact child ages rather than a flat per-room nightly rate.
- **Base Rate** (Pre-tax/base price): The underlying room price before taxes, city/tourist levies and mandatory resort fees; displaying it as the final payable total causes severe price-accuracy failures.
- **Total Price** (All-in payable price): The full mandatory amount payable by the traveler across the entire stay including taxes and mandatory fees, distinguishing online prepaid charges from pay-at-property fees.
- **Derived Rate** (Parent-based pricing rule): A rate plan whose price is calculated dynamically from a parent rate plan using a fixed amount or percentage offset (such as non-refundable -10% off BAR).
- **Conditional Rate** (Eligibility-restricted offer): A restricted rate plan available only when the user satisfies loyalty membership, mobile device, point-of-sale geography or closed-user-group rules.
- **CTA** (Closed to Arrival): A stay restriction forbidding check-in on a specific calendar date even when the room remains available for guests already staying through that date.
- **CTD** (Closed to Departure): A stay restriction forbidding check-out on a specific calendar date.
- **MinLOS** (Minimum Length of Stay): A restriction requiring a stay to span at least N consecutive nights for a given arrival date and rate plan.
- **Offer Fingerprint** (Comparable offer identity): A deterministic comparison key capturing property, normalized room class, occupancy, board basis, cancellation tier and currency so equivalent offers can be grouped.
- **Stale Price** (Outdated rate): A cached or feed rate that has drifted from live supplier state, creating post-click mismatch and checkout failures.

## Non-Negotiable Business Rules

- **HP-01 — Always normalize taxes and mandatory property fees into total stay price:** Store `baseAmount`, `taxesIncluded`, `mandatoryFeesPayableAtProperty`, `totalStayAmount`, `currency` and `nights` separately, and sort comparisons by all-in `totalStayAmount`. *Why:* Suppliers mix per-night pre-tax quotes with multi-night all-in quotes; raw numeric comparison systematically ranks fee-heavy offers unfairly at the top.
- **HP-02 — Pass exact child ages on every search and reprice call:** Never collapse children into an adult count or omit ages; propagate exact `childAges: number[]` through search, cache keys, deep links and booking. *Why:* Child age cutoffs vary by property (e.g. 0–5 free, 6–11 half-board supplement, 12+ adult rate); wrong ages cause invalid quotes or check-in surcharges.
- **HP-03 — Evaluate stay restrictions on check-in/out boundaries, not just nightly availability:** Check `CTA` on check-in date, `CTD` on check-out date, and `MinLOS`/`MaxLOS` against total stay length before declaring a rate plan sellable. *Why:* A room with >0 inventory on every night is still unbookable if arrival falls on a CTA date or stay length is below MinLOS.
- **HP-04 — Normalize cancellation deadlines to UTC with hotel-local reference:** Convert supplier cancellation cutoffs into ISO-8601 timestamps with explicit timezone offsets and apply a safety buffer before advertising 'Free cancellation'. *Why:* Hotel policies frequently state '24 hours before 15:00 local property time'; ignoring property timezone causes unexpected no-show penalties.

## Anti-Patterns to Avoid

- **Avoid:** Multiplying a 1-night quote by `nights` to estimate a multi-night stay. → *Risk:* Misses weekday/weekend rate spikes, length-of-stay discounts, MinLOS rules and per-stay fixed cleaning/resort fees. → **Do instead:** Always query and cache rates for the exact `(checkIn, checkOut, occupancy)` tuple.
- **Avoid:** Comparing room offers solely by supplier marketing room name. → *Risk:* 'Deluxe Double Room' from Supplier A (Room Only, Non-Refundable) gets ranked against 'Deluxe Double Room' from Supplier B (Breakfast Included, Free Cancellation). → **Do instead:** Compute a structured Offer Fingerprint using normalized room class, bed type, board code (RO/BB/HB/FB/AI), occupancy and cancellation tier.
- **Avoid:** Ignoring currency minor units and floating-point arithmetic. → *Risk:* Rounding errors on zero-decimal currencies (JPY, KRW) or multi-night splits trigger payment mismatches. → **Do instead:** Store monetary amounts as integer minor units or fixed-precision strings with explicit ISO-4217 currency codes.

## Primary References

- [TravelKit Reference Datasets: Board Types & Room Types](https://travelkit.dev/datasets/reference/board-types) — CC BY 4.0 lookup tables for standardized meal plans and room categories
