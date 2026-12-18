#!/usr/bin/env node
/**
 * Contract-shaped Duffel Air API v2 end-to-end flight booking client.
 *
 * Works out of the box against https://mock.travelkit.dev/duffel (default, no prompts).
 * For production, set DUFFEL_BASE_URL=https://api.duffel.com, DUFFEL_TOKEN, and TRAVELKIT_ALLOW_LIVE=true.
 * Live runs require an explicit confirmation gate before placing a real `type: "instant"` balance order:
 * confirm the interactive TTY prompt (default: No) or set TRAVELKIT_CONFIRM_LIVE_PAYMENT=yes for
 * non-interactive runs.
 */

import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

const BASE_URL = (process.env.DUFFEL_BASE_URL ?? "https://mock.travelkit.dev/duffel").replace(/\/+$/, "");
const IS_MOCK = ["mock.travelkit.dev", "localhost", "127.0.0.1"].includes(new URL(BASE_URL).hostname);
if (!IS_MOCK && process.env.TRAVELKIT_ALLOW_LIVE !== "true") {
  throw new Error(
    `Refusing to run booking starter against non-mock host (${BASE_URL}) without TRAVELKIT_ALLOW_LIVE=true.`,
  );
}
if (!IS_MOCK && !process.env.DUFFEL_TOKEN) {
  throw new Error("Non-mock targets require explicit DUFFEL_TOKEN.");
}
const TOKEN = process.env.DUFFEL_TOKEN ?? "duffel_test_tk_demo";
const DESTINATION = process.env.DESTINATION ?? "LHR";

function headers(extra = {}) {
  return {
    Authorization: `Bearer ${TOKEN}`,
    "Duffel-Version": "v2",
    Accept: "application/json",
    "User-Agent": "TravelKit-Starter/duffel-v2/1.0",
    "Content-Type": "application/json",
    ...extra,
  };
}

async function confirmLivePayment(offer, io = {}) {
  if (IS_MOCK) return;
  if (
    process.env.TRAVELKIT_CONFIRM_LIVE_PAYMENT === "yes" ||
    process.env.TRAVELKIT_CONFIRM_LIVE_WRITE === "yes"
  ) {
    return;
  }

  const input = io.input ?? process.stdin;
  const output = io.output ?? process.stdout;
  if (!input.isTTY) {
    throw new Error(
      `Aborted before live payment: refusing to place a live Duffel instant order ` +
        `(${offer.total_amount} ${offer.total_currency}) in a non-interactive shell. ` +
        `Run in an interactive TTY to confirm or set TRAVELKIT_CONFIRM_LIVE_PAYMENT=yes.`,
    );
  }

  const rl = createInterface({ input, output });
  try {
    const answer = await rl.question(
      `\nWARNING: About to place a LIVE instant order against ${BASE_URL} and debit ` +
        `${offer.total_amount} ${offer.total_currency} from your real Duffel balance (offer ${offer.id}).\n` +
        `Type "yes" to confirm (default: No): `,
    );
    if (answer.trim().toLowerCase() !== "yes") {
      throw new Error(
        `Aborted before live payment: live Duffel balance debit (${offer.total_amount} ${offer.total_currency}) was not confirmed.`,
      );
    }
  } finally {
    rl.close();
  }
}

export async function runDuffelFlightFlow(fetchImpl = fetch) {
  // 1. Offer Request
  const orqRes = await fetchImpl(`${BASE_URL}/air/offer_requests`, {
    method: "POST",
    headers: headers(),
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({
      data: {
        slices: [{ origin: "IST", destination: DESTINATION, departure_date: "2027-06-15" }],
        passengers: [{ type: "adult" }],
        cabin_class: "economy",
        currency: "EUR",
      },
    }),
  });
  if (!orqRes.ok) throw new Error(`Offer request failed: ${orqRes.status}`);
  const { data: orq } = await orqRes.json();
  const offer = orq.offers[1] ?? orq.offers[0];
  if (!offer) return { status: "empty" };
  console.log("1. Offer:", offer.id, offer.total_amount, offer.total_currency);

  // Guard real balance debits on live endpoints (mock hosts bypass with zero prompts)
  await confirmLivePayment(offer);

  // 2. Create Order
  const ordRes = await fetchImpl(`${BASE_URL}/air/orders`, {
    method: "POST",
    headers: headers({ "Idempotency-Key": `starter-${Date.now()}` }),
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({
      data: {
        type: "instant",
        selected_offers: [offer.id],
        passengers: [
          {
            id: offer.passengers[0].id,
            given_name: "Ada",
            family_name: "Lovelace",
            born_on: "1990-05-10",
            email: "ada@example.com",
          },
        ],
        payments: [{ type: "balance", currency: offer.total_currency, amount: offer.total_amount }],
      },
    }),
  });
  if (!ordRes.ok) throw new Error(`Create order failed: ${ordRes.status} ${await ordRes.text()}`);
  const { data: order } = await ordRes.json();
  console.log("2. Order PNR:", order.booking_reference, "e-ticket:", order.documents[0]?.unique_identifier);

  // 3. Quote + Confirm Cancellation
  const qRes = await fetchImpl(`${BASE_URL}/air/order_cancellations`, {
    method: "POST",
    headers: headers(),
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({ data: { order_id: order.id } }),
  });
  if (!qRes.ok) throw new Error(`Cancellation quote failed: ${qRes.status} ${await qRes.text()}`);
  const { data: quote } = await qRes.json();
  await confirmLivePayment({
    id: `cancel:${order.id}`,
    total_amount: quote.refund_amount ?? "0",
    total_currency: quote.refund_currency ?? offer.total_currency,
  });
  const cRes = await fetchImpl(`${BASE_URL}/air/order_cancellations/${quote.id}/actions/confirm`, {
    method: "POST",
    headers: headers(),
    signal: AbortSignal.timeout(15_000),
  });
  if (!cRes.ok) throw new Error(`Confirm cancel failed: ${cRes.status}`);
  console.log("3. Cancelled order, refund:", quote.refund_amount, quote.refund_currency);
  return { status: "cancelled", orderId: order.id, pnr: order.booking_reference };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runDuffelFlightFlow().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
