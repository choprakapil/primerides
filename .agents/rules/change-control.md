---
trigger: always_on
description: PrimeRides change-control, isolated workspace, testing, evidence, and production deployment boundaries.
---

# Change Control

- Inspect `git status`, branch, HEAD, workspace path, and existing diffs before editing.
- Preserve user changes. Never reset, clean, force checkout, or overwrite unknown work.
- Work only in the explicitly designated workspace.
- Do not deploy, push, merge, migrate, modify production environment variables, or touch production data unless separately authorized.
- Run targeted tests and the full relevant validation suite; capture actual exit codes.
- Record test count and warnings. Do not suppress or relabel existing warnings as new passes.
- Have a separate reviewer inspect the final diff.
- Backup checksum is not restore validation. Mock concurrency is not real DB concurrency.
- If requirements conflict or the environment differs from documented assumptions, stop and report.
