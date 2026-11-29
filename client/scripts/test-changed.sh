#!/bin/bash
# Runs only the end-to-end specs changed since a branch (default: origin/main), once.
# Usage: scripts/test-changed.sh [base-ref]
set -euo pipefail
cd "$(dirname "$0")/.."
base="${1:-origin/main}"
npx playwright test --only-changed="$base" --pass-with-no-tests
