# ISO 4217 Minor-Unit Fixtures (`fixtures/iso-4217/`)

Synthetic `Money` and `Offer` payloads covering 0-decimal (`JPY`), 2-decimal (`EUR`, `TRY`) and 3-decimal (`KWD`) currencies.

| File prefix | Validated against |
| --- | --- |
| `money-*.json` | `schemas/v1/common.json#/$defs/Money` |
| `offer-*.json` | `schemas/v1/offer.json` (which references `common.json` pricing definitions) |

- `valid/` fixtures must pass JSON Schema Draft 2020-12 validation, use a currency present in `datasets/currencies.json`, use no more decimal places than that currency's ISO 4217 minor unit, and use non-negative amounts.
- `invalid/` fixtures must fail either the JSON Schema check (invalid currency code, wrong amount type), the ISO currency lookup (unknown code such as `ZZZ`), or the minor-unit/amount check (negative amount, too many decimals for the currency).

`common.json` keeps minor-unit precision and sign as guidance ("should not ... unless the source does"), so the runner enforces those two ISO 4217 invariants on top of Ajv validation.

## Run

```bash
npm --prefix /tmp/tk-schema-check install --no-save --ignore-scripts ajv@8.17.1 ajv-formats@3.0.1
NODE_PATH=/tmp/tk-schema-check/node_modules node fixtures/iso-4217/validate.mjs
```

The runner uses Ajv 2020 (`ajv/dist/2020`) with `ajv-formats` and prints every accepted/rejected fixture plus a final count.
