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
    ["no columns", { type: "columns", columns: [] }],
    ["a free section with 21 items", { type: "columns", columns: [{ items: Array(21).fill(heading) }] }],
    ["four columns", { type: "columns", columns: Array(4).fill({ items: [] }) }],
    ["nine items", { type: "columns", columns: [{ items: Array(9).fill(heading) }, { items: [] }] }],
    ["columns inside columns", { type: "columns", columns: [{ items: [{ type: "columns", columns: [{ items: [] }, { items: [] }] }] }, { items: [] }] }],
    ["a styled element", { type: "columns", columns: [{ items: [{ ...heading, style: { surface: "night" } }] }, { items: [] }] }],
  ])("refuses %s", async (_label, block) => {
    expect((await send("post", "/api/admin/pages", page([block]))).status).toBe(400);
  });

  it("accepts a free section: one column of up to 20 mixed items", async () => {
    const items = [...Array(19).fill(heading), { type: "list", ordered: false, items: [{ textKa: "x" }] }];
    const res = await send("post", "/api/admin/pages", page([{ type: "columns", columns: [{ items }] }]));
    expect(res.status).toBe(201);
    expect(res.body.blocks[0].columns).toHaveLength(1);
    expect(res.body.blocks[0].columns[0].items).toHaveLength(20);
  });
});

describe("content and live sections", () => {
  const all = [
    {
      type: "feature",
      imageSide: "left",
      imageKey: "drawings",
      imageAltKa: "ნახაზები",
      eyebrowKa: "ისტორია",
      titleKa: "როგორ დავიწყეთ",
      titleEn: "How we started",
      docKa: paragraph("ტექსტი"),
      quoteKa: "ციტატა",
      quoteSourceKa: "გიორგი",
    },
    {
      type: "points",
      eyebrowKa: "მისია",
      titleKa: "ღირებულებები",
      leadKa: "შესავალი",
      layout: "side",
      look: "tiles",
      items: [{ titleKa: "პატიოსნება", titleEn: "Honesty", bodyKa: "ტექსტი", extraKa: "დამატება" }],
    },
    { type: "stats", labelKa: "ციფრები", items: [{ valueKa: "15+", labelKa: "წელი", labelEn: "Years", noteKa: "შენიშვნა" }] },
    { type: "steps", eyebrowKa: "ისტორია", titleKa: "ეტაპები", marker: "label", items: [{ labelKa: "2010", titleKa: "დაწყება", bodyKa: "ტექსტი" }] },
    { type: "faq", titleKa: "კითხვები", items: [{ qKa: "რამდენი?", qEn: "How much?", aKa: "პასუხი" }] },
    { type: "team", eyebrowKa: "გუნდი", titleKa: "ჩვენი გუნდი" },
    { type: "servicesList" },
  ];

  it("saves each content and live section type and the site gets one language", async () => {
    const created = await send("post", "/api/admin/pages", page(all));
    expect(created.status).toBe(201);
    expect(created.body.blocks.map((b: { type: string }) => b.type)).toEqual(["feature", "points", "stats", "steps", "faq", "team", "servicesList"]);

    const ru = (await site("ru")).body.blocks;
    expect(ru[0]).toMatchObject({ type: "feature", imageSide: "left", imageKey: "drawings", image: null, imageAlt: "ნახაზები", eyebrow: "ისტორია", title: "How we started", quote: "ციტატა", quoteSource: "გიორგი" });
    expect(ru[1]).toMatchObject({ type: "points", eyebrow: "მისია", title: "ღირებულებები", lead: "შესავალი", note: "", layout: "side", look: "tiles", items: [{ title: "Honesty", body: "ტექსტი", extra: "დამატება" }] });
    expect(ru[2]).toMatchObject({ type: "stats", label: "ციფრები", items: [{ value: "15+", label: "Years", note: "შენიშვნა" }] });
    expect(ru[3]).toMatchObject({ type: "steps", marker: "label", items: [{ label: "2010", title: "დაწყება", body: "ტექსტი" }] });
    expect(ru[4]).toMatchObject({ type: "faq", title: "კითხვები", items: [{ q: "How much?", a: "პასუხი" }] });
    expect(ru[5]).toMatchObject({ type: "team", eyebrow: "გუნდი", title: "ჩვენი გუნდი" });
    expect(ru[6]).toMatchObject({ type: "servicesList" });
  });

  it("a feature section shows a built-in photo by key, or an uploaded one, not both", async () => {
    const photo = await uploadImage(app, cookie);
    const base = { type: "feature", imageSide: "right", titleKa: "x", docKa: paragraph("y") };
    expect((await send("post", "/api/admin/pages", page([{ ...base, imageKey: "drawings", mediaId: photo.id }]))).status).toBe(400);
    expect((await send("post", "/api/admin/pages", page([{ ...base, imageKey: "../x" }]))).status).toBe(400);

    const created = await send("post", "/api/admin/pages", page([{ ...base, mediaId: photo.id }]));
    expect(created.status).toBe(201);
    const [feature] = (await site("en")).body.blocks;
    expect(feature).toMatchObject({ imageKey: null, image: { id: photo.id } });
    expect((await send("delete", `/api/admin/media/${photo.id}`)).status).toBe(409);
  });
});

describe("contact cards", () => {
  const contact = { type: "contact", formTitleKa: "დაგვიტოვეთ ნომერი" };
  const phone = { source: "phone", icon: "phone" };
  const own = { source: "custom", icon: "building", titleKa: "საწყობი", titleEn: "Warehouse", textKa: "რუსთავი", linkHref: "https://maps.example.com/x" };

  it("without cards the site draws the ones from Settings, with the map and the request line", async () => {
    await send("post", "/api/admin/pages", page([contact]));
    expect((await site()).body.blocks[0]).toMatchObject({ cards: null, showMap: true, showRequest: true });
  });

  it("keeps the admin's cards in order, in one language for the site, and what is switched off", async () => {
    const created = await send("post", "/api/admin/pages", page([{ ...contact, cards: [own, phone], showMap: false, showRequest: false }]));
    expect(created.status).toBe(201);
    expect(created.body.blocks[0].cards.map((c: { source: string }) => c.source)).toEqual(["custom", "phone"]);
    expect((await site("en")).body.blocks[0]).toMatchObject({
      cards: [
        { source: "custom", icon: "building", title: "Warehouse", text: "რუსთავი", href: "https://maps.example.com/x" },
        { source: "phone", icon: "phone", title: "", text: "", href: null },
      ],
      showMap: false,
      showRequest: false,
    });
  });

  it("every card may go", async () => {
    await send("post", "/api/admin/pages", page([{ ...contact, cards: [] }]));
    expect((await site()).body.blocks[0].cards).toEqual([]);
  });

  it("refuses an own card without a title, an unsafe link, an unknown icon and a 13th card", async () => {
    for (const cards of [[{ ...own, titleKa: "" }], [{ ...own, linkHref: "javascript:alert(1)" }], [{ ...own, icon: "skull" }], Array(13).fill(phone)]) {
      expect((await send("post", "/api/admin/pages", page([{ ...contact, cards }]))).status).toBe(400);
    }
  });
});

describe("home sections", () => {
  const hero = {
    type: "hero",
    titleKa: "კერძო სახლები",
    titleEn: "Private houses",
    leadKa: "შესავალი",
    primaryLabelKa: "დაიწყეთ",
    primaryLabelEn: "Start a project",
    primaryHref: "/contact",
    secondaryLabelKa: "პროექტები",
    secondaryHref: "/projects",
    facts: [{ labelKa: "დაარსდა", labelEn: "Founded", valueKa: "2009", valueRu: "2009 год" }],
  };
  const live = [
    { type: "slider" },
    {
      type: "servicesOverview",
      eyebrowKa: "სერვისები",
      titleKa: "ერთი გუნდი",
      titleEn: "One team",
      leadKa: "შესავალი",
      linkLabelKa: "სერვისები",
      linkLabelRu: "Услуги",
      imageKey: "villa-modern-white",
      imageAltKa: "ვილა",
    },
    { type: "featuredProjects", eyebrowKa: "პროექტები", titleKa: "სახლები", titleRu: "Дома" },
    { type: "testimonials", eyebrowKa: "შეფასებები", eyebrowEn: "What clients say" },
    { type: "reviews", titleKa: "მიმოხილვები", titleRu: "Отзывы" },
  ];

  async function homePage() {
    const list = await request(app).get("/api/admin/pages").set("Cookie", cookie);
    return list.body.items.find((p: { systemKey: string }) => p.systemKey === "home") as { id: string; slug: string; titleKa: string };
  }
  const homeBody = (home: { slug: string; titleKa: string }, blocks: object[]) => ({ slug: home.slug, titleKa: home.titleKa, introKa: "", isPublished: true, blocks });

  it("saves the home section types and the site gets one language", async () => {
    const created = await send("post", "/api/admin/pages", page(live));
    expect(created.status).toBe(201);
    expect(created.body.blocks.map((b: { type: string }) => b.type)).toEqual(["slider", "servicesOverview", "featuredProjects", "testimonials", "reviews"]);

    const ru = (await site("ru")).body.blocks;
    expect(ru[0]).toMatchObject({ type: "slider" });
    expect(ru[1]).toMatchObject({ type: "servicesOverview", eyebrow: "სერვისები", title: "One team", lead: "შესავალი", linkLabel: "Услуги", image: null, imageKey: "villa-modern-white", imageAlt: "ვილა" });
    expect(ru[2]).toMatchObject({ type: "featuredProjects", eyebrow: "პროექტები", title: "Дома" });
    expect(ru[3]).toMatchObject({ type: "testimonials", eyebrow: "What clients say" });
    expect(ru[4]).toMatchObject({ type: "reviews", title: "Отзывы" });

    const home = await homePage();
    const saved = await send("put", `/api/admin/pages/${home.id}`, homeBody(home, [hero]));
    expect(saved.status).toBe(200);
    const [h] = (await request(app).get("/api/public/pages/home?locale=ru")).body.blocks;
    expect(h).toMatchObject({
      type: "hero",
      title: "Private houses",
      lead: "შესავალი",
      primary: { label: "Start a project", href: "/contact" },
      secondary: { label: "პროექტები", href: "/projects" },
      facts: [{ label: "Founded", value: "2009 год" }],
    });
  });

  it("the hero's gold line is the brand's tagline until an admin writes another, and can be emptied", async () => {
    const home = await homePage();
    const line = async (tagline: object, locale: string) => {
      expect((await send("put", `/api/admin/pages/${home.id}`, homeBody(home, [{ ...hero, ...tagline }]))).status).toBe(200);
      return (await request(app).get(`/api/public/pages/home?locale=${locale}`)).body.blocks[0].tagline;
    };
    expect(await line({}, "ka")).toBe("BUILT TO LAST");
    expect(await line({ taglineKa: "built to last", taglineEn: "Built To Last", taglineRu: "" }, "ka")).toBe("built to last");
    expect(await line({ taglineKa: "built to last", taglineEn: "Built To Last", taglineRu: "" }, "ru")).toBe("Built To Last");
    expect(await line({ taglineKa: "", taglineEn: "", taglineRu: "" }, "en")).toBe("");
  });

  it("a services overview takes a built-in or an uploaded photo, not both, and the photo can't be deleted", async () => {
    const photo = await uploadImage(app, cookie);
    const base = { type: "servicesOverview", titleKa: "x" };
    expect((await send("post", "/api/admin/pages", page([{ ...base, imageKey: "drawings", mediaId: photo.id }]))).status).toBe(400);

    const created = await send("post", "/api/admin/pages", page([{ ...base, mediaId: photo.id }]));
    expect(created.status).toBe(201);
    expect(created.body.blocks[0]).toMatchObject({ mediaId: photo.id, image: { id: photo.id } });
    expect((await site("en")).body.blocks[0]).toMatchObject({ imageKey: null, image: { id: photo.id } });
    expect((await send("delete", `/api/admin/media/${photo.id}`)).status).toBe(409);
  });

  it("the hero keeps its photos in order (none by default), and a photo in use can't be deleted", async () => {
    const home = await homePage();
    const plain = await send("put", `/api/admin/pages/${home.id}`, homeBody(home, [hero]));
    expect(plain.status).toBe(200);
    expect(plain.body.blocks[0]).toMatchObject({ photos: [], images: [] });
    expect((await request(app).get("/api/public/pages/home?locale=en")).body.blocks[0]).toMatchObject({ photos: [] });

    const [a, b] = [await uploadImage(app, cookie), await uploadImage(app, cookie)];
    const saved = await send("put", `/api/admin/pages/${home.id}`, homeBody(home, [{ ...hero, mediaIds: [b.id, a.id] }]));
    expect(saved.status).toBe(200);
    expect(saved.body.blocks[0]).toMatchObject({ photos: [{ mediaId: b.id }, { mediaId: a.id }], images: [{ id: b.id }, { id: a.id }] });
    const [h] = (await request(app).get("/api/public/pages/home?locale=en")).body.blocks;
    expect(h.photos.map((p: { id: string }) => p.id)).toEqual([b.id, a.id]);
    expect((await send("delete", `/api/admin/media/${a.id}`)).status).toBe(409);

    const tooMany = await send("put", `/api/admin/pages/${home.id}`, homeBody(home, [{ ...hero, mediaIds: Array(11).fill(a.id) }]));
    expect(tooMany.status).toBe(400);
  });

  it("the hero mixes built-in and uploaded photos in any order", async () => {
    const home = await homePage();
    const a = await uploadImage(app, cookie);
    const photos = [{ imageKey: "mockup-pool" }, { mediaId: a.id }, { imageKey: "mockup-villa" }];
    const saved = await send("put", `/api/admin/pages/${home.id}`, homeBody(home, [{ ...hero, photos }]));
    expect(saved.status).toBe(200);
    expect(saved.body.blocks[0]).toMatchObject({ photos, images: [{ builtIn: "mockup-pool" }, { id: a.id }, { builtIn: "mockup-villa" }] });
    const [h] = (await request(app).get("/api/public/pages/home?locale=en")).body.blocks;
    expect(h.photos).toMatchObject([{ imageKey: "mockup-pool" }, { id: a.id }, { imageKey: "mockup-villa" }]);
    expect((await send("delete", `/api/admin/media/${a.id}`)).status).toBe(409);

    const unknown = await send("put", `/api/admin/pages/${home.id}`, homeBody(home, [{ ...hero, photos: [{ imageKey: "not-a-photo" }] }]));
    expect(unknown.status).toBe(400);
  });

  it("a hero button needs both a label and a link", async () => {
    const home = await homePage();
    const noLink = await send("put", `/api/admin/pages/${home.id}`, homeBody(home, [{ ...hero, primaryHref: null }]));
    expect(noLink.status).toBe(400);
    expect(noLink.body.error.details.fieldErrors["blocks.0.primaryHref"]).toEqual([{ code: "button_needs_label_and_link" }]);
    const tooMany = await send("put", `/api/admin/pages/${home.id}`, homeBody(home, [{ ...hero, facts: Array(5).fill(hero.facts[0]) }]));
    expect(tooMany.status).toBe(400);
  });

  it("a feature section can be a teaser with points, figures and a link", async () => {
    const teaser = {
      type: "feature",
      imageSide: "left",
      imageKey: "site-team",
      titleKa: "მშენებლები",
      docKa: paragraph("ტექსტი"),
      look: "teaser",
      points: [{ titleKa: "დიზაინი", titleRu: "Дизайн", bodyKa: "ტექსტი" }],
      stats: [{ valueKa: "17", labelKa: "წელი", labelEn: "Years building" }],
      linkLabelKa: "ჩვენი ისტორია",
      linkLabelEn: "Our story",
      linkHref: "/about",
    };
    const story = { type: "feature", imageSide: "right", titleKa: "x", docKa: paragraph("y") };
    const created = await send("post", "/api/admin/pages", page([teaser, story]));
    expect(created.status).toBe(201);
    expect(created.body.blocks[1]).toMatchObject({ look: "story", points: [], stats: [] });

    const [t, s] = (await site("ru")).body.blocks;
    expect(t).toMatchObject({
      look: "teaser",
      imageKey: "site-team",
      points: [{ title: "Дизайн", body: "ტექსტი" }],
      stats: [{ value: "17", label: "Years building" }],
      link: { label: "Our story", href: "/about" },
    });
    expect(s).toMatchObject({ look: "story", points: [], stats: [], link: null });

    expect((await send("post", "/api/admin/pages", page([{ ...teaser, linkHref: null }]))).status).toBe(400);
    expect((await send("post", "/api/admin/pages", page([{ ...teaser, look: "poster" }]))).status).toBe(400);
  });

  it("the hero must be the first section of Home and nowhere else", async () => {
    const home = await homePage();
    const put = (blocks: object[]) => send("put", `/api/admin/pages/${home.id}`, homeBody(home, blocks));

    const second = await put([heading(), hero]);
    expect(second.status).toBe(400);
    expect(second.body.error.details.fieldErrors.blocks).toEqual([{ code: "hero_first_on_home" }]);

    const none = await put([heading()]);
    expect(none.status).toBe(400);
    expect(none.body.error.details.fieldErrors.blocks).toEqual([{ code: "hero_first_on_home" }]);

    expect((await put([hero, heading(), hero])).status).toBe(400);

    // Hidden, the site would fall back to an old heading the editor never shows.
    const hidden = await put([{ ...hero, style: { hidden: true } }, heading()]);
    expect(hidden.status).toBe(400);
    expect(hidden.body.error.details.fieldErrors.blocks).toEqual([{ code: "hero_first_on_home" }]);

    const custom = await send("post", "/api/admin/pages", page([hero]));
    expect(custom.status).toBe(400);
    expect(custom.body.error.details.fieldErrors.blocks).toEqual([{ code: "hero_only_on_home" }]);

    const list = await request(app).get("/api/admin/pages").set("Cookie", cookie);
    const about = list.body.items.find((p: { systemKey: string }) => p.systemKey === "about");
    const onAbout = await send("put", `/api/admin/pages/${about.id}`, { slug: about.slug, titleKa: about.titleKa, introKa: "", isPublished: true, blocks: [hero] });
    expect(onAbout.status).toBe(400);
    expect(onAbout.body.error.details.fieldErrors.blocks).toEqual([{ code: "hero_only_on_home" }]);

    const ok = await put([hero, heading()]);
    expect(ok.status).toBe(200);
    expect(ok.body.blocks.map((b: { type: string }) => b.type)).toEqual(["hero", "heading"]);
  });
});

describe("projects and contact sections", () => {
  it("saves the projects explorer and the contact section, and the site gets one language", async () => {
    const created = await send(
      "post",
      "/api/admin/pages",
      page([{ type: "projectsExplorer" }, { type: "contact", detailsLabelKa: "კონტაქტი", detailsLabelEn: "Contact information", formTitleKa: "მოგვწერეთ", formTitleRu: "Напишите нам" }]),
    );
    expect(created.status).toBe(201);
    expect(created.body.blocks.map((b: { type: string }) => b.type)).toEqual(["projectsExplorer", "contact"]);
    expect(created.body.blocks[1]).toMatchObject({ detailsLabelEn: "Contact information", formTitleRu: "Напишите нам" });

    const [explorer, contact] = (await site("ru")).body.blocks;
    expect(Object.keys(explorer).sort()).toEqual(["id", "style", "type"]);
    expect(explorer.type).toBe("projectsExplorer");
    expect(contact).toMatchObject({ type: "contact", detailsLabel: "Contact information", formTitle: "Напишите нам" });
    expect(Object.keys(contact).sort()).toEqual(["cards", "detailsLabel", "formTitle", "id", "showMap", "showRequest", "style", "type"]);
  });

  it("the contact section needs a Georgian form title", async () => {
    const res = await send("post", "/api/admin/pages", page([{ type: "contact", detailsLabelKa: "კონტაქტი" }]));
    expect(res.status).toBe(400);
  });
});
