import { describe, expect, it } from "vitest";
import { blockInput } from "../src/modules/pages/blocks.js";
import { aboutSections, homeMigrationSql, homeSections, loadLocales, migrationSql, servicesSections } from "./builtin-pages.js";

const locales = loadLocales();

describe("built-in page sections from today's text", () => {
  it("About has the six parts of today's page, in order", () => {
    expect(aboutSections(locales).map((s) => s.type)).toEqual(["feature", "points", "stats", "points", "steps", "team"]);
  });

  it("Services has its four parts, in order", () => {
    expect(servicesSections(locales).map((s) => s.type)).toEqual(["servicesList", "steps", "points", "faq"]);
  });

  it("takes each language from its own file, with the same number of items", () => {
    const [, mission] = aboutSections(locales) as unknown as { items: { titleKa: string; titleEn: string; titleRu: string }[] }[];
    expect(mission!.items).toHaveLength(locales.en.about.mission.values.length);
    expect(mission!.items[0]).toMatchObject({
      titleKa: locales.ka.about.mission.values[0].title,
      titleEn: locales.en.about.mission.values[0].title,
      titleRu: locales.ru.about.mission.values[0].title,
    });
  });

  it("stores titles without the <em> markup", () => {
    const [, mission] = aboutSections(locales) as unknown as { titleKa: string; titleEn: string }[];
    expect(mission!.titleKa).not.toMatch(/<\/?em>/);
    expect(mission!.titleEn).toBe(locales.en.about.mission.title.replace(/<\/?em>/g, ""));
  });

  it("writes the engagement models' audience line in each language", () => {
    const models = servicesSections(locales)[2] as unknown as { items: { extraEn: string }[] };
    const first = locales.en.services.models.items[0];
    expect(models.items[0]!.extraEn).toBe(locales.en.services.models.bestFor.replace("{{audience}}", first.best));
  });

  it("every section is one the API accepts", () => {
    for (const section of [...aboutSections(locales), ...servicesSections(locales)]) {
      expect(blockInput.safeParse(section).success, section.type).toBe(true);
    }
  });

  it("the migration moves sections already on the page after the new ones", () => {
    const sql = migrationSql(locales);
    const shift = sql.indexOf("SET \"position\" = \"position\" + 6");
    const firstInsert = sql.indexOf("INSERT INTO \"content_blocks\"");
    expect(shift).toBeGreaterThan(-1);
    expect(shift).toBeLessThan(firstInsert);
    expect(sql).toContain("SET \"position\" = \"position\" + 4");
  });
});

describe("Home sections from today's text", () => {
  type Any = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const home = () => homeSections(locales) as Any[];

  it("Home has its seven parts, in order, with the hero first", () => {
    expect(home().map((s) => s.type)).toEqual(["hero", "slider", "servicesOverview", "featuredProjects", "feature", "testimonials", "reviews"]);
  });

  it("every section is one the API accepts, with no padding of its own", () => {
    for (const section of home()) {
      expect(blockInput.safeParse(section).success, section.type).toBe(true);
      expect(section.style).toEqual({ padding: "none" });
    }
  });

  it("the hero takes each language's own title, buttons and facts", () => {
    const [hero] = home();
    for (const [l, suffix] of [["ka", "Ka"], ["en", "En"], ["ru", "Ru"]] as const) {
      expect(hero![`title${suffix}`]).toBe(locales[l].home.hero.title.replace(/<\/?em>/g, ""));
      expect(hero![`primaryLabel${suffix}`]).toBe(locales[l].home.hero.primaryCta);
    }
    expect(hero!.titleEn).not.toMatch(/<\/?em>/);
    expect(hero).toMatchObject({ primaryHref: "/contact", secondaryHref: "/projects" });
    expect(hero!.facts).toHaveLength(locales.ka.company.heroFacts.length);
    expect(hero!.facts[0]).toMatchObject({ labelRu: locales.ru.company.heroFacts[0].label, valueRu: locales.ru.company.heroFacts[0].value });
  });

  it("the About teaser has the pillars, figures and a link to About", () => {
    const teaser = home()[4]!;
    expect(teaser).toMatchObject({ look: "teaser", imageSide: "left", imageKey: "site-team", linkHref: "/about", linkLabelEn: locales.en.home.about.link });
    expect(teaser.points).toHaveLength(locales.en.company.pillars.length);
    expect(teaser.stats).toHaveLength(locales.en.company.stats.length);
    expect(teaser.stats[0]).toEqual({
      valueKa: locales.ka.company.stats[0].value,
      valueEn: locales.en.company.stats[0].value,
      valueRu: locales.ru.company.stats[0].value,
      labelKa: locales.ka.company.stats[0].label,
      labelEn: locales.en.company.stats[0].label,
      labelRu: locales.ru.company.stats[0].label,
    });
    expect(teaser.docRu.content).toHaveLength(1);
  });

  it("the services overview uses the built-in villa photo", () => {
    expect(home()[2]).toMatchObject({ imageKey: "villa-modern-white", linkLabelRu: locales.ru.home.services.link });
  });

  it("the Home migration adds the sections without touching the page's own top fields", () => {
    const sql = homeMigrationSql(locales);
    expect(sql).not.toMatch(/UPDATE "pages"/);
    expect(sql).toContain("SET \"position\" = \"position\" + 7");
    expect(sql.match(/INSERT INTO "content_blocks"/g)).toHaveLength(7);
    expect(sql).toContain("'services-overview'");
    expect(sql).toContain("'featured-projects'");
    expect(migrationSql(locales)).not.toContain("'hero'");
  });
});
