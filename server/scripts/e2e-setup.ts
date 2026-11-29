/**
 * Prepares the database the website's Playwright tests run against (client/e2e, test design TC-5):
 * drops and recreates it, applies every migration (as production does), and creates the one test
 * admin. Run by the test API's start command (`npm run e2e:serve`), so each Playwright run starts
 * from a freshly migrated database whose built-in pages are their original launch versions.
 *
 * Needs DATABASE_URL (its database name must end in "_test"), E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD.
 */
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { createDatabase } from "../src/lib/db.js";
import { createAdminAccount } from "../src/modules/auth/admin-accounts.js";

const SERVER_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set.`);
  return value;
}

async function recreate(url: URL, name: string) {
  const maintenance = new URL(url);
  maintenance.pathname = "/postgres";
  const client = new pg.Client({ connectionString: maintenance.toString() });
  await client.connect();
  try {
    await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await client.query(`CREATE DATABASE "${name}"`);
  } finally {
    await client.end();
  }
}

function migrate(url: string) {
  const require = createRequire(import.meta.url);
  const cli = join(dirname(require.resolve("prisma/package.json")), "build", "index.js");
  const result = spawnSync(process.execPath, [cli, "migrate", "deploy"], {
    cwd: SERVER_DIR,
    env: { ...process.env, DATABASE_URL: url },
    encoding: "utf8",
  });
  if (result.status !== 0) throw new Error(`prisma migrate deploy failed:\n${result.stdout}\n${result.stderr}`);
}

async function main() {
  const databaseUrl = required("DATABASE_URL");
  const url = new URL(databaseUrl);
  const name = decodeURIComponent(url.pathname.slice(1));
  // Same guard as the integration tests: this drops the database, so never a real one.
  if (!/^[a-z0-9_]+_test$/.test(name)) throw new Error(`Refusing to reset "${name}": the name must end in "_test".`);

  await recreate(url, name);
  migrate(databaseUrl);
  const db = createDatabase(databaseUrl);
  try {
    await createAdminAccount(db.prisma, { email: required("E2E_ADMIN_EMAIL"), name: "E2E Admin", password: required("E2E_ADMIN_PASSWORD") });
  } finally {
    await db.disconnect();
  }
  console.log(`e2e database ${name} ready`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
