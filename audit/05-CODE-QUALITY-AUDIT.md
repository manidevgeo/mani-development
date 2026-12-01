# Code quality and architecture

Scope: `server/` and `client/` on branch `staging` (`ac9e5e2`). All four findings are low severity. Nothing here needs doing before launch.

## Overall

The structure is clear and consistent. Verified facts:

- **Type safety:** both projects use strict TypeScript (`server/tsconfig.json:8-9`, `client/tsconfig.json:11`). The API also has `noUncheckedIndexedAccess`. Type checks pass on both.
- **Escape hatches:** in `server/src` (tests excluded) there is no `any`, no `@ts-ignore` and no `eslint-disable`. In `client` there is no `any` and no `@ts-ignore`; 9 `eslint-disable` lines, each with a stated reason; 4 `as unknown as` casts (2 of them in a test).
- **Lint:** clean on both.
- **Separation:** the API is split by feature (`modules/`), outside services (`integrations/`), cross-cutting steps (`middleware/`) and timers (`jobs/`). The app is built by one function that takes its dependencies, which is why tests can swap the mailer, clock and storage (`server/src/app.ts:40-57`).
- **Error handling:** one error type and one handler; answers are uniform (`server/src/middleware/error-handler.ts`).
- **Dependencies:** the API pins exact versions. Both projects have lock files.

---

## CQ-01 · Repeated code in the API's content modules · P3 · Confirmed

- The reorder handler appears 4 times: `server/src/modules/site/services.routes.ts:98-107`, `team.routes.ts:71-80`, `slides.routes.ts:83-92`, `navigation.routes.ts:91-100`.
- Delete-and-renumber appears 3 times: `services.routes.ts:154-167`, `team.routes.ts:112-125`, `slides.routes.ts:130-143`.
- The show/hide handler appears 4 times.
- Small helpers are copied: a text rule (4 copies), the "who is signed in" helper (7 copies), the token hash (`auth.service.ts:34` and `session.ts:13`), the header line-break check (`mailer.ts:16-20` and `smtp-mailer.ts:47-49`).
- Projects use their own reorder code and a different error code from the other modules (`projects.routes.ts:257-265`); see REL-07.
- **Benefit of fixing:** about 130 lines fewer, and one place to fix reorder bugs.
- **Effort:** medium. Only worth doing when these files are next touched.

## CQ-02 · Unused parts of the schema and code · P3 · Confirmed

- `PreviewToken` table: only the clean-up job touches it (`server/src/jobs/token-cleanup.ts:18`); nothing creates one.
- Video support in the photo model (`VIDEO`, `CLOUDFLARE_STREAM`, duration, `PROCESSING`/`FAILED` states): never used in `server/src`.
- `ContentBlock.projectId` and its index: nothing writes it.
- `EmailMessage.locale`: written, never read.
- `GET /api/admin/ping`: a placeholder used only by a test (`server/src/modules/admin/admin.routes.ts:10-13`).
- Website: `usePublicProject` (`client/lib/public-projects.ts:82`) and `getFormatters` (`client/i18n/server.ts:37`) are not used.
- **Benefit of fixing:** less to understand. Removing schema parts needs a migration, so leave them unless they get in the way.

## CQ-03 · Rules written twice, once per side, with nothing keeping them in step · P3 · Confirmed

- Video link parsing: `client/lib/embeds.ts:19-39` and `server/src/modules/content/embeds.ts:23-38`.
- Style choices: `client/lib/style.ts:39-50` and `server/src/modules/content/style.ts`.
- Slug rules: `client/lib/format.ts:43` and `server/src/lib/slug.ts`.
- Cache tag names in three places: `client/lib/public-api.ts`, `client/lib/revalidate-request.ts:11`, `server/src/middleware/revalidate-after-write.ts:8`. If the API adds a tag the website does not know, the instant refresh for that save is silently refused.
- **Benefit of fixing:** a small test that feeds one side's list to the other would catch drift. Worth doing for the cache tags at least.
- **Effort:** small.

## CQ-04 · Housekeeping · P3 · Confirmed

- **Very large files:** `client/components/admin/PageSections.tsx` 1740 lines; `client/components/live-edit/LiveEditor.tsx` 1027; `client/lib/api.ts` 856; `server/src/modules/pages/blocks.ts` 618.
- **Version mismatch:** `client/package.json` has `@types/node ^20` while the project runs Node 24.
- **Mixed pinning in the website:** eight libraries use `^` ranges next to pinned ones (three, react-three, i18next, lucide, motion, react-i18next, recharts).
- **Stale build folders in the type-check list:** `client/tsconfig.json:39-44` includes `.next-build`, `.next-qa` and `.next-e2e`.
- **API lint is not type-aware** (`server/eslint.config.js:9`), so a forgotten `await` is not caught by lint.
- **`req.session!`** appears 27 times in the API; a typed helper would remove the need.
- **Deprecation warning during tests:** "Calling client.query() when the client is already executing a query is deprecated and will be removed in pg@9.0", printed by each test worker. It will matter when `pg` is upgraded to version 9. Where it comes from was not traced.

## What not to change

- The 1092-line `server/src/modules/pages/page-originals.ts` is data, not logic.
- The single-process design (timers and rate limits in memory) fits one small instance and is documented as such (`server/src/middleware/rate-limits.ts:6-7`). It only needs revisiting if a second instance is ever added.
- No architectural change is recommended.
