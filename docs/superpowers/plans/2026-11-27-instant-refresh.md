# Instant Refresh Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A save in the admin panel is visible to website visitors within about 1–3 seconds. The website keeps serving prebuilt, cached pages.

**Architecture:** After every successful admin write, Express calls a new Next.js route handler, `POST /api/revalidate`, with the cache tags the write affects, and holds its own response until that call returns. The handler expires those tags immediately (`revalidateTag(tag, { expire: 0 })`). Custom pages move from fetch-on-every-visit to the same cached, tagged path. A failed read throws, so a refresh that fails keeps the last good copy instead of caching an empty result.

**Tech Stack:** Express 5 + zod + Vitest + supertest (server); Next.js 16.4 App Router with Cache Components, and `node --test` for the one pure client module.

**Spec:** `docs/superpowers/specs/2026-11-27-editable-site-pages-design.md` (section "Instant refresh (option C)"; this plan is delivery step 1 of 3).

## Global Constraints

- Run server tests from **PowerShell**, not Git Bash. Under Git Bash every server test fails with "reading 'config'".
- The local API is at `http://127.0.0.1:4000`, not `localhost`.
- Next.js 16.4 differs from older versions. Read `client/node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidateTag.md` before touching caching. Immediate expiry from a route handler is `revalidateTag(tag, { expire: 0 })`; the one-argument form is deprecated.
- Only `server/src/config/env.ts` reads `process.env` on the server (ESLint enforces this).
- The secret is called `REVALIDATE_SECRET` on both sides and must be at least 32 characters. It is never logged and never committed.
- Express waits at most **2000 ms** for the refresh call. A failed or slow call is logged as a warning and never fails the admin's save.
- The once-a-minute background refresh (`LIFE` in `client/lib/public-api.ts`) stays as the safety net.
- Tags are exactly the ones `client/lib/public-api.ts` uses: `settings`, `services`, `team`, `testimonials`, `reviews`, `slides`, `projects`, `pages`, `navigation`, `sitemap`, plus `project:<slug>` and `page:<slug>`.
- Commit only the files each task names. The working tree has unrelated changes under `client/components/3d/house/` and `client/i18n/locales/*/house.json`; leave them alone.

## Review Focus

1. **The website is down or slow when the admin saves.** The save still succeeds, at most about 2 s slower. *Pinned by Task 2 (timeout and network-error tests).*
2. **The save itself fails** (validation 400, 404, 409). No refresh call is made, and the error reaches the admin unchanged. *Pinned by Task 3 (failed-write test).*
3. **A forged or malformed refresh call** (wrong or missing secret, a junk tag, a huge tag list). It gets 401 or 400 and the cache is untouched. *Pinned by Task 4.*
4. **The API is unreachable when a cached custom page refreshes.** Visitors keep the last good page; they don't get an error or an empty page. *Pinned by Task 5 (manual check; the cache runtime can't be unit-tested here).*
5. **A page is renamed, unpublished or deleted.** The old address stops showing its content within seconds, because page writes expire the broad `pages` tag, not just one slug. *Pinned by Task 3 (delete test) and Task 5 (manual check).*

---

### Task 1: Server config for the refresh call

**Files:**
- Modify: `server/src/config/env.ts` (schema near :73, `environmentProblems`, `Config` type, `loadConfig` return near :166)
- Modify: `server/.env.example`
- Test: `server/src/config/env.test.ts`

**Interfaces:**
- Produces: `Config.siteRevalidate: { url: string; secret: string } | null`. `url` is `` `${PUBLIC_SITE_URL}/api/revalidate` ``. The value is `null` when `REVALIDATE_SECRET` is unset.

- [ ] **Step 1: Write the failing tests** in `env.test.ts`:

```ts
it("builds the site refresh target from PUBLIC_SITE_URL and REVALIDATE_SECRET", () => {
  const config = loadConfig({ ...valid, REVALIDATE_SECRET: "x".repeat(32) });
  expect(config.siteRevalidate).toEqual({ url: "http://localhost:3000/api/revalidate", secret: "x".repeat(32) });
});

it("leaves the site refresh off when REVALIDATE_SECRET is unset outside production", () => {
  expect(loadConfig(valid).siteRevalidate).toBeNull();
});

it("rejects a short REVALIDATE_SECRET", () => {
  expect(problemsOf({ ...valid, REVALIDATE_SECRET: "short" }).join("\n")).toMatch(/REVALIDATE_SECRET/);
});

it("requires REVALIDATE_SECRET in production", () => {
  const prod = { ...valid, ...cloudflare, NODE_ENV: "production", TRUST_PROXY_HOPS: "1" };
  expect(problemsOf(prod)).toContain("REVALIDATE_SECRET is required in production (the website's instant refresh)");
});
```

Also add `siteRevalidate: null` to the `toEqual` object in the existing test "parses a valid environment and applies defaults".

- [ ] **Step 2: Run the tests and confirm they fail.** From PowerShell in `server/`, run `npx vitest run --project unit src/config/env.test.ts`. Expected: the 4 new tests FAIL, and the defaults test fails on `siteRevalidate`.

- [ ] **Step 3: Implement.**
  - Schema: `REVALIDATE_SECRET: z.string().min(32, "must be at least 32 characters").optional()`, with a comment that it is a secret shared with the website's `REVALIDATE_SECRET` and never goes into Git or chat.
  - `environmentProblems`: in production, add the exact message from the test when it is missing.
  - `Config`: add `siteRevalidate`, with a doc comment.
  - `loadConfig`: map the value.
  - `server/.env.example`: add a `REVALIDATE_SECRET=` line with a comment. The line is optional locally, and must equal the client's value for instant refresh to work in development.

- [ ] **Step 4: Run the tests and confirm they pass.** Run the same command as Step 2. Expected: all PASS.

- [ ] **Step 5: Commit.**

```bash
git add server/src/config/env.ts server/src/config/env.test.ts server/.env.example
git commit -m "feat(server): config for the website's instant refresh"
```

---

### Task 2: The refresh caller

**Files:**
- Create: `server/src/integrations/site-revalidator.ts`
- Test: `server/src/integrations/site-revalidator.test.ts`

**Interfaces:**
- Consumes: `Config["siteRevalidate"]` (Task 1).
- Produces:
  - `export type SiteRevalidator = (tags: readonly string[]) => Promise<void>;` The returned promise never rejects.
  - `export function createSiteRevalidator(target: { url: string; secret: string } | null, logger: Pick<Logger, "warn">, options?: { fetch?: typeof fetch; timeoutMs?: number }): SiteRevalidator`. The default `timeoutMs` is `2000`.

- [ ] **Step 1: Write the failing tests.** Use a fake `fetch` (`vi.fn`) and `logger = { warn: vi.fn() }`.
  - `"does nothing when not configured"`: with `target = null`, `await revalidate(["settings"])` never calls fetch.
  - `"does nothing for an empty tag list"`: fetch is not called.
  - `"posts the tags with the secret"`: expect a call with URL `"https://site.test/api/revalidate"`, method `"POST"`, header `"x-revalidate-secret": SECRET`, header `"content-type": "application/json"`, and body `JSON.stringify({ tags: ["settings", "pages"] })`.
  - `"resolves and warns when the website answers an error"`: fetch resolves `new Response(null, { status: 401 })`. Expect `resolves.toBeUndefined()`, and `logger.warn` called once. Its log object includes `status: 401` and not the secret: `expect(JSON.stringify(logger.warn.mock.calls)).not.toContain(SECRET)`.
  - `"resolves and warns when the website can't be reached"`: fetch rejects with `new TypeError("fetch failed")`. Expect resolves, and warn called once.
  - `"gives up after the timeout"`: with `timeoutMs: 20`, a fetch that waits for its `signal` to abort and then rejects. Expect it to resolve in under 500 ms, with warn called once.

- [ ] **Step 2: Run and confirm they fail.** Run `npx vitest run --project unit src/integrations/site-revalidator.test.ts`. Expected: FAIL, module not found.

- [ ] **Step 3: Implement `createSiteRevalidator`.** Use `AbortSignal.timeout(timeoutMs)`. Treat any non-2xx status as a failure. Catch everything. Log `{ tags, status? , err? }` with the message `"website refresh failed"`, and never log the secret.

- [ ] **Step 4: Run and confirm they pass.**

- [ ] **Step 5: Commit.**

```bash
git add server/src/integrations/site-revalidator.ts server/src/integrations/site-revalidator.test.ts
git commit -m "feat(server): call the website's refresh endpoint with cache tags"
```

---

### Task 3: Refresh after every successful admin write

**Files:**
- Create: `server/src/middleware/revalidate-after-write.ts`
- Modify: `server/src/app.ts`. Add `revalidator?: SiteRevalidator` to `AppDeps`, default `createSiteRevalidator(config.siteRevalidate, logger)`, and mount it right after `app.use("/api/admin", guard)` at :83. Also update the `ALWAYS_FRESH` comment at :64-71: custom pages are now cached by the website and refreshed on save, while the API answer itself stays `no-store`.
- Modify: `server/test/helpers/app.ts`. `buildTestApp` gets option `revalidator?: SiteRevalidator`, default `async () => {}`, passed to `createApp`.
- Test: `server/src/middleware/revalidate-after-write.test.ts` (tag map, unit) and `server/test/integration/content/revalidate.test.ts` (wiring)

**Interfaces:**
- Consumes: `SiteRevalidator` (Task 2).
- Produces:
  - `export function tagsForAdminWrite(method: string, path: string): string[]`. `path` is `req.path` under `/api/admin` (e.g. `/pages/0193…`).
  - `export function revalidateAfterWrite(revalidate: SiteRevalidator): RequestHandler`.

Tag map, keyed by the first path segment, for methods POST, PUT, PATCH and DELETE:

| Segment | Tags |
|---|---|
| `pages` | `pages`, `navigation`, `sitemap` |
| `projects` | `projects`, `sitemap` |
| `services` | `services` |
| `team` | `team` |
| `testimonials` | `testimonials` |
| `reviews` | `reviews` |
| `slides` | `slides` |
| `navigation` | `navigation` |
| `settings` | `settings` |
| `media` | PATCH only (alt text shows anywhere): all ten fixed tags. Other media methods: none |
| anything else (`inquiries`, `redirects`, `notifications`, `activity`, …) | none |

GET, HEAD and OPTIONS map to none.

- [ ] **Step 1: Write the failing unit tests** for `tagsForAdminWrite`:
  - `("PUT", "/settings")` gives `["settings"]`.
  - `("DELETE", "/pages/abc")` gives `["pages", "navigation", "sitemap"]`.
  - `("PUT", "/projects/order")` gives `["projects", "sitemap"]`.
  - `("PATCH", "/media/abc")` gives the ten fixed tags.
  - `("POST", "/media/uploads")` gives `[]`.
  - `("GET", "/settings")` gives `[]`.
  - `("PATCH", "/inquiries/abc")` gives `[]`.

- [ ] **Step 2: Write the failing integration tests** in `revalidate.test.ts`. Build the app with a recording fake, `buildTestApp({ revalidator })`, where `revalidator = async (tags) => { await setTimeout(50); calls.push([...tags]); }` (`node:timers/promises`). Sign in as in `pages.test.ts`.
  - `"a saved page refreshes the website before the admin gets the answer"`: create a custom page with the `page()` body helper copied from `pages.test.ts`, then clear `calls`. PUT `/api/admin/pages/<id>` with `page({ titleEn: "Changed" })`. Expect status 200, and `calls` equals `[["pages", "navigation", "sitemap"]]` as soon as the request resolves. Because of the 50 ms delay, this proves the response waited.
  - `"a deleted page refreshes pages, navigation and the sitemap"`: create a custom page, then DELETE it. Expect status 204, and the last call is `["pages", "navigation", "sitemap"]`.
  - `"a failed save refreshes nothing"`: PUT `/api/admin/pages/<id>` with an invalid body. Expect 400, and `calls` unchanged.
  - `"reads refresh nothing"`: GET `/api/admin/pages`. Expect `calls` empty.

- [ ] **Step 3: Run and confirm they fail.** Run `npx vitest run src/middleware/revalidate-after-write.test.ts test/integration/content/revalidate.test.ts`. Expected: FAIL.

- [ ] **Step 4: Implement.** The middleware holds the response by wrapping `res.end`, because routes answer with both `res.json(...)` and `res.status(204).end()`, and both go through `end`:

```ts
export function revalidateAfterWrite(revalidate: SiteRevalidator): RequestHandler {
  return (req, res, next) => {
    const tags = tagsForAdminWrite(req.method, req.path);
    if (tags.length === 0) return next();
    const end = res.end.bind(res) as (...args: unknown[]) => Response;
    let held = false;
    res.end = ((...args: unknown[]) => {
      // Failed writes and a second end() pass straight through.
      if (held || res.statusCode >= 400) return end(...args);
      held = true;
      void revalidate(tags).finally(() => end(...args));
      return res;
    }) as Response["end"];
    next();
  };
}
```

Export the ten fixed tags as `const PUBLIC_TAGS`, with a comment that they mirror `client/lib/public-api.ts` and `client/lib/revalidate-request.ts`.

- [ ] **Step 5: Run the new tests and the whole server suite.** From PowerShell, run `npx vitest run`. Expected: all PASS. `test/security/route-walker.test.ts` must still pass, since admin routes still answer 401 before the middleware runs.

- [ ] **Step 6: Commit.**

```bash
git add server/src/middleware/revalidate-after-write.ts server/src/middleware/revalidate-after-write.test.ts server/src/app.ts server/test/helpers/app.ts server/test/integration/content/revalidate.test.ts
git commit -m "feat(server): refresh the website after every successful admin save"
```

---

### Task 4: The website's refresh endpoint

**Files:**
- Create: `client/lib/revalidate-request.ts` (pure, no Next or `@/` imports, so `node --test` can load it)
- Create: `client/lib/revalidate-request.test.ts`
- Create: `client/app/api/revalidate/route.ts`
- Modify: `client/tsconfig.json`. Add `"allowImportingTsExtensions": true`; `noEmit` is already true. This is needed because the test imports `./revalidate-request.ts`.
- Modify: `client/package.json`. Add the script `"test": "node --test \"lib/**/*.test.ts\""`.
- Modify: `client/.env.example`. Add `REVALIDATE_SECRET=`, with a comment that it must equal the API's value.

**Interfaces:**
- Produces:
  - `export type RevalidateCheck = { status: 200; tags: string[] } | { status: 400 | 401 | 503 };`
  - `export function checkRevalidateRequest(secretHeader: string | null, expectedSecret: string | undefined, body: unknown): RevalidateCheck`

Rules:
- `expectedSecret` missing or shorter than 32 characters gives **503**.
- A wrong or missing header gives **401**. Compare SHA-256 digests with `crypto.timingSafeEqual`.
- The body must be `{ tags: string[] }` with 1–20 unique tags, and every tag must match `/^(settings|services|team|testimonials|reviews|slides|projects|pages|navigation|sitemap|(project|page):[a-z0-9-]{1,80})$/`. Otherwise **400**.
- When everything checks out: **200** with the tags, de-duplicated.

- [ ] **Step 1: Write the failing tests** (`node:test` + `node:assert/strict`), with `SECRET = "s".repeat(32)`:
  - `checkRevalidateRequest(SECRET, undefined, { tags: ["settings"] })` gives `{ status: 503 }`.
  - `checkRevalidateRequest(null, SECRET, { tags: ["settings"] })` gives `{ status: 401 }`.
  - `checkRevalidateRequest("t".repeat(32), SECRET, { tags: ["settings"] })` gives `{ status: 401 }`.
  - Each of these bodies gives `{ status: 400 }`: `{ tags: ["../etc"] }`, `{ tags: [] }`, `{ tags: "settings" }`, `null`, and `{ tags: Array(21).fill("pages") }`.
  - `checkRevalidateRequest(SECRET, SECRET, { tags: ["pages", "page:about-us", "pages"] })` gives `{ status: 200, tags: ["pages", "page:about-us"] }`.

- [ ] **Step 2: Run and confirm they fail.** In `client/`, run `npm test`. Expected: FAIL, module not found.

- [ ] **Step 3: Implement `checkRevalidateRequest`.**

- [ ] **Step 4: Run and confirm they pass.** Run `npm test`. Expected: all PASS.

- [ ] **Step 5: Implement `POST` in `client/app/api/revalidate/route.ts`.**
  - Read `request.headers.get("x-revalidate-secret")`.
  - Parse the body with `await request.json().catch(() => null)`.
  - Call `checkRevalidateRequest(header, process.env.REVALIDATE_SECRET, body)`.
  - On 200, call `revalidateTag(tag, { expire: 0 })` for each tag and return `Response.json({ revalidated: tags })`.
  - Otherwise return `Response.json({ error: "..." }, { status })`, with `Cache-Control: no-store` on every answer.
  - Only export `POST`, so other methods get 405 from Next.
  - `client/proxy.ts` already skips `/api/` (matcher at :108), so no locale redirect applies.

- [ ] **Step 6: Type-check and lint.** In `client/`, run `npx tsc --noEmit` and `npm run lint`. Expected: no errors.

- [ ] **Step 7: Commit.**

```bash
git add client/lib/revalidate-request.ts client/lib/revalidate-request.test.ts client/app/api/revalidate/route.ts client/tsconfig.json client/package.json client/.env.example
git commit -m "feat(client): refresh endpoint that expires cache tags on demand"
```

---

### Task 5: Custom pages join the cache, plus an end-to-end check

**Files:**
- Modify: `client/lib/public-api.ts`.
  - Replace the uncached `fetchPage` at :131-150 with a cached reader plus a request-scoped wrapper.
  - Update the header comment at :1-7 and the `LIFE` comment: on-demand refresh is now real.
- Modify: `client/app/[lang]/(site)/[slug]/page.tsx`. Comment only, at :15-20: pages are cached and refreshed on save, not "rendered on each request".
- Modify: `server/docs/RUNBOOK.md`. In §2.2 (Render) add `REVALIDATE_SECRET`. In §2.3 (Vercel) add `REVALIDATE_SECRET` with the same value. Add one note: "the API must not sit behind a caching proxy. If one is ever added, set `API_INTERNAL_URL` on Vercel to the `onrender.com` address". DNS today is a Route 53 CNAME straight to Render, so nothing caches in between.

**Interfaces:**
- Produces:
  - `export async function getPage(slug: string, locale: Locale): Promise<PageWithSeo | null>`. It is a `"use cache"` function with `cacheLife(LIFE)` and `cacheTag("pages", \`page:${slug}\`)`. It returns `null` for a bad slug or a 404, and **throws** when the API fails, so Next.js keeps the previous entry.
  - `fetchPage(slug, locale): Promise<PageWithSeo | null | undefined>`. It keeps its exact signature: `cache(...)` around `getPage`, mapping a thrown error to `undefined`. That way `[slug]/page.tsx` keeps its current 404 and error handling unchanged.

- [ ] **Step 1: Implement `getPage` and the new `fetchPage`.**

- [ ] **Step 2: Type-check and build.** In `client/`, run `npx tsc --noEmit`, then `npm run build`. Expected: the build succeeds with no "encountered URL data" or "use cache" errors.

- [ ] **Step 3: End-to-end check (production build).**
  - Set the same `REVALIDATE_SECRET` (32+ characters) in `server/.env` and `client/.env.local`.
  - Start the API: in `server/`, run `npm run dev`.
  - Start the site: in `client/`, run `npm run start` after the build. The site's server-side reads use `API_INTERNAL_URL=http://127.0.0.1:4000`.
  - Then check each case and record the result:
    1. Open a published custom page. In the admin panel, change its title and save. Reload the page within 3 s: the new title shows.
    2. Change the phone number in Settings and save. Reload any page within 3 s: the footer shows the new number. Then change it back.
    3. Unpublish the custom page and save. Its address returns 404 within 3 s. Publish it again.
    4. Open the custom page, stop the API, wait 70 s, and reload: the page still shows its last content, not the error page. Start the API again.
    5. Stop the site, save something in the admin panel: the save succeeds about 2 s later, and the API log shows one "website refresh failed" warning without the secret.

- [ ] **Step 4: Commit.**

```bash
git add client/lib/public-api.ts "client/app/[lang]/(site)/[slug]/page.tsx" server/docs/RUNBOOK.md
git commit -m "feat(client): cache custom pages and refresh them on save"
```
