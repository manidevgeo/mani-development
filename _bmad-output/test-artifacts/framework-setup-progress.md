---
stepsCompleted: ['step-01-preflight', 'step-02-select-framework', 'step-03-scaffold-framework', 'step-04-docs-and-scripts', 'step-05-validate-and-summary']
lastStep: 'step-05-validate-and-summary'
lastSaved: '2026-11-30'
---

## Step 1 — Preflight

- Detected stack: fullstack repository (Next.js 16.4.6 + React 19.3.0 website in `client/`, Express 5 + Prisma 7 API in `server/`). No root `package.json`; each app has its own.
- Scope of this setup: browser end-to-end tests for `client/` (Playwright, user decision 2026-11-29 in the page-history test design). The server keeps its existing Vitest unit + integration suite against real PostgreSQL; no backend framework is scaffolded.
- No existing E2E framework (`playwright.config.*`, `cypress.config.*` absent). Client unit tests: `node --test` on `lib/**/*.test.ts`.
- Context docs: `server/docs/TESTING_STRATEGY.md` (Playwright PROPOSED, Q-17), `_bmad-output/test-artifacts/test-design-epic-page-version-history.md` (E-01..E-08, TC-5 environment), architecture spine for page history.
- Auth: admin session cookie set by `POST /api/auth/login` on the API (`127.0.0.1:4000` / `localhost:4000`); admin accounts created with `npm run admin:create` (server). Origin check on admin writes. Website reads the API at `NEXT_PUBLIC_API_URL` and `API_INTERNAL_URL`; on-save refresh via `REVALIDATE_SECRET`.

## Step 2 — Framework

- Browser: **Playwright** `@playwright/test` 1.65.1 (npm, checked 2026-11-30; Node >=20, project Node 24). Chosen by the user; also the default for heavy API + UI journeys and parallel CI. Chromium only, per the test design.
- Backend: keep the existing **Vitest 5.1.1** suite in `server/` (unit + integration on real PostgreSQL); nothing new scaffolded.

## Step 3 — Scaffold

- Execution mode: sequential (one author; the scaffold and the specs depend on each other).
- Playwright Utils: **declined** by the user (2026-11-30) → disabled branch: plain `@playwright/test` with `test.extend` fixtures; knowledge used: fixture-architecture, data-factories, test-quality, network-first, playwright-config. Pact: relevance gate closed (the website calls its own API; no consumer–provider boundary), no contract artifacts.
- Installed (user-approved): `@playwright/test` 1.65.1 (dev, client/); Chromium headless shell 159 (123.8 MiB) to the Playwright cache.
- Files: `client/playwright.config.ts` (timeouts 15/30/60 s, expect 10 s; trace `retain-on-failure-and-retries`, screenshot on failure, video on failure; list + HTML + JUnit; `workers: 1` because the tests share one database and the built-in pages; two web servers); `client/e2e/support/{env,admin-api,factories,fixtures,page-objects}.ts`; `client/e2e/auth.setup.ts`; `client/e2e/page-history/{restore,guards,reset}.spec.ts` (E-01..E-08, 11 tests); `server/scripts/e2e-setup.ts` + `npm run e2e:serve` (throwaway `mani_e2e_test`, migrated, one test admin); `.gitignore` and ESLint ignores for `.next-e2e`, `playwright-report`, `test-results`, `e2e/.auth`.
- Deviations: no `.env.example`/`.nvmrc` for e2e (defaults live in `e2e/support/env.ts` with env overrides; Node is pinned by `engines` 24.x and `server/.node-version`); factories use `node:crypto` instead of adding faker; selectors are roles and accessible names (the site has no `data-testid`).

## Step 4 — Docs and scripts

- `client/e2e/README.md`: setup, running (headed/debug/report), stack, architecture, practices, CI notes, hook section.
- Scripts: `test:e2e` (`playwright test`), `test:e2e:report` in client; `e2e:serve` in server.
- Write-time hook (user-approved 2026-11-30): `.claude/hooks/tea-enforce.cjs` copied byte for byte (SHA-256 e94cc2dd…f594d, recorded in `.tea/enforce-config.json`); `testGlobs` = `client/e2e/**/*.spec.{ts,js}`; three hooks merged into `.claude/settings.json` keeping the existing bmad-loop hooks. Checked: a probe write with `test.only` + `waitForTimeout` is blocked (exit 2, C2 CRITICAL + H1 HIGH); the three real specs scan clean.

## Runs (executed)

- `npx playwright test --project=setup`: 1 passed.
- Full suite: 12 passed (1.1 min); second full run: 12 passed (1.1 min).
- Mutation check: reverting the round-1 inline-headline fix in `LiveEditor.tsx` made E-05 (live editor) fail ("Received: … unsaved"); file restored, no diff.
## Step 5 — Validation

- Checklist: met, with gaps closed (`client/e2e/.env.example`, `client/.nvmrc` 24.22.3, README troubleshooting). Deliberate deviations, each documented: `workers: 1` instead of parallel (one shared database, shared built-in pages); no faker (`node:crypto` uniqueness); role/label selectors instead of `data-testid`; fixture-based cleanup instead of factory `cleanup()`; test-only credentials as defaults in `e2e/support/env.ts` (throwaway database only, same pattern as `server/test/helpers/auth.ts`).
- Evidence: HTML report `client/playwright-report/index.html` and JUnit `client/test-results/junit.xml` written; failure artifacts (screenshot, trace, video) produced by the mutation run. Dev-server output during runs shows Next.js LCP advice only, no errors.
- Knowledge applied: fixture-architecture, data-factories, test-quality, network-first (route intercept registered before navigation in E-08), playwright-config.
