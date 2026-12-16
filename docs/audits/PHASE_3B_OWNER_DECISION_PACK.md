# PrimeRides — Phase 3B Consolidated Owner Decision Pack

**Date:** 2026‑12‑12 · **Mode:** Documentation only. **No decision below is approved by association with this pack** — each requires the owner's explicit signed statement (§"Approval statement"). Release remains `BLOCK RELEASE`.
**Sources:** `docs/audits/PHASE_3_CONSOLIDATED_RELEASE_READINESS.md`, `docs/ai/OWNER_DECISIONS.md` (§§1–3 incl. WS4 addendum), `docs/ai/REMEDIATION_PLAN.md`, `docs/ai/FINDINGS_REGISTER.md`, `docs/ai/ACCEPTANCE_EVIDENCE.md`, current source (fresh greps 2026‑12‑12).
**Provenance key:** `OWNER_APPROVED_ON_DISK` · `OWNER_APPROVED_IN_CONVERSATION_NOT_YET_PERSISTED` · `PROPOSED_NOT_APPROVED` · `OPEN_OWNER_DECISION` · `HISTORICAL_SUPERSEDED` (per `OWNER_DECISIONS.md` §2 exactly).

---

## GROUP A — Payment & Finance

### Decision 1 — Q5/Q8: Reconciliation & payout permission constants
- **Provenance:** Policy direction `OWNER_APPROVED_ON_DISK` (`Q5` custom role-based reconciliation perms; `Q8` separate payout init/approve, Superadmin approval, no self-approval — `OWNER_DECISIONS` Q5/Q8 rows; conversation clarifications in §3 context). **Exact key constants: `OPEN_OWNER_DECISION`.**
- **Current implementation:** `rbac.ts` has 14 keys incl. `payments.manage` — **no** payout/reconciliation keys (grep: none). `PAYMENTS_MANAGE` correctly does not grant payout authority by policy, but nothing enforces a finer split because the finer keys don't exist.
- **Evidence:** `OWNER_DECISIONS` Q5 (split VIEW/INVESTIGATE/APPROVE/RESOLVE proposed, exact keys open), Q8 (historical `PAYOUTS_MANAGE` string explicitly **unapproved**); gate G‑12.
- **Exact question:** Approve the final `rbac.ts` constants + role matrix for (a) reconciliation view/investigate/approve/resolve, (b) payout initiation, (c) payout approval — names, Superadmin-only approval, delegation bounds?
- **Options:** A) Approve proposed split names (e.g. `reconciliation.view/investigate/approve/resolve`, `payouts.initiate`, `payouts.approve`) — *names are proposals until signed*. B) Single `payouts.manage` + Superadmin-approval enforced by role check only — simpler, coarser. C) Defer constants; WS3 blocks.
- **Consequences:** A gives least-privilege + clean audit attribution; B risks init/approve conflation on one key (mitigated by role checks + SoD tests); C blocks WS3.
- **Recommended:** A (with B's role checks regardless).
- **Approval statement:** *"I approve the Q5/Q8 permission constants and role matrix as listed in Decision 1 of PHASE_3B_OWNER_DECISION_PACK.md, including Superadmin-only payout approval, zero self-approval, and PAYMENTS_MANAGE granting neither payout initiation nor approval."*
- **Affected:** WS3 (blocks), WS2 (refund initiation interplay), WS4 (constants pattern). **Dependencies:** none upstream. **Acceptance:** G‑12; negative tests Staff‑A/B/C pattern (`ACCEPTANCE_EVIDENCE` AT‑Q8‑01) green in WS3 test phase.

### Decision 2 — Q6 Option 6A & GAP‑QA‑06
- **Provenance:** 6 evidence categories `OWNER_APPROVED_ON_DISK` (locked, do not reopen). **Option 6A financial-balance precondition: `PROPOSED_NOT_APPROVED`** — active P1 blocker `GAP-QA-06`.
- **Current implementation:** No reconciliation-clearance flow exists yet (WS3 unimplemented); nothing to inspect in code.
- **Exact question:** Before `requiresReconciliation` can be cleared, must ledger balance be resolved (or an approved exception type recorded), or do the 6 documentary categories alone suffice?
- **Options:** A) 6A enforced: balance resolved **or** enumerated exception type + Finance approval. B) 6 categories alone; balance tracked separately. C) Hybrid: 6 categories + balance check only above a threshold (threshold itself needs a number).
- **Consequences:** A closes the "cleared but money missing" hole; hardest operationally. B fastest, weakest financial assurance. C middle path, new threshold question.
- **Recommended:** A (safety-first for money movement; exception types enumerated in WS3 spec).
- **Approval statement:** *"I approve Q6 Option 6A: clearing requiresReconciliation requires underlying excess/shortfall resolution or an approved, enumerated accounting exception with Finance approval, in addition to the 6 mandatory evidence categories."* (or the B/C variant wording)
- **Affected:** WS3 (blocks), WS2 (refund completion). **Dependencies:** Decision 1 keys. **Acceptance:** G‑14; AT tests prove clearance rejected while unresolved-without-exception.

### Decision 3 — Q9: Threshold formula & anti-splitting
- **Provenance:** `OWNER_APPROVED_IN_CONVERSATION_NOT_YET_PERSISTED` — cumulative customer refunds **> ₹50,000** need a distinct 2nd Finance/Accounts approver; exactly ₹50,000 exempt. **OPEN:** whether pending/reserved amounts count toward the cumulative total.
- **Current implementation:** No threshold logic in code (grep `50000` in payment/booking: none); no payout flow exists to enforce in.
- **Exact question:** Cumulative over what population/window, counting which states (settled-only vs +pending/reserved), and how are split requests prevented (reservation at initiation)?
- **Options:** A) Settled-only cumulative per customer (all bookings), reservation of in-flight amounts at initiation to block splitting. B) Settled + pending/reserved counted (conservative; may double-trigger). C) Per-booking threshold — rejected: trivially split across bookings.
- **Consequences:** A: precise, needs reservation accounting (WS2 buckets). B: safer vs splitting, more false second-approvals. C: unsafe.
- **Recommended:** A.
- **Approval statement:** *"I approve Q9 as: cumulative settled refunds per customer > ₹50,000 require a distinct second Finance/Accounts approver (exactly ₹50,000 exempt); in-flight amounts are reserved at initiation against the threshold to prevent split-request evasion."*
- **Affected:** WS3 (blocks), WS2 (reservations). **Dependencies:** Decision 1, WS2 bucket model. **Acceptance:** AT‑Q9‑01 boundary tests (₹50,000 vs ₹50,001, split attempts) in WS3 phase.

### Decision 4 — Q8×Q9 combined approval (offline fallback > ₹50k)
- **Provenance:** Q8 (Superadmin payout approval) + Q9 (2nd Finance approver) independently **[APPROVED as above]**; **interaction: `OPEN_OWNER_DECISION`**.
- **Current implementation:** None (no payout flow).
- **Exact question:** When a Q23 offline fallback exceeds ₹50,000, must both approvals occur (Superadmin + distinct Finance approver), can Superadmin satisfy both, and who initiates?
- **Options:** A) Both, distinct people, initiator≠approvers, Superadmin counts only as the Q8 approver. B) Superadmin approval subsumes Q9. C) Finance 2nd approver suffices, Superadmin notified only.
- **Consequences:** A strongest SoD, slowest. B/C weaken one control silently.
- **Recommended:** A.
- **Approval statement:** *"I approve: Q23 offline payouts > ₹50,000 require both Superadmin payout approval (Q8) and a distinct second Finance/Accounts approver (Q9); the initiator may be neither approver, and no single person may satisfy both roles."*
- **Affected:** WS3 (blocks). **Dependencies:** Decisions 1, 3. **Acceptance:** combined-approval test matrix in WS3.

### Decision 5 — Q20: Remaining payment-policy question (mobile checkout method)
- **Provenance:** Direction (real Razorpay WebView/SDK, backend authoritative, post-trip settlement flow) `OWNER_APPROVED_IN_CONVERSATION_NOT_YET_PERSISTED`; **method pick `OPEN_OWNER_DECISION`**.
- **Current implementation:** Mobile has **no** real checkout (hardcoded VPA + broken `"gateway"` mode — Phase 2D MOB‑02/03, WS11).
- **Exact question:** WebView vs native Razorpay SDK for mobile checkout (and polling/resume spec owner)?
- **Options:** A) Native SDK (better UX/deep-link handling, more integration work). B) WebView (faster, shared web checkout, store-policy review needed). C) Defer mobile checkout; web-only payments meanwhile (mobile stays read/UPI-manual — poor UX, honestly scoped).
- **Consequences:** A/B unblock WS11 payments; C keeps mobile payments broken-by-design — must then be communicated in-app.
- **Recommended:** A, with B as fallback if EAS/store constraints emerge (technical spike in WS11 to confirm).
- **Approval statement:** *"I approve Q20 mobile checkout via: native Razorpay SDK (fallback: WebView), backend-authoritative order/verification, post-trip settlement as a separate flow per Q20."*
- **Affected:** WS11 (blocks its payment slice only), WS1 (contract parity). **Dependencies:** WS1 settlement parity. **Acceptance:** WS11 device checkout roundtrip on staging `rzp_test_`.

### Decision 6 — Q12: Wallet tax, expiry & accounting behavior
- **Provenance:** Wallet goodwill itself `OWNER_APPROVED_IN_CONVERSATION_NOT_YET_PERSISTED` (superseding 12B): credited to wallet, bill untouched, non-withdrawable, future-bookings only, wallet-funded cancel returns to wallet only. **Tax treatment + expiry duration: `OPEN_OWNER_DECISION`.**
- **Current implementation:** No wallet ledger/model (schema grep: only a `payment_method` comment); no wallet code paths.
- **Exact question:** (i) GST treatment when wallet credit is applied (discount vs payment tender?) — needs Finance/Legal input; (ii) expiry duration + per-credit vs account-level expiry; (iii) liability reporting bucket.
- **Options:** A) Wallet as tender (no GST re-computation at credit-application; GST on original bill) + fixed expiry (owner to state months) + separate liability ledger. B) Wallet as discount (GST adjusted) — different invoice implications. C) Defer wallet entirely (goodwill via manual routes) until Finance rules exist.
- **Consequences:** Tax choice changes invoice math (WS8) — wrong guess = compliance defect. Expiry too short = customer harm/complaints; none = perpetual liability.
- **Recommended:** A with a stated expiry, **after** written Finance confirmation on (i) — do not guess tax.
- **Approval statement:** *"I approve Q12 wallet as payment tender with GST treatment as confirmed by Finance (recorded here: ______), expiry of ______ months from credit, separate wallet ledger/liability, never withdrawable to bank."*
- **Affected:** WS2 (blocks wallet slice), WS8 (invoice), WS11 (display). **Dependencies:** Finance sign-off (Group D). **Acceptance:** wallet lifecycle tests + invoice-output tests in WS2/WS8 phases.

### Decision 7 — Q23: Manual Razorpay retries & offline fallback (schema)
- **Provenance:** Policy `OWNER_APPROVED_IN_CONVERSATION_NOT_YET_PERSISTED` — cancel & release immediately, record actual refunded only, max **2** manual retries (3rd rejected), offline fallback creates **pending Finance obligation only** (never auto-transfer; Superadmin completion + proof). **Obligation schema/lifecycle DDL: `PROPOSED_NOT_APPROVED`** (REMEDIATION §2 model).
- **Current implementation:** No retry cap in code (grep: none in refund paths); no obligation model; refund logic is WS2-owned unimplemented redesign.
- **Exact question:** Approve the §2 six-bucket model + stable-obligation-identity lifecycle (one liability identity across gateway→offline transition, reservation released exactly once on Superadmin completion) as the WS2/WS3 schema basis?
- **Options:** A) Approve REMEDIATION §2 model as-is for schema design. B) Per-attempt records (simpler schema, double-count risk the model exists to prevent). C) Defer Q23 fallback (failed refunds queue manually outside system — operational risk).
- **Consequences:** A is the only option preserving single-count liability; B reintroduces double-count bugs by design; C leaves money unrecovered invisibly.
- **Recommended:** A.
- **Approval statement:** *"I approve the Q23 obligation model in REMEDIATION_PLAN §2 (stable obligation identity, six reporting buckets, reservation released exactly once on verified Superadmin completion, max 2 manual Razorpay retries then pending Finance obligation) as the basis for WS2/WS3 schema design."*
- **Affected:** WS2+WS3 (blocks). **Dependencies:** Decisions 1–4. **Acceptance:** AT‑Q23‑01 lifecycle tests (retry cap, identity continuity, single release) in WS2/WS3.

Adjacent open item (not numbered in brief, blocks WS6 notification subset only): **Q2** — notification schema (table vs derived view) + DLT/Meta templates. Password-reset/XSS slices of WS6 are **not** blocked by it.

## GROUP B — Security & Infrastructure

### Decision 8 — Rate-limit storage strategy
- **Provenance:** `OPEN_OWNER_DECISION` (technical choice, owner ratification for infra cost). **Current:** in-process `Map` (`rateLimit.ts:15`, literal `TODO: Use Redis`), identity = first `x-forwarded-for` value or IP.
- **Question:** Redis (new infra dependency) vs MySQL-backed store vs stay in-process (single-instance only)?
- **Options:** A) Redis shared store (correct multi-worker; new service to operate/backup). B) MySQL table (no new infra; DB load + cleanup jobs). C) Keep in-process + document single-instance constraint (PM2 cluster mode prohibited until fixed).
- **Recommended:** A if ops capacity exists, else B; C only as interim with cluster mode explicitly forbidden.
- **Approval statement:** *"I approve rate-limit storage via: ______ (Redis / MySQL / interim in-process with single-instance constraint), owned by WS12."*
- **Affected:** WS12 (blocks its design), deployment topology (D). **Acceptance:** multi-worker limiting test (two processes share counters).

### Decision 9 — Trusted proxy & client-IP policy
- **Provenance:** `OPEN_OWNER_DECISION` (deployment policy). **Current:** session resolvers ignore forwarded headers (S5 ✓); rate limiter trusts first XFF value unconditionally — spoofable if Nginx doesn't overwrite it.
- **Question:** Confirm Nginx is the *only* ingress and it overwrites (not appends) `X-Forwarded-For`/sets `X-Real-IP` from the real peer; approve WS12 implementing proxy-trust exactly on that basis?
- **Options:** A) Trust XFF only from verified Nginx peer (strip at edge) — standard. B) Ignore XFF entirely, use socket peer (breaks behind proxy — all users share proxy IP). C) Trust as-is (current) — rejected.
- **Recommended:** A, verified during VPS discovery (E) before WS12 code.
- **Approval statement:** *"I approve: forwarded client-IP headers are trusted only because Nginx (sole ingress) overwrites them from the real peer; WS12 will enforce strip-and-set at the edge and verify in discovery."*
- **Affected:** WS12, G‑10. **Dependencies:** VPS discovery (§8 Phase 3). **Acceptance:** staged spoofed-XFF tests through real Nginx.

### Decision 10 — Stateless token revocation strategy
- **Provenance:** `OPEN_OWNER_DECISION` (architecture tradeoff). **Current:** web admin tokens are stateless 7-day (no sessionId — logout can't revoke copies); API tokens 15-min stateless; refresh-bound sessions revoke correctly (S7).
- **Question:** Accept residual stateless window, shorten web-admin token life + refresh rotation, or add server-side session checks per request?
- **Options:** A) Issue session-bound tokens at web login too (session row + revocation everywhere; clock/DB per request already done by resolvers) — strongest, moderate change. B) Shorten web-admin access life to 15m + refresh cookie rotation (mirrors mobile; more moving parts). C) Accept status quo documented (7-day copy risk).
- **Recommended:** A (resolvers already hit DB per request, so marginal cost is low; closes AUTH‑1 completely).
- **Approval statement:** *"I approve session-bound admin web tokens with server-side revocation on logout/deactivation (option A), replacing stateless 7-day tokens."* (or B/C variant)
- **Affected:** WS12/auth hardening (or WS4-follow-up), mobile unaffected. **Acceptance:** copied-token-after-logout rejected test (staged).

### Decision 11 — CSRF protection policy
- **Provenance:** `OPEN_OWNER_DECISION` (policy). **Current:** no CSRF tokens/Origin checks anywhere (grep: none); cookies `SameSite=Lax` (admin+customer logins); Bearer APIs immune by construction.
- **Question:** Is SameSite=Lax sufficient, or require Origin/Referer validation (or tokens) on cookie-authenticated mutations?
- **Options:** A) Origin-check middleware for cookie-auth mutations (cheap, covers modern browsers; non-browser clients unaffected — they use Bearer). B) Synchronizer tokens (strongest, broad churn). C) Lax-only (status quo; residual: top-level POST navigations from compromised referrers are Lax-blocked, but same-site subdomain XSS escalates).
- **Recommended:** A.
- **Approval statement:** *"I approve Origin-header validation on cookie-authenticated mutating endpoints (absent Origin → allow for non-browser/Bearer; present-and-mismatched → 403), as WS12 hardening."*
- **Affected:** WS12; all cookie-mutating routes (test matrix in WS12). **Acceptance:** forged cross-origin POST tests.

### Decision 12 — Real MySQL concurrency acceptance criteria
- **Provenance:** Technical QA decision (owner ratifies gate). **Current:** 0 `[MYSQL-CONC]` tests; criteria pre-written in `ACCEPTANCE_EVIDENCE G‑07/G‑08`.
- **Question:** Ratify G‑07/G‑08 binary criteria (dual-connection barrier suites, 0 fail/skip/deadlock, invoice-sequence + non-payment paths audited) as the acceptance bar for WS1/WS5 lock claims?
- **Options:** A) Ratify as written. B) Weaken (accept mocked + single-connection sequential) — rejected: mocked tests cannot prove InnoDB behavior (standing honesty rule).
- **Recommended:** A.
- **Approval statement:** *"I ratify ACCEPTANCE_EVIDENCE G‑07/G‑08 binary criteria as the acceptance bar for [MYSQL-CONC] before WS1/WS5 lock claims are accepted."*
- **Affected:** WS1, WS5 (entry criteria), G‑04. **Acceptance:** the suites themselves, run on isolated MySQL (never prod).

## GROUP C — Design & Product

### Decision 13 — Public gold vs admin indigo tokens
- **Provenance:** `OPEN_OWNER_DECISION` (recorded Phase 2C in `PRODUCT_SCOPE §F` + `DESIGN_TOKENS` note). **Current:** dual token sets documented; code predominantly hardcodes gold even admin-side (Phase 2D counts); Tailwind v4 `@theme` gold + Nexlink `:root` vars coexist in one 2,627-line `globals.css`.
- **Question:** Ratify intentional dual-domain (gold public / indigo ops) **or** unify admin onto gold tokens?
- **Options:** A) Ratify dual-domain; fix code drift toward documented tokens per surface (WS8/WS9 work, no visual redesign). B) Unify onto gold everywhere (admin restyle — larger visual change, homepage-lock adjacent for admin only). C) Unify onto indigo (public rebrand — conflicts homepage lock).
- **Recommended:** A (matches shipped admin theme intent; smallest safe step).
- **Approval statement:** *"I approve the dual-domain token strategy: public gold luxury theme and admin/account Nexlink indigo theme are both canonical for their surfaces; code drift toward hardcoded hex will be corrected per-surface under WS8/WS9 without changing the palettes."*
- **Affected:** WS8, WS9 (non-blocking for their data fixes). **Acceptance:** token-usage audit (hex counts) trending to token references; visual regression screenshots unchanged in palette.

### Decision 14 — Responsive viewport acceptance matrix
- **Provenance:** `OPEN_OWNER_DECISION` (proposed standard since Phase 2C). **Current:** no browser evidence exists at any width; `test:layout` static matcher recorded 13/28 FAIL.
- **Question:** Ratify 360/390/768/1024/1280/1536 as the acceptance matrix + per-viewport criteria in `PRODUCT_SCOPE §F` (no body-x-scroll, contained table scroll, reachable sidebar, operable dialogs/forms, ≥44px targets proposed)?
- **Options:** A) Ratify as proposed. B) Ratify matrix, adjust criteria (state changes). C) Defer responsive acceptance to post-staging (ship with known-untested responsive debt — must be explicit).
- **Recommended:** A (criteria already written; only sign-off missing).
- **Approval statement:** *"I ratify the 360/390/768/1024/1280/1536 viewport acceptance matrix and PRODUCT_SCOPE §F criteria as the responsive acceptance standard for all existing pages/portals."*
- **Affected:** WS9 (public), WS8 (admin), WS1 (account), WS11 (device). **Acceptance:** Playwright suite per §12C of Phase 3 report.

### Decision 15 — Customer-portal & mobile acceptance criteria
- **Provenance:** `OPEN_OWNER_DECISION` (acceptance definition). **Current:** portal isolation sampled-sound (Phase 2D); invoice phone/email-match weakness open (CUS‑02); mobile payment flows broken-by-design pending Decision 5.
- **Question:** Ratify acceptance bars: (a) portal — ID-only ownership everywhere (remove phone/email fallback), (b) mobile — Decision 5 method shipped + device matrix (small/large phone, tablet) + no hardcoded VPA/domain.
- **Options:** A) Ratify both bars as WS1/WS8 (portal) and WS11 (mobile) exit criteria. B) Accept phone/email ownership fallback permanently (documented risk). C) Defer mobile payments (see Decision 5C).
- **Recommended:** A for portal (ID-only); mobile per Decision 5 outcome.
- **Approval statement:** *"I approve: invoice/document ownership is customer-ID-only (phone/email fallback removed in WS1/WS8), and mobile acceptance requires the Decision 5 checkout method working on a real device matrix with no hardcoded payment identities."*
- **Affected:** WS1, WS8, WS11. **Acceptance:** cross-customer access tests (staged), device run logs.

## GROUP D — Legal & Compliance

### Decision 16 — WS10 legal dependencies (exact sign-offs required)
- **Provenance:** `OPEN_OWNER_DECISION` + legal review required. **Current implementation:** placeholder GSTIN `07AABCP1234F1Z5` in 6 places (settings data/types, invoice PDF fallback, booking pricing, settings page); `/terms` + `persistedPolicies.json` carry unverified deposit/cancellation copy (`NEW-G03-09F`); Q11 `<12h` formula unapproved (Legal hold).
- **Exactly what requires legal review & approval (no conclusions invented here):**
  1. Cancellation/refund formula incl. **<12h tier** (Q11) — Legal + Business sign-off recorded in `docs/ai/`.
  2. Security-deposit tiers, forfeiture conditions, and return SLA (`D06` mechanics exist; amounts/SLA are business/legal).
  3. Corporate legal identity + **real GSTIN** replacing placeholder everywhere (incl. invoice PDF).
  4. `/terms`, `/privacy`, `persistedPolicies.json` copy accuracy (remove/verify "Zero Security Deposit"/"Unlimited KMs" claims).
  5. Wallet tax treatment input to Decision 6 (Finance/Legal) + expiry consumer terms.
  6. Account-deletion data-retention rule (`NEW-G03-05`, blocks WS5 slice): what happens to bookings/documents/deposits on delete — Legal/DP input.
- **Options:** A) Commission legal review now (unblocks WS10 + Decision 6 tax input). B) Ship staging with placeholder legal copy behind auth (staging-only, never prod) — accepted staging risk, prod still blocked.
- **Recommended:** A in parallel with technical tracks; B only for isolated staging.
- **Approval statement:** *"Items 1–6 above are assigned for legal review; WS10 implementation begins only on recorded Legal sign-off for each item (staging with placeholders is approved/not approved: ______)."*
- **Affected:** WS10 (hard gate), WS2/WS5/WS7/W8 (consumers). **Dependencies:** none upstream. **Acceptance:** G‑13 evidence (signed docs in `docs/ai/`), placeholder grep = 0 in prod-bound tree.

---

## Prioritization — what blocks what

| Workstream | Blocked by (this pack) | Not blocked by |
|---|---|---|
| WS6 | Q2 templates (adjacent, notifications slice only) | D1–D16 mostly — reset-token/XSS slices can start now |
| WS7 | GSTIN/tax config (D16#3/#5 inputs) | D3/D4/D13/D14 |
| WS1 | D15(a) ratification (criteria), D12 harness ratification | D1–D7 finance keys (settlement parity independent) |
| WS5 | D12 entry criteria; delete-account rule (D16#6) | D1–D4 (Q19 already approved) |
| WS12 | D8, D9, D11 (+D10 if chosen) | Group A finance decisions |
| WS2+WS3 | **D1, D2, D3, D4, D7, D6(tax input)** | D13/D14/D15b |
| WS8 | D6 (invoice wallet display), Q22 columns (adjacent) | D1–D5 keys |
| WS9 | D13, D14 (responsive/token slices only) | Group A/B |
| WS10 | **D16 (all)** | — |
| WS11 | D5, D15(b) | D1–D4, D13 |

**Not required for initial staging:** D13 (apply later), D10 (documented residual acceptable short-term), D15b device matrix (test-env device lab can trail core staging), D16#4 copy polish (placeholders acceptable *only* behind staging auth per D16 statement).

**Recommended signing order:** D16#1/#3/#5 (legal inputs feed D3/D6) → D1 → D2 → D3 → D4 → D7 → D8/D9/D11/D12 (WS12 + gates) → D14 → D13/D15/D5/D10/D6-final-tax → D16 remainder. WS6/WS7 technical slices should **not** wait for Group A signing.

*End of Phase 3B decision pack. No decision is approved by this document. Release remains `BLOCK RELEASE`.*
