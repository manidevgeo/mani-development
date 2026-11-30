# Editable site pages (design)

Agreed in conversation on 2026-11-27. Project: full design.

## Why

The admin wants a fully customisable website, the way WordPress works. The five built-in pages (Home, Projects, Services, About, Contact) should be editable like the custom pages: change any text in any language, swap photos, move, hide or delete any part, and add new parts such as headings, text, images and buttons. The admin can't say in advance what will change or how often, so assume anything on these pages may change.

Today:
- **Custom pages** are built from sections in the admin panel (`server/src/modules/pages/blocks.ts`, `client/components/admin/PageSections.tsx`, `client/components/live-edit/LiveEditor.tsx`).
- **Built-in pages** have `Page` rows (kind `SYSTEM`), and the admin can already add sections to them. But the public routes (`client/app/[lang]/(site)/{page,about,services,projects,contact}`) ignore those rows apart from SEO. They render fixed JSX, with their text in `client/i18n/locales/{ka,en,ru}/*.json` and their images in `client/data/images.ts`, so none of it can be edited.

## Goals

1. **Built-in pages are made of sections.** Every part a visitor sees today becomes a section the admin can edit, move, hide or delete, in all three languages. The admin can add any section type anywhere.
2. **Day one looks the same.** After the switch, each page looks the same as it does now. The current text in all three languages is copied into the sections, so nothing changes until the admin changes it.
3. **New basic elements.** Button, list, quote, divider or spacer, video, embed, and columns (put things side by side). These are available on custom pages and built-in pages alike.
4. **Changes show in about 1–3 seconds.** When the admin saves anything, the website's saved copy of what changed is thrown away and rebuilt (on-demand refresh). Visitors keep getting fast, prebuilt pages.
5. **Same editing tools as now:** the "Edit page" button on the live site (`EditablePage` → `LiveEditor`) and the page form in the admin panel. New section types work in both.

## Non-goals

- Header and footer editing. The menu (`NavigationItem`) and contact details (settings) are already editable; the layout stays as it is. This may come later.
- Raw HTML or custom code typed in by the admin.
- Free choice of fonts, or styling every single element. The brand book (`DESIGN.md`) stays the default look. Sections keep today's controls: background and text color, alignment, padding and width (`server/src/modules/content/style.ts`), plus the new "surface" option below.
- Drafts, version history or undo for built-in pages. On a built-in page, Save means live. Custom pages keep their publish switch and preview links.
- Project detail pages (`projects/[slug]`): their layout and data stay. They may pick up the new basic elements if they share the section editor; see "Left to the builder".
- Interface text that isn't page content: form field labels, slider controls, screen-reader labels, error messages. That stays in the i18n JSON.

## Anti-goals (a failure even if it works)

- Pages get noticeably slower for visitors, or the site breaks when the API is briefly unreachable.
- The day-one pages look different from today: spacing, dark sections, the 3D house, light and dark mode, any of the 3 languages.
- A page edit takes longer than a few seconds to show, or the admin's own view shows stale content after saving.
- A photo in use can be deleted (today `content_block_media` prevents this; nested elements must keep that guarantee).
- Text a visitor sees becomes unsafe: no admin-typed HTML or script reaches the page. Links still go through `SAFE_HREF`.

## Approaches considered

1. **Grow the existing section system (chosen).** Add section types for every part of today's pages, plus new basic elements. The built-in routes render the page's sections from the database. This reuses the live editor, the 3-language fields, photo upload and protection, and the style controls, and new parts follow the brand book automatically. Cost: each section type is built by hand.
2. **A ready-made drag-and-drop builder (e.g. Puck).** It gives more free-form nesting out of the box. But it replaces the current editor and storage, so custom pages would have to move over, and 3 languages and photo protection would be rebuilt around it.
3. **Raw HTML builder.** Dropped: it breaks the brand easily, it is unsafe, and it is hard to keep in 3 languages.

How changes reach visitors (the admin chose C):
- A. Build every page fresh on each visit: changes are instant, but every visit waits for the API and database, and a cold API start can mean seconds.
- B. A saved copy refreshed about once a minute (as today): fast, but changes take 1–2 minutes.
- **C. A saved copy refreshed the moment the admin saves: fast, and changes show in about 1–3 seconds.**

## Design

### Section types

The kinds of section fall into three groups. Every text field is stored per language (`…Ka` required, `…En`/`…Ru` optional, with the existing fallback), and every section keeps the shared `style`.

**Existing (unchanged):** heading, text, image, banner, gallery, textImage, cards.

**New basic elements:**
- **button**: label (3 langs), link (`SAFE_HREF`), look (primary / secondary / text link), opens in new tab yes/no. One or more buttons in a row.
- **list**: items (3 langs each), bullet or numbered.
- **quote**: quote text, author or source (3 langs). Matches the About page quote (gold left line).
- **divider / spacer**: a line, or empty space (small / medium / large).
- **video**: a YouTube or Vimeo link, shown as a privacy-friendly embed. The `video` value already exists in the `BlockType` enum but isn't accepted yet.
- **embed**: a map or other iframe from an allow-list of hosts (Google Maps, YouTube, Vimeo); never free HTML. `embed` is also already in the enum.
- **columns**: 2 or 3 columns, each holding a short stack of simple elements (heading, text, image, button, list). There is one level of nesting only: no columns inside columns.

**Content sections that rebuild today's fixed parts** (generic enough to reuse anywhere):
- The **intro** (eyebrow, title, lead, optional side slot; on Projects the side slot is the live project summary) is the fixed top part of a built-in page, not a section. See "Built-in page rendering".
- **stats**: number + label pairs (About "numbers", `company.json` stats).
- **steps / timeline**: numbered or dated items with title + text (Services "how we work", About milestones).
- **faq**: question + answer pairs, opening and closing like today's `<details>` (Services FAQ).
- The About story, mission, philosophy and Services "models" map onto textImage, cards, quote and columns. Where today's design differs, add a style option rather than a one-off section type.

**Live sections** (they show data the admin already manages in its own screens). Their headings, leads, link labels and images are editable; the items come from the existing lists:
- hero (Home only, as its fixed top part; texts and both buttons editable; the 3D house itself stays), slider, services overview, services list, featured projects, projects explorer, about teaser (Home), team, testimonials, reviews (with the review form), contact (details, channels, map, form; each part can be turned off).

A live section with nothing to show (e.g. no team members) hides itself, as it does today.

**Style addition:** a `surface` option on every section: `default` / `night` (the dark `surface-night construction-lines` look used on About and Services). It works in light and dark mode the same way as today.

### Built-in page rendering

- Each built-in route fetches its `Page` by system key and renders its intro and sections through the shared renderer (`client/components/sections/PageBlocks.tsx`, extended). SEO stays as now. JSON-LD stays in code (Home and Contact).
- **The top of the page (my call):** a built-in page's intro is not a free section. Its title and lead are the page's own `title`/`intro` fields, the same ones custom pages already use, which also feed breadcrumbs and the SEO fallback. An `eyebrow` (3 langs) and the optional side slot go on the `Page` row's style/data. It always comes first, can't be deleted, and holds the page's only `<h1>`. On Home the hero takes that place instead: it is the top part there and holds the `<h1>`. The hero is not offered as a section anywhere else. Custom pages keep their intro as today; no data move.
- **Hide (my call):** every section gets a "hidden" switch. A hidden section stays in the editor, dimmed, and isn't shown to visitors.
- **Default layout in code:** the starting sections for each built-in page (text from the i18n JSON in all 3 languages, images from `client/data/images.ts`) live in one place in code. They are used to fill the database once.
- **When the API can't be reached (my call):** the site keeps showing the last good copy of the page. The cached reader throws on failure, so Next.js keeps the previous entry instead of saving an empty or default one. The default layout from code is used only when no copy exists at all (e.g. the very first build with the API down), so a visitor never sees old text or sections the admin removed. When the page loads fine but has zero sections (the admin deleted them all), the page shows empty.
- **Built-in images:** an image field in a filled-in section may point at a built-in image (by its key in `client/data/images.ts`) instead of an uploaded photo. The admin can replace it with an upload. The editor shows the built-in image as the current photo.
- **Filling the database:** a one-off, idempotent step (migration or seed script) creates the default sections for each system page that has none. Text with `<em>` markup in the i18n titles is stored as plain text, per the design rules. Sections the admin may already have added to a system page are kept, after the defaults.
- The `/[slug]` custom-page route and built-in pages share the renderer, so any section type works on any page.
- **Rules for built-in pages:** they can't be deleted or unpublished, and the slug is fixed (as today).

### Instant refresh (option C)

- **Next.js:** a route handler `POST /api/revalidate` (secret in a header, shared via env, e.g. `REVALIDATE_SECRET`) takes a list of cache tags and expires them immediately. That means the next visitor gets the new content, not one more stale copy. Use the Next.js 16 API for immediate expiry; read `node_modules/next/dist/docs` first (see `client/AGENTS.md`).
- **Express:** after every successful admin write that affects the public site (pages, settings, navigation, services, projects, team, slides, testimonials, reviews, redirects, media used in content), it calls that endpoint with the matching tags (the tags in `client/lib/public-api.ts`: `settings`, `services`, `team`, `testimonials`, `reviews`, `slides`, `projects`, `project:<slug>`, `pages`, `page:<slug>`, `navigation`, `sitemap`). It waits for the call with a short timeout (about 2 s), so the admin's own refresh right after saving sees the new content. A failed call is logged and doesn't fail the save. The once-a-minute background refresh stays as the safety net.
- **Custom pages** switch from fetching on every visit (`no-store`, `client/lib/public-api.ts:137`) to the same cached + tagged + refresh-on-save path. Preview links for unpublished pages stay uncached.
- **The shared cache in front of the API** (`s-maxage=60` in `server/src/app.ts:72`) must not serve the website server an old copy right after a refresh. Server-side reads must use the internal address (`API_INTERNAL_URL`), which bypasses that cache, or otherwise skip it. The builder confirms this for the Render/Vercel/Cloudflare setup in the runbook.
- **Target:** a saved change is visible to a new visitor within about 1–3 seconds.

### Editor

- `SECTION_TYPES` (admin form) and `LiveEditor` both offer every new type, grouped so the list stays readable: Basic, Layout, Content, Live.
- Live sections show their editable texts, plus a link to the admin screen where their items are managed (e.g. "Edit team members").
- Columns: you add elements inside a column the same way you add sections, with the same pickers.

### Delivery order

Each step can be used on its own and is merged before the next starts:
1. **Instant refresh**: the revalidate endpoint, the Express hooks, custom pages moved to the cached path, and the cache bypass.
2. **New basic elements**: button, list, quote, divider/spacer, video, embed, columns, plus `surface`. They work on custom pages right away.
3. **Built-in pages as sections**: content and live sections, default layouts, filling the database, built-in images, switching the five routes. Then a side-by-side check against today's pages at 1440 px and 390 px, light and dark, in ka/en/ru.

## Constraints

- Stack: Next.js 16 (App Router, Cache Components; this version differs from older docs, so read `client/AGENTS.md`), Express 5, Prisma 7 + PostgreSQL, zod validation. Images go through Cloudflare Images in production and `/media` locally.
- Languages: ka (required), en, ru, with the existing fallback.
- Server tests: Vitest, run from PowerShell (Git Bash breaks them).
- Local API at `127.0.0.1`, not `localhost`.
- Public-site design rules (`DESIGN.md` and the brand book): no all-caps or monospace labels, no fake numbering, and the rest.
- `BlockType` is a Postgres enum: new types need a migration.

## Left to the builder

- Exact field limits, editor layout details, and the names of new section types.
- How nested column elements store their photos while keeping delete protection (e.g. encoded positions in `content_block_media`, or child rows).
- Whether project pages offer the new basic elements in this project (yes, if it falls out of the shared editor for free).
- Which of today's About and Services parts become a style option on an existing type, and which need a content type of their own. The rule: the fewest types that still match day one.
- How to get immediate expiry in Next.js 16 (`revalidateTag` profile or equivalent), and the cache bypass for server-side reads.
