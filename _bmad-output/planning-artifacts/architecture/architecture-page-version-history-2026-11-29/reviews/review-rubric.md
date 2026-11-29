---
reviewed: ARCHITECTURE-SPINE.md, IMPLEMENTATION-PLAN.md (architecture-page-version-history-2026-11-29)
against: SPEC-page-version-history (SPEC.md, restore-rules.md, brownfield.md) and the code at feature/editable-site-pages (34b86fa)
date: 2026-11-29
reviewer: independent architecture review (rubric)
---

# Review: Page version history spine and plan

## Verdict

The spine is sound and mostly ratifies the existing code. These claims check out against the code:

- The PUT transaction writes the page row first (`pages.routes.ts:192-193`).
- GET requests never trigger revalidation (`revalidate-after-write.ts:38-42`).
- `resetDb` restores exactly the migrated rows (`test/helpers/db.ts:12-31` with `test/setup/global-setup.ts:119-135`).
- Under PostgreSQL READ COMMITTED, that page-row lock really does serialize `max(seq)+1`.

It does not yet fix every place where separately built units could diverge. Before stories are cut, fix one high finding (client tests can't load `fromBlock`) and eight medium ones. The main medium ones are:

- the columns rule that `safeParse` does not enforce;
- how to tell a slug conflict apart from a history conflict;
- CAP-3 being lost for good when the boot step fails;
- the time zone of restore labels;
- what exact shape a snapshot has (raw or normalized);
- a dependency cycle in T5's acceptance criteria.

None of these needs a structural redesign.

Tally: 0 critical, 1 high, 8 medium, 9 low.

---

## Checklist results

| Check | Result |
| --- | --- |
| Fixes the real divergence points for the tasks | Mostly. Gaps: snapshot normalization (M-5), where `withBlocks`/`PageRow` live (L-1), the shared draft shape across both editors (M-6 and H-1), how slug conflicts are detected (M-2), and how the server formats times (M-4). |
| Every AD Rule is enforceable and prevents its divergence | AD-8 doesn't fully prevent its divergence (M-1, columns). AD-12's narrowing has no mechanism (M-2). AD-5's "pin" has no mechanism (L-6). The others are enforceable. |
| Nothing under Deferred lets two units diverge | Pinning at launch (L-6) is the only borderline item. The others are fine. |
| Ratifies rather than contradicts the code | Yes. The exceptions are small: `dataOf`/`mediaOf`/`BlockRow` are private today (the plan does export the first two). `withBlocks`/`PageRow` are private to `pages.routes.ts`. The client test loader can't import `fromBlock` (H-1). |
| Covers CAP-1..CAP-8 and the spec constraints | All eight are mapped. Partial: CAP-3 under boot failure (M-3), CAP-7's columns rule (M-1), CAP-8's activity line (M-4 and L-8). The spine contradicts the brownfield companion on *how* originals and starting entries are produced (M-7). |
| Every feature-altitude dimension is decided, deferred or open | Deployment is decided. Not covered: code rollback, a timeout and alerting for the boot step, and future block-field data migrations versus stored snapshots (M-8 and L-7). |
| Plan dependencies and acceptance criteria match the spine | Not fully. T5 and T4 depend on each other (M-9). The plan's unit-test claims clash with how the tests actually run (H-1 and L-4). One CAP-8 criterion is missing (L-8). |

---

## Critical

None.

---

## High

### H-1: `page-history.ts` can't use `fromBlock` and still be tested by the client test runner

**Evidence**
- IMPLEMENTATION-PLAN.md:110 says `page-history.ts` turns `LoadedVersion.content` into draft fields "with `fromBlock`".
- IMPLEMENTATION-PLAN.md:111 requires unit tests for that function in `client/lib/page-history.test.ts`.
- The client runs its tests with `node --experimental-transform-types --test "lib/**/*.test.ts"` (`client/package.json:14`). The existing lib modules state the limit outright: "Only type imports and `.ts` siblings, so `npm test` can load it" (`client/lib/section-preview.ts:3`, and `lib/section-preview.test.ts:4` imports only a *type* from `PageSections.tsx`).
- `fromBlock` is a runtime export of `client/components/admin/PageSections.tsx:417`. That file imports React components through the `@/` alias (`PageSections.tsx:43-49`), and Node's type stripping can't load it.
- The spine's dependency rule (ARCHITECTURE-SPINE.md:52) says editors reach history "only through `PageHistory` and `page-history.ts`", so this function is the one place both editors share.

**Why it matters:** T7 can't meet its own done-when criteria as written. The likely workarounds each cause divergence. One is to drop the test. Another is to call `fromBlock` separately in each editor, which brings back the two-editor drift that AD-11 is meant to prevent. A third is for the implementer to quietly move `fromBlock`, a refactor nobody planned.

**Fix:** Pick one option in the spine and in T7:
- (a) Move `fromBlock`/`bodyFromBlock`/`newKey` (and `cleanSectionStyle`) into a loader-safe `client/lib/sections-from-api.ts`. It may use only type imports and `.ts` siblings. `PageSections.tsx` then re-exports it.
- (b) `page-history.ts` takes `fromBlock` as a parameter (`applyLoaded(content, draft, fromBlock)`), and the test passes a stub.

Option (a) is preferable. Add `client/lib/sections-from-api.ts` to the Structural Seed and to T7's files.

---

## Medium

### M-1: AD-8 relies on `blockInput.safeParse` to drop sections, but the schema accepts a columns section with every column empty

**Evidence**
- restore-rules.md §2: for a `columns` image element, "the section is kept if any column still has an element, else left out".
- The schema is `columns: z.array(z.strictObject({ items: z.array(element).max(8) })).min(2).max(3)` (`server/src/modules/pages/blocks.ts:88-94`). There is no minimum on `items`, so a columns section whose only elements were photos passes `safeParse` once those photos are removed.
- AD-8 (ARCHITECTURE-SPINE.md:98) lists only "remove column image elements … safeParse … omitting failures".
- T2's tests (IMPLEMENTATION-PLAN.md:52) cover only "a column image element is dropped and the section kept".

**Why it matters:** The section would be restored and saved as empty. The public renderer then quietly drops it (`blocks.ts:575` returns `null` when no column has items). The notice would list it as `trimmed` rather than omitted, which breaks CAP-7's "tells the admin exactly which … sections were not restored".

**Fix:**
- AD-8: add the step "a `columns` section whose columns are all empty after trimming is omitted with `missing_media`".
- State that a section is listed in exactly one of `omitted` or `trimmed`, and that omission wins.
- T2: add a test for "columns whose only elements were missing photos → omitted, not trimmed".

### M-2: AD-12's rule "check that the violated constraint is the slug" has no mechanism, and the codebase has no precedent for one

**Evidence**
- ARCHITECTURE-SPINE.md:118.
- `isUniqueViolation` checks only `error.code === "P2002"` (`server/src/modules/content/fields.ts:71-72`), and no code in `src/` reads Prisma error `meta`.
- With Prisma 7 and `@prisma/adapter-pg` (`server/package.json`), the shape of `P2002.meta` differs from the classic engine's `meta.target`. Two implementers (POST in T3 and PUT in T3, or whoever touches it next) can easily pick different, fragile checks. One wrong check turns every real slug conflict into a 500.

**Fix:** Decide the mechanism by *call site*, not by error metadata:
- Inside the transaction, wrap only `tx.page.create` / `tx.page.update` in a try. Turn a P2002 from that call into `slugTaken()`.
- Remove the outer `isUniqueViolation → slugTaken` catch in both routes (`pages.routes.ts:175-177`, `223-225`). A P2002 from `writeVersion` then reaches the error handler as a 500, as AD-12 intends.
- Put the existing slug-conflict tests and a forced `(page_id, seq)` conflict test in T3.

### M-3: If the boot step fails, CAP-3 is lost for good for every page saved before the next successful boot

**Evidence**
- AD-6 (ARCHITECTURE-SPINE.md:84): failure "is logged and never stops the server", and it fills only pages "with no `page_versions` row".
- AD-4 makes the first save after a failed boot write `seq = 1`, `kind = save`. A later boot then sees a row and skips that page, so the state before rollout is never captured.
- T6 (IMPLEMENTATION-PLAN.md:100) tests that "the server still starts" but not what happens next.
- Nothing raises an alert. On a single Render instance (`render.yaml:18`), only someone reading logs would notice.

**Fix:** Pick one:
- (a) Inside the PUT transaction, after the page row is locked, if the page has no `page_versions` rows, first write a `start` entry built from the pre-update state (read it before the update, or `SELECT … FOR UPDATE` first, then snapshot). The boot step then becomes an optimisation rather than the only path.
- (b) Accept the risk explicitly. Log at `error` level with a stable message, and add a RUNBOOK check ("after the first deploy, `SELECT count(*) FROM pages p WHERE NOT EXISTS (…kind='start'…)` must be 0").

Also give the boot step a time limit, so a slow database can't keep `listen` waiting past Render's health check (`healthCheckPath: /api/health/ready`, `render.yaml:26`).

### M-4: Restore times are formatted in two places with no fixed time zone

**Evidence**
- Conventions (ARCHITECTURE-SPINE.md:130): list labels are built "on the client … in the admin's locale".
- AD-9 (ARCHITECTURE-SPINE.md:103): the server writes the activity line `Page restored: <title> (from …)` but doesn't say how the time inside it is formatted.
- The server runs on Render in UTC. The existing convention for times shown to people is `Asia/Tbilisi` (`server/src/modules/auth/emails.ts:14`, `client/components/sections/builtin/live.tsx:112`).
- CAP-8's success line ties the two together: "labelled 'Restored from 12 Nov, 14:05' and an activity line saying the page was restored from that version".

**Fix:**
- Add a convention: every displayed time for this feature is formatted as `d MMM, HH:mm` in `Asia/Tbilisi`, with English month names. That covers the client labels in `page-history.ts` and the server activity message, through one shared format description.
- Define the exact activity strings: `Page restored: <titleKa> (from <time>)`, `(from the original launch version)`, `(from an earlier version)`.
- Check that the longest line fits `activity_log.message VarChar(300)`.

### M-5: AD-2 doesn't say whether the snapshot holds the stored values as they are or the normalized `blockInput` output, and CAP-1 and CAP-6 depend on that choice

**Evidence**
- AD-2 (ARCHITECTURE-SPINE.md:64) says `blocks` are "in the `blockInput` shape". That can mean either the recombined stored data (as `toAdminBlock` builds it, `blocks.ts:365-410`) or `blockInput.parse` output. The parsed output adds defaults (`newTab: false`, `look`, `points: []`) and turns `""` into `null` (`optionalText`, `fields.ts:12-18`).
- CAP-1 demands equality with `GET /api/admin/pages/:id`, which is the recombined raw data with `blockStyle()` filling in defaults (`blocks.ts:368`).
- CAP-6 demands that Reset followed by Save equals About in a freshly migrated database. After a save, the stored data is `dataOf(parse(body))`, which may differ from the hand-written migration JSON (for example `prisma/migrations/20261126230000_builtin_about_services/migration.sql`).
- T5's acceptance check (IMPLEMENTATION-PLAN.md:90) and the guard test (AD-5) would each pick their own comparison.

**Fix:**
- State in AD-2 that `snapshotOf` = `toAdminBlock(row)` with `id`, `image` and `images` removed (including `image` on column elements), and the page fields taken as stored. It applies no `parse`, so the boot step can never throw on old rows.
- Define one comparator, used by T3, T5 and the guard: compare both sides after `blockInput.parse` for each block and `seoInput.parse`/`pageStyle` for the page.
- Export `BlockRow` (`blocks.ts:358`), since the synthetic row in AD-8 needs that type.
- Say that the READY lookup fetches full `MediaAsset` rows, because `toImage` needs the provider fields (`media.serialize.ts:44-52`).

### M-6: The live editor has no SEO in its draft, and its "dirty" check can't see an SEO-only difference

**Evidence**
- The live editor's `Draft` has no `seo` (`client/components/live-edit/LiveEditor.tsx:47-65`), and its `toInput` sends none (`LiveEditor.tsx:92-111`).
- Save is disabled unless `JSON.stringify(draft) !== baseline` (`LiveEditor.tsx:146`, `416`).
- AD-11 (ARCHITECTURE-SPINE.md:113) says a load "replaces the draft's … SEO" and sends `seo` only after a load. T9 (IMPLEMENTATION-PLAN.md:122) says "Save is enabled after a load that differs from the current page".

**Why it matters:** If T9 keeps the loaded SEO outside the `Draft` (the natural move, since the live editor has no SEO panel), a version whose only difference is its SEO can't be saved. The spec constraint "the live editor's Save must send that snapshot's SEO" then quietly fails. T8 and T9 will also each choose their own shape for the shared fields.

**Fix:**
- In AD-11, name the shared shape that `page-history.ts` returns, for example `LoadedDraftFields = { texts…, sections: Section[], style: PageStyle, seo: SeoDraft }`.
- State that the live editor's `Draft` gains an optional `seo` and `restoredFrom`, set only by a load. Both are part of the dirty comparison, or a load always enables Save.
- Add "a version that differs only in SEO can be saved from the live editor" to T9.

### M-7: The spine overrides the canonical brownfield companion without recording the override

**Evidence**
- brownfield.md (Affected modules, "Database") says the new migration "also writes the starting entries (CAP-3) and the originals (CAP-6)". Its Implementation boundaries add: "The original is built once, at migration time".
- SPEC.md:10 declares the companions "the complete, preservation-validated contract".
- The spine moves originals into generated code (AD-5) and starting entries into a boot step (AD-6). The decision log marks these as user-adopted (`.memlog.md` lines 159-160), but the spine's frontmatter `sources: []` and its body never say that they replace the brownfield lines.

**Fix:** Do both:
- Add a short "Supersedes" note to AD-5 and AD-6, naming the brownfield lines and the user decision.
- Update brownfield.md, through `bmad-spec update`, so that implementers reading the "canonical contract" don't put inserts into the migration.

### M-8: Nothing governs what happens to stored snapshots when a later migration changes a section's fields

**Evidence**
- AD-2 (ARCHITECTURE-SPINE.md:64) covers only a change to the snapshot *envelope* ("A format change bumps `format`").
- Future migrations that rename or reshape block `data` fields follow the pattern of `20261126231000_services_faq_rule`, `20261128154340_home_section_types` and others. They rewrite `content_blocks` but would leave `page_versions.content` and `page-originals.ts` behind.
- AD-8's `safeParse` would then quietly drop whole sections from every older version, and from the pinned originals, as `invalid`. restore-rules.md §3 allows this as a fallback, but no rule tells the author of the next migration to transform history too.

**Fix:** Add a convention: "A migration that changes an existing section type's stored fields must either transform `page_versions.content` in the same SQL, or add a per-type upgrader that `loadSnapshot` applies before `safeParse`. Originals are upgraded by the same upgrader, never edited." Put this in DATABASE_DESIGN.md as part of T10.

### M-9: T5's acceptance criteria depend on T3 and T4, while T4 depends on T5

**Evidence**
- The plan diagram has `T5 --> T4` (IMPLEMENTATION-PLAN.md:14), and T4 "Depends on: … T5" (IMPLEMENTATION-PLAN.md:73).
- T5 "Depends on: T2" only (IMPLEMENTATION-PLAN.md:84). Yet its done-when (IMPLEMENTATION-PLAN.md:90) needs "saving 30 times" (T3's history write and prune), "`GET …/original`" (T4's route) and "Reset + Save" (T3's `restoredFrom`).
- Lane B (IMPLEMENTATION-PLAN.md:28) runs T5 before T4, so T5 can't close.

**Fix:** Keep T5's criteria to the guard test and the §4 content checks. Move the "30 saves, still the same original" and "Reset + Save equals fresh" criteria to T4, which then depends on T3, or to T10.

---

## Low

### L-1: `withBlocks` and `PageRow` are private to `pages.routes.ts`, but `versions.ts` needs them

`pages.routes.ts:71`, `78`. `snapshotOf(pageRow)` and `ensureStartingVersions` need the include and its type. Importing them from the routes file creates a cycle, because the routes import `versions.ts`.

**Fix:** Move `withBlocks`/`PageRow` into `versions.ts` (or `blocks.ts`). Add the move to the Structural Seed and to T2's files.

### L-2: AD-9's "no such row → `earlier`" also accepts ids that never existed

SPEC.md:58 says "The server accepts only an entry of the same page … anything else is refused", but ARCHITECTURE-SPINE.md:103 turns any unknown uuid into `earlier`. This only affects the label, so the impact is small.

**Fix:** Either record it as a deliberate relaxation of the spec, or send `{ id, seq }` and accept `earlier` only when `seq` is below the page's current lowest `seq` (provably pruned); refuse it otherwise.

### L-3: The AD-7 notice and `LoadedVersion` leave small shape details open

These are open:
- whether `position` counts from 0 or 1;
- what `id` each `AdminBlock` carries in `LoadedVersion.content.blocks` (`toAdminBlock` copies `block.id`, `blocks.ts:368`, and the synthetic row has none);
- whether `omitted`/`trimmed` positions refer to the version or to the loaded result.

**Fix:** State: positions count from 0 in the version; the UI adds 1; block ids are fresh random uuids, which `fromBlock` ignores (`PageSections.tsx:422` uses `newKey()`).

### L-4: T2's "unit tests" need a database

T2 (IMPLEMENTATION-PLAN.md:50-54) needs a saved page ("equal what `GET /api/admin/pages/:id` shows") and the READY media lookup. The server splits Vitest into `unit` and `integration` projects (`server/package.json:15-16`).

**Fix:** Put the round-trip and missing-media cases under `server/test/integration/content/page-versions.test.ts`, or inject a media lookup function so the AD-8 pipeline can be unit-tested with a stub.

### L-5: The load check is `status = READY` only, but the save check also requires `kind = IMAGE`

`assertReadyImages` checks `status: "READY", kind: "IMAGE"` (`fields.ts:78`), while AD-8 (ARCHITECTURE-SPINE.md:98) checks status only. If these ever disagree, CAP-7's "Saving that state succeeds" breaks with `INVALID_REFERENCE`.

**Fix:** Use the same filter (`status: READY, kind: IMAGE`), ideally through one shared helper in `content/fields.ts`.

### L-6: "Pinning the originals at launch" has no mechanism

AD-5 (ARCHITECTURE-SPINE.md:79) and Deferred (ARCHITECTURE-SPINE.md:201) say the guard "is switched to pin the file", but not how. RUNBOOK.md has no launch step for it yet.

**Fix:** Decide now: after launch, the guard compares a committed SHA-256 of `page-originals.ts` (or a `PINNED = true` flag the test reads) instead of the fresh database, and `originals:write` refuses to run while pinned. T10 then only flips the flag.

### L-7: Operations details are missing

- **Code rollback:** the table is additive and older code ignores it. Saves made during a rollback leave no entries. State this in one line.
- **Content migrations bypass history:** a later SQL migration that changes a built-in page writes no entry, so loading an older entry can undo that migration's change. Note it.
- **The boot step's insert style:** say whether each page gets its own insert or `createMany({ skipDuplicates: true })`. A P2002 inside one shared interactive transaction would abort every remaining insert.
- **`created_at` is the transaction start time:** Postgres `now()` is fixed when the transaction starts, so two concurrent saves can show times in the reverse of their `seq` order. That is acceptable, but say that `seq`, not time, decides order.

### L-8: The plan has no test for CAP-8's activity line

T3's done-when (IMPLEMENTATION-PLAN.md:70) tests labels only. CAP-8 also requires the activity line.

**Fix:** Add "the activity log gets `Page restored: …` with the source; an ordinary save keeps `Page updated: …`" to T3.

### L-9: Two tasks own the same document, and testing the boot step needs a seam

- `server/docs/API_CONTRACTS.md` is listed in both T4 (IMPLEMENTATION-PLAN.md:74) and T10 (IMPLEMENTATION-PLAN.md:128). Give it one owner.
- T6's "a forced failure is logged and the server still starts" (IMPLEMENTATION-PLAN.md:100) can't be tested against `src/index.ts`, which is a top-level script (`index.ts:31-40`). Add a testable `runBootSteps({ prisma, logger })` that `index.ts` awaits before `startServer`.

---

## Claims checked against the code (all hold unless noted)

| Spine claim | Evidence | Holds? |
| --- | --- | --- |
| The PUT transaction writes the page row first (AD-12) | `pages.routes.ts:192-213` (`tx.page.update` is the first statement) | Yes. The pre-transaction `existing` read and `assertReadyImages` (`:184-190`) stay unserialized, as they are today. |
| Concurrent saves of one page run one after the other | Interactive transaction under READ COMMITTED; the row lock comes from UPDATE, and the later `max(seq)` statement reads a fresh snapshot | Yes |
| GET requests don't trigger revalidation (AD-7) | `revalidate-after-write.ts:38-42`; mounted at `app.ts:169` | Yes |
| All `/api/admin` routes are behind `requireAdmin` (AD-13) | `app.ts:167`; route-walker reads the route table (`test/security/route-walker.test.ts:1-4`) | Yes |
| `toAdminBlock` can render a synthetic row built with `dataOf`/`mediaOf` (AD-8) | `blocks.ts:287`, `323` (private today; T2 exports them), `365-410` | Yes. `BlockRow` (`:358`) must also be exported, and media rows must be full `MediaAsset` rows (M-5). |
| Column photo positions stay consistent after dropping an element | `elementPosition` (`blocks.ts:97`) is recomputed by `mediaOf` from the trimmed input | Yes |
| `resetDb` restores exactly the migrated rows (T5) | `test/helpers/db.ts:12-31`, `global-setup.ts:119-135` | Yes. `page_versions` will be empty after reset, so tests that need start entries must call `ensureStartingVersions` explicitly. |
| The migration runs in Render's `preDeployCommand` | `render.yaml:23` | Yes |
| Media delete ignores history (AD-10) | `media.routes.ts:50-66`, `132-154` (hard delete) | Yes |
| The activity kind `page` exists | `schema.prisma` `enum ActivityKind` | Yes |
| Ids are uuid v7 | `@default(uuid(7))` throughout `schema.prisma` (generated by the client, so raw-SQL inserts must supply their own id) | Yes |
| The live editor omits SEO and menu; the form sends both | `LiveEditor.tsx:92-111`; `PageForm.tsx:89-116` | Yes (see M-6) |
| Loading `fromBlock` from `client/lib` | `PageSections.tsx:417`; `lib/section-preview.ts:3` | **No** (H-1) |
| `safeParse` alone enforces restore-rules §2 | `blocks.ts:88-94` | **No** for columns (M-1) |

## Capability coverage

| CAP | Covered by | Gap |
| --- | --- | --- |
| CAP-1 | AD-1, AD-2, AD-3, AD-13; T3 | Exact snapshot shape (M-5) |
| CAP-2 | AD-4; T3 | none |
| CAP-3 | AD-6; T6 | Lost for good if the boot step fails (M-3) |
| CAP-4 | AD-7, AD-13; T4, T7 | none |
| CAP-5 | AD-7, AD-11, AD-12; T7-T9 | The live editor's SEO and dirty check (M-6); `fromBlock` testability (H-1) |
| CAP-6 | AD-2, AD-5, AD-7; T5 | Equality comparator (M-5); pin mechanism (L-6); task cycle (M-9) |
| CAP-7 | AD-8, AD-10; T2, T4 | Columns rule (M-1); `kind = IMAGE` filter (L-5) |
| CAP-8 | AD-9; T3 | Time zone and format (M-4); activity-line test (L-8); unknown-id relaxation (L-2) |
