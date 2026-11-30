import { pageBody } from "../support/admin-api";
import { marker } from "../support/factories";
import { expect, test } from "../support/fixtures";

/** Resetting a built-in page to its original launch version (test design E-03, E-07; spec CAP-6). */

test.describe("reset to original", () => {
  test("E-03 live editor: an edited About goes back to its original, and History labels the restore", async ({ adminApi, liveEditor, history, visitor }) => {
    // Given About with an accidental headline and half its sections gone
    const about = await adminApi.builtIn("about");
    const original = (await adminApi.original(about.id)).content;
    await adminApi.save(about.id, pageBody(about, { headlineEn: marker("broken headline"), blocks: pageBody(about).blocks.slice(0, 3) }));

    // When the admin resets it in the live editor and saves
    await liveEditor.open("/en/about");
    await liveEditor.language("English");
    await liveEditor.openHistory();
    await history.resetToOriginal();
    await history.expectClosed();
    await expect(liveEditor.headline()).toHaveText(String(original.headlineEn));
    await liveEditor.save();

    // Then visitors see the original, with all its sections, and History says where it came from
    await visitor.goto("/en/about");
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(String(original.headlineEn));
    expect((await adminApi.page(about.id)).blocks.map((b) => b.type)).toEqual(original.blocks.map((b) => b.type));
    expect((await adminApi.versions(about.id)).items[0]?.restoredFrom).toEqual({ kind: "original" });
  });

  test("E-03 admin form: About resets from the form too", async ({ adminApi, pageForm, history }) => {
    const about = await adminApi.builtIn("about");
    const original = (await adminApi.original(about.id)).content;
    await adminApi.save(about.id, pageBody(about, { headlineEn: marker("broken headline") }));

    await pageForm.open(about.id);
    await pageForm.openHistory();
    await history.resetToOriginal();
    await history.expectClosed();
    await expect(pageForm.field("Headline · English")).toHaveValue(String(original.headlineEn));
    await pageForm.save();

    expect((await adminApi.page(about.id)).headlineEn).toBe(original.headlineEn);
    expect((await adminApi.versions(about.id)).items[0]?.restoredFrom).toEqual({ kind: "original" });
  });

  test("E-03 custom page: neither editor offers Reset to original", async ({ makePage, pageForm, liveEditor, history }) => {
    const custom = await makePage();

    await pageForm.open(custom.id);
    await pageForm.openHistory();
    await expect(history.dialog.getByRole("button", { name: /^Load / }).first()).toBeVisible();
    await expect(history.resetButton()).toHaveCount(0);
    await expect(history.dialog).not.toContainText("Original launch version");

    await liveEditor.open(`/en/${custom.slug}`);
    await liveEditor.openHistory();
    await expect(history.dialog.getByRole("button", { name: /^Load / }).first()).toBeVisible();
    await expect(history.resetButton()).toHaveCount(0);
  });

  test("E-07: resetting Home keeps its opening (hero) first, and the save goes through", async ({ adminApi, liveEditor, history, visitor }) => {
    // Given Home with a changed hero title
    const home = await adminApi.builtIn("home");
    const original = (await adminApi.original(home.id)).content;
    const blocks = pageBody(home).blocks;
    blocks[0] = { ...blocks[0]!, titleEn: marker("broken hero") };
    await adminApi.save(home.id, pageBody(home, { blocks }));

    // When the admin resets Home in the live editor and saves
    await liveEditor.open("/en");
    await liveEditor.openHistory();
    await history.resetToOriginal();
    await history.expectClosed();
    await liveEditor.save();

    // Then the hero is still first, with its original title, on the page and in the data
    const saved = await adminApi.page(home.id);
    expect(saved.blocks[0]?.type).toBe("hero");
    expect(saved.blocks[0]?.titleEn).toBe(original.blocks[0]?.titleEn);
    await visitor.goto("/en");
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(String(original.blocks[0]?.titleEn));
  });
});
