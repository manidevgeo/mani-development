# Security audit

Scope: `server/` and `client/` on branch `staging` (`ac9e5e2`). Method: full code read, then live checks against a throwaway copy of the API on this machine (port 4100, its own test database). No production or staging system was touched; none exists yet.

Status words: **Confirmed** = read in code and, where marked "reproduced", seen live. **Potential** = the code is as described, the impact depends on something named. **Unverified** = could not be checked.

No critical (P0) security issue was found. No secret is stored in the repository or its history.

---

## SEC-01 · The proxy setting behind every rate limit is unmeasured · P1 · Potential

- **Where:** `server/src/app.ts:106` (`app.set("trust proxy", config.trustProxyHops)`), `server/src/config/env.ts:49` (`TRUST_PROXY_HOPS: integerString(0, 10).optional()`), `env.ts:88-90`, `render.yaml:44-46`, `server/docs/EVIDENCE_REGISTER.md:182` (item B-03, still blocked).
- **Root cause:** The API identifies a visitor by IP address, and the IP it sees depends on how many proxies sit in front of it. That number is typed by hand in Render and has never been measured. Any value from 0 to 10 is accepted in production, including 0.
- **Impact, value too low:** all visitors look like one address. The contact form then stops for everyone after 5 messages an hour (`rate-limits.ts:35`), ten wrong passwords from anyone lock login for all, and 600 requests from anyone lock the admin panel (`rate-limits.ts:34`, applied before sign-in at `app.ts:164`).
- **Impact, value too high:** a visitor can fake their address with a header and skip every limit.
- **Reproduce:** not possible before staging exists. On staging: log the address the API sees from two different networks, then send a forged `X-Forwarded-For`.
- **Fix:** measure on staging and set the value; refuse `0` in production; count the 600-request admin limit per signed-in session, with a separate small limit before sign-in.
- **Effort:** small.
- **Done when:** the API sees each real address from two networks, and a forged header does not change it.

## SEC-02 · One attacker can keep the admin login locked · P2 · Confirmed (code)

- **Where:** `server/src/modules/auth/auth.service.ts:17-18` (`LOCK_AFTER_FAILURES = 10`, `LOCK_MS = 15 * 60_000`) and `server/src/middleware/rate-limits.ts:30` (`login: { limit: 10, windowMs: 15 * MINUTE }`).
- **Root cause:** one address is allowed exactly as many failed logins (10 per 15 minutes) as it takes to lock the account for 15 minutes. While locked, the right password is refused too.
- **Impact:** anyone who knows the admin's email can keep sign-in closed with 40 requests an hour. Already-open sessions keep working, and a password reset by email clears the lock. On staging email is off, so only the command line helps.
- **Reproduce:** on a test stack, post 10 wrong passwords for the admin email, then try the correct one: 401.
- **Fix:** lower the per-address failure limit below the lock threshold (for example 5), or replace the hard lock with a growing delay.
- **Effort:** small.
- **Done when:** a test shows one address cannot lock the account.

## SEC-03 · Contact and review forms have no spam check switched on · P2 · Confirmed (code)

- **Where:** `server/src/app.ts:153-154` (spam check exists only when `TURNSTILE_SECRET_KEY` is set), `render.yaml:64` (left as an optional later step), `server/src/modules/inquiries/inquiries.routes.ts:76-87` (each message writes four rows and queues one email).
- **Root cause:** the only limits are per-address counters held in memory (reset on every restart). There is no overall daily cap.
- **Impact:** a bot using many addresses fills the inbox and the admin panel, and each message sends an email from the company mailbox. If Gmail's daily sending limit is reached, the password-reset email cannot go out either (same mailbox). Gmail's limit was not checked.
- **Fix:** set the Turnstile keys before launch (the code already handles it); add a small overall daily cap on notification emails.
- **Effort:** small.
- **Done when:** on staging, a form post without a Turnstile token is refused.

## SEC-04 · The website sends no Content-Security-Policy · P2 · Confirmed

- **Where:** `client/vercel.json:7-17` is the complete header list: nosniff, Referrer-Policy, X-Frame-Options, Permissions-Policy, HSTS. `client/next.config.ts` sets none.
- **Root cause:** not added yet. (The API does send one, from helmet — reproduced live.)
- **Impact:** no damage today; the places where content is injected are well controlled (see "Found sound"). But the admin panel and the public site share one address, so any future script-injection bug on the public site would run with the admin's session. A CSP is the safety net for that.
- **Fix:** add a policy in `vercel.json`, first in report-only mode. It must allow the API address, `imagedelivery.net`, Turnstile, Cloudflare analytics, Tag Manager, and the YouTube, Vimeo and Google Maps frames.
- **Effort:** medium (needs testing on every page type).
- **Done when:** the header is present on staging and the browser console shows no violations on home, contact, a video page and admin.

## SEC-05 · A specially named field turns a normal error into a server error · P3 · Confirmed, reproduced

- **Where:** `server/src/lib/validate.ts:14-17`:
  ```ts
  const fieldErrors: FieldErrors = {};
  const add = (path: string, issue: FieldIssue) => {
    (fieldErrors[path] ??= []).push(issue);
  };
  ```
- **Root cause:** `fieldErrors` is a plain object, so a field named `constructor`, `toString` or `__proto__` finds a built-in member instead of an empty slot, and `.push` fails.
- **Reproduced:** `POST /api/auth/login` with body `{"email":"a@b.ge","password":"x","constructor":1}` → **500**. The same body with an ordinary unknown field `zzz` → 400, as intended.
- **Impact:** anyone can cause 500 answers and error-level log lines without signing in. No data leaks and nothing is changed. It matters once alerts are set up on errors (false alarms).
- **Fix:** create the object with `Object.create(null)`.
- **Effort:** small.
- **Done when:** the request above answers 400.

## SEC-06 · Malformed addresses and NUL characters answer 500 · P3 · Confirmed, reproduced

- **Where:** `server/src/middleware/error-handler.ts:24-26` (only body-parser error types are mapped), and the shared text rules, which do not reject the NUL character (for example `server/src/modules/inquiries/inquiries.routes.ts:15`).
- **Reproduced:**
  - `GET /api/public/pages/%E0%A4%A` → **500**
  - `GET /api/public/projects/%00` → **500**
  - Contact form with a NUL character in the name → **500**
- **Impact:** same as SEC-05: noise and false alarms, no leak (the answer is the generic error).
- **Fix:** map errors that carry a 4xx status to a 400; reject `\u0000` in the shared text helpers.
- **Effort:** small.
- **Done when:** all three requests answer 400.

## SEC-07 · Production settings accept unencrypted addresses · P3 · Confirmed (code)

- **Where:** `server/src/config/env.ts:15` (`url.protocol === "https:" || url.protocol === "http:"`), used for `PUBLIC_SITE_URL` (`:50`) and `CORS_ORIGINS` (`:45`).
- **Impact:** only on a typing mistake in Render. With an `http://` site address, the website-refresh secret travels unencrypted on every admin save and reset links are `http://`.
- **Fix:** require `https:` for both when `NODE_ENV=production`.
- **Effort:** small.

## SEC-08 · The admin can create a redirect loop · P3 · Confirmed (code)

- **Where:** `server/src/modules/content/redirects.ts:139-140` checks only that a redirect does not point at itself and that the source is not a live page. `:20` allows a backslash in paths.
- **Impact:** `/a → /b` then `/b → /a` is accepted; visitors to either address loop. Admin-only mistake. Not an open redirect: the website only ever changes the path on its own address (`client/proxy.ts:89`).
- **Fix:** refuse a redirect whose target is already a source (or the reverse); exclude `\`.
- **Effort:** small.

## SEC-09 · With email off, visitor text reaches the logs · P3 · Confirmed (code)

- **Where:** `server/src/integrations/mailer.ts:37` logs recipient and subject; the subject contains what the visitor typed. This is the staging setup (`render.staging.yaml:65-66`).
- **Fix:** log only the email type.
- **Effort:** small.

## SEC-10 · Smaller website points · P3 · Confirmed (code)

- Embedded frames (maps, videos) have no `sandbox` attribute: `client/components/sections/OfficeMap.tsx:53-59`, `PageBlocks.tsx:233-241`. The allowed sources are fixed, so risk is low.
- The staging "do not index" header is not sent for images and other static files, because the proxy skips them (`client/proxy.ts:40`, `:108`).
- The refresh endpoint reads the request body before checking the secret (`client/app/api/revalidate/route.ts:13-14`). Not exploitable.
- Public read endpoints have no rate limit, and the address lookup is never cached (`server/src/app.ts:78`, `:142-151`). See PERF-01.

## Dependency scan

`npm audit` reports one advisory in both apps: `cross-spawn` 7.0.0–7.0.6, "command injection on Windows when spawning batch files" (GHSA-ghv9-86vm-4v8m), rated critical, fix available.

- In the API it arrives through `prisma` → `@prisma/dev` → `foreground-child`. `prisma` is pulled in by `@prisma/client`, so `--omit=dev` still counts it.
- Real exposure looks low: the advisory is about Windows, the servers run Linux, and no request-handling code calls it. **Unverified** beyond the advisory text.
- It does break the API pipeline today; see TEST-01.

---

## Checked and found sound

Each line was read in code; lines marked ✔ were also seen live on the throwaway API.

**Sign-in**
- Argon2id, random salt, constant-time compare — `server/src/modules/auth/password.ts:9-48`.
- Same answer and same work for unknown email, wrong password and locked account ✔ — `auth.service.ts:68-81`.
- "Forgot password" always answers 202 ✔ — `auth.routes.ts:49-55`.
- Session and reset tokens are 256-bit random and stored only as hashes — `session.ts:11-13`, `auth.service.ts:156`.
- A reset link works once, for 30 minutes, and is claimed atomically — `auth.service.ts:190-198`.
- Changing or resetting a password ends every session — `admin-accounts.ts:64-71`.
- Cookie is `__Host-`, HttpOnly, Secure, SameSite=Strict — `cookies.ts:24-33`.

**Access control**
- Every `/api/admin` route sits behind the guard ✔ (401 without a cookie) — `app.ts:167-186`, and a test walks all routes (`server/test/security/route-walker.test.ts`).
- Public endpoints return only published or approved items and a fixed list of fields; inquiries, notes, activity and users have no public route.
- The password hash is never sent in any response.

**Forged requests (CSRF)**
- Writing requests without an Origin, or from a foreign Origin, are refused ✔ (403) — `middleware/origin-check.ts:13-18`.
- Non-JSON bodies are refused ✔ (415) — `require-json-body.ts`.
- CORS answers only the allowed origin ✔; a foreign origin gets no CORS header ✔.

**Injection**
- Three raw SQL statements exist, all with bound parameters — `lib/db.ts:29`, `jobs/email-outbox.ts:43-52`, `modules/pages/versions.ts:278`. The pipeline bans the unsafe variants.
- Every admin body is validated by a strict schema; unknown fields are rejected ✔.

**Stored content shown on the site**
- Rich text is an allow-list of node types; links must start with `http(s)://`, `mailto:`, `tel:` or `/` — `server/src/modules/content/rich-text.ts:11-53`.
- The website renders rich text as React elements, never as raw HTML — `client/components/RichText.tsx:55-75`.
- Only three raw-HTML spots exist on the website, all safe: JSON-LD with `<` escaped (`client/lib/seo/jsonld.ts:56-58`), a constant theme script, and Tag Manager with a checked ID.
- Colours and styles accept only `#rrggbb` and fixed choices — `server/src/modules/content/style.ts:9-33`.
- Video and map embeds are limited to YouTube, Vimeo and Google Maps over https — `content/embeds.ts:13-51`.

**Uploads**
- JPEG, PNG, WebP, AVIF only (no SVG), 10 MB — `integrations/media-storage.ts:31-33`.
- In production the file goes straight from the browser to Cloudflare; local storage is refused in production — `config/env.ts:95-96`.

**Outgoing calls and email**
- All targets come from config or constants, each with a timeout; nothing a visitor types is ever fetched.
- Line breaks in email headers are refused; bodies are plain text — `integrations/mailer.ts:16-20`.

**Headers and errors**
- API responses carry helmet's headers ✔ (CSP, HSTS, nosniff), no `x-powered-by` ✔.
- Auth and admin answers are `no-store`; errors are generic with a request ID ✔ — `middleware/error-handler.ts:46-49`.
- Cookies, passwords and tokens are removed from logs — `lib/logger.ts:5-13`.

**Website**
- No secret reaches browser code; only four public variables are exposed.
- Browser storage holds only theme, sidebar, consent choice and filters; no tokens.
- The refresh endpoint compares the secret in constant time and answers 503 when unset — `client/lib/revalidate-request.ts:11-24`.
- Redirects from the proxy can only change the path, never the host — `client/proxy.ts:55-56, 91-94`.

## Not verified

- The real proxy chain on Render (SEC-01).
- Response headers as actually served by Vercel.
- Gmail sending limits; Turnstile dashboard settings.
- Whether the login answer time differs measurably between known and unknown emails (the code does one or two extra database writes for a known email). Five local samples took about 48 ms each for an unknown email; no comparison was run, to stay under the lock threshold.
