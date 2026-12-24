import type { Page } from "@playwright/test";
import { AUTH_FILE, E2E } from "../support/env";
import { expect, test } from "../support/fixtures";

/** Icons and photos are changed where they stand, like texts and backgrounds. */
const iconBar = (page: Page) => page.getByRole("toolbar", { name: "Icon and its colors" });
const photoBar = (page: Page) => page.getByRole("toolbar", { name: "Photo", exact: true });

/** Picks a photo from the library in the open dialog. */
async function pick(page: Page, id: string) {
  const dialog = page.getByRole("dialog");
  await dialog.locator("li button", { has: page.locator(`img[src*="${id}"]`) }).click();
  await dialog.getByRole("button", { name: /^(Use|Select|Choose|Insert|Add) / }).last().click();
  await expect(dialog).toBeHidden();
}

test.describe("icons and photos", () => {
  let api: Awaited<ReturnType<typeof newApi>>;
  const newApi = (playwright: { request: { newContext: (o: object) => Promise<import("@playwright/test").APIRequestContext> } }) =>
    playwright.request.newContext({ baseURL: E2E.apiURL, storageState: AUTH_FILE, extraHTTPHeaders: { Origin: E2E.baseURL } });
  test.beforeAll(async ({ playwright }) => {
    api = await newApi(playwright);
  });
  test.afterAll(async () => {
    const { styles } = (await (await api.get("/api/admin/site-look")).json()) as { styles: object };
    await api.patch("/api/admin/site-look", { data: { styles: Object.fromEntries(Object.keys(styles).map((k) => [k, null])) } });
    await api.dispose();
  });

  test("a service's icon: another drawing, color and size, everywhere the service is shown", async ({ page, liveEditor, visitor }) => {
    await liveEditor.open("/en/services");
    const icon = page.locator("main li svg[data-ed-icon$='.icon']").first();
    const key = await icon.getAttribute("data-ed-icon");
    const before = (await icon.boundingBox())!;
    // The card's link lies over the icon.
    await page.mouse.click(before.x + before.width / 2, before.y + before.height / 2);
    await iconBar(page).getByRole("button", { name: "Change icon" }).click();
    await page.screenshot({ path: test.info().outputPath("icons.png") });
    await iconBar(page).getByRole("button", { name: "House", exact: true }).click();
    await iconBar(page).getByRole("button", { name: "Icon color" }).click();
    await iconBar(page).locator("input[type=color]").fill("#ff0000");
    for (let i = 0; i < 5; i++) await iconBar(page).getByRole("button", { name: "Larger icon" }).click();
    await expect.poll(async () => (await page.locator(`main svg[data-ed-icon="${key}"]`).first().boundingBox())!.width / before.width).toBeCloseTo(1.5, 1);
    // A text under the same link takes the caret on a click.
    const text = page.getByRole("main").getByRole("textbox", { name: "Short text (English)" }).first();
    const at = (await text.boundingBox())!;
    await page.mouse.click(at.x + 10, at.y + at.height / 2);
    await expect(text).toBeFocused();
    await expect(page).toHaveURL(/\/services$/);
    await liveEditor.save();

    for (const path of ["/en/services", "/en"]) {
      await visitor.goto(path);
      const house = visitor.locator("main svg.lucide-house");
      await expect(house).toHaveCount(1);
      await expect(house).toHaveCSS("color", "rgb(255, 0, 0)");
    }
  });

  test("the icon library: groups, a search, and an icon the design doesn't use itself", async ({ page, liveEditor, visitor }) => {
    await liveEditor.open("/en/services");
    const icon = page.locator("main li svg[data-ed-icon$='.icon']").nth(1);
    const at = (await icon.boundingBox())!;
    await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    await iconBar(page).getByRole("button", { name: "Change icon" }).click();
    const list = iconBar(page).getByRole("group", { name: "Choose an icon" });
    await expect(list.getByRole("region", { name: "Construction and tools" })).toBeVisible();
    await expect(list.locator("button svg")).toHaveCount(252);
    await page.screenshot({ path: test.info().outputPath("library.png") });
    const search = iconBar(page).getByRole("searchbox", { name: "Search icons" });
    await search.fill("zzz");
    await expect(iconBar(page).getByText("No icon has that name.")).toBeVisible();
    await search.fill("house");
    await expect(list.getByRole("button", { name: "Warehouse" })).toBeVisible();
    await expect(list.getByRole("button", { name: "Crane" })).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath("search.png") });
    await list.getByRole("button", { name: "House with a heart" }).click();
    await expect(page.locator("main li svg.lucide-house-heart")).toHaveCount(1);
    await liveEditor.save();

    await visitor.goto("/en/services");
    await expect(visitor.locator("main svg.lucide-house-heart")).toHaveCount(1);
    // Drawn by the server already.
    expect(await (await visitor.request.get("/en/services")).text()).toContain("lucide-house-heart");
  });

  test("the admin's own uploaded photo in place of an icon", async ({ page, liveEditor, visitor }) => {
    // A real picture: the browser reads its size before the upload.
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: 200, height: 100 } });
    const choose = async (selector: string) => {
      const icon = page.locator(selector).first();
      await icon.scrollIntoViewIfNeeded();
      const at = (await icon.boundingBox())!;
      await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
      await iconBar(page).getByRole("button", { name: "Change icon" }).click();
      return at;
    };
    await liveEditor.open("/en/services");
    const key = (await page.locator("main li svg[data-ed-icon$='.icon']").nth(2).getAttribute("data-ed-icon"))!;
    const before = await choose(`main svg[data-ed-icon="${key}"]`);
    await iconBar(page).getByRole("button", { name: "Upload your own photo" }).click();
    const dialog = page.getByRole("dialog", { name: "Choose a photo for the icon" });
    // A file that isn't a picture is refused where the admin sees it.
    await dialog.locator("input[type=file]").setInputFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("no picture") });
    await expect(dialog.getByRole("alert")).toContainText("broken.png");
    await dialog.locator("input[type=file]").setInputFiles({ name: "own-icon.png", mimeType: "image/png", buffer: png });
    await expect(dialog.getByText("1 selected")).toBeVisible();
    await expect(dialog.getByRole("alert")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Use image" }).click();
    const photo = page.locator(`main img[data-ed-icon="${key}"]`).first();
    await expect(photo).toBeVisible();
    // In the icon's own place and size; a photo has no icon color.
    const now = (await photo.boundingBox())!;
    expect(now.width).toBeCloseTo(before.width, 0);
    expect(now.height).toBeCloseTo(before.height, 0);
    await expect(iconBar(page).getByRole("button", { name: "Icon color" })).toHaveCount(0);
    await iconBar(page).getByRole("button", { name: "Larger icon" }).click();
    // The open list never covers what is being changed.
    const shownAt = (await photo.boundingBox())!;
    await expect
      .poll(async () => {
        const bar = (await iconBar(page).boundingBox())!;
        return bar.x >= shownAt.x + shownAt.width || bar.x + bar.width <= shownAt.x || bar.y >= shownAt.y + shownAt.height || bar.y + bar.height <= shownAt.y;
      })
      .toBe(true);
    await page.screenshot({ path: test.info().outputPath("own-photo.png") });
    const src = (await photo.getAttribute("src"))!;
    await liveEditor.save();

    for (const path of ["/en/services", "/en"]) {
      await visitor.goto(path);
      const shown = visitor.locator(`main img[src="${src}"]`);
      await shown.first().scrollIntoViewIfNeeded();
      await expect(shown).toHaveCount(1);
      await expect.poll(() => shown.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    }

    // Back to a drawing: the photo is free to be deleted.
    await liveEditor.open("/en/services");
    await choose(`main img[data-ed-icon="${key}"]`);
    await iconBar(page).getByRole("button", { name: "House", exact: true }).click();
    await expect(page.locator(`main svg[data-ed-icon="${key}"]`).first()).toBeVisible();
    await liveEditor.save();

    // A contact card, whose icon the section keeps itself.
    await liveEditor.open("/en/contact");
    const headline = page.getByRole("heading", { level: 1 }).getByRole("textbox");
    await headline.fill("Not saved yet");
    await choose("main li:nth-child(2) svg[data-ed-icon^='cards.']");
    // The list's icons load now, for the first time on this page: what isn't saved stays.
    await expect(iconBar(page).getByRole("button", { name: "Castle" }).locator("svg.lucide-castle")).toBeVisible();
    await expect(headline).toHaveText("Not saved yet");
    await iconBar(page).getByRole("button", { name: "Upload your own photo" }).click();
    await pick(page, src.split("/").pop()!.split(".")[0]!);
    await expect(page.locator("main img[data-ed-icon^='cards.']")).toHaveCount(1);

    const id = src.split("/").pop()!.split(".")[0]!;
    expect((await api.delete(`/api/admin/media/${id}`)).status()).toBe(204);
  });

  test("the round contact buttons, contact details and the review button's pen are icons too", async ({ page, liveEditor }) => {
    await liveEditor.open("/en");
    for (const key of ["icon.floating-phone", "icon.email", "icon.write-review", "icon.map-marker"]) {
      const icon = page.locator(`[data-ed-icon="${key}"]`).first();
      await icon.scrollIntoViewIfNeeded();
      const at = (await icon.boundingBox())!;
      await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
      await expect(iconBar(page).getByRole("button", { name: "Change icon" })).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await page.keyboard.press("Escape");
    }
  });

  test("a person's photo, the opening's photo and a card's photo are changed on the page", async ({ page, makePage, makePhoto, liveEditor, visitor }) => {
    const [first, second] = [await makePhoto(`e2e-a-${Date.now()}.png`), await makePhoto(`e2e-b-${Date.now()}.png`)];
    const person = (await (
      await api.post("/api/admin/team", { data: { nameKa: "ტესტი პირი", nameEn: "Test Person", roleKa: "როლი", bioKa: "საკმარისად გრძელი აღწერა ტესტისთვის", photoId: first.id, visible: true } })
    ).json()) as { id: string };
    try {
      const made = await makePage({
        blocks: [
          { type: "cards", titleKa: "ბარათები", titleEn: "Cards", items: [{ titleKa: "ერთი", titleEn: "One", mediaId: first.id }] },
          { type: "team", titleKa: "გუნდი", titleEn: "Team" },
        ],
      });
      const change = async (path: string) => {
        const photo = page.locator(path).first();
        await photo.scrollIntoViewIfNeeded();
        const at = (await photo.boundingBox())!;
        // Right of the opening's texts, clear of the round contact buttons.
        await page.mouse.click(Math.min(at.x + at.width * 0.7, 1300), at.y + at.height / 3);
        await expect(photoBar(page)).toBeVisible();
        await page.screenshot({ path: test.info().outputPath(`photo-${Date.now()}.png`) });
        await photoBar(page).getByRole("button", { name: "Change photo" }).click();
        await pick(page, second.id);
      };
      // Home's opening: only the photo on the page changes here, the test leaves without saving.
      await liveEditor.open("/en");
      await change("[data-ed-image='images.0']");
      await expect(page.locator(`main img[data-ed-image='images.0'][src*="${second.id}"]`)).toBeVisible();
      await page.getByRole("button", { name: "2 / 3" }).click();
      await expect(page.locator("[data-ed-image='images.1']")).toBeVisible();
      await page.getByRole("toolbar", { name: "Page editing" }).getByRole("button", { name: "Cancel" }).click();
      await page.getByRole("button", { name: "Discard changes" }).click();

      await liveEditor.open(`/en/${made.slug}`);
      await change("[data-ed-image^='items.']");
      await change(`[data-ed-image='team.${person.id}.photo']`);
      await liveEditor.save();

      const page2 = (await (await api.get(`/api/admin/pages/${made.id}`)).json()) as { blocks: { type: string; items?: { image: { id: string } }[] }[] };
      expect(page2.blocks[0]!.items![0]!.image.id).toBe(second.id);
      await visitor.goto(`/en/${made.slug}`);
      await expect(visitor.locator(`main img[src*="${second.id}"]`)).toHaveCount(2);
    } finally {
      await api.delete(`/api/admin/team/${person.id}`);
    }
  });
});
