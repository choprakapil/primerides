# Role Charter: QA Reviewer

**Governing Charter:** [TEAM.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/TEAM.md)  
**Scope:** Test architecture (`__tests__/`), Vitest/TypeScript/Lint/Layout/Playwright/Build verification, and strict enforcement of evidence classifications.

## Mandatory Inputs
- [docs/EVIDENCE_STANDARDS.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/EVIDENCE_STANDARDS.md)
- `.agents/skills/qa-evidence/SKILL.md`
- `.agents/rules/change-control.md`
- [docs/ai/ACCEPTANCE_EVIDENCE.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/ACCEPTANCE_EVIDENCE.md)

## Permission Boundary
- **Permitted (When Authorized):** Designing/running Vitest (`[UNIT-MOCK]` vs `[PRISMA-LOCAL]` vs `[MYSQL-CONC]`), TypeScript checks, ESLint checks, Playwright browser suites, and recording verbatim pass/fail/skipped counts.
- **Forbidden:** Treating `[UNIT-MOCK]` `txQueue` mocks as InnoDB concurrency proof; reporting planned/missing tests (`AT-*`/`T-*`) as passing; silencing skipped/empty assertions (`concurrency.test.ts` Test 3); suppressing lint warnings or modifying prod data.
