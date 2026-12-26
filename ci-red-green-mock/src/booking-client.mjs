/**
 * Red -> Green Travel Booking & Webhook Safety Reference
 *
 * Demonstrates three classic production travel-tech bugs (RED) and their deterministic fixes (GREEN),
 * aligned with `mock.travelkit.dev` fixtures (`property_id=99001`, `--duplicate` webhooks,
 * and Hotelbeds APItude 1.0 `X-Signature`).
 */

const encoder = new TextEncoder();

export async function hmacSha256Hex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeHexEqual(a, b) {
  const la = a.toLowerCase();
  const lb = b.toLowerCase();
  if (la.length !== lb.length) return false;
  let diff = 0;
  for (let i = 0; i < la.length; i++) diff |= la.charCodeAt(i) ^ lb.charCodeAt(i);
  return diff === 0;
}

const HOTELBEDS_MOCK_BASE_URL = "https://mock.travelkit.dev/hotelbeds";

export async function hotelbedsXSignature(apiKey, secret, unixTimestamp) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(`${apiKey}${secret}${unixTimestamp}`),
  );
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function verifyHotelbedsSignature({ apiKey, secret, signature, nowSeconds, windowSeconds = 60 }) {
  if (!/^[a-f0-9]{64}$/i.test(signature ?? "")) return false;
  for (let offset = -windowSeconds; offset <= windowSeconds; offset++) {
    const expected = await hotelbedsXSignature(apiKey, secret, nowSeconds + offset);
    if (timingSafeHexEqual(signature, expected)) return true;
  }
  return false;
}

async function hotelbedsSearchRequest(payload, headers, { baseUrl, fetchImpl }) {
  const res = await fetchImpl(`${baseUrl}/hotel-api/1.0/hotels`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  return { status: res.status, ok: res.ok, headers: res.headers, body: await res.json() };
}

/**
 * RED (Buggy): Signs with a caller-supplied timestamp/secret that may be stale or mismatched,
 * causing `mock.travelkit.dev/hotelbeds` to reject the request with `401 UNAUTHORIZED`.
 */
export async function naiveHotelbedsSearch(
  payload,
  { apiKey, secret, timestampSeconds, baseUrl = HOTELBEDS_MOCK_BASE_URL, fetchImpl = fetch },
) {
  const headers = {
    "Api-key": apiKey,
    "X-Signature": await hotelbedsXSignature(apiKey, secret, timestampSeconds),
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  return hotelbedsSearchRequest(payload, headers, { baseUrl, fetchImpl });
}

/**
 * GREEN (Fixed): Computes a fresh unix-seconds timestamp and SHA-256 hex digest per request
 * using Node.js Web Crypto, so `mock.travelkit.dev/hotelbeds` responds `200 OK`.
 */
export async function guardedHotelbedsSearch(
  payload,
  {
    apiKey,
    secret,
    now = () => Math.floor(Date.now() / 1000),
    baseUrl = HOTELBEDS_MOCK_BASE_URL,
    fetchImpl = fetch,
  },
) {
  const headers = {
    "Api-key": apiKey,
    "X-Signature": await hotelbedsXSignature(apiKey, secret, now()),
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  return hotelbedsSearchRequest(payload, headers, { baseUrl, fetchImpl });
}

/**
 * RED (Buggy): Ignores `status === "price_changed"` from Expedia Rapid price_check (`property_id=99001`)
 * and silently commits the higher +12% booking without user re-confirmation.
 */
export async function naiveBookAfterPriceCheck(priceCheckResponse, bookFn) {
  return bookFn({
    bookUrl: priceCheckResponse.links.book.href,
    chargedTotal: priceCheckResponse.new_total ?? priceCheckResponse.quoted_total,
  });
}

/**
 * GREEN (Fixed): Halts booking whenever supplier re-quote increases the price (`price_changed`)
 * and forces explicit re-confirmation before charging the customer.
 */
export async function safeBookAfterPriceCheck(priceCheckResponse, bookFn, { userReconfirmed = false } = {}) {
  if (priceCheckResponse.status === "price_changed" && !userReconfirmed) {
    const oldAmount = Number(priceCheckResponse.quoted_total);
    const newAmount = Number(priceCheckResponse.new_total);
    const deltaPct = oldAmount > 0 ? Math.round(((newAmount - oldAmount) / oldAmount) * 100) : null;
    return {
      booked: false,
      status: "reconfirmation_required",
      oldTotal: priceCheckResponse.quoted_total,
      newTotal: priceCheckResponse.new_total,
      deltaPct,
    };
  }
  const booked = await bookFn({
    bookUrl: priceCheckResponse.links.book.href,
    chargedTotal: priceCheckResponse.new_total ?? priceCheckResponse.quoted_total,
  });
  return { booked: true, ...booked };
}

/**
 * RED (Buggy): Applies every incoming webhook without verifying signature or deduplicating `eventId`.
 * Duplicate delivery (`npx @travelkit/mock-cli webhook --duplicate`) causes double cancellation/refund.
 */
export function createNaiveWebhookProcessor() {
  const applied = [];
  return {
    applied,
    async handle(_headers, rawBody) {
      const event = JSON.parse(rawBody);
      applied.push(event.event_id);
      return { applied: true, duplicate: false };
    },
  };
}

/**
 * GREEN (Fixed): Verifies Expedia/Duffel HMAC-SHA256 webhook signature, enforces a strict
 * timestamp freshness window (±300s default to block replay attacks), AND deduplicates strictly
 * on the signed payload's `event_id` (never trusting unsigned headers).
 */
export function createIdempotentWebhookProcessor(
  secret,
  { nowSeconds = () => Math.floor(Date.now() / 1000), maxAgeSeconds = 300 } = {},
) {
  const seenEventIds = new Set();
  const applied = [];

  return {
    applied,
    async handle(headers, rawBody) {
      const auth = headers["authorization"] || headers["Authorization"] || "";
      const sigMatch = /signature=([a-f0-9]{64})/i.exec(auth);
      const tsMatch = /timestamp=(\d+)/i.exec(auth);
      if (!sigMatch || !tsMatch) {
        return { applied: false, status: 401, error: "missing_or_malformed_signature" };
      }

      const timestampSec = Number.parseInt(tsMatch[1], 10);
      const now = nowSeconds();
      if (!Number.isFinite(timestampSec) || Math.abs(now - timestampSec) > maxAgeSeconds) {
        return { applied: false, status: 401, error: "timestamp_out_of_window" };
      }

      const expected = await hmacSha256Hex(secret, `${tsMatch[1]}.${rawBody}`);
      if (!timingSafeHexEqual(sigMatch[1], expected)) {
        return { applied: false, status: 401, error: "invalid_signature" };
      }

      const event = JSON.parse(rawBody);
      // Always deduplicate on the cryptographically signed payload event_id — never an unsigned header.
      const eventId = typeof event?.event_id === "string" && event.event_id.trim()
        ? event.event_id.trim()
        : typeof event?.id === "string" && event.id.trim()
          ? event.id.trim()
          : "";
      if (!eventId) {
        return { applied: false, status: 400, error: "missing_signed_event_id" };
      }
      if (seenEventIds.has(eventId)) {
        return { applied: false, status: 200, duplicate: true };
      }

      seenEventIds.add(eventId);
      applied.push(eventId);
      return { applied: true, status: 200, duplicate: false };
    },
  };
}
