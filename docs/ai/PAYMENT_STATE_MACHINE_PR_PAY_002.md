# PrimeRides Payment State Machine & Policy Analysis (`PR-PAY-002`)

**Task / Role:** PR-PAY-002 — Payments & Security Engineer + Product Analyst  
**Workspace:** `/Users/apple/Downloads/Primerides/primerides-step2a`  
**Branch / HEAD:** `step2a/reconciled-payment-security` @ `4e8b4dd` (read-only analysis on working tree; zero application code modified)  
**Scope:** End-to-end read-only trace of Checkout → Create Order → Payment Verification → Webhook → Booking Settlement → Refund → Accounting Ledger, complete proposed state transition table, and resolution of the 7 architectural/policy questions.

---

## Executive Summary

PrimeRides already implements strong baseline payment hardening in several critical places: InnoDB `SELECT ... FOR UPDATE` booking locks in `create-order`, `verify`, `webhook`, `customer/payments`, `admin/payments/[id]/verify`, `admin/payments/manual`, `admin/bookings/[id]/status`, `admin/bookings/[id]/refund`, and `cancelBookingForCustomer`; raw-body HMAC verification for Razorpay webhooks; server-side `payments.fetch` verification in `/api/v1/payments/verify`; a shared `computeBookingPaymentSummary` helper; and a 3-phase refund reservation saga (`pending` lock row → gateway call → reconciliation).

However, inspecting the actual codebase reveals **seven high-impact state-machine and accounting gaps**:

1. **Duplicate/Overpayment Captures Marked `failed`:** Both `/api/v1/payments/verify` and `/api/v1/payments/webhook` overwrite genuinely captured Razorpay payments to `status = "failed"` when the booking is already settled, hiding real captured funds from `grossCaptured`, `refundableBalance`, and admin refund workflows.
2. **Exceptional Webhooks Return `400`/`409` (Causing Razorpay Retry Storms):** `webhook/route.ts` returns `409` or `400` after recording `overpayment_blocked`, `reconciliation_conflict`, and `exceeds_balance`, and rejects captures on `cancelled` or `failed`-row orders with `400`/`409`, triggering up to 24 hours of Razorpay retries and repeated audit logs. It also returns `200` with zero audit log when no matching local payment row exists for a `payment.captured` / `order.paid` event.
3. **Browser Verification vs. Webhook Locking & Re-read Asymmetry:** `/api/v1/payments/verify` uses an optional `$queryRaw` guard (does not fail closed), does **not** re-read `booking` or `existingPayment` inside the transaction (leaving a TOCTOU race against concurrent cancellation or order superseding), does **not** re-check cross-booking `transaction_ref` conflicts inside the transaction, and omits `"failed"` from its `notIn` claim filter.
4. **Refund Phase 3 Lacks Booking Lock & Conditional Update:** Both `/api/v1/admin/bookings/[id]/refund` and `cancelBookingForCustomer` execute Phase 3 reconciliation without `FOR UPDATE` on `tbl_bookings` and without conditional `updateMany`, allowing a race with an incoming `refund.processed` / `refund.failed` webhook.
5. **Offline Payments Routed into Razorpay Refund API:** `allocateRefundAcrossCapturedPayments` selects all captured rows with a non-empty `transaction_ref`—including `cash`, `card_pos`, `upi`, and `offline` walk-in receipts—causing Phase 2 to call `createRazorpayRefund` with non-Razorpay references.
6. **Ledger & Balance Divergence Across Endpoints:** `GET /api/v1/admin/bookings` bypasses `computeBookingPaymentSummary` (counting `pending` and `failed` refunds as refunded and evaluating `isPaid` on gross captured rather than `netPaid`), while `/admin/accounts` and `GET /api/v1/admin/payments` omit `metadata` and `transaction_ref` on nested booking payments, preventing `requiresReconciliation` detection in admin summary metrics.
7. **Security Deposit Refunds & Booking Balance:** Post-trip refunds of security deposits on `completed` bookings reduce `netPaid` without adjusting `total_amount`, artificially re-opening `outstandingBalance` in `computeBookingPaymentSummary`.

---

## Section 1: End-to-End Lifecycle Trace

> Every subsection strictly separates **(1) Confirmed existing behaviour**, **(2) Technical recommendation**, **(3) Proposed business policy**, and **(4) Owner decision required**.

### 1.1 Stage A — Checkout & Booking Creation

#### 1. Confirmed existing behaviour
- **Web Customer Checkout (`POST /api/v1/bookings`):** `src/app/api/v1/bookings/route.ts` (lines 17–86) authenticates the customer from session cookie/Bearer token and delegates to `createBookingSafe` (`src/server/booking/index.ts`, lines 53–476).
- `createBookingSafe` validates dates/vehicle/plan, calculates rental + chauffeur fee - coupon + GST + refundable security deposit server-side (`src/server/booking/index.ts`, lines 140–191), acquires `SELECT ... FROM tbl_cars WHERE id = ? FOR UPDATE` (lines 201–209), checks fleet overlap against `status in ["pending", "confirmed", "active"]` (lines 228–244), creates `Booking` with `status: "pending"` (line 347), creates immutable `PriceSnapshot` (lines 355–405), and inserts `BookingStatusHistory` (`none` → `pending`, lines 416–425).
- **Premature confirmation notification:** `createBookingSafe` calls `notifyBookingConfirmed` immediately after creating the `pending` unpaid booking (`src/server/booking/index.ts`, lines 431–441), before any payment is captured.
- **Admin Walk-in Booking (`POST /api/v1/admin/bookings`):** `src/app/api/v1/admin/bookings/route.ts` (lines 259–314) calls `createBookingSafe` and, if `initialPayment.amount > 0`, creates a `Payment` row outside `createBookingSafe`'s transaction (`gateway: "offline"`, `status: "captured"`, `transaction_ref: initialPayment.reference || WALKIN-${Date.now()}`, lines 290–300) and updates `booking.status` directly to `requestedStatus` (lines 302–314) without duplicate `transaction_ref` error handling, overpayment clamping against `total_amount`, `BookingStatusHistory`, or booking-row locking.
- **Customer Settlement UI (`PaymentsLedgerClient.tsx`):** Customers pay unpaid bookings from `/account/payments` (`src/app/account/payments/page.tsx`, `src/components/account/PaymentsLedgerClient.tsx` lines 245–390) via three options: `card_online` (Razorpay), `upi` (customer UTR submission), or `handover_cod`. Although the client sends `amount: balanceAmount` in `/api/v1/payments/create-order` (line 279) and `/api/v1/payments/verify` (line 316), both server routes ignore client-supplied amounts.

#### 2. Technical recommendation
- Do not dispatch `notifyBookingConfirmed` when a booking is created in unpaid `pending` status; emit an "awaiting payment" / "reservation created" notification on booking creation and reserve `notifyBookingConfirmed` strictly for `pending` → `confirmed` settlement transitions.
- Wrap `POST /api/v1/admin/bookings` initial offline payment recording and status transition inside a locked transaction (with `FOR UPDATE`, `P2002` duplicate-ref handling, positive amount <= `total_amount` validation, `BookingStatusHistory`, and `AuditLog`).

#### 3. Proposed business policy
- Online reservations enter `pending` (inventory held) until payment is verified (`confirmed`) or curbside collection is scheduled; customers must not receive a final "booking confirmed" message while payment is still uncollected.

#### 4. Owner decision required
- Confirm whether unpaid `pending` online bookings should hold vehicle inventory indefinitely until manual admin cancellation, or expire automatically after an unpaid TTL (e.g., 15–30 minutes) so abandoned checkouts release inventory.

---

### 1.2 Stage B — Create Order (`POST /api/v1/payments/create-order`)

#### 1. Confirmed existing behaviour
- `src/app/api/v1/payments/create-order/route.ts` (lines 17–311) executes a 3-phase flow:
  - **Phase 1 (DB tx, lines 47–231):** Calls `SELECT id FROM tbl_bookings WHERE id = ${bId} FOR UPDATE` (guarded by `typeof $queryRaw === "function"`, lines 48–50). Verifies booking exists, is not soft-deleted, belongs to customer (unless admin), and `booking.status !== "cancelled"` (line 74). Note: `completed` bookings are not blocked here.
  - Computes `remainingBalance = computeBookingPaymentSummary(booking.payments || [], booking.total_amount).outstandingBalance` (lines 82–86) and rejects `<= 0` with `400` (lines 88–90).
  - Scans pending Razorpay non-refund rows (`allPendingRazorpay`, lines 93–98):
    - If `meta.creatingOrder === true` and age `< 30_000 ms` (`IN_PROGRESS_ORDER_LOCK_TTL_MS`), returns `409` (lines 107–115). If expired (`>= 30s`), marks lock row `status: "failed"` (`stale_order_lock_expired`, lines 116–126).
    - Finds `exactMatchingOrder` (`transaction_ref.startsWith("order_")`, matching `remainingPaise` and `"INR"`, lines 131–141). Any other open pending Razorpay orders are marked `status: "failed"` (`superseded_due_to_balance_or_new_order`, lines 144–159).
    - If `exactMatchingOrder` exists, updates `metadata.lastReusedAt` and returns it (lines 166–198).
    - Otherwise inserts a lock row `order_lock_${booking.id}_${nowMs}_...` with `status: "pending"`, `creatingOrder: true` (lines 201–217).
  - **Phase 2 (External Razorpay API, lines 242–269):** Calls `createRazorpayOrder` (`src/server/payments/razorpay.ts`, lines 81–129). On error, updates the lock row to `status: "failed"`. Note: `razorpay.ts` allows `order_sim_` mock fallback strictly when `NODE_ENV` is `development` or `test` (`isPaymentSimulationAllowed`, lines 16–19, 114–128) and rejects `rzp_test_` in `production` (lines 41–44, 110–112).
  - **Phase 3 (DB update, lines 272–289):** Updates the lock row outside a transaction with `transaction_ref: order.id`, `creatingOrder: false`, `status: "pending"`.
- **Observed gaps:**
  - `create-order` does **not** check `summary.pendingVerification > 0` (if a customer already submitted a UPI UTR awaiting admin verification, they can still generate a Razorpay order concurrently and cause dual settlement).
  - `create-order` does **not** check `summary.requiresReconciliation` (anomalous bookings can still accept new gateway orders).
  - Phase 3 (`prisma.payment.update`, lines 272–289) does not re-check booking state (if booking was cancelled or paid during Phase 2, the newly created Razorpay order stays `pending`), and if Phase 3 fails after Razorpay created `order.id`, Razorpay holds an order whose `order.id` is missing from `tbl_payments`.

#### 2. Technical recommendation
- Fail closed if `$queryRaw` lock is unavailable.
- Reject `create-order` when `booking.status === "completed"` or `summary.requiresReconciliation === true`.
- Re-check inside a Phase 3 transaction (or conditionally on `status: "pending"`) that the booking was not cancelled/settled during the Razorpay API call; if it was, mark the created order appropriately (`superseded` / `cancelled_before_capture`) and return `409` while still preserving `order.id` in `transaction_ref` so any delayed webhook can match the row!
- Persist `order.id` reliably even if Phase 3 encounters transient failure (or rely on Razorpay order `notes.bookingId` ONLY as a reconciliation fallback when `order_id` is unknown—never auto-apply without audit).

#### 3. Proposed business policy
- Customers should not initiate a concurrent Razorpay checkout while a UPI UTR submission on the same booking is awaiting admin verification, unless they explicitly cancel/supersede the unverified UTR submission or wait for rejection.

#### 4. Owner decision required
- Should `create-order` block new Razorpay order creation while a `pending_verification` UPI UTR exists on the booking (`409 Conflict`), or allow Razorpay checkout and automatically void/supersede the `pending_verification` UTR if Razorpay captures?
- Should `create-order` block `completed` bookings (if any unpaid balance remains post-trip, should that be collected via a separate extra-km/damage settlement flow)?

---

### 1.3 Stage C — Payment Verification (Browser Callback: `POST /api/v1/payments/verify` & Admin UTR/Manual Flows)

#### 1. Confirmed existing behaviour
- **Browser Callback (`POST /api/v1/payments/verify`, `src/app/api/v1/payments/verify/route.ts`, lines 15–381):**
  - Pre-transaction (lines 62–154): Fetches `booking` (no lock), checks ownership & `status !== "cancelled"`, checks cross-booking `transaction_ref` conflict, finds `existingPayment` for `booking.id`, verifies Razorpay HMAC `order_id|payment_id` (`verifyPaymentSignature`, `razorpay.ts` lines 135–203), fast-path returns `200` if `existingPayment.status` is `successful` or `captured` (lines 121–133), and calls `verifyGatewayPaymentWithRazorpay` (`razorpay.ts` lines 219–297) to fetch the payment from Razorpay and verify `id`, `order_id`, exact integer paise, currency, and `status === "captured"`.
  - Transaction (lines 157–328):
    - Acquires `FOR UPDATE` on `tbl_bookings` only if `typeof $queryRaw === "function"` (lines 158–160).
    - Reads `currentPayments = await tx.payment.findMany({ where: { booking_id: booking.id } })` (lines 165–167), but does **NOT** re-read `booking` or `existingPayment` directly!
    - Checks `otherSummary.outstandingBalance < Number(existingPayment.amount || 0) - 0.01` (line 172): if insufficient remaining balance, marks `existingPayment.status = "failed"` (lines 174–188), writes `DUPLICATE_ORDER_CAPTURE_BLOCKED` audit log (lines 189–204), and returns `409` (lines 330–335).
    - Claims `existingPayment` via `updateMany` where `status: { notIn: ["successful", "captured", "refunded"] }` (lines 220–241), replacing `transaction_ref` with `razorpay_payment_id` and merging `...(existingPayment.metadata as object)`. Note: `"failed"` is **not** excluded in `notIn`, so a failed/superseded order could be flipped to `"successful"` if balance remains!
    - Closes other pending Razorpay non-refund rows on the booking to `status: "failed"` if `afterSummary.outstandingBalance <= 0.01` (lines 257–270).
    - Transitions `booking` from `"pending"` to `"confirmed"` (`updateMany`, lines 274–293), writes `PAYMENT_CAPTURED` audit log (lines 301–321), and fires `notifyBookingConfirmed` post-commit (lines 352–364).
- **Customer UPI UTR Submission (`POST /api/v1/customer/payments`, `src/app/api/v1/customer/payments/route.ts`, lines 106–352):**
  - Locks booking `FOR UPDATE` (line 158), validates positive `total_amount` and `outstandingBalance > 0`.
  - For `handover_cod` (lines 206–244): updates `booking.notes` and `admin_notes`, logs `CUSTOMER_COD_SCHEDULED`, creates **no** `tbl_payments` row.
  - For `upi` (lines 246–312): blocks if another `pending_verification` row exists on the booking (`409`) or global `transaction_ref` already exists (`409`), creates `Payment` with `status: "pending_verification"`, `gateway: "upi"`, `payment_method: "upi"`, `amount: remainingBalance`. Booking remains `pending`.
- **Admin UTR Verification (`POST /api/v1/admin/payments/[id]/verify`, `src/app/api/v1/admin/payments/[id]/verify/route.ts`, lines 12–283):**
  - Requires `PAYMENTS_MANAGE`. Approving requires independent `evidenceRef` (≥4 chars, not equal to UTR) and `notes` (≥10 chars, not equal to UTR) (lines 90–109).
  - Locks booking `FOR UPDATE` (line 131), re-reads `currentPayment` & `currentBooking` (lines 134–147), verifies `paymentAmount` matches `remainingBalance` within `±0.01` (lines 179–184), conditionally transitions `pending_verification` → `"captured"` (approve) or `"failed"` (reject) (lines 194–215), transitions `booking` `pending` → `"confirmed"` on approval (lines 217–234), and logs `ADMIN_UTR_PAYMENT_APPROVED` / `ADMIN_UTR_PAYMENT_REJECTED`. Note: does not close stale pending Razorpay orders on approval, and uses `"captured"` whereas Razorpay flows use `"successful"`.
- **Admin Manual Offline Settlement (`POST /api/v1/admin/payments/manual`, `src/app/api/v1/admin/payments/manual/route.ts`, lines 14–226):**
  - Requires `PAYMENTS_MANAGE`. Locks booking `FOR UPDATE` (line 92), re-reads booking & payments, validates `normalizedPaise <= outstandingPaise` (allows partial offline payments), checks duplicate `transaction_ref`, creates `Payment` with `status: "captured"`, transitions `pending` → `"confirmed"`, logs `ADMIN_MANUAL_SETTLEMENT_RECORDED`.

#### 2. Technical recommendation
- Unify browser verification (`/api/v1/payments/verify`) and webhook capture (`/api/v1/payments/webhook`) behind a single transactional settlement service (see Question 6).
- In `admin/payments/[id]/verify` and `admin/payments/manual`, once `outstandingBalance` reaches `0`, close/mark any open pending Razorpay orders so stale orders cannot be verified optimistically without triggering reconciliation.
- Standardize captured status naming (`"captured"` vs `"successful"`) across Razorpay and offline flows.

#### 3. Proposed business policy
- Customer-submitted UTRs are strictly unverified claims (`pending_verification`) and never confirm bookings or reduce outstanding balance until independently verified against bank/merchant settlement records.
- Partial offline settlements are permitted at admin discretion (e.g., advance + balance at handover), while online Razorpay checkout settles the full remaining booking balance.

#### 4. Owner decision required
- Confirm whether `admin/payments/[id]/verify` approval should reject if a partial payment landed after UTR submission (current exact-match `Math.abs(paymentAmount - remainingBalance) > 0.01` check, line 179) OR allow approval if `paymentAmount <= remainingBalance` (and refund/reconcile only if `paymentAmount > remainingBalance`).
- Confirm canonical status string: `"captured"` or `"successful"`.

---

### 1.4 Stage D — Asynchronous Webhook (`POST /api/v1/payments/webhook`)

#### 1. Confirmed existing behaviour
`src/app/api/v1/payments/webhook/route.ts` (lines 29–1147) verifies `x-razorpay-signature` against raw `req.text()` (lines 31–49) and handles 6 events:
- **`payment.captured` / `order.paid` (lines 72–460):**
  - Validates `orderId`, `paymentId`, `paymentEntity.status === "captured"`, positive `actualAmountPaise`, `actualCurrency`.
  - Pre-tx lookup by `transaction_ref` matching `orderId` or `paymentId` (lines 117–129): if missing, returns `200 { ignored: "no_matching_payment_record" }` with no audit log (lines 131–137). If `booking.status === "cancelled"`, returns `400` (lines 148–153). If cross-booking conflict, returns `409` (lines 156–167). If amount/currency mismatch, returns `400` (lines 170–181).
  - Inside tx (lines 183–421): Locks `tbl_bookings` `FOR UPDATE` (line 185), re-reads `authPayment` and `authBooking` (lines 188–194), checks `authPayment` status (`successful|captured|refunded` → `200 alreadyProcessed`; `failed` → `409`), checks `authBooking.status === "cancelled"` (`400`), validates `total_amount` & `authPayment.amount`/`currency` in integer paise, re-checks cross-booking `txConflict` (`409`).
  - If `outstandingBeforePaise < expectedAuthPaise`, updates `authPayment` to `status: "failed"`, logs `WEBHOOK_OVERPAYMENT_DUPLICATE_CAPTURE_BLOCKED`, and returns **`409`** (lines 293–330, 427–432).
  - Otherwise conditionally updates `authPayment` (`notIn: ["successful", "captured", "refunded"]`) to `status: "successful"`, closes other pending Razorpay orders to `"failed"` when `outstandingBalance <= 0`, transitions `booking` `pending` → `"confirmed"`, writes `WEBHOOK_PAYMENT_CAPTURED` audit log, and fires `notifyBookingConfirmed` post-commit.
- **`payment.failed` (lines 460–523):**
  - Looks up by `transaction_ref: orderId`, locks booking `FOR UPDATE`, updates only if `status in ["pending", "authorized", "pending_verification"]` (`updateMany`), never overwriting captured/refunded rows.
- **`refund.processed` (lines 524–924):**
  - Requires `refundEntity.status === "processed"`, positive `amountPaise`, `refundId`, `currency`.
  - Locates `preCaptured` strictly by `transaction_ref: paymentId` (lines 555–564). If absent, logs `WEBHOOK_UNMATCHED_REFUND_FOR_RECONCILIATION` and returns `200` (lines 577–602).
  - Inside tx (lines 604–843): Locks booking `FOR UPDATE`, re-reads `authBooking` with `payments`, validates currency against `authCaptured`, matches `existingRefund` by `refundId`, `internalRefundRef`, or pending lock row matching `original_payment_ref` + `amountPaise`.
  - Computes `summary = computeBookingPaymentSummary(otherPaymentsForBalance, authBooking.total_amount)` (lines 704–707). If `summary.hasConflictingDuplicateRefunds`, returns `reconciliation_conflict` → logs `WEBHOOK_REFUND_CONFLICT_RECONCILIATION_REQUIRED` and returns **`409`** (lines 709–711, 887–905).
  - Checks `reqRefundPaise > refundablePaise || reqRefundPaise > maxForCapturedPaise` → logs `WEBHOOK_REFUND_BALANCE_EXCEEDED` and returns **`400`** (lines 732–734, 906–921).
  - Otherwise updates `existingRefund` (`in: ["pending", "failed"]`) to `status: "refunded"`, `transaction_ref: refundId`, OR inserts an external Razorpay Dashboard refund (`source: "razorpay_dashboard_webhook"`) and upserts `tbl_cancellations` (`lines 784–840`).
- **`refund.failed` (lines 925–1081):**
  - If unmatched, logs `WEBHOOK_UNMATCHED_REFUND_FOR_RECONCILIATION` and returns `200`. Inside tx, locks booking `FOR UPDATE`, never reverses `"refunded"` (line 1014), updates `notIn: ["refunded", "failed"]` to `"failed"`, logs `WEBHOOK_REFUND_FAILED_ALERT`.
- **`refund.speed_changed` (lines 1082–1137):**
  - Looks up `transaction_ref: refundId`, locks booking `FOR UPDATE`, updates `metadata.speedRequested` / `speedProcessed`. (Note: misses rows whose `transaction_ref` is still `internalRefundRef` and `refundId` is in `metadata.gatewayRefundId`).
- **Missing events:** `payment.authorized` is not handled (even though `accounting.ts` and UIs support `"authorized"` holds). Webhook event ID (`x-razorpay-event-id`) is not stored for event-level idempotency/observability.

#### 2. Technical recommendation
- Preserve all genuine Razorpay captures (`payment.captured`, `order.paid`) and processed refunds (`refund.processed`) in the database—even on cancelled bookings, superseded/failed orders, overpayments, or reconciliation conflicts—flagging them for reconciliation rather than marking captures `failed` or dropping them.
- Return `200 OK` after any exceptional event is durably recorded for reconciliation (see Question 3).
- Add `x-razorpay-event-id` / `payloadHash` recording in `metadata` / `AuditLog` (or a dedicated `tbl_webhook_events` / `tbl_payment_reconciliations` table) to prevent duplicate exception logs on retries.
- Decide explicitly whether `payment.authorized` should be handled or if PrimeRides exclusively uses Razorpay auto-capture (`payment_capture: 1`).

#### 3. Proposed business policy
- Razorpay webhook delivery is authoritative for asynchronous gateway outcomes; the system must never discard or misclassify real settled money movement regardless of local booking or order state.

#### 4. Owner decision required
- Confirm whether Razorpay auto-capture is enabled for all orders (meaning `payment.authorized` is transient/unused) or whether PrimeRides intends to use manual authorization holds for security deposits (`authorized` state).

---

### 1.5 Stage E — Booking Settlement & Handover (`PATCH /api/v1/admin/bookings/[id]/status`)

#### 1. Confirmed existing behaviour
- `src/app/api/v1/admin/bookings/[id]/status/route.ts` (lines 41–452) requires `BOOKINGS_MANAGE` and locks `tbl_bookings` `FOR UPDATE` (line 141, with optional `$queryRaw` guard).
- For `targetStatus === "active"` (vehicle handover, lines 158–372):
  1. Rejects if already `active` (`409`), `cancelled`, or `completed` (`400`).
  2. Enforces verified Driving License via `hasVerifiedDrivingLicense(booking.customer_id)` (lines 173–182).
  3. Computes `handoverSummary = computeBookingPaymentSummary(booking.payments || [], booking.total_amount)` (lines 185–189).
  4. If `!handoverSummary.isFullyPaid`, requires `paymentAmount` matching `handoverSummary.outstandingBalance` within `±0.01`, an offline `paymentMethod` (`cash`, `card_pos`, `upi_pos`, `upi`, `bank_transfer`, `cheque`), and unique `paymentRef` (≥3 chars), and inserts a `Payment` row (`status: "captured"`, `collected_at_handover: true`, lines 192–303).
  5. Upserts `tbl_trips` (`start_odometer`, `start_fuel_level`), conditionally transitions `booking.status` to `"active"`, and logs `BookingStatusHistory` + `AuditLog`.
- For non-handover transitions (lines 374–429):
  - Directly updates `booking.status` to `targetStatus` **without** validating allowed booking state transitions (e.g., allows `completed` → `pending` or `cancelled` → `confirmed`), and if `targetStatus === "cancelled"`, upserts `tbl_cancellations` with `refund_amount: 0` without issuing any refund.

#### 2. Technical recommendation
- Fail closed on `FOR UPDATE` lock (`$queryRaw`).
- Enforce explicit booking status transition validation (e.g., disallow `completed` → `pending`/`confirmed`, disallow `cancelled` → `confirmed`/`active` unless explicit admin reopen policy exists, and warn/block handover if `handoverSummary.requiresReconciliation === true`).
- Validate `handoverSummary.outstandingBalance` in integer paise rather than `±0.01` floating-point bounds.

#### 3. Proposed business policy
- Vehicle handover (`active`) strictly requires verified KYC (Driving License) AND full settlement (`netPaid >= total_amount`, with no unresolved payment reconciliation conflicts) before keys are handed over.

#### 4. Owner decision required
- Should an unresolved `requiresReconciliation` flag on a booking block vehicle handover (`active` transition) until cleared by an admin with `payments.manage`?
- Confirm which non-handover booking status transitions should be strictly forbidden (e.g., reopening a `cancelled` or `completed` booking).

---

### 1.6 Stage F — Refunds (`POST /api/v1/admin/bookings/[id]/refund` & `cancelBookingForCustomer`)

#### 1. Confirmed existing behaviour
- **Admin Refund (`POST /api/v1/admin/bookings/[id]/refund`, `src/app/api/v1/admin/bookings/[id]/refund/route.ts`, lines 34–459):**
  - Requires `BOOKINGS_MANAGE` (notice: `BOOKINGS_MANAGE`, not `PAYMENTS_MANAGE`).
  - Phase 1 (DB tx with optional `$queryRaw` `FOR UPDATE`, lines 90–213): Computes `summary`, checks `grossCaptured > 0` and `refundAmount + penaltyAmount <= summary.refundableBalance + 0.001`, calls `allocateRefundAcrossCapturedPayments(payments, refundAmount)`, and inserts durable `"pending"` `Payment` lock rows (`transaction_ref: rfnd_op_...`, `payment_method: "refund"`, `metadata.original_payment_id`, `metadata.original_payment_ref`).
  - Phase 2 (External, lines 228–259): Loops through `reservedChunks` and calls `createRazorpayRefund({ paymentId: chunk.originalPaymentRef, ... })` (`src/server/payments/razorpay.ts`, lines 373–436). `mapRazorpayRefundStatus` maps `processed` → `"refunded"`, `pending` → `"pending"`, `failed` → `"failed"`, and any unknown status → `"pending"` with `needsInvestigation: true` (`razorpay.ts`, lines 345–366).
  - Phase 3 (DB tx, lines 265–416): **Does NOT acquire `FOR UPDATE` on `tbl_bookings` and uses `tx.payment.update` instead of conditional `updateMany`** (lines 270–330)! If `shouldCancel && !anyFailed && (processedSum > 0 || pendingSum > 0)` and `booking.status !== "cancelled"`, updates `booking.status = "cancelled"` and upserts `tbl_cancellations` (`refund_amount: priorRefunded + processedSum`).
- **Customer Self-Cancellation (`cancelBookingForCustomer`, `src/server/booking/index.ts`, lines 895–1308):**
  - Only allows `pending` or `confirmed` bookings. Rejects if an in-flight `initiated_by === "customer_cancellation"` `pending` refund exists.
  - Hardcoded tiered refund calculation (lines 979–1000): `>=24h` → 100% of `netPaid`; `12-24h` → 50% of `(netPaid - security_deposit)` + 100% of `security_deposit`; `<12h` → `Math.min(netPaid, security_deposit)`. Clamped to `refundableBalance`.
  - Runs the same 3-phase saga (`rfnd_cust_...`). Phase 3 (lines 1177–1278) also lacks `FOR UPDATE` on `tbl_bookings` and conditional `updateMany`.
- **Critical Defects Identified:**
  1. **Offline payments passed to Razorpay API:** `allocateRefundAcrossCapturedPayments` (`accounting.ts`, line 403) includes any captured row with a `transaction_ref`—including `cash`, `card_pos`, `upi` (UTR), and `offline` walk-in receipts—so `refund/route.ts` and `cancelBookingForCustomer` pass non-Razorpay references into `createRazorpayRefund`, causing gateway failures.
  2. **Phase 3 Webhook Race:** Without `FOR UPDATE` and conditional `status: "pending"` updates in Phase 3, a `refund.processed` or `refund.failed` webhook finishing between `findUnique` (line 270 / 1182) and `update` (line 308 / 1215) can be overwritten by a stale Phase 3 write.
  3. **Partial Gateway Failure Leaves Mixed State:** If a multi-payment refund allocates across 2 captured Razorpay payments and chunk 1 succeeds while chunk 2 fails, chunk 1 is irreversibly refunded at Razorpay while booking remains uncancelled and returns `502` (`refund/route.ts` lines 423–428; `booking/index.ts` lines 1280–1287).

#### 2. Technical recommendation
- Filter `allocateRefundAcrossCapturedPayments` (or tag gateway eligibility) so Razorpay API refunds are ONLY attempted on Razorpay-captured payments (`gateway === "razorpay"` or `pay_...` ref), while offline/cash/UTR settlements are routed to an explicit **offline/manual refund** workflow (marked `"pending"` payout or `"refunded"` with bank/cash payout reference and `PAYMENTS_MANAGE` RBAC).
- Acquire `SELECT id FROM tbl_bookings WHERE id = ? FOR UPDATE` in Phase 3 of both `refund/route.ts` and `cancelBookingForCustomer`, and use conditional `updateMany` (`where: { id, status: "pending" }`) so Phase 3 never overwrites a webhook-finalized `"refunded"` or `"failed"` state.
- Standardize RBAC: confirm whether `BOOKINGS_MANAGE`, `PAYMENTS_MANAGE`, or both are required for `POST /api/v1/admin/bookings/[id]/refund`.

#### 3. Proposed business policy
- Gateway refunds only return funds via Razorpay to the original Razorpay payment(s); cash, POS, and direct UPI UTR collections must be refunded via documented bank/cash payout and reconciled in the ledger with a payout reference.
- Customer self-cancellation policy tiers must be explicitly verified against PrimeRides' published Terms & Conditions (not left solely as implicit code constants).

#### 4. Owner decision required
- **Offline/Manual Refunds:** When a customer cancels (or admin refunds) a booking paid via Cash, POS, or UPI UTR, should customer self-cancellation: (Option A) cancel the booking and create a `pending` manual refund request for Finance to disburse via NEFT/UPI, or (Option B) block self-cancellation and direct the customer to support?
- **RBAC for Admin Refunds:** Should `POST /api/v1/admin/bookings/[id]/refund` require `PAYMENTS_MANAGE` (or `BOOKINGS_MANAGE` + `PAYMENTS_MANAGE`), given that `AccountsManager` verification/manual settlement requires `PAYMENTS_MANAGE`?
- **Security Deposit Refund vs. Rental Cancellation Tier:** Confirm the exact legal/business rule for partial payments when `< 12h` before pickup (currently `Math.min(netPaid, security_deposit)` refunds 100% of a partial payment if `netPaid <= security_deposit`).

---

### 1.7 Stage G — Accounting Ledger & Reporting (`accounting.ts`, Customer & Admin Surfaces)

#### 1. Confirmed existing behaviour
- **Canonical Ledger Helper (`src/server/payments/accounting.ts`, lines 250–385):**
  - `grossCaptured` = sum of `captured` / `successful` non-refund rows.
  - `completedRefunds` = sum of deduplicated `refunded` rows (`payment_method === "refund"`).
  - `pendingRefunds` = sum of deduplicated `pending` refund rows.
  - `failedRefunds` = sum of deduplicated `failed` refund rows.
  - `netPaid = Math.max(0, grossCaptured - completedRefunds)`.
  - `refundableBalance = Math.max(0, grossCaptured - completedRefunds - pendingRefunds)`.
  - `outstandingBalance = Math.max(0, totalRequired - netPaid)`.
  - `isFullyPaid = totalRequired > 0 && netPaid >= totalRequired - 0.01`.
- **Ledger Inconsistencies Across Existing Surfaces:**
  1. `src/app/api/v1/admin/bookings/route.ts` (lines 110–120): Does **not** use `computeBookingPaymentSummary`. It sums `(p.status === "refunded" || p.payment_method === "refund")` into `refundedAmount` (counting `pending` and `failed` refunds and failing to deduplicate!) and computes `isPaid = capturedAmount >= requiredTotal` (ignoring completed refunds!). `BookingsManager.tsx` (line 340) uses this `refundableBalance` to validate refund amounts in UI.
  2. `src/app/admin/accounts/page.tsx` (lines 100–107) and `src/app/api/v1/admin/payments/route.ts` (lines 66–74): Fetch `bookings.payments` without `metadata`, `transaction_ref`, or `created_at`. `AccountsManager.tsx` (line 252) passes these truncated rows to `computeBookingPaymentSummary`, silently disabling duplicate-refund deduplication and `requiresReconciliation` checks on booking summaries.
  3. `src/app/api/v1/admin/payments/route.ts` (line 51, 77): Truncates `payments` and `bookings` to `take: 1000`, so `AccountsManager` KPI totals (`overallSummary` at line 205) become inaccurate once the platform exceeds 1,000 rows.
  4. `src/app/api/v1/admin/dashboard/revenue/route.ts` (lines 20–24, 58–86): Queries only `status: "successful"` (excluding `"captured"` manual/UTR rows and not deducting refunds) and injects hardcoded simulated fallback/static data for 7D/30D/12M charts.
  5. `src/components/admin/AccountsManager.tsx` (lines 572–577, 1123–1131): Renders `failed` refunds with a `-₹... REFUND CREDIT` amount cell and generic `"Failed"` badge (rather than `"Refund Failed"`), and `statusFilter === "failed"` includes both failed collections and failed refunds while `statusFilter === "refunded"` also includes failed refunds (`line 293: p.status === "refunded" || p.payment_method === "refund"`).

#### 2. Technical recommendation
- Enforce `computeBookingPaymentSummary` (using full payment fields and integer paise math) as the single calculation engine in `GET /api/v1/admin/bookings`, `GET /api/v1/admin/payments`, `admin/accounts/page.tsx`, and `dashboard/revenue/route.ts`.
- Compute admin executive KPIs via server-side SQL/Prisma aggregates instead of client-side `take: 1000` slicing.
- Distinguish `Refund Completed`, `Refund Pending`, and `Refund Failed` badges clearly in `AccountsManager.tsx` (matching `PaymentsLedgerClient.tsx` lines 600–607).

#### 3. Proposed business policy
- All customer, admin, and executive financial figures must reconcile 1:1 from the same authoritative ledger definition (`grossCaptured`, `completedRefunds`, `pendingRefunds`, `failedRefunds`, `netPaid`, `refundableBalance`, `outstandingBalance`, `requiresReconciliation`).

#### 4. Owner decision required
- Confirm whether `dashboard/revenue/route.ts` hardcoded simulated fallback numbers should be removed completely so charts reflect true database revenue (`₹0` when empty).

---

## Section 2: Resolution of the 7 Core Technical & Policy Questions

### Question 1: What must happen when Razorpay captures a second payment for an already-settled booking?

1. **Confirmed existing behaviour:**
   - In `POST /api/v1/payments/verify` (`src/app/api/v1/payments/verify/route.ts`, lines 165–211), if `otherSummary.outstandingBalance < Number(existingPayment.amount || 0) - 0.01`, the transaction marks `existingPayment` as `status: "failed"` (`duplicateBlockedReason: "booking_already_settled_by_another_payment"`), logs `DUPLICATE_ORDER_CAPTURE_BLOCKED`, and returns HTTP `409`.
   - In `POST /api/v1/payments/webhook` (`src/app/api/v1/payments/webhook/route.ts`, lines 287–330 & 427–432), if `outstandingBeforePaise < expectedAuthPaise`, the transaction marks `authPayment` as `status: "failed"` (`duplicateBlockedReason: "webhook_capture_blocked_booking_already_paid"`), logs `WEBHOOK_OVERPAYMENT_DUPLICATE_CAPTURE_BLOCKED`, and returns HTTP `409`.
   - Furthermore, if the second order was already marked `"failed"` (e.g., superseded by `create-order` lines 148–158 or closed after the first payment captured at `verify` line 267 / `webhook` line 380), `webhook/route.ts` lines 227–233 reject the capture with `409` without recording `razorpay_payment_id` or an audit log; meanwhile `verify/route.ts` line 224 omits `"failed"` from `notIn` and can overwrite `"failed"` to `"successful"`.
2. **Technical recommendation:**
   - Under the locked booking transaction, verify Razorpay signature, payment-to-order-to-booking linkage, and exact amount/currency.
   - If the booking already has `outstandingBeforePaise < capturedPaise` (settled by an earlier gateway, UTR, or manual payment) OR the local order row was previously marked `"failed"`/`superseded` before capture:
     - **Persist the payment as captured** (`status: "captured"` or `"successful"`, `transaction_ref: razorpay_payment_id`, preserving `orderId` in `metadata`) with `metadata.reconciliation_required = true` and `metadata.reconciliation_reason = "duplicate_capture_on_settled_booking"` (or `"capture_on_superseded_order"`).
     - **Do NOT alter booking status** if already `confirmed`/`active`/`completed` (and if `cancelled`, keep `cancelled` and flag `late_capture_on_cancelled_booking`).
     - **Do NOT trigger duplicate `notifyBookingConfirmed`** if the booking was already settled/confirmed.
     - **Create a high-priority `AuditLog`** (`DUPLICATE_CAPTURE_RECONCILIATION_REQUIRED`) and surface `requiresReconciliation = true` on the booking summary so finance/admin immediately sees the excess funds and can refund the specific `razorpay_payment_id`.
3. **Proposed business policy:**
   - A second captured payment on an already-settled booking is an **overpayment exception**, not a failed payment. Funds actually settled by Razorpay must be preserved in the ledger and reconciled/refunded to the customer rather than hidden.
4. **Owner decision required:**
   - Decide between:
     - **Option A (Recommended):** Preserve as captured + flag for reconciliation → admin reviews and triggers gateway refund to the duplicate `pay_...` via Admin Accounts/Bookings.
     - **Option B:** Preserve as captured + automatically invoke `createRazorpayRefund` for the excess payment (carries risk of API failure/retry complexity and requires legal/ops approval for automated refunds).
   - Decide whether customer receives an automatic notification explaining the duplicate capture and pending refund.

---

### Question 2: Should the system preserve it as captured and require reconciliation rather than incorrectly recording it as failed?

1. **Confirmed existing behaviour:**
   - Both `verify/route.ts` (line 180) and `webhook/route.ts` (line 301) currently record a duplicate captured Razorpay payment as `status: "failed"`.
   - `computeBookingPaymentSummary` (`src/server/payments/accounting.ts`, lines 107–111, 276–311) ignores `status === "failed"` non-refund rows, and `allocateRefundAcrossCapturedPayments` (line 403) only allocates refunds against `captured` / `successful` rows. Thus marking it `failed`:
     - Understates `grossCaptured`, `netPaid`, and `refundableBalance`.
     - Prevents an admin from refunding the second payment through `/api/v1/admin/bookings/[id]/refund`.
     - Fails to trigger `requiresReconciliation = true`.
     - Displays `"FAILED"` to the customer in `PaymentsLedgerClient.tsx` even though money left their bank account.
2. **Technical recommendation:**
   - **Yes — always preserve genuine Razorpay-captured payments as captured and require reconciliation; never record a gateway-captured payment as `failed`.**
   - Update `computeBookingPaymentSummary` (`accounting.ts`) to set `requiresReconciliation = true` (with a clear `reconciliationReasons` entry) whenever:
     - Any payment row has `metadata.reconciliation_required === true`, OR
     - `netPaid > totalRequired + 0.01` (for non-zero bookings), OR
     - A captured payment exists on a `cancelled` booking without a corresponding completed/pending refund covering it.
   - This keeps `grossCaptured`, `netPaid`, and `refundableBalance` mathematically truthful, clamps `outstandingBalance` at `0`, and allows `allocateRefundAcrossCapturedPayments` to target the duplicate `razorpay_payment_id` cleanly.
3. **Proposed business policy:**
   - Ledger statuses must represent gateway/bank truth (`failed` = no money settled; `captured`/`successful` = money settled). Any variance against the booking total is handled as a reconciliation/refund exception, never by falsifying payment status.
4. **Owner decision required:**
   - Confirm whether duplicate/overpayment captures should immediately increase `refundableBalance` (enabling standard admin refund via the UI) while locking new `create-order` attempts and showing an `"Overpayment — Reconciliation Required"` badge in Admin Accounts.

---

### Question 3: What response should be returned to Razorpay after a successfully recorded but exceptional event, considering webhook retry behaviour?

1. **Confirmed existing behaviour:**
   - In `src/app/api/v1/payments/webhook/route.ts`:
     - Returns `200` for `unmatched` `refund.processed` (lines 596–601, 856–861) and `unmatched` `refund.failed` (lines 979–984) after writing `AuditLog`, and `200` for `no_matching_payment_record` capture (lines 131–137, without `AuditLog`).
     - Returns **`409`** for `overpayment_blocked` (lines 427–432) and `reconciliation_conflict` (lines 898–904) **after** mutating DB / writing `AuditLog`.
     - Returns **`400`** for `exceeds_balance` (lines 917–920) **after** writing `AuditLog`, and **`400`/`409`** for capture on `cancelled` booking (lines 148–153, 235–241), capture on `failed` row (lines 227–233), and amount/currency/booking/payment mismatches (lines 170–181, 258–270, 863–886, 1062–1073, 1129–1134).
2. **Technical recommendation:**
   - Razorpay treats **2xx (`200`)** as final delivery acknowledgment and treats **non-2xx (`4xx` / `5xx`)** as delivery failure, triggering automated webhook retries over ~24 hours (and potential webhook auto-disablement on sustained non-2xx responses).
   - Apply the following strict HTTP response contract in `POST /api/v1/payments/webhook`:
     - **`400` / `401`:** Only when the request is unauthenticated or structurally invalid (`missing/invalid x-razorpay-signature`, malformed JSON, missing `event`/`payload`/required entity IDs).
     - **`500`:** Only on transient database/server errors (e.g., lock wait timeout, connection failure) where a Razorpay retry is genuinely needed to complete persistence.
     - **`200 OK`:** After any **valid, signature-verified exceptional event has been durably recorded** in the database (including duplicate captures preserved for reconciliation, captures on cancelled/superseded orders, unmatched payments/refunds, `exceeds_balance` external refunds, `reconciliation_conflict`, and permanent metadata mismatches logged to `AuditLog`). Return a structured JSON body such as `{ success: true, received: true, reconciliationRequired: true, reason: "..." }`.
   - Also make reconciliation audit logging idempotent by recording `x-razorpay-event-id` (if present) or `(event, entityId, status)` so even if Razorpay delivers a duplicate event concurrently, audit logs are not flooded.
3. **Proposed business policy:**
   - Acknowledge every authentic Razorpay webhook with `200 OK` once PrimeRides has durably persisted the event (either as normal settlement or as an audited reconciliation exception), ensuring Razorpay does not disable the webhook endpoint or trigger retry storms.
4. **Owner decision required:**
   - Confirm monitoring/alerting channel for `200 OK` reconciliation exceptions (e.g., Admin Accounts exception queue + internal email/ops alert) so acknowledged exceptions receive timely human action.

---

### Question 4: How should duplicate or unattributed refunds be handled?

1. **Confirmed existing behaviour:**
   - `src/server/payments/accounting.ts`:
     - `getDeduplicatedRefundDataset` (lines 125–248) deduplicates refund rows by `gw:<gatewayRefundId>` (metadata) else `tx:<transaction_ref>`, splitting active (`refunded`, `pending`) from `failed`. If two rows share the same dedupe key with amounts differing by `> 0.01`, it sets `hasConflictingDuplicate = true` and lists `conflictingRefundKeys`.
     - `computeBookingPaymentSummary` (lines 313–342) sets `requiresReconciliation = true` if `hasConflictingDuplicate` is true OR if `capturedForAttribution.length > 1` and any active refund has neither `original_payment_id` nor `original_payment_ref`/`originalPaymentRef` matching a captured payment.
     - `allocateRefundAcrossCapturedPayments` (lines 430–500) blocks new refund allocation (`ok: false, requiresReconciliation: true`) when `hasConflictingDuplicate` is true or when unattributed/over-allocated historical refunds exist across `> 1` captured payment; for a single captured payment (`captured.length === 1`), it safely attributes legacy unattributed refunds to that sole payment unless they exceed its amount.
   - `src/app/api/v1/payments/webhook/route.ts`:
     - Lines 636–666 match `existingRefund` by `refundId`, `internalRefundRef`, or pending refund matching `original_payment_ref` + `amountPaise`. Gap: pre-transaction `preExistingRefund` (lines 566–575) does not search `metadata.gatewayRefundId` if `transaction_ref` was not yet updated.
     - Lines 682–684 return `amount_mismatch` (`400`) if a matching pending refund row has a different amount than Razorpay's `refund.processed` webhook.
     - Lines 709–711 block on `summary.hasConflictingDuplicateRefunds` (`409`).
   - `prisma/schema.prisma` (line 359): Enforces `@unique` on `Payment.transaction_ref`, preventing identical `transaction_ref` duplicates, but cannot prevent two rows where one holds `internalRefundRef` (`rfnd_op_...`) and another holds `rfnd_...` with the same `metadata.gatewayRefundId`.
2. **Technical recommendation:**
   - **Idempotent duplicate delivery:** Always match existing refund rows by BOTH `transaction_ref` (`refundId` or `internalRefundRef`) AND `metadata.gatewayRefundId` inside the `FOR UPDATE` booking transaction. If already `"refunded"` with matching amount and `original_payment_ref`, return `200 { alreadyProcessed: true }`.
   - **Conflicting duplicate refunds:** Do not guess which amount is authoritative during automated accounting. Keep `hasConflictingDuplicateRefunds = true` and `requiresReconciliation = true`, block **new** refund initiations, and provide an audited admin reconciliation resolution path (or fetch authoritative refund from Razorpay `client.refunds.fetch(refundId)` during reconciliation).
   - **Unattributed refunds:**
     - Enforce at write time that every new refund row includes `original_payment_id` and `original_payment_ref`.
     - Retain `accounting.ts`'s deterministic single-captured-payment attribution (`captured.length === 1`), and retain the multi-captured-payment block (`requiresReconciliation = true`) until an admin attributes the historical refund to its original captured payment.
     - Fix `admin/bookings/route.ts` and `admin/accounts/page.tsx` / `admin/payments/route.ts` so all surfaces load `metadata` and `transaction_ref` and use `computeBookingPaymentSummary`.
3. **Proposed business policy:**
   - Identical duplicate refund events are silently deduplicated; conflicting or ambiguous refund records across multiple payments halt further automated refunds on that booking until Finance verifies the gateway/bank trail and attributes or corrects the record.
4. **Owner decision required:**
   - Approve building an Admin Accounts "Resolve Reconciliation / Attribute Refund" action (protected by `PAYMENTS_MANAGE` + mandatory `AuditLog` + evidence/gateway check) vs. resolving historical unattributed/conflicting rows strictly via DBA/engineering runbooks.

---

### Question 5: Should `summary.requiresReconciliation` block refund completion?

1. **Confirmed existing behaviour:**
   - **New refund initiation** (`POST /api/v1/admin/bookings/[id]/refund` line 149; `cancelBookingForCustomer` in `booking/index.ts` line 1058) calls `allocateRefundAcrossCapturedPayments`, which **blocks** whenever `hasConflictingDuplicate` is true OR unattributed/over-allocated refunds exist across multiple captured payments (`requiresReconciliation: true`).
   - **Webhook refund completion** (`POST /api/v1/payments/webhook` `refund.processed`, line 709) checks **only** `summary.hasConflictingDuplicateRefunds` (returning `409`), and does **not** check `summary.requiresReconciliation` for unattributed multi-source refunds—though line 732 returns `400` (`exceeds_balance`) if `reqRefundPaise > refundablePaise || reqRefundPaise > maxForCapturedPaise`.
   - **Phase 3 refund completion** (`refund/route.ts` lines 265–331; `booking/index.ts` lines 1177–1233) updates the reserved lock row without checking `requiresReconciliation`, because the Razorpay API call already executed in Phase 2.
2. **Technical recommendation:**
   - **Separate "Initiating a new refund" from "Recording/completing an already-executed gateway refund":**
     - **Initiating a new refund (`POST /admin/bookings/[id]/refund` or `cancelBookingForCustomer`):** **YES — `summary.requiresReconciliation` MUST block initiating any new refund**, including both conflicting duplicates and unattributed multi-payment refunds (and overpayment/duplicate-capture flags unless the admin is using the dedicated reconciliation-refund workflow).
     - **Completing/recording an already-executed gateway refund (`refund.processed` / `refund.failed` webhooks or Phase 3 after `createRazorpayRefund`):** **NO — `summary.requiresReconciliation` must NOT block recording the gateway's actual outcome!** If Razorpay has already processed a refund (`refund.processed`), rejecting or blocking completion leaves the local `tbl_payments` row stuck in `"pending"` (or missing an external dashboard refund), creating further ledger drift. Instead, record the refund state (updating the matching `pending` row or creating an audited external refund row), preserve `requiresReconciliation = true` if anomalies remain, log an escalation `AuditLog`, and return `200 OK` to Razorpay.
3. **Proposed business policy:**
   - Never prevent the ledger from recording a refund that Razorpay has already disbursed to a customer; block only *new* outgoing refund requests on bookings with unresolved reconciliation flags.
4. **Owner decision required:**
   - Confirm that `refund.processed` and Phase 3 reconciliation must always persist the real Razorpay refund state (while keeping `requiresReconciliation = true` if conflicts/excess exist) rather than rejecting with `400`/`409`.

---

### Question 6: What transaction locking and re-reading must be identical between the browser verification and webhook paths?

1. **Confirmed existing behaviour (exact comparison):**

| Step inside `$transaction` | `POST /api/v1/payments/webhook` (`payment.captured` / `order.paid`, `webhook/route.ts`) | `POST /api/v1/payments/verify` (`verify/route.ts`) | Gap / Risk in `verify/route.ts` |
|---|---|---|---|
| **1. Row lock on `tbl_bookings`** | Line 185: `await tx.$queryRaw\`SELECT id FROM tbl_bookings WHERE id = ... FOR UPDATE\`` (mandatory, fails closed). | Lines 158–160: wrapped in `if (typeof (tx as any).$queryRaw === "function")`. | Optional fallback violates financial-safety fail-closed rule. |
| **2. Re-read `Payment` row** | Line 189: `tx.payment.findUnique({ where: { id: candidatePayment.id } })`. | **Missing.** Uses pre-transaction `existingPayment` from line 95. | Reads stale `amount`, `status`, `metadata` (TOCTOU race). |
| **3. Re-read `Booking` row + `payments`** | Lines 190–193: `tx.booking.findUnique({ ..., include: { customer, car, payments } })`. | Partial: reads `tx.payment.findMany` (line 165), **never** re-reads `booking` (uses line 62). | Uses stale `booking.status`, `booking.deleted_at`, `booking.total_amount`. |
| **4. Re-check `booking.deleted_at` & `status === "cancelled"`** | Lines 196, 235–241: re-checks `!authBooking.deleted_at` and `authBooking.status === "cancelled"`. | **Missing inside tx.** Only checked pre-tx at lines 67, 75. | Concurrent cancellation before lock still captures payment! |
| **5. Re-verify order/payment linkage & `total_amount` > 0** | Lines 200–217, 244–252: verifies `booking_id`, `payment_method !== "refund"`, `orderId`/`paymentId` match, `total_amount > 0` in paise. | **Missing inside tx.** Uses pre-tx values; does not validate `total_amount > 0`. | Stale pre-tx reads could allow capture on mutated/zero total. |
| **6. Re-verify amount & currency in integer paise** | Lines 255–270: compares `toPaise(authPayment.amount)` and `currency` inside tx. | **Missing inside tx.** Checked pre-tx at lines 136–147 using `existingPayment`. | Stale `existingPayment.amount` if modified before lock. |
| **7. Re-check cross-booking `transaction_ref` conflict** | Lines 273–285: `tx.payment.findFirst({ booking_id: { not: authBooking.id }, ... })`. | **Missing inside tx.** Only checked pre-tx at lines 80–92. | Concurrent cross-booking replay race until `P2002`. |
| **8. Overpayment check** | Lines 288–293: integer paise (`outstandingBeforePaise < expectedAuthPaise`). | Lines 168–173: floating-point `otherSummary.outstandingBalance < Number(...) - 0.01`. | Float precision mismatch vs. webhook; both wrongly mark `failed`. |
| **9. Conditional claim `notIn` statuses** | Line 337: `notIn: ["successful", "captured", "refunded"]` + explicit early exit if `authPayment.status === "failed"` (line 227). | Line 224: `notIn: ["successful", "captured", "refunded"]` (no `"failed"` check!). | Can resurrect a superseded/`failed` order row to `"successful"`! |
| **10. Metadata merge safety** | Line 204, 344: `safeJsonObject(authPayment.metadata)`. | Line 182, 231: `...(existingPayment.metadata as object)` from pre-tx row. | Throws/corrupts if `metadata` is null/array, and loses concurrent updates. |
| **11. `payment_method` & booking confirm & audit** | Sets `paymentEntity?.method \|\| "razorpay_webhook"`; closes pending orders; transitions `pending` → `confirmed`; `BookingStatusHistory` + `AuditLog`. | Sets `gatewayCheck.method \|\| "online_gateway"`; closes pending orders; transitions `pending` → `confirmed`; `BookingStatusHistory` + `AuditLog`. | Minor `payment_method` label divergence (`razorpay_webhook` vs `online_gateway`). |

2. **Technical recommendation:**
   - Extract a single shared transactional domain function (e.g. `captureGatewayPaymentInTransaction`) invoked by **both** `verify/route.ts` and `webhook/route.ts` after cryptographic signature verification (and `payments.fetch` in `verify`), guaranteeing 100% identical:
     1. Fail-closed `SELECT id FROM tbl_bookings WHERE id = ? FOR UPDATE`.
     2. In-transaction re-read of `authPayment` and `authBooking` (with `payments`, `customer`, `car`).
     3. In-transaction validation of `!deleted_at`, `booking.status`, `total_amount > 0` in paise, `payment-booking` ownership, `orderId`/`paymentId` linkage, integer-paise amount & currency match, and cross-booking `transaction_ref` uniqueness.
     4. Identical handling of settled/cancelled/failed-order captures (preserve as captured + flag reconciliation — see Q1/Q2).
     5. Identical integer-paise math, `safeJsonObject` merge, conditional `updateMany` claim, stale pending order closure, `pending` → `confirmed` transition, `BookingStatusHistory`, `AuditLog`, and post-commit `notifyBookingConfirmed` trigger (only when `claim.count > 0` and booking wasn't already settled).
   - Note: Also apply the same mandatory `FOR UPDATE` + in-tx re-read + conditional `updateMany` pattern to Phase 3 of `admin/bookings/[id]/refund` and `cancelBookingForCustomer`.
3. **Proposed business policy:**
   - Whether confirmation arrives first from the customer's browser or from Razorpay's server-to-server webhook, the resulting financial state, booking status, audit trail, and customer notification must be identical and strictly idempotent.
4. **Owner decision required:**
   - Confirm desired behaviour if browser verification or webhook completes a capture inside the transaction at the exact moment the booking became `cancelled` (recommended: preserve payment as captured, keep booking `cancelled`, flag for reconciliation/refund; do **not** auto-reopen a cancelled booking because vehicle inventory may already have been released to another customer).

---

### Question 7: How should payment/refund states affect booking outstanding balance?

1. **Confirmed existing behaviour:**
   - Canonical calculation in `src/server/payments/accounting.ts` (`computeBookingPaymentSummary`, lines 250–385):
     - **Reduces `outstandingBalance`:** Only non-refund rows with `status in ("captured", "successful")` (`grossCaptured`), offset by completed refunds (`status === "refunded"`, `payment_method === "refund"`): `netPaid = Math.max(0, grossCaptured - completedRefunds)`, `outstandingBalance = Math.max(0, totalRequired - netPaid)`.
     - **Does NOT reduce `outstandingBalance`:** `pending` (open Razorpay orders/locks), `pending_verification` (unverified customer UPI UTRs), `authorized` (authorization holds), and `failed` non-refund rows.
     - **Pending refunds (`status: "pending"`, `payment_method: "refund"`):** Reduce `refundableBalance` (`grossCaptured - completedRefunds - pendingRefunds`) so concurrent refunds cannot over-allocate, but do **NOT** reduce `netPaid` or increase `outstandingBalance` until confirmed `"refunded"`.
     - **Failed refunds (`status: "failed"`, `payment_method: "refund"`):** Do **NOT** reduce `netPaid` or `refundableBalance` and do **NOT** affect `outstandingBalance`.
   - **Observed divergence:**
     - `GET /api/v1/admin/bookings` (`src/app/api/v1/admin/bookings/route.ts`, lines 111–119) counts **all** `payment_method === "refund"` rows (including `pending` and `failed`, without deduplication) in `totalRefunded` / `refundableBalance` and computes `isPaid` from `capturedAmount` (ignoring refunds!).
     - Returning a refundable security deposit via `/api/v1/admin/bookings/[id]/refund` on a `completed` booking reduces `netPaid` while `booking.total_amount` still includes `security_deposit`, causing `computeBookingPaymentSummary` to show a non-zero `outstandingBalance` equal to the returned deposit.
2. **Technical recommendation:**
   - Standardize every API and UI component (including `GET /api/v1/admin/bookings`) on `computeBookingPaymentSummary` using integer paise math (replacing `0.01` float tolerance).
   - Add refund purpose classification (`rental_refund` vs `security_deposit_return` vs `overpayment_refund` in `metadata` or `payment_method`) or booking-status-aware `outstandingBalance` rules:
     - `cancelled` bookings: `outstandingBalance = 0` (no collectible balance on a cancelled reservation; net balance tracking handled in cancellation/refund summary).
     - `security_deposit_return` (post-trip deposit return on `completed` bookings): reduces `refundableBalance` and `netRealized` cash retained by PrimeRides, **without** restoring rental `outstandingBalance` on the booking!
     - `overpayment_refund` (refunding a duplicate capture where `grossCaptured > totalRequired`): reduces `grossCaptured - completedRefunds` toward `totalRequired`, keeping `outstandingBalance = 0`.
     - `rental_refund` on an active/confirmed non-cancelled booking (e.g., partial goodwill/adjustment vs. full reversal): clarifies whether `outstandingBalance` should re-open or stay settled if waived.
3. **Proposed business policy:**
   - Only verified settled funds (`captured` / `successful`) reduce what a customer owes; pending gateway sessions, authorization holds, and unverified UPI UTRs never satisfy booking balance.
   - Returning a customer's refundable security deposit after trip completion must not make the customer's completed reservation appear to have an unpaid balance.
   - Cancelled reservations must not appear in customer or admin "unpaid balances / awaiting settlement" queues.
4. **Owner decision required:**
   - Confirm how **security deposit returns** should be recorded in the ledger (dedicated `refund_purpose: "security_deposit_return"` excluded from re-opening `outstandingBalance` on `completed` trips, vs. reducing `booking.total_amount`/deposit settlement separately).
   - Confirm whether an admin issuing a **partial goodwill/service refund** on a non-cancelled (`confirmed` / `active` / `completed`) booking should re-open `outstandingBalance` (current math) or keep the booking marked settled (`isPaid = true`).
   - Confirm whether **partial customer payments** (paying less than full `outstandingBalance` online or via UTR) are intentionally disallowed (current behaviour) or should be supported in future (e.g., 20% advance + 80% at handover).

---

## Section 3: Complete Proposed Payment & Refund State Transition Table

> Legend: **Current** = implemented today (with known gaps noted); **Proposed** = target hardened state machine.  
> Schema note: `tbl_payments.status` is `VarChar(50)` (`prisma/schema.prisma:363`), so status refinements require application + test updates (plus optional DB enum/check migration and a dedicated reconciliation/webhook-event table if approved).

### 3.1 Gateway Payment States (`gateway = "razorpay"`, `payment_method != "refund"`)

| Flow | From State | Event / Trigger | Guard / Invariants (Inside `FOR UPDATE` Tx) | To State | Side Effects (Booking / Audit / Notify) | Status in Code |
|---|---|---|---|---|---|---|
| **Order Lock** | *(none)* | `POST /api/v1/payments/create-order` | Booking exists, not deleted, not `cancelled` (proposed: not `completed`, `!requiresReconciliation`), `outstandingBalance > 0`, no active `<30s` lock, no matching `order_*` | `pending` (`metadata.creatingOrder: true`, `order_lock_*`) | Locks concurrent order creation on booking. | **Current** (`create-order/route.ts:201-217`) |
| **Order Lock Expire / Fail** | `pending` (`creatingOrder: true`) | Lock age `>= 30s` on next `create-order` OR Phase 2 Razorpay API error | Lock row `creatingOrder === true` | `failed` (or proposed: `expired` / `failed`) | Marks `failedReason` (`stale_order_lock_expired` / gateway err); allows immediate retry. | **Current** (`create-order/route.ts:108-127, 254-268`) |
| **Order Created** | `pending` (`creatingOrder: true`) | Phase 2 `createRazorpayOrder` succeeds | Re-check booking still eligible inside Phase 3 tx (proposed) | `pending` (`transaction_ref = order_...`, `creatingOrder: false`) | Stores `orderId`, `amountPaise`, `receipt`. If booking cancelled/paid during Phase 2, keep `orderId` and mark `superseded`/`cancelled` (proposed). | **Current** (Phase 3 lacks tx re-check, `create-order/route.ts:272-289`) |
| **Order Reused** | `pending` (`order_...`) | `POST /api/v1/payments/create-order` | Matches exact `remainingPaise` & `"INR"` | `pending` | Updates `metadata.lastReusedAt`. | **Current** (`create-order/route.ts:166-198`) |
| **Order Superseded** | `pending` (`order_...`) | New `create-order` with changed balance OR another payment settles booking to `0` | `status === "pending"` & not the newly settled/matched row | `failed` *(Current)* / **`superseded` *(Proposed)*** | Current uses `failed` (`supersededReason`). Proposed: distinct `superseded` (or keep `failed` + `supersededAt` but handle late capture!). | **Current** (`create-order/route.ts:144-159`, `verify:258`, `webhook:371`) |
| **Authorized Hold** | `pending` | `payment.authorized` webhook (if manual capture used) | Valid signature, amount/currency/order match | `authorized` | Held funds; does **not** reduce `outstandingBalance` or confirm booking. | **UI/Accounting ready; Webhook unhandled** (`accounting.ts:306`) |
| **Normal Capture** | `pending` (or `authorized`) | `POST /payments/verify` OR `payment.captured` / `order.paid` webhook | Booking not `cancelled`/deleted, `total_amount > 0`, amount/currency match in paise, no cross-booking ref conflict, `outstandingBeforePaise >= capturedPaise` | `successful` *(Current)* / **`captured` *(Proposed canonical)*** | `transaction_ref = pay_...`; closes other pending orders; `booking` `pending` → `confirmed`; `BookingStatusHistory`; `AuditLog`; `notifyBookingConfirmed` (once). | **Current** (`verify/route.ts` has tx re-read gaps; `webhook/route.ts` complete) |
| **Idempotent Capture Replay** | `successful` / `captured` / `refunded` | Duplicate `verify` or `payment.captured` / `order.paid` | Same `order_id` / `payment_id` on same booking | *(unchanged)* | Returns `200` `alreadyProcessed` / `"Payment already verified"`; zero duplicate audit/notification. | **Current** (`verify:121, 243`, `webhook:219, 355`) |
| **Duplicate / Overpayment Capture** | `pending` / `failed` (`superseded`) | `verify` or `payment.captured` / `order.paid` when `outstandingBeforePaise < capturedPaise` | Valid Razorpay capture, `booking` already settled by another payment | **`captured` (`reconciliation_required: true`) *(Proposed)*** *(Current wrongly sets `failed` or returns `409`!)* | Keep `transaction_ref = pay_...`; `AuditLog` `OVERPAYMENT_CAPTURED_RECONCILIATION_REQUIRED`; `requiresReconciliation = true`; **return `200` to webhook**. | **Proposed fix** (Current: `verify:180`, `webhook:227, 301`) |
| **Late Capture on Cancelled Booking** | `pending` / `superseded` | `verify` or `payment.captured` / `order.paid` when `booking.status === "cancelled"` | Valid Razorpay capture, `booking.status === "cancelled"` | **`captured` (`reconciliation_required: true`) *(Proposed)*** *(Current rejects `400` on webhook / misses check inside `verify` tx!)* | Keep booking `cancelled` (do not re-book released car); keep `pay_...`; `AuditLog` `LATE_CAPTURE_ON_CANCELLED_BOOKING`; **return `200` to webhook**; queue for refund. | **Proposed fix** (Current: `webhook:148, 235`, `verify` misses tx check) |
| **Unmatched Gateway Capture** | *(no local row)* | `payment.captured` / `order.paid` webhook with unknown `orderId` & `paymentId` | Valid Razorpay signature; no matching `Payment` row | *(Proposed: reconciliation record or unlinked captured entry + `AuditLog`)* | `AuditLog` `WEBHOOK_UNMATCHED_CAPTURE_FOR_RECONCILIATION`; **return `200` to webhook**. | **Proposed fix** (Current silently returns `200` with no audit at `webhook:131-137`) |
| **Gateway Payment Failed** | `pending` / `authorized` | `payment.failed` webhook | `status in ["pending", "authorized", "pending_verification"]` (`payment_method != "refund"`); never reverses `captured`/`successful`/`refunded` | `failed` | Records `failureReason`, `failureCode`, `failedAt` in `metadata`. | **Current** (`webhook/route.ts:460-523`) |

---

### 3.2 UTR / Manual / Offline Settlement States (`gateway in ["upi", "cash", "admin_pos", "offline"]`)

| Flow | From State | Event / Trigger | Guard / Invariants (Inside `FOR UPDATE` Tx) | To State | Side Effects (Booking / Audit / Balance) | Status in Code |
|---|---|---|---|---|---|---|
| **Curbside COD Scheduled** | *(no Payment row)* | `POST /api/v1/customer/payments` (`handover_cod`) | Customer owns booking, not `cancelled`/`completed`, `outstandingBalance > 0` | *(no Payment row; booking notes updated)* | Updates `booking.notes` / `admin_notes`; `AuditLog` `CUSTOMER_COD_SCHEDULED`. `outstandingBalance` unchanged. | **Current** (`customer/payments/route.ts:206-244`) |
| **Customer UPI UTR Submit** | *(none)* | `POST /api/v1/customer/payments` (`upi`) | Valid UTR (`6-64` alnum), no existing `pending_verification` on booking, globally unique `transaction_ref`, `outstandingBalance > 0` | `pending_verification` | `amount = remainingBalance`, `gateway = "upi"`; `AuditLog` `UPI_UTR_SUBMITTED`. Booking stays `pending`; `outstandingBalance` unchanged. | **Current** (`customer/payments/route.ts:246-312`) |
| **Admin Approves UPI UTR** | `pending_verification` | `POST /api/v1/admin/payments/[id]/verify` (`approve`) | `PAYMENTS_MANAGE`, `evidenceRef` (≥4 chars, ≠ UTR), `notes` (≥10 chars, ≠ UTR), booking not cancelled/deleted, `paymentAmount === remainingBalance` (±0.01) | `captured` | Transitions `booking` `pending` → `confirmed`; `BookingStatusHistory`; `AuditLog`. Proposed: also close open pending Razorpay orders. | **Current** (`admin/payments/[id]/verify/route.ts:129-263`) |
| **Admin Rejects UPI UTR** | `pending_verification` | `POST /api/v1/admin/payments/[id]/verify` (`reject`) | `PAYMENTS_MANAGE`, booking lock acquired, `status === "pending_verification"` | `failed` | Records `verification_notes` & admin metadata; `AuditLog` `ADMIN_UTR_PAYMENT_REJECTED`. Customer may re-submit UTR or pay online. | **Current** (`admin/payments/[id]/verify/route.ts:194-260`) |
| **Admin Manual Settlement** | *(none)* | `POST /api/v1/admin/payments/manual` | `PAYMENTS_MANAGE`, booking not `cancelled`/deleted, `0 < amount <= outstandingBalance`, unique `transaction_ref` | `captured` | `gateway in ["cash","upi","admin_pos"]`; transitions `pending` → `confirmed`; `AuditLog`. Proposed: close pending Razorpay orders if balance reaches `0`. | **Current** (`admin/payments/manual/route.ts:90-201`) |
| **Admin Handover Collection** | *(none)* | `PATCH /api/v1/admin/bookings/[id]/status` (`to: "active"`) | `BOOKINGS_MANAGE`, verified DL, trip odometer + fuel, `!isFullyPaid` → offline `paymentAmount === outstandingBalance`, unique `paymentRef` | `captured` (`collected_at_handover: true`) | Upserts `tbl_trips`, transitions `booking` → `active`, `BookingStatusHistory`, `AuditLog`. | **Current** (`admin/bookings/[id]/status/route.ts:158-372`) |
| **Admin Walk-in Initial Payment** | *(none)* | `POST /api/v1/admin/bookings` (`initialPayment`) | Currently lacks tx lock, duplicate-ref check, overpayment check | `captured` (`gateway: "offline"`) | Proposed: move inside locked tx with `amount <= total_amount`, `BookingStatusHistory`, `AuditLog`. | **Current (needs hardening)** (`admin/bookings/route.ts:285-314`) |

---

### 3.3 Refund States (`payment_method = "refund"`)

| Flow | From State | Event / Trigger | Guard / Invariants | To State | Side Effects (Ledger / Booking / Webhook HTTP) | Status in Code |
|---|---|---|---|---|---|---|
| **Refund Lock Reservation (Phase 1)** | *(none)* | `POST /admin/bookings/[id]/refund` OR `cancelBookingForCustomer` | Booking `FOR UPDATE`; `0 < refundAmount <= refundableBalance`; `!requiresReconciliation` (no conflicting duplicates / ambiguous multi-source refunds); **Proposed: filter to gateway-refundable rows vs manual offline refunds** | `pending` (`rfnd_op_...` or `rfnd_cust_...`) | Reserves `refundableBalance` immediately (`grossCaptured - completedRefunds - pendingRefunds`); stores `original_payment_id` & `original_payment_ref`. | **Current** (`refund/route.ts:90-213`, `booking/index.ts:904-1119`) |
| **Gateway Refund Immediate Processed (Phase 3)** | `pending` | `createRazorpayRefund` returns `status === "processed"` | **Proposed: `FOR UPDATE` on booking + conditional `status: "pending"`** (unless already `"refunded"` by webhook) | `refunded` (`transaction_ref = rfnd_...`) | Deducts from `netPaid`; if `cancelBooking` & no chunk failed, `booking.status = "cancelled"` + `tbl_cancellations` + `BookingStatusHistory` + `AuditLog`. | **Current (Phase 3 lacks lock)** (`refund/route.ts:265-416`, `booking/index.ts:1177-1278`) |
| **Gateway Refund Async Pending / Unknown (Phase 3)** | `pending` | `createRazorpayRefund` returns `pending` or unknown status | Same as above; unknown sets `needs_investigation: true` | `pending` (`transaction_ref = rfnd_...`) | Keeps `refundableBalance` reserved; `netPaid` unchanged until `refund.processed`. `tbl_cancellations.processed_at = null`. | **Current** (`razorpay.ts:345-366`, `refund/route.ts:300-358`) |
| **Gateway Refund API Failure (Phase 3)** | `pending` | `createRazorpayRefund` throws OR returns `failed` | Same as above; never reverses `"refunded"` | `failed` | Releases `refundableBalance`; does **not** cancel booking; returns `502` to caller; `AuditLog` `ADMIN_REFUND_FAILED`. | **Current** (`refund/route.ts:280-298, 418-428`) |
| **Webhook Refund Processed (Matched)** | `pending` (or `failed`) | `refund.processed` webhook | `FOR UPDATE` on booking; `authCaptured` matches `payment_id` & `currency`; `amount` matches pending row; **never block on `requiresReconciliation`** | `refunded` (`transaction_ref = rfnd_...`) | Updates `netPaid`; `AuditLog` `WEBHOOK_REFUND_PROCESSED`; returns **`200`**. If `amount_mismatch` or `exceeds_balance` on already-processed Razorpay refund: **record for reconciliation + return `200`** (proposed). | **Current** (`webhook/route.ts:604-781`; currently returns `400`/`409` on conflict/excess) |
| **Webhook Refund Processed (Dashboard / External)** | *(none)* | `refund.processed` webhook with no matching local lock row | `FOR UPDATE` on booking; `authCaptured` found by `payment_id`; **proposed: if `exceeds_balance` or `hasConflictingDuplicateRefunds`, persist + flag reconciliation + return `200`** | `refunded` (`source: "razorpay_dashboard_webhook"`) | Creates refund row + upserts `tbl_cancellations` + `AuditLog` `WEBHOOK_EXTERNAL_REFUND_RECONCILED`; returns **`200`**. | **Current** (`webhook/route.ts:783-842`) |
| **Webhook Refund Processed (Unmatched)** | *(none)* | `refund.processed` where `payment_id` not found in `tbl_payments` | Valid signature; no matching captured payment | *(no `Payment` row; logged to `AuditLog`)* | `AuditLog` `WEBHOOK_UNMATCHED_REFUND_FOR_RECONCILIATION`; returns **`200`**. | **Current** (`webhook/route.ts:577-602, 845-862`) |
| **Webhook Refund Failed** | `pending` | `refund.failed` webhook | `FOR UPDATE` on booking; **never reverses `"refunded"`** (`status: { notIn: ["refunded", "failed"] }`) | `failed` | Releases `refundableBalance`; `AuditLog` `WEBHOOK_REFUND_FAILED_ALERT` (`ATTENTION_REQUIRED_MANUAL_PAYOUT`); returns **`200`**. | **Current** (`webhook/route.ts:925-1081`) |
| **Idempotent Refund Replay** | `refunded` | Duplicate `refund.processed` or late `refund.failed` | Matches `refundId` or `gatewayRefundId` | `refunded` *(unchanged)* | Returns **`200`** (`alreadyProcessed` / `ignored: "already_refunded"`). | **Current** (`webhook/route.ts:685-699, 1013-1016, 1074-1080`) |
| **Manual / Offline Refund *(Proposed)*** | *(none)* | Admin refunds Cash/POS/UTR payment (or failed gateway refund manual NEFT payout) | `PAYMENTS_MANAGE` (or `BOOKINGS_MANAGE`), `FOR UPDATE`, `amount <= offlineCapturedAvailable`, payout ref required for `refunded` | `pending` (payout queued) → `refunded` (NEFT/cash ref recorded) | Avoids passing cash/UTR `transaction_ref` into Razorpay API! | **Proposed** (Currently breaks in `allocateRefundAcrossCapturedPayments`) |

---

## Section 4: Consolidated Owner Decision Checklist

All items below require explicit product/business owner sign-off before implementation (`PR-PAY-003+`):

1. **Duplicate / Overpayment Capture Policy (Q1, Q2):**
   - Approve preserving duplicate/overpayment captures as `captured` (or `successful`) with `reconciliation_required = true` (never `failed`), and choose **manual admin review + refund** (recommended) vs. **automatic gateway refund**.
   - Decide whether customer receives an immediate notification when a duplicate capture is flagged for refund.
2. **Late Capture on Cancelled Booking & Unmatched Webhook Captures (Q1, Q3, Q6):**
   - Confirm that a verified `payment.captured` / `order.paid` arriving on an already-`cancelled` booking keeps the booking `cancelled` (never auto-rebooks inventory), preserves the payment as captured + reconciliation-flagged, and returns `200 OK` to Razorpay.
   - Define the operational alerting destination (Admin Accounts alert + Finance email/Slack) for `200 OK` reconciliation exceptions (`WEBHOOK_UNMATCHED_*`, duplicate capture, conflict/exceeded refund).
3. **Conflicting / Unattributed Refunds & Reconciliation Resolution UX (Q4, Q5):**
   - Confirm that `refund.processed` webhooks for already-disbursed Razorpay refunds must always be recorded (and acknowledged `200 OK`) while keeping `requiresReconciliation = true` to block *new* refunds.
   - Decide whether to build an Admin UI reconciliation tool (`PAYMENTS_MANAGE`) to attribute legacy refunds / resolve conflicts vs. handling via controlled DBA/finance runbooks.
   - Confirm whether `requiresReconciliation = true` should also block vehicle handover (`active`).
4. **Offline / Cash / UTR Refunds & Cancellation Policy Tiers (Stage F):**
   - Decide how customer self-cancellations should behave when paid via Cash, POS, or UPI UTR (cancel + create `pending` manual refund payout request vs. block self-cancellation and route to support).
   - Confirm RBAC for `POST /api/v1/admin/bookings/[id]/refund` (`BOOKINGS_MANAGE` vs. `PAYMENTS_MANAGE` vs. both).
   - Confirm legal/business accuracy of the `<12h` partial-payment deposit-refund rule (`Math.min(netPaid, security_deposit)` in `src/server/booking/index.ts:993`).
5. **Security Deposit Return Accounting & Outstanding Balance (Q7):**
   - Approve separating `security_deposit_return` from `rental_refund` so returning a deposit after a `completed` trip does not re-open `outstandingBalance`.
   - Confirm whether partial goodwill refunds on non-cancelled bookings should re-open `outstandingBalance` or leave the booking marked settled.
   - Confirm whether `create-order` should block when a `pending_verification` UPI UTR exists (`409 Conflict`).
   - Confirm canonical captured status string (`"captured"` vs. `"successful"`) and confirm removal of hardcoded fallback revenue numbers in `dashboard/revenue/route.ts`.
6. **Booking Expiry & Notification Timing (Stage A, Stage B, Stage E):**
   - Confirm whether unpaid `pending` reservations should auto-expire after a timeout window, and confirm suppressing `notifyBookingConfirmed` until actual payment settlement.
   - Confirm allowed non-handover booking status transitions in `PATCH /api/v1/admin/bookings/[id]/status`.
