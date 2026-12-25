import type { Page } from "@playwright/test";
import { AUTH_FILE, E2E } from "../support/env";
import { expect, test } from "../support/fixtures";

/** Every photo opens over the whole screen when a visitor clicks it, with its name in the address. */
const viewer = (page: Page) => page.locator("dialog.photo-viewer");

test.describe("the photo viewer", () => {
  test("a page's photos open, are in the address, and close with Back, Escape and the button", async ({ makePage, makePhoto, adminApi, visitor }) => {
    void adminApi;
    const [one, two, three] = [await makePhoto(`e2e-v1-${Date.now()}.png`), await makePhoto(`e2e-v2-${Date.now()}.png`), await makePhoto(`e2e-v3-${Date.now()}.png`)];
    const made = await makePage({
      blocks: [
        { type: "image", mediaId: one.id, captionKa: "", captionEn: "" },
        { type: "banner", titleKa: "ბანერი", titleEn: "Banner title", mediaId: two.id },
        { type: "gallery", mediaIds: [three.id, one.id] },
      ],
    });
    await visitor.goto(`/en/${made.slug}`);
    const page = new URL(visitor.url()).pathname;
    const photo = visitor.locator(`main figure img[src*="${one.id}"]`);
    // Reached with the keyboard: the viewer is ready.
    await expect(photo).toHaveAttribute("role", "button");
    await photo.click();
    await expect(viewer(visitor)).toBeVisible();
    await expect(visitor).toHaveURL(new RegExp(`${page}\\?photo=e2e(-\\d)?$`));
    const large = viewer(visitor).locator("img");
    await expect(large).toHaveAttribute("src", new RegExp(one.id));
    const box = (await large.boundingBox())!;
    const screen = visitor.viewportSize()!;
    // In the middle, with room around it.
    expect(box.x + box.width / 2).toBeCloseTo(screen.width / 2, 0);
    expect(box.y + box.height / 2).toBeCloseTo(screen.height / 2, 0);
    expect(box.width / screen.width).toBeCloseTo(0.76, 1);
    expect(box.height / screen.height).toBeCloseTo(0.76, 1);
    const address = visitor.url();

    await visitor.goBack();
    await expect(viewer(visitor)).toBeHidden();
    await expect(visitor).toHaveURL(new RegExp(`${page}$`));
    await photo.press("Enter");
    await expect(viewer(visitor)).toBeVisible();
    await visitor.keyboard.press("Escape");
    await expect(viewer(visitor)).toBeHidden();
    await expect(visitor).toHaveURL(new RegExp(`${page}$`));

    // A banner's photo lies under its shade; its title stays a text.
    const banner = (await visitor.locator(`main img[src*="${two.id}"]`).first().boundingBox())!;
    await visitor.getByRole("heading", { name: "Banner title" }).click();
    await expect(viewer(visitor)).toBeHidden();
    await visitor.locator(`main img[src*="${two.id}"]`).first().scrollIntoViewIfNeeded();
    const now = (await visitor.locator(`main img[src*="${two.id}"]`).first().boundingBox())!;
    await visitor.mouse.click(now.x + banner.width - 40, now.y + 100);
    await expect(large).toHaveAttribute("src", new RegExp(two.id));
    await viewer(visitor).getByRole("button", { name: "Close photo" }).click();
    await expect(viewer(visitor)).toBeHidden();

    // A gallery steps through its photos.
    await visitor.getByRole("button", { name: "Open image 1 of 2" }).click();
    await expect(large).toHaveAttribute("src", new RegExp(three.id));
    const first = visitor.url();
    await visitor.keyboard.press("ArrowRight");
    await expect(large).toHaveAttribute("src", new RegExp(one.id));
    expect(visitor.url()).not.toBe(first);
    await visitor.keyboard.press("Escape");
    await expect(viewer(visitor)).toBeHidden();

    // A shared address opens its photo; the canonical address is the page's own.
    await visitor.goto(address);
    await expect(large).toHaveAttribute("src", new RegExp(one.id));
    expect(await visitor.locator("link[rel=canonical]").getAttribute("href")).not.toContain("photo");
    await viewer(visitor).getByRole("button", { name: "Close photo" }).click();
    await expect(viewer(visitor)).toBeHidden();
    await expect(visitor).toHaveURL(new RegExp(`${page}$`));
  });

  test("a photo added to a service's card opens, the rest of the card leads to the service, icons don't open", async ({ playwright, makePhoto, visitor }) => {
    const api = await playwright.request.newContext({ baseURL: E2E.apiURL, storageState: AUTH_FILE, extraHTTPHeaders: { Origin: E2E.baseURL } });
    const photo = await makePhoto(`e2e-card-${Date.now()}.png`);
    const services = (await (await api.get("/api/public/services?locale=en")).json()) as { items?: { id: string }[] } | { id: string }[];
    const id = (Array.isArray(services) ? services : services.items!)[0]!.id;
    const key = `service.${id}.card`;
    const saved = await api.patch("/api/admin/site-look", { data: { styles: { [key]: { images: [{ id: photo.id, place: "bottom", size: 50 }] } } } });
    expect(saved.ok(), await saved.text()).toBe(true);
    try {
      await visitor.goto("/en/services");
      const added = visitor.locator(`main img[src*="${photo.id}"]`);
      await added.scrollIntoViewIfNeeded();
      await expect(added).toHaveAttribute("role", "button");
      const at = (await added.boundingBox())!;
      await visitor.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
      await expect(viewer(visitor)).toBeVisible();
      await visitor.goBack();
      await expect(viewer(visitor)).toBeHidden();
      const icon = (await visitor.locator("main li svg").first().boundingBox())!;
      await visitor.mouse.click(icon.x + icon.width / 2, icon.y + icon.height / 2);
      await expect(visitor).toHaveURL(/\/services\/[^?]+$/);
      await expect(viewer(visitor)).toBeHidden();
    } finally {
      await api.patch("/api/admin/site-look", { data: { styles: { [key]: null } } });
      await api.dispose();
    }
  });

  test("the opening photo opens; while editing a click chooses the photo instead", async ({ page, liveEditor, visitor }) => {
    await visitor.goto("/en");
    await visitor.waitForLoadState("networkidle");
    await visitor.mouse.click(1200, 300);
    await expect(viewer(visitor)).toBeVisible();
    await expect(visitor).toHaveURL(/\?photo=[a-z-]+/);
    await visitor.screenshot({ path: test.info().outputPath("viewer.png") });
    await liveEditor.open("/en");
    await page.mouse.click(1200, 300);
    await expect(viewer(page)).toBeHidden();
    await expect(page).not.toHaveURL(/photo=/);
  });
});
