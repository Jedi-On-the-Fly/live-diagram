#!/usr/bin/env bash
# test/ci-local.sh — live-diagram's CI. It runs on this machine before a merge; there is no GitHub CI.
#
# Installs the dependencies when missing; dist/ must match a fresh build; the size budget; the unit
# tests; the browser tests (Playwright's Chromium).
# Prints one line per step and exits non-zero if any failed.
set -u
cd "$(cd "$(dirname "$0")/.." && pwd)"
FAILED=0
step() { local name="$1"; shift; echo "── $name"; if "$@"; then echo "✓ $name"; else echo "✗ $name"; FAILED=1; fi; }
[ -d node_modules ] || npm ci --no-audit --no-fund
built() { npm run build && git diff --exit-code dist/ || { echo "dist/ is out of date — run npm run build and commit"; return 1; }; }
step "build (dist matches src)" built
step "size budget" npm run size
step "unit tests" npm test
step "browser tests" npm run test:browser

exit $FAILED
