# PrimeRides — PR-SEC-002 Evidence Register

**Document ID:** PR-SEC-002 (Evidence Register)  
**Workspace:** `/Users/apple/Downloads/Primerides/primerides-step2a` (`step2a/reconciled-payment-security` @ `4e8b4dd`)  
**Last Verified:** 2026-12-03 / 2026-12-06 (Strictly read-only baseline reconciliation)

---

## 1. Existing Verified Evidence (Observed Directly in This Session)

| Category | Command / Artifact | Observed Result | Scope & Limitations |
|---|---|---|---|
| **Workspace & Git State** | `pwd`, `git rev-parse --show-toplevel`, `git branch --show-current`, `git rev-parse HEAD`, `git status --short` | `/Users/apple/Downloads/Primerides/primerides-step2a`, branch `step2a/reconciled-payment-security`, `HEAD` `4e8b4dd`, 15 modified tracked files (`+3752/-1027`) + untracked Step 2D–2F.1 & AI docs | Isolated workspace; zero production access |
| **Step 2F.1 Targeted Tests** | `npx vitest run __tests__/step2f1-webhook-hardening.test.ts` | Exit `0` — **1 file / 7 tests passed** | Mocked Prisma & serialized JS `txQueue`; does NOT prove real InnoDB locks |
| **Full Vitest Suite** | `npm test` (`vitest run`) | Exit `0` — **43 test files passed (43), 278 tests passed (278), 0 failed, 0 skipped** (17.79s) | 5 suites use `vi.mock`/`txQueue` (`payments`, `step2d–2f1`); 8 payment/booking suites hit local MySQL sequentially/pool (`razorpay-refund-webhook`, `ledger-refund-reconciliation`, `admin-gateway-refund`, `refunds`, `admin-walkin-booking`, `booking-extension`, `pending-expiry`, `concurrency`); **`0` payment `[MYSQL-CONC]` concurrency tests**; `concurrency.test.ts` Test 3 has **`0` `expect()` assertions** and skips silently if seed cars absent (`GAP-QA-01`, `GAP-QA-02`); no coverage % (`jest.config.js` orphaned). |
| **TypeScript Check** | `npm run check:all` (`tsc --noEmit && tsc --noEmit --project apps/mobile/tsconfig.json`) | Exit `0` — **0 errors** across web & mobile | Type safety only; does not test runtime SQL/FKs |
| **ESLint Check** | `npm run lint` | Exit `0` — **0 errors, 777 warnings** (4 auto-fixable) | High warning count (777) needs review on modified payment files |
| **Admin Layout Static Suite** | `npm run test:layout` (`node scripts/test-admin-layout-regression.mjs`) | **Exit `1` (FAILED)** — **13 passed / 15 failed** out of 28 checks | Static string assertions in script drifted from current admin UI |
| **Security & Policy Reviews** | `SECURITY_REVIEW_PR_SEC_001.md`, `PAYMENT_STATE_MACHINE_PR_PAY_002.md`, `OWNER_DECISIONS_Q1_Q23_PR_PAY_003.md`, `PR_PAY_003_IMPLEMENTATION_SPEC_AND_GAPS.md`, `PR_SEC_002_INDEPENDENT_REVIEW.md` | `PR-SEC-001` verdict: **`BLOCK RELEASE`** (3C, 6H, 4M, 1L + `I01`); `PR-SEC-002-REVIEW`: **`APPROVE WITH CONDITIONS`** (55 gaps reconciled); `PR-PAY-003`: `D01–D06` approved, `Q1–Q23` selections + `6` clarifications (`1A`, `9A`, `Admin-select`, `12B`, `14A`, `15B`) recorded `2026-12-04`, unresolved thresholds/specs pending | Read-only static code/schema/doc audit; zero `T-*`/`T-NEW-*` acceptance tests exist yet in `__tests__/` (`MISSING`) |

---

## 2. Missing Evidence (Currently Unverified / Blocked)

1. **Production Read-Only DB Audit (`PR-DB-001`):** `scripts/prod-payment-db-readonly-audit.sql` has **not** been executed against production MySQL (`ENGINE=InnoDB`, `UNIQUE` index on `transaction_ref`, zero duplicate refs/orphans/invalid totals/unattributed refunds, `_prisma_migrations` status).
2. **Fresh Backup & Isolated Restore Validation (`PR-OPS-001`):** Zero backup timestamps, archive checksums, or isolated non-production restore logs exist in the workspace.
3. **Real MySQL Multi-Connection Concurrency (`[MYSQL-CONC]`):** No real two-connection MySQL `SELECT ... FOR UPDATE` contention or `tbl_audit_logs` FK constraint tests have been executed.
4. **Production Next.js Build on Current Dirty Tree:** `npm run build` has **not** been run on the current Step 2F.1 working tree.
5. **Razorpay Test-Mode Staging Roundtrip (`PR-PAY-001`):** No staging deployment or live `rzp_test_` checkout, callback, webhook retry, refund, or failure roundtrip evidence exists.
6. **Production Environment Parity & Cron Security:** Production `.env` keys (`RAZORPAY_KEY_ID` prefix `rzp_live_` vs `rzp_test_`, `RAZORPAY_WEBHOOK_SECRET` non-placeholder, `NEXT_PUBLIC_SITE_URL`, `CRON_SECRET`, `ADMIN_ALERT_EMAIL`) are unverified; `.env.example` is missing from root.

---

## 3. Evidence Required Before Each Release Gate

### Gate 1 — Per-Slice Engineering Acceptance (`SLICE-01` through `SLICE-06`)
- [ ] All targeted new & regression tests pass (`vitest` exit `0`).
- [ ] Full `npm test`, `npm run check:all`, and `npm run lint` (0 errors, no new warnings on touched files) pass with captured outputs.
- [ ] Real MySQL tests pass for any slice touching `tbl_audit_logs`, `FOR UPDATE` locking, or Prisma transactions (`[PRISMA-LOCAL]` / `[MYSQL-CONC]`).
- [ ] Independent Security & Code Reviewer (`independent-review`) inspects actual `git diff` and returns `APPROVE` (zero unresolved Critical/High findings).

### Gate 2 — Staging Deployment Gate (`PR-PAY-001`)
- [ ] All unresolved Owner/Legal items & **23 Questions (`Q1–Q23`)** (`Q9` INR threshold, `Q17` TTL, `Q11 <12h`, `Q12B` handover/debtor confirm, `Q7/Q10` mixed rule, `Q11/Q20` billing split, `Q5/Q8` RBAC keys, `Q2` notifications) resolved and logged in `docs/ai/DECISION_LOG.md`.
- [ ] All 6 implementation slices (`SLICE-01`–`SLICE-06`, coupled `01–05`) completed in isolated branch and `PR-SEC-001` re-review verdict = `APPROVE` (removing `BLOCK RELEASE`).
- [ ] `npm run build` passes cleanly (exit `0`), `npm run test:layout` passes (`28/28`, exit `0`) + Playwright UI checks pass, and `vitest --coverage` passes without `concurrency.test.ts` silent skips.
- [ ] `[MYSQL-CONC]` dual-connection race suite passes against local/staging MySQL InnoDB (`0` payment concurrency tests exist today).
- [ ] Staging environment variables verified (without exposing secrets), `.env.example` restored, `CRON_SECRET` enforced, SMS/WhatsApp templates configured.
- [ ] Razorpay `rzp_test_` staging end-to-end suite (`T-STG-RZP`: `Q1` 120s check, checkout, verify, webhook retries, `order.paid`, `payment.failed`, `D01`, `D02`, `D03`/`Admin-select`, `Q23B` recovery, `D04` RBAC, `D05` handover block, `D06` deposit return, `refund.processed`/`failed`/`speed_changed`, `Q20` post-trip) passes with sanitized webhook & DB ledger logs.

### Gate 3 — Production Release Gate (`PR-REL-001` per `release-gate/SKILL.md`)
- [ ] Gate 1 and Gate 2 100% complete with attached logs/reports.
- [ ] `PR-DB-001`: Operator-executed `scripts/prod-payment-db-readonly-audit.sql` sanitized output reviewed — all 9 audit checks verified clean (`ENGINE=InnoDB`, `UNIQUE transaction_ref`, zero unattributed multi-payment conflicts or invalid totals).
- [ ] `PR-OPS-001`: Fresh pre-release backup of production DB (`mysqldump`), `public/uploads`, and `storage/documents` created **AND** restored into an isolated non-production target with verified schema & representative row counts.
- [ ] Production `.env` verified (`rzp_live_`, non-placeholder `RAZORPAY_WEBHOOK_SECRET`, `NEXT_PUBLIC_SITE_URL=https://new.primerides.in`, `CRON_SECRET`, `ADMIN_ALERT_EMAIL`) without exposing secret values.
- [ ] Written deployment + asset-preservation (`public/uploads`, `storage/`) + rollback trigger & reversible rollback runbook signed off.
- [ ] Explicit user authorization for production deployment window, named operator, and post-release smoke-test checklist.
