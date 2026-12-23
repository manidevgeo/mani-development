import { heading, marker } from "../support/factories";
import { expect, test } from "../support/fixtures";

/** Each text has its own style (UPPERCASE, lowercase, Capitalize), in each language on its own. */
test.describe("text style", () => {
  test("page form: one text in capitals, another capitalized, the rest as they were", async ({ page, makePage, pageForm, visitor }) => {
    const id = marker("Word").slice(-6).replace(/\D/g, "1");
    const made = await makePage({ blocks: [heading(`ჩვენი სახლი ${id}`, `our house ${id}`), heading(`ჩვენი გუნდი ${id}`, `our team ${id}`)] });
    await pageForm.open(made.id);
    const box = (n: number, lang: string) => page.getByRole("textbox", { name: `Heading · ${lang}`, exact: true }).nth(n);
    const menu = (n: number, lang: string) => page.getByRole("combobox", { name: `Text style: Heading (${lang})`, exact: true }).nth(n);

    // The boxes fit their panels, the narrow one on the right included.
    const cut = await page.locator("form [role=group]").evaluateAll((els) => els.filter((el) => el.getBoundingClientRect().right > el.closest("form")!.getBoundingClientRect().right).length);
    expect(cut).toBe(0);

    // Changing styles starts from the text as it was, and it can be brought back.
    await menu(0, "English").selectOption("upper");
    await expect(box(0, "English")).toHaveValue(`OUR HOUSE ${id}`);
    await menu(0, "English").selectOption("before");
    await expect(box(0, "English")).toHaveValue(`our house ${id}`);

    await menu(0, "Georgian").selectOption("upper");
    await menu(1, "Georgian").selectOption("capitalize");
    await page.screenshot({ path: test.info().outputPath("form.png") });
    await pageForm.save();

    await visitor.goto(`/ka/${made.slug}`);
    await expect(visitor.getByRole("heading", { name: `ᲩᲕᲔᲜᲘ ᲡᲐᲮᲚᲘ ${id}`, exact: true })).toBeVisible();
    await expect(visitor.getByRole("heading", { name: `Ჩვენი Გუნდი ${id}`, exact: true })).toBeVisible();
    await visitor.screenshot({ path: test.info().outputPath("site.png") });
    await visitor.context().clearCookies();
    await visitor.goto(`/${made.slug}`);
    await expect(visitor.getByRole("heading", { name: `our house ${id}`, exact: true })).toBeVisible();
  });

  test("live editor: the buttons above a text restyle it, and Ctrl+Z brings it back", async ({ page, makePage, liveEditor, visitor }) => {
    const made = await makePage({ blocks: [heading("ჩვენი სახლი", "our house")] });
    await liveEditor.open(`/ka/${made.slug}`);
    const box = page.getByRole("textbox", { name: "Heading (Georgian)" });
    await box.click();
    await page.getByRole("button", { name: "UPPERCASE", exact: true }).click();
    await expect(box).toHaveText("ᲩᲕᲔᲜᲘ ᲡᲐᲮᲚᲘ");
    await page.screenshot({ path: test.info().outputPath("live.png") });
    await page.keyboard.press("Control+z");
    await expect(box).toHaveText("ჩვენი სახლი");
    await page.getByRole("button", { name: "UPPERCASE", exact: true }).click();
    await liveEditor.save();
    await visitor.goto(`/ka/${made.slug}`);
    await expect(visitor.getByRole("heading", { name: "ᲩᲕᲔᲜᲘ ᲡᲐᲮᲚᲘ", exact: true })).toBeVisible();
  });

  test("formatted text: restyled whole or by selection, bold kept", async ({ page, makePage, pageForm }) => {
    const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "we bu" }, { type: "text", text: "ild", marks: [{ type: "bold" }] }, { type: "text", text: " homes" }] }] };
    const made = await makePage({ blocks: [{ type: "text", docKa: doc, docEn: doc, docRu: null }] });
    await pageForm.open(made.id);
    const box = page.getByRole("textbox", { name: "Text · English" });
    const bar = page.getByRole("toolbar", { name: "Text formatting" }).nth(1);
    await box.click();
    await bar.getByRole("button", { name: "Capitalize Each Word" }).click();
    await expect(box).toHaveText("We Build Homes");
    await expect(box.locator("strong")).toHaveText("ild");
    await box.locator("strong").dblclick();
    await bar.getByRole("button", { name: "UPPERCASE" }).click();
    await expect(box).toHaveText("We BUILD Homes");
    await expect(box.locator("strong")).toHaveText("ILD");
  });
});
