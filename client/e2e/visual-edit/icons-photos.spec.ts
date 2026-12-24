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
