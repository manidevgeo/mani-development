import { pageBody } from "../support/admin-api";
import { heading, marker } from "../support/factories";
import { expect, test } from "../support/fixtures";

/**
 * What protects the admin while restoring (test design E-04, E-05, E-08; spec CAP-7,
 * restore-rules §2 and §3).
 */

test.describe("restore guards", () => {
  test("E-05 live editor: loading over unsaved edits asks first; Cancel keeps them, Discard shows the loaded text", async ({ adminApi, liveEditor, history, page }) => {
    // Given About saved with a known headline
    const saved = marker("saved headline");
    const about = await adminApi.builtIn("about");
    await adminApi.save(about.id, pageBody(about, { headlineEn: saved }));

    // And an unsaved edit typed into the headline
    await liveEditor.open("/en/about");
    await liveEditor.language("English");
    await liveEditor.headline().click();
    await page.keyboard.press("End");
    await page.keyboard.type(" unsaved");
    await expect(liveEditor.headline()).toHaveText(`${saved} unsaved`);

    // When the admin loads a version, then they are asked first
    await liveEditor.openHistory();
    await history.load(0);
    await expect(history.discardPrompt).toBeVisible();

    // Cancel keeps the edit
    await history.discardPrompt.getByRole("button", { name: "Cancel" }).click();
    await expect(liveEditor.headline()).toHaveText(`${saved} unsaved`);

    // Discard and load shows the loaded text straight away (regression: it once kept the typed text)
    await history.load(0);
    await history.discardPrompt.getByRole("button", { name: "Discard and load" }).click();
    await history.expectClosed();
    await expect(liveEditor.headline()).toHaveText(saved);
  });

  test("E-05 admin form: loading over unsaved edits asks first, and Cancel keeps them", async ({ makePage, pageForm, history }) => {
    const page = await makePage();
    const edit = marker("unsaved title");
    await pageForm.open(page.id);
    await pageForm.field("Title · English").fill(edit);

    await pageForm.openHistory();
    await history.load(0);
    await expect(history.discardPrompt).toBeVisible();
    await history.discardPrompt.getByRole("button", { name: "Cancel" }).click();

    await expect(pageForm.field("Title · English")).toHaveValue(edit);
  });

  test("E-04: a version whose photo was deleted loads without it, says so, and saves", async ({ adminApi, makePage, makePhoto, pageForm, history, visitor }) => {
    // Given a version with a photo section, a later version without it, and the photo deleted
    const photo = await makePhoto(`e2e-${Date.now()}.png`);
    const title = marker("heading");
    const page = await makePage({ blocks: [heading(title), { type: "image", mediaId: photo.id, captionKa: "E2E" }] });
    await adminApi.save(page.id, pageBody(page, { blocks: [heading(title)] }));
    await adminApi.deleteMedia(photo.id);

    // When the admin loads the version with the photo
    await pageForm.open(page.id);
    await pageForm.openHistory();
    await history.load(1);
    await history.expectClosed();

    // Then the notice names the photo and the section that was left out
    await expect(pageForm.restoreNotice()).toContainText(photo.filename);
    await expect(pageForm.restoreNotice()).toContainText("Section 2 (Image) was left out: its photo was deleted.");

    // And it saves, with no broken photo on the website
    await pageForm.save();
    await visitor.goto(`/en/${page.slug}`);
    await expect(visitor.getByRole("heading", { name: title })).toBeVisible();
    await expect(visitor.locator("main img")).toHaveCount(0);
  });

  test("E-08: when the history route is missing (split deploy), the panel says so and the editor keeps working", async ({ makePage, pageForm, page }) => {
    const custom = await makePage();
    await page.route("**/api/admin/pages/*/versions", (route) =>
      route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "NOT_FOUND", message: "Not found" } }) }),
    );
    await pageForm.open(custom.id);
    await pageForm.openHistory();

    await expect(page.getByRole("dialog", { name: "Page history" })).toContainText("History isn't available yet.");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });
});
