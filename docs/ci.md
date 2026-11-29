# Continuous integration

Two GitHub Actions pipelines check every push and pull request:

| Pipeline | Runs when these change | What it checks |
| --- | --- | --- |
| `.github/workflows/server-ci.yml` | `server/**` | API: schema vs migrations, types, lint, build, unit + integration tests on PostgreSQL, `npm audit`, banned-API grep |
| `.github/workflows/client-ci.yml` | `client/**`, `server/**` | Website: lint, types, unit tests, translations, and the Playwright end-to-end tests (which run the real API) |

## client-ci jobs

```text
check ──► e2e ──► burn-in (pull requests and weekly) ──► report (always)
```

- **check:** `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run i18n:check`. A few minutes; everything else waits for it.
- **e2e:** a PostgreSQL 18 service on port 5434, then `npm run test:e2e` with `CI=1`.
  - The test run builds its own throwaway stack (`client/e2e/README.md`).
  - `CI=1` gives each test one retry and makes `test.only` fail the run.
  - The job counts the tests Playwright discovers before the run and fails if fewer ran, so a suite that silently stopped running part of itself can't pass.
- **burn-in:** finds flaky tests.
  - On a pull request, every spec changed against the base branch runs 5 times with no retries.
  - Every Sunday at 02:00 UTC, the whole suite runs 10 times.
  - One failure fails the job.
- **report:** a summary table in the run page; it fails the run if a required job failed.

No sharding: the suite takes about a minute on one machine and shares one database by design, so extra machines would only add start-up time. Revisit if it grows past ~10 minutes (Playwright's `--shard`, one database per machine).

## When it fails

- Open the run, then the **e2e-report** (or **burn-in-failures**) artifact. Every failed test keeps a trace (`npx playwright show-trace <file>`), a screenshot and a video, kept for 30 days.
- A test that passed only on its retry is marked **flaky** in the report. Treat it as a bug, not noise.
- Reproduce locally (Git Bash):

| Script | Runs |
| --- | --- |
| `client/scripts/ci-local.sh` | the whole client pipeline, in CI order |
| `client/scripts/test-changed.sh [base]` | only the specs changed since `base` (default `origin/main`) |
| `client/scripts/burn-in.sh [repeats] [base]` | the burn-in, as CI runs it |

All three need the test database: `cd server && npm run db:up`.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| e2e fails at start with a port in use | Only possible locally: free 3100 / 4100, or set `E2E_BASE_URL` / `E2E_API_URL`. |
| `Could not read the test count from playwright --list` | A spec failed to load (syntax or import error). Run `npx playwright test --list` locally. |
| `Not every discovered test ran` | A test was skipped, or the run stopped early. Check the report for skipped tests and the log for a crash. |
| Burn-in fails but e2e passed | A flaky test: it passed once and failed on repeat. Fix the cause (usually a missing wait on a visible state) before merging. |
| `npm ci` fails | `package-lock.json` is out of date with `package.json`: run `npm install` locally and commit the lock file. |

## Secrets

None are needed: see `docs/ci-secrets-checklist.md`.

## Status badges

Add to the main README once the pipelines run on `main`:

```markdown
![client-ci](https://github.com/bendoza77/mani-development/actions/workflows/client-ci.yml/badge.svg?branch=main)
![server-ci](https://github.com/bendoza77/mani-development/actions/workflows/server-ci.yml/badge.svg?branch=main)
```
