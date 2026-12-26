import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";

import {
  createIdempotentWebhookProcessor,
  createNaiveWebhookProcessor,
  guardedHotelbedsSearch,
  hmacSha256Hex,
  hotelbedsXSignature,
  naiveBookAfterPriceCheck,
  naiveHotelbedsSearch,
  safeBookAfterPriceCheck,
  verifyHotelbedsSignature,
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

  // GREEN fix: rejects tampered signature, rejects stale timestamps, ignores unsigned header spoofing, and deduplicates --duplicate
  const safe = createIdempotentWebhookProcessor(secret, { nowSeconds: () => ts + 10 });
  const bad = await safe.handle({ Authorization: "EAN-WEBHOOK signature=0000,timestamp=1" }, rawBody);
  assert.equal(bad.status, 401);

  const staleTs = ts - 3600;
  const staleSig = await hmacSha256Hex(secret, `${staleTs}.${rawBody}`);
  const staleRes = await safe.handle(
    { Authorization: `EAN-WEBHOOK signature=${staleSig},timestamp=${staleTs}` },
    rawBody,
  );
  assert.equal(staleRes.status, 401);
  assert.equal(staleRes.error, "timestamp_out_of_window");

  const first = await safe.handle(headers, rawBody);
  // Changing unsigned X-TravelKit-Event-Id header must NOT bypass deduplication of the signed payload event_id
  const spoofedReplay = await safe.handle(
    { ...headers, "X-TravelKit-Event-Id": "evt_unsigned_bypass_attempt" },
    rawBody,
  );
  assert.equal(first.applied, true);
  assert.equal(spoofedReplay.applied, false);
  assert.equal(spoofedReplay.duplicate, true);
  assert.equal(safe.applied.length, 1);
});

test("RED -> GREEN #3: Hotelbeds APItude 1.0 X-Signature rejects stale/mismatched signatures and accepts fresh SHA-256 Web Crypto digest", async () => {
  const apiKey = "tk_hb_demo_key";
  const secret = "tk_hb_demo_secret";
  const payload = {
    stay: { checkIn: "2027-06-10", checkOut: "2027-06-13" },
    occupancies: [{ rooms: 1, adults: 2, children: 0 }],
    hotels: { hotel: [10001] },
  };

  // SHA256("tk_hb_demo_key" + "tk_hb_demo_secret" + unixSeconds) static vector
  assert.equal(
    await hotelbedsXSignature(apiKey, secret, 1_798_216_101),
    "860914d314f8ecd28feed50658e7895f4655a6bda0b3cf4349e81f23e579416f",
  );
  assert.equal(
    await verifyHotelbedsSignature({
      apiKey,
      secret,
      signature: "860914d314f8ecd28feed50658e7895f4655a6bda0b3cf4349e81f23e579416f",
      nowSeconds: 1_798_216_101,
    }),
    true,
  );
  assert.equal(
    await verifyHotelbedsSignature({
      apiKey,
      secret,
      signature: await hotelbedsXSignature(apiKey, secret, 1_798_216_101 - 3600),
      nowSeconds: 1_798_216_101,
    }),
    false,
  );

  // Local loopback stand-in for the mock.travelkit.dev/hotelbeds contract (±60s freshness window)
  const server = http.createServer(async (req, res) => {
    for await (const _chunk of req) {
      // drain request body
    }
    if (req.method !== "POST" || req.url !== "/hotelbeds/hotel-api/1.0/hotels") {
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { code: "NOT_FOUND" } }));
      return;
    }

    const signature = req.headers["x-signature"] ?? "";
    const nowSeconds = Math.floor(Date.now() / 1000);
    let status = 401;
    let hint;
    let body;
    if (!/^[a-f0-9]{64}$/i.test(signature)) {
      hint = "invalid-signature-length";
      body = {
        error: {
          code: "UNAUTHORIZED",
          message: "Header 'X-Signature' must be a 64-character hex SHA-256 digest.",
        },
      };
    } else if (
      req.headers["api-key"] !== apiKey ||
      !(await verifyHotelbedsSignature({ apiKey, secret, signature, nowSeconds }))
    ) {
      hint = "signature-mismatch-or-expired";
      body = {
        error: {
          code: "UNAUTHORIZED",
          message: "Invalid or expired 'X-Signature'.",
        },
      };
    } else {
      status = 200;
      body = { hotels: { total: 1, hotels: [{ code: 10001, name: "TK Demo Bosphorus Grand Hotel" }] } };
    }

    res.writeHead(status, {
      "content-type": "application/json",
      "x-travelkit-mock": "true",
      "x-travelkit-provider": "hotelbeds",
      ...(hint ? { "x-travelkit-auth-hint": hint } : {}),
    });
    res.end(JSON.stringify(body));
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/hotelbeds`;

  try {
    // RED: naive client reuses an hour-old timestamp -> 401
    const stale = await naiveHotelbedsSearch(payload, {
      apiKey,
      secret,
      timestampSeconds: Math.floor(Date.now() / 1000) - 3600,
      baseUrl,
    });
    assert.equal(stale.status, 401);
    assert.equal(stale.body.error.code, "UNAUTHORIZED");
    assert.equal(stale.headers.get("x-travelkit-auth-hint"), "signature-mismatch-or-expired");

    // RED: naive client signs with a mismatched secret -> 401
    const mismatched = await naiveHotelbedsSearch(payload, {
      apiKey,
      secret: "tk_hb_wrong_secret",
      timestampSeconds: Math.floor(Date.now() / 1000),
      baseUrl,
    });
    assert.equal(mismatched.status, 401);
    assert.equal(mismatched.headers.get("x-travelkit-auth-hint"), "signature-mismatch-or-expired");

    // GREEN: guarded client computes a fresh SHA-256 Web Crypto digest -> 200 OK
    const ok = await guardedHotelbedsSearch(payload, { apiKey, secret, baseUrl });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.hotels.hotels[0].code, 10001);
  } finally {
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
});
