import type { Locator, Page } from "@playwright/test";
import { pageBody } from "../support/admin-api";
import { AUTH_FILE, E2E } from "../support/env";
import { expect, test } from "../support/fixtures";

/** Every container on a page has a size and photos of its own, and a text can stand in a container. */
const bar = (page: Page) => page.getByRole("toolbar", { name: /^(Text style and colors|Container|Photo)$/ });
const card = (title: string) => ({ titleKa: title, titleEn: title, textKa: "ტექსტი", textEn: "text", mediaId: null });
const twoCards = { blocks: [{ type: "cards", titleKa: "ბარათები", titleEn: "Our cards", items: [card("First"), card("Second")] }] };

async function setNumber(page: Page, name: string, value: string) {
  const field = bar(page).getByRole("textbox", { name });
  await field.fill(value);
  await field.press("Enter");
}
async function pickPhoto(page: Page, id: string) {
  await bar(page).getByRole("button", { name: "Choose the photo" }).click();
  const dialog = page.getByRole("dialog", { name: "Choose a photo" });
  await dialog.locator("li button", { has: page.locator(`img[src*="${id}"]`) }).click();
  await dialog.getByRole("button", { name: /^(Use|Select|Choose|Insert|Add) / }).last().click();
  await expect(dialog).toBeHidden();
}
const boxOf = async (at: Locator) => (await at.boundingBox())!;

test.describe("containers", () => {
  test("a card's width and height, a photo in the room it gains, and where it lands", async ({ page, makePage, makePhoto, liveEditor, visitor }) => {
    const photo = await makePhoto(`room-${Date.now()}.png`);
    const made = await makePage(twoCards);
    await liveEditor.open(`/en/${made.slug}`);
    await page.getByRole("textbox", { name: "Card title (English)" }).first().click();
    await bar(page).getByRole("button", { name: "Background: Card", exact: true }).click();
    await bar(page).getByRole("tab", { name: "Size" }).click();
    await setNumber(page, "Width (%)", "80");
    await setNumber(page, "Least height (px)", "500");
    const live = page.getByRole("main").locator("li.glass").first();
    await expect.poll(async () => Math.round((await boxOf(live)).height)).toBe(500);

    await bar(page).getByRole("tab", { name: "Photos" }).click();
    await expect(bar(page).getByRole("button", { name: /Below the content.*Recommended/ })).toHaveAttribute("aria-pressed", "true");
    await page.screenshot({ path: test.info().outputPath("places.png") });
    await pickPhoto(page, photo.id);
    // It fills the empty part: the card stays as tall as it was.
    await expect(bar(page).getByRole("button", { name: "Take this photo away" })).toBeVisible();
    await expect.poll(async () => Math.round((await boxOf(live)).height)).toBe(500);

    // Set freely, then dragged to the card's top left corner.
    await bar(page).getByRole("button", { name: /Anywhere/ }).click();
    const added = live.locator("[data-ed-added]");
    await expect(added).toHaveCSS("position", "absolute");
    // Clear of the bar at the bottom of the screen.
    await live.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const from = await boxOf(added);
    const to = await boxOf(live);
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x, from.y - 100, { steps: 5 });
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.mouse.up();
    await expect.poll(async () => Math.round((await boxOf(added)).x - to.x)).toBeLessThan(4);
    await page.screenshot({ path: test.info().outputPath("free.png") });
    await liveEditor.save();

    await visitor.setViewportSize({ width: 1440, height: 900 });
    await visitor.goto(`/en/${made.slug}`);
    const cards = visitor.locator("li.glass");
    const [first, second] = [await boxOf(cards.nth(0)), await boxOf(cards.nth(1))];
    expect(Math.round(first.height)).toBe(500);
    expect(first.width / second.width).toBeCloseTo(0.8, 1);
    const seen = await boxOf(cards.nth(0).locator("img"));
    expect(Math.abs(seen.x - first.x)).toBeLessThan(4);
    expect(Math.abs(seen.y - first.y)).toBeLessThan(4);
    await visitor.screenshot({ path: test.info().outputPath("site.png") });

    // On a phone: full width, natural height, the photo under the text, nothing sideways.
    await visitor.setViewportSize({ width: 390, height: 800 });
    const [small, other] = [await boxOf(cards.nth(0)), await boxOf(cards.nth(1))];
    expect(small.width).toBeCloseTo(other.width, 0);
    await expect(cards.nth(0).locator("img").locator("..")).toHaveCSS("position", "static");
    expect(await visitor.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await visitor.screenshot({ path: test.info().outputPath("phone.png") });
  });

  test("a whole section takes a height and a photo behind it, and every container offers one", async ({ page, makePage, makePhoto, liveEditor, visitor }) => {
    const photo = await makePhoto(`band-${Date.now()}.png`);
    const made = await makePage(twoCards);
    await liveEditor.open(`/en/${made.slug}`);
    const spots = page.getByRole("group", { name: "Places for photos" });
    await expect(spots.getByRole("button", { name: "Add photo: Card" })).toHaveCount(2);
    await spots.getByRole("button", { name: "Add photo: Section" }).click();
    await bar(page).getByRole("button", { name: /Behind the content/ }).click();
    await pickPhoto(page, photo.id);
    await page.keyboard.press("Escape");
    await page.getByRole("textbox", { name: "Title (English)", exact: true }).click();
    await bar(page).getByRole("button", { name: "Background: Section", exact: true }).click();
    await bar(page).getByRole("tab", { name: "Size" }).click();
    await setNumber(page, "Least height (px)", "700");
    // Out of the way when they aren't needed.
    await page.getByRole("button", { name: "Places for photos" }).click();
    await expect(spots).toHaveCount(0);
    await liveEditor.save();

    await visitor.goto(`/en/${made.slug}`);
    const section = visitor.locator("section").filter({ has: visitor.locator("li.glass") });
    expect(Math.round((await boxOf(section)).height)).toBe(700);
    const behind = await boxOf(section.locator("img").first());
    expect(Math.round(behind.height)).toBe(700);
    await visitor.screenshot({ path: test.info().outputPath("site.png") });
  });

  test("a container for a text, and a new text container on the page", async ({ page, makePage, liveEditor, visitor }) => {
    const made = await makePage();
    await liveEditor.open(`/en/${made.slug}`);
    await page.getByRole("textbox", { name: "Heading (English)" }).click();
    await bar(page).getByRole("button", { name: "Text container" }).click();
    await setNumber(page, "Width (%)", "60");
    await setNumber(page, "Space around the text (px)", "40");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "New text container at section 1" }).click();
    const title = page.getByRole("textbox", { name: "Card title (English)" });
    await expect(title).toHaveText("New text");
    await title.fill("Our promise");
    await page.screenshot({ path: test.info().outputPath("text.png") });
    await liveEditor.save();

    await visitor.goto(`/en/${made.slug}`);
    const text = visitor.getByRole("heading", { level: 2 }).locator("span");
    await expect(text).toHaveCSS("padding", "40px");
    await expect(text).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(visitor.locator("li.glass")).toHaveText(/Our promise/);

    // The one added here is deleted here too.
    await liveEditor.open(`/en/${made.slug}`);
    await page.getByRole("textbox", { name: "Card title (English)" }).click();
    await bar(page).getByRole("button", { name: "Background: Card", exact: true }).click();
    await bar(page).getByRole("button", { name: "Delete this container" }).click();
    await expect(page.locator("li.glass")).toHaveCount(0);
  });

  test("contact: the look and the capitals of a card's own title, though nobody wrote one", async ({ page, adminApi, liveEditor, visitor }) => {
    const contact = await adminApi.builtIn("contact");
    try {
      await liveEditor.open("/en/contact");
      await liveEditor.language("English");
      await page.getByRole("textbox", { name: "Card title (English)" }).first().click();
      await bar(page).getByRole("button", { name: "Text color" }).click();
      await bar(page).locator("input[type=color]").fill("#ff8800");
      await bar(page).getByRole("button", { name: "Larger text" }).click();
      await bar(page).getByRole("button", { name: "Italic" }).click();
      await bar(page).getByRole("button", { name: /capital|upper/i }).first().click();
      await expect(page.getByRole("textbox", { name: "Card title (English)" }).first()).toHaveText("PHONE");
      await page.screenshot({ path: test.info().outputPath("contact.png") });
      await liveEditor.save();
      await visitor.goto("/en/contact");
      const title = visitor.getByRole("main").getByText("PHONE", { exact: true });
      await expect(title).toHaveCSS("color", "rgb(255, 136, 0)");
      await expect(title).toHaveCSS("font-style", "italic");
    } finally {
      await adminApi.save(contact.id, pageBody(contact));
    }
  });

  test("about: the closing line, its button and its panel", async ({ page, playwright, liveEditor, visitor }) => {
    const api = await playwright.request.newContext({ baseURL: E2E.apiURL, storageState: AUTH_FILE, extraHTTPHeaders: { Origin: E2E.baseURL } });
    try {
      await liveEditor.open("/en/about");
      const line = page.getByRole("textbox", { name: /^Website text/ }).filter({ hasText: "One team" });
      await line.fill("One team, every step.");
      await bar(page).getByRole("button", { name: "Background: Request panel", exact: true }).click();
      await bar(page).locator("input[type=color]").fill("#203040");
      const label = page.getByRole("main").getByRole("link").getByRole("textbox", { name: /^Website text/ }).last();
      await label.fill("Talk to us");
      await bar(page).getByRole("button", { name: "Background: Button", exact: true }).click();
      await bar(page).locator("input[type=color]").fill("#e0f0ff");
      await liveEditor.save();
      await visitor.goto("/en/about");
      await expect(visitor.getByText("One team, every step.")).toBeVisible();
      const button = visitor.getByRole("main").getByRole("link", { name: /Talk to us/ });
      await expect(button).toHaveCSS("background-color", "rgb(224, 240, 255)");
      await visitor.screenshot({ path: test.info().outputPath("about.png"), fullPage: true });
    } finally {
      await api.patch("/api/admin/site-look", { data: { styles: { "box.about-cta": null, "box.request-button": null }, texts: { en: { "common:aboutCta": null, "common:request.open": null } } } });
      await api.dispose();
    }
  });
});
