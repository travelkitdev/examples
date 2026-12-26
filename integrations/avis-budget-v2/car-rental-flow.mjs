#!/usr/bin/env node
/**
 * Avis Budget Group Cars API v2 (ACRISS/SIPP) — Contract-Shaped Stateful Car Rental Flow (Zero Deps)
 *
 * Works against TravelKit Mock Platform (https://mock.travelkit.dev/avis-budget) out of the box.
 * For staging/production, set ABG_BASE_URL, ABG_CLIENT_ID, ABG_CLIENT_SECRET, and TRAVELKIT_ALLOW_LIVE=true
 * (plus TTY confirmation or TRAVELKIT_CONFIRM_LIVE_WRITE=yes for reservation/cancel).
 * Pass PICKUP_LOCATION=RATECHG to exercise `RATE_CHANGED` (+15% price_changed) handling; set
 * TRAVELKIT_ACCEPT_PRICE_CHANGE=yes only after explicit traveler re-confirmation.
 */

import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

const BASE_URL = (process.env.ABG_BASE_URL ?? "https://mock.travelkit.dev/avis-budget").replace(/\/+$/, "");
const IS_MOCK = ["mock.travelkit.dev", "localhost", "127.0.0.1"].includes(new URL(BASE_URL).hostname);
if (!IS_MOCK && process.env.TRAVELKIT_ALLOW_LIVE !== "true") {
  throw new Error(
    `Refusing to run booking starter against non-mock host (${BASE_URL}) without TRAVELKIT_ALLOW_LIVE=true.`,
  );
}
if (!IS_MOCK && (!process.env.ABG_CLIENT_ID || !process.env.ABG_CLIENT_SECRET)) {
  throw new Error("Non-mock targets require explicit ABG_CLIENT_ID and ABG_CLIENT_SECRET.");
}
const CLIENT_ID = process.env.ABG_CLIENT_ID ?? "tk_abg_demo_client";
const CLIENT_SECRET = process.env.ABG_CLIENT_SECRET ?? "tk_abg_demo_secret";
const PICKUP_LOCATION = process.env.PICKUP_LOCATION ?? "IST";
const SESSION_ID = process.env.TK_SESSION ?? `abg-starter-${Date.now()}`;

async function rawReq(fetchImpl, method, path, { token, body, formBody } = {}) {
  const res = await fetchImpl(`${BASE_URL}${path}`, {
    method,
    headers: {
      Accept: "application/json",
      "User-Agent": "TravelKit-Starter/avis-budget-v2/1.0",
      ...(formBody
        ? { "Content-Type": "application/x-www-form-urlencoded" }
        : { "Content-Type": "application/json" }),
      "X-TravelKit-Session": SESSION_ID,
      ...(token ? { Authorization: `Bearer ${token}`, client_id: CLIENT_ID } : {}),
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

function extractAbgErrors(data) {
  if (Array.isArray(data?.status?.errors)) return data.status.errors;
  if (Array.isArray(data?.errors)) return data.errors;
  return [];
}

function findPriceChangeError(data) {
  const errors = extractAbgErrors(data);
  const matched = errors.find((e) =>
    ["RATE_CHANGED", "PRICE_CHANGED", "price_changed", "offer_price_changed"].includes(e?.code),
  );
  if (matched) return matched;
  if (data?.status === "price_changed" || data?.price_changed === true) {
    return {
      code: "PRICE_CHANGED",
      message: data?.message ?? "Car rental rate changed before reservation.",
      details: data?.details ?? {},
    };
  }
  return null;
}

function findSoldOutError(data) {
  const errors = extractAbgErrors(data);
  return errors.find((e) => ["VEHICLE_UNAVAILABLE", "SOLD_OUT", "sold_out"].includes(e?.code)) ?? null;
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
  console.log("1. Minting Avis Budget OAuth2 token...");
  const oauth = await req(fetchImpl, "POST", "/oauth/token/v2", {
    formBody: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
    }).toString(),
  });
  const token = oauth.access_token;

  console.log(`2. Looking up branch locations for '${PICKUP_LOCATION}'...`);
  const locs = await req(
    fetchImpl,
    "GET",
    `/cars/locations/v2/keyword?keyword=${encodeURIComponent(PICKUP_LOCATION)}&brand=Avis`,
    { token },
  );
  console.log(`   -> Found ${locs.locations.length} matching branch(es)`);

  console.log("3. Searching ACRISS/SIPP vehicles & rate codes...");
  const locParam = encodeURIComponent(PICKUP_LOCATION);
  const veh = await req(
    fetchImpl,
    "GET",
    `/cars/catalog/v2/vehicles?brand=Avis&pickup_location=${locParam}&dropoff_location=${locParam}&pickup_date=2027-07-10T10:00:00&dropoff_date=2027-07-13T10:00:00&currency=EUR`,
    { token },
  );
  const chosen = veh.vehicles.find((v) => v.category.vehicle_class_code === "CDAR") ?? veh.vehicles[0];
  const rateCode = chosen.rate_totals.rate.rate_code;
  const quotedTotal =
    chosen.rate_totals?.pay_later?.reservation_total ??
    chosen.rate_totals?.totals?.reservation_total ??
    null;
  console.log(
    `   -> Selected ${chosen.category.vehicle_class_code} (${chosen.category.make_model}), rate_code=${rateCode}`,
  );

  await confirmLiveWrite(`Avis Budget car reservation (${chosen.category.vehicle_class_code})`);
  console.log("4. Creating car rental reservation...");
  const createReservation = (extraBody = {}) =>
    rawReq(fetchImpl, "POST", "/cars/reservation/v2", {
      token,
      body: {
        brand: "Avis",
        rate_code: rateCode,
        vehicle_class_code: chosen.category.vehicle_class_code,
        driver: { first_name: "Ada", last_name: "Lovelace", email: "ada@example.com", age: 32 },
        ...extraBody,
      },
    });

  let bookRes = await createReservation();
  if (!bookRes.ok) {
    const soldOutErr = findSoldOutError(bookRes.data);
    if (soldOutErr) {
      console.log(`   -> Vehicle unavailable (${soldOutErr.code}): ${soldOutErr.message}`);
      return { rateCode, status: "sold_out", code: soldOutErr.code };
    }

    const priceErr = findPriceChangeError(bookRes.data);
    if (priceErr) {
      const details = priceErr.details ?? {};
      const previousTotal = details.previous_total ?? quotedTotal;
      const updatedTotal = details.updated_total ?? null;
      const currency = details.currency ?? "EUR";
      const accepted = process.env.TRAVELKIT_ACCEPT_PRICE_CHANGE === "yes";
      console.log(
        `   -> Rate changed (${priceErr.code}) from ${previousTotal} to ${updatedTotal} ${currency}`,
        accepted
          ? "— explicitly re-confirmed via TRAVELKIT_ACCEPT_PRICE_CHANGE=yes."
          : "— reconfirmation required; halting reservation until traveler approves updated total.",
      );
      if (!accepted) {
        return {
          rateCode,
          status: "reconfirmation_required",
          code: priceErr.code,
          previousTotal,
          updatedTotal,
          currency,
        };
      }
      await confirmLiveWrite(
        `Avis Budget car reservation at updated total (${updatedTotal} ${currency})`,
      );
      bookRes = await createReservation({
        accept_price_change: true,
        ...(updatedTotal ? { expected_total: { amount: updatedTotal, currency } } : {}),
      });
      if (!bookRes.ok) {
        const retryPriceErr = findPriceChangeError(bookRes.data);
        if (retryPriceErr) {
          return {
            rateCode,
            status: "reconfirmation_required",
            code: retryPriceErr.code,
            previousTotal,
            updatedTotal,
            currency,
          };
        }
        throw new Error(
          `POST /cars/reservation/v2 failed after price reconfirmation (${bookRes.status}): ${JSON.stringify(bookRes.data)}`,
        );
      }
    } else {
      throw new Error(`POST /cars/reservation/v2 failed (${bookRes.status}): ${JSON.stringify(bookRes.data)}`);
    }
  }

  const booked = bookRes.data;
  const confirmationNumber = booked.reservation.confirmationNumber;
  console.log(`   -> Confirmed: ${confirmationNumber} (total=${booked.reservation.total.amount} EUR)`);

  await confirmLiveWrite(`Avis Budget reservation cancellation (${confirmationNumber})`);
  console.log("5. Cancelling reservation...");
  const cancelled = await req(fetchImpl, "DELETE", `/cars/reservation/v2/${confirmationNumber}`, { token });
  console.log(`   -> Final status: ${cancelled.reservation.status}`);
  return { rateCode, confirmationNumber, status: cancelled.reservation.status };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
