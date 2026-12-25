import { AUTH_FILE, E2E } from "../support/env";
import { expect, test } from "../support/fixtures";
import { marker } from "../support/factories";

/** Someone who edits the website only: no admin panel, just the "Edit page" button. */
test("an Owner makes a website-only role; its person edits pages and never sees the admin panel", async ({ page, playwright, visitor, makePage }) => {
  const api = await playwright.request.newContext({ baseURL: E2E.apiURL, storageState: AUTH_FILE, extraHTTPHeaders: { Origin: E2E.baseURL } });
  const name = marker("web");
  const made = await makePage();
  await page.goto("/admin/users");
  await page.getByRole("tab", { name: /Roles/ }).or(page.getByRole("button", { name: /^Roles/ })).first().click();
  await page.getByRole("button", { name: /New role|Create your first role/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "New role" });
  await dialog.getByLabel(/^Role name/).fill(name);
  await dialog.getByRole("radio", { name: /Only on the website/ }).check();
  await expect(dialog.getByText("What this role may do")).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("role.png") });
  await dialog.getByRole("button", { name: "Create role" }).click();
  await expect(page.getByRole("article").filter({ hasText: name })).toContainText("No admin panel");

  const roles = (await (await api.get("/api/admin/access/roles")).json()) as { items: { id: string; name: string }[] };
  const role = roles.items.find((r) => r.name === name)!;
  const email = `web-${Date.now()}@example.test`;
  const invite = (await (await api.post("/api/admin/access/invites", { data: { email, roleId: role.id } })).json()) as { link: string };
  await visitor.goto(invite.link);
  await visitor.getByLabel(/name/i).first().fill("Web Editor");
  await visitor.getByLabel(/^(New )?password/i).first().fill("Batumi-boulevard-2026");
  await visitor.getByLabel(/again|repeat|confirm/i).fill("Batumi-boulevard-2026");
  await visitor.getByRole("button", { name: /Create|Join|Accept/ }).click();
  await expect(visitor.getByRole("button", { name: "Edit page" })).toBeVisible();
  await expect(visitor).not.toHaveURL(/admin/);
  await visitor.screenshot({ path: test.info().outputPath("signed-in.png") });

  // The admin panel sends them back to the website.
  await visitor.goto("/admin/pages");
  await expect(visitor).not.toHaveURL(/admin/);

  await visitor.goto(`/en/${made.slug}`);
  await visitor.getByRole("button", { name: "Edit page" }).click();
  const toolbar = visitor.getByRole("toolbar", { name: "Page editing" });
  await expect(toolbar.getByRole("link", { name: "Open in admin editor" })).toHaveCount(0);
  await visitor.getByRole("textbox", { name: "Heading (English)" }).fill("Edited without the panel");
  await toolbar.getByRole("button", { name: "Save", exact: true }).click();
  await expect(toolbar.getByText("Unsaved changes")).toBeHidden();
  await toolbar.getByRole("button", { name: "Close editor" }).click();
  await expect(visitor.getByRole("heading", { name: "Edited without the panel" })).toBeVisible();
  await visitor.getByRole("button", { name: "Sign out" }).click();
  await expect(visitor).toHaveURL(/\/admin\/login/);
  await api.dispose();
});
