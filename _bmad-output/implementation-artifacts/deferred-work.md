- source_spec: none
  summary: Reset built-in pages to their original launch version (CAP-6) - originals data file, guard tests, GET /api/admin/pages/:id/original, restoredFrom "original", Reset option in both editors (plan T5 and the original parts of T4, T7-T9).
  evidence: User chose on 2026-11-29 to build in two rounds, version history first; Reset to original is independently shippable on top of the history loader.
- source_spec: `_bmad-output/implementation-artifacts/spec-page-version-history.md`
  summary: Add Playwright to client/ with the E2E journeys E-01 to E-08 and a client-ci.yml job (lint, npm test, Playwright), required before merging the page-history branch.
  evidence: User chose on 2026-11-29 to keep round 1 to the feature itself and do the test infrastructure as its own step before merge (test design R-10, TC-5).
