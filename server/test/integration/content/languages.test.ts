import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { AREAS } from "../../../src/modules/access/permissions.js";
import { ALLOWED_ORIGIN, buildTestApp } from "../../helpers/app.js";
import { createTestAdmin, signIn } from "../../helpers/auth.js";
import { api } from "../../helpers/content.js";
import { resetDb } from "../../helpers/db.js";

/** Languages the admin adds (Admin › Languages): served in their base language, translated over it. */

const { app, db, settle, close } = buildTestApp();
const prisma = db.prisma;
afterAll(close);
afterEach(settle);

let cookie: string;
beforeEach(async () => {
  await resetDb();
  await createTestAdmin(prisma);
  cookie = await signIn(app);
  await prisma.service.deleteMany();
  await prisma.service.create({
    data: {
      slug: "consultation",
      titleKa: "კონსულტაცია",
      titleEn: "Consultation",
      summaryKa: "რჩევები",
      summaryEn: "Advice",
      descriptionKa: "",
      featuresKa: ["ბიუჯეტი"],
      featuresEn: ["Budget"],
      position: 0,
    },
  });
});

const addGerman = (overrides: Record<string, unknown> = {}) =>
  api(app, "post", "/api/admin/languages", cookie, { code: "de", nativeName: "Deutsch", shortLabel: "DE", baseLocale: "en", enabled: true, ...overrides });

const services = async (locale: string) => (await request(app).get("/api/public/services").query({ locale })).body.items;

describe("added languages", () => {
  it("lists only switched-on languages publicly", async () => {
    expect((await addGerman({ enabled: false })).status).toBe(201);
    expect((await request(app).get("/api/public/languages")).body.items).toEqual([]);
    await api(app, "patch", "/api/admin/languages/de", cookie, { enabled: true });
    const items = (await request(app).get("/api/public/languages")).body.items;
    expect(items).toMatchObject([{ code: "de", nativeName: "Deutsch", shortLabel: "DE", baseLocale: "en" }]);
  });

  it("refuses built-in and reserved codes", async () => {
    expect((await addGerman({ code: "ka" })).status).toBe(409);
    expect((await addGerman({ code: "api" })).status).toBe(409);
    expect((await addGerman({ code: "d1" })).status).toBe(400);
  });

  it("answers in the base language, records the texts and shows saved translations", async () => {
    await addGerman();
    expect(await services("de")).toMatchObject([{ slug: "consultation", title: "Consultation", features: ["Budget"] }]);

    const listed = (await api(app, "get", "/api/admin/languages/de/texts?state=missing", cookie)).body as { items: { id: string; source: string }[] };
    const sources = listed.items.map((i) => i.source);
    expect(sources).toEqual(expect.arrayContaining(["Consultation", "Advice", "Budget"]));
    expect(sources).not.toContain("consultation");

    const consultation = listed.items.find((i) => i.source === "Consultation")!;
    expect((await api(app, "patch", "/api/admin/languages/de/texts", cookie, { items: [{ id: consultation.id, text: "Beratung" }] })).status).toBe(200);

    expect(await services("de")).toMatchObject([{ slug: "consultation", title: "Beratung", summary: "Advice" }]);
    // The built-in languages are untouched.
    expect(await services("en")).toMatchObject([{ title: "Consultation" }]);
  });

  it("adds Hebrew translated: its interface, and each website text with a ready-made translation", async () => {
    expect((await api(app, "post", "/api/admin/languages", cookie, { code: "he", nativeName: "עברית", shortLabel: "HE", baseLocale: "en", enabled: true })).status).toBe(201);

    const he = (await request(app).get("/api/public/languages/he")).body;
    expect(he.uiStrings["common:nav.home"]).toBe("בית");
    expect(he.uiStrings["common:request.open"]).toBe("בקשו שיחה");

    // Translated from its first view; a text the bundle doesn't know stays in English, to translate.
    expect(await services("he")).toMatchObject([{ title: "ייעוץ", features: ["Budget"] }]);
    const rows = await prisma.contentTranslation.findMany({ where: { languageCode: "he" }, orderBy: { source: "asc" } });
    expect(rows.map((r) => [r.source, r.text])).toEqual(expect.arrayContaining([["Consultation", "ייעוץ"], ["Budget", null]]));
  });

  it("gives the company a Hebrew call request's service in the website's own words", async () => {
    await api(app, "post", "/api/admin/languages", cookie, { code: "he", nativeName: "עברית", shortLabel: "HE", baseLocale: "en", enabled: true });
    await services("he");

    const res = await request(app)
      .post("/api/public/inquiries/callback")
      .set("Origin", ALLOWED_ORIGIN)
      .send({ name: "דנה לוי", phone: "+972 50 123 4567", service: "ייעוץ", locale: "he", website: "" });
    expect(res.status).toBe(201);
    expect(await prisma.inquiry.findFirstOrThrow()).toMatchObject({ name: "דנה לוי", subject: "Consultation" });
    expect(await prisma.emailMessage.findFirstOrThrow()).toMatchObject({ locale: "en" });
  });

  it("finds every text on the website with a scan", async () => {
    await addGerman();
    const res = await api(app, "post", "/api/admin/languages/de/scan", cookie);
    expect(res.status).toBe(200);
    expect(res.body.total).toBeGreaterThanOrEqual(3);
    expect(await prisma.contentTranslation.count({ where: { languageCode: "de", source: "Consultation" } })).toBe(1);
  });

  it("serves interface texts and accepts forms sent in the language", async () => {
    await addGerman();
    await api(app, "patch", "/api/admin/languages/de", cookie, { uiStrings: { "common:nav.home": "Startseite", "common:nav.about": "  " } });
    const detail = (await request(app).get("/api/public/languages/de")).body;
    expect(detail.uiStrings).toEqual({ "common:nav.home": "Startseite" });

    const unknown = await request(app).get("/api/public/services").query({ locale: "xx" });
    expect(unknown.status).toBe(400);
  });

  it("removes a language with its translations", async () => {
    await addGerman();
    await services("de");
    expect(await prisma.contentTranslation.count()).toBeGreaterThan(0);
    expect((await api(app, "delete", "/api/admin/languages/de", cookie)).status).toBe(204);
    expect(await prisma.contentTranslation.count()).toBe(0);
    expect((await request(app).get("/api/public/languages/de")).status).toBe(404);
  });
});

describe("translations beside the other languages in the editors", () => {
  const doc = (text: string, ...rest: object[]) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }, ...rest] }] });
  const lookup = (sources: unknown[], as = cookie) => api(app, "post", "/api/admin/translations/lookup", as, { sources });
  const save = (items: object[], as = cookie) => api(app, "put", "/api/admin/translations", as, { items });

  it("lists the website's added languages", async () => {
    await addGerman();
    await api(app, "post", "/api/admin/languages", cookie, { code: "he", nativeName: "עברית", shortLabel: "HE", enabled: false });
    expect((await api(app, "get", "/api/admin/translations", cookie)).body.items).toEqual([{ code: "de", nativeName: "Deutsch", shortLabel: "DE", baseLocale: "en" }]);
  });

  it("saves a text's translation before the website ever showed it, and takes it away again", async () => {
    await addGerman();
    expect((await save([{ code: "de", source: " Consultation ", text: " Beratung " }])).body).toEqual({ saved: 1 });
    expect((await lookup(["Consultation", "Budget", "+995 555 12 34 56"])).body.items).toEqual([
      { texts: { de: "Beratung" } },
      { texts: { de: null } },
      { texts: { de: null } },
    ]);
    expect(await services("de")).toMatchObject([{ title: "Beratung", features: ["Budget"] }]);

    await save([{ code: "de", source: "Consultation", text: "" }]);
    expect(await services("de")).toMatchObject([{ title: "Consultation" }]);
  });

  it("translates numbers and codes too, when the admin does", async () => {
    await addGerman();
    const page = await api(app, "post", "/api/admin/pages", cookie, {
      slug: "numbers", titleKa: "რიცხვები", titleEn: "Numbers", isPublished: true, blocks: [{ type: "stats", items: [{ valueKa: "10+", labelKa: "წელი", labelEn: "years" }] }],
    });
    expect(page.status).toBe(201);
    const shown = async () => (await request(app).get("/api/public/pages/numbers").query({ locale: "de" })).body.blocks[0].items[0];
    expect(await shown()).toMatchObject({ value: "10+", label: "years" });
    // Not waiting for a translation in Admin › Languages.
    const listed = async () => ((await api(app, "get", "/api/admin/languages/de/texts", cookie)).body.items as { source: string }[]).map((i) => i.source);
    expect(await listed()).not.toContain("10+");

    await save([{ code: "de", source: "10+", text: "über 10" }, { code: "de", source: "years", text: "Jahre" }]);
    expect((await lookup(["10+"])).body.items).toEqual([{ texts: { de: "über 10" } }]);
    expect(await shown()).toMatchObject({ value: "über 10", label: "Jahre" });
    await save([{ code: "de", source: "10+", text: null }]);
    expect(await shown()).toMatchObject({ value: "10+" });
  });

  it("offers a ready-made translation, which an admin's empty one switches off", async () => {
    await api(app, "post", "/api/admin/languages", cookie, { code: "he", nativeName: "עברית", shortLabel: "HE", enabled: true });
    expect((await lookup(["Consultation"])).body.items[0].texts.he).toBe("ייעוץ");
    await save([{ code: "he", source: "Consultation", text: null }]);
    expect((await lookup(["Consultation"])).body.items[0].texts.he).toBeNull();
  });

  it("translates formatted text whole, with its own paragraphs and formatting", async () => {
    await addGerman();
    const english = doc("We build ", { type: "text", text: "Houses", marks: [{ type: "bold" }] });
    const german = { type: "doc", content: [...doc("Wir bauen Häuser.").content, ...doc("Seit 2013.").content] };
    const page = await api(app, "post", "/api/admin/pages", cookie, {
      slug: "about-us", titleKa: "ჩვენ", titleEn: "Us", isPublished: true, blocks: [{ type: "text", docKa: doc("ვაშენებთ"), docEn: english }],
    });
    expect(page.status).toBe(201);
    const shown = async () => (await request(app).get("/api/public/pages/about-us").query({ locale: "de" })).body.blocks[0].doc;

    // Text by text first (Admin › Languages); the editor starts from that.
    await save([{ code: "de", source: "Houses", text: "Häuser" }]);
    const partly = doc("We build ", { type: "text", text: "Häuser", marks: [{ type: "bold" }] });
    expect(await shown()).toEqual(partly);
    expect((await lookup([english])).body.items).toEqual([{ texts: { de: partly } }]);

    await save([{ code: "de", source: english, text: german }]);
    expect(await shown()).toEqual(german);
    expect((await lookup([english])).body.items[0].texts.de).toEqual(german);
    // Whole documents are not texts to translate in Admin › Languages.
    const listed = (await api(app, "get", "/api/admin/languages/de/texts", cookie)).body.items as { source: string }[];
    expect(listed.some((i) => i.source.startsWith("richtext:"))).toBe(false);

    await save([{ code: "de", source: english, text: null }]);
    expect(await shown()).toEqual(partly);
  });

  it("refuses unknown languages and unsafe formatted text", async () => {
    await addGerman();
    expect((await save([{ code: "fr", source: "Consultation", text: "Conseil" }])).status).toBe(404);
    const unsafe = doc("x", { type: "text", text: "y", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] });
    expect((await save([{ code: "de", source: doc("x"), text: unsafe }])).status).toBe(400);
    expect(await prisma.contentTranslation.count()).toBe(0);
  });

  it("follows the role: viewers read, editors of any texts write, others neither", async () => {
    await addGerman();
    const roleId = (await prisma.adminUser.findFirstOrThrow()).roleId;
    const items = [{ code: "de", source: "Consultation", text: "Beratung" }];
    const as = async (permissions: Record<string, string>) => {
      const none = Object.fromEntries(AREAS.map((a) => [a, "none"]));
      const role = await prisma.adminRole.create({ data: { name: `r${Object.keys(permissions).join()}${Object.values(permissions).join()}`, permissions: { ...none, ...permissions } } });
      await prisma.adminUser.updateMany({ data: { roleId: role.id } });
      return [(await lookup(["Consultation"])).status, (await save(items)).status];
    };
    expect(await as({ services: "view" })).toEqual([200, 403]);
    expect(await as({ services: "edit" })).toEqual([200, 200]);
    expect(await as({ redirects: "edit" })).toEqual([403, 403]);
    await prisma.adminUser.updateMany({ data: { roleId } });
  });
});
