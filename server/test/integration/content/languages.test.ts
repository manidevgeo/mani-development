import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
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
