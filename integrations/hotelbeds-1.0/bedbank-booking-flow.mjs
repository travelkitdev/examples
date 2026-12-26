#!/usr/bin/env node
/**
 * Contract-shaped Hotelbeds Hotel API 1.0 end-to-end bedbank booking client.
 * Test/evaluation host: https://api.test.hotelbeds.com | Live production host: https://api.hotelbeds.com.
 * For non-mock targets, set HOTELBEDS_BASE_URL, HOTELBEDS_API_KEY, HOTELBEDS_SECRET, and
 * TRAVELKIT_ALLOW_LIVE=true (plus TTY confirmation or TRAVELKIT_CONFIRM_LIVE_WRITE=yes for booking/cancel).
 */
import { createHash } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

const BASE_URL = (process.env.HOTELBEDS_BASE_URL ?? "https://mock.travelkit.dev/hotelbeds").replace(/\/+$/, "");
const IS_MOCK = ["mock.travelkit.dev", "localhost", "127.0.0.1"].includes(new URL(BASE_URL).hostname);
if (!IS_MOCK && process.env.TRAVELKIT_ALLOW_LIVE !== "true") {
  throw new Error(
    `Refusing to run booking starter against non-mock host (${BASE_URL}) without TRAVELKIT_ALLOW_LIVE=true.`,
  );
}
if (!IS_MOCK && (!process.env.HOTELBEDS_API_KEY || !process.env.HOTELBEDS_SECRET)) {
  throw new Error("Non-mock targets require explicit HOTELBEDS_API_KEY and HOTELBEDS_SECRET.");
}
const API_KEY = process.env.HOTELBEDS_API_KEY ?? "tk_hb_demo_key";
const SECRET = process.env.HOTELBEDS_SECRET ?? "tk_hb_demo_secret";
const HOTEL_CODE = Number(process.env.HOTEL_CODE ?? "10001");

function hbHeaders() {
  const ts = Math.floor(Date.now() / 1000);
  const sig = createHash("sha256").update(`${API_KEY}${SECRET}${ts}`).digest("hex");
  return {
    "Api-key": API_KEY,
    "X-Signature": sig,
    Accept: "application/json",
    "User-Agent": "TravelKit-Starter/hotelbeds-1.0/1.0",
    "Content-Type": "application/json",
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

export async function runHotelbedsFlow(fetchImpl = fetch) {
  // 1. Availability
  const aRes = await fetchImpl(`${BASE_URL}/hotel-api/1.0/hotels`, {
    method: "POST",
    headers: hbHeaders(),
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({
      stay: { checkIn: "2027-06-10", checkOut: "2027-06-13" },
      occupancies: [{ rooms: 1, adults: 2, children: 0 }],
      hotels: { hotel: [HOTEL_CODE] },
    }),
  });
  if (!aRes.ok) throw new Error(`Availability failed: ${aRes.status}`);
  const avail = await aRes.json();
  const rate = avail.hotels.hotels[0].rooms[0].rates.find((r) => r.rateType === "RECHECK");
  console.log("1. Found RECHECK rate:", rate.net, avail.hotels.hotels[0].currency);

  // 2. Mandatory CheckRates for RECHECK rateKey
  const cRes = await fetchImpl(`${BASE_URL}/hotel-api/1.0/checkrates`, {
    method: "POST",
    headers: hbHeaders(),
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({ rooms: [{ rateKey: rate.rateKey }] }),
  });
  if (!cRes.ok) throw new Error(`CheckRates failed: ${cRes.status}`);
  const checked = await cRes.json();
  const bookableKey = checked.hotel.rooms[0].rates[0].rateKey;
  console.log("2. Confirmed BOOKABLE net:", checked.hotel.totalNet);

  // TravelKit safety rule: never silently book if CheckRates increased the quoted net price.
  const quotedNet = Number(rate.net);
  const confirmedNet = Number(checked.hotel.totalNet);
  if (
    Number.isFinite(quotedNet) &&
    Number.isFinite(confirmedNet) &&
    confirmedNet > quotedNet + 0.001 &&
    process.env.TRAVELKIT_ACCEPT_PRICE_CHANGE !== "yes"
  ) {
    console.log(
      `   CheckRates net increased from ${rate.net} to ${checked.hotel.totalNet} — halting until explicit re-confirmation (set TRAVELKIT_ACCEPT_PRICE_CHANGE=yes).`,
    );
    return {
      status: "reconfirmation_required",
      previousNet: rate.net,
      newNet: checked.hotel.totalNet,
    };
  }

  // 3. Create Booking (clientReference max 20 chars per Hotelbeds spec; 2 adult paxes match occupancy)
  await confirmLiveWrite(`Hotelbeds booking creation (net ${checked.hotel.totalNet})`);
  const bRes = await fetchImpl(`${BASE_URL}/hotel-api/1.0/bookings`, {
    method: "POST",
    headers: hbHeaders(),
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({
      holder: { name: "Ada", surname: "Lovelace" },
      rooms: [
        {
          rateKey: bookableKey,
          paxes: [
            { roomId: 1, type: "AD", name: "Ada", surname: "Lovelace" },
            { roomId: 1, type: "AD", name: "Charles", surname: "Babbage" },
          ],
        },
      ],
      clientReference: `TK-HB-${String(Date.now()).slice(-10)}`,
    }),
  });
  if (!bRes.ok) throw new Error(`Booking failed: ${bRes.status}`);
  const { booking } = await bRes.json();
  console.log("3. Confirmed reference:", booking.reference);

  // 4. Cancel (requires cancellationFlag=CANCELLATION)
  await confirmLiveWrite(`Hotelbeds booking cancellation (${booking.reference})`);
  const dRes = await fetchImpl(
    `${BASE_URL}/hotel-api/1.0/bookings/${booking.reference}?cancellationFlag=CANCELLATION`,
    { method: "DELETE", headers: hbHeaders(), signal: AbortSignal.timeout(15_000) },
  );
  if (!dRes.ok) throw new Error(`Cancel failed: ${dRes.status}`);
  const cancelled = await dRes.json();
  console.log("4. Cancelled:", cancelled.booking.status, cancelled.booking.cancellationReference);
  return { status: cancelled.booking.status, reference: booking.reference };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runHotelbedsFlow().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
