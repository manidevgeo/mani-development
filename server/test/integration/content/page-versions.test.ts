import { Writable } from "node:stream";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { runBootSteps } from "../../../src/boot.js";
import { createLogger } from "../../../src/lib/logger.js";
import { sameSnapshot, snapshotOf, withBlocks } from "../../../src/modules/pages/versions.js";
import { buildTestApp } from "../../helpers/app.js";
import { createTestAdmin, minutes, signIn, testClock } from "../../helpers/auth.js";
import { paragraph, uploadImage } from "../../helpers/content.js";
import { resetDb, sql, withDelay, withFault, withTrigger } from "../../helpers/db.js";
import * as make from "../../helpers/fixtures.js";

/** Page version history over HTTP and a real database (test design I-01 to I-12, I-19 to I-35, I-39). */

const refreshes: string[][] = [];
const { app, db, close } = buildTestApp({
  revalidator: async (tags) => {
    refreshes.push([...tags]);
  },
});
const prisma = db.prisma;
afterAll(close);
let cookie: string;
beforeEach(async () => {
  await resetDb();
  await createTestAdmin(prisma);
  cookie = await signIn(app);
  refreshes.length = 0;
});

const ORIGIN = "https://www.example.test";
type Method = "get" | "post" | "put" | "delete";
const send = (method: Method, path: string, body?: object) => {
  const req = request(app)[method](path).set("Origin", ORIGIN).set("Cookie", cookie);
  return body === undefined ? req : req.send(body);
};

const page = (overrides: Record<string, unknown> = {}) => ({
  slug: "warranty",
  titleKa: "გარანტია",
  titleEn: "Warranty",
  introKa: "შესავალი",
  isPublished: true,
  blocks: [] as object[],
  ...overrides,
});

const heading = (textKa: string) => ({ type: "heading", level: 2, textKa });

async function createPage(overrides: Record<string, unknown> = {}) {
  const res = await send("post", "/api/admin/pages", page(overrides));
  expect(res.status).toBe(201);
  return res.body as { id: string };
}

const systemPage = async (key: string) => prisma.page.findFirstOrThrow({ where: { systemKey: key as never } });
const entries = (pageId: string) => prisma.pageVersion.findMany({ where: { pageId }, orderBy: { seq: "asc" } });
const canonical = async (pageId: string) => snapshotOf(await prisma.page.findUniqueOrThrow({ where: { id: pageId }, include: withBlocks }));
const navigation = () => sql("SELECT * FROM navigation_items ORDER BY id");
const counts = async () => ({
  pages: await prisma.page.count(),
  blocks: await prisma.contentBlock.count(),
  versions: await prisma.pageVersion.count(),
  navigation: await prisma.navigationItem.count(),
  activity: await prisma.activityLog.count(),
});

/** A section from the admin API, as the editors send it back: no id, no previews. */
function inputOf(block: Record<string, unknown>): Record<string, unknown> {
  const rest = { ...block };
  for (const key of ["id", "image", "images"]) delete rest[key];
  if (rest.type === "cards") rest.items = (rest.items as Record<string, unknown>[]).map(({ image: _i, ...item }) => item);
  if (rest.type === "columns") {
    rest.columns = (rest.columns as { items: Record<string, unknown>[] }[]).map((c) => ({ items: c.items.map(({ image: _i, ...item }) => item) }));
  }
  return rest;
}

const TEXTS = ["titleKa", "titleEn", "titleRu", "introKa", "introEn", "introRu", "eyebrowKa", "eyebrowEn", "eyebrowRu", "headlineKa", "headlineEn", "headlineRu"];
const pick = (from: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.map((k) => [k, from[k]]));

/** The admin form's body for a page as GET /api/admin/pages/:id returns it (menu and SEO included). */
function formBody(p: Record<string, unknown>) {
  return { slug: p.slug, isPublished: p.isPublished, ...pick(p, TEXTS), style: p.style, seo: p.seo, menu: p.menu, blocks: (p.blocks as Record<string, unknown>[]).map(inputOf) };
}

/** What an editor sends after loading a version: the page's own address and publish state, the version's content. */
function restoreBody(current: { slug: string; isPublished: boolean }, loaded: { source: { id: string }; content: Record<string, unknown> }) {
  const c = loaded.content;
  return {
    slug: current.slug,
    isPublished: current.isPublished,
    ...pick(c, TEXTS),
    style: c.style,
    seo: c.seo,
    blocks: (c.blocks as Record<string, unknown>[]).map(inputOf),
    restoredFrom: loaded.source.id,
  };
}

async function loadVersion(pageId: string, versionId: string) {
  const res = await send("get", `/api/admin/pages/${pageId}/versions/${versionId}`);
  expect(res.status).toBe(200);
  return res.body as { source: { kind: string; id: string; at: string }; content: Record<string, unknown>; notice: Record<string, unknown[]> };
}

describe("every save keeps an entry", () => {
  it("I-01: a PUT adds exactly one save entry equal to the page afterwards, with the author and time", async () => {
    const created = await createPage();
    const before = Date.now();

    const res = await send("put", `/api/admin/pages/${created.id}`, page({ titleEn: "Changed", blocks: [heading("ერთი")] }));

    const after = Date.now();
    expect(res.status).toBe(200);
    const rows = await entries(created.id);
    expect(rows.map((r) => [r.seq, r.kind])).toEqual([
      [1, "save"],
      [2, "save"],
    ]);
    const newest = rows[1]!;
    expect(sameSnapshot(newest.content, await canonical(created.id))).toBe(true);
    const admin = await prisma.adminUser.findFirstOrThrow();
    expect(newest).toMatchObject({ authorId: admin.id, authorName: "Site Admin", restoredFrom: null, restoredFromAt: null });
    expect(newest.createdAt.getTime()).toBeGreaterThanOrEqual(before - 5);
    expect(newest.createdAt.getTime()).toBeLessThanOrEqual(after + 5);

    const list = await send("get", `/api/admin/pages/${created.id}/versions`);
    expect(list.body.items.map((i: { seq: number }) => i.seq)).toEqual([2, 1]);
  });

  it("I-02: creating a page makes entry 1, a save", async () => {
    const created = await createPage({ blocks: [heading("ერთი")] });

    const rows = await entries(created.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ seq: 1, kind: "save", authorName: "Site Admin" });
    expect(sameSnapshot(rows[0]!.content, await canonical(created.id))).toBe(true);
  });

  it("I-03: the first save of a page with no history keeps the state before it as the starting entry", async () => {
    const about = await systemPage("about");
    const startState = await canonical(about.id);
    const current = (await send("get", `/api/admin/pages/${about.id}`)).body;

    const res = await send("put", `/api/admin/pages/${about.id}`, { ...formBody(current), titleEn: "About us, edited" });

    expect(res.status).toBe(200);
    const rows = await entries(about.id);
    expect(rows.map((r) => [r.seq, r.kind, r.authorName])).toEqual([
      [1, "start", null],
      [2, "save", "Site Admin"],
    ]);
    expect(sameSnapshot(rows[0]!.content, startState)).toBe(true);
    expect((rows[1]!.content as { page: { titleEn: string } }).page.titleEn).toBe("About us, edited");
  });

  it("I-04: a refused save leaves the page and its history as they were", async () => {
    const created = await createPage({ blocks: [heading("ერთი")] });
    await createPage({ slug: "other", titleKa: "სხვა" });
    const pending = await make.media(prisma, { status: "PENDING" });
    const state = await canonical(created.id);
    const before = await counts();

    const cases: [object, number, string][] = [
      [page({ titleKa: "" }), 400, "VALIDATION_FAILED"],
      [page({ blocks: [{ type: "hero", titleKa: "გმირი" }] }), 400, "VALIDATION_FAILED"],
      [page({ blocks: [{ type: "image", mediaId: pending.id }] }), 422, "INVALID_REFERENCE"],
      [page({ slug: "other" }), 409, "SLUG_TAKEN"],
    ];
    for (const [body, status, code] of cases) {
      const res = await send("put", `/api/admin/pages/${created.id}`, body);
      expect({ status: res.status, code: res.body.error?.code }).toEqual({ status, code });
    }
    const unknown = await send("put", "/api/admin/pages/00000000-0000-7000-8000-000000000000", page());
    expect(unknown.status).toBe(404);

    expect(await counts()).toEqual(before);
    expect(sameSnapshot(await canonical(created.id), state)).toBe(true);
  });

  it("I-05: a database failure while writing history or sections rolls the whole save back", async () => {
    const created = await createPage({ blocks: [heading("ერთი")] });
    const about = await systemPage("about");
    const state = await canonical(created.id);
    const aboutState = await canonical(about.id);
    const before = await counts();
    refreshes.length = 0;

    const historyFails = await withFault("page_versions", () => send("put", `/api/admin/pages/${created.id}`, page({ titleKa: "ახალი" })));
    const sectionFails = await withFault("content_blocks", () => send("put", `/api/admin/pages/${created.id}`, page({ titleKa: "ახალი", blocks: [heading("ორი")] })));
    // A page with no history yet: the starting entry goes too.
    const aboutBody = formBody((await send("get", `/api/admin/pages/${about.id}`)).body);
    const firstSaveFails = await withFault("content_blocks", () => send("put", `/api/admin/pages/${about.id}`, aboutBody));

    expect([historyFails.status, sectionFails.status, firstSaveFails.status]).toEqual([500, 500, 500]);
    expect(await counts()).toEqual(before);
    expect(sameSnapshot(await canonical(created.id), state)).toBe(true);
    expect(sameSnapshot(await canonical(about.id), aboutState)).toBe(true);
    expect(refreshes).toEqual([]);
  });

  it("I-06: when the activity line can't be written after the save, the answer is still success", async () => {
    const created = await createPage();

    const res = await withFault("activity_log", () => send("put", `/api/admin/pages/${created.id}`, page({ titleKa: "ახალი" })));

    expect(res.status).toBe(200);
    expect(res.body.titleKa).toBe("ახალი");
    expect((await entries(created.id)).map((r) => r.seq)).toEqual([1, 2]);
  });

  it("I-06 for POST: a new page is created and answered 201 even when its activity line fails", async () => {
    const res = await withFault("activity_log", () => send("post", "/api/admin/pages", page({ blocks: [heading("ერთი")] })));

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ slug: "warranty", titleKa: "გარანტია", blocks: [{ type: "heading", textKa: "ერთი" }] });
    const rows = await entries(res.body.id);
    expect(rows.map((r) => [r.seq, r.kind])).toEqual([[1, "save"]]);
  });

  it("I-07: a live-editor save (no SEO, no menu) keeps the stored SEO in its entry; a restore from it brings the SEO back", async () => {
    const created = await createPage();
    const seo = { titleKa: "SEO სათაური", descriptionKa: "აღწერა", robotsIndex: false };
    await send("put", `/api/admin/pages/${created.id}`, page({ seo }));
    const withSeo = (await entries(created.id)).at(-1)!;

    await send("put", `/api/admin/pages/${created.id}`, page({ titleEn: "Live edit" }));
    const live = (await entries(created.id)).at(-1)!;
    expect((live.content as { seo: object }).seo).toMatchObject(seo);

    await send("put", `/api/admin/pages/${created.id}`, page({ seo: { titleKa: "" } }));
    const loaded = await loadVersion(created.id, withSeo.id);
    const restored = await send("put", `/api/admin/pages/${created.id}`, restoreBody({ slug: "warranty", isPublished: true }, loaded));

    expect(restored.status).toBe(200);
    expect(restored.body.seo).toMatchObject(seo);
  });

  it("I-08: every section type, with photos, comes back exactly after load and save", async () => {
    const [a, b, c] = [await uploadImage(app, cookie, "a.png"), await uploadImage(app, cookie, "b.png"), await uploadImage(app, cookie, "c.png")];
    const t3 = (name: string, ka: string) => ({ [`${name}Ka`]: ka, [`${name}En`]: `${name} en`, [`${name}Ru`]: null });
    const blocks = [
      { ...heading("სათაური"), textEn: "Title", style: { align: "center", surface: "night" } },
      { type: "text", docKa: paragraph("ტექსტი"), docEn: paragraph("Text") },
      { type: "image", mediaId: a.id, captionKa: "ფოტო" },
      { type: "banner", mediaId: b.id, titleKa: "ბანერი", buttonLabelKa: "კონტაქტი", buttonHref: "/contact" },
      { type: "gallery", mediaIds: [a.id, b.id, c.id] },
      { type: "textImage", mediaId: c.id, imageSide: "right", titleKa: "სათაური", docKa: paragraph("ტექსტი") },
      { type: "cards", titleKa: "ბარათები", items: [{ titleKa: "ერთი", textKa: "ა", mediaId: a.id }, { titleKa: "ორი", textKa: "" }] },
      { type: "button", items: [{ labelKa: "დარეკე", href: "tel:+995555", look: "secondary", newTab: false }] },
      { type: "list", ordered: true, items: [{ textKa: "ერთი" }, { textKa: "ორი", textEn: "Two" }] },
      { type: "quote", textKa: "ციტატა", sourceKa: "ავტორი" },
      { type: "divider", variant: "line", size: "small" },
      { type: "video", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", captionKa: "ვიდეო" },
      { type: "embed", url: "https://www.google.com/maps/embed?pb=abc", titleKa: "რუკა", height: "medium" },
      {
        type: "columns",
        columns: [
          { items: [heading("სვეტი"), { type: "image", mediaId: b.id, captionKa: null }] },
          { items: [{ type: "text", docKa: paragraph("ა") }, { type: "list", ordered: false, items: [{ textKa: "x" }] }] },
        ],
      },
      { type: "feature", imageSide: "left", mediaId: a.id, ...t3("title", "ისტორია"), docKa: paragraph("ა"), look: "teaser", points: [{ titleKa: "ა", bodyKa: "ბ" }], stats: [{ valueKa: "17", labelKa: "წელი" }], linkLabelKa: "მეტი", linkHref: "/about" },
      { type: "feature", imageSide: "right", imageKey: "drawings", titleKa: "ნახაზები", docKa: paragraph("ა") },
      { type: "points", ...t3("title", "პრინციპები"), layout: "side", look: "tiles", items: [{ titleKa: "ა", bodyKa: "ბ" }] },
      { type: "stats", labelKa: "ციფრები", items: [{ valueKa: "17", labelKa: "წელი" }] },
      { type: "steps", titleKa: "ნაბიჯები", marker: "number", items: [{ titleKa: "ერთი", bodyKa: "ა" }] },
      { type: "faq", titleKa: "კითხვები", items: [{ qKa: "რა?", aKa: "ეს." }] },
      { type: "team", titleKa: "გუნდი" },
      { type: "servicesList" },
      { type: "slider" },
      { type: "servicesOverview", titleKa: "სერვისები", mediaId: c.id },
      { type: "featuredProjects", titleKa: "პროექტები" },
      { type: "testimonials", eyebrowKa: "შეფასებები" },
      { type: "reviews", titleKa: "მიმოხილვები" },
      { type: "projectsExplorer" },
      { type: "contact", formTitleKa: "მოგვწერეთ" },
    ];
    const created = await createPage({ blocks, style: { accent: "#aa3300" }, seo: { titleKa: "SEO", ogImageId: b.id } });
    const saved = await canonical(created.id);
    const first = (await entries(created.id))[0]!;
    await send("put", `/api/admin/pages/${created.id}`, page({ blocks: [] }));

    const loaded = await loadVersion(created.id, first.id);
    expect(loaded.notice).toEqual({ missingMedia: [], omitted: [], trimmed: [] });
    const res = await send("put", `/api/admin/pages/${created.id}`, restoreBody({ slug: "warranty", isPublished: true }, loaded));

    expect(res.status).toBe(200);
    expect(sameSnapshot(await canonical(created.id), saved)).toBe(true);
    expect(saved.blocks).toHaveLength(blocks.length);
  });

  it("I-09: a built-in page as the migrations made it and the same page saved from the admin form are the same snapshot", async () => {
    for (const key of ["home", "about", "services", "contact"]) {
      const p = await systemPage(key);
      const migrated = await canonical(p.id);
      const current = (await send("get", `/api/admin/pages/${p.id}`)).body;

      const res = await send("put", `/api/admin/pages/${p.id}`, formBody(current));

      expect({ key, status: res.status }).toEqual({ key, status: 200 });
      expect({ key, same: sameSnapshot(await canonical(p.id), migrated) }).toEqual({ key, same: true });
      const [start, save] = await entries(p.id);
      expect(sameSnapshot(start!.content, save!.content)).toBe(true);
    }
  });
});

describe("only the 20 newest entries stay", () => {
  it("I-10: 55 saves of one page keep its 20 newest and leave another page's history alone", async () => {
    const a = await createPage();
    const b = await createPage({ slug: "b", titleKa: "ბ" });
    for (let i = 0; i < 2; i += 1) await send("put", `/api/admin/pages/${b.id}`, page({ slug: "b", titleKa: `ბ ${i}` }));
    const bBefore = await entries(b.id);

    for (let i = 2; i <= 55; i += 1) {
      const res = await send("put", `/api/admin/pages/${a.id}`, page({ titleKa: `ვერსია ${i}` }));
      expect(res.status).toBe(200);
    }

    const rows = await entries(a.id);
    expect(rows.map((r) => r.seq)).toEqual(Array.from({ length: 20 }, (_, i) => 36 + i));
    expect((rows.at(-1)!.content as { page: { titleKa: string } }).page.titleKa).toBe("ვერსია 55");
    expect(await entries(b.id)).toEqual(bBefore);
  }, 60_000);

  it("I-11: 19, 20 and 21 entries leave 19, 20 and 20", async () => {
    const created = await createPage();
    const sizes: number[] = [];
    for (let seq = 2; seq <= 21; seq += 1) {
      await send("put", `/api/admin/pages/${created.id}`, page({ titleKa: `ვერსია ${seq}` }));
      if (seq >= 19) sizes.push((await entries(created.id)).length);
    }

    expect(sizes).toEqual([19, 20, 20]);
    expect((await entries(created.id))[0]!.seq).toBe(2);
  }, 30_000);

  it("I-12: with gaps in the numbering, the 20 newest still stay", async () => {
    const created = await createPage();
    for (let seq = 2; seq <= 10; seq += 1) await send("put", `/api/admin/pages/${created.id}`, page({ titleKa: `ვერსია ${seq}` }));
    await sql("DELETE FROM page_versions WHERE page_id = $1 AND seq IN (3, 4, 7)", [created.id]);

    for (let seq = 11; seq <= 30; seq += 1) await send("put", `/api/admin/pages/${created.id}`, page({ titleKa: `ვერსია ${seq}` }));

    expect((await entries(created.id)).map((r) => r.seq)).toEqual(Array.from({ length: 20 }, (_, i) => 11 + i));
  }, 30_000);
});

describe("reading history", () => {
  it("I-19: the list is newest first, with the fixed fields and never the content", async () => {
    const created = await createPage();
    await send("put", `/api/admin/pages/${created.id}`, page({ titleKa: "ორი" }));
    const first = (await entries(created.id))[0]!;
    const loaded = await loadVersion(created.id, first.id);
    await send("put", `/api/admin/pages/${created.id}`, restoreBody({ slug: "warranty", isPublished: true }, loaded));

    const res = await send("get", `/api/admin/pages/${created.id}/versions`);

    expect(res.status).toBe(200);
    expect(res.body.hasOriginal).toBe(false);
    expect(res.body.items).toEqual([
      { id: expect.any(String), seq: 3, kind: "save", createdAt: expect.any(String), authorName: "Site Admin", restoredFrom: { kind: "version", at: first.createdAt.toISOString() } },
      { id: expect.any(String), seq: 2, kind: "save", createdAt: expect.any(String), authorName: "Site Admin", restoredFrom: null },
      { id: first.id, seq: 1, kind: "save", createdAt: first.createdAt.toISOString(), authorName: "Site Admin", restoredFrom: null },
    ]);
    expect(JSON.stringify(res.body)).not.toContain("content");
  });

  it("I-20: loading a version writes nothing and refreshes nothing on the website", async () => {
    const created = await createPage({ blocks: [heading("ერთი")] });
    await send("put", `/api/admin/pages/${created.id}`, page({ blocks: [heading("ორი")] }));
    const first = (await entries(created.id))[0]!;
    const before = { counts: await counts(), row: await prisma.page.findUniqueOrThrow({ where: { id: created.id } }), nav: await navigation() };
    const publicBefore = (await request(app).get("/api/public/pages/warranty")).body;
    refreshes.length = 0;

    const loaded = await loadVersion(created.id, first.id);
    await send("get", `/api/admin/pages/${created.id}/versions`);

    expect(loaded.content.blocks).toMatchObject([{ type: "heading", textKa: "ერთი" }]);
    expect(await counts()).toEqual(before.counts);
    expect((await prisma.page.findUniqueOrThrow({ where: { id: created.id } })).updatedAt).toEqual(before.row.updatedAt);
    expect(await navigation()).toEqual(before.nav);
    expect(refreshes).toEqual([]);
    expect((await request(app).get("/api/public/pages/warranty")).body).toEqual(publicBefore);
  });

  it("I-21: another page's version and an unknown id are not found; a malformed id is refused", async () => {
    const a = await createPage();
    const b = await createPage({ slug: "b", titleKa: "ბ" });
    const bEntry = (await entries(b.id))[0]!;

    const other = await send("get", `/api/admin/pages/${a.id}/versions/${bEntry.id}`);
    const unknown = await send("get", `/api/admin/pages/${a.id}/versions/00000000-0000-7000-8000-000000000000`);
    const malformed = await send("get", `/api/admin/pages/${a.id}/versions/not-an-id`);
    const noPage = await send("get", "/api/admin/pages/00000000-0000-7000-8000-000000000000/versions");

    expect([other.status, unknown.status, malformed.status, noPage.status]).toEqual([404, 404, 400, 404]);
    expect(other.body.error.code).toBe("NOT_FOUND");
  });

  it("I-22, I-23: photos deleted since a version was saved are emptied or dropped, named in the notice, and the result saves", async () => {
    type Photo = Awaited<ReturnType<typeof uploadImage>>;
    const photos: Photo[] = [];
    for (const name of ["image.png", "banner.png", "g1.png", "g2.png", "g3.png", "card.png", "share.png"]) photos.push(await uploadImage(app, cookie, name));
    const [img, ban, g1, g2, g3, card, share] = photos as [Photo, Photo, Photo, Photo, Photo, Photo, Photo];
    const blocks = [
      heading("სათაური"),
      { type: "image", mediaId: img.id },
      { type: "banner", mediaId: ban.id, titleKa: "ბანერი" },
      { type: "gallery", mediaIds: [g1.id, g2.id, g3.id] },
      { type: "cards", items: [{ titleKa: "ბარათი", mediaId: card.id }] },
    ];
    const created = await createPage({ blocks, seo: { ogImageId: share.id } });
    const v1 = (await entries(created.id))[0]!;
    await send("put", `/api/admin/pages/${created.id}`, page({ blocks: [heading("სათაური")], seo: { ogImageId: null } }));

    // I-23: a photo used only by an old version isn't "in use" and can be deleted.
    expect((await send("get", `/api/admin/media/${img.id}/usage`)).body.usedBy).toEqual([]);
    for (const gone of [img, ban, g2, card, share]) expect((await send("delete", `/api/admin/media/${gone.id}`)).status).toBe(204);

    const loaded = await loadVersion(created.id, v1.id);

    expect(loaded.notice).toEqual({
      missingMedia: [
        { id: img.id, filename: "image.png" },
        { id: ban.id, filename: "banner.png" },
        { id: g2.id, filename: "g2.png" },
        { id: card.id, filename: "card.png" },
        { id: share.id, filename: "share.png" },
      ],
      omitted: [
        { position: 1, type: "image", reason: "missing_media" },
        { position: 2, type: "banner", reason: "missing_media" },
      ],
      trimmed: [{ position: 3, type: "gallery" }],
    });
    expect(loaded.content.blocks).toMatchObject([
      { type: "heading" },
      { type: "gallery", mediaIds: [g1.id, g3.id] },
      { type: "cards", items: [{ titleKa: "ბარათი", mediaId: null, image: null }] },
    ]);
    const res = await send("put", `/api/admin/pages/${created.id}`, restoreBody({ slug: "warranty", isPublished: true }, loaded));
    expect(res.status).toBe(200);
  });

  it("a photo deleted between loading a version and saving it refuses the save with 422, changing nothing", async () => {
    const photo = await uploadImage(app, cookie, "kept.png");
    const created = await createPage({ blocks: [{ type: "image", mediaId: photo.id }] });
    const v1 = (await entries(created.id))[0]!;
    await send("put", `/api/admin/pages/${created.id}`, page({ blocks: [heading("ტექსტი")] }));
    const loaded = await loadVersion(created.id, v1.id);
    expect(loaded.notice.missingMedia).toEqual([]);
    // Meanwhile the photo is deleted (no current page uses it any more).
    expect((await send("delete", `/api/admin/media/${photo.id}`)).status).toBe(204);
    const state = await canonical(created.id);
    const before = await counts();

    const res = await send("put", `/api/admin/pages/${created.id}`, restoreBody({ slug: "warranty", isPublished: true }, loaded));

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("INVALID_REFERENCE");
    expect(await counts()).toEqual(before);
    expect(sameSnapshot(await canonical(created.id), state)).toBe(true);
  });

  it("U-07 with real rows: a photo that isn't READY, or isn't an image, counts as missing", async () => {
    const pending = await make.media(prisma, { status: "PENDING", filename: "pending.jpg" });
    const video = await make.media(prisma, { kind: "VIDEO", filename: "clip.mp4" });
    const created = await createPage();
    // Written straight into a version, as if those photos had been fine when it was saved.
    const content = { ...(await canonical(created.id)), blocks: [{ type: "gallery", mediaIds: [pending.id, video.id], style: {} }], media: { [pending.id]: "pending.jpg", [video.id]: "clip.mp4" } };
    await sql("UPDATE page_versions SET content = $1 WHERE page_id = $2", [JSON.stringify(content), created.id]);

    const loaded = await loadVersion(created.id, (await entries(created.id))[0]!.id);

    expect(loaded.notice.missingMedia).toEqual([
      { id: pending.id, filename: "pending.jpg" },
      { id: video.id, filename: "clip.mp4" },
    ]);
    expect(loaded.notice.omitted).toEqual([{ position: 0, type: "gallery", reason: "missing_media" }]);
  });

  it("refuses a version stored in an unknown format with 422", async () => {
    const created = await createPage();
    await sql(`UPDATE page_versions SET content = jsonb_set(content, '{format}', '99') WHERE page_id = $1`, [created.id]);

    const res = await send("get", `/api/admin/pages/${created.id}/versions/${(await entries(created.id))[0]!.id}`);

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("VERSION_UNREADABLE");
  });
});

describe("restoring", () => {
  it("I-24: restoring V1 and saving gives V1 with a 'restored' entry; restoring the entry that was newest undoes it", async () => {
    const created = await createPage({ blocks: [heading("V1")] });
    await send("put", `/api/admin/pages/${created.id}`, page({ titleKa: "V2", blocks: [heading("V2")] }));
    await send("put", `/api/admin/pages/${created.id}`, page({ titleKa: "V3", blocks: [heading("V3"), heading("სამი")] }));
    const [v1, , v3] = await entries(created.id);

    const res = await send("put", `/api/admin/pages/${created.id}`, restoreBody({ slug: "warranty", isPublished: true }, await loadVersion(created.id, v1!.id)));

    expect(res.status).toBe(200);
    expect(sameSnapshot(await canonical(created.id), v1!.content)).toBe(true);
    const restoredEntry = (await entries(created.id)).at(-1)!;
    expect(restoredEntry).toMatchObject({ seq: 4, restoredFrom: "version", restoredFromAt: v1!.createdAt });

    await send("put", `/api/admin/pages/${created.id}`, restoreBody({ slug: "warranty", isPublished: true }, await loadVersion(created.id, v3!.id)));
    expect(sameSnapshot(await canonical(created.id), v3!.content)).toBe(true);
    // The restore entry itself can be loaded back too.
    expect((await loadVersion(created.id, restoredEntry.id)).content.blocks).toMatchObject([{ textKa: "V1" }]);
  });

  it("I-25: restoredFrom from another page is refused; an unknown id is 'an earlier version'; POST refuses it; the body is what's saved", async () => {
    const a = await createPage();
    const b = await createPage({ slug: "b", titleKa: "ბ" });
    const bEntry = (await entries(b.id))[0]!;
    const before = await counts();

    const other = await send("put", `/api/admin/pages/${a.id}`, page({ titleKa: "სხვა", restoredFrom: bEntry.id }));
    expect(other.status).toBe(400);
    expect(other.body.error.details.fieldErrors.restoredFrom).toEqual([{ code: "unknown_restore_source" }]);
    expect(await counts()).toEqual(before);

    const unknown = await send("put", `/api/admin/pages/${a.id}`, page({ titleKa: "ახალი", restoredFrom: "00000000-0000-7000-8000-000000000000", blocks: [heading("ტანი")] }));
    expect(unknown.status).toBe(200);
    expect(unknown.body).toMatchObject({ titleKa: "ახალი", blocks: [{ textKa: "ტანი" }] });
    expect((await entries(a.id)).at(-1)).toMatchObject({ restoredFrom: "earlier", restoredFromAt: null });

    const onPost = await send("post", "/api/admin/pages", page({ slug: "c", restoredFrom: bEntry.id }));
    expect(onPost.status).toBe(400);
    expect(onPost.body.error.details.fieldErrors.restoredFrom).toEqual([{ code: "not_allowed" }]);
    const original = await send("put", `/api/admin/pages/${a.id}`, page({ restoredFrom: "original" }));
    expect(original.status).toBe(400);
  });

  it("I-26: a restore save writes 'Page restored', an ordinary save 'Page updated'", async () => {
    const created = await createPage();
    const first = (await entries(created.id))[0]!;
    await send("put", `/api/admin/pages/${created.id}`, page({ titleKa: "ორი" }));
    await send("put", `/api/admin/pages/${created.id}`, restoreBody({ slug: "warranty", isPublished: true }, await loadVersion(created.id, first.id)));
    await send("put", `/api/admin/pages/${created.id}`, page({ titleKa: "სამი", restoredFrom: "00000000-0000-7000-8000-000000000000" }));

    const lines = (await prisma.activityLog.findMany({ where: { kind: "page" }, orderBy: { createdAt: "asc" } })).map((l) => l.message);
    const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tbilisi", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(first.createdAt);
    expect(lines).toEqual([
      "Page created: გარანტია",
      "Page updated: ორი",
      `Page restored: გარანტია (from ${time})`,
      "Page restored: სამი (from an earlier version)",
    ]);
  });
});

describe("saves at the same time", () => {
  it("I-27: two saves of one page at once both succeed, as two entries; the page is the later one", async () => {
    const created = await createPage();

    const [one, two] = await withDelay("pages", 0.3, () =>
      Promise.all([
        send("put", `/api/admin/pages/${created.id}`, page({ titleKa: "ერთი", blocks: [heading("ა")] })),
        send("put", `/api/admin/pages/${created.id}`, page({ titleKa: "ორი", blocks: [heading("ა"), heading("ბ")] })),
      ]),
    );

    expect([one.status, two.status]).toEqual([200, 200]);
    const rows = await entries(created.id);
    expect(rows.map((r) => r.seq)).toEqual([1, 2, 3]);
    const later = rows[2]!.content as { page: { titleKa: string }; blocks: unknown[] };
    expect(sameSnapshot(await canonical(created.id), later)).toBe(true);
    expect((await prisma.contentBlock.count({ where: { pageId: created.id } }))).toBe(later.blocks.length);
  });

  it("I-28: a stale editor's save wins, and the save it overwrote can be restored", async () => {
    const created = await createPage({ blocks: [heading("S1")] });
    await send("put", `/api/admin/pages/${created.id}`, page({ blocks: [heading("S2")] }));
    const s2 = (await entries(created.id)).at(-1)!;

    await send("put", `/api/admin/pages/${created.id}`, page({ blocks: [heading("S1"), heading("S3")] }));
    expect((await canonical(created.id)).blocks).toMatchObject([{ textKa: "S1" }, { textKa: "S3" }]);

    await send("put", `/api/admin/pages/${created.id}`, restoreBody({ slug: "warranty", isPublished: true }, await loadVersion(created.id, s2.id)));
    expect(sameSnapshot(await canonical(created.id), s2.content)).toBe(true);
  });

  it("I-29: the start-up check alongside a save keeps both the starting state and the save", async () => {
    const about = await systemPage("about");
    const startState = await canonical(about.id);
    const body = { ...formBody((await send("get", `/api/admin/pages/${about.id}`)).body), titleEn: "Edited" };

    const [res] = await withDelay("pages", 0.2, () =>
      Promise.all([send("put", `/api/admin/pages/${about.id}`, body), runBootSteps({ prisma, logger: createLogger("silent") })]),
    );

    expect(res.status).toBe(200);
    const rows = await entries(about.id);
    expect(rows[0]!.kind).toBe("start");
    expect(sameSnapshot(rows[0]!.content, startState)).toBe(true);
    expect(rows.filter((r) => r.kind === "save")).toHaveLength(1);
    expect(sameSnapshot(rows.at(-1)!.content, await canonical(about.id))).toBe(true);
  });

  it("I-30: a history numbering conflict fails the save with 500, not 'address already used'", async () => {
    const created = await createPage();
    await createPage({ slug: "taken", titleKa: "დაკავებული" });
    const before = await counts();

    const conflict = await withTrigger(
      "page_versions",
      "BEFORE INSERT",
      "NEW.seq := (SELECT max(seq) FROM page_versions WHERE page_id = NEW.page_id); RETURN NEW",
      () => send("put", `/api/admin/pages/${created.id}`, page({ titleKa: "ახალი" })),
    );
    const slug = await send("put", `/api/admin/pages/${created.id}`, page({ slug: "taken" }));

    expect(conflict.status).toBe(500);
    expect(conflict.body.error.code).toBe("INTERNAL");
    expect(slug.status).toBe(409);
    expect(slug.body.error.code).toBe("SLUG_TAKEN");
    expect(await counts()).toEqual(before);
  });
});

describe("menus", () => {
  it("I-31: restores from the form (with its menu) and the live editor (no menu) leave every menu entry as it was", async () => {
    const created = await createPage({ menu: { header: { show: true, position: 2 }, footer: { show: true }, labelEn: "Guarantee" } });
    await send("put", `/api/admin/pages/${created.id}`, page({ blocks: [heading("ორი")] }));
    const first = (await entries(created.id))[0]!;
    const nav = await navigation();
    const current = (await send("get", `/api/admin/pages/${created.id}`)).body;

    const fromForm = await send("put", `/api/admin/pages/${created.id}`, { ...restoreBody(current, await loadVersion(created.id, first.id)), menu: current.menu });
    expect(fromForm.status).toBe(200);
    expect(await navigation()).toEqual(nav);

    const fromLive = await send("put", `/api/admin/pages/${created.id}`, restoreBody(current, await loadVersion(created.id, first.id)));
    expect(fromLive.status).toBe(200);
    expect(await navigation()).toEqual(nav);
  });

  it("I-32: a live-editor title change moves labels that followed the old title; custom labels and other pages stay", async () => {
    const created = await createPage({ menu: { header: { show: true }, footer: { show: true }, labelEn: "Guarantee" } });
    const others = await sql("SELECT * FROM navigation_items WHERE page_id IS DISTINCT FROM $1 ORDER BY id", [created.id]);

    const res = await send("put", `/api/admin/pages/${created.id}`, page({ titleKa: "ახალი სათაური", titleEn: "New title", titleRu: "Новый" }));

    expect(res.status).toBe(200);
    const mine = await prisma.navigationItem.findMany({ where: { pageId: created.id } });
    expect(mine).toHaveLength(2);
    for (const item of mine) expect(item).toMatchObject({ labelKa: "ახალი სათაური", labelEn: "Guarantee", labelRu: "Новый" });
    expect(res.body.menu).toMatchObject({ labelKa: null, labelEn: "Guarantee", labelRu: null });
    expect(await sql("SELECT * FROM navigation_items WHERE page_id IS DISTINCT FROM $1 ORDER BY id", [created.id])).toEqual(others);
  });
});

describe("access", () => {
  it("I-33: without a session every history route and a restore save answer 401", async () => {
    const created = await createPage();
    const entry = (await entries(created.id))[0]!;
    const anonymous = (method: Method, path: string, body?: object) => {
      const req = request(app)[method](path).set("Origin", ORIGIN);
      return body === undefined ? req : req.send(body);
    };

    const results = [
      await anonymous("get", `/api/admin/pages/${created.id}/versions`),
      await anonymous("get", `/api/admin/pages/${created.id}/versions/${entry.id}`),
      await anonymous("put", `/api/admin/pages/${created.id}`, page({ restoredFrom: entry.id })),
    ];

    expect(results.map((r) => r.status)).toEqual([401, 401, 401]);
    expect(await entries(created.id)).toHaveLength(1);
  });

  it("I-34: an expired session can't read history", async () => {
    const clock = testClock();
    const timed = buildTestApp({ clock, db });
    const created = await createPage();
    const staleCookie = await signIn(timed.app);
    clock.advance(minutes(24 * 60));

    const res = await request(timed.app).get(`/api/admin/pages/${created.id}/versions`).set("Cookie", staleCookie);

    expect(res.status).toBe(401);
  });
});

describe("start-up check (runBootSteps)", () => {
  function capture() {
    const lines: { level: number; msg: string; pageId?: string }[] = [];
    const stream = new Writable({
      write(chunk, _enc, done) {
        for (const line of String(chunk).split("\n").filter(Boolean)) lines.push(JSON.parse(line));
        done();
      },
    });
    return { logger: createLogger("info", stream), lines, errors: () => lines.filter((l) => l.level >= 50) };
  }

  it("I-35: gives each page one starting entry, adds nothing when nothing changed, and records a change made in SQL", async () => {
    const log = capture();
    const pages = await prisma.page.findMany();

    await runBootSteps({ prisma, logger: log.logger });

    for (const p of pages) {
      const rows = await entries(p.id);
      expect(rows.map((r) => [r.seq, r.kind])).toEqual([[1, "start"]]);
      expect(sameSnapshot(rows[0]!.content, await canonical(p.id))).toBe(true);
    }

    // Twice in a row, and twice at once: nothing more.
    await runBootSteps({ prisma, logger: log.logger });
    await Promise.all([runBootSteps({ prisma, logger: log.logger }), runBootSteps({ prisma, logger: log.logger })]);
    expect(await prisma.pageVersion.count()).toBe(pages.length);

    // A content migration changes About: one "Site update" entry.
    const about = await systemPage("about");
    await sql("UPDATE pages SET title_en = 'About (migrated)' WHERE id = $1", [about.id]);
    await runBootSteps({ prisma, logger: log.logger });
    expect((await entries(about.id)).map((r) => [r.seq, r.kind])).toEqual([
      [1, "start"],
      [2, "start"],
    ]);
    expect(log.errors()).toEqual([]);
  });

  it("I-35: a page that fails is logged at error level and the others are still done", async () => {
    const log = capture();
    const about = await systemPage("about");

    await withTrigger("page_versions", "BEFORE INSERT", `IF NEW.page_id = '${about.id}' THEN RAISE EXCEPTION 'forced'; END IF; RETURN NEW`, () =>
      runBootSteps({ prisma, logger: log.logger }),
    );

    expect(await entries(about.id)).toEqual([]);
    expect(await prisma.pageVersion.count()).toBe((await prisma.page.count()) - 1);
    expect(log.errors()).toEqual([expect.objectContaining({ pageId: about.id, level: 50 })]);
  });

  it("I-35: a slow database never holds the start past the time limit", async () => {
    const log = capture();

    const started = Date.now();
    await withTrigger("page_versions", "BEFORE INSERT", "PERFORM pg_sleep(0.4); RETURN NEW", async () => {
      await runBootSteps({ prisma, logger: log.logger, limitMs: 300 });
      expect(Date.now() - started).toBeLessThan(1_500);
      // Let the page already under way finish before the trigger goes.
      await new Promise((resolve) => setTimeout(resolve, 600));
    });

    expect(log.errors().length).toBeGreaterThanOrEqual(1);
  });
});

describe("size", () => {
  it("I-39: an entry for a 60-section page stays well under the 100 KB request limit", async () => {
    const blocks = Array.from({ length: 60 }, (_, i) => ({ type: "text", docKa: paragraph(`პარაგრაფი ${i} `.repeat(20)), docEn: paragraph(`Paragraph ${i} `.repeat(20)) }));
    const created = await createPage({ blocks });

    const [row] = await sql<{ bytes: number }>("SELECT pg_column_size(content) AS bytes FROM page_versions WHERE page_id = $1", [created.id]);
    const started = Date.now();
    await send("get", `/api/admin/pages/${created.id}/versions`);

    const bytes = row!.bytes;
    console.info(`I-39: entry for 60 sections ${bytes} bytes stored; list answered in ${Date.now() - started} ms`);
    expect(bytes).toBeLessThan(100_000);
  });
});

describe("the admin's own photos in place of icons", () => {
  it("are served with their address, count as used, survive a restore, and give way to the icon when deleted", async () => {
    const image = await uploadImage(app, cookie);
    const photo = { id: image.id, src: image.src };
    const cards = [{ source: "phone", icon: "phone" }];
    const withPhoto = [{ type: "contact", formTitleKa: "დაგვირეკეთ", cards, style: { elements: { "cards.0.icon": { photo } } } }];
    const created = await createPage({ blocks: withPhoto, style: { elements: { headline: { photo: image.id } } } });
    const iconOf = (body: { blocks: { style: { elements?: Record<string, unknown> } }[] }) => body.blocks[0]!.style.elements?.["cards.0.icon"];

    const admin = (await send("get", `/api/admin/pages/${created.id}`)).body;
    expect(iconOf(admin)).toEqual({ photo });
    const live = (await request(app).get("/api/public/pages/warranty?locale=en")).body;
    expect(iconOf(live)).toEqual({ photo });
    expect(live.style.elements.headline).toEqual({ photo });
    expect((await send("get", `/api/admin/media/${image.id}/usage`)).body.usedBy).toMatchObject([{ type: "page", id: created.id }]);
    expect((await send("delete", `/api/admin/media/${image.id}`)).status).toBe(409);

    // The page without it: the earlier version still has the photo while the library does.
    expect((await send("put", `/api/admin/pages/${created.id}`, page({ blocks: [{ ...withPhoto[0], style: {} }], style: {} }))).status).toBe(200);
    const [first] = await entries(created.id);
    expect(iconOf((await loadVersion(created.id, first!.id)).content as never)).toEqual({ photo });
    expect((await send("delete", `/api/admin/media/${image.id}`)).status).toBe(204);
    const loaded = await loadVersion(created.id, first!.id);
    expect((iconOf(loaded.content as never) as { photo?: unknown } | undefined)?.photo).toBeUndefined();
    expect(loaded.notice.missingMedia).toEqual([{ id: image.id, filename: "" }]);
    expect(loaded.notice.omitted).toEqual([]);
  });
});
