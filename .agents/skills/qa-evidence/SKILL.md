---
name: qa-evidence
description: Designs and runs PrimeRides regression tests, payment lifecycle tests, browser checks, and evidence-based quality gates. Use before accepting code changes or release candidates.
---

# QA and Evidence Procedure

1. Read acceptance criteria and inspect tests before editing them.
2. Build a test matrix: happy path, invalid input, boundaries, permissions, replay, duplicate, stale state, concurrent requests, failure/timeout, and recovery.
3. Avoid tests that only restate implementation details or mock the exact expected result.
4. For concurrency, label evidence precisely:
   - mocked serialization
   - local MySQL single connection
   - real MySQL multiple connections with independent transactions
5. For webhook tests, verify raw-body signature, malformed payload, wrong association, wrong amount/currency, retry idempotency, late events, and metadata preservation.
6. Run targeted tests, full tests, type/check scripts, lint, build, and diff checks where available.
7. Record exact command, exit code, test count, skipped tests, flaky tests, and warnings.
8. Do not change a test merely to make an unsafe implementation pass.
9. Return `PASS`, `FAIL`, or `INSUFFICIENT EVIDENCE`; explain why.
