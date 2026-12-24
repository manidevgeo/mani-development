import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../helpers/app.js";
import { createTestAdmin, signIn } from "../../helpers/auth.js";
import { api } from "../../helpers/content.js";
import { resetDb } from "../../helpers/db.js";

/** The website's fixed texts and the look of single elements, changed in the edit page. */

const { app, db, settle, close } = buildTestApp();
const prisma = db.prisma;
afterAll(close);
afterEach(settle);

let cookie: string;
beforeEach(async () => {
  await resetDb();
  await createTestAdmin(prisma);
  cookie = await signIn(app);
});

const PATH = "/api/admin/site-look";
const pub = (locale: string) => request(app).get(`/api/public/site-look?locale=${locale}`);

describe("site look", () => {
  it("starts empty, and needs a signed-in admin to change", async () => {
    expect((await pub("en")).body).toEqual({ texts: {}, styles: {} });
    expect((await request(app).get(PATH)).status).toBe(401);
  });

  it("merges changes, serves them per language, and null brings the original back", async () => {
    const first = await api(app, "patch", PATH, cookie, {
      texts: { en: { "common:footer.credit": " Built by us " }, ka: { "common:request.open": "დარეკეთ" } },
      styles: { "ui.common:footer.credit": { color: "#AA0000", size: 120 }, "box.header": { background: "#112233" }, "service.a.icon": { icon: "house", size: 150 } },
    });
    expect(first.status).toBe(200);
    await api(app, "patch", PATH, cookie, { texts: { en: { "home:slider.title": "Our work" } } });

    const en = (await pub("en")).body;
    expect(en.texts).toEqual({ "common:footer.credit": "Built by us", "home:slider.title": "Our work" });
    expect(en.styles).toEqual({ "ui.common:footer.credit": { color: "#aa0000", size: 120 }, "box.header": { background: "#112233" }, "service.a.icon": { icon: "house", size: 150 } });
    expect((await pub("ka")).body.texts).toEqual({ "common:request.open": "დარეკეთ" });

    await api(app, "patch", PATH, cookie, { texts: { en: { "common:footer.credit": null } }, styles: { "box.header": null, "service.a.icon": null } });
    const after = (await api(app, "get", PATH, cookie)).body;
    expect(after.texts.en).toEqual({ "home:slider.title": "Our work" });
    expect(Object.keys(after.styles)).toEqual(["ui.common:footer.credit"]);
  });

  it("refuses anything but texts and known styles", async () => {
    for (const body of [
      { styles: { "box.header": { background: "url(evil)" } } },
      { styles: { "bad key": { color: "#112233" } } },
      { styles: { "service.a.icon": { icon: "skull" } } },
      { texts: { de: {} } },
      { texts: { en: { nokey: "x" } } },
    ]) {
      expect((await api(app, "patch", PATH, cookie, body)).status).toBe(400);
    }
  });
});
