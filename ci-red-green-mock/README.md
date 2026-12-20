# Red → Green CI Example: Expedia `property_id=99001` & `--duplicate` Webhooks

A zero-dependency Node.js 22+ CI test pair demonstrating two classic travel API production bugs (**RED**) and how TravelKit's deterministic fixtures verify the fixes (**GREEN**):

1. **Expedia Rapid `property_id=99001` (`+12% price_changed`):** Proves that a naive booking client silently charges +12%, while the guarded client halts for explicit human re-confirmation.
2. **Duplicate Signed Webhook Replay (`npx @travelkit/mock-cli webhook --duplicate`):** Proves that a naive webhook receiver processes duplicate cancellations twice, while the idempotent HMAC-SHA256 receiver applies side effects exactly once.

## Run Locally or in CI (Zero Network, Zero API Keys)

```bash
cd ci-red-green-mock
npm test
```

## Pair with Live `@travelkit/mock-cli` (Optional)

```bash
# Terminal 1: start local contract-shaped sandboxes (pinned version)
npx @travelkit/mock-cli@0.1.0 --port 4010

# Terminal 2: fire a real duplicate signed webhook against localhost
npx @travelkit/mock-cli@0.1.0 webhook \
  --provider expedia-rapid \
  --event itinerary.hotel.cancel \
  --target http://127.0.0.1:3000/webhooks \
  --duplicate
```
