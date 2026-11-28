# Built-in Pages, Part B: Home as Sections

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Home page is built from sections the admin can edit, move, hide, delete and add to, in all 3 languages. On day one it looks the same as today.

**Architecture:** Same approach as Part A (`docs/superpowers/plans/2026-11-28-builtin-pages-about-services.md`).
- Today's Home components keep their markup. They gain optional text props, used instead of `t(...)` when given, so their look can't drift.
- New section types:
  - `hero`: Home's fixed top part. It is always the first section of Home and appears nowhere else.
  - Live sections: `slider`, `servicesOverview`, `featuredProjects`, `testimonials`, `reviews`.
  - `feature` gains a `"teaser"` look for the About teaser.
- The generator script adds `homeSections()` and writes one migration.
- The Home route renders through `BuiltInPage` without `PageIntro` (the hero holds the `<h1>`), and keeps its JSON-LD.

**Tech Stack:** as Part A.

**Spec:** `docs/superpowers/specs/2026-11-27-editable-site-pages-design.md` ("The top of the page": "On Home the hero takes that place … not offered as a section anywhere else"; "Live sections").

## Global Constraints

- Everything in Part A's Global Constraints applies. That includes the per-request rendering of built-in pages (`connection()` in `BuiltInPage`).
- Parity bar: the visible text of `/`, `/ka`, `/ru` matches the baseline word for word, with only numbering or text-node splits as known exceptions.
- Interface strings stay in i18n. That covers carousel controls, aria labels, the review form, the house disclaimer, the `featured.allProjects` plural link, slider controls, the testimonial quote marks, and `reviews.empty` / `reviews.average` / `reviews.write`.
- The hero rule (server-side):
  - The `home` system page must have exactly one `hero` section, at position 0.
  - No other page may have a `hero`.
  - A violation gives 400 with field error `blocks` code `hero_first_on_home` / `hero_only_on_home`.

## Review Focus

1. **Home in ka and ru shows its own language** in every editable text, including hero facts and about-teaser pillars and stats. *Task 2 test and Task 5 parity.*
2. **The admin can't delete or move the hero, or add a second one,** in either editor or through the API. *Task 1 test and Task 4.*
3. **Live sections with no data** (no slides, testimonials, projects or services) render nothing, band included, as today. Reviews keeps today's empty state, which shows the "write a review" prompt. *Task 3.*
4. **The website build still needs no API** (Home is now per-request too). *Task 5: `next build` with the API unreachable exits 0.*
5. **Review dates** are still formatted on the server (Asia/Tbilisi), so they never mismatch between server and browser. *Task 3.*

---

### Task 0: Baseline

- [ ] With the dev servers running, save the HTML of `/` (en), `/ka` and `/ru` to the scratchpad `baseline/home-{en,ka,ru}.html`. Record the paths in the ledger.

### Task 1: Server types and the hero rule

**Files:** `server/prisma/schema.prisma` (`BlockType` + `hero`, `slider`, `servicesOverview` @map("services-overview"), `featuredProjects` @map("featured-projects"), `testimonials`, `reviews`; migration `home_section_types`), `server/src/modules/pages/blocks.ts`, `server/src/modules/pages/pages.routes.ts` (the hero rule on create and update), `server/docs/API_CONTRACTS.md`, test `server/test/integration/content/sections.test.ts`.

**Interfaces.** `X…` = Ka/En/Ru; `*` = Georgian required.

**hero:**
- Fields:
  - `title…`* (200)
  - `lead…` (400)
  - `primaryLabel…` (40), `primaryHref` (SAFE_HREF, nullable)
  - `secondaryLabel…` (40), `secondaryHref`
  - `facts`: 0–4 × `{ label…* (60), value…* (40) }`
  - Refine: each button has both a Georgian label and a link, or neither.
- Public: `{ title, lead, primary: {label, href} | null, secondary: {label, href} | null, facts: {label, value}[] }`.

**slider:**
- Fields: none.
- Public: `{}`.

**servicesOverview:**
- Fields:
  - `eyebrow…` (80), `title…`* (150), `lead…` (400), `linkLabel…` (60)
  - `mediaId` or `imageKey` (not both), `imageAlt…` (200)
  - Photo position 0, delete-protected.
- Public: `{ eyebrow, title, lead, linkLabel, image, imageKey, imageAlt }`.

**featuredProjects:**
- Fields: `eyebrow…`, `title…`*.
- Public: `{ eyebrow, title }`.

**testimonials:**
- Fields: `eyebrow…`.
- Public: `{ eyebrow }`.

**reviews:**
- Fields: `title…`*.
- Public: `{ title }`.

**feature additions:**
- Fields:
  - `look: "story" | "teaser"` (default "story")
  - `points`: 0–6 × `{ title…* (120), body…* (400) }`
  - `stats`: 0–6 × `{ value…* (20), label…* (80) }`
  - `linkLabel…` (60), `linkHref` (SAFE_HREF, nullable)
- Public adds: `look, points[], stats[], link: {label, href} | null`.

**Steps:**
- [ ] **Step 1: Write the failing tests.**
  - `"saves the home section types and the site gets one language"`.
  - `"a feature section can be a teaser with points, figures and a link"`.
  - `"the hero must be the first section of Home and nowhere else"`:
    - Updating `home` with the hero second gives 400.
    - Updating `home` without a hero gives 400.
    - A custom page with a hero gives 400.
    - Updating `home` with the hero first gives 200.
- [ ] **Step 2:** Run the tests and confirm they FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests and confirm they PASS.
- [ ] **Step 5: Commit.**

### Task 2: Fill Home from today's text

**Files:** `server/scripts/builtin-pages.ts` (`homeSections`, `homeTop`, and `migrationSql` takes a page list; the CLI takes the group name `home`), the migration `<ts>_builtin_home`, tests `server/scripts/builtin-pages.test.ts` and `server/test/integration/content/builtin-pages.test.ts`.

**Home sections, in order** (namespaces home:/company:; `<em>` stripped):
1. `hero`:
   - `title` ← `hero.title`, `lead` ← `hero.lead`
   - primary ← `hero.primaryCta` + "/contact"
   - secondary ← `hero.secondaryCta` + "/projects"
   - `facts` ← `company:heroFacts`
   - style `{ padding: "none" }`
2. `slider`: `{}`, style `{ padding: "none" }`.
3. `servicesOverview`:
   - `eyebrow`, `title`, `lead` ← `services.*`, `linkLabel` ← `services.link`
   - `imageKey` "villa-modern-white", `imageAlt` ← `services.imageAlt`
4. `featuredProjects`: `eyebrow`, `title` ← `featured.*`.
5. `feature` (teaser):
   - `imageSide` "left", `imageKey` "site-team", `imageAlt` ← `about.imageAlt`
   - `eyebrow`, `title` ← `about.*`; `doc` ← a single paragraph `about.body`
   - `points` ← `company:pillars`, `stats` ← `company:stats` (value, label)
   - link ← `about.link` + "/about"
   - look "teaser"
6. `testimonials`: `eyebrow` ← `testimonials.eyebrow`.
7. `reviews`: `title` ← `reviews.title`.

All sections use style `{ padding: "none" }`. Home's top fields stay empty, because the hero holds the h1.

**Steps:**
- [ ] **Step 1: Write the failing tests.**
  - Unit: `homeSections` types in order; every section passes `blockInput`; the hero facts length matches `heroFacts` in each locale.
  - Integration: `GET /api/public/pages/home?locale=ru` has the blocks in order, and the hero `title` equals the ru `hero.title` without `<em>`.
- [ ] **Step 2:** Run the tests and confirm they FAIL.
- [ ] **Step 3: Implement**, then generate and apply the migration.
- [ ] **Step 4:** Run the tests and confirm they PASS. Update `seed.test.ts` block count (+7).
- [ ] **Step 5: Commit.**

### Task 3: Website renderers and the Home route

**Files:**
- `client/lib/api.ts` (types).
- `client/components/sections/home/{Hero,ServicesOverview,FeaturedProjects,AboutSection,Testimonials,Reviews}.tsx`: an optional text-props parameter. When given, it replaces each `t(...)` used for editable text. With no props, behaviour is unchanged.
- `client/components/sections/builtin/content.tsx`:
  - `feature` look "teaser" renders `AboutSection` with props.
  - `hero` renders `Hero` with props. It is a client component; the live editor preview shows it too.
- `client/components/sections/builtin/live.tsx`: `slider`, `servicesOverview`, `featuredProjects`, `testimonials` and `reviews` each fetch their data like today's `page.tsx` and return null when empty, except reviews. Review dates are formatted there with `Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "Asia/Tbilisi" })`.
- `client/components/sections/PageBlocks.tsx`: `KIND` "bleed" for the new types. The live-type check uses `LIVE_TYPES`, which gains the five new ones.
- `client/components/sections/builtin/BuiltInPage.tsx`: skip `PageIntro` when the first block is a `hero`.
- `client/app/[lang]/(site)/page.tsx`: keeps `generateMetadata` and the JSON-LD; the body is `<BuiltInPage slug="home" />`.

**Steps:**
- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Run `npx tsc --noEmit`, eslint and `npm test`. Expected: clean.
- [ ] **Step 3:** Text-diff `/`, `/ka` and `/ru` against Task 0 using the scratchpad `textdiff.mjs`/`bagdiff.mjs` (extend them to the `home` pages). Fix any difference that isn't a known text-node split.
- [ ] **Step 4: Commit.**

### Task 4: Editing (subagent from a brief, then checked)

**Files:** `client/components/admin/PageSections.tsx`, `client/lib/section-preview.ts` (+tests), `client/components/live-edit/LiveEditor.tsx`, `client/components/admin/PageForm.tsx`.

- Forms for:
  - `hero`: title, lead, two buttons, facts 0–4.
  - `servicesOverview`: photo, as for feature.
  - `featuredProjects`, `testimonials`, `reviews`: texts, plus a note that their items come from the admin lists.
  - `slider`: a note only.
  - `feature`: the look select, points, stats and link. Points, stats and link are shown only when the look is "teaser".
- Chooser:
  - The five live types go in the "From your admin lists" group.
  - `hero` is **not** offered.
- The hero section's delete, duplicate and move tools are disabled in both editors, with the note "The opening of the home page stays first."
- Previews:
  - `hero` previews with `Hero` props.
  - The live types return their public shape, so `LivePlaceholder` shows: "Slides appear here (edit under Slider)", and so on.

**Steps:**
- [ ] **Step 1:** Write the failing preview tests (`hero` previews in ru with the en fallback; `servicesOverview` with `imageKey`).
- [ ] **Step 2:** Run them and confirm they FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`, tsc and eslint. Expected: clean.
- [ ] **Step 5: Commit.**

### Task 5: Checks

- [ ] **Step 1:** Run `next build` with `API_INTERNAL_URL` pointing at an unreachable port and `NEXT_DIST_DIR=.next-qa`. Expected: exit 0.
- [ ] **Step 2:** Re-run the text diff after a no-change save of Home in the admin form. Expected: identical.
- [ ] **Step 3:** In the browser:
  - Home at 1440 and 390 px. The 3D house loads, and the slider, testimonials and reviews work.
  - In the live editor, edit the hero lead (ka), save, and check that the site shows it. Then restore it.
- [ ] **Step 4:** Final whole-branch review.
