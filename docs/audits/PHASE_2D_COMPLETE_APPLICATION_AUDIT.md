# PrimeRides — Phase 2D Complete Application Audit & Implementation Roadmap

**Date:** 2026‑12‑12 · **Mode:** Read‑only static audit + evidence spot-checks. **No** source/test/config edits, builds, tests, migrations, browser runs, DB/Razorpay/production access.
**Workspace:** `/Users/apple/Downloads/Primerides/primerides-step2a` · branch `step2a/reconciled-payment-security` · HEAD `4e8b4dd` (+ pre-existing uncommitted Step 2D–2F.1 tree, preserved untouched)
**Release status:** unchanged — **`BLOCK RELEASE`** (`PR-SEC-001`). This audit changes no status and authorizes no implementation.
**Runtime verification:** **NOT RUN** for everything below (no dev server, browser, test suite, build, MySQL, or Razorpay contact). Recorded test results from 2026‑12‑03..06 (`ACCEPTANCE_EVIDENCE §1`: Vitest 278 pass mocked/local, `test:layout` 13/28 FAIL, `build` NOT RUN) are cited as recorded evidence, not re-executed.

**Authorities compared against:** `OWNER_DECISIONS.md`, `OWNER_POLICY_DECISIONS_PR_PAY_003.md`, `OWNER_DECISIONS_Q1_Q23_PR_PAY_003.md`, `PAYMENT_STATE_MACHINE_PR_PAY_002.md`, `SECURITY_REVIEW_PR_SEC_001.md` (via `FINDINGS_REGISTER.md`), `PR_PAY_003_IMPLEMENTATION_SPEC_AND_GAPS.md`, `REMEDIATION_PLAN.md`, `PRODUCT_SCOPE.md`.

**Method note:** Findings below were re-verified against current code where line-level evidence is given (`file:line`). Where this audit relies on the prior deep audits (`PR-SEC-001`, G‑03 334-file inventory), that is stated. Two corrections to the register were found by re-check: (1) optional fail-open lock guards exist at **5** sites (register `H04` names 4 paths; `payments/verify:158` is the fifth, also covered by `H01`); (2) `createRazorpayRefund` call sites are now `booking/index.ts:1151` and `admin/bookings/[id]/refund/route.ts:237` (allocation logic in `accounting.ts`).

---

## A. Executive summary

PrimeRides is a feature-complete modular monolith (Next.js 16.3.8 web/admin, Expo mobile, Prisma/MySQL 27 models) with a **partially hardened, uncommitted payment layer** (Step 2D–2F.1) sitting on top of **unremediated Critical/High defects** (`C01–C03`, `H01–H06` per register, fresh-verified below). Verified strengths: webhook raw-body HMAC pattern, magic-byte upload validation, middleware authentication gates, customer-data scoping in sampled routes, `SecureStore` on mobile, Sentry configs present. Verified weaknesses: audit-log FK defect (`C01`), wrong-permission refund route (`M01`), 5 fail-open lock guards, 4 admin APIs with **no permission check**, fake-revenue fallback, password-reset token exposure, in-memory rate limiting, zero schema enums, migration drift (21 tables vs 27 models), no `next/image`, no `loading.tsx` anywhere, Bootstrap/Tailwind/Nexlink style-system mixing, and thin static responsive coverage (33/131 tsx files use breakpoint classes; 38/50 page files use none — components/layouts may compensate, runtime **NOT VERIFIED**).

Quick counts (verified 2026‑12‑12): 50 web pages (11 public · 10 account · 29 admin incl. 14 CMS), 63 API routes, 13 mobile screens, 27 Prisma models / 0 enums, 2 migrations (21 tables created), 3 server-action files, 4 admin chart components, 135 `console.*` calls in `src/`.

## B. Payment gateway & financial findings

| ID | Finding (register ref) | Severity | Fresh evidence | Status |
|---|---|---|---|---|
| PAY‑01 | Audit FK crash: non-admin `actor_id` writes customer IDs (`C01`) | **Critical** | `payments/verify/route.ts:191,303` `actor_id: customer?.id \|\| …`; `customer/payments/route.ts:225,293` `actor_id: customer.id`. Webhook correctly uses `actor_id: null` (10 sites) | CONFIRMED DEFECT (MySQL FK runtime NOT VERIFIED) |
| PAY‑02 | Refund writes `processed` on failed gateway chunks (`C02`, WS2+WS3) | **Critical** | Register-verified; call site `booking/index.ts:1151` loops `reservedChunks` with `ok:false` outcomes at :1164‑1170 | CONFIRMED DEFECT |
| PAY‑03 | Offline refs can reach Razorpay refund API (`C03`/`D03`) | **Critical** | Phase‑2 loop `booking/index.ts:1140‑1162` executes every reserved chunk via `createRazorpayRefund({paymentId: chunk.originalPaymentRef})` with no per-chunk channel check visible; allocation in `accounting.ts` | CONFIRMED DEFECT |
| PAY‑04 | `verify` route weaker than webhook: optional guard, no in-tx re-read parity (`H01`) | High | `verify:158` `if (typeof (tx as any).$queryRaw === "function")` fail-open lock | CONFIRMED DEFECT |
| PAY‑05 | Optional fail-open locks, 5 sites (`H04`) | High | `booking/index.ts:905`, `create-order:48`, `verify:158`, `refund:91`, `status:140` — all `typeof (tx as any).$queryRaw === "function"` guards. Fail-closed elsewhere (webhook ×8, manual, admin/verify, customer/payments) | CONFIRMED DEFECT |
| PAY‑06 | Webhook `refund.processed` sync gaps (`H03`, `P1-SUP-001/013`) | High | Register-verified (`webhook:653‑781`); raw-body pattern itself correct: `req.text()` :31 → `verifyWebhookSignature` :42 → parse :53 | CONFIRMED DEFECT |
| PAY‑07 | Create-order unconditional Phase‑3 update outside tx (`H05`) | High | Register-verified (`create-order:166‑289`) | CONFIRMED DEFECT |
| PAY‑08 | Refund route checks `BOOKINGS_MANAGE` not `PAYMENTS_MANAGE` (`M01`) | Medium | Fresh: `refund/route.ts` contains `BOOKINGS_MANAGE` ×2, `PAYMENTS_MANAGE` ×0 | CONFIRMED DEFECT |
| PAY‑09 | Cron fail-open + TTL clamp mismatch (`I01`) | Medium | Fresh: `cron/expire-pending:26` `if (cronSecret && …)`; `:37` clamps 5–1440 min vs owner-approved 10–180 (`Q17`) | CONFIRMED DEFECT |
| PAY‑10 | Float-tolerance/`-0.01`/permissive parse (`L01`, `M03`) | Low | Register-verified (`accounting.ts`, `razorpay.ts:303‑325` placeholder-secret allowance) | CONFIRMED DEFECT |
| PAY‑11 | No `[MYSQL-CONC]` tests; mocked `txQueue` only (`GAP-QA-*`) | High (gate) | Recorded evidence only; 0 real-MySQL concurrency tests exist | NOT VERIFIED |
| PAY‑12 | Offline/manual path is the strongest flow (positive) | Info | `manual/route.ts`: `FOR UPDATE`, `PAYMENTS_MANAGE`, integer paise, `actor_id: admin.id` — but leaves open `order_*` rows (`GAP-SEC-003`) | PARTIAL |

Implemented-but-unverified: HMAC webhook, UTR pending block (`Q14`), exact-paise UTR match (`Q15`) exist in code paths; none have Razorpay-test or MySQL-concurrency evidence (`G-07/G-09` open). Missing entirely: `Q5/Q8` RBAC keys, finance payout queue/recovery lifecycle, 6-bucket accounting views, wallet ledger (`Q12` direction approved, schema proposed only).

## C. Public website findings

Present: 11 public pages; static `metadata` on most pages + `generateMetadata` ×6 files; custom `Navbar` with mobile-menu state, Escape-to-close, click-outside handling (`Navbar.tsx:11,35,81`); root `error.tsx`/`not-found.tsx` only.

Defects:

| ID | Finding | Sev | Evidence |
|---|---|---|---|
| WEB‑01 | Stored-XSS sinks in blog rendering | High | `dangerouslySetInnerHTML` `blogs/[slug]/page.tsx:225,242` (`NEW-G03-07`, WS6) |
| WEB‑02 | Car-detail price display double-subtracts coupon, omits GST/deposit (`NEW-G03-02`) | Critical | Register-verified (WS1/WS7) |
| WEB‑03 | Hardcoded availability `isAvailable={true}` on car detail; missing `deleted_at:null` filter (`NEW-G03-06b`) | High | Register-verified (WS5/WS9) |
| WEB‑04 | No `next/image` anywhere; 34 raw `<img>` occurrences | Medium | Fresh grep: `next/image` 0 imports in `src/` |
| WEB‑05 | Zero `loading.tsx` route files (only root error/not-found) | Medium | Fresh `find` |
| WEB‑06 | Legacy domain + placeholder GSTIN in live data/code | Medium | `primerides.in` 46 hits in `src`+mobile; GSTIN `07AABCP1234F1Z5` in `persistedSiteSettings.json:32`, `pdf.ts:662`, `booking/index.ts:176` (`NEW-G03-09F`, WS10) |
| WEB‑07 | Homepage is a locked design surface (governance, not defect) | Info | Lock preserved in frontend charter (Phase 2C); any homepage responsive work needs owner request |

## D. Customer portal findings

Positive (fresh-sampled): `/account` pages are server components using `getCurrentCustomer` + redirects; data queries scope by `customer_id: customer.id` (`account/page.tsx:18,27`, `customer/documents:96,129`, `customer/payments:40`, `bookings/[id]/route.ts:29`); invoice API/page check ownership (see caveat). Middleware gates `/account/*` to `type==='customer'` (`middleware.ts:71‑87`).

| ID | Finding | Sev | Evidence |
|---|---|---|---|
| CUS‑01 | Password-reset token reflected in redirect URLs + recovery routes blocked by middleware (`NEW-G03-04`) | High | Fresh: `customer-auth.ts:207,222,224,243,259‑295` puts raw token in redirect/query; `forgot-password/page.tsx:66` renders `?token=` link; middleware exempts only login/register (:71‑73) |
| CUS‑02 | Invoice ownership also accepts phone/email match, not only `customer_id` | Medium | Fresh: `account/bookings/[id]/invoice/page.tsx:55‑60` (`customer_id === id \|\| phone === \|\| email ===`); assumed-booking contact data is user-supplied at booking time |
| CUS‑03 | `customer/payments` writes `actor_id: customer.id` | Critical | Same `C01` defect (PAY‑01) |
| CUS‑04 | Bookings list marks unpaid `pending` as "Confirmed" (`NEW-G03-02/09D`) | High | Register-verified (WS1) |
| CUS‑05 | Session handlers pass no `req` in 10 API handlers (`P1-SUP-003`) | Low | Register: context-dependent testability defect; live cookie/Bearer resolution via AsyncLocalStorage, no live auth defect demonstrated |

Isolation verdict (sampled routes): **no cross-customer read found in sampled account/API paths**; full-route proof still required under WS4/WS5 (runtime NOT VERIFIED).

## E. Admin dashboard & CMS findings

Architecture fact: there is **one** admin console; finance lives at `/admin/accounts` + `/api/v1/admin/payments*` — no separate finance portal (none invented here). Page-level authorization is authentication-only via middleware (`middleware.ts:54‑64`, cookie + `type==='admin'`); permission granularity exists only in API routes:

| ID | Finding | Sev | Evidence |
|---|---|---|---|
| ADM‑01 | 4 admin APIs with **no permission check**: `audit`, `dashboard/revenue`, `leads`, `upload` | High | Fresh grep: `NONE` for all 4 route files (`NEW-G03-01/03`, WS4) |
| ADM‑02 | CMS pages: no page-level permission (API side enforces `CONTENT_MANAGE`) | Medium | Fresh: 9/14 CMS page files have no AUTH/PERM markers in-file; rely on middleware authn |
| ADM‑03 | Refund permission wrong key (`M01`) | Medium | PAY‑08 |
| ADM‑04 | Fake revenue floors when data empty | High | Fresh: `dashboard/revenue/route.ts:61` `rev > 0 ? rev : (7-i)*35000+120000 // graceful simulated floor` (`P1-SUP-010`, violates `Q21`) |
| ADM‑05 | Booking status route allows arbitrary/backward transitions, KYC outside tx (`H06`, `P1-SUP-004`) | High | Register-verified (WS4/WS5); optional lock guard at `status:140` fresh-confirmed |
| ADM‑06 | Accounts CSV export lacks formula-injection neutralization (`P1-SUP-012`) | Medium | Fresh: raw `csvContent` build `AccountsManager.tsx:488‑497` |
| ADM‑07 | `deleteCar` service function bypasses route guards; latent (0 callers in `src/`) (`NEW-G03-06a`) | High (latent) | Register-verified (WS5) |
| ADM‑08 | Manager components: empty states present in 7/9 sampled; `CmsManager`/`StaffManager` show no empty-state string (weak static signal) | Low | Fresh grep (runtime NOT VERIFIED) |
| ADM‑09 | Charts are 4 bespoke components (`FleetUtilizationDonut`, `LiveFleetTelemetry`, `LocationPerformanceBar`, `RevenueTrendArea`); telemetry known-stuck/fake (`NEW-G03-03`) | Medium | Fresh inventory + register (WS8) |

## F. Mobile application findings

Present: 13 Expo screens; auth via `SecureStore` refresh-token storage with rotation call (`apps/mobile/src/services/api.ts:1,26‑35,77`) — positive. No admin screens exist (by current scope).

| ID | Finding | Sev | Evidence |
|---|---|---|---|
| MOB‑01 | Prod API fallback points at legacy domain | High | Fresh: `api.ts:6‑8` `PROD_FALLBACK_URL = "https://primerides.in"` when env unset & !__DEV__ (`P1-SUP-002`) |
| MOB‑02 | Hardcoded UPI VPA shown to customers | High | Fresh: `payments.tsx:372` "GPay/PhonePe/Paytm to primerides@icici" |
| MOB‑03 | `paymentMethod="gateway"` mode string sent to customer-payments API (register: hits 400) | High | Fresh: `payments.tsx:46,355` (`NEW-G03-02` mobile half, WS11) |
| MOB‑04 | No real Razorpay WebView/SDK checkout; `Q20` method undecided | High (gate) | Register + `OWNER_DECISIONS Q20` |
| MOB‑05 | Device/simulator/build verification absent | Medium | No EAS/device evidence on record (WS11 gate) |

## G. Responsive audit matrix

**Runtime verification: NOT RUN for every row** (static analysis only, per authorization). "No breakpoint classes in page file" is a static indicator, not proof of breakage — layouts/components/CSS may compensate; conversely, presence of classes proves nothing. Proposed audit widths: 360/390/768/1024/1280/1536 (not approved tokens).

| Route / screen | Current implementation (static) | Identified problem | Sev | Evidence | Recommended correction | Runtime |
|---|---|---|---|---|---|---|
| `/` + homepage sections | Locked homepage components; custom CSS (`globals.css` 2,627 lines) | Any responsive change needs owner request (lock); section behavior unverified | Med | Frontend charter lock; globals size | Owner-approved responsive pass only; screenshot baseline | NOT RUN |
| `/about`, `/faq`, `/privacy`, `/terms`, `/locations`, `/contact`, `/blogs` | Page files: no breakpoint classes (7 pages) | Likely rely on global CSS/container rules; unproven at 360px | Med | Page-file grep | Container/narrow-viewport pass in WS9; verify forms stack | NOT RUN |
| `/cars`, `/cars/[slug]`, `/blogs/[slug]` | `FleetSearchResults`/`CarGallery` have `overflow-x-auto`; page files no breakpoints | Filter/gallery overflow risk; blog XSS sink (security separate) | Med | Overflow file list | WS9 responsive + WS6 XSS fix; table-free card reflow check | NOT RUN |
| Shared `Navbar`/`Footer` | Mobile-menu state + ESC/outside-close exists | Breakpoints live in custom CSS, unaudited per-width | Med | `Navbar.tsx:11,35,81` | Verify 360px menu, touch targets ≥44px (proposed) | NOT RUN |
| `/account/*` (10 pp.) | 0/10 page files have breakpoint classes; Bootstrap-ish classes present (`fw-bold`, `btn-*` in account components) | Mixed CSS systems; narrow-screen form/table risk | High | Page grep; `ProfileSecurityClient`, `CustomerSidebar` class hits | WS1/WS6-era responsive slice; unify on Tailwind tokens | NOT RUN |
| `/admin/*` non-CMS (15 pp.) | Auth via middleware; shell JS breakpoints: drawer `<1024`, collapsed `1024–1279`, full `≥1280` (`AdminLayoutContext:38‑59`) | Shell logic exists but unproven; manager tables: `BookingsManager` 20× `min-w-[…px]`, `min-w-[760px]` tables; overflow wrappers in only 5 managers (+Staff) | High | Fresh counts; `BookingsManager:1884` | WS4 (shell/RBAC) → WS8 responsive table/card reflow; NEVER freeze sidebar logic before RBAC lands | NOT RUN |
| `/admin/cms/*` (14 pp.) | `CmsManager` has overflow-x; mostly no page breakpoints/permissions | Dense CMS forms at 360–768px unproven | High | Fresh greps | WS8/WS4 responsive CMS forms; page-level permission UX | NOT RUN |
| Admin charts (4) | Bespoke SVG/div charts | Fixed-size clipping risk at 360/768; fake telemetry data (ADM‑09) | Med | Component inventory | WS8 real-data + fluid-size charts | NOT RUN |
| Mobile app (13 screens) | RN flex/StyleSheet (not web breakpoints) | Device coverage unverified; broken payment modes (MOB‑03) | High | MOB‑01..05 | WS11: fix API base/VPA/gateway mode, then device matrix | NOT RUN |

Cross-cutting static counts: breakpoint classes in 33/131 tsx (25%); `overflow-x-auto` in 7 files; no `loading.tsx`; Bootstrap-class leakage in account/home components. Landscape/portrait, 200% zoom, keyboard/focus paths: **not assessable statically — NOT RUN**.

## H. Backend & database findings

| ID | Finding | Sev | Evidence |
|---|---|---|---|
| BE‑01 | Migration drift: 27 models vs 21 tables in `init_phase0`; 6 models have no creation SQL (`GAP-DB-09`) | High | Fresh: 2 migrations, `CREATE TABLE` ×21; prod `_prisma_migrations` NOT VERIFIED (G‑05) |
| BE‑02 | Zero Prisma enums — all status fields are free strings | Medium | Fresh: `^enum` count 0 in schema.prisma |
| BE‑03 | No Zod/schema validation library in any API route (hand-rolled checks) | Medium | Fresh: `zod` imports in `src/app/api` = 0 |
| BE‑04 | Rate limiting is in-process `Map` + proxy-header trust (`NEW-G03-09A`) | High | Fresh: `src/lib/rateLimit.ts:15` single-process store; used by login/booking only |
| BE‑05 | Uploads: magic-byte validation is real (positive); upload API itself has no permission key (ADM‑01) | Medium | `storage/index.ts:32,96‑103`; SVG-XSS = FALSE POSITIVE/server-mitigated per register |
| BE‑06 | Private documents use signed expiring tokens (positive) | Info | `storage/index.ts:165‑185` HMAC + `timingSafeEqual` |
| BE‑07 | Observability unstructured: 135 `console.*`, Sentry configs present but coverage unverified | Medium | Fresh count; `sentry.*.config.ts` ×3 exist |
| BE‑08 | Orphan `jest.config.js` alongside Vitest; `vitest→scratch/empty.js` alias is load-bearing | Low | `ARCHITECTURE.md` + register `GAP-QA-03` |
| BE‑09 | Server actions concentrate risk: auth actions carry reset-token exposure (CUS‑01) and `req`-forwarding testability issue (`P1-SUP-003`) | High | Fresh CUS‑01 lines; register P1‑SUP‑003 |

## I. Security findings (cross-reference)

Critical/High register items freshly corroborated: `C01` (PAY‑01), `C03` channel isolation (PAY‑03), `H04` guards ×5 (PAY‑05), `M01` (PAY‑08), `I01` cron (PAY‑09), `NEW-G03-04` reset token (CUS‑01), `NEW-G03-07` blog XSS (WEB‑01), `NEW-G03-09A` rate limit (BE‑04), `NEW-G03-01` missing authz on 4 admin APIs (ADM‑01). Positive controls verified: webhook raw-body HMAC, middleware authn gates for `/admin`+`/account`, magic-byte uploads, signed document tokens, mobile `SecureStore`. No secrets were read or printed in this audit; prod env state remains NOT VERIFIED (G‑10).

## J. Design-system findings

- **Three style systems coexist:** Tailwind v4 (`globals.css:1` `@import "tailwindcss"`, `@theme` gold tokens :3‑10) + Nexlink `:root` variables in the same 2,627-line file (:12+) + Bootstrap-flavored classes (`fw-bold`, `btn-outline-dark`, `container`) in account/home components and the Nexlink CSS linked in `admin/layout.tsx`.
- **Token drift (fresh counts):** admin components contain `#c59b27` ×233 (gold) vs the documented indigo primary — hardcoded hex dominates (`#c59b27` 288× across `src/components`, 37 distinct hexes admin-side). Token source of truth (`DESIGN_TOKENS.md`) is not what most admin code uses.
- **OPEN (unchanged):** public-gold vs admin-indigo dual-domain decision — owner resolution required before token unification; this audit changes no colors.
- **Duplication:** custom Navbar CSS, bespoke charts (×4), manager-component table markup repeated per screen; `next/image` unused (34 raw `<img>`).
- `ADMIN_EXPERIENCE_SYSTEM.md` still points at nonexistent `agents/design-qa-engineer.md`/`agents/admin-engineer.md` (carried from Phase 2C audit; actual charters in `.agents/roles/`).

## K. Prioritized implementation roadmap (existing governance preserved)

Order follows `REMEDIATION_PLAN` tiers exactly — **WS4 first**, WS2+WS3 coupled, responsive slices ride their host workstreams:

| Order | Workstream | Testable slices | Depends on |
|---|---|---|---|
| 1 | **WS4** RBAC/Auth foundations | (a) permission keys `Q5/Q8` after owner sign-off → `rbac.ts`; (b) close 4 NONE APIs (audit/revenue/leads/upload); (c) `PAYMENTS_MANAGE` on refund; (d) `P1-SUP-003` req-forwarding; (e) Q19 transition matrix | Owner `G-12` |
| 2 | **WS6** Recovery/notifications + **WS7** pricing | (a) reset-token removal + middleware unlock; (b) blog XSS sanitize; (c) `CarBookingCard` GST/coupon math; (d) settings allowlist | WS4 |
| 3 | **WS1** Checkout/settlement | (a) fail-closed locks ×5 sites; (b) `C01` `actor_id:null`; (c) `settlement.ts` verify/webhook parity; (d) create-order tx fix; (e) account responsive slice | WS4, WS6/7 |
| 4 | **WS5** Booking concurrency | (a) walk-in atomic tx; (b) `deleteCar` guard; (c) `delete-account` policy impl.; (d) cleanup locks/TTL | WS4; `[MYSQL-CONC]` harness |
| 5 | **WS12** Infra hardening | (a) shared rate-limit store (Redis vs MySQL decision); (b) cron fail-closed; (c) secret-fallback removal; (d) `.env.example` | Owner store pick (G‑10/12) |
| 6 | **WS2+WS3 COUPLED** Refunds/reconciliation/finance | (a) channel-isolation guard (`C03`); (b) partial-failure accounting (`C02`); (c) 6-bucket views; (d) payout queue + approvals; (e) webhook dedupe | WS1+WS4+WS5, `Q6/Q9/Q23` decisions. **Must release together** |
| 7 | **WS8** Real analytics + admin responsive | (a) revenue real floors=0; (b) invoice `captured` fix; (c) CSV neutralization; (d) table/chart responsive reflow at 360–1536 | WS2/3 buckets for figures |
| 8 | **WS9** Public site | (a) fleet filters/availability; (b) domain/GSTIN cleanup (with WS10); (c) public + navbar responsive pass; (d) `next/image` adoption | WS10 legal for copy |
| 9 | **WS10** Legal consistency | (a) `/terms` + `persistedPolicies`; (b) GSTIN; (c) deposit copy | Legal sign-off `G-13` |
| 10 | **WS11** Mobile parity | (a) env API base (kill legacy fallback); (b) remove hardcoded VPA; (c) real checkout per `Q20`; (d) device matrix | WS1+WS5 |

**Responsive independence:** public-site responsive fixes (WS9 slice c) are the only slice that can run in a parallel branch early (own files, no payment coupling) *after* WS4 file-ownership is set — but must not touch the locked homepage without owner request. Admin/CMS responsive work depends on WS4 (shell/RBAC) and WS8 (data/component fixes); customer-portal responsive rides WS1; mobile responsive rides WS11. No responsive slice may be marked passed without the browser-evidence gate in §M.

## L. Dependencies between workstreams

WS4 → WS6/WS7/WS1/WS5 (foundations first). WS1+WS5+WS4 → WS2+WS3 (coupled release, hard rule). WS2/WS3 → WS8 (real buckets feed reports) and WS11 (settlement parity). WS12 gates staging (G‑09/G‑10). WS10's legal sign-off gates WS7 tax config + WS9 copy. `[MYSQL-CONC]` (G‑07) gates WS1/WS5 lock claims; `PR-DB-001` (G‑05) and `PR-OPS-001` (G‑06) gate any release. Token unification (§J) gates design-system cleanup inside WS8/WS9.

## M. Acceptance criteria per workstream (summary; binary rubrics in `ACCEPTANCE_EVIDENCE §4`)

- **WS4:** G‑12 pass (owner-approved keys in `rbac.ts`); 0 admin APIs without permission checks; refund requires `PAYMENTS_MANAGE`.
- **WS6:** no token in any redirect/log; recovery routes reachable; blog HTML sanitized (test + review).
- **WS7:** price-display unit tests incl. GST/deposit/coupon cases fail→pass; settings allowlist enforced server-side.
- **WS1:** G‑07 `[MYSQL-CONC]` suite green (0 skip/deadlock) incl. `C01` FK case; verify/webhook parity tests (`T-VER-*`).
- **WS5:** concurrent booking/invoice-sequence tests green; non-payment lock audit complete (G‑08).
- **WS12:** rate-limit survives multi-worker test; cron returns 401 without secret; no `placeholder`/fallback secrets in prod config (G‑10).
- **WS2+WS3:** G‑11 Finance UAT signed; channel-isolation test proves 0 Razorpay calls for offline refs; partial-failure refund accounting tests pass; **both deploy together**.
- **WS8:** G‑15 partial — layout 28/28 + Playwright; revenue endpoints show real zeros, never floors.
- **WS9:** G‑15 — public pages pass browser check at 360/390/768/1024/1280/1536 with screenshots archived; `next/image` on fleet media.
- **WS10:** G‑13 Legal sign-off recorded; no placeholder GSTIN/copy anywhere in `src` data.
- **WS11:** EAS/device build verified; payments.tsx has no hardcoded VPA/legacy domain; checkout per `Q20` decision.
- **Responsive (all):** per-viewport overflow metrics (0 body-x-scroll), sidebar/table/chart/dialog checks from §G recorded as evidence — breakpoint-class presence never counts as pass.

## N. Blockers & owner decisions

Application blockers: `C01–C03`, `H01–H06` unremediated; implementation NOT AUTHORIZED (separate Phase 2E+ authorization required). Owner/Legal decisions: `Q5/Q8` keys (G‑12), `Q6` 6A/`GAP-QA-06`, `Q9` pending math + `Q9+Q8`, `Q10+Q7`, `Q11 <12h` + walk-in rules, `Q12` wallet tax/expiry, `Q20` checkout method, `Q2` templates, rate-limit store choice (WS12), design-token dual-domain, responsive viewport-matrix sign-off. Runtime gates open: G‑04..G‑15 (migrations, prod DB audit, backup/restore, `[MYSQL-CONC]`, staging Razorpay, build, layout 28/28).

## O. Files/components expected to change (future implementation, by workstream)

- **WS4:** `src/server/auth/rbac.ts`, admin API routes (`audit`, `leads`, `upload`, `dashboard/revenue`, `bookings/[id]/refund|status`), session helpers.
- **WS6:** `src/server/actions/customer-auth.ts`, `src/middleware.ts`, `src/app/blogs/[slug]/page.tsx`, notification senders.
- **WS7:** `CarBookingCard.tsx`, coupon validate/admin routes, `admin/settings`, `safe-live-patch.ts`, pricing utils.
- **WS1:** `payments/{create-order,verify,webhook}`, `customer/payments`, new `settlement.ts`, `booking/index.ts` (locks), account payment components.
- **WS5:** `src/server/booking/*` (+cleanup), `admin/bookings` walk-in, `fleet/index.ts` (deleteCar), `auth/delete-account`.
- **WS12:** `src/lib/rateLimit.ts`, `cron/expire-pending`, `razorpay.ts` secret handling, `.env.example`, deploy runbook.
- **WS2+WS3:** `accounting.ts`, `admin/bookings/[id]/refund`, webhook refund handlers, finance queue UI/API (new, within `/admin/accounts` surface), wallet ledger (new schema via migration).
- **WS8:** `dashboard/revenue`, invoice `pdf.ts`/page, `AccountsManager.tsx`, admin chart components, manager table components.
- **WS9:** public components (`Navbar`, fleet, footer), `cars/[slug]`, image handling (`next/image`), `globals.css`.
- **WS10:** `/terms`, `persistedPolicies.json`, site settings data, GSTIN config.
- **WS11:** `apps/mobile/src/services/api.ts`, `apps/mobile/app/account/payments.tsx`, checkout integration.

---
*End of Phase 2D audit. Next step requires separate owner authorization (implementation + test/browser execution). Release remains `BLOCK RELEASE`.*
