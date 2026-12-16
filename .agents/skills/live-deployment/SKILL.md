---
name: live-deployment
description: Controlled execution reference for deploying PrimeRides to Hostinger KVM VPS (AlmaLinux 10.2 at /opt/primerides/app, PM2 primerides-web, MySQL) and Apple/Google Mobile Stores (EAS), strictly requiring separate explicit owner authorization before any production action.
---

# PrimeRides Live Deployment Skill *(Authorization-Gated)*

> **Safety Gate:** Zero production SSH, PM2 restarts, database writes, schema migrations, Git pushes, EAS submits, or live Razorpay operations may execute without separate explicit owner authorization and clearance of `docs/ai/REMEDIATION_PLAN.md` Release Gates (`G-01..G-16` & `PR-REL-001`).

## Master References
- Topology & hard boundaries: `.agents/rules/team-operating-rules.md`
- Release gates & backup/restore checklist: `.agents/skills/release-gate/SKILL.md` and `docs/ai/REMEDIATION_PLAN.md`

## Production Web Topology (`201.18.199.9` — AlmaLinux 10.2)
1. **Application Path & Runtime:** `/opt/primerides/app` running PM2 process `primerides-web` on `127.0.0.1:3000` behind Nginx.
2. **Domain:** `https://new.primerides.in/` *(separate from legacy `primerides.in` / `www.primerides.in` PHP/Angular sites — never confuse them)*.
3. **Database Migrations:** Always audit read-only (`scripts/prod-payment-db-readonly-audit.sql` / `PR-DB-001`), verify fresh backup + isolated restore (`PR-OPS-001`), and apply **versioned Prisma migrations (`npx prisma migrate deploy`)** — never run ad-hoc `prisma db push` against production.
4. **Build & Reload (Only When Explicitly Authorized):**
   ```bash
   cd /opt/primerides/app
   npm run build
   pm2 reload primerides-web
   ```

## Mobile Store Builds (`apps/mobile` via Expo EAS)
```bash
cd apps/mobile
eas build --platform ios --profile production
eas submit --platform ios
eas build --platform android --profile production
```

## Pre-Flight Verification (`PR-REL-001`)
Require passing evidence before any release window:
- `npm test` (incl. `[MYSQL-CONC]` concurrency suite)
- `npm run check:all`
- `npm run lint` (`0` errors)
- `npm run test:layout` (`28/28`) & browser E2E
- `npm run build`
- `PR-SEC-001` `BLOCK RELEASE` cleared & independent review `GO`
