# PrimeRides — Phase 2E: WS4 Implementation Readiness & Technical Preparation

**Date:** 2026‑12‑12 · **Mode:** Planning + read-only inspection. **No code, tests, config, schema or migrations were modified; no tests were run.** Implementation requires separate owner authorization after Slice S0 decisions below.
**Workspace:** `step2a/reconciled-payment-security @ 4e8b4dd` (+ preserved uncommitted tree) · **Release:** `BLOCK RELEASE` (unchanged)
**Roadmap order (unchanged):** WS4 → WS6/WS7 → WS1 → WS5 → WS12 → WS2+WS3 (coupled) → WS8 → WS9 → WS10 → WS11.

---

## 1. WS4 scope — exact inventory (from `REMEDIATION_PLAN.md:12,36`, nothing invented)

**Canonical WS4 scope line:** Foundational Admin Security, Auth, RBAC — `PAYMENTS_MANAGE` on `/refund`, `/audit`, `/cms/*`, `/leads`, `/upload`, `dashboard/revenue`; Q19 transitions; `P1-SUP-003` req-forwarding. Linked findings: `H04`(status), `H06`, `M01`, `P1-SUP-003`, `P1-SUP-004`, `NEW-G03-01`, `NEW-G03-03`(revenue RBAC part), `NEW-G03-08`(admin-security part). Legacy parity: SLICE‑04 core. Gates: **G‑12** (exact RBAC identifiers) + formal **Q19** transition matrix.

### In scope

| # | Requirement | Finding(s) | Routes / pages | Files (primary) |
|---|---|---|---|---|
| R1 | Exact permission constants approved & coded (audit, leads, upload, revenue + abstract Q5/Q8 placeholders only) | G‑12 gate; `Q5/Q8` open | — (foundation) | `src/server/auth/rbac.ts`, `src/app/api/v1/admin/staff/route.ts`, `src/components/admin/StaffManager.tsx` |
| R2 | `PAYMENTS_MANAGE` enforced on refund initiation (not `BOOKINGS_MANAGE`) | `M01`, `D04` (approved) | `POST /api/v1/admin/bookings/[id]/refund` | `…/bookings/[id]/refund/route.ts` |
| R3 | Authorization on the 4 currently permission-less admin APIs | `NEW-G03-01`, `NEW-G03-03` | `GET /admin/audit`, `GET /admin/leads`, `POST /admin/upload`, `GET /admin/dashboard/revenue` | respective `route.ts` files |
| R4 | Page-level authorization for admin/CMS pages behind middleware authn | `NEW-G03-01` | `/admin/audit`, `/admin/cms/*` (14), `/admin/leads`, `/admin/documents`, `/admin/notifications`, `/admin/settings` pages | page files + `ForbiddenCard.tsx` |
| R5 | Booking status transitions: legal matrix only, KYC-in-tx, ≥10-char audit reason (Q19), fail-closed lock | `H06`, `P1-SUP-004`, `H04`(status) | `PATCH /api/v1/admin/bookings/[id]/status` | `…/bookings/[id]/status/route.ts`, `src/shared/domain/transitions.ts` |
| R6 | Section 8 admin-security slice (settings/staff guardrails interacting with RBAC) | `NEW-G03-08` (WS4 part only) | `/api/v1/admin/settings`, `/api/v1/admin/staff` | settings/staff routes (allowlist itself is WS7) |
| R7 | `req` forwarding into session resolvers (testability/robustness) | `P1-SUP-003` (Low) | 10 handlers named in register; 60 call sites fresh-counted (§2) | admin/customer API routes |
| R8 | Admin login must honor `is_active`; logout CSRF hardening | `NEW-G03-01` | admin login action; logout routes | `src/server/actions/admin-auth.ts`, auth logout routes |

**Database models:** `AdminUser` only — `role String` (`superadmin|manager|staff`) + `permissions Json?` (array of keys) (`prisma/schema.prisma:13‑29`). **No migration is required** for new permission keys (JSON values), which keeps WS4 schema-free. `AuditLog` actor attribution (`C01`) is *read* via the audit API (R3) but its write-side fix belongs to WS1/WS5 (see boundaries).

**Middleware dependency:** `src/middleware.ts` matcher `["/admin/:path*", "/account/:path*", "/api/v1/:path*"]`; admin *page* guard (:54‑64) checks cookie + `type==='admin'` (authentication only, no permission granularity); API routes rely on per-handler `getCurrentAdmin`. WS4 does not redesign middleware authn — it adds authorization where middleware cannot express it.

### Explicitly OUT of WS4 (canonical assignment elsewhere — not silently absorbed)

- `C01` audit `actor_id` write fix → **WS1** (`verify`, `customer/payments`) / WS5. WS4 only permission-gates audit *reads*.
- Customer invoice phone/email ownership (Phase 2D CUS‑02) → WS1/WS8 surface, **not** WS4 (WS4 = admin security; customer isolation sampled sound in Phase 2D).
- Refund *logic* (C02/C03/partial failures) → **WS2+WS3**. WS4 touches only the refund route's authorization lines; WS2 owns the file afterwards (file-ownership handoff, §5).
- Fake revenue floors → **WS8**. WS4 adds only the revenue route's RBAC check.
- Password-reset token exposure → **WS6** (account recovery), though it shares `middleware.ts` — sequence WS4 page-guard edits to avoid churn there.

## 2. Current implementation (fresh inspection, 2026‑12‑12)

**RBAC core (`src/server/auth/rbac.ts`, 225 lines):** 13 keys in `ADMIN_PERMISSIONS` (:5‑19) + `ALL_PERMISSIONS` metadata (:23‑). `hasAdminPermission` (:104) — `superadmin` bypasses everything (:109), otherwise exact key membership in the user's JSON array. `getCurrentAdmin(req?)` (:126) — Bearer header first, then `primerides_admin_token` cookie; without `req` it falls back to `headers()`/`cookies()` (Next AsyncLocalStorage) inside try/catch. `requireAdminPermission` helper exists (:210). Reference enforcement pattern (`admin/cars/route.ts:50‑51`): `if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.FLEET_MANAGE)) return apiError("Forbidden…", 403)`.

**Defects, slice-mapped:**

| ID | Defect | Sev | Evidence |
|---|---|---|---|
| WS4‑D1 | 4 admin APIs authenticate but never authorize; 3 even import the permission helpers unused | High | `audit/route.ts:3,14`, `leads/route.ts:3,12`, `revenue/route.ts:3,10` (import only); `upload/route.ts:3,12` imports only `getCurrentAdmin` |
| WS4‑D2 | Refund gated by `BOOKINGS_MANAGE` | Medium | `refund/route.ts:39‑44` (+ stale comment :32 "Required RBAC: BOOKINGS_MANAGE") |
| WS4‑D3 | Status route: no `canTransitionBooking` import (ad-hoc branches :347‑428), no ≥10-char reason check (reason defaults to canned text :347,388,409), KYC outside tx per register, fail-open lock guard :140 | High | Fresh grep; matrix exists unused at `src/shared/domain/transitions.ts:23` (incl. an `isAdminOverride` bypass — semantics undecided, see S0) |
| WS4‑D4 | Staff creation accepts **arbitrary** permission strings (no whitelist) | High | `staff/route.ts:94` `validPermissions = Array.isArray(permissions) ? permissions : []` → stored :104; only `role` is guarded (:103) |
| WS4‑D5 | Admin login ignores `is_active` | Medium | `admin-auth.ts:18‑21` filters `deleted_at: null` only |
| WS4‑D6 | Page-level: CMS/audit/leads/documents/notifications/settings pages rely solely on middleware authn (no permission check in-file; audit page imports helpers at :3 but check unverified beyond :15) | Medium | Phase 2D page grep (fresh) |
| WS4‑D7 | `req`-forwarding debt: **49** `getCurrentAdmin()` + **11** `getCurrentCustomer()` no-arg call sites in `src/app/api` | Low | Fresh grep (register's "10 handlers" understates call sites) |
| WS4‑D8 | Logout CSRF surface (register `NEW-G03-01`): cookie-authenticated POST, no origin/token check visible in customer logout head | Medium | Fresh head read; full-route review is an S7 task |

**Existing tests:** `__tests__/auth.test.ts` (69 lines, JWT unit only), `__tests__/admin-gateway-refund.test.ts` (278 lines — encodes current refund-gate expectations, will need expectation updates in S3, *not* logic changes). **No test file covers `rbac.ts` permission matrix, the 4 NONE routes, staff whitelist, or status-transition legality** — all are greenfield tests in §3. Test style precedent: Vitest with mocked Prisma/`txQueue` (Step 2* suites) — WS4 tests should mock `prisma.adminUser.findUnique` + pass fake `req` objects (Bearer header / cookie jar) directly to handlers/resolvers; no DB, Razorpay, or network.

## 3. Implementation slice plan (S0–S7, exact sequence)

> Global rules for every slice: fail-first tests → minimal diff → targeted Vitest files → `npm run check:all` → independent diff review → record evidence in `ACCEPTANCE_EVIDENCE`. Rollback for all slices = revert the slice's commit (no schema/data migrations involved; permission *values* in DB rows are additive-only until S1 completes).

### S0 — Owner decision pack (no code) · blocks S1/S2/S4/S6
- **Objective:** close G‑12 inputs. Decide: (a) audit-read key name (new `audit.view` proposed — *proposal, not approved*); (b) upload key (reuse `CONTENT_MANAGE` vs new `media.upload`); (c) confirm `LEADS_MANAGE` (exists) for leads and `PAYMENTS_VIEW` (exists) for revenue — these two need **no new key**; (d) Q19 formal matrix: confirm `transitions.ts` matrix as-is, decide `isAdminOverride` semantics (register: override exists in helper but route must not use it to bypass terminal states without owner rule), walk-in `active` edges, terminal immutability; (e) Q5/Q8 remain **abstract** (`[RECON_*]`, `[PAYOUT_*]`) until WS3 — WS4 must not invent them.
- **Acceptance:** signed entries appended per provenance rules (never edit history). **Rollback:** n/a.

### S1 — Permission constants, metadata & staff whitelist
- **Files:** `src/server/auth/rbac.ts` (add S0-approved keys to `ADMIN_PERMISSIONS` + `ALL_PERMISSIONS`), `src/app/api/v1/admin/staff/route.ts` (whitelist `permissions` against `ALL_PERMISSIONS` keys; reject unknown), `src/components/admin/StaffManager.tsx` (only if it hardcodes a key list — verify first).
- **Current:** D4 arbitrary strings stored. **Required:** unknown keys rejected 400; superadmin role assignment unchanged.
- **Security:** prevents privilege-string injection via staff-create/update APIs. **Deps:** S0(a,b). **Tests:** unit — whitelist accept/reject matrix; `hasAdminPermission` superadmin/member/non-member. **Negative:** create staff with `["payments.manage","bogus.key"]` → 400, nothing persisted. **Acceptance:** tests pass; existing valid assignments unaffected (additive).

### S2 — Authorization on the 4 permission-less APIs
- **Files:** `audit/route.ts`, `leads/route.ts`, `upload/route.ts`, `dashboard/revenue/route.ts` (one permission check each, cars-pattern :50‑51, `403` via `apiError`).
- **Current:** D1 (authn only). **Required:** audit→S0 key; leads→`LEADS_MANAGE`; upload→S0 key; revenue→`PAYMENTS_VIEW`.
- **Security:** any authenticated low-privilege staff currently reads full audit logs, leads PII, revenue, and uploads media. **Deps:** S0, S1. **Tests (per route):** no-token→401; customer-type token→401; admin-without-key→403; admin-with-key→200 (mocked Prisma); superadmin→200. **Rollback:** each route independent; revert single file.

### S3 — Refund route permission (`M01`)
- **Files:** `admin/bookings/[id]/refund/route.ts` only (authz block :39‑44 + comment :32). Change `BOOKINGS_MANAGE`→`PAYMENTS_MANAGE`. **No refund-logic edits** (WS2 owns logic; file handoff recorded).
- **Required:** aligns with approved `D04`. **Deps:** none (decision already approved). **Tests:** update `admin-gateway-refund.test.ts` expectations; negative: `BOOKINGS_MANAGE`-only admin → 403; `PAYMENTS_MANAGE` admin → proceeds to (mocked) logic. **Acceptance:** G‑12 clause for refund closed. **Rollback:** single-line revert.

### S4 — Booking status transitions (Q19)
- **Files:** `admin/bookings/[id]/status/route.ts`; `src/shared/domain/transitions.ts` only if S0 amends the matrix.
- **Current:** D3. **Required:** validate via `canTransitionBooking` (no bypass except S0-approved override rule); terminal states immutable; reason ≥10 chars enforced server-side (Q19 approved, not reopenable); KYC verification read **inside** the transaction after lock; fail-closed lock (remove `typeof` guard :140); `total_amount<=0` guard per register.
- **Security:** prevents arbitrary backward transitions and unverified handovers. **Deps:** S0(d); WS5 coordination (walk-in edge cases + shared file — WS4 owns this route first). **Tests:** matrix unit tests (every from→to pair); route negatives: illegal pair→400/no write, terminal→409/400, short reason→400, unverified DL→rejected with tx rollback asserted via mock call order. **Rollback:** route file revert; matrix change is data-only.

### S5 — `req` forwarding (`P1-SUP-003`)
- **Files:** the 60 call sites (§2 D7), grouped: admin APIs, customer APIs, payments, documents file route.
- **Required:** `getCurrentAdmin(req)` / `getCurrentCustomer(req)` everywhere a `req` exists. Behavior-preserving in production (AsyncLocalStorage fallback stays).
- **Tests:** direct handler invocation with fake `req` (Bearer + cookie variants) outside Next context — previously impossible for these handlers. Split into 3 sub-commits by area for safe rollback. **Deps:** none. **Acceptance:** grep `getCurrentAdmin()` no-arg in `src/app/api` = 0 (except justified server-action contexts, listed explicitly).

### S6 — Admin page-level authorization (defense in depth)
- **Files:** `/admin/audit/page.tsx`, `/admin/cms/*` pages, `/admin/leads`, `/admin/documents`, `/admin/notifications`, `/admin/settings` page files; reuse `src/components/admin/ForbiddenCard.tsx`.
- **Required:** after middleware authn, page checks `hasAdminPermission` with the S1/S2 keys; renders `ForbiddenCard` instead of the workspace. APIs remain the real enforcement (S2).
- **Deps:** S1+S2. **Tests:** component/unit render tests for denied vs allowed (mocked session); no visual redesign. **Rollback:** per-page revert.

### S7 — Login/logout hardening (`NEW-G03-01` remainder)
- **Files:** `src/server/actions/admin-auth.ts` (add `is_active: true` to login query :18; inactive admins get generic failure), logout route(s) (review full handler; add origin/method hardening only if S0 confirms mobile Bearer flow unaffected).
- **Tests:** inactive-admin login denied; active-admin login unchanged; logout CSRF probe (cross-origin POST without token → rejected/no session change). **Deps:** S0 confirmation for logout scope.

**Exact execution sequence:** `S0 → S1 → (S2 ∥ S3) → S4 → S5 → S6 → S7`, with S2/S3 parallel-safe (disjoint files), S5 sub-commits independent, and an independent review + evidence recording after each slice. WS6/WS7 may start parallel branches only after S1 lands (file-ownership: WS6 shares `middleware.ts`).

## 4. Test strategy (per slice, safe & isolated)

- **Harness:** existing Vitest (`npm test`); new files proposed for the implementation phase: `__tests__/ws4-rbac.test.ts` (S1), `__tests__/ws4-admin-authz.test.ts` (S2/S3/S6 negatives), `__tests__/ws4-status-transitions.test.ts` (S4), `__tests__/ws4-session-forwarding.test.ts` (S5), additions to `auth.test.ts` (S7). *[Not created in this phase.]*
- **Fixtures:** fake `req` (`headers.get('authorization')` → test JWT signed with test secret via existing `jwt.ts` helpers; cookie-jar variant), `vi.mock` Prisma `adminUser.findUnique` returning crafted `{role, permissions}` rows, mocked `prisma` for data routes. No live DB, no Razorpay, no network, no seed data.
- **Negative authorization matrix (every route slice):** {no token, customer token, staff token, staff-without-key, staff-with-key, superadmin} × {401/403/200} asserted — this is the core WS4 evidence.
- **Honesty rule:** nothing is claimed passed until run in the implementation phase and recorded verbatim (exit codes + counts) in `ACCEPTANCE_EVIDENCE`. Mocked tests prove handler logic only — never InnoDB locking (that remains G‑07/WS5).

## 5. Risk assessment

| Risk | Impact | Mitigation in plan |
|---|---|---|
| S0 decisions not signed → invented keys/policy | Wrong RBAC model baked in | S0 is a hard gate; Q5/Q8 stay abstract; leads/revenue reuse existing keys |
| Existing staff rows lack new keys → lockout | Admins lose audit/upload access at deploy | Additive-only rollout; superadmin bypass (:109) always available; pre-deploy read-only count of distinct `permissions` values (staging-authorized query, not prod without G‑05-style approval) listed in S1 acceptance |
| S3 breaks booking-manager refund workflow | Operational friction | Intended by approved `D04`; comms + grant `PAYMENTS_MANAGE` to affected roles is an ops action, not code |
| S4 stricter transitions break walk-in/handover edges | WS5 coupling surprises | S0(d) walk-in edges decided up front; WS5 owns follow-up audit (G‑08) |
| S5 mechanical churn (60 sites) | Regression in auth resolution | 3 sub-commits by area; behavior-preserving (fallback retained); forwarding tests per group |
| Shared-file collisions (refund route WS4→WS2; status route WS4→WS5; middleware WS4↔WS6) | Merge conflicts / logic overwrite | Single-owner-per-file sequencing above; WS4 diffs limited to authz lines in shared files |
| DB migration | **None required** (JSON permissions column) | Verify in S1: no schema diff; if a future key enum is wanted, that's a separate migration-gated decision |

**Cross-workstream dependencies:** WS6 (middleware.ts, after WS4 S6), WS7 (settings allowlist builds on S1 whitelist), WS1 (`C01` shares audit-writing code paths — read-side only here), WS5 (status route + walk-in), WS2+WS3 (refund route logic after S3), WS8 (revenue route data after S2 RBAC).

## 6. Readiness verdict

**WS4 is ready to implement in slices S1–S7 contingent on S0 owner sign-off.** No schema migration, no external service, and no production access are prerequisites. The only hard blockers are decisions, not technical unknowns: **exact keys for audit/upload (G‑12), Q19 formal matrix + override semantics**, and S7 logout-scope confirmation. Everything else (leads/revenue keys, refund key, whitelist, req-forwarding, page guards, `is_active`) is fully specified by existing approved decisions and code patterns.

*End of Phase 2E. Next step: owner S0 decisions → authorize WS4 implementation (S1 first). Release remains `BLOCK RELEASE`.*
