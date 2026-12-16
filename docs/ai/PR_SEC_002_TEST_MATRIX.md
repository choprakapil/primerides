# PrimeRides — PR-SEC-002 Test & Acceptance Matrix

**Document ID:** PR-SEC-002 (Test Matrix)  
**Mode:** PLANNING-ONLY (No tests modified or added during this assignment)  
**Workspace:** `/Users/apple/Downloads/Primerides/primerides-step2a` (`step2a/reconciled-payment-security` @ `4e8b4dd`)

---

## 1. Evidence Classification Policy

Per `qa-evidence/SKILL.md` and `.agents/rules/team-operating-rules.md`, every test in this matrix MUST be labeled by execution tier:
- **[UNIT-MOCK]:** Vitest with mocked Prisma / mocked Razorpay (fast logic & edge-case checks; **never** proves MySQL locks or FKs).
- **[PRISMA-LOCAL]:** Vitest against a real local MySQL database via Prisma (proves real FK constraints, `P2002`, SQL queries, `Decimal` math).
- **[MYSQL-CONC]:** Real MySQL InnoDB multi-connection concurrent transactions (`Promise.all` across independent DB connections proving `SELECT ... FOR UPDATE` serialization & deadlock safety).
- **[STAGING-RZP]:** Razorpay Test-Mode (`rzp_test_`) staging end-to-end roundtrip (real signature, real `payments.fetch`, real webhook delivery/retries, real refund API).
- **[BUILD-QA]:** `npm run check:all`, `npm run lint`, `npm run build`, `npm run test:layout`.

---

## 2. Comprehensive Test Matrix

### 2.1 Critical Integrity, FK & Sync Refund Failure Tests (`SLICE-01`)

| Test ID | Tier | Scenario | Setup | Action | Expected DB State | Expected API Result | Expected Audit Record | Expected Accounting Result |
|---|---|---|---|---|---|---|---|---|
| **T-C01-A** | `[PRISMA-LOCAL]` | Customer `verify` with `customer.id` absent from `tbl_admin_users` | `CustomerUser` `id=99001` (no `AdminUser` `99001`), pending booking + `order_*` | `POST /api/v1/payments/verify` with valid sig + mocked `payments.fetch` | `Payment.status = successful/captured`; `Booking.status = confirmed`; `AuditLog.actor_id = NULL` (no `P2003`) | `200 OK` | `PAYMENT_CAPTURED`, `actor_id: null`, `actor_type: "customer"`, `after_state.customerId: 99001` | `netPaid = total_amount`, `outstandingBalance = 0` |
| **T-C01-B** | `[PRISMA-LOCAL]` | Customer UPI UTR & COD submit with non-admin `customer.id` | `CustomerUser` `id=99002`, unpaid booking | `POST /api/v1/customer/payments` (`upi` then separate booking `handover_cod`) | UPI row `pending_verification`; COD updates booking notes; `AuditLog.actor_id = NULL` | `200 OK` | `UPI_UTR_SUBMITTED` / `CUSTOMER_COD_SCHEDULED`, `actor_id: null` | `outstandingBalance` unchanged |
| **T-C02-A** | `[UNIT-MOCK]` / `[PRISMA-LOCAL]` | Customer self-cancel when Razorpay synchronously returns `status: "failed"` | Confirmed Razorpay-paid booking | `DELETE /api/v1/bookings/[id]`; Razorpay refund mock returns `{ id: "rfnd_fail", status: "failed" }` | `Booking.status` stays `confirmed`; `Payment` refund row is `failed`; no `Cancellation` row created | `502` error (`success: false`) | `CUSTOMER_REFUND_FAILED`; no `"Refund processed"` history; no `notifyBookingCancelled` | `netPaid` & `refundableBalance` unchanged (failed refund ignored) |
| **T-C02-B** | `[UNIT-MOCK]` | Admin refund when Razorpay synchronously returns `status: "failed"` | Captured booking; `cancelBooking: true` | `POST /api/v1/admin/bookings/[id]/refund` with `{ status: "failed" }` mock | `Booking.status` NOT `cancelled`; refund row `failed` | `502` error | `ADMIN_REFUND_FAILED` (NOT `ADMIN_REFUND_PROCESSED`) | `refundableBalance` restored |

### 2.2 Accounting Invariants & Deposit Separation (`SLICE-02`)

| Test ID | Tier | Scenario | Setup | Action | Expected DB State | Expected API Result | Expected Audit Record | Expected Accounting Result |
|---|---|---|---|---|---|---|---|---|
| **T-ACC-01** | `[UNIT-MOCK]` | ₹0.01 underpayment boundary | `total_amount = 5000.00`, captured `4999.99` | `computeBookingPaymentSummary` | Read-only | N/A | N/A | `outstandingBalance = 0.01`, `isFullyPaid = false` |
| **T-ACC-02** | `[UNIT-MOCK]` | Duplicate capture (`D01`) preserved in ledger | `total_amount = 5000`, two captured payments `pay_1 (5000)` + `pay_2 (5000, reconciliation_required: true)` | `computeBookingPaymentSummary` | Read-only | N/A | N/A | `grossCaptured = 10000`, `netPaid = 10000`, `refundableBalance = 10000`, `outstandingBalance = 0`, `requiresReconciliation = true` |
| **T-ACC-03** | `[UNIT-MOCK]` | Security deposit return (`D06`) on completed trip | `completed` booking `total_amount = 10000` (`5000` rent + `5000` deposit), captured `10000`, `refunded` `5000` with `refund_purpose: "security_deposit_return"` | `computeBookingPaymentSummary` | Read-only | N/A | N/A | `refundableBalance = 5000`, **`outstandingBalance = 0`**, `completedDepositReturns = 5000` |
| **T-ACC-04** | `[UNIT-MOCK]` | Pending Finance payout (`D03`) & failed refund math | Captured `5000`, `pending` Finance payout `2000`, `failed` refund `1000` | `computeBookingPaymentSummary` | Read-only | N/A | N/A | `completedRefunds = 0`, `pendingRefunds = 2000`, `failedRefunds = 1000`, `netPaid = 5000`, `refundableBalance = 3000` |
| **T-ACC-05** | `[UNIT-MOCK]` | `verifyWebhookSignature` rejects `"placeholder"` secret in production | `NODE_ENV=production`, `RAZORPAY_WEBHOOK_SECRET="placeholder_secret"` | `verifyWebhookSignature(rawBody, validHmac)` | Read-only | Returns `false` | N/A | N/A |

### 2.3 Locking, Verify/Webhook Parity, Replay & Out-of-Order Events (`SLICE-03`)

| Test ID | Tier | Scenario | Setup | Action | Expected DB State | Expected API Result | Expected Audit Record | Expected Accounting Result |
|---|---|---|---|---|---|---|---|---|
| **T-LOCK-01** | `[UNIT-MOCK]` | Fail closed when `$queryRaw` lock unavailable on all routes | Mock tx omitting `$queryRaw` | Call `verify`, `webhook`, `create-order`, `admin/refund`, `admin/status`, `cancelBookingForCustomer` | Zero DB mutations | `500` error | Zero audit rows | Unchanged |
| **T-VER-01** | `[MYSQL-CONC]` | Concurrent browser `verify` vs `DELETE` cancellation race | Pending booking + `order_1`; Thread A calls `verify`, Thread B calls `cancelBookingForCustomer` simultaneously | Execute `Promise.all` on two real MySQL connections | Whichever acquires `FOR UPDATE` first commits (`confirmed` or `cancelled`); second sees fresh state (`D02` if cancelled after capture) | No corrupted `"successful"` on `"cancelled"` without reconciliation | Consistent `AuditLog` | `requiresReconciliation` set if captured after cancel |
| **T-VER-02** | `[MYSQL-CONC]` | Concurrent browser `verify` vs `webhook payment.captured` on same order | Pending booking + `order_1` | `Promise.all([verify, webhook])` on 2 real MySQL connections | Exactly 1 captures & transitions `pending -> confirmed`; 1 returns idempotent replay | Both `200 OK`; 1 `notifyBookingConfirmed` | Exactly 1 capture `AuditLog` | `grossCaptured = 1x`, `outstandingBalance = 0` |
| **T-WH-D01** | `[PRISMA-LOCAL]` | Webhook duplicate capture on settled booking (`D01`) | Booking settled by `pay_1`; second `order_2` captures `pay_2` | `POST /api/v1/payments/webhook` (`payment.captured`) | `pay_2` saved as **captured** with `reconciliation_required: true` (NOT `failed`) | **`200 OK`** (`reconciliationRequired: true`) | `DUPLICATE_CAPTURE_RECONCILIATION_REQUIRED` | `grossCaptured = pay_1 + pay_2`, `refundableBalance` includes `pay_2`, `requiresReconciliation = true` |
| **T-WH-D02** | `[PRISMA-LOCAL]` | Late webhook capture on `cancelled` booking (`D02`) | Booking `status = cancelled`, `order_1` was `pending`/`failed` | `POST /api/v1/payments/webhook` (`payment.captured`) | Booking **stays `cancelled`**; `pay_1` preserved as **captured** + `reconciliation_required: true` | **`200 OK`** (`reconciliationRequired: true`) | `LATE_CAPTURE_ON_CANCELLED_BOOKING` | `grossCaptured = pay_1`, `requiresReconciliation = true`, `outstandingBalance = 0` |
| **T-WH-REPLAY** | `[UNIT-MOCK]` | Webhook replay, `order.paid` mismatch, fractional paise & `pending_verification` guard | Valid raw-body HMAC | (a) Replay same `payment.captured`; (b) `order.paid` where `order.entity.id !== payment.order_id`; (c) `amount: 5000.5`; (d) `payment.failed` on `pending_verification` UPI row | (a) unchanged; (b) unchanged; (c) unchanged; (d) UPI row untouched | (a) `200 alreadyProcessed`; (b) `400`; (c) `400`; (d) `200` ignored | No duplicate capture audits | Unchanged |
| **T-WH-REF** | `[PRISMA-LOCAL]` | `refund.processed` syncs `tbl_cancellations`, ignores `requiresReconciliation` block, & preserves equal-amount pending `rfnd_A` | (a) Cancelled booking with `pending` `rfnd_A` & `cancellation.refund_amount=0`; (b) External `rfnd_ext` same amount on `pay_1` | `POST /api/v1/payments/webhook` (`refund.processed`) | (a) `rfnd_A` → `refunded` & `tbl_cancellations.refund_amount` updated; (b) `rfnd_A` NOT overwritten by `rfnd_ext` | `200 OK` | `WEBHOOK_REFUND_PROCESSED` / `WEBHOOK_EXTERNAL_REFUND_RECONCILED` | Accurate `completedRefunds` |
| **T-ORD-01** | `[MYSQL-CONC]` | `create-order` Phase 3 race vs expired lock & prod `isMock` guard | Slow Phase 2 (>30s) expired by concurrent request; `NODE_ENV=production` with `isMock: true` row | Execute concurrent `create-order` | Expired lock row not resurrected to `pending`; prod does not reuse `isMock` | `409` on stale lock; new real order in prod | Lock metadata preserved | `outstandingBalance` unchanged |
| **T-REF-RACE** | `[MYSQL-CONC]` | Admin refund Phase 3 vs concurrent `refund.failed` webhook | Phase 2 returns `pending`, `refund.failed` webhook arrives before Phase 3 commits | Interleave webhook between Phase 2 and Phase 3 | `status` stays `"failed"`, `booking.status` NOT `cancelled`, error metadata preserved | `502` | `WEBHOOK_REFUND_FAILED_ALERT` + `ADMIN_REFUND_FAILED` | `refundableBalance` restored |
| **T-COUPON** | `[PRISMA-LOCAL]` | `PATCH /api/v1/bookings/[id]` coupon with open pending order | `pending` booking with `pending` `order_old` for ₹10,000 | `PATCH` valid coupon | GST recalculated via `calculateGst`, `PriceSnapshot` updated, `order_old` marked `failed` | `200 OK` | Coupon updated | `outstandingBalance` reflects GST-inclusive new total |

### 2.4 Authorization, Handover Gate, Lifecycle & Cron Tests (`SLICE-04`)

| Test ID | Tier | Scenario | Setup | Action | Expected DB State | Expected API Result | Expected Audit Record | Expected Accounting Result |
|---|---|---|---|---|---|---|---|---|
| **T-RBAC-01** | `[UNIT-MOCK]` | Admin with `bookings.manage` only (no `payments.manage`) calls `/refund` (`D04`) | Admin `{ permissions: ["bookings.manage"] }` | `POST /api/v1/admin/bookings/[id]/refund` | Unchanged | `403 Forbidden` | None (or unauthorized attempt log) | Unchanged |
| **T-HAND-01** | `[PRISMA-LOCAL]` | Handover blocked when `requiresReconciliation === true` (`D05`) | Confirmed, paid booking with duplicate capture or conflicting refund | `PATCH /api/v1/admin/bookings/[id]/status` (`status: "active"`) | Booking stays `confirmed`; no `Trip` created | `400` / `409` handover blocked | None | `requiresReconciliation === true` |
| **T-HAND-02** | `[UNIT-MOCK]` | Handover blocked on `customer_id: null` or `total_amount <= 0` (`H06`) | Booking `customer_id: null` or `total_amount: 0` | `PATCH .../status` (`active`) | Unchanged | `400` blocked | None | Unchanged |
| **T-STAT-01** | `[UNIT-MOCK]` | Terminal booking reactivation blocked (`H06`) | `cancelled` or `completed` booking | `PATCH .../status` (`confirmed` / `active` / `pending`) | Unchanged | `400` / `409` invalid transition | None | Unchanged |
| **T-CRON-01** | `[UNIT-MOCK]` | `expire-pending` fails closed without `CRON_SECRET` & respects `pending_verification` | `CRON_SECRET` unset; stale booking with `pending_verification` UTR | `POST /api/v1/cron/expire-pending` | Unchanged | `401 Unauthorized` when unset; skips UTR-pending bookings when authorized | No erroneous expiry | Unchanged |

### 2.5 Offline Payouts, Reconciliation & Reporting Tests (`SLICE-05` & `SLICE-06`)

| Test ID | Tier | Scenario | Setup | Action | Expected DB State | Expected API Result | Expected Audit Record | Expected Accounting Result |
|---|---|---|---|---|---|---|---|---|
| **T-OFF-01** | `[PRISMA-LOCAL]` | Offline (`cash` / `card_pos` / `upi`) refund creates pending Finance payout (`C03`/`D03`) | Booking paid ₹5,000 via `CASH-01` | Admin refunds (`PAYMENTS_MANAGE`) & cancels; Razorpay client spy | `Payment` refund row `status: "pending"`, `refund_channel: "finance_offline_payout"`; Razorpay API **never called** | `200 OK` pending payout | `FINANCE_PAYOUT_REQUESTED` | `netPaid = 5000`, `refundableBalance = 0`, `pendingRefunds = 5000` |
| **T-OFF-02** | `[PRISMA-LOCAL]` | Finance completes pending payout with proof | Pending Finance payout from `T-OFF-01` | `POST /api/v1/admin/payments/payouts/[id]/complete` with valid proof & ref | Refund row → `status: "refunded"`, `tbl_cancellations.refund_amount = 5000` | `200 OK` | `FINANCE_PAYOUT_COMPLETED` | `netPaid = 0`, `completedRefunds = 5000`, `pendingRefunds = 0` |
| **T-REC-01** | `[PRISMA-LOCAL]` | Reconciliation resolution (`D05`) & webhook non-clearing | Booking flagged `requiresReconciliation = true`; incoming `refund.speed_changed` arrives | Webhook arrives → still blocked; then `PAYMENTS_MANAGE` admin resolves with evidence | Webhook leaves flag set; admin resolution sets `reconciliation_resolved_at` & unblocks handover | `200 OK` | `ADMIN_RECONCILIATION_RESOLVED` | `requiresReconciliation = false` |
| **T-REP-01** | `[PRISMA-LOCAL]` | Ledger parity across `admin/bookings`, `admin/payments`, `dashboard/revenue` | Booking with `captured` cash + `failed` refund + `completed` deposit return | Call all 3 GET endpoints | Read-only | Identical `netPaid`, `refundableBalance`, no fake floor revenue, `403` for non-`PAYMENTS_VIEW` | N/A | 100% mathematical parity |

### 2.6 Build, Lint, Layout & Staging Verification

| Test ID | Tier | Command / Procedure | Acceptance Criteria |
|---|---|---|---|
| **T-QA-BUILD** | `[BUILD-QA]` | `npm test && npm run check:all && npm run lint && npm run build` | All commands exit `0`; zero TS/ESLint/build errors; warning count tracked without silent suppression |
| **T-QA-LAYOUT** | `[BUILD-QA]` | `npm run test:layout` | All 28 checks reconciled or updated cleanly with UI design team review; exit `0` |
| **T-STG-RZP** | `[STAGING-RZP]` | Razorpay Test-Mode (`rzp_test_`) staging suite | Checkout order → browser callback → webhook `payment.captured` + retry → `payment.failed` → partial & full `refund.processed` + retry → `refund.failed` → duplicate capture (`D01`) → late cancel capture (`D02`) all verified with logs |

---

## 3. Per-Slice Measurable Acceptance Criteria

- **SLICE-01 Complete When:** `T-C01-A`, `T-C01-B` pass on real MySQL; `T-C02-A`, `T-C02-B` pass; `npm test` & `check:all` pass; independent diff review = `APPROVE`.
- **SLICE-02 Complete When:** `T-ACC-01..05` pass; zero float `- 0.01` comparisons remain in `accounting.ts`; `npm test` & `check:all` pass; independent review = `APPROVE`.
- **SLICE-03 Complete When:** `T-LOCK-01`, `T-VER-01..02`, `T-WH-*`, `T-ORD-01`, `T-REF-RACE`, `T-COUPON` pass across mocked AND `[MYSQL-CONC]` real MySQL suites; zero `typeof $queryRaw` fallbacks remain; independent review = `APPROVE`.
- **SLICE-04 Complete When:** `T-RBAC-01`, `T-HAND-01..02`, `T-STAT-01`, `T-CRON-01` pass; independent review = `APPROVE`.
- **SLICE-05 Complete When:** `T-OFF-01..02`, `T-REC-01` pass; `createRazorpayRefund` unreachable for offline payments; independent review = `APPROVE`.
- **SLICE-06 Complete When:** `T-REP-01`, `T-QA-BUILD`, `T-QA-LAYOUT` pass; browser checks confirm Admin Accounts & Customer Payments parity; independent review = `APPROVE`.
