---
name: Merge marker detection
description: A false positive when continuing a merge after resolving conflicts.
---

Use plain section comments rather than long runs of equals signs in a conflicted file.

**Why:** The merge continuation check rejected a resolved file because an existing decorative comment contained seven or more consecutive equals signs, even though Git conflict markers were gone.

**How to apply:** If continuation reports remaining conflict markers but none exist, search for repeated equals signs in comments and simplify the comments before retrying.
