# Remediation plan

Ordered by what unblocks launch soonest.

## Status after the first round of fixes (2026-12-01, branch `fix/audit-step-1`, not committed)

Checked after the changes, on Node 24.22.3: API 622 of 622 tests passing in three runs in a row; website 60 of 60 unit tests; 12 of 12 browser tests; lint, type checks and both builds clean; dependency scan clean on both apps.

| ID | Status | What changed |
|---|---|---|
| TEST-01 | Fixed | `cross-spawn` 7.0.6 → 7.1.2 in both lock files (one package each); scan passes |
| TEST-02 | Cause found | Node version: on 24.22.3 the suite finished 5 of 5 times; on 24.15 it crashed 3 of 3. Install 24.22.3 on this machine |
| SEC-05 | Fixed | Field-error map has no prototype; test for `constructor`, `toString`, `__proto__`, `hasOwnProperty` |
| SEC-06 | Fixed | 4xx errors from Express answer 4xx; NUL characters in address or body answer 400 (`middleware/reject-nul.ts`); tests |
| SEC-02 | Fixed | Failed logins per address 10 → 5 per 15 min, below the 10-failure lock; docs updated |
| SEC-01 | Partly | `TRUST_PROXY_HOPS=0` refused in production. Still needed: the staging measurement. Per-session admin limit not done: without a session check, fake cookies would let anyone skip the limit |
| SEC-07 | Fixed | Production refuses `http://` in `PUBLIC_SITE_URL` and `CORS_ORIGINS` |
| SEC-08 | Fixed | Redirect to an address that redirects on is refused (`redirects_on`); older redirects are pointed at the new target; backslash refused |
| SEC-09 | Fixed | "Email off" log line no longer includes the subject |
| REL-02 | Fixed, measured | Failed reads no longer replace good content. Local production build, API stopped 75 s: old code lost the phone number on all 4 pages tested; new code kept it on all 4 |
| REL-03 | Fixed | With `MAIL_TRANSPORT=none` the email queue is not run, so emails wait instead of being marked sent; production must state `MAIL_TRANSPORT` |
| REL-04 | Fixed | Admin requests may be up to 1 MB; public ones stay at 100 kB; test |
| REL-05 | Fixed | Database statements stop after 15 s; open idle transactions after 30 s |
| REL-06 | Fixed | A failed activity line after a save is logged, not shown as an error |
| REL-07 | Fixed | Project reorder checks and writes in one transaction (409 `ORDER_MISMATCH` like the other lists); "mark completed" before the start date answers a field error; tests |
| PERF-01 | Partly | After a failed address lookup the website skips the API for 5 s, so an outage no longer adds 1.5 s to each visit; test. Skipping lookups for "impossible" addresses was not done: old-site addresses (Q-31) may need redirects |
| PR-02 | Fixed | Render deploys only after GitHub checks pass (`autoDeployTrigger: checksPass`, confirmed in Render's Blueprint reference) |
| PR-09 | Fixed | Seed refuses to run in production or against a non-local database |
| PR-10 | Fixed | Turnstile switch-on order written into `RUNBOOK.md` §6.3 |
| PR-11 | Fixed | A production Vercel build fails without https API and site addresses; checked |
| PR-14 | Partly | `SITE_NOINDEX` line corrected in `INTEGRATIONS.md`; other doc gaps remain |
| TEST-04 | Fixed | Website pipeline builds and scans dependencies; `.github/dependabot.yml` added |

**New evidence for REL-01 (still open):** in the same local test, 75 s after the API stopped, the home and contact pages showed the error page in place of their content. That code was not changed. Fixing it means changing how those pages are built (see Step 2), so it waits for your go-ahead and a staging check.

Everything below is the original plan.

Effort: **S** = under half a day, **M** = one to two days, **L** = more.

## Step 1 · Small code fixes that can be done now (no hosting needed)

All small, all with tests. Together roughly two days.

| ID | Fix | Effort |
|---|---|---|
| TEST-01 | Update the lock files so `cross-spawn` is on a fixed version; the scan passes again | S |
| SEC-05 | `validate.ts`: build the error object with `Object.create(null)` | S |
| SEC-06 | Map 4xx router errors to 400; reject the NUL character in text rules | S |
| SEC-02 | Lower failed logins per address below the lock threshold | S |
| SEC-01 (part) | Refuse `TRUST_PROXY_HOPS=0` in production; count the admin limit per session | S |
| SEC-07 | Require `https` addresses in production settings | S |
| REL-03 | Keep emails `pending` when mail is off; require `MAIL_TRANSPORT=smtp` in production | S |
| REL-02 | Website readers throw on failure instead of caching "empty" | S |
| REL-04 | Raise the body limit to 1 MB for `/api/admin` only | S |
| PR-09 | Seed refuses to run in production or against a non-local database | S |
| PR-11 | Production website build fails when its two addresses are missing or not https | S |
| PERF-01 | Skip the lookup for paths that cannot be a slug; short memory for failures | S |
| SEC-08 | Refuse redirect loops and backslashes | S |
| REL-06, REL-07 | Activity log cannot fail a save; project reorder and "mark completed" answer clearly | S |
| PR-02 | Change the Render deploy trigger to wait for checks (confirm the value in Render's docs first) | S |
| TEST-04 | Add a build step and a dependency scan to the website pipeline; add Dependabot | S |
| TEST-02 | Install Node 24.22.3 locally and re-run the full API suite three times | S |

## Step 2 · Deploy staging and measure

Waits on the hosting accounts. These are the things only a real deployment can answer.

| ID | Task | Effort |
|---|---|---|
| PR-06 | Create the staging services from `render.staging.yaml`; set Vercel's staging environment | M |
| SEC-01 | Measure the proxy count: real address from two networks; forged header ignored | S |
| PR-03 | Photo upload against real Cloudflare Images: upload, confirm, show, delete; then add an adapter test | S–M |
| REL-01 | Count API calls per 20 home-page views; stop the API and load pages at 0, 5 and 65 minutes | S |
| REL-01 (fix) | Depending on the result: build page content ahead of time, or keep cached reads in a lasting store | M |
| PERF-05 | Time a 60-section page save | S |
| — | Mobile Lighthouse on `/` and `/ka` against the targets in `PRODUCT.md` | S |
| — | Confirm headers as served, sign-in across the two subdomains in Safari, real email delivery | S |

## Step 3 · Before go-live

| ID | Task | Effort | Needs |
|---|---|---|---|
| PR-01 | Replace every placeholder figure, phone number, opening hours, team, testimonials and photos; rebuild the page originals; then pin them | M | Real facts from the client |
| PR-05 | Privacy page in three languages, linked from footer, form and banner | S | Text from the client or a lawyer |
| PR-12 | Decide: visit counting waits for consent, or the product statement and banner wording change | S | Owner decision |
| PR-04 | Uptime check on the home page and `/api/health/ready` with alerts; a visible signal for failed emails | S | Choice of service |
| SEC-03 | Turn on Turnstile (website key first, then API secret); add a daily cap on notification emails | S | Cloudflare keys |
| PR-10 | Write the Turnstile order into the runbook | S | — |
| SEC-04 | Content-Security-Policy on the website, report-only first | M | Staging to test on |
| PR-07 | Do and date the restore drill; weekly dump stored elsewhere; write the switch-over steps | S–M | Render access |
| PR-08 | Retention period for inquiries; remove names from the activity log | S–M | Owner decision on the period |
| TEST-03 | Three browser tests: contact form, sign in/out, project with photo | M | — |
| PR-14 | Fix the `SITE_NOINDEX` line and the other mismatches in the docs; add staging, incident and secret-rotation sections to the runbook | S | — |
| PR-06 | Merge `staging` into `main`; protect `main` with required checks | S | GitHub access |

## Step 4 · After launch, when convenient

| ID | Task | Effort |
|---|---|---|
| PERF-02 | Paging in the photo library (before it nears 500 photos) | M |
| REL-05 | Query time limits on the database pool | S |
| REL-08, REL-09 | Email queue edge cases; shutdown deadline; `uncaughtException` logging | S |
| REL-10 | Queue the password-reset email like the others | S |
| PERF-03 | Hourly job also clears old activity lines, sent emails and unfinished uploads | S |
| PERF-04 | Indexes and lighter queries, once real volumes exist and are measured | S each |
| PERF-06 | Website details: one fetch per page, 3D gating on data-saver, pause admin polling in hidden tabs | S each |
| SEC-09, SEC-10 | Log less with mail off; frame `sandbox`; staging no-index on static files | S |
| PR-13 | Log failed remote photo deletes; periodic clean-up | S |
| CQ-01 to CQ-04 | Shared reorder helper; tests that keep the two sides' rules in step; housekeeping | S–M |

## Owner decisions needed

1. **Analytics and consent (PR-12):** count visits without asking, or only after "Accept"?
2. **How long to keep inquiries (PR-08).**
3. **Who writes the privacy text (PR-05).**
4. **Which uptime service (PR-04).**
5. **When the real company facts and photos arrive (PR-01)**; this sets the earliest launch date.

## Suggested first approval

Step 1 as one branch from `staging`: it is all small, covered by tests, needs no hosting, and fully or partly addresses 18 of the 48 findings.
