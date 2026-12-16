# PrimeRides — Phase 3C Owner Sign‑Off Worksheet

**Purpose:** Owner review-and-sign worksheet for the 16 decisions in `docs/audits/PHASE_3B_OWNER_DECISION_PACK.md`. **Nothing on this worksheet is pre-approved or pre-selected.** Until the owner completes a decision below and it is recorded via addendum, every item retains its current provenance in `docs/ai/OWNER_DECISIONS.md`. Release remains `BLOCK RELEASE`.
**How to complete:** For each decision, tick exactly one response, fill the approval date, and add amendments/conditions if any. Return the completed worksheet for append-only recording (signed records are never rewritten). Statements in quotation blocks are reproduced **verbatim** from the Phase 3B pack — do not edit them; record amendments in the amendment field instead.

---

## Summary — what needs whose approval

**Business/financial approval (owner):** D1, D2, D3, D4, D6 (wallet terms, subject to Finance item below), D7.
**Security-policy approval (owner):** D10, D11 (+ ratification parts of D8, D9, D12).
**Legal/Finance confirmation (professional sign-off — owner commissioning ≠ legal/finance approval):** D16 items 1–6; D6(i) GST treatment requires written Finance confirmation before the D6 statement can be completed.
**Technical choices engineering can make within approved policy (ratification only):** D8 store mechanics, D9 proxy implementation, D12 harness design — owner ratifies the *policy/criteria*, engineering chooses implementation detail.
**Blocked until signed:** WS2+WS3 ← D1, D2, D3, D4, D6, D7 · WS10 ← D16 · WS12 ← D8, D9, D11 · WS5 ← D12 + D16#6 · WS1 ← D12, D15(a) · WS11 payments ← D5, D15(b).
**Can proceed independently:** WS6 reset-token/XSS slices and WS7 pricing slices (Group A signing not required); WS8 data fixes (except wallet display); WS9 functional fixes (except token/responsive slices).

**Recommended signing order:** D16#1/#3/#5 inputs → D1 → D2 → D3 → D4 → D7 → D8/D9/D11/D12 → D14 → D13/D15/D5/D10/D6‑final‑tax → D16 remainder.

---
<!--DECISIONS-->

## D1 — Q5/Q8 permission constants (Group A: Payment & Finance)

1. **Exact decision question:** Approve the final `rbac.ts` constants + role matrix for (a) reconciliation view/investigate/approve/resolve, (b) payout initiation, (c) payout approval — names, Superadmin-only approval, delegation bounds?
2. **Current provenance:** Policy direction `OWNER_APPROVED_ON_DISK`; **exact key constants: `OPEN_OWNER_DECISION`**.
3. **Current approved policy (if any):** Q5 custom role-based reconciliation permissions; Q8 separate payout initiation + Superadmin payout approval, zero self-approval, `PAYMENTS_MANAGE` grants neither.
4. **Exact recommendation (3B):** A (with B's role checks regardless) — approve proposed split names with Superadmin-only payout approval.
5. **Alternatives & consequences:** A) Split keys `reconciliation.view/investigate/approve/resolve`, `payouts.initiate`, `payouts.approve` — least-privilege, clean audit. B) Single `payouts.manage` + role-check approval — simpler, coarser, init/approve conflation risk. C) Defer — WS3 blocks.
6. **Exact owner approval statement (verbatim):**
> "I approve the Q5/Q8 permission constants and role matrix as listed in Decision 1 of PHASE_3B_OWNER_DECISION_PACK.md, including Superadmin-only payout approval, zero self-approval, and PAYMENTS_MANAGE granting neither payout initiation nor approval."
7. **Owner response (tick one):** ☐ APPROVE EXACTLY AS PROPOSED · ☐ APPROVE WITH AMENDMENTS · ☐ DEFER — KEEP OPEN
8. **Approval date:** ____________________
9. **Amendments / conditions:** ______________________________________________
10. **Affected workstreams & blockers:** WS3 (blocks), WS2, WS4 pattern. Acceptance: G‑12 + AT‑Q8‑01 negative tests.

## D2 — Q6 Option 6A / GAP‑QA‑06 (Group A)

1. **Exact decision question:** Before `requiresReconciliation` can be cleared, must ledger balance be resolved (or an approved exception type recorded), or do the 6 documentary categories alone suffice?
2. **Current provenance:** 6 evidence categories `OWNER_APPROVED_ON_DISK` (locked); **Option 6A: `PROPOSED_NOT_APPROVED`** (active P1 blocker `GAP-QA-06`).
3. **Current approved policy (if any):** Clearing requiresReconciliation enforces the 6 mandatory documentary/audit evidence categories (Option E) — locked, not reopenable.
4. **Exact recommendation (3B):** A (safety-first for money movement; exception types enumerated in WS3 spec).
5. **Alternatives & consequences:** A) 6A enforced (balance resolved **or** enumerated exception + Finance approval) — closes “cleared but money missing”, hardest operationally. B) 6 categories alone — fastest, weakest assurance. C) Hybrid + balance check above a threshold (threshold needs a number).
6. **Exact owner approval statement (verbatim):**
> "I approve Q6 Option 6A: clearing requiresReconciliation requires underlying excess/shortfall resolution or an approved, enumerated accounting exception with Finance approval, in addition to the 6 mandatory evidence categories."
(pack note: or the B/C variant wording)
7. **Owner response (tick one):** ☐ APPROVE EXACTLY AS PROPOSED · ☐ APPROVE WITH AMENDMENTS · ☐ DEFER — KEEP OPEN
8. **Approval date:** ____________________
9. **Amendments / conditions:** ______________________________________________
10. **Affected workstreams & blockers:** WS3 (blocks), WS2 (refund completion). Acceptance: G‑14.

## D3 — Q9 refund threshold formula (Group A)

1. **Exact decision question:** Cumulative over what population/window, counting which states (settled-only vs +pending/reserved), and how are split requests prevented (reservation at initiation)?
2. **Current provenance:** `OWNER_APPROVED_IN_CONVERSATION_NOT_YET_PERSISTED` (threshold/2nd approver); counting population **OPEN**.
3. **Current approved policy (if any):** Cumulative customer refunds **> ₹50,000** require a distinct 2nd Finance/Accounts approver; exactly ₹50,000 exempt.
4. **Exact recommendation (3B):** A.
5. **Alternatives & consequences:** A) Settled-only cumulative per customer + in-flight reservation — precise, needs WS2 buckets. B) Settled + pending/reserved counted — conservative, false double-triggers. C) Per-booking — rejected (trivially split).
6. **Exact owner approval statement (verbatim):**
> "I approve Q9 as: cumulative settled refunds per customer > ₹50,000 require a distinct second Finance/Accounts approver (exactly ₹50,000 exempt); in-flight amounts are reserved at initiation against the threshold to prevent split-request evasion."
7. **Owner response (tick one):** ☐ APPROVE EXACTLY AS PROPOSED · ☐ APPROVE WITH AMENDMENTS · ☐ DEFER — KEEP OPEN
8. **Approval date:** ____________________
9. **Amendments / conditions:** ______________________________________________
10. **Affected workstreams & blockers:** WS3 (blocks), WS2 (reservations). Dependencies: D1, WS2 buckets. Acceptance: AT‑Q9‑01.

## D4 — Q8 × Q9 combined approval (Group A)

1. **Exact decision question:** When a Q23 offline fallback exceeds ₹50,000, must both approvals occur (Superadmin + distinct Finance approver), can Superadmin satisfy both, and who initiates?
2. **Current provenance:** Q8 and Q9 independently approved; **interaction: `OPEN_OWNER_DECISION`**.
3. **Current approved policy (if any):** Q8 Superadmin payout approval, no self-approval; Q9 distinct 2nd approver > ₹50,000.
4. **Exact recommendation (3B):** A.
5. **Alternatives & consequences:** A) Both, distinct people, Superadmin counts only as Q8 approver — strongest SoD, slowest. B) Superadmin subsumes Q9 — weakens one control. C) Finance approver suffices, Superadmin notified — weakens Q8.
6. **Exact owner approval statement (verbatim):**
> "I approve: Q23 offline payouts > ₹50,000 require both Superadmin payout approval (Q8) and a distinct second Finance/Accounts approver (Q9); the initiator may be neither approver, and no single person may satisfy both roles."
7. **Owner response (tick one):** ☐ APPROVE EXACTLY AS PROPOSED · ☐ APPROVE WITH AMENDMENTS · ☐ DEFER — KEEP OPEN
8. **Approval date:** ____________________
9. **Amendments / conditions:** ______________________________________________
10. **Affected workstreams & blockers:** WS3 (blocks). Dependencies: D1, D3.

## D5 — Q20 mobile checkout method (Group A)

1. **Exact decision question:** WebView vs native Razorpay SDK for mobile checkout (and polling/resume spec owner)?
2. **Current provenance:** Direction (real Razorpay WebView/SDK, backend authoritative, post-trip settlement) `OWNER_APPROVED_IN_CONVERSATION_NOT_YET_PERSISTED`; **method pick `OPEN_OWNER_DECISION`**.
3. **Current approved policy (if any):** Dedicated post-trip settlement flow (Q20 Option E); backend authoritative.
4. **Exact recommendation (3B):** A, with B as fallback if EAS/store constraints emerge.
5. **Alternatives & consequences:** A) Native SDK — better UX, more work. B) WebView — faster, shared checkout, store-policy review. C) Defer mobile checkout (web-only payments; must be communicated in-app).
6. **Exact owner approval statement (verbatim):**
> "I approve Q20 mobile checkout via: native Razorpay SDK (fallback: WebView), backend-authoritative order/verification, post-trip settlement as a separate flow per Q20."
7. **Owner response (tick one):** ☐ APPROVE EXACTLY AS PROPOSED · ☐ APPROVE WITH AMENDMENTS · ☐ DEFER — KEEP OPEN
8. **Approval date:** ____________________
9. **Amendments / conditions:** ______________________________________________
10. **Affected workstreams & blockers:** WS11 (payment slice), WS1 (contract parity).

## D6 — Q12 wallet tax and expiry (Group A)

1. **Exact decision question:** (i) GST treatment when wallet credit is applied (discount vs payment tender?) — needs Finance/Legal input; (ii) expiry duration + per-credit vs account-level expiry; (iii) liability reporting bucket.
2. **Current provenance:** Wallet goodwill `OWNER_APPROVED_IN_CONVERSATION_NOT_YET_PERSISTED` (superseding 12B); **tax treatment + expiry duration: `OPEN_OWNER_DECISION`**.
3. **Current approved policy (if any):** Wallet credited, current bill untouched, non-withdrawable, future bookings only, wallet-funded cancel returns to wallet only (never bank), separate ledger/liability.
4. **Exact recommendation (3B):** A with a stated expiry, **after** written Finance confirmation on (i) — do not guess tax.
5. **Alternatives & consequences:** A) Tender model (GST on original bill) + fixed expiry (owner states months) + separate liability. B) Discount model (GST adjusted; invoice implications). C) Defer wallet until Finance rules exist.
6. **Exact owner approval statement (verbatim):**
> "I approve Q12 wallet as payment tender with GST treatment as confirmed by Finance (recorded here: ______), expiry of ______ months from credit, separate wallet ledger/liability, never withdrawable to bank."
7. **Owner response (tick one):** ☐ APPROVE EXACTLY AS PROPOSED · ☐ APPROVE WITH AMENDMENTS · ☐ DEFER — KEEP OPEN
8. **Approval date:** ____________________
9. **Amendments / conditions (incl. Finance GST confirmation reference):** ______________________________________________
10. **Affected workstreams & blockers:** WS2 (wallet slice), WS8 (invoice), WS11 (display). Dependencies: Finance sign-off (D16#5).

## D7 — Q23 retry/fallback + accounting model (Group A)

1. **Exact decision question:** Approve the §2 six-bucket model + stable-obligation-identity lifecycle (one liability identity across gateway→offline transition, reservation released exactly once on Superadmin completion) as the WS2/WS3 schema basis?
2. **Current provenance:** Policy `OWNER_APPROVED_IN_CONVERSATION_NOT_YET_PERSISTED` (cancel+release, actual-only recording, max 2 retries, pending-obligation fallback, never auto-transfer); **schema/model: `PROPOSED_NOT_APPROVED`**.
3. **Current approved policy (if any):** Max 2 manual Razorpay retries (3rd rejected); offline fallback creates pending Finance obligation only; Superadmin completion authorization + proof.
4. **Exact recommendation (3B):** A.
5. **Alternatives & consequences:** A) Approve REMEDIATION §2 model — only option preserving single-count liability. B) Per-attempt records — simpler schema, double-count risk. C) Defer fallback — money unrecovered invisibly.
6. **Exact owner approval statement (verbatim):**
> "I approve the Q23 obligation model in REMEDIATION_PLAN §2 (stable obligation identity, six reporting buckets, reservation released exactly once on verified Superadmin completion, max 2 manual Razorpay retries then pending Finance obligation) as the basis for WS2/WS3 schema design."
7. **Owner response (tick one):** ☐ APPROVE EXACTLY AS PROPOSED · ☐ APPROVE WITH AMENDMENTS · ☐ DEFER — KEEP OPEN
8. **Approval date:** ____________________
9. **Amendments / conditions:** ______________________________________________
10. **Affected workstreams & blockers:** WS2+WS3 (blocks). Dependencies: D1–D4. Acceptance: AT‑Q23‑01.

---

## GROUP B — Security & Infrastructure

### D8 — Rate-limit storage strategy

1. **Exact decision question:** Redis (new infra dependency) vs MySQL-backed store vs stay in-process (single-instance only)?
2. **Current provenance:** `OPEN_OWNER_DECISION` (technical choice, owner ratification for infra cost).
3. **Current approved policy (if any):** None — current in-process `Map` is interim development behavior, not an approved production policy.
4. **Exact recommendation (3B):** A if ops capacity exists, else B; C only as interim with cluster mode explicitly forbidden.
5. **Alternatives & consequences:** A) Redis — correct multi-worker, new service to operate. B) MySQL — no new infra, DB load/cleanup. C) In-process — PM2 cluster prohibited until fixed.
6. **Exact owner approval statement (verbatim):**
> "I approve rate-limit storage via: ______ (Redis / MySQL / interim in-process with single-instance constraint), owned by WS12."
7. **Owner response (tick one):** ☐ APPROVE EXACTLY AS PROPOSED · ☐ APPROVE WITH AMENDMENTS · ☐ DEFER — KEEP OPEN
8. **Approval date:** ____________________
9. **Amendments / conditions:** ______________________________________________
10. **Affected workstreams & blockers:** WS12 (blocks design), deployment topology. *Ratification vs implementation: owner selects the store/constraint; WS12 engineers the mechanics. Acceptance: multi-worker limiting test.*

### D9 — Trusted proxy / client-IP policy

1. **Exact decision question:** Confirm Nginx is the *only* ingress and it overwrites (not appends) `X-Forwarded-For`/sets `X-Real-IP` from the real peer; approve WS12 implementing proxy-trust exactly on that basis?
2. **Current provenance:** `OPEN_OWNER_DECISION` (deployment policy).
3. **Current approved policy (if any):** Session resolvers ignore forwarded headers for identity (WS4‑S5, implemented) — approved policy for auth; rate-limit IP trust undecided.
4. **Exact recommendation (3B):** A, verified during VPS discovery before WS12 code.
5. **Alternatives & consequences:** A) Trust XFF only from verified Nginx peer (strip at edge) — standard. B) Ignore XFF, use socket peer — breaks behind proxy (shared IP). C) Trust as-is — rejected (spoofable).
6. **Exact owner approval statement (verbatim):**
> "I approve: forwarded client-IP headers are trusted only because Nginx (sole ingress) overwrites them from the real peer; WS12 will enforce strip-and-set at the edge and verify in discovery."
7. **Owner response (tick one):** ☐ APPROVE EXACTLY AS PROPOSED · ☐ APPROVE WITH AMENDMENTS · ☐ DEFER — KEEP OPEN
8. **Approval date:** ____________________
9. **Amendments / conditions:** ______________________________________________
10. **Affected workstreams & blockers:** WS12, G‑10. Dependencies: VPS discovery. *Ratification vs implementation: owner approves the trust basis; engineering implements/verifies edge behavior. Acceptance: staged spoofed-XFF tests through real Nginx.*

### D10 — Stateless token revocation strategy

1. **Exact decision question:** Accept residual stateless window, shorten web-admin token life + refresh rotation, or add server-side session checks per request?
2. **Current provenance:** `OPEN_OWNER_DECISION` (architecture tradeoff).
3. **Current approved policy (if any):** Short-lived access (≤15m) + rotating refresh for mobile/API (implemented, WS4‑S7 revocation for session-bound tokens); web-admin 7-day stateless tokens are legacy behavior, not an approved revocation policy.
4. **Exact recommendation (3B):** A (resolvers already hit DB per request, so marginal cost is low; closes AUTH‑1 completely).
5. **Alternatives & consequences:** A) Session-bound web tokens + revocation everywhere — strongest, moderate change. B) 15m + refresh rotation — mirrors mobile, more moving parts. C) Accept status quo (7-day copy risk, documented).
6. **Exact owner approval statement (verbatim):**
> "I approve session-bound admin web tokens with server-side revocation on logout/deactivation (option A), replacing stateless 7-day tokens."
(pack note: or B/C variant)
7. **Owner response (tick one):** ☐ APPROVE EXACTLY AS PROPOSED · ☐ APPROVE WITH AMENDMENTS · ☐ DEFER — KEEP OPEN
8. **Approval date:** ____________________
9. **Amendments / conditions:** ______________________________________________
10. **Affected workstreams & blockers:** WS12/auth hardening (or WS4-follow-up); mobile unaffected. *Ratification vs implementation: owner picks the revocation posture; engineering designs issuance/rotation within it. Acceptance: copied-token-after-logout rejected test (staged).*

### D11 — CSRF protection policy

1. **Exact decision question:** Is SameSite=Lax sufficient, or require Origin/Referer validation (or tokens) on cookie-authenticated mutations?
2. **Current provenance:** `OPEN_OWNER_DECISION` (policy).
3. **Current approved policy (if any):** None explicit — `SameSite=Lax` cookies are current convention (implemented), not a ratified CSRF policy.
4. **Exact recommendation (3B):** A.
5. **Alternatives & consequences:** A) Origin-check middleware for cookie-auth mutations — cheap, Bearer clients unaffected. B) Synchronizer tokens — strongest, broad churn. C) Lax-only — residual same-site-subdomain XSS escalation risk.
6. **Exact owner approval statement (verbatim):**
> "I approve Origin-header validation on cookie-authenticated mutating endpoints (absent Origin → allow for non-browser/Bearer; present-and-mismatched → 403), as WS12 hardening."
7. **Owner response (tick one):** ☐ APPROVE EXACTLY AS PROPOSED · ☐ APPROVE WITH AMENDMENTS · ☐ DEFER — KEEP OPEN
8. **Approval date:** ____________________
9. **Amendments / conditions:** ______________________________________________
10. **Affected workstreams & blockers:** WS12; all cookie-mutating routes. Acceptance: forged cross-origin POST tests.

### D12 — Real MySQL concurrency acceptance criteria

1. **Exact decision question:** Ratify G‑07/G‑08 binary criteria (dual-connection barrier suites, 0 fail/skip/deadlock, invoice-sequence + non-payment paths audited) as the acceptance bar for WS1/WS5 lock claims?
2. **Current provenance:** Technical QA decision (owner ratifies gate) — criteria pre-written in `ACCEPTANCE_EVIDENCE G‑07/G‑08`; ratification **OPEN**.
3. **Current approved policy (if any):** Evidence honesty rule (mocked tests never prove InnoDB behavior) — standing governance, not a new policy.
4. **Exact recommendation (3B):** A.
5. **Alternatives & consequences:** A) Ratify as written. B) Weaken (mocked/sequential accepted) — rejected: cannot prove InnoDB behavior.
6. **Exact owner approval statement (verbatim):**
> "I ratify ACCEPTANCE_EVIDENCE G‑07/G‑08 binary criteria as the acceptance bar for [MYSQL-CONC] before WS1/WS5 lock claims are accepted."
7. **Owner response (tick one):** ☐ APPROVE EXACTLY AS PROPOSED · ☐ APPROVE WITH AMENDMENTS · ☐ DEFER — KEEP OPEN
8. **Approval date:** ____________________
9. **Amendments / conditions:** ______________________________________________
10. **Affected workstreams & blockers:** WS1, WS5 (entry criteria), G‑04. *Ratification vs implementation: owner ratifies the bar; QA/engineering builds and runs the suites on isolated MySQL. Acceptance: the suites themselves.*

---

## GROUP C — Design & Product

### D13 — Public gold vs admin indigo tokens

1. **Exact decision question:** Ratify intentional dual-domain (gold public / indigo ops) **or** unify admin onto gold tokens?
2. **Current provenance:** `OPEN_OWNER_DECISION` (recorded Phase 2C in `PRODUCT_SCOPE §F` + `DESIGN_TOKENS` note).
3. **Current approved policy (if any):** None ratified — dual token sets are documented in `DESIGN_TOKENS.md`; `AGENTS.md` simultaneously lists differing admin/homepage tokens as a defect (the open conflict).
4. **Exact recommendation (3B):** A (matches shipped admin theme intent; smallest safe step).
5. **Alternatives & consequences:** A) Ratify dual-domain; fix code drift per surface (WS8/WS9, no redesign). B) Unify onto gold (admin restyle). C) Unify onto indigo (public rebrand — conflicts homepage lock).
6. **Exact owner approval statement (verbatim):**
> "I approve the dual-domain token strategy: public gold luxury theme and admin/account Nexlink indigo theme are both canonical for their surfaces; code drift toward hardcoded hex will be corrected per-surface under WS8/WS9 without changing the palettes."
7. **Owner response (tick one):** ☐ APPROVE EXACTLY AS PROPOSED · ☐ APPROVE WITH AMENDMENTS · ☐ DEFER — KEEP OPEN
8. **Approval date:** ____________________
9. **Amendments / conditions:** ______________________________________________
10. **Affected workstreams & blockers:** WS8, WS9 (non-blocking for data fixes).

### D14 — Responsive viewport acceptance matrix

1. **Exact decision question:** Ratify 360/390/768/1024/1280/1536 as the acceptance matrix + per-viewport criteria in `PRODUCT_SCOPE §F` (no body-x-scroll, contained table scroll, reachable sidebar, operable dialogs/forms, ≥44px targets proposed)?
2. **Current provenance:** `OPEN_OWNER_DECISION` (proposed standard since Phase 2C).
3. **Current approved policy (if any):** None ratified — matrix/criteria are proposals in `PRODUCT_SCOPE §F` only.
4. **Exact recommendation (3B):** A (criteria already written; only sign-off missing).
5. **Alternatives & consequences:** A) Ratify as proposed. B) Ratify matrix, adjust criteria (state changes). C) Defer responsive acceptance to post-staging (explicit untested debt).
6. **Exact owner approval statement (verbatim):**
> "I ratify the 360/390/768/1024/1280/1536 viewport acceptance matrix and PRODUCT_SCOPE §F criteria as the responsive acceptance standard for all existing pages/portals."
7. **Owner response (tick one):** ☐ APPROVE EXACTLY AS PROPOSED · ☐ APPROVE WITH AMENDMENTS · ☐ DEFER — KEEP OPEN
8. **Approval date:** ____________________
9. **Amendments / conditions:** ______________________________________________
10. **Affected workstreams & blockers:** WS9 (public), WS8 (admin), WS1 (account), WS11 (device). Acceptance: Playwright suite per Phase 3 §12C.

### D15 — Customer-portal & mobile acceptance criteria

1. **Exact decision question:** Ratify acceptance bars: (a) portal — ID-only ownership everywhere (remove phone/email fallback), (b) mobile — Decision 5 method shipped + device matrix (small/large phone, tablet) + no hardcoded VPA/domain?
2. **Current provenance:** `OPEN_OWNER_DECISION` (acceptance definition).
3. **Current approved policy (if any):** Customer data isolation principle (customers access only their own data) is existing approved architecture; the phone/email invoice fallback is a known deviation, not approved policy.
4. **Exact recommendation (3B):** A for portal (ID-only); mobile per Decision 5 outcome.
5. **Alternatives & consequences:** A) Ratify both bars as WS1/WS8 + WS11 exit criteria. B) Accept phone/email fallback permanently (documented risk). C) Defer mobile payments (see D5C).
6. **Exact owner approval statement (verbatim):**
> "I approve: invoice/document ownership is customer-ID-only (phone/email fallback removed in WS1/WS8), and mobile acceptance requires the Decision 5 checkout method working on a real device matrix with no hardcoded payment identities."
7. **Owner response (tick one):** ☐ APPROVE EXACTLY AS PROPOSED · ☐ APPROVE WITH AMENDMENTS · ☐ DEFER — KEEP OPEN
8. **Approval date:** ____________________
9. **Amendments / conditions:** ______________________________________________
10. **Affected workstreams & blockers:** WS1, WS8, WS11. Acceptance: cross-customer access tests (staged), device run logs.

---

## GROUP D — Legal & Compliance

### D16 — WS10 legal dependencies (exact sign-offs required)

1. **Exact decision question:** Commission/assign the six legal-review items below (owner commissioning only — actual Legal/Finance sign-off must come from qualified Legal/Finance reviewers and be recorded separately; an owner signature here does **not** substitute for professional Legal/Finance confirmation)?
2. **Current provenance:** `OPEN_OWNER_DECISION` + legal review required.
3. **Current approved policy (if any):** None for the items below — placeholder GSTIN and unverified copy are known defects, not policy. Approved mechanics only: D06 deposit-return separation; Q11 formula awaits Legal.
4. **Exact recommendation (3B):** A in parallel with technical tracks; B only for isolated staging.
5. **Alternatives & consequences:** A) Commission legal review now (unblocks WS10 + D6 tax input). B) Ship staging with placeholder legal copy behind auth (staging-only, never prod; accepted staging risk, prod still blocked).
6. **Exact owner approval statement (verbatim):**
> "Items 1–6 above are assigned for legal review; WS10 implementation begins only on recorded Legal sign-off for each item (staging with placeholders is approved/not approved: ______)."
   Items 1–6: (1) Cancellation/refund formula incl. <12h tier (Q11) — Legal + Business; (2) Security-deposit tiers/forfeiture/return SLA; (3) Corporate legal identity + real GSTIN everywhere; (4) `/terms`, `/privacy`, `persistedPolicies.json` copy accuracy; (5) Wallet tax treatment (→D6) + expiry consumer terms — Finance/Legal; (6) Account-deletion data-retention rule (`NEW-G03-05`).
7. **Owner response (tick one):** ☐ APPROVE EXACTLY AS PROPOSED · ☐ APPROVE WITH AMENDMENTS · ☐ DEFER — KEEP OPEN
8. **Approval date (commissioning only):** ____________________
9. **Amendments / conditions + Legal/Finance reviewer names & sign-off dates (to be completed by reviewers, not the owner):** ______________________________________________
10. **Affected workstreams & blockers:** WS10 (hard gate), WS2/WS5/WS7/WS8 (consumers). Acceptance: G‑13 signed docs in `docs/ai/`, placeholder grep = 0 in prod-bound tree.

---

## Consolidated owner signature record (complete after all decisions above)

I confirm I have reviewed Decisions D1–D16 above and recorded my response for each. Responses marked "APPROVE WITH AMENDMENTS" are valid only with the amendments written in that decision's field 9.

Owner name (signature): __________________________________

Date: ____________________

Decisions approved exactly as proposed (list IDs): __________________________________

Decisions approved with amendments (list IDs + field‑9 references): __________________________________

Decisions deferred / kept open (list IDs): __________________________________

*End of worksheet. No decision is approved until this worksheet is completed, returned, and recorded via append-only addendum in docs/ai/OWNER_DECISIONS.md + DECISION_LOG.md. Release remains `BLOCK RELEASE`.*
