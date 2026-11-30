# CI secrets checklist

`client-ci.yml` and `server-ci.yml` need **no repository secrets**:

| Value | Where it comes from | Why it is not a secret |
| --- | --- | --- |
| PostgreSQL user and password (`postgres` / `postgres`) | The job's service container | The database exists only for the length of the job |
| End-to-end admin account and refresh secret | Defaults in `client/e2e/support/env.ts` | Created in a throwaway `*_test` database that is dropped at every run |
| `GITHUB_TOKEN` | Provided by GitHub | Used only to check out the code; `permissions: contents: read` |

If a secret is ever added (for example a Slack webhook for failure messages):

- [ ] Store it under repository **Settings → Secrets and variables → Actions**, never in a file.
- [ ] Read it in the workflow as `${{ secrets.NAME }}`, passed through `env:` into scripts.
- [ ] Check that no job prints it or writes it into an uploaded artifact.
- [ ] Note it in this file: name, what uses it, who can rotate it.

The real production secrets (Cloudflare, SMTP, `REVALIDATE_SECRET`, `TURNSTILE_SECRET_KEY`) belong to Render and Vercel, not to CI. See `server/docs/RUNBOOK.md`.
