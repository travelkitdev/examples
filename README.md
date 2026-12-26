# TravelKit.dev Examples, Context Packs, Schemas & Reference Datasets

[![License: MIT](https://img.shields.io/badge/Code-MIT-0f766e.svg)](./LICENSE)
[![Data: CC BY 4.0](https://img.shields.io/badge/Data-CC%20BY%204.0-1e40af.svg)](./LICENSE-CC-BY-4.0)

Open-source travel integration hub maintained by **[TravelKit.dev](https://travelkit.dev)** (**not a booking broker or OTA**): ready-to-use **travel reference datasets (24)**, **AI Domain Context Packs (6)**, **Cursor Rules ([`cursor-rules/`](./cursor-rules/))**, **normalized Travel JSON Schemas (`v1`, 14)**, **Postman v2.1 Collection ([`postman/`](./postman/))**, **Red→Green Mock CI Example ([`ci-red-green-mock/`](./ci-red-green-mock/))**, **Node/Python/Go MCP Clients ([`mcp-clients/`](./mcp-clients/))**, **sample fixtures**, **API integration starters (9 providers)**, and **read-only agent templates (5)**.

See [`CONTRIBUTING.md`](./CONTRIBUTING.md) for contribution guidelines and [TravelKit Security Policy](https://github.com/travelkitdev/.github/blob/main/SECURITY.md) for security reporting.

---

## 1. Ready-to-Use Travel Reference Datasets (`datasets/`)

24 CC BY 4.0–licensed JSON lookup tables (full table & provenance in [`datasets/README.md`](./datasets/README.md)):

| Dataset | File | What’s Inside |
| --- | --- | --- |
| **Countries** | [`datasets/countries.json`](./datasets/countries.json) | 250 countries & territories (249 ISO 3166-1 entries + user-assigned `XK` for Kosovo) with alpha-2/alpha-3 codes, currency, calling code, region, **EU & Schengen flags** |
| **Currencies** | [`datasets/currencies.json`](./datasets/currencies.json) | 153 active ISO 4217 travel currencies with symbols and exact **minor units** (`0`, `2`, `3` decimals) |
| **Board Types (Meal Plans)** | [`datasets/board-types.json`](./datasets/board-types.json) | Standard hospitality meal plan codes (`RO`, `SC`, `BB`, `CB`, `AB`, `HB`, `HB+`, `FB`, `FB+`, `AI`, `SAI`, `UAI`) + Hotelbeds/Expedia/OTA aliases |
| **Cabin Classes** | [`datasets/cabin-classes.json`](./datasets/cabin-classes.json) | `economy`, `premium_economy`, `business`, `first` with IATA booking class letters & Duffel/Amadeus/Sabre/NDC enum mappings |
| **Passenger Types (PTC)** | [`datasets/passenger-types.json`](./datasets/passenger-types.json) | Standard IATA PTCs (`ADT`, `CHD`, `INF`, `INS`, `YTH`, `STU`, `SRC`, `MIL`) with age rules & seat occupancy |
| **Room Types** | [`datasets/room-types.json`](./datasets/room-types.json) | 14 normalized hotel room category codes (`SGL`, `DBL`, `TWN`, `KNG`, `QUN`, `TRP`, `QUD`, `JST`, `STE`, `FAM`, `STU`, `APT`, `VLA`, `DRM`) |
| **Major Hub Airports** | [`datasets/airports-major.json`](./datasets/airports-major.json) | 80 major global hub & tourism airports with IATA, ICAO, metro city codes (`LON`, `NYC`, `TYO`, `PAR`, `IST`) and IANA timezones |
| **Cancellation Policies** | [`datasets/cancellation-policies.json`](./datasets/cancellation-policies.json) | Standardized refundability and penalty classifications for flights, hotels and activities |
| **Airlines** | [`datasets/airlines.json`](./datasets/airlines.json) | 79 major global airlines with IATA/ICAO codes, ISO-2 country, global alliance (`star-alliance`, `oneworld`, `skyteam`, `none`), and carrier type |
| **Metro Area Codes** | [`datasets/metro-area-codes.json`](./datasets/metro-area-codes.json) | 36 multi-airport IATA metropolitan city codes & GDS pseudo-city codes (`LON`, `NYC`, `PAR`, `TYO`, `IST`, `MIL`, `ROM`, `WAS`, `CHI`, `SEL`, `OSA`, etc.) mapped to constituent airports |
| **Aircraft Types** | [`datasets/aircraft-types.json`](./datasets/aircraft-types.json) | 37 commercial passenger aircraft IATA/ICAO equipment codes with manufacturer, body class, and typical seat range |
| **Car ACRISS / SIPP Codes** | [`datasets/car-acriss-codes.json`](./datasets/car-acriss-codes.json) | Complete 4-position ACRISS/SIPP car rental taxonomy (Category, Type, Transmission/Drive, Fuel/AC) + 27 decoded composite codes |
| **IATA Meal Codes** | [`datasets/iata-meal-codes.json`](./datasets/iata-meal-codes.json) | 22 standard IATA SSR special meal codes (`VGML`, `VLML`, `KSML`, `MOML`, `GFML`, `DBML`, `CHML`, `BBML`, etc.) with dietary notes |
| **IATA SSR Codes** | [`datasets/iata-ssr-codes.json`](./datasets/iata-ssr-codes.json) | 25 standard IATA Special Service Request codes (`WCHR`, `WCHC`, `PETC`, `AVIH`, `UMNR`, `BSCT`, `DOCS`, `FQTV`, etc.) |
| **Hotel Chains** | [`datasets/hotel-chains.json`](./datasets/hotel-chains.json) | 49 major GDS 2-letter hotel brand/chain codes (`MC`, `HH`, `HI`, `HY`, `RT`, `IC`, `FS`, `MO`, etc.) with parent hospitality group |
| **Hotel & Room Amenities** | [`datasets/hotel-amenities.json`](./datasets/hotel-amenities.json) | 47 normalized property and room amenities mapped to OpenTravel (`HAC` / `RMA`) codes and 9 functional categories |
| **Major Rail Stations** | [`datasets/rail-stations-major.json`](./datasets/rail-stations-major.json) | 51 major international rail hubs across Europe (`UIC`), UK (`CRS`), US (`AMTRAK`), and Japan (`JR`) with WGS 84 coordinates and nearest airport |
| **Passenger Rights Rules** | [`datasets/passenger-rights-rules.json`](./datasets/passenger-rights-rules.json) | Machine-readable air passenger compensation, delay, care, and refund thresholds for `EU261`, `UK261`, `TR-SHY-YOLCU`, and `US-DOT` |
| **Travel Blocs** | [`datasets/travel-blocs.json`](./datasets/travel-blocs.json) | 10 major cross-border travel & entry blocs (`SCHENGEN`, `EU`, `EEA`, `CTA`, `GCC`, `MERCOSUR`, `ASEAN`, `ECOWAS`, `CARICOM`, `USMCA`) |
| **Travel Error Codes** | [`datasets/travel-error-codes.json`](./datasets/travel-error-codes.json) | 24 canonical supplier-agnostic travel error codes (`FARE_CHANGED`, `OFFER_EXPIRED`, `SUPPLIER_TIMEOUT`, etc.) with HTTP status, retryability, and agent action |
| **Property Types** | [`datasets/property-types.json`](./datasets/property-types.json) | 22 normalized accommodation property types mapped to OpenTravel (`PCT`) codes (Hotel, Resort, Aparthotel, Hostel, Villa, Ryokan, etc.) |
| **Flight & PNR Status Codes** | [`datasets/flight-status-codes.json`](./datasets/flight-status-codes.json) | 24 operational flight states (`SCHEDULED`, `DELAYED`, `DIVERTED`, etc.) and IATA/GDS PNR segment codes (`HK`, `HL`, `TK`, `UC`, `UN`, `HX`) |
| **Visa & Entry Types** | [`datasets/visa-types.json`](./datasets/visa-types.json) | 12 standardized international visa & entry classifications (Visa-Free, ETA/ESTA, eVisa, Visa on Arrival, Transit Visa, etc.) |
| **Major Cruise Ports** | [`datasets/cruise-ports-major.json`](./datasets/cruise-ports-major.json) | 36 major global cruise embarkation & call ports with UN/LOCODE, nearest airport IATA, transfer minutes and berth type (`docked` vs `tender`) |

### Quick Usage (TypeScript / Node.js)

```ts
import boardTypes from "./datasets/board-types.json" with { type: "json" };
import currencies from "./datasets/currencies.json" with { type: "json" };

const jpy = currencies.items.find((c) => c.code === "JPY");
// { code: "JPY", numeric: "392", name: "Japanese Yen", symbol: "¥", minorUnits: 0 }

const hb = boardTypes.items.find((b) => b.code === "HB");
// { code: "HB", name: "Half Board", mealsIncluded: ["breakfast", "dinner"], ... }
```

---

## 2. Normalized Travel JSON Schemas (`schemas/v1/`)

Versioned JSON Schemas (Draft 2020-12) for provider-agnostic travel data models (also hosted at https://travelkit.dev/schemas):

| Schema | File | Description |
| --- | --- | --- |
| **Schema Index** | [`schemas/v1/index.json`](./schemas/v1/index.json) | Machine-readable catalog of all v1 TravelKit JSON Schemas |
| **Common** | [`schemas/v1/common.json`](./schemas/v1/common.json) | Money, prices, taxes, timestamps, durations, coordinates, addresses, IATA/ISO primitives, extensions |
| **Flight** | [`schemas/v1/flight.json`](./schemas/v1/flight.json) | Flight segments, marketing/operating carriers, terminals, cabin, stops |
| **Hotel** | [`schemas/v1/hotel.json`](./schemas/v1/hotel.json) | Lodging properties, addresses, coordinates, star ratings, amenities |
| **Room** | [`schemas/v1/room.json`](./schemas/v1/room.json) | Room categories, bedding configurations, occupancy limits, size |
| **Rate** | [`schemas/v1/rate.json`](./schemas/v1/rate.json) | Nightly/total rates, board basis, payment terms, property-collected taxes |
| **Offer** | [`schemas/v1/offer.json`](./schemas/v1/offer.json) | Priced, expiring flight or hotel offers ready to book |
| **Booking** | [`schemas/v1/booking.json`](./schemas/v1/booking.json) | Confirmed reservation state, PNR/supplier confirmations, travelers, price |
| **Cancellation Policy** | [`schemas/v1/cancellation-policy.json`](./schemas/v1/cancellation-policy.json) | Refundability, free-cancellation deadlines, tiered penalty windows, verbatim text |
| **Activity** | [`schemas/v1/activity.json`](./schemas/v1/activity.json) | Tours, attractions, timed-entry tickets, meeting point, duration, inclusions/exclusions |
| **Car Rental** | [`schemas/v1/car-rental.json`](./schemas/v1/car-rental.json) | ACRISS vehicle class, pickup/drop-off stations, mileage & fuel policy, CDW/coverages, deposit |
| **Rail Journey** | [`schemas/v1/rail-journey.json`](./schemas/v1/rail-journey.json) | Multi-leg rail itineraries, UIC/CRS/Amtrak/JR station codes, train number, class, coach/seat, fare flexibility |
| **Ancillary** | [`schemas/v1/ancillary.json`](./schemas/v1/ancillary.json) | Checked bags, carry-on, seat selection, lounge pass, fast-track, travel eSIM, airport transfer |
| **Webhook Event** | [`schemas/v1/webhook-event.json`](./schemas/v1/webhook-event.json) | Idempotent lifecycle events (`booking.confirmed`, `flight.schedule_changed`, `flight.disrupted`, `payment.captured`, `refund.processed`, etc.) |
| **Error** | [`schemas/v1/error.json`](./schemas/v1/error.json) | Normalized travel error envelope aligned with `datasets/travel-error-codes.json` |

Sample payloads live in [`fixtures/`](./fixtures/) (`flight-offer.json`, `hotel-offer.json`, `rate-self-catering.json`, `rate-ultra-all-inclusive.json`).

---

## 3. Read-Only Travel Agent Templates (`agents/`)

Five starter agent architectures (each read-only by default, with explicit confirmation rules before any booking action):

- [`agents/flight-search-agent`](./agents/flight-search-agent/)
- [`agents/hotel-search-agent`](./agents/hotel-search-agent/)
- [`agents/trip-planner-agent`](./agents/trip-planner-agent/)
- [`agents/visa-checker-agent`](./agents/visa-checker-agent/)
- [`agents/activities-finder-agent`](./agents/activities-finder-agent/)

See [`agents/README.md`](./agents/README.md), [`schemas/README.md`](./schemas/README.md), and [`fixtures/README.md`](./fixtures/README.md) for detailed usage.

---

## 4. Travel Domain Context Packs (`context-packs/`)

Six modular domain context packs (`JSON` + paste-ready `Markdown` for `AGENTS.md` / `CLAUDE.md` / `.cursor/rules/`) covering hotel distribution, inventory & pricing, flight NDC/GDS, travel payments, agentic commerce, and affiliate attribution. Editorial concepts draw on the [Metasearch.dev Technical Glossary](https://metasearch.dev/glossary) (a sister project operated by Bobin Technology; Turkish edition at `metasearch.com.tr`). See [`context-packs/README.md`](./context-packs/README.md).

---

## 5. Travel API Integration Starters (`integrations/`)

Runnable, zero-dependency end-to-end booking clients for **9 travel API providers** (Expedia Rapid v3 Node.js & Python, Duffel Air v2, Hotelbeds 1.0, Booking.com Demand v3.1, GetYourGuide v1, Apaleo PMS v1, Airwallex Travel VCC v1, Rail Europe ERA v1, and Avis Budget Cars v2 ACRISS) tested against [`mock.travelkit.dev`](https://travelkit.dev/mock) (`travelkitdev/mock`). See [`integrations/README.md`](./integrations/README.md) for per-provider production endpoints, separate OAuth identity hosts, and contract notes.

---

## Ecosystem & License

- **Website & Docs:** https://travelkit.dev/docs
- **Contract-Shaped Mock API Sandboxes:** [`travelkitdev/mock`](https://github.com/travelkitdev/mock) (`https://travelkit.dev/mock`)
- **Agent Skills:** [`travelkitdev/skills`](https://github.com/travelkitdev/skills)
- **MCP Servers:** [`travelkitdev/mcp`](https://github.com/travelkitdev/mcp)
- **Submissions & Corrections:** [`travelkitdev/community`](https://github.com/travelkitdev/community)
- **License:** MIT for code, schemas, fixtures, agent templates and integration starters ([`LICENSE`](./LICENSE)); CC BY 4.0 for Reference Datasets (`datasets/`) and Domain Context Packs (`context-packs/`) ([`LICENSE-DATA.md`](./LICENSE-DATA.md), full legal text in [`LICENSE-CC-BY-4.0`](./LICENSE-CC-BY-4.0)).
