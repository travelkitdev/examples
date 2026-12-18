# TravelKit Context Pack: Hotel Distribution & Metasearch

> How hotel inventory flows from PMS and CRS through channel managers, OTAs, bedbanks and metasearch feeds.
> Version: 1.0.0 · Updated: 2026-12-12 · License: CC-BY-4.0
> Canonical URL: https://travelkit.dev/context-packs/hotel-distribution
> Machine JSON: https://travelkit.dev/context-packs/v1/hotel-distribution.json

## Core Domain Glossary

- **ARI** (Availability, Rates & Inventory): The live operational state of sellable hotel rooms, nightly prices and stay restrictions synced across distribution channels.
- **PMS** (Property Management System): The core on-property operations system managing reservations, room assignments, check-in/out, guest folios and billing.
- **CRS** (Central Reservation System): A centralized platform managing hotel inventory, rate plans, availability and bookings across chains, call centers and distribution channels.
- **Channel Manager** (Distribution sync layer): Connectivity middleware that synchronizes ARI from a PMS or CRS out to OTAs, metasearch partners and bedbanks while flowing bookings back.
- **OTA** (Online Travel Agency): An online travel intermediary that aggregates supplier inventory and typically owns checkout, customer service and payment collection.
- **Metasearch** (Travel comparison layer): A comparison layer (such as Google Hotels, Trivago or Kayak) that normalizes offers from OTAs and direct hotel channels side by side in one search context.
- **Bedbank** (B2B accommodation wholesaler): A B2B accommodation wholesaler that contracts hotel inventory at net rates and redistributes it to OTAs, tour operators and travel agencies.
- **Wholesaler** (B2B inventory intermediary): A B2B intermediary acquiring contracted travel inventory on net terms for redistribution, often with strict opaque or package-only selling clauses.
- **Direct Booking** (Supplier-owned booking): A reservation completed directly on the hotel's own booking engine or CRS rather than through an OTA intermediary.
- **Property Mapping** (Entity resolution): Determining whether hotel records from different suppliers refer to the exact same physical property so offers can be deduplicated and compared.
- **Canonical ID** (Stable internal identity): A stable internal property identifier that persists even when supplier codes change; external supplier IDs map to it in a cross-reference table.
- **Rate Parity** (Channel price alignment): Alignment of genuinely comparable hotel offers across channels; valid only when room type, board basis, occupancy, taxes and cancellation rules match.

## Non-Negotiable Business Rules

- **HD-01 — Never use a supplier ID as your primary key:** Store an immutable internal Canonical ID and maintain a many-to-one mapping table from `(supplier, supplierPropertyId)` to `canonicalPropertyId`. *Why:* Suppliers merge, deprecate codes or supply duplicate listings; tying URLs or bookings to a single supplier ID causes irreversible breakage.
- **HD-02 — Compare parity on identical commercial terms only:** Only evaluate rate parity when property, room category, board basis, adult/child occupancy, currency, tax inclusivity and cancellation deadline match. *Why:* Comparing a pre-tax non-refundable room-only rate against a tax-inclusive refundable breakfast rate produces false parity alerts.
- **HD-03 — Respect wholesaler B2B / package-only distribution rules:** Tag bedbank and wholesaler inventory with contract distribution flags (retail, package-only, closed user group) and never leak net rates to public metasearch feeds. *Why:* Publishing contracted net rates on public metasearch violates supplier agreements and triggers immediate API revocation.
- **HD-04 — Separate static hotel master feeds from dynamic ARI:** Sync property content (names, geo, amenities, photos) on a daily/weekly cadence, while querying or pushing ARI with short freshness TTLs and changed-pricing hints. *Why:* Bundling static content into live search responses inflates latency and payload size, while over-caching ARI produces stale prices and failed bookings.

## Anti-Patterns to Avoid

- **Avoid:** Deduplicating hotels across suppliers by exact hotel name string matching. → *Risk:* Chains with identical brand names in the same city merge incorrectly while slight spelling variants split into duplicate listings. → **Do instead:** Combine geo-distance thresholds, normalized street addresses, phone/chain codes and external mapping IDs (e.g. GIATA) with human review for low-confidence pairs.
- **Avoid:** Treating PMS, CRS and Channel Manager as interchangeable APIs. → *Risk:* Writing reservations directly into a channel manager or reading static content from a PMS fails across multi-property hotel groups. → **Do instead:** Model each layer explicitly: PMS owns on-property folios/check-in, CRS owns central rate/inventory truth, and Channel Manager synchronizes ARI.
- **Avoid:** Treating cached metasearch prices as guaranteed bookable rates. → *Risk:* High post-click price mismatch rates, user abandonment and metasearch price-accuracy penalties. → **Do instead:** Use cached indicative prices for discovery only and always execute a live availability and reprice call before checkout.

## Primary References

- [TravelKit Normalized Hotel & Offer JSON Schemas (v1)](https://travelkit.dev/schemas/hotel) — Canonical JSON Schema Draft 2020-12 definitions for normalized hotel entities
