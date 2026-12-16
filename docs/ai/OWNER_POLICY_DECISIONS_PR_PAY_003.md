# PrimeRides — Owner Payment Policy Decisions

**Document ID:** PR-PAY-003  
**Title:** Payment, Refund, Reconciliation & Security Deposit Policy  
**Status:** OWNER DECISIONS RECORDED — CLARIFICATIONS PENDING (Superseded for `Q1–Q23` consolidated approval by [OWNER_DECISIONS_Q1_Q23_PR_PAY_003.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/OWNER_DECISIONS_Q1_Q23_PR_PAY_003.md))  
**Related documents:** [PAYMENT_STATE_MACHINE_PR_PAY_002.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/PAYMENT_STATE_MACHINE_PR_PAY_002.md) — Payment State Machine & Policy Analysis; [SECURITY_REVIEW_PR_SEC_001.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/SECURITY_REVIEW_PR_SEC_001.md) — Independent Security Review  
**Project:** PrimeRides  
**Scope:** Business and operational policy decisions for payment and refund workflows

---

## 1. Purpose

This document records the owner's decisions for six outstanding PrimeRides payment-policy questions identified during PR-PAY-002.

These decisions establish the intended business behaviour for duplicate captures, late captures after cancellation, offline refunds, refund permissions, reconciliation handover restrictions, and security-deposit accounting.

This document does not authorize application-code changes, database changes, payment execution, production operations, or deployment.

## 2. Confirmed Owner Decisions

### PR-PAY-003-D01 — Duplicate Payment Capture

**Owner decision: APPROVED**

When a customer is charged twice for one booking:

- Preserve both genuine gateway captures in the payment records.
- Do not mark a successfully captured gateway payment as `failed` merely because the booking is already settled.
- Flag the extra payment for reconciliation and manual review.
- Refund the extra payment only after manual review and authorization.
- Do not automatically initiate a gateway refund solely because a duplicate capture was detected.

**Recommended technical interpretation:**

- Preserve the actual captured amount in payment accounting.
- Mark the extra capture with a reconciliation indicator.
- Create an auditable record identifying the duplicate capture.
- Prevent the duplicate amount from increasing the booking's outstanding balance.
- Block new refund initiation while the relevant reconciliation issue remains unresolved.

**Customer notification timing:** Not yet decided.

### PR-PAY-003-D02 — Payment Captured After Booking Cancellation

**Owner decision: APPROVED**

If Razorpay captures a payment after the associated booking has already been cancelled:

- Keep the booking in `cancelled` status.
- Do not automatically reactivate or reconfirm the booking.
- Preserve the genuine payment capture in the payment records.
- Flag the payment for reconciliation.
- Do not make the vehicle available or allocate it again based on this late payment.
- Record and acknowledge a valid, durably persisted exceptional webhook event rather than repeatedly asking Razorpay to retry it.

**Recommended technical interpretation:**

- Preserve the gateway's actual capture evidence.
- Record an audit event for the late capture.
- Keep the booking cancellation history unchanged.
- Require manual reconciliation before a refund or other financial resolution.

**Operational alert destination:** Not yet decided.

### PR-PAY-003-D03 — Cash, POS and Manual UPI Refunds

**Owner decision: APPROVED**

For refunds involving cash, card POS and manually verified UPI payments:

- Cancel the booking according to the applicable cancellation policy.
- Create a pending Finance payout request.
- Do not send cash, POS or manual UPI transaction references to the Razorpay refund API.
- Keep the payout request pending until Finance completes the actual refund.
- Record the payout reference and supporting evidence when the refund is completed.

**Recommended technical interpretation:**

- Keep offline/manual refunds separate from Razorpay gateway refunds.
- Represent the payout request as a distinct auditable financial operation.
- A pending payout must not be represented as money already refunded.
- Update the refund ledger only when the payout has actually been completed and verified.

**Finance approval and payout execution permissions:** Require further clarification.

### PR-PAY-003-D04 — Admin Refund Permission

**Owner decision: APPROVED**

Only users with the `PAYMENTS_MANAGE` permission may issue admin refunds.

- `BOOKINGS_MANAGE` alone must not authorize an admin refund.
- Refund authorization must be enforced by the backend, not only by hiding or disabling UI controls.
- Refund attempts must be auditable and associated with the acting admin.

This decision applies to admin refund initiation. Finance payout approval and execution permissions for offline refunds remain to be clarified separately.

### PR-PAY-003-D05 — Reconciliation and Vehicle Handover

**Owner decision: APPROVED**

An unresolved reconciliation issue must block vehicle handover.

- A booking with an unresolved `requiresReconciliation` condition must not transition into the vehicle-handover/active state.
- The restriction must be enforced server-side.
- Resolving the issue must require an authorized and auditable action.
- A reconciliation flag must not be cleared merely because a payment or refund webhook was received.

**Recommended technical interpretation:**

- Check reconciliation status within the transaction that performs the handover transition.
- Re-read the authoritative booking and payment state while holding the required database lock.
- Reject handover while any blocking reconciliation issue remains open.

The exact reconciliation-resolution workflow and authorized resolution roles remain to be defined.

### PR-PAY-003-D06 — Security Deposit Accounting

**Owner decision: APPROVED**

Security-deposit returns must be accounted for separately from rental refunds.

- Use a distinct financial classification for security-deposit returns, such as `security_deposit_return`.
- Do not classify a security-deposit return as a `rental_refund`.
- Returning a security deposit after a completed trip must not artificially reopen the rental booking's outstanding balance.
- Preserve separate audit and accounting records for rental refunds and security-deposit returns.

**Recommended technical interpretation:**

- Keep rental charges, rental refunds, security deposits and deposit returns distinguishable in the financial ledger.
- Ensure booking payment summaries do not subtract a security-deposit return from rental payments in a way that creates a false rental balance.
- Preserve the original booking financial history.

The treatment of partial goodwill refunds and adjustments to outstanding balances remains to be clarified.

---

## 3. Consolidated Decision Register

| Decision ID | Policy area | Owner decision | Status |
|---|---|---|---|
| D01 | Duplicate captures | Preserve both; manually review and refund extra capture | Approved |
| D02 | Late capture after cancellation | Keep booking cancelled; flag for reconciliation | Approved |
| D03 | Cash/POS/manual UPI refunds | Cancel booking; create pending Finance payout | Approved |
| D04 | Admin refund permissions | `PAYMENTS_MANAGE` only | Approved |
| D05 | Reconciliation handover gate | Block handover until resolved | Approved |
| D06 | Security-deposit accounting | Separate from rental refunds | Approved |

## 4. Remaining Owner Clarifications

The following decisions were not supplied in the owner's six selections. They must not be silently assumed or implemented as approved policy.

### 4.1 Customer communication and operational alerts

1. Should a customer receive an immediate notification when a duplicate capture is detected, or only after Finance has reviewed it?
2. Where should late captures and other reconciliation exceptions alert the operations team: Admin Accounts dashboard, Finance email, Slack, or another approved channel?
3. Who owns the resolution SLA for reconciliation exceptions?

### 4.2 Reconciliation workflow

4. Should reconciliation be managed through a dedicated Admin UI available to `PAYMENTS_MANAGE` users, or through a controlled Finance/DBA runbook?
5. Which roles may resolve a reconciliation issue and clear its blocking flag?
6. What evidence and audit reason must be mandatory before an issue can be marked resolved?

### 4.3 Offline refund and Finance payout workflow

7. Should customers be allowed to self-cancel bookings paid by cash, POS or manual UPI, with the system creating a pending Finance payout request, or should those cancellations require support/admin handling?
8. Which permission should authorize Finance payout approval and actual payout completion?
9. Should the payout require a second-person approval, and what proof/reference is mandatory before marking it completed?
10. How should partial offline refunds be handled when a booking has multiple payment methods?

### 4.4 Cancellation and refund policy

11. Is the existing `<12h` partial-payment/security-deposit refund rule accurate and approved by the business owner?
12. Should partial goodwill refunds on a booking that remains active or completed reopen the rental outstanding balance, or be accounted for separately?
13. Should a reconciliation flag block only new refund initiation, or are there any additional financial actions that must be blocked? Already-disbursed refunds must still be recorded accurately.

### 4.5 Payment verification and settlement

14. Should a new Razorpay checkout be blocked while a manual UPI UTR is awaiting verification?
15. If an admin verifies a UTR after another partial payment has arrived, should approval be allowed for an amount less than or equal to the remaining balance, or must it match the remaining balance exactly?
16. Which canonical successful payment status should be used across all payment methods: `captured` or `successful`?

### 4.6 Booking lifecycle and notifications

17. Should unpaid `pending` bookings automatically expire after a defined timeout? If yes, what should that timeout be?
18. Should the final `notifyBookingConfirmed` notification be sent only after successful payment settlement?
19. What booking-status transitions should admins be permitted to perform, and which transitions require payment and KYC checks?
20. If a booking has an outstanding post-trip amount, should it use a separate extra-kilometre/damage settlement flow rather than the normal booking checkout flow?

### 4.7 Reporting and accounting

21. Should the hardcoded fallback revenue values in the admin revenue dashboard be removed in favour of ledger-derived figures?
22. What is the approved reporting treatment for duplicate captures, pending Finance payouts, failed refunds and security-deposit returns?

### 4.8 Partial multi-chunk cancellation refund failure *(Added during PR-SEC-002-REVIEW)*

23. When a cancellation refund spans multiple payments (e.g., Chunk 1: ₹3,000 succeeds or is `pending` at Razorpay; Chunk 2: ₹2,000 fails synchronously or throws), should the system abort the cancellation or complete the cancellation with an outstanding Finance resolution queue? *(See full Option A vs Option B breakdown in [OWNER_DECISIONS_Q1_Q23_PR_PAY_003.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/OWNER_DECISIONS_Q1_Q23_PR_PAY_003.md).)*

---

## 5. Implementation Guardrails

Once the remaining policies are clarified, implementation must follow these principles:

1. Preserve genuine gateway capture evidence. Never hide real captured funds by incorrectly marking them failed.
2. Keep booking status, payment status, refund status and reconciliation status as distinct concepts.
3. Do not call Razorpay refund APIs for cash, POS or manual UPI payments.
4. Do not represent a pending Finance payout as a completed refund.
5. Enforce `PAYMENTS_MANAGE` authorization server-side for admin refund initiation.
6. Block vehicle handover while reconciliation is unresolved.
7. Keep security-deposit returns separate from rental refunds and rental outstanding-balance calculations.
8. Use transaction-bound reads, mandatory row locks and conditional state transitions for financial operations.
9. Preserve idempotency and auditability across browser verification, webhooks, admin actions and Finance payouts.
10. Do not initiate a new refund while reconciliation is unresolved, but continue recording valid gateway refund events that have already occurred.

## 6. Release and Approval Status

**Owner policy decisions:** 6 of 6 recorded.

**Remaining clarification questions:** 23 (originally 22; `Q23` added during `PR-SEC-002-REVIEW` — consolidated into [OWNER_DECISIONS_Q1_Q23_PR_PAY_003.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/OWNER_DECISIONS_Q1_Q23_PR_PAY_003.md)).

**Application implementation:** Not authorized by this document.

**Release status:** The existing PR-SEC-001 security review verdict remains `BLOCK RELEASE`. Recording these owner decisions does not resolve the previously identified Critical and High technical findings.

**Required next step:** Obtain answers to the remaining owner clarifications, update the decision register, and only then prepare the implementation plan for the approved policies.

---

## 7. Change Control

This document records business-policy decisions only.

- No application code changes are included.
- No tests have been modified or executed as part of this document.
- No Prisma schema or database changes are authorized.
- No production VPS or database access is authorized.
- No Razorpay API calls, refunds, customer notifications, GitHub commits, pushes or deployments are authorized.

**Document owner:** PrimeRides Business / Product Owner  
**Prepared by:** PrimeRides Engineering  
**Document ID:** PR-PAY-003  
**Decision status:** Six decisions approved; remaining clarifications pending.
