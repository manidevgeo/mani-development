import type { Page } from "@playwright/test";
import { AUTH_FILE, E2E } from "../support/env";
import { heading } from "../support/factories";
import { expect, test } from "../support/fixtures";

/** Everything a visitor sees is edited on the page itself: texts, their look, and the backgrounds behind them. */
const bar = (page: Page) => page.getByRole("toolbar", { name: /^(Text style and colors|Container)$/ });
const card = (title: string) => ({ titleKa: title, titleEn: title, textKa: "ტექსტი", textEn: "text", mediaId: null });

test.describe("visual editing", () => {
  test("a text's color and size, and the backgrounds of its card, section and page", async ({ page, makePage, liveEditor, visitor }) => {
    const made = await makePage({ blocks: [{ type: "cards", titleKa: "ბარათები", titleEn: "Our cards", items: [card("First"), card("Second")] }] });
    await liveEditor.open(`/en/${made.slug}`);
    await page.getByRole("textbox", { name: "Card title (English)" }).nth(1).click();
    await bar(page).getByRole("button", { name: "Text color" }).click();
    await bar(page).locator("input[type=color]").fill("#ff0000");
    for (let i = 0; i < 5; i++) await bar(page).getByRole("button", { name: "Larger text" }).click();
    for (const [name, color] of [["Card", "#112233"], ["Section", "#445566"], ["Page", "#ddeeff"]] as const) {
      await bar(page).getByRole("button", { name: `Background: ${name}`, exact: true }).click();
      await bar(page).locator("input[type=color]").fill(color);
    }
    await page.screenshot({ path: test.info().outputPath("bar.png") });
    await liveEditor.save();

    await visitor.goto(`/en/${made.slug}`);
    const text = visitor.getByText("Second", { exact: true });
    await expect(text).toHaveCSS("color", "rgb(255, 0, 0)");
    const sizes = await visitor.getByRole("heading", { level: 3 }).evaluateAll((els) => els.map((el) => parseFloat(getComputedStyle(el.querySelector("span") ?? el).fontSize)));
    expect(sizes[1]).toBeCloseTo(sizes[0]! * 1.5, 0);
    await expect(visitor.locator("li.glass").nth(1)).toHaveCSS("background-color", "rgb(17, 34, 51)");
    await expect(visitor.locator("li.glass").nth(0)).not.toHaveCSS("background-color", "rgb(17, 34, 51)");
    await expect(visitor.locator("section").filter({ has: visitor.locator("li.glass") })).toHaveCSS("background-color", "rgb(68, 85, 102)");
    await visitor.screenshot({ path: test.info().outputPath("site.png"), fullPage: true });
  });

  test("on the page only photos and text containers are added; the admin form does that, and styles single texts too", async ({ page, makePage, liveEditor, pageForm, visitor }) => {
    const made = await makePage({ blocks: [{ type: "cards", titleKa: "ბარათები", titleEn: "Our cards", items: [card("First"), card("Second")] }] });
    await liveEditor.open(`/en/${made.slug}`);
    await page.getByRole("button", { name: "Style and settings for section 1" }).click();
    await expect(page.getByRole("complementary", { name: "Section settings" })).toBeVisible();
    await expect(page.getByRole("main").getByRole("button", { name: /^(Add|Remove|Delete|Duplicate) /i }).filter({ hasNotText: "photo" })).toHaveCount(0);

    await pageForm.open(made.id);
    await page.getByText(/Single texts and cards/).first().click();
    await page.getByLabel("Text or card to style").first().selectOption({ label: "“First”" });
    await page.getByLabel("Boldness").selectOption({ label: "Normal" });
    await page.getByRole("button", { name: "Move card 1 later" }).click();
    await pageForm.save();
    await visitor.goto(`/en/${made.slug}`);
    // The look moved with its card.
    await expect(visitor.getByText("First", { exact: true })).toHaveCSS("font-weight", "400");
    await expect(visitor.getByRole("heading", { level: 3 })).toHaveText(["Second", "First"]);
    await expect(visitor.getByText("Second", { exact: true })).toHaveCSS("font-weight", "700");
  });

  test("home: a service's card, a menu label and the footer are edited where they stand", async ({ page, playwright, liveEditor, visitor }) => {
    const api = await playwright.request.newContext({ baseURL: E2E.apiURL, storageState: AUTH_FILE, extraHTTPHeaders: { Origin: E2E.baseURL } });
    const stamp = Date.now().toString().slice(-6);
    const made = (await (
      await api.post("/api/admin/services", {
        data: { slug: `e2e-visual-${stamp}`, titleKa: "ვიზუალური", titleEn: `Visual ${stamp}`, summaryKa: "მოკლე აღწერა სერვისზე", summaryEn: "A short line about it", descriptionKa: "სერვისის სრული აღწერა ტესტისთვის", visible: true },
      })
    ).json()) as { id: string };
    try {
      await liveEditor.open("/en");
      await page.screenshot({ path: test.info().outputPath("home.png"), fullPage: true });
      // The real card, not a note standing in for it.
      const title = page.getByRole("main").getByRole("textbox", { name: "Title (English)" }).filter({ hasText: `Visual ${stamp}` }).first();
      await title.click();
      await title.fill(`Changed ${stamp}`);
      await bar(page).getByRole("button", { name: "Background: Card", exact: true }).click();
      await bar(page).locator("input[type=color]").fill("#203040");
      // Clicking a link's text writes in it and never leaves the page.
      const menu = page.getByRole("banner").getByRole("textbox", { name: "Website text (English)" }).filter({ visible: true }).first();
      await menu.click();
      await menu.fill("Start");
      const footer = page.getByRole("contentinfo").getByRole("textbox").first();
      await footer.click();
      await page.keyboard.press("End");
      await page.keyboard.type(" Yes.");
      await bar(page).getByRole("button", { name: "Background: Footer", exact: true }).click();
      await bar(page).locator("input[type=color]").fill("#0a141e");
      await page.screenshot({ path: test.info().outputPath("footer.png") });
      await liveEditor.save();

      await visitor.goto("/en");
      const link = visitor.getByRole("main").getByRole("link", { name: new RegExp(`Changed ${stamp}`) });
      await expect(link).toHaveCSS("background-color", "rgb(32, 48, 64)");
      await expect(visitor.getByRole("banner").getByRole("link", { name: "Start", exact: true }).first()).toBeVisible();
      await expect(visitor.getByRole("contentinfo")).toHaveCSS("background-color", "rgb(10, 20, 30)");
      await expect(visitor.getByRole("contentinfo")).toContainText("Yes.");
      // The other languages keep their own words.
      await visitor.goto("/ka");
      await expect(visitor.getByRole("banner").getByRole("link", { name: "Start", exact: true })).toHaveCount(0);
      await expect(visitor.getByRole("main").getByText("ვიზუალური").first()).toBeVisible();
    } finally {
      const look = (await (await api.get("/api/admin/site-look")).json()) as { texts: { en: Record<string, string> }; styles: Record<string, unknown> };
      const none = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, null]));
      await api.patch("/api/admin/site-look", { data: { texts: { en: none(Object.keys(look.texts.en)) }, styles: none(Object.keys(look.styles)) } });
      await api.delete(`/api/admin/services/${made.id}`);
      await api.dispose();
    }
  });

  test("a service's page takes a background of its own", async ({ page, playwright, liveEditor, visitor }) => {
    await liveEditor.open("/en/services/consultation");
    await page.getByRole("article").getByRole("textbox", { name: "Title (English)" }).first().click();
    await bar(page).getByRole("button", { name: "Background: Page", exact: true }).click();
    await bar(page).locator("input[type=color]").fill("#c0d0e0");
    await liveEditor.save();
    try {
      await visitor.goto("/en/services/consultation");
      await expect(visitor.locator("main div").filter({ has: visitor.getByRole("article") }).first()).toHaveCSS("background-color", "rgb(192, 208, 224)");
      await visitor.goto("/en/services/permits");
      await expect(visitor.locator("main div").filter({ has: visitor.getByRole("article") }).first()).not.toHaveCSS("background-color", "rgb(192, 208, 224)");
    } finally {
      const api = await playwright.request.newContext({ baseURL: E2E.apiURL, storageState: AUTH_FILE, extraHTTPHeaders: { Origin: E2E.baseURL } });
      const look = (await (await api.get("/api/admin/site-look")).json()) as { styles: Record<string, unknown> };
      await api.patch("/api/admin/site-look", { data: { styles: Object.fromEntries(Object.keys(look.styles).map((k) => [k, null])) } });
      await api.dispose();
    }
  });

  test("a button's label takes spaces, and pressing Escape closes the bar", async ({ page, makePage, liveEditor }) => {
    const made = await makePage({ blocks: [heading("სათაური", "Heading"), { type: "button", items: [{ labelKa: "ღილაკი", labelEn: "Go", href: "/about", look: "primary", newTab: false }] }] });
    await liveEditor.open(`/en/${made.slug}`);
    const label = page.getByRole("textbox", { name: "Button label (English)" });
    await label.click();
    await page.keyboard.press("End");
    await page.keyboard.type(" to the page");
    await expect(label).toHaveText("Go to the page");
    await expect(page).toHaveURL(new RegExp(made.slug));
    await expect(bar(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(bar(page)).toBeHidden();
  });
});
