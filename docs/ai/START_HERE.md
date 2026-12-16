# PrimeRides AI Onboarding & Startup Guide

**Purpose:** Agent-neutral entry point for Antigravity, OpenCode, Cline, Claude Code, and Codex.  
**Core Rule:** Never assume your IDE auto-loads hidden `.agents/` rules or skills. Load required files explicitly from the paths below.

---

## 1. Mandatory Startup Sequence (Read in Exact Order)

1. [AGENTS.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/AGENTS.md) — Governing rules (`1–12`), Next.js rules block, safety boundaries, and session protocol.
2. [PROJECT_STATE.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/PROJECT_STATE.md) — Current isolated workspace (`step2a @ 4e8b4dd`), pre-existing dirty files, active checks, and blockers.
3. Verify read-only Git state (`pwd`, `git branch`, `git rev-parse HEAD`, `git status --short`) before planning or editing.
4. [docs/ARCHITECTURE.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ARCHITECTURE.md) — Monolith architecture, `27` Prisma models vs `2` migrations, `13` RBAC keys, route inventory, and production isolation (`new.primerides.in`, `/opt/primerides/app`).
5. [docs/PRODUCT_SCOPE.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/PRODUCT_SCOPE.md) — Canonical product scope: payment gateway/workflow, public website & booking journey, customer portal, admin dashboard & CMS, existing mobile app, and the **proposed** responsive viewport matrix (§F, pending owner sign-off). No new features are authorized by it.
6. [docs/ai/OWNER_DECISIONS.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/OWNER_DECISIONS.md) & [docs/ai/DECISION_LOG.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/DECISION_LOG.md) — Approved policy (`D01–D06`, `Q1–Q23`), strict provenance boundaries (`on-disk` vs `conversation` vs `proposed` vs `open`), and non-reopen locks (`Q6`, `Q19`).
7. [docs/ai/FINDINGS_REGISTER.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/FINDINGS_REGISTER.md) — Verified individual status for `C01–L01`, `I01`, `P1-SUP-001–013`, `NEW-G03-01–09F`, and `55 GAP-*` items.
8. [docs/ai/REMEDIATION_PLAN.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/REMEDIATION_PLAN.md) & [docs/ai/ACCEPTANCE_EVIDENCE.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/ACCEPTANCE_EVIDENCE.md) — `WS1–WS12` remediation specs, `WS2+WS3` release coupling, pre-implementation gates (`G-01..G-16`), and planned (`NOT RUN`) vs executed test evidence.
9. [docs/ai/WORK_REGISTER.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/WORK_REGISTER.md) & [docs/ai/SESSION_HANDOVER.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/SESSION_HANDOVER.md) — Current task assignments and latest agent-to-agent continuity log.

---

## 2. Manual Rules, Roles & Skills Loading Checklist *(Non-Antigravity Agents)*

Always read directly when relevant — do not rely on implicit auto-discovery:

- **Mandatory Rules:**
  - `.agents/rules/change-control.md`
  - `.agents/rules/financial-safety.md`
  - `.agents/rules/team-operating-rules.md`
- **Role Charters (`.agents/roles/`):**
  - `project-architect.md`, `security-reviewer.md`, `backend-developer.md`, `frontend-developer.md`, `database-reviewer.md`, `qa-reviewer.md`, `release-reviewer.md` (governed by [TEAM.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/TEAM.md)).
- **Core Operational Skills (`.agents/skills/`):**
  - `ai-team-orchestrator/SKILL.md`
  - `payment-security/SKILL.md`
  - `database-audit/SKILL.md`
  - `feature-delivery/SKILL.md`
  - `independent-review/SKILL.md`
  - `qa-evidence/SKILL.md`
  - `release-gate/SKILL.md`
  - `live-deployment/SKILL.md` *(for deployment architecture context only — deploy actions require explicit authorization)*
  - `prime-rides-page-design/SKILL.md` + `references/*.md` *(luxury UI / PDP design system)*
- **Design, Security & Ops References:**
  - `docs/PRODUCT_SCOPE.md` — canonical scope (payments, website, customer portal, admin/CMS, mobile app, proposed responsive matrix)
  - `docs/EVIDENCE_STANDARDS.md`
  - `docs/OPS_ROLLBACK_RUNBOOK.md` *(rollback triggers, verified VPS bounds, & unverified pre-flight unknowns)*
  - `docs/design/DESIGN_TOKENS.md`, `docs/design/ADMIN_EXPERIENCE_SYSTEM.md`, `docs/ADMIN_UI_DESIGN_SYSTEM.md`

---

## 3. High-Level Remediation Roadmap

| Phase | Goal | Current Status |
|---|---|---|
| **A–B** | Independent security audit (`PR-SEC-001`), 20-stage payment trace (`PR-PAY-002`), & policy reconciliation (`PR-PAY-003`) | Complete (`BLOCK RELEASE` active) |
| **C** | `55`-gap audit, `G-03` 338-file audit, `WS1–WS12` remediation specs & Phase 2A documentation consolidation | **In Progress (`Phase 2A` docs; code implementation NOT authorized)** |
| **D** | Coupled remediation execution (`WS4`, `WS6`, `WS7`, `WS1`, coupled `WS2+WS3`, `WS5`, `WS8–WS12`) + `[MYSQL-CONC]` & Vitest coverage | Blocked on remaining owner decisions (`Q5/Q8`, `Q9`, `Q10/Q7`, `Q11 <12h`, etc.) & implementation auth |
| **E** | Staging `rzp_test_` validation (`PR-PAY-001`), `test:layout 28/28`, `npm run build`, Playwright UI, read-only prod DB audit (`PR-DB-001`), backup/restore (`PR-OPS-001`) | Blocked |
| **F** | Controlled production release (`PR-REL-001`) under explicit owner authorization & [docs/OPS_ROLLBACK_RUNBOOK.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/OPS_ROLLBACK_RUNBOOK.md) | Blocked |

---

## 4. Phase 2C Outcome — Archived Historical Files (`GOV-03`, executed 2026‑12‑12)

**Phase 2C documentation cleanup was EXECUTED (documentation-only, owner-authorized):** verified superseded/redundant files were **moved, never deleted**, to [`docs/archive/project-memory-cleanup-2026-12-12/`](../archive/project-memory-cleanup-2026-12-12/ARCHIVE_MANIFEST.md) preserving original relative paths, with pre/post SHA-256 verification per file (see `ARCHIVE_MANIFEST.md` in that directory for the complete original→new path list). **Do NOT read archived files as current truth** — they include the dangerous legacy playbook (Ubuntu/`/var/www`/`prisma db push`) and the stale "100% Production Ready" status files, retained only as history.

Retained in place on purpose: protected records (`OWNER_POLICY_DECISIONS_PR_PAY_003.md`, `OWNER_DECISIONS_Q1_Q23_PR_PAY_003.md`, `OWNER_DECISIONS.md`, `SECURITY_REVIEW_PR_SEC_001.md`, `PAYMENT_STATE_MACHINE_PR_PAY_002.md`, both `DECISION_LOG.md` files, `FINDINGS_REGISTER.md`, `ACCEPTANCE_EVIDENCE.md`, `OPS_ROLLBACK_RUNBOOK.md`, `financial-safety.md`); hyperlink-guarded files (`PR_SEC_002_FINAL_BLOCKERS.md`, `PR_SEC_002_IMPLEMENTATION_ROADMAP.md`, `PR_SEC_002_OWNER_CLARIFICATIONS.md`, `PR_SEC_002_TEST_MATRIX.md`); possible-unique-content files (`docs/memory/API_CONTRACTS.md`, `docs/memory/ROUTES.md`); AGENTS-named `[TEMPLATE]` files (`PRD`, `TRD`, `BACKEND_SCHEMA`, `UI_UX_DESIGN`, `MASTER_PLAN`, `TASK_TEMPLATE`). `GOV-03` in the protected `FINDINGS_REGISTER.md` still reads PARTIALLY RESOLVED (that file was not edited in Phase 2C); release status remains **`BLOCK RELEASE`**.
