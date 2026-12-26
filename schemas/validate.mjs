#!/usr/bin/env node
/**
 * Validates Travel JSON Schemas v1 invariants with Ajv Draft 2020-12:
 *   1. All stations in datasets/rail-stations-major.json (including all 5 German DB-EVA stations)
 *      conform to schemas/v1/rail-journey.json.
 *   2. common.json#/$defs/Duration enforces ISO 8601 duration syntax via `pattern` (rejecting
 *      non-durations like "banana" even without format validation enabled).
 *   3. common.json#/$defs/Price rejects negative `total` and `base` amounts via NonNegativeMoney.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Ajv2020 = require("ajv/dist/2020").default;
const addFormats = require("ajv-formats");

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemasDir = path.join(repoRoot, "schemas/v1");

function createAjv(withFormats) {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  if (withFormats) addFormats(ajv);
  for (const file of fs.readdirSync(schemasDir)) {
    if (file.endsWith(".json") && file !== "index.json") {
      ajv.addSchema(JSON.parse(fs.readFileSync(path.join(schemasDir, file), "utf8")));
    }
  }
  return ajv;
}

const ajv = createAjv(true);
const ajvNoFormats = createAjv(false);

const validateRailJourney = ajv.getSchema("https://travelkit.dev/schemas/v1/rail-journey.json");
const validateRailStation = ajv.getSchema("https://travelkit.dev/schemas/v1/rail-journey.json#/$defs/RailStation");
const validateDurationWithFormats = ajv.getSchema("https://travelkit.dev/schemas/v1/common.json#/$defs/Duration");
const validateDurationPatternOnly = ajvNoFormats.getSchema("https://travelkit.dev/schemas/v1/common.json#/$defs/Duration");
const validatePrice = ajv.getSchema("https://travelkit.dev/schemas/v1/common.json#/$defs/Price");

assert.ok(validateRailJourney, "rail-journey.json schema not loaded");
assert.ok(validateRailStation, "rail-journey.json RailStation $def not loaded");
assert.ok(validateDurationWithFormats, "common.json Duration $def not loaded");
assert.ok(validateDurationPatternOnly, "common.json Duration $def (pattern-only) not loaded");
assert.ok(validatePrice, "common.json Price $def not loaded");

// 1. Validate all rail stations in datasets/rail-stations-major.json, verifying all 5 German DB-EVA stations
const railDataset = JSON.parse(fs.readFileSync(path.join(repoRoot, "datasets/rail-stations-major.json"), "utf8"));
const dbEvaStations = railDataset.items.filter((s) => s.codeSystem === "DB-EVA");
assert.equal(dbEvaStations.length, 5, `Expected 5 German DB-EVA stations, found ${dbEvaStations.length}`);

for (const st of railDataset.items) {
  const stationObj = {
    code: st.code,
    codeSystem: st.codeSystem,
    name: st.name,
    countryCode: st.country,
  };
  assert.ok(
    validateRailStation(stationObj),
    `Rail station ${st.code} (${st.codeSystem}) failed RailStation schema: ${JSON.stringify(validateRailStation.errors)}`,
  );
}

for (const st of dbEvaStations) {
  const journey = {
    id: `rail_db_${st.code}`,
    legs: [
      {
        id: "leg_1",
        operator: { code: "DB", system: "UIC", name: "Deutsche Bahn" },
        trainNumber: "ICE 501",
        departure: {
          station: {
            code: st.code,
            codeSystem: st.codeSystem,
            name: st.name,
            countryCode: st.country,
          },
          at: "2027-06-15T08:00:00+02:00",
        },
        arrival: {
          station: {
            code: "8727100",
            codeSystem: "UIC",
            name: "Paris Gare du Nord",
            countryCode: "FR",
          },
          at: "2027-06-15T14:15:00+02:00",
        },
        duration: "PT6H15M",
        travelClass: "second",
      },
    ],
    duration: "PT6H15M",
    price: { total: { amount: "89.90", currency: "EUR" } },
  };
  assert.ok(
    validateRailJourney(journey),
    `DB-EVA rail journey for ${st.name} (${st.code}) failed rail-journey.json: ${JSON.stringify(validateRailJourney.errors)}`,
  );
}
console.log(`PASS   all ${railDataset.items.length} rail stations (including ${dbEvaStations.length} German DB-EVA stations) conform to rail-journey.json`);

// 2. Duration pattern rejects "banana" and malformed ISO 8601 durations even without ajv-formats
for (const validDur of ["PT2H16M", "PT5H10M", "P1DT2H30M", "PT30S", "P2W", "P1Y2M3DT4H5M6S"]) {
  assert.ok(validateDurationWithFormats(validDur), `Valid duration '${validDur}' should pass`);
  assert.ok(validateDurationPatternOnly(validDur), `Valid duration '${validDur}' should pass pattern check`);
}
assert.ok(validateDurationPatternOnly("PT30.5S"), "ISO 8601 fractional seconds should pass Duration pattern");
for (const badDur of ["banana", "", "P", "PT", "-PT1H", "2H30M", "P1DT"]) {
  assert.equal(validateDurationWithFormats(badDur), false, `Invalid duration '${badDur}' must fail`);
  assert.equal(
    validateDurationPatternOnly(badDur),
    false,
    `Invalid duration '${badDur}' must fail pattern check even without ajv-formats`,
  );
}
console.log('PASS   common.json Duration pattern accepts ISO 8601 durations and rejects "banana" & malformed values');

// 3. Price.total and Price.base reject negative amounts via NonNegativeMoney
assert.ok(validatePrice({ total: { amount: "0.00", currency: "EUR" }, base: { amount: "0.00", currency: "EUR" } }));
assert.ok(validatePrice({ total: { amount: "149.00", currency: "EUR" }, base: { amount: "120.00", currency: "EUR" } }));
assert.equal(
  validatePrice({ total: { amount: "-10.00", currency: "EUR" } }),
  false,
  "Negative Price.total must fail common.json#/$defs/Price",
);
assert.equal(
  validatePrice({ total: { amount: "100.00", currency: "EUR" }, base: { amount: "-5.00", currency: "EUR" } }),
  false,
  "Negative Price.base must fail common.json#/$defs/Price",
);
console.log("PASS   common.json Price rejects negative total and base via NonNegativeMoney");
