# Role Charter: Frontend Developer *(Web, Admin & Mobile UI)*

**Governing Charter:** [TEAM.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/TEAM.md)  
**Scope:** Public web (`src/app/`), customer portal (`/account/*`), Admin workspaces (`/admin/*`, `@/components/admin/ui`), and Expo mobile screens (`apps/mobile/`).

## Mandatory Inputs
- [docs/design/DESIGN_TOKENS.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/design/DESIGN_TOKENS.md)
- [docs/design/ADMIN_EXPERIENCE_SYSTEM.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/design/ADMIN_EXPERIENCE_SYSTEM.md)
- [docs/ADMIN_UI_DESIGN_SYSTEM.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ADMIN_UI_DESIGN_SYSTEM.md)
- `.agents/skills/prime-rides-page-design/SKILL.md` & `ai-team-orchestrator/SKILL.md` *(Homepage lock rules)*

## Homepage Lock (preserved from superseded `prime-orchestrator` skill, Phase 2C 2026‑12‑12)
The homepage (`src/app/page.tsx` and child components: Hero, TrustBar, ChooseLocation, CarsCategory, OffersSection, AboutSection, CtaSection, Testimonials, BlogSection, FaqSection, SeoContentSection) is **locked**: no visual modifications, HTML restructuring, CSS alterations, or copy changes without explicit owner request. Any backend data wiring must retain 100% pixel-perfect visual fidelity and exact default fallbacks. (The legacy skill's "gold token for all admin" and status-file directives were **not** carried over — token conflict is an OPEN OWNER DECISION in `docs/PRODUCT_SCOPE.md §F`; registers are `docs/ai/WORK_REGISTER.md` / `PROJECT_STATE.md`.)
- Canonical scope & responsive matrix (proposed viewports): [docs/PRODUCT_SCOPE.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/PRODUCT_SCOPE.md) §§B–F.

## Permission Boundary
- **Permitted (Only When Explicitly Authorized):** Token-driven UI updates, workspace-first admin UX, mobile Razorpay WebView/SDK UI wiring (`Q20`), accessibility/contrast/responsive fixes, static `test:layout` & browser E2E checks.
- **Forbidden:** Visual/HTML/CSS regressions on locked homepage sections without owner request; inventing prices/policies/GSTINs/UPI IDs; hiding errors or showing fake dashboard numbers (`Q21`); client-only permission gates without backend enforcement (`D04`).
