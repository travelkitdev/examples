# TravelKit Reference Travel Datasets (`datasets/`)

Twenty-four clean, CC BY 4.0–licensed JSON lookup tables curated for travel applications, booking engines, metasearch pipelines, and AI agents.

All tables are also served live with zero authentication at **`https://travelkit.dev/datasets/v1/<name>.json`** (index: **`https://travelkit.dev/datasets/v1/index.json`**) and browsable at **https://travelkit.dev/datasets/reference**.

---

## Included Tables (24)

| File | Rows | Governing Standard / Reference | Summary |
| --- | :---: | --- | --- |
| [`countries.json`](./countries.json) | 214 | ISO 3166-1 (213 entries + user-assigned `XK`) / ISO 4217 | Global countries & territories with alpha-2/alpha-3 codes, primary currency, calling code, EU & Schengen flags (`XK`/`XKX` is user-assigned for Kosovo) |
| [`currencies.json`](./currencies.json) | 151 | ISO 4217 | Active global travel currencies with numeric codes, symbols and decimal minor-unit precision |
| [`airlines.json`](./airlines.json) | 76 | IATA / ICAO | Major global airlines with 2-letter IATA, 3-letter ICAO codes, alliances, carrier type and home country |
| [`airports-major.json`](./airports-major.json) | 80 | IATA / ICAO / IANA TZ | High-traffic global & tourism hub airports with IATA/ICAO codes, metro codes and IANA time zones |
| [`metro-area-codes.json`](./metro-area-codes.json) | 36 | IATA MAC & Primary City Codes | Multi-airport metropolitan city codes (`NYC`, `LON`, `TYO`, `IST`, `SFO`, `LAX`, `MIA`, etc.; with Sabre/ITA `gdsMultiAirportCode` MAC aliases `QSF`, `QLA`, `QMI` where applicable) mapped to airports |
| [`aircraft-types.json`](./aircraft-types.json) | 37 | IATA / ICAO Equipment | Commercial passenger aircraft types with IATA 3-char & ICAO 4-char designators |
| [`cabin-classes.json`](./cabin-classes.json) | 4 | IATA Cabin / RBD | Economy, Premium Economy, Business and First class mappings across major APIs |
| [`passenger-types.json`](./passenger-types.json) | 8 | IATA PTC | Standard Passenger Type Codes (`ADT`, `CHD`, `INF`, `INS`, `YTH`, `SRC`, etc.) |
| [`iata-meal-codes.json`](./iata-meal-codes.json) | 22 | IATA AIRIMP SSR | Standard 4-letter airline special meal codes (`VGML`, `KSML`, `MOML`, `GFML`, etc.) |
| [`iata-ssr-codes.json`](./iata-ssr-codes.json) | 25 | IATA AIRIMP SSR | Special Service Request codes for mobility, pets, unaccompanied minors and equipment |
| [`passenger-rights-rules.json`](./passenger-rights-rules.json) | 4 | EU 261/2004, UK261, SHGM SHY-YOLCU, US DOT 14 CFR | Machine-readable statutory thresholds, distance tiers and duty-of-care rules |
| [`board-types.json`](./board-types.json) | 12 | Hospitality / OTA conventions | Meal plans (`RO`, `BB`, `HB`, `FB`, `AI`, `UAI`, etc.) with common supplier aliases |
| [`room-types.json`](./room-types.json) | 14 | Hospitality / OTA conventions | Canonical hotel room categories with typical bed configurations and occupancy hints |
| [`hotel-amenities.json`](./hotel-amenities.json) | 47 | OpenTravel (OTA) HAC / RMA | Normalized property and room amenities mapped to OpenTravel codes |
| [`hotel-chains.json`](./hotel-chains.json) | 49 | GDS 2-Letter Chain Codes (HEDNA / Sabre / Amadeus) | Major hotel brand and master chain 2-letter GDS identifiers |
| [`cancellation-policies.json`](./cancellation-policies.json) | 6 | TravelKit Taxonomy | Normalized refundability & cancellation policy tiers across flights, hotels and activities |
| [`car-acriss-codes.json`](./car-acriss-codes.json) | 27 | ACRISS / SIPP | 4-position car rental classification matrix plus common decoded codes (`ECMR`, `SFAR`, etc.) |
| [`rail-stations-major.json`](./rail-stations-major.json) | 51 | UIC / UK CRS / Amtrak / JR | Major intercity and high-speed rail stations across Europe, North America and Japan |
| [`travel-blocs.json`](./travel-blocs.json) | 10 | ISO 3166-1 Regional Blocs | Major cross-border travel & entry blocs (Schengen, EU, EEA, GCC, Mercosur, etc.) |
| [`travel-error-codes.json`](./travel-error-codes.json) | 24 | TravelKit Taxonomy | Supplier-agnostic integration error codes (sold out, price changed, timeout, unknown outcome) |
| [`property-types.json`](./property-types.json) | 22 | OpenTravel Alliance (OTA) PCT | Normalized accommodation property classes (Hotel, Resort, Aparthotel, Hostel, Villa, Ryokan, etc.) |
| [`flight-status-codes.json`](./flight-status-codes.json) | 24 | IATA AIRIMP / GDS PNR | Operational flight states plus GDS PNR segment status codes (`HK`, `HL`, `TK`, `UC`, `UN`, `HX`, etc.) |
| [`visa-types.json`](./visa-types.json) | 12 | TravelKit Entry Taxonomy | Standardized visa and electronic travel authorization categories (Visa-Free, ETA/ESTA, eVisa, VoA, etc.) |
| [`cruise-ports-major.json`](./cruise-ports-major.json) | 36 | UN/LOCODE | Major global cruise embarkation & call ports with nearest airport IATA, transfer minutes and berth type |

---

## Data Provenance, Licensing & Accuracy

- **License & per-file provenance:** All 24 reference dataset tables in `datasets/` are licensed under **CC BY 4.0** (see [`../LICENSE-DATA.md`](../LICENSE-DATA.md)). Each JSON file includes top-level `license`, `lastVerified`, `standard`, `provenance`, and primary public `sources` URLs.
- **Scope of CC BY 4.0 vs. standard identifiers:** CC BY 4.0 applies to TravelKit's compilation, schema structure, metadata, and descriptive text. Underlying standardized codes and identifiers (IATA, ICAO, ISO, AIRIMP SSR/meal codes, ACRISS, OpenTravel, UN/LOCODE, UIC, etc.) remain facts and identifiers governed by their respective standards bodies; TravelKit claims no ownership over those standards and does not redistribute proprietary or member-gated standards databases.
- **Provenance:** These tables are compact, independently curated factual identifier subsets compiled for developer interoperability from public international standards (ISO 3166-1, ISO 4217, UN/LOCODE, IANA TZDB, UIC), official government/regulator publications (EU Regulation 261/2004, UK261 SI 2019/278, Turkish SHGM SHY-YOLCU Official Gazette No. 32748, US DOT 14 CFR Parts 250/259/260), and well-known travel-industry reference codes (IATA/ICAO/AIRIMP identifiers, ACRISS/SIPP matrix, OpenTravel OTA code categories, and GDS 2-letter hotel chain identifiers). TravelKit does not redistribute full commercial/member-gated IATA, GDS, or scraped third-party databases.
- **Notes on specific entries:**
  - `countries.json` includes Kosovo (`XK` / `XKX`), which is a widely used user-assigned temporary code (European Commission, SWIFT, CLDR) rather than an officially assigned ISO 3166-1 code.
  - `metro-area-codes.json` uses `SFO`, `LAX`, and `MIA` as `metroCode` (matching `airports-major.json` and `@travelkit/airports-mcp`) and records Sabre/ITA multi-airport city (MAC) aliases (`QSF`, `QLA`, `QMI`) under `gdsMultiAirportCode` (in official IATA airport assignments, `QSF` is Ain Arnat Airport in Sétif, Algeria).
  - `rail-stations-major.json` coordinates are approximate station WGS84 centroids rounded to 4 decimal places for distance estimation.

> **Disclaimer & Trademarks:** Regulatory rules (`passenger-rights-rules.json`) and airline/airport/chain tables change over time. Treat them as structured developer reference data—not legal advice—and verify time-sensitive entries against official primary sources. All supplier, airline, hotel, and standards names remain trademarks of their respective owners; TravelKit is not affiliated with or endorsed by any listed organization.

---

## Quick Usage

```bash
# Fetch directly from TravelKit.dev (zero auth)
curl -s https://travelkit.dev/datasets/v1/board-types.json | jq '.items[:3]'
```

```ts
// Import directly in Node / TypeScript
import boardTypes from "./board-types.json" with { type: "json" };
console.log(boardTypes.items.find((b) => b.code === "BB"));
```

## Contributing

Spotted an outdated code or missing hub? See [`../CONTRIBUTING.md`](../CONTRIBUTING.md) and include a primary standard or official source URL in your pull request.
