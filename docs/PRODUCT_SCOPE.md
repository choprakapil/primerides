# PrimeRides — Canonical Product Scope

**Created:** Phase 2C documentation cleanup, 2026‑12‑12 (from the Project Memory Audit & Scope Consolidation report).
**Status:** Documentation only. This document creates **no** new features, routes, portals or approvals, and does **not** authorize implementation. Release status is unchanged: **`BLOCK RELEASE`** (`PR-SEC-001`); workstreams `WS1–WS12` remain **NOT AUTHORIZED** (see `docs/ai/REMEDIATION_PLAN.md`).
**Authorities:** `AGENTS.md`, `docs/ai/OWNER_DECISIONS.md` (with signed records `OWNER_POLICY_DECISIONS_PR_PAY_003.md`, `OWNER_DECISIONS_Q1_Q23_PR_PAY_003.md`), `docs/ai/FINDINGS_REGISTER.md`, `.agents/rules/financial-safety.md`, `docs/ARCHITECTURE.md`.

This scope covers only functionality that **actually exists in the repository** (verified by route/screen inventory, 2026‑12‑12). Defects referenced below are tracked in `docs/ai/FINDINGS_REGISTER.md`; listing a flow here does not claim it works correctly.

---

## A. Payment gateway & financial workflows

Existing Razorpay/offline surface (63 `/api/v1/*` routes total; payment-relevant subset):

| Flow | Existing route(s) |
|---|---|
| Order creation | `POST /api/v1/payments/create-order` |
| Browser callback verification | `POST /api/v1/payments/verify` |
| Gateway webhook | `POST /api/v1/payments/webhook` |
| Customer ledger/payments | `/api/v1/customer/payments` |
| Admin manual UTR settlement | `/api/v1/admin/payments/manual` |
| Admin payment verification | `/api/v1/admin/payments/[id]/verify`, `/api/v1/admin/payments` |
| Admin refund | `/api/v1/admin/bookings/[id]/refund` |
| Pending-expiry cron | `/api/v1/cron/expire-pending` |
| Server accounting | `src/server/payments/accounting.ts`, `src/server/payments/razorpay.ts` |

Rules of record (see `financial-safety.md` + `OWNER_DECISIONS.md`; not restated as new approvals):

- Never trust client amount/status/gateway ID/role; verify Razorpay HMAC over the **exact raw body**; reconcile against DB state; integer paise only.
- Booking/payment state consistency: server-side KM-plan price snapshot is authoritative; conditional, idempotent transitions under `FOR UPDATE` row locks (real-MySQL proof `[MYSQL-CONC]` still **0 tests / NOT VERIFIED**).
- Offline channels (`CASH`, POS, manual UPI, bank transfer/UTR as evidence) **never** call Razorpay APIs (`D03`).
- Refunds/reconciliation: owner decisions `D01–D06`, `Q9` (>₹50,000 cumulative → distinct second Finance/Accounts approver), `Q10` (Admin-select), `Q23` (max 2 manual retries, then pending Finance offline obligation — never auto-transfer), `Q3/Q5/Q6` reconciliation (6 mandatory evidence categories approved; Option 6A financial-balance precondition **PROPOSED — NOT APPROVED**, blocker `GAP-QA-06`).
- Finance approval/RBAC: current code has 13 permission keys (see §D). Dedicated payout-initiation/approval and reconciliation keys (`Q8`, `Q5`) are **not yet in `rbac.ts`** — `PAYMENTS_MANAGE` must not implicitly grant them.
- Audit logging: every admin mutation writes `AuditLog`; non-admin actors must use `actor_id: null` (`C01`, currently **CONFIRMED DEFECT — unremediated**).

Open payment decisions (do not resolve here): `Q5/Q8` exact keys, `Q6` 6A, `Q9` pending/reserved math + `Q9+Q8` overlap, `Q10+Q7` mixed cancel, `Q11 <12h` (Legal), `Q12` wallet tax/expiry, `Q2` notification templates, `Q20` mobile checkout method. Full list: `docs/ai/OWNER_DECISIONS.md`, gates `G-11..G-14` in `docs/ai/ACCEPTANCE_EVIDENCE.md §4`.

## B. Public website & booking journey

Existing public pages (11, verified in `src/app`): `/`, `/about`, `/cars`, `/cars/[slug]`, `/locations`, `/contact`, `/faq`, `/blogs`, `/blogs/[slug]`, `/privacy`, `/terms`.

Booking journey as implemented: browse fleet (`/cars`, filters) → vehicle detail (`/cars/[slug]`) → booking creation (`POST /api/v1/bookings`, server-priced) → customer account → Razorpay checkout (`create-order` → gateway → `verify`/`webhook`) → invoice (`/account/bookings/[id]/invoice`). Known defects in this journey (price display `NEW-G03-02`, availability `NEW-G03-06`) are tracked under `WS1/WS7/WS9` — **not** fixed by this document.

SEO/content: `PageMeta` model + `/api/v1/admin/seo` + `/admin/cms/seo`; CMS-managed blogs/FAQs/header/testimonials/settings via `/api/v1/cms/*`; contact form `POST /api/v1/contact`. Legal copy on `/terms`/`/privacy` is subject to open gate `G-13` (`Q11 <12h`, GSTIN, deposit copy).

## C. Customer portal

Existing `/account/*` pages (10): dashboard (`/account`), bookings, booking invoice, documents (KYC), payments, profile, login, register, forgot-password, reset-password.
Supporting APIs: `/api/v1/auth/*` (incl. `refresh`, `delete-account`), `/api/v1/customer/{device,documents,payments}`, `/api/v1/bookings/*` (incl. extend/invoice), `/api/v1/documents/[id]/file`, `/api/v1/coupons/validate`.
Handover KYC gate: verified Driving License required only for `confirmed → active`; booking creation is not blocked for unverified customers.

## D. Admin dashboard, CMS & permissions

Existing `/admin/*` pages (29): dashboard, accounts (finance/reporting), audit, bookings, cars, coupons, customers, documents, leads, locations, notifications, settings, staff, testimonials, login — plus the **CMS sub-console** `/admin/cms/*` (14): index, homepage, header, footer, website, about, contact, fleet, locations, blogs, faqs, testimonials, policies, seo.

Finance/reporting lives **inside** this admin console (`/admin/accounts`, `/api/v1/admin/payments*`, `/api/v1/admin/dashboard/revenue`). There is **no separate finance portal** in the routes. Known defects (`M01` refund permission, `M02/P1-SUP-010` fake revenue floors) are tracked in `WS4/WS8`.

Existing RBAC keys in `src/server/auth/rbac.ts` (13): `fleet.manage`, `bookings.manage`, `bookings.view`, `documents.manage`, `leads.manage`, `content.manage`, `pricing.manage`, `admins.manage`, `customers.view`, `payments.view`, `payments.manage`, `coupons.view`, `coupons.manage`. Pending (`Q5/Q8`) keys above are deliberately absent.

Admin UX rules: `docs/design/ADMIN_EXPERIENCE_SYSTEM.md` (workspace-first), `docs/ADMIN_UI_DESIGN_SYSTEM.md`, `docs/ADMIN_PRODUCT_BUILD_PROTOCOL.md`. **OPEN OWNER DECISION (design tokens):** `DESIGN_TOKENS.md` declares a dual domain (public luxury gold `#c59b27` vs admin/account Nexlink indigo `#5955D1`), while `AGENTS.md` lists differing admin/homepage tokens as a defect. Do not resolve by assumption — see §F.

## E. Mobile application (Expo)

Existing screens (13 files under `apps/mobile/app`): root layout, `+html`, `+not-found`, `modal`, tabs (`index`, `bookings`, `profile`), `car/[slug]`, `account/{login,register,documents,payments}`. Workflows: browse fleet → car detail → auth → bookings → KYC documents → payments. Stack: React Native + Expo SDK 57, consuming the same `/api/v1/*` contracts (short-lived access token + rotating hashed refresh).
Known parity defects (`P1-SUP-002`: hardcoded VPA/domain, broken gateway mode; `Q20` checkout method undecided) are tracked under `WS11`. This document adds no mobile features.

## F. Responsive design (all existing surfaces)

**Requirement:** every existing public page, customer-portal page, admin page, CMS page and mobile-app screen in §§B–E must remain usable across phone, tablet, laptop and desktop widths. **No responsive pass is claimed anywhere in this document** — runtime/responsive behavior is `NOT VERIFIED` until browser evidence exists (see checks below).

Existing design systems (authoritative sources, with one open conflict):

- `docs/design/DESIGN_TOKENS.md` — dual-domain tokens (public gold vs admin indigo). **OPEN OWNER DECISION:** reconcile with `AGENTS.md` ("admin colors differ from homepage" listed as a defect) before any token unification work.
- `.agents/skills/prime-rides-page-design/` (+ `references/layout-guidelines.md`) — public-page layout (container `max-w-7xl`, responsive padding); the only responsive-architecture text in the repo.
- `docs/design/ADMIN_EXPERIENCE_SYSTEM.md` — admin workspace behavior; contains two stale pointers (`agents/design-qa-engineer.md`, `agents/admin-engineer.md` — do not exist; actual charters are `.agents/roles/frontend-developer.md` etc.).
- Code-observed (not runtime-verified): admin shell uses JS width logic in `AdminLayoutContext.tsx` — mobile drawer `<1024px`, auto-collapsed sidebar `1024–1279px`, expanded `≥1280px`, ESC closes the drawer. Static audit (2026‑12‑12 memory audit): only 33/131 `src/**/*.tsx` files use breakpoint-prefixed classes; horizontal-scroll table wrappers exist in only 5 admin manager components.

**Proposed viewport matrix — PROPOSED STANDARD PENDING OWNER SIGN-OFF (not yet approved):**

| Viewport | Class | Primary surfaces to verify |
|---|---|---|
| 360px | Phone (small) | All public, `/account/*`, admin login; Expo web shell if applicable |
| 390px | Phone (large) | All §§B–D pages |
| 768px | Tablet | All §§B–D pages, admin tables/charts |
| 1024px | Laptop (collapsed sidebar boundary) | Admin + CMS, customer portal |
| 1280px | Desktop (expanded sidebar boundary) | Admin + CMS |
| 1536px | Wide desktop | Public hero/fleet, admin dashboard |

**Required checks per viewport (evidence = screenshots + overflow metrics, recorded in `ACCEPTANCE_EVIDENCE.md`):** no page-level horizontal overflow; tables scroll inside their container (never the page) or reflow; charts resize without clipped labels; sidebar reachable/collapsible at every width; dialogs/drawers/modals fit with operable close; forms stack with visible labels/errors; navigation (public navbar, account nav, admin sidebar) reachable; touch targets operable; body text readable without horizontal pan and at 200% zoom; focus/keyboard path intact (incl. drawer ESC).
`npm run test:layout` is a static string matcher (admin-only; recorded **13/28 FAIL**) and is **not** responsive evidence. Browser/Playwright verification requires separate authorization under `WS9/WS8` + frontend charter.

## G. Explicit non-scope (verified absences)

No driver portal, partner/dealer portal, standalone finance portal, or additional CMS surfaces exist in the routes — none are proposed here. No new payment providers, wallets (beyond owner-approved `Q12` direction), or notification channels are introduced. The Prisma `Driver` model exists without any driver-facing screens.

## H. Decision & evidence index

Owner decisions: `docs/ai/OWNER_DECISIONS.md` · Findings: `docs/ai/FINDINGS_REGISTER.md` · Remediation: `docs/ai/REMEDIATION_PLAN.md` · Evidence/gates: `docs/ai/ACCEPTANCE_EVIDENCE.md` · State: `PROJECT_STATE.md` · Architecture: `docs/ARCHITECTURE.md` · Recovery: `docs/OPS_ROLLBACK_RUNBOOK.md`.
