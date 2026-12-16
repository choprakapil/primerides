# PrimeRides — Consolidated Owner Payment Policy Decisions (Q1–Q23)

**Document ID:** `PR-PAY-003-CONSOLIDATED`  
**Related Workstreams:** `PR-PAY-003`, `PR-SEC-001` (`BLOCK RELEASE`), `PR-SEC-002` (`FINAL PLAN`), `PR-SEC-002-REVIEW` (`APPROVE WITH CONDITIONS`)  
**Status:** **6 Approved Core Decisions (`D01–D06`) + 23 Owner Selections (`Q1–Q23`, 2026-12-04) Recorded | Detailed Engineering Specifications & Thresholds Pending — NO IMPLEMENTATION AUTHORIZED**  
**Workspace Reference:** `/Users/apple/Downloads/Primerides/primerides-step2a` (`step2a/reconciled-payment-security` @ `4e8b4dd381020921a71b27a89da67be03afe173c`)

> **Strict Governance Notice:** This is a business and operational decision document only. All recommended defaults marked **`PROPOSED — NOT APPROVED`** are engineering suggestions and **must not** be implemented as approved business policy until signed off in Section 7 below. No application code, database schema, test, environment, payment, or deployment change is authorized by this document.

---

## 1. Executive Summary

During payment-security auditing (`PR-SEC-001`), state-machine analysis (`PR-PAY-002`), owner policy intake (`PR-PAY-003`), remediation planning (`PR-SEC-002`), and independent adversarial review (`PR-SEC-002-REVIEW`), the PrimeRides engineering team established:

- **6 Core Business Policies Already Approved (`D01–D06`):** How duplicate captures, post-cancellation late captures, offline refunds, admin refund RBAC, reconciliation handover blocks, and security-deposit returns work. These six policies are **locked and preserved without modification**.
- **23 Remaining Business & Operational Clarifications (`Q1–Q23`):** Practical operational questions spanning notifications, reconciliation resolution, Finance payouts, partial cancellation refund failures (`Q23`), checkout vs pending UTRs, booking expiry, status transitions, invoicing/mobile parity, and financial reporting. Note that **Q23** was newly identified during `PR-SEC-002-REVIEW` (`GAP-SEC-004`).

Answering **Q1–Q23** in Section 7 unblocks the remaining implementation slices (`SLICE-01` through `SLICE-06`), Razorpay staging validation (`PR-PAY-001`), and production release readiness (`PR-REL-001`).

---

## 2. Preserved Approved Owner Decisions (`D01–D06`)

The following six decisions from [OWNER_POLICY_DECISIONS_PR_PAY_003.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/OWNER_POLICY_DECISIONS_PR_PAY_003.md) are **already approved** and remain unchanged:

| ID | Approved Decision Summary | Non-Negotiable Engineering Implications | Related Pending Questions |
|---|---|---|---|
| **D01** | **Duplicate Captures:** Preserve all genuine gateway captures; never mark a valid gateway capture `failed` just because the booking is already settled; flag extra capture for reconciliation & manual refund only (no auto-refund). | Settlement (`verify` & `webhook`) must transition captured payments (including captures on superseded `failed` order rows) to settled status with `reconciliation_required: true`, keep them in `grossCaptured` & `refundableBalance`, suppress duplicate booking-confirmed emails, and block handover/standard refunds until reviewed. | `Q1`, `Q2`, `Q4`, `Q5`, `Q6`, `Q13`, `Q22` |
| **D02** | **Late Capture After Cancellation (and Expiry):** Keep booking `cancelled` (or `expired`), never reactivate or re-allocate the car, preserve genuine capture + flag reconciliation, and acknowledge webhook durably (`200 OK`). | Remove `400`/`409` webhook rejections that discard late captures and trigger 24h Razorpay retry storms; preserve capture + `tbl_cancellations` intact; keep rental `outstandingBalance = 0` on cancelled/expired bookings; require manual Finance refund/resolution. | `Q2`, `Q3`, `Q4`, `Q5`, `Q6`, `Q13` |
| **D03** | **Cash, POS & Manual UPI Refunds:** Cancel booking per policy and create a pending Finance payout request; never send offline transaction references to Razorpay; record payout proof upon Finance completion. | Enforce fail-closed `gateway === "razorpay"` + `/^pay_[A-Za-z0-9]+$/` validation so Razorpay APIs (and dev/test `rfnd_sim_*` stubs) never touch offline payments; keep `pendingRefunds` separate from `completedRefunds` / `netPaid` until Finance completes payout (`FINANCE_PAYOUT_COMPLETED`). | `Q7`, `Q8`, `Q9`, `Q10`, `Q22`, `Q23` |
| **D04** | **Admin Refund Permission:** `PAYMENTS_MANAGE` is mandatory to initiate admin refunds; `BOOKINGS_MANAGE` alone is never sufficient. | Enforce `PAYMENTS_MANAGE` server-side on `POST /api/v1/admin/bookings/[id]/refund` (and RBAC on dry-cancellations of paid bookings & `/api/v1/admin/audit`), not merely by hiding the button in `BookingsManager`. | `Q5`, `Q8` |
| **D05** | **Reconciliation Handover Gate:** Any unresolved `requiresReconciliation` condition blocks vehicle handover (`active`) server-side under DB row locks; only an authorized, audited action (never a webhook) may clear it. | `PATCH /api/v1/admin/bookings/[id]/status` must check `requiresReconciliation` inside `tbl_bookings FOR UPDATE` tx; webhooks can set the flag on anomalies but never clear it; clearing requires financial resolution plus an authorized audit record. | `Q4`, `Q5`, `Q6`, `Q13`, `Q23` |
| **D06** | **Security-Deposit Accounting:** Classify deposit returns as `security_deposit_return` (never `rental_refund`); returning a deposit after a completed trip must not reopen rental `outstandingBalance`. | Separate `completedDepositReturns` from `completedRentalRefunds` inside `accounting.ts` (`netPaid` for rental balance & `isFullyPaid` stay intact after deposit return, while `refundableBalance` decreases safely); enforce `completed` booking + cap `<= security_deposit`. | `Q12`, `Q20`, `Q22` |

---

## 3. All 23 Pending Owner Questions (`Q1–Q23`)

### Group 1 — Customer Notifications, Reconciliation Alerts & Resolution SLA

#### Q1 — Customer Notification Timing on Duplicate Capture
- **Original Question:** *1. Should a customer receive an immediate notification when a duplicate capture is detected, or only after Finance has reviewed it?*
- **Why Needed:** Customers debited twice see bank alerts immediately; no duplicate-capture email/WhatsApp template exists yet, and current webhook/verify logic can emit confusing duplicate "Booking Confirmed" messages.
- **Technical / Security / Accounting Implications:** Requires idempotent notification guard (`metadata.duplicate_notified_at`), suppression of `notifyBookingConfirmed` on duplicate captures (`D01`), and approved customer copy.
- **Options:**
  - **Option 1A:** Send an immediate calm acknowledgment ("Booking confirmed; duplicate charge detected and queued for Finance review") using `metadata.duplicate_notified_at` for one-time delivery, plus a second notice when Finance issues the refund.
  - **Option 1B:** Alert Finance immediately and notify the customer only after Finance has reviewed and initiated the refund (or explains why settlement wasn't duplicate).
  - **Option 1C:** Send immediate SMS/WhatsApp + email only above a review delay threshold (e.g., if unresolved after 2 hours).
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 1A or 1B — suppress duplicate `notifyBookingConfirmed` immediately, alert Finance immediately, and notify customer once Finance reviews/initiates refund (or send a clear immediate receipt if customer panic/chargebacks are a concern).**
- **Consequences:** Immediate notice reduces chargebacks/support calls but requires approved customer wording; delayed notice avoids confusing messages on transient bank/gateway oddities but risks customer chargeback anxiety during manual review.
- **Dependencies:** Relates to `Q2` (alert channel), `Q3` (SLA turnaround), `Q18` (`notifyBookingConfirmed` suppression).
- **Blocks:** `SLICE-05` (notification behavior), **Staging (`PR-PAY-001`) / Production Release (`PR-REL-001`)**.

#### Q2 — Operational Alert Destination for Reconciliation Exceptions
- **Original Question:** *2. Where should late captures and other reconciliation exceptions alert the operations team: Admin Accounts dashboard, Finance email, Slack, or another approved channel?*
- **Why Needed:** Under `D02`, Razorpay late/duplicate/unmatched capture webhooks return `200 OK` so Razorpay stops retrying (`GAP-SEC-007`). Without an active alert channel, real captured customer money could sit unnoticed in DB logs.
- **Technical / Security / Accounting Implications:** Admin UI banners read DB `requiresReconciliation` / `AuditLog`; email alerts can use `ADMIN_ALERT_EMAIL` (`src/server/notifications/index.ts:13`); Slack/webhook adds an external integration secret.
- **Options:**
  - **Option 2A:** High-visibility queue/badge in Admin Accounts (`/admin/accounts`) + automated email alert to `ADMIN_ALERT_EMAIL`.
  - **Option 2B:** Admin Accounts UI queue + dedicated Finance email distribution list + Slack/webhook channel.
  - **Option 2C:** Admin Accounts UI queue only (pull-based daily check by Finance).
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 2A — Admin Accounts UI exception queue + automated idempotent email alert to `ADMIN_ALERT_EMAIL`.**
- **Consequences:** Pull-only UI (`2C`) risks missed late captures (`D02`); `2A` ensures push alerting using existing Resend infrastructure; `2B` requires Slack webhook provisioning.
- **Dependencies:** `Q1`, `Q3`, `Q4`, `Q23`.
- **Blocks:** `SLICE-05` / `SLICE-06` alerting, **Staging / Production Release (`PR-REL-001`)**.

#### Q3 — Resolution SLA Owner for Reconciliation Exceptions
- **Original Question:** *3. Who owns the resolution SLA for reconciliation exceptions?*
- **Why Needed:** Release gate (`release-gate/SKILL.md`) requires a named operational owner and monitoring response SLA for payment anomalies and failed refunds before live launch.
- **Technical / Security / Accounting Implications:** Non-code operational runbook requirement; feeds SLA escalation timers / aging badges in `/admin/accounts`.
- **Options:**
  - **Option 3A:** Finance Lead (`PAYMENTS_MANAGE`) with strict business-hours SLA (e.g., review within 4 business hours / 24h max).
  - **Option 3B:** Operations Manager (`superadmin` escalation for unresolved >24h).
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 3A — Assign Finance / `PAYMENTS_MANAGE` lead with a defined SLA documented in the Ops Runbook before launch.**
- **Consequences:** Without an explicit SLA owner, duplicate captures (`D01`), late captures (`D02`), and `refund.failed` events can trigger card chargebacks.
- **Dependencies:** `Q2`, `Q4`, `Q5`.
- **Blocks:** **Production Release (`PR-REL-001`)**.

#### Q18 — Deferring `notifyBookingConfirmed` Until Payment Settlement
- **Original Question:** *18. Should the final `notifyBookingConfirmed` notification be sent only after successful payment settlement?*
- **Why Needed:** Currently `createBookingSafe` (`src/server/booking/index.ts:431`), `POST /api/v1/bookings` (`route.ts:81`), `BookingsListClient.tsx`, and mobile UI tell customers their booking is `"confirmed"` immediately on unpaid `pending` creation—and `verify`/`webhook` send `notifyBookingConfirmed` again on capture.
- **Technical / Security / Accounting Implications:** Must suppress `notifyBookingConfirmed` inside `createBookingSafe` for unpaid bookings (`bookingClaim.count > 0` gate in `settlement.ts`, `verify`, `webhook`, `manual`, `admin/payments/[id]/verify`), plus optional "Reservation Held — Awaiting Payment" message and UI copy alignment (`GAP-ADV-005`). Also affects walk-in vs `handover_cod` reservation wording.
- **Options:**
  - **Option 18A:** Send `notifyBookingConfirmed` strictly once upon payment settlement (`pending -> confirmed`), and emit a short "Reservation Held — Complete Payment" notice (or no email/WhatsApp confirmation) at `pending` creation; treat `handover_cod` with an explicit "Scheduled for Curbside Payment" notice rather than "Confirmed Paid".
  - **Option 18B:** Keep current confirmation email on creation and only suppress duplicates on `verify`/`webhook`.
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 18A — Send `notifyBookingConfirmed` only when `bookingClaim.count > 0` settles `pending -> confirmed`.**
- **Consequences:** `18A` stops unpaid/abandoned checkouts from receiving "Booking Confirmed" legal/customer promises; `18B` leaves unpaid customers believing they hold confirmed rides.
- **Dependencies:** `Q1`, `Q17` (`handover_cod` handling).
- **Blocks:** `SLICE-03` (notification gating implementation), `SLICE-06` (UI copy), **Production Release (`PR-REL-001`)**.

---

### Group 2 — Reconciliation Workflow, Access Control & Audit Evidence

#### Q4 — Reconciliation Management Surface (Admin UI vs DBA Runbook)
- **Original Question:** *4. Should reconciliation be managed through a dedicated Admin UI available to `PAYMENTS_MANAGE` users, or through a controlled Finance/DBA runbook?*
- **Why Needed:** Under approved **`D05`**, any `requiresReconciliation` anomaly blocks curbside vehicle handover (`active`). Without an operational surface, ops cannot resolve duplicate captures or conflicting refunds without engineering/SQL downtime.
- **Technical / Security / Accounting Implications:** Admin UI requires a new drawer in `AccountsManager.tsx` + `POST /api/v1/admin/payments/reconcile` API (`SLICE-05`); DBA runbook saves UI work initially but requires engineering intervention during live handovers.
- **Options:**
  - **Option 4A:** Build a dedicated **"Resolve Reconciliation" drawer & exception queue in `/admin/accounts`** (`SLICE-05`), plus keep a DBA runbook for bulk historical migrations.
  - **Option 4B:** Controlled Finance/DBA SQL runbook only for initial launch (deferring Admin UI).
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 4A — Dedicated Admin Accounts reconciliation queue & resolution drawer + DBA runbook backup.**
- **Consequences:** `4A` empowers Finance ops cleanly with `tbl_audit_logs` traceability; `4B` risks handover delays waiting on engineers.
- **Dependencies:** `Q2`, `Q5`, `Q6`, `Q13`, `Q23`.
- **Blocks:** `SLICE-05` implementation.

#### Q5 — Roles Permitted to Clear Reconciliation Flag
- **Original Question:** *5. Which roles may resolve a reconciliation issue and clear its blocking flag?*
- **Why Needed:** `D05` requires clearing `requiresReconciliation` via an authorized, audited action. The codebase has roles (`superadmin`, `manager`, `staff`, etc.) and granular `ADMIN_PERMISSIONS` (`PAYMENTS_MANAGE`, `PAYMENTS_VIEW`, etc.).
- **Technical / Security / Accounting Implications:** Enforced server-side in `POST /api/v1/admin/payments/reconcile` and UI action visibility in `AccountsManager.tsx`.
- **Options:**
  - **Option 5A:** Any admin holding `ADMIN_PERMISSIONS.PAYMENTS_MANAGE`.
  - **Option 5B:** Restricted to `superadmin` and `manager` roles that also hold `PAYMENTS_MANAGE`.
  - **Option 5C:** `superadmin` only.
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 5A or 5B — Require `ADMIN_PERMISSIONS.PAYMENTS_MANAGE` (and optionally restrict to `superadmin`/`manager` if non-finance support holds `PAYMENTS_MANAGE`).**
- **Consequences:** Too broad risks unvetted clearing of handover blocks; `superadmin` only (`5C`) risks single-person bottlenecks at handover time.
- **Dependencies:** `Q4`, `Q6`, `Q8` (Finance role alignment).
- **Blocks:** `SLICE-05` implementation.

#### Q6 — Mandatory Evidence & Financial Resolution Before Clearing Reconciliation
- **Original Question:** *6. What evidence and audit reason must be mandatory before an issue can be marked resolved?*
- **Why Needed:** Both `PR-PAY-003-D05` and QA review (`GAP-QA-06`) identified a dangerous bypass risk: if clearing `requiresReconciliation` only writes a timestamp (`reconciliation_resolved_at`) without checking financial balance state, an admin could clear a `₹10,000` duplicate capture on a `₹5,000` booking without refunding or accounting for the extra `₹5,000`!
- **Technical / Security / Accounting Implications:** `computeBookingPaymentSummary` and `POST /api/v1/admin/payments/reconcile` must enforce both **audit metadata** (`resolutionType`, `evidenceRef`, `notes`) AND **underlying financial state consistency** (e.g., excess capture refunded/credited, or approved accounting exception type).
- **Options:**
  - **Option 6A (Financial + Audit Enforced):** Require (1) resolved underlying imbalance (excess refunded so `netPaid === totalRequired` for `D01` duplicate capture, OR cancellation completed for `D02`, OR explicit `"excess_retained_with_customer_consent"` / `"extension_applied"` adjustment) **AND** (2) `resolutionType`, external `evidenceRef` (`>= 4` chars), and detailed `notes` (`>= 15` chars).
  - **Option 6B (Audit-Only Override):** Require `resolutionType`, `evidenceRef`, and `notes` and trust the authorized admin to verify financial state externally before clearing.
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 6A — Enforce financial precondition (no unaddressed excess/shortfall) plus mandatory `resolutionType`, `evidenceRef` (`>= 4` chars), and `notes` (`>= 15` chars) in `tbl_audit_logs`.**
- **Consequences:** `6A` eliminates accidental/premature unblocking of unrefunded duplicate captures (`GAP-QA-06`); `6B` relies purely on operator discipline.
- **Dependencies:** `Q4`, `Q5`, `Q13`, `Q23`.
- **Blocks:** `SLICE-05` implementation.

#### Q13 — Scope of Actions Blocked by `requiresReconciliation`
- **Original Question:** *13. Should a reconciliation flag block only new refund initiation, or are there any additional financial actions that must be blocked? Already-disbursed refunds must still be recorded accurately.*
- **Why Needed:** `D01` and `D05` approve blocking standard refunds and vehicle handover (`active`). However, leaving `create-order`, `manual` entry, `customer/payments` UTR, or `extendBookingSafe` open while a booking is flagged anomalous could compound payment corruption. Meanwhile, blocking *every* refund would create a deadlock preventing Finance from refunding the duplicate `D01` capture itself!
- **Technical / Security / Accounting Implications:** Must explicitly distinguish: (1) **Blocked actions** while `requiresReconciliation === true`, (2) **Always-allowed webhook/truth ingestion** (`refund.processed`, `refund.failed`, `payment.captured`), and (3) **Authorized reconciliation-refund action** targeting the specific excess/late `pay_*` capture (`D01`/`D02`).
- **Options:**
  - **Option 13A:** Block: handover (`active`), standard `/refund`, `create-order`, `customer/payments` (UTR/COD), `manual` settlement, and `extendBookingSafe`. Always allow: incoming webhooks (`200 OK`) and a targeted `PAYMENTS_MANAGE` **"Reconcile & Refund Capture"** action.
  - **Option 13B:** Block only handover (`active`) and standard `/refund`; permit customer checkout/extensions and targeted reconciliation refunds.
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 13A — Block handover, standard refunds, new checkouts/manual payments, and extensions while flagged; always ingest webhooks and allow targeted `PAYMENTS_MANAGE` reconciliation refunds on the anomalous capture.**
- **Consequences:** `13A` stops further money/state drift on broken bookings while avoiding the `D01` refund deadlock.
- **Dependencies:** `Q4`, `Q5`, `Q6`, `Q23`.
- **Blocks:** `SLICE-02` (`accounting.ts`/guard), `SLICE-03` (`create-order`/`extend`), `SLICE-05` (`/reconcile`).

---

### Group 3 — Customer Cancellation & Finance Payout Controls

#### Q7 — Customer Self-Cancellation on Offline-Paid Bookings (`cash`, `POS`, `manual UPI`)
- **Original Question:** *7. Should customers be allowed to self-cancel bookings paid by cash, POS or manual UPI, with the system creating a pending Finance payout request, or should those cancellations require support/admin handling?*
- **Why Needed:** Under **`D03`**, offline refunds must never hit Razorpay and must use a Finance payout workflow (`C03`). Until `SLICE-05` implements Finance payouts, the early `C03` safety guard (`GAP-SEC-001`) rejects offline self-cancel with `409 Conflict`. `SLICE-05` needs the permanent customer-facing rule.
- **Technical / Security / Accounting Implications:** Self-cancel requires UI to explain offline payout expectations (and optionally collect UPI/bank details or advise Finance contact) cleanly inside `DELETE /api/v1/bookings/[id]`. Support-only avoids self-service payout UX complexity but delays releasing the car when a customer wants to cancel last minute.
- **Options:**
  - **Option 7A:** Allow self-cancel (`DELETE /api/v1/bookings/[id]`): cancel booking per tier rules, release car immediately, create `pending` Finance payout row (`finance_offline_payout`), and notify customer + Finance.
  - **Option 7B:** Block self-cancel (`409` / `422`) for offline-paid bookings and direct customer to Support/Admin, so Admin/Finance captures bank/UPI payout details during cancellation.
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 7A — Allow customer self-cancel, release inventory per policy, queue `pending` Finance payout, and alert Finance + customer.**
- **Consequences:** `7A` releases fleet inventory automatically; `7B` avoids collecting bank/UPI payout coordinates before canceling. *(Note: mixed gateway + offline bookings also follow `Q10` + `Q23`.)*
- **Dependencies:** `Q8`, `Q9`, `Q10`, `Q23`.
- **Blocks:** `SLICE-05` (`C03` / `D03` customer self-cancel path) and **Staging / Production Release (`PR-REL-001`)**.

#### Q8 — Finance Payout Approval & Completion Permissions
- **Original Question:** *8. Which permission should authorize Finance payout approval and actual payout completion?*
- **Why Needed:** `D04` established `PAYMENTS_MANAGE` for *initiating* admin refunds, explicitly deferring who can *complete* actual bank/UPI/cash disbursements under `D03`.
- **Technical / Security / Accounting Implications:** Zero schema change if using `PAYMENTS_MANAGE` (and/or role check); adding a dedicated RBAC permission (e.g., `finance.payouts_complete`) requires updating `ADMIN_PERMISSIONS` (`src/server/auth/rbac.ts`) and staff permission UI (`StaffManager.tsx`).
- **Options:**
  - **Option 8A:** `ADMIN_PERMISSIONS.PAYMENTS_MANAGE`.
  - **Option 8B:** `PAYMENTS_MANAGE` AND `role in ["superadmin", "manager"]`.
  - **Option 8C:** Dedicated new RBAC permission `FINANCE_PAYOUTS_COMPLETE` (superadmin-assigned).
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 8A (or 8B) — Require `ADMIN_PERMISSIONS.PAYMENTS_MANAGE` (with optional role restriction to `superadmin`/`manager`).**
- **Consequences:** Granular permission prevents front-desk payment verifiers from finalizing cash/NEFT disbursements without explicit grant.
- **Dependencies:** `Q5`, `Q7`, `Q9`.
- **Blocks:** `SLICE-05` (`POST /api/v1/admin/payments/payouts/[id]/complete`).

#### Q9 — Second-Person Approval & Mandatory Payout Proof
- **Original Question:** *9. Should the payout require a second-person approval, and what proof/reference is mandatory before marking it completed?*
- **Why Needed:** Offline payouts cannot be verified against a Razorpay webhook, creating high risk of fraudulent/mistaken completion or duplicate reference entry without strong server-side controls (`T-OFF-02`).
- **Technical / Security / Accounting Implications:** Enforced in `POST /api/v1/admin/payments/payouts/[id]/complete` inside `tbl_bookings FOR UPDATE`: mandatory schema validation on proof inputs, unique external `payoutReference` validation across bookings (`409` duplicate), and optional four-eyes comparison (`completedByAdminId !== requestedByAdminId`).
- **Options:**
  - **Option 9A (Mandatory Proof + Conditional Four-Eyes):** Require `payoutMethod` (`bank_transfer`/`upi`/`cash`), unique external `payoutReference` (`>= 4` chars), and `notes` (`>= 10` chars); enforce second-person approval (`requestedBy !== completedBy`, with `superadmin` override/exception for single-operator shifts).
  - **Option 9B (Strict Two-Person Always):** Always require `requestedBy !== completedBy` (never allow self-completion even for `superadmin`).
  - **Option 9C (Single-Admin Proof Only):** Mandatory proof fields without four-eyes check.
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 9A — Mandatory `payoutMethod`, unique `payoutReference` (`>= 4` chars), `notes` (`>= 10` chars), plus four-eyes check with `superadmin` fallback if single finance operator.**
- **Consequences:** `9B` offers maximum internal fraud protection but can deadlock operations if only one finance admin works a shift.
- **Dependencies:** `Q7`, `Q8`, `Q23`.
- **Blocks:** `SLICE-05` completion API.

---

### Group 4 — Refund Accounting, Partial Refunds & Goodwill Adjustments

#### Q10 — Partial Refund Allocation Priority on Mixed-Method Bookings
- **Original Question:** *10. How should partial offline refunds be handled when a booking has multiple payment methods?*
- **Why Needed:** Example: Booking paid ₹3,000 via Razorpay (`pay_1`) + ₹2,000 Cash (`CASH-1`). Admin/tier cancellation refunds ₹3,500 (or ₹2,000). Without a clear rule, `allocateRefundAcrossCapturedPayments` (`FIFO` by `created_at`) could send a Finance cash payout before refunding Razorpay digitally, or fail between Slices 2–5.
- **Technical / Security / Accounting Implications:** Determines sort order in `allocateRefundAcrossCapturedPayments` (`accounting.ts`) and whether admin refund UI displays a source selector. Also interacts directly with `Q23` when mixed chunks split gateway + Finance.
- **Options:**
  - **Option 10A (Gateway-First Auto):** Always allocate **Razorpay captured payments first** (FIFO), and allocate any remaining refund to offline payments (`finance_offline_payout` pending queue); optionally allow `PAYMENTS_MANAGE` admin override.
  - **Option 10B (Strict Chronological FIFO):** Refund oldest captured payment first regardless of gateway vs offline.
  - **Option 10C (Admin Explicit Source Selection):** Require admin to select exact payment source(s) on mixed bookings.
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 10A — Gateway-first (Razorpay FIFO first, remainder via Finance offline payout), with optional admin target override.**
- **Consequences:** Gateway-first maximizes automated digital refunds back to original card/UPI and minimizes manual bank/cash payouts.
- **Dependencies:** `Q7`, `Q23`.
- **Blocks:** `SLICE-05` allocation logic.

#### Q11 — `<12h` Partial-Payment Security-Deposit Refund Rule
- **Original Question:** *11. Is the existing `<12h` partial-payment/security-deposit refund rule accurate and approved by the business owner?*
- **Why Needed:** Current code (`src/server/booking/index.ts:993`) refunds `Math.min(totalPaid, deposit)` when cancelling `<12h` before pickup—meaning a customer who paid only a ₹5,000 partial amount on a ₹15,000 booking (`₹10k rent + ₹5k deposit`) receives 100% (₹5,000) back while forfeiting ₹0 rental fee (`owner-only business/commercial rule`; engineering must not invent policy per `AGENTS.md`).
- **Technical / Security / Accounting Implications:** Pure tier formula inside `cancelBookingForCustomer`, plus verifying Customer `/terms` and FAQ copy match live code 100%.
- **Options:**
  - **Option 11A (Keep Current Formula):** Refund up to security deposit (`Math.min(totalPaid, deposit)`), forfeiting only rental paid above deposit.
  - **Option 11B (Forfeit Rental Portion First):** On `<12h` cancel, allocate partial payments toward rental fee first (or apply explicit penalty minimum), refunding only excess above rental penalty / minimum fee.
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 11A — Retain current `Math.min(totalPaid, deposit)` formula only until Owner explicitly confirms or amends it, and align published `/terms` copy.**
- **Consequences:** Leaving code mismatched with published `/terms` creates legal/chargeback liability.
- **Dependencies:** None (standalone commercial rule).
- **Blocks:** **Production Release (`PR-REL-001`)** (non-blocking for Core Security `SLICE-01..04`).

#### Q12 — Partial Goodwill Refunds & Outstanding Balance Impact
- **Original Question:** *12. Should partial goodwill refunds on a booking that remains active or completed reopen the rental outstanding balance, or be accounted for separately?*
- **Why Needed:** Under **`D06`**, `security_deposit_return` does not reopen `outstandingBalance`. However, if Ops issues a ₹1,000 goodwill/service-recovery refund on a settled `active` or `completed` booking (`cancelBooking: false`), `accounting.ts` currently deducts it from `netPaid`, causing `outstandingBalance` to reopen at `₹1,000`, `isFullyPaid` to become `false`, Vehicle Handover to fail (`status/route.ts:189`), and Admin Accounts to list the customer as a debtor (`GAP-ACC-08`).
- **Technical / Security / Accounting Implications:** Requires `refund_purpose` values (`"rental_refund"`, `"security_deposit_return"`, `"goodwill_adjustment"`) and explicit UI selector in Admin Refund modal + separate KPI reporting in `Q22`.
- **Options:**
  - **Option 12A (Separate `goodwill_adjustment`):** Add `refund_purpose: "goodwill_adjustment"` (`cancelBooking: false` only); deduct from `netRetainedCash` and `refundableBalance`, **never** reopen collectible `outstandingBalance` or `isFullyPaid`.
  - **Option 12B (Treat as Rental Reduction — Keep Reopened Balance):** Only permit partial non-cancel refunds when reducing rental settlement / reopening collectible balance (e.g., tariff downgrade with follow-up re-collection).
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 12A — Classify service/goodwill credits as `goodwill_adjustment`, preserving `outstandingBalance = 0` and `isFullyPaid = true` while deducting `refundableBalance` and `netRetainedCash`.**
- **Consequences:** `12A` stops goodwill gestures from accidentally blocking customer handover or creating phantom debt in `AccountsManager`.
- **Dependencies:** `D06`, `Q22` (dashboard reporting).
- **Blocks:** `SLICE-02` (`accounting.ts` classification), `SLICE-06` reporting.

#### Q23 *(NEW)* — Partial Multi-Chunk Refund Failure During Cancellation
- **Original Question:** *23. When a cancellation refund spans multiple payments (e.g., Chunk 1: ₹3,000 succeeds or is `pending` at Razorpay; Chunk 2: ₹2,000 fails synchronously or throws), should the system abort the cancellation or complete the cancellation with an outstanding Finance resolution queue?*
- **Why Needed:** Newly uncovered during `PR-SEC-002-REVIEW` (`GAP-SEC-004`). Today, `admin/bookings/[id]/refund/route.ts:434` cancels the booking and returns **`HTTP 200 OK`** on mixed sync failure, while Blueprint's default ("abort cancellation") keeps the booking `"confirmed"` even though ₹3,000 is already refunded (`netPaid` drops from ₹5,000 to ₹2,000), corrupting penalty calculation on customer retry (`booking/index.ts:972`) and leaving `requiresReconciliation: false`!
- **Example Scenario:** Booking `total_amount = ₹5,000` (`confirmed`), paid via `pay_A (₹3,000)` + `pay_B (₹2,000)`. Customer or Admin cancels (`₹5,000` eligible). Razorpay refunds `pay_A` (`rfnd_1 = ₹3,000`, `refunded`/`pending`), then fails on `pay_B` (`rfnd_fail = ₹2,000`). **Both options prohibit falsely reporting ₹5,000 refunded, both preserve `rfnd_1` and mark `rfnd_fail` `"failed"`, and both prevent duplicate refunds on `pay_A`.**
- **Options:**
  - **Option A — Abort cancellation completion (Blueprint engineering default):**
    - Keep booking in prior state (`confirmed` / `pending`) — vehicle stays allocated until Finance resolves.
    - Keep Chunk 1 (`rfnd_1`) intact (`"refunded"` or `"pending"`) and mark Chunk 2 `"failed"` (`failed_at`). Do **not** cancel or create completed `tbl_cancellations`.
    - Flag `metadata.reconciliation_required = true` (`partial_cancellation_refund_failure`), block blind customer retry (`409` directing to Finance/Support), and require `PAYMENTS_MANAGE` Finance/Admin resolution to recover Chunk 2 (retry Razorpay on `pay_B` or convert to offline payout) and finalize cancellation.
    - *Accounting & Comms:* `netPaid = ₹2,000` (if Chunk 1 refunded) or `₹5,000` (if Chunk 1 pending), `refundableBalance = ₹2,000` (only `pay_B` left), **zero** `"Booking Cancelled"` email until resolved.
    - *Tradeoff:* Safest financially (never cancels without settled cancellation refund coverage), but holds vehicle inventory locked until Finance manually acts.
  - **Option B — Complete cancellation with outstanding Finance action:**
    - Transition booking to `cancelled` immediately (releasing vehicle inventory for rebooking per `tbl_cancellations`).
    - Set `tbl_cancellations.refund_amount = committedRefundedSum` (₹3,000 if Chunk 1 refunded, `₹0` if Chunk 1 pending) and `processed_at = null`.
    - Queue Chunk 2 (`₹2,000` on `pay_B`) cleanly in an outstanding Finance payout/retry queue (`reconciliation_required = true` for failed refund coverage, `requiresReconciliation` blocks clearing until ₹2,000 recovered) and return explicit partial status (not "₹5,000 completed").
    - *Accounting & Comms:* Booking `cancelled` (`outstandingBalance = 0`), `failedRefunds = ₹2,000`, Finance alerted (`Q2`), customer notified transparently ("Cancellation confirmed: ₹3,000 refunded/initiated, remaining ₹2,000 failed at gateway and queued with Finance").
    - *Tradeoff:* Releases fleet inventory immediately and matches customer expectations once they hit Cancel, but requires Option B's dedicated failed-chunk recovery queue & customer partial-status communication template (`SLICE-05`).
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option A for immediate Slice 1–4 containment (preventing false cancellation/corrupt retry tiers), unless Owner prefers Option B paired with Slice 5 Finance retry/payout queues.**
- **Dependencies:** `Q1`, `Q2`, `Q7`, `Q9`, `Q10`, `Q13`.
- **Blocks:** Finalization of `SLICE-01` (`C02` mixed failure), `SLICE-05` recovery queue, **Production Release (`PR-REL-001`)**.

---

### Group 5 — Payment Verification, Checkout, UTR Approval & Canonical Statuses

#### Q14 — Blocking Razorpay Checkout While Manual UPI UTR Is Pending Verification
- **Original Question:** *14. Should a new Razorpay checkout be blocked while a manual UPI UTR is awaiting verification?*
- **Why Needed:** Without blocking, a customer can submit a UPI UTR (`pending_verification`), get impatient waiting for admin approval, and pay via Razorpay `create-order` too—leading to admin later approving the UTR and triggering a `D01` double-payment dispute. Conversely, a customer who mistyped a UTR would be blocked from paying via card unless they can cancel/withdraw the bad UTR.
- **Technical / Security / Accounting Implications:** Enforced in `POST /api/v1/payments/create-order` inside `tbl_bookings FOR UPDATE` tx; if blocked (`409`), customer or admin needs a clean "Withdraw / Reject Pending UTR" endpoint so users aren't stranded.
- **Options:**
  - **Option 14A:** Block `create-order` (`409 Conflict`) whenever a `pending_verification` UPI payment exists, **paired with** a customer "Cancel/Withdraw Pending UTR" (and admin "Reject") action.
  - **Option 14B:** Allow `create-order`; if Razorpay captures first, settlement auto-voids/rejects open `pending_verification` UTR rows inside `FOR UPDATE` tx.
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 14A — Block `create-order` (`409`) while UTR is pending verification, plus allow customer/admin UTR withdrawal.**
- **Consequences:** `14A` avoids manual-UTR + Razorpay double debits; `14B` avoids UX friction on mistyped UTRs but risks an admin still transferring/verifying bank statements concurrently if not locked carefully.
- **Dependencies:** `Q15`, `Q17` (`cleanup.ts` skips `pending_verification`).
- **Blocks:** `SLICE-03` (`create-order` eligibility rules).

#### Q15 — Admin UTR Verification After Partial Settlement
- **Original Question:** *15. If an admin verifies a UTR after another partial payment has arrived, should approval be allowed for an amount less than or equal to the remaining balance, or must it match the remaining balance exactly?*
- **Why Needed:** Current `src/app/api/v1/admin/payments/[id]/verify/route.ts:179` rejects approval unless `Math.abs(paymentAmount - remainingBalance) <= 0.01` (exact match). If a booking is ₹10,000 and the customer paid ₹4,000 + ₹6,000 in two UPI transfers (or partial cash arrived first), exact match blocks approving the ₹4,000 UTR!
- **Technical / Security / Accounting Implications:** Integer-paise check inside `admin/payments/[id]/verify` `FOR UPDATE` tx (`total_amount > 0` required), closing open `pending` Razorpay `order_*` rows when `outstandingPaise` reaches `0` (`GAP-SEC-003`).
- **Options:**
  - **Option 15A:** Allow approval whenever `0 < paymentPaise <= outstandingPaise`; if `paymentPaise > outstandingPaise` (e.g., partial payment arrived meanwhile creating excess), reject normal approval (`409` or `D01` reconciliation flow).
  - **Option 15B:** Strictly require `paymentPaise === outstandingPaise` (admin must reject UTR and enter via `/admin/payments/manual`).
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 15A — Allow `paymentPaise <= outstandingPaise` in integer paise; flag/block `> outstandingPaise` for `D01` reconciliation.**
- **Consequences:** `15A` prevents manual operational workarounds on valid partial UPI transfers.
- **Dependencies:** `Q14`, `Q16`.
- **Blocks:** `SLICE-03` (`admin/payments/[id]/verify` parity).

#### Q16 — Canonical Successful Payment Status String (`captured` vs `successful`)
- **Original Question:** *16. Which canonical successful payment status should be used across all payment methods: `captured` or `successful`?*
- **Why Needed:** Today Razorpay `verify`/`webhook` write `"successful"`, while `manual`, `admin/verify`, and `status` handover write `"captured"`—causing repeated bugs (`src/server/invoicing/pdf.ts:643` and `dashboard/revenue/route.ts:21` missed `"captured"`, breaking invoices and revenue on Cash/POS/UTR!).
- **Technical / Security / Accounting Implications:** Standardizes all **new** DB writes and API/CSV filters across web & mobile while `accounting.ts` & queries continue treating both `"captured"` and `"successful"` identically for historical rows (no destructive backfill needed immediately).
- **Options:**
  - **Option 16A:** Standardize all new settled writes on **`"captured"`** (matches Razorpay terminology), reading `["captured", "successful"]` for historical rows.
  - **Option 16B:** Standardize all new settled writes on **`"successful"`**, reading `["captured", "successful"]` for historical rows.
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 16A — Standardize all new settled writes on `"captured"` while reading `["captured", "successful"]` across all queries and ledgers.**
- **Consequences:** Eliminates status-string blind spots across Tax Invoices, Accounts, Dashboard Revenue, and Mobile.
- **Dependencies:** `Q22` (reporting labels).
- **Blocks:** `SLICE-02` (soft gate), **`SLICE-06` (hard gate on ledger/reporting/UI/CSV standardization)**.

---

### Group 6 — Booking Lifecycle, Expiry, KYC & Handover

#### Q17 — Automatic Expiry Timeout for Unpaid `pending` Bookings
- **Original Question:** *17. Should unpaid `pending` bookings automatically expire after a defined timeout? If yes, what should that timeout be?*
- **Why Needed:** `src/app/api/v1/cron/expire-pending/route.ts` and `src/server/booking/cleanup.ts` exist with a 30-minute default TTL, **but**: `cron/expire-pending` fails open (`401` missing when `CRON_SECRET` unset), `cleanup.ts` lacks `FOR UPDATE` locking and closes zero open Razorpay `order_*` rows, and it currently expires valid `pending_verification` UPI UTR and `handover_cod` reservations (`I01`, `GAP-SEC-010`, `GAP-DB-10`)!
- **Technical / Security / Accounting Implications:** Requires `CRON_SECRET` fail-closed (`POST` + `GET`), indexed batch `FOR UPDATE` locking, closing stale `order_*` rows, durable `handover_cod` persistence (`GAP-SEC-010`), and treating late Razorpay captures arriving post-expiry under `D02` (`GAP-DB-10`).
- **Options:**
  - **Option 17A:** Keep **30-minute** auto-expiry strictly for unpaid `pending` bookings with **zero** `captured`/`successful`/`authorized`/`pending_verification` payments and **not** `handover_cod`.
  - **Option 17B:** Keep auto-expiry with a **different TTL** (e.g., `15` min or `60` min) under the same exclusions.
  - **Option 17C:** Disable automatic expiry altogether (manual admin cancellation only).
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 17A — Active 30-minute auto-expiry with `FOR UPDATE` lock and strict exclusions (`pending_verification` + `handover_cod` + settled payments never expired).**
- **Consequences:** Disabling (`17C`) lets abandoned checkouts hold luxury cars indefinitely; running without exclusions (`current code`) steals cars from customers paying by Cash at Handover or waiting on UTR verification.
- **Dependencies:** `Q14`, `Q18`, `D02` (post-expiry late capture parity).
- **Blocks:** `SLICE-04` (`I01` cleanup rules) & **Production Release (`PR-REL-001`)**.

#### Q19 — Permitted Admin Booking Status Transitions & Checks
- **Original Question:** *19. What booking-status transitions should admins be permitted to perform, and which transitions require payment and KYC checks?*
- **Why Needed:** `src/shared/domain/transitions.ts` defines a strict transition table, but `PATCH /api/v1/admin/bookings/[id]/status` ignores it—currently permitting `expired -> active` (`GAP-SEC-009`), reopening `cancelled`/`completed`/`expired`, skipping `tbl_trips` closeout odometer/fuel checks on `completed` (`GAP-ADV-004`), and allowing `BOOKINGS_MANAGE` (without `PAYMENTS_MANAGE`) to dry-cancel paid bookings (`status/route.ts:383-400`)!
- **Technical / Security / Accounting Implications:** Directly governs the server-side state machine inside `status/route.ts` and walk-in `POST /api/v1/admin/bookings` (`GAP-SEC-002`).
- **Options:**
  - **Option 19A (Strict Matrix):** Enforce `pending -> confirmed | cancelled | expired`, `confirmed -> active | cancelled`, `active -> completed | cancelled`; **`completed`, `cancelled`, `expired` strictly terminal** (no reopening). Require in-tx KYC + `!customer_id` block + `total_amount > 0` settled + `!requiresReconciliation` (`D05`) for `active`; require `end_odometer >= start_odometer` + `end_fuel_level` for `completed`; require `PAYMENTS_MANAGE` to cancel a booking that has captured/settled funds without refunding.
  - **Option 19B (Allow Direct `pending -> active` Walk-in/Desk Jump + Terminal Override):** Same as `19A`, *plus* allow `pending -> active` when full payment + verified DL are recorded atomically in the same action (and optionally `superadmin`-only audited restore from `expired`).
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 19A (or 19B if desk handover regularly jumps directly `pending -> active`, strictly keeping `cancelled`/`completed`/`expired` terminal).**
- **Consequences:** Unchecked transitions enable reopening refunded bookings (`H06`), bypassing KYC (`expired -> active`), and stranding paid customers via unrefunded dry cancellation.
- **Dependencies:** `D04`, `D05`, `Q17`.
- **Blocks:** `SLICE-04` (`H06` transition enforcement) & **Production Release (`PR-REL-001`)**.

---

### Group 7 — Post-Trip Settlement, Revenue Reporting & Financial Dashboards

#### Q20 — Separate Extra-Kilometre / Damage Post-Trip Settlement Flow
- **Original Question:** *20. If a booking has an outstanding post-trip amount, should it use a separate extra-kilometre/damage settlement flow rather than the normal booking checkout flow?*
- **Why Needed:** Today `POST /api/v1/payments/create-order` permits `completed` bookings if `outstandingBalance > 0`, `extendBookingSafe` updates `booking.total_amount` without updating GST `tbl_price_snapshots` (`GAP-ACC-11`), and [apps/mobile/app/account/payments.tsx](file:///Users/apple/Downloads/Primerides/primerides-step2a/apps/mobile/app/account/payments.tsx#L46) sends broken `"gateway"` requests (plus hardcoded `"primerides@icici"`, `GAP-ADV-001`). Standard checkout mixes rental pricing with post-trip extra-km/damage deductions that should settle against `security_deposit` (`D06`).
- **Technical / Security / Accounting Implications:** Determines whether `create-order` & `customer/payments` block `completed` bookings (`400`) in Core Security (`SLICE-03/04`), and whether mobile online checkout is wired to `/create-order` + `/verify` vs disabled pending a dedicated post-trip settlement module (`SLICE-06`).
- **Options:**
  - **Option 20A:** Block `create-order` / standard UPI on `completed` bookings (`400`); handle extra-km/damage deductions separately against held security deposits before triggering `D06` `security_deposit_return` (built as dedicated post-trip workflow, not standard rental checkout). For mobile parity (`GAP-ADV-001`), remove fabricated `"primerides@icici"` immediately and either wire `/create-order` + `/verify` for rental checkout or disable `"gateway"` cleanly until Razorpay mobile SDK/WebView ships.
  - **Option 20B:** Allow standard `create-order` on `completed` bookings only when an admin records an explicit post-trip balance adjustment / extension snapshot.
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 20A — Block standard checkout on `completed` bookings; separate post-trip extra-km/damage adjustments from rental `total_amount` and deposit returns; fix/remove broken mobile gateway & `"primerides@icici"` immediately.**
- **Consequences:** Mixing post-trip charges into rental `total_amount` corrupts GST invoices (`pdf.ts`) and `D06` deposit return caps.
- **Dependencies:** `D06`, `Q16`, `Q22`.
- **Blocks:** Post-trip module & **`SLICE-06` / Mobile release parity (`GAP-ADV-001`)**.

#### Q21 — Removing Hardcoded Simulated Revenue Floors in Dashboard API
- **Original Question:** *21. Should the hardcoded fallback revenue values in the admin revenue dashboard be removed in favour of ledger-derived figures?*
- **Why Needed:** `GET /api/v1/admin/dashboard/revenue` (`route.ts:61-86`) currently has no `PAYMENTS_VIEW` RBAC check, ignores `"captured"` payments and refunds, includes deleted bookings, injects simulated revenue floors on `7D`, and returns completely fabricated static arrays (`₹980k–₹3.2M`) on `30D` and `12M` (`GAP-ACC-13`).
- **Technical / Security / Accounting Implications:** Direct fix in `src/app/api/v1/admin/dashboard/revenue/route.ts` (enforce `PAYMENTS_VIEW`, pass `req` to `getCurrentAdmin(req)`, compute 7D/30D/12M from real non-deleted `captured`/`successful` payments minus completed refunds).
- **Options:**
  - **Option 21A:** Remove all hardcoded/simulated fallback numbers immediately; render strictly `0` when zero real transactions exist and match `AccountsManager` ledger math (`M02`).
  - **Option 21B:** N/A (leaving fake demo revenue in production admin dashboards is unsafe/misleading).
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 21A — Remove all hardcoded simulated revenue figures immediately and enforce `PAYMENTS_VIEW`.**
- **Consequences:** Admins see authentic real-time collections instead of inflated demo placeholders.
- **Dependencies:** `Q16`, `Q22`.
- **Blocks:** `SLICE-06` & **Production Release (`PR-REL-001`)**.

#### Q22 — Approved Reporting Treatment of Exceptional & Deposit Items
- **Original Question:** *22. What is the approved reporting treatment for duplicate captures, pending Finance payouts, failed refunds and security-deposit returns?*
- **Why Needed:** `Admin Accounts` (`/admin/accounts`), `GET /api/v1/admin/payments` (`take: 1000` truncation & stripped `metadata`, `GAP-ACC-03`), `Admin Bookings` (`GAP-ACC-01`), `Tax Invoices` (`pdf.ts` + false `"PAYMENT SETTLED"` badge, `GAP-ACC-02`, `GAP-ADV-003`), and `Customer Payments` (`account/page.tsx:34`, `GAP-ACC-14`) currently contradict one another on totals, badges, and exports.
- **Technical / Security / Accounting Implications:** Defines exact server-side SQL KPI projections, `AccountsManager.tsx` KPI card labels, filter tabs (separating `"Refunded"` vs `"Failed"` vs `"Pending Finance Payout"` vs `"Reconciliation Required"`), and CSV export column headers in `SLICE-06`.
- **Options:**
  - **Option 22A (Recommended Segregated Accounting View):** Report six distinct server-computed KPIs & CSV columns:
    1. **Gross Settled Collections** (all `captured`/`successful` payments, with **Unreconciled Duplicate/Late Excess** broken out visibly),
    2. **Rental Refunds Completed**,
    3. **Security Deposits Returned (`D06`)** *(separate from rental refunds)*,
    4. **Goodwill Adjustments (`Q12`)**,
    5. **Pending Refunds / Finance Payouts** *(liability queued, NOT deducted from Net Retained Cash)*,
    6. **Net Retained Cash** (`Gross Settled - Rental Refunds - Deposit Returns - Goodwill Refunds`), plus separate actionable counts for **Failed Refunds** & **Reconciliation Required**.
  - **Option 22B (Simplified Net-Only View):** Show Net Collected minus all completed refunds, placing excess captures and deposits only in drill-down CSV columns.
- **Recommended Default (`PROPOSED — NOT APPROVED`):** **Option 22A — Distinct server-computed KPI breakdown & CSV columns preserving `D01` excess visibility, `D03` pending payouts, `D06` deposit returns, and failed refund alerts.**
- **Consequences:** `22A` prevents Finance/Admin reports from counting customer security deposits or unreconciled duplicate charges as earned rental revenue.
- **Dependencies:** `D01`, `D03`, `D06`, `Q12`, `Q16`, `Q21`.
- **Blocks:** `SLICE-06` reporting/CSV/UI parity & **Production Release (`PR-REL-001`)**.

---

## 4. Cross-Question Dependency Map

```text
Q18 (Confirm Notify Timing) ◄──── Q1 (Duplicate Notify) ◄──── Q2 (Ops Alert Channel) ◄──── Q3 (SLA Owner)
         │                                                            ▲
         ▼                                                            │
Q17 (Auto-Expiry TTL & Exclusions) ──► D02 Post-Expiry Capture        │
         │                                                            │
         ├──► Q14 (Block Order While Pending UTR)                     │
         │         │                                                  │
         │         ▼                                                  │
         └──► Q15 (Partial UTR Approval) ──► Q16 (captured vs successful) ──► Q21 (Remove Fake Floors) ──► Q22 (KPIs & CSV)
                                                                                     ▲
Q7 (Customer Offline Self-Cancel) ──► Q8 (Payout RBAC) ──► Q9 (Proof & 4-Eyes)       │
         │                                                                           │
         ▼                                                                           │
Q10 (Mixed Partial Refund Order) ──► Q23 (Partial Multi-Chunk Failure: Opt A vs B)   │
         │                                         │                                 │
         └──────────────────────────► Q13 (Reconcile Block Scope) ◄──────────────────┤
                                                   │                                 │
                                      Q4 (Admin UI vs DBA) ──► Q5 (Clear Roles) ──► Q6 (Clear Evidence)
                                                                                     ▲
D06 (Deposit Separation) ──► Q12 (Goodwill Credits) & Q20 (Post-Trip Settlement) ────┘
```

*(Standalone commercial rule: **Q11** (`<12h` partial-payment deposit refund formula) — independent of technical flows, required before live launch.)*

---

## 5. Gate Summary — Implementation, Staging & Production Release Blockers

| Gate Level | Blocking Questions | Other Co-Required Technical / External Gates |
|---|---|---|
| **Pre-Code / `SLICE-01`** | **Q23** *(hardens final partial-cancel failure path & retry behavior; Option A can contain `SLICE-01` if Owner wants, or Option B shapes `SLICE-05` recovery)* | Run `npm run build` baseline (`BLK-TECH-01`), fix `concurrency.test.ts` Test 3 assertions (`GAP-QA-02`) |
| **`SLICE-02` (Accounting Core)** | **Q12** *(goodwill balance)*, **Q13** *(scope)*, **Q16** *(soft canonical string)* | Zero `-0.01`/`0.001` float tolerances; early `C03` `/^pay_/` guard (`GAP-SEC-001`) |
| **`SLICE-03` (Concurrency & Webhooks)** | **Q13** *(create-order/extend block)*, **Q14** *(pending UTR block)*, **Q15** *(partial UTR)*, **Q18** *(`notifyBookingConfirmed` timing)* | Corrected lock orders (`createBookingSafe` & `extendBookingSafe`), real `[MYSQL-CONC]` dual-connection tests (`BLK-TECH-04/06`) |
| **`SLICE-04` (RBAC, Handover & Cron)** | **Q17** *(expiry TTL & exclusions)*, **Q19** *(status transitions & closeout)* | `expired -> active` block, `GET /admin/audit` RBAC, walk-in tx atomicity (`BLK-TECH-05/08`) |
| **`SLICE-05` (Offline Payouts & Reconcile)** | **Q1, Q2, Q4, Q5, Q6, Q7, Q8, Q9, Q10, Q13, Q23** *(ALL HARD GATES)* | Couples with `SLICE-01..04` before any staging/prod deploy (`BLK-TECH-03`) |
| **`SLICE-06` (UI, Reporting, Invoice & Mobile)** | **Q16, Q20, Q21, Q22** *(ALL HARD GATES)* + **Q2** *(dashboard/alert parity)* | Fix `pdf.ts` & `"PAYMENT SETTLED"` invoice bug, `npm run test:layout` `28/28` + Playwright UI, remove hardcoded `"primerides@icici"` & broken mobile checkout (`BLK-TECH-07/08`) |
| **Staging (`PR-PAY-001`)** | All code-shaping questions (**Q1, Q2, Q4–Q10, Q12–Q23**) | Coupled `SLICE-01..06`, staging `rzp_test_` keys/webhook URL + `CRON_SECRET` (`BLK-STG-01/02`) |
| **Production Release (`PR-REL-001`)** | **ALL Q1–Q23 APPROVED** (`Q3` SLA owner & `Q11` `<12h` policy included) | `PR-SEC-001` `BLOCK RELEASE` cleared, `PR-DB-001` read-only prod DB audit executed, `PR-OPS-001` restore test passed, `T-STG-RZP` + `T-QA-BUILD` + `T-QA-LAYOUT` green |

---

## 6. Explicit Boundary: Engineering Defaults vs Owner Approval

- **Approved Core Policies:** **`D01`, `D02`, `D03`, `D04`, `D05`, `D06`**.
- **Owner Business Selections & Clarifications Recorded (2026-12-04):** **`Q1–Q23`** recorded in Section 7 below (including 2026-12-04 confirmed clarifications for **`Q1` (`1A`), `Q9` (`9A`), `Q10` (`Admin-select`), `Q12` (`12B`), `Q14` (`14A`), and `Q15` (`15B`)**, which supersede earlier interpretations for those six items while preserving prior history in [DECISION_LOG.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/DECISION_LOG.md)) and analyzed in [PR_PAY_003_IMPLEMENTATION_SPEC_AND_GAPS.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/PR_PAY_003_IMPLEMENTATION_SPEC_AND_GAPS.md).
- **Still Pending Before Implementation Authorization:** Exact numeric thresholds (`Q9` fixed INR payout threshold, `Q17` initial TTL/bounds), Business/Legal `<12h` confirmation (`Q11`), custom RBAC permission names (`Q5`, `Q8`), `Q1` 2-minute lock vs late-webhook edge cases, `Q10` `Admin-select` source/order failure & mixed `Q7`/`Q23` handling, `Q12` (`12B`) rental-reduction `outstandingBalance` consequences, `Q11` vs `Q20` booking-bill vs post-trip boundary, and `Q23` Option B Finance recovery queue spec.

---

## 7. Owner Approval Record *(Selections Recorded 2026-12-04 — Detailed Implementation Specs Pending)*

> **Status:** Owner selections below were provided on **4 December 2026**. They establish intended business policies and **do NOT authorize application code, DB schema changes, production ops, or deployment** until unresolved thresholds, RBAC definitions, rounding/failure rules, and technical specs in [PR_PAY_003_IMPLEMENTATION_SPEC_AND_GAPS.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/PR_PAY_003_IMPLEMENTATION_SPEC_AND_GAPS.md) are finalized.

| Question ID | Group | Topic | Approved Option / Owner Decision | Approved By | Approval Date | Notes / Custom Constraints |
|---|---|---|---|---|---|---|
| **Q1** | Comms & SLA | Customer notify timing on `D01` duplicate capture | **Confirmed `1A`** — Immediate customer acknowledgement, followed by a Finance resolution update; **+ ~2-min locked payment check UI** (`Success` / `Failed - Pay Again` / `Still processing`) | Business / Product Owner | 2026-12-04 | **Supersedes earlier Q1 notification interpretation; preserves ~2-min attempt lock & late-webhook safety (`D01`/`D02`)** |
| **Q2** | Comms & SLA | Ops alert destination for exceptions (`D01`/`D02`/`refund.failed`) | **Option F (Expanded)** — All 4 channels: **SMS + WhatsApp + Email + Admin Panel notifications** | Business / Product Owner | 2026-12-04 | **Tech spec required:** Confirm Admin Panel notification feed vs dedicated DB table |
| **Q3** | Comms & SLA | Reconciliation SLA owner & target turnaround time | **Option C** — **Accounts Head** owns reconciliation SLA | Business / Product Owner | 2026-12-04 | Target SLA hours/escalation timer to be confirmed in Ops Runbook |
| **Q4** | Reconciliation | Admin UI in `/admin/accounts` vs DBA/Finance runbook | **Option C** — Routine via **Admin Panel** + exceptional technical cases via controlled manual **Finance/DBA** process | Business / Product Owner | 2026-12-04 | Define exact boundary between UI resolution and DBA runbook |
| **Q5** | Reconciliation | Roles permitted to clear `requiresReconciliation` | **Option F** — **Custom role-based permissions** | Business / Product Owner | 2026-12-04 | **Tech spec required:** Define separate permissions for investigate, approve, resolve, and clear flag |
| **Q6** | Reconciliation | Mandatory financial & audit evidence to clear flag | **Option E** — All 6 mandatory: Txn ID/ref, Payment/refund proof, Reason, Staff ID, Finance approval, Full audit history | Business / Product Owner | 2026-12-04 | Enforced server-side before clearing `requiresReconciliation` |
| **Q7** | Offline Payouts | Customer self-cancel on offline-paid (`cash`/`POS`/`UPI`) bookings | **Option B** — Customers **cannot** self-cancel offline-paid bookings; Support/Admin must handle | Business / Product Owner | 2026-12-04 | **Clarify:** Handling for mixed `Razorpay + Offline` bookings (`Q7` vs `Q10`) |
| **Q8** | Offline Payouts | Permission for Finance payout approval & completion | **Option F** — **`PAYOUTS_MANAGE` permission + separate approval permission** | Business / Product Owner | 2026-12-04 | **Tech spec required:** Add new RBAC constants & role grants (`rbac.ts`) |
| **Q9** | Offline Payouts | Second-person approval & mandatory payout proof | **Confirmed `9A`** — Mandatory payout proof, with second-person approval when the configured threshold requires it | Business / Product Owner | 2026-12-04 | **Supersedes ambiguous Option C-only note; exact INR payout threshold remains UNRESOLVED (do not invent)** |
| **Q10** | Partial Refunds | Mixed-method (`razorpay + offline`) partial refund order | **Confirmed `Admin-select`** — Admin selects the refund source/order (Razorpay -> eligible `pay_*`; Cash/POS/manual UPI -> Finance per `D03`) | Business / Product Owner | 2026-12-04 | **Supersedes 2026-12-04 Option A (proportional) & prior gateway-first proposal; clarify mixed `Q7`/`Q23` handling** |
| **Q11** | Cancel Policy | `<12h` partial-payment deposit refund (`Math.min(totalPaid, deposit)`) | **Option E — Hold for Business/Legal confirmation** + **Full booking payment upfront** (no partial booking flow); add late-return/extra charges to booking bill | Business / Product Owner | 2026-12-04 | **`<12h` rule unapproved** pending Business/Legal confirm; reconcile "existing booking bill" vs `Q20` & `Q15` |
| **Q12** | Refund Acct | Goodwill partial refund impact on `outstandingBalance` | **Confirmed `12B`** — Goodwill refund is treated as a rental reduction and affects the rental `outstandingBalance` | Business / Product Owner | 2026-12-04 | **Supersedes earlier separate non-balance-reopening interpretation; document accounting/handover consequences** |
| **Q13** | Reconciliation | Exact actions blocked while `requiresReconciliation = true` | **Option D** — Block new financial actions, vehicle handover & restricted activation/transitions; keep recording genuine occurred gateway events | Business / Product Owner | 2026-12-04 | Define targeted reconciliation refund exception so `D01` extra captures aren't deadlocked |
| **Q14** | Checkout/UTR | Block Razorpay `create-order` while UPI UTR pending verification | **Confirmed `14A`** — Block Razorpay checkout while a manual UTR is pending; allow withdrawal or authorized rejection | Business / Product Owner | 2026-12-04 | **Supersedes non-withdrawable pending block interpretation; unblock after withdrawal/verify/reject per updated balance** |
| **Q15** | Checkout/UTR | Partial UTR approval (`<= remainingBalance` vs exact match) | **Confirmed `15B`** — Manual UTR approval requires an **exact match** with the remaining `outstandingBalance` | Business / Product Owner | 2026-12-04 | **Supersedes earlier Option B (`<= remainingBalance`) interpretation; aligns with `Q11` full-upfront payment rule** |
| **Q16** | Accounting | Canonical settled payment status string (`captured` vs `successful`) | **Option C** — Preserve original gateway status + maintain **normalized internal payment status** across methods | Business / Product Owner | 2026-12-04 | **Tech spec required:** Exact normalized internal enum + raw `gateway_status` storage |
| **Q17** | Lifecycle/Cron | Auto-expiry active status, TTL & `handover_cod`/UTR exclusions | **Option H** — **Admin-configurable** pending expiry timeout | Business / Product Owner | 2026-12-04 | **Threshold TBD:** Initial default timeout value, min/max bounds & COD/UTR exclusion rules to approve |
| **Q18** | Notifications | Send `notifyBookingConfirmed` only on settlement (`pending -> confirmed`) | **Option C** — Send pending notification on creation; confirmed notification **only after settlement** | Business / Product Owner | 2026-12-04 | Suppress `notifyBookingConfirmed` in `createBookingSafe` |
| **Q19** | Lifecycle/KYC | Permitted admin status transitions, terminal immutability & closeout | **Option E** — Must validate **Payment status + KYC verification + Vehicle availability + Audit reason**; valid transitions only | Business / Product Owner | 2026-12-04 | **Tech spec required:** Full transition table, min audit reason, & availability re-check scope |
| **Q20** | Post-Trip/Mobile | Separate post-trip extra-km/damage settlement & mobile checkout | **Option E** — Dedicated post-trip settlement flow for extra km, damage & approved extra charges (**online + offline**) | Business / Product Owner | 2026-12-04 | **Tech spec required:** Harmonize with `Q11` ("added to existing booking bill") & `D06` deposit adjustment |
| **Q21** | Reporting | Confirm removing hardcoded fake revenue floors in dashboard API | **Option C** — Actual ledger figures only; show unavailable if missing; never display invented floors | Business / Product Owner | 2026-12-04 | Enforced with `PAYMENTS_VIEW` RBAC |
| **Q22** | Reporting | Approved KPI breakdown & CSV format for deposits/excess/payouts | **Option D** — Segregated reporting: successful captures, duplicate captures, pending payouts, failed refunds, deposit returns, reconciliation summary & liabilities | Business / Product Owner | 2026-12-04 | Aligns Admin Accounts KPI cards, CSV, & Dashboard |
| **Q23** | Cancel Failure | Partial multi-chunk refund failure during cancel (**Option A** vs **Option B**) | **Option B (Approved Policy Direction)** — Cancel booking, release car, record only actually refunded amount, queue failed remainder to Finance recovery, keep reconciliation active, stop duplicate/blind retries, communicate actual refund status | Business / Product Owner | 2026-12-04 | **Major Slice 1/5 Plan Shift:** Replaces Blueprint Option A default; requires complete Finance recovery queue & failure state spec |

**Overall Owner Sign-Off for Implementation Authorization:**  
- Owner Name: `Business / Product Owner (Policy Selections Only)`  
- Signature / Confirmation Reference: `2026-12-04 Policy Record`  
- Date: `2026-12-04`  
- Authorized Scope: **`NONE — Implementation NOT Authorized (Unresolved Thresholds, Permissions & Technical Specs Pending)`**
