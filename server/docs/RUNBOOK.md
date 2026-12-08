# Operations runbook

How to put the MANI DEVELOPMENT website live and keep it running. Written 2026-11-21.
Hosting choices and prices: INTEGRATIONS.md §4–7. Order of work: BACKEND_MASTER_PLAN.md Phases 3, 10 and 16.

**Golden rule for secrets:** passwords, app passwords, API tokens and database addresses are typed
only into the Render or Vercel dashboard (or your own `server/.env`). Never into Git, chat or email.

---

## 1. What runs where

| Part | Service | Address |
|---|---|---|
| Website + admin panel | Vercel (Pro), project root `client/` | `www.manidevelopment.ge` |
| API | Render web service `mani-api`, Frankfurt, `0.5c-512mb` | `api.manidevelopment.ge` |
| Database | Render Postgres `mani-db`, Frankfurt, `0.1c-256mb`, PostgreSQL 18 | private (Render network only) |
| Photos | Cloudflare R2 bucket `mani-media`, resized by Cloudflare Image Transformations | `media.manidevelopment.ge` |
| Email | Google Workspace Gmail SMTP, sending as `info@manidevelopment.ge` | — |
| Domain | DNS on Cloudflare (name servers `simon` / `brynne.ns.cloudflare.com`, checked 2026-12-04) | — |

Both addresses must be on `manidevelopment.ge`: Safari refuses the sign-in cookie between
`vercel.app` and `onrender.com`.

---

## 2. First-time setup

### 2.1 Accounts (you)
1. **Render:** create the account, add a payment method, connect the GitHub repository.
2. **Vercel:** create a Pro team, connect the GitHub repository.
3. **Cloudflare R2** (photos). Use the Cloudflare account that holds the `manidevelopment.ge` zone:
   steps b and e only work on a domain in the same account.
   a. **R2 → Create bucket** `mani-media` (staging: `mani-media-staging`). Leave public access via
      `r2.dev` **off**: it is rate-limited and meant for development only.
   b. Bucket → **Settings → Custom Domains → Connect Domain** → `media.manidevelopment.ge`
      (staging: `media-staging.manidevelopment.ge`). Cloudflare adds the DNS record itself.
   c. Bucket → **Settings → CORS Policy** → paste (staging: its own origin; a development bucket
      also `http://localhost:3000`):
      ```json
      [
        {
          "AllowedOrigins": ["https://www.manidevelopment.ge"],
          "AllowedMethods": ["PUT"],
          "AllowedHeaders": ["Content-Type"],
          "MaxAgeSeconds": 3600
        }
      ]
      ```
   d. **R2 → Manage API tokens → Create API token**: permission **Object Read & Write**, applied to
      the `mani-media` bucket only. Copy the **Access Key ID** and **Secret Access Key** (shown once)
      and the **Account ID** (R2 overview page). Staging gets its own token for its own bucket.
   e. **Resizing:** the domain → **Images → Transformations** → enable for `manidevelopment.ge`.
      5,000 unique sizes a month are free, then $0.50 per 1,000. Then set `NEXT_PUBLIC_MEDIA_URL`
      in Vercel (§2.3). Without it the site works, but every photo loads at full size.
4. **Google Workspace:** on `info@manidevelopment.ge` turn on 2-Step Verification, then create an
   **app password** (Google Account → Security → App passwords). Keep the browser tab open until it is pasted into Render.

### 2.2 API and database (Render Blueprint)
1. Merge the work into `main` (the Blueprint deploys `main`).
2. Render → **New → Blueprint** → choose the repository. Render reads `render.yaml` and shows `mani-api` and `mani-db`.
3. It asks for the secret values (`sync: false`):
   - `TRUST_PROXY_HOPS`: `1` to start (Render's proxy). Measured on staging before launch (R-07).
   - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` from §2.1 step 3d
     (`R2_BUCKET` and `R2_PUBLIC_URL` are already filled in by the Blueprint)
   - `SMTP_APP_PASSWORD`: the Google app password
   - `REVALIDATE_SECRET`: a new random value of at least 32 characters (e.g. `openssl rand -hex 32`).
     The website gets the same value (§2.3); it lets an admin save refresh the site within seconds.
4. Apply. Render builds, runs the database migrations (`preDeployCommand`), then starts the API.
   It only switches traffic once `GET /api/health/ready` answers 200.
5. **Create the admin account** (Render → `mani-api` → Shell):
   ```
   npm run admin:create
   ```
   It asks for the email (`dev@manidevelopment.ge`), name and password in the terminal. The password is never shown or logged.

### 2.3 Website (Vercel)
1. Vercel → **Add New → Project** → the repository → **Root Directory: `client`**.
2. Environment variables (Production):
   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_API_URL` | `https://api.manidevelopment.ge` |
   | `NEXT_PUBLIC_SITE_URL` | `https://www.manidevelopment.ge` |
   | `NEXT_PUBLIC_MEDIA_URL` | `https://media.manidevelopment.ge`, once resizing is on (§2.1 step 3e); unset = photos at full size |
   | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | only if Turnstile is used (§6.3) |
   | `NEXT_PUBLIC_CF_ANALYTICS_TOKEN` | Cloudflare → Web Analytics → the site's token (the `token` in its snippet); unset = no visit counting |
   | `REVALIDATE_SECRET` | the same value as the API's (§2.2); without it admin changes take about a minute to show |
   Staging only: `SITE_NOINDEX=1` (keeps it out of Google).
   The API must not sit behind a caching proxy: right after a save the website reads the API again and
   must get the new answer. DNS (§2.4) points straight at Render, so nothing caches in between. If a
   proxy such as Cloudflare is ever put in front of the API, set `API_INTERNAL_URL` here to the
   `onrender.com` address.
3. Deploy.

### 2.4 DNS (Cloudflare → the domain → DNS → Records)
| Record | Type | Value | Proxy status |
|---|---|---|---|
| `www.manidevelopment.ge` | CNAME | the target Vercel shows under Project → Domains | **DNS only** (grey cloud) |
| `manidevelopment.ge` | A, or CNAME (Cloudflare flattens it) | Vercel's apex value; set Vercel to redirect it to `www` | **DNS only** |
| `api.manidevelopment.ge` | CNAME | the `onrender.com` address Render shows under Settings → Custom Domains | **DNS only**: nothing may cache the API (§2.3) |
| `media.manidevelopment.ge` | added by R2 itself (§2.1 step 3b) | — | proxied (it must be, for caching and resizing) |
| DKIM | TXT | from Google Admin → Apps → Gmail → Authenticate email (needs the Workspace super admin) | — |
| `_dmarc.manidevelopment.ge` | TXT | exists as `v=DMARC1; p=none`; add `; rua=mailto:info@manidevelopment.ge` to receive reports | — |

Vercel and Render issue their own certificates and expect to be reached directly, hence "DNS only".
MX (`smtp.google.com`) and SPF (`include:_spf.google.com`) already exist (checked 2026-12-04); leave them as they are.

---

## 3. Go-live checklist

Tick each with evidence (a screenshot or the command output).

- [ ] `curl -I https://api.manidevelopment.ge/api/health/ready` → `200`
- [ ] `curl -I https://www.manidevelopment.ge` → `200`, **no** `X-Robots-Tag: noindex`
- [ ] Sign in to `/admin` in Safari, Chrome and Firefox
- [ ] Upload a photo, use it in a project, publish, see it on the public site in both languages
- [ ] The uploaded photo's address starts with `https://media.manidevelopment.ge/media/`, and `curl -I` on it → `200` with `content-type: image/...`
- [ ] Resizing works: `curl -I https://media.manidevelopment.ge/cdn-cgi/image/width=640,quality=80,format=auto/media/<file>` → `200` (the site asks for sized copies; without this every uploaded photo falls back to its full-size original)
- [ ] A text file renamed to `.jpg` is refused on upload, and nothing is left in the bucket for it
- [ ] Rename a published project's address → the old address answers `308` to the new one
- [ ] An unknown address answers `404`
- [ ] Instant refresh: in the live editor, change a custom page's title and save, five times in a row. The page must show the new title right after each save, with no manual reload. If it sometimes shows the old title, Vercel finishes the refresh after it answers: tell the developer (a short extra wait after saving fixes it). The API log must show no "website refresh failed" warnings.
- [ ] Staging with Vercel Deployment Protection: the API's refresh call is refused (401), so changes take about a minute there, and each save logs a "website refresh failed" warning. This is expected on a protected staging site only.
- [ ] Send the contact form → the inquiry appears in the admin inbox **and** the email arrives at `info@`
- [ ] The email's "Show original" says **SPF: PASS** and **DKIM: PASS**
- [ ] "Forgot password?" → the email arrives → the link works once only
- [ ] Settings: WhatsApp, Messenger, phone and map buttons open the right targets
- [ ] Search Console: property verified (token in Settings), `https://www.manidevelopment.ge/sitemap.xml` submitted
- [ ] Analytics (if a Tag Manager ID is set): nothing loads before consent; after Accept, one `page_view`, one `contact_click`, one `generate_lead`
- [ ] Restore drill done (§5.4)
- [ ] Uptime monitor on `/api/health/ready` and the homepage
- [ ] Built-in pages' originals pinned (§3.1)

### 3.1 Pin the built-in pages' originals (once, at launch)

Reset to original (in each built-in page's History) brings a page back to how a freshly installed site has it. That snapshot lives in `server/src/modules/pages/page-originals.ts`. Until launch it follows the migrations; at launch it is frozen, so later migrations can't change what "original" means.

1. On the release commit, with the test database up (`cd server; npm run db:up`), run `npm run originals:write`. It must say the file is already up to date; if it wrote the file, commit that first.
2. In `page-originals.ts`, change `export const PINNED = false;` to `export const PINNED = true;`. Change nothing else.
3. Run `npx tsx scripts/page-originals.ts --hash` and paste the printed value into `PINNED_SHA256` in `server/test/integration/content/page-originals.test.ts`.
4. `npm test` (from PowerShell) must pass. Commit both files together.

From then on `npm run originals:write` refuses to run, and the guard test fails if anyone edits the file. A later change to section rules that would break an original ships a loader upgrade step instead (docs/DATABASE_DESIGN.md, schema evolution).

---

## 4. Everyday operations

### 4.1 Deploying
Merging into `main` deploys both: Vercel builds the website, Render builds the API and runs migrations first.
Check afterwards: Render → Events shows "Deploy live"; Vercel → Deployments shows "Ready".
The built-in pages (About, Services, …) are read from the API when a visitor asks, so a website build
never needs the API. While a release that changes page sections is half-deployed (website live, API
still on the old version), those pages can show only their title for a minute or two; they are complete
once Render shows "Deploy live". To avoid that window, let Render finish before Vercel promotes.

### 4.2 Rolling back
- **Website:** Vercel → Deployments → previous one → **Instant Rollback**.
- **API:** Render → `mani-api` → Events → previous deploy → **Rollback**.
- **Database changes are forward-only.** A rollback returns the code, not the data shape, so every
  migration is written to be safe for the previous code version (add columns before using them; drop later).
- **Exception (2026-11-28):** the migrations that turn the built-in pages into sections add new section
  types. An API rolled back to a version before them can't read About and Services (unknown section
  type). Roll the website back freely; roll the API back only past that release with a database restore.

### 4.3 A migration failed during deploy
The deploy stops and the old version keeps running (nothing is broken for visitors).
1. Render → the failed deploy → logs: read the Prisma error.
2. Fix the migration in a new commit (never edit a migration that already ran anywhere).
3. If Prisma marked it failed: Render Shell → `npx prisma migrate resolve --rolled-back <migration_name>`, then redeploy.

### 4.4 Admin forgot the password
Use "Forgot password?" on the sign-in page. If email is down: Render Shell → `npm run admin:set-password`.

---

## 5. Secrets and data

### 5.1 Gmail app password stopped working
Symptom: the API log says *"SMTP sign-in refused: check the Gmail app password"*. Inquiries are still saved
and their emails wait in the queue (retried after 1, 5, 30 and 120 minutes, then marked failed).
Google cancels app passwords when the account's password changes.
1. Create a new app password for `info@`.
2. Render → `mani-api` → Environment → `SMTP_APP_PASSWORD` → paste → Save (Render redeploys).
3. Emails still queued are sent automatically. Ones already marked `failed` can be found in the
   `email_messages` table (status `failed`); set them back to `pending` to resend:
   `UPDATE email_messages SET status='pending', next_attempt_at=now() WHERE status='failed';`

### 5.2 Rotating the R2 keys
Create a new R2 API token (same bucket, Object Read & Write) → paste its two keys into Render
(`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`) → Save → delete the old token in Cloudflare.

### 5.3 Backups
Render Postgres (paid) keeps point-in-time recovery for 3 days (Hobby workspace) or 7 days (Pro).

### 5.4 Restore drill (before launch, then twice a year)
1. Render → `mani-db` → Recovery → restore to a **new** database at a chosen time.
2. Check it: open its shell and run `SELECT count(*) FROM projects;`.
3. Delete the restored copy. Never point `mani-api` at it unless the real database is lost.

---

## 6. Optional features

### 6.1 Analytics (Google Tag Manager + GA4)
Paste the container ID (`GTM-…`) in Admin → Settings. Empty = analytics off, no deploy needed.
In Tag Manager: a Google tag with the GA4 measurement ID; Custom Event triggers `contact_click` and
`generate_lead`; a GA4 Event tag for each; in GA4 mark both as key events. Tags load only after the visitor accepts.

### 6.2 Search Console
Add the URL-prefix property `https://www.manidevelopment.ge/`, choose "HTML tag", paste only the
`content` value into Admin → Settings → Google verification, then press Verify and submit the sitemap.

### 6.3 Contact-form spam check (Cloudflare Turnstile)
Only if spam arrives despite the hidden trap field and rate limits (5 per hour, 20 per day per address).
Cloudflare → Turnstile → add the site → put the **site key** in Vercel (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`)
and the **secret key** in Render (`TURNSTILE_SECRET_KEY`).

**Order matters.** The API refuses every form without a valid token once the secret is set, and the
website only shows the check if its key was there at build time. So:
1. Vercel: add the site key, then **redeploy** the website and confirm the check appears on Contact.
2. Only then Render: add the secret key (the API restarts).
3. Send a test message. To switch Turnstile off again, go in reverse: remove the Render secret first.
