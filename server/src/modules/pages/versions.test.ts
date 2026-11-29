import { describe, expect, it } from "vitest";
import { loadConfig } from "../../config/env.js";
import type { MediaAsset } from "../../generated/prisma/client.js";
import { AppError } from "../../lib/errors.js";
import { blockInput } from "./blocks.js";
import { displayTime, loadSnapshot, saveActivityMessage, snapshotOf, type PageRow, type ReadyImages, type Snapshot } from "./versions.js";

/** Page history: canonical snapshots and loading them back (test design U-01 to U-10). */

const config = loadConfig({
  NODE_ENV: "development",
  DATABASE_URL: "postgresql://postgres:postgres@localhost:5434/mani_dev",
  CORS_ORIGINS: "http://localhost:3000",
  PUBLIC_SITE_URL: "http://localhost:3000",
});

let n = 0;
const uuid = () => `00000000-0000-7000-8000-${String(++n).padStart(12, "0")}`;

function asset(id: string, data: Partial<MediaAsset> = {}): MediaAsset {
  return {
    id,
    kind: "IMAGE",
    provider: "STATIC",
    providerKey: `/images/${id}.jpg`,
    status: "READY",
    filename: `${id.slice(-4)}.jpg`,
    altKa: "ფოტო",
    altEn: null,
    altRu: null,
    category: "uploads",
    width: 1600,
    height: 900,
    bytes: 1000,
    mimeType: "image/jpeg",
    durationSeconds: null,
    uploadedById: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...data,
  };
}

const doc = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

/** A stored section, as content_blocks + content_block_media hold it. */
function stored(type: string, data: Record<string, unknown>, photos: { position: number; media: MediaAsset }[] = []) {
  const id = uuid();
  return { id, pageId: null, projectId: null, position: 0, type, data, media: photos.map((p) => ({ blockId: id, mediaId: p.media.id, position: p.position, media: p.media })) };
}

function pageRow(blocks: ReturnType<typeof stored>[], extra: Partial<PageRow> = {}): PageRow {
  return {
    id: uuid(),
    kind: "CUSTOM",
    systemKey: null,
    slug: "warranty",
    titleKa: "გარანტია",
    titleEn: "Warranty",
    titleRu: null,
    introKa: "",
    introEn: null,
    introRu: null,
    eyebrowKa: null,
    eyebrowEn: null,
    eyebrowRu: null,
    headlineKa: null,
    headlineEn: null,
    headlineRu: null,
    style: {},
    isPublished: true,
    publishedAt: new Date(),
    seoTitleKa: "",
    seoTitleEn: null,
    seoTitleRu: null,
    seoDescriptionKa: "",
    seoDescriptionEn: null,
    seoDescriptionRu: null,
    ogImageId: null,
    robotsIndex: true,
    robotsFollow: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ogImage: null,
    blocks: blocks.map((b, position) => ({ ...b, position })),
    ...extra,
  } as unknown as PageRow;
}

/** A stand-in for the photo lookup: only these rows count as ready. */
const readyOnly =
  (...rows: MediaAsset[]): ReadyImages =>
  async (ids) =>
    rows.filter((r) => ids.includes(r.id));

const snapshot = (blocks: Record<string, unknown>[], extra: Partial<Snapshot> = {}): Snapshot => ({
  format: 1,
  page: { titleKa: "გარანტია", titleEn: null, titleRu: null, introKa: "", introEn: null, introRu: null, eyebrowKa: null, eyebrowEn: null, eyebrowRu: null, headlineKa: null, headlineEn: null, headlineRu: null },
  style: { background: null, textColor: null, accent: null },
  seo: { titleKa: "", titleEn: null, titleRu: null, descriptionKa: "", descriptionEn: null, descriptionRu: null, ogImageId: null, robotsIndex: true, robotsFollow: true },
  blocks,
  media: {},
  ...extra,
});

const STYLE_KEYS = ["align", "background", "hidden", "lines", "padding", "surface", "textColor", "width"];

describe("snapshotOf", () => {
  it("U-01: keeps texts, full looks, SEO and every photo's name; never menu, slug, publish state, times, ids or previews", () => {
    const [a, b, c, share] = [asset(uuid()), asset(uuid()), asset(uuid()), asset(uuid())];
    const row = pageRow(
      [
        stored("heading", { level: 2, textKa: "სათაური", style: { surface: "night" } }),
        stored("text", { docKa: doc("ერთი") }),
        stored("image", { captionKa: "ფოტო" }, [{ position: 0, media: a }]),
        stored("gallery", {}, [
          { position: 0, media: a },
          { position: 1, media: b },
        ]),
        stored("cards", { items: [{ titleKa: "ბარათი", textKa: "" }, { titleKa: "მეორე", textKa: "" }] }, [{ position: 1, media: c }]),
        // A feature saved before the teaser look: none of its fields.
        stored("feature", { imageSide: "left", imageKey: "drawings", titleKa: "ისტორია", docKa: doc("ტექსტი") }),
        stored("columns", { columns: [{ items: [{ type: "image" }] }, { items: [{ type: "heading", level: 3, textKa: "x" }] }] }, [{ position: 0, media: b }]),
      ],
      { ogImageId: share.id, ogImage: share, seoTitleKa: "SEO", style: { accent: "#AABBCC" } } as Partial<PageRow>,
    );

    const s = snapshotOf(row);

    expect(s.format).toBe(1);
    expect(s.page).toMatchObject({ titleKa: "გარანტია", titleEn: "Warranty", titleRu: null });
    expect(Object.keys(s.page)).toHaveLength(12);
    expect(s.style).toEqual({ background: null, textColor: null, accent: "#aabbcc" });
    expect(s.seo).toMatchObject({ titleKa: "SEO", ogImageId: share.id, robotsIndex: true });
    for (const block of s.blocks) expect(Object.keys(block.style as object).sort()).toEqual(STYLE_KEYS);
    expect(s.blocks[0]!.style).toMatchObject({ surface: "night", padding: "medium" });
    expect(s.blocks[5]).toMatchObject({ type: "feature", look: "story", points: [], stats: [], imageKey: "drawings" });
    expect(s.blocks[4]!.items).toMatchObject([
      { titleKa: "ბარათი", textKa: "", mediaId: null },
      { titleKa: "მეორე", textKa: "", mediaId: c.id },
    ]);
    expect(s.blocks[6]!.columns).toEqual([{ items: [{ type: "image", mediaId: b.id }] }, { items: [{ type: "heading", level: 3, textKa: "x" }] }]);
    expect(s.media).toEqual({ [a.id]: a.filename, [b.id]: b.filename, [c.id]: c.filename, [share.id]: share.filename });
    const text = JSON.stringify(s);
    for (const left of ["slug", "isPublished", "publishedAt", "updatedAt", "createdAt", "menu", "\"id\":", "\"image\":", "\"images\":", "\"src\":"]) {
      expect(text).not.toContain(left);
    }
    // Every kept section passes today's save rules.
    for (const block of s.blocks) expect(blockInput.safeParse(block).success).toBe(true);
  });

  it("treats a missing optional field and an empty one alike", () => {
    const left = snapshotOf(pageRow([stored("text", { docKa: doc("ა") })]));
    const sent = snapshotOf(pageRow([stored("text", { docKa: doc("ა"), docEn: null, docRu: null, style: { align: "left" } })]));

    expect(left.blocks).toEqual(sent.blocks);
  });

  it("U-02: keeps a section the current rules refuse as stored, without failing", () => {
    const row = pageRow([stored("heading", { level: 9, textKa: "" }), stored("quote", { textKa: "ციტატა" })]);

    const s = snapshotOf(row);

    expect(s.blocks[0]).toMatchObject({ type: "heading", level: 9, textKa: "" });
    expect(Object.keys(s.blocks[0]!.style as object).sort()).toEqual(STYLE_KEYS);
    expect(s.blocks[1]).toMatchObject({ type: "quote", textKa: "ციტატა" });
  });
});

describe("loadSnapshot", () => {
  const style = { background: null, textColor: null, align: "left", padding: "medium", width: "normal", surface: "default", hidden: false, lines: "none" };

  it("U-03: leaves out image, banner and text + photo sections whose photo is gone; the rest load", async () => {
    const [gone1, gone2, gone3] = [uuid(), uuid(), uuid()];
    const content = snapshot(
      [
        { type: "image", mediaId: gone1, style },
        { type: "heading", level: 2, textKa: "დარჩა", style },
        { type: "banner", mediaId: gone2, titleKa: "ბანერი", style },
        { type: "textImage", mediaId: gone3, imageSide: "left", docKa: doc("ა"), style },
      ],
      { media: { [gone1]: "a.jpg", [gone2]: "b.jpg", [gone3]: "c.jpg" } },
    );

    const { content: loaded, notice } = await loadSnapshot(content, readyOnly(), config);

    expect(loaded.blocks.map((b) => b.type)).toEqual(["heading"]);
    expect(notice.omitted).toEqual([
      { position: 0, type: "image", reason: "missing_media" },
      { position: 2, type: "banner", reason: "missing_media" },
      { position: 3, type: "textImage", reason: "missing_media" },
    ]);
    expect(notice.trimmed).toEqual([]);
    expect(notice.missingMedia).toEqual([
      { id: gone1, filename: "a.jpg" },
      { id: gone2, filename: "b.jpg" },
      { id: gone3, filename: "c.jpg" },
    ]);
  });

  it("U-04: a gallery of 3 losing one keeps 2 and is trimmed; a gallery of 2 losing one is left out (only)", async () => {
    const [a, b, c] = [asset(uuid()), asset(uuid()), asset(uuid())];
    const gone = uuid();
    const content = snapshot([
      { type: "gallery", mediaIds: [a.id, gone, b.id], style },
      { type: "gallery", mediaIds: [c.id, gone], style },
    ]);

    const { content: loaded, notice } = await loadSnapshot(content, readyOnly(a, b, c), config);

    expect(loaded.blocks).toHaveLength(1);
    expect(loaded.blocks[0]).toMatchObject({ type: "gallery", mediaIds: [a.id, b.id], images: [{ id: a.id }, { id: b.id }] });
    expect(notice.trimmed).toEqual([{ position: 0, type: "gallery" }]);
    expect(notice.omitted).toEqual([{ position: 1, type: "gallery", reason: "missing_media" }]);
    expect(notice.missingMedia).toEqual([{ id: gone, filename: "" }]);
  });

  it("U-05: a column photo that's gone drops that element; columns left with nothing are left out", async () => {
    const a = asset(uuid());
    const [gone1, gone2] = [uuid(), uuid()];
    const content = snapshot([
      {
        type: "columns",
        columns: [{ items: [{ type: "image", mediaId: gone1 }, { type: "heading", level: 3, textKa: "x" }] }, { items: [{ type: "image", mediaId: a.id }] }],
        style,
      },
      { type: "columns", columns: [{ items: [{ type: "image", mediaId: gone1 }] }, { items: [{ type: "image", mediaId: gone2 }] }], style },
    ]);

    const { content: loaded, notice } = await loadSnapshot(content, readyOnly(a), config);

    expect(loaded.blocks).toHaveLength(1);
    expect(loaded.blocks[0]).toMatchObject({
      type: "columns",
      columns: [{ items: [{ type: "heading", textKa: "x" }] }, { items: [{ type: "image", mediaId: a.id, image: { id: a.id } }] }],
    });
    expect(notice.trimmed).toEqual([{ position: 0, type: "columns" }]);
    expect(notice.omitted).toEqual([{ position: 1, type: "columns", reason: "missing_media" }]);
  });

  it("U-06: empties card, feature, services-overview and share photos, keeps the sections, and never swaps in a built-in photo", async () => {
    const [g1, g2, g3, g4] = [uuid(), uuid(), uuid(), uuid()];
    const content = snapshot(
      [
        { type: "cards", items: [{ titleKa: "ბარათი", textKa: "", mediaId: g1 }], style },
        { type: "feature", imageSide: "left", mediaId: g2, titleKa: "ისტორია", docKa: doc("ა"), look: "story", points: [], stats: [], style },
        { type: "servicesOverview", mediaId: g3, titleKa: "სერვისები", style },
      ],
      { seo: { ...snapshot([]).seo, ogImageId: g4 }, media: { [g4]: "share.jpg" } },
    );

    const { content: loaded, notice } = await loadSnapshot(content, readyOnly(), config);

    expect(loaded.blocks.map((b) => b.type)).toEqual(["cards", "feature", "servicesOverview"]);
    expect(loaded.blocks[0]).toMatchObject({ items: [{ titleKa: "ბარათი", mediaId: null, image: null }] });
    expect(loaded.blocks[1]).toMatchObject({ mediaId: null, image: null });
    expect(loaded.blocks[1]).not.toHaveProperty("imageKey", expect.any(String));
    expect(loaded.blocks[2]).toMatchObject({ mediaId: null, image: null });
    expect(loaded.seo.ogImageId).toBeNull();
    expect(loaded.ogImage).toBeNull();
    expect(notice.omitted).toEqual([]);
    expect(notice.trimmed).toEqual([]);
    expect(notice.missingMedia.map((m) => m.id)).toEqual([g1, g2, g3, g4]);
    expect(notice.missingMedia[3]).toEqual({ id: g4, filename: "share.jpg" });
  });

  it("U-07: a photo the lookup doesn't return (not READY, or not an image) counts as missing, named from the version", async () => {
    const pending = uuid();
    const content = snapshot([{ type: "image", mediaId: pending, style }], { media: { [pending]: "pending.png" } });
    const lookup: ReadyImages = async () => [];

    const { notice } = await loadSnapshot(content, lookup, config);

    expect(notice.missingMedia).toEqual([{ id: pending, filename: "pending.png" }]);
    expect(notice.omitted).toEqual([{ position: 0, type: "image", reason: "missing_media" }]);
  });

  it("U-08: leaves out a section the current rules refuse, with its 0-based position; the rest load with fresh ids", async () => {
    const a = asset(uuid());
    const content = snapshot([
      { type: "heading", level: 2, textKa: "ერთი", style },
      { type: "retired", text: "old", style },
      { type: "image", mediaId: a.id, style },
    ]);

    const { content: loaded, notice } = await loadSnapshot(content, readyOnly(a), config);

    expect(notice.omitted).toEqual([{ position: 1, type: "retired", reason: "invalid" }]);
    expect(loaded.blocks.map((b) => b.type)).toEqual(["heading", "image"]);
    expect(loaded.blocks[1]).toMatchObject({ mediaId: a.id, image: { id: a.id, width: 1600 } });
    expect(new Set(loaded.blocks.map((b) => b.id)).size).toBe(2);
    expect(loaded.blocks[0]!.style).toEqual(style);
  });

  it("U-09: refuses a format it doesn't know with 422 VERSION_UNREADABLE", async () => {
    const error = await loadSnapshot({ ...snapshot([]), format: 99 }, readyOnly(), config).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ status: 422, code: "VERSION_UNREADABLE" });
  });

  it("gives back the page texts, colors and SEO of the version, and does one photo lookup", async () => {
    const share = asset(uuid());
    const calls: string[][] = [];
    const content = snapshot([], {
      page: { ...snapshot([]).page, titleEn: "Warranty", headlineKa: "სათაური" },
      style: { background: "#111111", textColor: null, accent: null },
      seo: { ...snapshot([]).seo, titleKa: "SEO", ogImageId: share.id },
    });

    const { content: loaded, notice } = await loadSnapshot(
      content,
      async (ids) => {
        calls.push(ids);
        return [share];
      },
      config,
    );

    expect(loaded).toMatchObject({ titleKa: "გარანტია", titleEn: "Warranty", headlineKa: "სათაური", style: { background: "#111111" }, seo: { titleKa: "SEO", ogImageId: share.id }, ogImage: { id: share.id } });
    expect(notice).toEqual({ missingMedia: [], omitted: [], trimmed: [] });
    expect(calls).toEqual([[share.id]]);
  });
});

describe("activity lines", () => {
  it("U-10: fixed wording in Tbilisi time for each restore source, within 300 characters", () => {
    const title = "გ".repeat(120);
    const at = new Date("2026-11-12T22:30:00Z");

    expect(displayTime(at)).toBe("13 Nov, 02:30");
    expect(saveActivityMessage("About", null)).toBe("Page updated: About");
    expect(saveActivityMessage("About", { restoredFrom: "version", restoredFromAt: at })).toBe("Page restored: About (from 13 Nov, 02:30)");
    expect(saveActivityMessage("About", { restoredFrom: "original" })).toBe("Page restored: About (from the original launch version)");
    expect(saveActivityMessage("About", { restoredFrom: "earlier" })).toBe("Page restored: About (from an earlier version)");
    for (const source of [{ restoredFrom: "version", restoredFromAt: at } as const, { restoredFrom: "earlier" } as const]) {
      expect(saveActivityMessage(title, source).length).toBeLessThanOrEqual(300);
    }
  });
});
