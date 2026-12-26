#!/usr/bin/env node
/**
 * Contract-shaped Expedia Group Rapid API v3 end-to-end lodging booking client.
 * Zero external dependencies (Node.js >= 22).
 *
 * Works out of the box against https://mock.travelkit.dev/expedia-rapid (default).
 * For production https://api.ean.com (or test https://test.ean.com), set EXPEDIA_BASE_URL,
 * EAN_API_KEY, EAN_SECRET, and TRAVELKIT_ALLOW_LIVE=true (plus TTY confirmation or
 * TRAVELKIT_CONFIRM_LIVE_WRITE=yes for booking/cancel).
 */
import { createHash } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

const BASE_URL = (process.env.EXPEDIA_BASE_URL ?? "https://mock.travelkit.dev/expedia-rapid").replace(/\/+$/, "");
const BASE_ORIGIN = new URL(BASE_URL).origin;
const IS_MOCK = ["mock.travelkit.dev", "localhost", "127.0.0.1"].includes(new URL(BASE_URL).hostname);

function safeSameOriginHref(href) {
  if (typeof href !== "string" || !href.startsWith("/") || href.startsWith("//")) {
    throw new Error(`Refusing non-relative HATEOAS href: ${String(href)}`);
  }
  const resolved = new URL(`${BASE_URL}${href}`);
  if (resolved.origin !== BASE_ORIGIN) {
    throw new Error(`Refusing cross-origin HATEOAS href: ${href}`);
  }
  return resolved.href;
}
if (!IS_MOCK && process.env.TRAVELKIT_ALLOW_LIVE !== "true") {
  throw new Error(
    `Refusing to run booking starter against non-mock host (${BASE_URL}) without TRAVELKIT_ALLOW_LIVE=true.`,
  );
}
if (!IS_MOCK && (!process.env.EAN_API_KEY || !process.env.EAN_SECRET)) {
  throw new Error("Non-mock targets require explicit EAN_API_KEY and EAN_SECRET.");
}
const API_KEY = process.env.EAN_API_KEY ?? "tk_demo_key";
const SECRET = process.env.EAN_SECRET ?? "tk_demo_secret";
const PROPERTY_ID = process.env.PROPERTY_ID ?? "10001";

function eanHeaders(extra = {}) {
  const ts = Math.floor(Date.now() / 1000);
  const sig = createHash("sha512").update(`${API_KEY}${SECRET}${ts}`).digest("hex");
  return {
    Authorization: `EAN APIKey=${API_KEY},Signature=${sig},timestamp=${ts}`,
    Accept: "application/json",
    "Accept-Encoding": "gzip",
    "Customer-Ip": "203.0.113.10",
    "User-Agent": "TravelKitExpediaStarter/1.0",
    ...extra,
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

export async function runExpediaBookingFlow(fetchImpl = fetch) {
  // 1. Property Content
  const contentRes = await fetchImpl(
    `${BASE_URL}/v3/properties/content?language=en-US&supply_source=expedia&property_id=${encodeURIComponent(PROPERTY_ID)}`,
    { headers: eanHeaders(), signal: AbortSignal.timeout(15_000) },
  );
  if (!contentRes.ok) throw new Error(`Content failed: ${contentRes.status}`);
  const content = await contentRes.json();
  console.log("1. Content:", content[PROPERTY_ID]?.name);

  // 2. Availability
  const params = new URLSearchParams({
    checkin: "2027-06-10",
    checkout: "2027-06-13",
    currency: "EUR",
    country_code: "TR",
    language: "en-US",
    occupancy: "2",
    property_id: PROPERTY_ID,
    sales_channel: "website",
    sales_environment: "hotel_only",
  });
  const availRes = await fetchImpl(`${BASE_URL}/v3/properties/availability?${params}`, {
    headers: eanHeaders(),
    signal: AbortSignal.timeout(15_000),
  });
  if (!availRes.ok) throw new Error(`Availability failed: ${availRes.status}`);
  const avail = await availRes.json();
  const rate = avail[0]?.rooms?.[0]?.rates?.[1] ?? avail[0]?.rooms?.[0]?.rates?.[0];
  if (!rate) throw new Error("No available rooms returned.");
  const priceCheckHref = Object.values(rate.bed_groups)[0].links.price_check.href;
  const quotedTotal = rate.occupancy_pricing["2"].totals.inclusive.request_currency;
  console.log("2. Availability total:", quotedTotal);

  // 3. Price Check (follow HATEOAS link)
  const pcRes = await fetchImpl(safeSameOriginHref(priceCheckHref), {
    headers: eanHeaders(),
    signal: AbortSignal.timeout(15_000),
  });
  if (!pcRes.ok) throw new Error(`Price Check failed: ${pcRes.status}`);
  const pc = await pcRes.json();
  console.log("3. Price Check status:", pc.status);

  if (pc.status === "sold_out") {
    console.log("   Room sold out before booking — exiting cleanly.");
    return { status: "sold_out" };
  }
  if (pc.status === "price_changed") {
    const newTotal = pc.occupancy_pricing["2"].totals.inclusive.request_currency;
    const accepted = process.env.TRAVELKIT_ACCEPT_PRICE_CHANGE === "yes";
    console.log(
      "   Price changed from",
      quotedTotal,
      "to",
      newTotal,
      accepted
        ? "— explicitly re-confirmed via TRAVELKIT_ACCEPT_PRICE_CHANGE=yes."
        : "— halting booking until explicit traveler re-confirmation.",
    );
    if (!accepted) {
      return {
        status: "reconfirmation_required",
        previousTotal: quotedTotal,
        newTotal,
      };
    }
  }

  // 4. Create Itinerary (idempotent via affiliate_reference_id)
  await confirmLiveWrite("Expedia Rapid itinerary booking");
  const bookHref = pc.links.book.href;
  const bookRes = await fetchImpl(safeSameOriginHref(bookHref), {
    method: "POST",
    headers: eanHeaders({ "Content-Type": "application/json" }),
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({
      affiliate_reference_id: `STARTER-${Date.now()}`,
      email: "developer@example.com",
      phone: { country_code: "90", area_code: "212", number: "5550101" },
      rooms: [{ given_name: "Ada", family_name: "Lovelace", smoking: false }],
      payments: [{ type: "affiliate_collect" }],
    }),
  });
  if (!bookRes.ok) throw new Error(`Create Itinerary failed: ${bookRes.status}`);
  const booked = await bookRes.json();
  console.log("4. Created Itinerary ID:", booked.itinerary_id);

  // 5. Retrieve Itinerary
  const retRes = await fetchImpl(safeSameOriginHref(booked.links.retrieve.href), {
    headers: eanHeaders(),
    signal: AbortSignal.timeout(15_000),
  });
  if (!retRes.ok) throw new Error(`Retrieve failed: ${retRes.status}`);
  const retrieved = await retRes.json();
  console.log("5. Retrieved status:", retrieved.rooms[0].status);

  // 6. Cancel Itinerary
  await confirmLiveWrite(`Expedia Rapid itinerary cancellation (${booked.itinerary_id})`);
  const cxlRes = await fetchImpl(safeSameOriginHref(booked.links.cancel.href), {
    method: "DELETE",
    headers: eanHeaders(),
    signal: AbortSignal.timeout(15_000),
  });
  if (cxlRes.status !== 204) throw new Error(`Cancel failed: ${cxlRes.status}`);
  console.log("6. Canceled itinerary (204 No Content).");
  return { status: "canceled", itineraryId: booked.itinerary_id };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runExpediaBookingFlow().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
