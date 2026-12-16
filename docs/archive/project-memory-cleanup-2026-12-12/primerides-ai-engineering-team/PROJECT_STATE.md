# PrimeRides — Current Project State (Refresh Before Each Task)

This is a working snapshot, not a substitute for inspecting the current workspace and production state.

## Environments
- Live site: https://new.primerides.in/
- VPS app directory: /opt/primerides/app
- PM2 app: primerides-web
- Local Mac is primary development environment.
- GitHub: choprakapil/primerides, main
- No verified automatic deployment/sync.

## Payment hardening history
- Step 2B commit: `21d916b`
- Step 2C commit: `4e8b4dd`
- Step 2D/2E/2F changes were reported as uncommitted in isolated workspace `/Users/apple/Downloads/Primerides/primerides-step2a`, branch `step2a/reconciled-payment-security`.
- At last known report, HEAD remained `4e8b4dd`; verify current state before acting.
- Step 2F report claimed 42 test files / 271 tests, `check:all` and build passed, with 756 lint warnings and zero errors.
- Step 2F.1 added webhook locking, in-transaction re-reads, invalid-total rejection, metadata preservation, capture/refund race tests. A report/result must be reviewed before accepting it.
- No Step 2F.1 completion, production SQL audit results, restore test, or Razorpay staging roundtrip should be assumed unless evidence is present.

## Known release blockers / operational unknowns
1. Production read-only payment DB audit results not yet evidenced in this snapshot. Verify InnoDB engines, indexes/unique constraints, duplicate refs, historical anomalies, refund attribution, and amount validity.
2. Step 1A fresh backup and restore validation not evidenced. Archive checksum alone is insufficient.
3. Real MySQL multi-connection transaction/row-lock behaviour not yet proven by mocked tests.
4. Razorpay test-mode staging checkout, capture, webhook retry, refund, and failure event roundtrip not yet evidenced.
5. Production env previously reported Razorpay TEST key prefix and `NEXT_PUBLIC_SITE_URL=http://localhost:3000`; re-verify securely before release.
6. Historical DB has no `_prisma_migrations` table in prior audit; do not introduce migration strategy or schema writes without explicit review.
7. Legacy cron `/api/v1/cron/cleanup-storage` was reported missing; static bearer token was found in cron configuration. Requires separate security/operations review.
8. SEO config previously had localhost sitemap/robots and incomplete metadata/canonical/OG setup.
9. Production-only assets (including car images and storage/uploads) must be preserved in any source sync.

## Current rule
Before any task, refresh this document from actual files/reports. Mark each item `verified`, `not verified`, `blocked`, or `resolved` with evidence and date. Do not carry stale assumptions forward.
