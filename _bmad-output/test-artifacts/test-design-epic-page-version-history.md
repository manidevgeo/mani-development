---
workflowStatus: 'completed'
totalSteps: 5
stepsCompleted: ['step-01-detect-mode', 'step-02-load-context', 'step-03-risk-and-testability', 'step-04-coverage-plan', 'step-05-generate-output']
lastStep: 'step-05-generate-output'
nextStep: ''
lastSaved: '2026-11-29'
inputDocuments:
  - _bmad-output/specs/spec-page-version-history/SPEC.md
  - _bmad-output/specs/spec-page-version-history/restore-rules.md
  - _bmad-output/specs/spec-page-version-history/brownfield.md
  - _bmad-output/planning-artifacts/architecture/architecture-page-version-history-2026-11-29/ARCHITECTURE-SPINE.md
  - _bmad-output/planning-artifacts/architecture/architecture-page-version-history-2026-11-29/IMPLEMENTATION-PLAN.md
  - server/docs/TESTING_STRATEGY.md
---

# Test Design: Epic page-version-history - Page version history and reset to original

**Date:** 2026-11-29
**Author:** Commander
**Status:** Draft, for approval. Written before implementation: **no test in this plan has been written or run yet.**

---

## Executive Summary

**Scope:** epic-level test design for the page version history and reset-to-original feature (SPEC CAP-1 to CAP-8, architecture AD-1 to AD-14, implementation tasks T1 to T10).

**Risk Summary:**

- Total risks identified: 18
- High-priority risks (≥6): 10, none at 9
- Critical categories: DATA (snapshot accuracy, atomic history, retention, originals, concurrency), BUS (deleted media, shared navigation, editor parity)

**Coverage Summary:**

- P0 scenarios: 33 (~40–60 hours)
- P1 scenarios: 22 (~15–25 hours)
- P2/P3 scenarios: 6 (~3–5 hours)
- Test infrastructure (Playwright setup, client CI job, database fault helpers): ~13–21 hours
- **Total effort**: ~70–110 hours (~2–3 weeks for one person, spread across T1–T10)

**Levels:** 14 unit, 39 integration (HTTP + real PostgreSQL), 8 end-to-end (Playwright, new).

---

## Not in Scope

| Item | Reasoning | Mitigation |
| --- | --- | --- |
| Drafts, scheduled publishing, brand locks | Out of scope in the approved requirements | None needed |
| History of menus, projects, services, team, slides, settings, media details | Spec non-goal | Existing suites cover those modules; I-31 proves restores leave navigation alone |
| Edit locking between admins | Spec non-goal (last save wins) | I-28 proves an overwritten save stays recoverable from history |
| Real Cloudflare Images behaviour | Tests use the local media provider; deletion and `READY` status live in the database either way | Existing Cloudflare staging spike (TESTING_STRATEGY §4) |
| Load or performance testing on production-like hosting | No staging yet (deploy pending) | I-39 size check now; timing re-checked on staging later |
| Visual regression and accessibility audit of the History panel | Admin-only UI built from existing components | Manual look during E2E runs; revisit if the panel grows |

---

## Risk Assessment

### High-Priority Risks (Score ≥6)

| Risk ID | Category | Description | Probability | Impact | Score | Mitigation | Owner | Timeline |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R-01 | DATA | A failed save leaves a history entry, a committed save has none, or a committed save is shown as failed (SPEC: "No entry without a saved page; no saved page without an entry"; AD-3) | 2 | 3 | 6 | Fault-injected transaction tests per failure kind; post-commit failure test | Dev | With T3 |
| R-02 | DATA | A snapshot is incomplete or inaccurate: SEO dropped by live-editor saves, partial migrated styles, a section type that doesn't round-trip (brownfield "two editors, two save bodies"; AD-2) | 2 | 3 | 6 | Round trip for every section type; live-editor-body test; one canonical comparer | Dev | With T2, T3 |
| R-03 | DATA | Retention deletes the wrong rows or another page's rows, or keeps a number other than 20 (CAP-2; AD-4) | 2 | 3 | 6 | 55-save test on two pages; 19/20/21 boundaries; gap-safe prune | Dev | With T3 |
| R-04 | DATA | An original differs from the real launch state, changes at runtime, or can be reached by cleanup (CAP-6; restore-rules §4; AD-5) | 2 | 3 | 6 | Guard against the freshly migrated baseline; loadability test; 55 saves then original unchanged; hash pin at launch | Dev | With T5, T4 |
| R-05 | DATA | Concurrent saves merge sections or duplicate/misorder history; a stale editor overwrites a newer save beyond recovery (AD-4, AD-12) | 2 | 3 | 6 | Parallel-save tests with a widened window; stale-editor recovery test | Dev | With T3 |
| R-06 | BUS | Deleted-media handling misses a section type: a loaded version can't be saved (422) or a broken section reaches the site (CAP-7; restore-rules §2) | 3 | 2 | 6 | Unit test per §2 row; end-to-end deleted-photo test through the media route | Dev | With T2, T4 |
| R-07 | BUS | A restore changes shared navigation: order, visibility or custom labels of this or other pages (SPEC: "History never stores or changes menu entries"; AD-11, AD-14) | 2 | 3 | 6 | Whole navigation table compared before/after restores from both editor bodies; AD-14 label tests | Dev | With T3, T8, T9 |
| R-08 | BUS | The admin form and the live editor restore differently: SEO, unsaved-changes state, label source, notice (AD-11) | 3 | 2 | 6 | Shared `applyLoaded` unit tests; the same E2E journey in both editors, checked against the stored entry | Dev | With T7–T9 |
| R-09 | TECH | Existing page management regresses: slug-conflict mapping, response after commit, live-editor title edits (AD-12, AD-3, AD-14) | 2 | 3 | 6 | Existing suites green; new 409/500 conflict tests; full regression run before merge | Dev | With T3 |
| R-10 | OPS | Client unit and E2E tests never run automatically: only `server-ci.yml` exists (TESTING_STRATEGY §7) | 3 | 2 | 6 | Add a client CI job (lint, `npm test`, Playwright P0), or record each manual run per TESTING_STRATEGY §9 until it exists | Dev / owner | Before merge |

### Medium-Priority Risks (Score 3-4)

| Risk ID | Category | Description | Probability | Impact | Score | Mitigation | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R-11 | DATA | The starting state is lost: boot step fails, boot and save race, split deploy (CAP-3; AD-6) | 2 | 2 | 4 | First-save start-entry test; boot idempotence and concurrency tests | Dev |
| R-12 | DATA | Old snapshots stop loading after a future section-schema change (AD-2 `format`; schema-evolution convention) | 2 | 2 | 4 | Unknown-format test; invalid-section omission; permanent originals loadability test | Dev |
| R-13 | OPS | The boot step delays start past Render's health check, or the migration fails on deploy (AD-6; render.yaml) | 1 | 3 | 3 | 10-second limit test; migration on fresh and on an edited database | Dev |
| R-14 | SEC | History is read or restored without an admin session (AD-13) | 1 | 3 | 3 | 401 per new route; route-walker | Dev |
| R-15 | BUS | Loading changes live content or refreshes the site cache (CAP-5; AD-7) | 1 | 3 | 3 | "Writes nothing" test with a revalidator spy; signed-out E2E check | Dev |

### Low-Priority Risks (Score 1-2)

| Risk ID | Category | Description | Probability | Impact | Score | Action |
| --- | --- | --- | --- | --- | --- | --- |
| R-16 | BUS | Reset is offered or accepted on a custom page (CAP-6; AD-7, AD-9) | 1 | 2 | 2 | Document; still a P0 test |
| R-17 | BUS | Wrong author, time, time zone or restore label (CAP-1, CAP-8; Asia/Tbilisi convention) | 2 | 1 | 2 | Document |
| R-18 | PERF | Saves slow down or storage grows past expectations (spine Deferred: storage) | 1 | 2 | 2 | Document |

R-14, R-15 and R-16 score low because the existing guard and GET-only reads already make them unlikely. Their impact is high, so their tests stay P0.

**Residual risk after mitigation:**
- R-05: last write still wins between two admins. That is a spec non-goal; history makes it recoverable, not prevented.
- R-12: a future schema change still needs a loader upgrade, written by whoever makes the change. The permanent loadability test catches it, but can't write the upgrade.
- R-18: real hosting performance stays unmeasured until staging exists.

### Risk Category Legend

- **TECH**: Technical/Architecture (flaws, integration, scalability)
- **SEC**: Security (access controls, auth, data exposure)
- **PERF**: Performance (SLA violations, degradation, resource limits)
- **DATA**: Data Integrity (loss, corruption, inconsistency)
- **BUS**: Business Impact (UX harm, logic errors, revenue)
- **OPS**: Operations (deployment, config, monitoring)

### Testability concerns (resolve while building)

| ID | Concern | Recommendation |
| --- | --- | --- |
| TC-1 | Entry times come from the database `now()`; the page routes take no clock (TESTING_STRATEGY §1 rule 5) | Pass `clock.now()` into `writeVersion`; until then assert order by `seq` and time within the request window |
| TC-2 | No seam for a database failure inside the save transaction | A test-only PostgreSQL trigger created and dropped inside the test (RAISE on insert into `page_versions` or `content_blocks` when the title holds a marker); no production hook |
| TC-3 | Concurrency tests depend on timing | A test-only trigger that runs `pg_sleep(0.3)` on the page update widens the window; fire with `Promise.all`; assert final state only |
| TC-4 | `fromBlock`/`toBlockInput` live in `.tsx`, which `node --test` can't load | `applyLoaded` takes `fromBlock` injected; the real conversion is covered by E2E |
| TC-5 | E2E needs its own API, database, admin and website | Playwright `globalSetup`: database `mani_e2e_test`, `prisma migrate deploy`, `admin:create`, API and `next dev` with a shared `REVALIDATE_SECRET`, sign-in saved as `storageState` |
| TC-6 | The boot step sits behind `src/index.ts` | Test `runBootSteps({ prisma, logger })` directly with a capturing logger |

---

## NFR Planning

| NFR Category | Requirement / Threshold | Risk Link | Planned Validation | Evidence Needed |
| --- | --- | --- | --- | --- |
| Security | Every history route and every restore needs an admin session: 401 without (AD-13) | R-14 | I-33 integration tests; existing route-walker | Vitest report |
| Reliability | Save and entry are atomic: 0 partial rows after a forced failure (AD-3) | R-01 | I-04, I-05, I-06 | Vitest report; database row counts in the tests |
| Reliability | The boot step never blocks start: ≤ 10 s, failures only logged (AD-6) | R-11, R-13 | I-35 | Vitest report with captured logs |
| Performance | A saved change is visible to visitors in "about 3 seconds" (SPEC success signal) | R-15 | E-01 timing assertion (≤ 5 s locally, indicative only) | Playwright trace |
| Performance | Extra save latency from history: **UNKNOWN** | R-18 | I-39 timing log | Needs a threshold from you, or "no visible slowdown" |
| Storage | `page_versions` growth: **UNKNOWN** (spine: "tens of KB" per entry; revisit near the 100 KB request cap) | R-18 | I-39 size check on a 60-section page | Size query output |
| Maintainability | Every stored `format` stays readable (AD-2) | R-12 | U-09, I-14 | Vitest report |

**Unknown thresholds:** extra save latency, and storage growth. Neither blocks the gate; both are recorded as open items.

---

## Entry Criteria

- [ ] Spec, architecture spine and implementation plan approved (spec approved; spine and plan awaiting approval)
- [ ] Local Node upgraded to ≥ 24.19 (the machine has 24.15, which randomly crashes Vitest workers; known issue)
- [ ] Test PostgreSQL running (`npm run db:up`, port 5434); server tests run from PowerShell, not Git Bash
- [ ] Playwright added to `client/` with browsers installed (T-E2E setup, below)
- [ ] Test helpers ready: fault trigger (TC-2), delay trigger (TC-3), canonical comparer, navigation snapshot helper
- [ ] For E2E: website on `http://localhost:3000`, API on `http://127.0.0.1:4000`

## Exit Criteria

- [ ] All P0 tests pass, from actual runs whose summaries are recorded
- [ ] P1 pass rate ≥ 95%; any failure triaged with a written waiver
- [ ] All ten MITIGATE risks (R-01 to R-10) have their linked tests passing
- [ ] No open bug of severity high or above against this feature, and none against existing page saving
- [ ] Every CAP-1 to CAP-8 success criterion and every restore-rules §2 row traces to at least one passing test (matrix below)
- [ ] Existing server suites green; `typecheck`, `lint`, drift check, `npm audit` clean
- [ ] Manual verification records filled in where a step couldn't be automated; anything not run is reported as not run

---

## Test Coverage Plan

Levels follow `test-levels-framework.md`:
- **Unit:** pure logic. Server: `snapshotOf`, `loadSnapshot` with a stubbed photo lookup. Client: `page-history.ts`.
- **Integration (API):** HTTP plus real PostgreSQL. This covers transactions, constraints, concurrency and authorization.
- **E2E:** only journeys that need a real browser: both editors, signed-out visibility, the History panel.

There is no component level: the client has no component test runner, and E2E covers the panel. Each behaviour is tested at the lowest level that can prove it.

Where an E2E journey repeats an API scenario (E-01 and I-24, E-03 and I-16), the E2E checks only what the API test can't: the real editors' conversion (`fromBlock`/`toBlockInput`), the History panel, and what a signed-out visitor sees.

P0 to P3 are **priority** (how much each test matters), not when it runs. Timing is decided in Execution Strategy.

### P0 (Critical)

| Requirement | Test Level | Risk Link | Test Count | Owner | Notes |
| --- | --- | --- | --- | --- | --- |
| Canonical snapshot content and exclusions (CAP-1) | Unit | R-02, R-12 | 2 | Dev | U-01, U-02 |
| Deleted and required media rules (CAP-7, restore-rules §2) | Unit | R-06 | 3 | Dev | U-03, U-04, U-05 |
| Loading keeps slug, publish state and menu; label from the response (AD-11) | Unit | R-07, R-08 | 1 | Dev | U-11 (client) |
| Successful and failed saves, transaction faults, post-commit failures (CAP-1) | API | R-01, R-09 | 6 | Dev | I-01, I-02, I-03, I-04, I-05, I-06 |
| Snapshot accuracy across editor bodies and every section type (CAP-1) | API | R-02 | 2 | Dev | I-07, I-08 |
| Retention after 50+ saves (CAP-2) | API | R-03 | 1 | Dev | I-10 |
| Originals: guard, loadability, immutability, reset, custom-page refusal (CAP-6) | API | R-04, R-16 | 5 | Dev | I-13 to I-17 |
| History list, load writes nothing, not-found cases, deleted media end to end (CAP-4, CAP-5, CAP-7) | API | R-15, R-06 | 4 | Dev | I-19 to I-22 |
| Restore and undo (CAP-5, CAP-8) | API | R-05 | 1 | Dev | I-24 |
| Concurrent saves and stale editor (AD-4, AD-12) | API | R-05 | 2 | Dev | I-27, I-28; needs TC-3 |
| Shared navigation unaffected | API | R-07 | 1 | Dev | I-31 |
| Unauthorized access and restore | API | R-14 | 1 | Dev | I-33 |
| Regression of existing page management | API | R-09 | 1 | Dev | I-38 = full existing suite |
| Restore and undo in the live editor; restore in the admin form; reset to original (both editors) | E2E | R-08, R-15, R-07, R-16 | 3 | Dev | E-01, E-02, E-03 |

**Total P0**: 33 tests, ~40–60 hours

### P1 (High)

| Requirement | Test Level | Risk Link | Test Count | Owner | Notes |
| --- | --- | --- | --- | --- | --- |
| Optional-photo rules, `READY`/`IMAGE` filter, invalid sections, unknown format | Unit | R-06, R-12 | 4 | Dev | U-06 to U-09 |
| Labels and Tbilisi times; notice text | Unit | R-17, R-06 | 2 | Dev | U-12, U-13 (client) |
| Migrated vs client-saved canonical equality | API | R-02 | 1 | Dev | I-09 |
| Retention boundaries and gap-safe prune | API | R-03 | 2 | Dev | I-11, I-12 |
| `originals:write` refuses while pinned | API | R-04 | 1 | Dev | I-18 (script test) |
| Photo used only by history can be deleted | API | R-06 | 1 | Dev | I-23 |
| Restore-source variants and activity lines (CAP-8) | API | R-17 | 2 | Dev | I-25, I-26 |
| Boot alongside a save; seq conflict vs slug conflict | API | R-11, R-09 | 2 | Dev | I-29, I-30 |
| Menu labels follow the title from the live editor (AD-14) | API | R-07, R-09 | 1 | Dev | I-32 |
| Boot reconcile behaviour and time limit (CAP-3) | API | R-11, R-13 | 1 | Dev | I-35 |
| Table constraints and migration | API | R-03, R-13 | 2 | Dev | I-36, I-37 |
| Deleted photo, unsaved-changes prompt, SEO-only restore | E2E | R-06, R-08, R-02 | 3 | Dev | E-04, E-05, E-06 |

**Total P1**: 22 tests, ~15–25 hours

### P2 (Medium)

| Requirement | Test Level | Risk Link | Test Count | Owner | Notes |
| --- | --- | --- | --- | --- | --- |
| Activity-line formatting; stale load response dropped | Unit | R-17, R-08 | 2 | Dev | U-10, U-14 |
| Expired session; entry size and list timing | API | R-14, R-18 | 2 | Dev | I-34, I-39 |
| Home reset keeps the hero first; "History isn't available yet" fallback | E2E | R-12, R-13 | 2 | Dev | E-07, E-08 |

**Total P2**: 6 tests, ~3–5 hours

### P3 (Low)

None. Every scenario in this feature touches content integrity or an admin journey.

**Total P3**: 0 tests

### Scenario catalogue

Server unit tests go in `server/src/modules/pages/versions.test.ts`; client unit tests in `client/lib/page-history.test.ts`; server integration tests in `server/test/integration/content/page-versions.test.ts`, `page-originals.test.ts` and `server/test/integration/schema/page-versions.test.ts`; E2E tests in `client/e2e/page-history.spec.ts`.

**Unit**

| ID | P | Scenario | Expected |
| --- | --- | --- | --- |
| U-01 | P0 | `snapshotOf` on a row with partial migrated styles, a feature saved before the teaser look, a share image and every section type | Styles have all 8 keys; feature defaults filled; `seo` parsed; `media` maps every photo including the share image; no menu, slug, `isPublished`, timestamps, block ids or previews |
| U-02 | P0 | `snapshotOf` on a block the current rules refuse | Block kept as recombined; no exception |
| U-03 | P0 | Load with the photo of an image, a banner and a textImage section missing | Each omitted as `missing_media`; other sections intact |
| U-04 | P0 | Gallery of 3 losing 1; gallery of 2 losing 1 | First kept with 2 photos and listed in `trimmed`; second omitted only (not also trimmed) |
| U-05 | P0 | Columns losing one image element; columns whose only elements are missing images | First kept, element gone, in `trimmed`; second omitted |
| U-06 | P1 | Card photo, feature photo, services-overview photo and share image missing | Photos emptied, sections kept, no `imageKey` substituted, `seo.ogImageId` null |
| U-07 | P1 | Photo present but `PENDING`, or not `IMAGE` | Treated as missing; `missingMedia` lists its file name from the version's `media` map |
| U-08 | P1 | One invalid section among valid ones | Omitted as `invalid`; positions 0-based in the version; the rest load |
| U-09 | P1 | `format: 99` | 422 `VERSION_UNREADABLE` |
| U-10 | P2 | Activity message for each restore source with a 120-character title | Fixed wording, Tbilisi time, ≤ 300 characters |
| U-11 | P0 | `applyLoaded` with a stub `fromBlock` | Returns only texts, sections, style, SEO and `restoredFrom`; `restoredFrom` from `loaded.source`, never from what was clicked |
| U-12 | P1 | Labels for `start` seq 1, later `start`, `save`, restored from version/original/earlier; time 2026-11-12T22:30Z | "Starting state", "Site update", "Restored from 13 Nov, 02:30" (Tbilisi), and the rest |
| U-13 | P1 | Notice with 2 missing photos, 1 omitted, 1 trimmed | Text names both files and both sections as "section n+1" |
| U-14 | P2 | Two loads, the older answering last | Older response dropped |

**Integration (HTTP + real PostgreSQL)**

| ID | P | Scenario | Expected |
| --- | --- | --- | --- |
| I-01 | P0 | Signed-in PUT of a page | 200; exactly one new `save` entry; its content equals the canonical snapshot of the page afterwards; author id and name from the session; time within the request window; newest first |
| I-02 | P0 | POST a custom page | Entry `seq` 1, `kind` save |
| I-03 | P0 | First PUT of a page with no history | `start` entry with the state before the save, then the `save` entry |
| I-04 | P0 | PUT failing for: field error, hero rule, photo not ready, taken slug, unknown page | 400 / 400 / 422 / 409 `SLUG_TAKEN` / 404; page and history unchanged |
| I-05 | P0 | Forced database error on the history insert, and on a section insert (TC-2) | 500; page, sections and history unchanged; no partial rows |
| I-06 | P0 | `recordActivity` forced to fail after commit | 200; page saved; entry exists |
| I-07 | P0 | PUT with a live-editor body (no `seo`, no `menu`) after an SEO change from the form; then a live-editor PUT carrying a version's `seo` | Entry holds the stored SEO; then stored SEO equals the version's |
| I-08 | P0 | Page with every section type and photos: save, load the version, PUT the loaded content | Canonical snapshots before and after are equal |
| I-09 | P1 | Migrated About vs About after a client-shaped save of the same content | Equal canonical snapshots |
| I-10 | P0 | 55 saves on page A, 3 on page B | A keeps exactly the 20 newest (`seq` 36–55); B untouched |
| I-11 | P1 | 19, 20, 21 saves | 19, 20, 20 entries |
| I-12 | P1 | Entries removed by hand to create gaps, then more saves | Still exactly the 20 newest |
| I-13 | P0 | Guard: originals vs each system page after `resetDb()`; with `PINNED`, hash check | Equal (before launch); hash matches (after) |
| I-14 | P0 | Load every original | Empty notice; passes `pageInput` and the hero rule |
| I-15 | P0 | Edit About and save 55 times | `GET …/original` unchanged and equal to the file; no original row in the database |
| I-16 | P0 | PUT the original's content with `restoredFrom: "original"` | About's canonical snapshot equals the fresh baseline; navigation unchanged; label "original" |
| I-17 | P0 | Custom page: `GET …/original`; PUT with `restoredFrom: "original"`; list | 404; 400 `original_only_built_in`; `hasOriginal` false |
| I-18 | P1 | `originals:write` with `PINNED = true` | Refuses; file unchanged |
| I-19 | P0 | List after several saves | Sorted by `seq`; fields per AD-7; no `content` in the response or the query |
| I-20 | P0 | Load a version and the original | Page `updated_at` and row counts of pages, blocks, history and navigation unchanged; revalidator spy not called; public GET unchanged |
| I-21 | P0 | Load another page's version, an unknown id, a malformed id | 404, 404, 400 |
| I-22 | P0 | Save a page with image, banner, gallery of 3, card photo and share image; save a version without them; delete one photo of each through the media route; load the old version; PUT the loaded content | Media deletes return 204; the notice lists exactly those photos and sections; the PUT succeeds |
| I-23 | P1 | Photo used only by an old version | `GET …/usage` empty; delete 204 |
| I-24 | P0 | Versions V1–V3; restore V1 and save; then restore the entry that was newest before the restore | Page equals V1 with a "Restored from <V1 time>" entry; then equals V3 again |
| I-25 | P1 | `restoredFrom`: another page's version, unknown id, any value on POST | 400; label `earlier`; 400; saved content always equals the body |
| I-26 | P1 | Restore save vs ordinary save | Activity `Page restored: … (from …)` vs `Page updated: …` |
| I-27 | P0 | Two PUTs of one page at once (TC-3) | Both 200; two entries with different `seq`; page equals the later commit; section count equals that body's |
| I-28 | P0 | Admin A loads the editor at S1; admin B saves S2; A saves S3 from the stale draft | Page is S3 (last write wins); S2 is in history and restoring it gives S2 |
| I-29 | P1 | `runBootSteps` alongside a PUT on a page with no history | Both the starting state and the save are kept; no 500 |
| I-30 | P1 | Forced `(page_id, seq)` conflict; a real slug conflict | 500, not `SLUG_TAKEN`, history unchanged; 409 `SLUG_TAKEN` |
| I-31 | P0 | All `navigation_items` rows before and after restores sent with a form body (current menu) and a live-editor body (no menu) | Identical apart from AD-14's title-following label of the restored page |
| I-32 | P1 | Live-editor body changes the title | Labels that followed the old title move; custom labels and other pages' items untouched |
| I-33 | P0 | No session: the three GETs, and PUT with `restoredFrom` | 401 each; route-walker passes |
| I-34 | P2 | Expired session on the list | 401 |
| I-35 | P1 | `runBootSteps`: no history; unchanged page; page changed by SQL; two runs in a row and at once; one page failing; slow database | One `start` each; nothing; "Site update" entry; no extras; logged at error and the rest done; resolves within 10 s |
| I-36 | P1 | Page delete; admin delete; duplicate `(page_id, seq)`; bad `restored_from` | Cascade; `author_id` null with name kept; refused; refused |
| I-37 | P1 | Migration on a fresh database and on a copy of the edited local database; drift check | Applies; drift check passes |
| I-38 | P0 | Full existing server suite (`npm test`) | All pass, including pages, sections, builtin-pages, seo, redirects, media, russian, revalidate, route-walker |
| I-39 | P2 | Entry for a 60-section page; list of 20 entries | Entry size recorded (< 100 KB expected); list timing logged |

**End-to-end (Playwright, Chromium, 1440 px; E-01 also at 390 px)**

| ID | P | Journey | Expected |
| --- | --- | --- | --- |
| E-01 | P0 | Live editor on About: edit and save; History; load the previous entry; a second, signed-out context still sees the current page; Save; signed-out view updates; History; load the entry that was newest; Save | Visitors see no change until Save; after Save they see the previous content within 5 s locally; "Restored from …" entries appear; the page ends back where it started |
| E-02 | P0 | Admin form on a custom page with a menu entry: same restore journey | Header and footer links on the public page identical before and after; address and published state unchanged; the stored entry equals the version (checked through the API) |
| E-03 | P0 | Reset to original on About in the live editor and in the form, then Save; open History on a custom page in both editors | About shows the original headings and sections; no Reset option on the custom page |
| E-04 | P1 | Admin form: load a version whose photo was deleted | Notice names the file and the omitted section; Save succeeds; no broken image on the public page |
| E-05 | P1 | Both editors: make an edit, then Load | Asked to discard; Cancel keeps the edit |
| E-06 | P1 | Live editor: load a version that differs only in SEO | Save enabled; after Save the public page's `<title>` is the version's |
| E-07 | P2 | Reset Home to original and Save | Hero stays first; save succeeds |
| E-08 | P2 | History routes answering 404 (route intercepted) | "History isn't available yet" shown; editor still works |

### Acceptance-criteria traceability

| Criterion | Tests |
| --- | --- |
| CAP-1: N saves give N entries with time and author; entry equals the page minus menu, slug and publish state; failed save adds none | U-01, I-01, I-02, I-04, I-05, I-06, I-07, I-08 |
| CAP-2: 20 newest kept; other pages untouched; original still available | I-10, I-11, I-12, I-15 |
| CAP-3: one starting entry per page at rollout that loads back the prior state | I-03, I-29, I-35 |
| CAP-4: History in both editors with date, time and author; original as its own entry | I-19, U-12, E-01, E-02, E-03 |
| CAP-5: load changes nothing; Save publishes and keeps menu, address and publish state; restore can be undone | U-11, I-20, I-24, I-31, E-01, E-02 |
| CAP-6: Reset + Save equals a fresh install; custom pages refused; original unchanged after many saves | I-13 to I-17, E-03, E-07 |
| CAP-7: missing media emptied, dependent sections omitted, notice names them; Save succeeds | U-03 to U-07, U-13, I-22, I-23, E-04 |
| CAP-8: restore labels and activity lines; `earlier` after cleanup | U-10, U-12, I-24, I-25, I-26 |
| restore-rules §2, each row | image/banner/textImage U-03; gallery U-04; columns U-05; cards/feature/services-overview/share image U-06 |
| restore-rules §3 edge cases | invalid U-08; hero E-07; unsaved changes E-05; Cancel E-01; cleanup I-10; page delete I-36; author removed I-36; two admins I-27, I-28 |

### Requested coverage areas

| Area you listed | Tests |
| --- | --- |
| Successful and unsuccessful saves | I-01 to I-06 |
| Complete snapshot accuracy | U-01, U-02, I-07, I-08, I-09 |
| Timestamps and author | I-01, I-36, U-12 |
| Retention after more than 50 entries (limit 20) | I-10, I-11, I-12 |
| Original immutability | I-13, I-15, I-18 |
| Loading without changing live content | I-20, E-01, E-02 |
| Saving and undoing restored versions | I-24, E-01 |
| Resetting built-in pages | I-16, E-03, E-07 |
| No reset on custom pages | I-17, E-03 |
| Deleted and required media | U-03 to U-07, I-22, I-23, E-04 |
| Concurrent saves and stale editor | I-27, I-28, I-29 |
| Database transaction failures | I-05, I-06, I-30 |
| Unauthorized access and restoration | I-33, I-34 |
| Shared navigation unaffected | I-31, I-32, E-02 |
| Admin form vs live editor consistency | U-11, I-07, E-01 to E-03, E-05, E-06 |
| Backwards compatibility and regression | I-37, I-38, I-30, I-32 |

---

## Execution Strategy

The whole functional suite should stay under 15 minutes, so it runs on every pull request. Nothing needs a nightly or weekly slot yet.

- **Pull request:**
  - server unit and integration tests, in the existing `server-ci.yml`;
  - client `npm test` and the Playwright suite, in a new `client-ci.yml`;
  - the existing typecheck, lint, drift, audit and banned-API steps.
- **Within a run:** P0 first, to fail fast, then P1, then P2. Playwright runs its specs in parallel workers; this suite is small (8 journeys), well inside the 10–15 minute budget that hundreds of parallel tests usually fit.
- **Nightly:** none for now. If Playwright passes about 8 minutes, move P2 E2E to nightly.
- **Before release:** I-37 against a copy of the real database, and E-01 at 390 px. Both are recorded as manual verification per TESTING_STRATEGY §9.

---

## Resource Estimates

### Test Development Effort

| Priority | Count | Hours/Test | Total Hours | Notes |
| --- | --- | --- | --- | --- |
| P0 | 33 | ~1.2–1.8 | ~40–60 | Fault and concurrency setup; E2E journeys |
| P1 | 22 | ~0.7–1.1 | ~15–25 | Mostly extensions of P0 fixtures |
| P2 | 6 | ~0.5–0.8 | ~3–5 | Simple checks |
| P3 | 0 | – | 0 | – |
| Infrastructure | – | – | ~13–21 | Playwright setup ~8–12, client CI ~2–4, database helpers ~3–5 |
| **Total** | **61** | **-** | **~70–110** | **~2–3 weeks** |

### Prerequisites

**Test Data:**

- Existing fixtures: `page`, `media`, `adminUser` (`test/helpers/fixtures.ts`), `uploadImage`, `signIn`, `resetDb` (restores the migrated baseline, so the built-in pages are the originals)
- New: `pageWithEverySection` builder; `snapshotNavigation()` helper; `canonical()` comparer shared with production code
- New: `withFaultTrigger` and `withDelayTrigger` helpers (TC-2, TC-3), which create and drop test-only triggers

**Tooling:**

- Vitest 5.1.1 + Supertest (existing) for unit and integration
- `node --test` (existing) for client unit tests
- Playwright (new dev dependency in `client/`, Chromium only) for E2E

**Environment:**

- PostgreSQL 18 test database (`mani_test`) and an E2E database (`mani_e2e_test`); both names end in `_test`, as the existing guard requires
- Node ≥ 24.19; server tests from PowerShell
- E2E: API on `127.0.0.1:4000` with local media storage; website on `localhost:3000`; shared `REVALIDATE_SECRET`

---

## Quality Gate Criteria

### Pass/Fail Thresholds

- **P0 pass rate**: 100% (no exceptions)
- **P1 pass rate**: ≥95% (each failure needs a written waiver)
- **P2/P3 pass rate**: ≥90% (informational)
- **High-risk mitigations**: R-01 to R-10 linked tests all passing, or an approved waiver

### Coverage Targets

- **Acceptance criteria**: 100% of CAP-1 to CAP-8 success criteria and restore-rules §2 rows trace to a passing test
- **Security scenarios**: 100% (I-33 and the route-walker)
- **Critical paths**: ≥80% line coverage of `versions.ts` and `page-history.ts`, if a coverage reporter is added (none is configured today); otherwise the traceability table is the measure
- **Edge cases**: every restore-rules §3 edge case has a test (see the traceability table)

### Non-Negotiable Requirements

- [ ] All P0 tests pass, with run summaries recorded (no "passed" without a run)
- [ ] No high-risk (≥6) item unmitigated
- [ ] Security tests (SEC) pass 100%
- [ ] Existing server suite and checks green (R-09)
- [ ] Client tests and Playwright P0 run in CI, or each run recorded manually until `client-ci.yml` exists (R-10)
- [ ] Planned NFR evidence exists, or `nfr-assess` records CONCERNS/waivers for the two UNKNOWN thresholds

---

## Mitigation Plans

### R-01: History not atomic with the save (Score: 6)

**Mitigation Strategy:** fault-injection trigger (TC-2) on the history insert and the section insert; each failure kind in I-04; post-commit failure in I-06.
**Owner:** Dev **Timeline:** with T3 **Status:** Planned
**Verification:** I-04, I-05, I-06 pass; row counts asserted directly in SQL.

### R-02: Snapshot incomplete or inaccurate (Score: 6)

**Mitigation Strategy:**
- one `canonical()` comparer used by tests and code;
- round trip for every section type;
- the live-editor body case.
**Owner:** Dev **Timeline:** with T2, T3 **Status:** Planned
**Verification:** U-01, U-02, I-07, I-08, I-09 pass.

### R-03: Retention removes the wrong entries (Score: 6)

**Mitigation Strategy:** two-page 55-save test; boundary and gap tests.
**Owner:** Dev **Timeline:** with T3 **Status:** Planned
**Verification:** I-10, I-11, I-12 pass.

### R-04: Original wrong or mutable (Score: 6)

**Mitigation Strategy:**
- guard against the freshly migrated baseline;
- loadability test;
- immutability after 55 saves;
- `PINNED` hash at launch.
**Owner:** Dev **Timeline:** with T5, T4; pin at launch **Status:** Planned
**Verification:** I-13 to I-18 pass.

### R-05: Concurrent or stale saves corrupt history (Score: 6)

**Mitigation Strategy:** delay trigger (TC-3) for real overlap; stale-editor recovery.
**Owner:** Dev **Timeline:** with T3 **Status:** Planned
**Verification:** I-27, I-28, I-29 pass on 5 consecutive runs (flakiness check).

### R-06: Deleted media mishandled (Score: 6)

**Mitigation Strategy:** a unit test per restore-rules §2 row; end-to-end through the real media delete route; E2E notice.
**Owner:** Dev **Timeline:** with T2, T4, T8 **Status:** Planned
**Verification:** U-03 to U-07, I-22, I-23, E-04 pass.

### R-07: Shared navigation changed by a restore (Score: 6)

**Mitigation Strategy:** snapshot the whole navigation table before and after restores from both body shapes; AD-14 label tests; E2E link check.
**Owner:** Dev **Timeline:** with T3, T8, T9 **Status:** Planned
**Verification:** I-31, I-32, E-02 pass.

### R-08: The two editors behave differently (Score: 6)

**Mitigation Strategy:**
- a single `applyLoaded`, unit tested;
- the same journeys in both editors;
- the SEO-only case.
**Owner:** Dev **Timeline:** with T7–T9 **Status:** Planned
**Verification:** U-11, U-14, E-01 to E-03, E-05, E-06 pass.

### R-09: Existing page management regresses (Score: 6)

**Mitigation Strategy:** full existing suite on every PR; new conflict tests; AD-14 behaviour change covered explicitly.
**Owner:** Dev **Timeline:** with T3 **Status:** Planned
**Verification:** I-30, I-32, I-38 pass.

### R-10: Client tests not run automatically (Score: 6)

**Mitigation Strategy:** add `client-ci.yml` (lint, `npm test`, Playwright with the API and PostgreSQL service); until then, record each run manually.
**Owner:** Dev, with your approval of the new workflow **Timeline:** before merge **Status:** Planned
**Verification:** a green `client-ci.yml` run on the feature PR.

---

## Assumptions and Dependencies

### Assumptions

1. The retention limit stays 20; "more than 50 entries" is the test load (your decision, 2026-11-29).
2. The architecture spine and implementation plan are approved as written. If AD-14 or the "Site update" entries are rejected, I-32 and part of I-35 change.
3. "About 3 seconds" is checked only roughly on a local build; the real figure needs staging.
4. Tests use the local media provider; Cloudflare behaviour is out of scope here.

### Dependencies

1. Local Node ≥ 24.19, before integration tests are written
2. Playwright added to `client/` (new dev dependency), before T8/T9 finish
3. `client-ci.yml` approved and added, before merge
4. `PINNED` switched in the RUNBOOK launch step, at launch

### Risks to Plan

- **Risk**: the concurrency tests (I-27 to I-29) are flaky on Windows or in CI.
  - **Impact**: P0 gate blocked by noise.
  - **Contingency**: rely on the delay trigger, never on sleeps; require 5 green runs in a row before counting the test; if a test is still unstable, quarantine it with a written waiver and an issue.
- **Risk**: E2E setup (two servers, database, sign-in) takes longer than estimated.
  - **Impact**: E-01 to E-03 come late.
  - **Contingency**: run E-01 to E-03 as recorded manual checks in Chrome until Playwright is ready; the gate still needs the automated runs before merge.

---

## Follow-on Workflows (Manual)

- Run `/bmad-testarch-atdd` to generate failing P0 tests (separate workflow; not auto-run).
- Run `/bmad-testarch-automate` for broader coverage once implementation exists.
- Run `/bmad-testarch-framework` to set up Playwright in `client/` (covers TC-5).
- Run `/bmad-testarch-ci` to create `client-ci.yml` (mitigates R-10).

---

## Approval

**Test Design Approved By:**

- [ ] Product Manager: ____ Date: ____
- [ ] Tech Lead: ____ Date: ____
- [ ] QA Lead: ____ Date: ____

**Comments:**

---

## Interworking & Regression

| Service/Component | Impact | Regression Scope |
| --- | --- | --- |
| **Page save routes** (`pages.routes.ts`) | Lock, history write, `SLUG_TAKEN` mapping moved, post-commit handling, AD-14 | `test/integration/content/pages.test.ts`, `sections.test.ts`, `seo.test.ts`, `redirects.test.ts`, `russian.test.ts` |
| **Built-in pages** | Originals derived from them | `builtin-pages.test.ts`, `scripts/builtin-pages.test.ts` |
| **Media library** | Deletion must stay allowed for history-only photos | `media.test.ts`, I-23 |
| **Site refresh** (`revalidate-after-write`) | GET history routes must not trigger it | `revalidate.test.ts`, I-20 |
| **Navigation** (`menu.ts`) | AD-14 label behaviour | `site-content.test.ts`, I-31, I-32 |
| **Security** | New routes behind the guard | `test/security/route-walker.test.ts` |
| **Schema** | New table and constraints | `test/integration/schema/*`, drift check |
| **Admin form and live editor** | New History button, draft fields | E-01 to E-06; existing client `lib/*.test.ts` |

---

## Appendix

### Knowledge Base References

- `risk-governance.md` - Risk classification framework
- `probability-impact.md` - Risk scoring methodology
- `test-levels-framework.md` - Test level selection
- `test-priorities-matrix.md` - P0-P3 prioritization
- `nfr-criteria.md` - NFR planning

### Related Documents

- Spec: `_bmad-output/specs/spec-page-version-history/SPEC.md` (+ `restore-rules.md`, `brownfield.md`)
- Architecture: `_bmad-output/planning-artifacts/architecture/architecture-page-version-history-2026-11-29/ARCHITECTURE-SPINE.md`
- Implementation plan: `…/IMPLEMENTATION-PLAN.md`
- Project testing rules: `server/docs/TESTING_STRATEGY.md`

---

**Generated by**: BMad TEA Agent - Test Architect Module
**Workflow**: `bmad-testarch-test-design`
**Version**: 4.0 (BMad v6)
