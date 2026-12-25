import type { Page } from "@playwright/test";
import { AUTH_FILE, E2E } from "../support/env";
import { expect, test } from "../support/fixtures";

/** The company's other places: added in the admin panel only, each with the logo marker on the map. */
test.describe("locations", () => {
  test.afterEach(async ({ playwright }) => {
    const api = await playwright.request.newContext({ baseURL: E2E.apiURL, storageState: AUTH_FILE, extraHTTPHeaders: { Origin: E2E.baseURL } });
    const saved = (await (await api.get("/api/admin/settings")).json()) as Record<string, unknown>;
    const settings = Object.fromEntries(Object.entries(saved).filter(([key]) => !["defaultOgImage", "logoOnLight", "logoOnDark", "updatedAt"].includes(key)));
    await api.put("/api/admin/settings", { data: { ...settings, latitude: null, longitude: null, locations: [] } });
    await api.dispose();
  });
  const map = (page: Page) => page.getByRole("main").locator("figure").filter({ has: page.locator("iframe") });

  test("two places added in Settings stand on the map, and one is chosen by its name", async ({ page, visitor }) => {
    await page.goto("/admin/settings");
    await page.getByLabel(/^Latitude/).fill("41.7151");
    await page.getByLabel(/^Longitude/).fill("44.7471");
    for (const [i, [ka, en, point]] of [["ბათუმი", "Batumi", "41.6168, 41.6367"], ["ქუთაისი", "Kutaisi", "42.2662, 42.7180"]].entries()) {
      await page.getByRole("button", { name: "Add a location" }).click();
      const place = page.getByRole("group", { name: `Location ${i + 1}` });
      await place.getByLabel("Point on the map").fill(point!);
      await place.getByLabel("Location name · English", { exact: true }).fill(en!);
      await place.getByLabel("Location address · Georgian", { exact: true }).fill(`${en} street 1`);
      await place.getByLabel("Location name · Georgian", { exact: true }).fill(ka!);
    }
    await page.screenshot({ path: test.info().outputPath("settings.png"), fullPage: true });
    await page.getByRole("button", { name: /^Save/ }).first().click();
    await expect(page.getByText("Settings saved")).toBeVisible();

    await visitor.goto("/en/contact");
    const markers = map(visitor).getByRole("link", { name: /^(Main office|Batumi|Kutaisi)/ });
    await markers.first().scrollIntoViewIfNeeded();
    await expect(markers).toHaveCount(3);
    await expect(visitor.frameLocator("main iframe").getByText(/Georgia|საქართველო/).or(visitor.frameLocator("main iframe").locator("canvas, img")).first()).toBeAttached();
    // Every marker says its full address when the cursor is on it.
    const labels = map(visitor).locator("[data-marker-label]");
    await expect(labels).toHaveCount(3);
    for (const label of await labels.all()) {
      await expect(label).toBeHidden();
      // Its lower part, which no other marker's head covers.
      await label.locator("xpath=..").hover({ position: { x: 44, y: 100 } });
      await expect(label).toBeVisible();
    }
    for (const [name, query] of [["Batumi", "41.6168%2C41.6367"], ["Kutaisi", "42.2662%2C42.718"]] as const) {
      const marker = markers.filter({ hasText: `${name} street 1` });
      await expect(marker).toHaveAttribute("href", new RegExp(`query=${query}$`));
      await expect(marker).toHaveAttribute("target", "_blank");
    }
    await visitor.screenshot({ path: test.info().outputPath("map.png") });
    await map(visitor).getByRole("group", { name: "Our locations" }).getByRole("button", { name: "Batumi" }).click();
    await expect(map(visitor).locator("iframe")).toHaveAttribute("src", /ll=41\.6168,41\.6367&z=16/);
    await expect(map(visitor).getByRole("link", { name: /Google Maps/ })).toHaveAttribute("href", /41\.6168/);
    await visitor.setViewportSize({ width: 390, height: 800 });
    expect(await visitor.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await visitor.screenshot({ path: test.info().outputPath("phone.png") });
  });

  test("a place needs its point, and the form says when the main office has none", async ({ page }) => {
    await page.goto("/admin/settings");
    await page.getByRole("button", { name: "Add a location" }).click();
    const note = page.getByRole("note").filter({ hasText: "The main office has no point yet" });
    await expect(note).toBeVisible();
    const place = page.getByRole("group", { name: "Location 1" });
    await place.getByLabel("Location address · Georgian", { exact: true }).fill("რუსთაველის 1");
    await place.getByLabel("Location name · Georgian", { exact: true }).fill("ბათუმი");
    await page.getByRole("button", { name: /^Save/ }).first().click();
    await expect(page.getByText("The point on the map is required: the marker stands on it.")).toBeVisible();
    // Both numbers at once, as Google Maps copies them.
    await page.getByLabel(/^Latitude/).fill("41.7151, 44.7471");
    await expect(page.getByLabel(/^Latitude/)).toHaveValue("41.7151");
    await expect(page.getByLabel(/^Longitude/)).toHaveValue("44.7471");
    await expect(note).toHaveCount(0);
  });

  test("the edit page renames a place, but can't add one", async ({ page, playwright, liveEditor, visitor }) => {
    const api = await playwright.request.newContext({ baseURL: E2E.apiURL, storageState: AUTH_FILE, extraHTTPHeaders: { Origin: E2E.baseURL } });
    const saved = (await (await api.get("/api/admin/settings")).json()) as Record<string, unknown>;
    const settings = Object.fromEntries(Object.entries(saved).filter(([key]) => !["defaultOgImage", "logoOnLight", "logoOnDark", "updatedAt"].includes(key)));
    const place = { id: "01a23bba-0000-7000-8000-00000000000a", nameKa: "ბათუმი", nameEn: null, nameRu: null, addressKa: "", addressEn: null, addressRu: null, mapUrl: "", latitude: 41.6168, longitude: 41.6367 };
    expect((await api.put("/api/admin/settings", { data: { ...settings, latitude: 41.7151, longitude: 44.7471, locations: [place] } })).ok()).toBe(true);
    await api.dispose();
    await liveEditor.open("/en/contact");
    await expect(liveEditor.toolbar.getByRole("button", { name: "Save" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^(Locations|Add a location)$/ })).toHaveCount(0);
    await page.getByRole("textbox", { name: "Location name (English)" }).fill("Batumi branch");
    await liveEditor.save();
    await visitor.goto("/en/contact");
    await expect(map(visitor).getByRole("group", { name: "Our locations" }).getByRole("button", { name: "Batumi branch" })).toBeVisible();
  });
});
