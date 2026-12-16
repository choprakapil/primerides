---
name: database-audit
description: Performs PrimeRides MySQL schema, data-integrity, index, engine, backup, and read-only production audits. Use for database investigations and migration readiness.
---

# Database Audit Procedure

- Identify exact DB/schema/environment without exposing credentials.
- Start with read-only queries. Do not run DDL/DML, migrations, `db push`, or repair scripts without explicit authorization.
- Verify InnoDB on tables involved in transactions and locks.
- Verify actual indexes/unique constraints, column types/lengths/nullability, foreign-key behaviour, and query plans.
- For payments, inspect duplicate transaction references, gateway refund IDs, orphan booking IDs, deleted bookings, invalid totals, refund attribution, over-refunds, and inconsistent statuses.
- Provide row counts and sanitized examples; redact names, phones, emails, tokens, and payment identifiers where possible.
- For backups, verify timestamp, scope, size, checksum, encryption/access controls, and offsite destination.
- A restore test must restore into an isolated non-production target and verify schema plus representative records.
- Report every query executed and classify findings as verified, suspected, or not checked.
