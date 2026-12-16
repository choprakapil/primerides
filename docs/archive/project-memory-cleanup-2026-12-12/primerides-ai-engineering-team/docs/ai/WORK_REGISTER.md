# PrimeRides AI Work Register

Use one record per task. Keep it concise and link detailed reports.

| ID | Workstream | Owner | Status | Evidence / report | Blockers |
|---|---|---|---|---|---|
| PR-SEC-001 | Step 2F.1 webhook hardening | Payments + Backend | Awaiting verified report | Add report path | Review code and tests |
| PR-DB-001 | Production read-only payment DB audit | Backend + DBA reviewer | Not verified | Add sanitized SQL output | Operator execution |
| PR-OPS-001 | Backup and restore validation | DevOps | Not verified | Add restore log | Isolated restore target |
| PR-PAY-001 | Razorpay test-mode staging roundtrip | Payments + QA | Not verified | Add event/test evidence | Staging credentials/environment |
| PR-REL-001 | Release readiness review | Orchestrator + all leads | Blocked | Add signed checklist | Above blockers |

## Status vocabulary
- `not started`
- `in progress`
- `blocked`
- `ready for review`
- `verified`
- `released`

Never use `verified` without attached evidence.
