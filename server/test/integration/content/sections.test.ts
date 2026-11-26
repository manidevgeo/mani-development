import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../helpers/app.js";
import { createTestAdmin, signIn } from "../../helpers/auth.js";
import { uploadImage } from "../../helpers/content.js";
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

describe("section style", () => {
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

// Keeps the helper import used until later tasks add photo tests.
void uploadImage;
