#!/usr/bin/env node
/**
 * Apaleo PMS API v1 — Contract-Shaped Stateful Hospitality PMS Flow (Zero Dependencies)
 *
 * Works against TravelKit Mock Platform (https://mock.travelkit.dev/apaleo) out of the box.
 * For production, set APALEO_BASE_URL=https://api.apaleo.com,
 * APALEO_IDENTITY_URL=https://identity.apaleo.com, APALEO_CLIENT_ID, APALEO_CLIENT_SECRET,
 * and TRAVELKIT_ALLOW_LIVE=true (plus TTY confirmation or TRAVELKIT_CONFIRM_LIVE_WRITE=yes for booking/cancel).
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

async function req(fetchImpl, method, path, { baseUrl = BASE_URL, token, body, formBody, extraHeaders } = {}) {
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
  console.log("1. Minting OAuth2 client_credentials token...");
  const basic = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64");
  const oauth = await req(fetchImpl, "POST", "/connect/token", {
    baseUrl: IDENTITY_URL,
    extraHeaders: { Authorization: `Basic ${basic}` },
    formBody: new URLSearchParams({ grant_type: "client_credentials" }).toString(),
  });
  const token = oauth.access_token;

  console.log(`2. Querying PMS offers for property ${PROPERTY_ID}...`);
  const offers = await req(
    fetchImpl,
    "GET",
    `/booking/v1/offers?propertyId=${PROPERTY_ID}&arrival=2027-06-10&departure=2027-06-13&adults=2`,
    { token },
  );
  const ratePlanId = offers.offers[0].ratePlan.id;
  console.log(`   -> Selected ratePlanId: ${ratePlanId}`);

  await confirmLiveWrite(`Apaleo PMS booking creation (${ratePlanId})`);
  console.log("3. Creating idempotent PMS booking...");
  const booking = await req(fetchImpl, "POST", "/booking/v1/bookings", {
    token,
    extraHeaders: { "Idempotency-Key": `idem-${SESSION_ID}` },
    body: {
      booker: { firstName: "Ada", lastName: "Lovelace", email: "ada@example.com" },
      reservations: [
        { arrival: "2027-06-10", departure: "2027-06-13", adults: 2, ratePlanId },
      ],
    },
  });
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
