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
  // Home, About and Services carry the design mockup's words (migrations 20261209150000_mockup_redesign_content
  // and 20261209160000_mockup_services_page); the website's own labels sit in common.json.
  const MOCKUP = {
    ka: { slogan: "შექმნილი გამძლეობისთვის", services: "ჩვენი სერვისები", about: "ჩვენს შესახებ", years: "13" },
    en: { slogan: "Built to last", services: "Our services", about: "About", years: "13" },
    ru: { slogan: "Создано, чтобы служить долго", services: "Наши услуги", about: "О нас", years: "13" },
  } as const;

  it("About comes from the database, in each language's own words", async () => {
    for (const locale of ["ka", "en", "ru"] as const) {
      const page = (await request(app).get(`/api/public/pages/about?locale=${locale}`)).body;
      expect(page.eyebrow).toBe("");
      expect(page.headline).toBe(MOCKUP[locale].about);
      expect(page.intro.length).toBeGreaterThan(20);
      expect(page.blocks.map((b: { type: string }) => b.type)).toEqual(["cards"]);
      expect(page.blocks[0].items).toHaveLength(2);
      expect(page.blocks[0].items[0].title).toContain(MOCKUP[locale].years);
      expect(page.blocks[0].items.every((i: { image: unknown }) => i.image === null)).toBe(true);
    }
  });

  it("Services comes from the database, in each language's own words", async () => {
    for (const locale of ["ka", "en", "ru"] as const) {
      const page = (await request(app).get(`/api/public/pages/services?locale=${locale}`)).body;
      expect(page.headline).toBe(MOCKUP[locale].services);
      expect(page.eyebrow).toBe("");
      expect(page.blocks.map((b: { type: string }) => b.type)).toEqual(["servicesList"]);
    }
  });

  it("Home comes from the database, in each language's own words", async () => {
    for (const locale of ["ka", "en", "ru"] as const) {
      const common = json(locale, "common");
      const page = (await request(app).get(`/api/public/pages/home?locale=${locale}`)).body;
      expect(page.blocks.map((b: { type: string }) => b.type)).toEqual(["hero", "servicesOverview"]);
      const [hero, services] = page.blocks;
      expect(hero).toMatchObject({
        title: MOCKUP[locale].slogan,
        primary: { label: common.request.open, href: "/#request" },
        secondary: null,
        facts: [],
        style: { padding: "none" },
      });
      expect(services).toMatchObject({ title: MOCKUP[locale].services, image: null });
    }
  });

  it("Home keeps no headline of its own, so the hero holds the page's heading", async () => {
    const page = (await request(app).get("/api/public/pages/home?locale=ru")).body;
    expect(page.eyebrow).toBe("");
    expect(page.headline).toBe(page.title);
  });

  it("Projects and Contact come from the database, in each language's own words", async () => {
    for (const locale of ["ka", "en", "ru"]) {
      const projects = json(locale, "projects");
      const page = (await request(app).get(`/api/public/pages/projects?locale=${locale}`)).body;
      expect(page.eyebrow).toBe(projects.page.eyebrow);
      expect(page.headline).toBe(plain(projects.page.title));
      expect(page.intro).toBe(projects.page.lead);
      expect(page.blocks.map((b: { type: string }) => b.type)).toEqual(["projectsExplorer"]);
      expect(page.blocks[0].style).toMatchObject({ padding: "none" });

      const contact = json(locale, "contact");
      const contactPage = (await request(app).get(`/api/public/pages/contact?locale=${locale}`)).body;
      expect(contactPage.eyebrow).toBe(contact.page.eyebrow ?? "");
      expect(contactPage.headline).toBe(plain(contact.page.title));
      expect(contactPage.intro).toBe(contact.page.lead);
      expect(contactPage.blocks.map((b: { type: string }) => b.type)).toEqual(["contact"]);
      expect(contactPage.blocks[0]).toMatchObject({ detailsLabel: contact.page.detailsLabel, formTitle: contact.page.formTitle, style: { padding: "none" } });
    }
  });
});
