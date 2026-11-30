#!/bin/bash
# Flaky-test check, as client-ci.yml's burn-in job runs it: the specs changed since a branch run
# N times with no retries; any failure means a flaky test.
# Usage: scripts/burn-in.sh [repeats] [base-ref]   (defaults: 5, origin/main)
set -euo pipefail
cd "$(dirname "$0")/.."
repeats="${1:-5}"
base="${2:-origin/main}"
CI=1 npx playwright test --only-changed="$base" --repeat-each="$repeats" --retries=0 --pass-with-no-tests
