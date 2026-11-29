---
name: 'Page version history and reset to original'
type: architecture-spine
purpose: build-substrate
altitude: feature
paradigm: 'layered Express modules (routes → module helpers → Prisma), ratified from the existing server; client editors share admin components'
scope: 'Page history, restore and reset-to-original across server/src/modules/pages, the Prisma schema, the admin page form and the live editor'
status: draft
created: '2026-11-29'
updated: '2026-11-29'
binds: [CAP-1, CAP-2, CAP-3, CAP-4, CAP-5, CAP-6, CAP-7, CAP-8]
sources: []
companions:
  - ../../../specs/spec-page-version-history/SPEC.md
  - ../../../specs/spec-page-version-history/restore-rules.md
  - ../../../specs/spec-page-version-history/brownfield.md
  - IMPLEMENTATION-PLAN.md
---

# Architecture Spine — Page version history and reset to original

## Design Paradigm

The existing layered module layout, unchanged: an Express router per area calls plain helper functions in the same module folder, which use Prisma directly. No new service layer, repository layer or job runner.

| Layer | Where | New here |
| --- | --- | --- |
| Routes | `server/src/modules/pages/pages.routes.ts` | history read routes; version write inside the existing save routes |
| Module helpers | `server/src/modules/pages/` | `versions.ts` (canonical snapshot, load, write, prune, boot reconcile; owns `withBlocks`/`PageRow`), `page-originals.ts` (generated data) |
| Data | `server/prisma/schema.prisma` | `PageVersion` model |
| Admin UI | `client/components/admin/` | `PageHistory.tsx` (panel + restore notice), used by both editors |
| Pure client logic | `client/lib/` | `page-history.ts` (labels, `applyLoaded`) |

```mermaid
flowchart LR
  PF[PageForm] --> PH[PageHistory panel]
  LE[LiveEditor] --> PH
  PH --> L[page-history.ts]
  PF --> L
  LE --> L
  PH --> API[client/lib/api.ts]
  PF --> API
  LE --> API
  API -->|HTTP| R[pages.routes.ts]
  R --> V[versions.ts]
  R --> B[blocks.ts]
  R --> MN[menu.ts]
  V --> B
  V --> O[page-originals.ts]
  V --> M[media.serialize.ts]
  R --> P[(Prisma)]
  V --> P
  BOOT[src/boot.ts runBootSteps] --> V
```

Dependency rule: `versions.ts` may use `blocks.ts`, `media.serialize.ts`, `content/*` and Prisma; `blocks.ts`, `menu.ts` and `media/` never import `versions.ts`; `pages.routes.ts` takes `withBlocks`/`PageRow` from `versions.ts`. `page-history.ts` imports no `.tsx` file; editors pass `fromBlock` into it.

## Invariants & Rules

### AD-1 — History is one page-owned table
- **Binds:** CAP-1, CAP-2, CAP-3, CAP-5, CAP-8
- **Prevents:** history split across tables or attached to blocks, menus or media.
- **Rule:** Every history entry is a `page_versions` row owned by one page (`page_id`, cascade on page delete). Columns: `id` (uuid v7), `page_id`, `seq` (int), `kind` (`start` | `save`), `content` (jsonb), `author_id` (nullable, `SetNull` to `admin_users`), `author_name` (copied at save time; null for `start`), `restored_from` (`version` | `original` | `earlier`, nullable), `restored_from_at` (set only with `version`), `created_at`. Unique `(page_id, seq)`. No other table stores page history.

### AD-2 — One canonical snapshot form
- **Binds:** CAP-1, CAP-3, CAP-6, CAP-7
- **Prevents:** writers and checks that each mean something different by "the same page" (partial migrated styles vs normalized GET vs full client styles).
- **Rule:** `content` = `{ format: 1, page: { titleKa…headlineRu }, style, seo, blocks, media }`, produced only by `snapshotOf(pageRow)` from a row loaded with `withBlocks`:
  - each block = `blockInput.parse` of the recombined stored block (the `toAdminBlock` output minus `id` and previews), with `style` replaced by `blockStyle(style)`;
  - a block that fails the parse is kept as recombined, so the loader reports it `invalid` and `snapshotOf` never throws;
  - page `style` = `pageStyle(row.style)`, `seo` = `seoInput.parse(adminSeo(row))`;
  - `media` maps every referenced photo id, the share image included, to its file name.
  - Menu, slug, published state and timestamps never enter it. Originals use the same form.
  - Every equality in code and tests (CAP-1, CAP-6, the originals guard, the boot reconcile) is deep equality of canonical snapshots.
  - A change to the envelope bumps `format`; the loader keeps reading every older format.

### AD-3 — A version exists only for a committed save, and a committed save always reports success
- **Binds:** CAP-1, CAP-2
- **Prevents:** entries for failed saves, saves without an entry, and a committed save shown to the admin as failed (who then saves it twice).
- **Rule:**
  - The lock, the version write and the prune run inside the same `prisma.$transaction` as the page create/update; any error in them rolls the whole save back.
  - After commit the route always answers 2xx. Website refresh and `recordActivity` failures are logged, never thrown, and the menu for the response is read inside the transaction.

### AD-4 — One lock, one sequencer, gap-safe retention
- **Binds:** CAP-1, CAP-2, CAP-3, CAP-6
- **Prevents:** two writers choosing the same `seq`, lost starting entries, and cleanup removing too much or an original.
- **Rule:**
  - Every transaction that writes `page_versions` starts with `SELECT 1 FROM pages WHERE id = $1 FOR UPDATE` (PUT and the boot step; a POST's page is new).
  - `writeVersion` is the only code that picks a `seq`: highest + 1, read after the lock.
  - After inserting, it deletes the page's rows whose `seq` is below the 20th-highest.
  - Lists sort by `seq` descending; `created_at` is display only.
  - Transactions stay at PostgreSQL's default READ COMMITTED (no isolation option is passed); the row lock is what serializes.
  - Pruning touches only `page_versions`; originals are not in the database (AD-5).

### AD-5 — Originals are committed code data that only a loader upgrade may adapt
- **Binds:** CAP-6
- **Prevents:** an original read from an edited database, a runtime path that changes one, and a later section-rule change silently dropping built-in sections from Reset.
- **Rule:**
  - `server/src/modules/pages/page-originals.ts` exports one canonical format-1 snapshot per system key, plus `PINNED` (false until launch).
  - `npm run originals:write` regenerates it from a freshly migrated database, and refuses while `PINNED`.
  - The guard test checks the originals against the fresh test database: before launch they must equal `snapshotOf` of each system page after `resetDb()`; once `PINNED`, the file's SHA-256 must equal the value committed in the test.
  - A permanent test checks that every original loads with an empty notice and passes `pageInput` and `assertHeroRule`.
  - A section-schema change that breaks this ships a loader upgrade step; the file itself is never edited. No route or job writes originals.

### AD-6 — The save path and the boot step both guarantee a starting entry
- **Binds:** CAP-3
- **Prevents:** a state never recorded, whether a boot step failed, the old instance saved during a split deploy, or a content migration changed a page.
- **Rule:**
  - **In PUT:** after the lock, if the page has no rows, `writeVersion` first records a `start` entry from the page as read before the update, then the `save` entry.
  - **At boot:** `runBootSteps` (awaited in `src/index.ts` before `startServer`, with a 10-second limit) runs one transaction per page. Under the lock, if the page has no entry, or its canonical snapshot differs from its newest entry, it appends a `start` entry.
  - A failure on one page is logged at error level, and the loop and the server carry on.

### AD-7 — Restore reads are GET-only, with fixed shapes
- **Binds:** CAP-4, CAP-5, CAP-6, CAP-7
- **Prevents:** a load that writes, refreshes the website cache, or returns a shape the two editors read differently.
- **Rule:** Three routes on the admin pages router, behind `requireAdmin`:
  - `GET /api/admin/pages/:id/versions` → `{ items: [{ id, seq, kind, createdAt, authorName, restoredFrom }], hasOriginal }`, where `restoredFrom` is `null`, `{ kind: "version", at }`, `{ kind: "original" }` or `{ kind: "earlier" }`. The query never selects `content`.
  - `GET /api/admin/pages/:id/versions/:versionId` → `LoadedVersion`.
  - `GET /api/admin/pages/:id/original` → `LoadedVersion`; 404 for custom pages.
  - `LoadedVersion` = `{ source, content, notice }`:
    - `source` = `{ kind: "version", id, at }` or `{ kind: "original" }`;
    - `content` = `{ titleKa…headlineRu, style, seo, ogImage, blocks: AdminBlock[] }`, where `blocks` use the `AdminBlock` shape of `GET /api/admin/pages/:id`, with fresh random ids;
    - `notice` = `{ missingMedia: [{ id, filename }], omitted: [{ position, type, reason: "missing_media" | "invalid" }], trimmed: [{ position, type }] }`, where `position` is the 0-based index in the version's `blocks`.

### AD-8 — Missing media and invalid sections are resolved on the server only
- **Binds:** CAP-7
- **Prevents:** the form and the live editor applying different drop rules, and photos that come back without previews.
- **Rule:** `loadSnapshot(content, findReadyImages)` does it all, in this order:
  1. One lookup of full `media_assets` rows with `status = READY` and `kind = IMAGE`, the same filter as `assertReadyImages`, shared from `content/fields.ts`.
  2. Clear missing single photos: `mediaId`, and `seo.ogImageId`.
  3. Remove missing ids from galleries, and column image elements whose photo is missing.
  4. Omit, as `missing_media`, a gallery left with fewer than 2 photos and a columns section left with no elements. Each other section changed in step 3 goes into `trimmed`.
  5. `blockInput.safeParse` the rest, omitting failures: `missing_media` if the section lost a photo, else `invalid`.
  6. Render the survivors through `toAdminBlock` on a synthetic row built with the exported `dataOf`, `mediaOf` and `BlockRow`.

  Each section appears in at most one list, and `omitted` wins. Clients show the notice as given and never re-check media.

### AD-9 — Restore source travels on the normal save
- **Binds:** CAP-8
- **Prevents:** a second save endpoint, and labels that change what is saved.
- **Rule:** `pageInput` gains optional `restoredFrom: "original" | uuid`.
  - POST refuses it (`restoredFrom: not_allowed`).
  - On PUT:
    - a version of the same page → `restored_from = version`, and `restored_from_at` = that row's `created_at`;
    - an existing version of another page → 400 `restoredFrom: unknown_restore_source`;
    - no such row → `earlier`;
    - `"original"` on a custom page → 400 `restoredFrom: original_only_built_in`.
  - The value sets only the label and the activity line. The saved content is always the request body.
  - Treating any unknown id as `earlier` deliberately relaxes the spec's "refuse anything else": a removed entry can't be told apart from one that never existed, and only the label is at stake.

### AD-10 — History never holds media
- **Binds:** CAP-7
- **Prevents:** photos becoming undeletable because an old version names them.
- **Rule:** No foreign key or join row from `page_versions` to `media_assets`. `usageOf`, the media delete route and the `PageOgImage` `SetNull` key stay unchanged. The boot step records a share image cleared by a delete race (AD-6).

### AD-11 — Loading changes only the editor draft, through one function
- **Binds:** CAP-5, CAP-6
- **Prevents:** a load that sends a request, restores slug, publish state or menu, loses SEO in the live editor, or saves one version's content under another's label.
- **Rule:** `page-history.ts` exports the only `applyLoaded(loaded, fromBlock)`. It returns `HistoryFields` = texts, `sections`, page `style`, `seo` (`SeoInput`) and `restoredFrom`, the last taken from the applied response's `source`.
  - Both editors' drafts hold `seo` and `restoredFrom`, and both count in the unsaved-changes check. The form maps `seo` through its existing `seoDraftFrom`.
  - The live editor's `seo` is `null` until a load, and both fields are sent on PUT only when set.
  - Slug, `isPublished` and menu are never touched. Over unsaved changes, a load asks first (`ConfirmDialog`).
  - A newer Load aborts the older fetch, and a late response is dropped.
  - Closing the editor clears the loaded state.

### AD-12 — Concurrency: last write wins, history keeps both [ADOPTED]
- **Binds:** CAP-1, CAP-2, CAP-5
- **Prevents:** half-merged pages, misordered entries, and a history conflict reported as "address already used".
- **Rule:**
  - There is no edit lock or version check (spec non-goal); the AD-4 lock serializes saves of one page, and each save adds its own entry.
  - `SLUG_TAKEN` is mapped only around the `tx.page.create` / `tx.page.update` call, and the routes' outer `isUniqueViolation` catch is removed. Any other unique violation fails the save with 500 and leaves history unchanged.

### AD-13 — One admin role, author from the session [ADOPTED]
- **Binds:** CAP-1, CAP-4
- **Prevents:** a new permission model, or an author taken from the request body.
- **Rule:** All new routes sit on the existing guarded `/api/admin/pages` router. The author is `req.session.user` (`id`, `name`); no request field names an author.

### AD-14 — Menu labels follow the title the same way from both editors
- **Binds:** CAP-5 (spec assumption on menu labels)
- **Prevents:** the live editor leaving a menu label on the old title, which `readMenu` then treats as a custom label, while the form updates it.
- **Rule:** On PUT without `menu`, when a title changes, the page's `navigation_items` whose label equals the title before the update (first 40 characters) are set to the new title in the same transaction. With `menu`, `applyMenu` works as today. This also applies to ordinary live-editor title edits.

## Consistency Conventions

| Concern | Convention |
| --- | --- |
| Naming | Model `PageVersion` / table `page_versions`; enum `PageVersionKind` (`start`, `save`); server module `versions.ts`; boot entry `src/boot.ts` `runBootSteps`; client component `PageHistory`; types `VersionListItem`, `LoadedVersion`, `HistoryFields`. |
| Data & formats | Ids uuid v7; JSON times ISO 8601; database `timestamptz(3)`; snapshot `format` integer; notice positions 0-based in the version (UI shows n+1). |
| Displayed times | One format everywhere in this feature: `Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tbilisi", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })`, e.g. "12 Nov, 14:05", on client labels and server activity lines. |
| Labels | List: "Starting state" (`start`, `seq` 1), "Site update" (other `start`), "Restored from <time>", "Restored from the original launch version", "Restored from an earlier version". Activity: `Page restored: <titleKa> (from <time>)`, `(from the original launch version)`, `(from an earlier version)`, kind `page`, kept within 300 characters by `recordActivity`. |
| Errors | Existing `AppError` envelope. 404 `NOT_FOUND`: version of another page, unknown version, original of a custom page. 422 `VERSION_UNREADABLE`: unknown `format`. 400 `VALIDATION_FAILED` on field `restoredFrom` (AD-9). A 422 `INVALID_REFERENCE` on saving a loaded version shows a toast suggesting to load it again. |
| Schema evolution | A migration that changes an existing section type's stored fields must, in the same change, transform `page_versions.content` in SQL or add a loader upgrade step; originals are adapted only by an upgrade step. Recorded in `server/docs/DATABASE_DESIGN.md`. |
| State & cross-cutting | Only PUT/POST and the boot step write history; all history reads are GET. Boot and post-commit failures log through the app logger. |
| Admin UI text | English, matching the existing admin screens; `Dialog`, `ConfirmDialog`, `useToast` and `Button` from the existing components. |

## Stack

| Name | Version |
| --- | --- |
| Node.js | 24.22.3 |
| Express | 5.3.0 |
| Prisma (client, CLI, adapter-pg) | 7.10.1 |
| zod | 4.6.7 |
| PostgreSQL | 18 |
| Next.js | 16.4.6 |
| React | 19.3.0 |
| Vitest (server) | 5.1.1 |

## Structural Seed

```mermaid
erDiagram
  pages ||--o{ page_versions : "history (cascade)"
  admin_users |o--o{ page_versions : "author (set null)"
  pages ||--o{ content_blocks : sections
  pages ||--o{ navigation_items : "menu (not in history)"
  content_blocks ||--o{ content_block_media : photos
  media_assets ||--o{ content_block_media : "restrict"
```

```mermaid
sequenceDiagram
  participant E as Editor
  participant R as PUT /pages/:id
  participant DB as Postgres (one transaction)
  E->>R: body (+ seo, restoredFrom after a load)
  R->>DB: SELECT page FOR UPDATE
  R->>DB: no history yet? read page, write start entry
  R->>DB: update page row (slug error → SLUG_TAKEN)
  R->>DB: rewrite blocks; menu or title-following labels
  R->>DB: re-read page → snapshotOf → insert save entry
  R->>DB: delete rows below the 20th-highest seq; read menu
  DB-->>R: commit (or roll back everything)
  R-->>E: 200 saved page; then refresh site + activity line (logged on failure)
```

```text
server/
  prisma/schema.prisma                      # + PageVersion, PageVersionKind
  prisma/migrations/<ts>_page_versions/     # additive
  src/boot.ts                               # runBootSteps (reconcile history)
  src/modules/pages/versions.ts             # snapshotOf, loadSnapshot, writeVersion, reconcile, withBlocks
  src/modules/pages/page-originals.ts       # generated originals + PINNED
  scripts/page-originals.ts                 # originals:write
client/
  components/admin/PageHistory.tsx          # panel, list, load/reset, restore notice
  lib/page-history.ts                       # labels, applyLoaded
```

## Capability → Architecture Map

| Capability / Area | Lives in | Governed by |
| --- | --- | --- |
| CAP-1 snapshot per save | save transaction in `pages.routes.ts`, `versions.ts` | AD-1, AD-2, AD-3, AD-4, AD-13 |
| CAP-2 keep 20 | `writeVersion` prune | AD-3, AD-4 |
| CAP-3 starting entry | `writeVersion` (PUT), `runBootSteps` | AD-4, AD-6 |
| CAP-4 History panel | `PageHistory.tsx`, list route | AD-7, AD-13 |
| CAP-5 load + save | load route, `applyLoaded`, both editors | AD-7, AD-11, AD-12, AD-14 |
| CAP-6 reset to original | `page-originals.ts`, original route | AD-2, AD-5, AD-7 |
| CAP-7 missing media | `loadSnapshot`, restore notice | AD-8, AD-10 |
| CAP-8 restore label | `pageInput.restoredFrom`, save route, list item | AD-9 |

## Deferred

- **Panel layout and wording** in both editors: `PageHistory` is the single owner, so no two units can diverge.
- **Storage limits.** About 20 entries × tens of KB per page in compressed `jsonb`. Revisit only if a page nears the 100 KB request cap or the database plan's storage fills.
- **Deployment and operations.** No new environment variable or service. The migration is additive and runs in Render's existing `preDeployCommand`; the boot step runs on each start. Saves the old instance makes during a split deploy are recorded as "Site update" at the next start. Rolling the code back leaves the table unused, and saves made meanwhile get no entry until the new code returns. During a split deploy the client shows "History isn't available yet" on a 404. A code change that alters the canonical form (for example a new style default) makes the next start add one "Site update" entry per page; that is expected and happens once.
- **`PageOgImage` set-null race** (a share image deleted between the usage check and the delete): left as is, per the spec's "media rules unchanged"; the next boot records the result.
- **Edit locking between admins**, and history for anything but pages: out of scope per the spec.
