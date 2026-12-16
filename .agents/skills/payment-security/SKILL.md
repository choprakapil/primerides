---
name: payment-security
description: Audits and hardens PrimeRides Razorpay checkout, payment callbacks, webhooks, UTR/manual settlements, refund lifecycle, ledger accounting, and payment RBAC. Use for payment bugs or financial security reviews.
---

# Payment Security Procedure

## Inspect
- Read the entire route/service/helper and all callers.
- Trace checkout order creation → local pending row → browser callback → server verification → webhook → ledger → booking status → notification.
- Trace refund request → gateway response → refund webhook → local refund row → cancellation/accounting.
- Inspect Prisma schema, indexes, table engines, and existing payment states.

## Threat model
Check signature verification, raw-body handling, order/payment/booking association, amount/currency, ownership, replay, duplicate delivery, stale state, cancellation races, overpayment, partial payment, multiple payment attempts, UTR duplication, refund attribution, late events, and RBAC.

## Transaction rules
- Candidate lookups outside transaction are discovery only.
- Acquire required booking/payment locks inside transaction; no optional lock fallback.
- Re-read payment, booking, and associated ledger rows after lock.
- Validate positive finite totals and amounts in integer paise.
- Use conditional updates and verify affected row count.
- Ensure audit and state change are atomic.
- Notifications happen only after committed state and must be idempotent/outbox-safe where architecture supports it.

## Accounting rules
- Distinguish gross captured, pending refunds, completed refunds, failed refunds, net paid, and refundable balance.
- Deduplicate by stable gateway refund ID and internal reference; conflicting duplicates require reconciliation, not optimistic arithmetic.
- Never allocate a refund beyond the original captured payment or booking refundable balance.
- Do not silently classify UTR evidence as gateway-captured funds.

## Deliverables
Provide state diagrams, threat findings, test matrix, code diff summary, DB constraints needed, unresolved operational risks, and a release recommendation.
