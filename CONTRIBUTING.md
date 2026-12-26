# Contributing to TravelKit Examples, Datasets & Schemas

Thank you for helping improve **`travelkitdev/examples`**—the CC BY 4.0 reference datasets & AI context packs, MIT-licensed normalized Travel JSON Schemas (`v1`), integration starters, read-only agent templates, and synthetic fixtures powering **[TravelKit.dev](https://travelkit.dev)**.

## What You Can Contribute

- **Reference datasets (`datasets/`):** Corrections, newly opened hub airports/stations, updated statutory passenger-rights thresholds, or additional standardized lookup tables.
- **Domain context packs (`context-packs/`):** Clarifications, terminology updates, or additional travel domain reference packs in `JSON` and paste-ready `Markdown` format (CC BY 4.0).
- **Normalized JSON Schemas (`schemas/v1/`):** Clarifications, additional examples, or backwards-compatible optional fields (breaking schema changes require a new major version).
- **API integration starters (`integrations/`):** Bug fixes, contract updates, or new zero-dependency Node.js/Python booking starters aligned with `mock.travelkit.dev` (must refuse non-mock hosts unless `TRAVELKIT_ALLOW_LIVE=true`).
- **Agent templates (`agents/`):** Bug fixes, resilience improvements, or new read-only templates with deterministic offline tests.
- **Test fixtures (`fixtures/`):** Edge-case synthetic travel payloads (DST transitions, zero-decimal currencies, self-transfers, partial cancellations).

## Ground Rules

1. **Primary sources only:** Every dataset correction or regulatory update must cite an official primary source (ISO, IATA, ICAO, ACRISS, OpenTravel, EUR-Lex, UK CAA, SHGM, US DOT, etc.).
2. **No proprietary data scraping:** Do not submit data scraped from commercial APIs or closed databases whose terms forbid redistribution.
3. **No real PII or secrets:** All fixtures and tests must use 100% synthetic passenger names, booking references and dummy credentials.
4. **Read-only by default for agents:** Example agents must never commit real bookings, charges or cancellations without an explicit human-in-the-loop confirmation boundary.
5. **Keep JSON valid and clean:** Ensure every modified `.json` file parses cleanly and passes schema validation.

## Quick Local Checks

```bash
# Verify every JSON file in the repository parses cleanly
node -e '
const fs = require("fs"), path = require("path");
function walk(d){return fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.name===".git"||e.name==="node_modules"?[]:e.isDirectory()?walk(path.join(d,e.name)):e.name.endsWith(".json")?[path.join(d,e.name)]:[])}
const files = walk(".");
for (const f of files) JSON.parse(fs.readFileSync(f,"utf8"));
console.log("OK:", files.length, "JSON files valid");
'

# Validate fixtures against Travel JSON Schemas v1 (Ajv Draft 2020-12)
mkdir -p /tmp/tk-schema-check
npm --prefix /tmp/tk-schema-check install --no-save --ignore-scripts ajv@8.17.1 ajv-formats@3.0.1
NODE_PATH=/tmp/tk-schema-check/node_modules node -e '
const fs = require("fs"), path = require("path");
const Ajv2020 = require("ajv/dist/2020").default;
const addFormats = require("ajv-formats");
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
for (const f of fs.readdirSync("schemas/v1").filter(x => x.endsWith(".json") && x !== "index.json")) {
  ajv.addSchema(JSON.parse(fs.readFileSync(path.join("schemas/v1", f), "utf8")));
}
const schemaByFixture = {
  "flight-offer.json": "https://travelkit.dev/schemas/v1/offer.json",
  "hotel-offer.json": "https://travelkit.dev/schemas/v1/offer.json",
  "rate-self-catering.json": "https://travelkit.dev/schemas/v1/rate.json",
  "rate-ultra-all-inclusive.json": "https://travelkit.dev/schemas/v1/rate.json",
};
for (const f of fs.readdirSync("fixtures").filter(x => x.endsWith(".json"))) {
  const doc = JSON.parse(fs.readFileSync(path.join("fixtures", f), "utf8"));
  const validate = ajv.getSchema(doc.$schema || schemaByFixture[f]);
  if (!validate || !validate(doc)) throw new Error(`fixtures/${f} failed validation: ${JSON.stringify(validate?.errors)}`);
}
console.log("OK: all fixtures pass Travel JSON Schema v1 validation.");
'

# Syntax-check JS and Python integration starters
for f in integrations/*/*.mjs; do node --check "$f"; done
for f in integrations/*/*.py; do python3 -m py_compile "$f"; done

# Run agent template unit tests (offline, no API key needed)
for d in agents/*; do [ -f "$d/package.json" ] && (cd "$d" && npm test); done
```

## Catalog Suggestions & Community Hub

For suggesting new MCP servers, Travel APIs, or reporting catalog corrections on `travelkit.dev`, use the Issue Forms in [`travelkitdev/community`](https://github.com/travelkitdev/community).

## License

By submitting a pull request to this repository, you agree that your contribution is licensed under the repository's dual-scope license:

- **MIT License** ([`LICENSE`](./LICENSE)) for code, JSON Schemas (`schemas/`), agent templates (`agents/`), integration starters (`integrations/`), and fixtures (`fixtures/`).
- **CC BY 4.0** ([`LICENSE-DATA.md`](./LICENSE-DATA.md)) for reference datasets (`datasets/`) and AI domain context packs (`context-packs/`).
