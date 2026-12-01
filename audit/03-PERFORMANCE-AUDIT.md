# Performance and reliability audit

Scope: API, database and website on branch `staging` (`ac9e5e2`).

**Read this first:** the only measurements available are local ones. There is no staging or production deployment to measure. The numbers below prove there is no slow code path in the API; they do not predict speed on a 0.5-CPU Render instance. Nothing in this file claims an improvement, because nothing was changed.

## Measurements taken

Machine: Windows 11, 32 cores, Node 24.15.0. API started on port 4100 against a freshly migrated test database (no projects in it). Script: sequential requests, then 20 at a time.

| Endpoint | 1 at a time, median | 1 at a time, 95th pct. | 20 at a time, median | Requests/s at 20 |
|---|---|---|---|---|
| `/api/health/live` | 0.4 ms | 0.6 ms | 5.0 ms | 3869 |
| `/api/public/settings` | 1.6 ms | 2.2 ms | 16.2 ms | 1189 |
| `/api/public/projects` (empty list) | 1.4 ms | 2.0 ms | 14.8 ms | 1351 |
| `/api/public/pages/home` (4.3 KB) | 3.8 ms | 4.7 ms | 33.9 ms | 596 |
| `/api/public/navigation` | 1.3 ms | 1.8 ms | 10.6 ms | 1733 |
| `/api/public/resolve` (unknown path) | 1.4 ms | 1.8 ms | 14.5 ms | 1386 |
| Login, wrong password (5 samples) | 48.3 ms | 51.6 ms | — | — |

Website production build: succeeded in 16 s, 132 pages generated. API test suite: about 85 s.

Not measured: Lighthouse scores, bundle sizes per page, anything with realistic data volumes.

---

## REL-01 · When the API is down, the five main pages show an error page · P1 · Confirmed (code) for a cold cache

- **Where:** `client/components/sections/builtin/BuiltInPage.tsx:32-36`:
  ```tsx
  await connection();
  const locale = await getLocale();
  const page = await fetchPage(slug, locale);
  if (page === null) notFound();
  if (page === undefined) throw new Error("The content server can't be reached.");
  ```
- **Root cause:** `connection()` makes home, about, services, projects and contact render on each request instead of at build time. The page body therefore needs the API (or a still-warm cached copy) every time. There is no built-in fallback copy, by design (comment at `BuiltInPage.tsx:14-15`).
- **Impact:** if Render is down, restarting, or slower than 8 s (`client/lib/public-api.ts:39`), these pages show the error screen inside the header and footer. How long a cached copy protects against this depends on Vercel's cache behaviour, which the project itself lists as unverified (`server/docs/EVIDENCE_REGISTER.md:185`, item B-06).
- **Linked speed question:** if Vercel does not keep cached reads between requests, every view of the home page makes 5–6 calls to the API. The earlier report (`docs/PERFORMANCE_AUDIT_2026-11-26.md`) said most views never reach the API; that was written before this change.
- **Reproduced locally (2026-12-01):** production build served with `next start`, API stopped. 75 s later `/` and `/contact` returned 200 with the error message in place of their content. Phone, email and menus stayed, because they are part of the pre-built page. Vercel may behave differently (item B-06).
- **Reproduce on staging:** stop the API and load `/` at 0, 5 and 65 minutes.
- **Fix:** measure first. Then either remove `connection()` so page content is built ahead and refreshed by tags, or keep the cached reads in a store that survives between requests.
- **Effort:** small to measure, medium to change.
- **Done when:** with the staging API stopped, `/` still shows content for at least an hour; and 20 views of `/` produce close to zero API log lines.

## REL-02 · A failed read is cached as "empty" · P2 · Confirmed (code)

- **Where:** `client/lib/public-api.ts:42-56`: `getJson` returns `undefined` on any failure and `getItems` turns that into `[]`, inside cached functions (`LIFE = { stale: 300, revalidate: 60, expire: 3600 }`, `:38`).
- **Root cause:** a failure is returned as a normal value, so it replaces the good cached copy.
- **Impact:** one timeout during a background refresh or a Vercel build can publish a site with no phone number, default menus and missing home sections, until the next successful refresh. A page's "do not index" setting is also dropped for that window.
- **Fix:** throw inside the cached readers and catch outside, as `getPage` already does (`:134-143`).
- **Effort:** small.
- **Done when:** a unit test shows that a failing fetch after a good one still returns the previous value.

## REL-03 · With email switched off, messages are marked "sent" · P2 · Confirmed (code)

- **Where:** `server/src/integrations/mailer.ts:33-38` (the "off" mailer only logs), `server/src/jobs/email-outbox.ts:58-59` (then marks the row `sent`), `server/src/config/env.ts:86-113` (no production rule for `MAIL_TRANSPORT`; default is `none`).
- **Impact:** on staging today (`render.staging.yaml:65-66`), every inquiry email is recorded as sent though nothing left. In production, if the variable were missing, all inquiry emails would be lost silently with only a start-up warning. The inquiry itself stays in the admin inbox.
- **Fix:** leave rows `pending` when there is no transport; require `MAIL_TRANSPORT=smtp` in production.
- **Effort:** small.
- **Done when:** a test with the "off" mailer leaves the row pending, and production config without smtp is refused.

## REL-04 · Valid long content can be refused as "too large" · P2 · Confirmed (code); limit reproduced

- **Where:** `server/src/app.ts:125` (`express.json({ limit: "100kb" })`) against `server/src/modules/projects/projects.routes.ts:38-40` (three descriptions of up to 20,000 characters) and `server/src/modules/pages/pages.routes.ts:58` (up to 60 sections).
- **Root cause:** the limit counts bytes; the rules count characters. Georgian takes 3 bytes per character, so three full descriptions are about 120 KB.
- **Reproduced:** a 150 KB body answers **413** with no field named.
- **Impact:** the admin cannot save a long page or project and is not told what to shorten. Whether real content gets that long is unknown.
- **Fix:** raise the limit for `/api/admin` only (for example 1 MB); keep 100 kb for public routes.
- **Effort:** small.

## PERF-01 · Every unknown address costs an API call and database queries · P2 · Confirmed (code)

- **Where:** `client/lib/public-resolve.ts:13-17, 25-27` (any one-part path triggers a lookup; results kept 2.5 s; failures not kept; 1.5 s timeout), `server/src/app.ts:78` (the lookup is never cached), `server/src/app.ts:142-151` (no rate limit on public reads).
- **Impact:** bot traffic such as `/wp-admin` costs a Vercel call, a Render call and one or two queries each time, on a 0.5-CPU instance with 10 database connections. While the API is slow, each such page waits 1.5 s. Locally one lookup takes 1.4 ms, so this is about volume, not per-request cost.
- **Fix:** answer 404 without a lookup when the path cannot be a valid slug; remember a failure for a few seconds; add a generous limit on public reads.
- **Effort:** small.
- **Done when:** requesting `/wp-admin` on staging produces no API log line.

## PERF-02 · The photo library stops at 500 photos · P2 · Confirmed (code)

- **Where:** `server/src/modules/media/media.routes.ts:104-108` (`take: 500`, no page number, no total).
- **Impact:** photo 501 and older cannot be seen, reused or deleted in the admin. At up to 30 photos per project, about 17 full projects reach the cap.
- **Fix:** add paging with a total, as the inquiries list already has.
- **Effort:** medium (API and admin screen).

## REL-05 · No time limit on database queries · P3 · Confirmed (code)

- **Where:** `server/src/lib/db.ts:13-18` sets only pool size 10 and a 5 s connect timeout.
- **Impact:** a stuck query holds one of 10 connections indefinitely. With the database down, each request waits 5 s and answers 500 rather than 503.
- **Fix:** add `statement_timeout` (about 10 s) and `idle_in_transaction_session_timeout` (about 15 s).
- **Effort:** small.

## REL-06 · A saved change can still answer "error" · P3 · Confirmed (code)

- **Where:** for example `server/src/modules/projects/projects.routes.ts:292`: the activity-log line is written after the save, outside the transaction. Pages already guard against this.
- **Impact:** only if the database fails between the two steps: the admin sees an error although the item was saved, and a retry reports a duplicate address.
- **Fix:** catch and log inside `recordActivity`.
- **Effort:** small.

## REL-07 · Two project actions can answer 500 instead of a clear message · P3 · Confirmed (code)

- Reordering checks the list outside the transaction (`projects.routes.ts:257-265`); a project deleted in between gives a 500.
- "Mark completed" sets today's date (`projects.routes.ts:346`) without checking it against the start date; the database rule at `migrations/20261120202044_init/migration.sql:602` then rejects it for a project that starts in the future.
- **Fix:** reuse the shared reorder helpers; validate the date first.
- **Effort:** small.

## REL-08 · Email queue edge cases · P3 · Confirmed (code)

- A send that succeeds followed by a failed database update is sent again later: one duplicate email (`server/src/jobs/email-outbox.ts:58-62`).
- A batch of 20 against a hanging mail server could outlast the 10-minute lease.
- Messages that fail for good are only logged; nothing in the admin shows them.
- **Fix:** separate the send from the status update; lower the batch size; show failed emails in the dashboard.
- **Effort:** small.

## REL-09 · Shutdown has no overall deadline · P3 · Confirmed (code)

- **Where:** `server/src/index.ts:60-73` waits for the email job before closing the web server; only `unhandledRejection` is handled (`:75`), not `uncaughtException`.
- **Impact:** during a deploy with a slow mail server, in-flight admin saves could be cut off. Render's grace period is unverified. The email queue itself is safe (rows are retried).
- **Fix:** close the server in parallel; add a 25 s hard timer.
- **Effort:** small.

## REL-10 · Password-reset email is tried once · P3 · Confirmed (code)

- **Where:** `server/src/modules/auth/auth.service.ts:171-173`. The doc promises one retry (`server/docs/INTEGRATIONS.md:166`).
- **Impact:** during a mail outage the admin gets no email and no error. The command-line reset remains.

## PERF-03 · Tables that only grow · P3 · Confirmed (code)

- Cleaned up: sessions, reset tokens, preview tokens (hourly, `server/src/jobs/token-cleanup.ts:15-19`); page versions (20 per page).
- Never cleaned up: activity log, sent and failed emails, notifications, unfinished photo uploads, inquiries, reviews.
- **Impact:** slow growth of small rows. Not urgent before launch. Inquiry retention is also a privacy question; see PR-08.
- **Fix:** extend the hourly job.

## PERF-04 · Queries that will slow down with volume · P3 · Confirmed (code); impact unmeasured

- Unread-notification count has no matching index and runs on every admin poll (`server/src/modules/admin/overview.routes.ts:51`).
- Inbox search uses "contains" on four text columns, three times per request.
- The dashboard loads six months of inquiries into memory to count them per month.
- The admin review list has no default page size (`server/src/modules/site/reviews.routes.ts:97-107`).
- The public project list reads the long description columns it never returns (`projects.routes.ts:375-379`).
- **Settle with:** `EXPLAIN ANALYZE` on 10,000 synthetic rows. Not needed before launch.

## PERF-05 · A page save makes many small database calls in one transaction · P3 · Potential

- **Where:** `server/src/modules/pages/blocks.ts:337-350` (one insert per section, up to 60), plus menu and version writes, with Prisma's default transaction time limit.
- **Impact:** fine locally (the browser tests save pages in a few seconds end to end). A 60-section page on a 0.1-CPU database might hit the limit. **Unverified** until timed on staging.

## PERF-06 · Website details · P3 · Confirmed (code)

- All page content sits behind one loading boundary with an empty placeholder, so the main heading is never in the first HTML (`BuiltInPage.tsx:25`). Follows from REL-01.
- The same page endpoint is fetched twice, once for content and once for SEO (`client/lib/public-api.ts:142, 165`).
- The 3D house loads on every device with WebGL, including those asking for reduced motion or data saving (`client/components/3d/house/HouseViewer.tsx:142-145`).
- Admin polling continues in background tabs (`client/hooks/useAdminPoll.ts:31`).
- Admin screens are pre-built for `ka` and `ru` although the proxy always redirects them.
- Three source photos are over 500 KB (`terraces-green.jpg` 776 KB, `earthworks.jpg` 714 KB, `site-team.jpg` 550 KB). They pass through the image optimizer, and are stand-ins anyway (`PRODUCT.md:52`).
- The build log's browser warning during tests: two images detected as the largest element without eager loading (`/images/drawings.jpg`, `/brand/wordmark-en-black.png`).

---

## Checked and found sound

- **No query inside a loop on any public read.** One call per list endpoint; the page endpoint makes two in parallel (`server/src/modules/pages/pages.routes.ts:349-355`).
- **Password hashing runs off the main thread** (`auth/password.ts:15-23`); about 48 ms locally.
- **No file passes through the API in production**; uploads go straight to Cloudflare.
- **Website refresh after a save** waits at most 2 s and never fails the save (`server/src/integrations/site-revalidator.ts:11, 23-34`).
- **Background jobs** skip a run while one is in progress, and are safe with two instances (`FOR UPDATE SKIP LOCKED`, `email-outbox.ts:43-52`).
- **A contact message is saved atomically**: inquiry, notification, activity line and queued email in one transaction (`inquiries.routes.ts:76-87`).
- **Page saves** are serialised by a row lock, with version numbers picked under that lock.
- **Duplicate addresses answer 409**, not 500.
- **Indexes exist** for session lookup, the email queue, the inbox list, notifications list, activity list, public reviews, the photo library by category, and every slug lookup.
- **Heavy browser libraries are kept off public pages**: three.js loads on demand; charts, the rich-text editor and drag-and-drop are admin-only (`HouseViewer.tsx:13`, `Dashboard.tsx:16-17`, `EditablePage.tsx:13`).
- **Only the active language** is sent to the browser (`client/app/[lang]/layout.tsx:94`).
- **3D scene cleans up** its geometry, materials and textures and stops rendering when hidden.
- **Migrations** contain no drop, truncate or delete.

## What needs a real measurement

1. Vercel cache behaviour: API log lines per 20 home-page views (decides REL-01).
2. Outage behaviour: stop the staging API; load pages at 0, 5 and 65 minutes.
3. Mobile Lighthouse on `/` and `/ka` against the targets in `PRODUCT.md:39` (LCP ≤ 2.5 s, CLS ≤ 0.1, blocking time ≤ 200 ms).
4. Memory of the API on the 512 MB instance during a burst of logins.
5. Time to save a 60-section page on staging (PERF-05).
6. Render's database connection limit and shutdown grace period.
