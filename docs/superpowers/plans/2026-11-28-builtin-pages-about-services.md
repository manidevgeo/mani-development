# Built-in Pages, Part A: About and Services as Sections

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The About and Services pages are built from sections the admin can edit, move, hide, delete and add to, in all 3 languages. On day one they look the same as today.

**Architecture:**
- Today's fixed parts become reusable section types:
  - **Content sections** with the text stored in the database: `feature`, `points`, `stats`, `steps`, `faq`.
  - **Live sections**, whose items come from the existing admin lists: `team`, `servicesList`.
- The page's top part (eyebrow, headline, lead) moves onto the `Page` row.
- A generator script reads today's text from `client/i18n/locales/{ka,en,ru}` and writes one SQL migration that fills both pages. Built-in photos are referenced by their `client/data/images.ts` key.
- The two routes render the page from the API through the shared `PageBlocks` renderer, inside `EditablePage`, so the live editor works on them.

**Tech Stack:** Express 5 + zod 4 + Prisma 7 + Vitest; Next.js 16.4, React 19, `node --test` for pure client modules.

**Spec:** `docs/superpowers/specs/2026-11-27-editable-site-pages-design.md` ("Content sections", "Live sections", "Built-in page rendering", "The top of the page"). Delivery step 3 is split into three parts: **A: About + Services (this plan)**, B: Home, C: Projects + Contact.

## Global Constraints

- Everything in the earlier plans still applies:
  - Run server tests one file at a time from PowerShell. A full `npx vitest run` crashes a worker on this machine.
  - The local API is at `127.0.0.1`.
  - Text fields are `…Ka` (required where marked) plus optional `…En` and `…Ru`, with the ru → en → ka fallback.
  - Links go through `SAFE_HREF` / `isSafeHref`, and no raw HTML is allowed.
  - Commit only the named files.
- **Day-one parity is the acceptance bar.** At 1440 px and 390 px, light and dark, in ka, en and ru, About and Services must match the baseline screenshots from Task 0. That covers order, text, photos, spacing, bands and borders. Exceptions, ruled in the spec:
  - The `<em>` markup in the titles is stored as plain text. Its span carries no style today, so this is invisible.
  - Each designed section renders its own vertical padding, so the seed uses `padding: "none"`.
- Interface strings stay in the i18n JSON: aria labels, "Best for" wording only as seeded text, list.label, list.empty, the team portrait alt.
- New sections render exactly the markup of today's JSX blocks, quoted in the tasks, with the texts replaced by fields.
- Built-in photo keys must match `/^[a-z0-9-]{1,60}$/`. An unknown key shows no photo.

## Review Focus

1. **Day-one parity in all three languages.** The Georgian and Russian texts come from their own JSON, not the English one, and the array lengths match. *Pinned by Task 3 (migration test per locale) and Task 7 (screenshots).*
2. **The API is down on the first visit after a deploy.** The page shows the site's error page with a retry, not an empty page or the old fixed layout (ruling below). Later failures keep the last good copy, as in step 1. *Pinned by Task 5 (manual check).*
3. **Sections the admin already added to a system page before this migration** are kept, after the new ones, and their order is preserved. *Pinned by Task 3.*
4. **The admin deletes every section of About.** The page shows only its top part, not the old layout. *Pinned by Task 5.*
5. **Team section with no team members.** It leaves no empty band or gap. *Pinned by Task 4 (renderer returns null, wrapper padding none) and Task 7.*

### Rulings made while planning (carry into the ledger)

- **Headline field.** The page title (`titleKa…`) stays the page's name, used by the admin list and the SEO fallback. A new `headline` field holds the visible `<h1>`, with fallback to the title. The spec said "title". This avoids renaming pages in the admin.
- **No fallback layout in code.** When the API is unreachable and no cached copy exists, the page shows the error page, as custom pages do. The spec allowed a code fallback; dropping it removes a second copy of every layout. The cost is an error page on a cold start with the API down.
- **Section rules.** A new section style `lines: "none" | "top" | "bottom"` reproduces the thin rules above and below today's parts (Numbers, Milestones, FAQ).

---

### Task 0: Baseline screenshots (before any change)

**Files:** none committed. Screenshots go to the session scratchpad.

- [ ] **Step 1:** With today's dev servers running, open `/about` and `/services` in a new Chrome tab inside a harness of two iframes (1440 px and 390 px wide, same origin). Screenshot every viewport-height slice of each page in light theme and in dark theme (`data-theme` on the iframe's `<html>`), for ka, en and ru. Save them with `save_to_disk`.
- [ ] **Step 2:** Record the saved paths in the ledger.

### Task 1: Page top fields and the `lines` style (server)

**Files:**
- Modify: `server/prisma/schema.prisma`, `model Page`. Add `eyebrowKa String? @map("eyebrow_ka") @db.VarChar(80)`, plus `eyebrowEn` and `eyebrowRu`, and `headlineKa`, `headlineEn`, `headlineRu` (`VarChar(200)`). All are nullable. Migration: `npx prisma migrate dev --name page_top_fields`.
- Modify: `server/src/modules/pages/pages.routes.ts`. The input schema gets `eyebrowKa/En/Ru: optionalText(80)` and `headlineKa/En/Ru: optionalText(200)`. Admin output gets the six fields. Public output gets `eyebrow` and `headline` (`headline` falls back to the picked title; `eyebrow` is "" when empty).
- Modify: `server/src/modules/content/style.ts`. `lines: z.enum(["none", "top", "bottom"]).optional()`, default `"none"`.
- Test: `server/test/integration/content/sections.test.ts`

- [ ] **Step 1: Write the failing tests.**
  - `"a page keeps an eyebrow and a headline, and the site falls back to the title"`: a page with `eyebrowKa` and `headlineEn` set. Public `en` has `eyebrow` (Georgian fallback) and `headline`. Public `ka` has `headline` equal to `titleKa`.
  - `"a section keeps its top or bottom rule"`: `style.lines` `"top"` round-trips. The default is `"none"`.
  - Update the full-style `toEqual`s in `pages.test.ts` to include `lines: "none"`.
- [ ] **Step 2:** Run the tests and confirm they FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `sections.test.ts` and `pages.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(server): page eyebrow and headline, and top/bottom section rules`.

### Task 2: Content and live section types (server)

**Files:** `server/prisma/schema.prisma` (`BlockType` gains `feature`, `points`, `stats`, `steps`, `faq`, `team`, `servicesList`; migration `new_builtin_section_types`), `server/src/modules/pages/blocks.ts`, `server/docs/API_CONTRACTS.md` §8.1.1, test `sections.test.ts`.

**Interfaces.** All of these are strict objects, and every section takes `style`.

**`feature`** (About story; Part B reuses it):
- Fields:
  - `imageSide`: `"left" | "right"`.
  - `mediaId`: `z.uuid().nullish()`.
  - `imageKey`: `/^[a-z0-9-]{1,60}$/`, nullish.
  - `imageAltKa`, `imageAltEn`, `imageAltRu`: `optionalText(200)`.
  - `eyebrowKa/En/Ru`: `optionalText(80)`.
  - `titleKa`: `requiredText(150)`; `titleEn/Ru` optional.
  - `docKa`: `richTextDoc`; `docEn`, `docRu`: nullish.
  - `quoteKa/En/Ru`: `optionalText(400)`.
  - `quoteSourceKa/En/Ru`: `optionalText(120)`.
- Refine: `mediaId` and `imageKey` can't both be set.
- Public: `{ imageSide, image: Image | null, imageKey: string | null, imageAlt, eyebrow, title, doc, quote, quoteSource }`.
- The photo goes in `content_block_media` at position 0.

**`points`** (Mission, Standards, Models):
- Fields:
  - `eyebrowKa/En/Ru` (80).
  - `titleKa`: required (150).
  - `leadKa/En/Ru` (400).
  - `noteKa/En/Ru` (300).
  - `layout`: `"side" | "stacked"`.
  - `look`: `"tiles" | "ruled" | "cards"`.
  - `items`: 1–12 × `{ titleKa req(120), titleEn/Ru, bodyKa req(600), bodyEn/Ru, extraKa/En/Ru (160) }`.
- Public: `{ eyebrow, title, lead, note, layout, look, items: { title, body, extra }[] }`.

**`stats`** (About numbers):
- Fields:
  - `labelKa/En/Ru` (80, the list's accessible name).
  - `items`: 1–8 × `{ valueKa req(20), valueEn/Ru, labelKa req(80), labelEn/Ru, noteKa/En/Ru (200) }`.
- Public: `{ label, items: { value, label, note }[] }`.

**`steps`** (About milestones, Services steps):
- Fields:
  - `eyebrowKa/En/Ru` (80).
  - `titleKa`: required (150).
  - `marker`: `"number" | "label"`.
  - `items`: 1–12 × `{ labelKa/En/Ru (20, the year), titleKa req(120), titleEn/Ru, bodyKa/En/Ru (600) }`.
- Public: `{ eyebrow, title, marker, items: { label, title, body }[] }`.

**`faq`**:
- Fields:
  - `titleKa`: required (150).
  - `items`: 1–30 × `{ qKa req(200), qEn/Ru, aKa req(2000), aEn/Ru }`.
- Public: `{ title, items: { q, a }[] }`.

**`team`** (live):
- Fields: `eyebrowKa/En/Ru` (80), `titleKa` required (150).
- Public: `{ eyebrow, title }`.

**`servicesList`** (live):
- No fields besides `style`.
- Public: `{}`.

**Steps:**
- [ ] **Step 1: Write the failing tests.**
  - `"saves each content and live section type and the site gets one language"`: one of each type, with ru fallbacks checked on one field per type.
  - `"a feature section shows a built-in photo by key, or an uploaded one, not both"`: `imageKey: "drawings"` gives public `imageKey: "drawings"` and `image: null`. Both keys together give 400. An `imageKey` of `"../x"` gives 400.
  - `"a photo used in a feature section can't be deleted"`: gives 409.
- [ ] **Step 2:** Run the tests and confirm they FAIL.
- [ ] **Step 3:** Implement, including the doc rows.
- [ ] **Step 4:** Run the tests and confirm they PASS.
- [ ] **Step 5: Commit** with `feat(server): feature, points, stats, steps, faq, team and services-list sections`.

### Task 3: Fill About and Services from today's text

**Files:**
- Create: `server/scripts/builtin-pages.ts`. It exports `aboutSections(locales)`, `servicesSections(locales)` and `pageTop(...)` builders, plus a CLI that writes a migration. It reads `../client/i18n/locales/{ka,en,ru}/{about,services,company}.json`.
- Create: the migration `server/prisma/migrations/<timestamp>_builtin_about_services/migration.sql`, written by the script and committed.
- Test: `server/test/integration/content/builtin-pages.test.ts`
- Test: `server/scripts/builtin-pages.test.ts` (unit, under the vitest unit project, so add `scripts/**/*.test.ts` to its include)

**Seeded content, in order.** Texts come from the JSON paths named. `<em>`/`</em>` is removed from titles. Fields marked "all 3" take each locale's own value.

**About top:**
- `eyebrow` = `about:page.eyebrow`
- `headline` = `about:page.title`
- `intro` = `about:page.lead`

**About sections:**
1. `feature`:
   - `imageSide` "left", `imageKey` "drawings", `imageAlt` = `story.imageAlt`
   - `eyebrow` = `story.eyebrow`, `title` = `story.title`
   - `doc` = one paragraph per `story.paragraphs[]`
   - `quote` = `story.quote`, `quoteSource` = `story.quoteAuthor`
   - style `{ padding: "none" }`
2. `points` (mission):
   - `eyebrow`, `title`, `lead` from `mission.*`
   - layout "side", look "tiles"
   - items = `mission.values[]` {title, body}
   - style `{ surface: "night", padding: "none" }`
3. `stats`:
   - `label` = `numbers.label`, items = `company:stats[]` {value, label, note}
   - style `{ padding: "none", lines: "bottom" }`
4. `points` (standards):
   - `eyebrow`, `title`, `note` from `standards.*`
   - layout "side", look "ruled"
   - items = `standards.items[]`
   - style `{ padding: "none" }`
5. `steps`:
   - `eyebrow`, `title` from `milestones.*`
   - marker "label", items = `milestones.items[]` {year→label, title, body}
   - style `{ padding: "none", lines: "top" }`
6. `team`:
   - `eyebrow`, `title` from `team.*`
   - style `{ padding: "none" }`

**Services top:** `eyebrow`, `headline` and `intro` from `services:page.*`.

**Services sections:**
1. `servicesList`: style `{ padding: "none" }`.
2. `steps`:
   - `eyebrow`, `title` from `steps.*`
   - marker "number", items = `steps.items[]`
   - style `{ surface: "night", padding: "none" }`
3. `points` (models):
   - `eyebrow`, `title` from `models.*`
   - layout "stacked", look "cards"
   - items = `models.items[]` {name→title, body, extra = `models.bestFor` with `{{audience}}` replaced by `best`}
   - style `{ padding: "none" }`
4. `faq`:
   - `title` = `faq.title`, items = `faq.items[]` {q, a}
   - style `{ padding: "none", lines: "top" }`

**Migration SQL:**
- Per page: `UPDATE pages SET eyebrow_*, headline_*, intro_* WHERE system_key = …`.
- Then shift existing blocks: `UPDATE content_blocks SET position = position + <n> WHERE page_id = (…)`.
- Then one `INSERT … SELECT gen_random_uuid(), id, <pos>, '<type>', '<json>'::jsonb FROM pages WHERE system_key = …` per section.
- JSON is emitted with `JSON.stringify`, and single quotes are doubled.

**Steps:**
- [ ] **Step 1: Write the failing unit tests** in `builtin-pages.test.ts`:
  - `aboutSections` gives 6 sections with types `["feature","points","stats","points","steps","team"]`.
  - The mission items count equals the `mission.values` length in each locale.
  - `titleKa` has no `<em>`.
  - The models `extraEn` equals `"Best for: " + best`, or whatever the en template says.
  - Every section passes `blockInput.parse`.
- [ ] **Step 2:** Run the tests and confirm they FAIL.
- [ ] **Step 3: Implement** the builders and CLI. Run `npx tsx scripts/builtin-pages.ts` to write the migration. Apply it with `npx prisma migrate dev`.
- [ ] **Step 4: Write the failing integration test** `"About and Services come from the database after the migration"`. The test DB runs every migration in global setup. Check:
  - `GET /api/public/pages/about?locale=ru` has `headline` equal to the ru `about.json` `page.title` without `<em>`.
  - Block types are in the seeded order.
  - The `feature` has `imageKey` "drawings".
  - The services `faq` has as many items as the ru JSON.

  Then a second test, `"sections added before the migration keep their place after the new ones"`. It can't run before the migration in the test DB, so instead it unit-tests the SQL text: the shift `UPDATE` comes before the INSERTs and uses the right count.
- [ ] **Step 5:** Run both test files and confirm they PASS.
- [ ] **Step 6: Commit** with `feat(server): fill About and Services with today's content as sections`.

### Task 4: Website renderers for the new types

**Files:** `client/lib/api.ts` (types), `client/lib/style.ts` (`lines`, `LINES_CLASS = { none: "", top: "border-t border-line", bottom: "border-b border-line" }`), `client/components/sections/PageBlocks.tsx` (renderers, `KIND` = `"bleed"` for all seven new types since each draws its own `shell`), `client/components/sections/builtin/*.tsx` (one file per type, so `PageBlocks.tsx` stays readable), `client/lib/builtin-images.ts` (resolve `imageKey` through `IMAGES`).

Each renderer reproduces today's markup, with fields in place of `t(...)`:
- **feature:** `about/page.tsx:36-55`. The image column follows `imageSide`. The quote shows only when set. `doc` renders through `RichText` with `space-y-4 leading-[1.75] text-ink-soft`.
- **points:**
  - "side" + "tiles" (night): `about/page.tsx:57-75`.
  - "side" + "ruled": `about/page.tsx:91-105`, with the note.
  - "stacked" + "cards": `services/page.tsx:53-69`, with `extra` in the `t-meta` footer line.
  - Other combinations use the same pieces. The eyebrow uses `text-night-muted` on a night band and `text-muted` otherwise.
- **stats:** `about/page.tsx:77-89`, with `aria-label` = label.
- **steps:**
  - marker "label": `about/page.tsx:107-122`.
  - marker "number": `services/page.tsx:35-51`, numbering `0{i+1}`.
- **faq:** `services/page.tsx:71-86`.
- **team:** `about/page.tsx:124-134`. It is an async server component that returns null when `getTeam(locale)` is empty.
- **servicesList:** `<ServicesList />`.

`StyledSection` adds `LINES_CLASS[style.lines]`.

`BlockBody` can't render async live sections in the client-side live editor. `BlockBody` takes `live?: boolean` (default true on the website). The live editor passes false, and live types then render a placeholder card: "Team members (edit them under Team)" / "Services list (edit under Services)".

- [ ] **Step 1: Write the failing tests** for `client/lib/builtin-images.ts`:
  - `builtInImage("drawings")` returns `{ src, width, height }` from `IMAGES`.
  - An unknown key returns null.
  - `"../x"` returns null.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** Run `npm test`, `npx tsc --noEmit` and eslint. Expected: clean.
- [ ] **Step 5: Commit** with `feat(client): render the content and live sections`.

### Task 5: About and Services render from the database

**Files:** `client/app/[lang]/(site)/about/page.tsx`, `client/app/[lang]/(site)/services/page.tsx`, `client/lib/public-api.ts` (`PublicPage` gains `eyebrow` and `headline`), `client/lib/api.ts`.

- Each route keeps its `generateMetadata`.
- Each route fetches `getPage(slug, locale)`. On an API failure it throws for the error boundary (ruling). `null` gives `notFound()`.
- It renders:

```tsx
<EditablePage pageId={page.id}>
  <div style={colors}>
    <PageIntro eyebrow={page.eyebrow} title={page.headline} lead={page.intro || undefined} />
    <PageBlocks blocks={page.blocks} pageTitle={page.title} />
  </div>
</EditablePage>
```

- `PageBlocks`' outer `pb-[clamp(2.5rem,6vw,4.5rem)]` must not add space under these pages, which end on their own padded section today. Pass `flush` to skip it, and use `flush` only on built-in pages.
- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify.** Run `npx tsc --noEmit`. Then with the dev servers running, `curl` `/about` and `/services` in ka, en and ru and confirm status 200 and that the h1 text matches the JSON.
- [ ] **Step 3:** Check Review Focus 4: delete all About sections through the API with a temporary admin, load `/about`, see only the top part, then restore them by re-running the migration's INSERTs from the script (`npx tsx scripts/builtin-pages.ts --apply about` against the dev DB).
- [ ] **Step 4: Commit** with `feat(client): About and Services are built from their sections`.

### Task 6: Editing the new sections and the page top

**Files:**
- `client/components/admin/PageSections.tsx`:
  - Body types, `newBody`, `fromBlock`, `toBlockInput`, validation and forms for the 7 types.
  - The feature photo uses `PhotoSlot` plus a "built-in photo: <key>" note when `imageKey` is set. Picking a photo sets `image` and clears `imageKey`.
  - New chooser groups "Content" (feature, points, stats, steps, faq) and "Live" (team, servicesList).
- `client/lib/section-preview.ts`: preview cases. Live types return null.
- `client/components/live-edit/LiveEditor.tsx`:
  - The page top edits eyebrow and headline inline, in the PageIntro slots, besides the title. On the page top, the title stays the page's name; its inline slot becomes the headline when the page is a system page, and the title moves to the "Page" side panel.
  - Live types show their placeholder card.
- `client/components/admin/PageForm.tsx`: Eyebrow and Headline `BiField`s under the title.

- [ ] **Step 1: Write the failing tests** for `toPreviewBlock`:
  - `points` keeps the item order.
  - `stats` previews in ru with the en value when ru is empty.
  - `feature` with `imageKey` keeps `imageKey`.
  - `team` gives `null`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** Run `npm test`, `npx tsc --noEmit` and eslint. Expected: clean.
- [ ] **Step 5: Commit** with `feat(admin): edit the content and live sections and the page top`.

### Task 7: Parity check and editing in the browser

**Files:** none committed.

- [ ] **Step 1:** Screenshot `/about` and `/services` in the same harness, slices, themes and locales as Task 0. Compare each pair. Every difference beyond a sub-pixel shift is a bug: fix it in the owning renderer and commit it as `fix(client): …`.
- [ ] **Step 2:** In the live editor on `/about` (the user's admin session, as in step 2):
  - change the headline;
  - move the stats section above the mission;
  - hide the milestones;
  - save.

  The site shows all three within about 3 s. Then undo all three and save.
- [ ] **Step 3:** In the admin page form for Services, edit one FAQ answer in Russian and save. `/ru/services` shows it. Then restore it.
