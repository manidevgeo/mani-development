import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../helpers/app.js";
import { createTestAdmin, signIn } from "../../helpers/auth.js";
import { paragraph, uploadImage } from "../../helpers/content.js";
import { resetDb } from "../../helpers/db.js";

const { app, db, close } = buildTestApp();
afterAll(close);
let cookie: string;
beforeEach(async () => {
  await resetDb();
  await createTestAdmin(db.prisma);
  cookie = await signIn(app);
});

const ORIGIN = "https://www.example.test";
const send = (method: "post" | "put" | "delete", path: string, body: object = {}) =>
  request(app)[method](path).set("Origin", ORIGIN).set("Cookie", cookie).send(body);

const page = (blocks: object[]) => ({
  slug: "elements",
  titleKa: "ელემენტები",
  titleEn: "Elements",
  introKa: "",
  isPublished: true,
  blocks,
});
const heading = (style?: object) => ({ type: "heading", level: 2, textKa: "სათაური", ...(style ? { style } : {}) });
const site = (locale = "en") => request(app).get(`/api/public/pages/elements?locale=${locale}`);

describe("page top", () => {
  it("a page keeps an eyebrow and a headline, and the site falls back to the title", async () => {
    const created = await send("post", "/api/admin/pages", { ...page([]), eyebrowKa: "კომპანია", headlineEn: "We build what we would live in" });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ eyebrowKa: "კომპანია", eyebrowEn: null, headlineKa: null, headlineEn: "We build what we would live in" });

    expect((await site("en")).body).toMatchObject({ eyebrow: "კომპანია", headline: "We build what we would live in" });
    expect((await site("ka")).body).toMatchObject({ eyebrow: "კომპანია", headline: "ელემენტები" });
  });
});

describe("section style", () => {
  it("a section keeps its top or bottom rule", async () => {
    const created = await send("post", "/api/admin/pages", page([heading({ lines: "top" }), heading()]));
    expect(created.body.blocks.map((b: { style: { lines: string } }) => b.style.lines)).toEqual(["top", "none"]);
    expect((await site()).body.blocks[0].style.lines).toBe("top");
  });

  it("saves a night surface and the site gets it", async () => {
    const created = await send("post", "/api/admin/pages", page([heading({ surface: "night" })]));

    expect(created.status).toBe(201);
    expect(created.body.blocks[0].style.surface).toBe("night");
    expect((await site()).body.blocks[0].style.surface).toBe("night");
  });

  it("a hidden section stays in the admin but never reaches the site", async () => {
    const created = await send("post", "/api/admin/pages", page([heading(), heading({ hidden: true })]));

    expect(created.body.blocks).toHaveLength(2);
    expect(created.body.blocks[1].style.hidden).toBe(true);
    expect((await site()).body.blocks).toHaveLength(1);
  });

  it("old sections read as visible on the default surface", async () => {
    const created = await send("post", "/api/admin/pages", page([heading()]));

    expect(created.body.blocks[0].style).toMatchObject({ surface: "default", hidden: false });
  });
});

describe("button, list, quote and divider sections", () => {
  const four = [
    {
      type: "button",
      items: [
        { labelKa: "დაგვირეკეთ", labelEn: "Call us", href: "tel:+995555000000" },
        { labelKa: "პროექტები", href: "/projects", look: "secondary", newTab: true },
      ],
    },
    { type: "list", ordered: true, items: [{ textKa: "ერთი", textEn: "One" }, { textKa: "ორი", textEn: "Two" }] },
    { type: "quote", textKa: "ციტატა", textEn: "A quote", sourceKa: "გიორგი", sourceEn: "Giorgi" },
    { type: "divider", variant: "line", size: "medium" },
  ];

  it("saves button, list, quote and divider sections, and the site shows them", async () => {
    const created = await send("post", "/api/admin/pages", page(four));
    expect(created.status).toBe(201);
    expect(created.body.blocks.map((b: { type: string }) => b.type)).toEqual(["button", "list", "quote", "divider"]);

    const en = (await site("en")).body.blocks;
    expect(en[0].items).toEqual([
      { label: "Call us", href: "tel:+995555000000", look: "primary", newTab: false },
      { label: "პროექტები", href: "/projects", look: "secondary", newTab: true },
    ]);
    expect(en[1]).toMatchObject({ type: "list", ordered: true, items: ["One", "Two"] });
    expect(en[2]).toMatchObject({ type: "quote", text: "A quote", source: "Giorgi" });
    expect(en[3]).toMatchObject({ type: "divider", variant: "line", size: "medium" });

    const ka = (await site("ka")).body.blocks;
    expect(ka[1].items).toEqual(["ერთი", "ორი"]);
    expect(ka[2]).toMatchObject({ text: "ციტატა", source: "გიორგი" });
  });

  it.each([
    ["an unsafe button link", { type: "button", items: [{ labelKa: "x", href: "javascript:alert(1)" }] }],
    ["an empty list", { type: "list", ordered: false, items: [] }],
    ["four buttons", { type: "button", items: Array(4).fill({ labelKa: "x", href: "/contact" }) }],
    ["an unknown divider size", { type: "divider", variant: "line", size: "huge" }],
  ])("refuses %s", async (_label, block) => {
    expect((await send("post", "/api/admin/pages", page([block]))).status).toBe(400);
  });
});

describe("video and map sections", () => {
  it("saves a video and a map, and the site gets safe embed addresses", async () => {
    const created = await send(
      "post",
      "/api/admin/pages",
      page([
        { type: "video", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s", captionKa: "ვიდეო", captionEn: "Our site" },
        { type: "embed", url: "https://www.google.com/maps/embed?pb=abc", titleKa: "რუკა", titleEn: "Office map", height: "medium" },
      ]),
    );
    expect(created.status).toBe(201);
    expect(created.body.blocks[0].url).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s");

    const [video, embed] = (await site("en")).body.blocks;
    expect(video).toMatchObject({ type: "video", src: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", caption: "Our site" });
    expect(embed).toMatchObject({ type: "embed", src: "https://www.google.com/maps/embed?pb=abc", title: "Office map", height: "medium" });
  });

  it.each([
    ["a video from another site", { type: "video", url: "https://evil.test/watch?v=dQw4w9WgXcQ" }],
    ["a non-map embed", { type: "embed", url: "https://evil.test/page", titleKa: "x", height: "small" }],
    ["a map without a title", { type: "embed", url: "https://www.google.com/maps/embed?pb=abc", height: "small" }],
  ])("refuses %s", async (_label, block) => {
    expect((await send("post", "/api/admin/pages", page([block]))).status).toBe(400);
  });
});

describe("columns", () => {
  const columns = (photoId: string) => ({
    type: "columns",
    columns: [
      {
        items: [
          { type: "heading", level: 3, textKa: "სათაური", textEn: "Title" },
          { type: "text", docKa: paragraph("ტექსტი"), docEn: paragraph("Text") },
        ],
      },
      {
        items: [
          { type: "image", mediaId: photoId, captionKa: "ფოტო" },
          { type: "button", items: [{ labelKa: "დაგვიკავშირდით", labelEn: "Contact", href: "/contact" }] },
          { type: "list", ordered: false, items: [{ textKa: "ერთი", textEn: "One" }] },
        ],
      },
    ],
  });

  it("saves two columns with a heading, text, a photo, a button and a list, and the site shows them in order", async () => {
    const photo = await uploadImage(app, cookie);
    const created = await send("post", "/api/admin/pages", page([columns(photo.id)]));

    expect(created.status).toBe(201);
    expect(created.body.blocks[0].columns[1].items[0]).toMatchObject({ type: "image", mediaId: photo.id, image: { id: photo.id } });

    const [block] = (await site("en")).body.blocks;
    expect(block.type).toBe("columns");
    expect(block.columns[0].items.map((e: { type: string }) => e.type)).toEqual(["heading", "text"]);
    expect(block.columns[0].items[0]).toMatchObject({ type: "heading", level: 3, text: "Title" });
    expect(block.columns[1].items.map((e: { type: string }) => e.type)).toEqual(["image", "button", "list"]);
    expect(block.columns[1].items[0].image.id).toBe(photo.id);
    expect(block.columns[1].items[1].items[0]).toMatchObject({ label: "Contact", href: "/contact" });
    expect(block.columns[1].items[2]).toMatchObject({ ordered: false, items: ["One"] });
  });

  it("a photo used in a column can't be deleted", async () => {
    const photo = await uploadImage(app, cookie);
    await send("post", "/api/admin/pages", page([columns(photo.id)]));

    const deleted = await send("delete", `/api/admin/media/${photo.id}`);

    expect(deleted.status).toBe(409);
  });

  const heading = { type: "heading", level: 3, textKa: "x" };
  it.each([
    ["one column", { type: "columns", columns: [{ items: [] }] }],
    ["four columns", { type: "columns", columns: Array(4).fill({ items: [] }) }],
    ["nine items", { type: "columns", columns: [{ items: Array(9).fill(heading) }, { items: [] }] }],
    ["columns inside columns", { type: "columns", columns: [{ items: [{ type: "columns", columns: [{ items: [] }, { items: [] }] }] }, { items: [] }] }],
    ["a styled element", { type: "columns", columns: [{ items: [{ ...heading, style: { surface: "night" } }] }, { items: [] }] }],
  ])("refuses %s", async (_label, block) => {
    expect((await send("post", "/api/admin/pages", page([block]))).status).toBe(400);
  });
});
