import { pageBody, type AdminPage } from "../support/admin-api";
import { expect, test } from "../support/fixtures";

/** The Contact page's cards: the admin adds, edits, reorders and removes them, and the map and request line. */
test.describe("contact cards", () => {
  let contact: AdminPage;
  test.beforeEach(async ({ adminApi }) => {
    contact = await adminApi.builtIn("contact");
  });
  test.afterEach(async ({ adminApi }) => {
    await adminApi.save(contact.id, pageBody(contact));
  });

  test("page form: add, edit, move and remove cards; hide the map and the request line", async ({ page, pageForm, visitor }) => {
    await visitor.goto("/en/contact");
    const cards = visitor.getByRole("main").getByRole("heading", { level: 2 });
    await expect(cards.first()).toHaveText("Phone");
    await visitor.screenshot({ path: test.info().outputPath("before.png"), fullPage: true });

    await pageForm.open(contact.id);
    const card = (name: string) => page.getByRole("group", { name, exact: true });
    // Edit a card that shows a detail from Settings.
    await card("Card 1: Phone").getByLabel("Card title · Georgian", { exact: true }).fill("გაყიდვები");
    await card("Card 1: Phone").getByLabel("Card title · English", { exact: true }).fill("Sales");
    await card("Card 1: Phone").getByLabel("Card text · Georgian", { exact: true }).fill("+995 555 12 34 56");
    // Remove one, add one, and move it to the front.
    await page.getByRole("button", { name: "Remove Card 2: Email" }).click();
    await expect(card("Card 2: Email")).toHaveCount(0);
    await page.getByRole("button", { name: /^Add card \(4\/12\)/ }).click();
    const own = card("Card 5: Your own card");
    await own.getByLabel("Card title · Georgian", { exact: true }).fill("საწყობი");
    await own.getByLabel("Card title · English", { exact: true }).fill("Warehouse");
    await own.getByLabel("Card text · Georgian", { exact: true }).fill("რუსთავი");
    await own.getByLabel("Card link", { exact: true }).fill("/about");
    await own.getByLabel("Icon", { exact: true }).selectOption("building");
    for (const n of [5, 4, 3, 2]) await page.getByRole("button", { name: `Move Card ${n}: Your own card earlier` }).click();
    await page.getByText("Show the map", { exact: true }).click();
    await page.getByText("Show the request line", { exact: true }).click();
    await page.screenshot({ path: test.info().outputPath("form.png"), fullPage: true });
    await pageForm.save();

    await visitor.goto("/en/contact");
    await expect(cards.nth(0)).toHaveText("Warehouse");
    await expect(cards.nth(1)).toHaveText("Sales");
    await expect(visitor.getByRole("main").getByRole("heading", { name: "Email", exact: true })).toHaveCount(0);
    await expect(visitor.getByRole("main").getByRole("link", { name: /Warehouse/ })).toHaveAttribute("href", /\/about$/);
    await expect(visitor.getByRole("main").getByRole("link", { name: /Sales/ })).toHaveAttribute("href", "tel:+995555123456");
    await expect(visitor.getByRole("main").locator("iframe")).toHaveCount(0);
    await expect(visitor.getByRole("main").getByText(String(contact.blocks[0]?.formTitleEn))).toHaveCount(0);
    await visitor.screenshot({ path: test.info().outputPath("after.png"), fullPage: true });
  });

  test("page form: an own card without a title is refused, and saving untouched cards stores nothing new", async ({ page, pageForm, adminApi }) => {
    await pageForm.open(contact.id);
    await page.getByRole("button", { name: /^Add card/ }).click();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Georgian title is required.").first()).toBeVisible();
    await page.getByRole("button", { name: /^Remove Card \d: Your own card$/ }).click();
    await pageForm.field("Intro · English").fill("Changed intro");
    await pageForm.save();
    expect((await adminApi.page(contact.id)).blocks[0]).not.toHaveProperty("cards");
  });

  test("live editor: a card's title is edited on the page", async ({ page, liveEditor, visitor }) => {
    await liveEditor.open("/en/contact");
    await liveEditor.language("English");
    await page.getByRole("textbox", { name: "Card title (English)" }).first().fill("Call our office");
    await page.screenshot({ path: test.info().outputPath("live.png"), fullPage: true });
    await liveEditor.save();
    await visitor.goto("/en/contact");
    await expect(visitor.getByRole("main").getByRole("heading", { name: "Call our office" })).toBeVisible();
  });
});
