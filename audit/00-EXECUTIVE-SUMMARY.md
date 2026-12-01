# Executive summary

Audit date: 2026-12-01. Branch audited: `staging` at commit `ac9e5e2`. No source file was changed.

## Verdict: NO-GO today

The code is in good shape. The project is not ready to go live, for reasons that are mostly outside the code:

1. **Placeholder company facts are built into the database setup** and would be public on day one (PR-01, P0).
2. **Nothing has ever been deployed.** The production branch `main` holds only `client/`; the API, the Render files and the pipelines exist only on `staging` (103 commits ahead). Several things can only be confirmed on a real deployment and have not been (PR-04, SEC-01, REL-01).
3. **Seven high-severity items are open** (list below).

The realistic path is: fix the short list in `07-REMEDIATION-PLAN.md` → deploy staging → do the staging measurements → **CONDITIONAL GO**. Nothing found needs a redesign.

## What was done

- Read the whole repository (four specialist reviewers in parallel, one each for API security, API performance and data, the website, and deployment/operations). I then re-checked their claims against the source and reproduced the testable ones on a throwaway copy of the API.
- Ran: type checks, lint, both builds, all unit and integration tests, the browser tests, the translations check, and the dependency scan on both apps. Results are in `06-TEST-RESULTS.md`.

## Confirmed issues by severity

| Severity | Count | IDs |
|---|---|---|
| P0 critical | 1 | PR-01 |
| P1 high | 7 | SEC-01, REL-01, PR-02, PR-03, PR-04, PR-05, PR-06 |
| P2 medium | 18 | SEC-02, SEC-03, SEC-04, REL-02, REL-03, REL-04, PERF-01, PERF-02, PR-07, PR-08, PR-09, PR-10, PR-11, PR-12, TEST-01, TEST-02, TEST-03, TEST-04 |
| P3 low | 22 | SEC-05 to SEC-10, REL-05 to REL-10, PERF-03 to PERF-06, PR-13, PR-14, CQ-01 to CQ-04 |

## Production blockers

| ID | Blocker | Where it is written up |
|---|---|---|
| PR-01 | Placeholder figures, phone number and opening hours ship through migrations | `04-PRODUCTION-READINESS.md` |
| PR-02 | Deploys are not held back by failing checks | `04` |
| PR-03 | Photo upload to Cloudflare has never run against the real service and has no test | `04` |
| PR-04 | No monitoring or alerting of any kind | `04` |
| PR-05 | No privacy page, although the site stores personal data | `04` |
| PR-06 | Production has never been deployed; `main` has no API | `04` |
| SEC-01 | The proxy setting that every rate limit depends on has not been measured | `02-SECURITY-AUDIT.md` |
| REL-01 | When the API is down, the five main pages show an error page | `03-PERFORMANCE-AUDIT.md` |

## Assessment by area

Scoring rule used, so the numbers can be checked: start at 100 and subtract for each open, confirmed finding in that area: P0 −25, P1 −10, P2 −4, P3 −1. A score says how many known problems are open; it does not measure things that could not be tested.

| Area | Score | Basis |
|---|---|---|
| Security | **72** | 1×P1, 3×P2, 6×P3. The core is sound: Argon2id passwords, hashed session tokens, strict cookie, origin check, strict input validation, no raw SQL from input. Checked live: foreign origins refused, admin routes answer 401, same answer for known and unknown emails. |
| Performance | **Insufficiently assessed** | Local numbers are good (public reads 1–4 ms each, see `03`). But the question that decides real speed — whether Vercel keeps cached page data between requests — can only be answered on staging. No production or staging measurement exists. |
| Reliability | **72** | 1×P1, 3×P2, 6×P3. Contact-form messages are stored safely and emailed with retries. The weak points are what the website does when the API is unreachable, and silent email loss when mail is switched off. |
| Maintainability | **96** | 4×P3. Strict TypeScript on both sides, zero `any`, zero `@ts-ignore`, lint clean, consistent structure. Some duplication and a few very large files. |
| Testing | **84** | 4×P2. 606 API tests and 59 website unit tests exist and pass, plus 12 browser tests. Gaps: browser tests cover one feature only; the dependency check in the API pipeline fails today; the full API suite did not finish cleanly on this machine in 3 of 3 runs. |
| Production readiness | **0** | 1×P0, 5×P1, 6×P2, 2×P3 (the sum goes below zero; the scale stops at 0). Low because nothing is deployed, measured, monitored or backed up yet, not because the code is poor. |

## What could not be verified (audit limits)

- **Anything on Render, Vercel, Cloudflare, Google or GitHub settings.** No deployment exists and I had no dashboard access. This covers: backups, branch protection, real proxy chain, real cache behaviour, real email delivery, photo upload, response headers as served.
- **The latest pipeline results on GitHub.** The `gh` tool is not installed here, so I could not read them. Local runs stand in for them.
- **Cause of the test-run crash (TEST-02).** The symptom is confirmed; the cause is not. This machine runs Node 24.15.0, below the project's required 24.19+.
- **Speed under real load.** Timings were taken on a 32-core development machine against a nearly empty test database. They show there is no slow code path; they say nothing about a 0.5-CPU server.
- **Legal sufficiency** of the consent and privacy setup. I report what the code does; whether that meets Georgian or EU law needs a lawyer.
- **The website's Lighthouse scores.** Not run; the earlier report `docs/PERFORMANCE_AUDIT_2026-11-26.md` predates a change in how pages are rendered.

## Files in this folder

| File | Content |
|---|---|
| `01-ARCHITECTURE-OVERVIEW.md` | How the system is built, from the code |
| `02-SECURITY-AUDIT.md` | Security findings and what was found sound |
| `03-PERFORMANCE-AUDIT.md` | Speed, caching, data growth; local measurements |
| `04-PRODUCTION-READINESS.md` | Deployment, operations, privacy, launch content |
| `05-CODE-QUALITY-AUDIT.md` | Structure, duplication, unused parts |
| `06-TEST-RESULTS.md` | Every command run and its real result |
| `07-REMEDIATION-PLAN.md` | What to fix, in what order |
| `08-PRODUCTION-CHECKLIST.md` | Tick-list for go-live |

No fix has been made. I am waiting for your approval before changing anything.
