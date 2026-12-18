# TravelKit Context Pack: Travel Payments, Settlement & Booking Safety

> Commercial models (Agency vs Merchant), authorization/capture/void/refund lifecycles, idempotency and distributed sagas.
> Version: 1.0.0 · Updated: 2026-12-12 · License: CC-BY-4.0
> Canonical URL: https://travelkit.dev/context-packs/travel-payments
> Machine JSON: https://travelkit.dev/context-packs/v1/travel-payments.json

## Core Domain Glossary

- **Agency Model** (Supplier payment model): A commercial model where the traveler pays the travel supplier directly (or at property) and the intermediary earns a commission.
- **Merchant Model** (Reseller payment model): A commercial model where the intermediary collects full payment from the traveler and settles a contracted net amount to the supplier (often via VCC or bank transfer).
- **Merchant of Record** (Payment-liability entity): The legal entity processing the traveler's payment through its own merchant account and carrying primary liability for chargebacks, refunds and payment compliance.
- **Seller of Record** (Contractual seller entity): The entity named as contractual seller to the traveler, carrying consumer-law and tax obligations that may differ from the payment processor.
- **Authorization** (Payment approval hold): A temporary hold reserving funds on a customer payment method before supplier booking confirmation completes.
- **Capture** (Payment fund collection): Submitting a previously authorized hold for financial settlement, ideally only after supplier booking and ticketing are confirmed.
- **Void** (Pre-settlement reversal): Reversing an authorization or issued airline ticket before daily settlement closes; faster and cheaper than a post-settlement refund.
- **Refund** (Post-payment reversal): Full or partial return of already-settled funds back to the traveler; must reconcile against supplier cancellation penalties and FX differences.
- **Reconciliation** (Commercial matching): Continuous matching of bookings, modifications, cancellations, supplier invoices, VCC charges and customer payments across ledgers.
- **Idempotency Key** (Duplicate-operation guard): A stable client-generated request key ensuring network retries never create duplicate bookings, duplicate card charges or double refunds.
- **Unknown Outcome** (Indeterminate transaction state): A timeout or connection drop during a booking or payment call where the upstream action may have succeeded despite no HTTP response returning.
- **Saga** (Distributed transaction workflow): A multi-step orchestration pattern (e.g. authorize payment → book hotel → book flight → capture) where each step pairs with an explicit compensating rollback action.

## Non-Negotiable Business Rules

- **TP-01 — Authorize first, book supplier, then capture:** Use two-step payment flows (`authorize` → `supplier.book` → `capture`) so failed supplier confirmations can immediately `void` the authorization instead of incurring refund delays and processing fees. *Why:* Travel supplier inventory frequently sells out during checkout; single-step charge-then-book creates needless refunds and customer support tickets.
- **TP-02 — Never blindly retry a booking timeout without querying upstream status:** Treat any HTTP 5xx or socket timeout on `POST /bookings` as an `UNKNOWN_OUTCOME`: first query supplier status by your `idempotencyKey` or client reference before retrying or voiding payment. *Why:* Blind retries on non-idempotent travel supplier APIs routinely create duplicate non-refundable hotel reservations or double-ticketed flights.
- **TP-03 — Scope single-use Virtual Credit Cards (VCC) tightly to supplier settlement:** Set each B2B VCC's exact credit limit, allowed currency, valid-from/expiry activation window (e.g. check-in date) and merchant category code (MCC). *Why:* Unscoped VCCs expose the merchant to overcharging, early billing before cancellation deadlines, and fraud.
- **TP-04 — Separate customer refund state from supplier refund state:** Model `customerPaymentState` and `supplierSettlementState` as distinct state machines linked by a reconciliation ledger. *Why:* Airline BSP/ARC refunds can take weeks while consumer protection laws (e.g. EU261 / US DOT) mandate rapid customer refunds within 7 days.

## Anti-Patterns to Avoid

- **Avoid:** Assuming an HTTP 504 timeout from a supplier booking endpoint means the reservation failed. → *Risk:* The system voids the user's card or retries the booking while the supplier actually confirmed the original reservation — creating uncollectible debt or duplicate bookings. → **Do instead:** Transition the booking to `PENDING_RECONCILIATION`, poll supplier status using the client reference, and run compensating cancellation if confirmed unexpectedly.
- **Avoid:** Confusing `void` with `refund` in airline ticketing and card settlement. → *Risk:* Missing same-day airline void windows turns a free cancellation into a non-refundable fare loss. → **Do instead:** Track settlement cutoff timestamps explicitly and invoke `void` whenever within the pre-settlement window.
- **Avoid:** Storing raw PAN/CVV payment card numbers inside agent transcripts, logs or booking databases. → *Risk:* Immediate PCI-DSS violation and severe breach exposure. → **Do instead:** Use PSP tokenization, hosted payment fields or delegated payment mandates; redact all PAN-like patterns before logging.

## Primary References

- [TravelKit Cookbook: Autonomous AI Travel Booking — HITL & Idempotency](https://travelkit.dev/cookbook/autonomous-ai-travel-booking-hitl-and-idempotency) — Production booking safety and idempotency implementation pattern
