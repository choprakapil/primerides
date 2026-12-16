# PrimeRides — PR-SEC-002 Final Test & Evidence Plan *(Reconciled `2026-12-06`)*

**Document ID:** `PR-SEC-002-FINAL-TESTS`  
**Supersedes:** [PR_SEC_002_TEST_MATRIX.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/PR_SEC_002_TEST_MATRIX.md) *(Reconciled against `2026-12-04` Decisions `Q1=1A, Q9=9A, Q10=Admin-select, Q12=12B, Q14=14A, Q15=15B, Q23=Option B` & Audit Closure gaps `GAP-DB-08`, `GAP-DB-12`, `GAP-ACC-08`, `GAP-ADV-006`)*  
**Workspace:** `/Users/apple/Downloads/Primerides/primerides-step2a` (`step2a/reconciled-payment-security` @ `4e8b4dd`)

> **Important Evidence Honesty Notice:** Every `T-*` and `T-NEW-*` test ID below is **currently `MISSING` (planned, not yet implemented in `__tests__/`)**, verified via `grep` across `__tests__/`. Zero `T-*` cases may be reported as passing until actually implemented and executed against their required tier.

---

## 1. Evidence Classification Policy & Verified Existing Test Inventory (`GAP-QA-01`, `GAP-QA-02`)

- **`[UNIT-MOCK]`:** Vitest with `vi.mock` (logic/branching only; never proves InnoDB locks, FKs, `P2002`, or `Decimal`).
- **`[PRISMA-LOCAL]`:** Vitest against local MySQL InnoDB via `vitest.config.ts` (`DATABASE_URL`).
- **`[MYSQL-CONC]`:** Dual-connection concurrent MySQL InnoDB barrier test (`Promise.all` across independent DB connections).
- **`[STAGING-RZP]`:** Live `rzp_test_` Razorpay staging roundtrip.
- **`[BUILD-QA]` / `[BROWSER-E2E]`:** `npm test`, `npm run check:all`, `npm run lint` (+ payment-file `--max-warnings 0`), `npm run build`, `npm run test:layout`, Playwright UI DOM checks.

### Audit of Pre-Existing Payment/Booking Tests Currently in `__tests__/`
- **`[UNIT-MOCK]` (5 files):** `__tests__/payments.test.ts`, `__tests__/step2d-payment-lifecycle.test.ts`, `__tests__/step2e-payment-workflow.test.ts`, `__tests__/step2f-payment-audit.test.ts`, `__tests__/step2f1-webhook-hardening.test.ts`.
- **`[PRISMA-LOCAL]` (8 files, sequential or booking pool):** `__tests__/razorpay-refund-webhook.test.ts`, `__tests__/ledger-refund-reconciliation.test.ts` (T1/2/5 local DB, T3/4 JS arrays), `__tests__/admin-gateway-refund.test.ts`, `__tests__/refunds.test.ts`, `__tests__/admin-walkin-booking.test.ts`, `__tests__/booking-extension.test.ts`, `__tests__/pending-expiry.test.ts` *(skips if seed car absent)*, `__tests__/concurrency.test.ts` *(booking creation only; **0 payment concurrency tests**; **Test 3 has `0` `expect()` assertions**; skips silently if `fleet_count: 1` car absent)*.
- **Latest Observed Command Runs (`2026-12-03` / `2026-12-04`):** `npm test` = `43` files / `278` passed (`0` failed); `npm run check:all` = exit `0`; `npm run lint` = exit `0` (`0` errors, `777` warnings); `npm run test:layout` = **FAILED** (exit `1`, `13` passed / `15` failed); `npm run build` = **`NOT RUN`**; payment `[MYSQL-CONC]` = **`0` tests**; `T-STG-RZP` = **`NOT RUN`**.

---

## 2. Planned Acceptance Test Matrix *(All `T-*` & `T-NEW-*` Cases Currently `MISSING`)*

### 2.1 SLICE-01 — Audit FK (`C01`), Sync/Mixed Failure + `Q23 Option B` (`C02`), Early `C03` Guard (`GAP-SEC-001`)

| Test ID | Tier | Exists? | Scenario & Measurable Pass Criteria |
|---|---|---|---|
| **T-C01-A** | `[PRISMA-LOCAL]` | `MISSING` | Non-admin `CustomerUser` (`id=99001`, absent from `tbl_admin_users`) calls `POST /api/v1/payments/verify` (happy capture + `verify:191` duplicate log): commits (`200`), zero `P2003`, `AuditLog.actor_id = null`, `actor_type = "customer"`, `after_state.customerId = 99001`. |
| **T-C01-B** | `[PRISMA-LOCAL]` | `MISSING` | Non-admin `CustomerUser` (`id=99002`) calls `POST /api/v1/customer/payments` (`upi` + `handover_cod`): commits (`200`), zero `P2003`, `AuditLog.actor_id = null`, `after_state.customerId = 99002`. |
| **T-C02-A** | `[PRISMA-LOCAL]` | `MISSING` | Single-chunk sync `mappedStatus: "failed"` in `cancelBookingForCustomer`: booking stays `confirmed`, refund row `"failed"` (`failed_at`, no `initiated_at`), zero `Cancellation`, `CUSTOMER_REFUND_FAILED` (`actor_id: null`), zero cancel email. |
| **T-C02-B** | `[PRISMA-LOCAL]` | `MISSING` | Single-chunk sync `mappedStatus: "failed"` in `admin/bookings/[id]/refund` (`cancelBooking: true` & `false`): returns `502`, booking uncancelled, refund row `"failed"`, `ADMIN_REFUND_FAILED`, zero `"processed"` history. |
| **T-NEW-C02-PARTIAL** | `[PRISMA-LOCAL]` | `MISSING` *(Updated for `Q23 Option B`)* | Multi-chunk cancel refund (`pay_A ₹3000` -> `refunded`/`pending`, `pay_B ₹2000` -> sync `failed`/throw) in both `admin/refund` & `cancelBookingForCustomer`: booking transitions to **`cancelled`**, vehicle inventory released, `pay_A` preserved, `pay_B` `"failed"` + **Finance recovery task queued** for `₹2000`, `tbl_cancellations.refund_amount = committedRefundedSum` (`processed_at = null`), `requiresReconciliation = true`, repeat `DELETE` / duplicate refund on `pay_A` blocked (`409`), customer notified of exact partial status (zero `"₹5,000 refunded"` false claim). |
| **T-NEW-C03-GUARD** | `[UNIT-MOCK]` + `[PRISMA-LOCAL]` | `MISSING` | Offline refs (`CASH-*`, `UTR*`, `WALKIN-*`) under `NODE_ENV=test` never invoke `createRazorpayRefund` (`0` spy calls, zero `rfnd_sim_` created) and fail closed cleanly (`409` pre-`SLICE-05`, `finance_offline_payout` in `SLICE-05`). |

### 2.2 SLICE-02 — Integer Paise, Dual Status (`Q16`), Deposit (`D06`) vs Goodwill (`Q12=12B`), `requiresReconciliation`

| Test ID | Tier | Exists? | Scenario & Measurable Pass Criteria |
|---|---|---|---|
| **T-ACC-01** | `[UNIT-MOCK]` | `MISSING` | `toPaise(1.005) === 101`; `4999.99` on `5000.00` -> `outstandingBalance = 0.01`, `isFullyPaid = false`; `createRazorpayOrder(<=0 \| float)` throws; `failedResult` suppresses dedupe key present in `refunded`; `admin/payments/12abc/verify -> 400`. |
| **T-ACC-02** | `[UNIT-MOCK]` | `MISSING` | Duplicate capture (`D01`), `netPaid > totalRequired`, & sole/multi excess refund -> `requiresReconciliation = true`; `Q16 Opt C` preserves `metadata.gateway_status` alongside canonical `"captured"` (reading legacy `"successful"`); `allocateRefundAcrossCapturedPayments` respects `Admin-select` (`Q10`) & blocks standard alloc when reconciled. |
| **T-ACC-03** | `[UNIT-MOCK]` + `[PRISMA-LOCAL]` | `MISSING` | `D06`: `completed` booking (`5000` rent + `5000` deposit), `"refunded"` / `"pending"` `security_deposit_return` -> `outstandingBalance === 0`, `isFullyPaid === true`, `completedDepositReturns = 5000`; rejects deposit return on non-`completed` booking or `> security_deposit`. |
| **T-NEW-C12B-GOODWILL** | `[UNIT-MOCK]` + `[PRISMA-LOCAL]` | `MISSING` *(Added for `GAP-ACC-08` / `Q12=12B`)* | Partial goodwill refund (`Q12 = 12B`, `cancelBooking: false`) treated as rental reduction: decreases `netPaid`, reopens `outstandingBalance > 0`, flips `isFullyPaid = false`, blocks pre-handover activation (unless paid/adjusted per owner policy), and appears cleanly in `AccountsManager` & `Q22` reports. |
| **T-ACC-04** | `[UNIT-MOCK]` | `MISSING` | Captured `5000`, `pending` Finance payout `2000`, `failed` refund `1000` -> `completedRefunds = 0`, `pendingRefunds = 2000`, `failedRefunds = 1000`, `netPaid = 5000`, `refundableBalance = 3000`. |
| **T-ACC-05** | `[UNIT-MOCK]` | `MISSING` | `verifyWebhookSignature` returns `false` in `NODE_ENV=production` for `"placeholder_secret"`, `"PLACEHOLDER"`, `""`, whitespace. |

### 2.3 SLICE-03 — MySQL Concurrency (`[MYSQL-CONC]`), `settlement.ts`, `Q1` 120s Lock, `Q14/Q15`, Timeouts & Webhooks

| Test ID | Tier | Exists? | Scenario & Measurable Pass Criteria |
|---|---|---|---|
| **T-LOCK-01** | `[UNIT-MOCK]` | `MISSING` | Missing `$queryRaw` fails closed (`500`, `0` writes) across all 13 locked routes/services + 5 webhook handlers. |
| **T-NEW-DB-TIMEOUT** | `[UNIT-MOCK]` + `[MYSQL-CONC]` | `MISSING` *(Added for `GAP-DB-08`)* | Verify all payment/booking/cron `$transaction` calls supply `{ maxWait: 10000, timeout: 15000 }` and survive >2.5s real InnoDB `FOR UPDATE` queue without `P2028`. |
| **T-VER-01** | `[MYSQL-CONC]` | `MISSING` | Dual-conn race `verify` vs `DELETE /bookings/[id]` testing both commit orders (capture wins -> cancel refunds; cancel wins -> capture preserved under `D02` + `Q1=1A`, booking stays `cancelled`, `0` confirm email). |
| **T-VER-02** | `[MYSQL-CONC]` | `MISSING` | Dual-conn race `verify` + webhook `payment.captured`: both `200`, `1` capture mutation, `1` `AuditLog`, `1` `notifyBookingConfirmed`. |
| **T-NEW-VER-PARITY** | `[PRISMA-LOCAL]` | `MISSING` | Browser `verify` tests `D01` duplicate/superseded `"failed"` order (`200`, `Q1=1A` ack), `D02` `cancelled`/`expired` (`200 { reconciliationRequired: true }`, `0` confirm email), `total_amount <= 0` (`400`), `P2002` conflict (`409`), malformed JSON `safeJsonObject`. |
| **T-WH-D01** / **T-WH-D02** | `[PRISMA-LOCAL]` | `MISSING` | Webhooks on settled / superseded `"failed"` order (`D01`, `GAP-ADV-002`) & `cancelled`/`expired` booking (`D02`, `GAP-DB-10`) return `200 OK`, keep booking `cancelled`/`expired`, set `reconciliation_required`, notify per `Q1`/`Q2`, `0` confirm email. |
| **T-WH-REPLAY** | `[PRISMA-LOCAL]` | `MISSING` | Replay `x-razorpay-event-id` dedupes `AuditLog`; `order.paid` ID mismatch `400`; fractional paise `400`; `payment.failed` ignores `pending_verification`/offline; unmatched capture logs `AuditLog` + `200`. |
| **T-WH-REF** / **T-NEW-WH-EXC** | `[PRISMA-LOCAL]` | `MISSING` | `refund.processed` ignores `requiresReconciliation` block, updates `tbl_cancellations`, never hijacks pending `rfnd_A` with `gatewayRefundId`, reconciles out-of-order `failed->refunded`, persists excess/conflict + `200 OK`; `refund.failed` & `speed_changed` match `gatewayRefundId`/`internalRefundRef`. |
| **T-ORD-01** | `[MYSQL-CONC]` | `MISSING` | Concurrent `create-order`, >30s stale lock expiry Phase 3 `409` preserving `order.id`, prod `isMock` guard, rejects `expired`/`completed`/`requiresReconciliation`/`Q11` partial amount. |
| **T-NEW-Q1-LOCK** | `[PRISMA-LOCAL]` | `MISSING` *(Added for `Q1=1A` + 120s lock)* | New attempt locked `~120s` (`409 attempt_locked`); `GET /api/v1/payments/order-status` returns `Success` / `Failed — Pay Again` / `Still processing`; unlocking after 120s allows retry while late webhook capture on `order_1` after `order_2` capture preserves both (`D01`) and fires immediate `1A` ack + `Q2` ops alert. |
| **T-NEW-UTR-14A-15B** | `[PRISMA-LOCAL]` | `MISSING` *(Added for `Q14=14A`, `Q15=15B`, `Q11`)* | `Q14=14A`: `create-order` returns `409` while UTR `pending_verification`; customer Withdraw & admin Reject unblock next `create-order`. `Q15=15B`: admin UTR verify **rejects `< remainingBalance` (`400`) & `> remainingBalance` (`400`)**, approving **only exact integer-paise match** (`paymentPaise === outstandingPaise`); `Q11` blocks partial online checkout. |
| **T-REF-RACE** | `[MYSQL-CONC]` | `MISSING` | Both `admin/refund` & `cancelBookingForCustomer` Phase 3 racing `refund.failed`/`refund.processed` webhook; checks `gw.amount === chunkPaise`, recomputes `tbl_cancellations`. |
| **T-COUPON** | `[MYSQL-CONC]` | `MISSING` | `PATCH /bookings/[id]` GST+chauffeur+`used_count`+pending order closure+paid guard racing `verify`/`create-order`. |
| **T-NEW-BOOK-LOCK** | `[MYSQL-CONC]` | `MISSING` *(Updated for `GAP-DB-12`)* | Dual-conn: different cars sharing `per_user_limit=1` coupon (`GAP-DB-02`), new FY first bookings on `tbl_invoice_sequences` (`GAP-DB-01`), `extendBookingSafe` (`tbl_cars -> tbl_bookings`, `actor_type === "admin"` `GAP-DB-12` assertion). |
| **T-NEW-MANUAL-ORDER** / **T-NEW-NOTIF** | `[PRISMA-LOCAL]` | `MISSING` | `manual`/`admin/verify` closes open `order_*`; `createBookingSafe` sends pending notice only (`0` confirmed) & `1` `notifyBookingConfirmed` on settlement (`Q18`). |

### 2.4 SLICE-04 — RBAC (`Q5`/`Q8`), Handover (`D05`/`Q19`), Cars/Audit Hardening, Walk-In & Cron (`Q17`)

| Test ID | Tier | Exists? | Scenario & Measurable Pass Criteria |
|---|---|---|---|
| **T-RBAC-01** / **T-NEW-Q5-Q8-RBAC** | `[PRISMA-LOCAL]` | `MISSING` | Enforce `PAYMENTS_MANAGE` on `/refund` (`D04`), RBAC on `GET /admin/audit` (`GAP-ADV-006`) & `/dashboard/revenue`, dry-cancel RBAC (`GAP-ADV-004`), plus custom **`Q5` (`RECONCILIATION_*`)** & **`Q8` (`PAYOUTS_MANAGE`, `PAYOUTS_APPROVE`)** role denials (`403`). |
| **T-NEW-CARS-PLAN** | `[PRISMA-LOCAL]` | `MISSING` *(Added for `GAP-ADV-006` Part 2)* | `PUT /api/v1/admin/cars/[id]` updating rental plans when `Bookings`/`PriceSnapshots` reference existing `RentalPlan` IDs commits cleanly without `deleteMany` FK `1451` error or orphaned references. |
| **T-HAND-01** / **T-HAND-02** | `[PRISMA-LOCAL]` + `[MYSQL-CONC]` | `MISSING` | `PATCH .../status` handover (`startOdometer`, `startFuelLevel`, Bearer `getCurrentAdmin(req)`) blocked on `requiresReconciliation` (`D05`), `customer_id: null`, unverified in-tx DL, `total_amount <= 0`, `₹0.01` underpayment, & closes open `order_*` on cash collect. |
| **T-STAT-01** / **T-NEW-Q19-AVAIL** | `[PRISMA-LOCAL]` + `[MYSQL-CONC]` | `MISSING` | Blocks terminal reopenings & `expired -> active`, enforces `end_odometer >= start_odometer` + `tbl_trips.completed_at`, enforces mandatory **Audit Reason** & **Vehicle Availability check (`tbl_cars -> tbl_bookings`, `Q19`)** racing concurrent booking (`0` overbooking/deadlock). |
| **T-NEW-WALKIN** / **T-NEW-DELACCT** | `[PRISMA-LOCAL]` | `MISSING` | Atomic walk-in `POST /admin/bookings` (`400` overpay, `409` duplicate ref rollback `0` orphans, `400` unverified active, `manuallyVerified` flag); `delete-account` `409` on active/reconciliation/pending refund. |
| **T-CRON-01** / **T-NEW-Q17-TTL** | `[PRISMA-LOCAL]` + `[MYSQL-CONC]` | `MISSING` | `POST`/`GET /cron/expire-pending` `401` without `CRON_SECRET`; admin-configurable `SiteSetting` TTL (`Q17`); `FOR UPDATE` lock; skips `captured`/`pending_verification`/`handover_cod` (`scheduled_at_handover` + legacy notes); closes open `order_*`; dual-conn race vs `verify`. |

### 2.5 SLICE-05 — Offline Payouts (`Q7=Opt B`, `Q8`, `Q9=9A`, `Q10=Admin-select`, `Q23=Opt B`), Alerts (`Q2`) & Reconcile (`Q4–Q6`)

| Test ID | Tier | Exists? | Scenario & Measurable Pass Criteria |
|---|---|---|---|
| **T-OFF-01** | `[PRISMA-LOCAL]` | `MISSING` *(Updated for `Q7B` + `Q10 Admin-select`)* | **`Q7=Opt B`:** Customer `DELETE /bookings/[id]` on offline/mixed booking rejected (`409` directing to Support/Admin). **`Q10=Admin-select`:** `PAYMENTS_MANAGE` admin supplies `sourceAllocations` targeting Razorpay (`pay_*`) and/or Cash/POS/UPI sources; Razorpay chunks call Razorpay only, offline chunks create `pending` Finance payouts (`createRazorpayRefund` spy `0` offline calls). |
| **T-OFF-02** | `[MYSQL-CONC]` | `MISSING` | Concurrent `POST /payouts/[id]/complete`: dual-conn `1` `200` + `1` `409`, enforces `PAYOUTS_MANAGE` (`Q8`), mandatory payout proof (`Q9=9A`), separate `PAYOUTS_APPROVE` four-eyes above INR threshold (`Q9`), duplicate ref `409`, recomputes `tbl_cancellations`. |
| **T-REC-01** | `[PRISMA-LOCAL]` | `MISSING` | Webhook `speed_changed` leaves `requiresReconciliation = true`; premature `/reconcile` without financial resolution or 6-item `Q6` evidence (`Txn ID`, `proof`, `reason`, `staff`, `Finance approval`, `audit`) rejects (`403`/`400`/`409`); post-resolution clears flag (`ADMIN_RECONCILIATION_RESOLVED`) & unblocks handover. |
| **T-NEW-Q2-ALERTS** | `[UNIT-MOCK]` + `[PRISMA-LOCAL]` | `MISSING` *(Added for `Q2`)* | Exception events (`D01`, `D02`, `refund.failed`, `Q23B`) dispatch idempotent alerts across all 4 channels (SMS, WhatsApp, Email, Admin Panel queue) without retry spam. |

### 2.6 SLICE-06 — Post-Trip (`Q11`+`Q20`), Reporting (`Q21`, `Q22`), Invoice, Mobile, Layout & Staging

| Test ID | Tier | Exists? | Scenario & Measurable Pass Criteria |
|---|---|---|---|
| **T-REP-01** / **T-NEW-INVOICE** / **T-NEW-POSTTRIP** | `[PRISMA-LOCAL]` | `MISSING` | Parity across `admin/bookings`, `admin/accounts`, `GET /admin/payments` (>1,000 rows SQL KPIs), `customer/payments`, `account/page`, `invoicing/pdf.ts` + `invoice/page.tsx` (`"captured"`, splits, refunds, unpaid never shows `"PAYMENT SETTLED"`, strict IDOR `403`), `dashboard/revenue` (`Q21` zero fake floors), `Q12=12B` balances, & `Q11`/`Q20` post-trip settlement + bill integration (`Q22` 6-part KPI/CSV). |
| **T-NEW-MOBILE** | `[UNIT-MOCK]` + `manual` | `MISSING` | Zero `"primerides@icici"`, `outstandingBalance`/`netPaid` & types parity, `/create-order`+`/verify` flow or disabled button per owner decision. |
| **T-QA-BUILD** / **T-QA-LAYOUT** | `[BUILD-QA]` + `[BROWSER-E2E]` | `FAILED (13/28)` / `build NOT RUN` | `npm test`, `vitest --coverage` (`GAP-QA-03` clean `jest.config.js`), `check:all`, `lint` (`0` errors + `--max-warnings 0` on touched payment files), `npm run build` exit `0`, `npm run test:layout` `28/28` + Playwright UI DOM verification. |
| **T-STG-RZP** | `[STAGING-RZP]` | `MISSING / NOT RUN` | Live `rzp_test_` staging end-to-end: `Q1` 120s check -> `verify`/`webhook` (`payment.captured`, `order.paid`, retry dedup, `400` forged sig, `payment.failed`) -> `refund.processed`/`failed`/`speed_changed` -> `D01` -> `D02` -> `D03`/`Admin-select` -> `Q23B` recovery -> `D05` handover -> `D06` deposit -> `Q20` post-trip. |
