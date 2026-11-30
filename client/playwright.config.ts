import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { AUTH_FILE, E2E } from "./e2e/support/env";

/**
 * End-to-end tests of the website and its admin editors (test design:
 * _bmad-output/test-artifacts/test-design-epic-page-version-history.md).
 *
 * `npm run test:e2e` starts a throwaway stack: a freshly migrated database with one test admin,
 * the API on 4100 and the website on 3100 (its own build folder), so your dev servers on 3000 /
 * 4000 and their data are never touched. Requires the test PostgreSQL (`cd server; npm run db:up`).
 */
const CI = !!process.env.CI;
const port = (url: string) => Number(new URL(url).port);

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results/artifacts",
  // The tests share one database and edit the same built-in pages, so they run one at a time.
  fullyParallel: false,
  workers: 1,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report", open: "never" }],
    ["junit", { outputFile: "test-results/junit.xml" }],
  ],
  use: {
    baseURL: E2E.baseURL,
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    trace: "retain-on-failure-and-retries",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    {
      name: "chromium",
      testMatch: /.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, storageState: AUTH_FILE },
      dependencies: ["setup"],
    },
  ],
  webServer: [
    {
      // Recreates and migrates the test database, adds the test admin, then starts the API.
      command: "npm run e2e:serve",
      cwd: "../server",
      url: `${E2E.apiURL}/api/health/live`,
      reuseExistingServer: false,
      timeout: 180_000,
      stdout: "ignore",
      stderr: "pipe",
      env: {
        NODE_ENV: "development",
        PORT: String(port(E2E.apiURL)),
        DATABASE_URL: E2E.databaseURL,
        CORS_ORIGINS: E2E.baseURL,
        PUBLIC_SITE_URL: E2E.baseURL,
        API_PUBLIC_URL: E2E.apiURL,
        MEDIA_PROVIDER: "local",
        MEDIA_LOCAL_DIR: join(tmpdir(), "mani-e2e-media"),
        MAIL_TRANSPORT: "none",
        LOG_LEVEL: "warn",
        REVALIDATE_SECRET: E2E.revalidateSecret,
        // Every test call comes from one address; burn-in (5-10 repeats) passes the normal
        // 600-per-15-minutes admin limit and would get "429 Too Many Requests".
        ADMIN_RATE_LIMIT: "100000",
        E2E_ADMIN_EMAIL: E2E.adminEmail,
        E2E_ADMIN_PASSWORD: E2E.adminPassword,
      },
    },
    {
      command: `npx next dev --port ${port(E2E.baseURL)}`,
      url: E2E.baseURL,
      reuseExistingServer: false,
      timeout: 240_000,
      stdout: "ignore",
      stderr: "pipe",
      env: {
        NEXT_DIST_DIR: ".next-e2e",
        NEXT_PUBLIC_API_URL: E2E.apiURL,
        API_INTERNAL_URL: E2E.apiURL.replace("localhost", "127.0.0.1"),
        NEXT_PUBLIC_SITE_URL: E2E.baseURL,
        REVALIDATE_SECRET: E2E.revalidateSecret,
      },
    },
  ],
});
