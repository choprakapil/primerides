# PrimeRides — PR-SEC-002 Pending Owner Clarifications (23 Questions — Originally 22 + Q23)

**Document ID:** PR-SEC-002 (Clarifications Companion)  
**Superseded By Consolidated Decision Sheet:** [OWNER_DECISIONS_Q1_Q23_PR_PAY_003.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/OWNER_DECISIONS_Q1_Q23_PR_PAY_003.md)  
**Source:** Section 4 of [OWNER_POLICY_DECISIONS_PR_PAY_003.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/OWNER_POLICY_DECISIONS_PR_PAY_003.md) + `PR-SEC-002-REVIEW` (`GAP-SEC-004` / `Q23`)  
**Status:** ALL 23 QUESTIONS (`Q1–Q23`) PENDING OWNER DECISION (Zero unapproved policies assumed)

> **Rule:** Engineering **recommended defaults** below are technical proposals only. No question below is approved until explicitly signed off by the Business / Product Owner.

---

## Group 1: Payment Security (Verify, Create-Order & Canonical State)

### Q14 — Blocking Razorpay Checkout While UPI UTR Is Pending Verification
- **Exact Question:** *14. Should a new Razorpay checkout be blocked while a manual UPI UTR is awaiting verification?*
- **Decision Ownership:** Business / Product Owner (policy) + Engineering (lock enforcement).
- **Current Approved Policy:** None (`D01` covers duplicate gateway captures, not UTR vs gateway concurrency).
- **What Remains Unresolved:** Whether `POST /api/v1/payments/create-order` returns `409 Conflict` when a `pending_verification` row exists, or allows Razorpay checkout and voids/rejects the UTR on capture.
- **Technical Consequences:** Leaving both open increases dual-payment probability (customer pays via UPI, gets impatient, pays online, then admin approves UTR later). Blocking `create-order` prevents dual payment but temporarily blocks retry via card if customer mistyped a fake/wrong UTR unless customer/admin can cancel the pending UTR.
- **Recommended Default:** Block `create-order` with `409` while `pending_verification` exists **AND** provide a customer/admin "Withdraw / Reject Pending UTR" action so a mistyped UTR does not strand the user.
- **Risk If Undecided:** Dual customer charges (UPI + Razorpay) triggering `D01` reconciliation exceptions.
- **Blocks:** Implementation of **Slice 3** (`create-order` eligibility rules).

### Q15 — Admin UTR Verification After Partial Settlement
- **Exact Question:** *15. If an admin verifies a UTR after another partial payment has arrived, should approval be allowed for an amount less than or equal to the remaining balance, or must it match the remaining balance exactly?*
- **Decision Ownership:** Business / Product Owner (acceptance rule).
- **Current Approved Policy:** None (`admin/payments/[id]/verify/route.ts:179` currently enforces exact match `±0.01`).
- **What Remains Unresolved:** Whether partial-amount UTRs are rejected (for manual partial settlement entry via `/admin/payments/manual`) or approved up to `<= remainingBalance`.
- **Technical Consequences:** Exact match rejects legitimate partial UPI transfers; `<= remainingBalance` leaves remaining balance collectible, while `> remainingBalance` requires `D01` overpayment handling (`reconciliation_required`).
- **Recommended Default:** Require `paymentAmount <= remainingBalance` (in integer paise) on normal approval; if `paymentAmount > remainingBalance`, block normal approval and require reconciliation flow (`D01`).
- **Risk If Undecided:** Admins blocked from approving valid UTRs when a partial cash/online payment arrived concurrently.
- **Blocks:** Implementation of **Slice 3** (`admin/payments/[id]/verify` parity).

### Q16 — Canonical Successful Payment Status String
- **Exact Question:** *16. Which canonical successful payment status should be used across all payment methods: `captured` or `successful`?*
- **Decision Ownership:** Engineering recommendation + Owner confirmation (impacts DB values & reporting exports).
- **Current Approved Policy:** None (`verify`/`webhook` write `"successful"`; `manual`/`admin verify`/`status` write `"captured"`).
- **What Remains Unresolved:** Standardizing new writes on `"captured"` vs `"successful"` (while continuing to read both for historical rows).
- **Technical Consequences:** Mixed statuses (`dashboard/revenue` previously missed `"captured"`, `AccountsManager` filters need dual checks). Standardizing simplifies queries, exports, and Razorpay parity (`"captured"` matches Razorpay's own status).
- **Recommended Default:** Standardize all new settled payment writes on **`"captured"`**, while all read/accounting helpers treat `status in ("captured", "successful")` identically for backwards compatibility.
- **Risk If Undecided:** Ongoing reporting mismatches (`dashboard/revenue` missed offline `"captured"` payments).
- **Blocks:** Implementation of **Slice 2** & **Slice 6** (ledger/reporting standardization).

---

## Group 2: Finance and Accounting (Offline Payouts, Deposits & Goodwill Refunds)

### Q7 — Customer Self-Cancellation on Offline-Paid Bookings (`cash`, `POS`, `manual UPI`)
- **Exact Question:** *7. Should customers be allowed to self-cancel bookings paid by cash, POS or manual UPI, with the system creating a pending Finance payout request, or should those cancellations require support/admin handling?*
- **Decision Ownership:** Business / Product Owner.
- **Current Approved Policy:** **D03** requires offline refunds to cancel per policy and create a pending Finance payout (never calling Razorpay), but leaves self-service vs support-only open.
- **What Remains Unresolved:** Whether `DELETE /api/v1/bookings/[id]` cancels offline-paid bookings and queues a pending Finance payout, or returns `422` directing customer to support.
- **Technical Consequences:** Self-cancel + pending Finance payout requires customer bank/UPI payout communication UX and Finance queue (`Slice 5`). Support-only is simpler in the customer portal but delays inventory release.
- **Recommended Default:** Allow self-cancellation (`DELETE /api/v1/bookings/[id]`): cancel booking per tier policy, create `pending` Finance payout request (`refund_channel: "finance_offline_payout"`), and notify Finance & customer that payout will be processed by Finance.
- **Risk If Undecided:** `PR-SEC-001-C03` remediation in `cancelBookingForCustomer` cannot finalize offline-paid booking behavior.
- **Blocks:** Implementation of **Slice 5** (customer offline cancellation path).

### Q8 — Finance Payout Approval & Completion Permissions
- **Exact Question:** *8. Which permission should authorize Finance payout approval and actual payout completion?*
- **Decision Ownership:** Business / Product Owner.
- **Current Approved Policy:** **D04** requires `PAYMENTS_MANAGE` for admin refund initiation; Finance payout approval/completion permissions were explicitly left open.
- **What Remains Unresolved:** Whether `PAYMENTS_MANAGE` covers Finance payout completion, or a stricter role/permission (e.g., `superadmin` or a new `finance.payouts_manage` RBAC key) is required.
- **Technical Consequences:** Using `PAYMENTS_MANAGE` needs zero RBAC schema/UI permission-matrix changes; adding a new permission key requires updating `ADMIN_PERMISSIONS` (`rbac.ts`) and `StaffManager.tsx`.
- **Recommended Default:** Require `PAYMENTS_MANAGE` for offline payout completion (optionally restricted to `superadmin` / `manager` role or dual approval per Q9).
- **Risk If Undecided:** Cannot enforce RBAC guard on the Finance payout completion API in **Slice 5**.
- **Blocks:** Implementation of **Slice 5**.

### Q9 — Second-Person Approval & Mandatory Payout Proof
- **Exact Question:** *9. Should the payout require a second-person approval, and what proof/reference is mandatory before marking it completed?*
- **Decision Ownership:** Business / Product Owner (internal financial control).
- **Current Approved Policy:** **D03** requires recording payout reference and supporting evidence when completed; exact fields & four-eyes rule are open.
- **What Remains Unresolved:** (a) Four-eyes check (`completed_by_admin_id !== initiated_by_admin_id` or `superadmin` override), and (b) required proof fields (`payoutRef` NEFT/IMPS/UPI/cash-voucher ID, `payoutMode`, `notes`, optional receipt upload).
- **Technical Consequences:** Optional second-person rule is easy to enforce (`requested_by_admin_id !== admin.id` unless `superadmin`) if small team size allows it; otherwise single-operator deadlocks could occur if only one admin holds `PAYMENTS_MANAGE`.
- **Recommended Default:** Require mandatory `payoutMethod` (`bank_transfer` / `upi` / `cash`), non-empty external `payoutReference` (`>= 4` chars), and `notes` (`>= 10` chars); enable optional configurable or amount-threshold four-eyes approval (`superadmin` bypass if single finance operator).
- **Risk If Undecided:** Either weak fraud control on cash/NEFT disbursements or operational deadlock for small ops teams.
- **Blocks:** Implementation of **Slice 5**.

### Q10 — Partial Offline Refunds on Mixed-Method Bookings
- **Exact Question:** *10. How should partial offline refunds be handled when a booking has multiple payment methods?*
- **Decision Ownership:** Business / Product Owner.
- **Current Approved Policy:** **D03** separates offline payouts from Razorpay API refunds.
- **What Remains Unresolved:** Allocation priority when a booking has both Razorpay (`pay_*`) and offline (`cash`/`upi`/`POS`) captured rows and a partial refund is requested (e.g., gateway-first vs offline-first vs FIFO vs admin-selectable source).
- **Technical Consequences:** `allocateRefundAcrossCapturedPayments` currently sorts FIFO by `created_at`. Gateway-first returns digital funds automatically via Razorpay while minimizing manual bank payouts.
- **Recommended Default:** Allocate **Razorpay gateway payments first** (FIFO) up to their available balance, and allocate any remainder to offline payments as a pending Finance payout (or allow admin explicit source override in `/admin/bookings/[id]/refund`).
- **Risk If Undecided:** Unpredictable customer experience (receiving partial cash vs card refund) on mixed bookings.
- **Blocks:** Implementation of **Slice 5** (mixed-payment allocation order).

### Q11 — `<12h` Partial-Payment Security-Deposit Refund Rule
- **Exact Question:** *11. Is the existing `<12h` partial-payment/security-deposit refund rule accurate and approved by the business owner?*
- **Decision Ownership:** Business / Product Owner (legal/commercial policy — must NOT be invented by engineering).
- **Current Approved Policy:** None (`src/server/booking/index.ts:993` computes `Math.min(totalPaid, deposit)`).
- **What Remains Unresolved:** Whether a customer who made only a partial payment `<12h` before pickup gets 100% of that partial payment refunded (up to `security_deposit`) or forfeits rental portion first.
- **Technical Consequences:** Pure math change in `cancelBookingForCustomer`, plus potential update to customer-facing cancellation policy copy (`CmsManager.tsx` / `/terms`).
- **Recommended Default:** Retain current formula (`Math.min(totalPaid, deposit)`) until owner confirms/amends it, and ensure published `/terms` matches exact code behavior.
- **Risk If Undecided:** Commercial dispute or mismatch between published terms and executed refunds.
- **Blocks:** **Release** (cannot go live with unverified cancellation refund math).

### Q12 — Partial Goodwill Refunds & Outstanding Balance Impact
- **Exact Question:** *12. Should partial goodwill refunds on a booking that remains active or completed reopen the rental outstanding balance, or be accounted for separately?*
- **Decision Ownership:** Business / Product Owner.
- **Current Approved Policy:** **D06** separates `security_deposit_return` so deposit returns do not reopen `outstandingBalance`, leaving partial goodwill/adjustment refunds open.
- **What Remains Unresolved:** When an admin issues a partial refund on an active/completed booking (without cancelling it), should `outstandingBalance` stay `0` (treating the refund as a commercial discount/adjustment) or reopen as unpaid (`total_amount - netPaid`)?
- **Technical Consequences:** Current `computeBookingPaymentSummary` (`totalRequired - netPaid`) re-opens `outstandingBalance` on any `rental_refund`, which would block vehicle handover (`isFullyPaid = false`) or cause `AccountsManager` to show uncollected debt after a goodwill refund!
- **Recommended Default:** Classify admin goodwill/service refunds explicitly (`refund_purpose: "goodwill_adjustment"`) and exclude them from re-opening collectible `outstandingBalance` on non-cancelled bookings (while deducting from `refundableBalance` and `netRetainedCash`).
- **Risk If Undecided:** Goodwill refunds falsely put settled bookings back into "Unpaid / Uncollected Balance" queues and block handover.
- **Blocks:** Implementation of **Slice 2** (`accounting.ts` refund-purpose rules).

---

## Group 3: Permissions and Reconciliation (`D05` Workflow)

### Q4 — Reconciliation Management Surface (Admin UI vs DBA Runbook)
- **Exact Question:** *4. Should reconciliation be managed through a dedicated Admin UI available to `PAYMENTS_MANAGE` users, or through a controlled Finance/DBA runbook?*
- **Decision Ownership:** Business / Product Owner.
- **Current Approved Policy:** **D05** requires an authorized, audited action to clear `requiresReconciliation`.
- **What Remains Unresolved:** Building an Admin UI workflow in `/admin/accounts` vs DBA/engineering runbooks.
- **Technical Consequences:** Because **D05** blocks vehicle handover whenever `requiresReconciliation` is true, without an Admin UI ops will need engineering/DBA intervention at curbside handover time whenever a duplicate capture or unattributed refund occurs.
- **Recommended Default:** Provide a dedicated **"Resolve Reconciliation" drawer/action in `/admin/accounts`** restricted to `PAYMENTS_MANAGE` (with mandatory audit & evidence), backed by a DBA runbook for bulk historical anomalies.
- **Risk If Undecided:** Handover stalls waiting on manual SQL intervention when a duplicate capture occurs.
- **Blocks:** Implementation of **Slice 5** (reconciliation resolution workflow).

### Q5 — Roles Permitted to Clear Reconciliation Flag
- **Exact Question:** *5. Which roles may resolve a reconciliation issue and clear its blocking flag?*
- **Decision Ownership:** Business / Product Owner.
- **Current Approved Policy:** **D05** requires authorized, audited resolution.
- **What Remains Unresolved:** `PAYMENTS_MANAGE` (any authorized payment admin) vs `superadmin` only vs `manager` + `superadmin` with `PAYMENTS_MANAGE`.
- **Technical Consequences:** Single RBAC guard in the reconciliation resolution API route.
- **Recommended Default:** Require `ADMIN_PERMISSIONS.PAYMENTS_MANAGE` (and optionally `role in ["superadmin", "manager"]`).
- **Risk If Undecided:** Unauthorized clearing of financial anomaly flags or operational bottleneck.
- **Blocks:** Implementation of **Slice 5**.

### Q6 — Mandatory Evidence & Reason Before Clearing Reconciliation
- **Exact Question:** *6. What evidence and audit reason must be mandatory before an issue can be marked resolved?*
- **Decision Ownership:** Business / Product Owner.
- **Current Approved Policy:** **D05** requires an audited action.
- **What Remains Unresolved:** Minimum required evidence fields (e.g., matching `gatewayRefundId` / settlement ref, bank evidence ref, resolution category, notes length).
- **Technical Consequences:** For duplicate/late captures (`D01`/`D02`), clearing could require either an issued refund covering the excess or an explicit documented justification + bank/gateway ref.
- **Recommended Default:** Require `resolutionType` (`"duplicate_refunded"`, `"excess_applied_to_extension"`, `"legacy_refund_attributed"`, `"false_positive_verified"`), external `evidenceRef` (`>= 4` chars), and detailed `notes` (`>= 15` chars), persisted atomically in `AuditLog` (`before_state`/`after_state`).
- **Risk If Undecided:** Weak audit trail allowing flags to be cleared without verifying financial resolution.
- **Blocks:** Implementation of **Slice 5**.

### Q13 — Scope of Actions Blocked by `requiresReconciliation`
- **Exact Question:** *13. Should a reconciliation flag block only new refund initiation, or are there any additional financial actions that must be blocked? Already-disbursed refunds must still be recorded accurately.*
- **Decision Ownership:** Business / Product Owner.
- **Current Approved Policy:** **D05** already approves blocking **vehicle handover (`active`)**. Already-disbursed refunds must still be recorded accurately.
- **What Remains Unresolved:** Whether `requiresReconciliation` should also block `create-order`, manual offline settlement (`manual`), customer UPI UTR submission (`customer/payments`), or trip extension (`extendBookingSafe`), and whether the duplicate-capture overpayment refund itself is allowed through the reconciliation refund action.
- **Technical Consequences:** Allowing a targeted "Refund Excess / Reconcile Capture" action (explicitly targeting the duplicate `pay_*` ID) prevents a deadlock where `requiresReconciliation` blocks the very refund needed to resolve a `D01`/`D02` overpayment!
- **Recommended Default:** Block **vehicle handover (`active`)**, **new `create-order` / customer payments**, and **standard `/refund`**, while permitting: (a) recording incoming gateway webhooks (`refund.processed`/`failed`, `payment.captured`), and (b) explicit `PAYMENTS_MANAGE` reconciliation-refund targeting the flagged `pay_*` capture.
- **Risk If Undecided:** Deadlock where an admin cannot refund a `D01` duplicate capture because `requiresReconciliation` blocks `/refund`.
- **Blocks:** Implementation of **Slice 2**, **Slice 3**, and **Slice 5**.

---

## Group 4: Booking Lifecycle & Post-Trip Flows

### Q17 — Automatic Expiry Timeout for Unpaid `pending` Bookings
- **Exact Question:** *17. Should unpaid `pending` bookings automatically expire after a defined timeout? If yes, what should that timeout be?*
- **Decision Ownership:** Business / Product Owner.
- **Current Approved Policy:** None (`src/app/api/v1/cron/expire-pending/route.ts` and `src/server/booking/cleanup.ts` exist with a hardcoded `30`-minute default TTL, but cron scheduling and interaction with `pending_verification` UPI UTRs / `handover_cod` are unconfirmed).
- **What Remains Unresolved:** Whether auto-expiry is active in production, the exact TTL (e.g., 15 vs 30 vs 60 min), and ensuring `handover_cod` or `pending_verification` UPI bookings are NOT auto-expired while awaiting desk handover / admin UTR check.
- **Technical Consequences:** Currently `cleanup.ts` expires **any** `pending` booking older than 30 min without checking `pending_verification` payments or `handover_cod`, and without `FOR UPDATE` locking!
- **Recommended Default:** Keep 30-minute auto-expiry strictly for unpaid `pending` bookings that have **no** `captured`/`successful`/`pending_verification` payments and are **not** marked `handover_cod`, using `FOR UPDATE` locks and closing open Razorpay `order_*` rows.
- **Risk If Undecided:** Either inventory stays locked indefinitely by abandoned checkouts OR valid `handover_cod` / UTR-pending reservations are silently expired by cron.
- **Blocks:** **Release** (and `I01` cleanup hardening in **Slice 4**).

### Q18 — Deferring `notifyBookingConfirmed` Until Payment Settlement
- **Exact Question:** *18. Should the final `notifyBookingConfirmed` notification be sent only after successful payment settlement?*
- **Decision Ownership:** Business / Product Owner (customer messaging).
- **Current Approved Policy:** None (`createBookingSafe` at `src/server/booking/index.ts:431` sends `notifyBookingConfirmed` immediately on unpaid `pending` creation, and `verify`/`webhook` send it again on payment capture).
- **What Remains Unresolved:** Confirm suppressing `notifyBookingConfirmed` on `pending` creation (replacing with "Reservation Held — Complete Payment" or sending nothing until `confirmed`) and sending `notifyBookingConfirmed` strictly once on `pending -> confirmed`.
- **Technical Consequences:** Eliminates false "Booking Confirmed" SMS/WhatsApp/Email for unpaid abandoned checkouts and eliminates duplicate notifications when customer pays.
- **Recommended Default:** Send `notifyBookingConfirmed` **only** upon `pending -> confirmed` transition (`bookingClaim.count > 0` in `verify`, `webhook`, `admin UTR approve`, `manual settlement`), and emit an "Awaiting Payment" notification (or no confirmation) at `pending` creation.
- **Risk If Undecided:** Customers receive "Booking Confirmed" messages for unpaid bookings and receive duplicate alerts.
- **Blocks:** **Slice 3** (`bookingClaim.count > 0` notification gating) & **Release**.

### Q19 — Permitted Admin Booking Status Transitions & Checks
- **Exact Question:** *19. What booking-status transitions should admins be permitted to perform, and which transitions require payment and KYC checks?*
- **Decision Ownership:** Business / Product Owner (`transitions.ts` defines a strict matrix, but `status/route.ts` ignores it).
- **Current Approved Policy:** **D05** blocks `active` transition if `requiresReconciliation` is true; `AGENTS.md` Rule 6 enforces KYC gate at handover (`confirmed -> active`).
- **What Remains Unresolved:** Whether admins can ever reopen `cancelled`/`completed`/`expired` bookings (e.g., superadmin-only emergency override with reason, or strictly forbidden), whether `pending -> active` direct jump (skipping `confirmed`) is allowed when collecting payment + KYC at desk, and whether `active -> completed` requires `end_odometer` / `end_fuel_level` / zero outstanding balance.
- **Technical Consequences:** Directly defines the allowlist enforced in `PATCH /api/v1/admin/bookings/[id]/status` (`PR-SEC-001-H06`).
- **Recommended Default:** Enforce `ALLOWED_BOOKING_TRANSITIONS` (`pending -> confirmed|cancelled|expired`, `confirmed -> active|cancelled`, `active -> completed|cancelled`; terminal states `completed`, `cancelled`, `expired` immutable), require KYC + full payment + `!requiresReconciliation` for `active`, and require return odometer/fuel for `completed`.
- **Risk If Undecided:** Admins can continue reopening cancelled/refunded bookings or skipping KYC/payment checks.
- **Blocks:** Implementation of **Slice 4** (`PR-SEC-001-H06`).

### Q20 — Separate Extra-Kilometre / Damage Post-Trip Settlement Flow
- **Exact Question:** *20. If a booking has an outstanding post-trip amount, should it use a separate extra-kilometre/damage settlement flow rather than the normal booking checkout flow?*
- **Decision Ownership:** Business / Product Owner.
- **Current Approved Policy:** None (`create-order` currently permits `completed` bookings if `outstandingBalance > 0`, while `extendBookingSafe` increments `total_amount`).
- **What Remains Unresolved:** Whether `create-order` / `customer/payments` should block `completed` bookings (`400`) and handle extra-km/damage deductions against `security_deposit` in a dedicated post-trip settlement workflow.
- **Technical Consequences:** Separating post-trip charges avoids mixing deposit forfeiture/extra-km deductions with rental `total_amount` and deposit returns (`D06`).
- **Recommended Default:** Block standard `create-order` on `completed` bookings unless explicitly opened for an approved post-trip balance/extension; design extra-km/damage settlement as a dedicated post-trip ledger adjustment before `D06` deposit return.
- **Risk If Undecided:** Confusing post-trip balances and overlap between `D06` deposit returns and extra charges.
- **Blocks:** Post-trip feature enhancement (non-blocking for Core Security Slices 1–4 if `completed` checkout behavior is clarified).

---

## Group 5: Customer Communication & Operational Alerts

### Q1 — Customer Notification Timing on Duplicate Capture
- **Exact Question:** *1. Should a customer receive an immediate notification when a duplicate capture is detected, or only after Finance has reviewed it?*
- **Decision Ownership:** Business / Product Owner.
- **Current Approved Policy:** **D01** (duplicate capture preserved & manually reviewed; notification timing explicitly deferred).
- **What Remains Unresolved:** Immediate "Duplicate payment detected — under review" message vs silence until Finance initiates refund.
- **Technical Consequences:** No email/SMS/WhatsApp template exists for duplicate captures today; adding immediate notification requires an idempotent flag (`metadata.duplicate_notified_at`).
- **Recommended Default:** Suppress duplicate `notifyBookingConfirmed` immediately; alert Finance immediately, and notify customer once Finance reviews/initiates refund (or send a clear "duplicate charge under review" receipt if owner prefers).
- **Risk If Undecided:** Customer either gets a confusing second "Booking Confirmed" email or zero communication after being debited twice.
- **Blocks:** Implementation of **Slice 5** notification step & **Release**.

### Q2 — Operational Alert Destination for Reconciliation Exceptions
- **Exact Question:** *2. Where should late captures and other reconciliation exceptions alert the operations team: Admin Accounts dashboard, Finance email, Slack, or another approved channel?*
- **Decision Ownership:** Business / Product Owner.
- **Current Approved Policy:** **D02** (acknowledge `200 OK` and log exceptional events; alert destination explicitly deferred).
- **What Remains Unresolved:** Which channels receive active alerts when `DUPLICATE_CAPTURE_*`, `LATE_CAPTURE_ON_CANCELLED_BOOKING`, `WEBHOOK_UNMATCHED_*`, or `WEBHOOK_REFUND_FAILED_ALERT` fire.
- **Technical Consequences:** Admin Accounts UI banner/queue uses DB state (`requiresReconciliation`); `ADMIN_ALERT_EMAIL` already exists in `src/server/notifications/index.ts:13`.
- **Recommended Default:** Surface high-visibility exception queue in **Admin Accounts (`/admin/accounts`)** AND send idempotent email alert to `ADMIN_ALERT_EMAIL` (Resend) when configured.
- **Risk If Undecided:** Because webhook returns `200 OK` (`D02`), silent DB-only logs could go unnoticed without active ops alerting.
- **Blocks:** Implementation of **Slice 5** / **Slice 6** & **Release**.

### Q3 — Resolution SLA Owner for Reconciliation Exceptions
- **Exact Question:** *3. Who owns the resolution SLA for reconciliation exceptions?*
- **Decision Ownership:** Business / Product Owner (organizational operations).
- **Current Approved Policy:** None.
- **What Remains Unresolved:** Named team/role and target turnaround SLA (e.g., Finance Ops within 4 business hours / 24h) for resolving `D01`/`D02` exceptions and failed refunds.
- **Technical Consequences:** Non-code operational runbook requirement (`release-gate` item 10: named operator & monitoring).
- **Recommended Default:** Assign Finance / `PAYMENTS_MANAGE` lead with a defined SLA documented in the Ops Runbook prior to production release.
- **Risk If Undecided:** Unattended duplicate charges or `refund.failed` alerts causing customer chargebacks.
- **Blocks:** **Release** (`PR-REL-001`).

---

## Group 6: Reporting and Accounting

### Q21 — Removing Hardcoded Simulated Revenue Floors in Dashboard API
- **Exact Question:** *21. Should the hardcoded fallback revenue values in the admin revenue dashboard be removed in favour of ledger-derived figures?*
- **Decision Ownership:** Business / Product Owner (confirm removing demo placeholders).
- **Current Approved Policy:** None (`src/app/api/v1/admin/dashboard/revenue/route.ts:61-86` returns hardcoded numbers for 30D/12M and empty-day 7D).
- **What Remains Unresolved:** Owner confirmation to remove all fake/hardcoded figures and compute 7D, 30D, and 12M strictly from `tbl_payments`.
- **Technical Consequences:** Hardcoded revenue numbers mislead admins on live financial performance and mask real data gaps.
- **Recommended Default:** Remove all hardcoded fallback figures immediately; compute 7D/30D/12M from real `tbl_payments` (`captured`/`successful` minus completed refunds) and enforce `ADMIN_PERMISSIONS.PAYMENTS_VIEW`.
- **Risk If Undecided:** Production Admin Dashboard displays fabricated ₹980k–₹3.2M weekly/monthly revenue figures.
- **Blocks:** Implementation of **Slice 6** & **Release**.

### Q22 — Approved Reporting Treatment of Exceptional & Deposit Items
- **Exact Question:** *22. What is the approved reporting treatment for duplicate captures, pending Finance payouts, failed refunds and security-deposit returns?*
- **Decision Ownership:** Business / Product Owner + Finance.
- **Current Approved Policy:** **D01** (preserve duplicate captures), **D03** (pending Finance payouts not counted as completed refunds), **D06** (deposit returns separate from rental refunds).
- **What Remains Unresolved:** Exact KPI card labels, CSV export columns, and whether `Net Realized Revenue` in Admin Accounts/Dashboard excludes `security_deposit` held vs returned and highlights `Excess / Unreconciled Funds` separately from rental revenue.
- **Technical Consequences:** Determines exact SQL aggregate projections and `AccountsManager.tsx` KPI/CSV columns in **Slice 6**.
- **Recommended Default:** Report distinctly in Admin Accounts KPIs & CSV exports: (1) `Gross Settled Collections` (rental + deposit + any flagged duplicate captures shown with an `Unreconciled Excess` sub-metric), (2) `Rental Refunds Completed`, (3) `Security Deposits Returned`, (4) `Pending Refunds / Finance Payouts`, (5) `Failed Refunds (Action Required)`, and (6) `Net Retained Cash`.
- **Risk If Undecided:** Finance reports mix customer security deposits, duplicate captures, and failed refunds into net revenue.
- **Blocks:** Implementation of **Slice 6** (reporting/CSV updates).

---

## Group 7: Partial Multi-Chunk Cancellation Failure *(Added via `PR-SEC-002-REVIEW` / `GAP-SEC-004`)*

### Q23 — Partial Multi-Chunk Refund Failure During Cancellation
- **Exact Question:** *23. When a cancellation refund spans multiple payments (e.g., Chunk 1: ₹3,000 succeeds or is `pending` at Razorpay; Chunk 2: ₹2,000 fails synchronously or throws), should the system abort the cancellation or complete the cancellation with an outstanding Finance resolution queue?*
- **Decision Ownership:** Business / Product Owner (policy) + Finance Ops (exception workflow).
- **Current Approved Policy:** None (`PR-SEC-002-REVIEW` discovered that `admin/refund:434` currently cancels and returns `200 OK` on mixed sync failure, while aborting cancellation without flagging `requiresReconciliation` drops `netPaid` and corrupts customer retry tier math at `booking/index.ts:972`).
- **What Remains Unresolved:** **Option A** (Abort cancellation, hold car, flag `requiresReconciliation`, prevent blind retry until Finance resolves Chunk 2) vs **Option B** (Complete cancellation immediately releasing car, record `tbl_cancellations.refund_amount = committedSum` with `processed_at = null`, queue remaining failed chunk for Finance recovery/payout, and prevent duplicate refunds).
- **Recommended Default (`PROPOSED — NOT APPROVED`):** Option A for immediate `SLICE-01` containment unless Owner approves Option B paired with `SLICE-05` Finance recovery queue (see full comparison in [OWNER_DECISIONS_Q1_Q23_PR_PAY_003.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/OWNER_DECISIONS_Q1_Q23_PR_PAY_003.md)).
- **Blocks:** Finalization of **Slice 1** (`C02` mixed-failure resolution), **Slice 5** (`D03`/recovery), and **Release (`PR-REL-001`)**.
