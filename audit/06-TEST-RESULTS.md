# Test results

Everything in this file was actually run on 2026-12-01 on this machine: Windows 11, 32 cores, Node **24.15.0**, npm 11.12.1, PostgreSQL 18 in Docker on port 5434. Branch `staging` at `ac9e5e2`.

Note: the project requires Node `>=24.19.0` (`server/package.json:8`) and pins 24.22.3 for the pipelines. This machine is below that.

## Summary

| Check | Command | Result |
|---|---|---|
| API type check | `npm run typecheck` | **Pass** |
| API lint | `npm run lint` | **Pass** |
| API build | `npm run build` | **Pass** |
| API tests, full suite | `npm test` | **Did not finish cleanly** in 3 of 3 runs (TEST-02) |
| API dependency scan | `npm audit --omit=dev --audit-level=high` | **Fail**, exit 1 (TEST-01) |
| Website lint | `npm run lint` | **Pass** |
| Website type check | `npx tsc --noEmit` | **Pass** |
| Website unit tests | `npm test` | **Pass**, 59 of 59 |
| Translations check | `npm run i18n:check` | **Pass**: "ka, ru match en (10 namespaces)" |
| Website production build | `npm run build` | **Pass**, 16 s, 132 pages |
| Website dependency scan | `npm audit` | **Fail**, same single advisory |
| Browser tests | `npx playwright test` | **Pass**, 12 of 12, 1.7 min |
| Live security checks | script, throwaway API | 4 unexpected 500s reproduced; all access checks passed |

Not run: Lighthouse, load testing beyond the small local timing script, the schema-drift check (it needs a spare database; the pipeline runs it), anything against a deployed system.

Not readable: the pipeline results on GitHub (`gh` is not installed here).

---

## Re-run after the fixes (2026-12-01, Node 24.22.3)

| Check | Result |
|---|---|
| API type check, lint, build | Pass |
| API tests | **Pass, 622 of 622, three full runs in a row**, no crash (16 new tests) |
| API and website dependency scans | Pass, 0 vulnerabilities |
| Website lint, type check | Pass |
| Website unit tests | Pass, 60 of 60 (1 new) |
| Website build with the API down | Pass, 132 pages |
| Website production build without its addresses (`VERCEL_ENV=production`) | Fails with a clear message, as intended |
| Browser tests | Pass, 12 of 12 |
| Outage test, local production build | Old code: phone number gone from 4 of 4 pages after 75 s. New code: kept on 4 of 4. Home and contact page bodies showed the error page in both (REL-01, open) |

TEST-02 is explained: the same suite crashed 3 of 3 times on Node 24.15.0 and finished 5 of 5 times on 24.22.3 (2 runs before the test updates, 3 after).

## TEST-01 · The API pipeline's dependency check fails today · P2 · Confirmed, reproduced

- **Where:** `.github/workflows/server-ci.yml:62` runs `npm audit --omit=dev --audit-level=high`.
- **Result here:** exit code 1. One advisory: `cross-spawn` 7.0.0–7.0.6, GHSA-ghv9-86vm-4v8m, rated critical, "fix available via `npm audit fix`".
- **How it gets in:** `@prisma/client` → `prisma` → `@prisma/dev` → `foreground-child` → `cross-spawn@7.0.6` (from `npm ls cross-spawn --omit=dev`).
- **Impact:** the next run of `server-ci` should fail at this step. Real risk to the running API looks low (the advisory concerns Windows; servers run Linux) but that is unverified.
- **Fix:** update the lock file so `cross-spawn` moves to a fixed version, then re-run the scan. Changing the lock file is a code change, so it waits for approval.
- **Effort:** small.
- **Done when:** the command exits 0.

## TEST-02 · The full API test suite crashes partway on this machine · P2 · Symptom confirmed, cause unverified

- **What happened:** three full runs, three crashes, each in a different place:

  | Run | Tests passed | Crashed while running |
  |---|---|---|
  | 1 | 595 of 606 | `test/integration/auth/login.test.ts` |
  | 2 | 600 of 606 | `test/integration/content/pages.test.ts` |
  | 3 | 591 of 606 | `test/integration/content/pages.test.ts` |

  Each time: "Worker exited unexpectedly with exit code 3221226505" (a Windows process abort), 49 of 50 files passed, and **no test assertion failed**.
- **In isolation:** `login.test.ts` passed 12 of 12 in three separate runs.
- **What is ruled out:** memory (23 GB free), a single bad test (the crash moves), the database (it stayed healthy).
- **Likely but unverified cause:** this machine's Node version is older than the project requires. Password hashing uses a new built-in Node function (`server/src/modules/auth/password.ts:1`), which is a plausible place for a native crash on an older version. I did not have the required Node version to test this.
- **Impact:** a green local run cannot currently be produced here, so "all 606 tests pass" is **not** established by this audit. Every test that ran did pass.
- **Next step:** install Node 24.22.3 locally and re-run; check the latest `server-ci` result on GitHub.
- **Effort:** small.
- **Done when:** three full runs in a row finish with 606 of 606.

## TEST-03 · Browser tests cover one feature · P2 · Confirmed

- **Where:** the only browser tests are `client/e2e/page-history/guards.spec.ts`, `reset.spec.ts` and `restore.spec.ts`, plus sign-in setup.
- **Not tested in a browser at all:** sending the contact form, leaving a review, forgot/reset password screens, creating or editing projects, services, team, slides, navigation, settings, the inbox, and uploading a photo.
- **Tested at API level only:** inquiries, sign-in, sessions, password reset, all content saving, local photo storage, the email queue, health and shutdown (`server/test/integration/`).
- **Not tested anywhere:** the Cloudflare Images and Turnstile adapters (see PR-03).
- **Fix:** three short browser tests: contact form to inbox; sign in and out; create a project with a photo and see it on the public site.
- **Effort:** medium.

## TEST-04 · Gaps in the website pipeline · P2 · Confirmed

- No production build step (`.github/workflows/client-ci.yml:46-53`); the browser tests use the development server. The first real build happens on Vercel. (The build passed here.)
- No dependency scan for the website, though the API has one.
- No coverage report on either side.
- No automatic dependency updates (`.github/` holds only `workflows/`).
- A change to `render.yaml` alone runs no checks (path filters).
- **Fix:** add a build step and a scan to `client-ci`; add a Dependabot file.
- **Effort:** small.

---

## Live checks against a throwaway API

Started with `npm run e2e:serve` on port 4100 with its own database `mani_e2e_test`, then stopped. Nothing else was contacted.

| Check | Expected | Got |
|---|---|---|
| Admin route without a cookie | 401 | 401 ✔ |
| Login without an Origin header | refused | 403 ✔ |
| Login from a foreign Origin | refused | 403 ✔ |
| Login with a form-encoded body | refused | 415 ✔ |
| CORS header for a foreign origin | none | none ✔ |
| Unknown email vs known email, wrong password | same answer | same 401 ✔ |
| Forgot password, unknown email | 202 | 202 ✔ |
| Body of 150 KB | 413 | 413 ✔ |
| Health "live" and "ready" | 200 | 200 ✔ |
| Security headers on API answers | present | CSP, HSTS, nosniff, frame options present; no `x-powered-by` ✔ |
| Unknown field named `constructor`, `toString` or `__proto__` | 400 | **500** ✘ (SEC-05) |
| Ordinary unknown field | 400 | 400 ✔ |
| Malformed address `/api/public/pages/%E0%A4%A` | 400 | **500** ✘ (SEC-06) |
| `/api/public/projects/%00` | 400 or 404 | **500** ✘ (SEC-06) |
| Contact form with a NUL character | 400 | **500** ✘ (SEC-06) |

Timing results are in `03-PERFORMANCE-AUDIT.md`.

## Observations from the runs

- Every API test worker prints a deprecation warning from the `pg` library (see CQ-04).
- During browser tests the development server reported two images as the largest page element without eager loading: `/images/drawings.jpg` and `/brand/wordmark-en-black.png` (see PERF-06).
- The website build printed one warning unrelated to the project: a `pnpm-workspace.yaml` in the user's home folder was ignored.

## What was left on the machine

- Docker Desktop was started to run the test database, and is still running. Starting it also brought up an unrelated container from another project (`my-blog-postgres-1`).
- The build folder made for the audit (`client/.next-build`) was removed. `git status` shows no change apart from the new `audit/` folder.
