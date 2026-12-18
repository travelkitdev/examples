#!/usr/bin/env node
/**
 * Airwallex Travel VCC API v1 — Contract-Shaped Virtual Card Lifecycle (Zero Dependencies)
 *
 * Works against TravelKit Mock Platform (https://mock.travelkit.dev/airwallex) out of the box.
 * Note: Card authorization simulation is sandbox-only (not available on production api.airwallex.com)
 * and live cards/create requires additional cardholder/program fields.
 * For sandbox/production, set AIRWALLEX_BASE_URL, AIRWALLEX_CLIENT_ID, AIRWALLEX_API_KEY, and TRAVELKIT_ALLOW_LIVE=true.
 * Live card issuing / simulation writes also require TTY confirmation or TRAVELKIT_CONFIRM_LIVE_WRITE=yes.
 */

import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";

const BASE_URL = (process.env.AIRWALLEX_BASE_URL ?? "https://mock.travelkit.dev/airwallex").replace(/\/+$/, "");
const IS_MOCK = ["mock.travelkit.dev", "localhost", "127.0.0.1"].includes(new URL(BASE_URL).hostname);
if (!IS_MOCK && process.env.TRAVELKIT_ALLOW_LIVE !== "true") {
  throw new Error(
    `Refusing to run card-issuing starter against non-mock host (${BASE_URL}) without TRAVELKIT_ALLOW_LIVE=true.`,
  );
}
if (!IS_MOCK && (!process.env.AIRWALLEX_CLIENT_ID || !process.env.AIRWALLEX_API_KEY)) {
  throw new Error("Non-mock targets require explicit AIRWALLEX_CLIENT_ID and AIRWALLEX_API_KEY.");
}
const CLIENT_ID = process.env.AIRWALLEX_CLIENT_ID ?? "tk_awx_client";
const API_KEY = process.env.AIRWALLEX_API_KEY ?? "tk_awx_key";
const SESSION_ID = process.env.TK_SESSION ?? `awx-starter-${Date.now()}`;

async function req(fetchImpl, method, path, { headers = {}, body } = {}) {
  const res = await fetchImpl(`${BASE_URL}${path}`, {
    method,
    headers: {
      Accept: "application/json",
      "User-Agent": "TravelKit-Starter/airwallex-v1/1.0",
      "Content-Type": "application/json",
      "X-TravelKit-Session": SESSION_ID,
      ...headers,
    },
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
  console.log("1. Logging in to obtain Airwallex Bearer token...");
  const login = await req(fetchImpl, "POST", "/api/v1/authentication/login", {
    headers: { "x-client-id": CLIENT_ID, "x-api-key": API_KEY },
  });
  const authHeaders = { Authorization: `Bearer ${login.token}` };

  await confirmLiveWrite("Airwallex single-use virtual card issuance (350 EUR ceiling)");
  console.log("2. Issuing Single-Use EUR Travel VCC (350 EUR ceiling)...");
  const card = await req(fetchImpl, "POST", "/api/v1/issuing/cards/create", {
    headers: authHeaders,
    body: {
      request_id: `vcc-${SESSION_ID}`,
      usage: "SINGLE_USE",
      authorization_controls: {
        transaction_limits: { currency: "EUR", limits: [{ amount: 350, interval: "ALL_TIME" }] },
        allowed_currencies: ["EUR"],
      },
      metadata: { booking_reference: "EXP-9001" },
    },
  });
  console.log(`   -> Issued card_id: ${card.card_id} (status=${card.card_status})`);

  console.log("3. Simulating hotel merchant authorization (320 EUR, sandbox-only endpoint)...");
  const authz = await req(fetchImpl, "POST", "/api/v1/simulation/issuing/create", {
    headers: authHeaders,
    body: {
      card_id: card.card_id,
      amount: 320,
      currency: "EUR",
      merchant_name: "TK Demo Bosphorus Grand Hotel",
    },
  });
  console.log(`   -> Authorization status: ${authz.status}`);

  console.log("4. Verifying single-use card auto-closed...");
  const after = await req(fetchImpl, "GET", `/api/v1/issuing/cards/${card.card_id}`, { headers: authHeaders });
  console.log(`   -> Card status after charge: ${after.card_status}`);
  return { cardId: card.card_id, authStatus: authz.status, finalCardStatus: after.card_status };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
