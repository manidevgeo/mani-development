import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, inject, it } from "vitest";
import { ORIGINALS_FILE, originalsHash, pinnedIn, writeOriginals } from "../../../scripts/page-originals.js";
import { PAGE_ORIGINALS, PINNED } from "../../../src/modules/pages/page-originals.js";
import { sameSnapshot, snapshotOf, withBlocks } from "../../../src/modules/pages/versions.js";
import { buildTestApp } from "../../helpers/app.js";
import { createTestAdmin, signIn } from "../../helpers/auth.js";
import { resetDb, sql } from "../../helpers/db.js";

/** Reset to the original launch version over HTTP and a real database (test design I-13 to I-18, architecture AD-5). */

/**
 * The SHA-256 of src/modules/pages/page-originals.ts (line endings as LF) once PINNED is true.
 * Set at launch (server/docs/RUNBOOK.md): `npx tsx scripts/page-originals.ts --hash`.
 */
const PINNED_SHA256 = "";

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
type Method = "get" | "post" | "put";
const send = (method: Method, path: string, body?: object) => {
  const req = request(app)[method](path).set("Origin", ORIGIN).set("Cookie", cookie);
  return body === undefined ? req : req.send(body);
};

const KEYS = ["home", "about", "services", "projects", "contact"] as const;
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

const TEXTS = ["titleKa", "titleEn", "titleRu", "introKa", "introEn", "introRu", "eyebrowKa", "eyebrowEn", "eyebrowRu", "headlineKa", "headlineEn", "headlineRu"];
const pick = (from: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.map((k) => [k, from[k]]));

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

type Loaded = { source: { kind: string }; content: Record<string, unknown> & { blocks: Record<string, unknown>[] }; notice: Record<string, unknown[]> };

/** The admin form's body for a page as GET /api/admin/pages/:id returns it (menu and SEO included). */
function formBody(p: Record<string, unknown>) {
  return { slug: p.slug, isPublished: p.isPublished, ...pick(p, TEXTS), style: p.style, seo: p.seo, menu: p.menu, blocks: (p.blocks as Record<string, unknown>[]).map(inputOf) };
}

/** What an editor sends after Reset to original: the page's own address and publish state, the original's content. */
function resetBody(current: { slug: string; isPublished: boolean }, loaded: Loaded) {
  const c = loaded.content;
  return { slug: current.slug, isPublished: current.isPublished, ...pick(c, TEXTS), style: c.style, seo: c.seo, blocks: c.blocks.map(inputOf), restoredFrom: "original" };
}

async function loadOriginal(pageId: string) {
  const res = await send("get", `/api/admin/pages/${pageId}/original`);
  expect(res.status).toBe(200);
  return res.body as Loaded;
}

/** A loaded original without the fresh random section ids, for comparing two loads. */
const withoutIds = (loaded: Loaded) => ({ ...loaded, content: { ...loaded.content, blocks: loaded.content.blocks.map(({ id: _id, ...rest }) => rest) } });

describe("the originals file", () => {
  it("I-13: the guard: before launch each original equals its page in a freshly migrated database; after launch the file's hash is the pinned one", async () => {
    // A pinned hash with PINNED set back to false would silently skip the hash check.
    if (PINNED_SHA256 !== "") expect(PINNED, "PINNED_SHA256 is set, so PINNED must stay true").toBe(true);
    if (PINNED) {
      expect(PINNED_SHA256, "Set PINNED_SHA256 to the output of `npx tsx scripts/page-originals.ts --hash`").not.toBe("");
      expect(originalsHash(readFileSync(ORIGINALS_FILE, "utf8"))).toBe(PINNED_SHA256);
      return;
    }
    const system = await prisma.page.findMany({ where: { kind: "SYSTEM" }, select: { id: true, systemKey: true } });
    expect(system.map((p) => p.systemKey).sort()).toEqual(Object.keys(PAGE_ORIGINALS).sort());
    for (const p of system) {
      const same = sameSnapshot(PAGE_ORIGINALS[p.systemKey!], await canonical(p.id));
      expect({ key: p.systemKey, same }, "page-originals.ts is out of date: run `npm run originals:write`").toEqual({ key: p.systemKey, same: true });
    }
  });

  it("I-13: the pinned check ignores line endings and catches any other change", () => {
    const text = readFileSync(ORIGINALS_FILE, "utf8");
    const lf = text.replace(/\r\n/g, "\n");
    expect(originalsHash(lf.replace(/\n/g, "\r\n"))).toBe(originalsHash(lf));
    expect(originalsHash(lf.replace('"format": 1', '"format": 1 '))).not.toBe(originalsHash(lf));
    expect(pinnedIn(text)).toBe(PINNED);
  });

  it("I-18: the generator refuses a pinned file and leaves it unchanged", async () => {
    const dir = mkdtempSync(join(tmpdir(), "mani-originals-"));
    const file = join(dir, "page-originals.ts");
    copyFileSync(ORIGINALS_FILE, file);
    writeFileSync(file, readFileSync(file, "utf8").replace(/export const PINNED = false;/, "export const PINNED = true;"));
    const before = readFileSync(file, "utf8");
    expect(pinnedIn(before)).toBe(true);

    // The server address is never reached: the refusal comes first.
    await expect(writeOriginals({ file, serverUrl: "postgresql://nobody@127.0.0.1:1/never_test" })).rejects.toThrow(/pinned/);

    expect(readFileSync(file, "utf8")).toBe(before);
  });

  it("the generator, run on a copy of the file, migrates its own throwaway database and finds nothing to change", async () => {
    if (PINNED) return; // it refuses from launch on (I-18)
    const dir = mkdtempSync(join(tmpdir(), "mani-originals-"));
    const file = join(dir, "page-originals.ts");
    copyFileSync(ORIGINALS_FILE, file);
    const before = readFileSync(file);

    await expect(writeOriginals({ file, serverUrl: inject("databaseUrl") })).resolves.toBe(false);

    expect(readFileSync(file).equals(before)).toBe(true);
  }, 120_000);
});

describe("loading an original", () => {
  it("I-14: every original loads with an empty notice and saves: field rules and Home's hero rule pass, and the page equals its original", async () => {
    for (const key of KEYS) {
      const p = await systemPage(key);
      const current = (await send("get", `/api/admin/pages/${p.id}`)).body;
      const loaded = await loadOriginal(p.id);
      expect({ key, source: loaded.source, notice: loaded.notice }).toEqual({ key, source: { kind: "original" }, notice: { missingMedia: [], omitted: [], trimmed: [] } });
      expect(loaded.content.blocks).toHaveLength(PAGE_ORIGINALS[key].blocks.length);

      const res = await send("put", `/api/admin/pages/${p.id}`, resetBody(current, loaded));

      expect({ key, status: res.status, error: res.body.error }).toEqual({ key, status: 200, error: undefined });
      expect({ key, same: sameSnapshot(await canonical(p.id), PAGE_ORIGINALS[key]) }).toEqual({ key, same: true });
    }
    // Home's opening stays first.
    expect((await canonical((await systemPage("home")).id)).blocks[0]).toMatchObject({ type: "hero" });
  });

  it("loading an original writes nothing and refreshes nothing on the website", async () => {
    const about = await systemPage("about");
    const before = { counts: await counts(), row: await prisma.page.findUniqueOrThrow({ where: { id: about.id } }), nav: await navigation() };

    await loadOriginal(about.id);

    expect(await counts()).toEqual(before.counts);
    expect((await prisma.page.findUniqueOrThrow({ where: { id: about.id } })).updatedAt).toEqual(before.row.updatedAt);
    expect(await navigation()).toEqual(before.nav);
    expect(refreshes).toEqual([]);
  });

  it("I-15: 55 saves of About leave its original as the file has it, and no original is stored in the database", async () => {
    const about = await systemPage("about");
    const fileBefore = readFileSync(ORIGINALS_FILE, "utf8");
    const dataBefore = structuredClone(PAGE_ORIGINALS.about);
    const first = await loadOriginal(about.id);
    const body = formBody((await send("get", `/api/admin/pages/${about.id}`)).body);

    for (let i = 1; i <= 55; i += 1) {
      const res = await send("put", `/api/admin/pages/${about.id}`, { ...body, headlineEn: `Edit ${i}`, blocks: body.blocks.slice(0, 1 + (i % 3)) });
      expect(res.status).toBe(200);
    }

    expect(withoutIds(await loadOriginal(about.id))).toEqual(withoutIds(first));
    expect(PAGE_ORIGINALS.about).toEqual(dataBefore);
    expect(readFileSync(ORIGINALS_FILE, "utf8")).toBe(fileBefore);
    expect(await entries(about.id)).toHaveLength(20);
    expect(await sql("SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename ILIKE '%original%'")).toEqual([]);
  }, 90_000);
});

describe("resetting a page", () => {
  it("I-16: Reset to original and Save on an edited About gives a fresh install's About, keeps menu, address and publish state, and is labelled", async () => {
    const about = await systemPage("about");
    const fresh = await canonical(about.id);
    // About's menu labels equal its titles, so they follow the English title to "About, edited" and
    // back again with the reset: the menus end as they began.
    const nav = await navigation();
    const body = formBody((await send("get", `/api/admin/pages/${about.id}`)).body);
    for (const edit of [
      { ...body, headlineEn: "Edited", blocks: body.blocks.slice(0, 2) },
      { ...body, titleEn: "About, edited", style: { accent: "#aa3300" }, blocks: [], seo: { ...(body.seo as object), titleEn: "Edited SEO" } },
    ]) {
      expect((await send("put", `/api/admin/pages/${about.id}`, edit)).status).toBe(200);
    }
    expect(sameSnapshot(await canonical(about.id), fresh)).toBe(false);
    const current = (await send("get", `/api/admin/pages/${about.id}`)).body;

    // The live editor's save: no menu in the body.
    const res = await send("put", `/api/admin/pages/${about.id}`, resetBody(current, await loadOriginal(about.id)));

    expect(res.status).toBe(200);
    expect(sameSnapshot(await canonical(about.id), fresh)).toBe(true);
    expect(sameSnapshot(await canonical(about.id), PAGE_ORIGINALS.about)).toBe(true);
    expect(await navigation()).toEqual(nav);
    expect(res.body).toMatchObject({ slug: current.slug, isPublished: current.isPublished });
    expect((await entries(about.id)).at(-1)).toMatchObject({ kind: "save", restoredFrom: "original", restoredFromAt: null });
    const list = await send("get", `/api/admin/pages/${about.id}/versions`);
    expect(list.body.hasOriginal).toBe(true);
    expect(list.body.items[0].restoredFrom).toEqual({ kind: "original" });
    const [line] = await prisma.activityLog.findMany({ where: { kind: "page" }, orderBy: { createdAt: "desc" }, take: 1 });
    expect(line!.message).toBe(`Page restored: ${PAGE_ORIGINALS.about.page.titleKa} (from the original launch version)`);
  });

  it("I-16 from the admin form: with its menu in the body, the menu stays as it was", async () => {
    const about = await systemPage("about");
    const body = formBody((await send("get", `/api/admin/pages/${about.id}`)).body);
    await send("put", `/api/admin/pages/${about.id}`, { ...body, headlineEn: "Edited" });
    const current = (await send("get", `/api/admin/pages/${about.id}`)).body;
    const nav = await navigation();

    const res = await send("put", `/api/admin/pages/${about.id}`, { ...resetBody(current, await loadOriginal(about.id)), menu: current.menu });

    expect(res.status).toBe(200);
    expect(sameSnapshot(await canonical(about.id), PAGE_ORIGINALS.about)).toBe(true);
    expect(await navigation()).toEqual(nav);
  });

  it("I-17: a custom page has no original: not found, refused on save, and not offered in the list", async () => {
    const created = await send("post", "/api/admin/pages", { slug: "warranty", titleKa: "გარანტია", isPublished: true, blocks: [] });
    expect(created.status).toBe(201);
    const id = created.body.id as string;
    const before = await counts();

    const original = await send("get", `/api/admin/pages/${id}/original`);
    const unknown = await send("get", "/api/admin/pages/00000000-0000-7000-8000-000000000000/original");
    const malformed = await send("get", "/api/admin/pages/not-an-id/original");
    const save = await send("put", `/api/admin/pages/${id}`, { slug: "warranty", titleKa: "ახალი", isPublished: true, blocks: [], restoredFrom: "original" });
    const onPost = await send("post", "/api/admin/pages", { slug: "other", titleKa: "სხვა", isPublished: true, blocks: [], restoredFrom: "original" });
    const list = await send("get", `/api/admin/pages/${id}/versions`);

    expect([original.status, unknown.status, malformed.status]).toEqual([404, 404, 400]);
    expect(original.body.error.code).toBe("NOT_FOUND");
    expect(save.status).toBe(400);
    expect(save.body.error.details.fieldErrors.restoredFrom).toEqual([{ code: "original_only_built_in" }]);
    expect(onPost.status).toBe(400);
    expect(onPost.body.error.details.fieldErrors.restoredFrom).toEqual([{ code: "not_allowed" }]);
    expect(await counts()).toEqual(before);
    expect(list.body.hasOriginal).toBe(false);
    for (const key of KEYS) {
      expect({ key, hasOriginal: (await send("get", `/api/admin/pages/${(await systemPage(key)).id}/versions`)).body.hasOriginal }).toEqual({ key, hasOriginal: true });
    }
  });

  it("without a session the original can't be read", async () => {
    const about = await systemPage("about");

    const res = await request(app).get(`/api/admin/pages/${about.id}/original`).set("Origin", ORIGIN);

    expect(res.status).toBe(401);
  });
});
