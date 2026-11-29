#!/bin/bash
set -euo pipefail
npm install --no-audit --no-fund
node scripts/ensure-invite-code-constraint.cjs
# Never automatically approve destructive schema changes.
node scripts/push-schema-noninteractive.cjs
