import { AUTH_FILE, E2E } from "../support/env";
import { expect, test } from "../support/fixtures";

/** A service's own page offers "Edit page" to an admin, like every other page. */
test("an admin edits a service from its own page", async ({ page, playwright, visitor }) => {
  const api = await playwright.request.newContext({ baseURL: E2E.apiURL, storageState: AUTH_FILE, extraHTTPHeaders: { Origin: E2E.baseURL } });
  const slug = `e2e-service-${Date.now()}`;
  const created = await api.post("/api/admin/services", {
    data: { slug, titleKa: "სატესტო სერვისი", titleEn: "Test service", summaryKa: "მოკლე აღწერა სერვისზე", summaryEn: "A short line about it", descriptionKa: "სერვისის სრული აღწერა ტესტისთვის", descriptionEn: "The full description for the test", visible: true },
  });
  expect(created.ok()).toBe(true);
  const { id } = (await created.json()) as { id: string };
  try {
    // Visitors see neither the button nor the old link above the title.
    await visitor.goto(`/services/${slug}`);
    await expect(visitor.getByRole("heading", { level: 1, name: "Test service" })).toBeVisible();
    await expect(visitor.locator("article").getByRole("link", { name: "All services" })).toHaveCount(0);
    await expect(visitor.getByRole("button", { name: "Edit page" })).toHaveCount(0);

    await page.goto(`/services/${slug}`);
    await page.getByRole("button", { name: "Edit page" }).click();
    const bar = page.getByRole("toolbar", { name: "Page editing" });
    // The page's own texts are fields.
    const line = page.getByRole("article").getByRole("textbox", { name: "Short text (English)" }).first();
    await line.fill("A better line about it");
    await bar.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Page saved")).toBeVisible();
    // The photo, address and visibility stay in the service's form.
    await bar.getByRole("button", { name: "Photo and settings" }).click();
    const dialog = page.getByRole("dialog", { name: "Edit service" });
    const title = dialog.getByRole("textbox", { name: "Title · English", exact: true });
    await expect(title).toHaveValue("Test service");
    await page.screenshot({ path: test.info().outputPath("editor.png") });
    await title.fill("Renamed service");
    await dialog.getByRole("textbox", { name: "Web address" }).fill(`${slug}-new`);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Service saved")).toBeVisible();
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await bar.getByRole("button", { name: "Close editor" }).click();

    // The page follows the service to its new address and shows the saved text.
    await expect(page).toHaveURL(new RegExp(`/services/${slug}-new$`));
    await expect(page.getByRole("heading", { level: 1, name: "Renamed service" })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("page.png") });

    // Same address: the page refreshes in place.
    await page.getByRole("button", { name: "Edit page" }).click();
    await bar.getByRole("button", { name: "Photo and settings" }).click();
    await title.fill("Renamed again");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Service saved").last()).toBeVisible();
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await bar.getByRole("button", { name: "Close editor" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Renamed again" })).toBeVisible();
  } finally {
    await api.delete(`/api/admin/services/${id}`);
    await api.dispose();
  }
});
