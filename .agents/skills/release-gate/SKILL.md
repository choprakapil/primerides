---
name: release-gate
description: Determines whether a PrimeRides change is safe for staging or production and prepares rollback, backup, monitoring, and release evidence. Use before any release.
---

# Release Gate

A production release is `NO-GO` if any applicable item is missing:

1. Approved scope and explicit production release authorization.
2. Clean, reviewed source diff and known commit/branch.
3. Full tests, type/check scripts, lint review, production build.
4. Independent security/code review with no unresolved critical/high findings.
5. Production read-only DB audit reviewed; schema/index assumptions verified.
6. Fresh backup with isolated restore validation.
7. Staging validation for critical customer flows, especially Razorpay test-mode checkout, callback, webhook retry, refund, and failure.
8. Environment configuration verified without exposing secrets.
9. Deployment plan, asset/storage preservation plan, rollback trigger, and rollback procedure.
10. Post-release smoke tests, logs/metrics monitoring, and named operator.

Separate staging readiness from production readiness. Do not infer either from a green build.
