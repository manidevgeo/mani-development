import { pageBody, type AdminPage } from "../support/admin-api";
import { expect, test } from "../support/fixtures";

/** The texts at the top of the home page, the big gold line first: styled in the admin, seen by visitors. */
test.describe("home opening texts", () => {
  let home: AdminPage;
  test.beforeEach(async ({ adminApi }) => {
    home = await adminApi.builtIn("home");
  });
  test.afterEach(async ({ adminApi }) => {
    await adminApi.save(home.id, pageBody(home));
  });

  test("page form: the gold line and the title take their text style to the website, and the line can be removed", async ({ page, pageForm, visitor }) => {
    await visitor.goto("/en");
    await expect(visitor.getByText("BUILT TO LAST", { exact: true }).first()).toBeVisible();

    await pageForm.open(home.id);
    // Only texts the home page shows are offered.
    await expect(pageForm.field("Headline · English")).toHaveCount(0);
    await expect(pageForm.field("Big gold line · English")).toHaveValue("BUILT TO LAST");
    await page.getByRole("combobox", { name: "Text style: Big gold line (English)", exact: true }).selectOption("capitalize");
    await expect(pageForm.field("Big gold line · English")).toHaveValue("Built To Last");
    await pageForm.field("Big gold line · Georgian").fill("აშენებულია სამუდამოდ");
    await page.getByRole("combobox", { name: "Text style: Big gold line (Georgian)", exact: true }).selectOption("upper");
    await page.screenshot({ path: test.info().outputPath("form.png") });
    await pageForm.save();

    await visitor.goto("/en");
    await expect(visitor.getByText("Built To Last", { exact: true })).toBeVisible();
    await visitor.screenshot({ path: test.info().outputPath("site-en.png") });
    await visitor.goto("/ka");
    await expect(visitor.getByText("ᲐᲨᲔᲜᲔᲑᲣᲚᲘᲐ ᲡᲐᲛᲣᲓᲐᲛᲝᲓ", { exact: true })).toBeVisible();
    await visitor.screenshot({ path: test.info().outputPath("site-ka.png") });

    for (const language of ["Georgian", "English", "Russian"]) await pageForm.field(`Big gold line · ${language}`).fill("");
    await pageForm.save();
    await visitor.goto("/ka");
    await expect(visitor.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(visitor.getByText("ᲐᲨᲔᲜᲔᲑᲣᲚᲘᲐ ᲡᲐᲛᲣᲓᲐᲛᲝᲓ", { exact: true })).toHaveCount(0);
  });

  test("live editor: the gold line is edited right on the page", async ({ page, liveEditor, visitor }) => {
    await liveEditor.open("/en");
    await liveEditor.language("English");
    await page.getByRole("textbox", { name: "Big gold line (English)" }).click();
    await page.getByRole("button", { name: "lowercase", exact: true }).click();
    await liveEditor.save();
    await visitor.goto("/en");
    await expect(visitor.getByText("built to last", { exact: true }).first()).toBeVisible();
  });
});
