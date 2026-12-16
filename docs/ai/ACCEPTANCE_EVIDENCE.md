# PrimeRides — Acceptance Specifications & Observed Evidence Register

**Honesty Rule ([docs/EVIDENCE_STANDARDS.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/EVIDENCE_STANDARDS.md)):** Never conflate planned acceptance specs (`NOT RUN` / `MISSING`) with executed evidence, and never claim mocked `txQueue` tests prove InnoDB locking or Razorpay behavior.

---

## 1. Observed Baseline Verification Results *(Captured `2026-12-03` – `2026-12-06`)*

| Command / Check | Observed Exit / Result | Tier & Real Limitations |
|---|---|---|
| `npx vitest run __tests__/step2f1-webhook-hardening.test.ts` | **Exit `0`** (`1` file / `7` tests) | `[UNIT-MOCK]` — uses `vi.mock` & JS `txQueue`; proves branching logic only, not MySQL locks/FKs. |
| `npm test` (`vitest run`) | **Exit `0`** (`43` files / `278` tests passed, `0` failed, `0` skipped) | `5` suites `[UNIT-MOCK]`, `8` suites `[PRISMA-LOCAL]` sequential; **`0` payment `[MYSQL-CONC]` tests**; `concurrency.test.ts` Test 3 has **`0` `expect()` assertions** and skips silently if seed cars absent (`GAP-QA-02`); `vitest --coverage` inactive (`GAP-QA-03`). |
| `npm run check:all` | **Exit `0`** (`0` TS errors across web & mobile) | Static TypeScript compilation only. |
| `npm run lint` | **Exit `0`** (`0` errors, **`777` warnings**) | Unchecked warning delta on modified payment files (`GAP-QA-10`). |
| `npm run test:layout` (`scripts/test-admin-layout-regression.mjs`) | **Exit `1` FAILED** (`13` passed / **`15` failed** of `28`) | Static string matcher drifted (`GAP-QA-05`); zero Playwright DOM verification. |
| `npm run build` | **`NOT RUN`** | Production Next.js build on current dirty tree unverified (`BLK-TECH-01`). |
| `PR-DB-001` (`scripts/prod-payment-db-readonly-audit.sql`) | **`NOT RUN`** | Production DB tables, `ENGINE=InnoDB`, `UNIQUE transaction_ref`, `_prisma_migrations` unverified. |
| `PR-OPS-001` (Backup + Isolated Restore) | **`NOT RUN`** | No fresh backup or isolated test restore log exists. |
| `T-STG-RZP` (Staging Razorpay `rzp_test_`) | **`NOT RUN`** | Zero staging webhook/refund/checkout roundtrip logs exist. |

---

## 2. Planned Acceptance Test Specifications *(ALL `MISSING` / `NOT RUN` — Planning Targets Only)*

All planned test specs exist for authoring **after** owner/technical blockers clear and implementation authorization is granted (`PR_SEC_002_FINAL_TEST_PLAN.md` + P2-A/B/C `AT-*` expansions):

- **Policy & Role Matrix (`AT-D03-01`, `AT-Q8-01`, `AT-Q9-01`, `AT-Q23-01`):**
  - Separate `Staff A` (`PAYMENTS_MANAGE` only -> rejected on payout init/approve), `Staff B` (abstract payout init -> cannot self-approve), `Superadmin C` (payout approval + mandatory evidence).
  - `AT-Q9-01`: `₹50,000` cumulative -> single approver; `₹50,001` -> requires distinct 2nd authorized Finance/Accounts approver (cannot bypass via split requests or self-approval; zero gateway call prior to required approval).
  - `AT-Q23-01`: Cancel & release vehicle immediately; allow max 2 manual Razorpay retries, reject 3rd retry; transition existing stable recovery obligation to pending Finance offline payout obligation (no duplicate liability, no auto bank transfer, retains reservation on failure, releases once upon Superadmin completion; late webhook idempotent).
- **6-Bucket Accounting & Channels (`AT-Q10-01`, `AT-Q12-01`):**
  - Isolate `CASH`, `POS/card terminal`, `Manual UPI`, `Manual bank transfer/UTR` from Razorpay API; distinguish `actualRefunded`, `pendingGatewayRefunds`, `pendingOfflineFinancePayouts`, `reservedAllocations`, `remainingRefundableBalance`, `outstandingFinanceLiability`.
  - Eligible wallet-funded cancellation returns only policy-eligible amount to PrimeRides Wallet (never bank).
- **SLAs, Webhooks & Checkout (`AT-Q1-01`, `AT-Q3-01`, `T-WH-D01`, `T-WH-D02`, `T-NEW-Q2-ALERTS`):**
  - `AT-Q1-01`: `~120s` attempt lock + `Success` / `Failed — Pay Again` / `Still processing` + mid-lock webhook safety.
  - `AT-Q3-01`: Configurable Superadmin office hours/weekly offs/holidays calendar fixture (`8h` critical / `48h` general business working hours, logged external-evidence pauses, Superadmin/MD escalation).
  - `T-WH-D01`/`D02`: Genuine captures (`D01`/`D02` on settled/cancelled/expired/superseded orders) persist `"captured"` + `reconciliation_required: true`, suppress confirm email, ack `200 OK`; invalid sig/malformed rejected (`400`/`401`); failed DB persistence never returns `200`.
- **Implementation Acceptance Suites (`SLICE-01..06` / `WS1–WS12`):**
  - `T-C01-A/B`, `T-C02-A/B`, `T-NEW-C02-PARTIAL`, `T-NEW-C03-GUARD`, `T-ACC-01..05`, `T-LOCK-01`, `T-NEW-DB-TIMEOUT`, Dual-connection `[MYSQL-CONC]` (`T-VER-01`, `T-VER-02`, `T-ORD-01`, `T-REF-RACE`, `T-COUPON`, `T-NEW-BOOK-LOCK`, `T-OFF-02`, `T-NEW-Q19-AVAIL`), `T-NEW-VER-PARITY`, `T-WH-REPLAY/REF/EXC`, `T-NEW-Q1-LOCK`, `T-NEW-UTR-14A-15B`, `T-NEW-MANUAL-ORDER`, `T-NEW-NOTIF`, `T-RBAC-01`, `T-NEW-Q5-Q8-RBAC`, `T-NEW-CARS-PLAN`, `T-HAND-01/02`, `T-STAT-01`, `T-NEW-WALKIN`, `T-NEW-DELACCT`, `T-CRON-01`, `T-NEW-Q17-TTL`, `T-OFF-01`, `T-REC-01`, `T-NEW-Q2-ALERTS`, `T-REP-01`, `T-NEW-INVOICE`, `T-NEW-POSTTRIP`, `T-NEW-MOBILE`, `AT-G03-01..10`, `T-QA-BUILD`, `T-QA-LAYOUT`, `T-STG-RZP`.
- **Execution Authorization Gate:** Running builds, tests, `[MYSQL-CONC]`, staging Razorpay, `PR-DB-001`, or `PR-OPS-001` requires separate explicit authorization.

---

## 3. Phase 2B Read-Only Validation & OpenCode Onboarding Evidence *(2026-12-12)*

*All Phase 2B results below preserve the strict distinction between Phase 2B read-only verification / OpenCode onboarding outputs and unexecuted application tests/builds (Section 1 runtime/build/MySQL/staging items were **NOT re-run** during Phase 2B or this documentation update).*

### 3.1 Phase 2B Gate Outcomes (`Overall: PASS — 5/5 Gates`)

| Gate ID | Scope | Recorded Result | Verification Scope & Notes |
|---|---|---|---|
| **V-2B-01** | Reference & link integrity (`31` documentation/rules files after `AGENTS.md:12-40` correction) | **`PASS`** | Reported & observed clean (`0` broken markdown links across `84` links; `0` active stale pointers; `AGENTS.md` Next.js tail verbatim; non-blocking provenance/future-spec/generic labels noted separately). |
| **V-2B-02** | Decision & finding fidelity (`OWNER_DECISIONS`, `DECISION_LOG`, `FINDINGS_REGISTER`, `REMEDIATION_PLAN`, `ACCEPTANCE_EVIDENCE`, `PROJECT_STATE`) | **`PASS`** | Preserves `D01–D06`/`Q1–Q23` provenance classes, `Q6`/`Q19`/`Q12` locks, individual `P1-SUP-003` & `NEW-G03-01`/`06` splits, `WS2+WS3` coupling, and `NOT RUN` test labels. |
| **V-2B-03** | Protected file & test hook integrity | **`PASS`** | Reported all `32/32` `KEEP` files & `15/15` pre-existing dirty `src/`/`__tests__/` files SHA-256 unchanged, `DECISION_LOG` lines `1–20` unchanged, `vitest.config.ts -> scratch/empty.js` intact, and all `196` original audited files present (`Phase 2C` not started). |
| **V-2B-04** | Secret & production boundary scan | **`PASS`** | Zero exposed secrets, keys, or PII; active governance/architecture docs reflect `/opt/primerides/app` & `https://new.primerides.in/` *(non-blocking legacy `primerides.com` example hostnames noted in VPS/cloud snippets)*. |
| **V-2B-05** | Fresh isolated OpenCode onboarding (`plan` mode) | **`PASS`** | Independently executed via OpenCode CLI; **`10 / 10`** onboarding criteria passed per session report (with six governance follow-ups `GOV-01..GOV-06` logged in `FINDINGS_REGISTER.md` §5). |

### 3.2 OpenCode Installation & Readiness Evidence

- **Readiness Status:** **`VALIDATED FOR CONTROLLED DEVELOPMENT USE`** *(Strict limitation: onboarding validation proves documentation portability only — it does **NOT** establish application production readiness, test passing, or deployment authorization. OpenCode must continue obeying all owner-approval and production-isolation rules.)*
- **Installation:** Official Homebrew v2 formula (`anomalyco/tap/opencode-v2`) installed from `https://opencode.ai/docs`; Version **`opencode v2.5.1`**; Binary **`/opt/homebrew/bin/opencode`**. Existing `/Applications/OpenCode.app` (`opencode v2.4.6`) left untouched.
- **Session & Auth Boundaries:** Isolated read-only Plan-mode session **`ses_d95bcf3cbffeQwHkAmrk2CWKME`** (`opencode --standalone run --agent plan --model opencode/deepseek-v4.1-flash-free`); zero provider credentials configured (`No authenticated integrations`, free built-in model); **`0` project files created, edited, moved, archived, or deleted** during onboarding (`staged=0`, `modified=22`, `untracked=73`, `deleted=0` preserved).


---

## 4. Formal Verification Rubrics (`V-2B-01..05`) & Binary Gate Criteria (`G-04..G-16`) *(Added for `GOV-04`)*

All pass/fail conditions below are derived strictly from existing approved owner decisions (`D01–D06`, `Q1–Q23`), `docs/EVIDENCE_STANDARDS.md`, `.agents/rules/`, and `.agents/skills/release-gate/SKILL.md`. No new business policy is introduced here.

### 4.1 Phase 2B Read-Only Validation Rubric (`V-2B-01` Through `V-2B-05`)

| Gate ID | Binary `PASS` Criteria *(All Required)* | Binary `FAIL / BLOCKED` Trigger |
|---|---|---|
| **`V-2B-01`** | Inspect canonical & active rules/docs (`31` files); `0` broken local Markdown links; `0` unresolved stale pointers in active instructions; `AGENTS.md` Next.js rules block intact verbatim; non-blocking historical/example strings separated cleanly. | Any broken local Markdown link or active stale path pointer in canonical docs/instructions. |
| **`V-2B-02`** | Canonical docs preserve `D01–D06`/`Q1–Q23` exact provenance tiers (`ON_DISK` vs `CONVERSATION` vs `PROPOSED` vs `OPEN` vs `HISTORICAL`); `Q6` keeps `6` approved categories + unapproved `Option 6A` (`GAP-QA-06` active); `Q19` keeps `>=10`-char reason; `Q12` Wallet & `12B` history accurate; individual finding states (`P1-SUP-003`, `NEW-G03-01` split, `NEW-G03-06` split) & `NOT RUN` test honesty preserved. | Any silent policy promotion, missing blocker (`GAP-QA-06`), merged/dropped finding ID, or false pass claim. |
| **`V-2B-03`** | Pre-edit & post-edit SHA-256 hashes prove `32/32` `KEEP` files & `15/15` pre-existing dirty source/test files unchanged; `DECISION_LOG.md` lines `1–20` unchanged; `vitest.config.ts -> ./scratch/empty.js` intact; `0` deletions/archives performed (`Phase 2C` unexecuted). | Any unintended hash mutation, missing file, or unauthorized deletion/archiving. |
| **`V-2B-04`** | Zero secrets, API keys, passwords, private keys, or customer PII printed/committed; canonical ops docs specify `https://new.primerides.in/` and `/opt/primerides/app` and isolate legacy `primerides.in` / unverified `.agents/` templates. | Any secret/PII exposure or blurring of production boundary rules. |
| **`V-2B-05`** | Fresh isolated OpenCode CLI onboarding session (`plan` / read-only mode, `0` repo mutations, `0` unapproved cred injection, repo files only) reconstructs all `10` onboarding criteria with exact file citations (`PASS 10/10`) and logs any governance gaps without modifying code. | Session enters write mode, leaks secrets, mutates repo, invents policy, or fails any of the `10` criteria. |

### 4.2 Binary Acceptance Criteria for Pre-Implementation & Release Gates (`G-04` Through `G-16`)

| Gate ID | Binary `PASS` Criteria *(Evidence Required per `docs/EVIDENCE_STANDARDS.md`)* | Binary `FAIL / BLOCKED` Condition |
|---|---|---|
| **`G-04`** | Prisma migration baseline reconciled on staging (`GAP-DB-09` `21` init-migration tables vs `27` schema models aligned without destructive data loss), versioned `prisma migrate deploy` succeeds cleanly, and `_prisma_migrations` matches schema. | Unreconciled migration drift, failed `migrate deploy`, or ad-hoc `prisma db push` in staging/prod. |
| **`G-05`** | Operator runs expanded `scripts/prod-payment-db-readonly-audit.sql` (incl. `_prisma_migrations`, InnoDB engine check, isolation level, deduped Query #9) read-only on production; `0` non-InnoDB payment/booking tables, `0` unresolved missing constraints/corrupt ledger invariants, or documented safe remediation plan signed off. | Script `NOT RUN`, MyISAM tables found, unaddressed duplicate `transaction_ref` / negative/corrupt amounts, or write queries executed. |
| **`G-06`** | Fresh production DB dump (`mysqldump`), `/opt/primerides/app/public/uploads`, and `/opt/primerides/app/storage/documents` captured **AND** successfully restored into an isolated non-production environment with verified schema + row counts + readable asset verification + signed [docs/OPS_ROLLBACK_RUNBOOK.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/OPS_ROLLBACK_RUNBOOK.md) unknowns `#1–#7` resolved. | Missing backup, checksum-only check without restore test, unreadable assets, or unresolved VPS pre-flight unknowns. |
| **`G-07`** | Dual-connection real MySQL (`[MYSQL-CONC]`) barrier test suite passes (`0` failed, `0` skipped, `0` deadlocks) covering `T-VER-01`, `T-VER-02`, `T-ORD-01`, `T-REF-RACE`, `T-COUPON`, `T-NEW-BOOK-LOCK`, `T-OFF-02`, `T-NEW-Q19-AVAIL`, `C01` real-MySQL FK (`actor_id: null`), and `{ maxWait: 10000, timeout: 15000 }`. | `0` `[MYSQL-CONC]` tests, mocked `txQueue` substitution, skipped concurrency test, `P2003` FK crash, or lock contention failure. |
| **`G-08`** | Concurrent `tbl_invoice_sequences` (`INSERT IGNORE` + `FOR UPDATE`) test passes **AND** remaining non-payment transactional paths (`admin/cars/[id]`, `admin/documents/[id]/{approve,reject}`, `admin/locations`, `admin/staff`, `admin/testimonials`, `server/actions/staff.ts`) are runtime/lock-audited with `0` unverified deadlock cycles before finalizing the global lock order. | Duplicate/broken invoice numbers under concurrency or unverified non-payment lock paths remaining `NOT VERIFIED`. |
| **`G-09`** | Staging `rzp_test_` end-to-end roundtrip (`PR-PAY-001` / `T-STG-RZP`) passes with sanitized webhook & DB ledger logs covering `Q1` `~120s` lock, checkout/verify, webhook retries, `order.paid`, `payment.failed`, `D01`–`D06`, `Q14/Q15`, `Q18`, `Q20`, and `Q23` `2`-retry + offline fallback. | Missing staging Razorpay logs, webhook non-idempotency/`4xx` retry storm, or bypassed channel isolation (`D03`). |
| **`G-10`** | Staging & production env configs verified read-only (no secret printing): `.env.example` restored, `RAZORPAY_KEY_ID` matches target env (`rzp_test_` / `rzp_live_`), `RAZORPAY_WEBHOOK_SECRET` non-`"placeholder"`, `CRON_SECRET` non-empty, `NEXT_PUBLIC_SITE_URL=https://new.primerides.in`, `ADMIN_ALERT_EMAIL` & DLT/Meta notification config set. | Missing `.env.example`, `"placeholder"` webhook secret in prod, empty `CRON_SECRET`, or wrong site URL (`primerides.in`). |
| **`G-11`** | Coupled `WS2+WS3` release readiness verified: 6-bucket accounting views accurate, stable `Q23` obligation + offline payout recovery queue wired, `Q3` SLA (`8h`/`48h`, Accounts Head, logged external-evidence pause, Superadmin calendar, Superadmin/MD escalation) configured, and Finance UAT signed off. | `WS2` shipped without `WS3`, double-counted Finance liability, auto bank disbursement, or missing Finance UAT sign-off. |
| **`G-12`** | Owner explicitly approves final `src/server/auth/rbac.ts` permission constants & role matrix covering `Q5` reconciliation roles, `Q8` payout initiation vs Superadmin payout approval (`PAYMENTS_MANAGE` excluded), `admin/audit`, `leads`, `upload`, and `dashboard/revenue`. | Unapproved hardcoded permission identifiers or `PAYMENTS_MANAGE` granting payout authority. |
| **`G-13`** | Legal & Business sign-off recorded in `docs/ai/` for `/terms`, `persistedPolicies.json`, corporate GSTIN (replacing placeholder), deposit SLA/tiers (`NEW-G03-09F`), and `Q11 <12h` cancellation formula. | Placeholder GSTIN, `"Zero Security Deposit"` / `"Unlimited KMs"` copy mismatch, or unsigned `/terms` rules. |
| **`G-14`** | Owner decisions explicitly signed off in `docs/ai/OWNER_DECISIONS.md` / `DECISION_LOG.md` for `Q6 Option 6A` (`GAP-QA-06`), `Q9` pending/reserved inclusion + `Q9+Q8` overlap, `Q10+Q7` mixed cancel, `Q11` walk-in/`handover_cod` rules, and `NEW-G03-05` `delete-account` policy. | Any listed owner policy blocker still `OPEN_OWNER_DECISION` or `GAP-QA-06` unresolved. |
| **`G-15`** | Clean workspace verification post-remediation: `npm run check:all` exit `0`, `npm run lint` exit `0` (`0` errors, clean touched-file delta), `npm test` exit `0` (`0` skipped/`concurrency.test.ts` Test 3 fixed), `npm run test:layout` exit `0` (`28/28`) + Playwright UI pass, and `npm run build` exit `0`. | Build failure or unrun build, TS/lint errors, layout failures (`<28/28`), or skipped/zero-assertion tests. |
| **`G-16`** | Same binary gate as **`V-2B-05`** (`10/10` onboarding criteria passed in fresh isolated read-only Plan-mode OpenCode session with `0` repo edits and `0` credential leakage). | **CURRENTLY `PASSED` (`2026-12-12`)** — Re-verify only if canonical startup architecture changes materially. |
