import { pageBody } from "../support/admin-api";
import { heading, marker } from "../support/factories";
import { expect, test } from "../support/fixtures";

/**
 * Loading and restoring saved versions (test design E-01, E-02, E-06; spec CAP-4, CAP-5, CAP-8).
 * Setup goes through the API; every check of what the admin and the visitor see goes through
 * the real browser.
 */

test.describe("restoring a saved version", () => {
  test("E-01: the live editor restores About only on Save, and the restore can be undone", async ({ adminApi, liveEditor, history, visitor }) => {
    // Given About saved with a good headline, then with an accidental one
    const good = marker("good headline");
    const bad = marker("accidental headline");
    const about = await adminApi.builtIn("about");
    await adminApi.save(about.id, pageBody(about, { headlineEn: good }));
    await adminApi.save(about.id, pageBody(await adminApi.page(about.id), { headlineEn: bad }));
    await visitor.goto("/en/about");
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(bad);

    // When the admin loads the earlier save in the live editor
    await liveEditor.open("/en/about");
    await liveEditor.language("English");
    await liveEditor.openHistory();
    await expect(history.dialog).toContainText("Saved");
    await history.load(1);
    await history.expectClosed();

    // Then the editor shows it, and visitors still see the live page
    await expect(liveEditor.headline()).toHaveText(good);
    await expect(liveEditor.unsavedChanges()).toBeVisible();
    await visitor.reload();
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(bad);

    // When the admin saves, then visitors see it within seconds and History records a restore
    await liveEditor.save();
    await expect
      .poll(async () => (await visitor.reload(), visitor.getByRole("heading", { level: 1 }).innerText()), { timeout: 5_000 })
      .toBe(good);
    const [restored] = (await adminApi.versions(about.id)).items;
    expect(restored?.restoredFrom?.kind).toBe("version");

    // And loading the entry that was newest before the restore, then saving, undoes it
    await liveEditor.open("/en/about");
    await liveEditor.language("English");
    await liveEditor.openHistory();
    await expect((await history.entryLabels())[0]).toMatch(/^Restored from /);
    await history.load(1);
    await expect(liveEditor.headline()).toHaveText(bad);
    await liveEditor.save();
    await expect
      .poll(async () => (await visitor.reload(), visitor.getByRole("heading", { level: 1 }).innerText()), { timeout: 5_000 })
      .toBe(bad);
  });

  test("E-02: the admin form restores a custom page's content and leaves its menu, address and publish state alone", async ({ adminApi, makePage, pageForm, history, visitor }) => {
    // Given a custom page in the top menu, saved once more with a changed section
    const page = await makePage({ menu: { labelKa: null, labelEn: null, labelRu: null, header: { show: true, position: null }, footer: { show: false, position: null } } });
    const firstHeading = String(page.blocks[0]?.textEn);
    const changed = marker("changed heading");
    await adminApi.save(page.id, pageBody(page, { blocks: [heading(changed)] }));
    const navBefore = await adminApi.navigation();
    const before = await adminApi.page(page.id);

    // When the admin loads the first version in the form and saves
    await pageForm.open(page.id);
    await pageForm.openHistory();
    await history.load(1);
    await history.expectClosed();
    await expect(pageForm.field("Heading · English")).toHaveValue(firstHeading);
    await expect(pageForm.unsavedNote()).toBeVisible();
    await pageForm.save();

    // Then the page shows the first version, and nothing else about it changed
    await visitor.goto(`/en/${page.slug}`);
    await expect(visitor.getByRole("heading", { name: firstHeading })).toBeVisible();
    const after = await adminApi.page(page.id);
    expect({ slug: after.slug, isPublished: after.isPublished, menu: after.menu }).toEqual({ slug: before.slug, isPublished: before.isPublished, menu: before.menu });
    expect(await adminApi.navigation()).toEqual(navBefore);
    expect((await adminApi.versions(page.id)).items[0]?.restoredFrom?.kind).toBe("version");
  });

  test("E-06: a version that differs only in SEO can be restored from the live editor", async ({ adminApi, makePage, liveEditor, history, visitor }) => {
    // Given a page saved with one SEO title, then another
    const page = await makePage();
    const wanted = marker("SEO title");
    await adminApi.save(page.id, pageBody(page, { seo: { ...page.seo, titleEn: wanted } }));
    await adminApi.save(page.id, pageBody(page, { seo: { ...page.seo, titleEn: marker("other SEO title") } }));

    // When the admin loads the version with the wanted title in the live editor
    await liveEditor.open(`/en/${page.slug}`);
    await liveEditor.openHistory();
    await history.load(1);
    await history.expectClosed();

    // Then Save is offered although nothing visible changed, and saving publishes the SEO title
    await expect(liveEditor.unsavedChanges()).toBeVisible();
    await liveEditor.save();
    await expect.poll(async () => (await visitor.goto(`/en/${page.slug}`), visitor.title()), { timeout: 5_000 }).toContain(wanted);
  });
});
