import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { run as runAvisFlow } from "./avis-budget-v2/car-rental-flow.mjs";
import { runDuffelFlightFlow } from "./duffel-v2/flight-booking-flow.mjs";
import { runExpediaBookingFlow } from "./expedia-rapid-v3/booking-flow.mjs";

const integrationsDir = path.dirname(fileURLToPath(import.meta.url));

test("Expedia Rapid Python starter halts on +12% price_changed without calling POST book", () => {
  const pyScript = `
import os, sys
sys.path.insert(0, ${JSON.stringify(path.join(integrationsDir, "expedia-rapid-v3"))})
import booking_flow

calls = []
def fake_http(method, req_path, body=None):
    calls.append((method, req_path))
    if req_path.startswith("/v3/properties/availability"):
        return 200, [{
            "property_id": "99001",
            "rooms": [{
                "rates": [{
                    "bed_groups": {"bg1": {"links": {"price_check": {"href": "/v3/properties/99001/price-check"}}}},
                    "occupancy_pricing": {"2": {"totals": {"inclusive": {"request_currency": {"value": "240.00", "currency": "EUR"}}}}}
                }]
            }]
        }]
    if req_path == "/v3/properties/99001/price-check":
        return 200, {
            "status": "price_changed",
            "occupancy_pricing": {"2": {"totals": {"inclusive": {"request_currency": {"value": "268.80", "currency": "EUR"}}}}},
            "links": {"book": {"href": "/v3/itineraries"}}
        }
    raise AssertionError(f"Unexpected call after price_changed: {method} {req_path}")

os.environ.pop("TRAVELKIT_ACCEPT_PRICE_CHANGE", None)
res = booking_flow.run_expedia_booking_flow(http_json_fn=fake_http, property_id="99001")
assert res["status"] == "reconfirmation_required", res
assert res["previous_total"]["value"] == "240.00", res
assert res["new_total"]["value"] == "268.80", res
assert all(m != "POST" for m, _ in calls), f"POST must not be called: {calls}"
print("PY_PRICE_CHANGE_GUARD_OK")
`;

  const out = execFileSync("python3", ["-c", pyScript], { encoding: "utf8" });
  assert.match(out, /PY_PRICE_CHANGE_GUARD_OK/);
});

test("Expedia Rapid Node starter halts on price_changed without calling POST book", async () => {
  const prev = process.env.TRAVELKIT_ACCEPT_PRICE_CHANGE;
  delete process.env.TRAVELKIT_ACCEPT_PRICE_CHANGE;
  let calledPost = false;
  try {
    const fakeFetch = async (url, init = {}) => {
      const target = String(url);
      if (init.method === "POST") calledPost = true;
      if (target.includes("/v3/properties/content")) {
        return Response.json({ "10001": { name: "Demo Hotel" } }, { status: 200 });
      }
      if (target.includes("/v3/properties/availability")) {
        return Response.json(
          [
            {
              property_id: "99001",
              rooms: [
                {
                  rates: [
                    {
                      bed_groups: { bg1: { links: { price_check: { href: "/v3/properties/99001/price-check" } } } },
                      occupancy_pricing: {
                        "2": { totals: { inclusive: { request_currency: { value: "240.00", currency: "EUR" } } } },
                      },
                    },
                  ],
                },
              ],
            },
          ],
          { status: 200 },
        );
      }
      if (target.includes("/price-check")) {
        return Response.json(
          {
            status: "price_changed",
            occupancy_pricing: {
              "2": { totals: { inclusive: { request_currency: { value: "268.80", currency: "EUR" } } } },
            },
            links: { book: { href: "/v3/itineraries" } },
          },
          { status: 200 },
        );
      }
      throw new Error(`Unexpected URL: ${target}`);
    };

    const result = await runExpediaBookingFlow(fakeFetch);
    assert.equal(result.status, "reconfirmation_required");
    assert.equal(calledPost, false);
  } finally {
    if (prev !== undefined) process.env.TRAVELKIT_ACCEPT_PRICE_CHANGE = prev;
  }
});

test("Duffel v2 starter halts cleanly on offer_price_changed without retrying booking", async () => {
  const prev = process.env.TRAVELKIT_ACCEPT_PRICE_CHANGE;
  delete process.env.TRAVELKIT_ACCEPT_PRICE_CHANGE;
  let orderPosts = 0;
  try {
    const fakeFetch = async (url) => {
      const target = String(url);
      if (target.includes("/air/offer_requests")) {
        return Response.json(
          {
            data: {
              offers: [
                {
                  id: "off_pc1",
                  total_amount: "200.00",
                  total_currency: "EUR",
                  passengers: [{ id: "pas_1" }],
                },
              ],
            },
          },
          { status: 201 },
        );
      }
      if (target.includes("/air/orders")) {
        orderPosts += 1;
        return Response.json(
          {
            errors: [
              {
                type: "airline_error",
                code: "offer_price_changed",
                title: "Offer price changed",
                message: "Fare repriced by airline from 200.00 EUR to 224.00 EUR.",
              },
            ],
          },
          { status: 422 },
        );
      }
      throw new Error(`Unexpected URL: ${target}`);
    };

    const result = await runDuffelFlightFlow(fakeFetch);
    assert.equal(result.status, "reconfirmation_required");
    assert.equal(result.code, "offer_price_changed");
    assert.equal(orderPosts, 1);
  } finally {
    if (prev !== undefined) process.env.TRAVELKIT_ACCEPT_PRICE_CHANGE = prev;
  }
});

test("Avis Budget v2 starter halts cleanly on RATE_CHANGED without confirming reservation", async () => {
  const prev = process.env.TRAVELKIT_ACCEPT_PRICE_CHANGE;
  delete process.env.TRAVELKIT_ACCEPT_PRICE_CHANGE;
  let reservationPosts = 0;
  try {
    const fakeFetch = async (url) => {
      const target = String(url);
      if (target.includes("/oauth/token/v2")) {
        return Response.json({ access_token: "tok_demo" }, { status: 200 });
      }
      if (target.includes("/cars/locations/v2/keyword")) {
        return Response.json({ locations: [{ code: "RATECHG" }] }, { status: 200 });
      }
      if (target.includes("/cars/catalog/v2/vehicles")) {
        return Response.json(
          {
            vehicles: [
              {
                category: { vehicle_class_code: "CDAR", make_model: "VW Golf" },
                rate_totals: {
                  rate: { rate_code: "RC_PC" },
                  pay_later: { reservation_total: "150.00" },
                },
              },
            ],
          },
          { status: 200 },
        );
      }
      if (target.includes("/cars/reservation/v2")) {
        reservationPosts += 1;
        return Response.json(
          {
            status: {
              errors: [
                {
                  code: "RATE_CHANGED",
                  message: "Rate changed by +15% from 150.00 to 172.50 EUR.",
                  details: { previous_total: "150.00", updated_total: "172.50", currency: "EUR" },
                },
              ],
            },
          },
          { status: 409 },
        );
      }
      throw new Error(`Unexpected URL: ${target}`);
    };

    const result = await runAvisFlow(fakeFetch);
    assert.equal(result.status, "reconfirmation_required");
    assert.equal(result.code, "RATE_CHANGED");
    assert.equal(result.previousTotal, "150.00");
    assert.equal(result.updatedTotal, "172.50");
    assert.equal(reservationPosts, 1);
  } finally {
    if (prev !== undefined) process.env.TRAVELKIT_ACCEPT_PRICE_CHANGE = prev;
  }
});
