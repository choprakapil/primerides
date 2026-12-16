# PrimeRides — Phase 3 Consolidated Release Readiness & Gap Closure Plan

**Date:** 2026‑12‑12 · **Mode:** Read-only assessment. No source/test/config changes, no builds/tests run in this phase, no DB/VPS/Razorpay/production access.
**Workspace:** `/Users/apple/Downloads/Primerides/primerides-step2a` · `step2a/reconciled-payment-security @ 4e8b4dd` (+ preserved dirty tree: 65M/77D-archived/38??, 0 staged at start)
**Production (NOT accessed, not assumed synchronized):** `https://new.primerides.in/` · VPS `201.18.199.9` · app `/opt/primerides/app` · GitHub `choprakapil/primerides@main` (sync state **NOT VERIFIED**)

---

## 1. Executive summary

WS4 (admin security foundations) is implemented and locally test-verified with mocked tests (S0–S7, 98/98 cumulative regression at S7). **Everything downstream is untouched**: payment integrity defects (`C01–C03`, `H01–H06` incl. fresh-verified `C01` and 4 remaining fail-open lock guards), the WS2+WS3 finance core, real-MySQL proof (0 tests), migration drift (27 models vs 21 created tables), backup/restore proof, staging Razorpay, production build, and layout gate (recorded 13/28 FAIL) all remain open. The local tree is also **uncommitted** (canonical memory + WS4 code largely uncommitted/untracked) and production is a separate, older, unverified state.

## 2. Overall release decision

**`BLOCK RELEASE` — NO‑GO for staging promotion and production.** No mandatory gate (§11) passes on independent evidence. Local mocked WS4 tests are necessary progress, not release evidence.

## 3. WS1–WS12 status matrix

Vocabulary per brief. "Test status" distinguishes mocked-local from real/staging/production proof.

| WS | Scope (short) | Owner decisions req. | Implementation | Test status | Release-blocking? |
|---|---|---|---|---|---|
| **WS4** | Admin auth/RBAC, transitions, forwarding, page guards, login/logout | D1–D7 **recorded** (`OWNER_DECISIONS §3`) | **IMPLEMENTED** (S1–S7, uncommitted) | **TESTED LOCALLY (mocked only)** 98/98 cumulative; no live DB/browser | No (foundation); but uncommitted |
| WS1 | Checkout/settlement (`C01`, `H01`, `H05`…) | Q1/Q15/Q16 specs open | **IN PROGRESS (partial)** — Step 2D–F.1 dirty baseline only | Mocked/monkey-patched; `[MYSQL-CONC]` 0 | **Yes** |
| WS2 | Refunds/accounting (`C02/C03`) | Q6‑6A, Q9/Q8, Q10+Q7, Q23 DDL | NOT STARTED (design only) | NOT VERIFIED | **Yes** (coupled WS3) |
| WS3 | Finance payout/reconciliation | Q5/Q8 keys, Q3 calendar | NOT STARTED | NOT VERIFIED | **Yes** (coupled WS2) |
| WS5 | Booking concurrency/walk-in/delete-account | NEW‑G03‑05 policy, Q15 walk-in | NOT STARTED | NOT VERIFIED | **Yes** |
| WS6 | Password recovery, blog XSS, notifications | Q2 templates | NOT STARTED | NOT VERIFIED | Yes (staging) |
| WS7 | Pricing/coupons/settings allowlist | Tax/GSTIN config (G‑13) | NOT STARTED | NOT VERIFIED | Yes |
| WS8 | Real revenue/invoice/reporting | Q22 columns, Q20 bill split | NOT STARTED (fake floors remain `revenue:61`) | NOT VERIFIED | Yes |
| WS9 | Public fleet/site | Canonical domain confirmation | NOT STARTED | NOT VERIFIED | Pre-release quality gate |
| WS10 | Legal/policy consistency | **Legal sign-off (Q11 <12h, GSTIN)** | **BLOCKED** | NOT VERIFIED | **Yes (hard gate)** |
| WS11 | Mobile parity/checkout | Q20 WebView-vs-SDK | NOT STARTED | NOT VERIFIED (no device/EAS evidence) | Yes for mobile release |
| WS12 | Infra hardening (rate limit, cron, secrets) | Store choice (Redis vs MySQL) | NOT STARTED (cron fail-open verified live in code) | NOT VERIFIED | Yes (pre-staging) |

**Dependency effect of WS4 completion:** the roadmap order is unchanged and now unblocked at its foundation — WS6/WS7 may start in parallel (per plan), WS1/WS5 next. No downstream dependency is *removed* by WS4; WS2+WS3 remains the critical coupled core. WS4's status-route matrix (S4) is a prerequisite WS2 must build cancellation side-effects against.

## 4. Consolidated WS4 audit (verified against current source this phase)

| Slice | Claim | Fresh verification |
|---|---|---|
| S1 | `audit.view` in registry (`rbac.ts:21,93`); staff whitelist rejects unknowns pre-write (`staff/route.ts:78`) for HTTP 400; superadmin bypass intact; 13→14 keys additive | ✅ Code + 11 mocked tests (recorded) |
| S2+S3 | Audit→`audit.view` (`audit:19`); leads GET+PATCH→`leads.manage` (`:15,:49`); revenue→`payments.view` (`:15`, catalog purpose “revenue analytics”); upload folder map + unknown→400 (`upload:12,39‑41`), checks precede mkdir/write; refund→`payments.manage` (`refund:42`), logic untouched | ✅ Code + 16 mocked tests (recorded); zero-write asserts held |
| S4 | 36-pair matrix in helper + route gate (`evaluateBookingTransition` route:166); system-only expiry; no `pending→active`/`expired→*`; `active→cancelled` superadmin-only; ≥10-char reason; fail-closed lock; in-tx DL via tx client incl. explicit `customer_id=null` block; denied attempts `BOOKING_TRANSITION_REJECTED` audited; override marker | ✅ Code + 14 route tests + updated domain test (recorded) |
| S5 | `request-context.ts` single policy (Bearer/cookie only); both resolvers refactored; **recount today: 0 no-arg sites** in `src/app/api` (was 49+11); ALS fallback kept; rate-limit XFF trust unchanged (WS12) | ✅ Code + 12 tests (recorded) |
| S6 | 5 segment layouts (cms/documents/leads/notifications/settings) + in-page checks (audit, cms blogs/faqs/website) pre-fetch; dashboard authn-only documented; login public; `getCurrentAdmin` cache()-deduped | ✅ Code + 28 tests (recorded) |
| S7 | Logout POST-only (GET export absent — verified), session revocation helper (`tokens.ts`), cookie cleared; login `is_active:true` (`admin-auth.ts:25`); generic failures | ✅ Code + 10 tests (recorded) |

**Regressions/inconsistencies found:** none uncovered between slices (cumulative regression suites passed at each slice). Residual notes: (a) CMS redirect stubs sit under the `content.manage` layout (UX nuance, targets independently guarded); (b) stateless 7-day web-login tokens have no sessionId to revoke (§7); (c) `hasAdminPermission` still honors a legacy `"*"` wildcard (pre-existing, preserved in S1, needs a future decision if tightening is desired); (d) all WS4 proof is **mocked** — no real-DB/session/browser evidence exists.

## 5. Payment & booking integrity findings

Decision provenance (from `OWNER_DECISIONS.md` §1–2 + §3 addendum): **ON_DISK** — D01–D06, Q1–Q23 selections in signed records, WS4 D1–D7 (addendum). **IN_CONVERSATION (persisted via addendum)** — Q3/Q8/Q9/Q11-walkin/Q12-wallet/Q17/Q19-reason/Q20-direction/Q23 details. **PROPOSED_NOT_APPROVED** — Q6 Option 6A (`GAP-QA-06` active P1), 6-bucket accounting model, wallet schema, payout lifecycle, `settlement.ts` contract. **OPEN** — Q5/Q8 exact keys, Q9 pending/reserved math + Q9+Q8 overlap, Q10+Q7 mixed cancel, Q11 <12h (Legal), Q12 tax/expiry rules, Q2 templates/schema, Q20 method pick, Q3 calendar runtime, Q16 enum spec, Q1 lock edges.

Implementation reality (fresh greps): **C01 still live** (`actor_id: customer.id` `customer/payments:225,293`; `verify:191,303` customer/0 fallback); **4 fail-open lock guards remain** (`booking/index:905`, `verify:158`, `create-order:48`, `refund:91` — status route's was closed in S4); cron fail-open (`cron:26`) + 5–1440 clamp vs approved 10–180; refund Phase‑2 loops all reserved chunks into Razorpay with **no per-chunk channel isolation visible** (`booking/index:1149‑1162`, `C03`); **no accounting buckets** in code (grep: none of the 6-bucket names exist), **no wallet ledger** (only a `payment_method` comment), **no payout/reconciliation permission keys** in `rbac.ts` (14 keys, none payout/recon). Q8/Q9 combined approval, anti-splitting cumulation, Q23 retry-cap enforcement, and eligible-settled-total computations are therefore **designed (REMEDIATION §2–3) but unimplemented** — each depends on the open/proposed items above. Q19 is the exception: matrix implemented in WS4‑S4 (mock-verified).

## 6. Database & migration assessment

- **Verified locally:** 27 models, **0 enums** (free-string statuses), 21 `@unique`, 18 `@@index`, 21 `@relation`. Migration `init_phase0` creates **21 tables**; second migration adds 2 indexes only. Missing creation SQL for `Location, PasswordResetToken, RentalPlan, Coupon, SiteSetting, InvoiceSequence` (**GAP‑DB‑09**, verified by table list). Nullable `Booking.customer_id` (walk-in) is real and now explicitly handled at handover (S4).
- **Requires live inspection:** prod `_prisma_migrations` state, InnoDB engines, FK/unique enforcement on prod, data invariants (duplicate `transaction_ref`, negative amounts) — `PR-DB-001` script exists (draft, expanded version specified in ACCEPTANCE G‑05) but **must not be run** without authorization.
- **Requires migration planning:** reconciling 27-model schema with versioned migrations (G‑04) — destructive `db push` shortcuts prohibited; any WS2/WS3 schema (payout obligations, wallet ledger, notification schema) is new migration work gated on owner decisions.
- **Requires real MySQL testing:** all `FOR UPDATE`/conditional-update/idempotency claims (`[MYSQL-CONC]`, G‑07/G‑08) — currently 0 tests; mocked `txQueue` proves logic only. `scripts/safe-live-patch.ts` and seed scripts exist; treat as unreviewed for prod use until audited under WS12.

## 7. Authentication & session risks

| # | Risk | Sev | Evidence/status |
|---|---|---|---|
| AUTH‑1 | Stateless admin web tokens (7-day, no sessionId) survive logout if copied | Medium | `admin-auth.ts:34‑53` issuance; S7 revokes only session-bound tokens (documented limitation) |
| AUTH‑2 | Access-token verification is stateless (signature+exp, no revocation DB check) for both resolvers | Medium | `jwt.ts:86‑106`; refresh rotation *does* check `is_revoked` (`tokens.ts`) — residual window ≤ token life (15m API / 7d web-admin) |
| AUTH‑3 | No explicit CSRF token/Origin check on POST logout & mutations; relies on SameSite=Lax | Medium | S7 kept convention parity; decision-worthy hardening candidate (WS12) |
| AUTH‑4 | ALS fallback in resolvers when no explicit req (pages/actions) | Low | Retained by design (S5); API routes now always pass req (0 no-arg sites) |
| AUTH‑5 | Rate limiting: in-process Map + forwarded-header identity | High | `rateLimit.ts:15` — WS12-owned, unchanged by S5; multi-worker PM2 behavior NOT VERIFIED |
| AUTH‑6 | Middleware = authn only (JWT+type, no DB); page guards now layer authz (S6); APIs enforce per-route (S2/S3) | Info | Defense-in-depth now coherent; dashboard authn-only exception documented |
| AUTH‑7 | Inactive/deleted admins | — | Closed: resolver rejects both (`rbac.ts:185,173`→now `:173/:185` equivalents post-refactor), login filters `is_active` (S7) |

## 8. VPS / operations evidence assessment

**Evidence located:** `docs/OPS_ROLLBACK_RUNBOOK.md` §1–2 (canonical in-repo baseline + 7 explicit unknowns) and `PR_SEC_002_FINAL_BLOCKERS` (`BLK-OPS-01`). **No standalone VPS discovery report file exists in the workspace** — the detailed state claims in the Phase‑3 brief (app not a Git repo, older build, `pm2-root.service` inactive, Dockerized MySQL/Redis, backup-script weaknesses, cleanup-endpoint mismatch, etc.) could **not** be corroborated from any in-repo document and are therefore classified per-item below as *brief-reported, NOT VERIFIED in workspace evidence*. Nothing here was live-checked.

| Item | Evidence in workspace | Confidence | Risk | Still required | Owner auth? |
|---|---|---|---|---|---|
| App not a Git repo / no versioned releases | Runbook Unknown #1 (artifact layout unverified) | Low (brief only) | High (no atomic rollback) | Authorized read-only VPS discovery | Yes |
| Build older than workspace / no sync | Runbook: "No verified automatic Mac→GitHub→VPS sync" | Medium (documented absence) | High (drift) | Discovery + release process decision | Yes |
| PM2 + restart history; `pm2-root.service` inactive | PM2 name recorded; service state brief-only | Low | Medium ( boot persistence) | Discovery | Yes |
| Nginx upstream/TLS/vhost | Runbook Unknown #3 | Low | High | Discovery | Yes |
| Dockerized MySQL/Redis | Not in canonical docs (MySQL via Prisma only) | Low | Medium | Discovery | Yes |
| Storage dirs (uploads/documents) | Paths recorded (runbook §1) | Medium | High (KYC assets) | Mount/symlink verification (Unknown #2) | Yes |
| Backups exist / script weaknesses / no offsite | Unknown #4; `BLK-OPS-01` | Medium | **Critical** | Backup inventory + `PR-OPS-001` restore proof | Yes |
| Isolated restore proven | Explicitly **not** (no RTO/RPO) | High (documented absence) | **Critical** | Isolated restore exercise | Yes |
| Health endpoint | Unknown #7 (unverified `primerides.com/api/health` example) | Medium | Medium | Define + verify canonical health check | Yes |
| Rollback proven | Runbook is a draft framework only | High (documented absence) | **Critical** | Checkpoint + rehearsed rollback (staging) | Yes |
| Cron cleanup endpoint mismatch | Cron route exists locally; prod wiring unverified | Low | Medium | Discovery of prod cron target | Yes |

## 9. Responsive & product coverage

Scope per `PRODUCT_SCOPE.md` (verified inventory: 11 public + 10 account + 29 admin pages, 63 APIs, 13 mobile screens). Responsive evidence: **static only** (Phase 2D: breakpoint classes in 33/131 tsx; recorded `test:layout` 13/28 FAIL 2026‑12‑04; **no browser/device runs ever recorded**). Viewport matrix 360/390/768/1024/1280/1536 remains **proposed, pending owner sign-off**; design-token dual-domain conflict remains **OPEN**. Untested: every page at every width, admin charts/tables at phone widths, mobile-device behavior — §G matrix of Phase 2D stands as the test plan. **No responsive success is claimed anywhere.**

## 10. Test evidence inventory (historical; NOT rerun in Phase 3)

| File | WS | Tests | Recorded result | Dependency tier |
|---|---|---|---|---|
| `__tests__/ws4-s1-permissions.test.ts` | WS4‑S1 | 11 | Pass (2026‑12‑12 run) | Mocked |
| `__tests__/ws4-s2-s3-authz.test.ts` | WS4‑S2/S3 | 16 | Pass | Mocked |
| `__tests__/ws4-s4-transitions.test.ts` | WS4‑S4 | 14 | Pass | Mocked |
| `__tests__/ws4-s5-forwarding.test.ts` | WS4‑S5 | 9 | Pass | Mocked |
| `__tests__/ws4-s5-callsites.test.ts` | WS4‑S5 | 3 | Pass | Mocked |
| `__tests__/ws4-s6-page-guards.test.ts` | WS4‑S6 | 28 | Pass | Mocked |
| `__tests__/ws4-s7-logout-login.test.ts` | WS4‑S7 | 10 | Pass | Mocked |
| `__tests__/domain-status.test.ts` (updated in S4) | WS4‑S4 adj. | 7 | Pass | Pure unit |
| `__tests__/admin-gateway-refund.test.ts` | WS4‑S3 adj. | — | **NOT RUN** (live-DB integration; expectations predate S3 payment-key change) | **Real local DB** |
| Full suite (`npm test`, recorded 2026‑12‑03..06) | all | 278/43 files | Pass then; predates WS4 | Mixed mocked/local |
| `test:layout` | WS8 gate | 28 checks | **FAIL 13/28** (recorded) | Static matcher |
| `npm run build` | G‑15 | — | **NOT RUN** (recorded) | — |
| `[MYSQL-CONC]` | WS1/WS5 | 0 exist | NOT VERIFIED | Real MySQL |

Arithmetic reconciliation: unique WS4 tests = 11+16+14+9+3+28+10 = **91**, +7 domain = **98** (the S7 cumulative figure — earlier 27/48/60/88 are cumulative subsets, **not additive**). Independently rerun in Phase 3: **none** (read-only phase).

## 11. Release gate matrix (Phase‑3 gates G‑01..G‑12)

| Gate | Verdict | Evidence | Missing | Required action | Owner approval? |
|---|---|---|---|---|---|
| G‑01 Owner decisions persisted | **PASS** | D01–D06/Q1–Q23 signed records + WS4 D1–D7 addendum (hash-verified appends) | Open items are *identified*, which is correct persistence | None for persistence itself | — |
| G‑02 Architecture/implementation consistency | **FAIL** | Drift: GAP‑DB‑09, token dual-domain open, fake revenue floors, legacy domain/GSTIN data | WS8/WS9/WS10 fixes + token decision | Owner token decision; WS7–WS10 | Yes (tokens) |
| G‑03 Security remediation | **FAIL** | WS4 done; C01–C03/H01–H03/H05/I01 + reset-token/XSS live in code (fresh greps §5) | WS1/WS2+WS3/WS5/WS6/WS12 | Roadmap §12B/C | Per-workstream auth |
| G‑04 Test acceptance | **FAIL** | Mocked WS4 passes; build NOT RUN, layout 13/28 FAIL, `[MYSQL-CONC]` 0 | Build + layout + real-DB suites green | §12C | No (execution auth) |
| G‑05 Workstream completion | **FAIL** | 1 of 12 implemented (WS4) | WS1–WS3, WS5–WS12 | §12B | Per-workstream |
| G‑06 Operational recovery | **BLOCKED** | Draft runbook only; no restore proof | PR‑OPS‑001 execution | §12E | Yes (VPS/prod read) |
| G‑07 Real MySQL locking proof | **NOT VERIFIED** | 0 `[MYSQL-CONC]` tests | Dual-connection suite green | §12C (WS1/WS5 prerequisite) | Execution auth |
| G‑08 Backup + isolated restore | **BLOCKED** | No restore log exists | Fresh backup + isolated restore | §12E | Yes |
| G‑09 Migration reconciliation | **FAIL** | 27 models vs 21 tables verified locally | Versioned migration baseline on staging | G‑04 plan (register numbering) | Plan approval |
| G‑10 Nginx/proxy/rate-limit verification | **NOT VERIFIED** | Local policy only (S5); rate-limit XFF trust open (WS12) | Live proxy/PM2 topology proof | §12D/E | Yes (discovery) |
| G‑11 Production deployment/rollback | **BLOCKED** | Unproven; workspace≠prod; no release structure | Staging-proven deploy + rollback rehearsal | §12D–F | **Yes (explicit)** |
| G‑12 Admin authorization acceptance | **NOT VERIFIED** | Implemented + mocked-tested (S1–S7); no live session/DB/browser proof | Staging authz matrix run | §12D acceptance | Staging auth |

## 12. Prioritized gap-closure roadmap (fastest safe order to staging-ready)

**A. Documentation/governance (P0, no code):** (1) Commit canonical memory+WS4 code under owner-authorized commit (currently uncommitted — loss risk) [deps: none] · (2) Owner decisions: Q5/Q8 key names, Q6‑6A, Q9 pending-math+anti-split, Q10+Q7, Q20 pick, token dual-domain, viewport sign-off, rate-limit store — each via decision-pack→addendum convention [deps: none; parallel] · (3) Update `FINDINGS_REGISTER` statuses for WS4-closed items with evidence links.

**B. Local implementation (P0, in roadmap order):** WS6 (reset-token, blog XSS) ∥ WS7 (pricing math, settings allowlist) → WS1 (`C01`, fail-closed locks, settlement parity) → WS5 (walk-in atomicity, cleanup locks, delete-account policy impl.) → WS12 (shared rate-limit store, cron fail-closed, secret fallbacks removed) → **WS2+WS3 coupled** (channel isolation, partial-failure accounting, buckets, payout queue; schema via new migrations only after A2 decisions) → WS8 (real revenue, invoice, CSV) → WS9 (public + responsive) → WS10 (legal, gated) → WS11 (mobile parity + checkout).

**C. Automated tests (P0, alongside B):** `[MYSQL-CONC]` dual-connection harness (prereq for WS1/WS5 claims) · staging `rzp_test_` roundtrip suite · update `admin-gateway-refund` integration expectations · Playwright viewport suite (360–1536) replacing static layout matcher as responsive evidence · `npm run build` + full suite in CI-like local run.

**D. Staging infrastructure (P0):** isolated staging host/env (test Razorpay keys, `.env.example` restored, DB from migration baseline — never prod clone with live data) · Redis (if WS12 chooses it) · health endpoint · versioned release dir + deploy/rollback rehearsal.

**E. Live verification (P0, owner-authorized, read-only first):** VPS discovery (resolve runbook unknowns #1–#7 + brief-reported items) → expanded `PR-DB-001` read-only audit → backup + isolated restore (`PR-OPS-001`) → proxy/PM2/Nginx verification.

**F. Production approval (P0 gate):** `PR-REL-001` release review with all §11 gates evidenced → explicit owner go/no-go per release window. Nothing in A–E authorizes F.

## 13. Open owner decisions (grouped)

Confirmed-open: Q5/Q8 exact RBAC keys · Q6 Option 6A · Q9 pending/reserved inclusion + Q9×Q8 overlap · Q10+Q7 mixed cancel · Q11 <12h legal + walk-in/handover_cod rules · Q12 wallet tax/expiry · Q2 notification schema/templates · Q20 method · Q3 calendar runtime · Q16 enum · design-token dual-domain · viewport-matrix sign-off · rate-limit store choice · `"*"` wildcard retention (flagged §4).

## 14. Evidence limitations

All runtime behavior (MySQL locking/FKs, Razorpay, PM2 multi-worker, Nginx, browsers, devices, VPS state) is **NOT VERIFIED** in this phase and mostly never verified historically. WS4 evidence is mocked-unit level. VPS items in §8 without in-repo sources are brief-reported only. Recorded Dec test results predate WS4 code. The workspace itself is uncommitted, so "implementation" = working-tree state at `4e8b4dd` + dirty diffs, not a releasable artifact.

## 15. Exact next recommended phase

**Phase 3B (owner session, documentation-only):** decide the §13 items (starting Q5/Q8 keys + Q6‑6A + token conflict), then authorize **Track A** (commit canonical set) and **WS6+WS7** implementation slices in parallel, with the `[MYSQL-CONC]` harness specified as the WS1 entry criterion. Do not start WS1 payment code until C-harness exists; do not start WS2 before WS1+WS5 foundations.

---
*Phase 3 read-only assessment complete. No implementation performed. Release remains `BLOCK RELEASE`.*
