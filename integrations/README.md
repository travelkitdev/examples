# Travel API Integration Starters (`integrations/`)

Runnable, zero-dependency end-to-end booking clients for **9 travel API providers** built against **[TravelKit Mock Platform](https://travelkit.dev/mock)** (`https://mock.travelkit.dev`).

> **Contract-Shaped Sandbox Notice:** These sandboxes simulate realistic travel API lifecycles (auth, search, re-price/preview, booking, cancellation, webhooks) for local development and CI testing. Moving to production requires your live credentials, `TRAVELKIT_ALLOW_LIVE=true`, and—for providers with separate identity hosts or sandbox-only simulation endpoints (noted below)—adjusting provider-specific auth URLs and full production schemas.
>
> **Unofficial / Not Affiliated:** These integration starters are independent developer examples built from publicly accessible documentation. TravelKit is not affiliated with, sponsored by, or endorsed by any listed provider; all provider names and trademarks belong to their respective owners.

## Included Starters (9 Providers)

| Integration | Category | Files | Default Mock Base URL | Production / Sandbox Notes | API Reference |
|---|---|---|---|---|---|
| **Expedia Rapid v3** | Lodging OTA | [`expedia-rapid-v3/booking-flow.mjs`](./expedia-rapid-v3/booking-flow.mjs), [`booking_flow.py`](./expedia-rapid-v3/booking_flow.py) | `https://mock.travelkit.dev/expedia-rapid` | `https://api.ean.com` (test: `https://test.ean.com`; `/v3/*` paths align) | [API Docs](https://travelkit.dev/apis/expedia-group-rapid-api) |
| **Duffel Air v2** | Flights NDC | [`duffel-v2/flight-booking-flow.mjs`](./duffel-v2/flight-booking-flow.mjs) | `https://mock.travelkit.dev/duffel` | `https://api.duffel.com` (`/air/*` paths align; live instant balance orders require TTY confirmation or `TRAVELKIT_CONFIRM_LIVE_PAYMENT=yes`) | [API Docs](https://travelkit.dev/apis/duffel-api) |
| **Hotelbeds 1.0** | Bedbank B2B | [`hotelbeds-1.0/bedbank-booking-flow.mjs`](./hotelbeds-1.0/bedbank-booking-flow.mjs) | `https://mock.travelkit.dev/hotelbeds` | `https://api.hotelbeds.com` (test/evaluation: `https://api.test.hotelbeds.com`; `/hotel-api/1.0/*` paths align) | [API Docs](https://travelkit.dev/apis/hotelbeds-api-suite) |
| **Booking.com Demand v3.1 (legacy contract)** | Lodging Affiliate | [`booking-com-v3/demand-booking-flow.mjs`](./booking-com-v3/demand-booking-flow.mjs) | `https://mock.travelkit.dev/booking-com` | `https://demandapi.booking.com` (sandbox: `https://demandapi-sandbox.booking.com`; live API is v3.3, starter models v3.1 `/3.1/*` with `booker` included) | [API Docs](https://travelkit.dev/apis/booking-com-demand-api) |
| **GetYourGuide Partner v1** | Tours & Activities | [`getyourguide-v1/activity-booking-flow.mjs`](./getyourguide-v1/activity-booking-flow.mjs) | `https://mock.travelkit.dev/getyourguide` | `https://api.getyourguide.com` (mock simplifies cart/booking schemas vs full GYG Partner spec) | [API Docs](https://travelkit.dev/apis/getyourguide-partner-api) |
| **Apaleo PMS v1** | Hospitality PMS | [`apaleo-v1/pms-reservation-flow.mjs`](./apaleo-v1/pms-reservation-flow.mjs) | `https://mock.travelkit.dev/apaleo` | `https://api.apaleo.com` + separate OAuth host `APALEO_IDENTITY_URL=https://identity.apaleo.com` | [API Docs](https://travelkit.dev/apis/apaleo-pms-api) |
| **Airwallex Issuing v1** | Travel VCC Payments | [`airwallex-v1/travel-vcc-flow.mjs`](./airwallex-v1/travel-vcc-flow.mjs) | `https://mock.travelkit.dev/airwallex` | `https://api.airwallex.com` (transaction simulation endpoint is sandbox-only at `api-demo.airwallex.com`; `cards/create` requires additional cardholder/program fields in live) | [API Docs](https://travelkit.dev/apis/airwallex-api) |
| **Rail Europe ERA v1** | High-Speed Rail | [`rail-europe-v1/rail-booking-flow.mjs`](./rail-europe-v1/rail-booking-flow.mjs) | `https://mock.travelkit.dev/rail-europe` | `https://api.era.raileurope.com` + separate OAuth host `ERA_AUTH_URL=https://auth.era.raileurope.com` (`/oauth20/token`, form-encoded) | [API Docs](https://travelkit.dev/apis/rail-europe-era-api) |
| **Avis Budget Cars v2** | Car Rental (ACRISS) | [`avis-budget-v2/car-rental-flow.mjs`](./avis-budget-v2/car-rental-flow.mjs) | `https://mock.travelkit.dev/avis-budget` | `https://stage.abgapiservices.com` (staging; production URL assigned upon partner approval) | [API Docs](https://travelkit.dev/apis/avis-budget-api) |

## Running Locally Against `travelkit-mock` CLI (Offline)

```bash
# Terminal 1: start all 13 contract-shaped sandboxes locally on port 4010
npx @travelkit/mock-cli --port 4010

# Terminal 2: run any starter against localhost (or omit BASE_URL to hit mock.travelkit.dev)
EXPEDIA_BASE_URL=http://127.0.0.1:4010/expedia-rapid node integrations/expedia-rapid-v3/booking-flow.mjs
EXPEDIA_BASE_URL=http://127.0.0.1:4010/expedia-rapid python3 integrations/expedia-rapid-v3/booking_flow.py
DUFFEL_BASE_URL=http://127.0.0.1:4010/duffel node integrations/duffel-v2/flight-booking-flow.mjs
HOTELBEDS_BASE_URL=http://127.0.0.1:4010/hotelbeds node integrations/hotelbeds-1.0/bedbank-booking-flow.mjs
BOOKING_BASE_URL=http://127.0.0.1:4010/booking-com node integrations/booking-com-v3/demand-booking-flow.mjs
GYG_BASE_URL=http://127.0.0.1:4010/getyourguide node integrations/getyourguide-v1/activity-booking-flow.mjs
APALEO_BASE_URL=http://127.0.0.1:4010/apaleo node integrations/apaleo-v1/pms-reservation-flow.mjs
AIRWALLEX_BASE_URL=http://127.0.0.1:4010/airwallex node integrations/airwallex-v1/travel-vcc-flow.mjs
ERA_BASE_URL=http://127.0.0.1:4010/rail-europe node integrations/rail-europe-v1/rail-booking-flow.mjs
ABG_BASE_URL=http://127.0.0.1:4010/avis-budget node integrations/avis-budget-v2/car-rental-flow.mjs
```

## Testing Edge Cases (Magic Fixtures)

Pass `PROPERTY_ID=99001` (Expedia Rapid), `HOTEL_CODE=99001` (Hotelbeds), `DESTINATION=PC1` (Duffel), `PICKUP_LOCATION=RATECHG` (Avis Budget), `ACCOMMODATION_ID=99001` (Booking.com), `TOUR_ID=99001` (GetYourGuide), `PROPERTY_ID=TKPC` with `MAX_TOTAL_AMOUNT` (Apaleo), or `DESTINATION_CODE=99001` (Rail Europe) to exercise `price_changed` handling, or `99002` / `SO1` / `SOLDOUT` / `TKSO` for `sold_out`.

## Live Write & Payment Safety Gate (All 10 Starters)

In mock mode (`mock.travelkit.dev`, `localhost`, or `127.0.0.1`), every starter runs end-to-end with zero prompts. When pointed at a non-mock host, `TRAVELKIT_ALLOW_LIVE=true` alone only unlocks read/search requests — every live state-changing step (creating bookings, issuing virtual cards, confirming rail checkout, or cancelling reservations) enforces a second explicit confirmation gate:

- **Interactive TTY:** prompts you with the target host and action details and aborts unless you type `yes` (default: No).
- **Non-interactive shells / CI:** aborts by default unless `TRAVELKIT_CONFIRM_LIVE_WRITE=yes` (or `TRAVELKIT_CONFIRM_LIVE_PAYMENT=yes` for Duffel Air v2) is explicitly set.

> **Verification scope:** CI runs syntax checks on all 10 integration starters (`node --check` / `python3 -m py_compile`) plus schema/dataset checks and unit tests on the 5 agent templates; live third-party provider transactions are not executed in CI.
