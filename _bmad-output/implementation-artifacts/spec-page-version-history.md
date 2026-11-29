---
title: 'Page version history (round 1: history, load and restore)'
type: 'feature'
created: '2026-11-29'
status: 'draft'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/planning-artifacts/architecture/architecture-page-version-history-2026-11-29/ARCHITECTURE-SPINE.md'
  - '{project-root}/_bmad-output/specs/spec-page-version-history/restore-rules.md'
  - '{project-root}/_bmad-output/test-artifacts/test-design-epic-page-version-history.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** One wrong save in the admin form or the live editor overwrites a page for good; nothing of the old state is kept.

**Approach:** Keep a canonical snapshot of a page after every successful save (last 20 per page), list them in a History panel in both editors, and let the admin load one into the editor; only Save publishes it, as a new entry labelled as a restore. Built to the approved spec (CAP-1–5, 7, 8), architecture spine (AD-1–4, 6–14) and test design. Reset to original (CAP-6, AD-5) is round 2 (`deferred-work.md`).

## Boundaries & Constraints

**Always:**
- Version write, prune and the "no history yet → start entry" step run inside the existing save transaction, after `SELECT … FOR UPDATE` on the page row; failure rolls back the save (AD-3, AD-4, AD-6).
- After commit the route answers 2xx; `recordActivity` failures are logged.
- History reads are GET-only; loading never writes or refreshes the site (AD-7).
- Snapshots are canonical (AD-2); missing-media and invalid-section rules run on the server (AD-8).
- Loading keeps slug, publish state and menu; the live editor sends `seo` and `restoredFrom` only after a load (AD-11).
- PUT without `menu` moves menu labels that followed the old title (AD-14).
- Times shown as en-GB "d MMM, HH:mm" in Asia/Tbilisi; fixed labels from the spine conventions.
- Server tests against real PostgreSQL, run from PowerShell.

**Never:**
- No database link from history to media; media delete rules unchanged (AD-10).
- No edit locking, no new roles, no history for other models.
- No originals, original route or Reset UI in this round; `restoredFrom` accepts a version id only.
- No raised transaction isolation level.
- No Playwright or client CI in this round (user decision 2026-11-29): browser checks are manual and recorded; Playwright E2E and `client-ci.yml` are a separate step before merge (`deferred-work.md`).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Save | PUT valid body | 200; one `save` entry = canonical page; author from session | N/A |
| First save, no history | page has 0 entries | `start` entry (pre-update state) + `save` entry | N/A |
| Failed save | field error / hero rule / unready photo / slug taken / forced DB error | page and history unchanged | 400/400/422/409 `SLUG_TAKEN`/500 |
| Retention | 55 saves | 20 newest remain; other pages untouched | N/A |
| Load | GET version | `LoadedVersion`; nothing written; no site refresh | 404 other page/unknown; 400 malformed id; 422 unknown `format` |
| Missing photo | version names a deleted photo | restore-rules §2 per section type; notice lists file names and sections (0-based positions) | N/A |
| Restore save | PUT with `restoredFrom` | label `version` + source time; activity `Page restored: …` | other page's id → 400; unknown id → `earlier`; on POST → 400 |
| Two saves at once | parallel PUTs | both 200, distinct `seq`, page = later | seq conflict → 500, never `SLUG_TAKEN` |
| No session | any history route | 401 | N/A |

</frozen-after-approval>

## Code Map

- `server/prisma/schema.prisma`, `server/prisma/migrations/` -- add `PageVersion` + `PageVersionKind`; relations on `Page`, `AdminUser`; CHECKs in SQL.
- `server/src/modules/pages/pages.routes.ts` -- POST/PUT transactions (L145-227); outer `isUniqueViolation → slugTaken` catch (L175-178, L223-226) to narrow; `withBlocks`/`PageRow` (L71, L78) move to `versions.ts`; `adminPageRoutes` gains `clock`.
- `server/src/modules/pages/blocks.ts` -- export `dataOf`, `mediaOf`, `BlockRow`; reuse `toAdminBlock`, `blockInput`.
- `server/src/modules/content/fields.ts` -- `assertReadyImages` (L75): extract shared `findReadyImages` (READY + IMAGE, full rows).
- `server/src/modules/content/style.ts`, `seo.ts` -- `blockStyle`, `pageStyle`, `seoInput`, `adminSeo` for canonical form.
- `server/src/modules/pages/menu.ts` -- add title-follow label update (AD-14); `applyMenu` unchanged.
- `server/src/lib/activity.ts` -- `recordActivity` (300-char cap).
- `server/src/app.ts` L173 -- pass `clock` to `adminPageRoutes`.
- `server/src/index.ts` -- await `runBootSteps` before `startServer`.
- `server/test/helpers/*` -- `buildTestApp` (clock, revalidator spy), `signIn`, `uploadImage`, `resetDb`, `sql`.
- `client/lib/api.ts` -- `api(path,{method,body,signal})`, `ApiError.status`, `SeoFields`, `AdminBlock`, `PageInput` (L494).
- `client/hooks/useApiData.ts` -- `{data,error,reload}`; `null` skips.
- `client/components/admin/PageSections.tsx` -- `fromBlock(b)` (L417), not importable by `node --test`.
- `client/components/admin/SeoPanel.tsx` -- `seoDraftFrom`, `seoInputFrom`.
- `client/components/ui/Dialog.tsx`, `Toast.tsx`, `Button.tsx` -- `Dialog`, `ConfirmDialog` (always danger confirm), `useToast`.
- `client/components/admin/PageForm.tsx` -- Draft L49, fromPage L54, toInput L89, submit L219, header actions L267, alert L284.
- `client/components/live-edit/LiveEditor.tsx` -- Draft L47, fromPage L67, toInput L92, dirty L146, save L221, toolbar L373-422, `BarButton` L493.

## Tasks & Acceptance

**Execution:**
- [ ] `server/prisma/schema.prisma` + new migration -- table per AD-1, CHECKs, cascade/SetNull -- T1.
- [ ] `server/src/modules/pages/versions.ts` (+ `blocks.ts`, `fields.ts` exports) -- `snapshotOf`, `loadSnapshot(content, findReadyImages)`, `writeVersion(tx, …)`, `reconcileVersions`, display-time helper -- T2.
- [ ] `server/src/modules/pages/versions.test.ts` -- unit tests U-01–U-10 from the test design -- I/O matrix edge cases.
- [ ] `server/src/modules/pages/pages.routes.ts`, `menu.ts`, `app.ts` -- lock, start/save entries, prune, `restoredFrom`, activity, post-commit 2xx, SLUG_TAKEN narrowing, AD-14, three GET routes minus original -- T3, T4.
- [ ] `server/src/boot.ts`, `server/src/index.ts` -- `runBootSteps` (per-page tx, 10 s limit, error logs) -- T6.
- [ ] `server/test/integration/content/page-versions.test.ts`, `server/test/integration/schema/page-versions.test.ts` -- I-01–I-12, I-19–I-38 except original ones (I-13–I-18), with fault/delay trigger helpers.
- [ ] `client/lib/api.ts`, `client/lib/page-history.ts`, `client/lib/page-history.test.ts` -- types, labels, `applyLoaded(loaded, fromBlock)` -- U-11–U-14.
- [ ] `client/components/admin/PageHistory.tsx` -- panel, list, load with abort, discard prompt, notice, 404 fallback -- T7.
- [ ] `client/components/admin/PageForm.tsx`, `client/components/live-edit/LiveEditor.tsx` -- History button, draft `seo`/`restoredFrom`, notice -- T8, T9.
- [ ] `server/docs/API_CONTRACTS.md`, `server/docs/DATABASE_DESIGN.md` -- new routes, table, schema-evolution rule.

**Acceptance Criteria:**
- Given any page, when it is saved from either editor, then History shows the entry with date, time and author, newest first.
- Given a loaded version, when the admin cancels, then the live page is unchanged; when they save, then the page equals the version, its menu, slug and publish state are unchanged, and a "Restored from …" entry appears that can itself be loaded back.
- Given unsaved edits, when the admin loads a version, then they are asked to discard them first.
- Given the existing suites, when `npm test` runs, then all still pass.

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**
- `cd server; npx prisma migrate dev` -- expected: migration applies to the local database.
- `cd server; npm run typecheck; npm run lint; npm run db:check-drift` -- expected: clean.
- `cd server; npm test` (PowerShell) -- expected: all unit and integration tests pass.
- `cd client; npm run lint; npm test; npx tsc --noEmit` -- expected: clean, all pass.

**Manual checks (if no CLI):**
- In Chrome on `localhost:3000`: E-01, E-02, E-04, E-05, E-06 journeys from the test design, recorded per TESTING_STRATEGY §9 (Step | Action | Expected | Observed | Pass/Fail).
