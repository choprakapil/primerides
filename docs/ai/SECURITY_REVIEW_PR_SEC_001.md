# PrimeRides Security & Code Review Report — PR-SEC-001

**Reviewer:** PrimeRides Independent Security & Code Reviewer (`PR-SEC-001`)  
**Workspace:** `/Users/apple/Downloads/Primerides/primerides-step2a`  
**Branch / HEAD:** `step2a/reconciled-payment-security` @ `4e8b4dd` (+ uncommitted Step 2D–2F.1 working tree changes)  
**Scope Inspected:** Commits `21d916b`, `4e8b4dd`, uncommitted `git diff` (15 modified files) and untracked payment/test files (`src/server/payments/accounting.ts`, `src/app/api/v1/admin/payments/route.ts`, `src/app/api/v1/admin/payments/manual/route.ts`, `__tests__/step2d–2f1`), plus `prisma/schema.prisma`, `prisma/migrations/`, `src/server/booking/index.ts`, `src/server/auth/`, `src/server/kyc/`, `src/server/notifications/`, and related booking/admin endpoints.  
**Execution Mode:** Strictly read-only inspection (no application/schema/test files edited, no commits, no DB/network/Razorpay side effects).

---

## Executive Verdict

### Verdict: **`BLOCK RELEASE`**

While Step 2D–2F.1 made substantial hardening improvements—most notably raw-body HMAC verification, server-side `client.payments.fetch` verification, mandatory `FOR UPDATE` locks and in-transaction re-reads in `webhook/route.ts`, `manual/route.ts`, `admin/payments/[id]/verify/route.ts`, and `customer/payments/route.ts`, plus refund deduplication and multi-payment allocation—several **Critical** and **High** defects remain in active payment, cancellation, refund, and verification paths that will cause production failures, financial state corruption, or bypassed guards on real MySQL InnoDB and Razorpay.

### Finding Counts by Severity

| Severity | Count |
|---|---:|
| **Critical** | 3 |
| **High** | 6 |
| **Medium** | 4 |
| **Low** | 1 |
| **Total** | **14** |

### Summary of Critical & High Findings
- **[PR-SEC-001-C01] Critical:** `tbl_audit_logs.actor_id` has a MySQL FK to `tbl_admin_users(id)`, but `verify/route.ts` and `customer/payments/route.ts` insert `customer.id` (or `0`) into `actor_id`—causing `P2003` FK failures and transaction rollbacks in production MySQL for customer payment verification, UPI UTR submission, and COD scheduling (or misattribution to an admin).
- **[PR-SEC-001-C02] Critical:** `cancelBookingForCustomer` (`src/server/booking/index.ts`) treats synchronous `mappedStatus: "failed"` from `createRazorpayRefund` as non-failed (`anyFailed` only checks `!o.ok`), cancelling the booking, setting `cancellation.refund_amount = 0`, writing a `"Refund processed"` status history, and returning `success: true` to the customer when the refund failed.
- **[PR-SEC-001-C03] Critical:** `allocateRefundAcrossCapturedPayments` routes non-Razorpay captured payments (`cash`, `card_pos`, `upi`, `bank_transfer`, `cheque`, `offline`) to `createRazorpayRefund`, causing production 502 failures on customer cancellations / admin refunds for offline/UPI bookings (and fabricating simulated `rfnd_sim_` refunds in dev/test).
- **[PR-SEC-001-H01] High:** `POST /api/v1/payments/verify` retains optional `$queryRaw` / `findMany` fallbacks, never re-reads `booking` or `existingPayment` inside the transaction, allows transitioning `"failed"` payments to `"successful"`, skips overpayment checks when `total_amount <= 0`, and uses float tolerance (`- 0.01`).
- **[PR-SEC-001-H02] High:** Phase 3 reconciliation in both `admin/bookings/[id]/refund/route.ts` and `cancelBookingForCustomer` lacks a booking `FOR UPDATE` lock, overwrites `status: "failed"` set by an intervening `refund.failed` webhook back to `"pending"`, and writes stale `tbl_cancellations.refund_amount`.
- **[PR-SEC-001-H03] High:** `refund.processed` webhook updates `tbl_payments` for an existing `pending` refund without updating `tbl_cancellations.refund_amount` / `processed_at`, can hijack an unrelated `pending` refund of the same amount on the same payment, and allows `"failed" -> "refunded"` transitions without cancellation/balance reconciliation.
- **[PR-SEC-001-H04] High:** Optional `if (typeof tx.$queryRaw === "function")` lock fallbacks remain in `create-order/route.ts`, `admin/bookings/[id]/refund/route.ts`, `admin/bookings/[id]/status/route.ts`, and `cancelBookingForCustomer` instead of failing closed.
- **[PR-SEC-001-H05] High:** `create-order/route.ts` Phase 3 performs an unconditional `prisma.payment.update` on `lockPaymentId` without checking `status: "pending"`, allowing slow gateway responses (>30s TTL) or concurrent full-payment capture to be overwritten back to `"pending"`; reuse path also fails to block `isMock` orders in production.
- **[PR-SEC-001-H06] High:** `admin/bookings/[id]/status/route.ts` allows arbitrary backward transitions (e.g., `cancelled -> confirmed/active`, `completed -> active`), bypasses the Driving License KYC gate when `booking.customer_id` is `null`, queries KYC outside `tx`, and accepts arbitrary handover payment amounts when `booking.total_amount <= 0`.

---

## 1. Diff & Architecture Scope Summary

### 1.1 Code Changes Reviewed
- **Commit `21d916b`:** Hardened `verifyGatewayPaymentWithRazorpay`, production `rzp_live_` vs `rzp_test_` / simulation boundaries, `customer/payments` UTR `pending_verification` flow, `admin/payments/[id]/verify` approval gate.
- **Commit `4e8b4dd`:** Hardened `webhook/route.ts` capture/overpayment blocking, `admin/payments/[id]/verify` `FOR UPDATE` lock & balance checks, `admin/bookings/[id]/refund` `FOR UPDATE` reservation lock & `mapRazorpayRefundStatus`, and `PaymentsLedgerClient` authoritative refresh.
- **Uncommitted Step 2D–2F.1 Changes:**
  - `src/server/payments/accounting.ts` (new): Shared `computeBookingPaymentSummary`, `getDeduplicatedRefundDataset`, `allocateRefundAcrossCapturedPayments`, `toSafeCurrencyAmount`, `roundCurrency`.
  - `src/app/api/v1/payments/webhook/route.ts`: Mandatory `tx.$queryRaw` `FOR UPDATE` locks, in-transaction authoritative re-reads, duplicate capture blocking, `refund.processed` / `refund.failed` / `refund.speed_changed` locking & metadata preservation.
  - `src/app/api/v1/admin/payments/route.ts` & `src/app/api/v1/admin/payments/manual/route.ts` (new): Admin ledger API and `FOR UPDATE`-locked manual offline settlement endpoint.
  - `src/app/api/v1/payments/create-order/route.ts`: 3-phase order lock (`order_lock_...`, 30s TTL), stale pending order superseding, exact amount/currency order reuse.
  - `src/app/api/v1/admin/bookings/[id]/refund/route.ts`: Strict input parsing, `allocateRefundAcrossCapturedPayments`, 3-phase reservation/gateway/reconcile flow.
  - `src/app/api/v1/admin/bookings/[id]/status/route.ts`: Handover lock, atomic payment collection (`ALLOWED_HANDOVER_OFFLINE_METHODS`), trip upsert, conditional booking claim.
  - `src/app/api/v1/customer/payments/route.ts`, `src/server/booking/index.ts`, `src/app/account/payments/page.tsx`, `src/app/admin/accounts/page.tsx`, `src/components/account/PaymentsLedgerClient.tsx`, `src/components/admin/AccountsManager.tsx`: Paginated unpaid/payment ledger, lifetime aggregates, safe UPI config sanitization, `cancelBookingForCustomer` 3-phase refund allocation.
  - `__tests__/*`: 6 test suites (`payments.test.ts`, `razorpay-refund-webhook.test.ts`, `step2d-payment-lifecycle.test.ts`, `step2e-payment-workflow.test.ts`, `step2f-payment-audit.test.ts`, `step2f1-webhook-hardening.test.ts`).

### 1.2 Payment & Refund State Machines

```mermaid
stateDiagram-v2
    [*] --> pending : create-order / booking created
    pending --> pending_verification : customer submits UPI UTR
    pending --> successful : verify OR webhook payment.captured / order.paid
    pending --> failed : payment.failed / superseded / overpayment blocked
    pending_verification --> captured : admin verify approve
    pending_verification --> failed : admin verify reject (or payment.failed bug!)
    successful --> [*]
    captured --> [*]
```

```mermaid
stateDiagram-v2
    [*] --> refund_pending : Phase 1 lock row (rfnd_op_ / rfnd_cust_)
    refund_pending --> refunded : Phase 3 processed OR webhook refund.processed
    refund_pending --> refund_pending : Phase 3 gateway pending (BUG if webhook failed arrived first!)
    refund_pending --> refund_failed : Phase 3 error OR webhook refund.failed
    refund_failed --> refunded : webhook refund.processed (BUG - skips cancellation update)
    refunded --> [*]
```

---

## 2. Detailed Security & Correctness Findings

### [PR-SEC-001-C01] `tbl_audit_logs.actor_id` Foreign Key Violation Breaks Customer Payment Flows on MySQL
- **Severity:** **Critical**
- **Exact File & Line:**
  - `prisma/schema.prisma`: lines 408–409 (`actor_id Int?`, `actor AdminUser? @relation(fields: [actor_id], references: [id])`)
  - `prisma/migrations/20260905212833_init_phase0/migration.sql`: line 451 (`ALTER TABLE tbl_audit_logs ADD CONSTRAINT tbl_audit_logs_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES tbl_admin_users(id)`)
  - `src/app/api/v1/payments/verify/route.ts`: lines 191, 303 (`actor_id: customer?.id || admin?.id || booking.customer_id || 0`, `actor_type: admin ? "admin" : "customer"`)
  - `src/app/api/v1/customer/payments/route.ts`: lines 225, 293 (`actor_id: customer.id`, `actor_type: "customer"`)
- **Actual Code Behaviour:** Both `verify/route.ts` and `customer/payments/route.ts` write `customer.id` (or `0`) into `tbl_audit_logs.actor_id` inside the `prisma.$transaction`. In MySQL InnoDB, `actor_id` has a strict foreign key constraint to `tbl_admin_users(id)`.
- **Realistic Failure / Abuse Scenario:** Any logged-in customer with `customer.id` not present in `tbl_admin_users` (e.g., `customer.id = 42` when `tbl_admin_users` only has IDs `1..5`, or `0`) triggers MySQL error `1452` / Prisma `P2003` (`Foreign key constraint failed on the field: actor_id`), rolling back the entire payment capture, UPI UTR submission, or COD scheduling transaction. Conversely, if `customer.id = 1`, the audit log is falsely linked via FK to `AdminUser #1`. This was hidden because unit tests mock `tx.auditLog.create`.
- **Financial / Customer Impact:** Total outage of customer-side Razorpay verification, manual UPI UTR submission, and COD scheduling in production MySQL; Razorpay captures customer funds while `/api/v1/payments/verify` returns HTTP `500` and leaves bookings `pending`.
- **Recommended Correction:** For non-admin actors (`actor_type: "customer"` or `"system"`), set `actor_id: null` (matching `webhook/route.ts`) and record `customerId` inside `after_state`/`metadata` (or add a dedicated `customer_actor_id` FK column via a proper Prisma migration).
- **Regression Test Required:** Real-MySQL integration test running `POST /api/v1/payments/verify` and `POST /api/v1/customer/payments` (`upi` and `handover_cod`) with a `CustomerUser` whose `id` does not exist in `tbl_admin_users`.

---

### [PR-SEC-001-C02] `cancelBookingForCustomer` Cancels Booking and Reports Refund Success When Gateway Synchronously Returns `failed`
- **Severity:** **Critical**
- **Exact File & Line:**
  - `src/server/booking/index.ts`: lines 1174, 1208–1213, 1235–1290, 1301–1307
  - `src/app/api/v1/admin/bookings/[id]/refund/route.ts`: lines 261–262, 361–415, 434–436
- **Actual Code Behaviour:** In `cancelBookingForCustomer`, `const anyFailed = outcomes.some((o) => !o.ok)` (line 1174) only detects thrown exceptions, not `o.gatewayRefund.mappedStatus === "failed"`. If `createRazorpayRefund` returns `{ mappedStatus: "failed", status: "failed" }` (line 406–417 of `razorpay.ts`), `outcome.ok` is `true`, neither `processedSum` nor `pendingSum` is incremented (both stay `0`), and `if (!anyFailed)` (line 1235) executes: it updates `booking.status` to `"cancelled"`, upserts `tbl_cancellations` with `refund_amount: 0, processed_at: new Date()`, creates `BookingStatusHistory` claiming `"Refund of ₹... processed via rfnd_..."`, sends `notifyBookingCancelled`, and returns `{ success: true, refundAmount }` to the caller. In `admin/bookings/[id]/refund/route.ts`, if all chunks return `mappedStatus: "failed"`, it still writes a misleading `BookingStatusHistory` (`₹0 (processed)`) and `AuditLog` (`ADMIN_REFUND_PROCESSED`) before returning 502.
- **Realistic Failure / Abuse Scenario:** Razorpay rejects an instant refund synchronously in the API response with `status: "failed"` (e.g., closed card / bank rejection) rather than HTTP 4xx/5xx. Customer sees *"A refund of ₹8,000 has been initiated"*, booking is cancelled, yet `tbl_payments` row is `failed` and ₹0 was refunded.
- **Financial / Customer Impact:** Customer loses their reservation and receives false confirmation of an ₹8,000 refund that was never disbursed; `tbl_cancellations` permanently records `refund_amount = 0, processed_at = now()`.
- **Recommended Correction:** Define `anyFailed = outcomes.some((o) => !o.ok || !o.gatewayRefund || o.gatewayRefund.mappedStatus === "failed")`. Abort booking cancellation and `BookingStatusHistory` `"processed"` logging whenever any chunk has `mappedStatus === "failed"`, and log `ADMIN_REFUND_FAILED` / `CUSTOMER_REFUND_FAILED` audit entries accurately.
- **Regression Test Required:** Unit/integration tests for both `cancelBookingForCustomer` and `POST /api/v1/admin/bookings/[id]/refund` mocking `client.payments.refund` returning `{ id: "rfnd_sync_fail", status: "failed", amount: 500000, currency: "INR" }`, asserting HTTP `502` / `success: false`, booking NOT cancelled, and audit action is `*_FAILED`.

---

### [PR-SEC-001-C03] Offline/Manual Payments (`cash`, `card_pos`, `upi`, `offline`) Routed to Razorpay Refund API
- **Severity:** **Critical**
- **Exact File & Line:**
  - `src/server/payments/accounting.ts`: lines 402–404, 526–533 (`allocateRefundAcrossCapturedPayments`)
  - `src/app/api/v1/admin/bookings/[id]/refund/route.ts`: lines 149, 237
  - `src/server/booking/index.ts`: lines 1058, 1151
  - `src/server/payments/razorpay.ts`: lines 373–436
- **Actual Code Behaviour:** `allocateRefundAcrossCapturedPayments` selects all `isCapturedPaymentRecord(p)` rows with a non-empty `transaction_ref`, regardless of `p.gateway` (`cash`, `admin_pos`, `upi`, `offline`, `razorpay`). Both `admin/bookings/[id]/refund` and `cancelBookingForCustomer` then invoke `createRazorpayRefund({ paymentId: chunk.originalPaymentRef, ... })` on Razorpay using references like `"CASH-DESK-501"`, `"UTR412345678901"`, or `"WALKIN-..."`.
- **Realistic Failure / Abuse Scenario:**
  1. Customer pays via Manual UPI UTR (verified by admin) or Cash at desk, then cancels via portal (`DELETE /api/v1/bookings/[id]`) or admin issues a refund. Razorpay rejects `"UTR412345678901"` / `"CASH-DESK-501"` with 400/404 -> `502 Gateway refund failed`.
  2. Booking has mixed payments (₹3,000 Razorpay + ₹2,000 Cash); admin requests ₹5,000 refund. Chunk 1 refunds ₹3,000 at Razorpay, Chunk 2 fails at Razorpay (`502` partial failure), leaving booking uncancelled and partially refunded.
  3. In `development`/`test` without Razorpay credentials, `createRazorpayRefund` generates a fake `rfnd_sim_...` `"refunded"` row for cash/manual UPI payments without any real payout.
- **Financial / Customer Impact:** Customers and admins cannot cancel or refund any cash, POS, or manual UPI booking in production; mixed-payment refunds partially execute at Razorpay and abort; dev/test produces false `"refunded"` states for offline cash.
- **Recommended Correction:** Separate gateway-refundable (`gateway === "razorpay"` and `transaction_ref` starting with `pay_`) from offline/manual payments (`cash`, `admin_pos`, `upi`, `offline`). Gateway refunds must only target Razorpay `pay_...` payments; manual/offline refunds must require an explicit admin offline payout workflow (never calling Razorpay API or fabricating `rfnd_sim_`), and customer self-cancellation of offline-paid bookings should either record a `pending` manual refund payout task for finance ops or clearly separate gateway vs manual refund settlement.
- **Regression Test Required:** Tests for mixed (`razorpay` + `cash`/`upi`) and pure-offline (`cash`/`upi`) bookings in both `cancelBookingForCustomer` and `admin/bookings/[id]/refund`, asserting `client.payments.refund` is never called with non-`pay_` offline references.

---

### [PR-SEC-001-H01] `POST /api/v1/payments/verify` Lacks Mandatory Lock/FindMany Enforcement, Skips In-Transaction Re-Reads, Allows `"failed"` Resurrection, and Skips Zero-Total Guard
- **Severity:** **High**
- **Exact File & Line:** `src/app/api/v1/payments/verify/route.ts`: lines 62–107, 158–272
- **Actual Code Behaviour:**
  - Lines 158–160 & 164 & 257 guard `tx.$queryRaw` and `tx.payment.findMany` behind `if (typeof ... === "function")`, silently skipping row locks and duplicate/overpayment checks if absent.
  - Inside `$transaction`, `tx.booking.findUnique` and `tx.payment.findUnique` are NOT re-read before mutation; lines 168–241 rely on pre-transaction `booking` (line 62) and `existingPayment` (line 95), and never re-check cross-booking `transaction_ref` conflicts inside `tx`.
  - Line 224 uses `status: { notIn: ["successful", "captured", "refunded"] }`, omitting `"failed"` (whereas `webhook/route.ts` lines 227 & 298 block `"failed"`).
  - Line 171 (`if (Number(booking.total_amount || 0) > 0 && ...)`) skips overpayment protection if `total_amount <= 0` or invalid, and line 172 uses floating-point `- 0.01`.
  - Lines 182 & 231 unsafely spread `...(existingPayment.metadata as object)`.
- **Realistic Failure / Abuse Scenario:**
  1. Customer initiates cancellation (`DELETE /api/v1/bookings/[id]`) while simultaneously submitting `/api/v1/payments/verify` from an open checkout tab. `verify` reads `booking.status === "pending"` at line 62, waits on the lock while cancellation commits `booking.status = "cancelled"`, then proceeds without re-reading `booking`—marking the payment `"successful"` on a `"cancelled"` booking.
  2. Order 1 is marked `"failed"` by `create-order` (superseded) or `payment.failed` webhook, then `/verify` claims Order 1 back to `"successful"`.
- **Financial / Customer Impact:** Customer charged for a cancelled reservation, resurrected failed payments, or unblocked duplicate capture against invalid/zero booking totals.
- **Recommended Correction:** Mirror `webhook/route.ts` Step 2F.1 hardening inside `verify/route.ts`: remove optional `typeof` guards so `tx.$queryRaw` and `tx.payment.findMany` are mandatory (fail closed), re-read authoritative `authPayment` and `authBooking` (with `payments`) after `FOR UPDATE`, reject `cancelled`/`deleted_at`/invalid `total_amount <= 0` and terminal `failed` status, re-check cross-booking conflict inside `tx`, compare integer paise, and use `safeJsonObject()`.
- **Regression Test Required:** Add tests matching `step2f1-webhook-hardening.test.ts` for `/api/v1/payments/verify`: missing `$queryRaw` fails closed (500), concurrent booking cancellation before lock aborts capture (400), stale `"failed"` payment rejected (409), and zero/negative `total_amount` rejected (400).

---

### [PR-SEC-001-H02] Refund Phase 3 Lacks Booking Lock, Overwrites `refund.failed` Webhook State Back to `pending`, and Uses Stale `priorRefunded`
- **Severity:** **High**
- **Exact File & Line:**
  - `src/app/api/v1/admin/bookings/[id]/refund/route.ts`: lines 265–359
  - `src/server/booking/index.ts`: lines 1177–1259
- **Actual Code Behaviour:** Phase 3 in both endpoints runs `prisma.$transaction` without `SELECT id FROM tbl_bookings WHERE id = ... FOR UPDATE`. Both check `if (currentLock?.status === "refunded") continue;` (lines 275 and 1186) but do NOT guard against `currentLock?.status === "failed"`. If `createRazorpayRefund` returned `mappedStatus: "pending"`, Phase 3 unconditionally updates the row to `status: "pending"` and cancels the booking. Additionally, `admin/bookings/[id]/refund/route.ts` line 354 computes `refund_amount: roundCurrency(priorRefunded + processedSum)` from Phase 1's `priorRefunded` rather than re-reading committed refunds inside Phase 3, and `cancelBookingForCustomer` line 1254 ignores prior refunds completely (`refund_amount: processedSum`). Neither verifies `gw.amount === expectedPaise` or `gw.currency === chunk.currency`.
- **Realistic Failure / Abuse Scenario:** Razorpay accepts refund with `status: "pending"`, then immediately delivers a `refund.failed` webhook before Phase 3 executes. Webhook sets the lock row to `"failed"` and logs `WEBHOOK_REFUND_FAILED_ALERT`. Milliseconds later, Phase 3 runs, sees `currentLock.status !== "refunded"`, overwrites `status` back to `"pending"` (erasing `errorCode`/`errorDescription`), and cancels the booking.
- **Financial / Customer Impact:** Lost `refund.failed` alert/state, booking cancelled without refund disbursement, and permanently wrong `tbl_cancellations.refund_amount`.
- **Recommended Correction:** Acquire `FOR UPDATE` on `tbl_bookings` in Phase 3; skip overwriting if `currentLock.status` is already `"refunded"` or `"failed"` (and treat `"failed"` as gateway failure that aborts cancellation); verify `gw.amount` (integer paise) and `gw.currency` against the reserved chunk; recompute `tbl_cancellations.refund_amount` from authoritative committed `"refunded"` rows inside the locked Phase 3 transaction.
- **Regression Test Required:** Race test where `refund.failed` webhook executes inside `mockPaymentsRefund` before Phase 3 runs, asserting Phase 3 preserves `status: "failed"`, preserves error metadata, and does not cancel the booking.

---

### [PR-SEC-001-H03] `refund.processed` Webhook Fails to Update `tbl_cancellations`, Risks Matching Wrong Pending Refund Row, and Transitions `"failed"` Rows
- **Severity:** **High**
- **Exact File & Line:** `src/app/api/v1/payments/webhook/route.ts`: lines 653–666, 736–781
- **Actual Code Behaviour:**
  1. When `admin/bookings/[id]/refund` or `cancelBookingForCustomer` gets `status: "pending"` from Razorpay, `tbl_cancellations` stores `refund_amount: 0` (or prior sum) and `processed_at: null`. When `refund.processed` webhook later transitions `existingRefund` from `pending` to `refunded` (lines 736–781), it never updates `tbl_cancellations`.
  2. Lines 653–666 fall back to matching any `pending` refund row with `origRef === paymentId && toPaise(p.amount) === Math.round(amountPaise)` without checking whether that row already has a different `gatewayRefundId` or `rfnd_` `transaction_ref` (not `rfnd_op_`/`rfnd_cust_`).
  3. Line 741 (`status: { in: ["pending", "failed"] }`) allows transitioning a `"failed"` refund row to `"refunded"` without updating `tbl_cancellations` or reconciling why it was `"failed"` (e.g., failed Phase 2 timeout vs already retried).
  4. Line 818 on external refund path upserts `tbl_cancellations` without checking `booking.status` or updating cancellation state consistently if booking is still `confirmed`.
- **Realistic Failure / Abuse Scenario:** Two partial refunds of ₹1,000 are initiated against the same payment `pay_1`; Refund A returns `pending` with `rfnd_A`. An external dashboard refund `rfnd_ext` of ₹1,000 arrives without `notes.internalRefundRef`. Fallback matcher picks `rfnd_A`'s row and overwrites `transaction_ref` from `rfnd_A` to `rfnd_ext`, orphaning `rfnd_A`. Separately, every async Razorpay refund (`pending -> refunded`) leaves `tbl_cancellations.refund_amount = 0` and `processed_at = null`.
- **Financial / Customer Impact:** Corrupted `gatewayRefundId` attribution across equal-amount refunds; `tbl_cancellations` permanently under-reports completed refunds and stays `processed_at = null`.
- **Recommended Correction:** In lines 653–666, only match rows that do NOT already carry a different `gatewayRefundId` (i.e., only internal lock rows `rfnd_op_`/`rfnd_cust_` lacking `gatewayRefundId`). Update `tbl_cancellations.refund_amount` (recomputed from authoritative `refunded` rows) and `processed_at` when an existing `cancellation` row exists on `authBooking.id`. Restrict `claim` to `status: "pending"` (log `"failed" -> processed` as a reconciliation conflict instead of silently flipping).
- **Regression Test Required:** (a) Async refund flow (`pending` -> `refund.processed` webhook) verifying `tbl_cancellations.refund_amount` and `processed_at` are updated; (b) two equal-amount refunds (`rfnd_A` pending + `rfnd_ext` external) verifying `rfnd_A` is not overwritten by `rfnd_ext`.

---

### [PR-SEC-001-H04] Optional `FOR UPDATE` Lock Fallbacks Still Present in 4 Financial Mutation Paths
- **Severity:** **High**
- **Exact File & Line:**
  - `src/app/api/v1/payments/create-order/route.ts`: lines 48–50
  - `src/app/api/v1/admin/bookings/[id]/refund/route.ts`: lines 91–93
  - `src/app/api/v1/admin/bookings/[id]/status/route.ts`: lines 140–142
  - `src/server/booking/index.ts`: lines 905–907 (`cancelBookingForCustomer`)
- **Actual Code Behaviour:** All four wrap `tx.$queryRaw\`SELECT id FROM tbl_bookings WHERE id = ${...} FOR UPDATE\`` in `if (typeof (tx as any).$queryRaw === "function")`.
- **Realistic Failure / Abuse Scenario:** If a Prisma client proxy, extension, or transaction wrapper lacks `$queryRaw` (or during refactor/test drift), concurrency serialization silently degrades to un-locked `REPEATABLE READ` snapshots, allowing concurrent order creation, concurrent handover payments, or double-refunds. This violates `.agents/rules/financial-safety.md` ("fail closed if lock capability is unavailable").
- **Financial / Customer Impact:** Race conditions enabling double-refunds, duplicate orders, or duplicate handover payments.
- **Recommended Correction:** Remove the `if (typeof (tx as any).$queryRaw === "function")` guards and call `await tx.$queryRaw...` unconditionally (matching `webhook/route.ts`, `manual/route.ts`, `admin/payments/[id]/verify/route.ts`, and `customer/payments/route.ts`). Update test mocks to provide `$queryRaw`.
- **Regression Test Required:** Add fail-closed tests for `create-order`, `refund`, `status`, and `cancelBookingForCustomer` confirming 500/rejection with zero mutations when `tx.$queryRaw` is missing.

---

### [PR-SEC-001-H05] `create-order` Phase 3 Unconditional Update Race & Production `isMock` Reuse
- **Severity:** **High**
- **Exact File & Line:** `src/app/api/v1/payments/create-order/route.ts`: lines 107–127, 166–198, 271–289
- **Actual Code Behaviour:**
  1. Phase 3 runs `await prisma.payment.update({ where: { id: phase1.lockPaymentId }, data: { transaction_ref: order.id, status: "pending", ... } })` unconditionally (no `status: "pending"` or `creatingOrder: true` guard).
  2. Line 166 (`if (exactMatchingOrder)`) reuses any pending `order_` row whose amount/currency matches without checking `existingMeta.isMock` against `isPaymentSimulationAllowed()`.
- **Realistic Failure / Abuse Scenario:**
  1. Request 1 enters Phase 2 (`createRazorpayOrder`), which stalls >30 seconds (`IN_PROGRESS_ORDER_LOCK_TTL_MS`). Request 2 acquires the lock, expires Request 1's lock row to `status: "failed"`, and creates `order_2`. Request 1's Razorpay call then returns `order_1` and Phase 3 overwrites the `"failed"` row back to `status: "pending"` with `order_1`—leaving two active orders for the same booking! Similarly, if the customer pays via UPI/manual/webhook while Phase 2 is in flight and the capture transaction marks pending Razorpay rows `"failed"`, Phase 3 resurrects `lockPaymentId` to `"pending"`.
  2. If a simulated `order_sim_...` row exists in the database when deployed to production, `create-order` reuses and returns `isMock: true` to Checkout.
- **Financial / Customer Impact:** Multiple live Razorpay orders for one booking increasing double-payment risk; stale pending order resurrected on an already-paid booking.
- **Recommended Correction:** In Phase 3, perform an atomic conditional update inside `prisma.$transaction` with `FOR UPDATE` on the booking: check `booking` is not cancelled/paid and update `where: { id: phase1.lockPaymentId, status: "pending" }` (`updateMany` checking `count === 1`), failing with 409 if the lock row was expired or superseded. In Phase 1 reuse (line 134), exclude `isMock` orders when `!isPaymentSimulationAllowed()` and mark them failed. Also check `Number(order.amount) === remainingPaise` in `createRazorpayOrder`.
- **Regression Test Required:** (a) Simulate slow Phase 2 where lock row transitions to `"failed"` before Phase 3 executes -> assert Phase 3 does not revert status to `"pending"` and returns 409; (b) `NODE_ENV=production` refuses to reuse `isMock: true` pending order.

---

### [PR-SEC-001-H06] `admin/bookings/[id]/status` Allows Unrestricted Backward Transitions, Skips DL Gate When `customer_id` Is Null, and Allows Arbitrary Handover Payment on Zero-Total Bookings
- **Severity:** **High**
- **Exact File & Line:**
  - `src/app/api/v1/admin/bookings/[id]/status/route.ts`: lines 46, 173–182, 185–247, 374–429
  - `src/server/kyc/index.ts`: lines 17–28
- **Actual Code Behaviour:**
  1. Non-handover status transitions (lines 374–429) have no transition validation: any status (`cancelled`, `completed`, `active`) can be moved back to `pending`, `confirmed`, or `completed` via `tx.booking.update` (not even conditional on `oldStatus`).
  2. Line 173 (`if (booking.customer_id)`) skips the verified Driving License gate entirely if `customer_id` is `null`. Also `hasVerifiedDrivingLicense` queries global `prisma` outside `tx` instead of `tx.identityDocument`.
  3. Line 185–247 never rejects `total_amount <= 0` / invalid `total_amount`. When `total_amount` is `0` or `null`, `isFullyPaid` is `false` and `outstandingBalance` is `0`, so lines 230 & 240 (`if (handoverSummary.outstandingBalance > 0 && ...)`) are skipped, permitting arbitrary handover payment creation on a ₹0 booking. Comparisons use float `+/- 0.01` instead of integer paise.
  4. Line 46 calls `getCurrentAdmin()` without passing `req`, ignoring `req.headers`/`req.cookies` when invoked outside Next.js AsyncLocalStorage.
- **Realistic Failure / Abuse Scenario:**
  - Admin (or compromised `bookings.manage` account) transitions a `cancelled` + already-refunded booking back to `confirmed` or `pending`, allowing fresh payment/handover or masking cancellation state.
  - A booking with `customer_id = null` is handed over (`active`) with zero KYC/DL verification.
- **Financial / Customer Impact:** Vehicle handover without verified Driving License; reopening cancelled/refunded bookings for new orders or duplicate handovers; unvalidated handover amounts on invalid-total bookings.
- **Recommended Correction:** Enforce an explicit allowed-transition matrix (`pending -> confirmed/cancelled`, `confirmed -> active/cancelled`, `active -> completed`, rejecting reactivation from `cancelled`/`completed`); fail handover if `!booking.customer_id` or DL not verified via `tx.identityDocument.findFirst`; validate `toSafeCurrencyAmount(booking.total_amount) > 0` in integer paise; pass `req` to `getCurrentAdmin(req)`; fail pending Razorpay orders on admin cancellation.
- **Regression Test Required:** Tests asserting 400/409 for `cancelled -> confirmed`, `completed -> active`, `customer_id: null` handover block, and `total_amount: 0` handover rejection.

---

### [PR-SEC-001-M01] Admin Refund Endpoint Checks `bookings.manage` Instead of `payments.manage`
- **Severity:** **Medium**
- **Exact File & Line:** `src/app/api/v1/admin/bookings/[id]/refund/route.ts`: lines 42–44 (cf. `src/server/auth/rbac.ts` lines 40–53)
- **Actual Code Behaviour:** `rbac.ts` defines `payments.manage` for *"Issue refunds, record offline settlement, adjust billing notes, and reconcile transactions"*, whereas `bookings.manage` covers *"Confirm, assign drivers, cancel, and modify reservation statuses"*. Both `admin/payments/[id]/verify` and `admin/payments/manual` require `PAYMENTS_MANAGE`, but `admin/bookings/[id]/refund` only checks `BOOKINGS_MANAGE`.
- **Realistic Failure / Abuse Scenario:** A fleet/booking coordinator granted `bookings.manage` (but explicitly denied `payments.manage`) can call `POST /api/v1/admin/bookings/[id]/refund` and disburse real Razorpay refunds.
- **Financial / Customer Impact:** Principle-of-least-privilege breach allowing unauthorized staff to trigger outbound gateway refunds.
- **Recommended Correction:** Require `ADMIN_PERMISSIONS.PAYMENTS_MANAGE` (or require both `PAYMENTS_MANAGE` and `BOOKINGS_MANAGE` when `cancelBooking: true`) on `/api/v1/admin/bookings/[id]/refund`, and gate the refund button in `BookingsManager.tsx` on `payments.manage`.
- **Regression Test Required:** RBAC test verifying an admin with `bookings.manage` only (without `payments.manage`) receives `403 Forbidden` on `POST /api/v1/admin/bookings/[id]/refund`.

---

### [PR-SEC-001-M02] Admin Bookings, Accounts, and Dashboard Revenue Endpoints Miscompute Paid/Refund Balances and Omit Deduplication Fields
- **Severity:** **Medium**
- **Exact File & Line:**
  - `src/app/api/v1/admin/bookings/route.ts`: lines 110–120, 285–314
  - `src/app/admin/accounts/page.tsx`: lines 100–107
  - `src/app/api/v1/admin/payments/route.ts`: lines 66–74
  - `src/app/api/v1/admin/dashboard/revenue/route.ts`: lines 10–25, 61–85
- **Actual Code Behaviour:**
  1. `GET /api/v1/admin/bookings` does not use `computeBookingPaymentSummary`; it counts `failed` and `pending` and duplicate refund rows into `refundedAmount`, subtracts `failed` refunds from `refundableBalance`, and computes `isPaid` from gross `capturedAmount >= requiredTotal` (ignoring refunds). `POST /api/v1/admin/bookings` (walk-in) creates `Payment` outside a transaction without balance/duplicate-ref checks or `BookingStatusHistory`, and allows setting `requestedStatus` (even `"active"`) without KYC/trip gate.
  2. `admin/accounts/page.tsx` and `GET /api/v1/admin/payments` omit `transaction_ref` and `metadata` from `bookings[].payments`, so `AccountsManager.tsx` line 252 cannot deduplicate duplicate refund rows when computing `uncollectedBalance` (and both cap results at `take: 1000` / unbounded SSR query).
  3. `GET /api/v1/admin/dashboard/revenue` has no `hasAdminPermission` RBAC check (any active admin, e.g. `content.manage` only, can query revenue), ignores `"captured"` and refund rows, and fabricates simulated revenue floors (`(7 - i) * 35000 + 120000`) when DB records are absent.
- **Realistic Failure / Abuse Scenario:** Ops sees `isPaid: true` and `refundableBalance: 0` on a booking whose refund failed, preventing retry; `AccountsManager` double-counts duplicate refund rows in `uncollectedBalance`; walk-in booking bypasses KYC gate via `status: "active"`.
- **Financial / Customer Impact:** Misleading financial figures in Admin Bookings and Accounts dashboards; walk-in bookings bypassing handover/payment invariants.
- **Recommended Correction:** Use `computeBookingPaymentSummary` in `GET /api/v1/admin/bookings`, include `transaction_ref` and `metadata` in `bookings[].payments` in `admin/accounts/page.tsx` and `GET /api/v1/admin/payments`, harden walk-in `POST /api/v1/admin/bookings` inside a transaction without allowing `active` status, and enforce `PAYMENTS_VIEW` (without simulated revenue floors) on `admin/dashboard/revenue`.
- **Regression Test Required:** Tests verifying `GET /api/v1/admin/bookings` with failed/completed/duplicate refunds returns accurate `isPaid`/`refundableBalance`, and `GET /api/v1/admin/payments` includes `transaction_ref` and `metadata` on `bookings[].payments`.

---

### [PR-SEC-001-M03] Webhook Edge Cases: `order.paid` Order-ID Mismatch, `pending_verification` in `payment.failed`, `placeholder` Webhook Secret, and Duplicate `notifyBookingConfirmed`
- **Severity:** **Medium**
- **Exact File & Line:**
  - `src/app/api/v1/payments/webhook/route.ts`: lines 75–105, 107, 430, 448, 488, 508, 533–537
  - `src/server/payments/razorpay.ts`: lines 303–307
- **Actual Code Behaviour:**
  1. On `order.paid`, line 75 sets `orderId` from `paymentEntity.order_id` first, making line 100 (`paymentEntity?.order_id !== orderId`) a no-op without checking `orderEntity?.id === orderId`.
  2. `payment.failed` (lines 488 & 508) includes `"pending_verification"` and does not restrict `gateway: "razorpay"`.
  3. Lines 107 and 533/537 accept fractional paise (`Number.isFinite` instead of `Number.isSafeInteger`), rounding silently.
  4. `verifyWebhookSignature` does not reject `"placeholder"` in `RAZORPAY_WEBHOOK_SECRET` in production.
  5. Line 430 returns HTTP `409` on `overpayment_blocked`, causing Razorpay to retry an already-processed duplicate block for 24 hours; and line 448 dispatches `notifyBookingConfirmed` even when `bookingClaim.count === 0` (booking was already confirmed by `createBookingSafe` at `src/server/booking/index.ts` line 431 or an earlier partial capture).
- **Realistic Failure / Abuse Scenario:** Misconfigured `RAZORPAY_WEBHOOK_SECRET=placeholder_secret` in production accepts forged webhooks; `order.paid` with inconsistent `order.entity.id` passes validation; Razorpay repeatedly retries `409` overpayment webhooks and flags the endpoint unhealthy.
- **Financial / Customer Impact:** Potential webhook spoofing on placeholder config, repeated webhook retries, and duplicate customer confirmation emails/SMS/WhatsApp messages.
- **Recommended Correction:** Assert `if (orderEntity?.id && orderEntity.id.trim() !== orderId) return 400`; restrict `payment.failed` to `gateway: "razorpay"` and `["pending", "authorized"]`; enforce `Number.isSafeInteger` for paise; reject `"placeholder"` secrets in `verifyWebhookSignature` when `NODE_ENV === "production"`; return `200` with `duplicateCaptureBlocked: true` (after recording `AuditLog` + raising reconciliation alert) on blocked duplicate captures; gate `notifyBookingConfirmed` on `bookingClaim.count > 0` (or track `notification_sent` idempotently).
- **Regression Test Required:** Tests for `order.paid` mismatched `orderEntity.id` (400), `payment.failed` not touching `pending_verification` UPI rows, production rejection of `"placeholder"` webhook secret, and non-integer paise rejection.

---

### [PR-SEC-001-M04] `PATCH /api/v1/bookings/[id]` Coupon Application Omits GST, Lacks Row Lock, and Leaves Stale Pending Orders Open
- **Severity:** **Medium**
- **Exact File & Line:** `src/app/api/v1/bookings/[id]/route.ts`: lines 44–86
- **Actual Code Behaviour:** Applying a coupon to an existing `"pending"` booking computes `newTotal = Math.max(0, basePlusExtras - discountAmount)` without `calculateGst(...)`, without `FOR UPDATE` on `tbl_bookings`, and without superseding any existing `pending` Razorpay orders created for the higher pre-coupon total.
- **Realistic Failure / Abuse Scenario:** Customer creates a Razorpay order for ₹10,000, opens Checkout, applies a coupon in another tab reducing `total_amount` to ₹8,000 (and dropping GST entirely!), then completes the ₹10,000 Razorpay checkout—causing `/verify` and `/webhook` to block capture with 409 after Razorpay already charged ₹10,000.
- **Financial / Customer Impact:** Incorrect tax-free pricing after coupon application and captured-but-unrecorded Razorpay payments requiring manual refund.
- **Recommended Correction:** Wrap coupon application in a `FOR UPDATE`-locked transaction, recompute `total_amount` and `PriceSnapshot` using `calculateGst` (rejecting if any payments are already captured or `pending_verification`), and mark any open `pending` Razorpay orders as `failed` (`superseded_due_to_coupon`).
- **Regression Test Required:** Test applying a coupon when a `pending` Razorpay order exists, verifying GST is preserved and open `pending` orders are marked `failed`.

---

### [PR-SEC-001-L01] Minor Validation, Precision, and Accounting Hygiene Gaps
- **Severity:** **Low**
- **Exact File & Line:**
  - `src/app/api/v1/admin/payments/[id]/verify/route.ts`: line 25 (`parseInt(id, 10)` accepts `"12abc"` instead of `/^\d+$/`).
  - `src/server/payments/razorpay.ts`: lines 83, 106 (`createRazorpayOrder` lacks `amountInPaise > 0` guard and returns untrimmed `getKeyId()`).
  - `src/server/payments/accounting.ts`: lines 225, 354–362, 461–538 (`isFullyPaid` uses `- 0.01` so ₹4,999.99 is `isFullyPaid: true` while `outstandingBalance` is `0.01`; `failedResult` in `getDeduplicatedRefundDataset` does not exclude refund keys already present in `activeResult`).
- **Realistic Failure / Abuse Scenario:** A ₹0.01 shortfall marks `isFullyPaid: true` at handover (`status/route.ts` line 189) while `create-order` still sees `outstandingBalance: 0.01`.
- **Financial / Customer Impact:** Minor penny-rounding discrepancy and inconsistent route parameter parsing.
- **Recommended Correction:** Enforce `/^\d+$/` in `admin/payments/[id]/verify`; validate `Number.isSafeInteger(amountInPaise) && amountInPaise > 0` and trim `keyId` in `createRazorpayOrder`; compute `isFullyPaid` in exact integer paise (`netPaidPaise >= totalRequiredPaise`) and suppress `failedResult` entries whose dedupe key is already `refunded` in `activeResult`.
- **Regression Test Required:** Boundary test for `₹0.01` shortfall in `computeBookingPaymentSummary` (`isFullyPaid` must be `false`) and `"12abc"` route param returning `400`.

---

## 3. Database Constraints & Schema Audit

Inspecting `prisma/schema.prisma` and `prisma/migrations/`:
1. **`tbl_audit_logs.actor_id` FK (`tbl_audit_logs_actor_id_fkey`):** Currently references `tbl_admin_users(id) ON DELETE SET NULL`. Either `actor_id` must be `null` for `customer` / `system` audit entries (storing `customerId` in `after_state`), or a dedicated nullable `customer_id` column should be added via Prisma migration.
2. **`tbl_payments.transaction_ref` (`UNIQUE`, `VARCHAR(150)`):** Correctly defined in schema and checked in `scripts/prod-payment-db-readonly-audit.sql`, though MySQL case-insensitive collation means case normalization should be consistent across `manual/route.ts` and `customer/payments/route.ts`.
3. **Recommended Missing Constraint / Index:** Add a unique/partial-uniqueness strategy or application-verified invariant for `gatewayRefundId` (e.g., dedicated nullable column `gateway_refund_id VARCHAR(100) UNIQUE` on `tbl_payments` in a future migration) so duplicate gateway refund rows cannot occur at the DB layer even under bugs.
4. **InnoDB Requirement:** `FOR UPDATE` locking requires `ENGINE=InnoDB` on `tbl_bookings` and `tbl_payments` in production (verified via `scripts/prod-payment-db-readonly-audit.sql`—still unexecuted against live DB in this read-only review).

---

## 4. Test Matrix & Verification Gaps

| Suite | Mode | What Is Verified | Critical Gaps / False Confidence |
|---|---|---|---|
| `__tests__/payments.test.ts` | Mocked Prisma & Razorpay | Signature env boundaries, `verify` signature/amount/currency/order mismatch, `customer/payments` UTR `pending_verification`, `webhook` capture idempotency, `admin/verify` & `admin/refund` basic mocks | Mocks in `verify` & `refund` omit `$queryRaw` and `tx.payment.findMany` (masking Findings H01, H04); `auditLog.create` mock masks C01 MySQL FK crash. |
| `__tests__/razorpay-refund-webhook.test.ts` | Real Prisma (local DB) | `webhook` signature, `refund.processed` update & external dashboard refund, `refund.failed`, `refund.speed_changed` | No tests for `verify`, `create-order`, `admin/refund`, `customer/payments`, or real MySQL concurrent `FOR UPDATE` contention. |
| `__tests__/step2d-payment-lifecycle.test.ts` | Mocked Prisma & Razorpay | `AccountsManager` RBAC render, `manual` RBAC/record, refund status mapping, mocked `txQueue` concurrency on refund/cancel/handover/create-order, `accounting` multi-payment allocation | Uses sequential `txQueue` mock (not real InnoDB locks); omits `$queryRaw` in several `admin/refund` tests; doesn't test `mappedStatus: "failed"` in `cancelBookingForCustomer` (C02) or cash/UPI refund routing (C03). |
| `__tests__/step2e-payment-workflow.test.ts` | Mocked Prisma | Customer UPI `txQueue` concurrency, UTR duplicate, `admin/verify` concurrency & malformed metadata, `manual` concurrency, pagination & lifetime totals | `auditLog.create` mock hides C01 MySQL FK failure on `customer.id`. |
| `__tests__/step2f-payment-audit.test.ts` | Mocked Prisma | Zero/negative/NaN booking totals on `manual`, 3-decimal & +₹0.01 rejection, refund dedup/conflict flags, UPI config XSS sanitization, `payment.failed` lock | No test for `verify/route.ts` or `status/route.ts` zero-total handling. |
| `__tests__/step2f1-webhook-hardening.test.ts` | Mocked Prisma | `webhook` fail-closed without `$queryRaw`, zero/negative booking total in `webhook`, stale state after lock, concurrent duplicate order capture, concurrent `refund.processed`, metadata merge | Does not test `tbl_cancellations` sync after `pending -> refund.processed` (H03) or `order.paid` `orderEntity.id` mismatch (M03). |

---

## 5. Unresolved Operational Risks

1. **Real MySQL Multi-Connection Concurrency Unverified:** All concurrency tests in `step2d`/`step2e`/`step2f`/`step2f1`/`payments.test.ts` use an in-memory JS promise queue (`txQueue`), which does not prove InnoDB gap/row locking, deadlock behavior, or `READ COMMITTED` / `REPEATABLE READ` visibility in live MySQL.
2. **Production DB Read-Only Audit Pending:** `scripts/prod-payment-db-readonly-audit.sql` has not been executed against production in this review to confirm `ENGINE=InnoDB`, `UNIQUE` index on `transaction_ref`, zero legacy duplicate UTRs, and zero unattributed multi-payment refunds.
3. **Gateway-Captured Duplicate Payments Blocked Locally:** When two tabs/orders both charge a customer at Razorpay and the second capture is blocked locally (`409` in `verify` / `webhook`), funds are already held at Razorpay and require an automated reconciliation queue or operator refund playbook.
4. **Unbounded Admin Ledger Queries:** `src/app/admin/accounts/page.tsx` loads all `payments` and `bookings` without `take`, and `GET /api/v1/admin/payments` caps at `take: 1000` without pagination—at >1,000 records, `AccountsManager` will silently show incomplete totals.

---

## 6. Recommended Remediation Order Before Release

1. **Immediate Blockers (Critical):**
   - Fix `tbl_audit_logs.actor_id` in `verify/route.ts` and `customer/payments/route.ts` (`actor_id: null` for `customer` actors, storing `customerId` in `after_state`).
   - Fix `cancelBookingForCustomer` and `admin/bookings/[id]/refund/route.ts` to treat `mappedStatus === "failed"` as a failure that aborts booking cancellation and `"processed"` history/audit entries.
   - Restrict `allocateRefundAcrossCapturedPayments` / `createRazorpayRefund` strictly to `gateway === "razorpay"` (`pay_...`) payments and implement explicit offline refund handling for `cash`/`admin_pos`/`upi`/`offline`.
2. **Pre-Release Hardening (High):**
   - Harden `POST /api/v1/payments/verify` with mandatory `tx.$queryRaw` + `tx.payment.findMany`, in-transaction `authBooking` & `authPayment` re-reads, `"failed"` exclusion, `total_amount > 0` check, and integer paise math.
   - Add `FOR UPDATE` + terminal-status (`"refunded"` / `"failed"`) preservation + `tbl_cancellations` authoritative recomputation to Phase 3 of both refund flows, and update `tbl_cancellations` in `webhook/route.ts` `refund.processed`.
   - Remove optional `typeof tx.$queryRaw === "function"` fallbacks across `create-order`, `refund`, `status`, and `cancelBookingForCustomer`.
   - Make `create-order` Phase 3 conditional (`status: "pending"`) inside a transaction and block `isMock` reuse in production.
   - Enforce state-transition allowlist, mandatory KYC check (even if `customer_id` is null), and `total_amount > 0` validation in `admin/bookings/[id]/status/route.ts`.
3. **Follow-up (Medium/Low):**
   - Align `admin/bookings/[id]/refund` RBAC with `payments.manage`, fix `GET /api/v1/admin/bookings` & `AccountsManager` data projections, harden `webhook` `order.paid` / `payment.failed` / placeholder secret / `409` retry behavior, and fix `PATCH /api/v1/bookings/[id]` coupon GST + lock handling.
4. **Verification Gate:** Add real-MySQL integration tests for all Critical/High fixes and run `scripts/prod-payment-db-readonly-audit.sql` on production (read-only) prior to any release.
