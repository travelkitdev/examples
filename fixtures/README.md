# Synthetic Travel Test Fixtures (`fixtures/`)

Realistic, deterministic JSON payloads conforming to TravelKit's normalized `v1` schemas (`../schemas/v1/`) for unit tests, contract tests, and AI agent evaluation suites.

## Included Fixtures

| File | Conforms To | Use Case |
| --- | --- | --- |
| [`flight-offer.json`](./flight-offer.json) | `schemas/v1/flight.json` + `offer.json` | Single-segment flight offer with timezones, fare family, baggage and offer expiry |
| [`hotel-offer.json`](./hotel-offer.json) | `schemas/v1/hotel.json` + `room.json` + `rate.json` | Normalized hotel offer with tax breakdown, board type and timezone-aware cancellation policy |

## Safety Rules

- All fixtures are **100% synthetic**—never commit real passenger PII, real PNR locators, real payment card numbers (PAN/CVV), or proprietary supplier API responses under restrictive terms.
- Validate any new fixture against [`../schemas/v1/`](../schemas/v1/) before opening a pull request.
