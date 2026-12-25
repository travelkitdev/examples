#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Ajv2020 = require("ajv/dist/2020").default;
const addFormats = require("ajv-formats");

const suiteDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(suiteDir, "../..");

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
for (const file of fs.readdirSync(path.join(repoRoot, "schemas/v1"))) {
  if (file.endsWith(".json") && file !== "index.json") {
    ajv.addSchema(JSON.parse(fs.readFileSync(path.join(repoRoot, "schemas/v1", file), "utf8")));
  }
}

const validateMoneySchema = ajv.getSchema("https://travelkit.dev/schemas/v1/common.json#/$defs/Money");
const validateOfferSchema = ajv.getSchema("https://travelkit.dev/schemas/v1/offer.json");
assert.ok(validateMoneySchema, "common.json Money schema not loaded");
assert.ok(validateOfferSchema, "offer.json schema not loaded");

const currencies = new Map(
  JSON.parse(fs.readFileSync(path.join(repoRoot, "datasets/currencies.json"), "utf8")).items.map(
    (entry) => [entry.code, entry.minorUnits],
  ),
);

function decimalPlaces(amount) {
  return (amount.split(".")[1] ?? "").length;
}

// common.json keeps minor-unit precision and sign as guidance ("unless the source does");
// ISO 4217 fixtures enforce both as invariants on top of the JSON Schema check.
function checkMoney(money, where) {
  const errors = [];
  if (money.amount.startsWith("-")) errors.push(`${where}: negative amount ${money.amount}`);
  const minorUnits = currencies.get(money.currency);
  if (minorUnits === undefined) {
    errors.push(`${where}: ${money.currency} is not in datasets/currencies.json`);
  } else if (decimalPlaces(money.amount) > minorUnits) {
    errors.push(
      `${where}: ${money.amount} ${money.currency} has ${decimalPlaces(money.amount)} decimals, max ${minorUnits}`,
    );
  }
  return errors;
}

function checkOfferMoney(offer) {
  const entries = [["price.total", offer.price.total]];
  if (offer.price.base) entries.push(["price.base", offer.price.base]);
  for (const [index, tax] of (offer.price.taxes ?? []).entries()) {
    entries.push([`price.taxes[${index}].amount`, tax.amount]);
  }
  return entries.flatMap(([where, money]) => checkMoney(money, where));
}

function validateFixture(file, doc) {
  const isMoney = file.startsWith("money-");
  const isOffer = file.startsWith("offer-");
  assert.ok(isMoney || isOffer, `${file}: filename must start with money- or offer-`);

  const validateSchema = isMoney ? validateMoneySchema : validateOfferSchema;
  if (!validateSchema(doc)) {
    const errors = (validateSchema.errors ?? []).map(
      (error) => `${error.instancePath || "/"} ${error.message}`,
    );
    return { ok: false, stage: "schema", errors };
  }

  const errors = isMoney ? checkMoney(doc, "money") : checkOfferMoney(doc);
  return errors.length > 0 ? { ok: false, stage: "minor-unit/amount", errors } : { ok: true };
}

let count = 0;
for (const [dirName, expectValid] of [["valid", true], ["invalid", false]]) {
  const dir = path.join(suiteDir, dirName);
  const files = fs.readdirSync(dir).filter((file) => file.endsWith(".json")).sort();
  assert.ok(files.length >= 3, `${dirName}/ must contain at least 3 fixtures`);

  for (const file of files) {
    const doc = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    const result = validateFixture(file, doc);
    if (expectValid) {
      assert.ok(
        result.ok,
        `${dirName}/${file} should be valid, got ${result.stage}: ${(result.errors ?? []).join("; ")}`,
      );
      console.log(`PASS   ${dirName}/${file}`);
    } else {
      assert.ok(!result.ok, `${dirName}/${file} should be invalid but passed`);
      console.log(`REJECT ${dirName}/${file} (${result.stage}: ${result.errors[0]})`);
    }
    count++;
  }
}

console.log(`OK: ${count} ISO 4217 fixtures validated with Ajv 2020 against common.json and offer.json.`);
