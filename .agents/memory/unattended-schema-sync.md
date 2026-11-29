---
name: Unattended schema sync
description: Drizzle CLI behavior that can falsely report successful post-merge setup.
---

Do not treat `drizzle-kit push --force` as reliably unattended or its zero exit status as proof that changes were applied.

**Why:** The installed Drizzle CLI prompts about truncating populated tables before adding unique constraints, even with `--force`. Closed stdin can cause it to exit with status zero at that prompt without applying changes.

**How to apply:** Require an explicit completion message for unattended schema sync. Reconcile known equivalent index/constraint definitions without deleting row data; fail for unexpected interactive or destructive changes rather than sending blind answers to prompts.
