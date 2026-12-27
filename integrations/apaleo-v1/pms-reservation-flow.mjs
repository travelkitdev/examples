#!/usr/bin/env node
/**
 * Apaleo PMS API v1 — Contract-Shaped Stateful Hospitality PMS Flow (Zero Dependencies)
 *
 * Works against TravelKit Mock Platform (https://mock.travelkit.dev/apaleo) out of the box.
 * For production, set APALEO_BASE_URL=https://api.apaleo.com,
 * APALEO_IDENTITY_URL=https://identity.apaleo.com, APALEO_CLIENT_ID, APALEO_CLIENT_SECRET,
 * and TRAVELKIT_ALLOW_LIVE=true (plus TTY confirmation or TRAVELKIT_CONFIRM_LIVE_WRITE=yes for booking/cancel).
 * Set MAX_TOTAL_AMOUNT (or pass `{ maxTotalAmount }`) to cap accepted offer totals, and re-quotes
 * `/booking/v1/offers` before booking; set TRAVELKIT_ACCEPT_PRICE_CHANGE=yes only after explicit
 * traveler re-confirmation.
 */

import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

const MOCK_HOSTS = new Set(["mock.travelkit.dev", "localhost", "127.0.0.1"]);
const BASE_URL = (process.env.APALEO_BASE_URL ?? "https://mock.travelkit.dev/apaleo").replace(/\/+$/, "");
const IDENTITY_URL = (process.env.APALEO_IDENTITY_URL ?? BASE_URL).replace(/\/+$/, "");
const IS_MOCK =
  MOCK_HOSTS.has(new URL(BASE_URL).hostname) && MOCK_HOSTS.has(new URL(IDENTITY_URL).hostname);
if (!IS_MOCK && process.env.TRAVELKIT_ALLOW_LIVE !== "true") {
  throw new Error(
    `Refusing to run booking starter against non-mock host (${BASE_URL} / ${IDENTITY_URL}) without TRAVELKIT_ALLOW_LIVE=true.`,
  );
}
if (!IS_MOCK && (!process.env.APALEO_CLIENT_ID || !process.env.APALEO_CLIENT_SECRET)) {
  throw new Error("Non-mock targets require explicit APALEO_CLIENT_ID and APALEO_CLIENT_SECRET.");
}
const CLIENT_ID = process.env.APALEO_CLIENT_ID ?? "tk_apaleo_client";
const CLIENT_SECRET = process.env.APALEO_CLIENT_SECRET ?? "tk_apaleo_secret";
const PROPERTY_ID = process.env.PROPERTY_ID ?? "MUC";
const SESSION_ID = process.env.TK_SESSION ?? `ap-starter-${Date.now()}`;

async function rawReq(fetchImpl, method, path, { baseUrl = BASE_URL, token, body, formBody, extraHeaders } = {}) {
  const res = await fetchImpl(`${baseUrl}${path}`, {
    method,
    headers: {
      Accept: "application/json",
      "User-Agent": "TravelKit-Starter/apaleo-v1/1.0",
      ...(formBody
        ? { "Content-Type": "application/x-www-form-urlencoded" }
        : { "Content-Type": "application/json" }),
      "X-TravelKit-Session": SESSION_ID,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...extraHeaders,
    },
    body: formBody ? formBody : body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  return { ok: res.ok, status: res.status, data };
}

async function req(fetchImpl, method, path, opts) {
  const res = await rawReq(fetchImpl, method, path, opts);
  if (!res.ok) throw new Error(`${method} ${path} failed (${res.status}): ${JSON.stringify(res.data)}`);
  return res.data;
}

function extractOfferTotal(offer) {
  const total = offer?.totalGrossAmount;
  if (!total || typeof total !== "object") return null;
  const amount = typeof total.amount === "number" ? total.amount : Number(total.amount);
  if (!Number.isFinite(amount)) return null;
  return { amount, currency: total.currency ?? null };
}

function parseOptionalThreshold(raw) {
  if (raw === undefined || raw === null || raw === "") return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function isSoldOutResponse(status, data) {
  if (status === 422 && /sold\s*out|no available units/i.test(`${data?.title ?? ""} ${(data?.messages ?? []).join(" ")}`)) {
    return true;
  }
  return false;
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

export async function run(fetchImpl = fetch, options = {}) {
  const propertyId = options.propertyId ?? PROPERTY_ID;
  const maxTotalAmount = parseOptionalThreshold(
    options.maxTotalAmount ?? process.env.APALEO_MAX_TOTAL_AMOUNT ?? process.env.MAX_TOTAL_AMOUNT,
  );
  const expectedCurrency = options.expectedCurrency ?? process.env.APALEO_EXPECTED_CURRENCY ?? null;
  const offersPath = `/booking/v1/offers?propertyId=${encodeURIComponent(propertyId)}&arrival=2027-06-10&departure=2027-06-13&adults=2`;

  console.log("1. Minting OAuth2 client_credentials token...");
  const basic = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64");
  const oauth = await req(fetchImpl, "POST", "/connect/token", {
    baseUrl: IDENTITY_URL,
    extraHeaders: { Authorization: `Basic ${basic}` },
    formBody: new URLSearchParams({ grant_type: "client_credentials" }).toString(),
  });
  const token = oauth.access_token;

  console.log(`2. Querying PMS offers for property ${propertyId}...`);
  const offers = await req(fetchImpl, "GET", offersPath, { token });
  const selectedOffer = offers.offers?.[0];
  if (!selectedOffer || selectedOffer.availableUnits === 0) {
    console.log("   -> No bookable units returned — exiting cleanly.");
    return { status: "sold_out" };
  }
  const ratePlanId = selectedOffer.ratePlan.id;
  const quotedTotal = extractOfferTotal(selectedOffer);
  console.log(
    `   -> Selected ratePlanId: ${ratePlanId}${quotedTotal ? ` (totalGrossAmount=${quotedTotal.amount} ${quotedTotal.currency ?? ""})` : ""}`,
  );

  // Guard against initial offer exceeding caller-configured maxTotalAmount or currency expectation.
  if (quotedTotal) {
    const exceedsMax = maxTotalAmount !== null && quotedTotal.amount > maxTotalAmount + 0.001;
    const currencyMismatch = Boolean(expectedCurrency && quotedTotal.currency && quotedTotal.currency !== expectedCurrency);
    if ((exceedsMax || currencyMismatch) && process.env.TRAVELKIT_ACCEPT_PRICE_CHANGE !== "yes") {
      console.log(
        `   -> Offer total (${quotedTotal.amount} ${quotedTotal.currency ?? ""}) exceeds approved limit (${maxTotalAmount ?? "n/a"} ${expectedCurrency ?? quotedTotal.currency ?? ""}) — halting until explicit re-confirmation.`,
      );
      return {
        ratePlanId,
        status: "reconfirmation_required",
        reason: exceedsMax ? "exceeds_max_total" : "currency_mismatch",
        ...(maxTotalAmount !== null ? { maxTotalAmount } : {}),
        newTotal: quotedTotal,
      };
    }
  }

  // Re-quote live offer right before POST /booking/v1/bookings to catch price drift or sell-out.
  console.log("   -> Re-verifying PMS offer price before booking...");
  const requote = await req(fetchImpl, "GET", offersPath, { token });
  const requotedOffer =
    requote.offers?.find((o) => o?.ratePlan?.id === ratePlanId) ?? requote.offers?.[0] ?? null;
  if (!requotedOffer || requotedOffer.availableUnits === 0) {
    console.log("   -> Selected rate plan sold out before booking — exiting cleanly.");
    return { ratePlanId, status: "sold_out" };
  }
  const requotedTotal = extractOfferTotal(requotedOffer);
  const currencyChanged = Boolean(
    quotedTotal?.currency && requotedTotal?.currency && quotedTotal.currency !== requotedTotal.currency,
  );
  const priceIncreased = Boolean(
    quotedTotal && requotedTotal && requotedTotal.amount > quotedTotal.amount + 0.001,
  );
  const requoteExceedsMax = Boolean(
    requotedTotal && maxTotalAmount !== null && requotedTotal.amount > maxTotalAmount + 0.001,
  );
  if (priceIncreased || currencyChanged || requoteExceedsMax) {
    const accepted = process.env.TRAVELKIT_ACCEPT_PRICE_CHANGE === "yes";
    console.log(
      `   -> Re-quoted total changed from ${quotedTotal ? `${quotedTotal.amount} ${quotedTotal.currency ?? ""}` : "quoted"} to ${requotedTotal ? `${requotedTotal.amount} ${requotedTotal.currency ?? ""}` : "updated"}`,
      accepted
        ? "— explicitly re-confirmed via TRAVELKIT_ACCEPT_PRICE_CHANGE=yes."
        : "— halting PMS booking until explicit traveler re-confirmation (set TRAVELKIT_ACCEPT_PRICE_CHANGE=yes).",
    );
    if (!accepted) {
      return {
        ratePlanId,
        status: "reconfirmation_required",
        previousTotal: quotedTotal,
        newTotal: requotedTotal,
        ...(maxTotalAmount !== null ? { maxTotalAmount } : {}),
      };
    }
  }

  const finalTotal = requotedTotal ?? quotedTotal;
  await confirmLiveWrite(
    `Apaleo PMS booking creation (${ratePlanId}${finalTotal ? `, ${finalTotal.amount} ${finalTotal.currency ?? ""}` : ""})`,
  );
  console.log("3. Creating idempotent PMS booking...");
  const bookingRes = await rawReq(fetchImpl, "POST", "/booking/v1/bookings", {
    token,
    extraHeaders: { "Idempotency-Key": `idem-${SESSION_ID}` },
    body: {
      booker: { firstName: "Ada", lastName: "Lovelace", email: "ada@example.com" },
      reservations: [
        { arrival: "2027-06-10", departure: "2027-06-13", adults: 2, ratePlanId },
      ],
    },
  });
  if (!bookingRes.ok) {
    if (isSoldOutResponse(bookingRes.status, bookingRes.data)) {
      console.log("   -> PMS booking rejected: sold out — exiting cleanly.");
      return { ratePlanId, status: "sold_out" };
    }
    throw new Error(`POST /booking/v1/bookings failed (${bookingRes.status}): ${JSON.stringify(bookingRes.data)}`);
  }
  const booking = bookingRes.data;
  const reservationId = booking.reservationIds[0].id;
  console.log(`   -> Confirmed reservationId: ${reservationId}`);

  console.log("4. Reading guest folio & cancelling reservation...");
  const folio = await req(fetchImpl, "GET", `/finance/v1/folios/${reservationId}-1`, { token });
  console.log(`   -> Folio id: ${folio.id}, balance=${folio.balance.amount} ${folio.balance.currency}`);

  await confirmLiveWrite(`Apaleo PMS reservation cancellation (${reservationId})`);
  await req(fetchImpl, "PUT", `/booking/v1/reservation-actions/${reservationId}/cancel`, {
    token,
  });
  console.log("   -> Reservation cancelled (204 No Content)");
  return { ratePlanId, reservationId, folioId: folio.id, status: "Canceled" };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
