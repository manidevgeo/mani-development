---
stepsCompleted: ['step-01-preflight', 'step-02-generate-pipeline', 'step-03-configure-quality-gates', 'step-04-validate-and-summary']
lastStep: 'step-04-validate-and-summary'
lastSaved: '2026-11-30'
---

## Step 1 — Preflight

- Git repository with remote `origin` on github.com.
- Test stack: **fullstack** (`client/` Next.js 16 with `playwright.config.ts`; `server/` Express 5 with `vitest.config.ts`).
- Frameworks present: Playwright 1.65.1 (client e2e, 11 tests + sign-in setup), node:test (client unit, `npm test`), Vitest 5.1.1 (server unit + integration).
- Local runs: client `npm test` 59/59, `npm run i18n:check` passed (2026-11-30); Playwright suite 12/12 twice (2026-11-30, commit 3f9784d). Server suite green earlier today (worker crashes only from the local Node 24.15 bug, reruns passed).
- CI platform: **github-actions** (existing `.github/workflows/server-ci.yml`; remote on github.com). Decision: add a separate `client-ci.yml` (path-filtered to `client/**` plus the server files the end-to-end stack runs); `server-ci.yml` is left unchanged.
- Environment: Node from `client/.nvmrc` (24.22.3, same as `server/.node-version`); npm with `package-lock.json` in each app for caching.
- TEA flags: `tea_use_playwright_utils` true but the package was declined (framework run 2026-11-30) and is not installed → burn-in uses plain Playwright (`--repeat-each` on changed specs), not `runBurnIn`. `tea_use_pactjs_utils` true but no contract tests exist → no contract jobs.

## Step 2 — Pipeline

- Execution mode: sequential. File: `.github/workflows/client-ci.yml` (named after the existing `server-ci.yml` instead of the template's `test.yml`).
- Triggers: push and pull_request on `client/**`, `server/**` (the e2e stack runs the API), the workflow file; weekly schedule (Sun 02:00 UTC) for burn-in. `permissions: contents: read`; concurrency cancels superseded runs.
- Jobs: `check` (npm ci, lint, tsc, unit, i18n) → `e2e` (PostgreSQL 18 service on 5434, server `npm ci` + `prisma generate`, client `npm ci`, cached Chromium, `npm run test:e2e` with `CI=1`, report + results uploaded unless cancelled) → `burn-in` (PR: `--only-changed=origin/<base>` ×5, no retries, pass with no tests; schedule: full suite ×5) → `report` (step summary; fails if a required job failed).
- Deviations from the template: no sharding (suite ~1.3 min on one shared database by design; extra machines would add only start-up); no contract job (no contract tests); burn-in uses plain Playwright (playwright-utils declined).
- Security: the one event value used in a `run:` block (PR base ref) goes through `env:` with the required comment; job results go through `env:` too.
- Local evidence: YAML parses (4 jobs); `eslint .` clean as CI runs it; `CI=1 npm run test:e2e` 12 passed (1.3 min); PR burn-in command with `--repeat-each=3` 34 passed (3.0 min), no flakes.

## Step 3 — Quality gates and notifications

- Knowledge: `ci-burn-in.md` (plain Playwright branch; playwright-utils not installed, so selection is `--only-changed`, which reruns everything when config or shared files change: accepted).
- Burn-in: on pull requests the changed specs run 5 times with no retries; weekly the whole suite runs 5 times. Any failure fails the job and the run.
- Gates: every end-to-end test must pass, stricter than the test design's P0 100% / P1 ≥95% (all 11 are P0–P2 journeys; a single failure blocks). CI retries once (`CI=1`), so a test that passes only on retry shows as flaky in the report while burn-in runs with no retries. `test.only` fails the run (`forbidOnly`). No `continue-on-error` on any test step.
- Count gate: tests discovered (`--list --reporter=list`, before the run so it can't overwrite `junit.xml`) must equal tests that ran (`junit.xml` tests − skipped). Checked locally: 12 = 12 passes; a mismatch fails. Found and fixed while checking: `--list` with the configured reporters overwrites `junit.xml` with 12 skipped tests.
- Notifications: GitHub's built-in failure e-mail to whoever triggered the run, plus the step summary pointing to the `e2e-report` / `burn-in-failures` artifacts (trace, screenshot, video per failure). No Slack: it would need a webhook secret; optional later.
- Traceability / nfr-assess before release: not wired (optional; run `bmad-testarch-trace` / `bmad-testarch-nfr` before launch).

## Step 4 — Validation and summary

- Checklist gaps closed: weekly burn-in 10 repeats (PR 5); Playwright cache restore-keys; report uploaded on failure only; helper scripts `client/scripts/{ci-local,test-changed,burn-in}.sh` (mode 100755, bash syntax checked); `docs/ci.md` (jobs, failures, local reproduction, troubleshooting, badges) and `docs/ci-secrets-checklist.md` (no secrets needed); `.gitattributes` keeps `*.sh` on LF (`core.autocrlf` is on); client ESLint now ignores every `.next-*` build folder, so `npm run lint` passes locally too (it failed before on `.next-build` / `.next-qa`).
- Documented deviations: no sharding; PR burn-in 5 repeats; artifact names unique per job (no shards).
- Evidence: YAML parses (jobs check, e2e, burn-in, report; triggers push, pull_request, schedule); `client/scripts/ci-local.sh` passed end to end (lint, tsc, unit 59/59, i18n, e2e 12/12, count gate 12 = 12).
- Not done (needs a push): first run on GitHub, cache-hit and timing checks.
