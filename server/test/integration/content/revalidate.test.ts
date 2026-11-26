import { setTimeout } from "node:timers/promises";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../helpers/app.js";
import { createTestAdmin, signIn } from "../../helpers/auth.js";
import { resetDb } from "../../helpers/db.js";

// Records each website refresh, a little late, so a test can tell whether the answer waited for it.
const calls: string[][] = [];
const { app, db, close } = buildTestApp({
  revalidator: async (tags) => {
    await setTimeout(50);
    calls.push([...tags]);
  },
});
afterAll(close);
let cookie: string;
beforeEach(async () => {
  await resetDb();
  await createTestAdmin(db.prisma);
  cookie = await signIn(app);
  calls.length = 0;
});

const ORIGIN = "https://www.example.test";
const send = (method: "get" | "post" | "put" | "delete", path: string, body: object = {}) =>
  request(app)[method](path).set("Origin", ORIGIN).set("Cookie", cookie).send(body);

const page = (overrides: Record<string, unknown> = {}) => ({
  slug: "warranty",
  titleKa: "გარანტია",
  titleEn: "Warranty",
  introKa: "შესავალი",
  isPublished: true,
  blocks: [],
  ...overrides,
});

describe("website refresh after admin saves", () => {
  it("a saved page refreshes the website before the admin gets the answer", async () => {
    const created = await send("post", "/api/admin/pages", page());
    calls.length = 0;

    const edited = await send("put", `/api/admin/pages/${created.body.id}`, page({ titleEn: "Changed" }));

    expect(edited.status).toBe(200);
    expect(calls).toEqual([["pages", "navigation", "sitemap"]]);
  });

  it("a deleted page refreshes pages, navigation and the sitemap", async () => {
    const created = await send("post", "/api/admin/pages", page());

    const deleted = await send("delete", `/api/admin/pages/${created.body.id}`);

    expect(deleted.status).toBe(204);
    expect(calls.at(-1)).toEqual(["pages", "navigation", "sitemap"]);
  });

  it("a failed save refreshes nothing", async () => {
    const created = await send("post", "/api/admin/pages", page());
    calls.length = 0;

    const failed = await send("put", `/api/admin/pages/${created.body.id}`, page({ slug: "Not A Slug!" }));

    expect(failed.status).toBe(400);
    await setTimeout(80);
    expect(calls).toEqual([]);
  });

  it("reads refresh nothing", async () => {
    expect((await send("get", "/api/admin/pages")).status).toBe(200);
    await setTimeout(80);
    expect(calls).toEqual([]);
  });
});
