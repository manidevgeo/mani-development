# In-place Text Editing for the Built-in Page Sections

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An admin on Home, About or Services clicks any text on the page and edits it right there, in the current language, just as headings and banners already work on custom pages. The side panel keeps the settings that aren't text: photo, layout, look, links and adding or removing list items.

**Why:** The user asked to change page texts "from the page itself" on every built-in page. Today the new section types (hero, story/teaser, points, figures, steps, questions, services overview, and the headings of the live sections) show a read-only preview in the live editor; their text can be changed only in the side panel.

**Architecture:**
- One layout per section type, with an optional edit mode. The website renderers (`client/components/sections/builtin/content.tsx`, the Home components in `client/components/sections/home/*`, and the live sections' headings) take an optional `ed: TextEditing` argument.
- With no `ed` (the website), a text renders as the string it is today, so the output is unchanged.
- With `ed` (the live editor), each text becomes `<InlineText>`, bound to a field path such as `title` or `items.2.body`. Rich text becomes `<InlineRichText>`.
- The live editor turns a path plus the current language into the editor-state field (`titleKa`/`titleEn`/`titleRu`, inside `items[2]` …) and updates it.
- In edit mode the preview keeps empty fields and items (so they show as placeholders and item indexes stay aligned).

**Spec:** `docs/superpowers/specs/2026-11-27-editable-site-pages-design.md` ("Editor": both editing tools work for every section type).

## Interfaces

In `client/lib/text-editing.ts` (a pure module, no React):

```ts
export type FieldPath = string; // "title", "items.2.body", "facts.0.value", "primary.label", "link.label"
export function fieldKey(path: FieldPath, lang: Locale): string[]; // ["items", "2", "bodyRu"]; button/link labels map to their editor field names
export function setField<T>(section: T, path: FieldPath, lang: Locale, value: unknown): T; // immutable update
export function getField(section: unknown, path: FieldPath, lang: Locale): unknown;
```

In `client/components/live-edit/TextEditing.tsx`:

```ts
export type TextEditing = {
  text(path: FieldPath, value: string, opts?: { multiline?: boolean; maxLength?: number; placeholder?: string; label: string }): ReactNode;
  doc(path: FieldPath, value: RichTextDoc | null, opts: { label: string; className?: string }): ReactNode;
};
```

The website renderers accept `ed?: TextEditing`, and use `ed ? ed.text(path, value, opts) : value` (or a small `T` helper).

## Global Constraints

- **Parity:** with no `ed`, the website HTML of Home, About and Services must stay word-for-word identical to the scratchpad baselines (`homeorder.mjs`, `textdiff.mjs`/`bagdiff.mjs`).
- Text maximum lengths match the server limits in `server/src/modules/pages/blocks.ts`.
- Editor controls use `CHROME_STYLE`, as today. No admin-only markup reaches visitors.
- Links, photos, the look, the layout and adding or removing items stay in the side panel (the existing `sectionFields` forms).

## Review Focus

1. **Typing in one language never changes another**, and switching the language in the editor shows that language's text: `resetKey` per language, as in the existing inline fields.
2. **An empty Russian field shows the English (or Georgian) text as a grey placeholder,** as the existing inline fields do, and saving leaves it empty, so the fallback is kept.
3. **Editing an item's text in place keeps that item's other languages and its order.**
4. **Clicking text inside the editor never follows a link.** Previews of buttons and links stay inert. Editable text inside a link is rendered as a plain span in edit mode.

## Tasks

### Task 1: Field paths (pure, tested)
- [ ] **Step 1:** Write failing `node --test` tests in `client/lib/text-editing.test.ts`:
  - `setField(points, "items.1.title", "ru", "X")` sets `items[1].titleRu` and nothing else.
  - `getField(hero, "facts.0.value", "en")` reads `facts[0].valueEn`.
  - `fieldKey("primary.label", "ka")` maps to the hero editor field `primaryLabelKa`.
  - `fieldKey("link.label", …)` maps to `linkLabel…`.
- [ ] **Step 2:** Run them and confirm they FAIL.
- [ ] **Step 3:** Implement the module.
- [ ] **Step 4:** Run them and confirm they PASS.
- [ ] **Step 5: Commit.**

### Task 2: Edit mode in the renderers, and the live editor wiring
- [ ] **Step 1:** Add `ed` to:
  - `FeatureSection` (story), `PointsSection`, `StatsSection`, `StepsSection` and `FaqSection` (the FAQ answers are editable while their `<details>` is shown open in edit mode);
  - `Hero` (title, lead, button labels, facts);
  - `AboutSection` (teaser: eyebrow, title, body, points, figures, link label);
  - `ServicesOverview`, `FeaturedProjects`, `Testimonials` and `Reviews` (their headings only, in edit mode, beside the live placeholder);
  - `team` (heading).
- [ ] **Step 2:** In `section-preview.ts`, add `toPreviewBlock(section, lang, { editing: true })`. It keeps empty strings and empty items and never returns null for these types.
- [ ] **Step 3:** In `LiveEditor`, `PreviewSection` passes `ed` for these types. The "Edit this section" button stays for the side-panel settings.
- [ ] **Step 4:** Verify:
  - `npm test`, `tsc` and eslint are clean.
  - Parity with no `ed`: the Home, About and Services text diffs are identical.
- [ ] **Step 5: Commit.**

### Task 3: Browser check
- [ ] **Step 1:** In the live editor on `/ka`, `/en/about` and `/services`:
  - edit a hero fact value, a mission value body (ru), a milestone year and an FAQ question;
  - save;
  - check each on the site;
  - restore each and save, then confirm the text diffs are identical again.
