---
name: Private upload boundaries
description: Security decisions for private chat media and legacy uploads without ownership metadata.
---

Uploads use an authenticated same-origin byte endpoint rather than bearer presigned PUT URLs.

**Why:** Checking declared size/type when issuing a URL does not constrain the actual upload; the existing signing flow did not enforce those constraints. A server endpoint can enforce identity, byte limits, MIME allowlisting and one-time completion without trusting client assertions.

**How to apply:** Keep both URL issuance and the upload authenticated. Native image/audio elements need authenticated fetches with local blob URLs; never put session tokens in URLs.

Legacy uploads without ACL metadata may be read only through existing saved message references and current conversation membership; never assign their ownership from a caller-provided path.

**Why:** Older uploads have no trustworthy ownership metadata. Claiming ownership from a submitted path would turn the compatibility path into an authorization bypass.

**How to apply:** Keep orphan legacy files denied, and do not let legacy read authorization confer write or re-sharing permission. Enforce attachment ownership at message persistence, not only HTTP routes: WebSocket and scheduled writes must not create forged legacy references. Existing profile-image references may authorize signed-in reads only when there are no private-message references. New media stays private unless its owner deliberately publishes an unbound image as a profile picture. Retaining an existing legacy avatar during a profile edit is not a new publication or ownership claim.
