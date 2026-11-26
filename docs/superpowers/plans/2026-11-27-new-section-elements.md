# New Section Elements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The admin can add buttons, lists, quotes, dividers or spacers, videos, map embeds and 2–3 columns to any page, give any section a dark "night" background, and hide a section without deleting it.

**Architecture:** Each new element is one more variant of the existing section system:
- A zod schema in `server/src/modules/pages/blocks.ts`.
- A `block_type` enum value.
- An admin and a public serializer.
- A form in `client/components/admin/PageSections.tsx`.
- A renderer in `client/components/sections/PageBlocks.tsx`.

Columns hold a short stack of simple elements (heading, text, image, button, list) and reuse those same schemas and renderers. Their photos go in `content_block_media` at position `column * 100 + index`, so delete protection keeps working.

The live editor shows new section types as a real preview. It edits them in its side panel with the same form the admin page form uses, so every type has one form and one renderer.

**Tech Stack:** Express 5 + zod 4 + Prisma 7 (Postgres enum migration) + Vitest/supertest; Next.js 16.4 + React 19; `node --test` for pure client modules.

**Spec:** `docs/superpowers/specs/2026-11-27-editable-site-pages-design.md` (section "Section types → New basic elements", style addition `surface`, "Hide (my call)", "Editor"; this plan is delivery step 2 of 3).

## Global Constraints

- **Server tests run from PowerShell.** A full `npx vitest run` crashes a random worker on this machine, which happened before this work too. Verify the whole suite by running each test file on its own (loop in Task 4, Step 5).
- **Local API** is at `127.0.0.1:4000`. Use `localhost:3000` for the site in the browser.
- **Text fields:** `…Ka` is required where the field is required; `…En` and `…Ru` are optional (existing `requiredText` / `optionalText` in `server/src/modules/content/fields.ts`). Fallback order: ru → en → ka.
- **Links:** every link goes through `SAFE_HREF` (server) / `isSafeHref` (client).
- **No raw HTML from the admin** reaches a page.
- **iframes:** only for allow-listed sources: YouTube (served from `youtube-nocookie.com`), Vimeo (`dnt=1`) and Google Maps embed URLs. Every iframe gets `title`, `loading="lazy"`, `referrerPolicy="strict-origin-when-cross-origin"` and `allowFullScreen`.
- **Public-site design rules** (`DESIGN.md`, brand book):
  - No all-caps or monospace labels.
  - No arrows on internal links.
  - Gold is for lines and figures only on light backgrounds; gold buttons carry black text.
  - Quotes use the About page look: a gold left line and the `t-meta` source line.
- **Client files:** `"use client"` files keep `@/` imports. New pure modules in `client/lib/` import only types, or siblings with a `.ts` extension, so `npm test` (node) can load them.
- **Commits:** only the files each task names. Leave `client/components/3d/house/*`, `client/i18n/locales/*/house.json` and `client/AGENTS.md` alone.

## Review Focus

1. **The admin pastes the whole Google Maps embed code** (`<iframe src="https://www.google.com/maps/embed?pb=…" …></iframe>`) into the map field. The form keeps only the address, and the map shows. *Pinned by Task 6 (`extractIframeSrc` tests).*
2. **A YouTube link in any common form** (`watch?v=`, `youtu.be/`, `/shorts/`, `/embed/`, extra `&t=30s`) plays. A link to another site, or a YouTube page that isn't a video, gives a clear error instead of a broken frame. *Pinned by Task 3 (`parseVideoUrl` tests).*
3. **A photo used only inside a column can't be deleted** from the photo library while the page uses it. *Pinned by Task 4 (media delete → 409).*
4. **A hidden section never reaches visitors.** It is missing from the public API answer, not just hidden by CSS, but stays in the admin answer with `hidden: true`. *Pinned by Task 1.*
5. **A night section with buttons and a quote stays readable** in the site's light and dark themes, at 1440 px and 390 px. *Pinned by Task 9 (screenshots).*

---

### Task 1: Section style: night surface and hide switch (server)

**Files:**
- Modify: `server/src/modules/content/style.ts`
- Modify: `server/src/modules/pages/blocks.ts`. `toPublicBlock` returns `null` for a hidden section.
- Test: `server/test/integration/content/sections.test.ts` (new file; reuse the `send`/`page()` helpers pattern from `pages.test.ts`)

**Interfaces:**
- Produces: `blockStyleInput` gains `surface: z.enum(["default", "night"]).optional()` and `hidden: z.boolean().optional()`. `BlockStyle` gains `surface: "default" | "night"` (default `"default"`) and `hidden: boolean` (default `false`).

- [ ] **Step 1: Write the failing tests.**
  - `"saves a night surface and the site gets it"`: a heading with `style: { surface: "night" }` makes the public block's `style.surface` equal `"night"`, and the admin block's too.
  - `"a hidden section stays in the admin but never reaches the site"`: two headings, the second with `style: { hidden: true }`. The admin answer has 2 blocks, the second with `style.hidden === true`. The public answer has 1 block.
  - `"old sections read as visible on the default surface"`: a heading saved without style reads back `style` containing `{ surface: "default", hidden: false }`.
- [ ] **Step 2: Run and confirm they fail.** From PowerShell in `server/`, run `npx vitest run test/integration/content/sections.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the schema, defaults and the hidden filter.
- [ ] **Step 4: Run and confirm they pass.** Run the same command, plus `test/integration/content/pages.test.ts` (it asserts full style objects; update those expectations to include the two new keys). Expected: PASS.
- [ ] **Step 5: Commit** with `feat(server): night surface and hide switch for page sections`.

---

### Task 2: Button, list, quote and divider sections (server)

**Files:**
- Modify: `server/prisma/schema.prisma`. In `enum BlockType`, add `button`, `list`, `quote`, `divider` and `columns`. Add `columns` now, so step 2 needs only one migration.
- Create: the migration via `npx prisma migrate dev --name new_section_types` (it applies to the local dev DB and regenerates the client). The SQL must be only `ALTER TYPE "block_type" ADD VALUE …` lines.
- Modify: `server/src/modules/pages/blocks.ts`
- Modify: `server/docs/API_CONTRACTS.md` §8.1. Document the four shapes.
- Test: `server/test/integration/content/sections.test.ts`

**Interfaces:**
- Produces: input shapes (strict objects; every variant also takes `style`):
  - `button`: `{ items: ButtonItem[] }` with 1–3 items. `ButtonItem = { labelKa: requiredText(40), labelEn/labelRu: optionalText(40), href: string (SAFE_HREF, required, ≤500), look: "primary" | "secondary" | "link" (default "primary"), newTab: boolean (default false) }`.
  - `list`: `{ ordered: boolean, items: { textKa: requiredText(300), textEn/textRu: optionalText(300) }[] }` with 1–30 items.
  - `quote`: `{ textKa: requiredText(500), textEn/textRu: optionalText(500), sourceKa/sourceEn/sourceRu: optionalText(120) }`.
  - `divider`: `{ variant: "line" | "space", size: "small" | "medium" | "large" }`.
- Produces: public shapes:
  - `button`: `{ items: { label, href, look, newTab }[] }`. Items whose `href` fails `SAFE_HREF` are dropped; a section with no items left is dropped.
  - `list`: `{ ordered, items: string[] }`.
  - `quote`: `{ text, source }`.
  - `divider`: `{ variant, size }`.
- Produces: admin shapes are the stored fields, as for the existing types.
- Produces, for Tasks 3 and 4: refactor the shared bodies of `heading`, `text`, `image`, `button` and `list` into style-less `z.strictObject` constants (`headingBody`, `textBody`, `imageBody`, `buttonBody`, `listBody`). `blockInput` then uses `<body>.extend({ style: blockStyleInput.optional() })`. `banner` keeps its own schema, because it has a refinement.
- Produces, for Task 4: refactor `publicContent` into `publicBody(type, data, imageAt: (position: number) => PublicImage | null, locale)`. It returns the public fields without `id` and `style`, so columns can call it for their elements.

- [ ] **Step 1: Write the failing tests.**
  - `"saves button, list, quote and divider sections, and the site shows them"`: post one of each, with En text on some. Assert the public `en` answer:
    - button: `items[0]` equals `{ label: "Call us", href: "tel:+995555000000", look: "primary", newTab: false }`;
    - list: `{ ordered: true, items: ["One", "Two"] }`;
    - quote: `{ text: "…", source: "…" }`;
    - divider: `{ variant: "line", size: "medium" }`.
    - The `ka` answer falls back to the Georgian text.
  - `"refuses an unsafe button link, an empty list, four buttons and an unknown divider size"`: each case gives 400.
- [ ] **Step 2: Run and confirm they fail.** Expected: FAIL (400 for the unknown types).
- [ ] **Step 3: Implement.** Run `npx prisma migrate dev --name new_section_types`, then the schemas, the `dataOf` / `toAdminBlock` / `publicBody` cases, and the doc section.
- [ ] **Step 4: Run and confirm they pass.** Run `sections.test.ts` and `pages.test.ts`, plus `npm run db:check-drift`. Expected: PASS, no drift.
- [ ] **Step 5: Commit** with `feat(server): button, list, quote and divider sections`.

---

### Task 3: Video and embed sections (server)

**Files:**
- Create: `server/src/modules/content/embeds.ts`
- Test: `server/src/modules/content/embeds.test.ts` (unit)
- Modify: `server/src/modules/pages/blocks.ts`, `server/docs/API_CONTRACTS.md` §8.1
- Test: `server/test/integration/content/sections.test.ts`

**Interfaces:**
- Produces:
  - `parseVideoUrl(url: string): { provider: "youtube" | "vimeo"; id: string } | null`. The YouTube id must match `/^[A-Za-z0-9_-]{11}$/`. Accepted hosts: `youtube.com`, `www.youtube.com`, `m.youtube.com`, `youtu.be`, `vimeo.com`, `www.vimeo.com` and `player.vimeo.com`. The Vimeo id is digits only.
  - `videoEmbedSrc(v): string`. YouTube becomes `https://www.youtube-nocookie.com/embed/<id>`; Vimeo becomes `https://player.vimeo.com/video/<id>?dnt=1`.
  - `embedSrc(url: string): string | null`. It accepts only an `https:` URL on host `www.google.com` with a path starting `/maps/embed`, and returns it unchanged. A video URL returns its `videoEmbedSrc`. Anything else gives `null`.
- Produces: input shapes:
  - `video`: `{ url: string ≤500, refined parseVideoUrl ≠ null ("unsupported_video"), captionKa/En/Ru: optionalText(200) }`.
  - `embed`: `{ url: string ≤2000, refined embedSrc ≠ null ("unsupported_embed"), titleKa: requiredText(120), titleEn/Ru: optionalText(120), height: "small" | "medium" | "large" }`.
- Produces: public shapes:
  - `video`: `{ src, caption }`.
  - `embed`: `{ src, title, height }`.
  - `src` is always rebuilt by the server, never echoed from input, except a Maps URL, which is returned after the host and path check.

- [ ] **Step 1: Write the failing unit tests** in `embeds.test.ts`:
  - These parse to `{ provider: "youtube", id: "dQw4w9WgXcQ" }`:
    - `https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s`
    - `https://youtu.be/dQw4w9WgXcQ`
    - `https://www.youtube.com/shorts/dQw4w9WgXcQ`
    - `https://www.youtube.com/embed/dQw4w9WgXcQ`
  - `https://vimeo.com/123456789` parses to `{ provider: "vimeo", id: "123456789" }`.
  - These give `null`:
    - `https://www.youtube.com/@channel`
    - `https://evil.test/watch?v=dQw4w9WgXcQ`
    - `http://youtu.be/dQw4w9WgXcQ` (not https)
    - `javascript:alert(1)`
  - `embedSrc("https://www.google.com/maps/embed?pb=abc")` returns that URL unchanged.
  - `embedSrc("https://www.google.com/search?q=x")` gives `null`.
  - `embedSrc("https://youtu.be/dQw4w9WgXcQ")` returns `"https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"`.
- [ ] **Step 2: Write the failing integration tests.**
  - `"saves a video and a map, and the site gets safe embed addresses"`: check the public `src` values and the `caption`, `title` and `height` fields.
  - `"refuses a video from another site and a non-map embed"`: each gives 400.
- [ ] **Step 3: Run and confirm they fail.** Run `npx vitest run src/modules/content/embeds.test.ts test/integration/content/sections.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run and confirm they pass.**
- [ ] **Step 6: Commit** with `feat(server): video and map embed sections`.

---

### Task 4: Columns (server)

**Files:**
- Modify: `server/src/modules/pages/blocks.ts`, `server/docs/API_CONTRACTS.md` §8.1
- Test: `server/test/integration/content/sections.test.ts`

**Interfaces:**
- Consumes: `headingBody`, `textBody`, `imageBody`, `buttonBody`, `listBody` and `publicBody` (Task 2).
- Produces:
  - **Input:** `{ type: "columns", columns: { items: Element[] }[] }`, with 2–3 columns and 0–8 items each. `Element` is the discriminated union of the five bodies on `type`, with no `style` and no nested `columns`.
  - **Storage:** a column photo goes in `content_block_media` at position `columnIndex * 100 + itemIndex`. `data.columns[c].items[i]` holds the element without `mediaId`.
  - **Admin output:** `columns[c].items[i]` carries the element fields, plus `mediaId` and `image` for image elements.
  - **Public output:** `{ columns: { items: PublicElement[] }[] }`. `PublicElement` is `{ type, ...publicBody(...) }`, called with `imageAt = (p) => image(c * 100 + i + p)`. Elements that come back null are dropped. A section whose columns are all empty is dropped.

- [ ] **Step 1: Write the failing tests.**
  - `"saves two columns with a heading, text, a photo, a button and a list, and the site shows them in order"`: assert the admin `columns[1].items[0].image.id` equals the uploaded id, and the public element types and texts in order.
  - `"a photo used in a column can't be deleted"`: `DELETE /api/admin/media/<id>` gives 409, the same answer the existing in-use check gives.
  - `"refuses one column, four columns, nine items, and columns inside columns"`: each gives 400.
- [ ] **Step 2: Run and confirm they fail.**
- [ ] **Step 3: Implement** `mediaOf`, `dataOf`, `toAdminBlock` and `publicBody` for columns.
- [ ] **Step 4: Run and confirm they pass.**
- [ ] **Step 5: Run the whole server suite, one file at a time.** From PowerShell in `server/`:

```powershell
$bad=@(); $n=0; foreach ($f in Get-ChildItem -Recurse src,test -Filter *.test.ts) { $o = npx vitest run $f.FullName 2>&1 | Out-String; if ($o -match "Tests\s+(\d+) passed \((\d+)\)") { $n += [int]$Matches[1]; if ($Matches[1] -ne $Matches[2]) { $bad += $f.Name } } else { $bad += "$($f.Name) (no summary)" } }; "passed: $n"; $bad
```

Expected: no file listed as bad. A file listed with "(no summary)" is the known worker crash; rerun that file alone and it must pass.
- [ ] **Step 6: Commit** with `feat(server): columns section with protected photos`.

---

### Task 5: Website types, styles and renderers

**Files:**
- Modify: `client/lib/api.ts`. Add the new variants to `BlockInputBase`, `AdminBlockBase` and `PublicBlockBase`, exactly as Tasks 2–4 produce them. Export `PublicElement`, `ElementInput` and `AdminElement` for columns.
- Modify: `client/lib/style.ts`.
  - `SectionStyle` gains `surface: Surface` (`"default" | "night"`) and `hidden: boolean`.
  - `cleanSectionStyle` and `DEFAULT_SECTION_STYLE` cover both.
  - Add `export const SURFACE_CLASS: Record<Surface, string> = { default: "", night: "surface-night construction-lines" }`.
- Create: `client/lib/embeds.ts` and `client/lib/embeds.test.ts`.
- Modify: `client/components/sections/PageBlocks.tsx`.

**Interfaces:**
- Produces, in `client/lib/embeds.ts`:
  - `isAllowedFrameSrc(src: string): boolean`. True only for `https://www.youtube-nocookie.com/embed/<11 chars>`, `https://player.vimeo.com/video/<digits>?dnt=1` and `https://www.google.com/maps/embed…`.
  - `extractIframeSrc(input: string): string`. If the input contains `<iframe`, it returns the `src` attribute value with HTML entities `&amp;` decoded. Otherwise it returns the input trimmed.
- Produces, in `client/components/sections/PageBlocks.tsx`:
  - `export function BlockBody({ block, pageTitle, align }: { block: PublicBlock; pageTitle: string; align: Align }): ReactNode`. This is the existing `blockContent`, exported and extended.
  - `export function ElementView({ element, align }: { element: PublicElement; align: Align })`, for column items.
  - `StyledSection` skips `style.hidden` and adds `SURFACE_CLASS[style.surface]`.
  - `KIND` entries: `button`, `list`, `quote`, `divider` and `video` use `"column"`; `embed` and `columns` use `"wide"`.

Rendering decisions:
- **button:** a row (`flex flex-wrap gap-3`, justified by `align`).
  - Looks map to `buttonClass`: `primary` uses `"primary"`, or `"light"` on a night surface; `secondary` uses `"outline"`; `link` is an underlined text link with no arrow.
  - Site paths use `ButtonLink` (`next/link`). `http(s)` links use `<a>`, with `target="_blank" rel="noopener noreferrer"` only when `newTab`.
- **list:** an `<ol>` or `<ul>` with the site's text classes (`space-y-2 text-[1.05rem] leading-[1.75] text-ink-soft`) and markers (`list-decimal` / `list-disc pl-5`).
- **quote:** the About page markup: a `blockquote` with `border-l border-gold pl-6`, the text at `text-[1.3rem]`, and `footer.t-meta text-muted` for the source.
- **divider:** `line` is `<hr className="border-line">` with vertical margin by size; `space` is an empty `div` with height 2, 4 or 8 rem, and `aria-hidden`.
- **video:** a 16:9 wrapper with an iframe (`allow="accelerometer; encrypted-media; picture-in-picture; fullscreen"`). Use `title` = caption, or "Video" when there is none. A figcaption follows when there is a caption. Skip the section if `!isAllowedFrameSrc(src)`.
- **embed:** an iframe with height `small` = 18rem, `medium` = 26rem, `large` = 36rem, full width, `border-0`, and the same src check.
- **columns:** `grid gap-[clamp(1.5rem,4vw,3rem)] md:grid-cols-2` (or `lg:grid-cols-3` for 3). Each column is a `space-y-5` stack of `ElementView`.

- [ ] **Step 1: Write the failing tests** for `client/lib/embeds.ts`:
  - `extractIframeSrc('<iframe src="https://www.google.com/maps/embed?pb=a&amp;b" width="600"></iframe>')` returns `"https://www.google.com/maps/embed?pb=a&b"`.
  - A plain URL comes back trimmed.
  - `isAllowedFrameSrc` is true for each of the three allowed forms.
  - It is false for `https://www.youtube.com/embed/x`, `https://evil.test/maps/embed` and `javascript:alert(1)`.
- [ ] **Step 2: Run and confirm they fail.** In `client/`, run `npm test`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `embeds.ts`, then the types, style and renderers.
- [ ] **Step 4: Verify.** In `client/`, run `npm test` (PASS), `npx tsc --noEmit` (clean) and `npx eslint lib components/sections/PageBlocks.tsx` (clean).
- [ ] **Step 5: Commit** with `feat(client): render the new section types on the website`.

---

### Task 6: Admin page form: new types, column editing, style controls

**Files:**
- Modify: `client/components/admin/PageSections.tsx`
- Modify: `client/components/admin/StyleControls.tsx`. Add a "Background" choice (`Site default` / `Dark band`) mapped to `surface`, and a "Hide this section from visitors" checkbox mapped to `hidden`.
- Modify: `client/components/admin/PageForm.tsx`. Replace its own picker logic at :182-200 with the helpers below.
- Create: `client/lib/section-preview.ts` and `client/lib/section-preview.test.ts`

**Interfaces:**
- Consumes: `api.ts` types (Task 5).
- Produces, in `PageSections.tsx`:
  - `SectionBody` variants for every new type. Editor fields keep all three languages as strings (`""` for empty), as the existing ones do.
  - A column element is `{ key: string } & (heading | text | image | button | list editor bodies)`.
  - `SECTION_TYPES` entries get `group: "Basic" | "Media" | "Layout"`, in this order:
    - **Basic:** heading, text, button, list, quote, divider.
    - **Media:** image, gallery, banner, video, embed.
    - **Layout:** textImage, cards, columns.
  - `export type PickTarget = { key: string; kind: "image" | "gallery" | "card" | "element"; cardKey?: string; elementKey?: string }`.
  - `export function pickerInitial(section: Section, target: PickTarget): ApiImage[]`.
  - `export function applyPicked(section: Section, target: PickTarget, images: ApiImage[]): Partial<Section> | null`. Used by both PageForm and LiveEditor.
  - `newSection`, `fromBlock`, `toBlockInput` and `validateSection` cover every new type. Error keys follow the server's paths, e.g. `blocks.3.columns.1.items.0.textKa`.
  - The embed field runs `extractIframeSrc` on change.
  - `sectionFields` renders a form for each new type. Columns: per column, a list of element cards with move up/down and remove controls, an "Add" menu for the 5 element types (disabled at 8), and a column-count select (2 or 3). Lowering from 3 to 2 moves the third column's items to the end of the second.
- Produces, in `client/lib/section-preview.ts`:
  - `toPreviewBlock(section: Section, lang: Locale): PublicBlock | null`. Converts editor state to the public shape in one language with the ru → en → ka fallback, and reuses `extractIframeSrc`. For `video` and `embed` it returns `null` (the live editor shows a placeholder card for them; Task 7). It is defined for every type, so the live editor can preview anything.

- [ ] **Step 1: Write the failing tests** for `toPreviewBlock`:
  - A `quote` with only `textKa` previews in `ru` with the Georgian text.
  - A `button` with `labelEn` previews in `ru` with the English label.
  - A `list` drops empty items.
  - `columns` keeps the element order, and an image element without a photo is dropped.
  - A `video` gives `null`.
- [ ] **Step 2: Run and confirm they fail.** Run `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** `section-preview.ts`, then the `PageSections.tsx` model, forms and pick helpers, `StyleControls.tsx`, and the `PageForm.tsx` switch to `pickerInitial` / `applyPicked`.
- [ ] **Step 4: Verify.** Run `npm test` (PASS), `npx tsc --noEmit` (clean) and `npx eslint components/admin lib` (clean).
- [ ] **Step 5: Commit** with `feat(admin): forms for the new section types and the section background and hide options`.

---

### Task 7: Live editor support

**Files:**
- Modify: `client/components/live-edit/LiveEditor.tsx`

**Interfaces:**
- Consumes: `toPreviewBlock` (Task 6), `BlockBody` (Task 5), `sectionFields`, `pickerInitial` and `applyPicked` (Task 6).
- Behavior:
  - `SectionContent` keeps its in-place editing for the existing 7 types. For the new types it renders `BlockBody` with `toPreviewBlock(s, lang)`. Video and embed get a placeholder card ("Video: <url>" / "Map: <title>"); a live iframe inside the editor would capture clicks. Every new type also gets a button, "Edit this section", that opens the section's side panel.
  - `SectionSettings` falls through to `sectionFields(...)` for the new types, so the side panel holds the full form, with `errorFor` wired to the editor's error map.
  - The `insert` helper opens the photo picker for nothing new. Columns start with 2 empty columns.
  - The picker logic at :180-198 is replaced by `pickerInitial` / `applyPicked`.
  - A hidden section shows at `opacity-50` with a "Hidden from visitors" pill in its toolbar.
  - The section wrapper adds `SURFACE_CLASS[s.style.surface]`.
- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify.** Run `npx tsc --noEmit` and `npx eslint components/live-edit` (both clean), and `npm test` (PASS).
- [ ] **Step 3: Commit** with `feat(live-edit): preview and edit the new section types in place`.

---

### Task 8: End-to-end check in the browser

**Files:** none committed. A throwaway script lives in the session scratchpad.

- [ ] **Step 1:** With the dev servers running (API :4000, site :3000), create a temporary admin, as in step 1's e2e script. Create a published page `e2e-elements` holding one of each new section:
  - a night-surface section with a quote and two buttons;
  - columns with a photo (uploaded via `/api/admin/media`);
  - a hidden heading;
  - a YouTube video;
  - a Maps embed.
- [ ] **Step 2:** Screenshot `/e2e-elements` at 1440 px and 390 px (iframes, per the browser memory note), in light and dark theme. Expected:
  - every section is readable and on-brand (Review Focus 5);
  - the hidden heading is absent;
  - the video and map frames load.
- [ ] **Step 3:** Sign in as the temporary admin in the browser, open the page's live editor, add a Button section, edit its label in the side panel and save. Expected: the button shows on the page within about 3 s (step 1's refresh).
- [ ] **Step 4:** In the admin page form, add a Map section by pasting the full Google `<iframe …>` code. Expected: it saves, and the map shows (Review Focus 1).
- [ ] **Step 5:** Delete the page and the temporary admin, and confirm both are gone.
