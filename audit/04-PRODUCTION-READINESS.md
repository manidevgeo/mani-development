# Production readiness

Scope: deployment, operations, privacy and launch content, on branch `staging` (`ac9e5e2`). No dashboard (Render, Vercel, Cloudflare, Google, GitHub) was available, and nothing is deployed, so anything about those services is marked **Unverified**.

---

## PR-01 · Placeholder company facts go live through the database setup · P0 · Confirmed

- **Where:**
  - `PRODUCT.md:51` says every company figure, the phone number and opening hours are placeholders that "must be replaced before going live".
  - `server/prisma/migrations/20261120202044_init/migration.sql:638` inserts the site settings with phone `+995 32 200 14 14`.
  - `server/prisma/migrations/20261126230000_builtin_about_services/migration.sql:8` contains "64 buildings".
  - `server/src/modules/pages/page-originals.ts` contains "2009" 12 times; `PINNED = false` at line 8.
  - `client/i18n/locales/en/home.json:25`: "We began with private houses in 2009."
- **Root cause:** the demo content is delivered as migration data, so even an "empty" production database starts with it.
- **Impact:** invented figures and a placeholder phone number would be public on day one. After the planned "pin" step (`server/docs/RUNBOOK.md:106-114`), the admin's "Reset to original" button would restore them permanently.
- **Reproduce:** migrate a fresh database and open the home and about pages.
- **Fix:** get the real facts from the client and enter them (in the admin or by a follow-up migration) before go-live; rebuild the originals before pinning; add a go-live check.
- **Effort:** medium; depends on the client supplying facts.
- **Done when:** on a fresh database, a search of the public pages and `page-originals.ts` for the placeholder figures and phone finds nothing.

## PR-02 · A failing commit would still be deployed · P1 · Confirmed (config); Render behaviour unverified

- **Where:** `render.yaml:26` and `render.staging.yaml:31`: `autoDeployTrigger: commit`. The project's own rule, `server/docs/TESTING_STRATEGY.md:99`: "A Render deploy happens only after CI passes."
- **Impact:** a broken commit on `main` goes live. Migrations run before each release (`render.yaml:23`) and are forward-only, so a bad migration reaches the production database before any test result.
- **Fix:** set the trigger to wait for checks, or to `off` with manual deploys; protect `main` with required checks. The exact Render value (`checksPass`) is from memory and must be confirmed in Render's documentation.
- **Effort:** small.
- **Done when:** a commit with a failing test pushed to `staging` is not deployed.

## PR-03 · Photo upload has never run against the real Cloudflare service · P1 · Confirmed

- **Where:** `server/src/integrations/media-storage.ts:103-104`: "NOT VERIFIED against the live API yet". Listed as blocked item B-04 at `server/docs/EVIDENCE_REGISTER.md:183`. No test covers the Cloudflare or Turnstile adapters.
- **Impact:** production can only use this path (local storage is refused there). Uploads might never become usable, or be marked ready before the file exists.
- **Fix:** run the upload → confirm → show → delete sequence on staging; add an adapter test against a stub server.
- **Effort:** small to medium.
- **Done when:** the upload items in `RUNBOOK.md` pass on staging and an adapter test runs in the pipeline.

## PR-04 · No monitoring or alerting · P1 · Confirmed

- **Where:** no error tracker, uptime check or alert appears in any package file, Render file or workflow. `server/docs/RUNBOOK.md:105` has it as an unticked item.
- **Impact:** an outage, or inquiry emails failing for good (which is only a log line, `server/src/jobs/email-outbox.ts:66-68`), would be noticed by customers first.
- **Fix:** an outside uptime check on the home page and `/api/health/ready` with email or SMS alerts; a visible signal for failed emails (dashboard badge or log alert).
- **Effort:** small.
- **Done when:** stopping the staging API raises an alert within 5 minutes.

## PR-05 · No privacy page · P1 · Confirmed (legal need unverified)

- **Where:** no privacy, cookie or terms route exists under `client/app`, and a search for "privacy" across `client/app`, `client/components` and `client/i18n` finds nothing. The contact form stores name, email, phone and message (`server/src/modules/inquiries/inquiries.routes.ts:76-79`).
- **Impact:** a compliance gap under Georgian personal-data law and for EU visitors; the consent banner has nothing to link to.
- **Fix:** a page in the three languages, linked from the footer, the form and the banner. The text needs the client or a lawyer.
- **Effort:** small for the code.

## PR-06 · Production has never been deployed; `main` has no API · P1 · Confirmed

- **Where:** `git ls-tree main` lists only `client`. `staging` is 103 commits ahead. `render.yaml:19` deploys `main`. `server/docs/EVIDENCE_REGISTER.md:186` lists "Any deployment" as blocked.
- **Impact:** the whole production path (build on Render, migrations, health check, cookies across the two subdomains, email, uploads, cache refresh) is untested in a real environment.
- **Fix:** deploy staging, work through `08-PRODUCTION-CHECKLIST.md`, then merge to `main`.
- **Effort:** medium; waits on hosting accounts.

## PR-07 · Backups are not proven · P2 · Unverified (plan facts)

- **Where:** `server/docs/RUNBOOK.md:167` states Render keeps 3 days of recovery (Hobby) or 7 (Pro). The restore drill is written (`:169-172`) but not done. No scheduled dump exists in the repo. Photos live only in Cloudflare Images.
- **Impact:** a mistake noticed after the recovery window cannot be undone; losing the Cloudflare account loses all photos.
- **Fix:** do and date the restore drill; add a weekly dump stored elsewhere; write down how to switch the API to a restored database; keep original photos with the client.
- **Effort:** small to medium.

## PR-08 · Inquiries are kept forever, and names stay in the activity log · P2 · Confirmed

- **Where:** no job deletes inquiries. `inquiries.routes.ts:81`, `:154` and `:163` write the visitor's name into the activity log, including on delete ("Inquiry from … deleted").
- **Impact:** personal data is held without limit, and a deletion request cannot be fully met from the admin.
- **Fix:** agree a retention period; add it to the hourly job; stop writing names into the activity log.
- **Effort:** small to medium.

## PR-09 · The demo seed can be run against production · P2 · Potential

- **Where:** `server/prisma/seed.ts:336-346` checks only that `DATABASE_URL` exists. Development tools are installed on Render (`render.yaml:21`), so the command would work there.
- **Impact:** one mistaken command fills the live site with fake projects, testimonials and inquiries. It creates no admin account and contains no password.
- **Fix:** refuse to run when `NODE_ENV=production` or the database is not local.
- **Effort:** small.

## PR-10 · Switching Turnstile on in the wrong order blocks every form · P2 · Potential

- **Where:** `server/src/integrations/turnstile.ts:14` refuses a missing token; `:25` refuses on a network error. The website only shows the widget if its key was present at build time.
- **Impact:** if the secret is set on Render before the website is rebuilt with its key, every contact message and review is refused. A Cloudflare outage has the same effect.
- **Fix:** write the order in the runbook (website key first, API secret second); alert on the warning the code already logs.
- **Effort:** small.

## PR-11 · A missing website setting falls back to localhost without warning · P2 · Potential

- **Where:** `client/lib/api.ts:6` (`?? "http://localhost:4000"`), `client/lib/public-api.ts:30`, `client/lib/seo/metadata.ts:8` (`|| "http://localhost:3000"`).
- **Impact:** a forgotten variable on Vercel gives a green build, an empty site (see REL-02), a contact form that posts nowhere, and localhost addresses in the sitemap.
- **Fix:** fail the production build when either variable is missing or not https.
- **Effort:** small.

## PR-12 · Visit counting runs without consent, against the product's own statement · P2 · Confirmed (legal need unverified)

- **Where:** `PRODUCT.md:40`: "Analytics load only after the visitor consents." `client/components/analytics/CloudflareAnalytics.tsx:6-8` says it runs without the banner, and it is rendered unconditionally at `client/app/[lang]/(site)/layout.tsx:25`. The banner only appears when a Tag Manager ID is set (`layout.tsx:14, 23`).
- **Impact:** a visitor who declines is still counted; with only the Cloudflare token set there is no notice at all. Cloudflare's beacon sets no cookie, so this may be acceptable, but the product statement and the banner text say otherwise. Active only once the token is set.
- **Fix:** an owner decision: either wait for consent, or change the product statement and banner wording.
- **Effort:** small.

## PR-13 · Deleted photos can remain in Cloudflare · P3 · Confirmed

- **Where:** `server/src/modules/media/media.routes.ts:152` ignores a failed remote delete without logging. The clean-up job and script described in `server/docs/INTEGRATIONS.md:88-90` do not exist.
- **Impact:** storage cost only.

## PR-14 · Documents disagree with the code · P3 · Confirmed

- `server/docs/INTEGRATIONS.md:351` says `SITE_NOINDEX` is `true`; the code needs `"1"` (`client/proxy.ts:14`, `client/lib/seo/metadata.ts:11`). Following that line would leave staging open to search engines. `render.staging.yaml:8` has it right.
- `INTEGRATIONS.md` lists settings the code never reads, a different retry schedule, and a different header for the refresh call.
- `RUNBOOK.md` has no section for staging setup, incidents, rotating secrets, or switching to a restored database.
- `client/README.md` is still the default template text.

---

## Checked and found sound

- **Secrets:** `.env` files are ignored at every level; only `.env.example` files are tracked; a search of files and history found no real secret. Both Render files mark every secret `sync: false`.
- **Settings check at start:** the API refuses to start on a bad setting and lists every problem (`server/src/config/env.ts:86-113, 168-171`), with a test proving it.
- **Build and start chain is consistent:** the Prisma client is generated into `src/generated/prisma` (`schema.prisma:12`) and compiled into `dist`; `npm run build` passed here.
- **Migrations:** the pipeline checks the schema matches the migrations; a failed migration cancels the release.
- **Health checks:** separate "alive" and "ready" endpoints; "ready" checks the database with a 2 s limit and reveals nothing else. Both answered 200 live.
- **Shutdown basics:** stops jobs, stops accepting, waits for background work, closes the pool; tested.
- **A contact message is never lost to a mail outage:** it is stored first and emailed from a queue with retries at 1, 5, 30 and 120 minutes.
- **Outgoing calls all have timeouts:** mail 10/10/30 s, Cloudflare 10 s, website refresh 2 s.
- **Test safety:** the test setup refuses any database whose name does not end in `_test`.
- **Staging is fully separate:** own service, database, domain and secrets.
- **No visitor IP address or browser details are stored** in the database.
- **Node versions agree:** `server/.node-version` and `client/.nvmrc` are both 24.22.3; the pipelines read those files.

## Required production settings

Every variable the API requires in production is present in both Render files, and every variable in those files is read by the code.

| Variable | Read at | `render.yaml` | `render.staging.yaml` |
|---|---|---|---|
| `NODE_ENV` | `env.ts:32` | yes | yes |
| `DATABASE_URL` | `env.ts:34` | from database | from database |
| `CORS_ORIGINS` | `env.ts:35-47` | yes | yes |
| `PUBLIC_SITE_URL` | `env.ts:50` | yes | yes |
| `TRUST_PROXY_HOPS` | `env.ts:88-90` | typed by hand | typed by hand |
| `MEDIA_PROVIDER=cloudflare` + three Cloudflare values | `env.ts:91-96` | yes | yes |
| `REVALIDATE_SECRET` | `env.ts:106-108` | typed by hand | typed by hand |
| `MAIL_TRANSPORT` (not required by the code) | `env.ts:54` | `smtp` | `none` |
| `SMTP_USER`, `SMTP_APP_PASSWORD` | `env.ts:98-102` | yes | not needed |

The website reads `NEXT_PUBLIC_API_URL`, `API_INTERNAL_URL`, `NEXT_PUBLIC_SITE_URL`, `SITE_NOINDEX`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `NEXT_PUBLIC_CF_ANALYTICS_TOKEN` and `REVALIDATE_SECRET`. These are set only in the Vercel dashboard.
