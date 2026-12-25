import type { Locator, Page } from "@playwright/test";
import { pageBody } from "../support/admin-api";
import { AUTH_FILE, E2E } from "../support/env";
import { expect, test } from "../support/fixtures";

/** Cards change places in the edit page: a step with the arrows, or anywhere by dragging the handle. */
const bar = (page: Page) => page.getByRole("toolbar", { name: /^(Text style and colors|Container)$/ });
const card = (title: string) => ({ titleKa: title, titleEn: title, textKa: "ტექსტი", textEn: "text", mediaId: null });
const middle = async (at: Locator) => {
  const r = (await at.boundingBox())!;
  return [r.x + r.width / 2, r.y + r.height / 2] as const;
};
async function dragTo(page: Page, target: Locator) {
  await page.mouse.move(...(await middle(bar(page).locator("[data-ed-card-grip]"))));
  await page.mouse.down();
  await page.mouse.move(700, 450, { steps: 4 });
  await page.mouse.move(...(await middle(target)), { steps: 4 });
  await page.screenshot({ path: test.info().outputPath("dragging.png") });
  await page.mouse.up();
}

test.describe("the order of cards", () => {
  test("a section's cards: arrows and dragging, and a card's look goes with it", async ({ page, makePage, liveEditor, visitor }) => {
    const made = await makePage({ blocks: [{ type: "cards", titleKa: "ბარათები", titleEn: "Our cards", items: ["One", "Two", "Three", "Four"].map(card) }] });
    await liveEditor.open(`/en/${made.slug}`);
    const titles = page.getByRole("textbox", { name: "Card title (English)" });
    await titles.first().click();
    await expect(bar(page).getByText("1 / 4")).toBeVisible();
    await expect(bar(page).getByRole("button", { name: "Move the card earlier" })).toBeDisabled();
    await bar(page).getByRole("button", { name: "Background: Card", exact: true }).click();
    await bar(page).locator("input[type=color]").fill("#112233");
    await bar(page).getByRole("button", { name: "Move the card later" }).click();
    await expect(titles).toHaveText(["Two", "One", "Three", "Four"]);
    // The bar went along: the next step moves the same card.
    await expect(bar(page).getByText("2 / 4")).toBeVisible();
    await bar(page).getByRole("button", { name: "Background: Card", exact: true }).click();
    await dragTo(page, page.locator("li.glass").nth(3));
    await expect(titles).toHaveText(["Two", "Three", "Four", "One"]);
    await liveEditor.save();

    await visitor.goto(`/en/${made.slug}`);
    await expect(visitor.getByRole("heading", { level: 3 })).toHaveText(["Two", "Three", "Four", "One"]);
    await expect(visitor.locator("li.glass").nth(3)).toHaveCSS("background-color", "rgb(17, 34, 51)");
    await expect(visitor.locator("li.glass").nth(0)).not.toHaveCSS("background-color", "rgb(17, 34, 51)");
  });

  test("the contact cards", async ({ page, adminApi, liveEditor, visitor }) => {
    const contact = await adminApi.builtIn("contact");
    try {
      await liveEditor.open("/en/contact");
      await page.getByRole("textbox", { name: "Card title (English)" }).first().click();
      await bar(page).getByRole("button", { name: "Move the card later" }).click();
      await liveEditor.save();
      await visitor.goto("/en/contact");
      await expect(visitor.getByRole("main").getByRole("heading", { level: 2 }).filter({ hasText: /^(Phone|Email|Studio)$/ })).toHaveText(["Email", "Phone", "Studio"]);
    } finally {
      await adminApi.save(contact.id, pageBody(contact));
    }
  });

  test("the services: moved on Home, the same on the Services page", async ({ page, playwright, liveEditor, visitor }) => {
    const api = await playwright.request.newContext({ baseURL: E2E.apiURL, storageState: AUTH_FILE, extraHTTPHeaders: { Origin: E2E.baseURL } });
    const { items } = (await (await api.get("/api/admin/services")).json()) as { items: { id: string; titleKa: string; titleEn: string | null; visible: boolean }[] };
    // From the API: the website may still show a service that another test has just deleted.
    const [first = "", second = "", ...rest] = items.filter((s) => s.visible).map((s) => s.titleEn ?? s.titleKa);
    try {
      const names = (at: Page) => at.getByRole("main").locator('a[href*="/services/"] h3');
      await liveEditor.open("/en");
      const cards = page.getByRole("main").locator('[data-ed-box^="service."][data-ed-box$=".card"]');
      await cards.first().scrollIntoViewIfNeeded();
      await cards.first().getByRole("textbox", { name: "Title (English)" }).click();
      await dragTo(page, cards.nth(1));
      await expect(cards.first()).toContainText(second);
      await page.screenshot({ path: test.info().outputPath("home.png") });
      await liveEditor.save();
      await visitor.goto("/en");
      await expect(names(visitor)).toHaveText([second, first, ...rest]);
      await visitor.goto("/en/services");
      await expect(visitor.getByRole("main").getByRole("heading", { level: 2 }).first()).toHaveText(second);
    } finally {
      await api.put("/api/admin/services/order", { data: { ids: items.map((s) => s.id) } });
      await api.dispose();
    }
  });
});
