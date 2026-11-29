import { test as base, expect, type Page } from "@playwright/test";
import { AdminApi } from "./admin-api";
import { customPage } from "./factories";
import { HistoryPanel, LiveEditor, PageForm } from "./page-objects";

/**
 * The one place tests import `test` from. Each fixture does one job (fixture-architecture):
 * - `adminApi`: signed-in API calls for setup and checks (one per worker).
 * - `makePage` / `makePhoto`: create test data and delete it after the test, pass or fail.
 * - `visitor`: a second, signed-out browser, to see what the public sees.
 * - `history`, `liveEditor`, `pageForm`: the admin UI, driven through roles and labels.
 */
type Fixtures = {
  makePage: (overrides?: Record<string, unknown>) => ReturnType<AdminApi["create"]>;
  makePhoto: (filename: string) => ReturnType<AdminApi["uploadPng"]>;
  visitor: Page;
  history: HistoryPanel;
  liveEditor: LiveEditor;
  pageForm: PageForm;
};

export const test = base.extend<Fixtures, { adminApi: AdminApi }>({
  adminApi: [
    async ({}, provide) => {
      const api = await AdminApi.create();
      await provide(api);
      await api.dispose();
    },
    { scope: "worker" },
  ],

  makePage: async ({ adminApi }, provide) => {
    const made: string[] = [];
    await provide(async (overrides) => {
      const page = await adminApi.create(customPage(overrides));
      made.push(page.id);
      return page;
    });
    for (const id of made) await adminApi.remove(id).catch(() => undefined);
  },

  makePhoto: async ({ adminApi }, provide) => {
    const made: string[] = [];
    await provide(async (filename) => {
      const photo = await adminApi.uploadPng(filename);
      made.push(photo.id);
      return photo;
    });
    // Tests may delete their photo themselves; a photo still in use stays (the API refuses).
    for (const id of made) await adminApi.deleteMedia(id).catch(() => undefined);
  },

  visitor: async ({ browser }, provide) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    await provide(page);
    await context.close();
  },

  history: async ({ page }, provide) => provide(new HistoryPanel(page)),
  liveEditor: async ({ page }, provide) => provide(new LiveEditor(page)),
  pageForm: async ({ page }, provide) => provide(new PageForm(page)),
});

export { expect };
