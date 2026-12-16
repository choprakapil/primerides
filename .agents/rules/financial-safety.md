---
trigger: always_on
description: Mandatory safeguards for PrimeRides money, payment, refund, booking, customer data, and admin authorization changes.
---

# Financial and Security Safety

- Never trust client-provided amount, booking status, payment status, gateway IDs, or admin role.
- Verify Razorpay HMAC against the exact raw body before parsing or acting.
- Reconcile gateway events against authoritative DB payment, booking, amount, currency, and ownership data.
- Use integer paise for comparisons and validate positive finite amounts.
- For concurrency-sensitive state changes, use mandatory DB transactions and required row locks; fail closed if lock capability is unavailable.
- Re-read all authoritative rows after acquiring locks. Pre-transaction reads are discovery hints only.
- Make state transitions conditional and idempotent. Do not duplicate audit rows, refunds, or customer notifications.
- Never let late failure events reverse captured payments or completed refunds.
- Preserve existing JSON metadata when adding event details.
- Never fabricate UPI IDs, QR codes, bank details, legal policies, or payment success.
- Do not execute real payments/refunds or production writes without explicit separate authorization.
