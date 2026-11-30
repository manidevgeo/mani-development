# Implementation plan — Page version history and reset to original

For approval. Built on `ARCHITECTURE-SPINE.md` (the rules, cited as AD-n) and the spec (`CAP-n`, `restore-rules.md`). No application code is changed until this plan is approved.

## Order at a glance

```mermaid
flowchart LR
  T1[T1 Table + migration] --> T3[T3 Save writes history]
  T2[T2 Canonical snapshot + loader] --> T3
  T2 --> T5[T5 Originals + guards]
  T1 --> T4[T4 History read routes]
  T3 --> T4
  T5 --> T4
  T3 --> T6[T6 Boot reconcile]
  T7[T7 Client types + History panel] --> T8[T8 Admin form]
  T7 --> T9[T9 Live editor]
  T4 --> T10[T10 Browser check + docs]
  T6 --> T10
  T8 --> T10
  T9 --> T10
```

**Parallel lanes**
- **Lane A (server, data):** T1, then T3, then T6.
- **Lane B (server, logic):** T2 (no table needed), then T5; T4 once T3 and T5 are in.
- **Lane C (client):** T7 starts on day one against the shapes fixed in AD-7 (mock responses), then T8 and T9 side by side.
- T10 closes once all lanes are in.

Every task ends green on `npm run typecheck`, `npm run lint` and the tests it names (server tests run from PowerShell). Existing suites must stay green, especially `test/integration/content/pages.test.ts`, `sections.test.ts`, `builtin-pages.test.ts` and `test/security/route-walker.test.ts`.

## Tasks

### T1 — History table and migration
- **Depends on:** nothing.
- **Files:**
  - `server/prisma/schema.prisma`
  - new `server/prisma/migrations/<timestamp>_page_versions/migration.sql`
  - new `server/test/integration/schema/page-versions.test.ts`
- **Work:**
  - The `PageVersion` model and `PageVersionKind` enum (AD-1), with relation fields on `Page` and `AdminUser`.
  - CHECKs: `restored_from` must be one of `version`, `original`, `earlier`; `restored_from_at` is set exactly when `restored_from = version`.
  - Additive only.
- **Done when:**
  - `prisma migrate deploy` works on a fresh database and on the local database with its edits.
  - `npm run db:check-drift` passes.
  - Tests:
    - deleting a custom page removes its versions;
    - deleting an admin sets `author_id` to null and keeps `author_name`;
    - a duplicate `(page_id, seq)` and a bad `restored_from` are refused.

### T2 — Canonical snapshot and loader
- **Depends on:** nothing.
- **Files:**
  - new `server/src/modules/pages/versions.ts`, which takes over `withBlocks`/`PageRow` from `pages.routes.ts`
  - `server/src/modules/pages/blocks.ts`: export `dataOf`, `mediaOf`, `BlockRow`; no behaviour change
  - `server/src/modules/content/fields.ts`: a shared `findReadyImages`, used by `assertReadyImages` too
  - new `server/src/modules/pages/versions.test.ts` (unit)
  - new `server/test/integration/content/page-versions.test.ts` (round trip)
- **Work:**
  - `snapshotOf(row)` in the canonical form (AD-2).
  - `loadSnapshot(content, findReadyImages)`: the AD-8 steps, returning `{ content, notice }`. An unknown `format` gives 422 `VERSION_UNREADABLE`.
- **Done when:**
  - **Unit tests** (stub lookup) cover `restore-rules.md` §2 row by row:
    - image, banner and textImage are left out;
    - a gallery of 3 losing 1 is trimmed, and a gallery of 2 losing 1 is left out;
    - a column image element is dropped and the section trimmed; a columns section left empty is left out;
    - card, feature, services-overview and share images are emptied;
    - a non-`READY` or non-`IMAGE` row counts as missing;
    - each section is listed once, with positions 0-based in the version;
    - an invalid section is omitted as `invalid` and the rest still load.
  - **Integration round trip:** for every section type, a saved page's snapshot, loaded with all photos present, has blocks that pass `blockInput`. Saving those blocks back gives an equal canonical snapshot.
  - The migrated About page (partial styles) and the same page after a client-style save give equal canonical snapshots.
  - Menu, slug and published state never appear in a snapshot.

### T3 — Saving writes history
- **Depends on:** T1, T2.
- **Files:**
  - `server/src/modules/pages/pages.routes.ts`
  - `server/src/modules/pages/versions.ts` (`writeVersion`)
  - `server/src/modules/pages/menu.ts` (title-following labels, AD-14)
  - `server/test/integration/content/page-versions.test.ts`
- **Work:**
  - PUT: take the lock first. Record a `start` entry from the pre-update state if the page has no history. Then update, re-read, write the `save` entry and prune below the 20th-highest `seq` (AD-3, AD-4, AD-6). POST writes the first `save` entry.
  - Add `restoredFrom` to `pageInput` with the AD-9 checks, and write the activity lines in the fixed format.
  - Move the `SLUG_TAKEN` mapping onto the page create/update call and remove the outer catch (AD-12).
  - After commit, always answer success: log failures of `recordActivity` and of the site refresh, and read the menu inside the transaction (AD-3).
  - AD-14: when the menu is omitted, labels that follow the title are updated.
- **Done when (integration tests):**
  - N saves give N entries, newest first, with author name and time; a create makes entry 1.
  - The first save of a page with no history gives a `start` entry holding the state before the save, plus the `save` entry.
  - A live-editor body (no `seo`, no `menu`) stores the page's current SEO in the entry.
  - Changing only the menu leaves the entry's content unchanged.
  - With no `menu` in the body, a title change moves labels that followed the old title and keeps custom labels.
  - A failed save adds no entry and leaves the page unchanged. Cases: field error, hero rule, photo not ready, taken slug (still 409 `SLUG_TAKEN`), and a forced `(page_id, seq)` conflict (500).
  - A forced `recordActivity` failure still returns 200, and the entry exists.
  - 25 saves leave exactly the 20 newest; another page's history is untouched.
  - Two saves of one page sent at once both succeed, with different `seq`, and the page equals the later one.
  - `restoredFrom` cases:
    - a same-page version is labelled with its time;
    - another page's version gives 400;
    - an unknown id gives `earlier`;
    - `"original"` on a custom page gives 400;
    - any `restoredFrom` on POST gives 400;
    - the saved content always equals the body;
    - the activity line reads `Page restored: …`, while an ordinary save keeps `Page updated: …`.

### T4 — History read routes
- **Depends on:** T1, T3, T5.
- **Files:**
  - `server/src/modules/pages/pages.routes.ts`
  - `server/test/integration/content/page-versions.test.ts`
  - `server/docs/API_CONTRACTS.md` (T4 owns this document)
- **Work:** the three GET routes and the shapes of AD-7.
- **Done when (integration tests):**
  - Without a session every route answers 401, and `route-walker` passes.
  - The list carries no `content`; `hasOriginal` is true only for built-in pages.
  - These give 404: a version of another page, an unknown id, and the original of a custom page.
  - Loading writes nothing: `updated_at` and row counts don't change, and the revalidator stub is never called.
  - A version whose photo was later deleted through the media route loads with the right notice.
  - CAP-6: after About is edited and saved 30 times, `GET …/original` is unchanged. A PUT of the original's content with `restoredFrom: "original"` makes About's canonical snapshot equal the fresh database.

### T5 — Original launch snapshots and their guards
- **Depends on:** T2.
- **Files:**
  - new `server/scripts/page-originals.ts`
  - new `server/src/modules/pages/page-originals.ts` (generated, committed, `PINNED = false`)
  - new `server/test/integration/content/page-originals.test.ts`
  - `server/package.json` (`originals:write`)
- **Work:** generate the five originals and add the guard and loadability tests (AD-5).
- **Done when:**
  - The guard passes, and fails if a built-in page's text or section changes in the migrated baseline.
  - `originals:write` refuses while `PINNED` is true.
  - Every original loads with an empty notice and passes `pageInput` and the hero rule.
  - Each original matches `restore-rules.md` §4:
    - Home has no eyebrow or headline;
    - the Services FAQ has `lines: none`;
    - no page colors and no share image;
    - no uploaded photos.

### T6 — Boot reconcile
- **Depends on:** T3 (shares `writeVersion` and the lock).
- **Files:**
  - new `server/src/boot.ts` (`runBootSteps({ prisma, logger })`)
  - `server/src/index.ts` (await it before `startServer`)
  - `server/test/integration/content/page-versions.test.ts`
- **Work:** AD-6 at boot: one transaction per page under the lock, a 10-second overall limit, and error-level logs.
- **Done when:**
  - Pages with no history get one `start` entry equal to their state.
  - A page changed directly in SQL (as a content migration would) gets a "Site update" entry.
  - An unchanged page gets nothing.
  - Two runs, in a row or at the same time, add nothing extra.
  - A boot run alongside a PUT leaves both the starting state and the save.
  - A forced failure on one page is logged, the other pages are done, and `runBootSteps` resolves.

### T7 — Client types and the shared History panel
- **Depends on:** the AD-7 shapes only (mocked until T4 lands).
- **Files:**
  - `client/lib/api.ts` (`VersionListItem`, `LoadedVersion`; `restoredFrom` and optional `seo` on `PageInput`)
  - new `client/lib/page-history.ts` and `client/lib/page-history.test.ts`
  - new `client/components/admin/PageHistory.tsx`
- **Work:**
  - The panel:
    - lists entries using the fixed labels and time format;
    - offers "Load" on each entry and, on built-in pages, "Reset to original";
    - asks before replacing unsaved changes;
    - aborts an older load when a newer one starts;
    - shows the restore notice (sections as "section n+1");
    - shows errors as toasts, with "History isn't available yet" on 404.
  - `page-history.ts`: the labels, and `applyLoaded(loaded, fromBlock)` (AD-11), with `fromBlock` passed in so the file runs under `node --test`.
- **Done when (unit tests):**
  - Every label and time case is covered (Tbilisi time).
  - `applyLoaded` returns only `HistoryFields`, with `restoredFrom` taken from `source`.
  - The notice text lists every item.

### T8 — Admin page form
- **Depends on:** T7 (and T4 for a real run).
- **Files:** `client/components/admin/PageForm.tsx`.
- **Work:**
  - A History button in the header actions.
  - The draft gains `restoredFrom` and fills its fields through `applyLoaded`, with `seo` via `seoDraftFrom`. Menu, slug and the publish switch stay as they are.
  - `restoredFrom` is sent on save.
  - The notice shows above the form until a save or the next load.
- **Done when (in the browser, on a built-in and a custom page):**
  - Load, then Cancel: the live page is unchanged.
  - Load, then Save: the live page shows the version, the menu is unchanged, and a "Restored from …" entry appears.
  - Reset appears only on built-in pages.

### T9 — Live editor
- **Depends on:** T7 (and T4 for a real run). Runs alongside T8.
- **Files:** `client/components/live-edit/LiveEditor.tsx`.
- **Work:**
  - A History button in the bottom toolbar.
  - The draft gains `seo` (null until a load) and `restoredFrom`. Both count in the unsaved-changes check, and both are sent only when set (AD-11).
- **Done when (in the browser, on Home and a custom page):**
  - A load shows the version in place, while a signed-out browser still sees the live page.
  - Save makes it live within about 3 seconds, with the version's SEO stored.
  - A version that differs only in SEO can be saved.
  - Reset on Home keeps the hero first.

### T10 — Check end to end, update docs
- **Depends on:** T4, T6, T8, T9.
- **Files:**
  - `server/docs/DATABASE_DESIGN.md`: table, schema-evolution convention
  - `server/docs/RUNBOOK.md`: launch step to set `PINNED` and commit the hash
  - `docs/superpowers/specs/2026-11-27-editable-site-pages-design.md`: mark "no version history" superseded
- **Done when:**
  - The spec's success signal is shown in the browser at 1440 px and 390 px: About edited, loaded back and saved, then reset to original and saved.
  - After Reset + Save from each editor, the newest entry's content equals the original (canonical).
  - The deleted-photo case of CAP-7 is shown with its notice.
  - All server and client suites pass.

## Cross-cutting checks the plan relies on

| Concern | Where it is handled |
| --- | --- |
| A failed save leaves no history entry | AD-3; T3 failure tests |
| A committed save never shows as failed | AD-3; T3 forced activity failure |
| Cleanup can't remove originals | AD-4, AD-5 (not in the database); T4 30-saves test |
| Loading never changes the live site | AD-7, AD-11; T4 "writes nothing", T8/T9 signed-out check |
| Saves at the same time; boot alongside a save | AD-4, AD-6, AD-12; T3 and T6 concurrency tests |
| Starting state never lost | AD-6 (save path + boot); T3 first-save test, T6 |
| One meaning of "equal" | AD-2; T2 round-trip and migrated-vs-client tests, T10 |
| Same menu result from both editors | AD-14; T3 label test |
| Old versions after future schema changes | AD-2 `format`, AD-5 loadability test, schema-evolution convention |
| Photo deletion still allowed | AD-10; T4 deleted-photo test |
| Existing behaviour kept | request shapes unchanged except optional `restoredFrom`/`seo`; existing suites green. One deliberate change: AD-14 (live-editor title edits now move title-following menu labels) |
| Performance | per save: one lock, one max lookup, one insert, one ranged delete on `(page_id, seq)`; the list never reads `content`; a load does one photo lookup; boot reads each page once |
| Storage | about 20 × tens of KB per page in compressed `jsonb`; no media copied |
| Recovery | boot failures only log; a failed site refresh leaves a true entry; an unreadable snapshot gives 422 and leaves the editor as it was; a stale photo on save gives a toast to load again |
