# PrimeRides Decision Log

Record durable decisions with date, owner, rationale, and affected areas.

| Date | Decision | Rationale | Owner | Revisit condition |
|---|---|---|---|---|
| 2026-12-03 | Keep production isolated from routine agent work | Avoid accidental live data, payment, or availability impact | Project owner | Explicit controlled release authorization |
| 2026-12-03 | Use `.agents/skills/` for reusable procedures and `AGENTS.md` for always-on rules | Matches current Antigravity customization model | Engineering | If IDE changes discovery conventions |
| 2026-12-03 | Require independent review and evidence-based release gates | Tests/build alone do not establish production safety | Engineering | Never waive for payment/security changes |

Add decisions; do not silently rewrite history.
