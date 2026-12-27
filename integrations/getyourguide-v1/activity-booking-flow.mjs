#!/usr/bin/env node
/**
 * GetYourGuide Partner API v1 — Contract-Shaped Stateful Activity Booking Flow (Zero Dependencies)
 *
 * Works against TravelKit Mock Platform (https://mock.travelkit.dev/getyourguide) out of the box.
 * Note: The mock simplifies cart/booking payloads compared to the full GetYourGuide Partner spec.
 * For production, set GYG_BASE_URL, GYG_ACCESS_TOKEN, and TRAVELKIT_ALLOW_LIVE=true
 * (plus TTY confirmation or TRAVELKIT_CONFIRM_LIVE_WRITE=yes for cart/booking/cancel).
 * Pass TOUR_ID=99001 to exercise `price_changed` (+12% on /1/carts) handling; set
 * TRAVELKIT_ACCEPT_PRICE_CHANGE=yes only after explicit traveler re-confirmation.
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
const PARTICIPANTS = 2;
const SESSION_ID = process.env.TK_SESSION ?? `gyg-starter-${Date.now()}`;

const headers = {
  "X-Access-Token": ACCESS_TOKEN,
  Accept: "application/json",
  "User-Agent": "TravelKit-Starter/getyourguide-v1/1.0",
  "Content-Type": "application/json",
  "X-TravelKit-Session": SESSION_ID,
};

async function rawReq(fetchImpl, method, path, body) {
  const res = await fetchImpl(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  return { ok: res.ok, status: res.status, data };
}

async function req(fetchImpl, method, path, body) {
  const res = await rawReq(fetchImpl, method, path, body);
  if (!res.ok) throw new Error(`${method} ${path} failed (${res.status}): ${JSON.stringify(res.data)}`);
  return res.data;
}

function findPriceChangeError(data) {
  const errors = Array.isArray(data?.errors) ? data.errors : [];
  const matched = errors.find((e) =>
    ["PRICE_CHANGED", "price_changed", "RATE_CHANGED", "PRICE_MISMATCH"].includes(e?.errorCode ?? e?.code),
  );
  if (matched) {
    return {
      code: matched.errorCode ?? matched.code ?? "PRICE_CHANGED",
      message: matched.errorMessage ?? matched.message ?? "Activity price changed.",
    };
  }
  return null;
}

function findSoldOutError(data) {
  const errors = Array.isArray(data?.errors) ? data.errors : [];
  const matched = errors.find((e) =>
    ["NO_AVAILABILITY", "SOLD_OUT", "sold_out"].includes(e?.errorCode ?? e?.code),
  );
  if (matched) {
    return {
      code: matched.errorCode ?? matched.code ?? "NO_AVAILABILITY",
      message: matched.errorMessage ?? matched.message ?? "No remaining vacancies.",
    };
  }
  return null;
}

function extractAvailabilityTotal(availability, participants) {
  if (!availability || typeof availability !== "object") return null;
  const rawUnit = availability.retail_price ?? availability.price?.amount ?? availability.price;
  const unitPrice = typeof rawUnit === "number" ? rawUnit : Number(rawUnit);
  if (!Number.isFinite(unitPrice)) return null;
  return {
    amount: Number((unitPrice * participants).toFixed(2)),
    currency: availability.currency ?? availability.price?.currency ?? null,
  };
}

function extractCartTotal(cartData, fallbackCurrency = null) {
  if (!cartData || typeof cartData !== "object") return null;
  const rawTotal = cartData.total_price ?? cartData.price?.total ?? cartData.price?.amount;
  const amount = typeof rawTotal === "number" ? rawTotal : Number(rawTotal);
  if (!Number.isFinite(amount)) return null;
  return {
    amount,
    currency: cartData.currency ?? cartData.price?.currency ?? fallbackCurrency ?? null,
  };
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
  const availability = avail.data?.availabilities?.[0];
  if (!availability || availability.vacancies === 0) {
    console.log("   -> No available slots or vacancies — exiting cleanly.");
    return { status: "sold_out" };
  }
  const slot = availability.start_time;
  const quotedTotal = extractAvailabilityTotal(availability, PARTICIPANTS);
  console.log(
    `   -> Selected slot: ${slot}${quotedTotal ? ` (quoted=${quotedTotal.amount} ${quotedTotal.currency ?? ""} for ${PARTICIPANTS} participants)` : ""}`,
  );

  await confirmLiveWrite(`GetYourGuide cart hold (${TOUR_ID})`);
  console.log("2. Holding cart...");
  const cartRes = await rawReq(fetchImpl, "POST", "/1/carts", {
    tour_id: TOUR_ID,
    start_time: slot,
    participants: PARTICIPANTS,
  });
  if (!cartRes.ok) {
    const soldOutErr = findSoldOutError(cartRes.data);
    if (soldOutErr) {
      console.log(`   -> Slot sold out (${soldOutErr.code}): ${soldOutErr.message}`);
      return { slot, status: "sold_out", code: soldOutErr.code };
    }
    const priceErr = findPriceChangeError(cartRes.data);
    if (priceErr) {
      console.log(`   -> Cart hold rejected due to price change (${priceErr.code}): ${priceErr.message}`);
      return {
        slot,
        status: "reconfirmation_required",
        code: priceErr.code,
        previousTotal: quotedTotal,
        message: priceErr.message,
      };
    }
    throw new Error(`POST /1/carts failed (${cartRes.status}): ${JSON.stringify(cartRes.data)}`);
  }

  const cart = cartRes.data;
  const cartId = cart.data.cart_id;
  const cartTotal = extractCartTotal(cart.data, quotedTotal?.currency ?? null);
  console.log(
    `   -> Cart held: ${cartId}${cartTotal ? ` (cartTotal=${cartTotal.amount} ${cartTotal.currency ?? ""})` : ""}`,
  );

  // TravelKit safety rule: never confirm booking if cart price increased or price_changed is flagged.
  const flaggedPriceChanged = cart.data?.price_changed === true;
  const currencyChanged = Boolean(
    quotedTotal?.currency && cartTotal?.currency && quotedTotal.currency !== cartTotal.currency,
  );
  const priceIncreased = Boolean(
    quotedTotal && cartTotal && cartTotal.amount > quotedTotal.amount + 0.001,
  );
  if (flaggedPriceChanged || priceIncreased || currencyChanged) {
    const accepted = process.env.TRAVELKIT_ACCEPT_PRICE_CHANGE === "yes";
    console.log(
      `   -> Price changed from ${quotedTotal ? `${quotedTotal.amount} ${quotedTotal.currency ?? ""}` : "quoted"} to ${cartTotal ? `${cartTotal.amount} ${cartTotal.currency ?? ""}` : "updated"}`,
      accepted
        ? "— explicitly re-confirmed via TRAVELKIT_ACCEPT_PRICE_CHANGE=yes."
        : "— halting booking until explicit traveler re-confirmation (set TRAVELKIT_ACCEPT_PRICE_CHANGE=yes).",
    );
    if (!accepted) {
      return {
        slot,
        cartId,
        status: "reconfirmation_required",
        previousTotal: quotedTotal,
        newTotal: cartTotal,
      };
    }
  }

  await confirmLiveWrite(
    `GetYourGuide booking confirmation (${cartId}${cartTotal ? `, ${cartTotal.amount} ${cartTotal.currency ?? ""}` : ""})`,
  );
  console.log("3. Confirming booking & generating voucher...");
  const bookRes = await rawReq(fetchImpl, "POST", "/1/bookings", {
    cart_id: cartId,
    traveler: { first_name: "Ada", last_name: "Lovelace", email: "ada@example.com" },
  });
  if (!bookRes.ok) {
    const soldOutErr = findSoldOutError(bookRes.data);
    if (soldOutErr) {
      console.log(`   -> Booking failed: sold out (${soldOutErr.code}): ${soldOutErr.message}`);
      return { slot, cartId, status: "sold_out", code: soldOutErr.code };
    }
    const priceErr = findPriceChangeError(bookRes.data);
    if (priceErr) {
      console.log(`   -> Booking rejected due to price change (${priceErr.code}): ${priceErr.message}`);
      return {
        slot,
        cartId,
        status: "reconfirmation_required",
        code: priceErr.code,
        previousTotal: cartTotal ?? quotedTotal,
        message: priceErr.message,
      };
    }
    throw new Error(`POST /1/bookings failed (${bookRes.status}): ${JSON.stringify(bookRes.data)}`);
  }

  const booked = bookRes.data;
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
