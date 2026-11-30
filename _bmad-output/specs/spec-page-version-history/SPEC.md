---
id: SPEC-page-version-history
companions:
  - restore-rules.md
  - brownfield.md
  - ../../../docs/superpowers/specs/2026-11-27-editable-site-pages-design.md
  - ../../planning-artifacts/architecture/architecture-page-version-history-2026-11-29/ARCHITECTURE-SPINE.md
sources: []
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete, preservation-validated contract for what to build, test, and validate. Source documents listed in frontmatter are for traceability — consult them only if you need narrative rationale or prose color this contract intentionally omits.

# Page version history and reset to original

## Why

A pain to solve. Since 2026-11-28 every page, built-in ones included, is fully editable, and on a built-in page Save means live. One wrong save, in the admin form or the live editor, overwrites the page with no way back: the save replaces all sections at once and keeps nothing. Admins need to recover an earlier state of a page, and to put a built-in page back to how it looked at launch. The earlier design (`2026-11-27-editable-site-pages-design.md`) listed version history as a non-goal; this spec replaces that line.

## Capabilities

- **CAP-1**
  - **intent:** Each successful save of a page (built-in or custom, from the admin form or the live editor, create or update) keeps a complete copy of the page's content as it was stored: texts in all three languages, sections with their order and look, page colors, and SEO settings, plus the save time and the admin who saved. Menu placement, web address and published state are not part of the copy (field list: `restore-rules.md` §1).
  - **success:** After N saves of one page, its history lists N entries, newest first, each with time and author name, and each entry's content equals what `GET /api/admin/pages/:id` returned right after that save, minus menu, slug and published state. A failed save (validation error, server error) adds no entry.

- **CAP-2**
  - **intent:** Each page keeps only its latest 20 history entries; older ones are removed automatically.
  - **success:** After 25 saves of one page, exactly the 20 newest entries remain, and other pages' histories are untouched. For a built-in page, its original snapshot (CAP-6) is still available.

- **CAP-3**
  - **intent:** When the feature is rolled out, every existing page gets one starting history entry holding its state at that moment, so the first save after rollout can be undone.
  - **success:** Right after rollout, each page has exactly one entry, marked as the starting state, that loads back to the page as it was before rollout. It counts toward the 20.

- **CAP-4**
  - **intent:** Admins open a History panel from a History button in the admin page form and in the live editor, and see the page's versions with time and author name.
  - **success:** On both editors, for built-in and custom pages, History lists the page's entries (newest first) with date, time and author; on built-in pages the original appears as its own entry ("Original launch version"), separate from the 20.

- **CAP-5**
  - **intent:** Admins load any history entry into the editor to review and adjust it; nothing on the website changes until they press Save, and that save becomes a new history entry, so a restore can itself be undone.
  - **success:** Loading an entry fills the editor with that version and leaves the public page, its cache and the database unchanged (no write request is sent). Pressing Save makes the public page show that version, keeps the page's current menu, address and published state, and adds a new top entry; loading the entry that was newest before the restore and saving brings the page back.

- **CAP-6**
  - **intent:** On built-in pages only, admins load the page's original launch version (content and design) into the editor; it goes live only on Save. The original is fixed: retention never removes it and nothing can edit it.
  - **success:** On a database where About was edited, Reset, then Save, makes About's texts, sections, section looks, page colors and SEO equal to About in a freshly migrated database with no edits; the menu is unchanged. Custom pages show no Reset option and the server refuses an original request for them. After 30 more saves, Reset still loads the same original.

- **CAP-7**
  - **intent:** When a loaded version (history entry or original) points at media that has since been deleted, the editor opens with that media field empty, leaves out sections that cannot work without it, and tells the admin exactly which media and sections were not restored (rules per section type: `restore-rules.md` §2).
  - **success:** With a version holding an image section, a banner, a gallery of three photos, a card photo and a share image, and one photo from each deleted: the image section and banner are left out, the gallery keeps two photos, the card keeps its text without a photo, the share image is empty, and a notice names each missing photo by its file name and each left-out section. Saving that state succeeds.

- **CAP-8**
  - **intent:** A save made from a loaded history entry or the original is marked as a restore, naming where it came from, in the History list and in the activity log.
  - **success:** Loading the entry from 12 Nov 14:05 and saving adds a newest entry labelled "Restored from 12 Nov, 14:05" and an activity line saying the page was restored from that version. Reset to original and Save gives "Restored from the original launch version". An ordinary save shows no restore label. If the source entry was removed by retention between loading and saving, the save still succeeds and the label reads "Restored from an earlier version".

## Constraints

- Loading history or the original never writes. The new endpoints are read-only (GET), so `revalidate-after-write` does not run and the website cache stays as it is. The only way a version reaches the site is the existing `PUT /api/admin/pages/:id`, with all its checks (field limits, hero rule on Home, ready photos).
- The history entry is written in the same database transaction as the page save and copies the stored result, not the raw request. No entry without a saved page; no saved page without an entry.
- History never stores or changes menu entries (`navigation_items`). Loading a version in the admin form keeps the form's current menu settings; the live editor never sends a menu.
- After loading a version or the original, the live editor's Save must send that snapshot's SEO too. Today it omits SEO, which would leave the current SEO in place and break CAP-1's "complete copy".
- The restore source reaches the server as an optional part of the normal save request (a history entry id, or "original"). The server refuses an existing entry of another page, and "original" on a custom page, with a field error. An id it can't find counts as "an earlier version", since a removed entry can't be told apart from an unknown one. It never changes what is saved, only the label.
- Slug and published state are never restored (user decision). Built-in pages already keep both fixed.
- Snapshots must not block media deletion: no database link from history to `media_assets`. The media library's delete check (`usageOf`) stays as it is and ignores history.
- The original snapshot is rebuilt from the committed migration chain (what a fresh database holds), never read from the current page, which may already be edited. It has no API to change or delete it.
- Old snapshots must keep loading after later changes to section types or fields: a section that the current rules no longer accept is left out and reported, like a media-dependent section (`restore-rules.md` §3).
- Access is the existing admin session (`requireAdmin`); there is one admin role, so every signed-in admin can see history, load versions and reset. No new roles.
- The author shown on an entry must survive the admin account being removed later: the name is copied into the entry at save time.
- Existing stack and rules apply: Prisma 7 migration for the new table(s), zod validation, Vitest run from PowerShell, local API at `127.0.0.1`.

## Non-goals

- Drafts and a publish workflow, scheduled publishing, brand locks and design restrictions (out of scope by the approved requirements).
- History for anything other than pages: menus and navigation, projects, services, team, slides, testimonials, reviews, site settings, media details (alt text, category).
- Restoring the items that live sections show (slides, projects, team members, services, testimonials, reviews). Only the section's own texts and look are in a version.
- Bringing back deleted pages, or deleted photo files.
- Side-by-side comparison of versions, or naming and pinning versions.
- Protection against two admins editing the same page at once. Last save wins, as today.

## Success signal

- An admin who saves an unwanted change to the About page opens History in the live editor, loads the previous entry, checks it on the page while visitors still see the current version, presses Save, and within about 3 seconds visitors see the previous content; History now shows the restore as the newest entry. Pressing Reset to original and Save on About then makes it identical to About in a fresh install.

## Assumptions

- Creating a page counts as a save, so a new custom page starts with one entry.
- Every successful save adds an entry, even when nothing changed.
- Deleting a custom page deletes its history.
- Loading a version while the editor has unsaved changes first asks the admin to discard them, as both editors already do on Cancel.
- "Original launch version" = the result of the migrations up to `20261128170000_builtin_projects_contact`, including the `20261126231000_services_faq_rule` fix. Any later built-in content migration made before launch must update the originals too.
- Restoring a page title also changes menu labels that were left empty, because those labels follow the page title by design.
- The restore label (CAP-8) applies even if the admin edited the loaded version before saving. Loading something else, or closing the editor, clears it.
