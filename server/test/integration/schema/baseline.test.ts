import { bundledText, bundleFor } from "../../../src/modules/languages/bundled/index.js";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { createDatabase } from "../../../src/lib/db.js";
import { resetDb, sql } from "../../helpers/db.js";
import { seedService } from "../../helpers/fixtures.js";

/**
 * The rows the migration itself creates, so every environment (including production)
 * starts with settings, the five built-in pages and today's menu (DATABASE_DESIGN §3.8–3.10).
 * Read-only, but other test files may have left rows behind, so it starts from a reset
 * (which restores exactly what the migration created).
 */

const db = createDatabase(inject("databaseUrl"));
const prisma = db.prisma;
beforeAll(() => resetDb());
afterAll(() => db.disconnect());

describe("baseline rows created by the migration", () => {
  it("creates the single settings row with the real company details", async () => {
    const settings = await prisma.siteSettings.findMany();

    expect(settings).toHaveLength(1);
    expect(settings[0]).toMatchObject({
      id: 1,
      companyName: "MANI DEVELOPMENT",
      email: "info@manidevelopment.ge",
      taglineKa: "კერძო სახლების მშენებლობა",
      taglineEn: "Private house construction",
      // The contact details of the design mockup (migration 20261209150000_mockup_redesign_content).
      phone: "+995 568 200 900",
      addressKa: "თბილისი, საქართველო",
      whatsappNumber: "995568200900",
      messengerUsername: "manidevelopment1", // 20261215140000_messenger_username
      gtmContainerId: "",
    });
  });

  it("creates the four built-in pages (Projects was removed), published, with Georgian and English headings", async () => {
    const pages = await prisma.page.findMany({ orderBy: { slug: "asc" } });

    expect(pages.map((p) => [p.systemKey, p.slug, p.kind, p.isPublished])).toEqual([
      ["about", "about", "SYSTEM", true],
      ["contact", "contact", "SYSTEM", true],
      ["home", "home", "SYSTEM", true],
      ["services", "services", "SYSTEM", true],
    ]);
    for (const p of pages) {
      expect(p.titleKa.length).toBeGreaterThan(0);
      expect(p.titleEn?.length).toBeGreaterThan(0);
      expect(p.publishedAt).not.toBeNull();
    }
    expect(pages.find((p) => p.systemKey === "home")?.titleKa).toBe("შექმნილი გამძლეობისთვის");
  });

  it("recreates today's header and footer menus: the design's top menu, the footer's built-in pages", async () => {
    const items = await prisma.navigationItem.findMany({
      orderBy: [{ location: "asc" }, { position: "asc" }],
      include: { page: { select: { systemKey: true } } },
    });
    const menu = (location: "HEADER" | "FOOTER") =>
      items.filter((i) => i.location === location && i.visible).map((i) => [i.page?.systemKey ?? i.url, i.labelKa, i.labelEn]);

    // The design's top menu (the website adds Home before it and Contacts after it); the earlier
    // links are kept, hidden.
    expect(menu("HEADER")).toEqual([
      ["services", "სერვისები", "Services"],
      ["about", "ჩვენს შესახებ", "About"],
    ]);
    expect(menu("FOOTER")).toEqual([
      ["home", "მთავარი", "Home"],
      ["services", "სერვისები", "Services"],
      ["about", "ჩვენს შესახებ", "About"],
      ["contact", "კონტაქტი", "Contact"],
    ]);
    expect(items.filter((i) => i.location === "FOOTER").every((i) => i.visible && i.url === null)).toBe(true);
  });

  it("creates no content: projects, media and users start empty", async () => {
    expect(await prisma.project.count()).toBe(0);
    expect(await prisma.mediaAsset.count()).toBe(0);
    expect(await prisma.adminUser.count()).toBe(0);
  });
});

describe("the design's services for an empty database (20261215120000_mockup_services_when_empty)", () => {
  // The tests start with no services (test/setup/global-setup.ts leaves them out of the baseline),
  // so the migration is run again here, on its own.
  const migration = readFileSync(
    new URL("../../../prisma/migrations/20261215120000_mockup_services_when_empty/migration.sql", import.meta.url),
    "utf8",
  );
  afterAll(() => resetDb());

  it("adds the nine services, visible and in order, when there are none", async () => {
    await resetDb();
    await sql(migration);

    const services = await prisma.service.findMany({ orderBy: { position: "asc" } });
    expect(services.map((s) => [s.position, s.slug])).toEqual([
      [0, "consultation"],
      [1, "architectural-design"],
      [2, "permits"],
      [3, "construction"],
      [4, "waterproofing"],
      [5, "drainage-sewerage"],
      [6, "engineering-systems"],
      [7, "earthworks-machinery"],
      [8, "security-cctv"],
    ]);
    expect(services.every((s) => s.visible && s.imageId === null && s.featuresKa.length === 4)).toBe(true);
  });

  it("leaves a database that has any service as it is", async () => {
    await resetDb();
    await seedService(prisma);
    await sql(migration);

    expect(await prisma.service.count()).toBe(1);
  });
});

describe("the Plot of land service (20261224180000_land_plot_service)", () => {
  const migration = readFileSync(new URL("../../../prisma/migrations/20261224180000_land_plot_service/migration.sql", import.meta.url), "utf8");
  afterAll(() => resetDb());

  it("comes after the services there are, once, and leaves them alone", async () => {
    await resetDb();
    const other = await seedService(prisma);
    await sql(migration);
    await sql(migration);

    const services = await prisma.service.findMany({ orderBy: { position: "asc" } });
    expect(services).toHaveLength(2);
    expect(services[0]).toMatchObject({ id: other.id, titleKa: other.titleKa });
    const plot = services[1]!;
    expect(plot).toMatchObject({ slug: "land-plot", titleEn: "Plot of land", visible: true, position: services[0]!.position + 1 });
    // Every text of it is translated into Hebrew from the start.
    for (const text of [plot.titleEn!, plot.summaryEn!, plot.descriptionEn!, ...plot.featuresEn]) expect(bundledText(bundleFor("he"), text), text).toBeTruthy();
    expect([plot.featuresKa.length, plot.featuresEn.length, plot.featuresRu.length]).toEqual([4, 4, 4]);
  });
});
