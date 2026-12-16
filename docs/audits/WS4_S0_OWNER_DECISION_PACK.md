# PrimeRides — WS4 S0 Owner Decision Pack (Phase 2F)

**Date:** 2026‑12‑12 · **Mode:** Read-only inspection + recommendations. **Nothing in this pack is approved until the owner signs the exact statements in §7 of each decision.** Existing approved decisions are labeled **[APPROVED]**, my recommendations **[RECOMMENDED — NOT APPROVED]**, open questions **[OPEN]**.
**Gate:** No WS4 code slice (S1+) may start until Decisions 1–4 are signed (Decisions 5–7 may be signed as a bundle). Release remains `BLOCK RELEASE`.

**Summary of recommendations (details + evidence per decision below):**

| # | Decision | Recommendation | New constant? |
|---|---|---|---|
| 1 | Audit API permission | **A:** dedicated `audit.view`, superadmin retains (existing bypass) | Yes — only new key in WS4 |
| 2 | Upload API permission | **A:** server-side folder→permission mapping (`cars`→`fleet.manage`; `blogs/cms/banners/logo/hero/categories`→`content.manage`; unknown→400) | No |
| 3 | Q19 transition matrix | Approve §3 table (incl. PROPOSED cells) verbatim | n/a |
| 4 | Admin override | Superadmin-only, never from terminal states, never skip KYC/payment, reason+AuditLog mandatory, denied attempts logged | No |
| 5 | Logout hardening | POST-only admin logout + server-side session revocation (mirror customer logout); keep existing resolver `is_active` check | No |
| 6 | Staff permission whitelist | Reject unknown permission strings with 400 (don't filter silently) | No |
| 7 | Admin login `is_active` | Add `is_active: true` to login query (resolver already enforces it — this fixes issuance consistency) | No |

---

## Decision 1 — Audit API permission (`GET /api/v1/admin/audit`)

**1. Current evidence.** Route authenticates (`getCurrentAdmin()` `audit/route.ts:14`) but never authorizes — it imports `hasAdminPermission, ADMIN_PERMISSIONS` (`:3`) and never calls them. Existing constants (`rbac.ts:5‑19`): `fleet.manage`, `bookings.manage`, `bookings.view`, `documents.manage`, `leads.manage`, `content.manage`, `pricing.manage`, `admins.manage`, `customers.view`, `payments.view`, `payments.manage`, `coupons.view`, `coupons.manage`. Existing pattern (e.g. `cars/route.ts:50‑51`): `hasAdminPermission` → `403 apiError`. `hasAdminPermission` grants **superadmin unconditionally** (`rbac.ts:109`), and `getCurrentAdmin` expands superadmin to all keys (`:188‑190`).

**2. Exact unresolved question.** Which single permission (existing or new) gates audit-log reads, and is superadmin's existing bypass confirmed for this route?

**3. Options.**
- **A [RECOMMENDED] Dedicated `audit.view`** — least-privilege; audit logs contain actor/entity diffs for *all* domains (incl. payments), so no existing operational key is a safe fit. Grantable to a future compliance/security staff profile without granting staff-management rights.
- B Reuse `admins.manage` — zero new constants, but anyone who can manage staff accounts can also read the full security trail (broader than needed; conflates two duties).
- C Reuse `payments.view` — rejected: audit covers fleet/bookings/documents, not only finance.

**4. Consequences.** A: one new constant + `ALL_PERMISSIONS` row (WS4‑S1); existing staff rows unchanged (additive JSON, no migration); superadmin unaffected. B: no constant change, but permanent over-grant. Roles today are only `superadmin|manager|staff` strings — the key is granted per-admin via `permissions[]`, not by role name.

**5. Recommended option.** A. Superadmin retains access via the existing bypass — **[strongly recommended to confirm explicitly]**, since removing it would deviate from every other route.

**6. Approval statement (owner to sign verbatim):**
> "I approve adding a dedicated `audit.view` permission gating `GET /api/v1/admin/audit`, grantable per-admin, with Superadmin retaining access via the existing `hasAdminPermission` bypass. No other route changes under this decision."

**7. Tests needed.** WS4‑S2 matrix: no-token→401, customer-token→401, staff-without-key→403, staff-with-`audit.view`→200, superadmin→200 (mocked Prisma).

## Decision 2 — Upload API permission (`POST /api/v1/admin/upload`)

**1. Current evidence.** Authenticated-only (`upload/route.ts:12‑15`); no permission import at all. Client-supplied `folder` (sanitized against traversal `:48`, default `cars`); 8MB cap; magic-byte validation (:39‑45). **Actual use cases (callers):** `cars` — fleet images (`FleetManager.tsx:1091` via `AdminImageUpload`); `blogs` — blog covers (`CmsManager.tsx:1246`); `banners`, `logo` — CMS header (`cms/header/page.tsx:77,142`); `hero` — CMS homepage (`cms/homepage/page.tsx:121`); component also declares `cms|categories` folder types (`AdminImageUpload.tsx:20`). So one endpoint serves **two distinct trust domains**: fleet operations vs CMS content. Read access is already separate: uploads are *public* static files (`/uploads/…`), while private KYC files use signed expiring tokens (`storage/index.ts:165‑185`, `documents/[id]/file`) — upload permission must never imply document-read rights, and vice versa.

**2. Exact unresolved question.** Approve a server-side folder→permission mapping, or a single permission for all folders?

**3. Options.**
- **A [RECOMMENDED] Per-folder mapping, enforced server-side:** `cars`→`fleet.manage`; `blogs|cms|banners|logo|hero|categories`→`content.manage`; any other folder→400. Folder stays client-sent for *routing*, but the permission is decided by the server-side allowlist (client cannot claim `cars` while holding only `content.manage` unless granted fleet rights).
- B Single `content.manage` for all — fleet-only staff would need content rights to upload car photos (over-grant) or fleet uploads break.
- C New single `media.upload` key — simpler, but coarser than A with no security gain.

**4. Consequences.** A: no new constants; fleet and content teams keep today's effective access split; unknown-folder uploads (currently accepted into arbitrary sanitized dirs) start failing 400 — verify no production caller uses an unlisted folder before enabling (staging check in S2 acceptance). B/C: simpler code, broader grants.

**5. Recommended option.** A. Keep read paths unchanged (public marketing media public; KYC documents signed-token only).

**6. Approval statement:**
> "I approve server-side folder-to-permission mapping on `POST /api/v1/admin/upload`: `cars` requires `fleet.manage`; `blogs`, `cms`, `banners`, `logo`, `hero`, `categories` require `content.manage`; unknown folders are rejected with 400. Upload authorization does not grant access to private KYC documents, which remain signed-token only."

**7. Tests needed.** Per folder × {fleet-only, content-only, neither, superadmin} matrix; unknown folder→400; traversal attempt (`../`)→400/no write outside `public/uploads`; valid image magic-bytes still required (existing :39 check re-verified).

## Decision 3 — Q19 booking status transition authorization (formal matrix)

**1. Current evidence.** Approved **[APPROVED, do not reopen]:** transitions require valid Payment + KYC + availability checks + **≥10-character audit reason**; terminal immutability; handover KYC gate (verified DL) applies to `confirmed→active` only, not booking creation (`OWNER_DECISIONS Q19`). Helper matrix exists (`src/shared/domain/transitions.ts:23‑39`): pending→{confirmed,cancelled,expired}; confirmed→{active,cancelled}; active→{completed,cancelled}; completed/cancelled/expired→{}. **Current route reality** (`status/route.ts`, fresh): BOOKINGS_MANAGE gate (:50); handover branch re-checks DL inside the tx callback (:174‑182) but **skips when `customer_id` is null**, allows `pending→active` and `expired→active` (only active/cancelled/completed origins blocked :159‑170), conditional `updateMany` claim (:326‑338), odometer required (:97‑110); **generic branch (:375‑428) writes ANY target status with canned default reasons** (`:347,388,409`) — no ≥10-char enforcement anywhere. History + AuditLog are written in both branches (:340‑369, :402‑426).

**2. Exact unresolved questions.** (i) Adopt the helper matrix verbatim as the server rule? (ii) `pending→expired`: system-only or admin-allowed? (iii) Walk-in direct `pending→active`: ever allowed, and under what preconditions? (iv) `active→cancelled` (emergency): superadmin-only? (v) End odometer/fuel required at completion (implementation of the approved closeout fields)?

**3. Proposed matrix for approval** — cells marked **[P]** are recommendations needing sign-off; unmarked cells restate [APPROVED] rules/helper matrix:

| From → To | Allowed actor / permission | Reason ≥10 | KYC / payment prerequisites | Tx & locking | Override | Reject otherwise |
|---|---|---|---|---|---|---|
| pending → confirmed | Admin `bookings.manage` | Yes **[P]** (apply Q19 uniformly) | None (DL gate is at handover) | `FOR UPDATE` fail-closed + conditional update | Per §4 (superadmin, non-terminal only) | 400 |
| pending → cancelled | Admin `bookings.manage` | Yes | None; payment consequence handled by WS2 flow (WS4 does not alter refund logic) | Lock + conditional update | Per §4 | 400 |
| pending → expired | **System cron only** (`cron/expire-pending`) **[P]** | System reason recorded | TTL rule per Q17 (10–180m) | Cleanup job locks (WS5) | **Never** by admin API **[P]** | 400 for admin calls |
| pending → active | **Reject** (must pass through confirmed) **[P]** — walk-in exception **[OPEN Q(iii)]** | — | — | — | Only if Q(iii) approved with preconditions | 400 |
| pending → completed / pending | — | — | — | — | Never | 400 |
| confirmed → active (handover) | Admin `bookings.manage` | Yes | **DL verified, checked inside tx; `customer_id=null` → reject** unless Q(iii) walk-in rule approved **[P]**; fully-paid **or** exact remaining collected in-tx (Q15 handover path); odometer>0 + fuel required (existing :97‑110) | Fail-closed `FOR UPDATE`, re-read payments in-tx, conditional `updateMany` (exists :326) | Never skip KYC/payment (§4) | 400/409 |
| confirmed → cancelled | Admin `bookings.manage` | Yes | WS2 refund consequences | Lock + conditional | Per §4 | 400 |
| confirmed → pending, confirmed → expired | — | — | — | — | Never | 400 |
| active → completed | Admin `bookings.manage` | Yes | End odometer/fuel **[P Q(v)]**; deposit-return is Finance flow (D06), not this transition | Lock + conditional | Per §4 | 400 |
| active → cancelled (emergency) | **Superadmin only** **[P]** | Yes + case note | WS2/WS3 payment consequences mandatory | Lock + conditional | n/a (is the override) | 403 non-superadmin |
| active → pending / confirmed | — | — | — | — | **Never** | 400 |
| completed → * | — | — | — | — | **Never (terminal)** | 400 |
| cancelled → * | — | — | — | — | **Never (terminal)** — D02: no reactivation even on late capture **[APPROVED]** | 400 |
| expired → * (incl. →active) | — | — | — | — | **Never (terminal)** **[P]** (closes current gap) | 400 |
| same → same | — | — | — | — | No-op reject 409 (exists for active :159) **[P]** | 409 |

**4. Consequences.** Adopting the matrix closes the generic-branch arbitrary-write hole (the single largest WS4 security fix) and forces WS5/WS2 coordination on cancellation side-effects and walk-in edges. Tightening `pending→active` may affect walk-in operations if any exist — hence Q(iii) is flagged for explicit owner input rather than assumed.

**5. Recommended option.** Approve the table with [P] cells; answer Q(iii) explicitly (recommended: **no** direct pending→active; walk-ins confirm first, then hand over, per Q15's controlled walk-in exception).

**6. Approval statement:**
> "I approve the Q19 transition matrix in Decision 3 of WS4_S0_OWNER_DECISION_PACK.md, including: admin manual `pending→expired` rejected (system-only), no `pending→active`, `expired→*` always rejected, `active→cancelled` superadmin-only, ≥10-character audit reason on every admin transition, and DL verification inside the transaction for every handover (walk-in exception: none / as stated here: ______)."

**7. Tests needed.** Exhaustive from×to unit matrix (36 pairs) against the codified rule; route negatives per row (403/400/409 + zero writes asserted); reason-length boundary (9 chars reject, 10 accept); KYC-null-customer handover reject; concurrent double-handover 409 (mocked claim count 0).

## Decision 4 — Admin override semantics (`canTransitionBooking` / status route)

**1. Current evidence.** Helper (`transitions.ts:23‑39`): `isAdminOverride=true` allows **everything** — including terminal→anything and backwards jumps; same-status always allowed; the helper itself checks no reason/audit (pure function). The route **does not call the helper**: today any holder of `bookings.manage` can set any status via the generic branch (:375) — i.e., a de-facto override held by every bookings manager, with canned reasons allowed. AuditLog + status-history rows *are* written (:340‑369/:402‑426) with before/after status.

**2. Exact unresolved questions.** Who may override which transitions? May superadmin override prohibited transitions? Are reason/audit mandatory for overrides? Which transitions are never overridable?

**3. Options.**
- **A [RECOMMENDED] Narrow superadmin override:** role `superadmin` only (server-side role check, never a client flag), only **non-terminal origins** and **never backwards** (active→pending/confirmed permanently rejected), never skips KYC (→active) or payment (handover), never resurrects cancelled (D02) or completed/expired bookings. Mandatory: reason ≥10 chars, AuditLog before/after + `override:true` marker, status-history reason = supplied reason verbatim. Rejected override attempts are also AuditLog-written (`action: BOOKING_TRANSITION_REJECTED`) for security monitoring.
- B No override at all (matrix is absolute) — simplest, safest, but a fat-fingered `cancelled` can never be corrected even by the owner-team superadmin; operational recovery = DB surgery (worse).
- C Permission-scoped override (`bookings.manage` + flag) — rejected: reproduces today's escalation surface.

**4. Consequences.** A keeps a governed escape hatch for genuine operational errors while removing the current everyone-can-do-anything hole. Privilege-escalation analysis: today the risky actor is *any* bookings manager; under A it narrows to *superadmin only*, is fully attributed, and cannot cross terminal boundaries or bypass money/KYC gates — the invariants that protect funds and legal handover compliance. Superadmin **cannot** override: completed/cancelled/expired origins, backwards transitions, KYC/payment prerequisites.

**5. Recommended option.** A verbatim.

**6. Approval statement:**
> "I approve override semantics: only a Superadmin may override the Q19 matrix; overrides are server-side role-checked, require a ≥10-character reason, are recorded in AuditLog with before/after state and an override marker, and rejected override attempts are audit-logged. No override may originate from completed/cancelled/expired, move backwards to pending/confirmed, skip Driving-License verification, or skip handover payment requirements."

**7. Tests needed.** Role matrix (manager/staff/superadmin × {legal, illegal-nonterminal, terminal-origin, backwards, KYC-skip} transitions); assert AuditLog + history rows on allowed overrides and on rejections; assert client-supplied override flag from non-superadmin is ignored/rejected.

## Decision 5 — Logout hardening & session invalidation

**1. Current evidence.** *Customer* logout (`auth/logout/route.ts`): POST; revokes session row by `sessionId` and by refresh-token hash; clears both cookies — strong. *Admin* logout (`/admin/api/auth/logout`): **deletes the cookie only, no server-side revocation**; accepts **GET as well as POST**. Access tokens are stateless (signature+exp only, `jwt.ts:86‑106`; 15-min default :65) — `verifyAccessToken` does no DB/session lookup, so a copied admin JWT remains valid until expiry after cookie deletion. Mitigations already in place: refresh rotation checks `is_revoked` (`tokens.ts:54‑66`); `getCurrentAdmin` rejects `deleted_at` (:173) and **inactive** admins (:185) on every resolution — so deactivated/deleted admins lose API/page access immediately despite stateless tokens. Middleware alone (JWT+type, no DB) would still render the admin shell until a resolver-backed page/API runs.

**2. Exact unresolved question.** Approve the minimal admin-logout fix below, and confirm mobile Bearer flows are unaffected (mobile uses the customer logout route, not admin)?

**3. Options.**
- **A [RECOMMENDED] Smallest secure change:** admin logout becomes **POST-only**; when the admin access token carries a `sessionId`, revoke that session row (mirror customer logout); always clear the cookie. No token-format change, no denylist.
- B Cookie-delete only (status quo) — rejected: stolen-token window = remaining token life; GET logout is CSRF-able (forced-logout nuisance + redirect).
- C Full server-side session enforcement on every request (DB lookup in middleware) — strongest, but new latency/davailability coupling; unjustified while resolver checks exist.

**4. Consequences.** A compatibility notes: any UI element linking to GET logout must become a POST form/button (S7 verifies callers); Bearer-token admin API clients (none known — admin is cookie-based) unaffected since revocation is keyed to the presented token's session. Inactive/deleted expectation remains: already denied at resolver **[verified]**; Decision 7 fixes issuance consistency.

**5. Recommended option.** A.

**6. Approval statement:**
> "I approve: admin logout is POST-only and revokes the presented session server-side when a sessionId is present, always clearing the admin cookie. GET logout is removed. Customer logout behavior is unchanged."

**7. Tests needed.** POST logout revokes (mocked session update asserted) + cookie cleared; GET→405; post-logout token replay: refresh path rejected (revoked), access token rejected at resolver when session revoked **or** documented ≤15-min residual risk if stateless access path is retained — S7 must record which behavior shipped; mobile logout regression (Bearer) unchanged.

## Decision 6 — Staff creation permission whitelist (additional finding, WS4‑S1)

**1. Evidence.** `staff/route.ts:94` stores `permissions` array verbatim; `:103` guards only `role`. Any caller with `ADMINS_MANAGE` can mint staff carrying arbitrary strings (future keys included) — silent privilege drift.
**2. Question.** Reject unknown keys (400) or silently filter them?
**3/5. Recommended: reject 400** — filtering hides client/config bugs and future-key typos; rejection is auditable. Whitelist = `ALL_PERMISSIONS` keys after S1.
**6. Approval statement:**
> "I approve rejecting staff create/update requests containing any permission key not in the approved `ALL_PERMISSIONS` list with HTTP 400 and no persistence."
**7. Tests.** Mixed valid/invalid array→400 nothing persisted; valid array→created; superadmin role rule unchanged.

## Decision 7 — Admin login `is_active` check (additional finding, WS4‑S7)

**1. Evidence (corrected).** Login query (`admin-auth.ts:18‑21`) filters `deleted_at: null` only — **but** `getCurrentAdmin` already returns null for inactive admins (`rbac.ts:185`), so inactive admins cannot actually operate; they merely receive a token at login that then fails everywhere (inconsistent issuance, confusing UX, audit noise).
**2. Question.** Add `is_active: true` at login for issuance consistency?
**3/5. Recommended: yes** — smallest change, one line, defense-in-depth; resolver check stays as the authoritative gate. S7 also verifies the token-refresh path resolves through `getCurrentAdmin` (so a just-deactivated admin cannot refresh) **[OPEN verification item]**.
**6. Approval statement:**
> "I approve requiring `is_active = true` in the admin login query, in addition to the existing resolver-level check."
**7. Tests.** Inactive admin login→generic failure, no cookie set; active login unchanged; deactivated-mid-session→next API call 401 (resolver).

---
*End of decision pack. On signed approval of Decisions 1–4 (+5–7 bundled), WS4 implementation may proceed S1→S7 per PHASE_2E report. Release remains `BLOCK RELEASE`.*

---

## Owner approval recorded — 2026‑12‑12 (appended; pack content above preserved verbatim)

The project owner approved all seven recommendations exactly and unamended on 2026‑12‑12. Record location: [`docs/ai/OWNER_DECISIONS.md` §3 addendum](../ai/OWNER_DECISIONS.md) (persisted `OWNER_APPROVED_ON_DISK` via addendum) and [`docs/ai/DECISION_LOG.md`](../ai/DECISION_LOG.md) appended row dated 2026‑12‑12. Status: **S0 recorded · S1 authorized, not yet implemented · S2 onward not started.** Release remains `BLOCK RELEASE`.
