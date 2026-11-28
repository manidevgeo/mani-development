# Built-in Pages, Part C: Projects and Contact as Sections

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Projects and Contact are built from sections like the other built-in pages. The admin edits their texts in place, and adds, moves, hides and deletes sections. On day one they look the same as today.

**Architecture:** Parts A and B already built the whole mechanism. This plan adds:
- **Two live section types:**
  - `projectsExplorer` (no text fields: the filter bar, cards and empty states are interface text).
  - `contact`, whose two texts `detailsLabel…` (the accessible name of the details column) and `formTitle…` (the form's heading) are editable. It renders today's 12-column details, channels, map and form layout.
- **Page tops:** both pages' eyebrow, headline and lead go on their `Page` rows, as on About and Services.
- **Projects summary:** the 3-number summary beside the Projects heading stays where it is. The Projects route passes it to `BuiltInPage` as an `aside` prop, because it's live data, not text.
- **Contact structured data:** the Contact route keeps its JSON-LD.
- **Migration:** the generator writes one migration for both pages.
- **Editing:**
  - Forms and previews for the two types.
  - In-place editing of `contact`'s form title through the `TextEditing` mechanism (`live-headings.tsx`).
  - Both types go in the "From your admin lists" chooser group.

**Spec / earlier plans:** `docs/superpowers/specs/2026-11-27-editable-site-pages-design.md`; `docs/superpowers/plans/2026-11-28-builtin-pages-about-services.md`, `…-home.md`, `2026-11-28-inline-editing.md`.

## Global Constraints

- All constraints of Parts A and B apply. In particular, server tests run one file at a time from PowerShell, and the dev DB must never be reset.
- **Parity:** the website HTML of `/projects`, `/contact` and their `/ka` and `/ru` versions must match the baseline in `scratchpad/baseline/{projects,contact}-{en,ka,ru}.html`.
  - Check visible words (streamed chunks put back in place, as `homeorder.mjs` does) and the `<main>` markup (as `maindiff.mjs` does).
  - Accepted differences: the band wrappers, and text-node splits only.
- **Interface strings stay in i18n:** explorer, summary, contact details, channels, map, form, success and toast texts.

## Review Focus

1. Projects in ka and ru shows its own headline and lead. The summary numbers and the filter bar work as today, including their client-side refresh.
2. Contact's form still sends, and `?subject=` still preselects the topic. The details column comes first on phones.
3. The website build needs no API.
4. Contact's JSON-LD is unchanged.

## Tasks

### Task 1: Server
- [ ] **Step 1: Write the failing tests.**
  - The new types round-trip (`contact` one-language output; `projectsExplorer` `{}`).
  - Builtin-pages unit and integration tests for both pages, in ka, en and ru. Check the headline equals `page.title` without `<em>`.
  - The seed count goes up by 2.
- [ ] **Step 2:** Run them and confirm they FAIL.
- [ ] **Step 3: Implement:**
  - Enum values `projectsExplorer @map("projects-explorer")` and `contact`; migration `projects_contact_section_types`.
  - Schemas, admin and public output, and API_CONTRACTS rows.
  - Generator `projectsSections`, `contactSections`, `projectsTop`, `contactTop`.
  - The migration `<ts>_builtin_projects_contact`, sorting after the enum migration.
- [ ] **Step 4:** Run the tests and confirm they PASS.
- [ ] **Step 5: Commit.**

### Task 2: Website, editing, and checks
- [ ] **Step 1:** Add the types to `api.ts`.
- [ ] **Step 2:** Live renderers in `live.tsx`:
  - `projectsExplorer` renders `<ProjectsExplorer initialProjects={await getProjects(locale)} />` in its band.
  - `contact` renders today's contact section markup in its band, with the two texts.
- [ ] **Step 3:** In `BuiltInPage`, add an optional `aside` prop passed to `PageIntro`.
- [ ] **Step 4:** Switch the routes:
  - The Projects route fetches projects for the summary aside.
  - The Contact route keeps its JSON-LD.
- [ ] **Step 5:** Editor:
  - Forms (`contact`: the two texts; `projectsExplorer`: a note).
  - Previews, `LIVE_LABEL` placeholders, and `live-headings` in-place editing for the `contact` form title.
- [ ] **Step 6:** Run `npm test`, tsc and eslint. Expected: clean.
- [ ] **Step 7:** Run the parity scripts for the six pages and confirm they are identical.
- [ ] **Step 8:** Run `next build` with the API unreachable. Expected: exit 0.
- [ ] **Step 9: Commit.**
