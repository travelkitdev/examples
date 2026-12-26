# Synthetic Travel Test Fixtures (`fixtures/`)

Realistic, deterministic JSON payloads conforming to TravelKit's normalized `v1` schemas (`../schemas/v1/`) for unit tests, contract tests, and AI agent evaluation suites.

## Included Fixtures

| File | Conforms To | Use Case |
| --- | --- | --- |
| [`flight-offer.json`](./flight-offer.json) | `schemas/v1/flight.json` + `offer.json` | Single-segment flight offer with timezones, fare family, baggage and offer expiry |
| [`hotel-offer.json`](./hotel-offer.json) | `schemas/v1/hotel.json` + `room.json` + `rate.json` | Normalized hotel offer with tax breakdown, board type and timezone-aware cancellation policy |
| [`rate-self-catering.json`](./rate-self-catering.json) | `schemas/v1/rate.json` | Normalized apartment rate with `self-catering` board basis, nightly breakdown and municipal pay-at-property tax |
| [`rate-ultra-all-inclusive.json`](./rate-ultra-all-inclusive.json) | `schemas/v1/rate.json` | Normalized resort rate with `ultra-all-inclusive` board basis, child occupancy age and tiered cancellation policy |
| [`iso-4217/`](./iso-4217/) | `schemas/v1/common.json` (`Money`) + `offer.json` | Valid and intentionally malformed `Money` / `Offer` pricing fixtures across `JPY` (0), `EUR`/`TRY` (2) and `KWD` (3) minor units, with an Ajv 2020 runner (`validate.mjs`) |

## ISO 4217 Minor-Unit Fixtures

The `iso-4217/` suite has its own `valid/` and `invalid/` fixture directories plus an Ajv Draft 2020-12 runner (`fixtures/iso-4217/validate.mjs`). See [`iso-4217/README.md`](./iso-4217/README.md) for the exact command.

## Safety Rules

- All fixtures are **100% synthetic**—never commit real passenger PII, real PNR locators, real payment card numbers (PAN/CVV), or proprietary supplier API responses under restrictive terms.
- Validate any new fixture against [`../schemas/v1/`](../schemas/v1/) before opening a pull request.
