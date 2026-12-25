import { expect, test as setup } from "@playwright/test";
import { AUTH_FILE, E2E } from "./support/env";

/**
 * Signs the test admin in through the real form once per run and saves the browser state
 * (session cookie, and the sign-in hint that makes public pages offer "Edit page").
 */
setup("sign in as the test admin", async ({ page }) => {
  await page.goto("/en/admin/login");
  // What is typed before the page is interactive is lost, so fill in and send until it goes through.
  await expect(async () => {
    await page.getByLabel("Email").fill(E2E.adminEmail);
    await page.getByLabel("Password").fill(E2E.adminPassword);
    await expect(page.getByLabel("Email")).toHaveValue(E2E.adminEmail);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL((url) => !url.pathname.includes("/login"), { timeout: 25000 });
  }).toPass({ timeout: 40_000 });
  await expect(page.getByRole("link", { name: /Pages/ }).first()).toBeVisible();
  await page.context().storageState({ path: AUTH_FILE });
});
