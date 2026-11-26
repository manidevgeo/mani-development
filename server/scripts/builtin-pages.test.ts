import { describe, expect, it } from "vitest";
import { blockInput } from "../src/modules/pages/blocks.js";
import { aboutSections, loadLocales, migrationSql, servicesSections } from "./builtin-pages.js";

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
