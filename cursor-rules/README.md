# TravelKit.dev Cursor Rules (`.cursor/rules/*.mdc`)

Six modular **Cursor `.mdc` rule files** generated directly from TravelKit.dev's CC BY 4.0 [Travel Domain Context Packs](../context-packs/) (`https://travelkit.dev/context-packs`).

## Quick Install

Copy all 6 rules (or just the domain you are building) into your project's `.cursor/rules/` folder:

```bash
mkdir -p .cursor/rules
cp cursor-rules/travelkit-*.mdc /path/to/your-project/.cursor/rules/
```

| Rule File | Domain Covered | Activation Glob |
| --- | --- | --- |
| [`travelkit-agentic-travel-commerce.mdc`](./travelkit-agentic-travel-commerce.mdc) | MCP/A2A/ACP/AP2 safety boundaries, HITL mandates, Look-to-Book protection | `**/*.{ts,tsx,js,mjs,py}` |
| [`travelkit-flight-distribution.mdc`](./travelkit-flight-distribution.mdc) | NDC/GDS, offer expiry, IANA timezone DST math, MCT & self-transfers | `**/*{flight,air,ndc,duffel,pnr,airport}*` |
| [`travelkit-hotel-distribution.mdc`](./travelkit-hotel-distribution.mdc) | Bedbank vs OTA vs PMS, property/room mapping, board codes | `**/*{hotel,lodging,expedia,hotelbeds,booking,pms,apaleo,room}*` |
| [`travelkit-hotel-inventory-and-pricing.mdc`](./travelkit-hotel-inventory-and-pricing.mdc) | Nightly breakdowns, cancellation cutoff timezones, price-change re-quotes | `**/*{rate,price,inventory,cancel,hotel,availability}*` |
| [`travelkit-travel-payments.mdc`](./travelkit-travel-payments.mdc) | ISO 4217 minor units (`0`/`2`/`3`), single-use VCCs, idempotency & refunds | `**/*{payment,vcc,card,airwallex,stripe,currency,refund,webhook}*` |
| [`travelkit-travel-affiliate-and-attribution.mdc`](./travelkit-travel-affiliate-and-attribution.mdc) | Deep-links, attribution windows, compliance & commercial API terms | `**/*{affiliate,attribution,tracking,deeplink,partner}*` |

Licensed under **CC BY 4.0** — attribute **[TravelKit.dev](https://travelkit.dev/context-packs)**.
