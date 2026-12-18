#!/usr/bin/env node
/**
 * GetYourGuide Partner API v1 — Contract-Shaped Stateful Activity Booking Flow (Zero Dependencies)
 *
 * Works against TravelKit Mock Platform (https://mock.travelkit.dev/getyourguide) out of the box.
 * Note: The mock simplifies cart/booking payloads compared to the full GetYourGuide Partner spec.
 * For production, set GYG_BASE_URL, GYG_ACCESS_TOKEN, and TRAVELKIT_ALLOW_LIVE=true
 * (plus TTY confirmation or TRAVELKIT_CONFIRM_LIVE_WRITE=yes for cart/booking/cancel).
 */

import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

const BASE_URL = (process.env.GYG_BASE_URL ?? "https://mock.travelkit.dev/getyourguide").replace(/\/+$/, "");
const IS_MOCK = ["mock.travelkit.dev", "localhost", "127.0.0.1"].includes(new URL(BASE_URL).hostname);
if (!IS_MOCK && process.env.TRAVELKIT_ALLOW_LIVE !== "true") {
  throw new Error(
    `Refusing to run booking starter against non-mock host (${BASE_URL}) without TRAVELKIT_ALLOW_LIVE=true.`,
  );
}
if (!IS_MOCK && !process.env.GYG_ACCESS_TOKEN) {
  throw new Error("Non-mock targets require explicit GYG_ACCESS_TOKEN.");
}
const ACCESS_TOKEN = process.env.GYG_ACCESS_TOKEN ?? "tk_gyg_demo_token";
const TOUR_ID = Number(process.env.TOUR_ID ?? "50001");
const SESSION_ID = process.env.TK_SESSION ?? `gyg-starter-${Date.now()}`;

const headers = {
  "X-Access-Token": ACCESS_TOKEN,
  Accept: "application/json",
  "User-Agent": "TravelKit-Starter/getyourguide-v1/1.0",
  "Content-Type": "application/json",
  "X-TravelKit-Session": SESSION_ID,
};

async function req(fetchImpl, method, path, body) {
  const res = await fetchImpl(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path} failed (${res.status}): ${JSON.stringify(data)}`);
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
  console.log(`1. Fetching availabilities for tour ${TOUR_ID}...`);
  const avail = await req(fetchImpl, "GET", `/1/tours/${TOUR_ID}/availability?date=2027-06-15`);
  const slot = avail.data.availabilities[0].start_time;
  console.log(`   -> Selected slot: ${slot}`);

  await confirmLiveWrite(`GetYourGuide cart hold & booking (${TOUR_ID})`);
  console.log("2. Holding cart...");
  const cart = await req(fetchImpl, "POST", "/1/carts", {
    tour_id: TOUR_ID,
    start_time: slot,
    participants: 2,
  });
  const cartId = cart.data.cart_id;
  console.log(`   -> Cart held: ${cartId}`);

  console.log("3. Confirming booking & generating voucher...");
  const booked = await req(fetchImpl, "POST", "/1/bookings", {
    cart_id: cartId,
    traveler: { first_name: "Ada", last_name: "Lovelace", email: "ada@example.com" },
  });
  const bookingId = booked.data.booking.booking_id;
  console.log(`   -> Confirmed booking_id: ${bookingId} (voucher=${booked.data.booking.voucher_code})`);

  await confirmLiveWrite(`GetYourGuide booking cancellation (${bookingId})`);
  console.log("4. Cancelling booking...");
  const cancelled = await req(fetchImpl, "DELETE", `/1/bookings/${bookingId}`);
  const finalStatus = cancelled?.data?.booking?.status ?? cancelled?.data?.status ?? "cancelled";
  console.log(`   -> Cancelled booking_id: ${bookingId} (status=${finalStatus})`);
  return { slot, cartId, bookingId, status: finalStatus };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
