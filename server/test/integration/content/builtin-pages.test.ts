import { readFileSync } from "node:fs";
import { join } from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildTestApp } from "../../helpers/app.js";
import { resetDb } from "../../helpers/db.js";

const { app, close } = buildTestApp();
afterAll(close);
beforeAll(() => resetDb());

const json = (locale: string, ns: string) => JSON.parse(readFileSync(join(import.meta.dirname, "../../../../client/i18n/locales", locale, `${ns}.json`), "utf8"));
const plain = (s: string) => s.replace(/<\/?em>/g, "");

describe("built-in pages after the migration", () => {
  it("About comes from the database, in each language's own words", async () => {
    for (const locale of ["ka", "en", "ru"]) {
      const about = json(locale, "about");
      const page = (await request(app).get(`/api/public/pages/about?locale=${locale}`)).body;
      expect(page.eyebrow).toBe(about.page.eyebrow);
      expect(page.headline).toBe(plain(about.page.title));
      expect(page.intro).toBe(about.page.lead);
      expect(page.blocks.map((b: { type: string }) => b.type)).toEqual(["feature", "points", "stats", "points", "steps", "team"]);
      expect(page.blocks[0]).toMatchObject({ imageKey: "drawings", title: about.story.title, quote: about.story.quote });
      expect(page.blocks[4].items.map((i: { label: string }) => i.label)).toEqual(about.milestones.items.map((i: { year: string }) => i.year));
    }
  });

  it("Services comes from the database, in each language's own words", async () => {
    for (const locale of ["ka", "en", "ru"]) {
      const services = json(locale, "services");
      const page = (await request(app).get(`/api/public/pages/services?locale=${locale}`)).body;
      expect(page.headline).toBe(plain(services.page.title));
      expect(page.blocks.map((b: { type: string }) => b.type)).toEqual(["servicesList", "steps", "points", "faq"]);
      expect(page.blocks[3].items).toHaveLength(services.faq.items.length);
      expect(page.blocks[1].style).toMatchObject({ surface: "night", padding: "none" });
    }
  });
});
