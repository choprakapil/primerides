# PrimeRides — Verified System Architecture

**Document Type:** Canonical Engineering Architecture Reference  
**Verified Against Workspace:** `/Users/apple/Downloads/Primerides/primerides-step2a` (`step2a/reconciled-payment-security` @ `4e8b4dd`)  
**Mode Reminder:** Local development/audit only. Production is isolated (`https://new.primerides.in/`, `/opt/primerides/app`, PM2 `primerides-web`).

---

## 1. Monorepo & Runtime Stack

PrimeRides is a **modular monolith** backed by one MySQL database via Prisma ORM, plus an Expo React Native mobile client consuming the same `/api/v1/*` contract:

- **Web & API (`./package.json`):** Next.js App Router (`next`), React, TypeScript, Tailwind CSS, Prisma Client (`@prisma/client`), `argon2` (Argon2id passwords), Razorpay SDK (`razorpay`), Vitest (`vitest.config.ts`).
- **Mobile (`./apps/mobile/package.json`):** React Native + Expo SDK 57 + Expo Router (`apps/mobile/app/`).
- **Workspace & Orchestration Config (`GOV-01` Verified Facts):** Root `./package.json` and `./package-lock.json` declare npm `"workspaces": ["apps/*"]` (`apps/mobile` only) with npm workspace scripts (`mobile:start`, `mobile:check`, `check:all`). No `turbo.json` file or `"turbo"` dependency exists at repository root, and `.github/workflows/ci.yml` executes standard `npm ci || npm install`, `npx prisma generate`, `npm run lint`, `npm run check:all`, `npm test`, and `npm run build` directly. ([AGENTS.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/AGENTS.md) line 158 was corrected from `"Turborepo monorepo"` to `"npm workspaces monorepo"` matching this verified repository configuration.)
- **CI (`./.github/workflows/ci.yml`):** Lint, TypeScript (`npm run check:all`), Vitest (`npm test`), Build (`npm run build`) — no automated deploy step.
- **Test Harness Dependency (`vitest.config.ts:19`):** Aliases `"server-only"` -> `./scratch/empty.js` (**protected runtime/test file**).
- **Orphan Config:** `./jest.config.js` exists unused alongside active `vitest.config.ts` (`GAP-QA-03`).

---

## 2. Environment & Deployment Topology

| Surface | Verified Details | Isolation Rule |
|---|---|---|
| **Local Isolated Workspace** | `/Users/apple/Downloads/Primerides/primerides-step2a` (`step2a/reconciled-payment-security`) | Only authorized working directory for Step 2A/Phase 2 work. |
| **Production Web** | `https://new.primerides.in/` | Separate from legacy PHP/Angular `primerides.in` / `www.primerides.in`. |
| **Production Host / Path** | `201.18.199.9` (AlmaLinux 10.2), `/opt/primerides/app`, PM2 `primerides-web` (`127.0.0.1:3000` behind Nginx) | Do NOT access, restart, migrate, or push without separate authorization; pre-release & rollback framework at [docs/OPS_ROLLBACK_RUNBOOK.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/OPS_ROLLBACK_RUNBOOK.md). |
| **Git Remote** | `https://github.com/choprakapil/primerides` (`main`) | No unverified Mac/GitHub/VPS auto-sync exists. |
| **File Storage & Uploads** | Private KYC files under `/storage/documents/`; public media under `/public/uploads/` | Treat production storage/uploads as protected assets; migrate schema changes only via Prisma migrations. |

---

## 3. Database Schema & Migration State (`prisma/schema.prisma`)

- **Defined Models (`27` Total):**
  `AdminUser`, `CustomerUser`, `PasswordResetToken`, `UserDevice`, `Session`, `IdentityDocument`, `Location`, `CarCategory`, `Car`, `RentalPlan`, `Driver`, `Booking`, `PriceSnapshot`, `BookingStatusHistory`, `Payment`, `Cancellation`, `Trip`, `AuditLog`, `ContactLead`, `BlogCategory`, `Blog`, `FAQ`, `Testimonial`, `PageMeta`, `Coupon`, `SiteSetting`, `InvoiceSequence`.
- **Applied Migrations in Repo (`2` folders):**
  1. `prisma/migrations/20260905212833_init_phase0/migration.sql` — creates **`21` tables** (`tbl_admin_users` .. `tbl_page_meta`).
  2. `prisma/migrations/20261001_add_indexes_customer_and_car_category/migration.sql` — adds `tbl_cars_category_id_idx` & `tbl_bookings_customer_id_idx`.
- **Verified Migration Drift (`GAP-DB-09`):** `Location`, `PasswordResetToken`, `RentalPlan`, `Coupon`, `SiteSetting`, and `InvoiceSequence` appear in `prisma/schema.prisma` without table-creation SQL in `prisma/migrations/`. Production `_prisma_migrations` state is `NOT VERIFIED` pending Gate `G-05` (`scripts/prod-payment-db-readonly-audit.sql`).
- **Key Architectural Invariants:**
  - Multi-location inventory: `Car` is scoped to one `Location` (`tbl_cars.location_id`, Delhi NCR vs Lucknow).
  - Server-side KM-based pricing: persisted immutably in `PriceSnapshot` (`tbl_price_snapshots`).
  - Handover KYC gate: Driving License verification (`IdentityDocument`) gates `confirmed -> active` transition, not `pending` booking creation.
  - Audit FK Hazard (`PR-SEC-001-C01`): `tbl_audit_logs.actor_id` has FK to `tbl_admin_users(id) ON DELETE SET NULL`; non-admin actors must pass `actor_id: null` and store customer ID in `after_state`/`metadata` unless schema is migrated.

---

## 4. Authentication & RBAC Architecture (`src/server/auth/`)

- **Customer Auth (`customer.ts`):** HTTP-only cookie (`primerides_customer_token`) on web; short-lived JWT + rotating hashed refresh token (`tokens.ts`) via `Authorization: Bearer <token>` on mobile; Argon2id hashing.
- **Admin RBAC (`src/server/auth/rbac.ts:5-19`):** Currently defines **13 permission keys** in `ADMIN_PERMISSIONS`:
  - `FLEET_MANAGE` (`"fleet.manage"`)
  - `BOOKINGS_MANAGE` (`"bookings.manage"`)
  - `BOOKINGS_VIEW` (`"bookings.view"`)
  - `DOCUMENTS_MANAGE` (`"documents.manage"`)
  - `LEADS_MANAGE` (`"leads.manage"`)
  - `CONTENT_MANAGE` (`"content.manage"`)
  - `PRICING_MANAGE` (`"pricing.manage"`)
  - `ADMINS_MANAGE` (`"admins.manage"`)
  - `CUSTOMERS_VIEW` (`"customers.view"`)
  - `PAYMENTS_VIEW` (`"payments.view"`)
  - `PAYMENTS_MANAGE` (`"payments.manage"`)
  - `COUPONS_VIEW` (`"coupons.view"`)
  - `COUPONS_MANAGE` (`"coupons.manage"`)
- **Pending RBAC Additions (`OPEN_OWNER_DECISION`):** Dedicated payout initiation/approval (`Q8`) and reconciliation investigation/approval/clearance (`Q5`) permission identifiers are not yet finalized or approved in `rbac.ts`. `PAYMENTS_MANAGE` must NOT implicitly authorize offline payout initiation or approval.

---

## 5. Surface & API Route Inventory (`src/app/` & `apps/mobile/app/`)

- **Public Web Routes:** `/`, `/about`, `/cars`, `/cars/[slug]`, `/locations`, `/contact`, `/faq`, `/blogs`, `/blogs/[slug]`, `/privacy`, `/terms`.
- **Customer Web Portal (`/account/*`):** `/account`, `/account/bookings`, `/account/bookings/[id]/invoice`, `/account/documents`, `/account/payments`, `/account/profile`, `/account/login`, `/account/register`, `/account/forgot-password`, `/account/reset-password`.
- **Admin Dashboard (`/admin/*`):** `/admin`, `/admin/login`, `/admin/accounts`, `/admin/audit`, `/admin/bookings`, `/admin/cars`, `/admin/coupons`, `/admin/customers`, `/admin/documents`, `/admin/leads`, `/admin/locations`, `/admin/notifications`, `/admin/settings`, `/admin/staff`, `/admin/testimonials`, `/admin/cms/{about,blogs,contact,faqs,fleet,footer,header,homepage,locations,policies,seo,testimonials,website}` (+ `/admin/cms`), `/admin/api/auth/logout`.
- **Versioned API Routes (`/api/v1/*`):**
  - Auth & Profile: `/api/v1/auth/{login,register,logout,refresh,me,delete-account}`, `/api/v1/customer/{device,documents,payments}`, `/api/v1/documents/[id]/file`.
  - Fleet & Booking: `/api/v1/cars`, `/api/v1/cars/[slug]`, `/api/v1/locations`, `/api/v1/coupons/validate`, `/api/v1/bookings`, `/api/v1/bookings/[id]`, `/api/v1/bookings/[id]/extend`, `/api/v1/bookings/[id]/invoice`.
  - Payments & Cron: `/api/v1/payments/{create-order,verify,webhook}`, `/api/v1/cron/expire-pending`.
  - Public CMS/Leads: `/api/v1/contact`, `/api/v1/cms/{blogs,faqs,header,settings,testimonials}`.
  - Admin APIs: `/api/v1/admin/{audit,blogs,bookings,cars,coupons,customers,documents,faqs,header,leads,locations,notifications,payments,seo,settings,staff,testimonials,upload}`, `/api/v1/admin/bookings/[id]/{refund,status}`, `/api/v1/admin/cars/[id]`, `/api/v1/admin/documents/[id]/{approve,reject}`, `/api/v1/admin/locations/[id]`, `/api/v1/admin/testimonials/[id]`, `/api/v1/admin/payments/{manual,[id]/verify}`, `/api/v1/admin/dashboard/revenue`, `/api/v1/admin/cms/{about,contact,fleet,footer,homepage,policies,website}`.
- **Mobile Screens (`apps/mobile/app/`):** `_layout.tsx`, `modal.tsx`, `+html.tsx`, `+not-found.tsx`, `(tabs)/{_layout,index,bookings,profile}.tsx`, `car/[slug].tsx`, `account/{login,register,documents,payments}.tsx`.
- **Source Inspection Baseline (`G-03`):** Original 338 scoped workspace files classified as `334 FULL` + `4 BINARY_ASSET` (`0 PARTIAL`, `0 NOT INSPECTED`). Runtime DB locking, live Razorpay webhooks, and PM2/Nginx multi-worker behavior remain `RUNTIME NOT VERIFIED`.
