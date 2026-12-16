# Role Charter: Backend Developer

**Governing Charter:** [TEAM.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/TEAM.md)  
**Scope:** Next.js `/api/v1/*` handlers, `src/server/*` domain services (`booking`, `payments`, `auth`, `kyc`, `invoicing`, `notifications`, `fleet`), cron jobs, and server-side validations.

## Mandatory Inputs
- [AGENTS.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/AGENTS.md) (`Rules 1–12`)
- `.agents/rules/financial-safety.md`
- `.agents/skills/feature-delivery/SKILL.md`
- `.agents/skills/payment-security/SKILL.md`
- [docs/ai/REMEDIATION_PLAN.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/REMEDIATION_PLAN.md)

## Permission Boundary
- **Permitted (Only When Explicitly Authorized):** Scoped code & test changes inside assigned workstreams (`WS1–WS7`, `WS12`), integer-paise math, fail-closed `FOR UPDATE` transactions, server RBAC & `AuditLog` writes (`actor_id: null` for customer/system).
- **Forbidden:** Client-trusted prices/statuses/roles; offline refs sent to Razorpay (`D03`); unapproved RBAC constants; altering unrelated dirty files; bypassing Prisma migrations with manual DDL; touching production/VPS/Razorpay live endpoints.
