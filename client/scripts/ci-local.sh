#!/bin/bash
# Runs what client-ci.yml runs, in the same order, on this machine (Git Bash on Windows works).
# Needs the test PostgreSQL: `cd server && npm run db:up`. Run from anywhere.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== Lint, types, unit tests, translations"
npm run lint
npx tsc --noEmit
npm test
npm run i18n:check

echo "== End-to-end (Playwright), as CI runs it"
discovered=$(npx playwright test --list --reporter=list | sed -n 's/^Total: \([0-9][0-9]*\) tests\{0,1\} in .*/\1/p')
CI=1 npm run test:e2e
executed=$(node -e 'const tag = require("fs").readFileSync("test-results/junit.xml", "utf8").split("<testsuites")[1].split(">")[0]; const n = (a) => Number((tag.match(new RegExp(" " + a + "=\"([0-9]+)\"")) || [])[1]); console.log(n("tests") - n("skipped"))')
echo "Discovered $discovered tests, ran $executed."
[ "$executed" = "$discovered" ] || { echo "Not every discovered test ran."; exit 1; }

echo "== All client checks passed"
