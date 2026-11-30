---
runScope: 'epic-level'
runKey: 'epic-page-version-history'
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
  - knowledge: risk-governance, probability-impact, test-levels-framework, test-priorities-matrix, nfr-criteria, playwright-cli
---

## Step 1 — Mode

- Mode: Epic-Level. The feature is one epic: SPEC-page-version-history (CAP-1..CAP-8 with success criteria) plus its architecture spine (AD-1..AD-14) and implementation plan (T1..T10 with done-when criteria).
- epic_num: `page-version-history` (slug; the epic has no number).
- Prerequisites present: acceptance criteria (SPEC.md, restore-rules.md, IMPLEMENTATION-PLAN.md), architecture context (ARCHITECTURE-SPINE.md, brownfield.md).
- No sprint-status.yaml; no prior checkpoint for this run key.

## Step 2 — Context

- Config: tea_browser_automation auto; playwright-cli not installed -> browser exploration skipped (feature not built yet; editors analysed from code). test_stack_type auto -> detected **fullstack** (Next.js 16 client + Express 5/Prisma 7 server).
- Existing tests: server Vitest 5.1.1 unit (src/**/*.test.ts) + integration against real PostgreSQL 18 (test/integration/**, one file at a time, resetDb restores migrated baseline) + security route-walker; helpers buildTestApp (injectable clock, revalidator fake), signIn, uploadImage, fixtures. Client: node --test on client/lib/**/*.test.ts only (no .tsx). No E2E runner; Playwright PROPOSED in TESTING_STRATEGY (Q-17). CI: server-ci.yml only; no client CI.
- Project rules adopted: real PostgreSQL, not a mocked Prisma; fake only what we don't own; deterministic time via injectable clock; endpoint matrix (happy/auth/validation/not-found/conflict/side-effects/transaction); manual records never claim unrun steps passed.
- User decisions: retention stays 20, tested with 50+ saves; add Playwright to client/ for E2E.
- Testable requirements: CAP-1..CAP-8 success criteria, restore-rules §1–§4, spine AD-1..AD-14, plan T1..T10 done-when.
- Known gaps: page routes have no clock injection (version created_at from DB now()); fromBlock/toBlockInput live in .tsx (not unit-testable by node --test); no client CI.

## Step 3 — Testability and risk

### Testability concerns (actionable)

| ID | Concern | Source | Recommendation |
| --- | --- | --- | --- |
| TC-1 | Entry times come from the database `now()`; `adminPageRoutes` takes no clock, so timestamp tests can't be exact. | AD-1; TESTING_STRATEGY §1 rule 5 | Pass `clock.now()` into `writeVersion` (routes already get a clock in other modules); otherwise assert order by `seq` and time within the request window. |
| TC-2 | Forcing a database failure inside the save transaction has no seam. | AD-3; TESTING_STRATEGY §5 "Transaction" | Test-only PostgreSQL trigger created inside the test (RAISE on insert into `page_versions` / `content_blocks` for a marker title), dropped after; no production hook. |
| TC-3 | Concurrency tests (two saves, boot plus save) are timing-dependent. | AD-4, AD-6, AD-12 | Widen the window with a test-only trigger that runs `pg_sleep` on the page row update; fire requests with `Promise.all`; assert final state, not timing. |
| TC-4 | `fromBlock`/`toBlockInput` live in `.tsx`; the client runner can't load them. | Reality-check review; AD-11 | `applyLoaded` takes `fromBlock` injected (unit tests use a stub); the real round trip is covered by E2E. |
| TC-5 | E2E needs its own API + database + admin + website with revalidation. | TESTING_STRATEGY §3, §4 | Playwright `globalSetup`: a `mani_e2e_test` database migrated with `prisma migrate deploy`, an admin created by `admin:create`, API and `next dev` started with matching `REVALIDATE_SECRET`; sign-in stored as `storageState`. |
| TC-6 | `runBootSteps` lives behind `src/index.ts`. | AD-6; rubric L-9 | Test `runBootSteps({ prisma, logger })` directly with a capturing logger. |

### Risk register

Scores: probability (1–3) × impact (1–3). ≥6 = MITIGATE (gate CONCERNS until covered), 9 = BLOCK.

| ID | Cat | Risk (grounding) | P | I | Score | Action | Mitigation | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R-01 | DATA | A failed save leaves a history entry, or a committed save has none, or a committed save is reported as failed (SPEC constraint "No entry without a saved page; no saved page without an entry"; AD-3). | 2 | 3 | 6 | MITIGATE | Transaction-failure integration tests per failure kind (TC-2); post-commit failure test. | Dev (T3) |
| R-02 | DATA | A snapshot is incomplete or inaccurate: SEO dropped by live-editor saves, partial migrated styles, a section type not round-tripping (brownfield "two editors, two save bodies"; AD-2). | 2 | 3 | 6 | MITIGATE | Per-section-type round trip; live-editor-body test; canonical-equality helper used everywhere. | Dev (T2, T3) |
| R-03 | DATA | Retention deletes the wrong rows, another page's rows, or keeps more or fewer than 20 (CAP-2; AD-4). | 2 | 3 | 6 | MITIGATE | 55-save test on two pages; boundary tests at 19/20/21; gap-safe prune test. | Dev (T3) |
| R-04 | DATA | Original differs from the genuine launch state, is changed at runtime, or is reachable by cleanup (CAP-6; restore-rules §4 traps; AD-5). | 2 | 3 | 6 | MITIGATE | Guard test against the fresh migrated baseline; loadability test; 50+ saves then original unchanged; pin hash at launch. | Dev (T5, T4) |
| R-05 | DATA | Concurrent saves merge sections or duplicate/misorder history; a stale editor silently overwrites a newer save with no way back (AD-4, AD-12; SPEC non-goal keeps last-write-wins). | 2 | 3 | 6 | MITIGATE | Parallel-save tests (TC-3); stale-editor test proves the overwritten save is still loadable from history. | Dev (T3) |
| R-06 | BUS | Deleted-media handling misses a section type, so a loaded version can't be saved (422) or a broken section reaches the site (CAP-7; restore-rules §2, 8 rows). | 3 | 2 | 6 | MITIGATE | Unit table test per §2 row, plus non-READY/non-IMAGE; end-to-end deleted-photo test through the media route. | Dev (T2, T4) |
| R-07 | BUS | A restore changes shared navigation: menu order, visibility or custom labels of this or other pages (SPEC constraint "History never stores or changes menu entries"; AD-11, AD-14). | 2 | 3 | 6 | MITIGATE | Navigation table compared before/after restore from both editors; AD-14 label tests (follow vs custom). | Dev (T3, T8, T9) |
| R-08 | BUS | The admin form and the live editor restore differently (SEO, dirty state, label source, notice) (AD-11; adversary H5). | 3 | 2 | 6 | MITIGATE | Shared `applyLoaded` unit tests; the same E2E journey run in both editors with a common assertion on the stored entry. | Dev (T7–T9) |
| R-09 | TECH | Existing page management regresses: slug conflict mapping, save response after commit, live-editor title edits (AD-12, AD-3, AD-14). | 2 | 3 | 6 | MITIGATE | Existing suites green; new 409 SLUG_TAKEN and forced seq-conflict 500 tests; full regression pass before merge. | Dev (T3) |
| R-10 | OPS | Client unit and E2E tests aren't run automatically (only `server-ci.yml` exists), so regressions slip in (TESTING_STRATEGY §7). | 3 | 2 | 6 | MITIGATE | Add a client CI job (lint, `npm test`, Playwright P0) or record manual runs per TESTING_STRATEGY §9 until it exists. | Dev / you |
| R-11 | DATA | The starting state is lost (boot step fails, boot and save race, split deploy) (CAP-3; AD-6). | 2 | 2 | 4 | MONITOR | First-save start entry test; boot idempotence and concurrency tests. | Dev (T3, T6) |
| R-12 | DATA | Old snapshots stop loading after a future section-schema change (AD-2 `format`; schema-evolution convention). | 2 | 2 | 4 | MONITOR | Unknown-format 422 test; invalid-section omission test; originals loadability test stays permanent. | Dev (T2, T5) |
| R-13 | OPS | The boot step delays start past Render's health check, or the migration fails on deploy (AD-6 10-second limit; render.yaml). | 1 | 3 | 3 | DOCUMENT | Time-limit test; migration on fresh and on edited local database. | Dev (T1, T6) |
| R-14 | SEC | History is read or restored without an admin session (AD-13). | 1 | 3 | 3 | DOCUMENT | 401 tests per new route; route-walker; restore needs PUT, already guarded. | Dev (T4) |
| R-15 | BUS | Loading changes live content or refreshes the site cache (CAP-5; AD-7). | 1 | 3 | 3 | DOCUMENT | "Writes nothing" test with revalidator spy; E2E signed-out check. | Dev (T4, T8, T9) |
| R-16 | BUS | Reset is offered or accepted on a custom page (CAP-6; AD-7, AD-9). | 1 | 2 | 2 | DOCUMENT | 404 and 400 tests; UI hides the option. | Dev (T4, T3, T7) |
| R-17 | BUS | Wrong author, time or time zone, or a wrong restore label (CAP-1, CAP-8; display convention Asia/Tbilisi). | 2 | 1 | 2 | DOCUMENT | Author from session test; label unit tests with fixed times; double-load race test. | Dev (T3, T7) |
| R-18 | PERF | Saves slow down or storage grows past expectations (spine Deferred: storage). | 1 | 2 | 2 | DOCUMENT | List query never selects `content` (asserted); size check on a 60-section page. | Dev (T4) |

No risk scores 9; no BLOCK.

### NFR planning

| Category | Requirement (source) | Threshold | Planned evidence |
| --- | --- | --- | --- |
| Security | All history routes admin-only (AD-13) | 401 for every route without a session | Integration tests + route-walker |
| Reliability | Atomic save + entry (AD-3); boot step never blocks start (AD-6) | 0 partial rows on forced failure; boot ≤ 10 s | Transaction and boot tests |
| Performance | Saved change visible to visitors (SPEC success signal) | "about 3 seconds" | E2E timing on local build (indicative only; real figure needs staging) |
| Performance | Save latency added by history | **UNKNOWN** | Clarify, or accept "no visible slowdown" checked with timing logs |
| Storage | Growth of `page_versions` | **UNKNOWN** (spine: "tens of KB" per entry, revisit at the 100 KB request cap) | Size query on test data; revisit after launch |
| Maintainability | Old versions load after schema changes (AD-2) | 100% of stored formats readable | Loader tests per format |

### Summary

Ten risks score 6 (MITIGATE). Seven are data or behaviour risks at the centre of the feature (R-01 to R-08): atomic history, snapshot accuracy, retention, originals, concurrency, deleted media, shared navigation, editor parity. Two are delivery risks: regressions in existing saving (R-09) and no automated client test run (R-10). Nothing scores 9. The security, live-content and custom-page risks score low because the existing guard and GET-only design already prevent them, but they stay P0 tests: the impact of getting them wrong is high.

## Step 4 — Coverage plan

Coverage matrix, NFR evidence plan, execution strategy, estimates and quality gates are written in full to the final document (test-design-epic-page-version-history.md) in step 5, to avoid two copies drifting. Counts: 14 unit, 39 integration, 8 E2E scenarios; P0 33, P1 22, P2 6, P3 0 (corrected in step 5). Every risk R-01..R-18 has at least one row.

## Step 5 — Output

- Execution mode: sequential (epic-level, one document).
- Output: _bmad-output/test-artifacts/test-design-epic-page-version-history.md (template structure; validated against checklist.md; fixes applied: week-range timeline, priority-vs-timing note, Playwright parallel note, bug-severity exit gate, residual risk, cross-level duplication note).
- Status-file integration: N/A (no sprint-status.yaml in this project).
- No browser sessions opened; no tests written or executed.
