# PrimeRides — `PR-PAY-003` Post-Selection Implementation Specification & Unresolved Engineering Gaps

**Document ID:** `PR-PAY-003-SPEC`  
**Date:** 2026-12-04 *(Clarified 2026-12-04: `Q1=1A, Q9=9A, Q10=Admin-select, Q12=12B, Q14=14A, Q15=15B`)*  
**Status:** **POLICY SELECTIONS & CLARIFICATIONS RECEIVED — IMPLEMENTATION NOT AUTHORIZED**  
**Governing Policy Inputs:** [OWNER_POLICY_DECISIONS_PR_PAY_003.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/OWNER_POLICY_DECISIONS_PR_PAY_003.md) (`D01–D06`) + [OWNER_DECISIONS_Q1_Q23_PR_PAY_003.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/OWNER_DECISIONS_Q1_Q23_PR_PAY_003.md) (`Q1–Q23` selections + `2026-12-04` clarifications)  
**Scope Notice:** Strict planning and specification only. Zero application code, Prisma schema, migration, test, DB, Razorpay, or deployment changes have been made or authorized.

---

## 1. Executive Summary of Plan Shifts (`2026-12-04` Owner Selections & Clarifications vs Prior Plan)

While the Owner has now confirmed selections across **`Q1–Q23`** (including `2026-12-04` clarifications locking **`Q1=1A`, `Q9=9A`, `Q10=Admin-select`, `Q12=12B`, `Q14=14A`, and `Q15=15B`**, superseding earlier interpretations for those six items), remaining thresholds, custom RBAC definitions, `12B` accounting consequences, and state/failure rules **must be formally specified before code edits start**:

1. **`Q23` Flipped from Option A → Option B (`SLICE-01` + `SLICE-05` Architecture Shift):** Cancelling a booking must immediately release the car (`cancelled`) even when Chunk 2 fails during a multi-chunk refund, record **only** the actually refunded amount, and route the failed remainder into a **Finance recovery queue** while preventing duplicate/blind retries.
2. **`Q11` Full-Upfront Booking Flow Harmonized with `Q15` (`15B`), Pending `Q20` Reconciliation (`SPEC-01` & `SPEC-02`):** Owner prohibited partial booking payments as a standard booking flow (`Q11`), confirmed exact-match manual UTR approval (`Q15 = 15B`, superseding `<= remainingBalance`), and instructed adding late-return/extra return charges to the existing booking bill (`Q11`) alongside a **separate post-trip settlement flow** (`Q20`).
3. **`Q1` (`1A`) + ~2-Minute Locked Payment Check UI vs Webhook Truth (`SPEC-03`):** Confirms **immediate customer acknowledgment + post-resolution Finance update** (`1A`, superseding prior `Q1` notification interpretation) while preserving the **~120-second active payment lock/verification poll** (`Success` / `Failed — Pay Again` / `Still processing`) that **must not** treat 2-minute timeout as proof of gateway failure against late webhooks (`D01`/`D02`).
4. **`Q2` + `Q5` + `Q8` New Infrastructure & Custom RBAC Permissions (`SPEC-04` & `SPEC-05`):** [src/server/auth/rbac.ts](file:///Users/apple/Downloads/Primerides/primerides-step2a/src/server/auth/rbac.ts#L5-L19) currently has 13 coarse permissions and lacks `PAYOUTS_MANAGE`, a separate payout-approval permission (`Q8`), and custom reconciliation permissions (`Q5`). Meanwhile [prisma/schema.prisma](file:///Users/apple/Downloads/Primerides/primerides-step2a/prisma/schema.prisma) has no `tbl_admin_notifications` table for persistent Admin Panel notifications (`Q2`). Under **`Q9` (`9A`)**, mandatory payout proof plus thresholded second-person approval applies once the INR threshold is decided.
5. **`Q7` Option B + `Q10` (`Admin-select`) + `Q23` Option B Interaction (`SPEC-06` & `SPEC-07`):** Customers cannot self-cancel offline-paid bookings (`Q7`), and partial multi-method refunds use **Admin-selected source/order** (`Q10 = Admin-select`, superseding earlier proportional Option A & gateway-first interpretations) strictly respecting `D03` channel separation.
6. **`Q12` (`12B`) Goodwill Accounting Consequences (`SPEC-11`):** Confirmed goodwill refunds act as **rental reductions affecting rental `outstandingBalance`** (superseding earlier `12A` separate non-balance-reopening interpretation). Engineering must account for reopened `outstandingBalance` / handover (`isFullyPaid`) & debtor ledger consequences without inventing silent exceptions.
7. **`Q9`, `Q17`, `Q11 <12h` Unresolved Thresholds & Legal Hold (`SPEC-10`):** `Q9` (`9A`) fixed INR threshold, `Q17` initial TTL & bounds, and `Q11` Business/Legal `<12h` confirmation remain open.

---

## 2. Detailed Specification Requirements Before Implementation (`SPEC-01` .. `SPEC-11`)

### `SPEC-01` — Full-Upfront Booking Enforcement, Pending-UTR Block (`14A`) & Exact-Match UTR (`15B`) (`Q11`, `Q14`, `Q15`)
- **Clarified Alignment (`2026-12-04`):** **`Q15` (`15B`)** requires manual UTR approval to **exact-match the remaining `outstandingBalance`** (`paymentPaise === outstandingPaise` in integer paise — superseding prior `<= remainingBalance` interpretation). This aligns directly with **`Q11`** (no partial payment standard booking flow).
- **Required Engineering Definition:**
  - Standard online & UPI checkout (`POST /api/v1/payments/create-order` & `POST /api/v1/customer/payments`) enforces `requestedAmountPaise === outstandingPaise` (full remaining balance; remove any partial-installment customer UI input).
  - Admin UTR verification (`POST /api/v1/admin/payments/[id]/verify`) enforces exact integer-paise equality `paymentPaise === outstandingPaise` (rejecting both `< outstandingPaise` and `> outstandingPaise` under `15B`; if concurrent payment reduced `outstandingPaise` meanwhile, admin rejects the UTR and handles any excess via `D01`/manual flow).
  - Under **`Q14` (`14A`)**, `POST /api/v1/payments/create-order` returns `409 Conflict` while any `pending_verification` UPI UTR exists, **paired with** customer "Withdraw Pending UTR" (`POST /api/v1/customer/payments/[id]/withdraw` or similar) and authorized admin "Reject Pending UTR" endpoints so mistyped UTRs do not strand checkout.
  - Clarify whether walk-in desk bookings (`POST /api/v1/admin/bookings`) and `handover_cod` (`customer/payments`) follow the same full-upfront/full-at-handover rule cleanly.

### `SPEC-02` — Harmonizing `Q11` ("Added to Existing Booking Bill") with `Q20` ("Separate Post-Trip Settlement Flow") & `D06` Deposit Returns
- **Owner Tension:** `Q11` says late-return / extra return charges should be added to the existing booking bill; `Q20` says build a **separate post-trip settlement flow** (online + offline) for extra km, damage, and approved extra charges; **`D06`** forbids `security_deposit_return` from reopening rental `outstandingBalance`.
- **Required Engineering Definition:**
  - Define two clean accounting concepts in `accounting.ts` & Tax Invoice (`src/server/invoicing/pdf.ts`):
    - **Rental Bill (`total_amount` + `PriceSnapshot`):** Initial booking + approved pre-completion extensions (`extendBookingSafe`). Standard `create-order` closes once `completed` (`Q20`).
    - **Post-Trip Settlement (`tbl_post_trip_charges` or structured bill add-on records linked to `booking_id`):** Late return fees, extra-km, damage charges added as an itemized post-trip supplement on the booking bill, **settleable separately** via: (a) deduction against held `security_deposit` (reducing net `security_deposit_return`), or (b) dedicated post-trip Razorpay / offline payment link (`Q20`).
  - Specify whether post-trip settlement requires a schema migration (post-`PR-DB-001`) or metadata/invoice amendment structure, and ensure `outstandingBalance` for vehicle handover vs post-trip settlement stay strictly isolated.

### `SPEC-03` — `Q1` (`1A`) Duplicate Notification + ~2-Minute Locked Payment Check Flow & Late Webhook Safety
- **Clarified Policy (`Q1 = 1A` + 2026-12-04 attempt-lock instruction):** Sends **immediate customer acknowledgment** when duplicate capture occurs, followed by a **second customer update after Finance resolves the issue** (`1A`, superseding prior `Q1` notification interpretation). **Preserves** locking a repeat payment attempt for **~120 seconds** (`create-order` currently uses a **30-second** `creatingOrder` lock only), re-checking gateway status (`payments/verify` or order fetch), and displaying `Payment successful`, `Payment failed — Pay Again`, or `Still processing — continue checking`.
- **Required State & Race Specification:**
  - Track `attemptLockedUntil = createdAt + 120s` per active `order_*` (distinct from `creatingOrder` RPC mutex). Within `120s`, `POST /api/v1/payments/create-order` returns `409 Conflict` (`attempt_locked`, returning remaining seconds + active `orderId` so frontend runs status polling via a dedicated `GET /api/v1/payments/order-status` endpoint calling `razorpay.orders.fetchPayments(orderId)`).
  - **Critical Invariant:** Expiring the 120-second UI lock **never** marks `order_*` as terminally `failed` on DB capture rejection! Unlocking after 120s (when status stays `Still processing` or gateway returns `failed`) only permits creating a **new** attempt if booking is still unpaid (`!requiresReconciliation` & `!D01`). If Razorpay later captures the earlier `order_1` after the customer already paid `order_2`, `D01` (`settlement.ts`) **must preserve both captures**, flag `requiresReconciliation = true`, send immediate `1A` duplicate acknowledgment (`metadata.duplicate_notified_at` idempotency) + post-resolution Finance update, and alert ops (`Q2`).

### `SPEC-04` — `Q2` Notification Channels & Schema Check (Email + SMS + WhatsApp + Admin Panel Feed)
- **Verified Code State ([src/server/notifications/index.ts](file:///Users/apple/Downloads/Primerides/primerides-step2a/src/server/notifications/index.ts#L1-L20)):** Email (Resend + `ADMIN_ALERT_EMAIL`), SMS (`Fast2SMS`/`MSG91`/`stub`), and WhatsApp (Meta Cloud API) adapters **already exist**; **zero** persistent `AdminNotification` table exists in [prisma/schema.prisma](file:///Users/apple/Downloads/Primerides/primerides-step2a/prisma/schema.prisma).
- **Required Engineering Definition:**
  - Decide whether **Admin Panel notifications** read from an aggregated exception view (unread `AuditLog` alerts + `requiresReconciliation` + failed refunds + `pending` Finance payouts — **zero migration needed**) OR add `tbl_admin_notifications` (requires schema migration after `PR-DB-001` reconciliation) for per-admin `read_at`/acknowledgment tracking.
  - Specify idempotency keys (`metadata.alert_sent_channels` / `AuditLog` check) so webhook retries never spam ops SMS/WhatsApp/Email.
  - Wire DLT SMS template IDs (`FAST2SMS`/`MSG91`) and Meta WhatsApp template names before staging (`PR-PAY-001`).

### `SPEC-05` — Custom RBAC Matrix (`Q5` Reconciliation & `Q8` Payout Permissions)
- **Verified Code State ([src/server/auth/rbac.ts](file:///Users/apple/Downloads/Primerides/primerides-step2a/src/server/auth/rbac.ts#L5-L19)):** Currently lacks `PAYOUTS_MANAGE`, payout approval, and fine-grained reconciliation keys.
- **Proposed Permission Constants (`rbac.ts` + `StaffManager.tsx` — awaiting Owner confirm):**
  - `RECONCILIATION_VIEW` / `RECONCILIATION_INVESTIGATE` — view exception queue, attach investigation notes/proofs (cannot clear flag).
  - `RECONCILIATION_APPROVE` — Finance/Accounts Head approval step (`Q3`/`Q6`).
  - `RECONCILIATION_RESOLVE` — resolve exception & clear `requiresReconciliation` handover block (`Q5`, requires attached Finance approval + 6-item `Q6` evidence).
  - `PAYOUTS_MANAGE` — initiate & process offline Finance payouts (`Q8`).
  - `PAYOUTS_APPROVE` — separate second-person approver / completion sign-off above `Q9` INR threshold (`Q8`, `Q9`).
- Define role compatibility & `superadmin` bypass vs explicit four-eyes enforcement under **`Q9` (`9A`)** (mandatory payout proof + second-person approval when the configured INR threshold requires it; exact INR threshold remains **UNRESOLVED** and must not be invented).

### `SPEC-06` — `Q7` Option B + `Q10` (`Admin-select`) Mixed-Method Refunds & Failure Rules *(Supersedes Prior Proportional / Gateway-First Interpretations)*
- **Confirmed Policy (`Q10 = Admin-select`):** Admin explicitly selects the refund source payment ID(s) and refund order (superseding proportional `Option A` from early 2026-12-04 and prior gateway-first FIFO). **Non-negotiable `D03` safeguard preserved:** Regardless of admin selection, Razorpay sources (`gateway === "razorpay"` + `/^pay_/`) must execute via Razorpay Refund API, and offline sources (`cash`/`card_pos`/`upi`/`offline`) must execute exclusively via Finance payout queue (never sent to Razorpay).
- **Required API & UI Specification:**
  - `POST /api/v1/admin/bookings/[id]/refund` (and `BookingsManager` refund modal) must accept validated `sourceAllocations: Array<{ paymentId: number; amountPaise: number }>` ordered/selected by admin whose sum equals `refundAmountPaise`, where each `amountPaise <= source.availableRefundablePaise` in integer paise (`allocateRefundAcrossCapturedPayments` supports explicit allocation mode instead of overriding admin's order).
  - **Interaction (`Q7` Option B + `Q10` + `Q23` Option B):** Customer self-cancellation is blocked (`409` / disabled UI directing to Support) for offline-paid bookings (`cash`/`card_pos`/`manual UPI`). Define explicitly whether mixed `Razorpay + Offline` bookings also require Support/Admin cancellation under `Q7` Option B so Admin can exercise `Admin-select` (`Q10`).
  - If an admin-selected multi-source refund triggers partial chunk failure (e.g. selected `pay_A` succeeds and `pay_B` fails), enter **`Q23 Option B`** recovery flow cleanly (no auto-reassignment to a different source without Finance review).

### `SPEC-11` *(NEW)* — `Q12` (`12B`) Goodwill Refund Accounting & Handover Consequences *(Supersedes Prior `12A` Interpretation)*
- **Confirmed Policy (`Q12 = 12B`):** Goodwill refunds are treated as a **rental reduction** and **affect the rental `outstandingBalance`** (superseding earlier `12A` separate non-balance-reopening interpretation).
- **Documented Engineering Consequences (Do NOT silently invent unapproved workarounds):**
  1. Recording a partial goodwill refund (`refund_purpose: "goodwill_adjustment"` or rental refund with `cancelBooking: false`) deducts from `netPaid`, causing `outstandingBalance = totalRequired - netPaid` to **reopen (`> 0`)** and `isFullyPaid` to become **`false`**.
  2. **Booking Handover Gate Consequence:** If a goodwill refund is issued *before* vehicle handover (`confirmed` -> `active`), `status/route.ts` will block handover because `isFullyPaid === false` and `outstandingBalance > 0` unless either the customer pays the reopened balance or Admin adjusts the booking rental tariff/discount (`total_amount` / bill credit note).
  3. **Post-Trip / Reporting Consequence:** Issuing a goodwill refund on an `active` or `completed` booking reopens `outstandingBalance` in `AccountsManager` / customer portal (`uncollectedBalance`).
  4. **Action Required Before Coding:** Confirm with Product/Finance whether goodwill reductions require a separate bill-reduction adjustment (reducing `total_amount` alongside the refund) or are intentionally meant to leave the reopened `outstandingBalance` visible until settled/adjusted.

### `SPEC-07` — `Q23` Option B Finance Recovery Queue, Retries & Accounting State Machine
- **Impact on `SLICE-01` & `SLICE-05`:** Originally `PR_SEC_002_FINAL_IMPLEMENTATION_PLAN.md` put **Option A** (abort cancel) in `SLICE-01`. Because the Owner chose **`Q23 Option B`**, cancelling a booking with a partial multi-chunk failure (`pay_A ₹3,000` succeeds/pending, `pay_B ₹2,000` fails):
  1. Immediately transitions booking to `cancelled` (releasing vehicle inventory for rebooking) and closes any open `pending` Razorpay `order_*` rows.
  2. Preserves `pay_A` refund row (`"refunded"` or `"pending"`) and `pay_B` failed row (`"failed"`, `failed_at`, error metadata), plus creates/queues a **Finance Recovery Task** for the failed `₹2,000` chunk (explicit link `original_payment_id: B.id`, remaining recoverable `2000` paise).
  3. Updates `tbl_cancellations.refund_amount` strictly to **committed `"refunded"`** total (`₹3,000` if `pay_A` processed, `₹0` if pending), keeping `processed_at = null` until **both** any pending chunk settles AND the `₹2,000` recovery chunk finishes.
  4. Sets `metadata.reconciliation_required = true` (`partial_cancellation_refund_failure`), blocking any repeat `DELETE /bookings/[id]`, duplicate refund on `pay_A`, or clearing without `Q6` 6-item evidence.
  5. Sends honest customer notification stating exact breakdown (refunded vs pending vs failed-queued for Finance recovery) and fires 4-channel `Q2` ops alert.
  - **Release Safety Note:** Because `SLICE-01` alone cannot expose the `SLICE-05` Finance recovery UI/queue, **`SLICE-01` + `SLICE-05` remain deployment-coupled** before staging/production (`BLK-TECH-03`).

### `SPEC-08` — `Q16` Dual Status Representation (`gateway_status` + Canonical Internal Status)
- **Owner Direction (`Q16 Option C`):** Maintain one normalized internal payment status across all methods while preserving exact original gateway statuses.
- **Proposed Technical Mapping:**
  - Keep `tbl_payments.status` as the normalized internal status: `"pending"` | `"scheduled_at_handover"` | `"pending_verification"` | `"captured"` *(canonical settled write)* | `"failed"` | `"refunded"` (reading legacy `"successful"` transparently as settled in `accounting.ts` and queries until optional backfill).
  - Store exact raw Razorpay values (`created`, `authorized`, `captured`, `failed`, `processed` on refunds) in `metadata.gateway_status` + `metadata.gateway_event` + `metadata.gateway_raw_captured_at` (non-destructive, zero migration required).

### `SPEC-09` — `Q19` Admin Status Transition Guardrails (`Payment` + `KYC` + `Vehicle Availability` + `Audit Reason`)
- **Owner Direction (`Q19 Option E`):** Every admin status transition must check all four dimensions:
  1. **Transition Allowlist:** `pending -> confirmed | cancelled | expired`; `confirmed -> active | cancelled`; `active -> completed | cancelled`; `cancelled`, `completed`, `expired` strictly terminal (never reopenable). Direct `pending -> active` only allowed if walk-in/desk satisfies all handover checks atomically.
  2. **Payment Check:** `confirmed` / `active` requires settled balance (`outstandingPaise === 0`, `!requiresReconciliation` per `Q13`); cancelling a booking with settled funds requires `PAYMENTS_MANAGE` / refund handling (`GAP-ADV-004`).
  3. **KYC Check:** `active` (handover) requires verified DL (`tx.identityDocument.findFirst` inside `tx`) and non-null `customer_id`.
  4. **Vehicle Availability Check *(NEW requirement from `Q19`)***: On reactivation/activation (`pending -> confirmed` or `pending -> active` or `extendBookingSafe`), acquire `tbl_cars FOR UPDATE -> tbl_bookings FOR UPDATE` (or verify car active/maintenance status + overlapping `confirmed`/`active` count `< car.fleet_count`) so an expired/unpaid booking never overbooks a car claimed elsewhere. *(Lock-order note: if `status/route.ts` acquires `tbl_cars FOR UPDATE`, it **must** acquire `tbl_cars` BEFORE `tbl_bookings` cleanly matching `createBookingSafe` & `extendBookingSafe` to preserve AB-BA deadlock safety!)*
  5. **Audit Reason:** Require non-empty `reason` (`>= 10` chars) on admin status changes, stored in `BookingStatusHistory` & `AuditLog`.

### `SPEC-10` — Unresolved Numeric Thresholds, Accounting Rules & Legal Confirmation Required Before Coding
Before coding the exact slices below, Engineering needs confirmed written definitions for:
1. **`Q9` (`9A`) Fixed INR Payout Threshold *(UNRESOLVED — do NOT invent)*:** Exact `₹` amount above which second-person (`PAYOUTS_APPROVE`) confirmation is mandatory (`<= threshold` requires mandatory payout proof only).
2. **`Q17` Auto-Expiry Timeout Bounds & Initial Default:** Initial admin setting default (e.g., `30` minutes), minimum safe bound (must exceed `Q1`'s `2-minute` attempt lock, e.g., `>= 10` or `>= 15` minutes), maximum bound (e.g., `180` minutes), and explicit confirmation that `pending_verification` UPI UTRs + `handover_cod` reservations remain excluded from expiry.
3. **`Q11` Business/Legal Sign-off:** Legal/commercial confirmation of the `<12h` partial-payment deposit rule and updated `/terms` copy for 100% upfront payment policy + `Q11`/`Q20` booking-bill vs post-trip boundary (`SPEC-02`).
4. **`Q5` / `Q8` Permission Names & Role Mapping (`SPEC-05`)** + **`Q2` Admin Panel Notification Table vs Derived Feed (`SPEC-04`)**.
5. **`Q12` (`12B`) Handover & Bill-Reduction Impact (`SPEC-11`)** + **`Q10` (`Admin-select`) Mixed `Q7`/`Q23` Failure Handling (`SPEC-06`)**.

---

## 3. Updated Slice Coupling Matrix (`SLICE-01` .. `SLICE-06`)

| Slice | Key Revisions Driven by `2026-12-04` Selections & Clarifications | Still Pending Before Slice Code Starts |
|---|---|---|
| **SLICE-01** | Add `Q23 Option B` state contract (`cancelled` + `refund_amount = committedRefundedSum` + failed chunk recovery marker + zero `"₹5,000 refunded"` false claims) paired with fail-closed `C03` guard & `C01` FK fix. | Confirm `Q23 Option B` recovery entity storage (JSON metadata on `Payment` + queue query vs migration) & pre-`SLICE-01` `npm run build` baseline. |
| **SLICE-02** | `Q16 Option C` (`status: "captured"` + preserved `metadata.gateway_status`), **`Q12` (`12B`)** rental-reduction accounting impacting `outstandingBalance`, **`Q10` (`Admin-select`)** explicit allocation mode in `accounting.ts` + `D03` channel boundary, `Q13 Option D` block scope. | Finalize `Q12` (`12B`) handover/bill-reduction semantics (`SPEC-11`) & `SPEC-01` booking bill bounds. |
| **SLICE-03** | Add **`Q1` (`1A`)** immediate duplicate ack + ~120s attempt lock + `/api/v1/payments/order-status` polling (`SPEC-03`), `Q11` full-upfront checkout guard (`requested === outstanding`), **`Q14` (`14A`)** pending-UTR block + customer Withdraw / admin Reject actions, **`Q15` (`15B`)** exact-match UTR check, `Q18` pending vs confirmed notify split. | Confirm `Q11` walk-in/handover exemptions (`SPEC-01`) & exact `create-order` 120s UX states. |
| **SLICE-04** | Add `Q19` vehicle availability lock (`tbl_cars -> tbl_bookings`) & mandatory audit reason on admin status changes (`SPEC-09`), `Q17` `SiteSetting` configurable expiry TTL & `handover_cod`/UTR exclusion, `Q5`/`Q8` new `rbac.ts` permission constants. | Written approval of `Q5`/`Q8` RBAC key names (`SPEC-05`) & `Q17` initial TTL/bounds (`SPEC-10`). |
| **SLICE-05** | Build `D03`/`Q7 Option B` Support-only offline cancellation (plus mixed rule), `Q8`/`Q9` (`9A`) `PAYOUTS_MANAGE` + `PAYOUTS_APPROVE` mandatory proof & thresholded 4-eyes queue, **`Q10` (`Admin-select`)** refund source/order UI & API, **`Q23 Option B` Finance recovery queue**, `Q4`/`Q5`/`Q6` hybrid Admin+DBA reconciliation + 6-item evidence, `Q1` (`1A`) Finance resolution customer notice, `Q2` 4-channel alerts. | **`Q9` INR threshold**, `Q2` Admin Panel notification table vs view decision (`SPEC-04`), DLT/WhatsApp templates. |
| **SLICE-06** | `Q20` dedicated post-trip extra-km/damage settlement module (`SPEC-02` reconciled with `Q11` bill inclusion), `Q21` real revenue dashboard, `Q22` segregated 6-part financial reporting & CSV (reflecting `Q12` `12B` balances), `pdf.ts`/invoice fix, `test:layout` `28/28` + mobile `GAP-ADV-001` fix. | Reconcile `Q11` vs `Q20` architecture (`SPEC-02`) & confirm `Q11 <12h` legal rule before release. |
