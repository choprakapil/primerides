---
name: independent-review
description: Performs adversarial, independent reviews of PrimeRides diffs for security, correctness, regressions, performance, and release blockers. Use after implementation and before acceptance.
---

# Independent Review Protocol

Review the actual diff and relevant surrounding code. Do not rely on the implementer's summary.

For each finding include severity (`critical`, `high`, `medium`, `low`), file/line, evidence, realistic failure/exploit scenario, and required fix.

Check:
- trust boundaries, authentication, authorization, input validation, secrets, PII
- transaction boundaries, lock ordering, stale reads, deadlocks, conditional claims
- money precision, payment/refund accounting, idempotency, uniqueness
- error handling, retries, webhook event ordering, notification timing
- backwards compatibility, schema assumptions, indexes, performance
- test quality, false confidence from mocks, missing negative cases
- scope creep and unrelated edits

Return one verdict:
- `APPROVE`
- `APPROVE WITH NON-BLOCKING NOTES`
- `REQUEST CHANGES`
- `BLOCK RELEASE`

A build passing does not override a critical/high finding.
