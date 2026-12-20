import assert from "node:assert/strict";
import test from "node:test";

import {
  createIdempotentWebhookProcessor,
  createNaiveWebhookProcessor,
  hmacSha256Hex,
  naiveBookAfterPriceCheck,
  safeBookAfterPriceCheck,
} from "../src/booking-client.mjs";

test("RED -> GREEN #1: Expedia Rapid property_id=99001 (+12% price_changed) must never auto-book without re-confirmation", async () => {
  const priceCheck99001 = {
    status: "price_changed",
    property_id: "99001",
    quoted_total: "250.00",
    new_total: "280.00",
    links: { book: { href: "/v3/itineraries?token=tk_book_99001" } },
  };

  let naiveCharges = 0;
  await naiveBookAfterPriceCheck(priceCheck99001, async (req) => {
    naiveCharges++;
    return { itinerary_id: "9001", charged: req.chargedTotal };
  });
  // RED bug demonstrated: naive client charged customer +12% silently!
  assert.equal(naiveCharges, 1);

  let safeCharges = 0;
  const blocked = await safeBookAfterPriceCheck(priceCheck99001, async () => {
    safeCharges++;
    return { itinerary_id: "9002" };
  });
  // GREEN guard: booking blocked until explicit human re-confirmation
  assert.equal(safeCharges, 0);
  assert.equal(blocked.booked, false);
  assert.equal(blocked.status, "reconfirmation_required");
  assert.equal(blocked.deltaPct, 12);

  // GREEN after explicit re-confirmation: booking proceeds cleanly
  const approved = await safeBookAfterPriceCheck(
    priceCheck99001,
    async (req) => {
      safeCharges++;
      return { itinerary_id: "9003", charged: req.chargedTotal };
    },
    { userReconfirmed: true },
  );
  assert.equal(safeCharges, 1);
  assert.equal(approved.booked, true);
  assert.equal(approved.charged, "280.00");
});

test("RED -> GREEN #2: Duplicate signed webhook replay (--duplicate) must execute side effects exactly once", async () => {
  const secret = "whsec_tk_demo";
  const ts = 1_790_000_000;
  const rawBody = JSON.stringify({
    event_id: "evt_tk_dup_001",
    event_type: "itinerary.hotel.cancel",
    itinerary_id: "9001827364512",
  });
  const sig = await hmacSha256Hex(secret, `${ts}.${rawBody}`);
  const headers = {
    Authorization: `EAN-WEBHOOK signature=${sig},timestamp=${ts}`,
    "X-TravelKit-Event-Id": "evt_tk_dup_001",
  };

  // RED bug demonstrated: naive handler applies duplicate cancellation twice!
  const naive = createNaiveWebhookProcessor();
  await naive.handle(headers, rawBody);
  await naive.handle(headers, rawBody);
  assert.equal(naive.applied.length, 2);

  // GREEN fix: rejects tampered signature and deduplicates identical --duplicate delivery
  const safe = createIdempotentWebhookProcessor(secret);
  const bad = await safe.handle({ Authorization: "EAN-WEBHOOK signature=0000,timestamp=1" }, rawBody);
  assert.equal(bad.status, 401);

  const first = await safe.handle(headers, rawBody);
  const replay = await safe.handle(headers, rawBody);
  assert.equal(first.applied, true);
  assert.equal(replay.applied, false);
  assert.equal(replay.duplicate, true);
  assert.equal(safe.applied.length, 1);
});
