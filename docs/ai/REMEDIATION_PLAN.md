# PrimeRides — `WS1–WS12` Remediation Plan, Accounting Spec & Release Gates

**Status:** Planning Specification Only — **Implementation NOT Authorized; Release `BLOCK RELEASE`**.  
**Baseline:** `/Users/apple/Downloads/Primerides/primerides-step2a` (`step2a/reconciled-payment-security` @ `4e8b4dd`).

---

## 1. Workstream Map (`WS1–WS12`) & Coupling Rules

| WS | Scope Summary | Linked Findings | Legacy Slice Parity | Key Unresolved / Gate Dependencies |
|---|---|---|---|---|
| **WS4** | Foundational Admin Security, Auth, RBAC (`PAYMENTS_MANAGE` on `/refund`, `/audit`, `/cms/*`, `/leads`, `/upload`, `dashboard/revenue`, `Q19` transitions, `P1-SUP-003` `req` forwarding) | `H04` (`status`), `H06`, `M01`, `P1-SUP-003`, `004`, `NEW-G03-01`, `03` (`revenue` RBAC), `08` | `SLICE-04` *(core)* | Exact permission constants (`Q5`, `Q8`, `audit`, `leads`, `upload`, `revenue`); formal `Q19` transition matrix |
| **WS6** | Password Recovery (`forgot-password` token removal in all envs, `middleware` unlock), Blog XSS, Notification correctness (`Q18`, `Q2`) | `P1-SUP-007`, `NEW-G03-04`, `NEW-G03-07` (`XSS`) | `SLICE-03` / `SLICE-06` | Notification provider templates (DLT / Meta); SMTP/SMS verification |
| **WS7** | Pricing (`CarBookingCard` double-discount/GST), Coupon validation/caps (`NEW-G03-09B`), `admin/settings` allowlist + `safe-live-patch.ts`, `L01` precision (`toPaise`) | `M04`/`P1-SUP-008`, `L01`, `NEW-G03-02` (calc), `08`, `09B`, `09F` (config) | `SLICE-02`, `SLICE-03` | Authoritative tax/GSTIN/deposit config |
| **WS1** | Checkout & Settlement (`settlement.ts` for `verify` + `webhook`, `C01` `actor_id: null`, `H01`, `H04`, `H05`, `M03`, `Q1` `120s` lock, `Q14=14A`, `Q15=15B`, `Q16`, `Q18`, `P1-SUP-005`) | `C01`, `H01`, `H04`, `H05`, `M03`, `M04`, `P1-SUP-005`, `007`, `NEW-G03-02`, `09D` | `SLICE-01` (C01), `SLICE-03` | `Q1` lock edge cases; `Q15` walk-in partial interaction; `Q16` canonical enum; `[MYSQL-CONC]` |
| **WS2 + WS3** | **COUPLED WORKSTREAMS (Release Together):** `WS2` (Cancellation, Refund Accounting, `C02`, `C03`/`D03` isolation, `H02`, `H03`, `Q10=Admin-select`, `Q12` Wallet, `Q23` 2-retry + fallback, `P1-SUP-001`/`013`) **+** `WS3` (Finance Payout Recovery Queue, `Q3` SLA/Calendar, `Q4–Q6` Reconcile, `Q8` Superadmin payout approval, `Q9` `>₹50k` 2nd approver) | `C02`, `C03`, `H02`, `H03`, `H04`, `M01`, `M02`, `M03`, `L01`, `P1-SUP-001`, `013`, `NEW-G03-08` | `SLICE-01`, `02`, `05` | `Q8` abstract payout perms; `Q9` pending/reserved inclusion & `Q9+Q8` overlap; `Q6 Option 6A` (`GAP-QA-06`); `Q7+Q10` mixed self-cancel; `Q23` obligation DDL; `Q3` calendar timer |
| **WS5** | Booking Concurrency, `createBookingSafe` / `extendBookingSafe`, Walk-in tx atomicity (`P1-SUP-006`), `cleanup.ts` `Q17`, `deleteCar`, `delete-account` (`NEW-G03-05`), `is_verified` | `H04`, `H06`, `M02`, `I01`/`P1-SUP-009`, `P1-SUP-006`, `NEW-G03-05`, `06`, `08`, `09C` | `SLICE-03`, `SLICE-04` | `[MYSQL-CONC]` real InnoDB proof; `NEW-G03-05` active-booking/balance rule; `Q15` walk-in interaction |
| **WS8** | Real Revenue Analytics (`dashboard/revenue` zero fake floors), Invoice (`pdf.ts` + `invoice/page.tsx`), `AccountsManager` CSV formula safety, `300 km` chart fix | `M02`, `P1-SUP-010`, `011`, `012`, `NEW-G03-03`, `09D` | `SLICE-06` | `Q22` final UI/CSV columns; SQL aggregate indexes; `Q20` bill split |
| **WS9** | Public Fleet filters (`4x4` vs `adventure`), `HeroSection` Lucknow, `"1 Car Left"` fix, `/cars/[slug]` availability, Navbar badges, legacy `primerides.in` cleanup | `NEW-G03-06`, `09C`, `09E`, `09F`, `P1-SUP-002` (domain) | `SLICE-06` / Maintenance | Confirmed `new.primerides.in` canonical domain links |
| **WS10** | Legal & Policy Consistency (`/terms`, `persistedPolicies.json`, `"Zero Security Deposit"`/`"Unlimited KMs"` removal, real GSTIN) | `NEW-G03-09F` | `SLICE-06` / Release | **Hard Legal/Business Gate:** `Q11 <12h`, deposit tiers/SLA, corporate legal identity & GSTIN |
| **WS11** | Mobile App Parity (Real Razorpay WebView/SDK checkout, remove hardcoded `primerides@icici` & `primerides.in`, balance/type parity, `profile.tsx` badges) | `P1-SUP-002`, `NEW-G03-05`, `09C`, `09F` | `SLICE-06` + EAS | `Q20` WebView vs native SDK technical pick; mobile build verification |
| **WS12** | Infrastructure Hardening (`rateLimit.ts` shared store + proxy headers, `CRON_SECRET` fail-closed, secret fallbacks, Playwright secret, prod `.env` templates) | `I01`, `P1-SUP-009`, `013`, `NEW-G03-07`, `09A` | `SLICE-04`, Infra | Redis vs MySQL rate-limit store + Nginx trusted proxy standard |

### Mandatory Dependency & Release Coupling Rules
- **Foundational Development First:** `WS4` (RBAC/Auth) -> `WS6`/`WS7`/`WS1`/`WS5`; independent UI/infra prep can run in parallel branches only under strict file ownership.
- **Hard Release Coupling (`WS2 + WS3`):** `WS2` (cancellations/refunds) and `WS3` (Finance payout & recovery queue) may be developed incrementally, **MUST be integrated and deployed together** so customer/admin cancellations can never generate unrecovered failed refunds or offline obligations without an active Finance recovery/completion workflow.
- **No Premature Release (`SLICE-01..05`):** Staging/production releases are forbidden across partially landed security slices (`GAP-DB-06`).

### 1.1 Individual Workstream Status Ledger (`WS1` Through `WS12` — Added for `GOV-05`)

| WS | Dev Stage / Sequence | Workstream Status | Code Impl Auth | Mandatory Release Coupling | Blocking Prerequisites / Open Owner & Technical Gates |
|---|---|---|---|---|---|
| **`WS1`** | Tier 2 *(After `WS4`)* | **PLANNING / SPECIFIED — UNREMEDIATED** | **NOT AUTHORIZED** | Coupled w/ security baseline (`SLICE-01..05`) | `Q1` lock edge specs, `Q15` walk-in partial interaction, `Q16` enum, `[MYSQL-CONC]` (`G-07`) |
| **`WS2`** | Tier 3 *(Parallel dev w/ `WS3`)* | **PLANNING / SPECIFIED — UNREMEDIATED** | **NOT AUTHORIZED** | **MANDATORY COUPLED RELEASE WITH `WS3`** | `WS3` readiness (`G-11`), `Q9` pending math & `Q9+Q8` overlap, `Q7+Q10` mixed cancel (`G-14`), `Q23` obligation DDL (`G-04`) |
| **`WS3`** | Tier 3 *(Parallel dev w/ `WS2`)* | **PLANNING / SPECIFIED — UNREMEDIATED** | **NOT AUTHORIZED** | **MANDATORY COUPLED RELEASE WITH `WS2`** | `Q5`/`Q8` RBAC keys (`G-12`), `Q6` 6A (`GAP-QA-06`/`G-14`), `Q3` SLA calendar (`G-11`), Finance UAT |
| **`WS4`** | Tier 1 *(Foundational First)* | **PLANNING / SPECIFIED — UNREMEDIATED** | **NOT AUTHORIZED** | Blocks downstream dev & all releases | Exact RBAC identifiers (`G-12`), formal `Q19` transition matrix |
| **`WS5`** | Tier 2 *(After `WS4`)* | **PLANNING / SPECIFIED — UNREMEDIATED** | **NOT AUTHORIZED** | Coupled w/ security baseline & `G-07`/`G-08` | `[MYSQL-CONC]` (`G-07`), non-payment lock audit (`G-08`), `NEW-G03-05` policy (`G-14`), `Q15` walk-in |
| **`WS6`** | Tier 1/2 *(Parallel w/ `WS4`)* | **PLANNING / SPECIFIED — UNREMEDIATED** | **NOT AUTHORIZED** | Before staging (`G-09`/`G-10`) | DLT SMS & Meta WhatsApp templates + SMTP/SMS staging verify (`G-10`) |
| **`WS7`** | Tier 1/2 *(After/with `WS4`)* | **PLANNING / SPECIFIED — UNREMEDIATED** | **NOT AUTHORIZED** | Coupled w/ `WS1` checkout & `WS10` legal | Authoritative tax/GSTIN/deposit config (`G-13`) |
| **`WS8`** | Tier 4 *(After ledger/tx fixes)* | **PLANNING / SPECIFIED — UNREMEDIATED** | **NOT AUTHORIZED** | Staging & UI/reporting gates (`G-11`, `G-15`) | `Q22` final UI/CSV columns, `Q20` bill split, SQL aggregate indexes (`G-04`) |
| **`WS9`** | Tier 4 *(Independent dev)* | **PLANNING / SPECIFIED — UNREMEDIATED** | **NOT AUTHORIZED** | Pre-release public quality (`G-15`) | Canonical `https://new.primerides.in/` links confirmed |
| **`WS10`** | Tier 4 *(Business/Legal-Gated)* | **BLOCKED ON LEGAL / BUSINESS SIGN-OFF** | **NOT AUTHORIZED** | **Hard Release Gate (`PR-REL-001` / `G-13`)** | Legal & Business sign-off on `Q11 <12h`, `/terms`, deposit SLA/tiers, corporate GSTIN (`G-13`) |
| **`WS11`** | Tier 4 *(After `WS1` & `WS5`)* | **PLANNING / SPECIFIED — UNREMEDIATED** | **NOT AUTHORIZED** | Parity w/ `/api/v1/*` (`WS1`, `WS5`, `WS9`) | Owner pick of `Q20` WebView vs native Razorpay SDK + EAS mobile build verification |
| **`WS12`** | Tier 2 *(Infra / Staging Prereq)* | **PLANNING / SPECIFIED — UNREMEDIATED** | **NOT AUTHORIZED** | Hard pre-staging gate (`G-09`, `G-10`) | Redis vs MySQL rate-limit store decision, Nginx trusted proxy config, prod `.env` verification (`G-10`) |

---

## 2. Proposed Refund & Finance Accounting Model *(PROPOSED — NOT SCHEMA-APPROVED)*

Six non-overlapping reporting buckets (never additive liability components):
1. `actualRefunded` — Committed completed refunds (`"refunded"`) or completed Finance offline payouts.
2. `pendingGatewayRefunds` — In-flight Razorpay refunds (`pending`), excluded from Finance recovery liability until failed/recoverable.
3. `pendingOfflineFinancePayouts` — Created/awaiting-completion Finance offline payout obligations (`D03` / `Q23` fallback).
4. `reservedAllocations` — Total refundable funds held against active allocations (`pendingGatewayRefunds` + open recovery/payout obligations, counted **once per obligation ID**).
5. `remainingRefundableBalance` — Booking settled eligible amount minus (`actualRefunded` + `reservedAllocations`).
6. `outstandingFinanceLiability` — Unresolved Finance obligations (offline payouts + `Q23` failed recovery). Every underlying refund obligation retains one stable identity across gateway recovery -> offline bank payout transition (counting once in liability, holding reservation intact, and releasing **exactly once** upon verified Superadmin completion — never on pending/failed attempts).
- **Separate Ledgers:** Security deposits (`D06`) and PrimeRides Wallet goodwill (`Q12`) use separate ledgers/liabilities and never corrupt rental refund balances.
- **Channel Isolation:** Offline channels (`CASH`, `POS/card terminal`, `Manual UPI`, `Manual bank transfer/UTR`) never invoke Razorpay APIs (`D03`); UTR is transfer evidence, not a channel.

---

## 3. Approval Boundary Matrix (`Q8` / `Q9` / `Q23`) & RBAC Safeguards

- Existing `rbac.ts` `PAYMENTS_MANAGE` authorizes payment/refund actions only; it **MUST NOT** implicitly grant payout initiation or payout approval.
- New payout/reconciliation permission identifiers remain **abstract (`[PAYOUT_INIT]`, `[PAYOUT_APPROVE]`, `[RECON_*]`)** until owner approval.
- **`Q9` Cumulative Threshold (`OWNER_APPROVED_IN_CONVERSATION`):** Cumulative customer booking refunds `> ₹50,000` require a second authorized **Finance/Accounts** approver (distinct from initiator; not silently replaced by Superadmin). Exact `₹50,000` does not trigger second approval. *Open:* whether pending/reserved amounts count toward the cumulative sum.
- **`Q8` Payout Approval (`OWNER_APPROVED_IN_CONVERSATION`):** Offline payout approval requires **Superadmin** authorization; initiator cannot self-approve; non-Superadmin Finance Lead cannot approve. *Open:* exact interaction when both `Q9` and `Q8` apply simultaneously (`Q23` offline fallback > ₹50k).

---

## 4. Database Locking Posture (`PROVISIONAL — DO NOT FINALIZE`)

- **Provisional Lock Direction (`GAP-DB-01..03`):** `tbl_cars -> tbl_coupons -> tbl_bookings -> tbl_invoice_sequences` (`INSERT IGNORE` + `FOR UPDATE`), with pre-transaction idempotency checks and explicit `{ maxWait: 10000, timeout: 15000 }` on Prisma transactions (`GAP-DB-08`).
- **Status:** Strictly **PROVISIONAL** until remaining non-payment transaction paths (`admin/cars/[id]`, `admin/documents/[id]/{approve,reject}`, `admin/locations`, `admin/staff`, `admin/testimonials`, `server/actions/staff.ts`) are runtime-tested and dual-connection InnoDB barriers (`[MYSQL-CONC]`) pass without deadlocks.

---

## 5. Pre-Implementation & Release Gate Register (`G-01` .. `G-16`)

*Binary pass/fail criteria for `V-2B-01..V-2B-05` and `G-04..G-16` are formally specified in [docs/ai/ACCEPTANCE_EVIDENCE.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/ACCEPTANCE_EVIDENCE.md) §4. Production release/rollback procedures are drafted under [docs/OPS_ROLLBACK_RUNBOOK.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/OPS_ROLLBACK_RUNBOOK.md) (still `BLOCK RELEASE`).*

| Gate | Purpose | Current Status |
|---|---|---|
| **G-01** | Workspace (`step2a/reconciled-payment-security` @ `4e8b4dd`): pre-2A code/test baseline (`15` mod / `59` untracked) & post-2A doc baseline (`22` mod / `73` untracked; see `PROJECT_STATE.md` baseline ledger) | **PASSED (`V-2B-03` Verified)** |
| **G-02a / G-02b** | Owner-policy traceability (`G-02a` report-level vs `G-02b` Phase 2A/2B repo consolidation & `V-2B-01..04`) | `G-02a` **PASSED**; `G-02b` **PASSED (`V-2B-01..04` PASS; Phase 2C NOT STARTED)** |
| **G-03** | Complete 338-file static source inventory (`334 FULL` + `4 BINARY_ASSET`) | **CLOSED (Static Only — Runtime `NOT VERIFIED`)** |
| **G-04 .. G-10** | Prisma migration baseline cleanup (`G-04`), prod read-only SQL audit `PR-DB-001` (`G-05`), backup+restore `PR-OPS-001` + rollback unknowns (`G-06`), `[MYSQL-CONC]` (`G-07`), invoice-sequence + non-payment concurrency (`G-08`), `rzp_test_` staging roundtrip `PR-PAY-001` (`G-09`), prod env/secret verification (`G-10`) | **OPEN / NOT RUN (Requires Separate Authorization; binary criteria in `ACCEPTANCE_EVIDENCE.md` §4.2)** |
| **G-11 .. G-15** | Finance `WS2+WS3` readiness (`G-11`), final RBAC matrix (`G-12`), Legal `/terms` + `Q11 <12h` (`G-13`), `Q6` 6A resolution `GAP-QA-06` (`G-14`), `npm run build` + `test:layout 28/28` (`G-15`) | **OPEN / BLOCKED (Binary criteria in `ACCEPTANCE_EVIDENCE.md` §4.2)** |
| **G-16** | OpenCode fresh read-only Plan-mode onboarding validation (`V-2B-05`) | **PASSED — `VALIDATED FOR CONTROLLED DEVELOPMENT USE`** (`opencode v2.5.1` via Homebrew v2 at `/opt/homebrew/bin/opencode`, Desktop `v2.4.6` untouched, session `ses_d95bcf3cbffeQwHkAmrk2CWKME`, `10/10` criteria passed per report, zero credentials, zero file edits; does **not** verify app production readiness) |

*Note: Phase 2B (`V-2B-01..V-2B-05`) PASSED `5/5`; governance remediation for `GOV-01..GOV-06` is tracked in [docs/ai/FINDINGS_REGISTER.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/FINDINGS_REGISTER.md) §5 (`GOV-02`/`04`/`05` resolved; `GOV-01`/`03`/`06` partially resolved pending owner decisions/Phase 2C/VPS verification). Phase 2C archiving/deletions remain **NOT STARTED**, and application release status remains **`BLOCK RELEASE`**.*
