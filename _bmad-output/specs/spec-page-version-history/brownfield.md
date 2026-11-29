# Brownfield notes

How the current code works where this feature touches it, what to reuse, and where the change stops. Checked against branch `feature/editable-site-pages` at `34b86fa` (2026-11-29).

## Current behaviour that shapes the design

- **Save replaces everything.** `PUT /api/admin/pages/:id` (`server/src/modules/pages/pages.routes.ts`) updates the page row, then `writeBlocks` deletes all of the page's `content_blocks` and creates them again, in one transaction. Nothing of the old state survives, so history has to copy it.
- **Two editors, two save bodies.** The admin form (`client/components/admin/PageForm.tsx`) sends texts, blocks, `style`, `seo` and `menu`. The live editor (`client/components/live-edit/LiveEditor.tsx`) sends texts, blocks and `style` only. Omitted `seo`/`menu` mean "leave as stored".
- **Built-in pages** (`kind = SYSTEM`): the server ignores `slug` and `isPublished` for them, can't delete them, and enforces Home's hero rule (`assertHeroRule`).
- **Photos.** Section photos live in `content_block_media` (foreign key `Restrict`), the share image in `pages.og_image_id` (`SetNull`). `DELETE /api/admin/media/:id` refuses while `usageOf` finds a current use. So a photo can be deleted once no current page uses it, even if an old version did: this is how CAP-7's case arises.
- **Admin read shape.** `GET /api/admin/pages/:id` (`toAdminPage` + `toAdminBlock`) returns each block's fields, its photo ids and photo previews. Both editors turn it into their draft with `fromBlock` (`client/components/admin/PageSections.tsx`).
- **Cache refresh.** `revalidate-after-write` refreshes the website after any POST/PUT/PATCH/DELETE under `/api/admin/pages`. GET requests don't trigger it.
- **Auth.** Every `/api/admin` route sits behind `requireAdmin`; the signed-in user is `req.session.user` (`id`, `name`, `email`). There is one admin role. Admin accounts are managed by CLI (`server/src/modules/auth/admin-accounts.ts`); there is no delete endpoint today.
- **No history exists.** No version, snapshot or audit table besides `activity_log` (one text line per action).

## Reuse

| Need | Reuse |
|---|---|
| Field and section rules for loading old versions | `blockInput`, `pageStyleInput`, `seoInput` (zod), with `safeParse` per section to drop invalid ones |
| Turning a stored version into an editor draft | `toAdminBlock`-style output, then the editors' existing `fromBlock` |
| Photo previews on load | `toImage` (`server/src/modules/media/media.serialize.ts`) |
| "Photo exists and is ready" check | the query in `assertReadyImages` (`server/src/modules/content/fields.ts`), as a lookup that reports instead of throwing |
| Author and time | `req.session.user`, same as `recordActivity` |
| Discard-changes prompt, dialogs, toasts | `ConfirmDialog`, `Dialog`, `useToast` already used by both editors |
| Rebuilding the original | committed migration SQL; `server/scripts/builtin-pages.ts` and its test for the section shapes |

## Affected modules

- **Database:** a new history table (per page: entry kind, content, time, author id with `SetNull`, author name copy; cascade on page delete). New additive Prisma migration. Starting entries (CAP-3) are written by the server at start and by the first save of a page without history. The five originals (CAP-6) are a generated data file in the server code, not database rows (user decisions, 2026-11-29).
- **Server, pages module:** write the entry and prune past 20 inside the existing create and update transactions; new read-only routes to list entries, load one, and load a built-in page's original (refused for custom pages); the missing-media and invalid-section report; accept and check the optional restore source, and use it in the entry label and the `recordActivity` message.
- **Client, admin form:** History button and panel; load into the draft without touching `menu`, `slug`, `isPublished`; Reset option on built-in pages; the missing-media notice.
- **Client, live editor:** the same History panel and Reset; after a load, its save body also carries `seo`.
- **Both editors:** remember which version (or the original) was loaded and send it as the restore source on Save.
- **Client, API types** (`client/lib/api.ts`): types for the list and the loaded version.
- **Tests:** server integration tests next to `test/integration/content/pages.test.ts`; client unit tests next to the existing `lib/*.test.ts`.

## Implementation boundaries

- No change to how the public site reads or renders pages, to `revalidate-after-write`, or to the media delete rules.
- The only change to the `PUT` request shape is the optional restore source (CAP-8). Apart from that label, saving a loaded version is an ordinary save.
- No new admin role or permission.
- No history for any model other than `Page`.
- The originals are generated once from a freshly migrated database and committed; the running app never regenerates them.
- One deliberate behaviour change: when the live editor saves a new title, menu labels that followed the old title now follow the new one, as the admin form already does.
