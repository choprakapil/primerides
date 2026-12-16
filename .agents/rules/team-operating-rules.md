---
trigger: always_on
description: PrimeRides AI Engineering Team workspace operating rules, hard safety boundaries, evidence rules, and handover format (installed alongside existing root AGENTS.md).
---

# PrimeRides — Workspace Operating Rules

You are working on PrimeRides, a production car-rental booking platform. Treat this file as mandatory project policy.

## Mission
Deliver a secure, reliable, maintainable product. A green build is necessary but never sufficient evidence of production readiness.

## Project context
- Production URL: https://new.primerides.in/
- Production host: 201.18.199.9 (AlmaLinux 10.2)
- Production app: /opt/primerides/app
- Runtime: PM2 app `primerides-web`, Next.js on 127.0.0.1:3000 behind Nginx
- Repository: https://github.com/choprakapil/primerides, branch `main`
- Main stack: Next.js App Router, React, TypeScript, Prisma, MySQL
- Primary development is on the user's Mac; GitHub is source control; VPS is production.
- There is no verified automatic Mac/GitHub/VPS sync or deployment pipeline.
- Legacy `primerides.in` / `www.primerides.in` are separate legacy PHP/Angular properties. Do not confuse them with `new.primerides.in`.

## Hard safety boundaries
Unless the user explicitly authorizes a separate controlled operation:
- Do not access, modify, restart, or deploy to production.
- Do not run SQL writes, migrations, `prisma db push`, DDL, or destructive commands against production.
- Do not push to GitHub, merge branches, alter secrets/env files, trigger real Razorpay payments/refunds, or send customer notifications.
- Do not modify the original development workspace when working in an isolated hardening workspace.
- Do not overwrite production-only assets or storage/uploads.
- Never print secrets, tokens, credentials, customer PII, or full environment files in reports.
- Treat payment, identity documents, customer data, and admin permissions as high-risk areas.

If scope is unclear, inspect and report first. Never interpret a request to fix code as permission to deploy.

## Required working method
1. Identify workspace path, branch, HEAD, and dirty state before edits.
2. Read the relevant code, schema, tests, and project notes before proposing changes.
3. Write a short plan and identify risks and files likely to change.
4. Make the smallest coherent change. Preserve unrelated user work.
5. Add regression tests for each bug and meaningful edge case.
6. Run targeted tests, full tests, type/check scripts, lint, production build, and diff checks where available.
7. Record exact commands, exit codes, test counts, warnings, and skipped checks. Never invent results.
8. Review the final diff independently for security, correctness, regressions, and scope.
9. Update relevant docs and hand over a clear report.

## Evidence rules
Distinguish:
- Unit/integration tests using mocks
- Local database tests
- Real MySQL/InnoDB multi-connection tests
- Razorpay test-mode staging tests
- Production read-only observations
- Production changes

Never describe one category as proof of another. A mocked transaction queue does not prove real InnoDB lock behavior. A successful build does not prove payment correctness. A checksum does not prove a backup can be restored.

## Architecture and code standards
- Follow the repository's actual installed versions and conventions; inspect package.json and lockfile rather than assuming versions.
- Use strict TypeScript and server-side validation for all money, payment, identity, and authorization inputs.
- Money comparisons must use integer paise/minor units or a documented decimal-safe helper; avoid floating-point epsilon shortcuts.
- Enforce authorization on the server, not only by hiding UI controls.
- Treat webhook payloads as untrusted until signature-verified and reconciled against authoritative database state.
- Use transactions, mandatory row locks where required, conditional updates, idempotency, and unique constraints for financial state transitions.
- Do not invent payment configuration, UPI IDs, QR codes, legal terms, prices, or customer-facing promises.
- Avoid unrelated refactors during security fixes.

## Handover format
Every task ends with:
- Summary and status
- Workspace/branch/HEAD
- Files changed
- Tests/commands with exact results
- Security and data risks
- What was not tested
- Remaining blockers
- Explicit statement: production/GitHub/DB/secrets/payment side effects performed or not performed
- Recommended next step
