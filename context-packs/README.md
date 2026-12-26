# Travel Domain Context Packs (`context-packs/`)

Six modular, source-cited domain context packs for AI coding agents (`AGENTS.md`, `CLAUDE.md`, `.cursor/rules/`) and travel engineers.

**Skills** teach an agent *how to execute a task*; **Domain Context Packs** teach *how the travel industry works* — domain glossary definitions, non-negotiable business rules, and common anti-patterns.

> **Editorial disclosure:** Additional travel industry glossary background references the [Metasearch.dev Technical Glossary](https://metasearch.dev/glossary), a sister project operated by **Bobin Technology** (`bobin.tech`), which also operates TravelKit (Turkish edition: `metasearch.com.tr`).

Browse online at **https://travelkit.dev/context-packs** or fetch machine-readable JSON at **`https://travelkit.dev/context-packs/v1/index.json`**.

---

## Included Packs (6)

| Pack | Markdown (paste into `AGENTS.md`) | Machine JSON | Focus |
| --- | --- | --- | --- |
| **Hotel Distribution & Metasearch** | [`hotel-distribution.md`](./hotel-distribution.md) | [`hotel-distribution.json`](./hotel-distribution.json) | ARI, PMS, CRS, Channel Manager, OTA, Metasearch, Bedbank, Property Mapping, Rate Parity |
| **Hotel Inventory, Room Types & Pricing** | [`hotel-inventory-and-pricing.md`](./hotel-inventory-and-pricing.md) | [`hotel-inventory-and-pricing.json`](./hotel-inventory-and-pricing.json) | Room Type, Rate Plan, Occupancy Pricing, Base vs Total Price, CTA/CTD/MinLOS, Offer Fingerprint |
| **Flight Distribution, NDC, GDS & Ticketing** | [`flight-distribution.md`](./flight-distribution.md) | [`flight-distribution.json`](./flight-distribution.json) | GDS, IATA NDC, Offer & Order, PNR vs e-Ticket, Leg/Segment, Fare Families, Servicing |
| **Travel Payments, Settlement & Booking Safety** | [`travel-payments.md`](./travel-payments.md) | [`travel-payments.json`](./travel-payments.json) | Agency vs Merchant Model, MoR/SoR, Auth/Capture/Void/Refund, VCC, Idempotency, Sagas |
| **Agentic Travel Commerce & API Resilience** | [`agentic-travel-commerce.md`](./agentic-travel-commerce.md) | [`agentic-travel-commerce.json`](./agentic-travel-commerce.json) | MCP, A2A, ACP, AP2, Mandates, HITL, Look-to-Book, Latency Budgets, Circuit Breakers |
| **Travel Affiliate, Deep Links & Attribution** | [`travel-affiliate-and-attribution.md`](./travel-affiliate-and-attribution.md) | [`travel-affiliate-and-attribution.json`](./travel-affiliate-and-attribution.json) | Deep Links, Attribution Windows, Assisted Conversions, CPC/CPA/CPS, ROAS, Tour Operators |

## Attribution & License

- Additional glossary background references [Metasearch.dev Technical Glossary](https://metasearch.dev/glossary) (sister project operated by **Bobin Technology**, `bobin.tech`).
- Context Pack documentation and structured packs are licensed under **CC BY 4.0**.
