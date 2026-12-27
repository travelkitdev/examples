#!/usr/bin/env node
/**
 * Rail Europe ERA API v1 — Contract-Shaped Stateful High-Speed Rail Flow (Zero Dependencies)
 *
 * Works against TravelKit Mock Platform (https://mock.travelkit.dev/rail-europe) out of the box.
 * For production/UAT, set ERA_BASE_URL (e.g. https://api.era.raileurope.com),
 * ERA_AUTH_URL (e.g. https://auth.era.raileurope.com), ERA_CLIENT_ID, ERA_CLIENT_SECRET,
 * ERA_POS, and TRAVELKIT_ALLOW_LIVE=true (plus TTY confirmation or TRAVELKIT_CONFIRM_LIVE_WRITE=yes for prebook/checkout).
 * Pass DESTINATION_CODE=99001 to exercise `priceChanged` (+12% on prebook) handling; set
 * TRAVELKIT_ACCEPT_PRICE_CHANGE=yes only after explicit traveler re-confirmation.
 */

import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

const MOCK_HOSTS = new Set(["mock.travelkit.dev", "localhost", "127.0.0.1"]);
const BASE_URL = (process.env.ERA_BASE_URL ?? "https://mock.travelkit.dev/rail-europe").replace(/\/+$/, "");
const AUTH_URL = (process.env.ERA_AUTH_URL ?? BASE_URL).replace(/\/+$/, "");
const IS_MOCK =
  MOCK_HOSTS.has(new URL(BASE_URL).hostname) && MOCK_HOSTS.has(new URL(AUTH_URL).hostname);
if (!IS_MOCK && process.env.TRAVELKIT_ALLOW_LIVE !== "true") {
  throw new Error(
    `Refusing to run booking starter against non-mock host (${BASE_URL} / ${AUTH_URL}) without TRAVELKIT_ALLOW_LIVE=true.`,
  );
}
if (!IS_MOCK && (!process.env.ERA_CLIENT_ID || !process.env.ERA_CLIENT_SECRET || !process.env.ERA_POS)) {
  throw new Error("Non-mock targets require explicit ERA_CLIENT_ID, ERA_CLIENT_SECRET, and ERA_POS.");
}
const CLIENT_ID = process.env.ERA_CLIENT_ID ?? "tk_era_client";
const CLIENT_SECRET = process.env.ERA_CLIENT_SECRET ?? "tk_era_secret";
const POS = process.env.ERA_POS ?? "tk_pos_demo";
const DESTINATION_CODE = process.env.DESTINATION_CODE ?? "FR:lyon";
const SESSION_ID = process.env.TK_SESSION ?? `era-starter-${Date.now()}`;

async function rawReq(fetchImpl, method, path, { baseUrl = BASE_URL, token, body, formBody } = {}) {
  const res = await fetchImpl(`${baseUrl}${path}`, {
    method,
    headers: {
      Accept: "application/json",
      "User-Agent": "TravelKit-Starter/rail-europe-v1/1.0",
      ...(formBody
        ? { "Content-Type": "application/x-www-form-urlencoded" }
        : { "Content-Type": "application/json" }),
      "X-TravelKit-Session": SESSION_ID,
      ...(token ? { Authorization: `Bearer ${token}`, "X-Point-Of-Sale": POS } : {}),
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

function extractPriceObject(candidate) {
  if (!candidate || typeof candidate !== "object") return null;
  const raw = candidate.amount ?? candidate.value;
  const amount = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(amount)) return null;
  return { amount, currency: candidate.currency ?? null };
}

function extractOfferPrice(offer) {
  return (
    extractPriceObject(offer?.prices?.total?.billing) ??
    extractPriceObject(offer?.prices?.total?.billings?.[0]?.billingPrice) ??
    extractPriceObject(offer?.totalPrice) ??
    null
  );
}

function extractPrebookPrice(prebook) {
  return (
    extractPriceObject(prebook?.totalPrice) ??
    extractPriceObject(prebook?.prices?.total?.billing) ??
    extractPriceObject(prebook?.prices?.total?.billings?.[0]?.billingPrice) ??
    null
  );
}

function findEraPriceChangeError(data) {
  if (["price_changed", "PRICE_CHANGED", "fare_changed"].includes(data?.code)) {
    return { code: data.code, message: data.label ?? data.message ?? "Rail fare changed." };
  }
  return null;
}

function findEraSoldOutError(data) {
  if (["seats_unavailable", "sold_out", "SOLD_OUT"].includes(data?.code)) {
    return { code: data.code, message: data.label ?? data.message ?? "Seats unavailable." };
  }
  return null;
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
  console.log("1. Minting ERA OAuth2 token...");
  const oauth = await req(fetchImpl, "POST", "/oauth20/token", {
    baseUrl: AUTH_URL,
    formBody: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
    }).toString(),
  });
  const token = oauth.access_token;

  console.log(`2. Searching Paris Gare de Lyon (FR:paris_gare_de_lyon / 8768600) -> ${DESTINATION_CODE}...`);
  const search = await req(fetchImpl, "POST", "/offers/point-to-point/searches", {
    token,
    body: {
      legs: [
        {
          origin: { code: "FR:paris_gare_de_lyon", type: "station" },
          destination: { code: DESTINATION_CODE, type: "city" },
          departure: "2027-06-15T09:00:00",
        },
      ],
      travelers: [{ age: 30 }],
    },
  });
  const offer = search.offers?.[0];
  if (!offer) {
    console.log("   -> No rail offers returned — exiting cleanly.");
    return { status: "sold_out" };
  }
  const offerLocation = offer.location;
  const quotedTotal = extractOfferPrice(offer);
  console.log(
    `   -> Selected offer: ${offerLocation}${quotedTotal ? ` (quoted=${quotedTotal.amount} ${quotedTotal.currency ?? ""})` : ""}`,
  );

  await confirmLiveWrite(`Rail Europe ERA prebook (${offerLocation})`);
  console.log("3. Prebooking rail journey...");
  const prebookRes = await rawReq(fetchImpl, "POST", "/bookings", {
    token,
    body: {
      items: [{ offerLocations: [offerLocation] }],
      travelers: [{ firstName: "Ada", lastName: "Lovelace", email: "ada@example.com" }],
    },
  });
  if (!prebookRes.ok) {
    const soldOutErr = findEraSoldOutError(prebookRes.data);
    if (soldOutErr) {
      console.log(`   -> Rail seats unavailable (${soldOutErr.code}): ${soldOutErr.message}`);
      return { offerLocation, status: "sold_out", code: soldOutErr.code };
    }
    const priceErr = findEraPriceChangeError(prebookRes.data);
    if (priceErr) {
      console.log(`   -> Prebook rejected due to fare change (${priceErr.code}): ${priceErr.message}`);
      return {
        offerLocation,
        status: "reconfirmation_required",
        code: priceErr.code,
        previousTotal: quotedTotal,
        message: priceErr.message,
      };
    }
    throw new Error(`POST /bookings failed (${prebookRes.status}): ${JSON.stringify(prebookRes.data)}`);
  }

  const prebook = prebookRes.data;
  const prebookTotal = extractPrebookPrice(prebook);
  console.log(
    `   -> Prebooked bookingId: ${prebook.id} (status=${prebook.bookingStatus}${prebookTotal ? `, totalPrice=${prebookTotal.amount} ${prebookTotal.currency ?? ""}` : ""})`,
  );

  // TravelKit safety rule: never confirm ticket checkout if prebook price increased or priceChanged is flagged.
  const flaggedPriceChanged = prebook.priceChanged === true || prebook.price_changed === true;
  const currencyChanged = Boolean(
    quotedTotal?.currency && prebookTotal?.currency && quotedTotal.currency !== prebookTotal.currency,
  );
  const priceIncreased = Boolean(
    quotedTotal && prebookTotal && prebookTotal.amount > quotedTotal.amount + 0.001,
  );
  if (flaggedPriceChanged || priceIncreased || currencyChanged) {
    const accepted = process.env.TRAVELKIT_ACCEPT_PRICE_CHANGE === "yes";
    console.log(
      `   -> Rail fare changed from ${quotedTotal ? `${quotedTotal.amount} ${quotedTotal.currency ?? ""}` : "quoted"} to ${prebookTotal ? `${prebookTotal.amount} ${prebookTotal.currency ?? ""}` : "updated"}`,
      accepted
        ? "— explicitly re-confirmed via TRAVELKIT_ACCEPT_PRICE_CHANGE=yes."
        : "— halting checkout confirm until explicit traveler re-confirmation (set TRAVELKIT_ACCEPT_PRICE_CHANGE=yes).",
    );
    if (!accepted) {
      return {
        offerLocation,
        bookingId: prebook.id,
        status: "reconfirmation_required",
        previousTotal: quotedTotal,
        newTotal: prebookTotal,
      };
    }
  }

  await confirmLiveWrite(
    `Rail Europe ERA ticket checkout confirm (${prebook.id}${prebookTotal ? `, ${prebookTotal.amount} ${prebookTotal.currency ?? ""}` : ""} — non-reversed by starter)`,
  );
  console.log("4. Confirming ticket checkout...");
  const confirmed = await req(fetchImpl, "POST", `/bookings/${prebook.id}/checkout/confirm`, { token });
  console.log(
    `   -> Confirmed bookingStatus=${confirmed.bookingStatus}, tickets=${confirmed.tickets.length}`,
  );
  return { offerLocation, bookingId: prebook.id, status: confirmed.bookingStatus };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
