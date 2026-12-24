import type { Page } from "@playwright/test";
import { AUTH_FILE, E2E } from "../support/env";
import { expect, test } from "../support/fixtures";

/** The round contact buttons at the right edge: each has its own icon, background, size and label. */
const bar = (page: Page) => page.locator("[data-ed-bar]");

test("contact buttons: icon, background, size and label are edited on the page", async ({ page, liveEditor, visitor, playwright }) => {
  const api = await playwright.request.newContext({ baseURL: E2E.apiURL, storageState: AUTH_FILE, extraHTTPHeaders: { Origin: E2E.baseURL } });
  try {
    await visitor.goto("/en");
    const buttons = visitor.getByRole("complementary", { name: "Chat with us" }).getByRole("link");
    const width = async (n: number) => (await buttons.nth(n).boundingBox())!.width;
    const before = [await width(0), await width(1)];
    await visitor.screenshot({ path: test.info().outputPath("before.png") });

    await liveEditor.open("/en");
    const label = page.locator("[data-ed-box='box.floating-whatsapp-label']");
    await expect(label).toHaveCSS("opacity", "0");
    await page.locator("[data-ed-icon='icon.floating-whatsapp']").click();
    await expect(label).toHaveCSS("opacity", "1");
    // The icon.
    await bar(page).getByRole("button", { name: "Change icon" }).click();
    await bar(page).getByRole("button", { name: "Message", exact: true }).click();
    await bar(page).getByRole("button", { name: "Icon color" }).click();
    await bar(page).locator("input[type=color]").fill("#00ff00");
    // The button around it.
    await bar(page).getByRole("button", { name: "Background: Button" }).click();
    await bar(page).locator("input[type=color]").fill("#112233");
    for (let i = 0; i < 5; i++) await bar(page).getByRole("button", { name: "Larger button" }).click();
    await expect(label).toHaveCSS("opacity", "1");
    await page.screenshot({ path: test.info().outputPath("button.png") });
    // Its label.
    const text = label.getByRole("textbox");
    await text.click();
    await text.fill("Write to us");
    await bar(page).getByRole("button", { name: "Text color" }).click();
    await bar(page).locator("input[type=color]").fill("#ffff00");
    await bar(page).getByRole("button", { name: "Larger text" }).click();
    await bar(page).getByRole("button", { name: "Background: Label" }).click();
    await bar(page).locator("input[type=color]").fill("#330000");
    await page.screenshot({ path: test.info().outputPath("label.png") });
    // Choosing something else puts the label away.
    await page.getByRole("main").getByRole("textbox").first().click();
    await expect(label).toHaveCSS("opacity", "0");
    await liveEditor.save();

    await visitor.goto("/en");
    const whatsapp = visitor.getByRole("link", { name: /^Write to us/ });
    await expect(whatsapp).toHaveCSS("background-color", "rgb(17, 34, 51)");
    await expect(whatsapp.locator("svg")).toHaveCSS("color", "rgb(0, 255, 0)");
    expect(await width(1)).toBeCloseTo(before[1]! * 1.5, 0);
    expect(await width(0)).toBeCloseTo(before[0]!, 0);
    await expect(buttons.nth(0)).not.toHaveCSS("background-color", "rgb(17, 34, 51)");
    await whatsapp.hover();
    const shown = visitor.getByText("Write to us", { exact: true });
    await expect(shown).toHaveCSS("color", "rgb(255, 255, 0)");
    await expect(shown.locator("..")).toHaveCSS("background-color", "rgb(51, 0, 0)");
    await expect(shown.locator("..")).toHaveCSS("opacity", "1");
    await visitor.screenshot({ path: test.info().outputPath("after.png") });
  } finally {
    const { styles } = (await (await api.get("/api/admin/site-look")).json()) as { styles: object };
    await api.patch("/api/admin/site-look", { data: { styles: Object.fromEntries(Object.keys(styles).map((k) => [k, null])), texts: { en: { "common:chat.whatsapp": null } } } });
    await api.dispose();
  }
});
