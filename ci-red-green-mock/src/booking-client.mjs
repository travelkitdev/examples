/**
 * Red -> Green Travel Booking & Webhook Safety Reference
 *
 * Demonstrates two classic production travel-tech bugs (RED) and their deterministic fixes (GREEN),
 * aligned with `mock.travelkit.dev` fixtures (`property_id=99001` + `--duplicate` webhooks).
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
 * GREEN (Fixed): Verifies Expedia/Duffel HMAC-SHA256 webhook signature AND deduplicates
 * by `X-TravelKit-Event-Id` / `event_id` so `--duplicate` replays are idempotent no-ops.
 */
export function createIdempotentWebhookProcessor(secret) {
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

      const expected = await hmacSha256Hex(secret, `${tsMatch[1]}.${rawBody}`);
      if (!timingSafeHexEqual(sigMatch[1], expected)) {
        return { applied: false, status: 401, error: "invalid_signature" };
      }

      const event = JSON.parse(rawBody);
      const eventId = headers["x-travelkit-event-id"] || headers["X-TravelKit-Event-Id"] || event.event_id;
      if (seenEventIds.has(eventId)) {
        return { applied: false, status: 200, duplicate: true };
      }

      seenEventIds.add(eventId);
      applied.push(eventId);
      return { applied: true, status: 200, duplicate: false };
    },
  };
}
