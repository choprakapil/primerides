# PrimeRides — Production Deployment & Rollback Runbook (`GOV-06`)

**Status:** **`DRAFT / PRE-RELEASE BLOCKED (`BLOCK RELEASE`)`** — Framework documented from repository-verified facts only. Live VPS pre-flight unknowns, `PR-OPS-001` restore validation, and explicit owner release authorization remain **REQUIRED** before any production use.  
**Last Updated:** `2026-12-12`  
**Authorities:** [AGENTS.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/AGENTS.md), [TEAM.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/TEAM.md), `.agents/rules/team-operating-rules.md`, `.agents/skills/release-gate/SKILL.md`, `.agents/skills/live-deployment/SKILL.md`, [docs/ARCHITECTURE.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ARCHITECTURE.md)

> **Hard Safety Boundary:** Do NOT SSH into production, run database writes/migrations, execute `npm run build` / `pm2 reload` on the VPS, or perform rollback actions without explicit separate owner authorization and an assigned named human operator.

---

## 1. Verified Infrastructure Baseline (`201.18.199.9`)

Only facts directly verified in canonical repository documentation (`AGENTS.md`, `docs/ARCHITECTURE.md`, `.agents/rules/team-operating-rules.md`, `.agents/skills/live-deployment/SKILL.md`) are stated below:

| Component | Verified Fact | Isolation / Safety Constraint |
|---|---|---|
| **Production URL** | `https://new.primerides.in/` | Strictly separate from legacy PHP/Angular `primerides.in` / `www.primerides.in`. |
| **VPS Host & OS** | `201.18.199.9` (**AlmaLinux 10.2**) | Do not follow superseded Debian/Ubuntu (`apt`, `/var/www/primerides`) examples in `.agents/LIVE_DEPLOYMENT_PLAYBOOK.md`. |
| **App Directory** | `/opt/primerides/app` | Build & reload reference in `.agents/skills/live-deployment/SKILL.md`: `cd /opt/primerides/app && npm run build && pm2 reload primerides-web`. |
| **Runtime Process** | PM2 app `primerides-web` (`127.0.0.1:3000`) behind Nginx | No verified multi-worker PM2 cluster test has run (`NEW-G03-09A`). |
| **Database** | MySQL via Prisma ORM (`prisma/schema.prisma`, `27` models) | Production migrations MUST use versioned `npx prisma migrate deploy` — **NEVER `prisma db push`**. |
| **Private & Public Assets** | `/opt/primerides/app/storage/documents` (KYC) & `/opt/primerides/app/public/uploads` | Not version-controlled; must NEVER be deleted, overwritten, or reset during deploy or rollback. |
| **Source Control Sync** | `https://github.com/choprakapil/primerides` (`main`) | **No verified automatic Mac -> GitHub -> VPS sync exists.** |

---

## 2. Explicit Operational Unknowns (`NOT VERIFIED` — Verify Read-Only Before Any Release Window)

Do **not** guess or invent the missing operational details below; the named operator must confirm each item read-only prior to `PR-REL-001` sign-off:

1. **VPS Artifact Layout (`NOT VERIFIED`):** Whether `/opt/primerides/app` is a Git clone, tarball deployment, or symlinked release directory, and how the prior working release artifact (code + `.next`) is preserved on disk.
2. **Storage Mount / Symlink Layout (`NOT VERIFIED`):** Whether `/opt/primerides/app/public/uploads` and `/opt/primerides/app/storage/documents` are directories inside `/opt/primerides/app` or symlinks to an external path.
3. **AlmaLinux Nginx & Systemd Service Details (`NOT VERIFIED`):** Exact Nginx site/vhost file path on AlmaLinux 10.2, SELinux contexts, file-ownership user/group (`nginx` vs `primerides` vs `root` — note `docs/VPS_STORAGE_STRATEGY.md` uses non-AlmaLinux `www-data` examples), and exact MySQL systemd unit name.
4. **Backup Location & Retention (`NOT VERIFIED`):** Exact backup directory path, automated cron status, and remote off-box backup destination on `201.18.199.9` (`docs/VPS_STORAGE_STRATEGY.md` `/var/backups/primerides` is an unverified recommendation template).
5. **Production Schema State (`NOT VERIFIED` — Gate `G-05`):** Actual `_prisma_migrations` history, `ENGINE=InnoDB`, constraints, and data health (`scripts/prod-payment-db-readonly-audit.sql` `NOT RUN`; `GAP-DB-09` notes `21` init-migration tables vs `27` schema models).
6. **Recovery Guarantees (`NOT VERIFIED` — Gate `G-06`):** **No RTO or RPO recovery guarantee exists** until `PR-OPS-001` completes a fresh backup **and** an isolated non-production restore test with schema + row-count verification.
7. **Post-Deploy / Post-Rollback Health Endpoint (`NOT VERIFIED`):** Canonical health check URL and automated smoke checklist (`docs/VPS_STORAGE_STRATEGY.md` references unverified `primerides.com/api/health`).

---

## 3. Mandatory Pre-Release Gates (Must Pass Before Deployment — Zero Exceptions)

Per `.agents/skills/release-gate/SKILL.md`, [docs/ai/REMEDIATION_PLAN.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/REMEDIATION_PLAN.md) (`PR-REL-001`), and [docs/ai/ACCEPTANCE_EVIDENCE.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/ACCEPTANCE_EVIDENCE.md) §4, a production deployment is **`NO-GO`** unless ALL of the following hold:

1. **Owner Authorization & Operator:** Separate explicit written owner authorization for the exact commit/release window and a named human operator.
2. **Security & Test Closure:** `PR-SEC-001` `BLOCK RELEASE` cleared (`WS1–WS12` w/ **coupled `WS2+WS3`** verified), independent review `GO`, and Gates `G-01..G-16` (`G-04..G-15` currently `OPEN/BLOCKED`) passed.
3. **Pre-Release Read-Only DB Audit (`G-05` / `PR-DB-001`):** Expanded `scripts/prod-payment-db-readonly-audit.sql` executed read-only and reviewed clean.
4. **Pre-Release Backup + Isolated Restore Proof (`G-06` / `PR-OPS-001`):** Fresh production DB backup (`mysqldump`), `public/uploads`, and `storage/documents` captured **and** verified via isolated non-production restore. *(Archive checksum alone is insufficient — `.agents/rules/change-control.md`.)*
5. **Rollback Checkpoint Captured:** Known-good pre-release revision ID/tag, `.next` / app artifact snapshot path (per Unknown #1), PM2 process state, and schema migration revision recorded before applying new changes.
6. **Secret Verification (`G-10`):** Production `.env` verified (`rzp_live_`, non-`"placeholder"` `RAZORPAY_WEBHOOK_SECRET`, non-empty `CRON_SECRET`, `NEXT_PUBLIC_SITE_URL=https://new.primerides.in`, `ADMIN_ALERT_EMAIL`) without printing secret values.

---

## 4. Rollback Triggers (Immediate Halt & Rollback Decision)

Trigger rollback immediately if **any** of the following occur during deployment or post-release monitoring:

- `pm2` fails to reload `primerides-web` cleanly on `127.0.0.1:3000` or enters a restart loop.
- `https://new.primerides.in/` returns sustained `5xx` errors or Nginx upstream failures.
- Customer checkout (`/api/v1/payments/create-order`, `/verify`), Razorpay webhook HMAC/persistence (`/api/v1/payments/webhook`), booking transitions, or admin/customer login fails smoke verification.
- Any evidence of payment-ledger discrepancy, unauthorized access, or broken `/storage/documents` / `/public/uploads` access.
- `npx prisma migrate deploy` fails mid-release *(NEVER run `prisma db push` as a workaround)*.

---

## 5. Rollback Execution Framework *(Pre-Flight Verification Required)*

### Critical Invariants During Any Rollback
- **Preserve User Uploads & KYC Files:** Never overwrite, delete, or `clean` `/opt/primerides/app/public/uploads`, `/opt/primerides/app/storage/documents`, or production `.env`.
- **Never Suppress Financial Anomalies:** If live customer traffic reached the new release before rollback, preserve gateway webhook/audit evidence and trigger Finance reconciliation (`Q3` / `D01` / `D02`) for the incident window rather than deleting payment rows.
- **No Unverified Destructive SQL:** Never run manual `DROP`, `TRUNCATE`, or ad-hoc `ALTER` statements on production without owner sign-off and isolated backup restore verification.

### Path A — Code-Only Rollback *(No Prisma Schema Migration or Data Mutation Applied)*
1. **Confirm Trigger & Authorize Execution:** Named operator logs incident timestamp, trigger, and rollback target revision.
2. **Capture Triage Evidence:** Record `pm2` status and recent error logs prior to restarting.
3. **Restore Prior Known-Good App Revision:** Restore the pre-release verified `/opt/primerides/app` code/artifact checkpoint (mechanism confirmed under §2 Unknown #1) while verifying `.env`, `public/uploads`, and `storage/documents` remain intact.
4. **Rebuild & Reload Verified Baseline:** Execute the verified `.agents/skills/live-deployment/SKILL.md` sequence on the restored revision:
   - `cd /opt/primerides/app`
   - `npm run build` *(if source-based deploy; skip only if pre-built prior artifact was atomically restored)*
   - `pm2 reload primerides-web`
5. **Post-Rollback Smoke Verification:** Confirm `primerides-web` online on `127.0.0.1:3000`, `https://new.primerides.in/` HTTP `200`, auth/booking/payment read paths clean, and upload/KYC routes serving normally.

### Path B — Schema-Impacting or Data-Corrupting Rollback *(When `npx prisma migrate deploy` or Data Writes Occurred)*
1. **Halt Conflicting Writes Immediately:** Stop `primerides-web` cleanly so no further application writes occur while DB state is inconsistent with code. *(Note: Razorpay retries unacknowledged webhooks — any window events must be reconciled from Razorpay dashboard/API after recovery.)*
2. **Do Not Use Ad-Hoc `prisma db push` or Improvised `DROP` SQL:** Prisma forward migrations are not automatically reversible.
3. **Restore Pre-Release Verified Backup (`PR-OPS-001` Checkpoint):** Using the operator-verified MySQL credentials/backup path confirmed prior to release, restore the pre-release `mysqldump` snapshot (and `uploads`/`documents` archives only if filesystem corruption occurred) into production MySQL after confirming disk space and backup integrity.
4. **Restore Prior Application Revision & Reload:** Restore the known-good pre-release app revision under `/opt/primerides/app` and bring `primerides-web` back up (`pm2 reload primerides-web` / PM2 start per verified config).
5. **Post-Restore Audit & Finance Reconciliation:** Verify row counts, `_prisma_migrations` consistency, `scripts/prod-payment-db-readonly-audit.sql`, and reconcile any payment/webhook events from the brief incident window via Finance SLA (`Q3`).

---

## 6. Required Owner Approvals & Sign-Off Before Active Use

- [ ] Owner sign-off on verified answers to §2 Unknowns `#1–#7` from read-only VPS inspection.
- [ ] Named operator assigned + explicit written deployment/rollback authorization (`PR-REL-001`).
- [ ] Completed `PR-OPS-001` isolated DB + asset backup/restore log attached in [docs/ai/ACCEPTANCE_EVIDENCE.md](file:///Users/apple/Downloads/Primerides/primerides-step2a/docs/ai/ACCEPTANCE_EVIDENCE.md).
- [ ] Owner decision on whether legacy `.agents/LIVE_DEPLOYMENT_PLAYBOOK.md` and `docs/VPS_STORAGE_STRATEGY.md` example discrepancies (`primerides.com`, `Ubuntu`, `/var/www/primerides`) are archived under **Phase 2C** or patched separately.
