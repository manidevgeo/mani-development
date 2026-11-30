// Where the end-to-end test stack runs (test design TC-5). Everything here is a separate,
// throwaway copy: its own database, API and website, so a run never touches the dev data on
// ports 3000 / 4000. Override any value with the environment variable of the same name.

const env = (name: string, fallback: string) => process.env[name] || fallback;

export const E2E = {
  /** The website under test (a separate `next dev` with its own build folder). */
  baseURL: env("E2E_BASE_URL", "http://localhost:3100"),
  /** The API the website and the tests talk to. */
  apiURL: env("E2E_API_URL", "http://localhost:4100"),
  /** Recreated from scratch at every run; the name must end in "_test" (server/scripts/e2e-setup.ts). */
  databaseURL: env("E2E_DATABASE_URL", "postgresql://postgres:postgres@localhost:5434/mani_e2e_test"),
  /** Test-only account in the throwaway database above; never a real admin. */
  adminEmail: env("E2E_ADMIN_EMAIL", "e2e-admin@example.test"),
  adminPassword: env("E2E_ADMIN_PASSWORD", "Kutaisi-e2e-rooftops-2026"),
  /** Shared by the test API and the test website so saves refresh the site at once. Test-only. */
  revalidateSecret: env("E2E_REVALIDATE_SECRET", "e2e-only-revalidate-secret-0123456789abcdef"),
} as const;

/** The signed-in admin's browser state, written by auth.setup.ts and reused by every test. */
export const AUTH_FILE = "e2e/.auth/admin.json";
