# PrimeRides — PR-SEC-002 Ordered Implementation Roadmap

**Document ID:** PR-SEC-002 (Implementation Roadmap)  
**Mode:** PLANNING-ONLY (Implementation NOT authorized until owner review & slice sign-off)  
**Workspace:** `/Users/apple/Downloads/Primerides/primerides-step2a` (`step2a/reconciled-payment-security` @ `4e8b4dd`)

---

## Roadmap Overview & Priority Order

| Slice | Priority Tier | Objective | Findings & Policies Addressed | Policy Gate |
|---|---|---|---|---|
| **SLICE-01** | 1. Critical Data Integrity & False-Success | Fix `tbl_audit_logs` customer FK crash (`C01`) & synchronous refund `failed` false-cancellation (`C02`) | `C01`, `C02` | None (pure bug/integrity fixes) |
| **SLICE-02** | 2. Capture & Refund Accounting Correctness | Preserve duplicate/cancelled captures (`D01`, `D02`), separate `security_deposit_return` (`D06`), integer-paise precision & `accounting.ts` hygiene | `D01`, `D02`, `D06`, `L01` | Soft gate on `Q12` (goodwill), `Q16` (`captured` vs `successful`) |
| **SLICE-03** | 3. MySQL Concurrency & Webhook Idempotency | Unify `verify` + `webhook` locked capture tx, fail-closed `FOR UPDATE` across all routes, Phase 3 refund lock, `create-order` Phase 3 race, webhook edge cases | `H01`, `H02`, `H03`, `H04`, `H05`, `M03`, `M04`, `D01`, `D02` | Soft gate on `Q14` (pending UTR block), `Q15` (partial UTR), `Q18` (`notifyBookingConfirmed`) |
| **SLICE-04** | 4. Authorization & Booking State Restrictions | Enforce `PAYMENTS_MANAGE` on refunds (`D04`/`M01`), handover `requiresReconciliation` gate (`D05`), transition allowlist & in-tx KYC (`H06`), fail-closed cron (`I01`) | `H06`, `M01`, `I01`, `D04`, `D05` | `Q17` (expiry TTL/exclusions), `Q19` (allowed transitions) |
| **SLICE-05** | 5. Offline Payouts & Reconciliation Workflows | Separate gateway vs offline refunds (`C03`/`D03`), pending Finance payout lifecycle, and authorized reconciliation resolution workflow (`D05`) | `C03`, `D03`, `D05` | **Hard gate** on `Q4–Q10`, `Q13`, `Q1–Q3` |
| **SLICE-06** | 6. Reporting, Admin/Customer UI & Ledger Parity | Align `admin/bookings`, `admin/accounts`, `admin/payments`, `dashboard/revenue`, and `AccountsManager` / `BookingsManager` / `PaymentsLedgerClient` | `M02`, `D01`, `D03`, `D06` | **Hard gate** on `Q16`, `Q21`, `Q22` |

---

## SLICE-01 — Critical Integrity: Audit Actor FK (`C01`) & Sync Refund Failure (`C02`)

- **Objective:** Eliminate the production MySQL `P2003` crash on customer payment/UTR/COD audit logging and stop `cancelBookingForCustomer` / admin refund from reporting success or cancelling a booking when Razorpay synchronously returns `status: "failed"`.
- **Findings Addressed:** `PR-SEC-001-C01`, `PR-SEC-001-C02`.
- **Exact Files / Routes / Components Affected:**
  - `src/app/api/v1/payments/verify/route.ts` (`lines 191, 303`)
  - `src/app/api/v1/customer/payments/route.ts` (`lines 225, 293`)
  - `src/server/booking/index.ts` (`cancelBookingForCustomer`, `lines 1174, 1208-1290, 1301-1307`)
  - `src/app/api/v1/admin/bookings/[id]/refund/route.ts` (`lines 261-262, 361-436`)
  - Optional shared helper: `src/server/audit/index.ts` (or inside `src/server/utils/`) for `buildCustomerOrSystemAuditFields`.
- **Required Database Changes:** **None** (store `actor_id: null`, `actor_type: "customer"`, and `after_state.customerId` without altering `tbl_audit_logs` FK).
- **Backend Changes:**
  - Replace `actor_id: customer.id` / `0` with `null` whenever `actor_type !== "admin"`; preserve `customerId` inside `after_state`.
  - Redefine `isOutcomeSuccess` in both `cancelBookingForCustomer` and `admin/bookings/[id]/refund` so `gw.mappedStatus === "failed"` counts as failure (`anyFailed = true`, `anySucceeded` excludes `"failed"`), aborting booking cancellation, `BookingStatusHistory` `"processed"` text, and `notifyBookingCancelled`, and logging `*_REFUND_FAILED`.
- **Frontend / Admin Changes:** None (existing UI error banners display the returned 502 error message).
- **Tests to Add / Update:**
  - `__tests__/step2d-payment-lifecycle.test.ts` (add sync `mappedStatus: "failed"` tests for both `cancelBookingForCustomer` and `admin/bookings/[id]/refund`).
  - Real-MySQL integration test (`__tests__/mysql-audit-fk.integration.test.ts` or similar) verifying `verify` and `customer/payments` commit cleanly when `CustomerUser.id` has no matching `AdminUser` row.
- **Regression Risks:** Existing mocked tests asserting `actor_id: customer.id` in `payments.test.ts` or `step2e-payment-workflow.test.ts` must be updated to assert `actor_id: null` + `after_state.customerId`.
- **Dependencies:** None (zero pending owner policy blockers).
- **Acceptance Criteria:** (1) Customer payment `verify` and `customer/payments` (`upi`, `handover_cod`) succeed against real MySQL with non-admin `customer.id` and never violate `tbl_audit_logs_actor_id_fkey`; (2) Synchronous Razorpay `{ status: "failed" }` refund returns `502` / `success: false`, leaves booking uncancelled, sets refund row `"failed"`, logs `*_REFUND_FAILED`, and sends no cancellation notification.
- **Rollback Considerations:** Revert isolated helper/route changes; zero schema impact.
- **Required Independent Reviewer:** `Independent Security & Code Reviewer` (`independent-review`).
- **Required Evidence Before Complete:** Targeted Vitest + full `npm test`, `npm run check:all`, real-MySQL FK test output, and independent diff sign-off.

---

## SLICE-02 — Accounting Correctness (`D01`, `D02`, `D06`, `L01`)

- **Objective:** Update `accounting.ts` and `razorpay.ts` so genuine duplicate/late gateway captures remain counted (`D01`, `D02`), security deposit returns (`security_deposit_return`) do not reopen rental `outstandingBalance` (`D06`), and penny/integer-paise precision & deduplication hygiene (`L01`) are exact.
- **Findings & Policies Addressed:** `PR-SEC-001-L01`, `PR-PAY-003-D01`, `PR-PAY-003-D02`, `PR-PAY-003-D06`.
- **Exact Files / Routes / Components Affected:**
  - `src/server/payments/accounting.ts`
  - `src/server/payments/razorpay.ts` (`lines 83, 106, 303-307`)
  - `src/app/api/v1/admin/payments/[id]/verify/route.ts` (`line 25`, `/^\d+$/` param check)
  - `src/app/api/v1/admin/bookings/[id]/refund/route.ts` (`refundPurpose` metadata support for `security_deposit_return` vs `rental_refund`)
- **Required Database Changes:** **None** (uses `tbl_payments.metadata` JSON fields: `reconciliation_required`, `reconciliation_reason`, `refund_purpose`).
- **Backend Changes:**
  - In `accounting.ts`: use integer paise (`toPaise`) throughout `computeBookingPaymentSummary` and `allocateRefundAcrossCapturedPayments`; `isFullyPaid = totalRequiredPaise > 0 && netPaidPaise >= totalRequiredPaise`.
  - Flag `requiresReconciliation = true` whenever any payment row has `metadata.reconciliation_required === true` and `!metadata.reconciliation_resolved_at`, OR `netPaidPaise > totalRequiredPaise` (non-zero booking), OR captured payment exists on `cancelled` booking without matching refund coverage, OR conflicting/unattributed refunds exist.
  - Separate `completedDepositReturns` (`metadata.refund_purpose === "security_deposit_return"`) from `completedRentalRefunds`: `netPaidForBalance` deducts rental refunds only (keeping `outstandingBalance = 0` on completed bookings after deposit return, and `0` on `cancelled` bookings), while `refundableBalance = Math.max(0, grossCaptured - completedAllRefunds - pendingAllRefunds)`.
  - Suppress `failedResult` entries whose dedupe key matches a `"refunded"` row in `activeResult`.
  - In `razorpay.ts`: validate `Number.isSafeInteger(amountInPaise) && amountInPaise > 0`, trim `keyId`, verify `Number(order.amount) === amountInPaise`, and reject `"placeholder"` in `verifyWebhookSignature` in production.
- **Frontend / Admin Changes:** Minor badge/purpose selector hook in `BookingsManager.tsx` / `AccountsManager.tsx` deferred or minimal `refundPurpose` option if needed; primary UI alignment in SLICE-06.
- **Tests to Add / Update:** `__tests__/step2f-payment-audit.test.ts`, `__tests__/ledger-refund-reconciliation.test.ts` (₹0.01 boundary, `security_deposit_return` balance invariance, `reconciliation_required` propagation, overpayment `refundableBalance`).
- **Regression Risks:** Changing `isFullyPaid` from `- 0.01` to exact paise could fail legacy bookings with 1-paisa rounding drift unless `total_amount` and payments align — verify against `prod-payment-db-readonly-audit.sql`.
- **Dependencies:** SLICE-01; confirm `Q12` (goodwill refunds) & `Q16` (`captured` vs `successful`).
- **Acceptance Criteria:** All accounting unit/invariant tests pass in integer paise; `security_deposit_return` on a completed booking leaves `outstandingBalance === 0`; ₹0.01 shortfall returns `isFullyPaid: false`.
- **Rollback Considerations:** Pure helper logic rollback; no DB changes.
- **Required Independent Reviewer:** `Independent Security & Code Reviewer` + `Payments & Security Specialist`.
- **Required Evidence Before Complete:** Full Vitest + `check:all` + invariant test matrix + independent review.

---

## SLICE-03 — MySQL Concurrency, Shared Capture Path & Webhook Hardening (`H01`–`H05`, `M03`, `M04`)

- **Objective:** Unify browser `verify` and `webhook` capture under one fail-closed `FOR UPDATE` transactional service implementing `D01` & `D02`, harden `create-order` Phase 3, add `FOR UPDATE` to Refund Phase 3, remove all optional `$queryRaw` fallbacks, fix `refund.processed` cancellation sync & matcher, and lock `PATCH /api/v1/bookings/[id]` coupon updates.
- **Findings & Policies Addressed:** `PR-SEC-001-H01`, `H02`, `H03`, `H04`, `H05`, `M03`, `M04`, `PR-PAY-003-D01`, `D02`.
- **Exact Files / Routes / Components Affected:**
  - New shared domain service: `src/server/payments/settlement.ts` (shared `captureGatewayPaymentInTransaction` + `reconcileRefundInTransaction`)
  - `src/app/api/v1/payments/verify/route.ts`
  - `src/app/api/v1/payments/webhook/route.ts`
  - `src/app/api/v1/payments/create-order/route.ts`
  - `src/app/api/v1/admin/bookings/[id]/refund/route.ts`
  - `src/app/api/v1/admin/bookings/[id]/status/route.ts` (`line 140-142` lock fallback removal)
  - `src/app/api/v1/bookings/[id]/route.ts` (`PATCH` coupon lock + GST + close pending orders)
  - `src/server/booking/index.ts` (`cancelBookingForCustomer` lock fallback removal & Phase 3 lock; `createBookingSafe` notification gating per `Q18`; `extendBookingSafe` booking lock)
- **Required Database Changes:** **None** (optional future `gateway_refund_id` unique column / `tbl_webhook_events` documented separately for post-DB-audit migration slice).
- **Backend Changes:**
  - Remove all `if (typeof tx.$queryRaw === "function")` guards (fail closed).
  - Unify `verify` + `webhook` capture: inside `FOR UPDATE` tx, re-read `authPayment` & `authBooking`, validate `total_amount > 0`, integer paise, cross-booking ref uniqueness; on settled/superseded/cancelled booking capture, preserve payment as captured (`reconciliation_required: true`, `AuditLog`) per **D01/D02**, never mark captured payment `failed`, return **`200 OK`** on webhook with `reconciliationRequired: true`; gate `notifyBookingConfirmed` strictly on `bookingClaim.count > 0`.
  - Fix `webhook` `order.paid` (`orderEntity.id` check), `payment.failed` (`gateway: "razorpay"`, `["pending", "authorized"]`), integer paise validation, unmatched capture `AuditLog` + `200 OK`, `refund.speed_changed` `internalRefundRef` lookup, `refund.processed` internal-lock-only fallback + `tbl_cancellations` sync + non-blocking of `requiresReconciliation` for already-processed refunds + `200 OK` on persisted conflict/excess exceptions.
  - Fix `create-order` Phase 3 (`FOR UPDATE` + conditional `status: "pending"`) and reject `isMock` reuse in production.
  - Fix Refund Phase 3 (`FOR UPDATE` + conditional `status: "pending"` preserving `"refunded"` / `"failed"` + recomputed `tbl_cancellations`).
  - Fix `PATCH /api/v1/bookings/[id]` coupon update (`FOR UPDATE`, `calculateGst`, fail open `pending` Razorpay orders).
- **Frontend / Admin Changes:** Update `PaymentsLedgerClient.tsx` response check if `verify` returns `reconciliationRequired: true` (`200` with warning banner).
- **Tests to Add / Update:** Update mocks in `__tests__/payments.test.ts`, `__tests__/step2d-payment-lifecycle.test.ts`, `__tests__/step2f1-webhook-hardening.test.ts` to supply `$queryRaw`; add `verify` parity tests, `D01`/`D02` webhook `200 OK` tests, `create-order` Phase 3 race tests, Refund Phase 3 vs `refund.failed` race test, `refund.processed` `tbl_cancellations` sync test, and real MySQL dual-connection concurrency tests.
- **Regression Risks:** High touch surface across webhook/verify/refund routes — requires strict preservation of existing idempotency contracts and exhaustive mock + real-MySQL testing.
- **Dependencies:** SLICE-01, SLICE-02; confirm `Q14` (`pending_verification` block), `Q15` (partial UTR), `Q18` (`notifyBookingConfirmed` timing).
- **Acceptance Criteria:** Zero optional `$queryRaw` guards remain; `verify` & `webhook` produce identical DB state on concurrent capture; Razorpay receives `200 OK` on persisted `D01`/`D02`/conflict/excess webhooks; real-MySQL dual-connection race tests pass.
- **Rollback Considerations:** Isolated per route/service commit; no DDL schema changes.
- **Required Independent Reviewer:** `Independent Security & Code Reviewer` + `Backend & Database Engineer`.
- **Required Evidence Before Complete:** Full Vitest + real-MySQL multi-connection race test log + `check:all` + adversarial diff review.

---

## SLICE-04 — Authorization, Handover Gate & Booking Lifecycle (`H06`, `M01`, `I01`, `D04`, `D05`)

- **Objective:** Enforce `PAYMENTS_MANAGE` on admin refunds (`D04`/`M01`), block vehicle handover (`active`) on unresolved `requiresReconciliation` (`D05`), enforce `ALLOWED_BOOKING_TRANSITIONS`, in-tx KYC, and `total_amount > 0` (`H06`), and harden cron `expire-pending` (`I01`).
- **Findings & Policies Addressed:** `PR-SEC-001-H06`, `M01`, `I01`, `PR-PAY-003-D04`, `D05`.
- **Exact Files / Routes / Components Affected:**
  - `src/app/api/v1/admin/bookings/[id]/refund/route.ts` (`PAYMENTS_MANAGE` RBAC)
  - `src/app/api/v1/admin/bookings/[id]/status/route.ts` (`req` in `getCurrentAdmin`, transition matrix, in-tx KYC, null `customer_id` block, `requiresReconciliation` block, `total_amount > 0` in paise, close open Razorpay orders on cancel)
  - `src/app/api/v1/admin/bookings/route.ts` (`POST` walk-in transaction safety + no KYC bypass to `active`)
  - `src/server/kyc/index.ts` (accept optional Prisma `tx` client)
  - `src/app/api/v1/cron/expire-pending/route.ts` & `src/server/booking/cleanup.ts`
  - `src/components/admin/BookingsManager.tsx` (hide/disable refund button without `payments.manage`)
- **Required Database Changes:** **None.**
- **Backend Changes:**
  - Require `ADMIN_PERMISSIONS.PAYMENTS_MANAGE` in `admin/bookings/[id]/refund/route.ts`.
  - Enforce `canTransitionBooking` in `status/route.ts`, block handover if `!booking.customer_id` or DL unverified inside `tx` or `handoverSummary.requiresReconciliation === true` (**D05**).
  - Fail closed on missing `CRON_SECRET` in `expire-pending/route.ts`; lock booking `FOR UPDATE` in `cleanup.ts`, skip bookings with `pending_verification` / `handover_cod` / captured payments (per `Q17`), and close stale `pending` orders.
- **Frontend / Admin Changes:** Gate Refund UI button in `BookingsManager.tsx` on `payments.manage`; show clear `"Reconciliation Required — Handover Blocked"` error banner on handover attempt.
- **Tests to Add / Update:** RBAC `403` test (`bookings.manage` only rejected on `/refund`); handover blocked when `requiresReconciliation === true`, `customer_id === null`, or `total_amount === 0`; backward transition `cancelled -> confirmed` / `completed -> active` returns `400`/`409`; unset `CRON_SECRET` returns `401`.
- **Regression Risks:** Admins previously relying on `bookings.manage` alone to refund will receive `403` unless granted `payments.manage` (intended per **D04**); walk-in booking creation must still work when customer DL is verified in person inside the same tx.
- **Dependencies:** SLICE-02, SLICE-03; confirm `Q17` (expiry rules) & `Q19` (allowed status transitions).
- **Acceptance Criteria:** Server enforces `D04` & `D05` under `FOR UPDATE` lock; zero terminal-state resurrections possible.
- **Rollback Considerations:** Reversible route/component changes; no DDL changes.
- **Required Independent Reviewer:** `Independent Security & Code Reviewer`.
- **Required Evidence Before Complete:** RBAC, transition, handover-block & cron tests + `check:all` + independent review.

---

## SLICE-05 — Offline Finance Payouts (`C03`/`D03`) & Reconciliation Resolution (`D05`)

- **Objective:** Separate offline/manual refunds (`cash`, `card_pos`, `upi`, `offline`) into a pending Finance payout workflow (`D03`, `C03`) and build the authorized, audited reconciliation resolution & duplicate-capture refund workflow (`D01`, `D02`, `D05`).
- **Findings & Policies Addressed:** `PR-SEC-001-C03`, `PR-PAY-003-D01`, `D02`, `D03`, `D05`.
- **Exact Files / Routes / Components Affected:**
  - `src/server/payments/accounting.ts` (`allocateRefundAcrossCapturedPayments` split into `gatewayAllocations` vs `offlinePayoutAllocations`)
  - `src/app/api/v1/admin/bookings/[id]/refund/route.ts`
  - `src/server/booking/index.ts` (`cancelBookingForCustomer` offline handling per `Q7`)
  - New API route: `src/app/api/v1/admin/payments/payouts/[id]/complete/route.ts` (Finance payout completion with proof & RBAC per `Q8–Q9`)
  - New API route: `src/app/api/v1/admin/payments/reconcile/route.ts` (authorized reconciliation resolution & duplicate-capture refund per `Q4–Q6`, `Q13`)
  - `src/components/admin/AccountsManager.tsx` (Pending Finance Payouts queue + Reconciliation Exception queue & resolution drawer)
- **Required Database Changes:** **None required** (uses `tbl_payments` JSON metadata + `tbl_audit_logs`), *unless* owner/DBA approves adding dedicated indexed columns (`gateway_refund_id`, `reconciliation_status`) in a separate migration slice after `PR-DB-001`.
- **Backend Changes:**
  - Strictly block non-Razorpay references from ever reaching `createRazorpayRefund`.
  - Create `pending` Finance payout rows (`refund_channel: "finance_offline_payout"`) for offline refunds; complete to `"refunded"` only via `payouts/[id]/complete` with external `payoutReference`, proof notes, optional four-eyes check (`Q9`), and `AuditLog`.
  - Provide `PAYMENTS_MANAGE` reconciliation resolution endpoint requiring `resolutionType`, `evidenceRef`, and `notes` (`Q4–Q6`) and allowing targeted overpayment refund of duplicate `pay_*` captures (`Q13`).
- **Frontend / Admin Changes:** Add Finance Payout completion modal & Reconciliation Resolution drawer in `AccountsManager.tsx` using existing luxury-gold admin UI primitives (`AdminDrawer`, `AdminModal`, `AdminBadge`, `AdminTable`).
- **Tests to Add / Update:** Offline cash/POS/UTR cancellation & admin refund never call Razorpay API; pending payout reserves `refundableBalance` without reducing `netPaid`; completing payout transitions to `"refunded"` & updates `netPaid`/`tbl_cancellations`; reconciliation resolution unblocks handover (`D05`) and logs `AuditLog`; webhook delivery never clears `reconciliation_required`.
- **Regression Risks:** Mixed-method bookings (Razorpay + Cash) must cleanly split gateway vs offline chunks without partial corruption.
- **Dependencies:** SLICE-01 through SLICE-04; **HARD GATE on Owner Clarifications `Q1–Q10`, `Q13`**.
- **Acceptance Criteria:** 100% separation of Razorpay API vs Finance payout; `D03` & `D05` end-to-end verified in tests and browser/UI.
- **Rollback Considerations:** Feature-isolated new routes + allocation branch; reversible without DB rollback.
- **Required Independent Reviewer:** `Independent Security & Code Reviewer` + `Payments & Security Specialist`.
- **Required Evidence Before Complete:** Unit + integration + browser/admin UI checks + independent review.

---

## SLICE-06 — Reporting, Admin/Customer Ledger Parity & Cleanup (`M02`)

- **Objective:** Align all admin/customer APIs and dashboards with `computeBookingPaymentSummary`, remove `take: 1000` KPI truncation and hardcoded simulated dashboard revenue, fix `AccountsManager` filters/badges, and resolve `test:layout` & `.env.example` gaps.
- **Findings & Policies Addressed:** `PR-SEC-001-M02`, `PR-PAY-002` reporting findings, `PR-PAY-003-D01`, `D03`, `D06`.
- **Exact Files / Routes / Components Affected:**
  - `src/app/api/v1/admin/bookings/route.ts` (`GET` lines 110–145)
  - `src/app/admin/accounts/page.tsx` (`lines 100-107`)
  - `src/app/api/v1/admin/payments/route.ts` (`lines 51, 66-77` + SQL aggregate KPIs)
  - `src/app/api/v1/admin/dashboard/revenue/route.ts` (`PAYMENTS_VIEW` RBAC, include `"captured"`, deduct refunds, remove simulated floors per `Q21`)
  - `src/components/admin/AccountsManager.tsx` (`statusFilter`, `"Refund Failed"` badges, `BookingsManager.tsx` sync, CSV columns per `Q22`)
  - `src/components/account/PaymentsLedgerClient.tsx` (display `"Pending Finance Payout"`, `"Reconciliation Under Review"`, `"Security Deposit Returned"`)
- **Required Database Changes:** **None.**
- **Backend Changes:** Use full payment fields (`transaction_ref`, `metadata`, `created_at`) and `computeBookingPaymentSummary` across `admin/bookings`, `admin/accounts/page.tsx`, and `admin/payments`; replace 1,000-row client summation with server-side SQL/Prisma aggregates; add `PAYMENTS_VIEW` RBAC + real DB math to `dashboard/revenue`.
- **Frontend / Admin Changes:** Align status badges, filters, CSV exports, and KPI labels across `AccountsManager.tsx` and `PaymentsLedgerClient.tsx`.
- **Tests to Add / Update:** `GET /api/v1/admin/bookings` failed/pending/duplicate refund balance test; `GET /api/v1/admin/payments` >1,000 row aggregate & metadata projection test; `dashboard/revenue` RBAC `403` & zero-floor test.
- **Regression Risks:** UI filter/badge label changes in `AccountsManager`; verify existing Playwright/layout/Vitest UI tests.
- **Dependencies:** SLICE-02, SLICE-05; **HARD GATE on `Q16`, `Q21`, `Q22`**.
- **Acceptance Criteria:** Customer, Admin Bookings, Admin Accounts, and Dashboard Revenue report identical net paid, refunded, deposit return, and pending payout totals; `npm test`, `check:all`, `lint`, and `npm run build` pass.
- **Rollback Considerations:** Reversible UI/query updates; no DDL.
- **Required Independent Reviewer:** `Independent Security & Code Reviewer` + `Frontend & UX Engineer` + `QA & Test Automation Engineer`.
- **Required Evidence Before Complete:** Full Vitest + `check:all` + `lint` + `npm run build` + browser verification screenshots + independent sign-off.
