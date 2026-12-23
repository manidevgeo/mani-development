import { heading, marker } from "../support/factories";
import { expect, test } from "../support/fixtures";

/**
 * Every place the admin writes a website text has four languages: Georgian, English, Russian and
 * Hebrew (an added language, matched to the English text).
 */
const HE = "כותרת בדיקה";

test.describe("texts in four languages", () => {
  test.beforeAll(({ adminApi }) => adminApi.addHebrew());

  test("page form: Hebrew is written beside the other languages, shown to visitors, and kept when the English changes", async ({ page, makePage, pageForm, visitor }) => {
    const text = marker("Heading");
    const he = `${HE} ${text.slice(-8)}`;
    const made = await makePage({ blocks: [heading(`ქართული ${text}`, text)] });

    await pageForm.open(made.id);
    const box = pageForm.field("Heading · Hebrew");
    await expect(box).toHaveAttribute("dir", "rtl");
    await box.fill(he);
    await pageForm.save();
    await visitor.goto(`/he/${made.slug}`);
    await expect(visitor.getByRole("heading", { name: he })).toBeVisible();

    // Reworded in English: the Hebrew stays with it, in the form and for visitors.
    await page.reload();
    await expect(pageForm.field("Heading · Hebrew")).toHaveValue(he);
    await pageForm.field("Heading · English").fill(`${text} new`);
    await expect(pageForm.field("Heading · Hebrew")).toHaveValue(he);
    await pageForm.save();
    await expect(async () => {
      await visitor.goto(`/he/${made.slug}`);
      await expect(visitor.getByRole("heading", { name: he })).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 15_000 });
  });

  test("live editor: Hebrew is typed on the page and leaves the other languages alone", async ({ page, adminApi, makePage, liveEditor, visitor }) => {
    const text = marker("Heading");
    const he = `${HE} ${text.slice(-8)}`;
    const made = await makePage({ blocks: [heading(`ქართული ${text}`, text)] });

    await liveEditor.open(`/en/${made.slug}`);
    await liveEditor.language("עברית");
    const box = page.getByRole("textbox", { name: "Heading (Hebrew)" });
    await expect(box).toHaveAttribute("dir", "rtl");
    await box.click();
    await page.keyboard.type(he);
    await liveEditor.language("English");
    await expect(page.getByRole("textbox", { name: "Heading (English)" })).toHaveText(text);
    await liveEditor.language("עברית");
    await expect(box).toHaveText(he);
    await liveEditor.save();

    expect((await adminApi.page(made.id)).blocks[0]).toMatchObject({ textKa: `ქართული ${text}`, textEn: text });
    await visitor.goto(`/he/${made.slug}`);
    await expect(visitor.getByRole("heading", { name: he })).toBeVisible();
  });

  test("live editor: the page heading and intro are shown in Hebrew too", async ({ page, liveEditor }) => {
    await liveEditor.open("/en/contact");
    await expect(page.getByRole("textbox", { name: /^Page heading \(Georgian\)/  })).toHaveText("კონტაქტი");
    await liveEditor.language("עברית");
    await expect(page.getByRole("textbox", { name: /^Page heading \(Hebrew\)/  })).toHaveText("צור קשר");
    await expect(page.getByRole("textbox", { name: "Page intro (Hebrew)" })).toHaveText(/^התקשרו/);
    await expect(liveEditor.unsavedChanges()).toBeHidden();
  });

  test("call request form: a field's Hebrew label is saved, and Cancel takes it back", async ({ page }) => {
    const label = `שם ${marker("").slice(-8)}`;
    await page.goto("/admin/inquiries/form");
    const edit = page.getByRole("button", { name: /^Edit / }).first();
    await edit.click();
    const box = page.getByRole("dialog").getByLabel(/ · Hebrew$/).first();
    const before = await box.inputValue();
    await box.fill("x");
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
    await edit.click();
    await expect(box).toHaveValue(before);
    await box.fill(label);
    await page.getByRole("dialog").getByRole("button", { name: "Apply" }).click();
    await page.getByRole("button", { name: "Save changes" }).first().click();
    await expect(page.getByText("You have unsaved changes")).toBeHidden();
    await page.reload();
    await edit.click();
    await expect(box).toHaveValue(label);
  });
});

test.describe("header, contact buttons and services link", () => {
  test("Services and Contact open their own pages; the call button offers calling only", async ({ visitor }) => {
    await visitor.goto("/en");
    const menu = visitor.getByRole("banner");
    await menu.getByRole("link", { name: "Services", exact: true }).first().click();
    await expect(visitor).toHaveURL(/\/services$/);
    await menu.getByRole("link", { name: "Contact", exact: true }).first().click();
    await expect(visitor).toHaveURL(/\/contact$/);
    await expect(visitor.getByRole("heading", { level: 1, name: "Contact" })).toBeVisible();

    const buttons = visitor.getByRole("complementary").filter({ has: visitor.locator(".fab") });
    const call = buttons.locator('a[href^="tel:"]');
    await call.hover();
    await expect(call).toHaveCount(1);
    await expect(buttons.locator('a[href*="wa.me"]')).toHaveCount(1); // WhatsApp's own button only
    await expect(buttons.getByRole("button")).toHaveCount(0); // nothing opens a list of choices
  });
});
