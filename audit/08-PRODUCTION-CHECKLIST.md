# Production checklist

Tick each line with a date. IDs point to the finding that explains it. Lines without an ID are confirmations that only someone with dashboard access can make.

## Code (before staging)

- [ ] Dependency scan passes on both apps (TEST-01)
- [ ] Full API test suite finishes 606 of 606, three runs in a row, on Node 24.22.3 (TEST-02)
- [ ] Latest `server-ci` and `client-ci` runs on GitHub are green
- [ ] The four reproduced 500 answers now return 400 (SEC-05, SEC-06)
- [ ] One address cannot lock the admin login (SEC-02)
- [ ] `TRUST_PROXY_HOPS=0` is refused in production (SEC-01)
- [ ] Emails stay pending when mail is off; production requires smtp (REL-03)
- [ ] A failed website read keeps the last good content (REL-02)
- [ ] Admin body limit raised; a long Georgian page saves (REL-04)
- [ ] Seed refuses to run in production (PR-09)
- [ ] Production website build fails without its addresses (PR-11)
- [ ] Website pipeline builds and scans dependencies (TEST-04)

## Staging

- [ ] Staging API, database and website are up (PR-06)
- [ ] `SITE_NOINDEX=1` set on staging (the value is `1`, not `true`) (PR-14)
- [ ] Proxy count measured and recorded (SEC-01)
- [ ] Photo upload, display and delete work with real Cloudflare Images (PR-03)
- [ ] Sign-in works across the two subdomains, including Safari
- [ ] An admin save shows on the site within seconds
- [ ] Home page keeps its content with the API stopped (REL-01)
- [ ] API calls per home-page view measured (REL-01)
- [ ] Contact form message reaches the inbox and the mailbox
- [ ] Password-reset email arrives and the link works
- [ ] A failing commit is not deployed (PR-02)
- [ ] Mobile Lighthouse meets LCP ≤ 2.5 s, CLS ≤ 0.1, blocking time ≤ 200 ms
- [ ] Response headers checked with `curl -I` on `/`, `/admin`, an image
- [ ] Content-Security-Policy in report-only mode shows no violations (SEC-04)

## Content and legal

- [ ] Every placeholder figure, phone number and opening time replaced (PR-01)
- [ ] Real team, testimonials, projects and photos in place (PR-01)
- [ ] Page originals rebuilt, then pinned (PR-01)
- [ ] Privacy page live in ka, en, ru and linked from footer, form and banner (PR-05)
- [ ] Analytics and consent decision made; product statement and banner agree with the code (PR-12)
- [ ] Inquiry retention period decided and in place (PR-08)

## Operations

- [ ] Uptime check on the home page and `/api/health/ready`, with alerts to a real person (PR-04)
- [ ] Failed emails are visible somewhere (PR-04)
- [ ] Restore drill done and dated (PR-07)
- [ ] A database dump exists outside Render and restores locally (PR-07)
- [ ] Original photos kept by the client (PR-07)
- [ ] Runbook has staging, incident, secret-rotation and restore switch-over sections (PR-14)
- [ ] Turnstile on, in the right order: website key and rebuild, then API secret (SEC-03, PR-10)

## GitHub

- [ ] `staging` merged into `main` (PR-06)
- [ ] `main` protected with required checks (PR-02)
- [ ] Dependabot and secret scanning switched on (TEST-04)

## Render

- [ ] Paid plans active for the API and database
- [ ] Recovery window known (3 or 7 days) (PR-07)
- [ ] Deploy trigger waits for checks (PR-02)
- [ ] `DATABASE_URL` is the internal address
- [ ] `TRUST_PROXY_HOPS` set to the measured value (SEC-01)
- [ ] `REVALIDATE_SECRET` set, 32+ characters, different from staging
- [ ] Admin account created with `npm run admin:create` and a strong, unique password
- [ ] Health-check failure behaviour and shutdown grace period read from Render's docs

## Vercel

- [ ] Production variables set: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`, `REVALIDATE_SECRET` (same as Render) (PR-11)
- [ ] `SITE_NOINDEX` absent in production
- [ ] Root directory is `client`; Node 24
- [ ] Preview deployments are not indexable and do not point at the production API
- [ ] The bare domain redirects to `www`

## Cloudflare

- [ ] Images enabled with flexible variants
- [ ] API token limited to Images; a separate one for staging
- [ ] Turnstile keys created (SEC-03)
- [ ] Web Analytics token set, if kept (PR-12)

## Google Workspace and DNS

- [ ] App password created for the sending mailbox (2-Step Verification on)
- [ ] SPF passes on a real message; DKIM enabled; DMARC published
- [ ] DNS records for `www`, the bare domain, `api`, `staging`, `api-staging`

## Go / no-go

Go-live is reasonable when every line above is ticked, or left open on purpose with a named owner and date. Today's verdict is in `00-EXECUTIVE-SUMMARY.md`.
