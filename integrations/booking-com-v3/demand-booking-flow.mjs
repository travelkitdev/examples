#!/usr/bin/env node
/**
 * Booking.com Demand API v3.1 (legacy contract-shaped mock; live API is v3.3) — Stateful Booking Flow
 *
 * Works against TravelKit Mock Platform (https://mock.travelkit.dev/booking-com) out of the box.
 * Uses the Booking.com Demand API v3.1 /3.1/* path structure (for v3.3 live/sandbox, adjust path to /3.3/*).
 * For production/sandbox, set BOOKING_BASE_URL (e.g. https://demandapi-sandbox.booking.com),
 * BOOKING_TOKEN, BOOKING_AFFILIATE_ID, and TRAVELKIT_ALLOW_LIVE=true.
 * Live write operations (order create/cancel) also require TTY confirmation or TRAVELKIT_CONFIRM_LIVE_WRITE=yes.
 */

import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

const BASE_URL = (process.env.BOOKING_BASE_URL ?? "https://mock.travelkit.dev/booking-com").replace(/\/+$/, "");
const IS_MOCK = ["mock.travelkit.dev", "localhost", "127.0.0.1"].includes(new URL(BASE_URL).hostname);
if (!IS_MOCK && process.env.TRAVELKIT_ALLOW_LIVE !== "true") {
  throw new Error(
    `Refusing to run booking starter against non-mock host (${BASE_URL}) without TRAVELKIT_ALLOW_LIVE=true.`,
  );
}
if (!IS_MOCK && (!process.env.BOOKING_TOKEN || !process.env.BOOKING_AFFILIATE_ID)) {
  throw new Error("Non-mock targets require explicit BOOKING_TOKEN and BOOKING_AFFILIATE_ID.");
}
const TOKEN = process.env.BOOKING_TOKEN ?? "tk_bk_demo_token";
const AFFILIATE_ID = process.env.BOOKING_AFFILIATE_ID ?? "123456";
const ACCOMMODATION_ID = Number(process.env.ACCOMMODATION_ID ?? "10001");
const SESSION_ID = process.env.TK_SESSION ?? `bk-starter-${Date.now()}`;

const headers = {
  Authorization: `Bearer ${TOKEN}`,
  "X-Affiliate-Id": AFFILIATE_ID,
  Accept: "application/json",
  "User-Agent": "TravelKit-Starter/booking-com-v3/1.0",
  "Content-Type": "application/json",
  "X-TravelKit-Session": SESSION_ID,
};

async function post(fetchImpl, path, body) {
  const res = await fetchImpl(`${BASE_URL}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${path} failed (${res.status}): ${JSON.stringify(data)}`);
  return data;
}

async function confirmLiveWrite(action) {
  if (IS_MOCK || process.env.TRAVELKIT_CONFIRM_LIVE_WRITE === "yes") return;
  if (!process.stdin.isTTY) {
    throw new Error(
      `Aborted before live write (${action}) in a non-interactive shell. ` +
        `Run in an interactive TTY to confirm or set TRAVELKIT_CONFIRM_LIVE_WRITE=yes.`,
    );
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(
      `\nWARNING: About to execute LIVE ${action} against ${BASE_URL}.\nType "yes" to confirm (default: No): `,
    );
    if (answer.trim().toLowerCase() !== "yes") {
      throw new Error(`Aborted before live write (${action}): not confirmed.`);
    }
  } finally {
    rl.close();
  }
}

export async function run(fetchImpl = fetch) {
  console.log(`1. Searching accommodation ${ACCOMMODATION_ID} at ${BASE_URL}...`);
  const search = await post(fetchImpl, "/3.1/accommodations/search", {
    booker: { country: "nl", platform: "desktop" },
    checkin: "2027-06-10",
    checkout: "2027-06-13",
    currency: "EUR",
    accommodations: [ACCOMMODATION_ID],
    guests: { number_of_adults: 2, number_of_rooms: 1 },
  });
  const productId = search.data[0].products[0].id;
  console.log(`   -> Found product: ${productId}`);

  console.log("2. Running Order Preview to mint stateful order_token...");
  const preview = await post(fetchImpl, "/3.1/orders/preview", {
    accommodation: ACCOMMODATION_ID,
    products: [{ id: productId }],
  });
  const orderToken = preview.data.order_token;
  console.log(`   -> order_token: ${orderToken}`);

  await confirmLiveWrite(`Booking.com order create (${orderToken})`);
  console.log("3. Creating confirmed order...");
  const created = await post(fetchImpl, "/3.1/orders/create", {
    order_token: orderToken,
    reservation_reference: `TK-${SESSION_ID}`,
    booker: { first_name: "Ada", last_name: "Lovelace", email: "ada@example.com" },
  });
  const orderId = created.data.order_id;
  console.log(`   -> Created order_id: ${orderId} (status=${created.data.status})`);

  await confirmLiveWrite(`Booking.com order cancel (${orderId})`);
  console.log("4. Cancelling order...");
  const cancelled = await post(fetchImpl, "/3.1/orders/cancel", { order: orderId });
  console.log(`   -> Cancelled order_id: ${orderId} (status=${cancelled.data.status})`);
  return { productId, orderToken, orderId, status: cancelled.data.status };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
