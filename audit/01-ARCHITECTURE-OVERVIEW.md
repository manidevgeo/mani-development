# Architecture overview

Everything here was read from the code and config on branch `staging` (`ac9e5e2`). Nothing is assumed.

## What the product is

The company website for MANI DEVELOPMENT (construction, Tbilisi) plus a content-management panel for one admin (`PRODUCT.md`). Visitors read pages and projects, send a contact message, and can leave a review. The admin edits everything under `/admin`.

## The two parts

```
Browser ──► Website (Next.js, Vercel, region fra1) ──► API (Express, Render Frankfurt) ──► PostgreSQL 18 (Render)
   │                                                      │
   └── admin panel calls the API directly ────────────────┤──► Cloudflare Images (photos)
       (cookie session, cross-subdomain)                  ├──► Gmail SMTP (emails)
                                                          └──► Cloudflare Turnstile (optional spam check)
```

| Part | Folder | Stack (versions from `package.json`) |
|---|---|---|
| Website + admin panel | `client/` | Next.js 16.4.6, React 19.3.0, Tailwind 4.3.3, i18next, three.js (3D house), tiptap (rich text), dnd-kit, recharts |
| API | `server/` | Node 24, Express 5.3.0, Prisma 7.10.1 with the `pg` adapter, zod 4, helmet 8, express-rate-limit 8, nodemailer 10, pino |
| Database | — | PostgreSQL 18; 18 migrations in `server/prisma/migrations/`; schema is 770 lines |

## Repository layout

- `client/app/[lang]/(site)/` — public pages: home, about, services, projects, project detail, contact, and admin-built pages at `/[slug]`.
- `client/app/[lang]/admin/` — login, password reset, and 14 admin screens.
- `client/app/api/revalidate/route.ts` — the one website endpoint; the API calls it after an admin save to refresh cached content.
- `client/proxy.ts` — language routing (`ka` default paths, `/en`, `/ru`), redirects, staging no-index header.
- `server/src/app.ts` — the whole request pipeline in one place.
- `server/src/modules/` — auth, admin overview, pages, projects, site (services, team, testimonials, reviews, slides, navigation, settings), inquiries, media, health.
- `server/src/integrations/` — mail, photo storage, website refresh, Turnstile.
- `server/src/jobs/` — two timers inside the API process: email outbox (every 30 s) and token cleanup (hourly).
- `render.yaml`, `render.staging.yaml` — Render setup for production (`main`) and staging (`staging`).
- `.github/workflows/` — `server-ci.yml` and `client-ci.yml`.

## How a request flows through the API

From `server/src/app.ts:105-189`, in order:

1. `helmet()` security headers; `x-powered-by` off.
2. Request ID and logging.
3. CORS: exact allow-list from `CORS_ORIGINS`; cookies allowed only on `/api/auth` and `/api/admin`.
4. Only JSON bodies accepted on writing requests; body limit 100 kb.
5. `/api/health/live` and `/api/health/ready`.
6. `/api/public/*` — read-only content, cacheable for 60 s, plus the two public forms (inquiries, reviews), each with rate limits and an optional Turnstile check.
7. `/api/auth` and `/api/admin` — never cached, origin check, rate limit, then the admin guard on every `/api/admin` route.
8. After a successful admin save, the API tells the website which cached content changed.

## Sign-in and sessions

- Passwords: Argon2id from Node's built-in crypto (`server/src/modules/auth/password.ts:9-29`).
- Session: a random 32-byte token in a cookie named `__Host-sid` (HttpOnly, Secure, SameSite=Strict). Only its SHA-256 hash is stored (`session.ts:11-13`, `cookies.ts:24-33`).
- Lifetime: 12 hours idle, 7 days maximum (`config/env.ts:183-184`).
- Protection against forged requests: the strict cookie, an Origin allow-list on every writing request, and JSON-only bodies.
- Admin accounts are created only from the command line (`npm run admin:create`); there is no sign-up.
- The website's admin screens are a static shell; all real protection is in the API.

## Data

Main tables (from `server/prisma/schema.prisma`): admin users, sessions, password-reset tokens; pages, content blocks, page versions; projects with gallery and specs; services, team, testimonials, reviews, slides, navigation, site settings, redirects; inquiries with notes and notifications; media assets; activity log; email outbox.

Content is stored in three languages (Georgian, English, Russian).

## How the website gets content

- Server-side readers in `client/lib/public-api.ts` call the API and cache results (refresh about every 60 s, never older than 1 hour) with tags.
- An admin save triggers an immediate refresh through `/api/revalidate` (shared secret, at least 32 characters).
- The five built-in pages are rendered per request, not at build time (`client/components/sections/builtin/BuiltInPage.tsx:32`). See REL-01 in `03-PERFORMANCE-AUDIT.md`.
- The admin panel calls the API from the browser with the cookie (`client/lib/api.ts:28-39`).

## External services

| Service | Used for | Code |
|---|---|---|
| Cloudflare Images | Photo storage; the browser uploads directly, the API only issues upload links | `server/src/integrations/media-storage.ts` |
| Gmail SMTP | Inquiry notifications (through the outbox, with retries) and password-reset emails | `smtp-mailer.ts`, `jobs/email-outbox.ts` |
| Cloudflare Turnstile | Optional spam check on the two forms; off unless a key is set | `turnstile.ts` |
| Cloudflare Web Analytics | Visit counting, when a token is set | `client/components/analytics/CloudflareAnalytics.tsx` |
| Google Tag Manager | Only if the admin enters an ID, and only after consent | `client/components/analytics/TagManager.tsx` |

## Deployment as configured

- **API:** Render web service, plan `0.5c-512mb`, Frankfurt. Build installs, generates the Prisma client and compiles TypeScript; migrations run before each release; health check on `/api/health/ready` (`render.yaml:13-26`).
- **Database:** Render Postgres `0.1c-256mb`, no outside network access (`render.yaml:66-73`).
- **Website:** Vercel, region `fra1`, security headers in `client/vercel.json`.
- **Staging:** a full second copy with its own database, domain and secrets (`render.staging.yaml`).
- **Status:** nothing is deployed yet (`server/docs/EVIDENCE_REGISTER.md:186`). Branch `main` contains only `client/`.

## Configuration

All API settings are checked once at start; a bad setting stops the process with a list of problems (`server/src/config/env.ts:86-113, 168-171`). In production it refuses: local photo storage, console email, a missing website-refresh secret, a missing proxy setting, and the test-only rate-limit override.

Every variable the code requires in production is present in both Render files (full table in `04-PRODUCTION-READINESS.md`). No secret is stored in Git; only `.env.example` files are tracked.

## Tests and pipelines

- API: Vitest, 50 files, 606 tests (unit plus integration against a real PostgreSQL), including a test that walks every admin route and expects 401 without a session.
- Website: 59 unit tests (Node's test runner), a translations check, and 12 Playwright browser tests that start a real API and database.
- Pipelines: `server-ci` (schema drift, types, lint, build, tests, dependency scan, banned-API search) and `client-ci` (lint, types, unit tests, translations, browser tests, weekly repeat run for flaky tests).
