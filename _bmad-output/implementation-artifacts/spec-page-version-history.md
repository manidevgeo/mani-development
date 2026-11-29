---
title: 'Page version history (round 1: history, load and restore)'
type: 'feature'
created: '2026-11-29'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '34b86fa3ee9a12523d1b7b1afb3857bd0d906127'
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
- [x] `server/prisma/schema.prisma` + new migration -- table per AD-1, CHECKs, cascade/SetNull -- T1.
- [x] `server/src/modules/pages/versions.ts` (+ `blocks.ts`, `fields.ts` exports) -- `snapshotOf`, `loadSnapshot(content, findReadyImages)`, `writeVersion(tx, …)`, `reconcileVersions`, display-time helper -- T2.
- [x] `server/src/modules/pages/versions.test.ts` -- unit tests U-01–U-10 from the test design -- I/O matrix edge cases.
- [x] `server/src/modules/pages/pages.routes.ts`, `menu.ts`, `app.ts` -- lock, start/save entries, prune, `restoredFrom`, activity, post-commit 2xx, SLUG_TAKEN narrowing, AD-14, three GET routes minus original -- T3, T4.
- [x] `server/src/boot.ts`, `server/src/index.ts` -- `runBootSteps` (per-page tx, 10 s limit, error logs) -- T6.
- [x] `server/test/integration/content/page-versions.test.ts`, `server/test/integration/schema/page-versions.test.ts` -- I-01–I-12, I-19–I-38 except original ones (I-13–I-18), with fault/delay trigger helpers.
- [x] `client/lib/api.ts`, `client/lib/page-history.ts`, `client/lib/page-history.test.ts` -- types, labels, `applyLoaded(loaded, fromBlock)` -- U-11–U-14.
- [x] `client/components/admin/PageHistory.tsx` -- panel, list, load with abort, discard prompt, notice, 404 fallback -- T7.
- [x] `client/components/admin/PageForm.tsx`, `client/components/live-edit/LiveEditor.tsx` -- History button, draft `seo`/`restoredFrom`, notice -- T8, T9.
- [x] `server/docs/API_CONTRACTS.md`, `server/docs/DATABASE_DESIGN.md` -- new routes, table, schema-evolution rule.

**Acceptance Criteria:**
- Given any page, when it is saved from either editor, then History shows the entry with date, time and author, newest first.
- Given a loaded version, when the admin cancels, then the live page is unchanged; when they save, then the page equals the version, its menu, slug and publish state are unchanged, and a "Restored from …" entry appears that can itself be loaded back.
- Given unsaved edits, when the admin loads a version, then they are asked to discard them first.
- Given the existing suites, when `npm test` runs, then all still pass.

## Implementation Notes

- Environment (planning): test PostgreSQL via `npm run db:up` (Docker, port 5434). Local Node is 24.15, which can randomly crash Vitest workers (0xC0000409 in argon2); rerun before treating such a crash as a test failure. The Chrome manual checks in Verification are run by the orchestrator after implementation, not by the implementing agent.
- Implementation (agent, 2026-11-29): as specified. Decisions left to the builder: an ordinary save is labelled "Saved"; the canonical form drops empty optional fields at a section's top level and in column elements (so migrated and editor-saved pages compare equal, I-09); the list returns `hasOriginal: false` until round 2 and `restoredFrom: "original"` is refused as a malformed id; when the 10-second boot limit is hit the server starts and the page in progress finishes in the background.
- Verification (orchestrator, 2026-11-29, after reading the full diff): server `typecheck`, `lint` clean; `db:check-drift` "No difference detected"; full `npm test` 48/49 files and 584/589 tests, the remaining file (`inquiries.test.ts`, untouched) lost its worker to the known Node 24.15 crash (exit 3221226505) and passed when rerun with the history tests (4 files, 65/65). History integration file run alone: 33/33 with every I/O matrix row covered (I-01, I-03, I-04, I-05, I-10, I-19 to I-22, I-24 to I-27, I-30, I-33, unknown-format 422). Client `npm test` 53/53, `tsc --noEmit` 0, `eslint components lib hooks i18n` 0. Chrome manual checks not yet run.
- Review patches (agent, 2026-11-29): 8 fixes from the triage log (rows 1-8). Re-verification (orchestrator): server typecheck 0, lint 0, drift 'No difference detected'; full suite 47/49 files with 2 worker crashes (Node 24.15, exit 3221226505) in page-versions.test.ts and site-content.test.ts, then page-versions 35/35 and site-content 34/34 when rerun. Client npm test 55/55, tsc 0, eslint 0.
- Manual verification in Chrome (orchestrator, 2026-11-29, localhost:3000 website + 127.0.0.1:4000 API, signed in by the user; Step | Action | Expected | Observed | Pass/Fail):
  | E-01 | About: accidental headline saved (live-editor body), live editor, History, load Starting state | public unchanged until Save; then original | panel listed "Saved · Latest 23:24 by Local Admin", "Starting state 21:17"; after load public still "QA accidental headline"; after Save public showed the original within 0.3 s; entry 3 "Restored from 21:17" | Pass |
  | E-01 undo | Load the pre-restore entry, Save | accidental headline back | public showed it again; entry 4 restored-from | Pass |
  | E-05 live | Type into the headline, Load | discard prompt; Cancel keeps edit | prompt shown; Cancel kept "…unsaved" | Pass |
  | E-05 live, confirm | Discard and load | editor shows loaded headline | **Fail first**: draft held the loaded text but the page headline kept the typed text until a language switch (page-level InlineText re-reads only on resetKey = lang). Fixed in `LiveEditor.tsx`: resetKey `-`, `loads` bumped on each load. Re-run: headline showed the loaded text at once; saved, About back to the original (entry 5) | Pass after fix |
  | E-06 | Sample page: version differing only in SEO, load in live editor, Save | Save enabled; SEO stored | "Unsaved changes" + Save enabled; public `<title>` "QA SEO-only title — MANI DEVELOPMENT" | Pass |
  | E-02 | Same page, admin form: load the original-SEO entry, Save | menus, menu settings, slug, publish state unchanged | all four identical to the snapshot; SEO back to original; entry labelled restored | Pass |
  | E-05 form | Load over unsaved form changes | discard prompt | "Discard unsaved changes?" open; Cancel kept the draft | Pass |
  | E-04 | Test photo in a new image section, saved, removed, photo deleted (204); load that entry in the form, Save | notice names the photo and the left-out section; save succeeds; no broken image | notice: "qa-history-deleted-photo.png", "Section 6 (Image) was left out: its photo was deleted."; save OK; public 5 sections, no QA photo | Pass |
  Console: no errors. Client re-check after the fix: `npm test` 55/55, `tsc` 0, `eslint` 0. Test data left behind: history entries on About and the sample page; About and the sample page are back to their original content and SEO; the test photo is deleted.
## Spec Change Log

## Review Triage Log

| # | Layer | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| 1 | blind, edge | A load still running when the History dialog closes is applied later, overwriting edits without the discard prompt | medium | `PageHistory.tsx`: gate cancelled only on unmount; `load` calls `onLoaded` whenever `isCurrent()`; both editors keep the panel mounted | patch |
| 2 | blind | LiveEditor renders an empty notice wrapper after a clean load | low | `{notice && <div style={CHROME_STYLE}>…}` while `RestoreNoticeBox` returns null; empty div, direct fix | patch |
| 3 | blind | API_CONTRACTS §8.9 label list omits "Saved" | low | line 677 lists four labels; `versionLabel` also returns "Saved" | patch |
| 4 | blind | No test for a photo deleted between load and save (422, nothing changed) | low | I-22/I-23 delete before loading; the editors' special toast path has no server-side case | patch |
| 5 | blind, verification-gap | Editors' save body after a load (`seo`, `restoredFrom`) untested; removing the spreads breaks restores silently | medium | gap filed with evidence: U-11 never calls `toInput`; server tests build their own `restoreBody()` | patch |
| 6 | verification-gap | POST with a failing activity line after commit is untested | low | gap filed: only I-06 (PUT) uses `withFault("activity_log")` | patch |
| 7 | blind | `assertReadyImages` now loads full media rows just to count | low | `fields.ts`: `findReadyImages` returns full rows; every page/project save pays it; direct fix (keep `count`) | patch |
| 8 | edge | `withTrigger` leaves `test_trigger_fn` behind if `CREATE TRIGGER` fails, breaking every later use | low | `test/helpers/db.ts`: function created before `try`; direct fix | patch |
| 9 | verification-gap | Nothing tests that `src/index.ts` runs `runBootSteps` | low | gap filed; needs a spawned server on the test database | defer |
| 10 | blind, edge | PUT writes a `start` entry only when history is empty, so a state changed outside the editors after boot (old instance mid-deploy, share-image SET NULL race) is lost | low | real but needs a deploy-window save or a delete race; the next boot records later changes; fix adds a content read to every save | reject |
| 11 | blind | Saves that change nothing use up history slots | false | approved spec assumption: every successful save adds an entry, even if nothing changed | reject |
| 12 | blind, edge | `applyLoaded` sends `restoredFrom: "original"`, which the server refuses | false | round 1 never returns `source.kind = "original"` (no original route); round 2 widens the server schema per AD-9 | reject |
| 13 | blind | History panel says "isn't available yet" on 404 for a deleted page | false | designed message for the split-deploy 404 (spine Deferred); a page deleted while its editor is open is not a reachable everyday path | reject |
| 14 | blind | Boot work keeps running after the 10 s limit, untracked at shutdown | low | per-page transactions roll back on disconnect and failures are logged; fix adds task tracking | reject |
| 15 | blind | Tbilisi time format defined on both client and server | low | both use identical Intl options; no shared package; drift unlikely | reject |
| 16 | verification-gap | `unknown_restore_source` 400 message is never shown | low | editors only send ids from this page's own list, so the error isn't reachable from the UI | reject |
| 17 | edge | Invalid stored SEO/style silently reset on load | low | stored values are written through `seoInput`/`pageStyle`; only a future schema tightening could trigger it, covered by the schema-evolution rule | reject |
| 18 | edge | Restoring a version with another title changes menu labels | false | AD-14 and the approved spec assumption: labels that follow the title are not custom menu settings (`readMenu` reports them as none) | reject |
| 19 | edge | Claim "I-37/I-38 covered" but no code test | false | I-37/I-38 are run checks (drift check, full suite), executed and recorded in Implementation Notes | reject |

## Verification

**Commands:**
- `cd server; npx prisma migrate dev` -- expected: migration applies to the local database.
- `cd server; npm run typecheck; npm run lint; npm run db:check-drift` -- expected: clean.
- `cd server; npm test` (PowerShell) -- expected: all unit and integration tests pass.
- `cd client; npm run lint; npm test; npx tsc --noEmit` -- expected: clean, all pass.

**Manual checks (if no CLI):**
- In Chrome on `localhost:3000`: E-01, E-02, E-04, E-05, E-06 journeys from the test design, recorded per TESTING_STRATEGY §9 (Step | Action | Expected | Observed | Pass/Fail).
