# PrimeRides Engineering Roadmap

## Phase A — Establish agent operating system
- Add and validate workspace rules and skills.
- Confirm Antigravity discovers `.agents/skills/` and root `AGENTS.md`.
- Refresh project state from the actual isolated workspace.
- Record all active branches, commits, dirty files, and reports.

## Phase B — Finish payment hardening
- Review Step 2F.1 full report and actual diff.
- Independently inspect webhook capture, refund.processed, refund.failed, payment.failed, and refund.speed_changed.
- Close findings before staging.
- Preserve all prior hardening work; no reset/rebase/cleanup without explicit approval.

## Phase C — Database integrity
- Run the prepared production SQL audit in a read-only session.
- Review InnoDB engines, required indexes/unique constraints, duplicate refs, orphan rows, invalid amounts, refund attribution, and over-refunds.
- Do not repair production data in the audit phase.

## Phase D — Recovery and staging
- Create fresh application and database backups.
- Restore into an isolated environment and verify representative data.
- Validate real MySQL multi-connection lock contention.
- Run Razorpay test-mode checkout, callback, webhook retries, refunds, failure events, and ledger reconciliation.

## Phase E — Whole-platform audit
- Booking lifecycle and fare calculation
- Customer account and identity-document workflow
- Admin RBAC and audit logs
- Vehicle inventory, availability, and images/storage
- Notifications, email/SMS/WhatsApp configuration
- SEO, sitemap, robots, canonical, metadata, OG assets
- Performance, accessibility, browser/device regression
- Cron jobs, monitoring, logs, backup schedule, server security

## Phase F — Controlled release
- Independent release review
- Explicit user authorization
- Fresh backup and restore evidence
- Deployment and rollback runbook
- Deploy in a controlled window
- Smoke test and monitor
- Record final commit, release time, verification, and rollback status

## Future feature intake
Every new request goes through: product brief → technical design → risk review → implementation → QA → independent review → docs → release gate.
