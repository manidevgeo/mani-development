import { expect, test } from "../support/fixtures";

/** Every text written in Georgian or English can be written in Hebrew, numbers and links included. */
test.describe("Hebrew beside every text", () => {
  test.beforeEach(({ adminApi }) => adminApi.addHebrew());

  test("built-in pages: no Hebrew box is locked where there is a text", async ({ page, pageForm, adminApi }) => {
    test.setTimeout(120_000);
    for (const key of ["home", "about", "services", "contact"] as const) {
      await pageForm.open((await adminApi.builtIn(key)).id);
      const hebrew = page.locator("[role=group] :is(input, textarea)[lang=he]");
      await expect(hebrew.first()).toBeVisible();
      const locked = () =>
        hebrew.evaluateAll((boxes) =>
          (boxes as HTMLInputElement[])
            .filter((box) => {
              const group = box.closest("[role=group]")!;
              const written = (lang: string) => (group.querySelector(`:is(input, textarea)[lang=${lang}]`) as HTMLInputElement).value.trim();
              return box.disabled && (written("ka") || written("en"));
            })
            .map((box) => box.labels?.[0]?.textContent),
        );
      // The translations are looked up after the form opens.
      await page.waitForLoadState("networkidle");
      expect(await locked(), key).toEqual([]);
      expect(await hebrew.count(), key).toBeGreaterThan(2);
    }
  });

  test("a number gets a Hebrew text of its own, and Hebrew visitors see it", async ({ page, pageForm, makePage, visitor }) => {
    const n = `${Date.now() % 100000}+`;
    const made = await makePage({ blocks: [{ type: "stats", items: [{ valueKa: n, labelKa: "წელი", labelEn: "Years" }] }] });
    await pageForm.open(made.id);
    const box = page.locator(`[role=group]:has(> div input[lang=ka][value="${n}"]) input[lang=he]`).last();
    await expect(box).toBeEnabled();
    await box.fill("מעל עשר");
    await page.screenshot({ path: test.info().outputPath("form.png"), fullPage: true });
    await pageForm.save();
    await visitor.goto(`/he/${made.slug}`);
    await expect(visitor.getByText("מעל עשר")).toBeVisible();
    await visitor.goto(`/en/${made.slug}`);
    await expect(visitor.getByText(n)).toBeVisible();
    await expect(visitor.getByText("מעל עשר")).toHaveCount(0);
  });
});
