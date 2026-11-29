---
review: adversarial
target: ARCHITECTURE-SPINE.md (+ IMPLEMENTATION-PLAN.md)
date: 2026-11-29
method: pairs of units one level below the spine that each obey every AD to the letter yet build incompatibly
---

# Adversarial review: page version history spine

## Verdict

The spine is mostly sound. The save transaction, the GET-only loads and originals kept in code are the right calls. It still leaves four holes that would let two careful implementers ship a broken feature: (1) the starting-entry backfill runs outside the page row lock that the spine relies on to keep saves in order, (2) there is no canonical snapshot form, so the "equals" in CAP-1, CAP-6 and the guard test means different things in different units, (3) the pinned originals have no protection against later changes to the section rules, and (4) the two editors give different menu and SEO results for the same restore. H1–H5 need a new or tighter AD before T2/T3/T6/T9 start. The rest can be closed as notes on existing ADs.

Severity: **High** = a stated guarantee (CAP or Constraint) is false in a reachable case. **Medium** = the units built to the ADs do not fit together, or the plan's tests pass while real use fails. **Low** = an edge case worth one line in an AD.

---

## H1 (High): The backfill and the save path are two `seq` owners with different locking, so CAP-3 can be lost

**Pair:** T6 `ensureStartingVersions` (AD-6) vs T3 `writeVersion` (AD-4, AD-12).

**What each does, per the ADs:**
- AD-4: the save path reads `max(seq)+1` *after* `tx.page.update`. That UPDATE (`pages.routes.ts:193`) takes the row lock, and under READ COMMITTED each later statement in the transaction sees rows committed by the save that held the lock before it. **This holds for PUT vs PUT.**
- AD-6: the backfill hard-codes `seq = 1` and ignores unique violations. It takes **no page lock**, and its snapshot read is a plain read.

**Interleavings under READ COMMITTED that obey both ADs:**

1. Backfill lists page P (no rows) and reads snapshot S0. A PUT on P starts: it updates and locks the row, reads `max = null`, inserts `seq = 1, kind = save` with S1, and commits. The backfill then inserts `seq = 1, start` with S0, gets a unique violation and ignores it as AD-6 says. **Result: only S1 is stored. The pre-rollout state S0 is lost**, which breaks CAP-3 ("so the first save after rollout can be undone").
2. The backfill inserts `seq = 1` but has not committed yet (for example, it runs every page in one transaction). The PUT reads `max = null` (it cannot see uncommitted rows), inserts `seq = 1`, waits on the unique index, then fails. AD-12 turns this into a 500 for the user, even though the backfill caused it.
3. AD-6: "its failure is logged and never stops the server." Every page the backfill missed then gets its first entry from the save path as `seq = 1, kind = save`, so the state before that save is gone for good. CAP-3 is broken with no race needed.
4. Split deploy (spine "Deferred: deployment"): the migration runs in `preDeployCommand`, so the old instance keeps serving on the new schema. A page it creates with POST after the new instance's backfill has no rows. Its first save on the new code is case 3. A save the old instance makes after the backfill is never recorded, which breaks the Constraint "no saved page without an entry".

**Proposed rule (replaces the locking part of AD-4, AD-6 and AD-12):**
> **AD-4′ One lock, one sequencer.** Every writer of `page_versions` (save path and backfill) starts its transaction with `SELECT 1 FROM pages WHERE id = $1 FOR UPDATE` and computes `seq` only after that. `writeVersion` is the only function that picks a `seq`. In the save path, if the page has no rows after taking the lock, `writeVersion` first inserts a `start` entry from the page as read *after the lock and before the update*, then the save entry. The PUT route therefore reads the page with `withBlocks` before `tx.page.update` (this changes the sequence diagram: lock, read before-state if needed, update, blocks, menu, re-read, version, prune).
> **AD-6′** The backfill runs one transaction per page, takes the same lock, checks again for zero rows, then inserts. It uses `ON CONFLICT (page_id, seq) DO NOTHING` per page, never a batch whose one conflict drops the others. A failure on one page is logged and the loop goes on.
> With this, CAP-3 holds even when the boot step fails or comes late, and the `(page_id, seq)` 500 in AD-12 becomes an unreachable backstop.

---

## H2 (High): No canonical snapshot form, so "equal" means three different things

**Pair:** T2 `snapshotOf` (writer) vs T5 guard test vs T8/T9 editors' save path (client round trip) vs the CAP-1 assertion in T3.

**Facts in the code:**
- Stored `data.style` is whatever the request sent (`dataOf`, `blocks.ts:323-335`). The built-in migrations store **partial** styles, e.g. `"style":{"padding":"none"}` and `{"padding":"none","lines":"bottom"}` (`migrations/20261126230000_builtin_about_services/migration.sql`).
- `GET /api/admin/pages/:id` **normalizes**: `style: blockStyle(data.style)` (`blocks.ts:368`, full 8-key object from `content/style.ts:49-62`), and feature defaults `{look, points, stats}` are added (`blocks.ts:380`).
- Both editors send the **client-normalized** style on every save: `cleanSectionStyle` fills all 8 keys (`client/lib/style.ts:39-50`, used by `fromBlock` at `PageSections.tsx:418`). Texts also go through `orNull`, `docOrNull` and `s()` (`PageSections.tsx:580-593`).

**How it breaks, with every AD obeyed:** AD-2 says "blocks in the `blockInput` shape" but not whether that means the raw stored `data` or the parsed and normalized output.
- If `snapshotOf` copies the raw `data`, the original About has `{"padding":"none"}`. After Reset and Save from either editor, the stored entry has `{background:null,…,lines:"none",padding:"none"}`. The CAP-6 success check ("identical to About in a fresh install") fails as a data comparison. T5's own check passes anyway, because a server test PUTs the original's content directly and never goes through `fromBlock`/`toBlockInput`. The test is at the wrong layer, so any data the client drops on the way through (fields it doesn't model, an empty doc turned into `null`) goes unnoticed.
- CAP-1 ("entry content equals what GET returned") is false for raw snapshots of migrated rows, because GET normalizes. The T3 author and the T2 author will write different comparers.

**Proposed rule (tighten AD-2):**
> **AD-2′ Canonical snapshot.** `snapshotOf` emits the canonical form. Each block is `blockInput.safeParse(raw)` output with `style = blockStyle(style)`. The page `style` is `pageStyle(...)` and `seo` is `seoInput.parse(adminSeo(row))`. Missing optional texts are `null`. A block that fails the parse (legacy data in a starting entry) is kept raw, so the loader reports it `invalid`, and it never throws. Every equality in tests and code (CAP-1, CAP-6, the guard, H8's drift check) is deep equality of canonical snapshots. A **client** unit test loads each original's `LoadedVersion.content.blocks` through `toBlockInput(fromBlock(b))` and the server test parses the result to the identical canonical block, so the browser path is held to the same contract.

---

## H3 (Medium-High): Pinned originals vs future section rules, so Reset can quietly drop built-in sections for good

**Pair:** T5 originals (AD-5: generated, then *pinned, never regenerated*) vs T2 loader (AD-8: a section that fails today's `blockInput` is omitted as `invalid`).

Both rules are fine alone. Together: once an AD-5 file is pinned, any later tightening of `blockInput` drops the affected built-in sections on every Reset. Examples: a new required field on `featureBody`, a renamed enum value in `pointsBody.look`, a new `.refine` like `blocks.ts:135-136`. If Home's hero is the one dropped, Reset can never be saved (`hero_first_on_home`, `pages.routes.ts:65`). AD-2's "bump `format`" covers changes to the snapshot *envelope*, not changes to the section schema. No step forces an upgrader, and the pinned guard (file hash) stays green.

**Proposed rule (extend AD-5 and AD-2):**
> **AD-5′** In addition to the pin, a permanent test asserts that `loadSnapshot(original)` for all five keys gives an **empty notice** (`missingMedia`, `omitted`, `trimmed` all `[]`), and that the result passes `pageInput` and `assertHeroRule(systemKey, …)`. A section-schema change that breaks this must ship a loader upgrade step (`format` n → n+1, applied on read). The pinned file is never edited; the loader adapts.

---

## H4 (Medium): Admin form vs live editor give different menus for the same restore

**Pair:** T8 PageForm integration vs T9 LiveEditor integration. Both obey AD-11 ("menu stays as it is in the draft").

- PageForm always sends `menu` (`PageForm.tsx:108-114`). `applyMenu` re-copies a label that "follows the title" from the *restored* title (`menu.ts:41-43`).
- LiveEditor never sends `menu` (`LiveEditor.tsx:91-111`), so `applyMenu` is skipped (`pages.routes.ts:218`). The navigation label keeps the *old* title text. From then on `readMenu` reports it as a **custom** label, because it no longer equals the title (`menu.ts:84-85`). The label is detached for good.

So the spec assumption "Restoring a page title also changes menu labels that were left empty" holds in one editor and is false in the other. The success signal (the restore is done in the live editor) is exactly the case that breaks it.

**Proposed rule (new AD-14):**
> **AD-14 Label-follows-title is decided by the save route, not the editor.** On PUT, when titles change and `menu` is omitted, every `navigation_items` row of the page whose label equals the *before-update* title (read after the AD-4′ lock, sliced to 40 characters) is updated to the new title in the same transaction. Both editors then give the same menu for the same body. The alternative is storing `null` to mean "follow the title" and resolving it on read.

---

## H5 (Medium): The live editor holds no SEO in its draft and no single owner applies a load

**Pair:** T7 `page-history.ts` ("turning `LoadedVersion.content` into the editors' draft fields") vs T9 LiveEditor vs T8 PageForm.

- The LiveEditor `Draft` has no `seo` (`LiveEditor.tsx:47-65`). `dirty = JSON.stringify(draft) !== baseline` (`:146`) and Save is disabled when not dirty (`:416`).
- AD-11 requires the live editor to send `seo` and `restoredFrom` after a load, but it doesn't say where they live.
  - **Built one way (kept outside the draft):** a version that differs from the live page *only* in SEO (an entry made by an SEO-only save in the admin form) loads as "no changes" and Save stays disabled. That restore can't be done from the live editor. T9's "Save is enabled after a load that differs" passes only for content differences.
  - **Built the other way (inside the draft):** it works, but PageForm keeps `SeoDraft` (strings, `SeoPanel.tsx:26-37`) and the LiveEditor would keep `SeoInput` (nulls). `page-history.ts` must then produce two shapes, which gives two owners of "which fields a load replaces".
- Race: T7 fetches on "Load". With two quick clicks (V1, then V2), the responses can arrive in either order. If an editor sets `restoredFrom` from the clicked id while the content comes from the response, it saves V1's content labelled "Restored from V2".

**Proposed rule (tighten AD-11):**
> **AD-11′** Both drafts carry `seo` and `restoredFrom` (LiveEditor: `seo: SeoInput | null`, where `null` = not loaded and not sent). `dirty` includes both. `page-history.ts` exports the only `applyLoaded(draft, loaded)`, typed on a shared `HistoryFields` subset (texts, sections, page style, seo, restoredFrom), and editors never write those fields from a `LoadedVersion` any other way. `restoredFrom` is taken from `loaded.source` of the response actually applied. A newer Load aborts the older fetch, and a stale response is dropped.

---

## H6 (Medium): The notice shape is underspecified, and AD-8 contradicts restore-rules §2 for columns

**Pair:** T2 `loadSnapshot` (AD-8) vs T7 notice rendering vs restore-rules §2.

1. **Columns:** restore-rules §2 says "kept if any column still has an element, else left out". `columnsBody` puts no minimum on `items` (`blocks.ts:87-93`), so a columns section with every image element removed **passes** `blockInput.safeParse`. AD-8 omits only on a parse failure, so the section is kept. It is saved, and the site then shows nothing for it (`blocks.ts:596` returns null).
2. **Double listing:** in AD-8's order, a gallery that drops from 2 photos to 1 first goes into `trimmed`, then fails `min(2)` and goes into `omitted`. The client lists it twice, or de-duplicates by its own rule.
3. **`position` has no frame:** is it the index in the version or in the loaded draft (which shifts after omissions)? Is it 0- or 1-based? Restore-rules says "position in the version". The client will naturally point at draft sections.
4. **Previews:** AD-8 says "one query for the referenced ids with status = READY". `fromBlock` takes photos only from previews (`b.image`, `b.images`, `PageSections.tsx:430,448`) and `toBlockInput` sends `b.image?.id ?? ""` (`:607`). If the loader fetches ids only, every photo comes back empty and the save fails. The query must return full rows, with the same `kind = IMAGE` filter as `assertReadyImages` (`content/fields.ts:75-81`).
5. **File names for the share image:** AD-2's `media` map covers "each referenced photo". Spell out that this includes `seo.ogImageId`, or the notice can't name a missing share image.

**Proposed rule (tighten AD-8 and AD-7):**
> **AD-8′** The media lookup returns full `media_assets` rows with `status = READY AND kind = IMAGE`. After trimming, a gallery with fewer than 2 photos, or a columns section with no elements left, is **omitted** with reason `missing_media`. Each section appears in exactly one of `omitted` / `trimmed` (omitted wins). `position` = 0-based index in the version's `blocks`. The client shows it as "section n+1 of the saved version". The `media` map includes the share image.

---

## H7 (Medium): A failure after commit turns a saved entry into a "failed save" on the client

**Pair:** T3 save route (AD-3: activity "after commit; its failure never removes an entry") vs T8/T9 editors' error handling.

At `pages.routes.ts:221-222` the route awaits `recordActivity` and `readMenu` **after** commit, still inside the `try`. Any throw there gives a 500, while the page and its entry are already committed. The editor shows "Could not save" and keeps `restoredFrom`. The admin presses Save again and gets a second "Restored from …" entry, and the first one was reported as failed. Seen from the client, CAP-1's "a failed save (server error) adds no entry" is false. AD-3 counts the entry as correct but never makes the response match it.

**Proposed rule (tighten AD-3):**
> After the transaction commits, the route always answers with success. Activity-log and response-building failures are logged, not thrown (`recordActivity` in a try/log; the menu for the response is read inside the transaction).

---

## H8 (Medium-Low): Page content changes outside the save path, so "no saved page without an entry" fails

**Pair:** the save path (AD-3) vs two other writers the spine doesn't mention.

1. **Share-image delete race:** `Page.ogImage` is `onDelete: SetNull` (`schema.prisma:554`), not Restrict. The media delete checks `usageOf` *outside* any lock (`media.routes.ts:136-141`). A PUT that sets `og_image_id = X` and commits between that check and the delete has its share image silently set to null by Postgres. The newest entry then no longer matches the live page. The comment at `media.routes.ts:143` assumes RESTRICT, which is wrong for this FK.
2. **Content migrations after launch:** `scripts/builtin-pages.ts:261` generates `UPDATE "pages"` / `content_blocks` SQL that runs in `preDeployCommand`. It changes live built-in pages with no entry. AD-6 skips pages that already have rows, so the migrated state is never recorded.

**Proposed rule (extend AD-6′, needs H2):**
> At boot, for each page (under the AD-4′ lock), if the canonical `snapshotOf(page)` differs from the newest entry's content, append a `start` entry (or a new kind `system`, labelled "Changed by a site update"). Change the `PageOgImage` FK to `Restrict`, matching what `usageOf` already promises, or list it as a known exception.

---

## H9 (Low-Medium): AD-12's "check the violated constraint is the slug" doesn't say how

**Pair:** T3's narrowing of `isUniqueViolation` (`content/fields.ts:71-72`, used at `pages.routes.ts:176,224`) vs the existing `slug_taken` tests.

The Prisma 7 driver-adapter runtime builds P2002 metadata from the adapter error (`resolveErrorMeta` in `@prisma/client/runtime/client.js`). The classic `meta.target` an implementer will reach for may be missing. A check of `meta.target?.includes("slug")` would then turn every real slug conflict into a 500, while the `(page_id, seq)` case still "works".

**Proposed rule:** one helper `uniqueViolationOn(error, "pages_slug_key")` in `content/fields.ts` that reads the adapter's constraint metadata, plus an integration test for both the slug conflict (409 `SLUG_TAKEN`) and a forced `(page_id, seq)` conflict (500).

---

## H10 (Low): Retention and label edge cases

- `delete seq <= newSeq - 20` (AD-4) keeps 20 rows only if `seq` has no gaps. Any future writer that skips or deletes a number breaks the count. A safer rule: delete rows with `seq <` the 20th-highest `seq` of the page.
- Restoring the `start` entry stores `restored_from = version` with `restored_from_at` = the boot time, so the label "Restored from 29 Nov, 03:12" names a time nobody saved anything. Either add `start` to the `restored_from` values or have the list label say "Restored from the starting state".
- Loading a version, then deleting one of its photos elsewhere (allowed by AD-10), then saving gives a 422 `INVALID_REFERENCE` with no field (`content/fields.ts:79-80`), so the admin can't tell which photo. That's acceptable by the spec, but say in AD-8 that the editor shows the error as a toast with a "load again" hint.

---

## Checks that held

- **Loads write nothing to page content:** the GET routes are skipped by `tagsForAdminWrite` (`middleware/revalidate-after-write.ts:38-42`). Block ids in `AdminBlock` are never read by the client (`fromBlock` makes new keys, `PageSections.tsx:422`), so the synthetic ids AD-8 needs are harmless.
- **PUT vs PUT ordering:** `tx.page.update` is the first statement (`pages.routes.ts:193`) and always writes `updated_at`, so it always takes the row lock. Under READ COMMITTED, later statements see the earlier save's committed entries, so `max + 1` is correct and the prune can't remove another save's new row.
- **Cleanup can't remove an original:** originals aren't in the database (AD-5). The only gap here is H3 (originals going bad, not being deleted).
- **The test baseline is migrated-only** (`test/setup/global-setup.ts:66-83`), so it's a valid source for originals, as long as the backfill stays at boot (AD-6) and never moves into migration SQL.
