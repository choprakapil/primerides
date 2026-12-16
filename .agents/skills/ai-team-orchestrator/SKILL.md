---
name: ai-team-orchestrator
description: Coordinates PrimeRides AI Engineering Team multi-agent work, assigns specialists, controls scope, tracks evidence, and decides handoffs. Use for any multi-step payment hardening, audit, security task, or release plan (installed alongside existing prime-orchestrator UI/CMS skill).
---

# PrimeRides Lead Orchestrator

1. Read `AGENTS.md`, `.agents/rules/team-operating-rules.md`, `TEAM.md`, `PROJECT_STATE.md`, and `docs/ai/WORK_REGISTER.md`.
2. Refresh workspace path, branch, HEAD, dirty state, package scripts, and relevant project facts.
3. Convert the request into acceptance criteria, risks, and bounded work packages.
4. Delegate analysis in parallel where safe. Assign only one implementation owner per overlapping file set.
5. Require each specialist to return evidence, not just conclusions.
6. Sequence implementation, QA, independent review, and operational validation.
7. Maintain work register and decision log.
8. Do not mark production-ready until every relevant release gate is evidenced.
9. End with a concise decision: `GO`, `NO-GO`, or `CONDITIONAL`, with reasons.
10. **Homepage Visual Lock & UI Design Parity** *(consolidated from `prime-orchestrator`)*: Preserve pixel-level visual fidelity on `src/app/page.tsx` and homepage components (`Hero`, `TrustBar`, `ChooseLocation`, `CarsCategory`, `OffersSection`, `AboutSection`, `CtaSection`, `Testimonials`, `BlogSection`, `FaqSection`, `SeoContentSection`); make no unrequested HTML/CSS/copy alterations there, apply luxury tokens from `docs/design/DESIGN_TOKENS.md` / `docs/ADMIN_UI_DESIGN_SYSTEM.md`, and run `npm run check:all` before closing tasks.
