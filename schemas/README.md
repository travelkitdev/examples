# Normalized Travel JSON Schemas (`schemas/v1/`)

Fourteen **JSON Schema Draft 2020-12** contracts providing a canonical, supplier-agnostic data model for travel applications and AI agent tool outputs.

Browse the interactive docs and live validator at **https://travelkit.dev/schemas** and **https://travelkit.dev/tools/schema-validator**, or fetch any schema directly at **`https://travelkit.dev/schemas/v1/<name>.json`**.

---

## Included Schemas (14)

| File | Entity | Purpose |
| --- | --- | --- |
| [`common.json`](./v1/common.json) | Shared primitives | Decimal money (`amount` + ISO-4217 `currency`), ISO-8601 instants with timezone, coordinates, provenance |
| [`hotel.json`](./v1/hotel.json) | Hotel / Property | Canonical property identity, location, star rating, chain code, amenities and external supplier IDs |
| [`room.json`](./v1/room.json) | Room Type | Physical room category, bed setup, occupancy limits, view and accessibility attributes |
| [`rate.json`](./v1/rate.json) | Rate Plan | Board basis, base vs tax-inclusive total price, pay-at-property fees and restrictions |
| [`offer.json`](./v1/offer.json) | Commercial Offer | Time-bound sellable proposal with expiry timestamp, supplier identity and pricing breakdown |
| [`flight.json`](./v1/flight.json) | Flight Segment | Single flight segment (marketing vs operating carrier, terminals, aircraft, cabin, booking class, intermediate stops); multi-segment slices, `fareBrand` and `baggage` live in [`offer.json`](./v1/offer.json) |
| [`ancillary.json`](./v1/ancillary.json) | Ancillary Service | Optional add-ons (checked bags, seat selection, lounge access, priority boarding) |
| [`car-rental.json`](./v1/car-rental.json) | Car Rental | ACRISS/SIPP decoded vehicle attributes, fuel/mileage policy, deposit and excess |
| [`rail-journey.json`](./v1/rail-journey.json) | Rail Journey | Multi-leg rail itineraries with UIC/station codes, reservation requirements and carrier legs |
| [`activity.json`](./v1/activity.json) | Tour / Activity | Experiences, duration, meeting points, cancellation windows and inclusions |
| [`booking.json`](./v1/booking.json) | Booking / Order | Post-purchase reservation state, PNR/confirmation refs, ticket numbers and payment state |
| [`cancellation-policy.json`](./v1/cancellation-policy.json) | Cancellation Policy | Time-zone-aware penalty schedules with verbatim source policy quotes |
| [`webhook-event.json`](./v1/webhook-event.json) | Webhook Event | Idempotent event envelope for booking, schedule-change, cancellation and refund updates |
| [`error.json`](./v1/error.json) | Normalized Error | Retryability classification (`retryable`, `non_retryable`, `unknown_outcome`) and supplier error mapping |

Index manifest: [`v1/index.json`](./v1/index.json).

---

## Design Principles

1. **Strict object closure (`additionalProperties: false`):** Supplier-specific fields belong explicitly inside an `extensions` object so unexpected fields never silently hide typos.
2. **Exact decimal money:** Amounts never rely on ambiguous floats without an explicit ISO-4217 currency code.
3. **Explicit unknown (`null`):** Missing supplier facts remain `null` rather than being coerced to `false` or `0`.
4. **Source provenance:** Every normalized record can trace back to the supplier ID and timestamp that produced it.

## Validating with Ajv (Node.js)

```ts
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import common from "./v1/common.json" with { type: "json" };
import hotel from "./v1/hotel.json" with { type: "json" };

const ajv = new Ajv2020({ strict: true, allErrors: true });
addFormats(ajv);
ajv.addSchema(common);

const validate = ajv.compile(hotel);
console.log(validate(sampleHotelPayload), validate.errors);
```
