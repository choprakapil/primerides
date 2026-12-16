# [MYSQL-CONC] Isolated Concurrency Harness (Phase 3G)

Repeatable, isolated real-MySQL concurrency tests for WS1 acceptance.
This harness **never touches** the developer's existing MySQL service or
any pre-existing database: it initializes a throwaway datadir in the
system temp area and runs its own `mysqld` on `127.0.0.1:33307`.

## Run

```bash
bash mysql-conc/setup.sh        # init datadir + start mysqld + synthetic schema
MYSQL_CONC_URL="mysql://root@127.0.0.1:33307/conc_harness" \
  npx vitest run __tests__/mysql-conc.test.ts
bash mysql-conc/teardown.sh     # stop mysqld (datadir retained; delete manually if desired)
```

Without `MYSQL_CONC_URL` the real-DB suite skips itself — it can never
accidentally hit the dev database from `vitest.config.ts`. The URL guard
parses the URL and requires `localhost`/`127.0.0.1`, port `33307`, database
`conc_harness`, and no query/hash redirect parameters.

## Covers (real dual-connection InnoDB)

1. Conditional claim — exactly one winner among competing transactions.
2. Reset-token single-use under concurrent consumption (WS6.1 pattern).
3. Duplicate `transaction_ref` — unique constraint admits exactly one.
4. Rollback atomicity — no partial writes after failure.
5. Fail-closed locking — contender times out (1s `innodb_lock_wait_timeout`)
   instead of silently succeeding.
6. Reproducibility — single-winner invariant across 5 fresh races.

## Environment & limitations

- MySQL **8.4.11** (Homebrew, macOS arm64), InnoDB, fresh datadir.
- Synthetic schema only (`schema.sql`): bookings/payments/password_reset_tokens
  reduced to exercised columns. **Not** the project migrations; results prove
  transaction/locking *patterns*, not full-schema behavior.
- Requires `mysqld`/`mysql`/`mysqladmin` on PATH. No Docker, no packages,
  no network, no credentials (root socket/loopback, empty password,
  ephemeral instance only).
- Mocked suites remain the norm elsewhere; this harness is the only
  real-DB evidence source and gates WS1 lock claims (G‑07/G‑08).
