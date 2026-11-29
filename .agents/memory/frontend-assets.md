---
name: Required frontend assets
description: Why runtime assets must not depend on the ignored upload directory.
---

Keep required frontend assets in tracked application source rather than relying on uploaded files remaining in the workspace.

**Why:** The global Git ignore excludes uploaded assets. A task completion pass removed that ignored directory, breaking a static logo import even though a build had succeeded immediately beforehand.

**How to apply:** When code imports an uploaded image, copy the required image to a tracked source asset directory and import that copy. Verify that the copied asset is included in Git before completing the task.
