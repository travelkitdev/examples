#!/usr/bin/env node
/**
 * Contract-shaped Duffel Air API v2 end-to-end flight booking client.
 *
 * Works out of the box against https://mock.travelkit.dev/duffel (default, no prompts).
 * For production, set DUFFEL_BASE_URL=https://api.duffel.com, DUFFEL_TOKEN, and TRAVELKIT_ALLOW_LIVE=true.
 * Live runs require an explicit confirmation gate before placing a real `type: "instant"` balance order:
 * confirm the interactive TTY prompt (default: No) or set TRAVELKIT_CONFIRM_LIVE_PAYMENT=yes for
 * non-interactive runs.
 * Pass DESTINATION=PC1 to exercise `offer_price_changed` (+12%) handling; set
 * TRAVELKIT_ACCEPT_PRICE_CHANGE=yes only after explicit traveler re-confirmation.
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

function findDuffelPriceChangeError(payload) {
  const errors = Array.isArray(payload?.errors) ? payload.errors : [];
  const priceErr = errors.find(
    (e) => e?.code === "offer_price_changed" || e?.code === "price_changed",
  );
  if (priceErr) return priceErr;
  if (payload?.status === "price_changed" || payload?.code === "offer_price_changed") {
    return { code: payload.code ?? "offer_price_changed", message: payload.message ?? "Offer price changed." };
  }
  return null;
}

function findDuffelSoldOutError(payload) {
  const errors = Array.isArray(payload?.errors) ? payload.errors : [];
  return errors.find((e) => e?.code === "offer_no_longer_available" || e?.code === "sold_out") ?? null;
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
  const quotedTotal = { amount: offer.total_amount, currency: offer.total_currency };
  console.log("1. Offer:", offer.id, offer.total_amount, offer.total_currency);

  // Guard real balance debits on live endpoints (mock hosts bypass with zero prompts)
  await confirmLivePayment(offer);

  const createOrder = async (targetOffer) =>
    fetchImpl(`${BASE_URL}/air/orders`, {
      method: "POST",
      headers: headers({ "Idempotency-Key": `starter-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` }),
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        data: {
          type: "instant",
          selected_offers: [targetOffer.id],
          passengers: [
            {
              id: targetOffer.passengers[0].id,
              given_name: "Ada",
              family_name: "Lovelace",
              born_on: "1990-05-10",
              email: "ada@example.com",
            },
          ],
          payments: [{ type: "balance", currency: targetOffer.total_currency, amount: targetOffer.total_amount }],
        },
      }),
    });

  // 2. Create Order (with offer_price_changed / price_changed reconfirmation gate)
  let activeOffer = offer;
  let ordRes = await createOrder(activeOffer);
  let ordText = await ordRes.text();
  let ordBody = ordText ? JSON.parse(ordText) : null;

  if (!ordRes.ok) {
    const soldOutErr = findDuffelSoldOutError(ordBody);
    if (soldOutErr) {
      console.log("   Offer sold out before order creation — exiting cleanly:", soldOutErr.message);
      return { status: "sold_out", code: soldOutErr.code };
    }

    const priceErr = findDuffelPriceChangeError(ordBody);
    if (priceErr) {
      const accepted = process.env.TRAVELKIT_ACCEPT_PRICE_CHANGE === "yes";
      console.log(
        "   Airline repriced offer from",
        `${quotedTotal.amount} ${quotedTotal.currency}:`,
        priceErr.message,
        accepted
          ? "— explicitly re-confirmed via TRAVELKIT_ACCEPT_PRICE_CHANGE=yes; re-fetching offer."
          : "— reconfirmation required; halting booking until traveler approves the updated fare.",
      );
      if (!accepted) {
        return {
          status: "reconfirmation_required",
          code: priceErr.code,
          previousTotal: quotedTotal,
          message: priceErr.message,
        };
      }

      // Re-fetch refreshed offer before retrying order creation with explicit reconfirmation
      const refreshRes = await fetchImpl(`${BASE_URL}/air/offers/${encodeURIComponent(offer.id)}`, {
        method: "GET",
        headers: headers(),
        signal: AbortSignal.timeout(15_000),
      });
      if (!refreshRes.ok) {
        throw new Error(`Re-fetch offer failed after price change: ${refreshRes.status} ${await refreshRes.text()}`);
      }
      const { data: refreshedOffer } = await refreshRes.json();
      activeOffer = refreshedOffer;
      await confirmLivePayment(activeOffer);
      ordRes = await createOrder(activeOffer);
      ordText = await ordRes.text();
      ordBody = ordText ? JSON.parse(ordText) : null;
      if (!ordRes.ok) {
        const retryPriceErr = findDuffelPriceChangeError(ordBody);
        if (retryPriceErr) {
          return {
            status: "reconfirmation_required",
            code: retryPriceErr.code,
            previousTotal: quotedTotal,
            message: retryPriceErr.message,
          };
        }
        throw new Error(`Create order failed after price reconfirmation: ${ordRes.status} ${ordText}`);
      }
    } else {
      throw new Error(`Create order failed: ${ordRes.status} ${ordText}`);
    }
  }

  const { data: order } = ordBody;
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
    total_currency: quote.refund_currency ?? activeOffer.total_currency,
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
