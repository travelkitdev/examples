# TravelKit.dev Postman Public Collection (v2.1)

Import `travelkit-catalog-and-mocks.postman_collection.json` directly into Postman, Bruno, Hoppscotch, or Insomnia to explore:

1. **TravelKit Catalog API v1 & Discovery** (`https://travelkit.dev/catalog/v1/*`, `/status.json`, `/apis.json`, `/.well-known/agent-skills/index.json`)
2. **Mock Platform Discovery & Signed Webhooks** (`https://mock.travelkit.dev/openapi.json`, `/_webhooks/events`, `/_webhooks/preview`)
3. **13 Contract-Shaped Travel API Sandboxes** pre-wired in this collection (`mock.travelkit.dev`):
   - **Expedia Group Rapid v3** (built-in Postman pre-request script auto-computes `EAN SHA-512` `Authorization` header!)
   - **Duffel Air API v2** (`Bearer` + `Duffel-Version: v2`)
   - **Hotelbeds Hotel API 1.0** (built-in Postman pre-request script auto-computes `SHA-256` `X-Signature`!)
   - **Booking.com Demand API v3.3** (`Bearer` + `X-Affiliate-Id`)
   - **GetYourGuide Partner API v1** (`X-Access-Token`)
   - **Apaleo PMS API v1** (auto-captures OAuth2 Bearer token from `/connect/token`)
   - **Airwallex Travel VCC Issuing v1** (auto-captures Bearer token from `/api/v1/authentication/login`)
   - **Rail Europe ERA API v1** (auto-captures OAuth2 token + `X-Point-Of-Sale`)
   - **Avis Budget Group Cars API v2** (auto-captures OAuth2 token + `client_id`)
   - **Amadeus Self-Service Compatibility v2** (auto-captures OAuth2 token)
   - **OCTO Standard Core v1** (`Bearer` + `Octo-Capabilities`)
   - **RateHawk / ETG API v3** (HTTP Basic auth)
   - **Airalo Partner eSIM API v2** (auto-captures OAuth2 token)

## Safety & Demo Credentials

- All pre-filled credentials (`tk_demo_key`, `duffel_test_tk_demo`, `tk_hb_demo_key`, etc.) are public synthetic demo credentials recognized exclusively by `mock.travelkit.dev`.
- **Never** put live partner credentials into this collection when targeting `mock.travelkit.dev` — strict auth mode automatically rejects non-demo keys.
- Prefer running completely offline? Change the collection variable `mockBaseUrl` to `http://127.0.0.1:4010` and start `npx @travelkit/mock-cli --port 4010`.
