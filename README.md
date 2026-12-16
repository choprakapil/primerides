# PrimeRides — Luxury Car Rental Platform

A modular monolith combining:
- **Public Web & Customer Portal:** Next.js App Router (`src/app/`)
- **Protected Admin & Finance Operations Console:** Next.js (`src/app/admin/`)
- **Mobile App (iOS & Android):** React Native + Expo SDK 57 (`apps/mobile/`)
- **Shared Database Layer:** MySQL + Prisma (`prisma/schema.prisma`, `27` models)

---

## Quick Verification Scripts (`package.json`)

```bash
npm test              # Vitest suite (uses ./scratch/empty.js server-only stub)
npm run check:all     # TypeScript check across web and apps/mobile
npm run lint          # ESLint
npm run test:layout   # Admin static UI layout regression checks
npm run build         # Production Next.js build
```

---

## AI Coding-Agent Onboarding

All coding agents (Antigravity, OpenCode, Cline, Claude Code, Codex) follow the **single onboarding path** in [docs/ai/START_HERE.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/START_HERE.md) (which starts with [AGENTS.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/AGENTS.md) and [PROJECT_STATE.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/PROJECT_STATE.md)). Product scope (payments, website, customer portal, admin/CMS, mobile app, responsive design) is defined in [docs/PRODUCT_SCOPE.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/PRODUCT_SCOPE.md). Do not start from memory files under `docs/archive/` — they are historical only.

> **Environment Isolation Notice:** Production runs on `https://new.primerides.in/` (`/opt/primerides/app`, PM2 `primerides-web`). Do not confuse it with legacy `primerides.in` properties, and never run production/Git/DB mutations without explicit authorization. *(Original Antigravity V7 starter-pack documentation notes are preserved and attributed in `docs/ai/START_HERE.md`.)*
