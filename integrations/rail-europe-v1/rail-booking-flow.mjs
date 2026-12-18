#!/usr/bin/env node
/**
 * Rail Europe ERA API v1 — Contract-Shaped Stateful High-Speed Rail Flow (Zero Dependencies)
 *
 * Works against TravelKit Mock Platform (https://mock.travelkit.dev/rail-europe) out of the box.
 * For production/UAT, set ERA_BASE_URL (e.g. https://api.era.raileurope.com),
 * ERA_AUTH_URL (e.g. https://auth.era.raileurope.com), ERA_CLIENT_ID, ERA_CLIENT_SECRET,
 * ERA_POS, and TRAVELKIT_ALLOW_LIVE=true (plus TTY confirmation or TRAVELKIT_CONFIRM_LIVE_WRITE=yes for prebook/checkout).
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
const SESSION_ID = process.env.TK_SESSION ?? `era-starter-${Date.now()}`;

async function req(fetchImpl, method, path, { baseUrl = BASE_URL, token, body, formBody } = {}) {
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

  console.log("2. Searching Paris Gare de Lyon (FR:paris_gare_de_lyon / 8768600) -> Lyon Part-Dieu (FR:lyon / 8772319)...");
  const search = await req(fetchImpl, "POST", "/offers/point-to-point/searches", {
    token,
    body: {
      legs: [
        {
          origin: { code: "FR:paris_gare_de_lyon", type: "station" },
          destination: { code: "FR:lyon", type: "city" },
          departure: "2027-06-15T09:00:00",
        },
      ],
      travelers: [{ age: 30 }],
    },
  });
  const offerLocation = search.offers[0].location;
  console.log(`   -> Selected offer: ${offerLocation}`);

  await confirmLiveWrite(`Rail Europe ERA prebook (${offerLocation})`);
  console.log("3. Prebooking rail journey...");
  const prebook = await req(fetchImpl, "POST", "/bookings", {
    token,
    body: {
      items: [{ offerLocations: [offerLocation] }],
      travelers: [{ firstName: "Ada", lastName: "Lovelace", email: "ada@example.com" }],
    },
  });
  console.log(`   -> Prebooked bookingId: ${prebook.id} (status=${prebook.bookingStatus})`);

  await confirmLiveWrite(`Rail Europe ERA ticket checkout confirm (${prebook.id} — non-reversed by starter)`);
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
