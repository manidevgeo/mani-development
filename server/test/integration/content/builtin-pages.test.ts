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

  it("Home comes from the database, in each language's own words", async () => {
    for (const locale of ["ka", "en", "ru"]) {
      const home = json(locale, "home");
      const company = json(locale, "company");
      const page = (await request(app).get(`/api/public/pages/home?locale=${locale}`)).body;
      expect(page.blocks.map((b: { type: string }) => b.type)).toEqual(["hero", "slider", "servicesOverview", "featuredProjects", "feature", "testimonials", "reviews"]);
      const [hero, , services, featured, about, testimonials, reviews] = page.blocks;
      expect(hero).toMatchObject({
        title: plain(home.hero.title),
        lead: home.hero.lead,
        primary: { label: home.hero.primaryCta, href: "/contact" },
        secondary: { label: home.hero.secondaryCta, href: "/projects" },
        style: { padding: "none" },
      });
      expect(hero.facts).toEqual(company.heroFacts.map((f: { label: string; value: string }) => ({ label: f.label, value: f.value })));
      expect(services).toMatchObject({ title: home.services.title, linkLabel: home.services.link, imageKey: "villa-modern-white", imageAlt: home.services.imageAlt });
      expect(featured).toMatchObject({ eyebrow: home.featured.eyebrow, title: home.featured.title });
      expect(about).toMatchObject({ look: "teaser", imageKey: "site-team", title: home.about.title, link: { label: home.about.link, href: "/about" } });
      expect(about.points.map((p: { title: string }) => p.title)).toEqual(company.pillars.map((p: { title: string }) => p.title));
      expect(about.stats).toHaveLength(company.stats.length);
      expect(testimonials).toMatchObject({ eyebrow: home.testimonials.eyebrow });
      expect(reviews).toMatchObject({ title: home.reviews.title });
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
      expect(contactPage.eyebrow).toBe(contact.page.eyebrow);
      expect(contactPage.headline).toBe(plain(contact.page.title));
      expect(contactPage.intro).toBe(contact.page.lead);
      expect(contactPage.blocks.map((b: { type: string }) => b.type)).toEqual(["contact"]);
      expect(contactPage.blocks[0]).toMatchObject({ detailsLabel: contact.page.detailsLabel, formTitle: contact.page.formTitle, style: { padding: "none" } });
    }
  });
});
