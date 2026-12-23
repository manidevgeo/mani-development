import { expect, test } from "../support/fixtures";

/** The website has no Projects page any more: not at its address, in the menus, nor in the admin. */
test("the Projects page is gone from the website and the admin", async ({ page, visitor }) => {
  for (const path of ["/projects", "/ka/projects", "/en/projects/vake-terraces"]) expect((await visitor.goto(path))?.status(), path).toBe(404);
  await expect(visitor.getByRole("heading", { name: "Page not found" })).toBeVisible();

  await visitor.goto("/en");
  await expect(visitor.locator('a[href*="/projects"]')).toHaveCount(0);

  await page.goto("/admin/pages");
  await expect(page.locator("main").getByText("/contact").first()).toBeVisible();
  await expect(page.locator('a[href*="/projects"]')).toHaveCount(0);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.locator('a[href*="/projects"]')).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("dashboard.png"), fullPage: true });
});
