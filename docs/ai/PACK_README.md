# PrimeRides AI Engineering Team Pack

This pack creates a persistent, role-based engineering operating system for Antigravity.

## Install location
Copy the contents of this pack into the **isolated PrimeRides development workspace** first. Do not install or run it directly against the production VPS.

## Included
- `AGENTS.md`: always-on project and safety rules
- `TEAM.md`: specialist roles and delegation protocol
- `PROJECT_STATE.md`: known environment and release blockers (must be refreshed)
- `.agents/rules/`: always-on safety and change-control rules
- `.agents/skills/`: reusable skills loaded when relevant
- `docs/ai/`: work register, decision log, and roadmap

## Antigravity compatibility
Current Antigravity documentation describes workspace skills at `.agents/skills/<skill-name>/SKILL.md`; root `AGENTS.md` is a continuously active workspace rule. Rules in `.agents/rules/` require YAML frontmatter with a valid `trigger`. Legacy `.agent/skills` remains backward compatible, but this pack uses the current `.agents` path.

## First run
Open the isolated workspace in Antigravity and ask the agent to:
1. Read `AGENTS.md`, `TEAM.md`, `PROJECT_STATE.md`, and all relevant skills.
2. Verify the customization files are discovered.
3. Inspect current Git state and refresh `PROJECT_STATE.md` without modifying application code.
4. Produce a baseline report and proposed task assignments.
5. Stop before any production access, push, migration, payment, or deployment.

## Suggested commands
- `/prime-orchestrator` — intake and coordinate multi-step work
- `/payment-security` — payment and refund security review
- `/qa-evidence` — test design and evidence audit
- `/database-audit` — read-only MySQL audit
- `/independent-review` — adversarial code review
- `/release-gate` — staging/production readiness
- `/feature-delivery` — future feature delivery

Skills are procedures, not a guarantee that Antigravity will spawn separate independent model instances. If your Antigravity version supports subagents/dynamic workflows, the orchestrator may delegate roles; otherwise it should execute role-by-role and preserve explicit handoff reports.
