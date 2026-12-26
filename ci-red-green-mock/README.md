# Red → Green CI Example: Expedia `property_id=99001`, `--duplicate` Webhooks & Hotelbeds `X-Signature`

A zero-dependency Node.js 22+ CI test suite demonstrating classic travel API production bugs (**RED**) and how TravelKit's deterministic fixtures verify the fixes (**GREEN**):

1. **Expedia Rapid `property_id=99001` (`+12% price_changed`):** Proves that a naive booking client silently charges +12%, while the guarded client halts for explicit human re-confirmation.
2. **Duplicate Signed Webhook Replay (`npx @travelkit/mock-cli webhook --duplicate`):** Proves that a naive webhook receiver processes duplicate cancellations twice, while the idempotent HMAC-SHA256 receiver applies side effects exactly once.
3. **Hotelbeds APItude 1.0 `X-Signature` (`SHA256(apiKey + secret + unixTimestamp)`):** Proves that a naive client sending a stale-timestamp or mismatched-secret signature gets `401 UNAUTHORIZED`, while a guarded client computing a fresh SHA-256 hex digest with Node.js Web Crypto gets `200 OK`. The offline test runs a local loopback server mirroring the `mock.travelkit.dev/hotelbeds` ±60s freshness window and uses synthetic demo credentials (`tk_hb_demo_key` / `tk_hb_demo_secret`) only.

## Run Locally or in CI (Zero Network, Zero API Keys)

```bash
cd ci-red-green-mock
npm test
```

## Pair with Live `@travelkit/mock-cli` (Optional)

```bash
# Terminal 1: start local contract-shaped sandboxes (pinned version)
npx @travelkit/mock-cli@0.2.3 --port 4010

# Terminal 2: fire a real duplicate signed webhook against localhost
npx @travelkit/mock-cli@0.2.3 webhook \
  --provider expedia-rapid \
  --event itinerary.hotel.cancel \
  --target http://127.0.0.1:3000/webhooks \
  --duplicate
```
