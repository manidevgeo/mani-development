# Restore rules

What a version holds, how a loaded version treats missing media, and the edge cases. Referenced by SPEC.md (CAP-1, CAP-6, CAP-7).

## 1. What a version holds

| Part | In a version | On load |
|---|---|---|
| Title, intro, eyebrow, headline (ka, en, ru) | yes | restored |
| Sections: type, all fields, order | yes | restored (subject to §2, §3) |
| Section look (`style`: colors, align, padding, width, surface, hidden, lines) | yes | restored |
| Page colors (`Page.style`: background, text, accent) | yes | restored |
| SEO: title and description (ka, en, ru), share image, index, follow | yes | restored (share image subject to §2) |
| Built-in photo keys (`imageKey`, from `client/data/images.ts`) | yes | restored as is |
| Uploaded photo ids (`mediaId`, `mediaIds`) | yes, as ids with no database link, plus each photo's file name copied at save time | checked against the media library at load time; the file name names a missing photo in the notice |
| Menu placement and labels (`navigation_items`) | no | the editor keeps the current menu |
| Slug, published on/off, published date | no | current values kept |
| Photo files, alt texts, categories | no | the library's current ones are shown |
| Items of live sections (slides, projects, team, services, testimonials, reviews) | no | whatever those lists hold now |
| Time of save, author id, author name copy | yes (entry metadata) | shown in the History list |
| Kind of entry: save, starting state (CAP-3), original (CAP-6) | yes | shown in the History list |
| Restore source (CAP-8): the source entry's time copied in, or "original" | yes, on saves made from a loaded version | shown as "Restored from …" in the History list |

## 2. Missing media on load

A photo counts as missing when its id no longer exists in `media_assets`, or exists but isn't `READY`. Rules follow what each section type needs to pass today's save checks (`server/src/modules/pages/blocks.ts`).

| Where | Photo required today? | When missing |
|---|---|---|
| `image` section | yes | section left out |
| `banner` section | yes | section left out |
| `textImage` section | yes | section left out |
| `gallery` section | at least 2 photos | missing photos dropped; section kept if 2 or more remain, else left out |
| `columns` image element | yes, per element | that element dropped; the section is kept if any column still has an element, else left out |
| `cards` item photo | no | photo emptied, card kept |
| `feature`, `servicesOverview` uploaded photo | no | photo emptied, section kept; a stored `imageKey` is not used in its place (the two are mutually exclusive in a stored section) |
| SEO share image | no | emptied; the page then uses the site default share image |

The admin sees one notice listing each missing photo (by the file name copied into the version) and each left-out section or element (its type and position in the version). The notice stays visible until the admin saves or loads something else.

## 3. Other load rules and edge cases

- **Sections the current rules no longer accept** (a removed type, a changed field): left out and listed in the same notice. Loading never fails because one section is invalid.
- **Home's hero:** it must stay first and appear once. Versions and the original always satisfy this, since every saved version passed the same rule. If the rule above ever leaves the hero out, the notice says so and Save will show the existing `hero_first_on_home` error.
- **Unsaved changes:** loading a version or the original over unsaved edits asks to discard them first.
- **Loading, then Cancel:** the page stays as it is live; nothing was written.
- **Loading, then editing, then Save:** the saved state is whatever is in the editor; the new entry records that state.
- **Saving the same content twice:** each save adds an entry (assumption in SPEC.md).
- **Retention:** pruning runs in the save transaction, after the new entry is written: entries beyond the 20 newest for that page are deleted. The original is stored apart from the 20 and is never touched.
- **Custom page deleted:** its history goes with it.
- **Author account removed:** the entry keeps the copied name; the author link becomes empty.
- **Two admins on one page:** last save wins (today's behaviour); each save still adds its own entry, so the overwritten one can be loaded back.
- **Built-in photo keys:** an `imageKey` that `client/data/images.ts` no longer has is outside this feature; it behaves as it does today on any section.

## 4. The original snapshot of each built-in page

The original is the state of the five `SYSTEM` pages in a database that ran every migration and was never edited. It is fixed when this feature ships.

| Part | Comes from |
|---|---|
| Title, Home's intro (ka, en), SEO title and description (ka, en) | `20261120202044_init` page inserts |
| Russian title, intro, SEO title and description | `20261123180349_russian_builtin_text` |
| Eyebrow, headline, intro of About, Services, Projects, Contact | `20261126230000_builtin_about_services`, `20261128170000_builtin_projects_contact` (Home's stay empty: the hero holds its heading) |
| Sections and their looks | `20261126230000_builtin_about_services`, `20261128160000_builtin_home`, `20261128170000_builtin_projects_contact`, then `20261126231000_services_faq_rule` (Services FAQ `lines: none`) |
| Page colors | none set (`{}`), the brand default |
| Share image, index, follow | none, index on, follow on (column defaults) |
| Uploaded photos | none: the originals use built-in photo keys only, so §2 never applies to them |

Two traps when building it:
- The current database can't be the source: an edited page has lost its original, and on a database edited before those migrations ran, the migrations kept earlier admin sections after the new ones and skipped Russian text where English had been changed.
- `server/scripts/builtin-pages.ts` rebuilds from the current language files, so it drifts if those files change. The committed migration SQL is the fixed record; build the original from it (or from the script with a test proving its output equals the committed SQL).
