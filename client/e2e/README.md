# End-to-end tests (Playwright)

Browser tests of the website and its two page editors (the admin form and the in-place live editor). They follow the page-history test design: `_bmad-output/test-artifacts/test-design-epic-page-version-history.md` (journeys E-01 to E-08).

## Setup (once)

1. Node 24 (see `client/package.json` engines) and `npm install` in `client/` and `server/`.
2. Install the test browser: `npx playwright install chromium` (in `client/`).
3. Start the test PostgreSQL: `cd server; npm run db:up` (Docker, port 5434).

## Running

All from `client/`:

| Command | What it does |
| --- | --- |
| `npm run test:e2e` | Runs every test, headless, one at a time |
| `npx playwright test e2e/page-history/reset.spec.ts` | One file |
| `npx playwright test -g "E-03"` | Tests whose title matches |
| `npx playwright test --headed` | Watch the browser |
| `npx playwright test --debug` | Step through with the inspector |
| `npm run test:e2e:report` | Open the last HTML report (traces, screenshots and videos of failures) |

Each run starts its own throwaway stack, so your dev servers and their data are never touched:

- **Database** `mani_e2e_test` on the test PostgreSQL: dropped, recreated and migrated by `server/scripts/e2e-setup.ts`, with one test admin. The built-in pages therefore start as their original launch versions.
- **API** on `http://localhost:4100` (`npm run e2e:serve` in `server/`, local photo storage in the temp folder).
- **Website** on `http://localhost:3100` (`next dev` with its own build folder `.next-e2e`).

Ports 3100 and 4100 must be free; the run fails rather than reusing whatever is there. The first run takes longer while `next dev` compiles.

Every value has a default in `e2e/support/env.ts` and can be overridden with the environment variable of the same name (`E2E_BASE_URL`, `E2E_API_URL`, `E2E_DATABASE_URL`, `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`, `E2E_REVALIDATE_SECRET`). The admin account and secret are test-only and exist only in the throwaway database.

## How it is built

```text
e2e/
  auth.setup.ts            signs the test admin in through the real form once per run
  page-history/*.spec.ts   the journeys, in Given / When / Then order
  support/
    env.ts                 where the test stack runs
    fixtures.ts            the `test` every spec imports
    admin-api.ts           signed-in API calls for setup and checks
    factories.ts           unique test data (pages, markers)
    page-objects.ts        History panel, live editor, admin form
```

- **Fixtures** (`support/fixtures.ts`). Each does one job:
  - `adminApi`: API calls with the admin's session, one per worker.
  - `makePage` and `makePhoto`: create data and delete it after the test, whether it passed or failed.
  - `visitor`: a second, signed-out browser, to check what the public sees.
  - `history`, `liveEditor`, `pageForm`: the admin UI.
- **Setup through the API, checks through the browser.** A test prepares its state with `adminApi` (fast, exact), then drives and checks the UI the way an admin would.
- **Factories** make every slug, heading and SEO title unique (`marker()`), so a test only ever looks for its own data and tests don't depend on each other's order.

## Practices

- **Selectors:** roles and accessible names (`getByRole("dialog", { name: "Page history" })`, `getByLabel("Title · English")`), not CSS or text fragments. These names are what screen readers announce, so they stay stable and the tests double as an accessibility check. The site has no `data-testid` attributes; add one only where no accessible name exists.
- **No fixed waits:** wait on a visible state or use `expect.poll` (for example, until a visitor sees a save, within 5 seconds).
- **One at a time:** the tests share one database and edit the same built-in pages, so `workers: 1`. Each test sets up the state it needs and never relies on an earlier test.
- **Clean up:** data a test makes through `makePage` and `makePhoto` is removed afterwards; the database is recreated on the next run anyway.

## Write-time checks (Claude Code)

When Claude Code writes or edits a file matching `client/e2e/**/*.spec.ts`, the hook `.claude/hooks/tea-enforce.cjs` checks it at three moments:

- before the write lands (`--pre`);
- after it, re-reading the whole file, which also catches edits made through shell commands (`--post`);
- at the end of each turn, over test files changed in it (`--stop`).

It blocks patterns such as:

- a focused test (`test.only`);
- fixed waits (`waitForTimeout`);
- conditionals that hide failures;
- files over 1,000 lines.

The rules and their severity come from BMad's test-review criteria registry (`bmad-testarch-test-review/steps-c/criteria-registry.md`), not from the hook. Its scope and settings are in `.tea/enforce-config.json`.

To turn a rule off for this project, add its id (for example `H1`) to `disabledRules` and say why in the commit. Don't edit the hook script itself: it is a byte-for-byte copy, and `hookSha256` in the config warns if it changes. The hook allows the write if it hits its own error, so it can never stop work.

## CI

Not wired yet (deferred work: `client-ci.yml`). A job needs a `postgres:18` service on port 5434 (or `E2E_DATABASE_URL` pointing at it), `npm ci` in both apps, `npx prisma generate` in `server/`, `npx playwright install --with-deps chromium`, then `npm run test:e2e` with `CI=1`. `CI` turns on one retry and forbids `test.only`. Upload `client/playwright-report/` and `client/test-results/` (JUnit at `test-results/junit.xml`) as artifacts.

## Troubleshooting

| Symptom | Likely cause and fix |
| --- | --- |
| `Process from config.webServer was not able to start` / port in use | Something already listens on 3100 or 4100 (often a previous run that didn't exit). Stop it, or move the stack with `E2E_BASE_URL` / `E2E_API_URL`. |
| `connect ECONNREFUSED 127.0.0.1:5434` | The test PostgreSQL isn't running: `cd server; npm run db:up`. |
| `Refusing to reset "…": the name must end in "_test"` | `E2E_DATABASE_URL` points at a real database. Use a name ending in `_test`. |
| Sign-in setup fails with 429 | More than 10 sign-ins in 15 minutes against the same API. The test API restarts with each run, so rerunning resets it. |
| First test times out while `next dev` compiles | Normal on a cold `.next-e2e`; rerun, or raise the test timeout locally. |
| A test fails only in CI | Open the uploaded HTML report: every failure keeps a trace, a screenshot and a video. |

## References

The BMad Test Architect knowledge base: `fixture-architecture.md`, `data-factories.md`, `test-quality.md`, `network-first.md`, `playwright-config.md` (in `.claude/skills/bmad-testarch-framework/resources/knowledge/`).
